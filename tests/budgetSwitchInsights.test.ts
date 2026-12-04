/**
 * INS-001 / INS-004 (owner decision 2026-12-04): a week or month with a budget switch shows each budget on its own, and
 * the running one shows the number Home shows. BUD-003: Home never calls a week "over" for a budget that ended in it.
 * Week of these tests: Mon 14 - Sun 20 Dec 2026. Every switch starts on Fri 18.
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
import { allowanceFromHistory } from '../src/money/budgetAllowance';
import { heroMoney, allowanceCardMoney } from '../src/money/scopeMoney';
import type { BudgetPlanChange } from '../src/types';

const TODAY = '2026-12-18';
type Cadence = BudgetPlanChange['cadence'];
const plan = (effectiveFrom: string, cadence: Cadence, amount: number, extra: Partial<BudgetPlanChange> = {}): BudgetPlanChange =>
  ({ id: effectiveFrom, userId: 'u', effectiveFrom, isEnabled: true, cadence, amount, ...extra });
const spend = (byDay: Record<string, number>) =>
  Object.entries(byDay).map(([d, amount]) => ({
    id: d, user_id: 'u', amount, type: 'expense', expense_date: d, created_at: `${d}T10:00:00Z`, category_id: null,
    transaction_class: 'normal', payment_mode: 'upi', note: null,
  })) as any[];
/** 50 a day from 14 to 17 Dec. */
const fourDays = { '2026-12-14': 50, '2026-12-15': 50, '2026-12-16': 50, '2026-12-17': 50 };

function state(planChanges: BudgetPlanChange[], byDay: Record<string, number>, over: Record<string, unknown> = {}) {
  const last = planChanges[planChanges.length - 1];
  return {
    expenses: spend(byDay), gullakDeposits: [], budgetPeriods: {}, planChanges,
    dailyRecords: countedDays(planChanges, '2026-12-01', '2026-12-17') as any,
    isAutoRenew: true, isBudgetModeEnabled: true, budgetCadence: last.cadence, dailyBudgetAmount: 100,
    weeklyBudgetAmount: 700, monthlyBudgetAmount: 3100, totalAccumulatedSavings: 0, allowancePauses: [], ...over,
  };
}
const insights = (s: ReturnType<typeof state>, period: 'Weekly' | 'Monthly' = 'Weekly', offset = 0) =>
  renderHook(() => useInsightsData({ ...s, period, offset, categories: [], user: { created_at: '2026-11-01T10:00:00Z' } } as any)).result.current;
const home = (s: ReturnType<typeof state>, filter: 'Weekly' | 'Monthly') =>
  heroMoney(s as any, {
    filter, today: TODAY, userCreatedAt: '2026-11-01',
    todayRecord: { date: TODAY, budget: s.budgetCadence === 'daily' ? 100 : 0, spent: 0, saved: 0, isFinalized: false, status: 'active' } as any,
  });
const shown = (r: any) => r.budgetParts.map((p: any) => [p.label, p.kind, p.spent, p.budget]);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
});
afterEach(() => { vi.useRealTimers(); });

