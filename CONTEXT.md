# Arthik

> **2026-11-28:** simple money rules ([spec](docs/specs/2026-11-28-simple-money-rules.md), [ADR 0025](docs/adr/0025-gullak-is-one-running-balance.md)). **Deficit**: spending nothing could cover; only later income pays it. **Absence**: days the app was not opened (`ROL-004`). There is no "paused allowance".

Arthik is a personal finance, expense, and daily-savings tracking mobile application for Android built with React Native (Expo) and Supabase.

> **Supreme rules:** every money rule (transactions, budgets, Gullak, cadence switching, rollover, insights, AutoLog privacy) is defined in [`docs/ARTHIK_CANONICAL_RULES.md`](docs/ARTHIK_CANONICAL_RULES.md). This glossary must agree with it; if they ever differ, the canonical file wins and this file must be fixed.

## Language

### 1. Financial Transactions & Direction

**Transaction**:
A single record of monetary movement (inflow or outflow) stored in the database with a first-class `type` field (`'expense' | 'income'`).
- *Code location*: `src/store/expense/types.ts` (`Expense` interface; re-exported by `src/store/expenseStore.ts`), `schema.sql` (`expenses` table)
- *_Avoid_*: Entry, Item, Ledger Record

**Expense**:
An outflow transaction (`type: 'expense'`) that deducts from the user's Day's Allowance and contributes to total expenditure.
- *Code location*: `src/store/expenseStore.ts` (`type: 'expense'`), `src/lib/transactionUtils.ts` (`isIncomeTransaction(...) === false`)
- *_Avoid_*: Debit, Charge, Payment, Outflow

**Income**:
An inflow transaction (`type: 'income'`) that increases total incoming funds without deducting from the Daily Allowance.
- *Code location*: `src/lib/transactionUtils.ts` (`isIncomeTransaction(...) === true`), `src/screens/ExpenseFormScreen.tsx` (`transactionType === 'income'`)
- *_Avoid_*: Credit, Deposit (conflicts with Gullak Deposit), Top-up

**Transaction Direction Inference**:
The single rule used across screens, helpers, and the budget engine to decide a transaction's direction: the explicit `type` only (`TXN-001`). A row without `type` is spending, like the database default (`TXN-002`, ADR 0023). Category names never decide it, so no classifier needs the categories.
- *Code location*: `src/lib/transactionUtils.ts` (`classifyTransaction`, `isCountedIncome`, `isCountedExpense`; `isIncomeTransaction` for the display direction)
- *_Avoid_*: Dual-Engine Inference, Keyword Guessing, Category Type Checking

**Unified Income Classification**:
The architectural standard where every screen, helper and the budget engine ask the same classifier (`classifyTransaction(row)`), eliminating the historical dual-engine divergence (ADR 0007, superseded by ADR 0008, superseded by ADR 0023).
- *Code location*: `src/lib/transactionUtils.ts` (`classifyTransaction`)
- *_Avoid_*: Dual-Engine Income Inference, Divergent Direction Check

---

### 2. Daily Savings & Budgeting (Gullak)

**Recurring Allowance (Base Daily Budget)**:
The user's persistent profile baseline allowance automatically applied to each new day in Budget Mode.
- *Code location*: `src/store/dailyBudgetStore.ts` (`dailyBudgetAmount`, `isAutoRenew`), `src/store/authStore.ts` (`Profile.daily_budget`)
- *_Avoid_*: Baseline Budget, Base Allowance, Daily Cap, Spending Ceiling

**Day's Allowance (Date Budget)**:
The specific spending limit allocated for a single calendar date (`yyyy-MM-dd`), which defaults to the Recurring Allowance. To maintain financial discipline, edits to the daily budget take effect starting the next day at 12:00 AM without altering today's active allowance.
- *Code location*: `src/store/dailyBudgetStore.ts` (`DailyRecord.budget`, `scheduleNextDailyBudget`, `scheduledNextDailyBudget`), `src/store/dailyBudget/planActions.ts`
- *_Avoid_*: Daily Quota, Profile Budget, Top-up

**Today's Spent**:
The sum of all non-income transactions logged for the current local date.
- *Code location*: `src/store/dailyBudgetStore.ts` (`DailyRecord.spent`), `src/screens/HomeScreen.tsx` (`todayLiveSpent`)
- *_Avoid_*: Current Spend, Today's Outflow

**Daily Savings**:
The unspent portion of a day's allowance (`Math.max(0, budget - spent)`).
- *Code location*: `src/store/dailyBudgetStore.ts` (`DailyRecord.saved`)
- *_Avoid_*: Surplus, Daily Remainder, Leftover Money

**Gullak (Total Accumulated Savings)**:
The lifetime net piggy-bank reserve: all finalized past savings plus any Gullak Deposits, minus past overspending penalties.
- *Code location*: `src/store/dailyBudgetStore.ts` (`totalAccumulatedSavings`), `src/screens/SavingsScreen.tsx`
- *_Avoid_*: Piggy Bank (use Gullak), Total Savings, Net Balance

**Gullak Deposit**:
A manual top-up the user makes directly into their Gullak reserve, separate from automated daily savings. Classified by a distinct `source` (`'income' | 'external'`):
- **From Income (`'income'`)**: Funds moved from tracked income into Gullak. Increases Gullak reserve while leaving total available budget unchanged. Capped by lifetime available income (`getAvailableIncomeBalance`).
- **External (`'external'`)**: Fresh money from outside the app (cash gift, windfall, bonus). Increases both Gullak reserve and the period's available balance across Daily, Weekly, Monthly, and All views.
Both sources appear alongside expenses in recent transactions (`HomeScreen`) and `HistoryScreen` (via `GullakDepositRow`), and open `GullakDepositDetailScreen`. Stored in `gullak_deposits` in Supabase and `gullakDeposits` in local state.
- *Code location*: `src/store/dailyBudget/types.ts` (`GullakDeposit` interface; re-exported by `src/store/dailyBudgetStore.ts`), `src/store/dailyBudget/gullakActions.ts` (`addGullakDeposit`), `src/store/dailyBudgetStore.ts` (`getAvailableIncomeBalance`), `src/components/DepositGullakModal.tsx`, `src/screens/GullakDepositDetailScreen.tsx`, `src/components/GullakDepositRow.tsx`, `schema.sql` (`gullak_deposits` table)
- *_Avoid_*: Manual Deposit, Savings Top-up, Windfall

