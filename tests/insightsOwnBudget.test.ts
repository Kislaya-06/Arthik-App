/**
 * Insights tells one story in every mode (owner decisions 2026-12-04): a period is judged by its own budget (INS-004),
 * "safe" is only the budget open now (INS-001), money in is counted when it was given (INS-006).
 * Today is Thu 17 Dec 2026 unless a test says otherwise.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
vi.mock('react', async () => {
  const actual = await vi.importActual<any>('react');
  const rt = await import('./helpers/hookRuntime');
  return { ...actual, ...rt.reactHooks, default: { ...actual, ...rt.reactHooks } };
});
import { renderHook } from './helpers/hookRuntime';
import { countedDays } from './helpers/countedDays';
import { useInsightsData } from '../src/screens/insights/useInsightsData';
import { budgetGivenBetween } from '../src/money/budgetGiven';
import { computeSmartWeeklyTakeaway } from '../src/lib/weeklyInsightsUtils';
import { computeSmartMonthlyTakeaway } from '../src/lib/monthlyInsightsUtils';
import { budgetPaceNote } from '../src/lib/insightsCommon';
import { computeYearlyGullakMilestones } from '../src/lib/chartUtils';

const plan = (effectiveFrom: string, cadence: any, amount: number, extra: any = {}) =>
  ({ id: effectiveFrom, userId: 'u', effectiveFrom, isEnabled: true, cadence, amount, ...extra });
const off = (effectiveFrom: string, cadence: any = 'weekly') => plan(effectiveFrom, cadence, 0, { isEnabled: false });
const row = (date: string, amount: number, type = 'expense') => ({
  id: `${type}${date}`, user_id: 'u', amount, type, expense_date: date, created_at: `${date}T10:00:00Z`, category_id: null,
  transaction_class: 'normal', payment_mode: 'upi', note: null });
const state = (plans: any[], spent: Record<string, number>, over: any = {}) => {
  const last = plans[plans.length - 1];
  return {
    expenses: Object.entries(spent).map(([d, n]) => row(d, n)), categories: [], gullakDeposits: [], budgetPeriods: {}, planChanges: plans,
    dailyRecords: countedDays(plans, '2026-11-01', '2026-12-16'), isAutoRenew: last.isEnabled, isBudgetModeEnabled: last.isEnabled,
    budgetCadence: last.cadence, dailyBudgetAmount: 100, weeklyBudgetAmount: 700, monthlyBudgetAmount: 3100,
    totalAccumulatedSavings: 0, allowancePauses: [], user: { created_at: '2026-11-01T10:00:00Z' }, ...over,
  } as any;
};
const run = (s: any, period: string, offset = 0) => renderHook(() => useInsightsData({ ...s, period, offset })).result.current as any;
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-17T12:00:00')); });
afterEach(() => vi.useRealTimers());

describe('INS-004: the mode of today never changes an old period', () => {
  const weekly = plan('2026-11-02', 'weekly', 700);

  it('a finished week keeps its verdict after a switch to Pure Mode', () => {
    const spent = { '2026-12-08': 900 };
    const inBudget = run(state([weekly], spent), 'Weekly', -1);
    const inPure = run(state([weekly, off('2026-12-14')], spent), 'Weekly', -1);
    expect(inPure.hasBudget).toBe(true);
    expect(inPure.activeBudgetPool).toMatchObject({ isOver: true, overAmount: 200 });
    expect(inPure.activeBudgetPool).toEqual(inBudget.activeBudgetPool);
    expect(inPure.smartTakeaway).toEqual(inBudget.smartTakeaway);
  });

  it('a running week that went to Pure Mode lists its budget, and has no budget to spend now', () => {
    const r = run(state([weekly, off('2026-12-17')], { '2026-12-14': 600, '2026-12-17': 50 }), 'Weekly');
    expect(r.budgetParts.map((p: any) => [p.label, p.kind, p.spent, p.budget])).toEqual([
      ['Thu to Sun', 'none', 50, 0], ['Mon to Wed', 'weekly', 600, 700]]);
    expect(r).toMatchObject({ hasBudget: false, activeBudgetPool: null });
    expect(r.smartTakeaway.text).not.toMatch(/budget/i);
  });

  it('a running Pure Mode week has no budget', () => {
    expect(run(state([weekly, off('2026-12-14')], { '2026-12-15': 50 }), 'Weekly')).toMatchObject({ hasBudget: false, budgetParts: [] });
  });

  it('the daily line of the weekly chart stays on old daily days', () => {
    const r = run(state([plan('2026-11-02', 'daily', 100), off('2026-12-14', 'daily')], { '2026-12-08': 10 }), 'Weekly', -1);
    expect(r.weeklyFlowData.map((d: any) => d.line)).toEqual([100, 100, 100, 100, 100, 100, 100]);
  });

  it('INS-006: "X of Y months kept" stays in Pure Mode', () => {
    const r = run(state([plan('2026-11-01', 'monthly', 3000), off('2026-12-01', 'monthly')], { '2026-11-10': 2000 }), 'Yearly');
    expect(r.annualBudgetDiscipline).toMatchObject({ canDisplay: true, keptMonths: 1, totalCompletedMonths: 1 });
  });

  it('INS-006: a month with a switch is kept when none of its budgets was over, like its Monthly tab', () => {
    const plans = (first: any) => [first, plan('2026-11-20', 'daily', 100)];
    // Monthly 3,000 ended early on 19 Nov with 2,500 spent: not over.
    const spent = { '2026-11-10': 2500, '2026-12-02': 10 };
    const s = state(plans(plan('2026-11-01', 'monthly', 3000)), spent);
    expect(run(s, 'Monthly', -1).monthlyBudgetHealth.isOverBudget).toBe(false);
    expect(run(s, 'Yearly').annualBudgetDiscipline).toMatchObject({ keptMonths: 1, totalCompletedMonths: 1 });
    // 1,500 spent on daily days worth 1,100: over.
    expect(run(state(plans(plan('2026-11-01', 'monthly', 3000)), { '2026-11-25': 1500 }), 'Yearly').annualBudgetDiscipline).toMatchObject({ keptMonths: 0 });
  });
});

describe('INS-001: safe is only the budget open now', () => {
  const daily = [plan('2026-11-02', 'daily', 100)];

  it('daily budget: today only, never the money of older days (it is in Gullak)', () => {
    for (const period of ['Weekly', 'Monthly']) {
      const r = run(state(daily, { '2026-12-14': 1, '2026-12-17': 40 }), period);
      expect(r.activeBudgetPool, period).toMatchObject({ baseBudget: 100, spent: 40, remaining: 60, isOver: false, statusText: '₹60 left of ₹100 today' });
      expect(period === 'Weekly' ? r.safeDailyPace : r.monthlySafeDailyPace, period).toBe(60);
    }
  });

  it('daily budget over today, also when the week has saved money or income', () => {
    const s = state(daily, { '2026-12-17': 150 });
    s.expenses.push(row('2026-12-15', 5000, 'income'));
    const r = run(s, 'Weekly');
    expect(r.activeBudgetPool).toMatchObject({ isOver: true, overAmount: 50, statusText: '₹50 over ₹100 today' });
    expect(r).toMatchObject({ safeDailyPace: 0, overWithinIncome: 0 });
    expect(r.smartTakeaway.text).toContain('Over budget by ₹50 today');
  });

  it('weekly budget on the Monthly tab: this week only', () => {
    const r = run(state([plan('2026-11-02', 'weekly', 700)], { '2026-12-02': 100, '2026-12-15': 300 }), 'Monthly');
    expect(r.activeBudgetPool).toMatchObject({ baseBudget: 700, remaining: 400, statusText: '₹400 left of ₹700 this week' });
    expect(r.monthlySafeDailyPace).toBe(100); // Thu to Sun
  });

  it('the words name the day or week that is open', () => {
    const p = { currentTotal: 10, isBudgetMode: true, isOverBudget: false, overAmount: 0, savedDaysCount: 0, weekSavings: 0, totalMonthSavings: 0,
      isCurrentWeek: true, isCurrentMonth: true, safeDailyPace: 60, remainingDays: 15, remainingBudget: 60, transactionCount: 1, dailyAverageBurn: 1, monthlyDailyBurnPace: 1 };
    expect(computeSmartWeeklyTakeaway({ ...p, openBudgetSpan: 'today' }).text).toBe('On track: ₹60 left to spend today.');
    expect(computeSmartMonthlyTakeaway({ ...p, openBudgetSpan: 'today' }).text).toBe('On track: ₹60 left to spend today.');
    expect(computeSmartMonthlyTakeaway({ ...p, openBudgetSpan: 'week' }).text).toBe('On track: ₹60/day left to spend until Sunday.');
    expect(computeSmartMonthlyTakeaway({ ...p, isOverBudget: true, overAmount: 50, openBudgetSpan: 'week' }).text).toBe('Over budget by ₹50 this week.');
    const note = (over: object) => budgetPaceNote({ isCurrentPeriod: true, isOver: false, isOverWithinIncome: false, safeDailyPace: 60, openBudgetSpan: 'today', ...over });
    expect([note({}), note({ isOver: true }), note({ safeDailyPace: 0 })]).toEqual(['₹60 is safe today', 'Over budget today', 'Budget used up today']);
  });

  it('a budget as long as the tab keeps its full-period numbers', () => {
    expect(run(state([plan('2026-11-02', 'weekly', 700)], { '2026-12-15': 300 }), 'Weekly').activeBudgetPool.statusText).toBe('₹400 left of ₹700 for the full week');
    expect(run(state([plan('2026-12-01', 'monthly', 3100)], { '2026-12-15': 300 }), 'Monthly').activeBudgetPool.statusText).toBe('₹2,800 left of ₹3,100 for the full month');
  });

  it('a finished week of a daily budget is still judged as a week', () => {
    expect(run(state(daily, { '2026-12-08': 900 }), 'Weekly', -1).activeBudgetPool).toMatchObject({ baseBudget: 700, overAmount: 200 });
  });

  it('INS-007: the estimate is still compared with the full period', () => {
    expect(run(state(daily, { '2026-12-14': 1 }), 'Weekly').fullPeriodBudget).toBe(700);
    expect(run(state([plan('2026-12-01', 'monthly', 3100), plan('2026-12-15', 'daily', 100)], {}), 'Monthly').fullPeriodBudget).toBeNull();
  });
});

describe('INS-006: money in is counted on the day it was given', () => {
  const h = (planChanges: any[]) => ({ planChanges, dailyRecords: countedDays(planChanges, '2026-11-01', '2026-12-16'), todayKey: '2026-12-17', isAutoRenew: true, fallbackPlan: null }) as any;

  it('a monthly budget counts in full on its first day', () => {
    const r = run(state([plan('2026-12-04', 'monthly', 3100)], { '2026-12-05': 1500 }, { user: { created_at: '2026-12-04T10:00:00Z' } }), 'Monthly');
    expect(r.monthlyCashFlowData).toMatchObject({ totalIncome: 3100, totalSpent: 1500 });
    expect(r.monthlyCashFlowData.weeks.map((w: any) => w.income)).toEqual([3100, 0, 0, 0]);
  });

  it('a monthly budget that ended early still counts in full (its rest is in Gullak)', () => {
    const plans = [plan('2026-12-01', 'monthly', 3100), plan('2026-12-16', 'daily', 100)];
    expect(budgetGivenBetween(h(plans), '2026-12-01', '2026-12-31')).toBe(3300);
  });

  it('carried money is counted once (CAR-001)', () => {
    const carry = (mode: string) => [plan('2026-12-14', 'weekly', 700), plan('2026-12-16', 'daily', 100, { carryMode: mode, carriedOverAmount: 650 })];
    // 650 of the 700 pays the daily budgets of 16 and 17 Dec.
    expect(budgetGivenBetween(h(carry('allocation')), '2026-12-01', '2026-12-31')).toBe(700);
  });

  it('a week across two months is shared by its days', () => {
    const plans = [plan('2026-11-30', 'weekly', 700)];
    expect(budgetGivenBetween(h(plans), '2026-11-30', '2026-11-30')).toBe(100);
    expect(budgetGivenBetween(h(plans), '2026-12-01', '2026-12-06')).toBe(600);
  });
});

describe('Gullak and Money in share one place (GUL-002, INS-002)', () => {
  it('Pure Mode now: the running week shows money in, a finished budget week keeps its Gullak amount', () => {
    const s = state([plan('2026-11-02', 'weekly', 700), off('2026-12-14')], { '2026-12-08': 200 },
      { budgetPeriods: { w: { id: 'w', cadence: 'weekly', periodStart: '2026-12-07', activeStart: '2026-12-07', activeEnd: '2026-12-13', budgetAmount: 700, amountSpent: 200, amountSaved: 500, status: 'saved' } } });
    s.expenses.push(row('2026-12-15', 2000, 'income'));
    expect(run(s, 'Weekly')).toMatchObject({ showsGullak: false, moneyIn: 2000 });
    const last = run(s, 'Weekly', -1);
    expect(last.showsGullak).toBe(true);
    expect(last.weeklyGullak.totalSaved).toBe(500);
  });

  it('on the Monthly tab money in is the Cash Flow total', () => {
    const r = run(state([plan('2026-11-02', 'weekly', 700), off('2026-12-14')], { '2026-12-08': 200 }), 'Monthly');
    expect(r.showsGullak).toBe(false);
    expect(r.moneyIn).toBe(r.monthlyCashFlowData.totalIncome);
    expect(r.moneyIn).toBe(1300); // 1-6 Dec: 600 of the week from 30 Nov, 7-13 Dec: 700
  });

  it('INS-002: a monthly budget that ended in the week is in that week, without 30 saved days', () => {
    const s = state([plan('2026-11-01', 'monthly', 3000), plan('2026-12-01', 'daily', 100)], {},
      { budgetPeriods: { m: { id: 'm', cadence: 'monthly', periodStart: '2026-11-01', activeStart: '2026-11-01', activeEnd: '2026-11-30', budgetAmount: 3000, amountSpent: 0, amountSaved: 3000, status: 'saved' } } });
    vi.setSystemTime(new Date('2026-12-01T12:00:00'));
    const monthWeek = run(s, 'Weekly');
    const total = monthWeek.weeklyGullak.totalSaved;
    expect(total).toBeGreaterThanOrEqual(3000);
    expect(monthWeek.weeklyGullak.savedDaysCount).toBeLessThanOrEqual(7);
  });
});

describe('INS-011: the best streak of the year counts every kind of budget', () => {
  const period = (cadence: any, activeStart: string, activeEnd: string, amountSaved: number) =>
    ({ id: activeStart, cadence, activeStart, activeEnd, amountSaved, status: amountSaved > 0 ? 'saved' : 'missed' }) as any;
  const year = (records: any[], periods: any[], cadence: any) =>
    computeYearlyGullakMilestones(new Date(2026, 0, 1), new Date(2026, 11, 31), records, [], 0, periods, cadence);

  it('weekly and monthly budgets count weeks and months', () => {
    const weeks = [period('weekly', '2026-11-02', '2026-11-08', 100), period('weekly', '2026-11-09', '2026-11-15', 50), period('weekly', '2026-11-16', '2026-11-22', 0)];
    expect(year([], weeks, 'weekly')).toMatchObject({ bestStreakInYear: 2, bestStreakUnit: 'week' });
    expect(year([], [period('monthly', '2026-10-01', '2026-10-31', 5), period('monthly', '2026-11-01', '2026-11-30', 5)], 'monthly')).toMatchObject({ bestStreakInYear: 2, bestStreakUnit: 'month' });
  });

  it('shows the kind of budget of now, or another one that has a streak', () => {
    const days = ['2026-11-02', '2026-11-03', '2026-11-04'].map((date) => ({ date, saved: 10, status: 'saved' }));
    expect(year(days, [period('weekly', '2026-11-09', '2026-11-15', 100)], 'weekly')).toMatchObject({ bestStreakInYear: 1, bestStreakUnit: 'week' });
    expect(year(days, [], 'weekly')).toMatchObject({ bestStreakInYear: 3, bestStreakUnit: 'day' });
  });
});
