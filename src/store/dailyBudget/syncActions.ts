import type { StoreApi } from 'zustand';
import { syncAllowancePauses } from './allowancePauseSync';
import type { Expense } from '../expense/types';
import { getTodayDateStr, getUserCreatedAtLocalDate, isDailyOwnedDate, dailyCarryExtraFor, healZeroTodayAllowance, runWaterfall, computeMetrics, leftoverBeforeSwitch } from './metrics';
import { evaluateDayStatus, computeSpentByDate, computeSpentForDate, computeIncomeByDate, computeIncomeForDate, shouldIgnoreDuplicates } from '../../lib/budgetCalculations';
import { calculateBudgetStatus } from '../../money/budgetStatus';
import { overspendFundingBetweenDates } from '../../money/overspendFunding';
import { notifyLimit } from '../../lib/budgetAlerts';
import { getCurrentPeriodSummary } from '../../lib/budgetPeriods';
import { useAuthStore } from '../authStore';
import { hasDeficitCheckPending, clearDeficitCheckPending } from './deficitCheck';
import { getCurrentExpenses, areExpensesFreshFromServer } from './expenseBridge';
import { trackAbsence } from './absenceActions';
import { useNotificationStore } from '../notificationStore';
import { formatCurrency } from '../../lib/formatters';
import { settleCarryAmounts } from '../../lib/budgetPeriods';
import { savePendingPlanChangeOffline } from './pendingStorage';
import { balancePureDeficit } from './planActions';
import { applyScheduledNextDayBudget, applyScheduledPlanChanges, groupSpentByDate, collectPastDates, finalizeDailyRecords, finalizePeriods } from './rollover';
import { supabase } from '../../config/supabase';
import { readSettledInputs, reuseRecords, sameInputs } from './settledInputs';
import type { DailyBudgetState } from './types';

/** Inputs of the last run that changed nothing (see settledInputs.ts). Null = the next run must calculate. */
let settledSync: readonly unknown[] | null = null;
let settledRollover: readonly unknown[] | null = null;

/**
 * createSyncActions: actions of useDailyBudgetStore moved here verbatim (facade split, AGENTS.md 6.1).
 * They receive the store's own set / get, so they never import the store (no circular import).
 */