**Daily Record**:
An accounting snapshot tracking budget, spent, saved, finalization flag, and evaluation status for a specific date.
- *Code location*: `src/store/dailyBudgetStore.ts` (`DailyRecord` interface)
- *_Avoid_*: Day Log, Budget History Item

**Finalized Day**:
A past calendar day (`date < today`) whose budget and savings are permanently locked and synced to the database. Initial rollover finalization uses `shouldIgnoreDuplicates(status)` (returns `true` only for `'unknown'` status), ensuring that real finalized metrics for tracked days overwrite remote records in `daily_savings_log`.
- *Code location*: `src/store/dailyBudgetStore.ts` (`DailyRecord.isFinalized`), `src/store/dailyBudget/rollover.ts` (`finalizeDailyRecords`, `checkAndRollover` helpers), `src/lib/budgetCalculations.ts` (`shouldIgnoreDuplicates`)
- *_Avoid_*: Closed Day, Settled Day, Archival Record

**Day Status — Active**:
The in-progress status of today where spending has not gone past the allocated budget (`spent <= budget`). Never saved to the database (`BUD-008`).
- *Code location*: `src/store/dailyBudgetStore.ts` (`status: 'active'`)
- *_Avoid_*: Pending, In Progress, Open

**Day Status — Saved**:
The status of a finalized past day where the user spent less than their allocated budget (`saved > 0`).
- *Code location*: `src/store/dailyBudgetStore.ts` (`status: 'saved'`)
- *_Avoid_*: Successful Day, Under Budget, Green Day

**Day Status — Missed**:
The single status for a day (or period) where spending exceeded the allocated budget (`spent > budget`). One vocabulary across every layer — canonical rule `BUD-008` in `docs/ARTHIK_CANONICAL_RULES.md`.
- *Code location*: `src/lib/budgetCalculations.ts` (`calculateCycleFinancials`, `status: 'missed'`), `src/store/dailyBudgetStore.ts`, `src/screens/SavingsScreen.tsx`, `src/components/StreakCalendarModal.tsx`; persisted as `'missed'` in `schema.sql` (`daily_savings_log` check constraint `('saved', 'missed', 'even', 'unknown')`) with no translation layer. Older cached days stored as `'exceeded'` are read as `'missed'` (`src/store/dailyBudget/legacyStatus.ts`).
- *_Avoid_*: Exceeded (as a status — the *alert kind* `exceeded` for the limit-exceeded notification is a separate thing), Failed Day, Overspent Day, Deficit Day

**Day Status — Even**:
The status of a finalized past day where spending exactly equaled the allocated budget (`budget > 0 && spent === budget`, `saved === 0`).
- *Code location*: `src/store/dailyBudgetStore.ts` (`status: 'even'`), `src/lib/budgetCalculations.ts` (`evaluateDayStatus`)
- *_Avoid_*: Break Even, Zero Day, Exact Day

**Day Status — Unknown**:
The status of a past day where no budget was allocated (`budget === 0`) or the day was untracked before registration, assigned uniformly across both `checkAndRollover` and `hydrateFromSupabase`.
- *Code location*: `src/store/dailyBudgetStore.ts` (`status: 'unknown'`), `src/lib/budgetCalculations.ts` (`evaluateDayStatus`)
- *_Avoid_*: Unset, Null Day, Ignored Day

**Savings Streak**:
The number of consecutive finalized past days ending yesterday with status `'saved'` (`saved > 0`).
- *Code location*: `src/store/dailyBudgetStore.ts` (`savingsStreak`, `calculateSavingsMetrics`)
- *_Avoid_*: Daily Streak, Budget Streak, Habit Streak

**Streak Reset**:
The zeroing of the savings streak caused by any day with status `'missed'`, `'even'`, or an unfinalized missing tracked day. Days with status `'unknown'` are neutral and do not reset the streak.
- *Code location*: `src/store/dailyBudgetStore.ts` (`calculateSavingsMetrics`)
- *_Avoid_*: Streak Break, Streak Cancellation

**Period Carry Funding**:
The recursive multi-period allocation drawdown (canonical rule `CAR-001` Mode B) where unspent money $U$ carried across a mid-cycle cadence switch funds future weekly or monthly budget periods ($k = 1, 2, 3\dots$) with $\text{funded}_k = \min(B, \text{remaining}_{k-1})$ and user gap $\text{toAdd}_k = B - \text{funded}_k$. The scheduled period budget remains exactly $B$; only the carry-FUNDED part is excluded from the All pill (the gap part counts like any budget, real money added grows it by exactly that amount), and the Home All pill always equals the account total used by the guard. When carry runs out, ONE "Carried money has run out" notice is sent on the first unfunded day/week/month.
- *Code location*: `src/lib/budgetPeriods.ts` (`periodCarryForPeriod`, `periodCarryRemaining`), `src/lib/homeCalculations.ts`, `src/store/dailyBudget/metrics.ts`, `src/lib/notificationSync.ts`
- *_Avoid_*: Budget Top-up, Virtual Rollover, Inflated Pool

**Deficit**:
Spending that budget, income and Gullak together could not cover. Gullak never goes below zero. Only later income pays a deficit, never later savings (`WAT-001`). New income never pays back what Gullak already paid (`WAT-002`).
- *Code location*: `src/lib/periods/pools.ts` (`PoolClosure`), `src/lib/moneyWaterfall.ts`
- *_Avoid_*: Pure Income, Restored Income, Expired Budget