describe('Insights after a budget switch', () => {
  it('Pure, daily and weekly in one week: three parts, and the top card is the running weekly budget', () => {
    const s = state(
      [plan('2026-12-01', 'daily', 0, { isEnabled: false }), plan('2026-12-16', 'daily', 100), plan(TODAY, 'weekly', 300)],
      { '2026-12-14': 250, '2026-12-15': 150, '2026-12-16': 150, [TODAY]: 350 }
    );
    const r = insights(s);
    expect(r.currentTotal).toBe(900);
    expect(shown(r)).toEqual([['Fri to Sun', 'weekly', 350, 300], ['Wed to Thu', 'daily', 150, 200], ['Mon to Tue', 'none', 400, 0]]);
    expect(r.activeBudgetPool).toMatchObject({ baseBudget: 300, spent: 350, isOver: true, overAmount: 50 });
    expect(r.activeBudgetPool!.statusText).toBe('₹50 over ₹300 for Fri to Sun');
    expect(r.smartTakeaway.text).toContain('Over budget by ₹50 this week');
    expect(r.safeDailyPace).toBe(0);
    expect(allowanceCardMoney(s as any, { today: TODAY, todayMetrics: {} as any })).toMatchObject({ budget: 300, spent: 350, overAmount: 50 });
  });

  it.each<[string, BudgetPlanChange[], number, number, number]>([
    // name, plans, running budget, left of it, safe per day (Fri to Sun)
    ['daily to weekly', [plan('2026-12-01', 'daily', 100), plan(TODAY, 'weekly', 700)], 700, 700, 233],
    ['monthly to weekly', [plan('2026-12-01', 'monthly', 3100), plan(TODAY, 'weekly', 700)], 700, 700, 233],
    ['weekly to daily', [plan('2026-11-30', 'weekly', 700), plan(TODAY, 'daily', 100)], 100, 100, 100], // a daily budget: today only
    ['monthly to daily', [plan('2026-12-01', 'monthly', 3100), plan(TODAY, 'daily', 100)], 100, 100, 100],
    // 3,100 for the 14 days 18 to 31 Dec: 3 of them are worth 664.29
    ['daily to monthly', [plan('2026-12-01', 'daily', 100), plan(TODAY, 'monthly', 3100)], 664.29, 664.29, 221],
    ['weekly to monthly', [plan('2026-11-30', 'weekly', 700), plan(TODAY, 'monthly', 3100)], 664.29, 664.29, 221],
  ])('%s: what is left is the new budget, not a mix with the old one', (_name, plans, budget, left, pace) => {
    const r = insights(state(plans, fourDays));
    expect(r.activeBudgetPool).toMatchObject({ baseBudget: budget, spent: 0, remaining: left, isOver: false });
    expect(r.safeDailyPace).toBe(pace);
    expect(r.budgetParts).toHaveLength(2);
    expect(r.budgetParts[1].spent).toBe(200);
  });

  it('a weekly budget that ended early keeps its full amount, so a big first half is not called over', () => {
    const r = insights(state([plan('2026-11-30', 'weekly', 700), plan(TODAY, 'daily', 100)], { '2026-12-14': 600 }));
    expect(shown(r)[1]).toEqual(['Mon to Thu', 'weekly', 600, 700]);
    expect(r.budgetParts[1].over).toBe(0);
  });

  it('the month tab counts the weeks of a weekly part, the last one by its days inside the month', () => {
    const r = insights(state([plan('2026-12-01', 'daily', 100), plan(TODAY, 'weekly', 700)], fourDays), 'Monthly');
    // 18-20 Dec: 700, 21-27 Dec: 700, 28-31 Dec: 4 of 7 days of 700 = 400
    expect(shown(r)).toEqual([['18 to 31 Dec', 'weekly', 0, 1800], ['1 to 17 Dec', 'daily', 200, 1700]]);
  });

  it('on the day before a switch the running budget is still the old one, and the new one is not listed yet', () => {
    const r = insights(state([plan('2026-11-30', 'weekly', 700), plan('2026-12-19', 'daily', 100)], fourDays));
    expect(r.activeBudgetPool).toMatchObject({ baseBudget: 700, spent: 200, remaining: 500 });
    expect(shown(r)).toEqual([['Mon to Fri', 'weekly', 200, 700]]);
  });

  it('back from Pure Mode in the same week: one weekly budget, with what came back from Gullak', () => {
    const r = insights(state(
      [plan('2026-12-14', 'weekly', 700), plan('2026-12-16', 'weekly', 700, { isEnabled: false }), plan(TODAY, 'weekly', 700)],
      { '2026-12-14': 100, '2026-12-16': 40 }
    ));
    // 600 moved to Gullak, Pure Mode drew 40 of it, 560 came back (PUR-002): 660 in all, 560 left
    expect(shown(r)).toEqual([['Mon to Tue, Fri to Sun', 'weekly', 100, 660], ['Wed to Thu', 'none', 40, 0]]);
    expect(r.activeBudgetPool!.remaining).toBe(560);
  });

  it('a finished week with a switch has no single budget verdict, only its parts', () => {
    vi.setSystemTime(new Date('2026-12-22T12:00:00'));
    const r = insights(state([plan('2026-12-01', 'daily', 100), plan(TODAY, 'weekly', 300)], { ...fourDays, [TODAY]: 350 }), 'Weekly', -1);
    expect(r.activeBudgetPool).toBeNull();
    expect(r.budgetHealth).toMatchObject({ isOverBudget: true, overAmount: 50 });
    expect(r.budgetParts).toHaveLength(2);
  });

  it('a week with one budget has no parts and keeps its numbers', () => {
    const r = insights(state([plan('2026-11-30', 'weekly', 700)], fourDays));
    expect(r.budgetParts).toEqual([]);
    expect(r.activeBudgetPool).toMatchObject({ baseBudget: 700, remaining: 500, statusText: '₹500 left of ₹700 for the full week' });
  });
});

