import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { supabase } from '../config/supabase';
import { useAuthStore, registerStoreResetCallback } from './authStore';
import { useNetworkStore } from './networkStore';
import { isNetworkFailure, withTimeout } from '../lib/networkUtils';
import { getNextCategoryColor } from '../config/theme';
import { getPendingCatAddsKey } from './expense/pendingQueues';
import { getStoredList, changeStoredList, removeFromStoredList } from '../lib/asyncStorageList';

/** Which side a category belongs to (CAT-004). Rows saved before income categories existed have no kind = expense. */
export type CategoryKind = 'expense' | 'income';

export interface Category {
  id: string;
  user_id: string | null;
  name: string;
  icon: string;
  color: string;
  is_default: boolean;
  kind?: CategoryKind;
  isPlaceholder?: boolean;
  pending?: boolean; // true = queued offline, never reached Supabase yet
}

interface CategoryState {
  categories: Category[];
  loading: boolean;
  isFetched: boolean;
  /** Saved-on-the-phone categories only (no network). Returns true when a saved copy existed. */
  loadCachedCategories: () => Promise<boolean>;
  fetchCategories: (force?: boolean) => Promise<void>;
  addCategory: (name: string, icon: string, color: string, kind?: CategoryKind) => Promise<void>;
  updateCategory: (id: string, name: string, icon: string, color: string) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  /** Only the categories made offline. Sent before the expenses that point to them. */
  syncPendingCategoryAdds: () => Promise<void>;
  syncPendingCategories: () => Promise<void>;
  resetCategories: () => void;
}

/** A category's kind. Missing or unknown = 'expense' (old rows, old cache, placeholders). */
export const categoryKindOf = (cat?: { kind?: string | null } | null): CategoryKind =>
  cat?.kind === 'income' ? 'income' : 'expense';

/** Only the categories of one kind, in their original order. */
export const categoriesOfKind = <T extends { kind?: string | null }>(cats: readonly T[], kind: CategoryKind): T[] =>
  cats.filter((c) => categoryKindOf(c) === kind);

/** Income category used when the user adds money from the "not enough money" guard (CAT-004). */
export const FALLBACK_INCOME_CATEGORY_NAME = 'Other Income';

let categoryDeleteCallback: ((id: string) => void) | null = null;
export const registerCategoryDeleteCallback = (cb: (id: string) => void) => {
  categoryDeleteCallback = cb;
};

// ── Offline queue helpers ─────────────────────────────────────────────────────

const getPendingCatUpdatesKey = (uid: string) => `@arthik_pending_cat_updates_${uid}`;
const getPendingCatDeletesKey = (uid: string) => `@arthik_pending_cat_deletes_${uid}`;

type PendingCatAdd = { id: string; user_id: string; name: string; icon: string; color: string; kind?: CategoryKind };
type PendingCatUpdate = { id: string; name: string; icon: string; color: string };

// Every queue change is a locked read -> change -> write (OPT-61): writers on one key never overlap.
const savePendingCatAdd = async (uid: string, cat: PendingCatAdd) => {
  await changeStoredList<PendingCatAdd>(getPendingCatAddsKey(uid), (list) => ({
    next: list.some((c) => c.id === cat.id) ? null : [...list, cat],
    result: undefined,
  }));
};

// Returns true if the category was in pending-add queue (never reached Supabase).
const tryRemovePendingCatAdd = async (uid: string, catId: string): Promise<boolean> => {
  return changeStoredList<PendingCatAdd, boolean>(getPendingCatAddsKey(uid), (list) => {
    const filtered = list.filter((c) => c.id !== catId);
    return filtered.length === list.length ? { next: null, result: false } : { next: filtered, result: true };
  });
};

const savePendingCatUpdate = async (uid: string, upd: PendingCatUpdate) => {
  await changeStoredList<PendingCatUpdate>(getPendingCatUpdatesKey(uid), (list) => {
    const next = [...list];
    const idx = next.findIndex((u) => u.id === upd.id);
    if (idx >= 0) next[idx] = upd; else next.push(upd);
    return { next, result: undefined };
  });
};

