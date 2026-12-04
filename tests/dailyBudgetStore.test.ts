import { describe, it, expect, beforeEach, vi } from 'vitest';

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
let depositIdCounter = 1;
vi.mock('expo-crypto', () => ({
  randomUUID: vi.fn(() => `20000000-0000-4000-8000-${String(depositIdCounter++).padStart(12, '0')}`),
}));

// 3. Mock Supabase
const createQueryBuilder = () => {
  const builder: any = {
    insert: vi.fn().mockResolvedValue({ error: null }),
    delete: vi.fn(() => builder),
    update: vi.fn(() => builder),
    upsert: vi.fn().mockResolvedValue({ error: null }),
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    order: vi.fn(() => builder),
    range: vi.fn(() => builder),
    maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    single: vi.fn().mockResolvedValue({ data: null, error: null }),
    then: (resolve: any) => Promise.resolve({ data: [], error: null }).then(resolve),
  };
  return builder;
};

vi.mock('../src/config/supabase', () => ({
  supabase: {
    from: vi.fn(() => createQueryBuilder()),
    auth: {
      getSession: vi.fn().mockResolvedValue({
        data: { session: { user: { id: 'user_budget_test_1', created_at: '2026-09-01T00:00:00Z' } } },
      }),
    },
  },
}));

// 4. Mock AuthStore
let mockUser: any = { id: 'user_budget_test_1', created_at: '2026-09-01T00:00:00Z' };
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
vi.mock('../src/lib/notificationService', () => ({
  triggerDeviceNotification: vi.fn(),
}));
vi.mock('../src/store/notificationStore', () => ({
  useNotificationStore: {
    getState: vi.fn(() => ({
      addNotification: vi.fn(),
      setOwnerUserId: vi.fn(),
    })),
  },
}));

// Import store
import {
  useDailyBudgetStore,
  registerExpensesLoadedGetter,
  registerExpenseGetter,
  getUserCreatedAtLocalDate,
  getUserCreatedAtStr,
} from '../src/store/dailyBudgetStore';
import { format } from 'date-fns/format';
import { subDays } from 'date-fns/subDays';

