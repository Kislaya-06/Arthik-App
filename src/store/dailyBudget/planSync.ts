import { supabase } from '../../config/supabase';
import { useAuthStore } from '../authStore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { runExclusive } from '../../lib/queueLock';
import type { BudgetPlanChange, BudgetPeriodRecord } from '../../types';
import type { DailyBudgetState } from './types';
import { getPendingPlanChangesKey, getPendingPlanCutKey, getPendingBudgetPeriodsKey, getStoredList, removeSyncedFromQueue } from './pendingStorage';

/**
 * The server row of a finished week / month. Without `id`: the phone's key (`weekly_2026-03-09`) is not a UUID, so the
 * server makes its own id and one period stays one row through `user_id, cadence, active_start`.
 */
export const budgetPeriodRow = (userId: string, p: BudgetPeriodRecord) => ({
  user_id: userId,
  cadence: p.cadence,
  period_start: p.periodStart,
  period_end: p.periodEnd,
  active_start: p.activeStart,
  active_end: p.activeEnd,
  budget_amount: p.budgetAmount,
  spent_amount: p.spentAmount,
  amount_saved: p.amountSaved,
  status: p.status,
  is_prorated: p.isProrated,
  carry_mode: p.carryMode || null,
  carried_over_amount: p.carriedOverAmount || 0,
  created_at: p.createdAt || new Date().toISOString(),
});

export async function uploadPendingBudgetPeriods(
  _get?: () => DailyBudgetState
): Promise<void> {
  const currentUser = useAuthStore.getState().user;
  if (!currentUser) return;
  const key = getPendingBudgetPeriodsKey(currentUser.id);
  const list = await getStoredList<BudgetPeriodRecord>(key);
  if (list.length === 0) return;

  const sent = new Set<string>(); // whole rows: one that was recalculated while it was being sent stays queued
  for (const p of list) {
    try {
      const { error } = await supabase.from('budget_periods').upsert(
        budgetPeriodRow(currentUser.id, p),
        { onConflict: 'user_id,cadence,active_start' }
      );
      if (!error) sent.add(JSON.stringify(p));
    } catch {}
  }
  if (sent.size > 0) {
    await removeSyncedFromQueue<BudgetPeriodRecord>(key, (p) => sent.has(JSON.stringify(p)));
  }
}

// One run at a time: the delete below must never land after a newer run has uploaded its rows.
let lastSync: Promise<void> = Promise.resolve();

export function syncPendingPlanChanges(_get?: () => DailyBudgetState): Promise<void> {
  lastSync = lastSync.then(sendPendingPlanChanges, sendPendingPlanChanges);
  return lastSync;
}

/** Deletes the cancelled rows first. False = not confirmed: nothing may be uploaded yet. */
async function sendPlanCut(userId: string): Promise<boolean> {
  const cutKey = getPendingPlanCutKey(userId);
  const cut = await AsyncStorage.getItem(cutKey);
  if (!cut) return true;
  try {
    const { error } = await supabase
      .from('budget_plan_changes')
      .delete()
      .eq('user_id', userId)
      .gt('effective_from', cut.split(' ')[0]);
    if (error) return false;
  } catch {
    return false;
  }
  await runExclusive(getPendingPlanChangesKey(userId), async () => {
    // A newer cancel has its own token and is sent by the next run.
    if ((await AsyncStorage.getItem(cutKey)) === cut) await AsyncStorage.removeItem(cutKey);
  });
  return true;
}

async function sendPendingPlanChanges(): Promise<void> {
  const currentUser = useAuthStore.getState().user;
  if (!currentUser) return;
  if (!(await sendPlanCut(currentUser.id))) return;
  const key = getPendingPlanChangesKey(currentUser.id);
  const list = await getStoredList<BudgetPlanChange>(key);
  if (list.length === 0) return;

  const syncedIds: string[] = [];
  for (const c of list) {
    try {
      const { error } = await supabase.from('budget_plan_changes').upsert(
        {
          id: c.id,
          user_id: currentUser.id,
          effective_from: c.effectiveFrom,
          is_enabled: c.isEnabled,
          cadence: c.cadence,
          amount: c.amount,
          carry_mode: c.carryMode || null,
          carried_over_amount: c.carriedOverAmount || 0,
          created_at: c.createdAt || new Date().toISOString(),
        },
        { onConflict: 'user_id,effective_from' }
      );
      if (!error) syncedIds.push(c.id);
    } catch {}
  }
  if (syncedIds.length > 0) {
    await removeSyncedFromQueue<BudgetPlanChange>(key, (c) => syncedIds.includes(c.id));
  }
}
