import { describe, it, expect, beforeEach, vi } from 'vitest';

// These scenarios were written for "today = 2026-09-30" (see comments below). Using the real clock made
// them fail once another full week had passed. Freeze ONLY Date (timers stay real) so results never
// depend on the day the suite runs.
vi.useFakeTimers({ toFake: ['Date'] });
vi.setSystemTime(new Date('2026-10-05T12:00:00'));

// Mock react-native and lucide-react-native to avoid Flow parse errors in node
vi.mock('react-native', () => ({
  Platform: { OS: 'android' },
  AppState: {
    addEventListener: vi.fn(() => ({ remove: vi.fn() })),
  },
  Appearance: {
    getColorScheme: vi.fn(() => 'light'),
    addChangeListener: vi.fn(),
  },
}));

vi.mock('lucide-react-native', () => ({
  Wallet: () => null,
  CheckSquare: () => null,
  CreditCard: () => null,
  HelpCircle: () => null,
}));

// 1. Setup in-memory AsyncStorage
const storageMap = new Map<string, string>();
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(async (key: string) => storageMap.get(key) ?? null),
    setItem: vi.fn(async (key: string, val: string) => {
      storageMap.set(key, val);
    }),
    removeItem: vi.fn(async (key: string) => {
      storageMap.delete(key);
    }),
    clear: vi.fn(async () => {
      storageMap.clear();
    }),
  },
}));

// 2. Mock expo-crypto
let uuidCounter = 1;
vi.mock('expo-crypto', () => ({
  randomUUID: vi.fn(() => `30000000-0000-4000-8000-${String(uuidCounter++).padStart(12, '0')}`),
}));

// 3. Fake Supabase: a real little budget_plan_changes table, and a switch for "no network"
const remote = new Map<string, any>();
let online = true;
const answer = (fn?: () => void) => {
  if (online) fn?.();
  return Promise.resolve({ error: online ? null : { message: 'offline' } });
};
vi.mock('../src/config/supabase', () => ({
  supabase: {
    from: vi.fn((table: string) => ({
      insert: vi.fn(() => answer()),
      update: vi.fn(() => ({ eq: vi.fn(() => answer()) })),
      upsert: vi.fn((row: any) => answer(() => { if (table === 'budget_plan_changes') remote.set(row.effective_from, row); })),
      delete: vi.fn(() => ({
        eq: vi.fn(() => ({
          gt: vi.fn((_col: string, after: string) => answer(() => { for (const d of [...remote.keys()]) if (d > after) remote.delete(d); })),
        })),
      })),
    })),
    auth: { getSession: vi.fn().mockResolvedValue({ data: { session: null } }) },
  },
}));

// 4. Mock AuthStore
let mockUser: any = { id: 'user_waterfall_1', created_at: '2026-10-01T00:00:00Z' };
vi.mock('../src/store/authStore', () => ({
  useAuthStore: {
    getState: vi.fn(() => ({
      user: mockUser,
    })),
  },
  registerStoreResetCallback: vi.fn(),
}));

// 5. Mock CategoryStore
vi.mock('../src/store/categoryStore', () => ({
  useCategoryStore: {
    getState: vi.fn(() => ({
      categories: [],
    })),
  },
}));

// 6. Mock NotificationService & NotificationStore
const mockTriggerDeviceNotification = vi.fn();
const mockAddNotification = vi.fn();
vi.mock('../src/lib/notificationService', () => ({
  triggerDeviceNotification: (...args: any[]) => mockTriggerDeviceNotification(...args),
}));
vi.mock('../src/store/notificationStore', () => ({
  useNotificationStore: {
    getState: vi.fn(() => ({
      addNotification: (...args: any[]) => mockAddNotification(...args),
      removeNotification: vi.fn(),
      setOwnerUserId: vi.fn(),
    })),
  },
}));

