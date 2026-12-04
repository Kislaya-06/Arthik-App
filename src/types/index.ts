export type RootStackParamList = {
  Splash: undefined;
  Onboarding: undefined;
  Auth: undefined;
  ProfileSetup: undefined;
  AppTabs: { screen?: keyof TabParamList; params?: TabParamList[keyof TabParamList] } | undefined;
  /** repeatFrom: an expense id; the form opens filled in from it (long-press +), saved only on Save. */
  AddExpense: { defaultDate?: string; repeatFrom?: string } | undefined;
  EditExpense: { expenseId: string; /** Open the form with Split switched on (the "Split" button on a logged expense). */ splitOn?: boolean };
  ExpenseDetail: { expenseId: string };
  GullakDepositDetail: { depositId: string };
  CategoryDetail: { categoryId: string; startDate?: string; endDate?: string; dateRangeLabel?: string };
  DateRange: undefined;
  ManageCategories: { kind?: 'expense' | 'income' } | undefined;
  AddEditCategory: { categoryId?: string; kind?: 'expense' | 'income' } | undefined;
  Notifications: undefined;
  Ledger: undefined;
  LedgerPerson: { personKey: string };
  Profile: undefined;
  Savings: undefined;
  ResetPassword: { initialError?: string } | undefined;
  Faq: undefined;
  // Automatic Logging (v2.0)
  AutoLogCenter: undefined;
  AutoLogIntro: undefined;
  AutoLogEmail: undefined;
  AutoLogSetup: {
    mode: 'first' | 'resetup' | 'learn';
    from?: number;
    to?: number;
    lastActiveAt?: number | null;
    previous?: Array<{ bank: string; bankCode: string; last4: string; kind: string }>;
  } | undefined;
  AutoLogWelcomeBack: { from: number; to: number; reason: 'signout' | 'pause' };
  AutoLogReview: undefined;
  AutoLogAccounts: undefined;
  AutoLogInfo: { section: 'how' | 'privacy' } | undefined;
};

export type TabParamList = {
  Home: undefined;
  History: { targetDate?: string; startDate?: string; endDate?: string } | undefined;
  AddExpensePlaceholder: undefined;
  Savings: undefined;
  Insights: undefined;
};

// ─── Budget Modes & Cadence Types (Oct 2026) ─────────────────────────────────

export type BudgetCadence = 'daily' | 'weekly' | 'monthly';

export interface BudgetPlanChange {
  id: string;
  userId: string;
  effectiveFrom: string; // 'yyyy-MM-dd'
  isEnabled: boolean;
  cadence: BudgetCadence;
  amount: number;
  carryMode?: 'additive' | 'allocation';
  carriedOverAmount?: number;
  createdAt?: string;
}

export type BudgetPeriodStatus = 'saved' | 'missed' | 'even' | 'unknown';

export interface BudgetPeriodRecord {
  id: string;
  userId: string;
  cadence: 'weekly' | 'monthly';
  periodStart: string; // 'yyyy-MM-dd'
  periodEnd: string;   // 'yyyy-MM-dd'
  activeStart: string; // 'yyyy-MM-dd'
  activeEnd: string;   // 'yyyy-MM-dd'
  budgetAmount: number;
  spentAmount: number;
  amountSaved: number;
  status: BudgetPeriodStatus;
  /**
   * Under Arthik's Zero-Proration Policy, newly finalized periods are always false
   * (budget is 100% active and never scaled down). Historical rows may retain true.
   */
  isProrated: boolean;
  carriedOverAmount?: number;
  carryMode?: 'additive' | 'allocation';
  createdAt?: string;
}

export interface UnproratedPacingInfo {
  remainingDays: number;
  totalDays: number;
  fullBudget: number;
  suggestedDailyPace: number;
  previewText: string;
  explanationText: string;
}

export interface VaultLiquidityInfo {
  totalVaultLiquidity: number;
  canAddExpense: boolean;
  activeCadenceAllowance: number;
  availableIncome: number;
  reason?: string;
}

