/** Insights shows the truth for old, pre-sign-up and finished periods, and after a night in the background (INS-001, INS-002, INS-004). */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
vi.mock('react', async () => {
  const actual = await vi.importActual<any>('react');
  const rt = await import('./helpers/hookRuntime');
  return { ...actual, ...rt.reactHooks, default: { ...actual, ...rt.reactHooks } };
});
import { renderHook } from './helpers/hookRuntime';
import { countedDays } from './helpers/countedDays';
import { useInsightsData } from '../src/screens/insights/useInsightsData';
import { computeCategoryVsAverage } from '../src/lib/insights/habits';

const plan = (effectiveFrom: string, cadence: any, amount: number, extra: any = {}) =>
  ({ id: effectiveFrom, userId: 'u', effectiveFrom, isEnabled: true, cadence, amount, ...extra });
const spend = (m: Record<string, number>, category_id: any = null) => Object.entries(m).map(([d, amount]) => ({
  id: d, user_id: 'u', amount, type: 'expense', expense_date: d, created_at: `${d}T10:00:00Z`, category_id, transaction_class: 'normal', payment_mode: 'upi', note: null })) as any[];
const at = (s: string) => vi.setSystemTime(new Date(s));
const base = (plans: any[], m: Record<string, number>, yesterday: string, over: any = {}) => {
  const l = plans[plans.length - 1];
  return { expenses: spend(m), categories: [], gullakDeposits: [], budgetPeriods: {}, planChanges: plans,
    dailyRecords: countedDays(plans, '2025-01-01', yesterday), isAutoRenew: true, isBudgetModeEnabled: true, budgetCadence: l.cadence,
    dailyBudgetAmount: 100, weeklyBudgetAmount: 700, monthlyBudgetAmount: 3100, totalAccumulatedSavings: 0, allowancePauses: [],
    user: { created_at: '2026-11-01T10:00:00Z' }, ...over } as any;
};
const run = (s: any, period: string, offset = 0) => renderHook(() => useInsightsData({ ...s, period, offset })).result.current as any;
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); at('2026-12-18T12:00:00'); });
afterEach(() => vi.useRealTimers());

const PURE = { isEnabled: false };

describe('Insights: periods without a budget (INS-004)', () => {
  it('a Pure Mode month or week seen in Budget Mode is never over budget, also with income in it', () => {
    const s = base([plan('2026-11-01', 'daily', 0, PURE), plan('2026-12-14', 'daily', 100)], { '2026-11-10': 5000, '2026-12-08': 900 }, '2026-12-17');
    s.expenses = [...s.expenses, { ...s.expenses[0], id: 'inc', type: 'income', amount: 100, expense_date: '2026-11-02' }];
    const month = run(s, 'Monthly', -1);
    expect(month).toMatchObject({ hasBudget: false, activeBudgetPool: null });
    expect(month.smartMonthlyTakeaway.text).not.toMatch(/budget/i);
    const week = run(s, 'Weekly', -1);
    expect(week).toMatchObject({ hasBudget: false, activeBudgetPool: null });
    expect(week.smartTakeaway.text).not.toMatch(/budget/i);
  });

  it('a real overspend of a budget still shows', () => {
    const r = run(base([plan('2026-11-01', 'daily', 100)], { '2026-12-08': 900 }, '2026-12-17'), 'Weekly', -1);
    expect(r.smartTakeaway.text).toContain('Over budget by ₹200');
  });

  it('a year, month or week before sign-up has no budget money', () => {
    const s = base([plan('2026-01-10', 'daily', 100)], { '2025-12-20': 500 }, '2026-12-17', { user: { created_at: '2026-01-10T10:00:00Z' } });
    const year = run(s, 'Yearly', -1);
    expect(year.yearlyInflow).toBe(0);
    expect(year.yearlyCashFlowData.totalIncome).toBe(0);
    expect(run(s, 'Monthly', -12).monthlyEffectiveBudget.effectiveBudget).toBe(0);
    expect(run(s, 'Weekly', -52).effectiveBudgetResult.effectiveBudget).toBe(0);
  });

  it('a sign-up just after local midnight counts from the local day, not the UTC day', () => {
    // 00:30 on 3 Dec on this phone. In India that is still 2 Dec in UTC.
    const created_at = new Date(2026, 11, 3, 0, 30).toISOString();
    const s = base([plan('2026-12-03', 'daily', 100)], { '2026-12-05': 10 }, '2026-12-17', { user: { created_at } });
    const year = run(s, 'Yearly');
    expect(year.yearlyActiveDays).toBe(16);
    expect(year.yearlyInflow).toBe(1600);
    expect(run(s, 'Monthly').monthlyEffectiveBudget.effectiveBudget).toBe(2900);
  });
});