// Import store & helpers
import { useDailyBudgetStore, registerExpensesLoadedGetter, registerExpenseGetter, runWaterfall,
} from '../src/store/dailyBudgetStore';
import { registerExpensesFreshGetter } from '../src/store/dailyBudget/expenseBridge';
import { Expense } from '../src/store/expenseStore';
import { format } from 'date-fns/format';
import { addDays } from 'date-fns/addDays';
import { parseISO } from 'date-fns/parseISO';
import { getCurrentPeriodSummary, dailyCarryRemaining, periodCarryRemaining } from '../src/lib/budgetPeriods';
import { computeSpentByDate } from '../src/lib/budgetCalculations';
import { round2 } from '../src/lib/formatters';
import { switchStartOptions, oldBudgetEndsBefore, firstBudgetFor, switchSummary } from '../src/lib/cadenceSwitch';
import { mergePendingPlanChanges, readPendingPlanWork } from '../src/store/dailyBudget/hydrateOffline';

/**
 * Day-by-day simulator of the real store: every day the app is "opened" (rollover + sync), like a phone.
 */
export const USER = 'user_waterfall_1';
export const mk = (id: string, amount: number, date: string, type: 'expense' | 'income' = 'expense'): Expense =>
  ({ id, user_id: USER, amount, expense_date: date, payment_mode: 'upi', created_at: `${date}T10:00:00Z`, type } as Expense);
export const st = () => useDailyBudgetStore.getState();
export const ymd = (d: Date) => format(d, 'yyyy-MM-dd');
export const setDay = (d: string) => vi.setSystemTime(new Date(`${d}T12:00:00`));

export interface World { expenses: Expense[]; seq: number }
export const newWorld = (hugeIncome = true): World => ({ expenses: hugeIncome ? [mk('inc0', 100000, '2026-10-01', 'income')] : [], seq: 0 });

export const openDay = (w: World, day: string) => {
  setDay(day);
  registerExpenseGetter(() => w.expenses);
  st().checkAndRollover(w.expenses);
  st().syncWithExpenses(w.expenses);
};

/** Opens the app every day in [from, to] and spends `perDay` each day (0 = no spending). */
export const runDays = (w: World, from: string, to: string, perDay: number) => {
  for (let d = parseISO(from); ymd(d) <= to; d = addDays(d, 1)) {
    const ds = ymd(d);
    if (perDay > 0) w.expenses.push(mk(`e${++w.seq}`, perDay, ds));
    openDay(w, ds);
  }
};

export type Mode = 'pure' | 'daily' | 'weekly' | 'monthly';
export const fresh = (mode: Mode, o: { daily?: number; weekly?: number; monthly?: number; from?: string } = {}) => {
  storageMap.clear();
  st().resetDailyBudget();
  registerExpensesLoadedGetter(() => true);
  const cad = mode === 'pure' ? 'daily' : mode;
  const d = o.daily ?? 500, wk = o.weekly ?? 2100, mo = o.monthly ?? 9000;
  const amt = cad === 'weekly' ? wk : cad === 'monthly' ? mo : d;
  useDailyBudgetStore.setState({
    ownerUserId: USER, hydratedForUserId: USER, isBudgetModeEnabled: mode !== 'pure', budgetCadence: cad as any,
    dailyBudgetAmount: d, weeklyBudgetAmount: wk, monthlyBudgetAmount: mo, isAutoRenew: mode !== 'pure',
    budgetPeriods: {}, gullakDeposits: [], dailyRecords: {}, lastRenewedPeriodKey: null,
    planChanges: mode === 'pure' ? [] : [{ id: 'p0', userId: USER, effectiveFrom: o.from ?? '2026-10-01', isEnabled: true, cadence: cad as any, amount: amt, createdAt: '2026-10-01T00:00:00Z' }],
  } as any);
};

beforeEach(() => { remote.clear(); online = true; });

registerExpensesFreshGetter(() => true);

