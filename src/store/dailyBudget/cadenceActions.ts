import * as Crypto from 'expo-crypto';
import { round2 } from '../../lib/formatters';
import { supabase } from '../../config/supabase';
import { useAuthStore } from '../authStore';
import { computeEffectiveFrom, getPeriodBounds, getNextPeriodStart, upsertAmountChange, getDateOwner, resolvePlanForDate } from '../../lib/budgetPeriods';
import { oldBudgetEndsBefore } from '../../lib/cadenceSwitch';
import type { BudgetCadence, BudgetPlanChange } from '../../types';
import type { DailyBudgetState } from './types';
import { savePendingSettingsOffline, clearPendingSettingsOffline, savePendingPlanChangeOffline, replacePendingPlanChangesAfter, queuePlanRow } from './pendingStorage';
import { getTodayDateStr, computeMetrics } from './metrics';

export function handleSetBudgetCadence(
  get: () => DailyBudgetState,
  set: (partial: Partial<DailyBudgetState> | ((state: DailyBudgetState) => Partial<DailyBudgetState>)) => void,
  cadence: BudgetCadence,
  options?: Parameters<DailyBudgetState['setBudgetCadence']>[1]
): void {
  const todayStr = getTodayDateStr();
  const currentUser = useAuthStore.getState().user;
  const changes = get().planChanges;
  const currentOwner = getDateOwner(changes, todayStr);
  const earliest = computeEffectiveFrom('cadence_switch', todayStr, { currentOwner });
  const effectiveFrom = options?.startsOn && options.startsOn > earliest ? options.startsOn : earliest;

  const amount =
    options?.amount !== undefined
      ? Math.max(0, round2(options.amount))
      : cadence === 'weekly'
      ? get().weeklyBudgetAmount
      : cadence === 'monthly'
      ? get().monthlyBudgetAmount
      : get().dailyBudgetAmount;

  // Only money that REALLY exists in the running budget can be carried. A daily day (or Pure Mode) has none:
  // today's unused daily money goes to Gullak tonight, so carrying it as well would count it twice. A weekly /
  // monthly budget that ends by itself right before the switch is saved too.
  const endsByItself = currentOwner !== 'paused' && oldBudgetEndsBefore(currentOwner, effectiveFrom);
  const carryable = endsByItself ? 0 : get().getCarryableAmount();
  const wantedCarry = Number(options?.carriedOverAmount) || 0;
  const carried = carryable > 0 && wantedCarry > 0 ? round2(Math.min(wantedCarry, carryable)) : 0;
  // The week / month that will run before a later start is not here yet: its leftover is settled at that midnight.
  const settledLater =
    !endsByItself &&
    (currentOwner === 'weekly' || currentOwner === 'monthly') &&
    getPeriodBounds(currentOwner, todayStr).end < effectiveFrom;
  const carryMode = carried > 0 || settledLater ? options?.carryMode : undefined;

  const bounds = getPeriodBounds(cadence, effectiveFrom);
  const firstAmount =
    cadence !== 'daily' && bounds.start < effectiveFrom && options?.firstAmount !== undefined
      ? Math.max(0, round2(options.firstAmount))
      : amount;
  const row = (from: string, rowAmount: number, carry: number): BudgetPlanChange => ({
    id: Crypto.randomUUID(),
    userId: currentUser?.id || '',
    effectiveFrom: from,
    isEnabled: get().isBudgetModeEnabled,
    cadence,
    amount: rowAmount,
    carryMode,
    carriedOverAmount: carryMode && carry > 0 ? carry : undefined,
    createdAt: new Date().toISOString(),
  });
  const rows = [row(effectiveFrom, firstAmount, settledLater ? 0 : carried)];
  if (firstAmount !== amount && cadence !== 'daily') {
    // "Only the days left": the normal amount starts with the next week / month. Carried money that is still left goes on.
    rows.push(row(getNextPeriodStart(cadence, bounds.start), amount, settledLater ? 0 : Math.max(0, round2(carried - firstAmount))));
  }

  // One planned switch at a time: the new one replaces everything planned after today.
  const updatedChanges = [...changes.filter((c) => c.effectiveFrom <= todayStr && c.effectiveFrom < effectiveFrom), ...rows];
  const startsNow = effectiveFrom <= todayStr;

  // Until it starts, the running budget stays the running budget (the rollover changes the cadence on that day).
  set({
    ...(startsNow ? { budgetCadence: cadence } : {}),
    ...(options?.amount === undefined
      ? {}
      : cadence === 'weekly'
      ? { weeklyBudgetAmount: amount }
      : cadence === 'monthly'
      ? { monthlyBudgetAmount: amount }
      : { dailyBudgetAmount: amount }),
    planChanges: updatedChanges,
  });
  set(computeMetrics(get().dailyRecords, get().gullakDeposits, undefined, get().budgetPeriods, get().budgetCadence));

  if (currentUser) {
    const patch = {
      ...(startsNow ? { budget_cadence: cadence } : {}),
      ...(options?.amount === undefined
        ? {}
        : cadence === 'weekly'
        ? { weekly_budget: amount }
        : cadence === 'monthly'
        ? { monthly_budget: amount }
        : { daily_budget: amount }),
    };
    const keys = Object.keys(patch) as (keyof typeof patch)[];
    if (keys.length > 0) {
      savePendingSettingsOffline(currentUser.id, patch);
      supabase
        .from('profiles')
        .update(patch)
        .eq('id', currentUser.id)
        .then(({ error }) => {
          if (!error) clearPendingSettingsOffline(currentUser.id, keys);
        });
    }

    const droppedRows = changes.some((c) => c.effectiveFrom > todayStr);
    (droppedRows
      ? replacePendingPlanChangesAfter(currentUser.id, todayStr, rows)
      : Promise.all(rows.map((r) => savePendingPlanChangeOffline(currentUser.id, r)))
    )
      .then(() => get().syncPendingPlanChanges())
      .catch(() => {});
  }
}