describe('Insights left open while the day changes (INS-001)', () => {
  const s = () => base([plan('2026-11-01', 'daily', 100)], { '2026-12-14': 50, '2026-12-18': 70 }, '2026-12-17');
  const open = (state: any) => renderHook((p: any) => useInsightsData({ ...state, period: 'Weekly', offset: 0, ...p }), { focusTime: Date.now() } as any);

  it.each([['Sunday', '2026-12-20T09:00:00'], ['the next Monday', '2026-12-21T09:00:00']])('on %s it shows what a fresh screen shows', (_n, later) => {
    const state = s();
    const h = open(state);
    at(later);
    h.rerender({ focusTime: Date.now() });
    const r = h.result.current as any;
    const fresh = run(state, 'Weekly');
    for (const key of ['elapsedDaysInWeek', 'safeDailyPace', 'weeklyData', 'currentTotal', 'allowanceHistory', 'smartTakeaway']) {
      expect(r[key], key).toEqual(fresh[key]);
    }
  });
});

describe('Insights: saved count of a period under another budget (INS-002)', () => {
  it.each([['weekly', 700], ['monthly', 3100]])('daily November seen with a %s budget keeps its saved days', (cadence, amount) => {
    const s = base([plan('2026-11-01', 'daily', 100), plan('2026-12-01', cadence, amount)], { '2026-11-20': 50 }, '2026-11-30');
    expect(run(s, 'Monthly', -1).monthlyGullakSavings).toMatchObject({ totalSaved: 3000, pillLabel: '30 Saved Days' });
  });
  it('nothing saved yet keeps the word of the budget', () => {
    expect(run(base([plan('2026-12-01', 'weekly', 700)], {}, '2026-12-17'), 'Monthly').monthlyGullakSavings.pillLabel).toBe('0 Saved Weeks');
  });
});