const savePendingCatDelete = async (uid: string, catId: string) => {
  await changeStoredList<PendingCatUpdate>(getPendingCatUpdatesKey(uid), (upds) =>
    upds.some((u) => u.id === catId)
      ? { next: upds.filter((u) => u.id !== catId), result: undefined }
      : { next: null, result: undefined }
  );
  await changeStoredList<string>(getPendingCatDeletesKey(uid), (dels) => ({
    next: dels.includes(catId) ? null : [...dels, catId],
    result: undefined,
  }));
};

/** The list as the user left it: changes made offline that the server does not have yet are applied again (OFL-001). */
const applyPendingCategories = async (uid: string, cats: Category[]): Promise<Category[]> => {
  const [adds, upds, dels] = await Promise.all([
    getStoredList<PendingCatAdd>(getPendingCatAddsKey(uid)),
    getStoredList<PendingCatUpdate>(getPendingCatUpdatesKey(uid)),
    getStoredList<string>(getPendingCatDeletesKey(uid)),
  ]);
  const known = new Set(cats.map((c) => c.id));
  return [...cats, ...adds.filter((a) => !known.has(a.id)).map((a) => ({ ...a, is_default: false, pending: true }))]
    .filter((c) => !dels.includes(c.id))
    .map((c) => ({ ...c, ...upds.find((u) => u.id === c.id) }));
};

// Others had the Gullak mint (#ADEBB3) and a dollar icon; now a neutral slate and the rupee (2026-11-25).
export const OTHERS_COLOR = '#B4BCC8';

// Display-only visual placeholder array shown before real categories load from Supabase.
// IMPORTANT: These fake IDs ('1' through '7') are NEVER selectable and NEVER sent to Supabase.
const DEFAULT_CATEGORIES: Category[] = [
  { id: '1', user_id: null, name: 'Food & Drinks', icon: 'Utensils', color: '#FF857A', is_default: true, kind: 'expense', isPlaceholder: true },
  { id: '2', user_id: null, name: 'Shopping', icon: 'ShoppingBag', color: '#EBAEE6', is_default: true, kind: 'expense', isPlaceholder: true },
  { id: '3', user_id: null, name: 'Transport', icon: 'Car', color: '#4A90D9', is_default: true, kind: 'expense', isPlaceholder: true },
  { id: '4', user_id: null, name: 'Bills & Utilities', icon: 'FileText', color: '#F4A460', is_default: true, kind: 'expense', isPlaceholder: true },
  { id: '5', user_id: null, name: 'Entertainment', icon: 'Film', color: '#9988A1', is_default: true, kind: 'expense', isPlaceholder: true },
  { id: '6', user_id: null, name: 'Health', icon: 'HeartPulse', color: '#E35336', is_default: true, kind: 'expense', isPlaceholder: true },
  { id: '7', user_id: null, name: 'Others', icon: 'IndianRupee', color: OTHERS_COLOR, is_default: true, kind: 'expense', isPlaceholder: true },
];

export const DEFAULT_CATEGORY_COLORS: Record<string, string> = {
  'Food & Drinks': '#FF857A',
  'Shopping': '#EBAEE6',
  'Transport': '#4A90D9',
  'Bills & Utilities': '#F4A460',
  'Entertainment': '#9988A1',
  'Health': '#E35336',
  'Others': OTHERS_COLOR,
};

export const LEGACY_CATEGORY_COLOR_MAP: Record<string, string> = {
  '#F4B8AE': '#FF857A', // Food & Drinks
  '#B8E0C8': '#EBAEE6', // Shopping
  '#93C5FD': '#4A90D9', // Transport
  '#FCD34D': '#F4A460', // Bills & Utilities
  '#C084FC': '#9988A1', // Entertainment
  '#F87171': '#E35336', // Health
  '#94A3B8': OTHERS_COLOR, // Others
};

