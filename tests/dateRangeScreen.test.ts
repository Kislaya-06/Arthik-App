/** INS-012: the Custom Date Range page itself, run with the real money helpers. Only native parts, child components and stores are stubs. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({
  expense: {} as any, category: {} as any, budget: {} as any, auth: {} as any,
  store: (key: 'expense' | 'category' | 'budget' | 'auth') => (selector: (s: any) => unknown) => selector(h[key]),
}));

vi.mock('react', async () => {
  const actual = await vi.importActual<any>('react');
  const rt = await import('./helpers/hookRuntime');
  return { ...actual, ...rt.reactHooks, default: { ...actual, ...rt.reactHooks } };
});
vi.mock('react-native', () => ({
  View: 'View', Text: 'Text', ScrollView: 'ScrollView', ActivityIndicator: 'ActivityIndicator',
  StyleSheet: { create: (s: any) => s, hairlineWidth: 1, absoluteFill: {} }, Platform: { OS: 'android', select: (o: any) => o.android },
  Dimensions: { get: () => ({ width: 360, height: 800 }) },
}));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('expo-status-bar', () => ({ StatusBar: 'StatusBar' }));
vi.mock('../src/components/ui/ScreenHeader', () => ({ ScreenHeader: 'ScreenHeader' }));
vi.mock('../src/components/ui/EmptyState', () => ({ EmptyState: 'EmptyState' }));
vi.mock('../src/components/ui/AppButton', () => ({ AppButton: 'AppButton' }));
vi.mock('../src/components/ui/FillSurface', () => ({ FillSurface: 'FillSurface' }));
vi.mock('../src/components/ui/AmountText', () => ({ AmountText: 'AmountText' }));
vi.mock('../src/components/ui/PressableOpacity', () => ({ PressableOpacity: 'PressableOpacity' }));
vi.mock('../src/components/CustomDatePickerModal', () => ({ CustomDatePickerModal: 'CustomDatePickerModal' }));
vi.mock('../src/components/InsightTile', () => ({ InsightGrid: 'InsightGrid', InsightTile: 'InsightTile' }));
vi.mock('../src/screens/insights/CategoryBreakdownCard', () => ({ CategoryBreakdownCard: 'CategoryBreakdownCard' }));
vi.mock('../src/screens/insights/InsightsExtraSections', () => ({ InsightsExtraSections: 'InsightsExtraSections' }));
vi.mock('../src/lib/iconUtils', () => ({ getCategoryIcon: () => 'Icon' }));
vi.mock('../src/store/themeStore', () => ({ useTheme: () => ({ colors: {}, isDark: false }) }));
vi.mock('../src/store/expenseStore', () => ({ useExpenseStore: h.store('expense') }));
vi.mock('../src/store/categoryStore', () => ({ useCategoryStore: h.store('category') }));
vi.mock('../src/store/dailyBudgetStore', () => ({ useDailyBudgetStore: h.store('budget') }));
vi.mock('../src/store/authStore', () => ({ useAuthStore: h.store('auth') }));

import { renderHook } from './helpers/hookRuntime';
import { countedDays } from './helpers/countedDays';
import { DateRangeScreen } from '../src/screens/DateRangeScreen';

const navigate = vi.fn();
const row = (id: string, expense_date: string, amount: number, extra: any = {}) => ({
  id, user_id: 'u', amount, type: 'expense', expense_date, created_at: `${expense_date}T10:00:00Z`,
  category_id: 'food', transaction_class: 'normal', payment_mode: 'upi', note: null, ...extra,
});
const day = (key: string) => new Date(`${key}T00:00:00`);

/** Every element of the rendered page with this type. */
const all = (node: any, type: string): any[] => {
  if (Array.isArray(node)) return node.flatMap((n) => all(n, type));
  if (!node || typeof node !== 'object') return [];
  return [...(node.type === type ? [node.props] : []), ...all(node.props?.children, type)];
};
const open = () => {
  const r = renderHook(() => (DateRangeScreen as any)({ navigation: { navigate }, route: {} }));
  const one = (type: string) => all(r.result.current, type)[0];
  const field = (which: 'From' | 'To') =>
    all(r.result.current, 'PressableOpacity').find((p) => p.accessibilityLabel.startsWith(`${which} date`));
  return {
    rerender: () => r.rerender(),
    one,
    picker: () => one('CustomDatePickerModal'),
    total: () => one('AmountText')?.value,
    text: () => all(r.result.current, 'Text').map((t) => t.children).join(' | '),
    dates: () => [field('From').accessibilityLabel, field('To').accessibilityLabel],
    tiles: () => Object.fromEntries(one('InsightGrid').items.map((i: any) => [i.key, i.node.props])),
    extras: () => one('InsightsExtraSections').extras,
    preset: (label: string) => all(r.result.current, 'AppButton').find((b) => b.label === label),
    pick: (which: 'From' | 'To', key: string) => {
      field(which).onPress();
      one('CustomDatePickerModal').onConfirm(day(key));
      one('CustomDatePickerModal').onClose();
    },
    press: (which: 'From' | 'To') => field(which).onPress(),
  };
};

