/**
 * The budget calculation is skipped only when nothing it reads has changed (settledInputs.ts).
 * Protects WAT-001 / BAL-001: a skipped run must never leave an old balance on screen.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.useFakeTimers({ toFake: ['Date'] });

const h = vi.hoisted(() => ({
  user: { id: 'u', created_at: '2026-01-01T00:00:00Z' },
  runs: 0,
  results: [] as unknown[],
  notified: [] as string[],
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));
const chain: any = new Proxy(function () {}, {
  get: (_t, p) => (p === 'then' ? (res: any) => res({ data: null, error: null }) : () => chain),
});
vi.mock('../src/config/supabase', () => ({ supabase: { from: () => chain } }));
vi.mock('../src/store/authStore', () => ({
  useAuthStore: { getState: () => ({ user: h.user }) },
  registerStoreResetCallback: () => {},
}));
vi.mock('../src/store/networkStore', () => ({ useNetworkStore: { getState: () => ({ isOffline: false }) } }));
vi.mock('../src/store/notificationStore', () => ({
  useNotificationStore: {
    getState: () => ({ addNotification: (n: any) => h.notified.push(n.id), removeNotification: vi.fn(), setOwnerUserId: vi.fn() }),
  },
}));
vi.mock('../src/lib/notificationService', () => ({ triggerDeviceNotification: vi.fn() }));
vi.mock('expo-crypto', () => ({ randomUUID: () => 'id' }));
vi.mock('react-native', () => ({ Platform: { OS: 'android' }, AppState: { addEventListener: () => ({ remove() {} }) } }));
vi.mock('../src/lib/moneyWaterfall', async (original) => {
  const real = await original<typeof import('../src/lib/moneyWaterfall')>();
  return {
    ...real,
    computeWaterfallFromState: (input: Parameters<typeof real.computeWaterfallFromState>[0]) => {
      h.runs++;
      const result = real.computeWaterfallFromState(input);
      h.results.push(result);
      return result;
    },
  };
});

import { useDailyBudgetStore, registerExpenseGetter, registerExpensesLoadedGetter } from '../src/store/dailyBudgetStore';
import { registerExpensesFreshGetter } from '../src/store/dailyBudget/expenseBridge';
import { markOpenDayKnown } from '../src/store/dailyBudget/lastOpenSync';
import { markDeficitCheckPending, clearDeficitCheckPending } from '../src/store/dailyBudget/deficitCheck';

const st = () => useDailyBudgetStore.getState();
const at = (date: string) => vi.setSystemTime(new Date(`${date}T12:00:00`));
const plan = (effectiveFrom: string, cadence: any, amount: number, isEnabled = true) =>
  ({ id: effectiveFrom, userId: 'u', effectiveFrom, isEnabled, cadence, amount, createdAt: effectiveFrom }) as any;
const entry = (id: string, amount: number, date: string, type = 'expense') =>
  ({ id, amount, type, expense_date: date, created_at: date, user_id: 'u', payment_mode: 'upi' }) as any;

let expenses: any[] = [];
let loaded = true;
let fresh = true;

const start = (state: Record<string, any> = {}) => {
  expenses = [entry('a', 40, '2026-11-02')];
  loaded = fresh = true;
  h.user = { id: 'u', created_at: '2026-01-01T00:00:00Z' };
  h.notified = [];
  registerExpenseGetter(() => expenses);
  registerExpensesLoadedGetter(() => loaded);
  registerExpensesFreshGetter(() => fresh);
  at('2026-11-03');
  st().resetDailyBudget();
  markOpenDayKnown('u');
  useDailyBudgetStore.setState({
    ownerUserId: 'u', hydratedForUserId: 'u', isBudgetModeEnabled: true, isAutoRenew: true, budgetCadence: 'daily',
    dailyBudgetAmount: 100, planChanges: [plan('2026-11-01', 'daily', 100)], ...state,
  });
};
const sync = () => st().syncWithExpenses(expenses);
/** How many times the money was calculated during `action`. */
const runsDuring = (action: () => void) => {
  const before = h.runs;
  action();
  return h.runs - before;
};
const settle = () => {
  for (let i = 0; i < 4; i++) sync();
  expect(runsDuring(sync)).toBe(0);
};