describe('dailyBudgetStore (Seam: useDailyBudgetStore)', () => {
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const yesterdayStr = format(subDays(new Date(), 1), 'yyyy-MM-dd');

  beforeEach(() => {
    storageMap.clear();
    vi.clearAllMocks();
    mockUser = { id: 'user_budget_test_1', created_at: '2026-09-01T00:00:00Z' };
    depositIdCounter = 1;
    registerExpensesLoadedGetter(() => true);
    registerExpenseGetter(() => []);
    useDailyBudgetStore.getState().resetDailyBudget();
  });

  describe('Slice 1: P0.1 User Isolation Guard', () => {
    it('does NOT run checkAndRollover if store is not hydrated for current user', () => {
      // Set store hydrated for a different user
      useDailyBudgetStore.setState({
        hydratedForUserId: 'different_user_999',
        dailyRecords: {},
        dailyBudgetAmount: 500,
        isAutoRenew: true,
      });

      const expenses = [
        {
          id: 'exp1',
          user_id: 'user_budget_test_1',
          amount: 200,
          expense_date: yesterdayStr,
          payment_mode: 'cash' as const,
        },
      ];

      useDailyBudgetStore.getState().checkAndRollover(expenses);

      // Records must remain untouched because of P0.1 guard
      expect(useDailyBudgetStore.getState().dailyRecords).toEqual({});
    });

    it('does NOT run checkAndRollover if currentUser is null', () => {
      mockUser = null;
      useDailyBudgetStore.setState({
        hydratedForUserId: 'user_budget_test_1',
        dailyRecords: {},
      });

      useDailyBudgetStore.getState().checkAndRollover([]);

      expect(useDailyBudgetStore.getState().dailyRecords).toEqual({});
    });
  });

  describe('Slice 2: Rollover & Finalization on Hydrated User', () => {
    it('finalizes yesterday record when spending is under budget (status: saved)', () => {
      useDailyBudgetStore.setState({
        hydratedForUserId: 'user_budget_test_1',
        dailyBudgetAmount: 500,
        isAutoRenew: true,
        dailyRecords: {
          [yesterdayStr]: {
            date: yesterdayStr,
            budget: 500,
            spent: 200,
            saved: 300,
            status: 'active',
            isFinalized: false,
          },
        },
      });

      const expenses = [
        {
          id: 'exp1',
          user_id: 'user_budget_test_1',
          amount: 200,
          expense_date: yesterdayStr,
          payment_mode: 'cash' as const,
        },
      ];

      useDailyBudgetStore.getState().checkAndRollover(expenses, true);

      const records = useDailyBudgetStore.getState().dailyRecords;
      expect(records[yesterdayStr]).toBeDefined();
      expect(records[yesterdayStr].isFinalized).toBe(true);
      expect(records[yesterdayStr].saved).toBe(300);
      expect(records[yesterdayStr].status).toBe('saved');
    });

    it('finalizes yesterday record when spending exceeds budget (status: missed)', () => {
      useDailyBudgetStore.setState({
        hydratedForUserId: 'user_budget_test_1',
        dailyBudgetAmount: 500,
        isAutoRenew: true,
        dailyRecords: {
          [yesterdayStr]: {
            date: yesterdayStr,
            budget: 500,
            spent: 600,
            saved: 0,
            status: 'active',
            isFinalized: false,
          },
        },
      });

      const expenses = [
        {
          id: 'exp1',
          user_id: 'user_budget_test_1',
          amount: 600,
          expense_date: yesterdayStr,
          payment_mode: 'card' as const,
        },
      ];

      useDailyBudgetStore.getState().checkAndRollover(expenses, true);

      const records = useDailyBudgetStore.getState().dailyRecords;
      expect(records[yesterdayStr].isFinalized).toBe(true);
      expect(records[yesterdayStr].saved).toBe(0);
      expect(records[yesterdayStr].status).toBe('missed');
    });
  });

  describe('Slice 3: Next-Day Budget Scheduling (scheduleNextDailyBudget)', () => {
    it('schedules next day budget without modifying today budget or baseline', () => {
      useDailyBudgetStore.setState({
        hydratedForUserId: 'user_budget_test_1',
        dailyBudgetAmount: 500,
        isAutoRenew: true,
        scheduledNextDailyBudget: null,
        scheduledBudgetSetDate: null,
        dailyRecords: {
          [todayStr]: {
            date: todayStr,
            budget: 500,
            spent: 0,
            saved: 500,
            status: 'active',
            isFinalized: false,
          },
        },
      });

      useDailyBudgetStore.getState().scheduleNextDailyBudget(800);

      const state = useDailyBudgetStore.getState();
      expect(state.dailyBudgetAmount).toBe(500); // Today's baseline untouched
      expect(state.dailyRecords[todayStr].budget).toBe(500); // Today's budget untouched
      expect(state.scheduledNextDailyBudget).toBe(800);
      expect(state.scheduledBudgetSetDate).toBe(todayStr);
    });

    it('cancels scheduled next day budget', () => {
      useDailyBudgetStore.setState({
        scheduledNextDailyBudget: 800,
        scheduledBudgetSetDate: todayStr,
      });

      useDailyBudgetStore.getState().cancelScheduledNextDailyBudget();

      const state = useDailyBudgetStore.getState();
      expect(state.scheduledNextDailyBudget).toBeNull();
      expect(state.scheduledBudgetSetDate).toBeNull();
    });

    it('applies scheduled budget on rollover when date transitions to next day', () => {
      useDailyBudgetStore.setState({
        hydratedForUserId: 'user_budget_test_1',
        dailyBudgetAmount: 500,
        scheduledNextDailyBudget: 800,
        scheduledBudgetSetDate: yesterdayStr, // scheduled on yesterday
      });

      useDailyBudgetStore.getState().checkAndRollover([], true);

      const state = useDailyBudgetStore.getState();
      expect(state.dailyBudgetAmount).toBe(800);
      expect(state.scheduledNextDailyBudget).toBeNull();
      expect(state.scheduledBudgetSetDate).toBeNull();
    });
  });

  describe('Slice 4: Gullak Deposits', () => {
    it('adds gullak deposit defaulting to external and includes it in accumulated savings metrics', () => {
      useDailyBudgetStore.setState({
        hydratedForUserId: 'user_budget_test_1',
        dailyBudgetAmount: 500,
        gullakDeposits: [],
        dailyRecords: {},
      });

      useDailyBudgetStore.getState().addGullakDeposit(1000, 'Diwali gift');

      const state = useDailyBudgetStore.getState();
      expect(state.gullakDeposits.length).toBe(1);
      expect(state.gullakDeposits[0].amount).toBe(1000);
      expect(state.gullakDeposits[0].note).toBe('Diwali gift');
      expect(state.gullakDeposits[0].source).toBe('external');
      expect(state.totalAccumulatedSavings).toBeGreaterThanOrEqual(1000);
    });

    it('adds gullak deposit with explicit source: income and external', () => {
      useDailyBudgetStore.setState({
        hydratedForUserId: 'user_budget_test_1',
        dailyBudgetAmount: 500,
        gullakDeposits: [],
        dailyRecords: {},
      });

      useDailyBudgetStore.getState().addGullakDeposit(500, 'Salary cut', 'income');
      useDailyBudgetStore.getState().addGullakDeposit(300, 'Cash savings', 'external');

      const state = useDailyBudgetStore.getState();
      expect(state.gullakDeposits.length).toBe(2);
      expect(state.gullakDeposits[0].source).toBe('external');
      expect(state.gullakDeposits[0].amount).toBe(300);
      expect(state.gullakDeposits[1].source).toBe('income');
      expect(state.gullakDeposits[1].amount).toBe(500);
    });

    it('calculates getAvailableIncomeBalance correctly (total income - income deposits)', () => {
      // Setup expense getter with 2 income expenses and 1 regular expense
      registerExpenseGetter(() => [
        { id: 'exp1', amount: 3000, type: 'income', expense_date: todayStr, category_id: null, payment_mode: 'upi', created_at: todayStr } as any,
        { id: 'exp2', amount: 1000, type: 'income', expense_date: todayStr, category_id: null, payment_mode: 'upi', created_at: todayStr } as any,
        { id: 'exp3', amount: 500, type: 'expense', expense_date: todayStr, category_id: null, payment_mode: 'upi', created_at: todayStr } as any,
      ]);

      useDailyBudgetStore.setState({
        hydratedForUserId: 'user_budget_test_1',
        gullakDeposits: [
          { id: 'd1', amount: 800, date: todayStr, source: 'income', created_at: todayStr },
          { id: 'd2', amount: 1500, date: todayStr, source: 'external', created_at: todayStr },
        ],
      });

      // Total income = 4000. Income deposits = 800. Regular expense 500 is paid from income (no budget).
      // External deposit 1500 does NOT reduce available income.
      // Available income = 4000 - 800 - 500 = 2700.
      const available = useDailyBudgetStore.getState().getAvailableIncomeBalance();
      expect(available).toBe(2700);
    });

    it('removes gullak deposit by id', () => {
      const deposit = {
        id: 'dep-test-1',
        amount: 500,
        date: todayStr,
        source: 'external' as const,
        created_at: new Date().toISOString(),
      };
      useDailyBudgetStore.setState({
        hydratedForUserId: 'user_budget_test_1',
        gullakDeposits: [deposit],
      });

      useDailyBudgetStore.getState().removeGullakDeposit('dep-test-1');

      expect(useDailyBudgetStore.getState().gullakDeposits.length).toBe(0);
    });
  });

  describe('Slice 5: Store Reset on Sign-out', () => {
    it('clears all records, deposits, and hydration on resetDailyBudget', () => {
      useDailyBudgetStore.setState({
        hydratedForUserId: 'user_budget_test_1',
        dailyBudgetAmount: 700,
        isAutoRenew: true,
        dailyRecords: {
          [todayStr]: {
            date: todayStr,
            budget: 700,
            spent: 100,
            saved: 600,
            status: 'active',
            isFinalized: false,
          },
        },
        gullakDeposits: [
          {
            id: 'dep1',
            amount: 200,
            date: todayStr,
            source: 'external',
            created_at: new Date().toISOString(),
          },
        ],
        totalAccumulatedSavings: 800,
      });

      useDailyBudgetStore.getState().resetDailyBudget();

      const state = useDailyBudgetStore.getState();
      expect(state.hydratedForUserId).toBeNull();
      expect(state.dailyRecords).toEqual({});
      expect(state.gullakDeposits).toEqual([]);
      expect(state.totalAccumulatedSavings).toBe(0);
      expect(state.dailyBudgetAmount).toBe(100);
      expect(state.isAutoRenew).toBe(false);
    });
  });

  describe('Slice 6: New User Daily Budget Mode Defaults', () => {
    it('initializes new user with daily budget mode OFF and default allowance 100', () => {
      useDailyBudgetStore.getState().resetDailyBudget();
      const state = useDailyBudgetStore.getState();

      expect(state.dailyBudgetAmount).toBe(100);
      expect(state.isAutoRenew).toBe(false);

      const todayRec = state.getTodayRecord();
      expect(todayRec.budget).toBe(0);
      expect(todayRec.status).toBe('unknown');
    });

    it('keeps isAutoRenew false when updating allowance if mode is currently OFF', () => {
      useDailyBudgetStore.getState().resetDailyBudget();
      expect(useDailyBudgetStore.getState().isAutoRenew).toBe(false);

      useDailyBudgetStore.getState().setDailyBudget(200);

      const state = useDailyBudgetStore.getState();
      expect(state.dailyBudgetAmount).toBe(200);
      expect(state.isAutoRenew).toBe(false);
      expect(state.getTodayRecord().budget).toBe(0);
    });

    it('activates daily allowance correctly when user explicitly toggles auto-renew ON', () => {
      useDailyBudgetStore.getState().resetDailyBudget();
      expect(useDailyBudgetStore.getState().isAutoRenew).toBe(false);

      useDailyBudgetStore.getState().toggleAutoRenew(true);

      const state = useDailyBudgetStore.getState();
      expect(state.isAutoRenew).toBe(true);
      expect(state.dailyBudgetAmount).toBe(100);
      expect(state.getTodayRecord().budget).toBe(100);
      expect(state.getTodayRecord().status).toBe('active');
    });

    it('sets and persists lastRenewedPeriodKey, and clears it on reset', async () => {
      useDailyBudgetStore.getState().resetDailyBudget();
      expect(useDailyBudgetStore.getState().lastRenewedPeriodKey).toBeNull();

      await useDailyBudgetStore.getState().setLastRenewedPeriodKey('weekly_2026-10-05');
      expect(useDailyBudgetStore.getState().lastRenewedPeriodKey).toBe('weekly_2026-10-05');

      useDailyBudgetStore.getState().resetDailyBudget();
      expect(useDailyBudgetStore.getState().lastRenewedPeriodKey).toBeNull();
    });
  });

  describe('Slice 7: Cadence Switching with Carry-Forward Modes (Issue #6)', () => {
    it('schedules a next-day switch from DAILY and drops the carry (today\'s unused money goes to Gullak tonight)', () => {
      useDailyBudgetStore.getState().resetDailyBudget();
      useDailyBudgetStore.getState().setBudgetModeEnabled(true);

      useDailyBudgetStore.getState().setBudgetCadence('weekly', {
        amount: 7000,
        carryMode: 'additive',
        carriedOverAmount: 3000,
      });

      const state = useDailyBudgetStore.getState();
      // BPR-002: the running budget stays until the switch starts.
      expect(state.budgetCadence).toBe('daily');
      expect(state.weeklyBudgetAmount).toBe(7000);

      const pending = state.getPendingPlanChange();
      expect(pending).not.toBeNull();
      expect(pending?.cadence).toBe('weekly');
      expect(pending?.amount).toBe(7000);
      // A daily day has no running budget to carry: carrying it too would count today's leftover twice.
      expect(pending?.carryMode).toBeUndefined();
      expect(pending?.carriedOverAmount).toBeUndefined();
    });

    it('a switch from daily to monthly with allocation also carries nothing', () => {
      useDailyBudgetStore.getState().resetDailyBudget();
      useDailyBudgetStore.getState().setBudgetModeEnabled(true);

      useDailyBudgetStore.getState().setBudgetCadence('monthly', {
        amount: 30000,
        carryMode: 'allocation',
        carriedOverAmount: 18000,
      });

      const state = useDailyBudgetStore.getState();
      // BPR-002: the running budget stays until the switch starts.
      expect(state.budgetCadence).toBe('daily');
      expect(state.monthlyBudgetAmount).toBe(30000);

      const pending = state.getPendingPlanChange();
      expect(pending).not.toBeNull();
      expect(pending?.cadence).toBe('monthly');
      expect(pending?.amount).toBe(30000);
      expect(pending?.carryMode).toBeUndefined();
      expect(pending?.carriedOverAmount).toBeUndefined();
    });
  });

  describe('Slice 8: Auto-Save Unspent to Gullak Toggle & Hydration Invariants', () => {
    it('rule 15: hydration keeps the custom budget; there is no paused allowance in Budget Mode', async () => {
      useDailyBudgetStore.getState().resetDailyBudget();
      useDailyBudgetStore.getState().setBudgetModeEnabled(true);
      useDailyBudgetStore.getState().setDailyBudget(250);

      // User explicitly turns auto-renew OFF (pausing auto-save)
      useDailyBudgetStore.getState().toggleAutoRenew(false);

      let state = useDailyBudgetStore.getState();
      expect(state.isBudgetModeEnabled).toBe(true);
      expect(state.dailyBudgetAmount).toBe(250);
      expect(state.isAutoRenew).toBe(false);
      expect(state.getTodayRecord().budget).toBe(0);
      expect(state.getTodayRecord().status).toBe('unknown');

      // Hydration must NEVER forcibly flip isAutoRenew to true or reset budget to 100/500
      await useDailyBudgetStore.getState().hydrateFromSupabase('user_budget_test_1');

      state = useDailyBudgetStore.getState();
      expect(state.isBudgetModeEnabled).toBe(true);
      expect(state.dailyBudgetAmount).toBe(250);
      expect(state.isAutoRenew).toBe(true);
    });

    it('activates today budget when toggling auto-renew back ON and keeps it across hydration', async () => {
      useDailyBudgetStore.getState().resetDailyBudget();
      useDailyBudgetStore.getState().setBudgetModeEnabled(true);
      useDailyBudgetStore.getState().setDailyBudget(250);
      useDailyBudgetStore.getState().toggleAutoRenew(false);

      // User turns auto-renew back ON
      useDailyBudgetStore.getState().toggleAutoRenew(true);

      let state = useDailyBudgetStore.getState();
      expect(state.isAutoRenew).toBe(true);
      expect(state.dailyBudgetAmount).toBe(250);
      expect(state.getTodayRecord().budget).toBe(250);
      expect(state.getTodayRecord().status).toBe('active');

      await useDailyBudgetStore.getState().hydrateFromSupabase('user_budget_test_1');

      state = useDailyBudgetStore.getState();
      expect(state.isAutoRenew).toBe(true);
      expect(state.dailyBudgetAmount).toBe(250);
      expect(state.getTodayRecord().budget).toBe(250);
      expect(state.getTodayRecord().status).toBe('active');
    });
  });

  describe('Slice 9: User Registration Date & Timezone Integrity', () => {
    it('resolves user created_at using local device date rather than raw UTC split', () => {
      // Set mock user with UTC timestamp at 20:30 (which in IST +5:30 is next day 02:00 AM)
      mockUser = { id: 'user_budget_test_1', created_at: '2026-09-18T20:30:00Z' };

      const localDate = getUserCreatedAtLocalDate(mockUser.created_at);
      const strDate = getUserCreatedAtStr();

      expect(strDate).toBeDefined();
      expect(strDate).toBe(localDate);

      // Verify handling of null / undefined
      expect(getUserCreatedAtLocalDate(null)).toBeUndefined();
      expect(getUserCreatedAtLocalDate(undefined)).toBeUndefined();

      // Verify graceful fallback on invalid string
      expect(getUserCreatedAtLocalDate('invalid-date')).toBe('invalid-date');
    });
  });
});

