import { WEEK_OPTIONS } from '../../money/dateKeys';
import { useMemo } from 'react';
import { startOfWeek } from 'date-fns/startOfWeek';
import { subWeeks } from 'date-fns/subWeeks';
import { addDays } from 'date-fns/addDays';
import { differenceInCalendarDays } from 'date-fns/differenceInCalendarDays';
import { isWithinInterval } from 'date-fns/isWithinInterval';
import { parseISO } from 'date-fns/parseISO';
import { format } from 'date-fns/format';
import { isCountedIncome } from '../../lib/transactionUtils';
import {
  buildLedgerEntries, spendingTotalsByDateKey, toDateKey, isDateKeyWithin, countDaysInclusive,
  budgetPartsOfRange, budgetPartLabel, openBudgetOfView, budgetGivenBetween, externalDepositsBetween,
} from '../../money';
import { getDateOwner } from '../../lib/periods/core';
import { computeWaterfallFromState } from '../../lib/moneyWaterfall';
import { formatAmountWithCommas, round2 } from '../../lib/formatters';
import { UNCATEGORISED_NAME } from '../../lib/insightsCommon';
import { computeMonthlyCashFlowData, computeYearlyGullakMilestones } from '../../lib/chartUtils';
import {
  computeEffectiveWeekBudget,
  computeBudgetHealth,
  computeSafeDailyPace,
  computeWeeklyGullakSavings,
  computeWeeklyShareOfMonthlyBudget,
  computeSmartWeeklyTakeaway,
  computeLargestSingleOutflow,
  computeWeekdayVsWeekendDynamics,
  computeDayMatchedPreviousComparison,
  computePeakDaysSubtitle,
} from '../../lib/weeklyInsightsUtils';
import {
  computeMonthlyComparison,
  computeEffectiveMonthBudget,
  computeMonthlyBudgetHealth,
  computeMonthlySafeDailyPace,
  computeMonthlyGullakSavings,
  computeMonthlyLargestOutflow,
  computeMonthlyCategoryShift,
  computeMonthlyPeakWeek,
  computeSmartMonthlyTakeaway,
} from '../../lib/monthlyInsightsUtils';
import {
  computeActiveDaysInYear,
  computeAnnualDailyBurn,
  computeYearlyComparison,
  computeYearlyInflow,
  computeAnnualNetCashFlow,
  computeAnnualSavingsRate,
  computeSmartYearlyTakeaway,
  compute12MonthCashFlow,
  computeAnnualBudgetDiscipline,
  computeAnnualCapitalOutlier,
  computeAnnualCategoryTrajectory,
} from '../../lib/yearlyInsightsUtils';
import { BudgetCadence, BudgetPeriodRecord, BudgetPlanChange } from '../../types';
import type { AllowanceHistory } from '../../money/budgetAllowance';
import { dailyLimitFromHistory, monthlyBudgetAmountOnDate } from '../../money/budgetAllowance';
import type { AllowancePause } from '../../lib/allowancePauses';
import { Expense } from '../../store/expenseStore';
import { Category } from '../../store/categoryStore';
import { DailyRecord, GullakDeposit } from '../../store/dailyBudgetStore';
import {
  Period,
  CHART_COLORS,
  MAX_NAV_DOTS,
  buildInterval,
  buildDateLabel,
  computeMinOffset,
} from './periodUtils';

export interface UseInsightsDataParams {
  period: Period;
  offset: number;
  expenses: Expense[];
  categories: Category[];
  dailyRecords: Record<string, DailyRecord>;
  gullakDeposits: GullakDeposit[];
  isBudgetModeEnabled: boolean;
  /** Auto-save on. false = allowance paused. */
  isAutoRenew: boolean;
  planChanges: BudgetPlanChange[];
  /** Days the allowance was paused (INS-004). */
  allowancePauses?: AllowancePause[];
  budgetPeriods: Record<string, BudgetPeriodRecord>;
  budgetCadence: BudgetCadence;
  dailyBudgetAmount: number;
  weeklyBudgetAmount: number;
  monthlyBudgetAmount: number;
  totalAccumulatedSavings: number;
  selectedCategoryId?: string | null;
  focusTime?: number;
  user?: { created_at?: string } | null;
}

/**
 * Builds an O(1) Map from category ID to Category object.
 * Preserves the first encountered entry per ID in case of duplicate IDs.
 */
export function buildCategoryMap(categories: Category[]): Map<string, Category> {
  const map = new Map<string, Category>();
  for (const cat of categories) {
    if (cat && cat.id && !map.has(cat.id)) {
      map.set(cat.id, cat);
    }
  }
  return map;
}

/** INS-004: what is needed to price each past day. Shared with the custom date range page. */
export function buildAllowanceHistory(p: Pick<UseInsightsDataParams,
  'planChanges' | 'dailyRecords' | 'isBudgetModeEnabled' | 'isAutoRenew' | 'allowancePauses' |
  'budgetCadence' | 'dailyBudgetAmount' | 'weeklyBudgetAmount' | 'monthlyBudgetAmount'>): AllowanceHistory {
  return {
    planChanges: p.planChanges,
    dailyRecords: p.dailyRecords,
    todayKey: toDateKey(new Date()),
    isAutoRenew: p.isBudgetModeEnabled && p.isAutoRenew,
    fallbackPlan: p.isBudgetModeEnabled
      ? {
          cadence: p.budgetCadence,
          dailyBudgetAmount: p.dailyBudgetAmount,
          weeklyBudgetAmount: p.weeklyBudgetAmount,
          monthlyBudgetAmount: p.monthlyBudgetAmount,
        }
      : null,
    pauses: p.allowancePauses,
  };
}