describe('Charts, Yearly and Custom date range after a switch (BUD-009 point 6, INS-004 point 4)', () => {
  const worth = (planChanges: BudgetPlanChange[], from: string, to: string) =>
    allowanceFromHistory(
      { planChanges, dailyRecords: countedDays(planChanges, '2026-12-01', '2026-12-17'), todayKey: TODAY, isAutoRenew: true, fallbackPlan: null },
      from, to);
  const off = (from: string) => plan(from, 'weekly', 300, { isEnabled: false });

  it('a weekly budget from Friday is worth its full amount over 3 days, then the normal rate', () => {
    const p = [plan('2026-12-01', 'daily', 100), plan(TODAY, 'weekly', 300)];
    expect(worth(p, '2026-12-18', '2026-12-18')).toBeCloseTo(100, 6);
    expect(worth(p, '2026-12-14', '2026-12-20')).toBeCloseTo(700, 6);
    expect(worth(p, '2026-12-21', '2026-12-27')).toBeCloseTo(300, 6);
  });

  it('a monthly budget from the 18th is worth its full amount by the 31st', () => {
    const p = [plan('2026-12-01', 'daily', 100), plan(TODAY, 'monthly', 1400)];
    expect(worth(p, '2026-12-18', '2026-12-31')).toBeCloseTo(1400, 6);
    expect(worth(p, '2027-01-01', '2027-01-31')).toBeCloseTo(1400, 6);
  });

  it('back from Pure Mode in the same week, the budget keeps its first start', () => {
    const p = [plan('2026-12-07', 'weekly', 700), off('2026-12-16'), plan(TODAY, 'weekly', 700)];
    expect(worth(p, '2026-12-14', '2026-12-20')).toBeCloseTo(500, 6); // 5 open days of 7
  });

  it('a new amount inside the same week does not restart the budget', () => {
    expect(worth([plan('2026-12-07', 'weekly', 700), plan(TODAY, 'weekly', 350)], '2026-12-18', '2026-12-20')).toBeCloseTo(150, 6);
  });

  it('the first budget of an account keeps the normal rate (registration proration)', () => {
    expect(worth([plan(TODAY, 'weekly', 700)], '2026-12-18', '2026-12-20')).toBeCloseTo(300, 6);
  });
});

describe('Home after a switch to daily', () => {
  it.each<[string, BudgetPlanChange]>([
    ['weekly', plan('2026-11-30', 'weekly', 700)],
    ['monthly', plan('2026-12-01', 'monthly', 3100)],
  ])('%s to daily: not over, today\'s 100 is left', (_name, before) => {
    const s = state([before, plan(TODAY, 'daily', 100)], fourDays);
    for (const filter of ['Weekly', 'Monthly'] as const) {
      expect(home(s, filter)).toMatchObject({ isOverBudgetPeriod: false, primaryAmount: 100, periodBudgetPool: 300, periodSpent: 200 });
    }
  });

  it.each([
    ['additive', 600, 800], // the whole 500 on the first day
    ['allocation', 100, 300], // the 500 pays the next daily budgets
  ] as const)('weekly to daily with carry forward (%s): not over, carried money counted once (CAR-001)', (carryMode, today, pool) => {
    const s = state([plan('2026-11-30', 'weekly', 700), plan(TODAY, 'daily', 100, { carryMode, carriedOverAmount: 500 })], fourDays);
    const record = { date: TODAY, budget: today, spent: 0, saved: 0, isFinalized: false, status: 'active' } as any;
    (s.dailyRecords as any)[TODAY] = record;
    const r = heroMoney(s as any, { filter: 'Weekly', today: TODAY, userCreatedAt: '2026-11-01', todayRecord: record });
    expect(r).toMatchObject({ isOverBudgetPeriod: false, primaryAmount: today, periodBudgetPool: pool });
  });

  it('on the day before daily to weekly, the daily budget still runs on Home', () => {
    const s = state([plan('2026-12-01', 'daily', 100), plan('2026-12-19', 'weekly', 300)], fourDays);
    const metrics = { budget: 100, spent: 0, remaining: 100, isOverBudget: false, overAmount: 0 } as any;
    expect(allowanceCardMoney(s as any, { today: TODAY, todayMetrics: metrics })).toMatchObject({ isCadenceMode: false, budget: 100, remaining: 100 });
    expect(home(s, 'Weekly').cadencePeriodSummary).toBeNull();
  });

  it('a real overspend of the ended weekly budget still shows', () => {
    const s = state([plan('2026-12-14', 'weekly', 700), plan(TODAY, 'daily', 100)], { '2026-12-14': 900 });
    expect(home(s, 'Weekly')).toMatchObject({ isOverBudgetPeriod: true, primaryAmount: 100 });
  });

  it('on the day before the switch the running weekly budget still shows', () => {
    const s = state([plan('2026-11-30', 'weekly', 700), plan('2026-12-19', 'daily', 100)], fourDays);
    expect(home(s, 'Weekly').cadencePeriodSummary).toMatchObject({ cadence: 'weekly', budget: 700, remaining: 500 });
  });
});