export const normalizeCategoryColors = (cats: Category[]): { updated: Category[]; changedCategories: Category[] } => {
  const changedCategories: Category[] = [];
  const updated = cats.map((cat) => {
    // Only normalize default categories or categories whose name matches a default category
    let targetColor: string | undefined;
    if (DEFAULT_CATEGORY_COLORS[cat.name]) {
      targetColor = DEFAULT_CATEGORY_COLORS[cat.name];
    } else if (cat.is_default && cat.color && LEGACY_CATEGORY_COLOR_MAP[cat.color.toUpperCase()]) {
      targetColor = LEGACY_CATEGORY_COLOR_MAP[cat.color.toUpperCase()];
    }

    // The default Others category moves from the dollar icon to the rupee.
    const targetIcon = cat.is_default && cat.name === 'Others' && cat.icon === 'DollarSign' ? 'IndianRupee' : cat.icon;

    const colorChanged = !!targetColor && cat.color.toUpperCase() !== targetColor.toUpperCase();
    if (colorChanged || targetIcon !== cat.icon) {
      const up = { ...cat, color: colorChanged ? targetColor! : cat.color, icon: targetIcon };
      changedCategories.push(up);
      return up;
    }
    return cat;
  });
  return { updated, changedCategories };
};

export const useCategoryStore = create<CategoryState>((set, get) => ({
  categories: DEFAULT_CATEGORIES,
  loading: false,
  isFetched: false,

  resetCategories: () => {
    set({ categories: DEFAULT_CATEGORIES, isFetched: false, loading: false });
  },

  loadCachedCategories: async () => {
    const user = useAuthStore.getState().user;
    if (!user) return false;
    if (get().isFetched) return true;
    // Load cached real categories first if offline or cold launch
    try {
      const cached = await AsyncStorage.getItem(`@arthik_cached_categories_${user.id}`);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          const { updated } = normalizeCategoryColors(await applyPendingCategories(user.id, parsed));
          set({ categories: updated, isFetched: true });
          return true;
        }
      }
    } catch (cacheErr) {
      if (__DEV__) console.log('Error reading cached categories:', cacheErr);
    }
    return false;
  },

  fetchCategories: async (force = false) => {
    // Skip network call if data is already loaded and caller didn't force a refresh.
    if (get().isFetched && !force) return;

    const user = useAuthStore.getState().user;
    if (!user) return;

    // Load cached real categories first if offline or cold launch
    const cacheKey = `@arthik_cached_categories_${user.id}`;
    await get().loadCachedCategories();

    // Offline fast-path: return immediately with cached categories
    if (useNetworkStore.getState().isOffline) {
      set({ loading: false });
      return;
    }

    set({ loading: true });
    try {
      const fetchPromise = supabase
        .from('categories')
        .select('*')
        .or(`user_id.is.null,user_id.eq.${user.id}`);

      const { data, error } = await withTimeout(
        fetchPromise,
        5000,
        { data: null, error: new Error('Category fetch timeout') }
      );

      if (error) {
        if (__DEV__) console.log('Notice: Category network fetch failed or timed out; relying on cached categories:', error.message || error);
      } else if (data) {
        const { updated, changedCategories } = normalizeCategoryColors(await applyPendingCategories(user.id, data));
        set({ categories: updated, isFetched: true });
        await AsyncStorage.setItem(cacheKey, JSON.stringify(updated));

        // Asynchronously update legacy categories in Supabase DB in parallel so they are permanently fixed
        if (changedCategories.length > 0 && !useNetworkStore.getState().isOffline) {
          Promise.allSettled(
            changedCategories
              .filter((c) => c.user_id && c.id)
              .map((c) =>
                supabase
                  .from('categories')
                  .update({ color: c.color, icon: c.icon })
                  .eq('id', c.id)
              )
          ).catch(() => {});
        }
      }
    } catch (e) {
      if (__DEV__) console.log('Error fetching categories:', e);
    } finally {
      set({ loading: false });
    }
  },

  addCategory: async (name, icon, color, kind = 'expense') => {
    const user = useAuthStore.getState().user;
    if (!user) return;

    const assignedColor = color?.trim() || getNextCategoryColor(get().categories);

    const newId = Crypto.randomUUID();
    const newCategory: Category = {
      id: newId,
      user_id: user.id,
      name,
      icon,
      color: assignedColor,
      is_default: false,
      kind,
      pending: true,
    };

    // Optimistic: add to local state immediately
    set((state) => ({ categories: [...state.categories, newCategory] }));

    if (useNetworkStore.getState().isOffline) {
      await savePendingCatAdd(user.id, { id: newId, user_id: user.id, name, icon, color: assignedColor, kind });
      // Keep pending category in cache so it survives restart
      try {
        const cacheKey = `@arthik_cached_categories_${user.id}`;
        const cached = await AsyncStorage.getItem(cacheKey);
        const list: Category[] = cached ? JSON.parse(cached) : [];
        await AsyncStorage.setItem(cacheKey, JSON.stringify([...list, newCategory]));
      } catch {}
      return;
    }

    set({ loading: true });
    try {
      const { error } = await supabase
        .from('categories')
        .upsert({ id: newId, user_id: user.id, name, icon, color: assignedColor, is_default: false, kind }, { onConflict: 'id' });

      if (error) throw error;
      set((state) => ({
        categories: state.categories.map((c) => c.id === newId ? { ...c, pending: false } : c),
      }));
      await get().fetchCategories(true);
    } catch (e: unknown) {
      if (isNetworkFailure(e)) {
        await savePendingCatAdd(user.id, { id: newId, user_id: user.id, name, icon, color, kind });
        return;
      }
      set((state) => ({ categories: state.categories.filter((c) => c.id !== newId) }));
      if (__DEV__) console.error('Error adding category:', e);
      throw e;
    } finally {
      set({ loading: false });
    }
  },

  updateCategory: async (id, name, icon, color) => {
    const user = useAuthStore.getState().user;
    if (!user) return;

    const previousCategory = get().categories.find((c) => c.id === id);
    if (!previousCategory) return;

    // Optimistic update
    set((state) => ({
      categories: state.categories.map((c) => c.id === id ? { ...c, name, icon, color } : c),
    }));

    // If category is pending-add, just patch the pending-add queue entry
    if (previousCategory.pending) {
      const key = getPendingCatAddsKey(user.id);
      await changeStoredList<PendingCatAdd>(key, (list) => {
        const idx = list.findIndex((c) => c.id === id);
        if (idx < 0) return { next: null, result: undefined };
        const next = [...list];
        next[idx] = { ...next[idx], name, icon, color };
        return { next, result: undefined };
      });
      return;
    }

    if (useNetworkStore.getState().isOffline) {
      await savePendingCatUpdate(user.id, { id, name, icon, color });
      return;
    }

    set({ loading: true });
    try {
      const { error } = await supabase.from('categories').update({ name, icon, color }).eq('id', id);
      if (error) throw error;

      // Update cache directly (avoid full refetch round-trip)
      try {
        const cacheKey = `@arthik_cached_categories_${user.id}`;
        const cached = await AsyncStorage.getItem(cacheKey);
        if (cached) {
          const list: Category[] = JSON.parse(cached);
          await AsyncStorage.setItem(cacheKey,
            JSON.stringify(list.map((c) => c.id === id ? { ...c, name, icon, color } : c)));
        }
      } catch {}
    } catch (e: unknown) {
      if (isNetworkFailure(e)) {
        await savePendingCatUpdate(user.id, { id, name, icon, color });
        return;
      }
      set((state) => ({
        categories: state.categories.map((c) => c.id === id ? previousCategory : c),
      }));
      if (__DEV__) console.error('Error updating category:', e);
      throw e;
    } finally {
      set({ loading: false });
    }
  },

  deleteCategory: async (id) => {
    const user = useAuthStore.getState().user;
    if (!user) return;

    const previousCategory = get().categories.find((c) => c.id === id);
    if (!previousCategory) return;

    // Optimistic remove from local state
    set((state) => ({ categories: state.categories.filter((c) => c.id !== id) }));

    // Immediately clean up expense category_id references in local state
    if (categoryDeleteCallback) {
      categoryDeleteCallback(id);
    } else {
      try {
        const { useExpenseStore } = require('./expenseStore');
        const expStore = useExpenseStore.getState();
        if (expStore.expenses.some((e: { category_id?: string | null }) => e.category_id === id)) {
          useExpenseStore.setState((s: { expenses: Array<{ id: string; category_id?: string | null }> }) => ({
            expenses: s.expenses.map((e) => (e.category_id === id ? { ...e, category_id: null } : e)),
          }));
        }
      } catch (err) {
        if (__DEV__) console.log('Error syncing deleted category with expense store:', err);
      }
    }

    // If it was a pending-add category (never reached Supabase), just remove from the add queue.
    const wasPending = await tryRemovePendingCatAdd(user.id, id);
    if (wasPending) {
      try {
        const cacheKey = `@arthik_cached_categories_${user.id}`;
        const cached = await AsyncStorage.getItem(cacheKey);
        if (cached) {
          await AsyncStorage.setItem(cacheKey,
            JSON.stringify(JSON.parse(cached).filter((c: Category) => c.id !== id)));
        }
      } catch {}
      return;
    }

    if (useNetworkStore.getState().isOffline) {
      await savePendingCatDelete(user.id, id);
      return;
    }

    set({ loading: true });
    try {
      const { error } = await supabase.from('categories').delete().eq('id', id);
      if (error) throw error;

      // Update cache
      try {
        const cacheKey = `@arthik_cached_categories_${user.id}`;
        const cached = await AsyncStorage.getItem(cacheKey);
        if (cached) {
          await AsyncStorage.setItem(cacheKey,
            JSON.stringify(JSON.parse(cached).filter((c: Category) => c.id !== id)));
        }
      } catch {}
    } catch (e: unknown) {
      if (isNetworkFailure(e)) {
        await savePendingCatDelete(user.id, id);
        return;
      }
      set((state) => ({ categories: [...state.categories, previousCategory] }));
      if (__DEV__) console.error('Error deleting category:', e);
      throw e;
    } finally {
      set({ loading: false });
    }
  },

  syncPendingCategoryAdds: async () => {
    const userId = useAuthStore.getState().user?.id;
    if (!userId) return;
    const addsKey = getPendingCatAddsKey(userId);
    const adds = await getStoredList<PendingCatAdd>(addsKey);
    if (adds.length) {
      const synced: string[] = [];
      for (const cat of adds) {
        try {
          const { error } = await supabase.from('categories').upsert(
            { id: cat.id, user_id: cat.user_id, name: cat.name, icon: cat.icon, color: cat.color, is_default: false, kind: categoryKindOf(cat) },
            { onConflict: 'id', ignoreDuplicates: true }
          );
          if (!error) synced.push(cat.id);
        } catch {}
      }
      if (synced.length) {
        await removeFromStoredList<PendingCatAdd>(addsKey, (c) => synced.includes(c.id));
        set((s) => ({ categories: s.categories.map((c) => (synced.includes(c.id) ? { ...c, pending: false } : c)) }));
      }
    }
  },

  syncPendingCategories: async () => {
    const user = useAuthStore.getState().user;
    if (!user) return;
    const userId = user.id;

    // 1. Sync pending adds
    await get().syncPendingCategoryAdds();

    // 2. Sync pending updates
    const updsKey = getPendingCatUpdatesKey(userId);
    const upds = await getStoredList<PendingCatUpdate>(updsKey);
    if (upds.length) {
      const synced: string[] = [];
      for (const u of upds) {
        try {
          const { error } = await supabase.from('categories').update({ name: u.name, icon: u.icon, color: u.color }).eq('id', u.id);
          if (!error) synced.push(u.id);
        } catch {}
      }
      if (synced.length) await removeFromStoredList<PendingCatUpdate>(updsKey, (u) => synced.includes(u.id));
    }

    // 3. Sync pending deletes
    const delsKey = getPendingCatDeletesKey(userId);
    const dels = await getStoredList<string>(delsKey);
    if (dels.length) {
      const synced: string[] = [];
      for (const id of dels) {
        try {
          const { error } = await supabase.from('categories').delete().eq('id', id);
          if (!error) synced.push(id);
        } catch {}
      }
      if (synced.length) await removeFromStoredList<string>(delsKey, (id) => synced.includes(id));
    }

    // Refresh categories from server to get authoritative state
    if (!useNetworkStore.getState().isOffline) {
      await get().fetchCategories(true);
    }
  },
}));

registerStoreResetCallback(() => {
  useCategoryStore.getState().resetCategories();
});
