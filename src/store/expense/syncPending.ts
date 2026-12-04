import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../config/supabase';
import { isNetworkFailure } from '../../lib/networkUtils';
import { rememberExpenseCache } from '../../lib/expenseCacheMemo';
import { runExclusive } from '../../lib/queueLock';
import { stableStringify } from './pendingQueues';
import { useDailyBudgetStore } from '../dailyBudgetStore';
import { useCategoryStore } from '../categoryStore';
import {
  getPendingDeletesKey,
  getPendingStorageKey,
  getPendingUpdatesKey,
  getCachedStorageKey,
  getBackoffDelay,
  MAX_SYNC_RETRIES,
  isValidUUID,
  isCategoryAddPending,
  saveFailedSyncItem as saveFailedSyncItemToQueue,
  PendingDelete,
  PendingUpdate,
  FailedSyncItem,
} from './pendingQueues';
import type { Expense, StoreGet, StoreSet } from './types';
import type { ProfileSettingsPatch } from '../dailyBudget/types';
import { clearSentPendingSettings } from '../dailyBudget/pendingStorage';
import { inFlightAdds, settleInFlightAdd } from './saveGuards';
import { extraColumnsFor, storedTransactionClass } from './payload';

const saveFailedSyncItem = (
  userId: string,
  item: FailedSyncItem,
  set?: StoreSet
) =>
  saveFailedSyncItemToQueue(userId, item, (filtered) => {
    if (set) {
      set({ failedSyncItems: filtered });
    }
  });

export const syncPendingDeletes = async (userId: string, _get: StoreGet, set: StoreSet): Promise<void> => {
  const now = Date.now();
  // 1. Sync pending deletes first
  const deleteKey = getPendingDeletesKey(userId);
  const storedDeletes = await AsyncStorage.getItem(deleteKey);
  if (storedDeletes) {
    const rawList: (string | PendingDelete)[] = JSON.parse(storedDeletes);
    const deleteList: PendingDelete[] = rawList.map((item) =>
      typeof item === 'string'
        ? { id: item, retryCount: 0, lastRetryAt: 0 }
        : { id: item.id, retryCount: item.retryCount || 0, lastRetryAt: item.lastRetryAt || 0 }
    );

    const syncedDeleteIds = new Set<string>();
    const updatedDeletesMap = new Map<string, PendingDelete>();

    for (const item of deleteList) {
      const retries = item.retryCount || 0;
      // Exponential backoff check (P0.7)
      if (now - (item.lastRetryAt || 0) < getBackoffDelay(retries)) {
        continue;
      }

      try {
        const { error } = await supabase.from('expenses').delete().eq('id', item.id);
        if (error) {
          if (isNetworkFailure(error)) {
            const nextRetries = retries + 1;
            if (nextRetries >= MAX_SYNC_RETRIES) {
              syncedDeleteIds.add(item.id);
              await saveFailedSyncItem(userId, {
                id: item.id,
                type: 'delete',
                errorReason: 'Deletion failed after 5 network attempts',
                failedAt: new Date().toISOString(),
              }, set);
            } else {
              updatedDeletesMap.set(item.id, { id: item.id, retryCount: nextRetries, lastRetryAt: now });
            }
          } else {
            if (__DEV__) console.error(`[sync] Permanent failure deleting expense ${item.id}:`, error);
            syncedDeleteIds.add(item.id);
            await saveFailedSyncItem(userId, {
              id: item.id,
              type: 'delete',
              errorReason: error.message || 'Database rejected delete',
              failedAt: new Date().toISOString(),
            }, set);
          }
        } else {
          // Delete succeeded on server
          syncedDeleteIds.add(item.id);
        }
      } catch (e: unknown) {
        const err = e as { message?: string } | null;
        if (isNetworkFailure(e)) {
          const nextRetries = retries + 1;
          if (nextRetries >= MAX_SYNC_RETRIES) {
            syncedDeleteIds.add(item.id);
            await saveFailedSyncItem(userId, {
              id: item.id,
              type: 'delete',
              errorReason: 'Deletion failed after 5 attempts',
              failedAt: new Date().toISOString(),
            }, set);
          } else {
            updatedDeletesMap.set(item.id, { id: item.id, retryCount: nextRetries, lastRetryAt: now });
          }
        } else {
          syncedDeleteIds.add(item.id);
          await saveFailedSyncItem(userId, {
            id: item.id,
            type: 'delete',
            errorReason: err?.message || 'Unexpected delete failure',
            failedAt: new Date().toISOString(),
          }, set);
        }
      }
    }

    // P0.12: Re-read queue before saving so concurrently added items are not lost
    // (OPT-61: under the queue lock, so no other writer can slip in between the read and the write).
    await runExclusive(deleteKey, async () => {
      const freshDeletesStored = await AsyncStorage.getItem(deleteKey);
      const freshDeletesRaw: (string | PendingDelete)[] = freshDeletesStored ? JSON.parse(freshDeletesStored) : [];
      const freshDeletesList: PendingDelete[] = freshDeletesRaw.map((item) =>
        typeof item === 'string'
          ? { id: item, retryCount: 0, lastRetryAt: 0 }
          : { id: item.id, retryCount: item.retryCount || 0, lastRetryAt: item.lastRetryAt || 0 }
      );

      const finalDeletes = freshDeletesList
        .filter((d) => !syncedDeleteIds.has(d.id))
        .map((d) => updatedDeletesMap.get(d.id) || d);

      await AsyncStorage.setItem(deleteKey, JSON.stringify(finalDeletes));
    });
  }
};

