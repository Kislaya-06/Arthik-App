/**
 * Money Scope: every money figure one screen card shows, for one time window, from ONE call.
 * Home's hero card -> `heroMoney`; the running budget (Add Transaction's budget line) -> `allowanceCardMoney`.
 * The screens only render; they never wire the ledger / period / waterfall helpers themselves (ADR 0022).
 * Rules: docs/ARTHIK_CANONICAL_RULES.md (WAT, BUD, MNY, SPL). Each step below is the same call, with the
 * same inputs, the screens made before (pure move, tests/scopeMoney.test.ts proves the numbers match).
 */
import { parseISO } from 'date-fns/parseISO';
import { round2 } from '../lib/formatters';
import { filterExpenses, Filter } from '../lib/expenseFilters';
import { isDateInPeriod, FilterPeriod } from '../lib/dateFilters';
import {
  calculatePeriodSummary,
  calculateExpenseTotals,
  getExternalDepositsInPeriod,
  getCarryCoveredByDate,
  PeriodSummary,
} from '../lib/homeCalculations';
import { getCurrentPeriodSummary, getDateOwner, allTimeBudget, PeriodSummaryInfo } from '../lib/budgetPeriods';
import { computeWaterfallFromState, summarizeScope, ScopeFunding, WaterfallResult } from '../lib/moneyWaterfall';
import { moneyBackInRows, autoSavedInScope } from '../lib/heroDetails';
import type { DailyRecord, TodayMetrics } from '../lib/budgetCalculations';
import type { BudgetCadence, BudgetPlanChange, BudgetPeriodRecord } from '../types';
import type { Expense } from '../store/expense/types';
import type { GullakDeposit } from '../store/dailyBudget/types';
import type { AllowancePause } from '../lib/allowancePauses';
import { calculateBudgetStatus } from './budgetStatus';
import { toDateKey } from './dateKeys';
import { buildLedgerEntries, spendingTotalsByDateKey } from './ledger';

/** The stored data the figures come from (the same objects the stores hold, so caches can match them). */
export interface MoneySnapshot {
  expenses: Expense[];
  gullakDeposits: GullakDeposit[];
  dailyRecords: Record<string, DailyRecord>;
  planChanges: BudgetPlanChange[];
  budgetPeriods: Record<string, BudgetPeriodRecord>;
  dailyBudgetAmount: number;
  isAutoRenew: boolean;
  isBudgetModeEnabled: boolean;
  budgetCadence: BudgetCadence;
  totalAccumulatedSavings: number;
  /** Stretches the user chose not to count (away 7+ days). */
  allowancePauses?: AllowancePause[];
}

// ─── Parts that do not depend on the Home pill ────────────────────────────────
// Kept for the last snapshot so a pill switch never re-reads the whole ledger (Home's old separate memos).

interface ScopeBase {
  spentByDate: Record<string, number>;
  waterfall: WaterfallResult;
  cadencePeriodSummary: PeriodSummaryInfo | null;
  carryCoveredByDate: Record<string, number>;
  /** date -> spending a weekly / monthly budget paid. */
  periodBudgetPaidByDate: Record<string, number>;
  /** Pure Mode date -> what income and Gullak paid of its spending. */
  purePaidByDate: Record<string, { income: number; gullak: number }>;
}

let lastBase: { s: MoneySnapshot; today: string; base: ScopeBase } | null = null;

function sameSnapshot(a: MoneySnapshot, b: MoneySnapshot): boolean {
  return (
    a.expenses === b.expenses &&
    a.gullakDeposits === b.gullakDeposits &&
    a.dailyRecords === b.dailyRecords &&
    a.planChanges === b.planChanges &&
    a.dailyBudgetAmount === b.dailyBudgetAmount &&
    a.isAutoRenew === b.isAutoRenew &&
    a.isBudgetModeEnabled === b.isBudgetModeEnabled &&
    a.budgetCadence === b.budgetCadence &&
    a.budgetPeriods === b.budgetPeriods &&
    a.allowancePauses === b.allowancePauses
  );
}