const plans = (cadence: string, amount: number, isEnabled = true) =>
  [{ id: 'p', userId: 'u', effectiveFrom: '2026-11-01', isEnabled, cadence, amount }];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-18T12:00:00'));
  navigate.mockClear();
  h.expense = { isExpensesLoaded: true, expenses: [] };
  h.category = { categories: [{ id: 'food', name: 'Food', color: '#111111', icon: 'utensils' }] };
  h.auth = { user: { created_at: '2026-11-01T10:00:00Z' } };
  h.budget = {
    dailyRecords: countedDays(plans('daily', 100) as any, '2026-11-01', '2026-12-17'), gullakDeposits: [], budgetPeriods: {},
    planChanges: plans('daily', 100), allowancePauses: [], isBudgetModeEnabled: true, isAutoRenew: true,
    budgetCadence: 'daily', dailyBudgetAmount: 100, weeklyBudgetAmount: 700, monthlyBudgetAmount: 3100,
  };
});
afterEach(() => vi.useRealTimers());

describe('INS-012 page: choosing the days', () => {
  it('opens on the last 30 days; a preset still ends today after midnight, picked days do not move', () => {
    const page = open();
    expect(page.dates()).toEqual(['From date, 19 Nov 2026', 'To date, 18 Dec 2026']);
    vi.setSystemTime(new Date('2026-12-19T00:05:00'));
    page.rerender();
    expect(page.dates()).toEqual(['From date, 20 Nov 2026', 'To date, 19 Dec 2026']);

    page.pick('To', '2026-12-10');
    vi.setSystemTime(new Date('2026-12-20T00:05:00'));
    page.rerender();
    expect(page.dates()).toEqual(['From date, 20 Nov 2026', 'To date, 10 Dec 2026']);
  });

  it('a preset of a new user is cut at the history start', () => {
    h.auth = { user: { created_at: '2026-12-10T10:00:00Z' } };
    const page = open();
    page.preset('Last 90 days').onPress();
    expect(page.dates()[0]).toBe('From date, 10 Dec 2026');
    expect(page.preset('Last 90 days').accessibilityLabel).toBe('Last 90 days, selected');
    expect(page.text()).toContain('9 days, 0 entries');
  });

  it('the picker never allows a day before the history, after today, or a range that runs backwards', () => {
    const page = open();
    page.pick('From', '2026-12-05');
    page.pick('To', '2026-12-10');
    page.press('From');
    expect(page.picker()).toMatchObject({ visible: true, title: 'From date', value: day('2026-12-05'), minDate: day('2026-11-01'), maxDate: day('2026-12-10') });
    page.press('To');
    expect(page.picker()).toMatchObject({ title: 'To date', value: day('2026-12-10'), minDate: day('2026-12-05'), maxDate: day('2026-12-18') });
  });
});

