/**
 * monthlyInsightsUtils.ts
 *
 * Pure, framework-free calculation engine for Arthik Monthly Insights.
 * Handles:
 * - Monthly spend aggregation & pacing (28, 29, 30, 31-day months)
 * - Effective monthly budget calculation with mid-month registration proration
 * - Fair Day-Matched Month-to-Date (MTD) comparisons vs full-month comparisons
 * - Monthly Gullak savings aggregation (with strict deduplication of auto-rollovers)
 * - Largest Single Outflow detection & percentage weight
 * - Month-over-month Category Shift detection with Primary Driver fallback
 * - Peak Outflow Week calculation with distribution variance checks
 *
 * Invariant: Real money only. Pure functions only. No React or side-effects.
 */

import { parseISO } from 'date-fns/parseISO';
import { differenceInCalendarDays } from 'date-fns/differenceInCalendarDays';
import { addDays } from 'date-fns/addDays';
import { getDaysInMonth } from 'date-fns/getDaysInMonth';
import { sumSpendingBetweenDateKeys, sumTotalsBetweenDateKeys, buildLedgerEntries } from '../money/ledger';
import { addDaysToDateKey, isDateKeyWithin } from '../money/dateKeys';
import { budgetAllowedBetweenDates, allowanceFromHistory, AllowanceHistory } from '../money/budgetAllowance';
import { calculateBudgetStatus } from '../money/budgetStatus';
import { periodSavedDateKey } from '../money/gullakSaved';
import { round2, formatAmountWithCommas, formatSignedPercent } from './formatters';
import { ExpenseLike, toDateStr, isDateInBounds, overWithinIncomeText, UNCATEGORISED_NAME } from './insightsCommon';
import type { DailyRecord, GullakDeposit } from '../store/dailyBudgetStore';
import type { Category } from '../store/categoryStore';
import type { BudgetCadence, BudgetPeriodRecord } from '../types';

export { ExpenseLike };

export interface MonthInterval {
  start: Date;
  end: Date;
}

// ─── 1. Monthly Spend Aggregation ─────────────────────────────────────────────

/**
 * Computes total monthly outflow for non-income transactions within the month interval.
 */
export function computeMonthlySpend(
  expenses: ExpenseLike[],
  _categories: Category[],
  monthInterval: MonthInterval,
  spentTotalsByDate?: Record<string, number>
): number {
  if (spentTotalsByDate) {
    return sumTotalsBetweenDateKeys(spentTotalsByDate, toDateStr(monthInterval.start), toDateStr(monthInterval.end));
  }
  return sumSpendingBetweenDateKeys(expenses, toDateStr(monthInterval.start), toDateStr(monthInterval.end));
}

// ─── 2. Effective Monthly Budget & Budget Health ───────────────────────────────

/**
 * Computes the user's active monthly budget across Daily, Weekly, and Monthly cadences.
 * Correctly prorates for users who registered mid-month.
 */
export function computeEffectiveMonthBudget(
  cadence: BudgetCadence,
  dailyAmount: number,
  weeklyAmount: number,
  monthlyAmount: number,
  userCreatedAtStr: string | undefined | null,
  monthInterval: MonthInterval,
  /** When given, each day is priced from the plan history (Pure Mode / paused days are worth 0, INS-004). */
  history?: AllowanceHistory
): { effectiveBudget: number; activeDays: number; totalDays: number; isPartialFirstMonth: boolean } {
  const startStr = toDateStr(monthInterval.start);
  const endStr = toDateStr(monthInterval.end);

  const totalDays = differenceInCalendarDays(parseISO(endStr), parseISO(startStr)) + 1;
  let activeDays = totalDays;
  let isPartialFirstMonth = false;

  if (userCreatedAtStr) {
    const cleanCreated = toDateStr(userCreatedAtStr);
    if (cleanCreated && isDateInBounds(cleanCreated, startStr, endStr)) {
      const remainingDays = differenceInCalendarDays(parseISO(endStr), parseISO(cleanCreated)) + 1;
      if (remainingDays > 0 && remainingDays < totalDays) {
        activeDays = remainingDays;
        isPartialFirstMonth = true;
      }
    } else if (cleanCreated > endStr) {
      // The whole month is before sign-up: no budget yet.
      activeDays = 0;
      isPartialFirstMonth = true;
    }
  }

  // One rule for every screen (BUD-009). The active days are the LAST `activeDays` days of the month.
  const budgetPlan = {
    cadence: cadence as 'daily' | 'weekly' | 'monthly',
    dailyBudgetAmount: dailyAmount,
    weeklyBudgetAmount: weeklyAmount,
    monthlyBudgetAmount: monthlyAmount,
  };
  const firstActiveDateKey = addDaysToDateKey(endStr, -(activeDays - 1));
  const effectiveBudget = round2(
    history
      ? allowanceFromHistory(history, firstActiveDateKey, endStr)
      : cadence === 'monthly'
        ? activeDays > 0
          ? Number(monthlyAmount) || 0
          : 0
        : budgetAllowedBetweenDates(budgetPlan, firstActiveDateKey, endStr)
  );

  return { effectiveBudget, activeDays, totalDays, isPartialFirstMonth };
}