/** Friday 18 December 2026. ₹50 is spent every day, and the budget starts on 1 October. */
const FRI = '2026-12-18';
const budgets = { daily: 100, weekly: 700, monthly: 3100 };
const until = (mode: Mode, day = FRI) => {
  const w = newWorld(false);
  fresh(mode, budgets);
  runDays(w, '2026-10-01', day, 50);
  return w;
};
const spentBy = (w: World) => computeSpentByDate(w.expenses);
const rows = () => st().planChanges.filter((c) => c.effectiveFrom > ymd(new Date())).map((c) => [c.effectiveFrom, c.cadence, c.amount, c.carryMode ?? null]);
const total = (_w?: World) => st().getTotalAccountRemaining();
/** Lets every queued save and sync finish. */
const settle = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); await st().syncPendingPlanChanges(); };
const serverRows = () => [...remote.values()].map((r) => [r.effective_from, r.cadence, r.amount]).sort();
const getCarry = () => Number(st().planChanges[st().planChanges.length - 1].carriedOverAmount) || 0;
const gullak = () => st().totalAccumulatedSavings;

describe('CAR-001: a budget that ends by itself before the switch is saved, never carried too', () => {
  it('weekly ends on Sunday, monthly starts on Monday with "Carry forward": the leftover is counted once', () => {
    const w = until('weekly', '2026-12-20');
    const before = total(w);
    st().setBudgetCadence('monthly', { amount: 3100, carryMode: 'allocation', carriedOverAmount: 350 });
    w.expenses.push(mk('mon', 50, '2026-12-21'));
    openDay(w, '2026-12-21');
    // Only the new monthly budget is new money.
    expect(total(w)).toBe(before + 3100 - 50);
    expect(getCarry()).toBe(0);
  });
  it('the same with a small first budget: the leftover is not counted twice', () => {
    const w = until('weekly', '2026-12-20');
    const before = total(w);
    st().setBudgetCadence('monthly', { amount: 100, carryMode: 'allocation', carriedOverAmount: 350 });
    w.expenses.push(mk('mon', 50, '2026-12-21'));
    openDay(w, '2026-12-21');
    expect(total(w)).toBe(before + 100 - 50);
  });
});

describe('BPR-002: the choices of a switch', () => {
  it.each([
    ['daily', 'weekly', ['2026-12-19', '2026-12-21']],
    ['daily', 'monthly', ['2026-12-19', '2027-01-01']],
    ['weekly', 'monthly', ['2026-12-19', '2027-01-01']],
    ['monthly', 'weekly', ['2026-12-19', '2026-12-21']],
    ['weekly', 'daily', ['2026-12-19', '2026-12-21']],
    ['monthly', 'daily', ['2026-12-19', '2027-01-01']],
  ] as const)('%s to %s on a Friday starts tomorrow or on the next clean day', (from, to, days) => {
    expect(switchStartOptions(from, to, FRI)).toEqual(days);
  });
  it('one option when tomorrow is the clean day, or this week already had a weekly budget', () => {
    expect(switchStartOptions('daily', 'weekly', '2026-12-20')).toEqual(['2026-12-21']);
    expect(switchStartOptions('daily', 'weekly', FRI, true)).toEqual(['2026-12-21']);
  });
  it('the first budget is the normal amount for the days left', () => {
    expect(firstBudgetFor('weekly', 700, '2026-12-19')).toEqual({ days: 2, end: '2026-12-20', amount: 200 });
    expect(firstBudgetFor('monthly', 3100, '2026-12-19')).toEqual({ days: 13, end: '2026-12-31', amount: 1300 });
    expect(firstBudgetFor('weekly', 700, '2026-12-21')).toBeNull();
    expect(firstBudgetFor('daily', 100, '2026-12-19')).toBeNull();
    expect(firstBudgetFor('monthly', 3, '2026-12-31')!.amount).toBe(1);
  });
  it('knows when the old budget ends by itself', () => {
    expect(oldBudgetEndsBefore('weekly', '2026-12-21')).toBe(true);
    expect(oldBudgetEndsBefore('monthly', '2026-12-21')).toBe(false);
    expect(oldBudgetEndsBefore('monthly', '2027-01-01')).toBe(true);
    expect(oldBudgetEndsBefore('daily', '2026-12-21')).toBe(false);
  });
  it('says what will happen in one or two short lines', () => {
    expect(switchSummary({ targetCadence: 'weekly', amount: 700, startsOn: '2026-12-19', firstAmount: 200 })).toEqual([
      'Sat 19 Dec to Sun 20 Dec: ₹200',
      'From Mon 21 Dec: ₹700 a week',
    ]);
    expect(switchSummary({ targetCadence: 'daily', amount: 100, startsOn: '2026-12-19' })).toEqual(['From Sat 19 Dec: ₹100 a day']);
  });
});

