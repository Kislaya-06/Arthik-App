# Arthik — Canonical Business & Financial Rules

> **Authoritative Source of Truth**  
> **Status:** ACTIVE — Governed by Owner Approval Protocol  
> **Repository:** `Arthik-App` (this file lives at `docs/ARTHIK_CANONICAL_RULES.md`)  
> **Initial Creation:** 2026-10-17  
> **Last Updated:** 2026-12-06  

---

## Document Purpose & Non-Negotiable Rules

This document is the **single authoritative canonical source of truth** for all business, financial, and accounting rules in **Arthik**.

1. **Owner Approval Invariant**: No rule in this document may be added, edited, or deleted without the explicit, unambiguous approval of the repository owner.
2. **Code Alignment Invariant**: Code implementations across `src/lib/`, `src/store/`, `src/screens/`, and tests MUST strictly align with the approved rules documented here.
3. **Zero Documentation Lag**: Any approved change to logic must update this canonical document immediately, and all secondary documents (`AGENTS.md`, `CONTEXT.md`, `docs/prd.md`, `docs/architecture.md`, `docs/maps/*`, `docs/adr/*`, `README.md`, `CHANGELOG.md`) must agree with it and reference it rather than duplicate rule definitions.
4. **Contradiction Protocol**: If a requested change (a new feature, an edit, a refactor, a bug fix) would contradict any rule here, the agent must STOP, say which rule would break and what it affects, and change nothing until the owner explicitly says to change it. Only then are the code, tests, this file and every affected document updated together, with precision.

---

## Approved Canonical Rules

### Domain 1: Transaction Identity & Classification (TXN)

#### `TXN-001`: Transaction Direction Authority (Explicit Type)
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  Transaction direction (Income vs Expense) is determined strictly by the explicit `type` field:
  - If `item.type === 'income'`, it is classified as Income (`true`).
  - If `item.type === 'expense'`, it is classified as Expense (`false`).
- **Code Enforcement:** `src/lib/transactionUtils.ts` (`isIncomeTransaction`)
- **Database Schema Guarantee:** `schema.sql` enforces `type TEXT NOT NULL DEFAULT 'expense' CHECK (type IN ('expense', 'income'))`.
- **Verified By:** `tests/transactionUtils.test.ts`, `tests/transactionClassifierEquivalence.test.ts`

#### `TXN-002`: Category Names Never Decide Direction (Keyword Fallback Retired)
- **Status:** `AMENDED` (Owner decision on 2026-10-17; point 1 amended by owner on 2026-10-22 for income categories, `CAT-004`; keyword fallback retired by owner on 2026-11-24, ADR 0023)
- **Canonical Definition:**
  The explicit `type` field is the only authority for direction (`TXN-001`). The old category-name keyword fallback is retired: a row with no `type` counts as spending, the same as the database default. No stored row is affected:
  1. The user explicitly selects "Income" on the Add screen, which saves `type = 'income'` with the income category the user picked (`CAT-004`). A category never decides direction: an income with an income category named "Salary" is income because `type = 'income'`, not because of its name. Money that came back (`SPL-003`) and self transfers (`TXN-003`) are saved with `category_id = null`.
  2. AutoLog determines `type` directly from Credit vs Debit.
  3. The database makes `type` NOT NULL (default `'expense'`), and `addExpense` defaults it to `'expense'`.
  4. Keywords, notes and category names are never used to guess a transfer or any other class (`TXN-003`).
- **Code Enforcement:** `src/lib/transactionUtils.ts` (`isIncomeTransaction`, `classifyTransaction`: they take the row only, never a category)
- **Verified By:** `tests/transactionUtils.test.ts`, `tests/selfTransfersAndIncome.test.ts`, `tests/transactionClassifierEquivalence.test.ts`

#### `TXN-003`: Self-Transfer Exclusion from Totals
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  Transactions representing internal movements between a user's own accounts (e.g. bank to bank, ATM cash withdrawal, credit card bill payment from savings account) designated ONLY via `transaction_class === 'self_transfer'`:
  1. **Excluded from Outflow/Expense:** Must NEVER increment total spent, period spent, or daily spent.
  2. **Excluded from Inflow/Income:** Must NEVER increment total income or available income.
  3. **Protected Budget & Streak:** Must NEVER deduct from daily allowance or break Gullak savings streaks.
  4. **Preserved in History:** Displayed exclusively in transaction logs and history feeds as an informational record.
  5. **Works Offline (owner decision 2026-11-19):** Remembered self-transfer notes ("always remember") are kept on the phone, so a transfer is still recognised without internet and never falls back to being counted as a normal expense or income. A note remembered offline is saved at once and sent later, and it is sent BEFORE any expense that points to it.
- **Code Enforcement:** `src/lib/transactionUtils.ts` (`isExcludedFromTotals`, `isCountedExpense`, `isCountedIncome`), `src/store/transferRulesStore.ts`
- **Verified By:** `tests/selfTransfersAndIncome.test.ts`, `tests/moneyFixesFour.test.ts`, `tests/transferRulesOffline.test.ts`

#### `TXN-004`: Money That Comes Back Is Not Income
- **Status:** `APPROVED AS CHANGED` (Owner decision 2026-10-17, replaced by owner decision 2026-10-18)
- **Canonical Definition:**
  1. **Classes:** A transaction is `'expense'` or `'income'` (explicit `type`, `TXN-001`). Its class is `'normal'`, `'self_transfer'` (`TXN-003`) or `'recovery'` (`SPL-003`).
  2. **Money back is not income:** Money that comes back for an expense the user already paid (a friend paying their share back, or a refund) is a `'recovery'` row. It never counts as income, never raises Total Income, Available Income or any income chip. See `SPL-003..SPL-006`.
  3. **Real new money is income:** A salary, a gift, or any amount received beyond what was owed or still out is normal Income (`SPL-004`).
  4. **Old Data:** Any row that still carries the retired `'reimbursement'` class is read as normal income.
- **Code Enforcement:** `src/lib/transactionUtils.ts` (`getTransactionClass`, `isRecoveryClass`, `isExcludedFromTotals`), `supabase/migrations/20261017083146_retire_shares_reimbursements.sql`, `supabase/migrations/20261018111651_split_and_money_back.sql`
- **Verified By:** `tests/selfTransfersAndIncome.test.ts`, `tests/splitLedger.test.ts`

---

### Domain 2: WAT & BUD — Time-Ordered Money Waterfall & Rollover

#### `WAT-001`: Chronological Funding Priority Hierarchy
- **Status:** `APPROVED BY OWNER` (changed 2026-11-28)
- **Canonical Definition:**
  Every outflow is funded in strict chronological order: (1) the running budget, (2) unspent earned income, (3) Gullak.
  4. **Gullak is one running balance and never goes below zero.** What nothing can cover is a **deficit**.
     Later **income** pays the deficit first. Later budget savings and deposits never pay it.
  5. A day with no budget (Pure Mode, skipped day) is paid from income, then Gullak. This holds for all history.
  6. **Invariant:** total = income left + Gullak + running budget left + carried money still waiting − deficit.
- **Code Enforcement:** `src/lib/moneyWaterfall.ts`
- **Verified By:** `tests/moneyWaterfall.test.ts`, `tests/simpleMoneyRules.test.ts`, `tests/moneyInvariant.test.ts`

#### `BUD-003`: Real Money Invariant — Income Never Rolls to Gullak
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  Unspent earned Income NEVER rolls into Gullak at midnight or period completion:
  1. **Gullak Origin:** Gullak savings are generated EXCLUSIVELY from unspent scheduled budget allowances (`saved = max(0, budget − spent)`).
  2. **Income Preservation:** Unspent income remains in the user's liquid Available Income pool permanently until spent or explicitly deposited by the user via manual deposit. Income never masquerades as budget savings.
- **Code Enforcement:** `src/lib/budgetCalculations.ts`
- **Verified By:** `tests/budgetCalculations.test.ts`, `tests/moneyWaterfall.test.ts`