export function handleSetWeeklyBudget(
  get: () => DailyBudgetState,
  set: (partial: Partial<DailyBudgetState> | ((state: DailyBudgetState) => Partial<DailyBudgetState>)) => void,
  amount: number,
  options?: { immediate?: boolean }
): void {
  const cleanAmount = Math.max(0, round2(amount));
  const todayStr = getTodayDateStr();
  const currentUser = useAuthStore.getState().user;
  const bounds = getPeriodBounds('weekly', todayStr);
  const currentPlan = resolvePlanForDate(get().planChanges, todayStr);

  let effectiveFrom: string;
  if (options?.immediate) {
    if (currentPlan && currentPlan.cadence === 'weekly' && currentPlan.effectiveFrom >= bounds.start) {
      effectiveFrom = currentPlan.effectiveFrom;
    } else {
      effectiveFrom = bounds.start <= todayStr ? bounds.start : todayStr;
    }
  } else {
    effectiveFrom = computeEffectiveFrom('weekly_amount', todayStr);
  }

  const previousChanges = get().planChanges;
  let updatedChanges = previousChanges;
  let keptChanges: BudgetPlanChange[] = [];
  let newChange: BudgetPlanChange | null = null;

  if (get().budgetCadence === 'weekly' && get().isBudgetModeEnabled) {
    newChange = {
      id: Crypto.randomUUID(),
      userId: currentUser?.id || '',
      effectiveFrom,
      isEnabled: true,
      cadence: 'weekly',
      amount: cleanAmount,
      createdAt: new Date().toISOString(),
    };
    // A switch that waits for a later day stays. If it starts first, this amount would never run: no row.
    const next = upsertAmountChange(updatedChanges, newChange, todayStr);
    if (next) {
      updatedChanges = next.changes;
      keptChanges = next.kept;
    } else {
      newChange = null;
    }
  }

  set({
    weeklyBudgetAmount: cleanAmount,
    planChanges: updatedChanges,
  });

  if (currentUser) {
    savePendingSettingsOffline(currentUser.id, { weekly_budget: cleanAmount });
    if (newChange) {
      queuePlanRow(currentUser.id, previousChanges, newChange, keptChanges);
    }

    supabase
      .from('profiles')
      .update({ weekly_budget: cleanAmount })
      .eq('id', currentUser.id)
      .then(({ error }) => {
        if (!error) {
          clearPendingSettingsOffline(currentUser.id, ['weekly_budget']);
        }
      });

    if (newChange) {
      supabase
        .from('budget_plan_changes')
        .upsert(
          {
            id: newChange.id,
            user_id: currentUser.id,
            effective_from: newChange.effectiveFrom,
            is_enabled: newChange.isEnabled,
            cadence: newChange.cadence,
            amount: newChange.amount,
            created_at: newChange.createdAt,
          },
          { onConflict: 'user_id,effective_from' }
        )
        .then(({ error }) => {
          if (!error) {
            get().syncPendingPlanChanges();
          }
        });
    }
  }
}