describe('BPR-002: all six switches, day by day', () => {
  const AMOUNT = { daily: 100, weekly: 700, monthly: 3100 };
  const CASES = (['daily', 'weekly', 'monthly'] as const).flatMap((from) =>
    (['daily', 'weekly', 'monthly'] as const)
      .filter((to) => to !== from)
      .flatMap((to) => switchStartOptions(from, to, FRI).flatMap((start) => [false, true].map((carry) => ({ from, to, start, carry }))))
  );
  it.each(CASES)('$from to $to from $start, carry $carry: the running budget stays until then and no rupee is lost or doubled', ({ from, to, start, carry }) => {
    const w = until(from);
    const first = firstBudgetFor(to, AMOUNT[to], start);
    st().setBudgetCadence(to, {
      amount: AMOUNT[to],
      startsOn: start,
      firstAmount: first?.amount,
      carryMode: carry ? 'allocation' : undefined,
      carriedOverAmount: carry ? st().getCarryableAmount() : 0,
    });
    expect(st().budgetCadence).toBe(from);

    for (let d = parseISO('2026-12-19'); ymd(d) <= '2027-01-12'; d = addDays(d, 1)) {
      const day = ymd(d);
      w.expenses.push(mk(`n${day}`, 50, day));
      openDay(w, day);
      expect(st().budgetCadence, day).toBe(day < start ? from : to);
      // Rule 6: total = Gullak + running budget left + carried money still waiting (no income here).
      const wf = runWaterfall({ expenses: w.expenses });
      const plan = st().planChanges.filter((c) => c.effectiveFrom <= day).pop()!;
      const running =
        plan.cadence === 'daily'
          ? st().dailyRecords[day].budget - 50
          : getCurrentPeriodSummary(st().planChanges, spentBy(w), day, undefined, wf.pools)!.remaining;
      const waiting =
        dailyCarryRemaining(st().planChanges, (x) => st().dailyRecords[x]?.budget, st().dailyBudgetAmount, day) +
        periodCarryRemaining(st().planChanges, day);
      expect(round2(wf.incomeRemaining + wf.gullakBalance + running + waiting - wf.deficit), day).toBe(total(w));
      if (first && day >= start && day <= first.end) expect(plan.amount, day).toBe(first.amount);
      else if (day >= start) expect(plan.amount, day).toBe(AMOUNT[to]);
    }
  });

  it('daily to weekly: ₹200 for the 2 days left, then ₹700 a week; Home still projects the month from ₹700', () => {
    const w = until('daily');
    st().setBudgetCadence('weekly', { amount: 700, firstAmount: 200 });
    expect(rows()).toEqual([['2026-12-19', 'weekly', 200, null], ['2026-12-21', 'weekly', 700, null]]);
    runDays(w, '2026-12-19', '2026-12-19', 50);
    const sat = getCurrentPeriodSummary(st().planChanges, spentBy(w), '2026-12-19')!;
    expect([sat.budget, sat.remaining, sat.projectedMonthlyBudget]).toEqual([200, 150, 3100]);
    const before = gullak();
    runDays(w, '2026-12-20', '2026-12-21', 50);
    expect(gullak()).toBe(before + 100); // 200 - 2 x 50
    expect(getCurrentPeriodSummary(st().planChanges, spentBy(w), '2026-12-21')!.budget).toBe(700);
  });

  it('carried money pays the first small budget, and the rest goes on to the next one', () => {
    const w = until('monthly'); // 3100 - 18 x 50 = 2200 left
    st().setBudgetCadence('weekly', { amount: 700, firstAmount: 200, carryMode: 'allocation', carriedOverAmount: 2200 });
    expect(st().planChanges.slice(-2).map((c) => c.carriedOverAmount)).toEqual([2200, 2000]);
    const before = gullak();
    runDays(w, '2026-12-19', '2026-12-21', 50);
    expect(gullak()).toBe(before + 100); // only the first budget's own leftover
    expect(getCarry()).toBe(2000);
  });

  it('money spent after planning the switch is not carried, not even into the second row', () => {
    const w = until('monthly'); // 2200 left
    const before = total(w);
    st().setBudgetCadence('weekly', { amount: 700, firstAmount: 200, carryMode: 'allocation', carriedOverAmount: 2200 });
    w.expenses.push(mk('late', 500, FRI));
    openDay(w, FRI);
    runDays(w, '2026-12-19', '2026-12-19', 50);
    expect(st().planChanges.slice(-2)[0].carriedOverAmount).toBe(1700);
    runDays(w, '2026-12-20', '2026-12-21', 50);
    expect(getCarry()).toBe(1500);
    expect(total(w)).toBe(before - 500 - 150); // carried money paid both budgets: no new money
  });

  it('waiting for the 1st with "Carry forward": the last week settles at that midnight', () => {
    const w = until('weekly');
    st().setBudgetCadence('monthly', { amount: 3100, startsOn: '2027-01-01', carryMode: 'allocation', carriedOverAmount: 450 });
    expect(rows()).toEqual([['2027-01-01', 'monthly', 3100, 'allocation']]);
    expect(getCarry()).toBe(0); // that week is not here yet
    runDays(w, '2026-12-19', '2027-01-01', 50);
    expect(getCarry()).toBe(500); // 28 to 31 December: 700 - 4 x 50
  });

  it('a switch that started while the app was closed is complete on the next open', () => {
    const w = until('daily');
    st().setBudgetCadence('weekly', { amount: 700, firstAmount: 200 });
    openDay(w, '2026-12-22');
    expect([st().budgetCadence, st().weeklyBudgetAmount]).toEqual(['weekly', 700]);
  });
});