export function useInsightsData({
  period,
  offset,
  expenses,
  categories,
  dailyRecords,
  gullakDeposits,
  isBudgetModeEnabled,
  isAutoRenew,
  planChanges,
  allowancePauses,
  budgetPeriods,
  budgetCadence,
  dailyBudgetAmount,
  weeklyBudgetAmount,
  monthlyBudgetAmount,
  totalAccumulatedSavings,
  focusTime = Date.now(),
  user,
}: UseInsightsDataParams) {
  // A dependency of everything that reads "now", so a screen left open overnight never keeps yesterday's numbers.
  const todayKey = toDateKey(new Date());
  // The LOCAL sign-up day, like the rest of the app: the stored time is UTC, a day behind for a sign-up after midnight in India.
  const joinedKey = user?.created_at ? toDateKey(parseISO(user.created_at)) : undefined;

  // ─── Category Lookup Map ───────────────────────────────────────────────────
  // O(1) category lookup map to avoid repeated O(C) array scans per transaction
  const categoryMap = useMemo(() => buildCategoryMap(categories), [categories]);

  // ─── Unified Money Ledger Entries ──────────────────────────────────────────
  const ledgerEntries = useMemo(
    () => buildLedgerEntries(expenses),
    [expenses, categories]
  );

  const spentTotalsByDate = useMemo(
    () => spendingTotalsByDateKey(ledgerEntries),
    [ledgerEntries]
  );

  // ─── Earliest expense date bound ───────────────────────────────────────────
  // Scans non-income expenses to find the earliest recorded transaction date.
  // This ensures period navigation and pagination dots only exist for periods with real user activity.
  const earliestExpenseDate = useMemo<Date | null>(() => {
    let earliest: string | null = null;
    for (let i = 0; i < ledgerEntries.length; i++) {
      const entry = ledgerEntries[i];
      if (entry.kind !== 'spending' || !entry.dateKey) continue;
      if (!earliest || entry.dateKey < earliest) {
        earliest = entry.dateKey;
      }
    }
    return earliest ? parseISO(earliest) : null;
  }, [ledgerEntries]);

  const minOff = useMemo(
    () => computeMinOffset(period, earliestExpenseDate),
    [period, earliestExpenseDate],
  );

  // ─── Navigator labels ──────────────────────────────────────────────────────
  const { currentInterval, previousInterval, periodLabel, dateLabel, subLabel } = useMemo(() => {
    const current = buildInterval(period, offset);
    const previous = buildInterval(period, offset - 1);

    // Hero card label matching HomeScreen BrandedHeroCard style (Title Case)
    const pLabel = offset === 0
      ? (period === 'Weekly' ? 'Total Spent This Week' : period === 'Monthly' ? 'Total Spent This Month' : 'Total Spent This Year')
      : offset === -1
        ? (period === 'Weekly' ? 'Total Spent Last Week' : period === 'Monthly' ? 'Total Spent Last Month' : 'Total Spent Last Year')
        : 'Total Spent';

    // Navigator main label, e.g. "This Week" / "Last Week" / "15 – 21 Sep"
    const dLabel = buildDateLabel(period, offset);

    // Sub-label date range: kept empty because dateLabel now cleanly formats the complete date range in one line
    const sLabel = '';

    return {
      currentInterval: current,
      previousInterval: previous,
      periodLabel: pLabel,
      dateLabel: dLabel,
      subLabel: sLabel,
    };
    // focusTime: included so labels stay fresh after midnight without a full refetch
  }, [period, offset, focusTime, todayKey]);

  // ─── Pagination dots ───────────────────────────────────────────────────────
  const { dotCount, activeDotIndex } = useMemo(() => {
    // Total available navigable periods capped at MAX_NAV_DOTS
    const total = Math.min(-minOff + 1, MAX_NAV_DOTS);
    const count = Math.max(total, 1);
    // Rightmost dot = current period (offset=0); left dots = past periods
    const active = count - 1 + offset;
    return { dotCount: count, activeDotIndex: Math.max(0, Math.min(active, count - 1)) };
  }, [offset, minOff]);

  // ─── Expense aggregation ───────────────────────────────────────────────────
  const { currentTotal, categoryTotals } = useMemo(() => {
    const startKey = toDateKey(currentInterval.start);
    const endKey = toDateKey(currentInterval.end);
    let curr = 0;
    const catTotals: Record<string, number> = {};

    for (let i = 0; i < ledgerEntries.length; i++) {
      const entry = ledgerEntries[i];
      if (entry.kind !== 'spending' || !entry.dateKey) continue;
      if (isDateKeyWithin(entry.dateKey, startKey, endKey)) {
        curr += entry.amountCountedAfterMoneyBack;
        const key = entry.categoryId || 'others';
        catTotals[key] = round2((catTotals[key] || 0) + entry.amountCountedAfterMoneyBack);
      }
    }

    return { currentTotal: round2(curr), categoryTotals: catTotals };
  }, [ledgerEntries, currentInterval]);

  const sortedCategories = useMemo(() => {
    return Object.keys(categoryTotals)
      .map((catId, index) => {
        const cat = categoryMap.get(catId);
        return {
          id: catId,
          name: cat?.name || (catId === 'others' ? UNCATEGORISED_NAME : 'Unknown'),
          amount: categoryTotals[catId],
          percentage: currentTotal > 0 ? Math.round((categoryTotals[catId] / currentTotal) * 100) : 0,
          color: cat?.color || CHART_COLORS[index % CHART_COLORS.length],
        };
      })
      .sort((a, b) => b.amount - a.amount);
  }, [categoryTotals, categoryMap, currentTotal]);

  const topCategory = sortedCategories[0] ?? null;

  // Bar chart: shows Mon–Sun data for the selected week.
  // For Monthly/Yearly views it always reflects the current calendar week (same as before).
  const { weeklyData, maxWeekDay } = useMemo(() => {
    const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    const weekRef = period === 'Weekly' && offset < 0
      ? subWeeks(new Date(), Math.abs(offset))
      : new Date();

    const weekStart = startOfWeek(weekRef, WEEK_OPTIONS);

    const data = weekDays.map((day, i) => {
      const dateObj = addDays(weekStart, i);
      const dateStr = format(dateObj, 'yyyy-MM-dd');
      return {
        day,
        dateStr,
        amount: spentTotalsByDate[dateStr] || 0,
      };
    });

    const maxDay = data.reduce((max, d) => (d.amount > max.amount ? d : max), data[0]);
    return { weeklyData: data, maxWeekDay: maxDay.amount > 0 ? maxDay : null };
  }, [spentTotalsByDate, period, offset, todayKey]);

  // INS-004 / INS-006: budget money comes from the days Budget Mode really ran, each at its own rate.
  const allowanceHistory = useMemo(() => buildAllowanceHistory({
    planChanges, dailyRecords, isBudgetModeEnabled, isAutoRenew, allowancePauses,
    budgetCadence, dailyBudgetAmount, weeklyBudgetAmount, monthlyBudgetAmount,
  }), [planChanges, allowancePauses, dailyRecords, isBudgetModeEnabled, isAutoRenew, budgetCadence, dailyBudgetAmount, weeklyBudgetAmount, monthlyBudgetAmount, todayKey]);

  // The dashed budget line of the weekly chart: days of a daily budget only (whatever the mode is today), never before sign-up.
  const weeklyFlowData = useMemo(() => {
    const joined = joinedKey ?? '';
    return weeklyData.map((d) => ({ ...d, line: d.dateStr >= joined ? dailyLimitFromHistory(allowanceHistory, d.dateStr) : 0 }));
  }, [weeklyData, allowanceHistory, joinedKey]);

  // Monthly week-by-week cash flow (Money In vs Money Out)
  const monthlyCashFlowData = useMemo(() => {
    if (period !== 'Monthly') return { weeks: [], totalIncome: 0, totalSpent: 0, maxAmount: 0 };
    return computeMonthlyCashFlowData(
      currentInterval.start,
      currentInterval.end,
      expenses,
      gullakDeposits,
      joinedKey,
      {
        isBudgetMode: isBudgetModeEnabled,
        cadence: budgetCadence,
        dailyBudgetAmount,
        weeklyBudgetAmount,
        monthlyBudgetAmount,
      },
      undefined,
      allowanceHistory
    );
  }, [
    allowanceHistory,
    period,
    currentInterval,
    expenses,
    gullakDeposits,
    categoryMap,
    joinedKey,
    isBudgetModeEnabled,
    budgetCadence,
    dailyBudgetAmount,
    weeklyBudgetAmount,
    monthlyBudgetAmount,
  ]);

  // Day-matched comparison for Weekly & Monthly vs standard comparison for Yearly
  const weeklyDayMatchedComp = useMemo(() => {
    if (period !== 'Weekly') {
      return {
        percentageChange: null,
        isIncrease: false,
        trendLabel: '',
        matchedPrevTotal: 0,
      };
    }
    return computeDayMatchedPreviousComparison(
      expenses,
      categories,
      currentInterval,
      previousInterval,
      offset,
      new Date(),
      spentTotalsByDate
    );
  }, [period, expenses, categories, currentInterval, previousInterval, offset, spentTotalsByDate]);

  const monthlyComp = useMemo(() => {
    if (period !== 'Monthly') {
      return {
        percentageChange: null,
        isIncrease: false,
        trendLabel: '',
        matchedPrevTotal: 0,
        currentTotal: 0,
      };
    }
    return computeMonthlyComparison(
      expenses,
      categories,
      currentInterval,
      previousInterval,
      offset,
      new Date(),
      spentTotalsByDate
    );
  }, [period, expenses, categories, currentInterval, previousInterval, offset, spentTotalsByDate]);

  const yearlyActiveDays = useMemo(() => {
    if (period !== 'Yearly') return 365;
    return computeActiveDaysInYear(currentInterval.start, focusTime, joinedKey, offset < 0);
  }, [period, currentInterval.start, focusTime, joinedKey, offset]);

  const yearlyDailyBurn = useMemo(() => {
    if (period !== 'Yearly') return 0;
    return computeAnnualDailyBurn(currentTotal, yearlyActiveDays);
  }, [period, currentTotal, yearlyActiveDays]);

  const yearlyComparison = useMemo(() => {
    if (period !== 'Yearly') {
      return {
        percentageChange: null,
        isIncrease: false,
        trendLabel: '',
        matchedPrevTotal: 0,
        currentTotal: 0,
      };
    }
    return computeYearlyComparison(
      expenses,
      categories,
      currentInterval,
      previousInterval,
      offset,
      focusTime,
      joinedKey,
      spentTotalsByDate
    );
  }, [period, expenses, categories, currentInterval, previousInterval, offset, focusTime, joinedKey, spentTotalsByDate]);

  const heroTrend = useMemo(() => {
    if (period === 'Weekly') {
      return {
        percentageChange: weeklyDayMatchedComp.percentageChange,
        isIncrease: weeklyDayMatchedComp.isIncrease,
        trendLabel: weeklyDayMatchedComp.trendLabel,
      };
    }
    if (period === 'Monthly') {
      return {
        percentageChange: monthlyComp.percentageChange,
        isIncrease: monthlyComp.isIncrease,
        trendLabel: monthlyComp.trendLabel,
      };
    }
    return {
      percentageChange: yearlyComparison.percentageChange,
      isIncrease: yearlyComparison.isIncrease,
      trendLabel: yearlyComparison.trendLabel,
    };
  }, [period, weeklyDayMatchedComp, monthlyComp, yearlyComparison]);

  // Weekly Breathing Strip & Analytics calculations
  const effectiveBudgetResult = useMemo(() => {
    return computeEffectiveWeekBudget(
      budgetCadence,
      dailyBudgetAmount,
      weeklyBudgetAmount,
      joinedKey,
      currentInterval,
      monthlyBudgetAmount,
      allowanceHistory
    );
  }, [budgetCadence, dailyBudgetAmount, weeklyBudgetAmount, monthlyBudgetAmount, joinedKey, currentInterval, allowanceHistory]);

  // Same inputs as Home (its cache is shared), so a budget that came back after Pure Mode has the same amount.
  const pools = useMemo(() => planChanges.length === 0 ? undefined : computeWaterfallFromState({
    expenses, deposits: gullakDeposits, isBudgetModeEnabled, isAutoRenew, todayStr: todayKey,
    todayBudget: dailyRecords[todayKey]?.budget, dailyBudgetAmount, records: dailyRecords, planChanges, budgetPeriods,
    skipped: allowancePauses,
  }).pools, [
    planChanges, expenses, gullakDeposits, isBudgetModeEnabled, isAutoRenew, todayKey, dailyRecords, dailyBudgetAmount,
    budgetPeriods, allowancePauses,
  ]);

  // INS-001 point 6: the budget open now when it is shorter than the tab (today, or this week on the Monthly tab).
  const openBudget = useMemo(() => {
    if (!isBudgetModeEnabled || period === 'Yearly' || offset < 0) return null;
    return openBudgetOfView(allowanceHistory, period, spentTotalsByDate, pools);
  }, [isBudgetModeEnabled, period, offset, allowanceHistory, spentTotalsByDate, pools]);

  // INS-004 point 6: one part per budget when the budget changed inside this week / month. Empty = it did not change.
  const allParts = useMemo(() => {
    if (period === 'Yearly' || planChanges.length === 0) return [];
    const joined = joinedKey ?? '';
    const start = toDateKey(currentInterval.start);
    const end = toDateKey(currentInterval.end);
    if (!planChanges.some((c) => c.effectiveFrom > start && c.effectiveFrom <= end)) return [];
    const parts = budgetPartsOfRange(allowanceHistory, joined > start ? joined : start, end, spentTotalsByDate, pools);
    return parts.length > 1 ? parts.map((p) => {
      const isRunning = p.ranges.some((r) => isDateKeyWithin(todayKey, r.start, r.end));
      return {
        ...p,
        label: budgetPartLabel(p, period),
        isRunning,
        // Days or weeks of a shorter budget that are over left their money in Gullak: it is not "left" here.
        showsLeft: isRunning && p.kind !== 'none' && !openBudget,
      };
    }) : [];
  }, [period, planChanges, joinedKey, currentInterval, allowanceHistory, spentTotalsByDate, pools, openBudget, todayKey]);
  const isMixedPeriod = allParts.length > 0;
  const runningPart = allParts.find((p) => p.isRunning) ?? null;
  /** Newest first, without a budget that has not started yet. */
  const budgetParts = useMemo(
    () => allParts.filter((p) => p.ranges[0].start <= allowanceHistory.todayKey).reverse(),
    [allParts, allowanceHistory.todayKey]
  );
  /**
   * INS-002: the kind of budget of the shown period: the one of its last day, or of today while it runs (on the day
   * before a switch `budgetCadence` already names the new one).
   */
  const activeCadence = useMemo(() => {
    const endKey = toDateKey(currentInterval.end);
    const owner = getDateOwner(planChanges, endKey < todayKey ? endKey : todayKey);
    if (owner !== 'paused') return owner;
    // Ended in Pure Mode: the last budget that ran in it.
    const lastBudget = allParts.filter((p) => p.kind !== 'none').pop()?.kind;
    return lastBudget && lastBudget !== 'none' ? lastBudget : budgetCadence;
  }, [planChanges, currentInterval, todayKey, budgetCadence, allParts]);

  // Yearly Gullak savings & milestone metrics
  const yearlyGullakMetrics = useMemo(() => {
    if (period !== 'Yearly') return null;
    return computeYearlyGullakMilestones(
      currentInterval.start,
      currentInterval.end,
      Object.values(dailyRecords),
      gullakDeposits,
      totalAccumulatedSavings,
      Object.values(budgetPeriods),
      activeCadence
    );
  }, [period, currentInterval, dailyRecords, gullakDeposits, totalAccumulatedSavings, budgetPeriods, activeCadence]);

  // A mixed period: the running budget alone, or (finished) what its budgets were over by.
  const mixedHealth = useMemo(() => {
    if (!isMixedPeriod) return null;
    if (runningPart) return computeBudgetHealth(runningPart.budget, runningPart.spent);
    const overAmount = round2(allParts.reduce((sum, p) => sum + p.over, 0));
    return { remaining: 0, overAmount, isOverBudget: overAmount > 0, ratio: 0 };
  }, [isMixedPeriod, runningPart, allParts]);

  const budgetHealth = useMemo(() => {
    return mixedHealth ?? computeBudgetHealth(effectiveBudgetResult.effectiveBudget, currentTotal);
  }, [mixedHealth, effectiveBudgetResult.effectiveBudget, currentTotal]);

  const elapsedDaysInWeek = useMemo(() => {
    if (offset < 0) return 7;
    const now = new Date();
    let dayIdx = now.getDay() - 1;
    if (dayIdx === -1) dayIdx = 6;
    return dayIdx + 1;
  }, [offset, todayKey]);

  // ─── Monthly Insights Calculations ──────────────────────────────────────────
  const elapsedDaysInMonth = useMemo(() => {
    if (offset < 0) {
      return differenceInCalendarDays(currentInterval.end, currentInterval.start) + 1;
    }
    const now = new Date();
    return now.getDate();
  }, [offset, currentInterval]);

  const monthlyRemainingDays = useMemo(() => {
    if (offset < 0) return 0;
    const totalDays = differenceInCalendarDays(currentInterval.end, currentInterval.start) + 1;
    return Math.max(1, totalDays - elapsedDaysInMonth + 1);
  }, [offset, currentInterval, elapsedDaysInMonth]);

  const monthlyEffectiveBudget = useMemo(() => {
    if (period !== 'Monthly') return { effectiveBudget: 0, activeDays: 0, totalDays: 0, isPartialFirstMonth: false };
    return computeEffectiveMonthBudget(
      budgetCadence,
      dailyBudgetAmount,
      weeklyBudgetAmount,
      monthlyBudgetAmount,
      joinedKey,
      currentInterval,
      allowanceHistory
    );
  }, [period, budgetCadence, dailyBudgetAmount, weeklyBudgetAmount, monthlyBudgetAmount, joinedKey, currentInterval, allowanceHistory]);

  const monthlyBudgetHealth = useMemo(() => {
    return mixedHealth ?? computeMonthlyBudgetHealth(monthlyEffectiveBudget.effectiveBudget, currentTotal);
  }, [mixedHealth, monthlyEffectiveBudget.effectiveBudget, currentTotal]);

  // ─── Direct Non-Gullak Income Added in Current Interval ───────────────────────
  const currentPeriodIncome = useMemo(() => {
    if (period === 'Yearly') return 0;
    let income = 0;
    for (const exp of expenses) {
      const cleanDate = exp.expense_date?.split('T')[0]?.trim();
      if (!cleanDate) continue;
      if (isWithinInterval(parseISO(cleanDate), currentInterval)) {
        if (isCountedIncome(exp)) {
          income += exp.amount;
        }
      }
    }
    return round2(income);
  }, [expenses, categoryMap, currentInterval, period]);

  // INS-004: a week / month without one budget day (Pure Mode, before sign-up) is never judged against a budget of ₹0.
  const periodBudget = period === 'Weekly' ? effectiveBudgetResult.effectiveBudget : monthlyEffectiveBudget.effectiveBudget;
  // A finished one is judged by its own budget, never by the mode of today. A running one needs a budget that runs now.
  const hasBudget = offset < 0
    ? isMixedPeriod || periodBudget > 0
    : isBudgetModeEnabled && (isMixedPeriod ? !!runningPart && runningPart.kind !== 'none' : periodBudget > 0);
  /** INS-007: the estimate is for the whole week / month. After a switch there is no one budget to compare it with. */
  const fullPeriodBudget = hasBudget && !isMixedPeriod && period !== 'Yearly' ? round2(periodBudget + currentPeriodIncome) : null;

  // ─── Active Spending Pool (Estimated Budget + Added Inflow) ───────────────────
  const activeBudgetPool = useMemo(() => {
    if (!hasBudget || period === 'Yearly') {
      return null;
    }

    const money = (n: number) => `₹${formatAmountWithCommas(String(n))}`;

    if (openBudget) {
      const { budget, spent, left, over, span } = openBudget;
      return {
        baseBudget: budget,
        totalPool: budget,
        spent,
        remaining: left,
        isOver: over > 0,
        overAmount: over,
        progressRatio: Math.min(1, spent / budget),
        hasIncomeAdded: false,
        addedIncome: 0,
        statusText: `${over > 0 ? `${money(over)} over` : `${money(left)} left of`} ${money(budget)} ${span === 'today' ? 'today' : 'this week'}`,
      };
    }

    if (isMixedPeriod) {
      if (!runningPart || runningPart.budget <= 0) return null;
      const { budget, spent, left, over, label } = runningPart;
      return {
        baseBudget: budget,
        totalPool: budget,
        spent,
        remaining: left,
        isOver: over > 0,
        overAmount: over,
        progressRatio: Math.min(1, spent / budget),
        hasIncomeAdded: false,
        addedIncome: 0,
        statusText: `${money(over > 0 ? over : left)} ${over > 0 ? 'over' : 'left of'} ${money(budget)} for ${label}`,
      };
    }

    const baseBudget = periodBudget;

    const totalPool = round2(baseBudget + currentPeriodIncome);
    const rawRemaining = round2(totalPool - currentTotal);
    const isOver = rawRemaining < 0;
    const overAmount = isOver ? Math.abs(rawRemaining) : 0;
    const remaining = Math.max(0, rawRemaining);
    const progressRatio = totalPool > 0 ? Math.min(1, Math.max(0, currentTotal / totalPool)) : 0;

    const amountLabel = isOver ? `${money(overAmount)} over` : `${money(remaining)} left of`;
    const poolLabel = money(currentPeriodIncome > 0 ? totalPool : baseBudget);

    return {
      baseBudget,
      totalPool,
      spent: currentTotal,
      remaining,
      isOver,
      overAmount,
      progressRatio,
      hasIncomeAdded: currentPeriodIncome > 0,
      addedIncome: currentPeriodIncome,
      statusText: `${amountLabel} ${poolLabel}${!isOver && offset === 0 ? ` for the full ${period === 'Weekly' ? 'week' : 'month'}` : ''}`,
    };
  }, [
    hasBudget,
    period,
    offset,
    periodBudget,
    currentPeriodIncome,
    currentTotal,
    isMixedPeriod,
    runningPart,
    openBudget,
  ]);

  // INS-001: the pace is the budget alone. Income never raises it. After a switch: the running budget over its own days.
  const mixedPace = useMemo(() => {
    if (openBudget) return Math.round(openBudget.left / countDaysInclusive(allowanceHistory.todayKey, openBudget.end));
    if (!isMixedPeriod) return null;
    if (!runningPart) return 0;
    const { end } = runningPart.ranges[runningPart.ranges.length - 1];
    return Math.round(runningPart.left / countDaysInclusive(allowanceHistory.todayKey, end));
  }, [openBudget, isMixedPeriod, runningPart, allowanceHistory.todayKey]);

  const safeDailyPace = useMemo(
    () => mixedPace ?? computeSafeDailyPace(budgetHealth.remaining, elapsedDaysInWeek),
    [mixedPace, budgetHealth.remaining, elapsedDaysInWeek]
  );

  // INS-001: rupees over the budget while the period's budget + income still covers the spending (0 = not the case).
  const overWithinIncome = useMemo(() => {
    if (!activeBudgetPool || openBudget || isMixedPeriod || activeBudgetPool.isOver || activeBudgetPool.baseBudget <= 0) return 0;
    return period === 'Weekly' ? budgetHealth.overAmount : monthlyBudgetHealth.overAmount;
  }, [activeBudgetPool, openBudget, isMixedPeriod, period, budgetHealth.overAmount, monthlyBudgetHealth.overAmount]);

  const monthlySafeDailyPace = useMemo(() => {
    const totalDays = differenceInCalendarDays(currentInterval.end, currentInterval.start) + 1;
    return mixedPace ?? computeMonthlySafeDailyPace(monthlyBudgetHealth.remaining, elapsedDaysInMonth, totalDays);
  }, [mixedPace, monthlyBudgetHealth.remaining, elapsedDaysInMonth, currentInterval]);

  const weeklyGullak = useMemo(() => {
    return computeWeeklyGullakSavings(
      dailyRecords,
      gullakDeposits,
      currentInterval,
      budgetPeriods,
      activeCadence
    );
  }, [dailyRecords, gullakDeposits, currentInterval, budgetPeriods, activeCadence]);

  // INS-002: a week is compared with the monthly budget of its last day (today for the current week).
  const weekMonthlyBudgetAmount = useMemo(() => {
    const endKey = toDateKey(currentInterval.end);
    const todayKey = allowanceHistory.todayKey;
    return monthlyBudgetAmountOnDate(planChanges, endKey < todayKey ? endKey : todayKey, monthlyBudgetAmount);
  }, [planChanges, currentInterval, allowanceHistory, monthlyBudgetAmount]);

  const weeklyMonthlyBudgetShare = useMemo(() => {
    if (period !== 'Weekly' || !hasBudget || activeCadence !== 'monthly') return null;
    // After a switch only the days of the monthly budget count (a finished week: its last budget).
    const part = runningPart ?? allParts[allParts.length - 1];
    if (part && part.kind !== 'monthly') return null;
    return computeWeeklyShareOfMonthlyBudget(
      part ? part.spent : currentTotal, weekMonthlyBudgetAmount, part ? part.budget : effectiveBudgetResult.effectiveBudget
    );
  }, [period, hasBudget, activeCadence, runningPart, allParts, currentTotal, weekMonthlyBudgetAmount, effectiveBudgetResult.effectiveBudget]);

  const weekTransactionCount = useMemo(() => {
    const startKey = toDateKey(currentInterval.start);
    const endKey = toDateKey(currentInterval.end);
    let count = 0;
    for (let i = 0; i < ledgerEntries.length; i++) {
      const entry = ledgerEntries[i];
      if (entry.kind === 'spending' && entry.dateKey && isDateKeyWithin(entry.dateKey, startKey, endKey)) {
        count++;
      }
    }
    return count;
  }, [ledgerEntries, currentInterval]);

  const peakDayName = maxWeekDay?.day || 'Mon';

  const smartTakeaway = useMemo(() => {
    const isOver = activeBudgetPool && period === 'Weekly' ? activeBudgetPool.isOver : budgetHealth.isOverBudget;
    const overAmt = activeBudgetPool && period === 'Weekly' ? activeBudgetPool.overAmount : budgetHealth.overAmount;

    return computeSmartWeeklyTakeaway({
      currentTotal,
      isBudgetMode: hasBudget,
      isOverBudget: isOver,
      overAmount: overAmt,
      peakDayName,
      savedDaysCount: weeklyGullak.savedDaysCount,
      weekSavings: weeklyGullak.totalSaved,
      topCategory: topCategory ? { name: topCategory.name, percentage: topCategory.percentage } : null,
      safeDailyPace,
      overWithinIncome,
      isCurrentWeek: offset === 0,
      transactionCount: weekTransactionCount,
      dailyAverageBurn: Math.round(currentTotal / Math.max(1, elapsedDaysInWeek)),
      cadence: activeCadence,
      savedWeeksCount: weeklyGullak.savedWeeksCount,
      monthlyBudgetShare: weeklyMonthlyBudgetShare,
      monthlyBudgetAmount: weekMonthlyBudgetAmount,
      openBudgetSpan: openBudget?.span,
    });
  }, [
    currentTotal,
    hasBudget,
    activeBudgetPool,
    period,
    budgetHealth,
    peakDayName,
    weeklyGullak,
    topCategory,
    safeDailyPace,
    overWithinIncome,
    offset,
    weekTransactionCount,
    elapsedDaysInWeek,
    activeCadence,
    weeklyMonthlyBudgetShare,
    weekMonthlyBudgetAmount,
    openBudget,
  ]);

  const largestOutflow = useMemo(() => {
    if (period !== 'Weekly') return null;
    return computeLargestSingleOutflow(expenses, categories, currentInterval, currentTotal);
  }, [period, expenses, categories, currentInterval, currentTotal]);

  const weekdayWeekendDynamics = useMemo(() => {
    if (period !== 'Weekly') return null;
    return computeWeekdayVsWeekendDynamics(
      weeklyData,
      currentTotal,
      offset,
      new Date()
    );
  }, [period, weeklyData, currentTotal, offset]);

  const peakDaysSubtitle = useMemo(() => {
    if (period !== 'Weekly') return undefined;
    return computePeakDaysSubtitle(weeklyData);
  }, [period, weeklyData]);

  const monthlyDailyBurnPace = useMemo(() => {
    if (currentTotal <= 0) return 0;
    return Math.round(currentTotal / Math.max(1, elapsedDaysInMonth));
  }, [currentTotal, elapsedDaysInMonth]);

  const monthlyGullakSavings = useMemo(() => {
    if (period !== 'Monthly') {
      return {
        totalSaved: 0,
        autoSaved: 0,
        manualDeposits: 0,
        savedDaysCount: 0,
        savedWeeksCount: 0,
        savedMonthsCount: 0,
        pillLabel: '',
      };
    }
    return computeMonthlyGullakSavings(
      dailyRecords,
      gullakDeposits,
      currentInterval,
      budgetPeriods,
      activeCadence
    );
  }, [period, dailyRecords, gullakDeposits, currentInterval, budgetPeriods, activeCadence]);

  const monthlyLargestOutflow = useMemo(() => {
    if (period !== 'Monthly') return null;
    return computeMonthlyLargestOutflow(expenses, categories, currentInterval, currentTotal);
  }, [period, expenses, categories, currentInterval, currentTotal]);

  const monthlyCategoryShift = useMemo(() => {
    if (period !== 'Monthly') return null;
    return computeMonthlyCategoryShift(
      expenses,
      categories,
      currentInterval,
      previousInterval,
      offset,
      new Date(),
      currentTotal
    );
  }, [period, expenses, categories, currentInterval, previousInterval, offset, currentTotal]);

  const monthlyPeakWeek = useMemo(() => {
    if (period !== 'Monthly') return { status: 'empty' as const, text: '' };
    return computeMonthlyPeakWeek(monthlyCashFlowData.weeks, currentTotal, offset === 0);
  }, [period, monthlyCashFlowData.weeks, currentTotal, offset]);

  const monthTransactionCount = useMemo(() => {
    if (period !== 'Monthly') return 0;
    const startKey = toDateKey(currentInterval.start);
    const endKey = toDateKey(currentInterval.end);
    let count = 0;
    for (let i = 0; i < ledgerEntries.length; i++) {
      const entry = ledgerEntries[i];
      if (entry.kind === 'spending' && entry.dateKey && isDateKeyWithin(entry.dateKey, startKey, endKey)) {
        count++;
      }
    }
    return count;
  }, [period, ledgerEntries, currentInterval]);

  const smartMonthlyTakeaway = useMemo(() => {
    const isOver = activeBudgetPool && period === 'Monthly' ? activeBudgetPool.isOver : monthlyBudgetHealth.isOverBudget;
    const overAmt = activeBudgetPool && period === 'Monthly' ? activeBudgetPool.overAmount : monthlyBudgetHealth.overAmount;
    const remBudget = activeBudgetPool && period === 'Monthly' ? activeBudgetPool.remaining : monthlyBudgetHealth.remaining;

    return computeSmartMonthlyTakeaway({
      currentTotal,
      isBudgetMode: hasBudget,
      isOverBudget: isOver,
      overAmount: overAmt,
      savedDaysCount: monthlyGullakSavings.savedDaysCount,
      totalMonthSavings: monthlyGullakSavings.totalSaved,
      topCategory: topCategory ? { name: topCategory.name, percentage: topCategory.percentage } : null,
      isCurrentMonth: offset === 0,
      safeDailyPace: monthlySafeDailyPace,
      overWithinIncome,
      remainingDays: monthlyRemainingDays,
      remainingBudget: remBudget,
      transactionCount: monthTransactionCount,
      monthlyDailyBurnPace,
      cadence: activeCadence,
      savedWeeksCount: monthlyGullakSavings.savedWeeksCount,
      savedMonthsCount: monthlyGullakSavings.savedMonthsCount,
      openBudgetSpan: openBudget?.span,
    });
  }, [
    currentTotal,
    hasBudget,
    activeBudgetPool,
    period,
    monthlyBudgetHealth,
    monthlyGullakSavings,
    topCategory,
    offset,
    monthlySafeDailyPace,
    monthlyRemainingDays,
    monthTransactionCount,
    monthlyDailyBurnPace,
    activeCadence,
    openBudget,
  ]);

  // ─── Yearly Insights Analytics & Engines ────────────────────────────────────
  const yearlyInflow = useMemo(() => {
    if (period !== 'Yearly') return 0;
    return computeYearlyInflow(
      expenses,
      categories,
      dailyRecords,
      gullakDeposits,
      {
        isBudgetMode: isBudgetModeEnabled,
        cadence: budgetCadence,
        dailyBudgetAmount,
        weeklyBudgetAmount,
        monthlyBudgetAmount,
      },
      currentInterval,
      focusTime,
      joinedKey,
      allowanceHistory
    );
  }, [
    allowanceHistory,
    period,
    expenses,
    categories,
    dailyRecords,
    gullakDeposits,
    isBudgetModeEnabled,
    budgetCadence,
    dailyBudgetAmount,
    weeklyBudgetAmount,
    monthlyBudgetAmount,
    currentInterval,
    focusTime,
    joinedKey,
  ]);

  const yearlyNetCashFlow = useMemo(() => {
    return computeAnnualNetCashFlow(yearlyInflow, currentTotal);
  }, [yearlyInflow, currentTotal]);

  /** Budget money given in the shown period (INS-006). */
  const budgetGiven = useMemo(
    () => Math.round(budgetGivenBetween(allowanceHistory, toDateKey(currentInterval.start), toDateKey(currentInterval.end), joinedKey)),
    [allowanceHistory, currentInterval, joinedKey]
  );
  /** The second tile: Gullak when the period has a budget of its own (a running one: Budget Mode now), else money in (GUL-002). */
  const showsGullak = period !== 'Yearly' ? hasBudget : offset < 0 ? budgetGiven > 0 : isBudgetModeEnabled;
  const moneyIn = useMemo(() => {
    if (period === 'Monthly') return monthlyCashFlowData.totalIncome;
    if (period === 'Yearly') return yearlyInflow;
    return round2(budgetGiven + currentPeriodIncome
      + externalDepositsBetween(gullakDeposits, toDateKey(currentInterval.start), toDateKey(currentInterval.end)));
  }, [period, monthlyCashFlowData.totalIncome, yearlyInflow, budgetGiven, currentPeriodIncome, gullakDeposits, currentInterval]);

  const yearlySavingsRate = useMemo(() => {
    if (!showsGullak) return null;
    const saved = yearlyGullakMetrics?.totalSavedInYear || 0;
    return computeAnnualSavingsRate(saved, yearlyInflow);
  }, [showsGullak, yearlyGullakMetrics, yearlyInflow]);

  const yearlyCashFlowData = useMemo(() => {
    if (period !== 'Yearly') {
      return {
        months: [],
        maxAmount: 0,
        totalIncome: 0,
        totalSpent: 0,
        peakMonthName: 'None',
        peakMonthSpent: 0,
        surplusMonthsCount: 0,
        activeMonthsCount: 0,
        chartSubtitle: '',
      };
    }
    return compute12MonthCashFlow(
      currentInterval.start,
      currentInterval.end,
      expenses,
      categories,
      gullakDeposits,
      {
        isBudgetMode: isBudgetModeEnabled,
        cadence: budgetCadence,
        dailyBudgetAmount,
        weeklyBudgetAmount,
        monthlyBudgetAmount,
      },
      joinedKey,
      focusTime,
      allowanceHistory
    );
  }, [
    allowanceHistory,
    period,
    currentInterval,
    expenses,
    categories,
    gullakDeposits,
    isBudgetModeEnabled,
    budgetCadence,
    dailyBudgetAmount,
    weeklyBudgetAmount,
    monthlyBudgetAmount,
    joinedKey,
    focusTime,
  ]);

  const smartYearlyTakeaway = useMemo(() => {
    const saved = showsGullak ? yearlyGullakMetrics?.totalSavedInYear || 0 : 0;
    return computeSmartYearlyTakeaway(
      yearlyNetCashFlow.netCashFlow,
      yearlySavingsRate,
      yearlyCashFlowData.activeMonthsCount,
      showsGullak,
      saved
    );
  }, [
    yearlyNetCashFlow.netCashFlow,
    yearlySavingsRate,
    yearlyCashFlowData.activeMonthsCount,
    showsGullak,
    yearlyGullakMetrics,
  ]);

  const annualBudgetDiscipline = useMemo(() => {
    if (period !== 'Yearly') {
      return { canDisplay: false, keptMonths: 0, totalCompletedMonths: 0, consistencyRatio: 0, disciplineText: '' };
    }
    return computeAnnualBudgetDiscipline(
      expenses,
      categories,
      currentInterval,
      {
        isBudgetMode: isBudgetModeEnabled,
        cadence: budgetCadence,
        dailyBudgetAmount,
        weeklyBudgetAmount,
        monthlyBudgetAmount,
      },
      joinedKey,
      focusTime,
      allowanceHistory,
      pools
    );
  }, [
    allowanceHistory,
    pools,
    period,
    isBudgetModeEnabled,
    expenses,
    categories,
    currentInterval,
    budgetCadence,
    dailyBudgetAmount,
    weeklyBudgetAmount,
    monthlyBudgetAmount,
    joinedKey,
    focusTime,
  ]);

  const yearlyCapitalOutlier = useMemo(() => {
    if (period !== 'Yearly') return null;
    return computeAnnualCapitalOutlier(expenses, categories, currentTotal, currentInterval);
  }, [period, expenses, categories, currentTotal, currentInterval]);

  const yearlyCategoryTrajectory = useMemo(() => {
    if (period !== 'Yearly') return null;
    return computeAnnualCategoryTrajectory(
      expenses,
      categories,
      currentInterval,
      currentTotal,
      joinedKey,
      focusTime
    );
  }, [period, expenses, categories, currentInterval, currentTotal, joinedKey, focusTime]);

  const yearTransactionCount = useMemo(() => {
    if (period !== 'Yearly') return 0;
    const startKey = toDateKey(currentInterval.start);
    const endKey = toDateKey(currentInterval.end);
    let count = 0;
    for (let i = 0; i < ledgerEntries.length; i++) {
      const entry = ledgerEntries[i];
      if (entry.kind === 'spending' && entry.dateKey && isDateKeyWithin(entry.dateKey, startKey, endKey)) {
        count++;
      }
    }
    return count;
  }, [period, ledgerEntries, currentInterval]);

  // Left arrow is enabled as long as there is an older period within the available history
  const hasPrevData = offset > minOff;

  return {
    earliestExpenseDate,
    minOff,
    currentInterval,
    previousInterval,
    periodLabel,
    dateLabel,
    subLabel,
    dotCount,
    activeDotIndex,
    currentTotal,
    categoryTotals,
    sortedCategories,
    topCategory,
    weeklyData,
    weeklyFlowData,
    maxWeekDay,
    peakDayName,
    monthlyCashFlowData,
    yearlyGullakMetrics,
    weeklyDayMatchedComp,
    monthlyComp,
    yearlyActiveDays,
    yearlyDailyBurn,
    yearlyComparison,
    heroTrend,
    effectiveBudgetResult,
    budgetHealth,
    elapsedDaysInWeek,
    elapsedDaysInMonth,
    monthlyRemainingDays,
    monthlyEffectiveBudget,
    monthlyBudgetHealth,
    currentPeriodIncome,
    hasBudget,
    fullPeriodBudget,
    activeBudgetPool,
    openBudgetSpan: openBudget?.span,
    budgetParts,
    isMixedPeriod,
    showsGullak,
    moneyIn,
    /** What the money in is made of, under its tile. */
    moneyInNote: moneyIn <= 0 ? 'No income added'
      : budgetGiven <= 0 ? 'Income added'
      : moneyIn > budgetGiven ? 'Income and budget' : 'From your budget',
    activeCadence,
    safeDailyPace,
    monthlySafeDailyPace,
    overWithinIncome,
    weeklyGullak,
    weeklyMonthlyBudgetShare,
    weekTransactionCount,
    smartTakeaway,
    largestOutflow,
    weekdayWeekendDynamics,
    peakDaysSubtitle,
    monthlyDailyBurnPace,
    monthlyGullakSavings,
    monthlyLargestOutflow,
    monthlyCategoryShift,
    monthlyPeakWeek,
    monthTransactionCount,
    smartMonthlyTakeaway,
    yearlyInflow,
    yearlyNetCashFlow,
    yearlySavingsRate,
    yearlyCashFlowData,
    smartYearlyTakeaway,
    annualBudgetDiscipline,
    yearlyCapitalOutlier,
    yearlyCategoryTrajectory,
    yearTransactionCount,
    hasPrevData,
    allowanceHistory,
    spentTotalsByDate,
  };
}