function scopeBase(s: MoneySnapshot, today: string): ScopeBase {
  if (lastBase && lastBase.today === today && sameSnapshot(lastBase.s, s)) return lastBase.base;

  const spentByDate = spendingTotalsByDateKey(buildLedgerEntries(s.expenses));
  // Money waterfall: budget first -> then income -> then Gullak (time ordered, shared with the
  // expense detail screen and the Gullak total). Its own cache skips the re-run when every input is the same.
  const waterfall = computeWaterfallFromState({
    expenses: s.expenses,
    deposits: s.gullakDeposits,
    isBudgetModeEnabled: s.isBudgetModeEnabled,
    isAutoRenew: s.isAutoRenew,
    todayStr: today,
    todayBudget: s.dailyRecords[today]?.budget,
    dailyBudgetAmount: s.dailyBudgetAmount,
    records: s.dailyRecords,
    planChanges: s.planChanges,
    budgetPeriods: s.budgetPeriods,
    skipped: s.allowancePauses,
  });
  // The plan that rules TODAY decides (null on a daily day): `budgetCadence` already names the new budget on the day
  // before a switch.
  const cadencePeriodSummary =
    !s.isBudgetModeEnabled
      ? null
      : getCurrentPeriodSummary(s.planChanges, spentByDate, today, undefined, waterfall.pools);
  // Carried-over money inside the daily budgets (from a weekly / monthly budget): already in the old budget,
  // so "All" must not count it twice.
  const carryCoveredByDate = getCarryCoveredByDate(s.planChanges, s.dailyRecords, s.dailyBudgetAmount, today);

  const periodBudgetPaidByDate: Record<string, number> = {};
  const purePaidByDate: ScopeBase['purePaidByDate'] = {};
  for (const e of s.expenses) {
    const funding = waterfall.byExpense[e.id];
    if (!funding) continue;
    const d = toDateKey(e.expense_date);
    const owner = getDateOwner(s.planChanges, d);
    if (owner === 'paused') {
      const day = (purePaidByDate[d] = purePaidByDate[d] || { income: 0, gullak: 0 });
      day.income += funding.fromIncome;
      day.gullak += funding.fromGullak;
    }
    const paid = funding.fromBudget;
    if (!paid) continue;
    if (owner === 'weekly' || owner === 'monthly') periodBudgetPaidByDate[d] = round2((periodBudgetPaidByDate[d] || 0) + paid);
  }

  const base = { spentByDate, waterfall, cadencePeriodSummary, carryCoveredByDate, periodBudgetPaidByDate, purePaidByDate };
  lastBase = { s, today, base };
  return base;
}

/**
 * Pure Mode spending of the view that its own income did not pay (INS-004 point 6). That income is already in the view;
 * older income and Gullak are not, so without this the new daily budget would look overspent. What nothing could pay
 * is left out: the income that repays it is in the view (PUR-001).
 */
function pureDaysPaidFromOutside(base: ScopeBase, inScope: (d: string) => boolean): number {
  let ownIncome = 0;
  let outside = 0;
  for (const d of Object.keys(base.waterfall.byDate).filter(inScope).sort()) {
    const day = base.waterfall.byDate[d];
    const pure = base.purePaidByDate[d];
    ownIncome += day.incomeReceived;
    if (pure) outside += pure.gullak + Math.max(0, pure.income - ownIncome);
    ownIncome = Math.max(0, ownIncome - day.incomeUsed);
  }
  return round2(outside);
}

const periodOf = (filter: Filter): FilterPeriod | null =>
  filter === 'Daily' ? 'day' : filter === 'Weekly' ? 'week' : filter === 'Monthly' ? 'month' : null;

// ─── Home hero card ───────────────────────────────────────────────────────────