export const createSyncActions = (
  set: StoreApi<DailyBudgetState>['setState'],
  get: StoreApi<DailyBudgetState>['getState']
): Pick<DailyBudgetState, 'syncWithExpenses' | 'checkAndRollover' | 'uploadPendingDailyRecords'> => ({
  syncWithExpenses: (expenses: Expense[]) => {
    const todayStr = getTodayDateStr();
    const startState = get();
    const inputs = readSettledInputs(startState, expenses, todayStr);
    if (sameInputs(settledSync, inputs)) return;

    const records = { ...get().dailyRecords };

    const todaySpent = computeSpentForDate(expenses, todayStr);
    const todayEligibleIncome = computeIncomeForDate(expenses, todayStr);

    let todayRecord = records[todayStr];
    let hasTodayChanged = false;

    const isBudgetOn = get().isBudgetModeEnabled;
    const healedToday = healZeroTodayAllowance(get(), todayRecord, todayStr, todaySpent, todayEligibleIncome);

    if (!todayRecord) {
      const budget = isBudgetOn && get().isAutoRenew && get().dailyBudgetAmount > 0 && isDailyOwnedDate(get().planChanges, todayStr) ? get().dailyBudgetAmount + dailyCarryExtraFor(todayStr) : 0;
      const { saved } = evaluateDayStatus(budget, todaySpent, todayEligibleIncome);
      const effectiveSpendable = budget; // income is a separate pool, not allowance
      todayRecord = {
        date: todayStr,
        budget,
        spent: todaySpent,
        saved: isBudgetOn ? saved : 0,
        isFinalized: false,
        status: isBudgetOn ? (todaySpent > effectiveSpendable && effectiveSpendable > 0 ? 'missed' : 'active') : 'unknown',
      };
      hasTodayChanged = true;
    } else if (!isBudgetOn) {
      if (todayRecord.budget !== 0 || todayRecord.spent !== todaySpent || todayRecord.saved !== 0 || todayRecord.status !== 'unknown') {
        todayRecord = {
          ...todayRecord,
          budget: 0,
          spent: todaySpent,
          saved: 0,
          status: 'unknown',
        };
        hasTodayChanged = true;
      }
    } else if (todayRecord.budget > 0 && !todayRecord.isFinalized && !isDailyOwnedDate(get().planChanges, todayStr)) {
      // A weekly / monthly plan (or Pure Mode) owns today: no daily budget on this day.
      todayRecord = { ...todayRecord, budget: 0, spent: todaySpent, saved: 0, status: 'unknown' };
      hasTodayChanged = true;
    } else if (healedToday) {
      // FIN-16: Budget Mode + auto-save + a daily plan are on, but today's unfinalized record still says 0
      // (it was written while the day was in Pure Mode). Give the day its allowance. A paused allowance
      // (auto-save OFF) never gets here.
      todayRecord = healedToday;
      hasTodayChanged = true;
    } else {
      const { saved: newSaved } = evaluateDayStatus(todayRecord.budget, todaySpent, todayEligibleIncome);
      const effectiveSpendable = todayRecord.budget; // income is a separate pool, not allowance
      const newStatus =
        todaySpent > effectiveSpendable && effectiveSpendable > 0
          ? 'missed'
          : 'active';

      if (todayRecord.spent !== todaySpent || todayRecord.status !== newStatus || todayRecord.saved !== newSaved) {
        todayRecord = {
          ...todayRecord,
          spent: todaySpent,
          saved: newSaved,
          status: newStatus,
        };
        hasTodayChanged = true;
      }
    }
    records[todayStr] = todayRecord;

    // Check for smart alerts & trigger native phone notifications
    // Alerts follow the BUDGET (same as the Home card and the weekly / monthly alerts). Income is a separate
    // pool that only pays after the budget is used up, so it must not delay the "limit exceeded" alert.
    if (get().isBudgetModeEnabled && get().budgetCadence === 'daily' && todayRecord.budget > 0) {
      const spendable = todayRecord.budget;
      const todayBudgetStatus = calculateBudgetStatus(spendable, todaySpent);
      const ratio = todayBudgetStatus.budgetUsedRatio;
      const remaining = todayBudgetStatus.budgetLeftUnspent;
      if (ratio >= 1) {
        if (get().lastExceededNotifiedDate !== todayStr) {
          // Who paid the overspend comes from the money waterfall (WAT-001), never from a separate guess.
          const { coveredByIncome: incomeCovered, coveredByGullak: gullakCovered } = overspendFundingBetweenDates(
            runWaterfall({ records, expenses }),
            todayStr,
            todayStr
          );
          notifyLimit({
            id: `alert_exceeded_${todayStr}`,
            kind: 'exceeded',
            cadence: 'daily',
            spent: todaySpent,
            budget: spendable,
            remaining: 0,
            incomeCovered,
            gullakCovered,
            date: todayStr,
          });
          set({ lastExceededNotifiedDate: todayStr });
        }
      } else if (ratio >= 0.8) {
        if (get().lastWarningNotifiedDate !== todayStr) {
          notifyLimit({
            id: `alert_warning_80_${todayStr}`,
            kind: 'warning',
            cadence: 'daily',
            spent: todaySpent,
            budget: spendable,
            remaining,
            date: todayStr,
          });
          set({ lastWarningNotifiedDate: todayStr });
        }
      }
    } else if (get().isBudgetModeEnabled && (get().budgetCadence === 'weekly' || get().budgetCadence === 'monthly')) {
      const spentByDate = computeSpentByDate(expenses);
      const incomeByDate = computeIncomeByDate(expenses);
      const funded = runWaterfall({ records: reuseRecords(records, get().dailyRecords), expenses }).pools;
      const summary = getCurrentPeriodSummary(get().planChanges, spentByDate, todayStr, incomeByDate, funded);
      if (summary && summary.budget > 0) {
        const ratio = summary.spent / summary.budget;
        const periodKey = `${summary.cadence}_${summary.periodStart}`;

        if (ratio >= 1) {
          if (get().lastPeriodExceededKey !== periodKey) {
            // Who paid the overspend comes from the money waterfall (WAT-001), never from a separate guess.
            const { coveredByIncome: incomeCovered, coveredByGullak: gullakCovered } = overspendFundingBetweenDates(
              runWaterfall({ records, expenses }),
              summary.periodStart,
              summary.periodEnd
            );
            notifyLimit({
              id: `alert_exceeded_${periodKey}`,
              kind: 'exceeded',
              cadence: summary.cadence,
              spent: summary.spent,
              budget: summary.budget,
              remaining: 0,
              incomeCovered,
              gullakCovered,
              date: todayStr,
              periodKey,
            });
            set({ lastPeriodExceededKey: periodKey });
          }
        } else if (ratio >= 0.8) {
          if (get().lastPeriodWarningKey !== periodKey) {
            notifyLimit({
              id: `alert_warning_80_${periodKey}`,
              kind: 'warning',
              cadence: summary.cadence,
              spent: summary.spent,
              budget: summary.budget,
              remaining: summary.remaining,
              remainingDays: summary.remainingDays,
              date: todayStr,
              periodKey,
            });
            set({ lastPeriodWarningKey: periodKey });
          }
        }
      }
    }

    if (hasTodayChanged) {
      const metrics = computeMetrics(
        records,
        get().gullakDeposits,
        undefined,
        get().budgetPeriods,
        get().budgetCadence,
        undefined,
        expenses
      );
      set({ dailyRecords: records, ...metrics });
    }

    // Trigger rollover check
    get().checkAndRollover(expenses);
    settledSync = get() === startState ? inputs : null;
  },

  checkAndRollover: (expenses?: Expense[], skipRolloverNotification = false) => {
    const currentUser = useAuthStore.getState().user;
    // P0.1: Must not run or finalize before hydrateFromSupabase has completed for this user!
    if (!currentUser || get().hydratedForUserId !== currentUser.id) {
      return;
    }

    const todayStr = getTodayDateStr();
    const startState = get();
    const inputs = [
      ...readSettledInputs(startState, Array.isArray(expenses) ? expenses : getCurrentExpenses(), todayStr),
      skipRolloverNotification,
    ];
    if (sameInputs(settledRollover, inputs)) return;

    // PUR-001 on a cold start: the deficit check left by the start-up hydration runs ONCE, as soon as the expense
    // list comes from the server. The marker is cleared first, so it can never run twice. It runs before the
    // records are copied below, because adding the income re-enters this function.
    if (hasDeficitCheckPending(currentUser.id) && areExpensesFreshFromServer()) {
      void clearDeficitCheckPending(currentUser.id);
      if (get().isBudgetModeEnabled) {
        balancePureDeficit(get, todayStr, { excludeTodayAllowance: true });
      }
    }

    const listNow = Array.isArray(expenses) ? expenses : getCurrentExpenses();
    // Absence first: it decides which closed days count before they are finalized (rules 27-31).
    trackAbsence(set, get, todayStr, listNow, areExpensesFreshFromServer());

    if (areExpensesFreshFromServer()) {
      const settled = settleCarryAmounts(get().planChanges, todayStr, (before, plan) =>
        leftoverBeforeSwitch(get(), before, plan, listNow)
      );
      if (settled !== get().planChanges) {
        const changed = settled.filter((c) => !get().planChanges.includes(c));
        set({ planChanges: settled });
        void Promise.all(changed.map((c) => savePendingPlanChangeOffline(currentUser.id, c))).then(() =>
          get().syncPendingPlanChanges()
        );
      }
    }

    const records = { ...get().dailyRecords };
    let updated = false;

    applyScheduledNextDayBudget(get, set, todayStr);
    const planApplied = applyScheduledPlanChanges(get, set, todayStr);
    if (planApplied) {
      updated = true;
    }

    const resolvedExpenses = Array.isArray(expenses) ? expenses : getCurrentExpenses();

    // FIN-16: a scheduled switch to Budget Mode just matured. Today's record (written while the day was still in
    // Pure Mode) has budget 0, so give it the allowance here, on this pass's copy of the records, or the write at
    // the end of this function would put the zero back.
    if (planApplied) {
      const healed = healZeroTodayAllowance(
        get(),
        records[todayStr],
        todayStr,
        computeSpentForDate(resolvedExpenses, todayStr),
        computeIncomeForDate(resolvedExpenses, todayStr)
      );
      if (healed) {
        records[todayStr] = healed;
      }
    }

    const { spentByDate, incomeByDate } = groupSpentByDate(
      resolvedExpenses
    );

    const pastDates = collectPastDates(records, spentByDate, todayStr);

    const dailyResult = finalizeDailyRecords({
      get,
      set,
      currentUser,
      records,
      pastDates,
      spentByDate,
      incomeByDate,
      skipRolloverNotification,
    });
    if (dailyResult.updated) {
      updated = true;
    }

    const userCreatedAtStr = getUserCreatedAtLocalDate(currentUser?.created_at);

    const periodsResult = finalizePeriods({
      get,
      set,
      currentUser,
      todayStr,
      userCreatedAtStr,
      expenses: resolvedExpenses,
      spentByDate,
      incomeByDate,
      skipRolloverNotification,
    });
    if (periodsResult.updated) {
      updated = true;
    }

    // Compute savings metrics using shared helper
    const finalRecords = reuseRecords(records, get().dailyRecords);
    const metrics = computeMetrics(
      finalRecords,
      get().gullakDeposits,
      userCreatedAtStr,
      get().budgetPeriods,
      get().budgetCadence,
      undefined,
      resolvedExpenses
    );

    if (
      updated ||
      get().totalAccumulatedSavings !== metrics.totalAccumulatedSavings ||
      get().savingsStreak !== metrics.savingsStreak ||
      get().bestStreak !== metrics.bestStreak
    ) {
      set({
        dailyRecords: finalRecords,
        ...metrics,
      });
    }

    const before = get().gullakBeforeFix;
    if (before !== null && before !== undefined && areExpensesFreshFromServer()) {
      set({ gullakBeforeFix: null });
      if (get().isBudgetModeEnabled && Math.abs(before - metrics.totalAccumulatedSavings) >= 1) {
        useNotificationStore.getState().addNotification({
          id: 'gullak_calculation_fixed',
          title: 'We fixed a calculation',
          message: `Your Gullak is now ${formatCurrency(metrics.totalAccumulatedSavings)}. It showed ${formatCurrency(before)} before.`,
          type: 'general',
          data: { screen: 'Savings' },
        });
      }
    }
    settledRollover = get() === startState ? inputs : null;
  },

  uploadPendingDailyRecords: async () => {
    const currentUser = useAuthStore.getState().user;
    if (!currentUser) return;
    if (get().hydratedForUserId !== currentUser.id) return;

    const records = { ...get().dailyRecords };
    const dates = Object.keys(records);
    let hasUpdates = false;

    for (const d of dates) {
      const rec = records[d];
      if (rec && rec.isFinalized && rec.needsUpload) {
        const supabaseStatus =
          rec.status === 'unknown'
            ? 'unknown'
            : rec.saved > 0
            ? 'saved'
            : rec.status === 'even'
            ? 'even'
            : 'missed';

        const isInsertOnly = shouldIgnoreDuplicates(rec.status) && !rec.forceOverwrite;
        try {
          const { error } = await supabase
            .from('daily_savings_log')
            .upsert(
              {
                user_id: currentUser.id,
                date: d,
                amount_saved: rec.saved,
                spent_amount: rec.spent,
                status: supabaseStatus,
                budget_amount: rec.budget,
              },
              { onConflict: 'user_id,date', ignoreDuplicates: isInsertOnly }
            );

          if (!error) {
            records[d] = { ...rec, needsUpload: false, forceOverwrite: undefined };
            hasUpdates = true;
          }
        } catch {
          // Still offline
        }
      }
    }

    if (hasUpdates) {
      set({ dailyRecords: records });
    }

    // Also upload pending budget periods and pending plan changes
    await get().uploadPendingBudgetPeriods();
    await get().syncPendingPlanChanges();
    await syncAllowancePauses(currentUser.id);
  },
});