**Split Expense**:
An expense shared with one or more named people (`split_allocations`: `[{ person, amount }]`, maintaining backward compatibility with single-person `split_person` and `split_amount`). The row keeps the full amount paid; the user's own share is `paid − sum(their shares)` (canonical rule `SPL-001`).
- *Code location*: `src/lib/splitLedger.ts` (`validateSplit`, `validateSplitAllocations`, `splitAllocationsOf`, `getSplitView`), `src/components/split/SplitExtras.tsx`, `src/hooks/useExpenseForm.ts`
- *_Avoid_*: Share, Reimbursement, Debt

**Money Back**:
A row (`transaction_class = 'recovery'`) for money that came back for expenses already paid: a friend paying their share (`settlement`) or a refund (`refund`). It lists the expenses it went back to (`recovery_allocations`), is never income, and reduces the counted amount of those expenses from their original day (`SPL-003..SPL-006`).
- *Code location*: `src/store/expense/moneyBack.ts`, `src/store/expense/recoveryMiddleware.ts`, `src/lib/splitLedger.ts` (`applyRecoveries`, `planSettlement`, `planRefund`)
- *_Avoid_*: Repayment income, Reimbursement

**Pure Deficit Auto-Balance**:
The automatic real-income balancing transaction created when a user switches from Pure Mode to Budget Mode while in deficit (`R = computeTotalAccountRemaining(st, expenses) < 0`, canonical rule `PUR-001`). Creates exactly one income row for $D = \text{round2}(-R)$ with note `Balance added for Budget Mode` (older rows: `Auto-balance (Pure Mode deficit)`), backdated to the earliest expense causing Gullak draw $\ge D$. Excluded from the Home budget chip `periodIncome` but fully counted in all-time inflows and the money waterfall.
- *Code location*: `src/store/dailyBudget/planActions.ts` (`balancePureDeficitIfNeeded`, `balancePureDeficit`), `src/store/dailyBudget/deficitCheck.ts` (cold-start marker: runs once, only on server-fresh expenses, before the new day's allowance), `src/lib/transactionUtils.ts` (`PURE_DEFICIT_NOTE`), `src/lib/homeCalculations.ts` (`calculatePeriodSummary`)
- *_Avoid_*: Fake Income, Deficit Penalty, Balance Reset

**Scheduled Mode Transition & Same-Day Reversal Protection (`PUR-003`)**:
Mode transitions (Pure Mode ↔ Budget Mode) take effect next day at 12:00 AM (`effectiveFrom = tomorrow`), protecting running-day budget and midnight Gullak savings. If toggled back on the same day, the pending switch is cancelled, scheduled notifications removed, and the active mode continues seamlessly with zero glitches. Overspending past weekly/monthly allowances draws from unspent income and Gullak reserves; Digital Vault Guard only blocks if total account liquidity ($R \le 0$) is exhausted.
- *Code location*: `src/store/dailyBudget/planActions.ts` (`handleSetBudgetModeEnabled`, `handleCancelPendingPlanChange`), `src/store/dailyBudget/rollover.ts` (`applyScheduledPlanChanges`), `src/store/dailyBudget/hydrate.ts` (cold-start activation + `persistActivatedPlanSettings`), `src/lib/budgetModeUtils.ts` (`resolveAutoRenewForPlan`: the old auto-save flag always equals the mode), `src/lib/vaultSpendingGuard.ts`
- *_Avoid_*: Immediate Mode Wipe, Mid-day Gullak Dump, Contradictory Notifications

---

### 3. Offline Write Path & Data Sync

**Optimistic Row**:
A transaction created, updated, or deleted locally in client state immediately (0 ms UI latency) before server confirmation. Marked with `pending: true` in state.
- *Code location*: `src/store/expenseStore.ts` (`optimisticExpense`, `pending: true`)
- *_Avoid_*: Local Row, Speculative Row, Unconfirmed Row

**Pending Create Queue**:
The per-user AsyncStorage queue storing optimistic new transactions waiting to be uploaded to Supabase.
- *Code location*: `src/store/expense/pendingQueues.ts` (`@arthik_pending_expenses_${userId}`, `getPendingStorageKey`; re-exported by `src/store/expenseStore.ts`)
- *_Avoid_*: Outbox, Add Buffer, Local Creation Queue

**Pending Update Queue**:
The per-user AsyncStorage queue storing modified transaction payloads waiting to be synced to Supabase.
- *Code location*: `src/store/expense/pendingQueues.ts` (`@arthik_pending_updates_${userId}`, `getPendingUpdatesKey`; re-exported by `src/store/expenseStore.ts`)
- *_Avoid_*: Edit Queue, Patch Buffer

**Pending Delete Queue**:
The per-user AsyncStorage queue storing transaction IDs marked for server-side deletion.
- *Code location*: `src/store/expense/pendingQueues.ts` (`@arthik_pending_deletes_${userId}`, `getPendingDeletesKey`; re-exported by `src/store/expenseStore.ts`)
- *_Avoid_*: Trash Queue, Removal Queue

**Failed Sync Queue**:
The per-user AsyncStorage list holding items that failed server synchronization after `MAX_SYNC_RETRIES` (5) attempts with exponential backoff, or encountered permanent database validation errors (HTTP 4xx).
- *Code location*: `src/store/expense/pendingQueues.ts` (`@arthik_failed_sync_${userId}`, `getFailedSyncStorageKey`, `MAX_SYNC_RETRIES`), `src/store/expense/types.ts` (`FailedSyncItem` interface; re-exported by `src/store/expenseStore.ts`)
- *_Avoid_*: Dead Letter Queue, Error Log, Sync Trash

**Cached Expenses**:
The per-user AsyncStorage snapshot of server-confirmed expenses used to populate the app on cold start or offline launch.
- *Code location*: `src/store/expense/pendingQueues.ts` (`@arthik_cached_expenses_${userId}`, `getCachedStorageKey`; re-exported by `src/store/expenseStore.ts`)
- *_Avoid_*: Local Database, Offline Replica, Expense Store Backup

**Cached Categories**:
The per-user AsyncStorage snapshot of categories used to instantly render real user categories on cold start or offline launch before the remote fetch completes.
- *Code location*: `src/store/categoryStore.ts` (`@arthik_cached_categories_${userId}`)
- *_Avoid_*: Category Cache, Offline Category Replica

**Startup Hydration Sequence**:
The order in which data loads after the splash opens (`OFL-001`). First only what is saved on the phone: `loadPendingExpenses` → `loadCachedCategories` → `loadCachedExpenses`, then the app opens. The server refresh runs in the background: `fetchCategories` → (`fetchExpenses` + `hydrateFromSupabase`) in parallel. See Offline-First Start-Up.
- *Code location*: `src/lib/startupLoad.ts` (`runLocalFirstStartup`), `src/screens/SplashScreen.tsx`
- *_Avoid_*: Boot Sequence, App Init, Store Preload

---

### 4. App Lock

**App Lock**:
A device-level biometric gate (fingerprint, face, or device PIN) that locks Arthik on launch or after returning from background. Enabled or disabled via `setAppLockEnabled`, which always requires a successful biometric authentication before toggling. The lock state (`isLocked`) gates all navigation until `authenticate` succeeds. The lock screen draws in its own window above every sheet and dialog, and Automatic Logging notification buttons change nothing while the app is locked.
- *Code location*: `src/store/appLockStore.ts` (`useAppLockStore`, `isAppLockedNow`), `src/components/AppLockOverlay.tsx`, `src/lib/appLockGate.ts`
- *_Avoid_*: PIN Lock, Password Lock, Passcode

**App Lock Persistence**:
The lock preference is stored in two AsyncStorage keys: a global device key (`@arthik_app_lock_enabled`) for fast cold-start reads, and a per-user key (`@arthik_app_lock_enabled_${userId}`) for multi-account correctness. The `init` function reads global first, then user-specific, then scans all lock keys as a final fallback.
- *Code location*: `src/store/appLockStore.ts` (`GLOBAL_STORAGE_KEY`, `getUserStorageKey`, `init`)
- *_Avoid_*: Biometric Setting, Lock Config

---

### 5. Categories

**Default Category**:
A system-seeded category created automatically for each new user upon account registration.
- *Code location*: `schema.sql` (`handle_new_user()`, `is_default: true`), `src/store/categoryStore.ts`
- *_Avoid_*: Global Category, System Category

**Custom Category**:
A user-created category added via the category management interface (`is_default: false`).
- *Code location*: `src/store/categoryStore.ts` (`addCategory`, `is_default: false`), `schema.sql` (`user_id = auth.uid()`)
- *_Avoid_*: User Category, Personal Category

**Category Kind**:
The side a category belongs to: `'expense'` or `'income'` (`categories.kind`, default `'expense'`). It only decides which picker shows the category; direction always comes from the transaction's `type`. Rule `CAT-004`.
- *Code location*: `src/store/categoryStore.ts` (`categoryKindOf`, `categoriesOfKind`), `schema.sql`, `supabase/migrations/20261022120000_income_categories.sql`
- *_Avoid_*: Category Type (that word is the transaction `type`)

**Add Again**:
Long-pressing + lists the last few plain spends (no splits, no money back, one per place + category + amount); picking one opens Add Transaction filled in for today. It copies the amount paid (`grossAmountOf`).
- *Code location*: `src/lib/quickAdd.ts` (`recentRepeatables`), `src/components/RepeatEntrySheet.tsx`
- *_Avoid_*: Duplicate, Clone

**Category Pre-pick**:
The category a new entry starts on: the one used most in the same part of the day over the last 60 days, when there are 3+ such entries and it has more than half of them. Never applied to edits or Add Again.
- *Code location*: `src/lib/quickAdd.ts` (`suggestCategoryForNow`), `src/hooks/useExpenseForm.ts`
- *_Avoid_*: Default Category (that is a seeded category)

**Category Placeholder**:
A transient visual category array (`id: '1'` to `'7'`, `isPlaceholder: true`) rendered purely in memory as `DEFAULT_CATEGORIES` while real categories load from the database. These IDs are never selectable and never sent to Supabase.
- *Code location*: `src/store/categoryStore.ts` (`DEFAULT_CATEGORIES`, `isPlaceholder: true`)
- *_Avoid_*: Temporary Category, Mock Category

**Category Disassociation (Orphan Prevention)**:
The database behavior where deleting a category sets `category_id = null` on associated transactions (`ON DELETE SET NULL`). The UI additionally blocks category deletion entirely if any transactions are currently attached (`categoryExpenseCounts`).
- *Code location*: `schema.sql` (`ON DELETE SET NULL`), `src/screens/ManageCategoriesScreen.tsx` (`categoryExpenseCounts`)
- *_Avoid_*: Cascade Delete, Category Unlinking

**Category Delete Callback**:
A cross-store registration pattern (`registerCategoryDeleteCallback`) that lets `expenseStore` be notified when a category is deleted, so it can null out `category_id` on affected in-memory expenses without a direct store-to-store import.
- *Code location*: `src/store/categoryStore.ts` (`registerCategoryDeleteCallback`), `src/store/expenseStore.ts`
- *_Avoid_*: Category Event Bus, Category Listener

---

### 6. Payment Modes

**Payment Mode**:
The financial channel through which a transaction occurred, strictly constrained to three lowercase identifiers: `'cash'`, `'upi'`, and `'card'`.
- *Code location*: `src/lib/transactionUtils.ts` (`PaymentMode` type), `schema.sql` (`CHECK (payment_mode IN ('cash', 'upi', 'card'))`), `src/store/expenseStore.ts` (`Expense.payment_mode`)
- *_Avoid_*: Payment Method, Payment Type, Account Type, Tender Mode

**Cash**:
Physical currency transaction (`'cash'`). Icon: `Wallet` (lucide-react-native).
- *Code location*: `src/lib/transactionUtils.ts` (`getPaymentIcon`, `getPaymentLabel`)
- *_Avoid_*: Physical, Paper

**UPI**:
Unified Payments Interface instant digital transfer (`'upi'`). Icon: `CheckSquare` (lucide-react-native).
- *Code location*: `src/lib/transactionUtils.ts` (`getPaymentIcon`, `getPaymentLabel`)
- *_Avoid_*: NetBanking, Online, Instant Transfer

**Card**:
Credit or debit card transaction (`'card'`). Icon: `CreditCard` (lucide-react-native). Permitted for expenses; excluded in UI for income additions.
- *Code location*: `src/lib/transactionUtils.ts` (`getPaymentIcon`, `getPaymentLabel`), `src/screens/ExpenseFormScreen.tsx`
- *_Avoid_*: Credit Card, Debit Card, Plastic

---

### 7. Budget Modes & Multi-Cadence Periods

**Pure Mode**:
The default expense tracking mode (`isBudgetModeEnabled: false`) where users record expenses and income freely without spending limits or warnings. It only changes the screen: money is still accounted budget pool first, then income, then Gullak (ADR 0012). The bottom navigation renders 4 tabs (`Home`, `History`, `Add`, `Insights`) and the Home screen shows an Inflow/Outflow cashflow overview with the same single expense `DonutChart` ring as Budget Mode (the income side is the full base ring).
- *Code location*: `src/store/dailyBudgetStore.ts` (`isBudgetModeEnabled: false`), `src/components/BottomNavBar.tsx`, `src/components/BrandedHeroCard.tsx`, `src/components/DonutChart.tsx`
- *_Avoid_*: Free Mode, Basic Mode, No-Budget Mode

**Budget Mode**:
The structured financial discipline mode (`isBudgetModeEnabled: true`) where users define a spending allowance across a chosen cadence (`daily`, `weekly`, or `monthly`), track remaining balances, earn savings into their digital Gullak at period rollover, and maintain savings streaks. The bottom navigation dynamically shows 5 tabs (including `Savings`).
- *Code location*: `src/store/dailyBudgetStore.ts` (`isBudgetModeEnabled: true`), `src/screens/SavingsScreen.tsx`
- *_Avoid_*: Gullak Mode, Allowance Mode, Hard Mode

**Cadence**:
The recurring calendar cycle defining how a budget is measured and renewed: `'daily'` (day-by-day), `'weekly'` (Monday 00:00 to Sunday 23:59:59), or `'monthly'` (1st of month to month-end).
- *Code location*: `src/lib/budgetPeriods.ts` (`BudgetCadence` type), `src/store/dailyBudgetStore.ts` (`budgetCadence`)
- *_Avoid_*: Frequency, Interval, Periodicity

**Budget Period**:
A structured period window (`BudgetPeriodRecord`) representing an active or finalized cadence cycle. Records the cadence, calendar bounds (`periodStart` to `periodEnd`), effective active bounds (`activeStart` to `activeEnd`), allocated budget (`budgetAmount`), total non-income spending (`spentAmount`), amount rolled over to Gullak (`amountSaved`), status (`saved`, `missed`, `even`, `unknown`; `BUD-008`), and proration flag (`isProrated`).
- *Code location*: `src/types/index.ts` (`BudgetPeriodRecord`), `src/lib/periods/finalize.ts` (`buildPeriodsToFinalize`), `src/lib/periods/periodSummary.ts` (`getCurrentPeriodSummary`), `src/store/dailyBudgetStore.ts` (`budgetPeriods`)
- *_Avoid_*: Cycle, Budget Block, Spending Window

**Money Scope**:
The time window a money card's figures are computed for: All time, today, this week, this month (the Home pills), or the running Budget Period (Add Transaction's budget line). Every figure on one card (spent, income, budget, remaining, Gullak in / out, who paid an overspend) belongs to the same Money Scope.
- *Code location*: `src/money/scopeMoney.ts` (`heroMoney`, `allowanceCardMoney`), `src/hooks/useMoneySnapshot.ts`
- *_Avoid_*: Filter range, Card period, Pill window