/**
 * Evaluates remaining budget cushion and overspend for the month.
 */
export function computeMonthlyBudgetHealth(
  monthBudget: number,
  monthSpent: number
): { remaining: number; overAmount: number; isOverBudget: boolean; ratio: number } {
  const status = calculateBudgetStatus(monthBudget, monthSpent);
  return {
    remaining: status.budgetLeftUnspent,
    overAmount: status.amountSpentOverBudget,
    isOverBudget: status.isOverBudget,
    ratio: round2(status.budgetUsedRatio),
  };
}

/**
 * Calculates safe daily spending pace for remaining days in the month.
 */
export function computeMonthlySafeDailyPace(
  remaining: number,
  elapsedDays: number,
  totalDays: number
): number {
  if (remaining <= 0) return 0;
  const safeElapsed = Math.min(totalDays, Math.max(1, elapsedDays));
  const daysLeft = Math.max(1, totalDays - safeElapsed + 1);
  return Math.round(remaining / daysLeft);
}

export interface MonthlyTakeawayParams {
  currentTotal: number;
  isBudgetMode: boolean;
  isOverBudget: boolean;
  overAmount: number;
  savedDaysCount: number;
  totalMonthSavings: number;
  topCategory?: { name: string; percentage: number } | null;
  isCurrentMonth: boolean;
  safeDailyPace: number;
  /** Rupees over the budget while budget + income still covers the spending (INS-001). */
  overWithinIncome?: number;
  remainingDays: number;
  remainingBudget: number;
  transactionCount: number;
  monthlyDailyBurnPace: number;
  cadence?: BudgetCadence;
  savedWeeksCount?: number;
  savedMonthsCount?: number;
  /** The running budget is shorter than the month: only today / this week is judged and left (INS-001 point 6). */
  openBudgetSpan?: 'today' | 'week';
}

export interface SmartMonthlyTakeawayResult {
  text: string;
  status: 'coral' | 'mint' | 'neutral';
  /** Nothing spent in the month: the hero already says so, so the strip hides this line. */
  isEmptyPeriod?: boolean;
}

/**
 * Evaluates the Smart Monthly Takeaway using an intelligent priority engine.
 */