describe('INS-012 page: the numbers', () => {
  const pickWeek = () => {
    const page = open();
    page.pick('From', '2026-12-07');
    page.pick('To', '2026-12-13');
    return page;
  };

  it('shows total, daily average, comparison, income, highest day and largest purchase of the range only', () => {
    h.expense.expenses = [
      row('old', '2026-12-06', 200),
      row('a', '2026-12-07', 300), row('b', '2026-12-13', 50, { category_id: null }),
      row('inc', '2026-12-08', 900, { type: 'income', category_id: null }),
      row('self', '2026-12-08', 4000, { transaction_class: 'self_transfer' }),
      row('late', '2026-12-14', 9999),
    ];
    const page = pickWeek();
    expect(page.total()).toBe(350);
    expect(page.text()).toContain('7 days, 2 entries, ₹50/day');
    expect(page.text()).toContain('75% more than the 7 days before, ₹200');
    expect(page.tiles()).toMatchObject({
      income: { value: '₹900' },
      topDay: { value: '₹300', detail: 'Monday, 7 Dec 2026' },
      largest: { value: '₹300', note: 'Food', detail: 'Food, 7 Dec 2026, 86% of range' },
    });
    expect(page.one('CategoryBreakdownCard').items.map((i: any) => [i.name, i.amount, i.percentage]))
      .toEqual([['Food', 300, 86], ['Uncategorised', 50, 14]]);

    page.one('CategoryBreakdownCard').onOpen('food');
    expect(navigate).toHaveBeenCalledWith('CategoryDetail', {
      categoryId: 'food', startDate: '2026-12-07', endDate: '2026-12-13', dateRangeLabel: '7 Dec 2026 – 13 Dec 2026',
    });
  });

  it('one day has no "Highest day", and no comparison before the history', () => {
    h.expense.expenses = [row('a', '2026-11-01', 300)];
    const page = open();
    page.pick('From', '2026-11-01');
    page.pick('To', '2026-11-01');
    expect(page.text()).toContain('1 day, 1 entry, ₹300/day');
    expect(page.text()).not.toContain('before');
    expect(page.tiles().topDay).toBeUndefined();
  });

  it('the budget is the share of the days in the range, and overspending gives no verdict', () => {
    h.expense.expenses = [row('a', '2026-12-08', 5000)];
    const page = pickWeek();
    expect(page.tiles().budget).toMatchObject({ value: '₹700', label: 'Budget for these days' });
    expect(page.one('FillSurface').ratio).toBeNull();
    expect(page.text()).not.toMatch(/over|left/i);

    h.budget = { ...h.budget, planChanges: plans('monthly', 3100), budgetCadence: 'monthly', dailyRecords: {} };
    expect(pickWeek().tiles().budget.value).toBe('₹700');
  });

  it('days before sign-up have no budget, but their entries count', () => {
    h.auth = { user: { created_at: '2026-12-12T10:00:00Z' } };
    h.expense.expenses = [row('a', '2026-12-07', 300)];
    const page = pickWeek();
    expect(page.total()).toBe(300);
    expect(page.tiles().budget.value).toBe('₹200');
  });

  it('INS-004: days that had a budget keep it in Pure Mode', () => {
    h.expense.expenses = [row('a', '2026-12-08', 300)];
    Object.assign(h.budget, { isBudgetModeEnabled: false, isAutoRenew: false, planChanges: [...plans('daily', 100), { ...plans('daily', 100, false)[0], id: 'off', effectiveFrom: '2026-12-15' }] });
    expect(pickWeek().tiles().budget.value).toBe('₹700');
  });

  it('Pure Mode days have no budget and no Gullak, everything else stays', () => {
    h.expense.expenses = [row('a', '2026-12-08', 300)];
    Object.assign(h.budget, { isBudgetModeEnabled: false, isAutoRenew: false, planChanges: plans('daily', 100, false), dailyRecords: {} });
    const page = pickWeek();
    expect(page.total()).toBe(300);
    expect(page.tiles().budget).toBeUndefined();
    expect(page.tiles().largest.value).toBe('₹300');
    expect(page.extras().others.gullakSources).toBeNull();
  });

  it('Gullak counts a week of savings only when the day it ended is in the range, and then in full', () => {
    h.budget = {
      ...h.budget, planChanges: plans('weekly', 700), budgetCadence: 'weekly', dailyRecords: {},
      budgetPeriods: { w: {
        id: 'w', cadence: 'weekly', periodStart: '2026-12-07', periodEnd: '2026-12-13', activeStart: '2026-12-07', activeEnd: '2026-12-13',
        amountAllocated: 700, amountSpent: 400, amountSaved: 300, status: 'saved',
      } },
    };
    const page = open();
    page.pick('From', '2026-12-12');
    page.pick('To', '2026-12-13');
    expect(page.extras().others.gullakSources.autoSaved).toBe(300);
    page.pick('From', '2026-12-07');
    page.pick('To', '2026-12-12');
    expect(page.extras().others.gullakSources?.autoSaved ?? 0).toBe(0);
  });

  it('no-spend days show only when something was spent, and today never counts', () => {
    expect(open().extras().habits.noSpend).toBeNull();
    h.expense.expenses = [row('a', '2026-12-16', 50)];
    const page = open();
    page.pick('From', '2026-12-15');
    expect(page.extras().habits.noSpend).toMatchObject({ count: 2, daysCounted: 3 });
  });
});

describe('INS-012 page: loading and empty', () => {
  it('shows loading, never ₹0, before the first data; rows already on the phone show at once', () => {
    h.expense = { isExpensesLoaded: false, expenses: [] };
    const page = open();
    expect(page.one('ActivityIndicator')).toBeTruthy();
    expect(page.total()).toBeUndefined();

    h.expense = { isExpensesLoaded: false, expenses: [row('a', '2026-12-16', 50)] };
    page.rerender();
    expect(page.one('ActivityIndicator')).toBeUndefined();
    expect(page.total()).toBe(50);
  });

  it('a range without spending offers to change the dates', () => {
    const page = open();
    expect(page.one('EmptyState').title).toBe('No spending in these dates');
    expect(page.picker().visible).toBe(false);
    page.one('EmptyState').action.onPress();
    expect(page.picker().visible).toBe(true);
  });
});