describe('BPR-002: changing or cancelling a planned switch removes every row of it', () => {
  it('cancel deletes both rows on the server', async () => {
    until('daily');
    st().setBudgetCadence('weekly', { amount: 700, firstAmount: 200 });
    await settle();
    expect(serverRows()).toEqual([['2026-12-19', 'weekly', 200], ['2026-12-21', 'weekly', 700]]);
    st().cancelPendingPlanChange();
    await settle();
    expect(rows()).toEqual([]);
    expect(serverRows()).toEqual([]);
  });

  it('cancel without network: the old rows never come back, and the server catches up later', async () => {
    until('daily');
    st().setBudgetCadence('weekly', { amount: 700, firstAmount: 200 });
    await settle();
    const onServer = st().planChanges;
    online = false;
    st().cancelPendingPlanChange();
    await settle();
    expect(serverRows()).toHaveLength(2);
    expect((await mergePendingPlanChanges(USER, onServer)).map((c) => c.effectiveFrom)).toEqual(['2026-10-01']);
    online = true;
    await settle();
    expect(serverRows()).toEqual([]);
  });

  it('a sync that finishes while the server rows download: a cancelled switch stays away, a new one stays', async () => {
    until('daily');
    st().setBudgetCadence('weekly', { amount: 700, firstAmount: 200 });
    await settle();
    const downloaded = st().planChanges;
    online = false;
    st().setBudgetCadence('monthly', { amount: 3100, startsOn: '2027-01-01' });
    await settle();
    const before = await readPendingPlanWork(USER);
    online = true;
    await settle();
    expect((await readPendingPlanWork(USER)).queued).toEqual([]);
    expect((await mergePendingPlanChanges(USER, downloaded, before)).map((c) => c.effectiveFrom)).toEqual(['2026-10-01', '2027-01-01']);
  });

  it('a new choice replaces the old one, also when both were made offline', async () => {
    until('daily');
    online = false;
    st().setBudgetCadence('weekly', { amount: 700, firstAmount: 200 });
    st().setBudgetCadence('monthly', { amount: 3100, startsOn: '2027-01-01' });
    await settle();
    expect(rows()).toEqual([['2027-01-01', 'monthly', 3100, null]]);
    online = true;
    await settle();
    expect(serverRows()).toEqual([['2027-01-01', 'monthly', 3100]]);
  });

  it('choosing Pure Mode for tomorrow drops the planned switch', async () => {
    until('daily');
    st().setBudgetCadence('monthly', { amount: 3100, startsOn: '2027-01-01' });
    await settle();
    st().setBudgetModeEnabled(false);
    await settle();
    expect(serverRows().map((r) => r[0])).toEqual(['2026-12-19']);
  });

  it('a settled first row never hides the normal amount that follows it', async () => {
    until('daily');
    st().setBudgetCadence('weekly', { amount: 700, firstAmount: 200 });
    const [first] = st().planChanges.slice(-2);
    await settle();
    storageMap.set(`@arthik_pending_plan_changes_${USER}`, JSON.stringify([first]));
    expect((await mergePendingPlanChanges(USER, st().planChanges)).map((c) => c.amount)).toEqual([100, 200, 700]);
  });
});