export function computeSmartMonthlyTakeaway(params: MonthlyTakeawayParams): SmartMonthlyTakeawayResult {
  const {
    currentTotal,
    isBudgetMode,
    isOverBudget,
    overAmount,
    savedDaysCount,
    totalMonthSavings,
    topCategory,
    isCurrentMonth,
    safeDailyPace,
    overWithinIncome = 0,
    remainingDays,
    transactionCount,
    monthlyDailyBurnPace,
    cadence,
    savedWeeksCount,
    savedMonthsCount,
    openBudgetSpan,
  } = params;

  // 1. Zero Spend
  if (currentTotal === 0) {
    return {
      text: 'No expenses logged this month.',
      status: 'neutral',
      isEmptyPeriod: true,
    };
  }

  // 2. Over Budget
  if (isBudgetMode && isOverBudget) {
    const when = openBudgetSpan === 'today' ? 'today' : openBudgetSpan === 'week' ? 'this week' : 'this month';
    return {
      text: `Over budget by ₹${formatAmountWithCommas(String(overAmount))} ${when}.`,
      status: 'coral',
    };
  }

  // Over the budget alone, covered by income: coral, never "on track".
  if (isBudgetMode && overWithinIncome > 0) {
    return { text: overWithinIncomeText(overWithinIncome, 'month'), status: 'coral' };
  }

  // 3. High Savings Discipline
  if (isBudgetMode && totalMonthSavings > 0) {
    if (cadence === 'monthly' && (savedMonthsCount || 0) >= 1) {
      return {
        text: `Under budget, ₹${formatAmountWithCommas(String(totalMonthSavings))} saved to Gullak.`,
        status: 'mint',
      };
    }
    if (cadence === 'weekly' && (savedWeeksCount || 0) >= 1) {
      const wkUnit = savedWeeksCount === 1 ? 'week' : 'weeks';
      return {
        text: `Under budget in ${savedWeeksCount} ${wkUnit}, ₹${formatAmountWithCommas(String(totalMonthSavings))} saved to Gullak.`,
        status: 'mint',
      };
    }
    if (savedDaysCount >= 5) {
      return {
        text: `Under budget on ${savedDaysCount} days, ₹${formatAmountWithCommas(String(totalMonthSavings))} saved to Gullak.`,
        status: 'mint',
      };
    }
  }

  // 4. Dominant Category (Taking 45%+ of month)
  if (topCategory && topCategory.percentage >= 45) {
    return {
      text: `${topCategory.name} took ${topCategory.percentage}% of this month's spending.`,
      status: 'neutral',
    };
  }

  // 5. In-progress Safe Pace
  if (isBudgetMode && isCurrentMonth && safeDailyPace > 0 && !isOverBudget) {
    if (openBudgetSpan) {
      return {
        text: `On track: ₹${formatAmountWithCommas(String(safeDailyPace))}${openBudgetSpan === 'today' ? ' left to spend today' : '/day left to spend until Sunday'}.`,
        status: 'mint',
      };
    }
    const dayStr = remainingDays === 1 ? 'day' : 'days';
    return {
      text: `On track: ₹${formatAmountWithCommas(String(safeDailyPace))}/day safe pace, ${remainingDays} ${dayStr} left.`,
      status: 'mint',
    };
  }

  // 6. Default balanced summary
  if (transactionCount > 0) {
    return {
      text: `${transactionCount} transactions, ₹${formatAmountWithCommas(String(monthlyDailyBurnPace))}/day on average.`,
      status: 'neutral',
    };
  }

  return {
    text: 'Balanced monthly spending flow.',
    status: 'neutral',
  };
}

// ─── 3. Monthly Real Money Gullak Savings ─────────────────────────────────────

/**
 * Aggregates Gullak savings for the month.
 * Strictly avoids double-counting:
 * 1. Sums `dailyRecords[date].saved` for finalized saved days.
 * 2. Sums `budgetPeriods` (Weekly periods finalized within this month, or Monthly period for this month).
 * 3. Sums `gullakDeposits` where `source !== 'daily_savings'` (external/manual deposits only).
 */