describe('Insights: one answer on the screen (owner decisions 2026-12-04)', () => {
  it('INS-002: a daily-budget week is not measured with the monthly budget of today', () => {
    const r = run(base([plan('2026-11-01', 'daily', 500), plan('2026-12-01', 'monthly', 3100)], { '2026-11-17': 2000 }, '2026-11-30'), 'Weekly', -4);
    expect(r).toMatchObject({ activeCadence: 'daily', weeklyMonthlyBudgetShare: null });
    expect(r.smartTakeaway.text).not.toContain('monthly budget');
    expect(r.weeklyGullak.pillLabel).toBe('7 Saved Days');
  });
  it('INS-002: a monthly-budget week keeps its share after a switch to daily', () => {
    const r = run(base([plan('2026-11-01', 'monthly', 3000), plan('2026-12-01', 'daily', 100)], { '2026-11-17': 600 }, '2026-12-17'), 'Weekly', -4);
    expect(r.weeklyMonthlyBudgetShare).toMatchObject({ percentage: 20, status: 'on_track' });
  });
  it('INS-002: a finished week that changed to a monthly budget counts only the days of that budget', () => {
    const r = run(base([plan('2026-11-01', 'daily', 100), plan('2026-12-10', 'monthly', 2200)], { '2026-12-07': 900, '2026-12-11': 110 }, '2026-12-09'), 'Weekly', -1);
    expect(r.weeklyMonthlyBudgetShare).toMatchObject({ percentage: 5, status: 'on_track' });
  });
  it('INS-002: above the week part of a monthly budget is never "On Track" or "Healthy pace"', () => {
    const week = (spent: number) => run(base([plan('2026-11-01', 'monthly', 3100)], { '2026-12-14': spent }, '2026-12-17'), 'Weekly');
    expect(week(700).smartTakeaway.text).toContain('Healthy pace');
    const over = week(750);
    expect(over.weeklyMonthlyBudgetShare).toMatchObject({ percentage: 24, pillText: 'High Burn', pillIcon: 'highBurn' });
    expect(over.smartTakeaway).toMatchObject({ status: 'coral', text: 'Over budget by ₹50 this week. Mon had the highest outflow.' });
    expect(week(800).smartTakeaway.text).toContain('High burn: 26%');
  });
  it('MNY-001: Cash Flow counts entries dated before sign-up, the budget still starts at sign-up', () => {
    const s = base([plan('2026-12-10', 'daily', 100)], { '2026-12-03': 2000, '2026-12-15': 50 }, '2026-12-17', { user: { created_at: '2026-12-10T10:00:00Z' } });
    const r = run(s, 'Monthly');
    expect(r.monthlyCashFlowData).toMatchObject({ totalSpent: r.currentTotal, totalIncome: 900 });
    expect(r.monthlyCashFlowData.weeks.map((w: any) => w.spent)).toEqual([2000, 0, 50, 0]);
  });
  it('INS-014: a category average leaves out the months before the first day of history', () => {
    const rows = (now: number) => spend({ '2026-10-10': 1000, '2026-11-10': 1000, '2026-12-10': now }, 'food');
    const months = [['2026-11-01', '2026-11-30'], ['2026-10-01', '2026-10-31'], ['2026-09-01', '2026-09-30']].map(([start, end]) => ({ start, end }));
    const dec = { start: '2026-12-01', end: '2026-12-31' };
    expect(computeCategoryVsAverage(rows(1000), dec, months, '2026-10-05')).toEqual([]);
    expect(computeCategoryVsAverage(rows(2000), dec, months, '2026-10-05')).toMatchObject([{ average: 1000, ratio: 2, periods: 2 }]);
  });
});

describe('Insights: small words and averages', () => {
  const week = { '2026-12-14': 700, '2026-12-15': 700, '2026-12-16': 700, '2026-12-17': 700, '2026-12-18': 700, '2026-12-19': 1000 };
  const dynamics = () => run(base([plan('2026-11-01', 'daily', 1000)], week, '2026-12-18'), 'Weekly').weekdayWeekendDynamics;
  it('on Saturday the weekend average counts Saturday only, on Sunday both days', () => {
    at('2026-12-19T20:00:00');
    expect(dynamics()).toMatchObject({ headline: '1.4x higher on weekends', detail: 'Sat ₹1,000/day vs Mon–Fri ₹700/day' });
    at('2026-12-20T20:00:00');
    expect(dynamics().detail).toBe('Sat–Sun ₹500/day vs Mon–Fri ₹700/day');
  });
  it('a finished month or year is not "so far" or "in progress"', () => {
    const s = base([plan('2025-12-01', 'daily', 0, PURE)], { '2025-12-10': 900 }, '2026-12-17', { isBudgetModeEnabled: false, user: { created_at: '2025-12-01T10:00:00Z' } });
    expect(run(s, 'Monthly', -12).monthlyPeakWeek.text).toBe('All spending was in W2');
    expect(run(s, 'Yearly', -1).yearlyCashFlowData.chartSubtitle).toBe('All spending was in December, ₹900');
  });
  it('an empty year says so', () => {
    const r = run(base([plan('2026-11-01', 'daily', 0, PURE)], {}, '2026-12-17', { isBudgetModeEnabled: false }), 'Yearly');
    expect(r.smartYearlyTakeaway.text).toBe('Nothing logged in this year.');
  });
});
