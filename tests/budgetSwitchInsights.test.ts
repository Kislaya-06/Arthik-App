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

  it('the first budget of an account also shares its full amount over its remaining days (matches Home BPR-002 #4)', () => {
    expect(worth([plan(TODAY, 'weekly', 700)], '2026-12-18', '2026-12-20')).toBeCloseTo(700, 6);
    expect(worth([plan('2026-12-16', 'monthly', 3100)], '2026-12-16', '2026-12-31')).toBeCloseTo(3100, 6);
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

describe('Home Weekly pill after mid-week switch (whole week Option 2 + Case 4)', () => {
  const row = (id: string, type: 'expense' | 'income', date: string, createdAt: string, amount: number) =>
    ({ id, user_id: 'u', amount, type, expense_date: date, created_at: createdAt, category_id: null, transaction_class: 'normal', payment_mode: 'upi', note: null }) as any;

  it('reconciles whole week (Pure + Daily + Weekly) with All pill and Gullak draw without double-counting', () => {
    const sun = '2026-12-06';
    const plans: BudgetPlanChange[] = [
      plan('2026-11-29', 'daily', 0, { isEnabled: false }),
      plan('2026-12-02', 'daily', 100),
      plan('2026-12-04', 'weekly', 300),
    ];
    const expenses = [
      row('i0', 'income', '2026-11-29', '2026-11-29T11:25:00Z', 457.09),
      row('e0', 'expense', '2026-11-29', '2026-11-29T17:49:00Z', 80),
      row('e1', 'expense', '2026-11-30', '2026-11-30T07:42:00Z', 16),
      row('i1', 'income', '2026-11-30', '2026-11-30T15:51:00Z', 18),
      row('e2', 'expense', '2026-11-30', '2026-11-30T15:54:00Z', 303),
      row('i2', 'income', '2026-12-01', '2026-11-30T21:07:00Z', 100),
      row('e3', 'expense', '2026-12-01', '2026-12-01T12:30:00Z', 130),
      row('e4', 'expense', '2026-12-02', '2026-12-02T13:45:00Z', 141),
      row('e5', 'expense', '2026-12-04', '2026-12-03T18:54:00Z', 358),
      row('i3', 'income', '2026-12-04', '2026-12-04T09:33:00Z', 46),
      row('e6', 'expense', '2026-12-04', '2026-12-04T10:48:00Z', 28),
      row('e7', 'expense', '2026-12-05', '2026-12-05T13:54:00Z', 50),
      row('i4', 'income', '2026-12-05', '2026-12-05T18:14:00Z', 107),
      row('e8', 'expense', '2026-12-05', '2026-12-05T18:15:00Z', 122),
    ];
    const dailyRecords = {
      '2026-12-02': { date: '2026-12-02', budget: 100, spent: 141, saved: 0, isFinalized: true, status: 'missed' },
      '2026-12-03': { date: '2026-12-03', budget: 100, spent: 0, saved: 100, isFinalized: true, status: 'saved' },
    } as any;
    const snap = {
      ...state(plans, {}, { expenses, dailyRecords, totalAccumulatedSavings: 0.09, dailyBudgetAmount: 100, weeklyBudgetAmount: 300 }),
    };
    const weekly = heroMoney(snap as any, {
      filter: 'Weekly', today: sun, userCreatedAt: '2026-11-29',
      todayRecord: { date: sun, budget: 0, spent: 0, saved: 0, isFinalized: false, status: 'active' } as any,
    });
    const all = heroMoney(snap as any, {
      filter: 'All', today: sun, userCreatedAt: '2026-11-29',
      todayRecord: { date: sun, budget: 0, spent: 0, saved: 0, isFinalized: false, status: 'active' } as any,
    });
    // Whole week: 100 (2 Dec paid) + 300 (weekly) = 400 budget; + 271 week income + 377.09 pre-week income = 1048.09.
    expect(weekly).toMatchObject({
      periodBudgetPool: 400,
      periodIncome: 271,
      periodSpent: 1148,
      totalAvailable: 1048.09,
      isOverBudgetPeriod: true,
      primaryAmount: 99.91,
      gullakDrawnAmount: 99.91,
      remainingIncome: 0,
      details: expect.objectContaining({ otherMoneyUsed: 377.09 }),
    });
    expect(all).toMatchObject({ isOverBudgetPeriod: false, primaryAmount: 0.09 });
  });

  it('All pill preserves Weekly/Monthly activeBudgetLeft instead of attributing it to unspent income', () => {
    const s = state([plan('2026-12-14', 'weekly', 700)], { '2026-12-14': 300 }, {
      expenses: [
        ...spend({ '2026-12-14': 300 }),
        { id: 'old_inc', user_id: 'u', amount: 5000, type: 'income', expense_date: '2026-11-10', created_at: '2026-11-10T08:00:00Z', category_id: null, transaction_class: 'normal', payment_mode: 'upi', note: null },
        { id: 'old_exp', user_id: 'u', amount: 5000, type: 'expense', expense_date: '2026-11-10', created_at: '2026-11-10T09:00:00Z', category_id: null, transaction_class: 'normal', payment_mode: 'upi', note: null },
      ],
      dailyRecords: {},
      totalAccumulatedSavings: 0,
    });
    const all = heroMoney(s as any, {
      filter: 'All', today: TODAY, userCreatedAt: '2026-11-01',
      todayRecord: { date: TODAY, budget: 0, spent: 0, saved: 0, isFinalized: false, status: 'active' } as any,
    });
    expect(all.primaryAmount).toBe(400);
    expect(all.details.activeBudgetLeft).toBe(400);
    expect(all.details.unspentInflowLeft).toBe(0);
  });

  it('Case 4 normal full week: budget + income covers spending -> Left with remaining income', () => {
    const s = state([plan('2026-12-14', 'weekly', 700)], { '2026-12-14': 500, '2026-12-15': 350 }, {
      expenses: [
        ...spend({ '2026-12-14': 500, '2026-12-15': 350 }),
        { id: 'inc', user_id: 'u', amount: 200, type: 'income', expense_date: '2026-12-14', created_at: '2026-12-14T08:00:00Z', category_id: null, transaction_class: 'normal', payment_mode: 'upi', note: null },
      ],
      dailyRecords: {},
    });
    const r = home(s, 'Weekly');
    expect(r).toMatchObject({
      periodBudgetPool: 700,
      periodIncome: 200,
      periodSpent: 850,
      totalAvailable: 900,
      isOverBudgetPeriod: false,
      primaryAmount: 50,
      remainingIncome: 50,
      gullakDrawnAmount: 0,
    });
  });

  it('Monthly #1: Weekly guide in the last 6 days of a month never exceeds remaining monthly budget', async () => {
    const { getCurrentPeriodSummary } = await import('../src/lib/budgetPeriods');
    const summary = getCurrentPeriodSummary([plan('2026-12-01', 'monthly', 3000)], { '2026-12-10': 2400 }, '2026-12-29');
    expect(summary?.remainingDays).toBe(3);
    expect(summary?.remaining).toBe(600);
    expect(summary?.suggestedWeeklyPace).toBe(600); // capped at remaining, never 1400
  });

  it('Monthly #2: cross-month week on Monthly tab uses only this month share + remaining, and shorter Spent pill drops daily fallback', () => {
    // Running week 30 Nov - 6 Dec (₹700), 500 spent on 30 Nov, 100 spent on 1 Dec. Today = 2 Dec.
    const s = state([plan('2026-11-30', 'weekly', 700)], { '2026-11-30': 500, '2026-12-01': 100 }, {
      dailyBudgetAmount: 100, dailyRecords: {},
    });
    const monthlyOnWeekly = heroMoney(s as any, {
      filter: 'Monthly', today: '2026-12-02', userCreatedAt: '2026-11-01',
      todayRecord: { date: '2026-12-02', budget: 0, spent: 0, saved: 0, isFinalized: false, status: 'active' } as any,
    });
    // In Dec: 100 paid in Dec + 100 remaining in the running week = 200 budget pool, 100 spent in Dec -> 100 left.
    expect(monthlyOnWeekly.periodBudgetPool).toBe(200);
    expect(monthlyOnWeekly.periodSpent).toBe(100);
    expect(monthlyOnWeekly.primaryAmount).toBe(100);

    // Monthly user on Weekly / Daily Spent pill never picks up stale dailyBudgetAmount (100).
    const m = state([plan('2026-12-01', 'monthly', 3000)], { '2026-12-02': 250 }, {
      dailyBudgetAmount: 100, dailyRecords: {},
    });
    for (const f of ['Daily', 'Weekly'] as const) {
      const r = heroMoney(m as any, {
        filter: f, today: '2026-12-02', userCreatedAt: '2026-11-01',
        todayRecord: { date: '2026-12-02', budget: 0, spent: 0, saved: 0, isFinalized: false, status: 'active' } as any,
      });
      expect(r.periodBudgetPool).toBe(0);
      expect(r.details.activeBudgetLeft).toBeUndefined();
      expect(r.details.runningBudget).toEqual({ title: 'Monthly budget', budget: 3000, spent: 250, remaining: 2750 });
    }
  });

  it('Bug A: "from income" Gullak deposit reduces liquid income in Weekly/Daily without changing All pill', () => {
    const s = state([plan('2026-12-14', 'weekly', 300)], {}, {
      expenses: [
        { id: 'inc', user_id: 'u', amount: 500, type: 'income', expense_date: '2026-12-14', created_at: '2026-12-14T08:00:00Z', category_id: null, transaction_class: 'normal', payment_mode: 'upi', note: null },
        { id: 'exp', user_id: 'u', amount: 450, type: 'expense', expense_date: '2026-12-15', created_at: '2026-12-15T10:00:00Z', category_id: null, transaction_class: 'normal', payment_mode: 'upi', note: null },
      ],
      gullakDeposits: [{ id: 'dep', amount: 400, date: '2026-12-14', source: 'income', created_at: '2026-12-14T09:00:00Z' }],
      dailyRecords: {},
      totalAccumulatedSavings: 350,
    });
    const weekly = home(s, 'Weekly');
    expect(weekly).toMatchObject({
      periodBudgetPool: 300,
      periodIncome: 100,
      totalAvailable: 400,
      periodSpent: 450,
      isOverBudgetPeriod: true,
      primaryAmount: 50,
      gullakDrawnAmount: 50,
      details: expect.objectContaining({ incomeMovedToGullak: 400 }),
    });
    const all = heroMoney(s as any, {
      filter: 'All', today: TODAY, userCreatedAt: '2026-11-01',
      todayRecord: { date: TODAY, budget: 0, spent: 0, saved: 0, isFinalized: false, status: 'active' } as any,
    });
    // All pill still sees full 300 + 500 - 450 = 350 (sitting in Gullak).
    expect(all.primaryAmount).toBe(350);
  });
});