export function computeMonthlyGullakSavings(
  dailyRecords: Record<string, DailyRecord>,
  gullakDeposits: GullakDeposit[],
  monthInterval: MonthInterval,
  budgetPeriods?: Record<string, BudgetPeriodRecord> | BudgetPeriodRecord[],
  cadence?: BudgetCadence
): {
  totalSaved: number;
  autoSaved: number;
  manualDeposits: number;
  savedDaysCount: number;
  savedWeeksCount: number;
  savedMonthsCount: number;
  pillLabel: string;
} {
  const startStr = toDateStr(monthInterval.start);
  const endStr = toDateStr(monthInterval.end);

  let autoSaved = 0;
  let savedDaysCount = 0;
  let savedWeeksCount = 0;
  let savedMonthsCount = 0;

  // 1. Finalized daily records
  Object.values(dailyRecords || {}).forEach((r) => {
    if (!r.date) return;
    const cleanDate = toDateStr(r.date);
    if (isDateInBounds(cleanDate, startStr, endStr) && r.isFinalized) {
      if (r.status === 'saved' && (r.saved || 0) > 0) {
        autoSaved += r.saved;
        savedDaysCount++;
      }
    }
  });

  // 2. Finalized budget periods (Weekly or Monthly)
  const periodsList = Array.isArray(budgetPeriods)
    ? budgetPeriods
    : Object.values(budgetPeriods || {});

  for (const p of periodsList) {
    if (!p) continue;
    if (p.status === 'saved' && (p.amountSaved || 0) > 0) {
      if (p.cadence === 'weekly') {
        if (isDateInBounds(periodSavedDateKey(p), startStr, endStr)) {
          autoSaved += Number(p.amountSaved) || 0;
          savedWeeksCount++;
          if (p.activeStart && p.activeEnd) {
            const span = differenceInCalendarDays(parseISO(p.activeEnd), parseISO(p.activeStart)) + 1;
            savedDaysCount += Math.max(1, span);
          } else {
            savedDaysCount += 7;
          }
        }
      } else if (p.cadence === 'monthly') {
        if (isDateInBounds(periodSavedDateKey(p), startStr, endStr)) {
          autoSaved += Number(p.amountSaved) || 0;
          savedMonthsCount++;
          if (p.activeStart && p.activeEnd) {
            const span = differenceInCalendarDays(parseISO(p.activeEnd), parseISO(p.activeStart)) + 1;
            savedDaysCount += Math.max(1, span);
          } else {
            savedDaysCount += 30;
          }
        }
      }
    }
  }

  // 3. Manual deposits
  let manualDeposits = 0;
  (gullakDeposits || []).forEach((dep) => {
    if (!dep.date) return;
    const cleanDate = toDateStr(dep.date);
    if (cleanDate && isDateInBounds(cleanDate, startStr, endStr)) {
      manualDeposits += Number(dep.amount) || 0;
    }
  });

  const totalSaved = round2(autoSaved + manualDeposits);

  // `cadence` is today's budget: a period saved under another one has no "Saved Weeks", so it keeps its saved days.
  let pillLabel = `${savedDaysCount} ${savedDaysCount === 1 ? 'Saved Day' : 'Saved Days'}`;
  if (cadence === 'weekly' && (savedWeeksCount > 0 || savedDaysCount === 0)) {
    pillLabel = `${savedWeeksCount} ${savedWeeksCount === 1 ? 'Saved Week' : 'Saved Weeks'}`;
  } else if (cadence === 'monthly' && (savedMonthsCount > 0 || savedDaysCount === 0)) {
    pillLabel = `${savedMonthsCount} ${savedMonthsCount === 1 ? 'Saved Month' : 'Saved Months'}`;
  }

  return {
    totalSaved,
    autoSaved: round2(autoSaved),
    manualDeposits: round2(manualDeposits),
    savedDaysCount,
    savedWeeksCount,
    savedMonthsCount,
    pillLabel,
  };
}

// ─── 4. Fair Day-Matched Month-to-Date (MTD) Comparison ───────────────────────

export interface MonthlyComparisonResult {
  percentageChange: number | null;
  isIncrease: boolean;
  trendLabel: string;
  matchedPrevTotal: number;
  currentTotal: number;
}

/**
 * Computes fair comparison between current month and previous month.
 * - In-progress month (offset=0): Matches Day 1..D of current month with Day 1..D of previous month.
 * - Past month (offset < 0): Compares full month with full previous month.
 * - Guards against zero previous spend (no NaN/Infinity).
 * - Distinguishes between zero spend in matched window vs zero spend across the full previous month.
 */