**Active Slice**:
The continuous date interval `[activeStart, activeEnd]` within a calendar period during which a specific budget plan was active. Slices prevent overlapping, account for mid-period plan switches, and ensure no day or rupee is double-counted.
- *Code location*: `src/lib/periods/finalize.ts` (`PeriodSlice`, built inside `buildPeriodsToFinalize`)
- *_Avoid_*: Active Segment, Sub-period, Time Slice

**Non-Prorated Budget (Zero-Proration Policy)**:
The architectural invariant that a user's entered budget amount is NEVER scaled down or prorated simply because they configured or switched it mid-cycle. The user-entered amount represents 100% real cash allocated into their active spending pool. Dynamic pacing (e.g. suggested daily pace) is computed strictly for non-binding informational guidance.
- *Code location*: `src/lib/budgetModeUtils.ts` (`getUnproratedPacingPreview`), `src/lib/budgetPeriods.ts` (`getCurrentPeriodSummary`, `isProrated: false`), `docs/adr/0011-zero-proration-and-digital-vault-spending-guard.md`
- *_Avoid_*: Prorated Allowance, Scaled Budget, Fractional Allowance

**Zero-Balance Spending Guard (Digital Bank Vault Invariant)**:
The strict invariant that Arthik functions as a financial vault: a user cannot execute an outflow (expense) if their total available liquid funds (allocated budget allowance + logged incomes + reserves) equal zero. Attempting to add an expense with zero available inflow blocks creation at the input boundary and prompts the user to fund their account first. Overspending against a single cadence limit is permitted only when backed by available funds/income elsewhere.
- *Code location*: `src/lib/vaultSpendingGuard.ts` (`calculateVaultLiquidity`), `src/components/VaultSpendingGuardModal.tsx`, `src/hooks/useExpenseForm.ts`, `src/screens/ExpenseFormScreen.tsx`
- *_Avoid_*: Overdraft, Negative Balance Creation, Phantom Outflow