export const syncPendingAdds = async (userId: string, _get: StoreGet, set: StoreSet): Promise<void> => {
  const now = Date.now();
  // 2. Sync pending additions (P0.4 UUID client-generated + upsert)
  const addKey = getPendingStorageKey(userId);
  const storedAdds = await AsyncStorage.getItem(addKey);
  if (storedAdds) {
    const pendingList: Expense[] = JSON.parse(storedAdds);
    const syncedAddIds = new Set<string>();
    const updatedAddsMap = new Map<string, { retryCount: number; lastRetryAt: number }>();
    // From now on an edit or delete of these rows is noted (`inFlightAdds`), so this send can not overwrite it.
    const trackedHere = pendingList.filter((e) => !inFlightAdds.has(e.id)).map((e) => e.id);
    trackedHere.forEach((id) => inFlightAdds.set(id, {}));

    for (const queued of pendingList) {
      const tracked = inFlightAdds.get(queued.id);
      if (tracked?.deleted) continue; // deleted since the list was read: out of the queue already
      const item: Expense = { ...queued, ...tracked?.lastUpdate };
      const retries = item.retryCount || 0;
      if (now - (item.lastRetryAt || 0) < getBackoffDelay(retries)) {
        continue;
      }

      // Check for invalid fake category IDs (e.g. '1' through '7') sitting in legacy queues
      if (item.category_id && !isValidUUID(item.category_id)) {
        if (__DEV__) console.warn(`[sync] Purging pending expense with invalid fake category_id: ${item.category_id}`);
        syncedAddIds.add(item.id);
        set((state) => ({ expenses: state.expenses.filter((e) => e.id !== item.id) }));
        await saveFailedSyncItem(userId, {
          id: item.id,
          type: 'add',
          expense: item,
          errorReason: 'Invalid category format (legacy placeholder category)',
          failedAt: new Date().toISOString(),
        }, set);
        continue;
      }

      try {
        const payload = {
          id: item.id,
          user_id: userId,
          amount: item.amount,
          note: item.note,
          payment_mode: item.payment_mode,
          expense_date: item.expense_date,
          type: item.type,
          category_id: item.category_id || null,
          // A queued 'reimbursement' from an older app version is plain income now (TXN-004).
          transaction_class: storedTransactionClass(item.transaction_class),
          transfer_rule_id: item.transfer_rule_id ?? null,
          // WAT-002: the money order is the order of entry, not the order of upload.
          created_at: item.created_at,
          ...extraColumnsFor(item),
        };

        // P0.4: upsert with onConflict: 'id', ignoreDuplicates: true
        let { data, error } = await supabase
          .from('expenses')
          .upsert(payload, { onConflict: 'id', ignoreDuplicates: true })
          .select()
          .maybeSingle(); // OPT-62: row already on the server (ignored duplicate) = success, not an error

        // Its category was made offline and is not on the server yet: wait for it instead of losing the category.
        if (error && !isNetworkFailure(error) && payload.category_id && retries + 1 < MAX_SYNC_RETRIES
          && (await isCategoryAddPending(userId, payload.category_id))) {
          updatedAddsMap.set(item.id, { retryCount: retries + 1, lastRetryAt: now });
          continue;
        }

        // If rejected by database and category_id was set, retry once with category_id: null
        // in case the category was deleted while offline. Real financial records must never be lost.
        if (error && !isNetworkFailure(error) && payload.category_id) {
          const fallbackPayload = { ...payload, category_id: null };
          const fallback = await supabase
            .from('expenses')
            .upsert(fallbackPayload, { onConflict: 'id', ignoreDuplicates: true })
            .select()
            .maybeSingle();
          if (!fallback.error) {
            error = null;
            data = fallback.data;
            item.category_id = null;
          }
        }

        if (error) {
          if (isNetworkFailure(error)) {
            const nextRetries = retries + 1;
            if (nextRetries >= MAX_SYNC_RETRIES) {
              syncedAddIds.add(item.id);
              set((state) => ({ expenses: state.expenses.filter((e) => e.id !== item.id) }));
              await saveFailedSyncItem(userId, {
                id: item.id,
                type: 'add',
                expense: item,
                errorReason: 'Sync failed after 5 network attempts',
                failedAt: new Date().toISOString(),
              }, set);
            } else {
              updatedAddsMap.set(item.id, { retryCount: nextRetries, lastRetryAt: now });
            }
          } else {
            if (__DEV__) console.error(`[sync] Permanent failure saving expense ${item.id}:`, error);
            syncedAddIds.add(item.id);
            set((state) => ({ expenses: state.expenses.filter((e) => e.id !== item.id) }));
            await saveFailedSyncItem(userId, {
              id: item.id,
              type: 'add',
              expense: item,
              errorReason: error.message || 'Database rejected transaction',
              failedAt: new Date().toISOString(),
            }, set);
          }
        } else {
          // Successfully upserted
          syncedAddIds.add(item.id);
          const changed = !!inFlightAdds.get(item.id)?.lastUpdate;
          const confirmedRecord = data || item;
          // An edit made while it was being sent stays on screen; the queued update sends it next.
          set((state) => ({
            expenses: state.expenses.map((e) =>
              // `pending: false` = the first save already confirmed it, and it may have been edited since.
              e.id === item.id && e.pending !== false ? { ...(changed ? e : confirmedRecord), pending: false } : e
            ),
          }));
          await settleInFlightAdd(userId, item.id);
        }
      } catch (e: unknown) {
        const err = e as { message?: string } | null;
        if (isNetworkFailure(e)) {
          const nextRetries = retries + 1;
          if (nextRetries >= MAX_SYNC_RETRIES) {
            syncedAddIds.add(item.id);
            set((state) => ({ expenses: state.expenses.filter((e) => e.id !== item.id) }));
            await saveFailedSyncItem(userId, {
              id: item.id,
              type: 'add',
              expense: item,
              errorReason: 'Sync failed after 5 network attempts',
              failedAt: new Date().toISOString(),
            }, set);
          } else {
            updatedAddsMap.set(item.id, { retryCount: nextRetries, lastRetryAt: now });
          }
        } else {
          syncedAddIds.add(item.id);
          set((state) => ({ expenses: state.expenses.filter((e) => e.id !== item.id) }));
          await saveFailedSyncItem(userId, {
            id: item.id,
            type: 'add',
            expense: item,
            errorReason: err?.message || 'Unexpected sync failure',
            failedAt: new Date().toISOString(),
          }, set);
        }
      }
    }

    // P0.12: Concurrency-safe queue update (OPT-61: under the queue lock)
    await runExclusive(addKey, async () => {
      const freshAddsStored = await AsyncStorage.getItem(addKey);
      const freshAddsList: Expense[] = freshAddsStored ? JSON.parse(freshAddsStored) : [];
      const finalAdds = freshAddsList
        .filter((e) => !syncedAddIds.has(e.id))
        .map((e) => ({ ...e, ...updatedAddsMap.get(e.id) }));

      await AsyncStorage.setItem(addKey, JSON.stringify(finalAdds));
    });
    trackedHere.forEach((id) => inFlightAdds.delete(id));
  }
};