export interface HeroMoneyInput {
  filter: Filter;
  /** Home's "today" (`yyyy-MM-dd`). */
  today: string;
  /** The store's `getTodayRecord()` (it owns the heal / paused-allowance rules, §8.1). */
  todayRecord: DailyRecord;
  /** Account creation day (`yyyy-MM-dd`), if known. */
  userCreatedAt?: string;
}

/** Numbers for the hero details sheet (its sections and copy are built by `buildHeroDetails`). */
export interface HeroDetailsMoney {
  moneyBack: number;
  gullakAdded: number;
  activeBudgetLeft: number | undefined;
  unspentInflowLeft: number | undefined;
}

export interface HeroMoney extends PeriodSummary {
  todayBudget: number;
  todayRecordSpent: number;
  todayRemaining: number;
  isOverBudget: boolean;
  cadencePeriodSummary: PeriodSummaryInfo | null;
  details: HeroDetailsMoney;
}

export function heroMoney(s: MoneySnapshot, input: HeroMoneyInput): HeroMoney {
  const { filter, today, todayRecord, userCreatedAt } = input;
  const referenceDate = parseISO(today);
  const base = scopeBase(s, today);

  const filtered = filterExpenses(s.expenses, filter, referenceDate);
  const { totalIncome, totalSpent } = calculateExpenseTotals(filtered);

  const isBudgetConfigured = s.isBudgetModeEnabled && s.isAutoRenew && s.dailyBudgetAmount > 0;
  const todayBudget = isBudgetConfigured ? todayRecord.budget : 0;
  // Today's spent straight from the ledger for zero-lag live reactivity.
  const todayLiveSpent = base.spentByDate[today] || 0;
  const todayRecordSpent = filter === 'Daily' ? totalSpent : todayLiveSpent;
  const todayBudgetStatus = calculateBudgetStatus(todayBudget, todayRecordSpent);
  const todayRemaining = todayBudgetStatus.budgetLeftUnspent;
  const isOverBudget = todayBudgetStatus.isOverBudget;

  const externalDepositsInPeriod = getExternalDepositsInPeriod(s.gullakDeposits, filter, referenceDate);
  // Same waterfall the store's getAvailableIncomeBalance() runs (runWaterfall), read here without the hidden global.
  const availableIncomeBalance = base.waterfall.incomeRemaining;

  const period = periodOf(filter);
  const inScope = (d: string) => (period ? isDateInPeriod(d, period, referenceDate) : true);
  const scopeFunding: ScopeFunding = summarizeScope(base.waterfall, inScope, filter === 'All');

  // Daily budget now, another budget or Pure Mode earlier in this week / month.
  const isDailySoFar = !!period && period !== 'day' && getDateOwner(s.planChanges, today) === 'daily';

  const summary = calculatePeriodSummary({
    activeFilter: filter,
    dailyBudgetAmount: s.dailyBudgetAmount,
    isAutoRenew: s.isBudgetModeEnabled && s.isAutoRenew,
    todayBudget,
    dailyRecords: s.dailyRecords,
    totalIncome,
    totalSpent,
    filtered,
    userCreatedAtStr: userCreatedAt,
    referenceDate,
    // Rule 7: new money put into Gullak is not income; only the All view adds it to the card.
    externalDepositsInPeriod: filter === 'All' ? externalDepositsInPeriod : 0,
    recordsAreComplete: true,
    allTimeBudgetTotal:
      filter === 'All'
        ? allTimeBudget(
            s.dailyRecords[today] ? s.dailyRecords : { ...s.dailyRecords, [today]: todayRecord },
            s.planChanges,
            base.spentByDate,
            today,
            s.budgetPeriods,
            s.allowancePauses,
            base.waterfall.pools
          )
        : undefined,
    planChanges: s.planChanges,
    // An earlier weekly / monthly budget counts with what it paid. Its leftover is in Gullak or in the carried money.
    endedBudgetPaid:
      isDailySoFar
        ? Object.entries(base.periodBudgetPaidByDate).reduce((sum, [d, paid]) => (inScope(d) ? sum + paid : sum), 0)
        : 0,
    pureDaysPaid: isDailySoFar ? pureDaysPaidFromOutside(base, inScope) : 0,
    todaySpent: todayRecordSpent,
    spentByDate: base.spentByDate,
    availableIncomeBalance,
    funding: { incomeRemaining: scopeFunding.incomeRemaining, gullakDrawn: scopeFunding.gullakDrawn },
    carryCoveredByDate: base.carryCoveredByDate,
  });

  const activeBudgetLeft =
    filter === 'Daily' || filter === 'All' || (s.isBudgetModeEnabled && !base.cadencePeriodSummary)
      ? todayRemaining
      : undefined;
  const totalRemainingBalance = summary.isOverBudgetPeriod ? 0 : summary.primaryAmount;
  const unspentInflowLeft =
    filter === 'All'
      ? Math.min(
          summary.periodIncome,
          Math.max(0, round2(totalRemainingBalance - (todayRemaining || 0) - (s.totalAccumulatedSavings || 0)))
        )
      : undefined;

  return {
    ...summary,
    todayBudget,
    todayRecordSpent,
    todayRemaining,
    isOverBudget,
    cadencePeriodSummary: base.cadencePeriodSummary,
    details: {
      moneyBack: moneyBackInRows(filtered),
      gullakAdded: round2(externalDepositsInPeriod + autoSavedInScope(s.dailyRecords, s.budgetPeriods, inScope)),
      activeBudgetLeft,
      unspentInflowLeft,
    },
  };
}