#### `WAT-002`: Money Is Replayed in the Order It Was Added
- **Status:** `APPROVED BY OWNER` (changed 2026-12-04; replaces "income of a day comes before its expenses")
- **Canonical Definition:**
  1. Inside one day, income, deposits and expenses are replayed in the order they were added (`created_at`).
  2. **New income never goes back into Gullak:** it does not pay an expense that was added before it. What Gullak paid stays paid. The income stays income. It still pays a deficit first (`WAT-001` #4).
  3. **Income dated in the past is money only from the day it was added.** It still shows, and counts as received, on its own date. A "from income" deposit follows the same day.
  4. Gullak grows only by unspent budget when a budget ends (`GUL-001`) and by the user's own deposit. Corrections still return money where it came from: money back, and editing or deleting an expense.
  5. **Exception:** the automatic balance income of `PUR-001` counts on its own date, before everything else of that day.
  6. The time is the moment of entry on the phone. An offline entry keeps it when it uploads later. An Automatic Logging entry takes the time of its bank message, also when it is logged days later.
  7. A row without a time: income counts as first in its day, an expense (one being typed) as last.
- **Code Enforcement:** `src/lib/moneyWaterfall.ts`
- **Verified By:** `tests/incomeNeverRefillsGullak.test.ts`, `tests/moneyWaterfall.test.ts`

#### `BUD-001`: Canonical Cycle Financial Engine (`calculateCycleFinancials`)
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  The authoritative financial evaluation function across all cadences (Daily, Weekly, Monthly):
  1. **Total Spendable:** `Spendable = Scheduled Budget + Carried Over + Eligible Income`
  2. **Saved State (Spent < Spendable):** `Remaining = Spendable - Spent`. For daily budgets, `Gullak Deposit = Remaining`, and status is set to `'saved'`.
  3. **Overspent State (Spent > Spendable):** `Over Amount = Spent - Spendable`, `Remaining = 0`, and status is set to `'missed'`.
  4. **Even State (Spent === Spendable):** Status is set to `'even'`.
  5. **Unknown / Paused State (Spendable <= 0 and Spent <= 0):** Status is set to `'unknown'` with 0 savings and no streak penalty.
- **Code Enforcement:** `src/lib/budgetCalculations.ts`
- **Verified By:** `tests/budgetCalculations.test.ts`

#### `BUD-009`: One Daily Rate for Every Budget (`budgetAllowedBetweenDates`)
- **Status:** `AMENDED` (Owner approved on 2026-10-20; points 6 and 7 approved 2026-12-04)
- **Canonical Definition:**
  1. Every budget is turned into money per day: daily = the daily amount; weekly = weekly amount / 7; monthly = monthly amount / the number of days of the ACTUAL calendar month of that day (Oct 31, Nov 30, Feb 28 or 29).
  2. A stretch of days is worth the sum of its days. A stretch that crosses two months uses each day's own month.
  3. So a full calendar month is worth exactly the monthly amount, in every month, on every screen. A week of a 31-day month on a monthly budget of 3100 is worth 700.
  4. Only days after the user joined and up to today get allowance (`budgetAllowedForActiveDays`).
  5. Weekly, monthly and yearly insights, the month chart and the Home projected monthly budget all use this one function. Dividing a monthly budget by 30, or by 365/12, is forbidden.
  6. **Budget started or switched to inside its week / month (owner decision 2026-12-04; extended to first account budget 2026-12-06):** it was given in full (`BPR-002`), so for past and running days its amount is shared over the days from its start to the end of that week / month (₹300 from Friday = ₹100 a day for 3 days). From the next week / month the normal rate applies. Daily budgets still count only active days after registration (`INS-004`).
  7. **This rate is for budget lines only (owner decision 2026-12-04):** what a week, month or date range is judged by or may spend. "Money in" counts a budget when it was given (`INS-006` point 0), not by this rate.
- **Code Enforcement:** `src/money/budgetAllowance.ts` (used by `weeklyInsightsUtils.ts`, `monthlyInsightsUtils.ts`, `yearlyInsightsUtils.ts`, `chartUtils.ts`, `budgetPeriods.ts`, `BrandedHeroCard.tsx`)
- **Verified By:** `tests/money/budgetAllowance.test.ts`, `tests/money/goldenNumbers.test.ts`, `tests/budgetSwitchInsights.test.ts` (#6)

#### `MNY-001`: Screens Read Totals, They Never Re-derive Them
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-20)
- **Canonical Definition:**
  1. A row is classified once by `classifyTransaction` (`spending`, `income`, `moneyBack`, `selfTransfer`). No screen combines `isIncomeTransaction` and `isExcludedFromTotals` by hand.
  2. Per-day and per-range totals come from `src/money/ledger.ts`. The counted amount (`amountCountedAfterMoneyBack`) is what totals use; the paid amount (`amountPaid`) is what the database holds (`SPL-003`).
  3. "Left / over / ratio" for one budget comes from `calculateBudgetStatus`, which sits on `calculateCycleFinancials` (`BUD-001`).
  4. "Who paid the overspend" comes from the waterfall (`WAT-001`) through `overspendFundingBetweenDates`, never from a separate formula.
  5. New money logic goes into `src/money/` with a test, not into a screen.
- **Code Enforcement:** `src/money/*`, `src/lib/transactionUtils.ts`
- **Verified By:** `tests/money/*.test.ts`

#### `BAL-001`: Total Account Remaining Formula
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  Represents the real liquid cash balance of the user:
  `Total Account Remaining = All-Time Inflow − All-Time Spent`
  - In BOTH modes (Budget Mode and Pure Mode): `Inflow = allowances (daily/weekly/monthly) + Total Income + External Deposits`. Pure Mode only changes the screen presentation, not the underlying money.
  - `Spent = Total Expenses`
- **Code Enforcement:** `src/store/dailyBudget/metrics.ts`
- **Verified By:** `tests/financialCorrectnessMatrix.test.ts`, `tests/pureModeRules.test.ts`

#### `BAL-002`: Available Income Balance
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  The real-time unspent earned income calculated chronologically by the money waterfall (`waterfall.incomeRemaining`). Reflects liquid salary/income still available after absorbing past budget overspends. Clamped to minimum 0.
- **Code Enforcement:** `src/store/dailyBudget/metrics.ts`
- **Verified By:** `tests/moneyWaterfall.test.ts`

---

### Domain 3: GUL — Gullak (Savings Reserve) & Real-Money Vault

#### `GUL-001`: Gullak Is the Waterfall's Running Balance
- **Status:** `APPROVED BY OWNER` (changed 2026-11-28)
- **Canonical Definition:**
  1. Money enters Gullak only as unspent budget when a budget ends, and as a manual deposit.
  2. A budget ends: daily at midnight; weekly on Sunday midnight; monthly at the last day's midnight; and at the midnight a switch takes effect (to Pure Mode, or to another cadence unless "Carry forward" was chosen). Carried money that is still waiting when its plan ends without carrying it on also goes to Gullak.
  3. Money leaves Gullak only when the running budget and income are both used up (`WAT-001`), when budget money returns after Pure Mode (`PUR-002`), or when the user removes a wrong deposit.
  4. The Gullak number is read from the waterfall. It is never rebuilt with a second formula and never capped; `WAT-001` #6 keeps it within the total.
  5. **Backdated spending on ungoverned days** is funded from income, then Gullak, and the form says so.
- **Code Enforcement:** `src/lib/moneyWaterfall.ts`, `src/store/dailyBudget/metrics.ts`
- **Verified By:** `tests/simpleMoneyRules.test.ts`, `tests/moneyInvariant.test.ts`

#### `GUL-002`: Pure Mode Interface Exclusion
- **Status:** `AMENDED` (Owner approved on 2026-10-17; finished periods in Insights approved 2026-12-04)
- **Canonical Definition:**
  In Pure Mode, the Savings / Gullak feature does not exist in the user interface (4-tab layout). The Savings route redirects to Home, and no Gullak widgets or balances are displayed.
  **Insights (owner decision 2026-12-04):** a running week, month or year in Pure Mode has no Gullak tile: the same place shows **"Money in"** (budget given + income + outside Gullak deposits of the period, `INS-006` point 0). A finished one that had a budget keeps what went to Gullak then, as history: plain, with no tap to Savings. The Gullak balance and the milestone ETA (`INS-009`) stay hidden. In Budget Mode a period without a budget of its own shows "Money in" too.
- **Verified By:** `tests/insightsOwnBudget.test.ts`, `tests/breathingStrips.test.ts` ("The second tile")

#### `GUL-004`: Gullak Deposit Sources (Income vs External)
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  Users can manually allocate money into Gullak via two distinct sources:
  1. **Source `'income'` (Transfer from Salary/Earned Income):** Decrements the Available Income pool and increments Gullak savings by equal amount. Total Account Remaining (`All` pill) is unchanged. On `Daily` / `Weekly` / `Monthly` Home cards, the amount moved from that period's income into Gullak is deducted from that period's spendable income (and shown in `HeroDetailsSheet` as `"Moved to Gullak"`) so moving income to Gullak never leaves contradictory `"Left"` alongside `"taken from Gullak"`. Cannot exceed currently available income balance.
  2. **Source `'external'` (Fresh Outside Cash):** Fresh capital added to Gullak. Increments both Gullak savings AND Total Account Remaining (`All` pill).
  3. **Income Deletion / Reduction (changed 2026-11-28):** the check looks at the money, not at dates. If reducing or deleting income would take part of Gullak, a confirm popup says how much Gullak will drop (Cancel keeps the income). If even Gullak cannot cover it, the user must add income first (`SEC-001`). A "from income" deposit moves only income that exists.
  4. **Removing a wrong deposit** is a correction: "from income" returns to income, "new money" leaves the total.
  5. **New money** is not income; on the Home card only the All view adds it (it also shows in Recent and History).
- **Code Enforcement:** `src/store/dailyBudget/planActions.ts`, `src/lib/yearlyInsightsUtils.ts`, `src/store/dailyBudgetStore.ts`, `src/screens/ExpenseDetailScreen.tsx`, `src/hooks/useExpenseForm.ts`
- **Verified By:** `tests/gullakDeposits.test.ts`, `tests/yearlyInsightsInflowDeposits.test.ts`, `tests/simpleMoneyStore.test.ts`

#### `GUL-008`: Automated Overspend Drawdown (No Manual Withdrawal)
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  Gullak does not provide a manual arbitrary "Withdrawal" action. Saved funds are unlocked automatically in real time whenever an expense exceeds both the active budget allowance and available income, acting as an automatic overdraft safety reserve.
- **Code Enforcement:** `src/lib/moneyWaterfall.ts`
- **Verified By:** `tests/moneyWaterfall.test.ts`

---

### Domain 4: BPR & CAR — Cadence Switching & The Universal Carry-Forward Law

> **SUPREMACY CLAUSE:** This specification was authored and approved by the repository owner on 2026-10-17. It is SUPREME and overrides any conflicting legacy provisions in ADR 0010, ADR 0011, or ADR 0012.

#### `BPR-001`: Supported Budget Cadences
- **Status:** `APPROVED AS-IS`
- **Canonical Definition:**
  Arthik supports exactly 3 budget cadences:
  1. **Daily:** Fixed daily allowance resetting every midnight.
  2. **Weekly:** Fixed weekly allowance starting Monday 00:00:00 and concluding Sunday 23:59:59.
  3. **Monthly:** Fixed monthly allowance starting on the 1st of the calendar month and concluding on the final day of the month at 23:59:59.

#### `BPR-002`: When a Change Takes Effect
- **Status:** `APPROVED BY OWNER` (changed 2026-11-28, switch choices 2026-12-04)
- **Canonical Definition:**
  1. A Pure / Budget switch takes effect **tomorrow at 00:00**. A cadence switch starts **tomorrow** or on the next **clean day**, the user chooses: Monday for weekly, the 1st for monthly, and for daily the day after the running week / month ends. Until then the running budget stays as it is. All six switches follow the same steps.
  2. A budget amount change applies **now** if nothing is spent in the current period, else from the next day / Monday / 1st. The new-period popup follows the same rule.
  3. A new account's (or a zero-expense account's) first enable starts today.
  4. A budget started mid-week / mid-month gives the full amount. If 2 or fewer days (weekly) or 5 or fewer days (monthly) remain, counting the start day, an info popup says the leftover will go to Gullak. A cadence switch asks instead (point 5) and has no such popup.
  5. **First budget of a cadence switch inside a week / month:** the user chooses **only the days left** (default: the normal amount ÷ days of that week / month × days left, at least ₹1, and the user can change it) or the **full amount**. The normal amount starts with the next week / month.
  6. A week / month that already had a budget of the new cadence gets no second one: the switch starts on the next clean day.
  7. An amount higher than the running budget has left gives a warning only. It never blocks the switch.
  8. One planned switch at a time. A new choice or a cancel (any time before it starts, also offline) removes every row of the old one. While a switch waits, the app asks the user to cancel it before the running amount is changed.
- **Code Enforcement:** `src/lib/periods/core.ts`, `src/lib/cadenceSwitch.ts`, `src/store/dailyBudget/cadenceActions.ts`, `src/store/dailyBudget/planSync.ts`, `src/components/BudgetEditModal.tsx`, `src/components/CadenceSwitchModal.tsx`, `src/lib/absence.ts` (`fewDaysLeftNotice`), `src/screens/HomeScreen.tsx`
- **Verified By:** `tests/simpleMoneyStore.test.ts`, `tests/budgetPeriods.test.ts`, `tests/budgetSwitchFlow.test.ts`

#### `CAR-001`: The Universal Carry-Forward Law (Supreme Owner Specification)
- **Status:** `APPROVED BY OWNER (SUPREME SPECIFICATION)` (2026-10-17)
- **Canonical Definition:**
  Whenever a user switches cadence mid-cycle with unspent funds $U$ remaining in their current budget pool (e.g. Weekly to Daily, Monthly to Daily, Monthly to Weekly, Weekly to Monthly):
  
  1. **The user chooses (changed 2026-11-28):** **Save to Gullak** (default; the leftover moves at the switch midnight) or **Carry forward**.

  2. **Carry forward has one meaning:** the leftover funds the new budget first (day by day, week by week or month by month) and the user adds only the rest. The new budget does not grow. Old plans saved with the retired "add on top" mode keep their old numbers.
     - **Final amount is the real leftover at the midnight of the switch**, not the figure at the moment of choosing.
     - From daily, only still-unused earlier carry can move (today's daily leftover goes to Gullak).
     - **A weekly / monthly budget that ends by itself the day before the switch (changed 2026-12-04)** is saved to Gullak like always. There is no question, and that money is never carried too.
     - **With a first budget for only the days left,** the carry pays that budget first and the rest goes on to the next week / month.

  3. **The All-Pill Zero Double-Counting Guarantee (Real Money Invariant):**
     - Carried money $U$ was ALREADY counted in the user's Total Account Remaining (`All` filter balance) when the original budget period began.
     - During the carry drawdown, **the All-pill MUST NEVER increment for carry-funded amounts**.
     - Only the carry-FUNDED part of a budget is left out of the All-pill. The gap part of the budget on the partial day/week/month (e.g. the ₹300) counts like any budget does (exactly as every normal day, week or month adds its budget), real money the user adds grows it by exactly that amount, and once carry is exhausted standard budgeting resumes. Owner decision 2026-10-17.
     - The Home All-pill and the account total used by the spending guard and the Pure Mode deficit MUST always be the same number, including on gap periods and across any switch (`BAL-001`).

  4. **Crisp, Concise Notification Lifecycle:**
     - **During Drawdown:** On each funded day/week, a short, concise notification is sent (e.g. *"Today's ₹500 budget is funded from your carried balance. ₹1,500 remaining."*).
     - **On Partial Gap Day:** A concise prompt is sent (e.g. *"₹200 funded from carry. Add ₹300 to complete today's budget."*).
     - **Funding-Ended Notice:** On the FIRST day/week/month that carried money no longer funds the budget, ONE notification is sent (e.g. *"Carried money has run out. From today your ₹500 daily budget is no longer covered by carried money. Add ₹500 today to fund it."*). After that notice, no further carry notifications are sent (no fatigue). Switches that only add carry on top (Additive / next-day) have no such notice. Owner decision 2026-10-17.

  5. **Multi-Switch Cascading Invariant:**
     - A user may switch cadences multiple times within the same month (e.g. Monthly ➔ Weekly ➔ Daily).
     - Unspent carry cascades forward through each switch using `dailyCarryRemaining`, tracking exactly how much carried cash remains unused.
     - A budget closed by a cadence switch never reopens with a new full amount inside the same period.
- **Code Enforcement:** `src/lib/budgetPeriods.ts` (`dailyCarryForDate`, `dailyCarryRemaining`, `periodCarryForPeriod`, `periodCarryRemaining`), `src/lib/homeCalculations.ts`, `src/store/dailyBudget/metrics.ts`, `src/lib/notificationPolicy.ts` (`carryEndCopy`), `src/lib/notificationSync.ts` (`buildCarryEnds`), `src/lib/cadenceSwitch.ts`
- **Verified By:** `tests/cadenceFixes.test.ts`, `tests/carryAllocationWeeklyMonthly.test.ts`, `tests/budgetSwitchFlow.test.ts`

---

### Domain: DAT & RND — Dates, Timezones & Monetary Precision

#### `RND-001`: Monetary Precision Standard (`round2`)
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  All currency calculations, balances, budget allocations, remaining funds, and Gullak savings must strictly be rounded to 2 decimal places using `round2(n) = Math.round(n * 100) / 100`. Floating-point inaccuracies (e.g. `0.1 + 0.2 === 0.30000000000000004`) are forbidden from persisting in state or database.
- **Code Enforcement:** `src/lib/formatters.ts` (`round2`)
- **Verified By:** Full test suite (`npm test`)

#### `DAT-001` & `DAT-004`: Canonical Date Format & Local Timezone "Today"
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  1. **ISO Date Format:** All dates across stores, components, and database rows are strictly represented as `yyyy-MM-dd` strings.
  2. **Strict Parsing:** Parsing must use `date-fns parseISO`, never unparsed `new Date('...')` constructors.
  3. **Local "Today":** "Today" is strictly determined by the user's device local timezone (`format(new Date(), 'yyyy-MM-dd')`), preventing UTC rollover shifts from prematurely rolling over daily budgets before local midnight.
- **Code Enforcement:** Global standard across `src/lib/` and `src/store/`

#### `DAT-003`: Monday Week Boundary (`weekStartsOn: 1`)
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  Calendar weeks strictly start on **Monday** at 00:00:00 and conclude on **Sunday** at 23:59:59. For Weekly Budget cadences, the budget pool runs from Monday through Sunday, and rollover occurs at Sunday midnight.
- **Code Enforcement:** `src/lib/dateFilters.ts`, `src/lib/homeCalculations.ts`

---

### Domain: SPL — Split Expenses, Money Back & Refunds

> Owner decision 2026-10-18. This domain replaces the retired `REF-001` ("no splits"). Pure logic: `src/lib/splitLedger.ts`. Names in the app are English only: "Split", "Money back", "Paid back", "Refund".

#### `SPL-001`: Split Expense & Multi-Person Sharing
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-18: Phase 1 & Phase 2)
- **Canonical Definition:**
  1. An expense may be shared with one or more people: `split_allocations` (`[{ person: string, amount: number }]`), maintaining backward compatibility with single-person `split_person` and `split_amount`. Total shares must satisfy `0 < total share <= amount paid`.
  2. The expense form trigger is a compact capsule pill (`BorderRadius.pill`) with an `AnimatedToggle` placed above the keypad fold alongside Date and Paid Via pills for immediate discoverability. Expanding reveals a card with multi-person rows, "+ Add Person", quick suggestion chips, and a "Split equally" shortcut.
  3. The expense row always keeps the FULL amount paid (real money left the account). The user's own share is `amount paid − sum(their shares)` (a display figure only).
  4. Names are remembered and offered as suggestions. Names represent the same person regardless of case and extra spaces.
  5. Until money comes back, the expense counts in full everywhere.
  6. Cash lent (no expense of its own) is recorded as an expense whose split is the whole amount.
  7. Multi-person settlements track repayments per person (`settlementByPerson` in `recoveredByExpense`), so each friend's debt settles independently without affecting other participants.