export const syncPendingUpdates = async (userId: string, _get: StoreGet, set: StoreSet): Promise<void> => {
  const now = Date.now();
  // 3. Sync pending updates
  const updateKey = getPendingUpdatesKey(userId);
  const storedUpdates = await AsyncStorage.getItem(updateKey);
  if (storedUpdates) {
    const updateList: PendingUpdate[] = JSON.parse(storedUpdates);
    const syncedUpdateIds = new Set<string>();
    const updatedUpdatesMap = new Map<string, PendingUpdate>();
    // OPT-61: what was actually sent for each update the server accepted. If the queued entry was changed while
    // we were sending (a newer edit merged in), it is kept so the newer values are sent next time.
    const sentPayloadById = new Map<string, string>();

    for (const upd of updateList) {
      const retries = upd.retryCount || 0;
      if (now - (upd.lastRetryAt || 0) < getBackoffDelay(retries)) {
        continue;
      }

      if (upd.payload?.category_id && !isValidUUID(upd.payload.category_id)) {
        if (__DEV__) console.warn(`[sync] Dropping pending update with invalid category_id: ${upd.payload.category_id}`);
        syncedUpdateIds.add(upd.id);
        await saveFailedSyncItem(userId, {
          id: upd.id,
          type: 'update',
          expense: upd.payload, // what Retry sends again
          errorReason: 'Invalid category identifier format',
          failedAt: new Date().toISOString(),
        }, set);
        continue;
      }

      try {
        let { error } = await supabase
          .from('expenses')
          .update(upd.payload)
          .eq('id', upd.id);

        if (error && !isNetworkFailure(error) && upd.payload.category_id && retries + 1 < MAX_SYNC_RETRIES
          && (await isCategoryAddPending(userId, upd.payload.category_id))) {
          updatedUpdatesMap.set(upd.id, { ...upd, retryCount: retries + 1, lastRetryAt: now });
          continue;
        }

        // If rejected by database and category_id was set, retry once with category_id: null
        if (error && !isNetworkFailure(error) && upd.payload.category_id) {
          const fallback = await supabase
            .from('expenses')
            .update({ ...upd.payload, category_id: null })
            .eq('id', upd.id);
          if (!fallback.error) {
            error = null;
          }
        }

        if (error) {
          if (isNetworkFailure(error)) {
            const nextRetries = retries + 1;
            if (nextRetries >= MAX_SYNC_RETRIES) {
              syncedUpdateIds.add(upd.id);
              await saveFailedSyncItem(userId, {
                id: upd.id,
                type: 'update',
                expense: upd.payload, // what Retry sends again
                errorReason: 'Update sync failed after 5 network attempts',
                failedAt: new Date().toISOString(),
              }, set);
            } else {
              updatedUpdatesMap.set(upd.id, { ...upd, retryCount: nextRetries, lastRetryAt: now });
            }
          } else {
            if (__DEV__) console.error(`[sync] Permanent failure updating expense ${upd.id}:`, error);
            syncedUpdateIds.add(upd.id);
            await saveFailedSyncItem(userId, {
              id: upd.id,
              type: 'update',
              expense: upd.payload, // what Retry sends again
              errorReason: error.message || 'Database rejected update',
              failedAt: new Date().toISOString(),
            }, set);
          }
        } else {
          syncedUpdateIds.add(upd.id);
          sentPayloadById.set(upd.id, stableStringify(upd.payload));
        }
      } catch (e: unknown) {
        const err = e as { message?: string } | null;
        if (isNetworkFailure(e)) {
          const nextRetries = retries + 1;
          if (nextRetries >= MAX_SYNC_RETRIES) {
            syncedUpdateIds.add(upd.id);
            await saveFailedSyncItem(userId, {
              id: upd.id,
              type: 'update',
              expense: upd.payload, // what Retry sends again
              errorReason: 'Update sync failed after 5 attempts',
              failedAt: new Date().toISOString(),
            }, set);
          } else {
            updatedUpdatesMap.set(upd.id, { ...upd, retryCount: nextRetries, lastRetryAt: now });
          }
        } else {
          syncedUpdateIds.add(upd.id);
          await saveFailedSyncItem(userId, {
            id: upd.id,
            type: 'update',
            expense: upd.payload, // what Retry sends again
            errorReason: err?.message || 'Unexpected update sync failure',
            failedAt: new Date().toISOString(),
          }, set);
        }
      }
    }

    // P0.12: Concurrency-safe queue update (OPT-61: under the queue lock)
    await runExclusive(updateKey, async () => {
      const freshUpdatesStored = await AsyncStorage.getItem(updateKey);
      const freshUpdatesList: PendingUpdate[] = freshUpdatesStored ? JSON.parse(freshUpdatesStored) : [];
      const finalUpdates = freshUpdatesList
        .filter((u) => {
          if (!syncedUpdateIds.has(u.id)) return true;
          const sent = sentPayloadById.get(u.id);
          // Changed while sending → keep it (the newer values still have to reach the server).
          return sent !== undefined && stableStringify(u.payload) !== sent;
        })
        .map((u) => {
          // Only the retry counters: the payload may hold a newer edit.
          const retried = updatedUpdatesMap.get(u.id);
          return retried ? { ...u, retryCount: retried.retryCount, lastRetryAt: retried.lastRetryAt } : u;
        });

      await AsyncStorage.setItem(updateKey, JSON.stringify(finalUpdates));
    });
  }
};