**Natural Cycle Rollover**:
The transfer of unspent budget funds into the digital Gullak reserve that occurs exclusively upon the natural completion of a full calendar cycle (Daily at 23:59:59, Weekly on Sunday at 23:59:59, Monthly at month-end). A budget that a switch ends early is the user's choice: Save to Gullak or Carry forward (`CAR-001`).
- *Code location*: `src/lib/budgetPeriods.ts` (`buildPeriodsToFinalize`), `src/store/dailyBudget/syncActions.ts` (`checkAndRollover`)
- *_Avoid_*: Premature Deposit, Mid-Cycle Rollover, Cutoff Deposit

**Cadence Switch Carry-Forward**:
The choice at a cadence switch that keeps the leftover out of Gullak: it pays the new budget first, and the user adds only the rest. The new budget does not grow. The amount is the real leftover at the switch midnight. The older "add on top" mode is retired (read only for old plans).
- *Code location*: `src/store/dailyBudget/cadenceActions.ts`, `src/lib/periods/carry.ts`, `src/components/CadenceSwitchModal.tsx`
- *_Avoid_*: Rollover Transfer, Switch Deposit, Remainder Flush

**First Budget**:
The amount a new weekly or monthly budget gets when it starts inside a week or month. The user chooses only the days left (suggested from the normal amount) or the full amount. It has its own plan row; the normal amount follows from the next Monday or the 1st (`BPR-002`).
- *Code location*: `src/lib/cadenceSwitch.ts` (`firstBudgetFor`), `src/store/dailyBudget/cadenceActions.ts`
- *_Avoid_*: Proration, Partial Budget