export function computeMonthlyComparison(
  expenses: ExpenseLike[],
  _categories: Category[],
  currentInterval: MonthInterval,
  previousInterval: MonthInterval,
  offset: number,
  today: Date = new Date(),
  spentTotalsByDate?: Record<string, number>
): MonthlyComparisonResult {
  const currentStartStr = toDateStr(currentInterval.start);
  const currentEndStr = toDateStr(currentInterval.end);
  const prevStartStr = toDateStr(previousInterval.start);
  const prevEndStr = toDateStr(previousInterval.end);

  const isCurrentMonth = offset === 0;
  let matchedCurrentEndStr = currentEndStr;
  let matchedPrevEndStr = prevEndStr;

  if (isCurrentMonth) {
    // Current day number in month (1..31)
    const currentDayNum = today.getDate();
    matchedCurrentEndStr = toDateStr(today);

    // Days in previous month (e.g. 30 for Sept, 31 for Aug, 28/29 for Feb)
    const prevMonthDays = getDaysInMonth(previousInterval.start);
    const matchedPrevDayNum = Math.min(currentDayNum, prevMonthDays);
    const prevStartDate = previousInterval.start;
    const matchedPrevDate = addDays(prevStartDate, matchedPrevDayNum - 1);
    matchedPrevEndStr = toDateStr(matchedPrevDate);
  }

  let currTotal = 0;
  let matchedPrevTotal = 0;
  let prevFullTotal = 0;

  if (spentTotalsByDate) {
    currTotal = sumTotalsBetweenDateKeys(spentTotalsByDate, currentStartStr, matchedCurrentEndStr);
    matchedPrevTotal = sumTotalsBetweenDateKeys(spentTotalsByDate, prevStartStr, matchedPrevEndStr);
    prevFullTotal = sumTotalsBetweenDateKeys(spentTotalsByDate, prevStartStr, prevEndStr);
  } else {
    currTotal = sumSpendingBetweenDateKeys(expenses, currentStartStr, matchedCurrentEndStr);
    matchedPrevTotal = sumSpendingBetweenDateKeys(expenses, prevStartStr, matchedPrevEndStr);
    prevFullTotal = sumSpendingBetweenDateKeys(expenses, prevStartStr, prevEndStr);
  }

  if (currTotal === 0) {
    return {
      percentageChange: null,
      isIncrease: false,
      trendLabel: 'No expenses logged this month',
      matchedPrevTotal,
      currentTotal: 0,
    };
  }

  if (matchedPrevTotal === 0) {
    if (prevFullTotal === 0) {
      return {
        percentageChange: null,
        isIncrease: true,
        trendLabel: 'Nothing spent last month',
        matchedPrevTotal: 0,
        currentTotal: currTotal,
      };
    }
    return {
      percentageChange: null,
      isIncrease: true,
      trendLabel: isCurrentMonth
        ? `+₹${formatAmountWithCommas(String(currTotal))} vs same days last month`
        : `+₹${formatAmountWithCommas(String(currTotal))} vs last month`,
      matchedPrevTotal: 0,
      currentTotal: currTotal,
    };
  }

  const diff = currTotal - matchedPrevTotal;
  const isIncrease = diff >= 0;

  // Low base guard: if matchedPrevTotal < 100, percentage becomes misleadingly huge
  if (matchedPrevTotal < 100) {
    const sign = diff >= 0 ? '+' : '-';
    return {
      percentageChange: null,
      isIncrease,
      trendLabel: diff === 0
        ? (isCurrentMonth ? 'Same as same days last month' : 'Same as last month')
        : `${sign}₹${formatAmountWithCommas(String(Math.abs(diff)))} ${isCurrentMonth ? 'vs same days last month' : 'vs last month'}`,
      matchedPrevTotal,
      currentTotal: currTotal,
    };
  }

  const percentageChange = Math.round((Math.abs(diff) / matchedPrevTotal) * 100);
  const signed = formatSignedPercent(diff, percentageChange);
  const trendLabel = isCurrentMonth
    ? `${signed} vs same days last month`
    : `${signed} vs last month`;

  return {
    percentageChange,
    isIncrease,
    trendLabel,
    matchedPrevTotal,
    currentTotal: currTotal,
  };
}

// ─── 5. Largest Single Outflow ────────────────────────────────────────────────

export interface MonthlyLargestOutflowResult {
  expense: ExpenseLike;
  categoryName: string;
  categoryColor: string;
  categoryIcon: string | null;
  outflowPercent: number;
  shouldShowPill: boolean;
}

/**
 * Finds the single largest non-income transaction of the month.
 * Minimum criteria: amount >= 200, at least 2 transactions logged.
 * Pill threshold: >= 15% of monthly spend.
 */
export function computeMonthlyLargestOutflow(
  expenses: ExpenseLike[],
  categories: Category[],
  monthInterval: MonthInterval,
  currentTotal: number
): MonthlyLargestOutflowResult | null {
  const startStr = toDateStr(monthInterval.start);
  const endStr = toDateStr(monthInterval.end);

  let largest: ExpenseLike | null = null;
  let txnCount = 0;
  const entries = buildLedgerEntries(expenses);

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (entry.kind === 'spending' && entry.dateKey && isDateKeyWithin(entry.dateKey, startStr, endStr)) {
      txnCount++;
      if (!largest || entry.amountCountedAfterMoneyBack > largest.amount) {
        largest = expenses[i];
      }
    }
  }

  if (!largest || largest.amount < 200 || txnCount < 2 || currentTotal <= 0) {
    return null;
  }

  const cat = largest.category_id ? categories.find((c) => c.id === largest.category_id) : undefined;
  const outflowPercent = Math.round((largest.amount / currentTotal) * 100);

  return {
    expense: largest,
    categoryName: cat?.name || UNCATEGORISED_NAME,
    categoryColor: cat?.color || '#F07167',
    categoryIcon: cat?.icon || null,
    outflowPercent,
    shouldShowPill: outflowPercent >= 15,
  };
}