export const flushSideQueues = async (userId: string, get: StoreGet): Promise<void> => {
  // 4. Flush pending budget settings (P0.13)
  try {
    const settingsKey = `@arthik_pending_settings_${userId}`;
    const storedSettings = await AsyncStorage.getItem(settingsKey);
    if (storedSettings) {
      const patch = JSON.parse(storedSettings) as ProfileSettingsPatch;
      // Any queued profile setting is sent (weekly / monthly amount, cadence and mode too, not only the daily ones).
      if (Object.keys(patch).length > 0) {
        const { error } = await supabase.from('profiles').update(patch).eq('id', userId);
        if (!error) {
          // Only the values that were sent are removed; a setting changed while the request was in flight stays queued.
          await clearSentPendingSettings(userId, patch);
        }
      }
    }
  } catch (settingsErr) {
    if (__DEV__) console.log('Error syncing pending settings:', settingsErr);
  }

  // 5. Upload pending daily savings records (P0.14)
  await useDailyBudgetStore.getState().uploadPendingDailyRecords();

  // 6. Sync pending gullak deposits
  await useDailyBudgetStore.getState().syncPendingGullakDeposits().catch((e) => {
    if (__DEV__) console.log('[sync] Error syncing gullak deposits:', e);
  });

  // 7. Sync pending category mutations (new categories went before the expenses, see syncPendingExpenses)
  await useCategoryStore.getState().syncPendingCategories().catch((e) => {
    if (__DEV__) console.log('[sync] Error syncing categories:', e);
  });

  // 8. Flush pending profile patch (name / avatar; budget settings already handled in step 4)
  try {
    const profileKey = `@arthik_pending_profile_${userId}`;
    const storedPatch = await AsyncStorage.getItem(profileKey);
    if (storedPatch) {
      const { error } = await supabase.from('profiles').update(JSON.parse(storedPatch)).eq('id', userId);
      if (!error) await AsyncStorage.removeItem(profileKey);
    }
  } catch (profileErr) {
    if (__DEV__) console.log('[sync] Error syncing profile:', profileErr);
  }

  // Cache updated confirmed expenses for offline resiliency
  const confirmedExpenses = get().expenses.filter((e) => !e.pending && !e.id.startsWith('temp_'));
  const confirmedCacheKey = getCachedStorageKey(userId);
  const confirmedCacheJson = JSON.stringify(confirmedExpenses);
  await AsyncStorage.setItem(confirmedCacheKey, confirmedCacheJson);
  rememberExpenseCache(confirmedCacheKey, confirmedCacheJson); // keep the skip-identical-write memory honest
  useDailyBudgetStore.getState().syncWithExpenses(get().expenses);
};