- **Code Enforcement:** `src/lib/splitLedger.ts` (`validateSplit`, `validateSplitAllocations`, `splitAllocationsOf`, `buildPeopleLedger`), `src/hooks/useExpenseForm.ts`, `src/components/split/SplitExtras.tsx`, `src/components/split/SplitDetailCard.tsx`
- **Database:** `expenses.split_person`, `expenses.split_amount`, `expenses.split_allocations`, check `expenses_split_valid`.
- **Verified By:** `tests/splitLedger.test.ts`, `tests/splitMultiPerson.test.ts`, `tests/splitMoneyBackStore.test.ts`

#### `SPL-002`: Who Owes What Is Derived, Never Stored
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-18)
- **Canonical Definition:**
  1. A person's outstanding amount = Σ (their share − what already came back from them), per expense, never more than the money still out on that expense.
  2. It is always computed from the rows. No balance, counter or "settled" flag is stored, so it can never drift.
  3. Money is matched to the OLDEST unpaid expense first.
  4. The Ledger (`LedgerScreen`, opened from the Home header) shows what each person owes. A person's own page (`LedgerPersonScreen`) shows what they owe, everything shared, everything paid back, each shared expense (settled or what is left) and every payment with its date.
- **Code Enforcement:** `src/lib/splitLedger.ts` (`outstandingOnExpense`, `planSettlement`, `buildPersonSummaries`), `src/lib/ledgerTimeline.ts`, `src/screens/LedgerScreen.tsx`, `src/screens/LedgerPersonScreen.tsx`
- **Verified By:** `tests/splitLedger.test.ts`, `tests/ledgerTimeline.test.ts`

#### `SPL-003`: Money Back Row & Counted Amount
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-18)
- **Canonical Definition:**
  1. Money coming back is ONE row with `transaction_class = 'recovery'`, income direction, `recovery_kind` (`'settlement'` or `'refund'`), `recovery_person` and `recovery_allocations` (`[{ expense_id, amount }]`). Its amount equals the sum of its allocations.
  2. It is excluded from income and from expense totals exactly like a self-transfer (`TXN-003`). It never raises Total Income.
  3. The COUNTED amount of an expense is `amount paid − money that came back for it`, never below 0. It is applied once, when rows enter the expense store (`applyRecoveries`), so every total, budget day, Gullak figure, chart and notification sees the reduced amount, from the day of the ORIGINAL expense.
  4. Because the engine replays money in order (`WAT-001`), money returns to where it came from: budget back to that day's budget (and to Gullak as saved budget, `BUD-003`), income back to the Available Income pool, Gullak back to Gullak. No source tracking exists or is needed.
  5. Total Account Remaining rises by the money received; Total Income does not change (`BAL-001`).
  6. Deleting the money-back row restores every amount exactly as it was.
  7. The amount written back to the database is always the amount PAID, never the counted amount.
- **Code Enforcement:** `src/lib/splitLedger.ts` (`applyRecoveries`), `src/store/expense/recoveryMiddleware.ts`, `src/lib/transactionUtils.ts`
- **Database:** `expenses.transaction_class = 'recovery'`, `recovery_kind`, `recovery_person`, `recovery_allocations`, check `expenses_recovery_valid`.
- **Verified By:** `tests/splitLedger.test.ts`, `tests/splitMoneyBackStore.test.ts`

#### `SPL-004`: More Money Than Owed
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-18)
- **Canonical Definition:**
  If more money arrives than the person owes (or than is still out on a refunded expense), the owed part becomes the money-back row and the extra becomes ordinary Income.
- **Code Enforcement:** `src/store/expense/moneyBack.ts` (`recordMoneyBack`)
- **Verified By:** `tests/splitMoneyBackStore.test.ts`

#### `SPL-005`: Detecting Money Back From a Person (AutoLog & Review)
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-18; points 5–7 changed and approved on 2026-10-21)
- **Canonical Definition:**
  1. Order of matching an incoming credit to a person who owes money: (a) NAME and AMOUNT both match (amount equals their total or one open expense), then (b) NAME only (they may have paid half). An amount alone is never enough.
  2. The app only ASKS ("Is this their payment?"). It never settles by itself.
  3. On the review screen and on an income's detail screen, every person who still owes money is always offered, name matches first.
  4. A phone notification can carry the question only while the app's data is loaded; otherwise the same question is on the transaction's detail screen.
  5. **Choosing a person never saves anything; the footer button does.** Nothing on the review screen is chosen automatically, not even a likely match (a matching name only gets a small "Likely match" tag, no highlight). Tapping a person chooses them (tapping again un-chooses) and the footer button changes from "Save ₹X as income" to "Settle ₹X with <person>", so the user can see it will not be saved as income. Pressing that button is the user's yes: the income is turned into a money-back row, oldest open split first (`SPL-003`), and every category gets back exactly the part that came back for its own expense. The Automatic Logging event is closed: it never asks for a category again, because a money-back row has none. While it is saved the button reads "Saving <person>'s payback, ₹X". (Button words changed by the owner on 2026-12-03; the behaviour is the same.)
  6. **The button shows what will happen to the money.** The ₹X on the button is the part that settles: the smaller of the amount received and what the person owes. If more arrived than is owed, a one-line note above the button says "₹Y extra stays as income" (the extra is ordinary income, `SPL-004`); if less arrived, it says "<person> will still owe ₹Z". Names on the button and note are cut to 14 characters with an ellipsis so the button never overflows. While a person is chosen the category row and "Remember preference" are dimmed and unused (a payback has no category and a settle never remembers anything); switching the type to Expense clears the choice.
  7. **A remembered "income" never swallows a payback.** A credit from a sender whose saved preference is "income" is normally logged automatically. If that sender matches a person who still owes money (point 1), it is NOT logged automatically: it goes to review (reason `type`) and the notification asks "<person> owes you ₹Y. Is this their payment?" instead of "Is this income or an expense?". Credits the parser already knows to be salary, interest or refund, and credits from people who owe nothing, are not affected. This check needs the app's data to be loaded (as in point 4); when it is not, the credit is logged as before and the question stays on the transaction's detail screen.
- **Code Enforcement:** `src/lib/splitLedger.ts` (`nameMatches`, `matchIncomingToPeople`), `src/features/autoLog/ledger.ts` (`owingPersonMatchFor`, `moneyBackQuestionFor`), `src/lib/settleReview.ts` (`summarizeSettle`, `settleButtonLabel`, `settleNote`, `shortPersonName`), `src/components/autolog/ReviewSheet.tsx` (`pickedPersonKey`, `settleWith`), `src/features/autoLog/paybackGuard.ts` (`shouldHoldCreditForPayback`), `src/features/autoLog/engine.ts` (`paybackHoldQuestion`), `src/store/expense/moneyBack.ts` (`convertIncomeToMoneyBack`), `src/components/split/MoneyBackSheet.tsx`
- **Verified By:** `tests/splitLedger.test.ts`, `tests/autoLogSettleReview.test.ts`, `tests/splitPartialPaybackCategories.test.ts`, `tests/settleReview.test.ts`, `tests/paybackGuard.test.ts`, `tests/autoLogPaybackHold.test.ts`

#### `SPL-006`: Refunds & Guards
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-18; Solution 2 refined 2026-10-19)
- **Canonical Definition:**
  1. A refund from a shop or company is a money-back row of kind `'refund'` pointing at the expense it belongs to, never more than is still out on it.
  2. An expense that has money back linked to it cannot be deleted until that money-back entry is deleted. Its amount cannot be edited below the money that came back, and its split share cannot go below what the person already paid back.
  3. A money-back row cannot be edited; the user deletes it and adds it again.
  4. Deleting a money-back row asks for confirmation and says which days get their spending back.
  5. **Multi-Person Split Refunds (Solution 2 — Interactive Recipient Choice):** When refunding a multi-person split expense, the user chooses whether the refund is:
     - **Split among everyone** (default: distributed proportionally across each participant and user based on original allocations; general refunds never collapse a remaining friend's debt when another participant settles).
     - **Specific person** (targets that participant's debt directly, leaving other participants untouched).
     - **Just for me / user** (targets the user's personal share, leaving friends' shares untouched).
     - `recovery_allocations` records `refund_target` on each slice.
- **Code Enforcement:** `src/lib/splitLedger.ts` (`planRefund`, `outstandingOnExpense`, `deleteBlockReason`, `minAmountForExpense`, `minShareForExpense`), `src/store/expenseStore.ts`, `src/screens/ExpenseDetailScreen.tsx`, `src/components/split/MoneyBackExtras.tsx`, `src/components/split/MoneyBackSheet.tsx`, `src/components/split/SplitDetailCard.tsx`
- **Verified By:** `tests/splitLedger.test.ts`, `tests/splitMoneyBackStore.test.ts`, `tests/splitMultiPerson.test.ts`

---

### Domain 5: ROL & HEA — Midnight Rollover, Finalization & Self-Healing (Tier 5)

#### `ROL-001`: Scheduled Next-Day Budget Activation & Multi-Day Inactivity Catchup
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17; Multi-day catchup refined 2026-10-19)
- **Canonical Definition:**
  1. When a user edits their daily budget mid-day, the change is scheduled for the next calendar day (`scheduledNextDailyBudget`). Upon local midnight rollover (as soon as date advances past `scheduledBudgetSetDate`), the scheduled amount automatically activates as the live `dailyBudgetAmount`.
  2. **Multi-Day Inactivity Catchup (FIN-02):** When an app inactivity gap of $\ge 2$ days occurs (e.g. user opens the app 3 or 4 days after a scheduled change matured), scheduled plan changes (cadence switches, budget modifications, or mode toggles) are accurately resolved and activated via `resolvePlanForDate(planChanges, todayStr)` upon app launch, permanently eliminating missed plan activations across inactive intervals.
- **Code Enforcement:** `src/store/dailyBudget/rollover.ts` (`applyScheduledNextDayBudget`, `applyScheduledPlanChanges`)
- **Verified By:** `tests/dailyBudgetRollover.test.ts`

#### `ROL-002`: Daily Record Finalization Idempotency
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  During midnight rollover, past unfinalized calendar days are evaluated against confirmed expenses, marked `isFinalized: true`, and locked. A finalized record is immutable unless the user explicitly navigates to a past date to add, edit, or delete a transaction, which re-evaluates only that specific day's status and savings.
  **Streaks follow the records (owner decision 2026-11-25):** a backdated expense, income or money back that changes a past day's (or a weekly / monthly period's) status changes the current streak AND the best streak. The best streak of every cadence is computed from the records only; an older, larger number the records no longer show is never kept.
- **Code Enforcement:** `src/store/dailyBudget/rollover.ts` (`finalizeDailyRecords`), `src/store/dailyBudget/metrics.ts` (`computeMetrics`)
- **Verified By:** `tests/dailyBudgetRollover.test.ts`, `tests/streakFromRecords.test.ts`

#### `ROL-003`: Multi-Cadence Period Finalization
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  Weekly and Monthly budget pools are evaluated upon period conclusion (Sunday midnight for weekly, month-end midnight for monthly). Final spending, unspent savings, and status are calculated and persisted to Supabase `budget_periods` table.
- **Code Enforcement:** `src/store/dailyBudget/rollover.ts` (`finalizePeriods`)
- **Verified By:** `tests/dailyBudgetRollover.test.ts`