export function handleSetMonthlyBudget(
  get: () => DailyBudgetState,
  set: (partial: Partial<DailyBudgetState> | ((state: DailyBudgetState) => Partial<DailyBudgetState>)) => void,
  amount: number,
  options?: { immediate?: boolean }
): void {
  const cleanAmount = Math.max(0, round2(amount));
  const todayStr = getTodayDateStr();
  const currentUser = useAuthStore.getState().user;
  const bounds = getPeriodBounds('monthly', todayStr);
  const currentPlan = resolvePlanForDate(get().planChanges, todayStr);

  let effectiveFrom: string;
  if (options?.immediate) {
    if (currentPlan && currentPlan.cadence === 'monthly' && currentPlan.effectiveFrom >= bounds.start) {
      effectiveFrom = currentPlan.effectiveFrom;
    } else {
      effectiveFrom = bounds.start <= todayStr ? bounds.start : todayStr;
    }
  } else {
    effectiveFrom = computeEffectiveFrom('monthly_amount', todayStr);
  }

  const previousChanges = get().planChanges;
  let updatedChanges = previousChanges;
  let keptChanges: BudgetPlanChange[] = [];
  let newChange: BudgetPlanChange | null = null;

  if (get().budgetCadence === 'monthly' && get().isBudgetModeEnabled) {
    newChange = {
      id: Crypto.randomUUID(),
      userId: currentUser?.id || '',
      effectiveFrom,
      isEnabled: true,
      cadence: 'monthly',
      amount: cleanAmount,
      createdAt: new Date().toISOString(),
    };
    // A switch that waits for a later day stays. If it starts first, this amount would never run: no row.
    const next = upsertAmountChange(updatedChanges, newChange, todayStr);
    if (next) {
      updatedChanges = next.changes;
      keptChanges = next.kept;
    } else {
      newChange = null;
    }
  }

  set({
    monthlyBudgetAmount: cleanAmount,
    planChanges: updatedChanges,
  });

  if (currentUser) {
    savePendingSettingsOffline(currentUser.id, { monthly_budget: cleanAmount });
    if (newChange) {
      queuePlanRow(currentUser.id, previousChanges, newChange, keptChanges);
    }

    supabase
      .from('profiles')
      .update({ monthly_budget: cleanAmount })
      .eq('id', currentUser.id)
      .then(({ error }) => {
        if (!error) {
          clearPendingSettingsOffline(currentUser.id, ['monthly_budget']);
        }
      });

    if (newChange) {
      supabase
        .from('budget_plan_changes')
        .upsert(
          {
            id: newChange.id,
            user_id: currentUser.id,
            effective_from: newChange.effectiveFrom,
            is_enabled: newChange.isEnabled,
            cadence: newChange.cadence,
            amount: newChange.amount,
            created_at: newChange.createdAt,
          },
          { onConflict: 'user_id,effective_from' }
        )
        .then(({ error }) => {
          if (!error) {
            get().syncPendingPlanChanges();
          }
        });
    }
  }
}