// ─── 6. Category Shift (MoM Climber/Reducer or Primary Driver Fallback) ───────

export type MonthlyCategoryShiftResult =
  | {
      mode: 'category_shift';
      categoryName: string;
      categoryColor: string;
      categoryIcon: string | null;
      categoryId: string;
      delta: number;
      absDelta: number;
      shiftPercent: number;
      isIncrease: boolean;
      currentAmount: number;
      previousAmount: number;
    }
  | {
      mode: 'primary_driver';
      categoryName: string;
      categoryColor: string;
      categoryIcon: string | null;
      categoryId: string;
      currentAmount: number;
      percentageOfTotal: number;
      txnCount: number;
    };

/**
 * Computes Month-over-Month Category Shift.
 * If previous month data is missing or shifts are below threshold (|Δ| < 300),
 * falls back to Primary Expense Driver.
 */
export function computeMonthlyCategoryShift(
  expenses: ExpenseLike[],
  categories: Category[],
  currentInterval: MonthInterval,
  previousInterval: MonthInterval,
  offset: number,
  today: Date = new Date(),
  currentTotal: number
): MonthlyCategoryShiftResult | null {
  if (currentTotal <= 0) return null;

  const currentStartStr = toDateStr(currentInterval.start);
  const currentEndStr = toDateStr(currentInterval.end);
  const prevStartStr = toDateStr(previousInterval.start);
  const prevEndStr = toDateStr(previousInterval.end);

  const isCurrentMonth = offset === 0;
  let matchedCurrentEndStr = currentEndStr;
  let matchedPrevEndStr = prevEndStr;

  if (isCurrentMonth) {
    matchedCurrentEndStr = toDateStr(today);
    const currentDayNum = today.getDate();
    const prevMonthDays = getDaysInMonth(previousInterval.start);
    const matchedPrevDayNum = Math.min(currentDayNum, prevMonthDays);
    matchedPrevEndStr = toDateStr(addDays(previousInterval.start, matchedPrevDayNum - 1));
  }

  const currentCatTotals: Record<string, { amount: number; count: number }> = {};
  const prevCatTotals: Record<string, number> = {};
  let prevTotalSpend = 0;

  const entries = buildLedgerEntries(expenses);

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (entry.kind !== 'spending' || !entry.dateKey) continue;
    const key = entry.categoryId || 'others';

    if (isDateKeyWithin(entry.dateKey, currentStartStr, matchedCurrentEndStr)) {
      if (!currentCatTotals[key]) currentCatTotals[key] = { amount: 0, count: 0 };
      currentCatTotals[key].amount += entry.amountCountedAfterMoneyBack;
      currentCatTotals[key].count++;
    }
    if (isDateKeyWithin(entry.dateKey, prevStartStr, matchedPrevEndStr)) {
      prevCatTotals[key] = (prevCatTotals[key] || 0) + entry.amountCountedAfterMoneyBack;
      prevTotalSpend += entry.amountCountedAfterMoneyBack;
    }
  }

  // Find top current category for primary driver fallback
  let topCatId: string | null = null;
  let topCatAmount = 0;
  let topCatCount = 0;

  for (const [id, data] of Object.entries(currentCatTotals)) {
    if (data.amount > topCatAmount) {
      topCatAmount = data.amount;
      topCatCount = data.count;
      topCatId = id;
    }
  }

  const topCategoryObj = topCatId ? categories.find((c) => c.id === topCatId) : undefined;
  const topPercentage = currentTotal > 0 ? Math.round((topCatAmount / currentTotal) * 100) : 0;

  const fallbackResult: MonthlyCategoryShiftResult | null = topCatId
    ? {
        mode: 'primary_driver',
        categoryName: topCategoryObj?.name || UNCATEGORISED_NAME,
        categoryColor: topCategoryObj?.color || '#F07167',
        categoryIcon: topCategoryObj?.icon || null,
        categoryId: topCatId,
        currentAmount: round2(topCatAmount),
        percentageOfTotal: topPercentage,
        txnCount: topCatCount,
      }
    : null;

  // If previous month has no spend, return fallback
  if (prevTotalSpend === 0 || !fallbackResult) {
    return fallbackResult;
  }

  // Find category with maximum absolute delta
  const allCatKeys = new Set([...Object.keys(currentCatTotals), ...Object.keys(prevCatTotals)]);
  let bestKey: string | null = null;
  let maxAbsDelta = 0;
  let bestDelta = 0;

  allCatKeys.forEach((key) => {
    const curr = currentCatTotals[key]?.amount || 0;
    const prev = prevCatTotals[key] || 0;
    const delta = curr - prev;
    const absDelta = Math.abs(delta);
    if (absDelta > maxAbsDelta) {
      maxAbsDelta = absDelta;
      bestDelta = delta;
      bestKey = key;
    }
  });

  // Minimum significance threshold: |delta| >= 300
  if (!bestKey || maxAbsDelta < 300) {
    return fallbackResult;
  }

  const catObj = categories.find((c) => c.id === bestKey);
  const prevAmount = prevCatTotals[bestKey] || 0;
  const currAmount = currentCatTotals[bestKey]?.amount || 0;
  const shiftPercent = prevAmount > 0 ? Math.round((maxAbsDelta / prevAmount) * 100) : 100;

  return {
    mode: 'category_shift',
    categoryName: catObj?.name || (bestKey === 'others' ? UNCATEGORISED_NAME : 'Unknown'),
    categoryColor: catObj?.color || '#F07167',
    categoryIcon: catObj?.icon || null,
    categoryId: bestKey,
    delta: round2(bestDelta),
    absDelta: round2(maxAbsDelta),
    shiftPercent,
    isIncrease: bestDelta >= 0,
    currentAmount: round2(currAmount),
    previousAmount: round2(prevAmount),
  };
}