describe.each([
  ['daily', {}],
  ['weekly', { budgetCadence: 'weekly', weeklyBudgetAmount: 700, planChanges: [plan('2026-11-01', 'weekly', 700)] }],
  ['Pure Mode', { isBudgetModeEnabled: false, isAutoRenew: false, planChanges: [plan('2026-11-01', 'daily', 100, false)] }],
] as const)('%s: nothing changed, nothing calculated', (_name, state) => {
  beforeEach(() => start(state));

  it('opening a tab again does not calculate, and keeps the same state', () => {
    settle();
    const before = st();
    sync();
    st().checkAndRollover(expenses);
    expect(st()).toBe(before);
  });

  it.each<[string, () => void]>([
    ['an expense is added', () => { expenses = [...expenses, entry('b', 10, '2026-11-03')]; }],
    ['an expense is edited', () => { expenses = [{ ...expenses[0], amount: 60 }]; }],
    ['an expense is deleted', () => { expenses = []; }],
    ['the day changes', () => at('2026-11-04')],
    ['the list becomes fresh from the server', () => { fresh = false; }],
    ['the list becomes loaded', () => { loaded = false; }],
    ['a deposit is added', () => useDailyBudgetStore.setState({
      gullakDeposits: [{ id: 'd', amount: 50, date: '2026-11-03', source: 'external', created_at: '2026-11-03' } as any] })],
    ['the plan changes', () => useDailyBudgetStore.setState({ planChanges: [...st().planChanges, plan('2026-11-09', 'daily', 200)] })],
    ['the days that count change', () => useDailyBudgetStore.setState({ allowancePauses: [{ from: '2026-11-01', to: '2026-11-01' }] as any })],
    ['the deficit check is waiting', () => void markDeficitCheckPending('u', '2026-11-03')],
    ['the opened day becomes known', () => markOpenDayKnown(null)],
    ['the account start changes', () => { h.user = { id: 'u', created_at: '2026-02-01T00:00:00Z' }; }],
  ])('calculates again when %s', async (_what, change) => {
    settle();
    change();
    expect(runsDuring(sync)).toBeGreaterThan(0);
    await clearDeficitCheckPending('u');
  });
});

it('calculates again when the caller passes another list than the store has', () => {
  start();
  settle();
  expect(runsDuring(() => st().syncWithExpenses([...expenses, entry('b', 10, '2026-11-03')]))).toBeGreaterThan(0);
  expect(st().dailyRecords['2026-11-03'].spent).toBe(10);
});

it.each([
  ['daily', {}],
  ['weekly', { budgetCadence: 'weekly', weeklyBudgetAmount: 700, planChanges: [plan('2026-11-01', 'weekly', 700)] }],
] as const)('%s: a run whose records did not change works the money out only once', (_name, state) => {
  start(state);
  settle();
  expenses = [...expenses];
  h.results = [];
  st().checkAndRollover(expenses);
  expect(h.results.length).toBeGreaterThan(1);
  expect(new Set(h.results).size).toBe(1);
});

it('nothing runs for a user whose budget is not loaded, and the first run after that is not skipped', () => {
  start({ hydratedForUserId: null });
  for (let i = 0; i < 3; i++) sync();
  useDailyBudgetStore.setState({ hydratedForUserId: 'u' });
  sync();
  expect(st().dailyRecords['2026-11-02']).toMatchObject({ spent: 40, saved: 60, isFinalized: true });
  expect(st().totalAccumulatedSavings).toBe(60);
});

it('40 days of random use: same money, records and notifications with and without skipping', () => {
  const play = (alwaysCalculate: boolean, seed: number) => {
    let x = seed;
    const rnd = (n: number) => Math.floor(((x = (x * 48271) % 2147483647) / 2147483647) * n);
    start();
    const seen: unknown[] = [];
    let skipped = 0;
    for (let i = 0; i < 160; i++) {
      const day = new Date(Date.UTC(2026, 10, 3 + Math.floor(i / 4))).toISOString().slice(0, 10);
      at(day);
      const what = rnd(10);
      if (what === 0) expenses = [...expenses, entry(`e${i}`, 1 + rnd(180), day)];
      if (what === 1) expenses = [...expenses, entry(`i${i}`, 1 + rnd(300), day, 'income')];
      if (what === 2 && expenses.length) expenses = expenses.filter((_, n) => n !== rnd(expenses.length));
      if (what === 3) fresh = !fresh;
      if (what === 4 && rnd(4) === 0) {
        const cadence = (['daily', 'weekly', 'monthly'] as const)[rnd(3)];
        const next = new Date(Date.UTC(2026, 10, 4 + Math.floor(i / 4))).toISOString().slice(0, 10);
        st().planChanges.some((p) => p.effectiveFrom === next) ||
          useDailyBudgetStore.setState({ planChanges: [...st().planChanges, plan(next, cadence, 100 + rnd(900), rnd(4) > 0)] });
      }
      // A new state object is a change, so this run is never skipped.
      if (alwaysCalculate) useDailyBudgetStore.setState({});
      if (runsDuring(sync) === 0) skipped++;
      const { totalAccumulatedSavings, savingsStreak, bestStreak, dailyRecords, budgetPeriods, isBudgetModeEnabled, budgetCadence } = st();
      const periods = Object.values(budgetPeriods).map(({ activeStart, amountSaved, spentAmount, status }) => ({ activeStart, amountSaved, spentAmount, status }));
      seen.push({
        day, totalAccumulatedSavings, savingsStreak, bestStreak, isBudgetModeEnabled, budgetCadence, periods,
        records: JSON.parse(JSON.stringify(dailyRecords)), left: st().getTotalAccountRemaining(), notified: [...h.notified],
      });
    }
    return { seen, skipped };
  };
  for (let seed = 1; seed <= 12; seed++) {
    const normal = play(false, seed);
    const always = play(true, seed);
    expect(normal.seen).toEqual(always.seen);
    expect(always.skipped).toBe(0);
    expect(normal.skipped).toBeGreaterThan(20);
  }
});