#### `ROL-004`: Days the App Was Not Opened
- **Status:** `APPROVED BY OWNER` (changed 2026-11-28)
- **Canonical Definition:**
  1. In Budget Mode every day's budget counts even if the app was not opened; unspent money goes to Gullak.
  2. **1 to 6 days away:** a popup says what was saved, with **OK** and **I spent money**.
  3. **7 or more days away and not one expense logged in them** (by hand or automatically): the fully empty days / periods do not count until the user chooses **Save to Gullak**, **Don't count these days**, or **I spent money** (they count once an expense in them is saved; leaving without one keeps the question).
  4. One logged expense in the stretch means no choice: everything counts.
  5. Weekly / monthly: the choice covers only periods lying entirely inside the absence. A period the app was opened in, and the running period, always count.
  6. The decision waits for a server-fresh expense list. The evening reminder is unchanged (`NOT-001`).
  7. Skipped stretches are saved in `profiles.allowance_pauses`.
- **Code Enforcement:** `src/lib/absence.ts`, `src/store/dailyBudget/absenceActions.ts`, `src/components/WelcomeBackGapModal.tsx`
- **Verified By:** `tests/simpleMoneyStore.test.ts`

#### `HEA-001`: Legacy Default ₹500 Self-Healing
- **Status:** `APPROVED` (Owner approved on 2026-10-17; amended on 2026-12-04: a ₹500 the user chose is never healed)
- **Canonical Definition:**
  To correct historical profiles impacted by a legacy migration default of ₹500, the hydration engine analyzes past confirmed savings logs: `true_budget = amount_saved + spent`. If historical records demonstrate a consistent non-500 budget (e.g. ₹200 or ₹250), the profile's `daily_budget` is automatically healed to the user's true intended allowance.
  **A ₹500 the user chose is never healed** (owner approved on 2026-12-04): a daily plan row of ₹500 that is not the first row of the plan history was made by the user. The healing also does not run when another daily plan row with a real amount governs today; that row is the daily budget.
- **Code Enforcement:** `src/store/dailyBudget/selfHealing.ts` (`selfHealDefaultBudget`), `src/store/dailyBudget/hydrate.ts` (`dailyPlan`, `userChose500`)
- **Verified By:** `tests/dailyBudgetHydrate.test.ts`, `tests/offlineMoneyRegressions.test.ts`

#### `HEA-002`: Multi-Cadence Daily Record Self-Healing
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  Calendar days governed by Weekly, Monthly, or Pure Mode plans must NEVER generate daily budget allowances or daily savings records. If historical bugs generated erroneous daily rows for weekly/monthly days, the self-healing engine automatically resets them to `status = 'unknown'`, `budget = 0`, and `saved = 0` with `forceOverwrite: true` to permanently prevent duplicate Gullak savings.
- **Code Enforcement:** `src/store/dailyBudget/selfHealing.ts` (`selfHealCorruptedRows`)
- **Verified By:** `tests/cadenceFixes.test.ts`

#### `BUD-008`: One Status Vocabulary (`'missed'`)
- **Status:** `APPROVED AS-IS` (Owner decision on 2026-10-17)
- **Canonical Definition:**
  1. **Unified Status Enum:** The single status string for an overspent / unsuccessful budget period across ALL layers (Database, Stores, UI, Insights, Calendar) is `'saved' | 'missed' | 'even' | 'unknown'`. There is no `'exceeded'` status and no translation layer.
  2. **In-Progress Marker:** `'active'` marks only today's still-running daily record. It is never saved to the database and never appears in history.
  3. **Old Cache:** A day cached on a device by an older version as `'exceeded'` is read as `'missed'`.
  4. **Not a Status:** The notification alert kind `exceeded` (limit-exceeded alert) is an alert type, not a budget status, and is unchanged.
- **Database Schema Guarantee:** `schema.sql` CHECK constraint: `CHECK (status IN ('saved', 'missed', 'even', 'unknown'))`.
- **Code Enforcement:** `src/lib/budgetCalculations.ts` (`calculateCycleFinancials`), `src/store/dailyBudget/legacyStatus.ts`
- **Verified By:** `tests/canonicalStatusAndGuard.test.ts`, `tests/budgetCalculations.test.ts`

---

### Domain 6: INS — Insights Analytics & Intelligence Engine (Tier 6)