// ─── 7. Peak Outflow Week Narrative in Cash Flow ──────────────────────────────

export interface WeeklyCashFlowItem {
  day: string; // 'W1', 'W2', etc.
  subLabel: string; // '1–7', '8–14', etc.
  income: number;
  spent: number;
}

export interface MonthlyPeakWeekResult {
  status: 'empty' | 'in_progress' | 'even' | 'peak';
  peakWeek?: string;
  share?: number;
  text: string;
}

/**
 * Computes peak week narrative from weekly cash flow blocks.
 */
export function computeMonthlyPeakWeek(
  weeks: WeeklyCashFlowItem[],
  currentTotal: number,
  isCurrentMonth: boolean = true
): MonthlyPeakWeekResult {
  if (currentTotal <= 0 || !weeks || weeks.length === 0) {
    return {
      status: 'empty',
      text: 'No spending logged this month',
    };
  }

  const activeWeeks = weeks.filter((w) => w.spent > 0);

  // If only 1 week has activity (e.g. early month)
  if (activeWeeks.length === 1) {
    const single = activeWeeks[0];
    return {
      status: 'in_progress',
      text: isCurrentMonth
        ? `${single.day} so far: ₹${formatAmountWithCommas(String(Math.round(single.spent)))} spent`
        : `All spending was in ${single.day}`,
    };
  }

  // Find max spent week
  let maxWeek = weeks[0];
  for (const w of weeks) {
    if (w.spent > maxWeek.spent) {
      maxWeek = w;
    }
  }

  if (maxWeek.spent <= 0) {
    return {
      status: 'empty',
      text: 'No spending logged this month',
    };
  }

  // Check if active weeks are evenly distributed (variance < 5%)
  const avgSpent = currentTotal / activeWeeks.length;
  const isEvenlyDistributed = activeWeeks.every(
    (w) => Math.abs(w.spent - avgSpent) / avgSpent < 0.05
  );

  if (isEvenlyDistributed) {
    return {
      status: 'even',
      text: 'Spending was evenly distributed across active weeks',
    };
  }

  const share = Math.round((maxWeek.spent / currentTotal) * 100);
  return {
    status: 'peak',
    peakWeek: maxWeek.day,
    share,
    text: `${maxWeek.day} had highest outflow, ${share}% of the month`,
  };
}