describe('Home after Pure Mode to daily (INS-004 point 6)', () => {
  // Pure Mode until Wed 16, daily ₹100 from Thu 17. ₹400 spent on Pure Mode days, ₹50 on Thursday.
  const plans = [plan('2026-12-01', 'daily', 0, { isEnabled: false }), plan('2026-12-17', 'daily', 100)];
  const days = { '2026-12-14': 250, '2026-12-15': 150, '2026-12-17': 50 };
  const income = (date: string, amount: number) =>
    ({ ...spend({ [date]: amount })[0], id: `inc_${date}`, type: 'income' });
  const withIncome = (byDay: Record<string, number>, ...rows: any[]) => {
    const s = state(plans, byDay);
    for (const d of Object.keys(s.dailyRecords)) if (d < '2026-12-17') delete s.dailyRecords[d];
    return { ...s, expenses: [...s.expenses, ...rows] };
  };

  it.each(['Weekly', 'Monthly'] as const)('%s: Pure Mode spending paid by older money is not over the new budget', (filter) => {
    const s = withIncome(days, income('2026-11-20', 5000));
    expect(home(s, filter)).toMatchObject({ isOverBudgetPeriod: false, primaryAmount: 150, periodBudgetPool: 200, periodSpent: 450, totalAvailable: 600 });
  });

  it('paid from Gullak: not over, and later income of the week is all still there', () => {
    const s = withIncome(days, income('2026-12-16', 1000));
    const r = home({ ...s, gullakDeposits: [{ id: 'g', amount: 400, date: '2026-12-01', source: 'external' }] as any }, 'Weekly');
    expect(r).toMatchObject({ isOverBudgetPeriod: false, primaryAmount: 1150, gullakDrawnAmount: 400, remainingIncome: 1000 });
  });

  it('paid by income of the same week: that income is counted once', () => {
    expect(home(withIncome(days, income('2026-12-14', 1000)), 'Weekly')).toMatchObject({ primaryAmount: 750, totalAvailable: 1200, remainingIncome: 600 });
  });

  it('a missing amount that the switch added as income is counted once (PUR-001)', () => {
    expect(home(withIncome(days, income('2026-12-16', 400)), 'Weekly')).toMatchObject({ isOverBudgetPeriod: false, primaryAmount: 150 });
  });

  it('a real overspend of the daily budget still shows', () => {
    const r = home(withIncome({ ...days, '2026-12-17': 350 }, { ...income('2026-11-20', 5000) }), 'Weekly');
    expect(r).toMatchObject({ isOverBudgetPeriod: true, primaryAmount: 150 });
  });

  it('Pure Mode days between a weekly and a daily budget count once each', () => {
    const s = withIncome({ '2026-12-14': 60, '2026-12-15': 150 }, income('2026-11-20', 5000));
    s.planChanges = [plan('2026-11-30', 'weekly', 700), plan('2026-12-15', 'weekly', 700, { isEnabled: false }), plan('2026-12-17', 'daily', 100)];
    expect(home(s, 'Weekly')).toMatchObject({ isOverBudgetPeriod: false, primaryAmount: 200, periodSpent: 210 });
  });
});