**Cadence-Native Streak**:
The streak evaluation unit matching the active cadence: Daily evaluates consecutive saved days, Weekly evaluates consecutive saved weeks (Monday–Sunday), and Monthly evaluates consecutive saved calendar months. Mid-period daily variations do not break a Weekly or Monthly streak. Current and best streaks are always rebuilt from the records, so a backdated expense or money back can raise or lower both (`ROL-002`).
- *Code location*: `src/lib/periods/streak.ts` (`computeCadenceStreak`, re-exported by `src/lib/budgetPeriods.ts`), `src/store/dailyBudgetStore.ts` (`bestStreakByCadence`)
- *_Avoid_*: Universal Daily Streak, Pace Streak

**Open Budget**:
The budget that can be spent right now when it is shorter than the Insights tab: today for a daily budget, this week for a weekly budget on the Monthly tab. Only this is "left" or "safe" (`INS-001` point 6).
- *Code location*: `src/money/openBudget.ts` (`openBudgetOfView`)
- *_Avoid_*: Left for the full week (of a daily budget)

**Money In**:
Budget given + income + outside Gullak deposits of a period. A weekly or monthly budget counts on the day it was given, not by its days (`INS-006`).
- *Code location*: `src/money/budgetGiven.ts` (`budgetGivenBetween`)
- *_Avoid_*: Prorated inflow

**Budget Part**:
One budget inside a week or month in which the budget changed, with its own days, spending and amount. Pure Mode days are a part with no budget. Insights list the parts and compare each with its own budget only (`INS-004` point 6).
- *Code location*: `src/money/budgetParts.ts` (`budgetPartsOfRange`), `src/screens/insights/BudgetPartsCard.tsx`
- *_Avoid_*: Blended budget, Mixed budget

**Paused**:
A date range with no budget because Budget Mode was off (or the user chose not to count those days). In the Streak Calendar it shows a neutral "Paused" badge and never breaks a streak. There is no "paused allowance" state any more.
Days with no budget are kept in `allowancePauses` (`profiles.allowance_pauses`): old auto-save pauses, and stretches the user chose not to count (`ROL-004`), so Insights count no estimated budget for them (`INS-004`).
- *Code location*: `src/components/StreakCalendarModal.tsx`, `src/lib/budgetModeUtils.ts` (`buildWeeklyStreakCards`, `buildMonthlyStreakMatrix`), `src/lib/allowancePauses.ts`
- *_Avoid_*: Stopped, Inactive, Broken, Skipped

**Budget Pool**:
The ONE budget of a calendar period for a cadence (a week for `weekly`, a month for `monthly`), created the first day Budget Mode is on with that cadence in that period. It never gets a second full amount. Left for Pure Mode, its leftover moves to Gullak and returns on a same-period comeback, minus Pure Gullak draws. Left for another cadence, it is closed: the leftover goes to Gullak or is carried forward.
- *Code location*: `src/lib/budgetPeriods.ts` (`BudgetPool`, `buildBudgetPools`, `poolForDate`, `poolSpentBefore`, `BUDGET_RULES_V2_FROM`), `src/lib/moneyWaterfall.ts`, `docs/adr/0012-one-budget-per-calendar-period.md`
- *_Avoid_*: Second Budget, Budget Reset, Fresh Budget

**Carry-over**:
Money left in the running weekly / monthly budget that the user chose to move into the new cadence at a switch. A daily day has nothing new to carry (its unused money goes to Gullak that night); only earlier unused carry can move on. Carry that ends unused goes to Gullak.
- *Code location*: `src/lib/budgetPeriods.ts` (`carryForPeriod`, `dailyCarryForDate`), `src/store/dailyBudgetStore.ts` (`getCarryableAmount`, `setBudgetCadence`), `src/store/dailyBudget/metrics.ts` (`computeCarryableAmount`), `src/store/dailyBudget/planActions.ts` (`setBudgetCadence`), `src/lib/notificationPolicy.ts` (`carryCoverCopy`)
- *_Avoid_*: Rollover (that is the daily / period end deposit into Gullak), Transfer

---

### 8. Database Entities & Schema Mapping

The source of truth for all database tables, columns, constraints, and Row Level Security policies is [`schema.sql`](./schema.sql). All tables enforce strict multi-tenant isolation via `auth.uid() = user_id`.

