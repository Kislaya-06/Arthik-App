import type { StoreApi } from 'zustand';
import { getTodayDateStr, computeMetrics } from './metrics';
import { round2 } from '../../lib/formatters';
import { useAuthStore } from '../authStore';
import type { GullakDepositSource, GullakDeposit } from './types';
import * as Crypto from 'expo-crypto';
import { useNetworkStore } from '../networkStore';
import { getPendingGullakAddsKey, getPendingGullakDeletesKey, getStoredList, savePendingGullakAdd, tryRemovePendingGullakAdd, savePendingGullakDelete, removeSyncedFromQueue, deletedGullakDeposits } from './pendingStorage';
import { supabase } from '../../config/supabase';
import { isNetworkFailure } from '../../lib/networkUtils';
import type { DailyBudgetState } from './types';

/**
 * createGullakActions: actions of useDailyBudgetStore moved here verbatim (facade split, AGENTS.md 6.1).
 * They receive the store's own set / get, so they never import the store (no circular import).
 */
export const createGullakActions = (
  set: StoreApi<DailyBudgetState>['setState'],
  get: StoreApi<DailyBudgetState>['getState']
): Pick<DailyBudgetState, 'addGullakDeposit' | 'removeGullakDeposit' | 'updateGullakDepositAmount' | 'syncPendingGullakDeposits'> => {
  const markSynced = (ids: string[]) =>
    set((s) => ({ gullakDeposits: s.gullakDeposits.map((d) => (ids.includes(d.id) ? { ...d, synced: true as const } : d)) }));

  return {
  addGullakDeposit: (amount: number, note?: string, source: GullakDepositSource = 'external') => {
    if (!amount || amount <= 0) return;
    const newDeposit: GullakDeposit = {
      id: Crypto.randomUUID(),
      amount: round2(amount),
      date: getTodayDateStr(),
      note: note?.trim() || undefined,
      source,
      created_at: new Date().toISOString(),
    };
    const deposits = [newDeposit, ...(get().gullakDeposits || [])];
    const metrics = computeMetrics(get().dailyRecords, deposits);
    set({ gullakDeposits: deposits, ...metrics });

    const userId = useAuthStore.getState().user?.id;
    if (!userId) return;

    const insertPayload = {
      id: newDeposit.id,
      user_id: userId,
      amount: newDeposit.amount,
      date: newDeposit.date,
      note: newDeposit.note || null,
      source: newDeposit.source,
      created_at: newDeposit.created_at,
    };

    if (useNetworkStore.getState().isOffline) {
      savePendingGullakAdd(userId, newDeposit);
      return;
    }

    supabase
      .from('gullak_deposits')
      .insert(insertPayload)
      .then(({ error }) => {
        if (error) {
          if (isNetworkFailure(error)) {
            savePendingGullakAdd(userId, newDeposit);
          } else if (__DEV__) {
            console.error('[dailyBudgetStore] Error inserting gullak_deposit:', error);
          }
        } else if (deletedGullakDeposits.has(newDeposit.id)) {
          savePendingGullakDelete(userId, newDeposit.id); // deleted while it was being saved
        } else {
          markSynced([newDeposit.id]);
        }
      });
  },

  removeGullakDeposit: (id: string) => {
    const deposits = (get().gullakDeposits || []).filter((d) => d.id !== id);
    const metrics = computeMetrics(get().dailyRecords, deposits);
    set({ gullakDeposits: deposits, ...metrics });

    const userId = useAuthStore.getState().user?.id;
    if (!userId) return;

    // Queue the delete BEFORE the request (and also for a queued add, which may be on its way to the server right
    // now). Until the server confirms, the queue keeps the deposit from coming back.
    deletedGullakDeposits.add(id);
    Promise.all([tryRemovePendingGullakAdd(userId, id), savePendingGullakDelete(userId, id)]).then(() => {
      if (useNetworkStore.getState().isOffline) return;

      supabase
        .from('gullak_deposits')
        .delete()
        .eq('id', id)
        .eq('user_id', userId)
        .then(({ error }) => {
          if (!error) {
            void removeSyncedFromQueue<string>(getPendingGullakDeletesKey(userId), (d) => d === id);
          } else if (__DEV__ && !isNetworkFailure(error)) {
            console.error('[dailyBudgetStore] Error deleting gullak_deposit:', error);
          }
        });
    });
  },

  updateGullakDepositAmount: (id: string, newAmount: number) => {
    const roundedAmount = round2(newAmount);
    if (roundedAmount <= 0) {
      get().removeGullakDeposit(id);
      return;
    }
    const deposits = (get().gullakDeposits || []).map((d) =>
      d.id === id ? { ...d, amount: roundedAmount } : d
    );
    const metrics = computeMetrics(get().dailyRecords, deposits);
    set({ gullakDeposits: deposits, ...metrics });

    const userId = useAuthStore.getState().user?.id;
    if (!userId) return;

    if (useNetworkStore.getState().isOffline) {
      return;
    }

    supabase
      .from('gullak_deposits')
      .update({ amount: roundedAmount })
      .eq('id', id)
      .eq('user_id', userId)
      .then(({ error }) => {
        if (error && __DEV__) {
          console.error('[dailyBudgetStore] Error updating gullak_deposit:', error);
        }
      });
  },

  syncPendingGullakDeposits: async () => {
    const userId = useAuthStore.getState().user?.id;
    if (!userId) return;

    // 1. Flush pending adds (upsert is idempotent if sync runs twice)
    const addsKey = getPendingGullakAddsKey(userId);
    const adds = await getStoredList<GullakDeposit>(addsKey);
    if (adds.length) {
      const synced: string[] = [];
      for (const d of adds) {
        try {
          const { error } = await supabase.from('gullak_deposits').upsert(
            {
              id: d.id,
              user_id: userId,
              amount: d.amount,
              date: d.date,
              note: d.note || null,
              source: d.source,
              created_at: d.created_at,
            },
            { onConflict: 'id', ignoreDuplicates: true }
          );
          if (!error) {
            synced.push(d.id);
            if (deletedGullakDeposits.has(d.id)) await savePendingGullakDelete(userId, d.id); // deleted while sending
          }
        } catch {}
      }
      if (synced.length) {
        await removeSyncedFromQueue<GullakDeposit>(addsKey, (d) => synced.includes(d.id));
        markSynced(synced);
      }
    }

    // 2. Flush pending deletes
    const delsKey = getPendingGullakDeletesKey(userId);
    const dels = await getStoredList<string>(delsKey);
    if (dels.length) {
      const synced: string[] = [];
      for (const id of dels) {
        try {
          const { error } = await supabase.from('gullak_deposits').delete().eq('id', id).eq('user_id', userId);
          if (!error) synced.push(id);
        } catch {}
      }
      if (synced.length) await removeSyncedFromQueue<string>(delsKey, (id) => synced.includes(id));
    }
  },
  };
};