#### `INS-001`: Safe Daily Spending Pace (Weekly & Monthly Breathing Strip)
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17; budget-only pace and over-budget text approved 2026-12-03; week / month with a budget switch and the open budget, point 6, approved 2026-12-04)
- **Canonical Definition:**
  The breathing strip across Weekly and Monthly Insights dynamically computes the safe spending cushion per remaining day:
  1. **Weekly Safe Daily Pace:** `Math.round(remainingWeeklyBudget / Math.max(1, remainingDaysThroughSunday))`, where `remainingDaysThroughSunday = 7 - elapsedDays + 1` explicitly includes the current active day (e.g. 7 days on Monday through Sunday).
  2. **Monthly Safe Daily Pace:** `Math.round(remainingMonthlyBudget / Math.max(1, remainingDaysInMonth))`, where `remainingDaysInMonth = totalDaysInMonth - elapsedDays + 1` explicitly includes the current active day.
  3. **Display:** Both `WeeklyBreathingStrip` and `MonthlyBreathingStrip` show the days left with the note *"₹X/day is safe"* under it.
     - **Budget alone (owner decision 2026-12-03):** `remainingWeeklyBudget` / `remainingMonthlyBudget` is budget minus spending. Income of the period never raises the pace.
     - **No "safe" pace once the budget is gone (owner decision 2026-12-03):** spending above the budget but within budget + income shows *"Over budget, within income"* (also on a finished period) and the summary line *"₹X over budget, but within this week's / month's income."*. Spending above budget + income shows *"Over budget, spend with care"* (finished period: *"Over budget"*). Budget used to the last rupee shows *"Budget used up"*.
  4. **Finished Periods (owner decision 2026-11-21):** The safe pace is shown only for the current week / month. A finished week or month has nothing left to pace, so its left tile shows **Daily Burn** instead: `Math.round(periodSpent / daysInPeriod)` (7 for a week, the month's day count for a month), the same number Pure Mode shows, with the note "Within budget", "Over budget, within income" or "Over budget".
  5. **Budget changed inside the week / month (owner decision 2026-12-04):** amount left, over amount and pace are those of the running budget alone, over its own days (`INS-004` point 6): `Math.round(left / days from today to the last day of that budget in the shown week / month)`. Income of the period is not added to it, so the "within income" text is not used.
  6. **Only the budget open now (owner decision 2026-12-04):** when the running budget is shorter than the tab, the top card, its fill, the tile note and the summary line count only the budget that is open now. What its older days or weeks left is in Gullak already, so it is never "left" or "safe" again.
     - **Daily budget (Weekly and Monthly tab):** today's budget and today's spending. "₹60 left of ₹100 today", "₹60 is safe today", "Over budget today", "Budget used up today".
     - **Weekly budget on the Monthly tab:** this week's budget, the same amount as Home. "₹400 left of ₹700 this week"; pace = `Math.round(left / days from today to Sunday)`.
     - Income is not added to it (a budget as long as the tab keeps points 3 and 5). A finished week / month is judged as a whole. A monthly budget on the Weekly tab keeps the week's part (`BUD-009`). The estimate keeps the whole period (`INS-007`).
- **Code Enforcement:** `src/lib/weeklyInsightsUtils.ts`, `src/lib/monthlyInsightsUtils.ts`, `src/lib/insightsCommon.ts` (`budgetPaceNote`, `overWithinIncomeText`), `src/money/openBudget.ts` (`openBudgetOfView`), `src/screens/insights/useInsightsData.ts` (`safeDailyPace`, `monthlySafeDailyPace`, `overWithinIncome`), `src/components/WeeklyBreathingStrip.tsx`, `src/components/MonthlyBreathingStrip.tsx` (`showSafePace`)
- **Verified By:** `tests/breathingStrips.test.ts` ("Finished periods never show a safe daily pace", "INS-001: over the budget but within income never shows a safe pace"), `tests/useInsightsData.test.ts` ("INS-001: the safe pace is the budget alone, income never raises it"), `tests/insightsOwnBudget.test.ts` (#6), `tests/budgetSwitchInsights.test.ts`, `tests/insightsTruth.test.ts`

#### `INS-002`: Auto-Saved to Gullak Metrics & Multi-Cadence Savings Cards (Weekly & Monthly Insights)
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17; Multi-Cadence & Option 2 refined 2026-10-19; tile name "Added to Gullak" approved 2026-12-03; points 3 and 4 on past periods, the week's part and the share's own tile approved 2026-12-04)
- **Canonical Definition:**
  Both Weekly and Monthly Insights calculate and present exact savings performance across all cadences:
  1. **Multi-Cadence Auto-Saved Sum:**
     - **Daily Cadence:** Aggregates `amount_saved` across all finalized daily records where `status === 'saved'` in the interval.
     - **Weekly Cadence:** Aggregates `amountSaved` from finalized weekly `budget_periods` (`status === 'saved'`) falling within the interval. For cross-month weekly periods spanning month boundaries, attribution is evaluated by `activeEnd` strictly matching cash accounting rollovers.
     - **Monthly Cadence:** Aggregates `amountSaved` from finalized monthly `budget_periods` (`status === 'saved'`). On the Weekly tab it counts in the week it ended, with its amount and the badge `1 Saved Month`, never as saved days of that week (owner decision 2026-12-04).
     - **One date everywhere (owner decision 2026-11-28):** a finished weekly or monthly budget's savings belong to the
       day that budget ended (`activeEnd`, also when it ended early). Weekly, Monthly and Yearly Insights (including
       "best savings month") and the Home card details all use this one date (`periodSavedDateKey`).
     - **Mid-Interval Cadence Switches:** Slices are additive (`autoSaved = dailySaved + periodSaved`) ensuring zero data loss and exact reconciliation.
  2. **Manual Deposits:** Sums all manual Gullak deposits made within the interval.
     - **Tile name (owner decision 2026-12-03):** the tile shows auto-saved + manual deposits, so it is called **"Added to Gullak"**, never "Auto-saved to Gullak".
  3. **Cadence-Aware Saved Counts & Dynamic Badges** (badges show the Gullak piggy-bank icon `PiggyBankCoinIcon` before the text, never an emoji; owner decision 2026-11-20):
     - Daily: Tallies `savedDaysCount` with badge `X Saved Days`.
     - Weekly (on Weekly tab or Monthly tab with weekly periods): Tallies `savedWeeksCount` with badge `X Saved Weeks`.
     - Monthly: Tallies `savedMonthsCount` with badge `1 Saved Month`.
     - **The period's own budget (owner decision 2026-12-04):** the kind of budget is the one of the period's last day (today for the running period), never today's budget for an old period. When nothing was saved under that kind but days were saved under another one, the badge shows the saved days.
  4. **Option 2 (Month Budget Share % on Weekly Tab for Monthly Users):**
     - When the shown week's last day (today for the current week) had a monthly budget, a full-width tile `Month budget share` with a ring stands under the first row (owner decision 2026-12-04: it no longer takes the place of the Gullak tile, which stays "Added to Gullak" for every kind of budget), displaying the week's spending percentage of the total monthly budget (`percentage%`; the monthly budget that ruled that day; a week under a daily or weekly budget has no share, owner decision 2026-12-04, which replaces the 2026-11-28 fallback to today's amount; after a switch only the days of the monthly budget count), a status pill with a coloured dot instead of an emoji (`On Track` with a mint dot if $\le 25\%$ and within the week's part, `High Burn` with a coral dot if $> 25\%$, `Critical Burn` if $> 50\%$), and dynamic subtext (`₹X of ₹Y budget`).
     - **Week's part (owner decision 2026-12-04; partial-month fair share 2026-12-06):** `On Track` and "Healthy pace" also need the week's spending to be within the week's own part of the monthly budget (`BUD-009`). Above it, up to 25%, the pill is `High Burn` and the summary line is the over-budget line (or "within income", `INS-001`). When a partial first or switched month makes the week's own fair share exceed 25% (e.g. 31% for 5 of 16 days), spending within that fair share stays `On Track`.
     - Accompanied by intelligent cadence-aware discipline takeaways.
- **Code Enforcement:** `src/lib/weeklyInsightsUtils.ts` (`computeWeeklyGullakSavings`, `computeWeeklyShareOfMonthlyBudget`, `computeSmartWeeklyTakeaway`), `src/money/gullakSaved.ts`, `src/lib/charts/gullakMilestones.ts`, `src/lib/heroDetails.ts`, `src/lib/monthlyInsightsUtils.ts` (`computeMonthlyGullakSavings`, `computeSmartMonthlyTakeaway`), `src/components/BreathingStripShell.tsx` (`secondTile`), `src/components/WeeklyBreathingStrip.tsx`, `src/components/MonthlyBreathingStrip.tsx`, `src/screens/insights/useInsightsData.ts`, `src/screens/InsightsScreen.tsx`
- **Verified By:** `tests/multiCadenceInsightsSavings.test.ts`, `tests/weeklyInsightsData.test.ts`, `tests/monthlyInsightsData.test.ts`, `tests/insightsChartHistory.test.ts`, `tests/gullakSavedDate.test.ts`, `tests/insightsTruth.test.ts`, `tests/insightsOwnBudget.test.ts`, `tests/breathingStrips.test.ts`

#### `INS-003`: Fair Day-Matched Comparisons (MTD & YTD)
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  When comparing current period spending against the previous period (e.g. Month-to-Date or Year-to-Date), the calculation strictly compares against the **identical elapsed day range** of the previous period (e.g. Oct 1–17 compared against Sep 1–17, not full 30 days of Sep). This prevents deceptive negative pacing percentages for mid-period evaluation.
- **Code Enforcement:** `src/lib/monthlyInsightsUtils.ts`, `src/lib/yearlyInsightsUtils.ts`

#### `INS-004`: Mid-Period Registration Proration
- **Status:** `AMENDED` (Owner approved on 2026-10-17; points 4 and 6 on budget switches and point 7 approved 2026-12-04; Weekly/Monthly first-period full alignment approved 2026-12-06)
- **Canonical Definition:**
  For users who registered mid-week or mid-month on a **Daily** budget, effective budget pacing is prorated to active registered days (`Daily Budget * Active Registered Days`). For **Weekly** and **Monthly** budgets, even the first period of a mid-period registration receives the full set budget (`BPR-002` #4, `BUD-009` #6) so Insights matches Home and Gullak.
  **Only real Budget Mode days count (owner decision 2026-11-25):** each active day is priced from the plan history
  (`planChanges`) and the day's own record, never from today's rate:
  1. A Pure Mode day (plan off) is worth ₹0.
  2. A day without a budget (old paused days, or days the user chose not to count, `ROL-004`) is worth ₹0, with or without spending: its record has budget 0 / status `unknown`,
     or it falls inside the saved skip history (`profiles.allowance_pauses`; old auto-save pauses were recorded
     from 2026-11-25; earlier pauses were never saved and cannot be recovered). While the allowance is paused right
     now, today and the rest of the week / month are worth ₹0. Spending and income of paused / Pure Mode days still
     show in Insights in full; only the estimated budget leaves them out.
  3. A daily-plan day with a record uses the record's budget. A PAST daily-plan day without a record is worth ₹0
     (owner decision 2026-12-03): the app never counted it. It counts once the app saves its record (an expense on
     it, or the days-away popup, `ROL-004`). Today and later days have no record yet and use the plan's daily amount.
  4. A weekly / monthly-plan day uses that plan's per-day share (`BUD-009`, with its point 6 for a budget switched to inside the week / month).
  5. An account with no plan history uses the current plan for every day (Pure Mode now = ₹0).
  6. **One part per budget (owner decision 2026-12-04):** when the budget changed inside the shown week / month (any
     switch between Pure Mode, daily, weekly and monthly), Weekly and Monthly Insights split it into one part per budget.
     Each part has its own days, its own spending and its own budget. Spending of Pure Mode days or of an old budget
     never counts against another budget.
     - The top card shows the running budget alone. A running weekly budget on the Weekly tab, or monthly budget on the
       Monthly tab, has the same amount as Home. A running budget shorter than the tab
       shows only what is open now (`INS-001` point 6). A finished week / month with a switch
       has no one budget, so the top card has no fill and no budget line.
     - The card under it lists the parts, newest first. Its title names the newest switch in a few words ("Switched to weekly on Fri",
       "Budget turned off on 18 Dec"). A budget that has not started yet is not listed. "Left" is shown only for a running
       budget as long as the tab.
     - A weekly / monthly budget that lies inside the shown range counts in full, also when it ended early. One that
       reaches outside it counts by its days.
     - A weekly / monthly budget that came back after Pure Mode in the same period (`PUR-002`) is one part.
     - On the day before a switch, Home and Insights still use the budget that runs today.
     - Since `UX-005` (2026-12-04) a Home pill longer than the budget shows only what was spent. The two Home points below still set the money of that view in the details sheet.
     - Home, Weekly / Monthly pill, daily budget now and a weekly / monthly budget earlier in the same view: the earlier
       budget counts with what it paid. Its leftover is in Gullak or in the carried money, so nothing is counted twice and
       spending it paid never shows as over budget.
     - Home, Weekly / Monthly pill, daily budget now and Pure Mode days earlier in the same view: what income from
       before the view or Gullak paid on those days counts as money of the view ("Budget + other money"), so it never
       shows as over budget. Income of the view is already counted and is not added again.
     - **Home, Weekly / Monthly pill, weekly / monthly budget after a mid-period switch (owner decision 2026-12-06):** Home's Weekly / Monthly pill shows the whole week / month up to today (matching `UX-005` #8), never mixing activeStart spending with full-week income: the running pool counts in full, earlier ended budgets in the view count with what they paid (`fromBudget`, so their Gullak savings are not double-counted), and pre-period income used in the view + Pure Mode Gullak draws count as `"Budget + other money"`. Insights' top card and parts card continue to show the running budget alone and each part separately.
  7. **The mode of today never changes an old period (owner decision 2026-12-04):** a finished week, month or year is judged
     by the budget it had, also in Pure Mode: its verdict, its parts, the daily line of the weekly chart and the
     Consistency Score stay. A running week / month has a budget to spend only in Budget Mode; after a switch to Pure Mode its
     earlier budget is listed in the parts card.
- **Code Enforcement:** `src/lib/weeklyInsightsUtils.ts`, `src/lib/monthlyInsightsUtils.ts`, `src/money/budgetAllowance.ts` (`dayAllowanceFromHistory`, `allowanceFromHistory`), `src/lib/allowancePauses.ts`, `src/store/dailyBudget/allowancePauseSync.ts`, `src/store/dailyBudgetStore.ts` (pause recorder), `src/screens/insights/useInsightsData.ts`, `src/lib/yearlyInsightsUtils.ts`, `src/lib/charts/monthlyCharts.ts`, `src/money/budgetParts.ts`, `src/money/scopeMoney.ts` (`endedBudgetPaid`, `pureDaysPaidFromOutside`), `src/screens/insights/BudgetPartsCard.tsx`
- **Verified By:** `tests/insightsChartHistory.test.ts`, `tests/insightsAllowanceHistory.test.ts`, `tests/allowancePauses.test.ts`, `tests/allowancePauseStore.test.ts`, `tests/budgetSwitchInsights.test.ts`, `tests/insightsTruth.test.ts`, `tests/insightsOwnBudget.test.ts` (#7)

#### `INS-005`: Outflow Outliers, Category Shifts & Peak Patterns
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  1. **Major Single Outflow:** Monthly insights flags any individual transaction consuming $\ge 30\%$ of total monthly expenditure.
  2. **Weekday vs Weekend:** Weekly insights breaks down Mon–Fri vs Sat–Sun outflow percentages and identifies the Peak Spending Day.
  3. **Capital Outliers:** Yearly insights detects major annual anomalies ($\ge ₹500$ and $\ge 5\%$ of annual spend).
  4. **Category Trajectory:** Highlights the primary driver category with the largest percentage spend increase over the previous period.
- **Code Enforcement:** `src/lib/monthlyInsightsUtils.ts`, `src/lib/weeklyInsightsUtils.ts`, `src/lib/yearlyInsightsUtils.ts`

#### `INS-006`: Annual Macro Cashflow & Discipline Score
- **Status:** `AMENDED` (Owner approved on 2026-10-17; money in when it was given and the score in Pure Mode approved 2026-12-04)
- **Canonical Definition:**
  0. **Total Inflow (money in):** budget money + counted income + external Gullak deposits (owner decision 2026-11-25).
     **A budget counts when it was given (owner decision 2026-12-04):**
     - Daily: every day its own budget. Weekly / monthly: the whole amount on the day the budget starts, also when it ends
       early (its rest is in Gullak, still the user's money). A monthly ₹3,100 from 4 December is ₹3,100 in on 4 December.
     - A week across two months is shared by its days, so each month has its own part: the second part counts on the 1st.
     - Money carried from an older budget was counted with that one and is never counted again (`CAR-001`).
     - Pure Mode / skipped days add ₹0; past budgets still count after a switch to Pure Mode (real-money rule). Nothing
       before sign-up or after today.
     - Over all time it adds up to the account's all-time budget (`BAL-001`). Only a running week that crosses into a later
       month is behind, by the days of that month.
  1. **Savings Rate:** `(Net Savings / Total Inflow) * 100` (percentage of real incoming funds retained).
  2. **Daily Burn Velocity:** `Total Annual Outflow / Active Registered Days in Year` (real average daily expenditure rate).
  3. **Consistency Score:** Ratio of completed calendar months concluded within budget. Each month is judged only on
     its days that had a budget (`INS-004`): their budget against the counted spending of those same days. A month with
     no budget day is left out of the score. A month with a budget switch is kept when none of its budgets was over, like its
     Monthly tab (`INS-004` point 6). The card is shown whenever a finished month had a budget, also in Pure Mode (owner decision
     2026-12-04, it replaces "only in Budget Mode" of 2026-11-28).
  4. **Same pricing in every chart:** the yearly Inflow tile, the 12-month bars, the monthly cash-flow chart and best / worst
     month count budget money by point 0. The Consistency Score prices budget days by `INS-004`. All of them read the plan
     history, never today's setting.
     Income, spending and outside Gullak deposits dated before sign-up count in the charts, like in the top card; only
     the budget starts on the sign-up day (monthly cash-flow chart: owner decision 2026-12-04).
  5. **Rounding (owner decision 2026-11-28):** a chart total rounds the budget money once, so it matches the Inflow
     tile. Each bar keeps its own rounding, so adding the bars by hand can differ by a rupee. The Consistency Score
     rounds a month's spending to paise before comparing it, so spending exactly the budget keeps the month.
- **Code Enforcement:** `src/lib/yearlyInsightsUtils.ts`, `src/lib/charts/monthlyCharts.ts`, `src/money/budgetGiven.ts` (`budgetGivenBetween`), `src/money/budgetAllowance.ts` (`dayAllowanceFromHistory`)
- **Verified By:** `tests/moneyInvariantRandom.test.ts` (money in = all-time budget), `tests/insightsOwnBudget.test.ts`, `tests/yearlyInsightsData.test.ts`, `tests/yearlyInsightsInflowDeposits.test.ts`, `tests/insightsAllowanceHistory.test.ts`, `tests/insightsChartHistory.test.ts`, `tests/insightsTruth.test.ts`

#### `INS-007`: Spending Projection (Weekly & Monthly)
- **Status:** `APPROVED` (Owner approved on 2026-11-25)
- **Canonical Definition:**
  Shown only for the current week (from its 3rd day) or month (from its 4th day), never for a finished period.
  `projected = spentSoFar + avg × daysLeft`, where `avg = (spentSoFar − majorOutflows) / daysElapsed` and a major outflow is a single counted expense ≥ 30% of `spentSoFar` (`INS-005`), counted once and kept out of the average. Today counts as elapsed. The target is the whole period's budget pool in Budget Mode (`INS-004`; also with a budget shorter than the tab) and the previous full period's counted spending in Pure Mode. In a week / month with a budget switch there is no one budget for all its days, so the projection has no target (`INS-004` point 6). The card shows the amount over / under the target and, when over, the daily cut needed: `round((projected − target) / daysLeft)`.
- **Code Enforcement:** `src/lib/insights/forecast.ts` (`computeSpendingProjection`)
- **Verified By:** `tests/insightsForecast.test.ts`

#### `INS-008`: Runway
- **Status:** `APPROVED` (Owner approved on 2026-11-25)
- **Canonical Definition:**
  Monthly tab, current month only. `spendable = Total Account Remaining (BAL-001) − Gullak`. `dailyAvg` = counted spending of the last 30 finished days / 30. `runwayDays = floor(spendable / dailyAvg)`. Not shown when fewer than 30 days have passed since sign-up or when `dailyAvg` is 0. When `spendable ≤ 0` it says no spendable money is left. Gullak is always shown on its own line, never added to the runway.
- **Code Enforcement:** `src/lib/insights/forecast.ts` (`computeRunway`)
- **Verified By:** `tests/insightsForecast.test.ts`

#### `INS-009`: Gullak Milestone ETA
- **Status:** `APPROVED` (Owner approved on 2026-11-25)
- **Canonical Definition:**
  Budget Mode only (`GUL-002`), Monthly and Yearly tabs. `pace` = (Gullak money in − money drawn out for overspending) over the last 90 days / 90. The next milestone is the first `MILESTONES` amount above the current Gullak. `etaDays = ceil((milestone − gullak) / pace)`. When `pace ≤ 0` it says Gullak is not growing right now; when every milestone is passed it says so; an ETA more than 3 years away says "more than 3 years at this pace".
- **Code Enforcement:** `src/lib/insights/forecast.ts` (`computeGullakEta`)
- **Verified By:** `tests/insightsForecast.test.ts`

#### `INS-010`: Where Gullak Money Came From
- **Status:** `APPROVED` (Owner approved on 2026-11-25)
- **Canonical Definition:**
  Monthly and Yearly tabs, for a running period in Budget Mode and for a finished one that had a budget (`GUL-002`, owner decision 2026-12-04). For the period: **auto-saved** = finalized daily `saved` + finalized period `amountSaved` (`INS-002` attribution), **from income** = deposits with `source = 'income'`, **from outside** = deposits with `source = 'external'`. Shares are of their sum. A separate line shows **used to cover overspending** = the Gullak drawdown of the period (`GUL-008`, money waterfall), never subtracted from the shares. Hidden when all four are 0.
- **Code Enforcement:** `src/lib/insights/moneyFlows.ts` (`computeGullakSources`)
- **Verified By:** `tests/insightsMoneyFlows.test.ts`

#### `INS-011`: Best and Worst Month
- **Status:** `APPROVED` (Owner approved on 2026-11-25)
- **Canonical Definition:**
  Yearly tab, finished months only (the current month never counts), at least 2 of them. For each month `moneyLeft = inflow − counted spending`, where inflow = the `INS-006` money in of that month (budget given + counted income + external Gullak deposits). Best = highest `moneyLeft`, worst = lowest; a tie goes to the later month. The reason line names the month's top category and its ratio to that category's monthly average over the year's finished months, only when the ratio ≥ 1.5.
  **Best streak of the year (owner decision 2026-12-04):** the Yearly highlight counts saved budgets in a row of one kind, by the Savings streak rules: days, weeks or months ("3 weeks"). It shows the kind of budget of the year's last day (today in the running year), or another kind when that one has no streak yet.
- **Code Enforcement:** `src/lib/insights/moneyFlows.ts` (`computeBestWorstMonth`), `src/lib/charts/gullakMilestones.ts` (`bestStreakInYear`, `bestStreakUnit`)
- **Verified By:** `tests/insightsMoneyFlows.test.ts`, `tests/insightsOwnBudget.test.ts`

#### `INS-012`: Custom Date Range Insights
- **Status:** `APPROVED` (Owner approved on 2026-11-30; points 5, 6 and 8 on the mode amended 2026-12-04)
- **Canonical Definition:**
  1. **Range:** a start day and an end day, both included. The end is never after today. The start is never before the **history start** (sign-up day or the first entry's day, whichever is earlier). A preset (last 7 / 30 / 90 days, this calendar year) ends today and is cut at the history start. One day is a valid range.
  2. **Totals:** counted spending, categories (no category = "Uncategorised"; owner decision 2026-12-03, it was "Others", the name of a real category) and counted income of the range, from the money ledger (`MNY-001`, `SPL-003`).
  3. **Daily average:** `total spending / days of the range`, shown rounded to a rupee. Today counts as a day. Days before the history start are never in a range.
  4. **Comparison:** the same number of days immediately before the start. Hidden when those days begin before the history start. The percent is hidden when nothing was spent in them.
  5. **Estimated budget (a range that had one, in every mode):** the range's days priced by `INS-004` / `BUD-009`, shown as information. There is **no** over / under budget verdict, warning or progress bar: a weekly or monthly budget can be spent on any of its days. Leftover from outside the range is not added.
  6. **Gullak (Budget Mode, or a range that had a budget, `GUL-002`):** `INS-010` for the range. A weekly or monthly budget's savings count only when the day it ended (`INS-002`) is inside the range, and then in full.
  7. **Other cards:** highest spending day (more than one day in the range; a tie goes to the later day), largest single purchase (the share pill follows the weekly threshold), no-spend days (only when something was spent; finished days only), time of day, small spends and top places with their usual minimums. Shared expenses show only what happened inside the range (paid for others, came back, refunds); "still owed" is an all-time number and is not shown.
  8. **Mode (owner decision 2026-12-04):** the mode of today never changes the range: budget and Gullak follow the days of the range (`INS-004` point 7). Everything else is the same in Pure Mode and Budget Mode.
  9. **Offline:** only data already on the phone is used (`OFL-001`). Before it is loaded the page shows loading, never ₹0.
- **Code Enforcement:** `src/lib/insights/dateRange.ts`, `src/screens/DateRangeScreen.tsx`, `src/screens/insights/InsightsExtraSections.tsx` (range shared-expenses card)
- **Verified By:** `tests/insightsDateRange.test.ts` (#1-#4), `tests/dateRangeScreen.test.ts` (the page: #1-#9). Its helpers are also tested under their own rules (`INS-002`, `INS-004`, `INS-010`).

#### `INS-013`: Category Months
- **Status:** `APPROVED` (Owner approved on 2026-12-03)
- **Canonical Definition:**
  1. **Months:** Category Detail shows the category's counted spending (`MNY-001`, `SPL-003`) in each of up to 6 calendar months, ending with the month of the last day the page opened with, never after today. Months before the **history start** (`INS-012`) are left out. With fewer than 2 months, or no spending in any of them, there is no chart.
  2. **Average month:** total of the **finished** months divided by their number. A finished month with no spending counts as ₹0. The running month is drawn but is never in the average. With fewer than 2 finished months there is no average.
  3. **Display only:** tapping a month shows that month's entries. It changes no money number.
- **Code Enforcement:** `src/lib/insights/categoryMonths.ts`, `src/screens/CategoryDetailScreen.tsx`
- **Verified By:** `tests/categoryMonths.test.ts`

#### `INS-014`: Category Against Its Own Average ("Higher / Lower than usual")
- **Status:** `APPROVED` (Owner approved on 2026-12-04)
- **Canonical Definition:**
  1. **Where:** Weekly and Monthly tabs, in both modes. Never on the Yearly tab or the Custom Date Range page.
  2. **Average:** the category's counted spending (`MNY-001`, `SPL-003`) in the 4 weeks (Weekly) or 3 months (Monthly) just before the shown one, divided by the number of those periods that count. A period that ended before the **history start** (`INS-012`) does not count. The period that holds the history start counts as a full one. A counted period without spending in the category is ₹0.
  3. **When it shows:** the shown period is at least 1.5 times the average ("Higher than usual") or at most half of it ("Lower than usual"), the bigger of the two amounts is at least ₹500, and the category had spending in at least 2 of the counted periods. Uncategorised spending is never compared.
  4. **Running period:** only "Higher than usual" shows. The days that have not come yet would look like a drop.
  5. **Order:** the strongest change first, at most 3 categories. The tile names the real number of periods in the average (for example "2-month average").
  6. **Display only:** it changes no money number.
- **Code Enforcement:** `src/lib/insights/habits.ts` (`computeCategoryVsAverage`), `src/screens/insights/useInsightsExtras.ts`, `src/screens/insights/InsightsExtraSections.tsx`
- **Verified By:** `tests/insightsHabits.test.ts`, `tests/insightsTruth.test.ts`

---

### Domain 7: NOT & SEC — Notifications & Digital Vault Spending Guard

#### `SEC-001`: Digital Vault Spending Guard (Budget Mode Solvency Protection)
- **Status:** `APPROVED AS-IS` (Owner amended on 2026-10-17, enhanced on 2026-10-19)
- **Canonical Definition:**
  0. **One check (changed 2026-11-28):** adding or editing an expense may not leave spending uncovered ("Add income & log expense"); deleting or reducing income, money back or a deposit that would leave spending uncovered says "Add income first". A bank-message expense bigger than the account waits in Review.
  1. **Budget Mode Solvency Guard:** In Budget Mode, a user cannot spend money they do not possess. If total account liquidity $\le 0$, new expense creation is blocked and `VaultSpendingGuardModal` is displayed (*"Account balance exhausted. Please add money first."*, `VAULT_GUARD_MESSAGE`).
  2. **In-Sheet Add Money & Save (Zero-Abandonment Resilience):** Instead of a hard dead-end requiring the user to leave and re-enter typed expense data, `VaultSpendingGuardModal` provides an inline flow to add money to the vault and immediately complete saving the pending expense. The expense cannot be saved without adding funds (`addedAmount >= expenseAmount`), but the user never loses form state.
  3. **Pure Mode Exemption:** Pure Mode never blocks spending and allows the user to spend into negative balance (`canAddExpense: true`, no guard sheet, AutoLog `isExceedingVaultLiquidity` returns `false`).
  4. **Overspending Allowance in Budget Mode:** Spending beyond the active daily/weekly allowance is permitted as long as total account liquidity (allowances, income, or Gullak reserve) remains positive.
  5. **Backdated Ungoverned Shortfall Guarding:** When logging a backdated expense on an ungoverned day that exceeds total available vault/Gullak liquidity, the system proactively blocks save and launches `VaultSpendingGuardModal` pre-filled with the exact shortfall amount required (`Math.max(0, expenseAmount - totalVaultLiquidity)`) and dynamic contextual copy (*'Available: ₹X • Need: ₹Y'*).
- **Code Enforcement:** `src/lib/vaultSpendingGuard.ts`, `src/components/VaultSpendingGuardModal.tsx`, `src/hooks/useExpenseForm.ts`, `src/features/autoLog/ledger.ts`
- **Verified By:** `tests/vaultSpendingGuard.test.ts`, `tests/canonicalStatusAndGuard.test.ts`, `tests/pureModeRules.test.ts`, `tests/vaultSpendingGuardAndBudgetEdit.test.ts`, `tests/simpleMoneyStore.test.ts`

#### `NOT-001`: Multi-Tier Notification Architecture & Fatigue Protection
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  1. **Rollover Savings Alert:** Sent once per day during morning boot, ONLY if the user actually saved money yesterday (`saved > 0`). If yesterday resulted in an overspend or zero savings, no nag alert is dispatched.
  2. **Critical Alerts (Uncapped by Rollover Frequency):** Critical operational notifications are permitted when triggered:
     - Real-time Budget Exceeded alert (dispatched once per day upon exceeding daily allowance).
     - Cadence Carry Funding notification (drawdown alert informing user that today's budget is funded from carry).
     - Cadence Carry Gap prompt (alert informing user of remaining partial carry and required top-up).
  2a. **Recap savings (owner decision 2026-11-28):** the weekly and monthly recaps count only finished days (and
     finished budgets) as "added to your Gullak". Today's leftover is not in Gullak before midnight.
  3. **Exceeded Alert Funding:** the "income paid X, Gullak paid Y" part of the Budget Exceeded alert (daily, weekly, monthly) is read from the money waterfall for the days of that day/period (`MNY-001`). It is never guessed from the income balance left now.
  4. **Funding-Ended Notice + Cutoff:** While an allocation carry funds the budget, one short funding message is sent per funded day/week/month. On the first unfunded day/week/month ONE "carried money has run out, add the money yourself" notice is sent (`carry_end_<date>`); then carry notifications permanently stop.
- **Code Enforcement:** `src/lib/budgetCalculations.ts`, `src/lib/budgetAlerts.ts`, `src/store/dailyBudget/rollover.ts`, `src/lib/notificationSync.ts` (recap savings)
- **Verified By:** `tests/notificationSync.test.ts` (recap savings)

---

### Domain 8: AUT — Automatic Logging Architecture & Financial Privacy

> **Reference Note:** Auto Logging is an extensive on-device subsystem governed by its own authoritative specification document: [`docs/AUTO_LOGGING.md`](AUTO_LOGGING.md). All granular native Kotlin implementations, regex parsing grammars, review inbox states, and deep event queue lifecycles are maintained there. Below is the canonical high-level architecture and financial privacy contract.

#### `AUT-001`: Data Sources & Signal Hygiene
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  1. **Dual Bank Sources:** AutoLog ingests financial transactions exclusively from:
     - **Bank Transaction SMS:** Native Android `SmsReceiver`. A first privacy gate (`FinancialFilter.kt`) runs natively BEFORE anything reaches JS: messages from personal phone-number senders, OTP messages and messages with no money mention or transaction wording are dropped and never stored.
     - **Bank Transaction Emails:** Notifications of supported email apps (Gmail, Outlook, Samsung Email, Yahoo Mail, Proton Mail, Spark, Zoho Mail), only when the user turned email detection on. Login / OTP / security emails are dropped.
  2. **Payment App Notification Drop:** Notifications from payment apps (Google Pay, PhonePe, Paytm, etc.) are never read; the native listener only handles the supported email apps. Only definitive settlement signals from actual banking institutions are processed to eliminate double-logging and notification chatter.
  3. **Email Sender Trust (owner approved 2026-11-22):** an email notification shows only the sender's display name, which anyone can choose. Only an email whose name is a known bank may log a transaction by itself. An email from a payment provider (Paytm, PhonePe, CRED, …) or an unknown sender is never logged by itself: it goes to review ("Check this email"). It still confirms or adds detail to a transaction another source already logged.
- **Reference:** [`docs/AUTO_LOGGING.md#data-sources`](AUTO_LOGGING.md), `engine.processEmail`
- **Verified By:** `tests/autoLogEmail.test.ts`

#### `AUT-002`: Three Operational Modes (Discovery, Recovery, Live)
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  1. **Discovery Mode:** Runs on initial onboarding to scan SMS history, detect bank accounts, and establish the user's starting financial profile.
  2. **Recovery Mode:** Runs on app launch or network reconnection to backfill any transactions missed while the device was offline, low on battery, or the headless task was suspended by Android OS.
  3. **Live Mode:** Real-time event queue listening for incoming bank SMS and transactional emails.
- **Reference:** [`docs/AUTO_LOGGING.md#operational-modes`](AUTO_LOGGING.md)

#### `AUT-003`: Duplicate Elimination & Matching Engine
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  AutoLog never creates double-spending against something already logged:
  1. **Same Reference:** the same bank reference / UTR and direction is the same payment, however late the second signal arrives (up to 30 days).
  2. **Identity Score (no reference):** two signals from DIFFERENT sources are the same payment only when amount and direction match, the accounts and merchants do not contradict, and enough independent details agree (same account, same merchant, same day, within 30 minutes). Amount + direction + time alone is never enough: it stays "weak" and goes to review instead of merging silently.
  3. **Same-Source Protection:** two events from the same source are never fuzzy-merged (two real ₹20 payments stay two).
  4. **Own-Account Transfers:** a debit and a credit of the same amount between the user's tracked accounts within minutes are offered as a possible transfer (`TXN-003`); nothing is deleted unless the user says yes.
  5. **Manual Priority:** if the user already entered the same transaction by hand, the detection is sent to the user as a possible duplicate; it never silently adds a second row.
- **Reference:** [`docs/AUTO_LOGGING.md#matching-engine`](AUTO_LOGGING.md), `src/features/autoLog/matching.ts`
- **Verified By:** `tests/part2Consistency.test.ts`, `tests/autoLogFlows.test.ts`

#### `AUT-004`: Financial Privacy & SQLCipher On-Device Storage
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  1. **Zero-Knowledge Cloud Architecture:** Raw SMS messages, raw email bodies, and unparsed text are NEVER uploaded to Supabase or any remote server.
  2. **Local SQLCipher Database:** All raw drafts, parser logs, and detected accounts reside strictly on-device in a local SQLite database encrypted with SQLCipher (`expo-sqlite`).
  3. **Hardware Keystore:** The database encryption key is randomly generated on first boot and secured in Android Keystore via `expo-secure-store`.
  4. **User Review Sovereignty:** Only after an expense is parsed and accepted (or auto-approved under strict high-confidence rules) does the clean, finalized transaction record sync to Supabase.
- **Reference:** [`docs/AUTO_LOGGING.md#privacy-and-security`](AUTO_LOGGING.md)

#### `AUT-005`: Account Identity — Only the Account's Own Bank Creates an Account
- **Status:** `APPROVED` (Owner approved on 2026-11-21)
- **Canonical Definition:**
  In India only the bank that holds an account sends its debit / credit alerts. UPI apps and UPI handles (`@ybl`, `@oksbi`) never do. Mutual funds, insurers, brokers and billers also quote "your A/c XX1234", often under a header with a bank's name in it (`SBIMFS` = SBI Mutual Fund). So:
  1. **Bank:** a message from the account's own bank (every header of that bank counts as the same bank, e.g. slice `SLCBNK` + `SLICEIT`) may create or update the account `bank:last4`.
  2. **Not a bank:** a message from a company that is not a bank (fund, insurer, broker, lender, registrar) never creates an account, never creates a transaction and never creates a review. It is kept only as evidence under the account with the same last 4 digits. The bank's own alert logs the money, so the same debit is never counted twice.
  3. **Unknown sender:** a header Arthik does not know may create the account only when it already owns it, the message shows the account balance / card limit (only the account's own bank knows it), or no other account has those last 4 digits (a small bank Arthik does not know yet). Otherwise it is evidence (point 2).
  4. **Cleanup of older data:** accounts saved under an old code of a known bank are merged into the bank's account (tracked if the user tracked either). Accounts that only non-bank senders ever named are removed, even when tracked (they could only double count). Accounts from an unknown header that share their digits with a known bank's account, never showed a balance and are not tracked are removed. Their messages move to the account with the same digits when there is exactly one. Transactions already logged are never touched.
  5. **"Not my account":** the user can hide any account. A hidden account is never listed, never logged and never re-added by new messages; it can be shown again (still untracked until the user turns it on). Hiding stops tracking.
  6. New accounts still start untracked; nothing here ever turns tracking ON by itself (a merge keeps the user's own choice).
- **Reference:** [`docs/AUTO_LOGGING.md`](AUTO_LOGGING.md) §5a, `src/features/autoLog/senders.ts`, `src/features/autoLog/accounts.ts`
- **Verified By:** `tests/autoLogAccountIdentity.test.ts`

#### `AUT-006`: Bank Message Without an Account Number
- **Status:** `APPROVED` (Owner approved on 2026-11-21)
- **Canonical Definition:**
  Some bank alerts name no account (UPI Lite, short alerts). Such a message from the bank itself belongs to the user's only visible account of the same kind (bank account or card) at that bank, and only if that account is tracked. If the bank has two or more visible accounts of that kind (tracked or not), the kind differs (a card spend is never put on a bank account), the account is not tracked, or the sender is not a bank, nothing is guessed: the message goes to review ("Which account?"). Hidden accounts ("Not my account") do not count.
- **Reference:** `src/features/autoLog/accounts.ts` (`soleBankAccount`), `engine.processSms`
- **Verified By:** `tests/autoLogImprovements.test.ts`

#### `AUT-007`: Automatic Category and Undo
- **Status:** `APPROVED` (Owner approved on 2026-11-21)
- **Canonical Definition:**
  1. **Category:** an automatically logged transaction gets, in order, the category the user remembered for that merchant, else the category the user gave that merchant in their own saved transactions (at least 2 entries of the same type with that merchant as the note, one category on at least 60% of them), else none (the user is asked). Merchant names are compared after removing company words, payment gateways and web parts ("Zomato Private Limited", "zomato.payu" and "Zomato" are one merchant). Amount, type, date and account never change because of this.
  2. **Undo:** every "logged" notification has an Undo button. Undo removes that one transaction and keeps the message as ignored, so it is never logged again. A transaction still waiting to be written is simply never written. If it cannot be removed (offline with the app closed), nothing changes and the user is told to remove it in the app.
  3. **App Lock (owner approved 2026-11-22):** while Arthik is locked (App Lock on and not unlocked, or the app closed with App Lock on), Undo and the category buttons change nothing; the user is told to open Arthik and do it there.
- **Reference:** `src/features/autoLog/merchants.ts`, `ledger.historyCategoryFor`, `notificationActions.applyUndoTap`, `notificationActions.handleNotificationAction`, `appLockStore.isAppLockedNow`
- **Verified By:** `tests/autoLogHelpers.test.ts`, `tests/autoLogImprovements.test.ts`, `tests/autoLogNotifyButtons.test.ts`, `tests/autoLogNotificationActions.test.ts`, `tests/appLockStore.test.ts`

---

### Domain 9: CAT — Category Taxonomy, Deletion Integrity & Fallbacks

#### `CAT-001`: Default System Categories Seeding
- **Status:** `AMENDED` (Owner approved on 2026-10-17; income categories added by owner on 2026-10-22, `CAT-004`)
- **Canonical Definition:**
  1. Upon new user registration, the Supabase database trigger `handle_new_user()` automatically seeds 7 canonical default expense categories (`kind = 'expense'`) for the user profile:
     - Food & Drinks
     - Shopping
     - Transport
     - Bills & Utilities
     - Entertainment
     - Health
     - Others
  1a. It also seeds 5 default income categories (`kind = 'income'`): Salary, Freelance, Interest, Gift, Other Income. Users who signed up earlier get the same 5 once, from migration `20261022120000_income_categories.sql` (only if they have no income category yet).
  2. Seeded categories are immediately available offline and during first-time onboarding.
- **Code Enforcement:** `schema.sql`, `src/store/categoryStore.ts`

#### `CAT-002`: Category Deletion Protection (Application Level)
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  1. A category cannot be deleted if active transactions are associated with it (`categoryExpenseCounts > 0`).
  2. The application UI blocks deletion and prompts the user to reassign or delete the associated transactions first.
  3. (Owner approved 2026-12-03) The prompt may move all of them to another category of the same side (`CAT-004`) in one confirmed step and then delete the empty category. Only the category changes: amounts, dates and notes stay.
- **Code Enforcement:** `src/screens/ManageCategoriesScreen.tsx`, `src/store/categoryStore.ts`, `src/lib/moveCategory.ts`
- **Verified By:** `tests/moveCategory.test.ts`

#### `CAT-003`: Foreign Key Deletion Integrity (Database Level)
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  1. If a category is ever removed at the database layer (e.g. administrative cleanup), associated transaction rows are preserved.
  2. The foreign key constraint enforces `ON DELETE SET NULL`: the transaction's `category_id` is set to `NULL` while the amount, date, payment method, and description remain intact.
  3. Real money, total spent, and cashflow calculations are NEVER compromised or deleted by category changes.
- **Code Enforcement:** `schema.sql`

#### `CAT-004`: Expense and Income Categories
- **Status:** `APPROVED` (Owner approved on 2026-10-22)
- **Canonical Definition:**
  1. Every category has a `kind`: `'expense'` or `'income'` (database `CHECK`, default `'expense'`). A row with no `kind` (old cache, placeholders) is an expense category. A category never changes side.
  2. Expense pickers show only expense categories; income pickers show only income categories (Add / Edit screen, Automatic Logging review sheet).
  3. A normal income needs a category, just like an expense: the Add screen will not save income without one, and the review sheet has no "None" option, so a reviewed transaction is never sent back to review for a category.
  4. Money that came back (`SPL-003`) and self transfers (`TXN-003`) have no category and are never asked for one.
  5. Money added from the "not enough money" guard (`SEC-001`, "Added to balance") is saved under "Other Income" (or the first income category if that one was renamed or removed). The Pure Mode auto-balance income (`PUR-001`) keeps `category_id = null`.
  6. An old income that still points at an expense category (saved before income categories existed) keeps it until the user edits it; on edit, an income category must be picked.
  7. A category's `kind` never changes money: direction comes only from `type` (`TXN-001`). Spending insights and category charts count only spending, so income categories never appear there.
  8. Manage Categories is one screen with an Expense | Income toggle; deletion protection is unchanged (`CAT-002`).
- **Code Enforcement:** `schema.sql`, `supabase/migrations/20261022120000_income_categories.sql`, `src/store/categoryStore.ts` (`categoryKindOf`, `categoriesOfKind`, `FALLBACK_INCOME_CATEGORY_NAME`), `src/hooks/useExpenseForm.ts` (`kindCategories`, `incomeNeedsCategory`), `src/components/autolog/ReviewSheet.tsx`, `src/screens/ManageCategoriesScreen.tsx`, `src/screens/AddEditCategoryScreen.tsx`
- **Verified By:** `tests/incomeCategories.test.ts`, `tests/useExpenseForm.test.ts`, `tests/categoryStore.test.ts`

---

### Domain 10: UX — Payment Methods & Form Financial Guardrails

#### `UX-001`: Canonical Payment Methods
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  1. Every transaction must specify exactly one valid payment mode (stored in the `payment_mode` field):
     - `cash` (Physical currency)
     - `upi` (Digital UPI transfer / QR payment)
     - `card` (Debit or Credit card)
  2. Enforced at both the database schema level (`CHECK (payment_mode IN ('cash', 'upi', 'card'))`) and form input level.
- **Code Enforcement:** `schema.sql`, `src/screens/ExpenseFormScreen.tsx`

#### `UX-002`: Payment Method Filtering for Income
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  1. When creating an Income transaction (`type === 'income'`), the `card` payment option is suppressed in the UI.
  2. Income is received via bank transfer (`upi` / net banking) or physical cash (`cash`). Cards are purely outbound payment instruments in Arthik.
- **Code Enforcement:** `src/screens/ExpenseFormScreen.tsx`

#### `UX-003`: Strict Positive Non-Zero Amount Constraint
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  1. Every financial transaction entered into Arthik must represent real value: `amount > 0`.
  2. Zero (`₹0`) or negative amounts are rejected at keypad entry, form validation, and database schema constraint.
- **Code Enforcement:** `schema.sql`, `src/lib/amountKeypad.ts`, `src/screens/ExpenseFormScreen.tsx`

#### `UX-004`: Home Spent Ring Shows the Real Percentage
- **Status:** `APPROVED` (Owner approved on 2026-11-21; label wording updated 2026-12-03, same calculation)
- **Canonical Definition:**
  1. The Home card's spent ring (Budget Mode and Pure Mode) shows `spent ÷ money of the period`, rounded to a whole percent. The money of the period is: Budget Mode `totalAvailable` (budget + income + deposits of the selected pill; the card labels it "Budget", "Budget + income", "Money in" (All) or "Budget + other money" (`INS-004` point 6)). The ring of a "Spent" pill shows the top category instead (`UX-005`), Pure Mode the period's Inflow. Spending ₹460 of ₹250 shows **184%**, never a capped 100%.
  2. Above 100% the ring draws a second, darker lap over the first, from the top. It draws at most two laps (200% and above = both laps full); the text keeps the real percent up to 999% and shows `999%+` above that.
  3. When the period has no money at all (₹0), no real percent exists: any spending shows one full red lap with `100%`; no spending shows an empty ring with `0%`.
  4. Display only. It never changes any balance, budget, Gullak or status; it reads the same numbers the card already shows (`MNY-001`).
- **Code Enforcement:** `src/lib/heroRing.ts` (`heroRingProgress`), `src/components/DonutChart.tsx`, `src/components/BrandedHeroCard.tsx`
- **Tests:** `tests/heroRing.test.ts`

---

#### `UX-005`: Four Home Pills, One Rule
- **Status:** `APPROVED BY OWNER` (2026-12-04; unified all-in-one style for Weekly / Monthly own pill approved 2026-12-06)
- **Canonical Definition (Budget Mode):**
  1. Only the pill of the running budget and All say "Left". Home opens on the running budget's pill: on start, when that budget changes and each time the app is opened again (changed 2026-12-04: the dot under the pill was removed). Daily budget: Daily. Weekly: Weekly. Monthly: Monthly.
  2. Every other pill says "Spent" and shows what was spent. No budget is ever estimated for it. Its ring is the share of the biggest category in that spending ("38% Food", entries without one are "Other"; nothing spent: empty ring, "No spend").
  3. A pill shorter than the budget shows the guide ("Daily guide" / "Weekly guide", the safe pace — capped at the remaining budget when fewer than 7 days remain in the month) and "Left this week / month". When the budget is over it shows "Over this week / month" and the budget.
  4. A longer pill shows "Daily average" (spent ÷ days of the view up to today, from sign-up if later) and "Income added".
  5. All shows "Left in total" with "Spent" and "Money in" (`BAL-001`). The Gullak row is the same on every pill.
  6. Pure Mode is unchanged (Inflow / Outflow).
  7. Display only: no balance, budget or Gullak number changes.
  8. **Unified all-in-one formula on the running budget's own pill (owner decision 2026-12-06):** Daily, Weekly and Monthly own pills follow one rule (`Left = totalAvailable − spent` when money covers spending, showing `"Budget used up"` once the running budget is gone while income / other money still remains, and `"Over budget"` only when spending exceeds `totalAvailable`), including the whole week / month after a mid-period switch (`INS-004` point 6). The Gullak strip at the bottom still shows the running budget's own unspent savings (`"Unspent ₹X goes to Gullak on Sunday / at month end"`). In `HeroDetailsSheet`, any pre-period balance / Pure-mode Gullak draw used in the period appears under Money in as `"From earlier balance"`, `"From income"` Gullak deposits appear as `"Moved to Gullak"`, `Withdrawn from Gullak` is capped at `Saved to Gullak` only on `All` (outside `All`, draws from earlier Gullak stay visible), `All` preserves the active Weekly / Monthly remaining budget as `activeBudgetLeft`, `Monthly` on a Weekly cadence counts the month's share of the running week plus ended budgets paid, and shorter `Spent` pills never fall back to a stale daily budget amount (showing the active Monthly / Weekly `runningBudget` context in `HeroDetailsSheet` when `budgetGiven` is `0`).
- **Code Enforcement:** `src/lib/heroCardCopy.ts`, `src/components/BrandedHeroCard.tsx`, `src/screens/HomeScreen.tsx`, `src/money/scopeMoney.ts`
- **Verified By:** `tests/heroCardCopy.test.ts`, `tests/topCategoryShare.test.ts`

---

### Domain 11: PUR — Pure Mode Lifecycle & Rebalancing

#### `PUR-001`: Pure → Budget Mode Switch Deficit Auto-Balance
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-17)
- **Canonical Definition:**
  When turning Budget Mode ON (`isBudgetModeEnabled` becomes `true`):
  1. Compute account remaining `R = computeTotalAccountRemaining(st, expenses)`.
  2. If `R >= 0`, do nothing (no auto-income, no notification).
  3. If `R < 0`, calculate deficit $D = \text{round2}(-R)$ ($D > 0$).
  4. Automatically create ONE real income transaction with amount $D$, note `Balance added for Budget Mode`, category `null`, payment mode `'upi'`, class `'normal'`. (Note changed by the owner on 2026-12-03. Rows saved before with `Auto-balance (Pure Mode deficit)` keep that note and are treated exactly the same.)
  5. Backdate the transaction by scanning counted expenses in reverse chronological order summing Gullak drawn (`fromGullak`); set date to the earliest expense date where cumulative draw $\ge D$ (defaulting to today if not reached), so this income, which counts on its own date and before everything else of that day (`WAT-002` #5), absorbs the deficit.
  6. Post one inbox notification (`type: 'pure_deficit_balanced'`) with title *"Pure Mode deficit balanced"* and stable ID `pure_deficit_${dateStr}_${D}`.
  7. Invariant: Total Income never decreases. Repeat Pure Mode cycles only balance the new incremental deficit.
  8. Display Guardrail: The auto-balance income is excluded from `periodIncome` on Home budget summary chips, but fully counted in all-time total income, inflows, and the waterfall.
  9. **Switch That Matured While the App Was Closed (owner decision 2026-11-19):** the same check runs once for it. Because a stale saved expense list could invent a deficit, it waits until the expense list comes from the server, and it measures the deficit before the new day's allowance exists (exactly like the switch does when the app is open). It runs once per switch (a durable marker, never twice) and does nothing if the app is not in Budget Mode any more.
  10. **Told first, cannot be refused (changed 2026-11-28):** when the balance is below zero, the switch popup says the missing amount will be added to income. The user may cancel the switch, not the income. The date search in point 5 counts Gullak draws plus uncovered amounts.
- **Code Enforcement:** `src/store/dailyBudget/planActions.ts`, `src/store/dailyBudget/deficitCheck.ts`, `src/store/dailyBudget/hydrate.ts`, `src/store/dailyBudget/syncActions.ts` (`checkAndRollover`), `src/lib/homeCalculations.ts`, `src/lib/transactionUtils.ts` (`PURE_DEFICIT_NOTE`, `isPureDeficitNote`)
- **Verified By:** `tests/pureModeRules.test.ts`, `tests/homeCalculations.test.ts`, `tests/dailyBudgetHydrate.test.ts`

#### `PUR-002`: Switching to Pure Mode and Coming Back
- **Status:** `APPROVED BY OWNER` (changed 2026-11-28)
- **Canonical Definition:**
  1. At the switch midnight the running weekly / monthly leftover moves to Gullak (daily leftover does so every night). The switch popup says so. The old separate "Pure leftover" bucket is retired.
  2. Pure Mode never blocks. Spending is paid from income, then Gullak; what neither covers is a deficit paid by later income.
  3. Coming back to the same cadence in the same week / month gives no new full budget: the moved amount returns from Gullak **minus whatever Gullak paid in Pure Mode** (Gullak 2,000 + moved 3,000, Pure draws 600: budget 2,400, Gullak 2,000).
  4. Pure Mode Daily / Weekly / Monthly show only that period's income and spending. All shows all money left.
- **Code Enforcement:** `src/lib/periods/pools.ts`, `src/lib/moneyWaterfall.ts`, `src/components/BrandedHeroCard.tsx`
- **Verified By:** `tests/simpleMoneyRules.test.ts`, `tests/pureModeRules.test.ts`

#### `PUR-003`: Mode Switching Next-Day Scheduling & Same-Day Reversal Protection
- **Status:** `APPROVED AS-IS` (Owner approved on 2026-10-18)
- **Canonical Definition:**
  1. **Next-Day Activation**:
     - Switching between Pure Mode and Budget Mode (Pure Mode → Budget Mode or Budget Mode → Pure Mode) takes effect from the **Next Day at 12:00 AM (00:00:00)** (`effectiveFrom = tomorrow`).
     - **Exception (new / 0-expense accounts):** a NEW account turning Budget Mode on for the first time or any account with 0 expenses logged switches immediately (`BPR-002` #3, owner decision 2026-10-23). Existing accounts with spending history keep the tomorrow rule.
     - This protects today's active running budget, daily/period records, and midnight Gullak savings from mid-day disruption.
     - Confirmation notifications are queued (`scheduled_budget_mode_${tomorrow}` or `scheduled_pure_mode_${tomorrow}`).
  2. **Same-Day Reversal Protection**:
     - If a user switches modes (scheduled for tomorrow) and then on the same day toggles back to their currently active mode (e.g. Pure Mode → scheduled Budget Mode → toggles back to Pure Mode; or Budget Mode → scheduled Pure Mode → toggles back to Budget Mode):
     - The pending scheduled switch is immediately cancelled (`handleCancelPendingPlanChange`), removing the scheduled plan change.
     - The scheduled notification for tomorrow is removed from inbox (`removeNotification`).
     - The app seamlessly continues in its currently active mode without sending any contradictory next-day notifications or glitching.
  3. **Zero Proration & Full Liquidity Guard**:
     - Overspending past weekly/monthly budget allowance is permitted as long as total account liquidity (budget + income + Gullak) > 0 (`SEC-001`). Digital Vault Guard only blocks outflows when `totalVaultLiquidity <= 0` (`accountRemaining <= 0`).
  4. **When the Switch Matures (owner decision 2026-11-19)** — whether the app was open at midnight or opened the next morning:
     - There is no paused allowance (changed 2026-11-28): the old auto-save flag (`isAutoRenew`) always equals the mode.
     - The new mode is saved to the profile.
     - The first Budget Mode day gets its allowance at once: an unfinalized today record with budget 0 receives the daily amount when Budget Mode and a daily plan are on.
- **Code Enforcement:** `src/store/dailyBudget/planActions.ts`, `src/store/dailyBudget/hydrate.ts`, `src/store/dailyBudget/rollover.ts`, `src/store/dailyBudget/metrics.ts` (`healZeroTodayAllowance`), `src/store/dailyBudget/syncActions.ts` (`syncWithExpenses`, `checkAndRollover`), `src/lib/budgetModeUtils.ts` (`resolveAutoRenewForPlan`), `src/lib/budgetPeriods.ts`, `src/lib/vaultSpendingGuard.ts`, `src/screens/ProfileScreen.tsx`
- **Verified By:** `tests/budgetModesStore.test.ts`, `tests/cadenceFixes.test.ts`, `tests/vaultSpendingGuard.test.ts`, `tests/dailyBudgetHydrate.test.ts`, `tests/budgetModeUtils.test.ts`

### Domain 12: OFL — Offline-First Start-Up & Background Sync

#### `OFL-001`: The App Works Without Internet; the Server Is a Background Copy
- **Status:** `APPROVED AS CHANGED` (Owner decision 2026-11-19)
- **Canonical Definition:**
  1. **Open from the phone:** the splash screen ends as soon as the data saved on the phone is loaded (login session, saved profile, saved expenses and categories, budget state, app lock). It never waits for the connectivity check or for the server. The only exception is a phone with no saved expenses yet (first run): the splash may wait for the first download for at most 5 seconds.
  2. **Refresh in the background:** categories, expenses and budget are refreshed from the server after the app has opened. A slow or failing network never blocks or slows the app. One budget hydration runs per user at a time.
  3. **Nothing the user did is lost:** every change (expense, category, Gullak deposit, budget plan, budget settings, remembered transfer note) is saved on the phone first and sent later. Several changes made at the same moment never overwrite each other, and a change made while a sync request is in flight stays queued (only the items the server confirmed are removed).
  4. **Sync by itself:** when internet comes back (and when the app returns to the foreground) every queue is sent, in an order the server accepts (remembered transfer notes before the expenses that point to them). No user action is needed.
  5. **Unknown is not offline:** "connected, internet test not finished yet" is treated as online. Offline is only declared when the phone is not connected or the internet test failed.
  6. **Only what is needed is online:** the server keeps what the user needs again later (money rows, categories, budget history, profile settings). A queue entry is a pending action, never a copy of server data: sign-out keeps queues and removes only the saved copies of server data (the Log Out cleanup, `src/lib/signOutCleanup.ts`).
- **Code Enforcement:** `src/lib/startupLoad.ts`, `src/screens/SplashScreen.tsx`, `src/store/authStore.ts` (`setSession`), `src/store/networkStore.ts` (`checkConnectivity`), `src/store/dailyBudget/pendingStorage.ts`, `src/lib/asyncStorageList.ts`, `src/store/expense/syncPending.ts` (`flushSideQueues`), `src/store/categoryStore.ts`, `src/store/transferRulesStore.ts`
- **Verified By:** `tests/startupLoad.test.ts`, `tests/splashOfflineFirst.test.ts`, `tests/authSessionFastStart.test.ts`, `tests/networkConnectivity.test.ts`, `tests/offlineQueueSafety.test.ts`, `tests/categoryQueueSafety.test.ts`, `tests/transferRulesOffline.test.ts`, `tests/dailyBudgetHydrate.test.ts`

---

## 3. Canonical Architecture & Audit Summary

With the owner's final approvals on 2026-10-17, this document represents the **single source of truth** for all business and financial logic across Arthik.

### Key Architectural Decisions Finalized:
1. **Real-Money Invariant:** Every rupee in Arthik is real money. Past allowances, unspent balances, and cashflow remain immutable.
2. **Split & Money Back (`SPL`):** An expense can be shared with one or more people; money that comes back (a friend's share, a refund) is a money-back row that reduces the original expense, never income.
3. **Status Unification:** The codebase and database use one vocabulary: `'saved' | 'missed' | 'even' | 'unknown'` (plus the never-saved in-progress marker `'active'`).
4. **Universal Carry-Forward Law:** Carry-over unspent money never double-counts in all-time inflow. Mode A adds to spendable target; Mode B funds days with ₹0 fresh cash needed from user.
5. **AutoLog Privacy:** Dual bank sources (SMS + Email), payment app notifications dropped, only the account's own bank creates an account (`AUT-005`), no-number bank alerts only for the one account at that bank (`AUT-006`), category from the user's own history and Undo (`AUT-007`), zero-knowledge encrypted on-device SQLite database (SQLCipher) with hardware Keystore. Granular specs in [`docs/AUTO_LOGGING.md`](AUTO_LOGGING.md).
6. **Mode Transition Scheduling (`PUR-003`):** Switching Pure Mode ↔ Budget Mode takes effect next day at 12:00 AM, protecting running budgets and midnight Gullak rollovers (new accounts on day one or accounts with 0 expenses logged switch immediately, `BPR-002` #3). Same-day reversal cleanly cancels pending schedules and inbox notices.