**`profiles`**:
User profile metadata and active budget configuration.
- Columns: `id` (PK, matches `auth.users`), `first_name`, `last_name`, `email`, `daily_budget`, `is_auto_renew`, `is_budget_mode_enabled`, `budget_cadence` (`'daily' | 'weekly' | 'monthly'`), `weekly_budget`, `monthly_budget`, `created_at`.
- *Code location*: `src/store/authStore.ts`, `src/store/dailyBudgetStore.ts`, `schema.sql` (`profiles` table)

**`categories`**:
Global default categories (seeded on user signup) and custom user-created categories.
- Columns: `id`, `user_id`, `name`, `icon`, `color`, `is_default`, `created_at`.
- Constraints: Orphan prevention via `ON DELETE SET NULL`.
- *Code location*: `src/store/categoryStore.ts`, `schema.sql` (`categories` table)

**`expenses`**:
Individual monetary transactions (both expenses and income).
- Columns: `id`, `user_id`, `amount`, `category_id`, `payment_mode` (`'cash' | 'upi' | 'card'`), `expense_date`, `type` (`'expense' | 'income'`), `note`, `created_at`.
- *Code location*: `src/store/expenseStore.ts`, `schema.sql` (`expenses` table)

**`daily_savings_log`**:
Finalized records for past daily calendar dates.
- Columns: `id`, `user_id`, `date` (`DATE`), `budget`, `spent`, `saved`, `status` (`'saved' | 'missed' | 'even' | 'unknown'`), `created_at`.
- *Code location*: `src/store/dailyBudgetStore.ts`, `schema.sql` (`daily_savings_log` table)

**`budget_plan_changes`**:
Audit log and timeline of budget plan changes, cadence switches, amounts, and carry-forward allocations.
- Columns: `id`, `user_id`, `effective_from` (`DATE`), `is_enabled`, `cadence`, `amount`, `carry_mode` (`'additive' | 'allocation'`), `carried_over_amount`, `created_at`.
- Constraint: `UNIQUE (user_id, effective_from)`.
- *Code location*: `src/lib/budgetPeriods.ts`, `src/lib/cadenceSwitch.ts`, `schema.sql` (`budget_plan_changes` table)

**`budget_periods`** *(Code entity: `BudgetPeriodRecord`)*:
Finalized weekly and monthly governed accounting periods.
- Columns: `id`, `user_id`, `cadence` (`'weekly' | 'monthly'`), `period_start`, `period_end`, `active_start`, `active_end`, `budget_amount`, `spent_amount`, `amount_saved`, `status` (`'saved' | 'missed' | 'even' | 'unknown'`), `is_prorated` (`BOOLEAN`, strictly `false` for unprorated engine), `carried_over_amount`, `carry_mode`, `created_at`.
- Constraint: `UNIQUE (user_id, cadence, active_start)`.
- *Code location*: `src/lib/budgetPeriods.ts`, `src/store/dailyBudgetStore.ts`, `schema.sql` (`budget_periods` table)

**`gullak_deposits`**:
Direct deposits credited to the Gullak savings reserve.
- Columns: `id`, `user_id`, `amount`, `date`, `source` (`'income' | 'external'`), `note`, `created_at`.
- *Code location*: `src/store/dailyBudgetStore.ts`, `src/components/DepositGullakModal.tsx`, `schema.sql` (`gullak_deposits` table)

---

### 9. UI Design System & Visual Architecture

**Runtime Token Source of Truth**:
The single source of truth for numeric spacing, radii, font sizes, control heights, and color tokens located in `src/config/theme.ts`.
- *Code location*: `src/config/theme.ts`
- *_Avoid_*: Hardcoded Styles, In-Screen Magic Numbers

**Design System Specification**:
The human- and agent-facing canonical design documentation defining semantic roles, component variants, and migration guidelines located in `docs/design-system.md`.
- *Code location*: `docs/design-system.md`
- *_Avoid_*: Ad-hoc Style Guides

**Amount Text Primitive**:
The unified UI component responsible for displaying financial amounts with Indian grouping (`₹`), direction coloring, and accessibility semantics under the Real-Money Invariant.
- *Code location*: `src/components/ui/AmountText.tsx`, `docs/design-system.md`
- *_Avoid_*: Raw String Amounts, Unaligned Currency Text

**App Button Primitive**:
The standardized interactive button component encapsulating primary, secondary, outline, danger, and ghost variants with fixed control heights (60 page / sheet CTA, 48 dialog and secondary buttons, 36 compact). The `danger` variant uses the alert dialog's readable red (ADR 0021).
- *Code location*: `src/components/ui/AppButton.tsx`, `docs/design-system.md`
- *_Avoid_*: Raw Pressables, Custom Button Styles

**Header Back Button**:
The one back button of every pushed page: plain 24px arrow, 44dp touch area, dims on press, "Go back" for screen readers. It lives inside the **Screen Header**: a 48dp bar with the 20px page title centred and announced as a heading, and optional actions on the right. Main tabs have no back button and a 28px left-aligned title (ADR 0021).
- *Code location*: `src/components/ui/HeaderBackButton.tsx`, `src/components/ui/ScreenHeader.tsx`
- *_Avoid_*: Hand-drawn `ArrowLeft` buttons, circled back buttons, hand-made title rows

**Empty State**:
What a page, list or card shows when it has nothing yet: an icon badge, a short bold title, one line saying what will appear or what to do, and at most one small button. `screen` size when the whole page is empty, `section` size inside a page (ADR 0021).
- *Code location*: `src/components/ui/EmptyState.tsx`
- *_Avoid_*: Text-only empty lists, flat grey icon circles, a different layout per screen

---

### 10. Automatic Logging (AutoLog)

