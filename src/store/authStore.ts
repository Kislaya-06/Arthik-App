import { create } from 'zustand';
import type { User, Session } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { supabase } from '../config/supabase';
import { useNetworkStore } from './networkStore';
import { isNetworkFailure, withTimeout } from '../lib/networkUtils';
import { clearUserCachesOnSignOut } from '../lib/signOutCleanup';

export interface Profile {
  id: string;
  first_name: string;
  last_name?: string;
  email: string;
  daily_budget?: number;
  is_auto_renew?: boolean;
}

interface AuthState {
  user: User | null;
  profile: Profile | null;
  session: Session | null;
  loading: boolean;
  initialized: boolean;
  setSession: (session: Session | null) => Promise<void>;
  restoreOfflineSession: () => Promise<User | null>;
  signOut: () => Promise<void>;
  updateProfile: (
    firstName?: string,
    lastName?: string,
    settings?: { daily_budget?: number; is_auto_renew?: boolean }
  ) => Promise<void>;
  deleteAccount: () => Promise<void>;
}

type ResetCallback = () => void;
const resetCallbacks = new Set<ResetCallback>();

export const registerStoreResetCallback = (callback: ResetCallback) => {
  resetCallbacks.add(callback);
  return () => resetCallbacks.delete(callback);
};

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  profile: null,
  session: null,
  loading: true,
  initialized: false,

  setSession: async (session) => {
    const runResets = () =>
      resetCallbacks.forEach((cb) => {
        try {
          cb();
        } catch (err) {
          if (__DEV__) console.error('Error running store reset callback:', err);
        }
      });

    if (!session) {
      if (get().user) runResets();
      set({ session: null, user: null, profile: null, loading: false, initialized: true });
      return;
    }

    const user = session.user;
    // A different account without sign-out (recovery switch, auth events): drop the previous
    // user's in-memory data so it can never be written into this account's rows.
    const previous = get().user;
    if (previous && previous.id !== user.id) {
      runResets();
      set({ profile: null });
    }
    set({ session, user, loading: true });

    // Cache user for offline cold launch
    try {
      await AsyncStorage.setItem('@arthik_cached_user', JSON.stringify(user));
    } catch (_) {}

    // Load cached profile immediately if available
    const cacheKey = `@arthik_cached_profile_${user.id}`;
    let cachedProfile: Profile | null = null;
    try {
      const cached = await AsyncStorage.getItem(cacheKey);
      if (cached) {
        cachedProfile = JSON.parse(cached);
        set({ profile: cachedProfile });
      }
    } catch (_) {}

    // If offline, complete immediately without network call
    if (useNetworkStore.getState().isOffline) {
      set({ loading: false, initialized: true });
      return;
    }

    const refreshProfile = async () => {
      try {
        const profilePromise = supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .single();

        const { data, error } = await withTimeout(
          profilePromise,
          3000,
          { data: null, error: new Error('Profile fetch timeout') }
        );

        // The user may have signed out (or another account signed in) while the request was in flight.
        if (get().user?.id !== user.id) return;

        if (error) {
          if (!cachedProfile && !get().profile) {
            // Profile might not exist yet (first sign up setup)
            set({ profile: null });
          }
        } else if (data) {
          set({ profile: data });
          try {
            await AsyncStorage.setItem(cacheKey, JSON.stringify(data));
          } catch (_) {}
        }
      } catch (e) {
        if (__DEV__) console.error('Error fetching profile:', e);
      } finally {
        if (get().user?.id === user.id) set({ loading: false, initialized: true });
      }
    };

    // Offline-first: a profile already saved on this phone is enough to start. The app opens at once and the
    // profile is refreshed quietly in the background (slow network never holds the splash screen).
    if (cachedProfile) {
      set({ loading: false, initialized: true });
      void refreshProfile();
      return;
    }

    // No saved profile yet (first sign-in on this phone): wait for it, there is nothing to show before it.
    await refreshProfile();
  },

  restoreOfflineSession: async () => {
    try {
      const cachedUserStr = await AsyncStorage.getItem('@arthik_cached_user');
      if (cachedUserStr) {
        const cachedUser = JSON.parse(cachedUserStr);
        if (cachedUser?.id) {
          const cacheKey = `@arthik_cached_profile_${cachedUser.id}`;
          const cachedProfileStr = await AsyncStorage.getItem(cacheKey);
          const cachedProfile = cachedProfileStr ? JSON.parse(cachedProfileStr) : null;
          set({
            user: cachedUser,
            profile: cachedProfile,
            session: null,
            loading: false,
            initialized: true,
          });
          return cachedUser;
        }
      }
    } catch (e) {
      if (__DEV__) console.error('Error restoring offline user:', e);
    }
    return null;
  },

  signOut: async () => {
    const signedOutUserId = get().user?.id;
    set({ loading: true });
    try {
      resetCallbacks.forEach((cb) => {
        try {
          cb();
        } catch (err) {
          if (__DEV__) console.error('Error running store reset callback:', err);
        }
      });
    } catch (e) {
      if (__DEV__) console.error('Error resetting stores on sign out:', e);
    }
    try {
      await AsyncStorage.removeItem('@arthik_cached_user');
    } catch (_) {}
    // SEC-01: delivered notifications show this user's amounts and carry no user id; clear them.
    try {
      await Notifications.dismissAllNotificationsAsync();
    } catch (_) {}
    await supabase.auth.signOut();
    set({ session: null, user: null, profile: null, loading: false });
    // SEC-01: the session on this phone has ended, so remove this user's copies of server data
    // (expense list, categories, profile). Unsynced queues are kept; nothing the server lacks is removed.
    await clearUserCachesOnSignOut(signedOutUserId);
  },

  updateProfile: async (firstName?: string, lastName?: string, settings?: { daily_budget?: number; is_auto_renew?: boolean }) => {
    const { user, profile } = get();
    if (!user) return;

    const updatedProfile: Profile = {
      id: user.id,
      first_name: firstName ?? profile?.first_name ?? '',
      last_name: lastName !== undefined ? lastName : (profile?.last_name || ''),
      email: user.email || profile?.email || '',
      daily_budget: settings?.daily_budget !== undefined ? settings.daily_budget : (profile?.daily_budget ?? 100),
      is_auto_renew: settings?.is_auto_renew !== undefined ? settings.is_auto_renew : (profile?.is_auto_renew ?? false),
    };

    const updatedUser = user ? {
      ...user,
      user_metadata: {
        ...user.user_metadata,
        ...(firstName !== undefined ? { first_name: updatedProfile.first_name } : {}),
        ...(lastName !== undefined ? { last_name: updatedProfile.last_name } : {}),
        full_name: `${updatedProfile.first_name} ${updatedProfile.last_name || ''}`.trim(),
      },
    } : user;

    // Optimistic: update local state + cache immediately so UI reflects change without waiting for network
    set({ profile: updatedProfile, user: updatedUser });
    try {
      await AsyncStorage.setItem(`@arthik_cached_profile_${user.id}`, JSON.stringify(updatedProfile));
      if (updatedUser) {
        await AsyncStorage.setItem('@arthik_cached_user', JSON.stringify(updatedUser));
      }
    } catch (_) {}

    // Build patch (only changed scalar fields) for pending queue
    const patch: Record<string, any> = {};
    if (firstName !== undefined) patch.first_name = firstName;
    if (lastName !== undefined) patch.last_name = lastName;
    if (settings?.daily_budget !== undefined) patch.daily_budget = settings.daily_budget;
    if (settings?.is_auto_renew !== undefined) patch.is_auto_renew = settings.is_auto_renew;

    const pendingKey = `@arthik_pending_profile_${user.id}`;
    const queuePatch = async () => {
      try {
        const existing = await AsyncStorage.getItem(pendingKey);
        await AsyncStorage.setItem(pendingKey, JSON.stringify({ ...(existing ? JSON.parse(existing) : {}), ...patch }));
      } catch {}
    };

    if (useNetworkStore.getState().isOffline) return queuePatch();

    set({ loading: true });
    try {
      // Never the budget columns unless they were passed: this copy of the profile is older than the budget store's.
      // Name and email are always sent because the row may not exist yet (first setup) and both are required.
      const { id, first_name, last_name, email } = updatedProfile;
      const { error } = await supabase.from('profiles').upsert({ id, first_name, last_name, email, ...patch });
      if (error) throw error;
      try { await AsyncStorage.removeItem(pendingKey); } catch {}
    } catch (e: unknown) {
      if (isNetworkFailure(e)) return queuePatch();
      if (__DEV__) console.error('Error updating profile:', e);
      throw e;
    } finally {
      set({ loading: false });
    }
  },

  deleteAccount: async () => {
    const user = get().user;
    if (!user) throw new Error('No authenticated user session found');
    const userId = user.id;

    set({ loading: true });
    try {
      // 1. Invoke server-side Edge Function to delete user data & auth.users record securely
      const { data, error } = await supabase.functions.invoke<{ error?: string; success?: boolean }>('delete-user-account');

      if (error) {
        let errorMsg = error.message;
        if (data && typeof data === 'object' && data.error) {
          errorMsg = data.error;
        }
        throw new Error(errorMsg || 'Failed to delete account on server');
      }

      if (data && data.success === false) {
        throw new Error(data.error || 'Failed to delete user account');
      }

      // 2. Account permanently deleted on server.
      // Cancel all scheduled notifications
      try {
        await Notifications.cancelAllScheduledNotificationsAsync();
      } catch (err) {
        if (__DEV__) console.error('Error cancelling notifications on delete:', err);
      }

      // Clean up this user's Automatic Logging: stop capture, clear the native message queue, delete the DB.
      // The DB key in SecureStore is shared by every account's DB on this phone, so it stays.
      try {
        const { wipeOnAccountDelete } = await import('../features/autoLog/service');
        await wipeOnAccountDelete(userId);
      } catch (err) {
        if (__DEV__) console.error('Error deleting AutoLog local data on delete:', err);
      }
      try {
        const SecureStore = await import('expo-secure-store');
        await SecureStore.deleteItemAsync(`arthik_autolog_dismiss_${userId}`).catch(() => {});
      } catch (err) {
        if (__DEV__) console.error('Error removing SecureStore keys on delete:', err);
      }

      // Clean up local key-value storage, except OTHER accounts' unsynced changes (the server lacks them).
      try {
        const keep = (k: string) =>
          (k.startsWith('@arthik_pending_') || k.startsWith('@arthik_failed_sync_')) && !k.endsWith(`_${userId}`);
        await AsyncStorage.multiRemove((await AsyncStorage.getAllKeys()).filter((k) => !keep(k)));
      } catch (err) {
        if (__DEV__) console.error('Error clearing AsyncStorage on delete:', err);
      }

      // Trigger local store cleanup and sign out locally
      try {
        resetCallbacks.forEach((cb) => {
          try {
            cb();
          } catch (err) {
            if (__DEV__) console.error('Error running store reset callback:', err);
          }
        });
      } catch (e) {
        if (__DEV__) console.error('Error resetting stores on delete account:', e);
      }
      await supabase.auth.signOut({ scope: 'local' });
      set({ session: null, user: null, profile: null, loading: false });
    } catch (e) {
      if (__DEV__) console.error('Error deleting user account:', e);
      throw e;
    } finally {
      set({ loading: false });
    }
  },
}));