describe('PUR-003: Pure Mode to Budget Mode, with the exact calls of the budget sheet', () => {
  it.each([[true], [false]])('weekly, first day ever: %s', async (firstDay) => {
    mockUser = { id: USER, created_at: firstDay ? `${FRI}T08:00:00Z` : '2026-10-01T00:00:00Z' };
    const w = newWorld(false);
    fresh('pure', budgets);
    if (!firstDay) {
      w.expenses.push(mk('old', 50, '2026-12-10'), mk('inc', 5000, '2026-12-01', 'income'));
    }
    openDay(w, FRI);
    st().setWeeklyBudget(700);
    st().setBudgetCadence('weekly');
    st().setBudgetModeEnabled(true, { cadence: 'weekly', amount: 700, autoRenew: true });
    await settle();
    const start = firstDay ? FRI : '2026-12-19';
    expect(st().isBudgetModeEnabled).toBe(firstDay);
    expect(st().planChanges.map((c) => [c.effectiveFrom, c.isEnabled, c.cadence, c.amount])).toEqual([
      ...(firstDay ? [] : [[FRI, false, 'weekly', 700]]), // today stays Pure Mode
      [start, true, 'weekly', 700],
    ]);
    expect([...remote.values()].filter((r) => r.effective_from >= start).map((r) => [r.effective_from, r.is_enabled])).toEqual([[start, true]]);
    openDay(w, '2026-12-19');
    expect([st().isBudgetModeEnabled, st().budgetCadence]).toEqual([true, 'weekly']);
    mockUser = { id: USER, created_at: '2026-10-01T00:00:00Z' };
  });
});

describe('BPR-002: a new amount while a switch waits', () => {
  it('daily amount today: the switch on the 1st stays', async () => {
    until('daily');
    st().setBudgetCadence('monthly', { amount: 3100, startsOn: '2027-01-01' });
    await settle();
    st().setDailyBudget(120);
    await settle();
    expect(rows()).toEqual([['2027-01-01', 'monthly', 3100, null]]);
    expect(serverRows()).toEqual([['2026-12-18', 'daily', 120], ['2027-01-01', 'monthly', 3100]]);
  });
  it('weekly amount from Monday: the switch on the 1st stays; after a switch that starts first there is no row', () => {
    until('weekly');
    st().setBudgetCadence('monthly', { amount: 3100, startsOn: '2027-01-01' });
    st().setWeeklyBudget(800);
    expect(rows()).toEqual([['2026-12-21', 'weekly', 800, null], ['2027-01-01', 'monthly', 3100, null]]);
    st().setBudgetCadence('daily', { amount: 100 });
    st().setWeeklyBudget(900);
    expect(rows()).toEqual([['2026-12-19', 'daily', 100, null]]);
  });
  it('a daily amount planned for tomorrow never replaces the weekly budget that starts tomorrow', () => {
    const w = until('daily');
    st().scheduleNextDailyBudget(150);
    st().setBudgetCadence('weekly', { amount: 700, firstAmount: 200 });
    openDay(w, '2026-12-19');
    expect([st().budgetCadence, st().weeklyBudgetAmount, st().scheduledNextDailyBudget]).toEqual(['weekly', 200, null]);
  });
});