// ─── Running budget ───────────────────────────────────────────────────

export interface AllowanceCardInput {
  /** Local "today" (`yyyy-MM-dd`). */
  today: string;
  /** `calculateTodayMetrics(getTodayRecord())`. */
  todayMetrics: TodayMetrics;
}

export interface AllowanceCardMoney {
  /** Weekly / monthly Budget Mode: the card shows the running budget period instead of today. */
  isCadenceMode: boolean;
  cadencePeriodSummary: PeriodSummaryInfo | null;
  budget: number;
  spent: number;
  remaining: number;
  isOver: boolean;
  overAmount: number;
  progressRatio: number;
  /** Who paid this card's overspend: income first, then Gullak (WAT-001). */
  funding: ScopeFunding;
}

export function allowanceCardMoney(s: MoneySnapshot, input: AllowanceCardInput): AllowanceCardMoney {
  const { today, todayMetrics } = input;
  const base = scopeBase(s, today);
  const cadencePeriodSummary = base.cadencePeriodSummary;
  const isCadenceMode = !!cadencePeriodSummary;
  const usePeriod = isCadenceMode && cadencePeriodSummary;

  const budget = usePeriod ? cadencePeriodSummary.budget : todayMetrics.budget;
  const spent = usePeriod ? cadencePeriodSummary.spent : todayMetrics.spent;
  const remaining = usePeriod ? cadencePeriodSummary.remaining : todayMetrics.remaining;
  const isOver = usePeriod ? cadencePeriodSummary.isOver : todayMetrics.isOverBudget;
  const overAmount = usePeriod ? cadencePeriodSummary.overBy : todayMetrics.overAmount;

  const start = usePeriod ? cadencePeriodSummary.periodStart : today;
  const end = usePeriod ? cadencePeriodSummary.periodEnd : today;

  return {
    isCadenceMode,
    cadencePeriodSummary,
    budget,
    spent,
    remaining,
    isOver,
    overAmount,
    progressRatio: budget > 0 ? spent / budget : 0,
    funding: summarizeScope(base.waterfall, (d) => d >= start && d <= end),
  };
}

/** Add Transaction's budget line: what stays of the running budget if the typed amount were already spent (below 0 = over). Display only. */
export function budgetLeftAfterTyping(money: { budget: number; spent: number }, typed: number): number {
  return round2(money.budget - round2(money.spent + Math.max(0, typed)));
}