**Offline-First Start-Up (`OFL-001`)**:
The splash screen opens from the data saved ON THE PHONE (session, saved profile, saved expenses and categories, budget state, app lock) and never waits for the server; categories, expenses and budget are refreshed in the background, and a sync sends every queued change when internet is back. Only a phone with no saved expenses yet (first run) waits for the first download, at most 5 seconds. "Connected but internet test not finished" counts as online, never as offline.
- *Code location*: `src/lib/startupLoad.ts` (`runLocalFirstStartup`), `src/screens/SplashScreen.tsx`, `src/store/authStore.ts` (`setSession`), `src/store/networkStore.ts` (`checkConnectivity`), `src/store/dailyBudget/pendingStorage.ts`, `src/lib/asyncStorageList.ts`
- *_Avoid_*: Loading splash, Wait for server, Blocking refresh

**Pending Review**:
Incoming financial events extracted from Bank SMS or Bank Transaction Emails that require explicit human confirmation (e.g. unknown merchant, ambiguous lookalike, new untracked account, or exceeding liquidity under Vault Spending Guard). Events wait in `Pending Review` until confirmed or dismissed.
- *Code location*: `src/screens/autolog/AutoLogReviewScreen.tsx`, `src/components/autolog/ReviewSheet.tsx`, `src/features/autoLog/reviews.ts`
- *_Avoid_*: Unconfirmed Queue, Review Inbox

**Category Button (notification)**:
An action button on the "✓ ₹X logged" notification of an auto-logged expense that has no category. Up to 3 buttons show the user's most used expense categories. Tapping one saves only the category and removes the notification, without opening the app.
- *Code location*: `src/features/autoLog/notify.ts`, `src/features/autoLog/notificationActions.ts`, `src/features/autoLog/background.ts`, `src/lib/quickCategoryPick.ts`, `src/lib/quickCategories.ts`
- *_Avoid_*: Quick Reply, Notification Swipe

**Review Dismissal & Discard**:
The act of dismissing a pending item either individually (via swipe-to-reveal delete button or inside `ReviewSheet`) or in bulk ("Clear All"). Dismissal marks the event record as `status = 'ignored'` in local SQLite and deletes any pre-logged ledger transaction from `expenseStore` and Supabase.
- *Code location*: `src/features/autoLog/db.ts` (`dismissPendingEvent`, `clearAllPending`), `src/features/autoLog/reviews.ts` (`discardEvent`, `discardAllPending`), `src/features/autoLog/service.ts` (`clearAllPendingReviews`), `src/screens/autolog/AutoLogReviewScreen.tsx`
- *_Avoid_*: Event Deletion, Row Purge, Drop Review

**Learned Rules Reset**:
The 1-tap factory reset action in `AutoLogCenterScreen` that wipes learned merchant categories (`merchant_prefs`) and custom ignore rules (`rules`) back to a clean slate without affecting tracked bank accounts, active credentials, or historical ledger transactions.
- *Code location*: `src/screens/autolog/AutoLogCenterScreen.tsx`, `src/features/autoLog/service.ts` (`resetLearnedRules`), `src/features/autoLog/db.ts` (`resetLearnedRules`)
- *_Avoid_*: Factory Reset, Profile Wipe, Account Reset

**Deduplication Invariant (AutoLog)**:
The foundational invariant that dismissing an event must NEVER physically delete the event row from the encrypted SQLite database (`events` table). Instead, the event is permanently flagged as `status = 'ignored'`, retaining its cryptographic payload fingerprint (SHA-256) so background SMS and email notification listeners never re-detect, re-queue, or re-prompt the same transaction in the future.
- *Code location*: `src/features/autoLog/db.ts` (`dismissPendingEvent`, `clearAllPending`), `src/features/autoLog/matching.ts`, `docs/AUTO_LOGGING.md`
- *_Avoid_*: Physical Event Deletion, Fingerprint Pruning





### 11. Insights Language

**Custom Date Range**:
Any start day to any end day, both included, chosen by the user on its own Insights page (`INS-012`). It never ends after today and never starts before the **History Start** (sign-up day or first entry's day, whichever is earlier). Its budget figure is information only, never an over / under verdict.
- *_Avoid_*: Custom period, Budget period (a Budget Period is a real daily / weekly / monthly budget)

**Uncategorised**:
Spending with no category. It is not the category named "Others", which is a real category the user can pick.
- *_Avoid_*: Others, Other

**Average Month** (of a category):
What a category cost per finished month, over the last 6 months at most (`INS-013`). The running month and the months before the History Start never count.

**No-spend Day**:
A finished day (since sign-up, today never counts) with no counted spending. Self-transfers and money back are not spending, so they never break it. Counted in Pure Mode too.
- *_Avoid_*: Zero day, Empty day, Saved day (a Saved day is a budget result, `Day Status — Saved`)

**Small Leak**:
A counted expense under ₹200. Shown only when a period has at least 5 of them: many small amounts that add up, not one small purchase.
- *_Avoid_*: Micro expense, Latte factor

**Spending Projection**:
Where spending will land by the end of the current week or month at the pace so far: spent so far + the daily average of the days so far × the days left. A single expense of 30% or more of the period's spending (a Major Single Outflow, `INS-005`) is counted once and kept out of the average. Never shown for finished periods or the first days of a period.
- *_Avoid_*: Forecast budget, Predicted balance

**Runway**:
How many days the money you can spend (Total Account Remaining minus Gullak) lasts at your average daily spending of the last 30 days. Gullak is shown beside it, never inside it.
- *_Avoid_*: Balance days, Survival days

**Top Places**:
Places you keep going back to, grouped by the expense note (the same name cleaned the same way Automatic Logging cleans merchant names), most visits first. A note seen only once in the period is a one-time buy, not a place. Expenses without a note are left out.
- *_Avoid_*: Top merchants (Arthik has no merchant field), Payees

**Gullak Milestone ETA**:
When Gullak will reach its next milestone (Starter Piggy ₹1k … Wealth Champion ₹1L) at the pace it grew over the last 90 days (money in minus money drawn out). Not shown when Gullak is not growing.
- *_Avoid_*: Savings goal (the user sets no goal), Target
