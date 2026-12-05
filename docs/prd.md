# Arthik — Product Requirements Document (PRD)

> [!IMPORTANT]
> **Money rules changed on 2026-11-28** ([spec](specs/2026-11-28-simple-money-rules.md), [ADR 0025](adr/0025-gullak-is-one-running-balance.md)): Gullak is one running balance from the waterfall (no cap, no Pure leftover), there is no paused allowance, an ended budget's leftover goes to Gullak unless "Carry forward", and absent days follow `ROL-004`. Where any older text here differs, the spec and the canonical rules win.

> **Version:** v2.1.0
> **Platform:** Android (primary). iOS config exists but is untested and unsupported.
> **Status:** Living document — updated atomically with every feature and architecture addition.

---

## 1. Problem Statement

Most personal finance apps are either too complex (multi-bank sync, investment portfolios, tax reports) or too passive (spending graphs with no actionable daily feedback). Indian users, who largely transact in cash and UPI, need a simple, fast, daily-habit loop:

> *"How much can I spend today? Did I save anything yesterday? How is my Gullak growing?"*

Existing apps fail on three counts:
1. They require constant internet connectivity — useless at a roadside stall with spotty data.
2. They focus on historical reporting, not live daily decision-making.
3. They feel foreign — designed for Western banking, not the Indian UPI + cash reality.

---

## 2. Target User

**Primary persona**: Salaried Indian professional or student, aged 18–32, with a monthly income between ₹15,000–₹80,000. Pays via cash, UPI (PhonePe/GPay/BHIM), and occasionally debit/credit card. Has tried budgeting apps before but abandoned them because manual entry felt tedious.

**Core habits Arthik supports:**
- Logging a chai at ₹20 in 3 seconds
- Checking "how much is left for today" at a glance
- Feeling motivated by a growing Gullak savings number

---

## 3. Core Value Proposition

> **Arthik turns unspent daily budget into real, visible savings — automatically.**

Every rupee you don't spend today becomes a rupee in your Gullak tonight. No manual transfers. No round-up tricks. Just discipline, rewarded instantly.

---

## 4. Feature Inventory

### 4.1 Transaction Logging ✅ Shipped

| Feature | Detail |
|---|---|
| Add transaction | Amount (with in-keypad calculator), category, note, payment mode (Cash / UPI / Card), date |
| Transaction types | Expense (deducts from daily allowance) and Income (tracked separately, does not affect allowance) |
| Edit transaction | All fields editable |
| Delete transaction | Confirm dialog, immediate removal with Supabase sync |
| Payment modes | Cash, UPI, Card |
| Add again | Press and hold + for the last few plain spends; one tap opens Add filled in for today (`src/lib/quickAdd.ts`) |
| Category pre-pick | A new entry starts on the category used most at this time of day (last 60 days, 3+ entries, more than half) |
| Note suggestions | Autocomplete from recent notes, ranked by recency + frequency + category affinity |
| Offline logging | Fully functional offline; syncs on reconnect. The splash opens from the data saved on the phone and never waits for the server (`OFL-001`); budget settings, Gullak, categories and remembered transfer notes are queued and sent by themselves |

### 4.2 Multi-Cadence Budgeting & Smart Gullak ✅ Shipped

| Feature | Detail |
|---|---|
| Pure Mode vs Budget Mode | Only these two states. Pure Mode never blocks spending and its Day / Week / Month cards show only that period's income and spending; Budget Mode adds multi-cadence budgets, the spending guard, Gullak and the `Savings` tab. Switching starts tomorrow, with same-day reversal (`PUR-003`). A running weekly / monthly leftover moves to Gullak at a switch to Pure Mode and comes back on a same-period return, minus what Pure Mode took from Gullak (`PUR-002`). Returning below zero adds a balancing income; the user is told first (`PUR-001`). |
| Multi-Cadence Budgets | User can configure spending allowances across three native cadences: **Daily**, **Weekly** (Mon–Sun), or **Monthly** (1st to month-end). |
| Zero-Proration Policy | Budgets configured mid-period are 100% active immediately without fractional day slicing (`isProrated: false`). |
| Dynamic Pace Guidance | Non-binding guidance: suggested daily pace (`remaining / remainingDays`), suggested weekly pace, and projected monthly spend based on actual 28, 29, 30, or 31 month days. |
| Cadence Switch Start | The user chooses tomorrow or the next clean day (Monday, the 1st, or the day after the running budget ends). The running budget stays until then (`BPR-002`). |
| First Budget of a Switch | Inside a week / month: only the days left (suggested amount, editable) or the full amount. The normal amount follows from the next one. A too high amount only warns. |
| Cadence Switch Choice | **Save to Gullak** (default) or **Carry forward**: the leftover pays the new budget first and the user adds only the rest. The final amount is the real leftover at the switch midnight. Unused carry that ends goes to Gullak (`CAR-001`). |
| Gullak Rollover Protection | Unspent budget rolls into Gullak whenever a budget ends (also at a switch, unless carried forward); normally **strictly upon natural cycle completion** (Daily at 23:59:59, Weekly on Sunday at 23:59:59, Monthly at month-end). Mid-cycle switches carry forward with zero Gullak dumps. |
| Deficit Isolation | Overspending is settled from available income/Gullak reserves; carried forward deficit is clamped to 0 so new cadences start clean. |
| Digital Vault Spending Guard | Expense creation blocked in Budget Mode if total available liquidity (allowance + income + reserves) equals zero (`SEC-001`). Pure Mode allows spending into negative balance without blocking. |
| Gullak (accumulated savings) | Lifetime sum of all natural cycle savings + manual deposits − uncovered overspending. |
| Manual Gullak Deposit | Add savings directly into Gullak from tracked income or fresh external windfalls. |
| Cadence-Native Streak | Tracks consecutive saved periods in units matching active cadence (days, weeks, months). Paused intervals act as neutral bridges. |

### 4.3 Home Screen ✅ Shipped

| Feature | Detail |
|---|---|
| Dynamic Hero Mode | **Pure Mode**: the same single expense ring as Budget Mode (spent vs. income, income side always the full ring), with Inflow / Outflow figures on the card. **Budget Mode**: Branded Hero Card with dynamic pace suggestions. |
| Cadence-Default Tab | App opens directly on the tab matching user's active cadence (`Daily` $\to$ Daily, `Weekly` $\to$ Weekly, `Monthly` $\to$ Monthly). |
| Period filters | Daily, Weekly, Monthly, All — unified income, spent, and balance across all time horizons. |
| Live today's spent | Updates instantly on every transaction without refresh. |
| Budget progress alerts | Live in-app 80% threshold and silent over-budget banner alerts. |
| Concentric Bottom Navigation | Floating pill bar calibrated with exact 13px concentric padding parity ($R - r = 34 - 21 = 13\text{px}$) and balanced 5-tab spacing without FAB crowding. |

### 4.4 Savings Screen ✅ Shipped

| Feature | Detail |
|---|---|
| Gullak balance | Total saved, unspent budget saved and money deposited this month, and the Deposit button. |
| Budget & Change | The running budget amount (daily / weekly / monthly) with a "Change" link, as one line under the Gullak card. What is left and spent is on Home. |
| Scheduled change notice | Shown under the budget line only when a budget change starts tomorrow: target amount and 1-tap cancel. |
| Savings timeline | Past saved days, weekly / monthly periods and manual deposits, grouped by week (daily budget) or month (weekly / monthly) with each group's total. Older groups load on scroll. Over-budget days are grey "₹0 Saved"; red only when Gullak money was used. |
| Filter | All / This Week / This Month / Deposits. |
| Streak Calendar | Visual calendar (StreakCalendarModal) showing saved/missed/neutral days and monthly matrices. |
| Deposit management | Add and remove manual Gullak deposits. |

### 4.5 History Screen ✅ Shipped

| Feature | Detail |
|---|---|
| Transaction list | All transactions grouped by date, descending. A row shows the time it was logged under its name. |
| Month jump | A header button names the month in view and opens the list of months with entries. |
| Result total | With a search, category or filter on: number of entries, money spent and added. Display only. |
| Search & filter | Search, category pills, and a filter sheet: type, amount (minimum / maximum), date, payment mode and order. Shows the number of matches before it applies; display only. |
| Inline edit | Tap any transaction to open ExpenseDetail → Edit. |

### 4.6 Insights Screen ✅ Shipped

| Feature | Detail |
|---|---|
| Period navigation | Weekly / Monthly / Yearly with tactile bouncy filter pills. |
| Filling top card | The coral total card fills from the left with the share of the budget used, with the percent and the amount left written on it. Only the budget open now counts: "₹60 left of ₹100 today" for a daily budget, "this week" for a weekly budget on the Monthly tab, "for the full week" / "for the full month" when the budget is as long as the tab (`INS-001`). A finished week or month keeps its own budget, also in Pure Mode (`INS-004`). No budget, Yearly: a plain coral card. |
| Budget changed in the week / month | The top card shows the running budget alone. A card under it says what changed ("Switched to weekly on Fri") and lists each budget with its days, spending and amount, newest first; Pure Mode days say "No budget" (`INS-004`). |
| Number tiles | Days left with the safe daily pace (budget alone, never income; over the budget it says so instead, `INS-001`) or daily burn, "Added to Gullak" (auto-saved + manual deposits, `INS-002`) or, without a budget, "Money in" at the same place (`GUL-002`), the month budget share as a tile of its own (monthly budget, Weekly tab), largest purchase, expenses logged. Tiles with an arrow open the matching screen. |
| Daily spending calendar | Monthly tab: each day is coloured by how much was spent compared with the other days of that month; tapping a day opens it in History. Display only. |
| Custom date range | A calendar icon in the Insights header ("Custom date range") opens its own page: presets (7 / 30 / 90 days, this year) or From / To dates. Total spent, entries, daily average, same-days-before comparison, categories, highest day, largest purchase, income, habits, shared expenses; days that had a budget add the estimated budget (no over-budget verdict) and Gullak sources, in every mode. Works offline (`INS-012`). |
| Category breakdown | Donut plus colour pills with name and amount; a tap highlights the slice, the text beside the donut opens the category. Spending without a category is "Uncategorised". |
| Category page | Total and entries of the opened dates, bars for the last 6 months with the average of the finished months (`INS-013`); tapping a month shows its entries. |
| Spending flow chart | Daily bars in the spend (coral) colour with the peak day called out and a dashed line at the day's daily budget (Daily budget only). Hidden for a week with no spending (the hero and the By Category empty state already say so). |
| Timeline dots | Dynamic bounds derived from earliest transaction (no phantom dots). |
| Where you're heading | Week / month-end spending estimate vs budget (Pure Mode: vs last period) with the daily cut needed (`INS-007`); money runway in days, Gullak kept apart (`INS-008`); next Gullak milestone ETA, Budget Mode only (`INS-009`). Current period only. Shown right under the summary strip, above the charts. |
| Highlights: habits | One "Highlights" section of small tiles, after the period's own first tile (weekend share or daily average, biggest category change, best Gullak month and best streak in days, weeks or months). No-spend days + longest run; small spends under ₹200 (5+ in the period); when you spend (morning / afternoon / evening / night, only entries added the same day); categories ≥ 1.5x or ≤ 0.5x their own 4-week / 3-month average (fewer for a new user: periods before the first day of history are left out, `INS-014`; rises only while the period runs; 2x and up reads "4x"); top places from notes, only places visited 2+ times, most visits first. |
| Highlights: others & Gullak | Same section. Still owed to you leads (+ who owes most, oldest debt), then paid for others, came back, refunds (opens Ledger); where Gullak money came from + overspend cover (one sentence when there is one source), in periods that had a budget (`INS-010`); best month and least-money-left month, Yearly (`INS-011`). |
| Year story | "Your <year> in Arthik" card on the Yearly tab (30+ days with entries) opens a tap-through story: totals, top category, top place, no-spend days, best month, Gullak (Budget Mode), closing recap. Each slide has a full-height drawing of its own numbers. Swipe down to close. No sharing in v1. |

### 4.7 Categories ✅ Shipped

| Feature | Detail |
|---|---|
| Default categories | 7 expense + 5 income (Salary, Freelance, Interest, Gift, Other Income) system-seeded categories per user on signup (`CAT-001`). |
| Income categories | Income needs a category too. Pickers show only the side being saved; Manage Categories has an Expense \| Income toggle (`CAT-004`). |
| Custom categories | User-created with icon + color. |
| Category deletion | Blocked if transactions are attached (orphan prevention, `CAT-002`). |
| Offline category cache | Available on cold start without network. |
| Clean Canvas & Tactile List | Category management screen renders directly on the screen canvas with subtle dividers, full-height scroll clearance, and spring-scale press states. |

### 4.8 Auth & Account ✅ Shipped

| Feature | Detail |
|---|---|
| Email + password | Sign-in with autofill and Enter-key flow. |
| Google OAuth | One-tap sign-in. |
| Password reset | Deep-link flow with ResetPassword screen. |
| Profile setup | Name + budget setup on first login. |
| Account deletion | Two-step: email confirmation + final alert. |

### 4.9 Security & Privacy ✅ Shipped

| Feature | Detail |
|---|---|
| Digital Vault Spending Guard | Enforces real-money discipline; blocks expense creation when net liquidity is zero. |
| Biometric App Lock | Fingerprint / Face / Device PIN gate on launch and background resume. |
| RLS enforcement | All Supabase tables scoped to `auth.uid()`. |
| Deep link guard | Session fixation prevention on auth callbacks. |
| Android backup disabled | `allowBackup: false` prevents ADB extraction. |
| Category tenant isolation | `category_id` FK checked against user's own categories or system defaults. |

### 4.10 Notifications & Explainer Guides ✅ Shipped

| Feature | Detail |
|---|---|
| Smart Push Policy | Scheduled notifications are delivered when their domain trigger is met (morning Gullak reward / carry cover, evening recaps, or evening nudge) without being artificially dropped or capped to 1 per day (`notificationPolicy.ts`). |
| Evening Nudge | Scheduled for 20:30 only on days with nothing logged. Automatically silences after 3 unopened evenings; logging an expense (manually or via AutoLog) cancels tonight's nudge immediately. |
| Gullak Morning Reward | Scheduled for 08:30 next morning for daily cadence users when yesterday was logged and ended with savings. |
| Periodic Recaps | Sunday 19:00 weekly recap (≥ 3 expenses) and month-end 21:00 monthly recap (≥ 6 expenses). |
| In-App Bell & Alerts | In-app notification center capped at 50 items with read/unread tracking. User-triggered events (80% used, daily rollover applied, budget plan updated) stay in-app; over-budget shows a silent banner. |
| Android Channels | 4 distinct channels (`Budget alerts`, `Reminders`, `Gullak updates`, `Weekly & monthly recaps`), each individually mutable in system settings. Toggleable in Profile. |
| Contextual Explainer Guides | In-app modal guides explaining pacing preview, rollover mechanics, and carry-forward rules (`MoneyExplainerModal`). |
| Help Centre (FAQ) | Complete Help Centre screen (`FaqScreen`) answering common budget and savings questions in clear English. |

### 4.11 Themes, In-App APK Updates & Versioning ✅ Shipped

| Feature | Detail |
|---|---|
| 3-Theme System | Light, Dark, and battery-saving AMOLED Pure Black (`AmoledColors`) with 3-theme picker on Profile. |
| In-App Mandatory Updates | In-app APK downloading with progress bar and automatic package installer trigger (`REQUEST_INSTALL_PACKAGES` via `apkInstaller.ts` + `UpdateRequiredScreen`). |
| OTA updates | Branded in-app update modal with What's New highlights (`OtaUpdateModal`). |
| What's new tour | Once per release (`TOUR_ID`), for people with entries: each step opens the screen, spotlights the new feature and explains it; Skip / Back ends it (`WhatsNewTour`). |
| Force-Update Gate | Non-dismissible screen for legacy app versions (controlled by the Supabase `app_config` row `version_control`; links trusted only from Arthik's GitHub releases, SEC-03). |
| EAS Build | APK via `preview` profile, AAB via `production`. |

### 4.12 Automatic Logging (Beta) ✅ Shipped

| Feature | Detail |
|---|---|
| Availability | Beta, open to all users (server audience `all` since 29 Nov 2026); off until the user sets it up. |
| Native Android Integration | Local Kotlin module (`modules/arthik-autolog`): `SmsReceiver` (broadcast receiver), `PaymentNotificationListener` (allow-listed email apps), `EventQueue`, and `AutoLogHeadlessService`. |
| Exclusive Authoritative Sources (Option A) | **Bank SMS** and **Bank Transaction Emails** (Gmail, Outlook, Samsung Email, Yahoo Mail, Proton Mail) are the exclusive inputs. Third-party payment app notifications (GPay, PhonePe, Paytm) are excluded to prevent duplicate review noise. |
| 100% On-Device Privacy | Raw SMS and email alert bodies are parsed strictly on-device using regex tokenizers and template hashing; zero raw communication text ever touches the network or cloud. |
| On-Device Encrypted Storage | High-security local SQLite database using **SQLCipher** via `expo-sqlite`, secured with a 256-bit encryption key in `expo-secure-store`. |
| Cross-Source Reconciliation | Unifies bank SMS and email alerts into a single transaction when both describe the same payment: same reference (up to 30 days) or a strong match on amount, account, merchant and time (within 48 hours) (`src/features/autoLog/matching.ts`). |
| Human-in-the-Loop Review | Confirmed bank transactions on tracked accounts auto-log immediately; new accounts, untracked accounts, transfers, or ambiguous merchants route to `Pending Review` (`ReviewSheet` (`src/components/autolog/ReviewSheet.tsx`)). Arthik never guesses. |
| Swipe-to-Delete & Bulk Clear | `AutoLogReviewScreen`: swipe to delete one review, or Clear All (with confirmation); discarded messages stay recognised so they are never logged again. |
| Reset Learned Rules | `AutoLogCenterScreen` allows 1-tap factory reset of learned merchant categories and custom ignore rules (`merchant_prefs` and `rules`) without touching tracked bank accounts or past ledger transactions. |
| Real Accounts Only (`AUT-005`) | Only the bank that holds an account can add it to Tracked Accounts. Mutual fund, insurance and biller messages that quote the account (e.g. SBI Mutual Fund for an HDFC account) never add an account or log money; a bank writing from several headers (slice) shows once; accounts saved wrongly by older versions are cleaned once on the phone; "Not my account" hides any account for good (`senders.ts`, `accounts.ts`). |
| Smarter Logging (`AUT-006`, `AUT-007`) | Bank alerts without an account number are logged when the user has one account at that bank; categories are learned from the user's own entries; every "logged" notification has Undo; a weekly summary notification; account nicknames, "Recommended" accounts in setup, and phone-maker Autostart steps. |
| Historical Discovery Scanner | Scans past SMS on-device up to 90 days to discover bank accounts and formats before turning live tracking ON. |
| AutoLog UI Suite | Comprehensive screens: `AutoLogCenterScreen`, `AutoLogSetupScreen`, `AutoLogReviewScreen`, `AutoLogIntroScreen`, `AutoLogInfoScreen`, `AutoLogAccountsScreen`, `AutoLogEmailScreen`, `AutoLogWelcomeBackScreen`. |

### 4.12b Home Card Details

In Budget Mode the four pills follow one rule (`UX-005`): the budget pill (Home opens on it) and All show what is left (unified all-in-one `Left = available − spent`, showing `"Budget used up"` when income covers an overspent budget, and showing the whole week / month after a mid-period switch without double-counting Gullak savings, `INS-004`); the others show what was spent, a ring of the top category, and the guide (with Weekly guide capped at what is left in the month during the final 6 days) and what is left (shorter pill) or the daily average and income added (longer pill). Under the big amount are two columns, and what is in Gullak with what tonight adds (`heroCardCopy`). A line under the amount appears only for news (money taken from Gullak or budget used up). The Gullak row is the same on every pill and the line keeps its place, so the card has one height and Recent Transactions never moves when the pill changes. Pure Mode shows Inflow / Outflow. The spent ring shows the real percent (₹460 of ₹250 = 184%, second lap above 100%, `UX-004`). A chevron after the card title shows it opens; Recent Transactions show the date under each amount and link with "See all". What friends owe is only in the Ledger, opened from the Home header. Tapping the card opens `HeroDetailsSheet` with Budget, Money in (including "From earlier balance" when older funds paid spending in the period, and "Money back", never income) and Gullak for the selected period (`buildHeroDetails`), preserving active Weekly/Monthly remaining budget on both the own pill and `All`. A running week / month shows "till today" / "till <date>". Display only: no money rule is involved.

### 4.13 Split Expenses, Money Back, Refunds & Self-Transfers

Canonical rules `SPL-001..SPL-006`, `TXN-004`, `TXN-003`:

| Topic | Behaviour |
|---|---|
| Expense shared with one or more people | A "Split" switch on the expense form (and a "Split this expense" button on logged expenses, including AutoLog ones). The user can add one or more participants with custom shares or equal split shortcut, with live calculation breakdown ("Your share ₹X · Total split ₹Y"). The expense keeps the full amount paid (`SPL-001`). |
| A friend paying you back | Add Money → "Friend paid back", or answer "Is this their payment?" on a notification, on the review screen, or on the income's detail screen. Money goes to the oldest unpaid expenses first. It reduces the original expenses (from their original days) and is **never income**. If more arrives than was owed, the extra is ordinary income. |
| A refund from a shop or company | Add Money → "Refund": who sent it and which expense it is for. Same effect as above. |
| New income and Gullak | New income stays income. It never refills what Gullak already paid, also when it is dated in the past (`WAT-002`). |
| Where the money returns | Budget goes back to that day's budget (and Gullak if that day was saved), income back to the Available Income pool, Gullak back to Gullak. Total Income never changes. |
| Ledger | A Ledger button on the Home header opens `LedgerScreen`: total to get back and one row per person with what they owe. A person opens `LedgerPersonScreen`: owed / shared / paid-back amounts, then every shared expense (settled or what is left) and every payment back in one list by month, and a button to settle. |
| History / detail | Money-back rows show as "Money back". An expense shows "Split with Name" and what came back; the detail screen shows what is still owed. Deleting a money-back row restores everything. |
| Transfer between your own accounts | Marked as a self-transfer (`transaction_class = 'self_transfer'`): never income, never expense, never touches budget or Gullak (`TXN-003`). The user can ask Arthik to remember a transfer note (`src/store/transferRulesStore.ts`). |

---

## 5. Non-Goals (Current Version)

The following are **explicitly out of scope** for v2.x:

- **Shared household ledgers**: Arthik is single-user authenticated. A split only records what named people owe you; other participants have no account, and shared multi-user ledger sync is out of scope.
- **Bank aggregator credentials sync**: No cloud bank aggregator APIs, NetBanking credentials, or screen-scraping (all automated detection is strictly 100% on-device via Bank SMS and Bank Email alerts).
- **Investment tracking**: No mutual funds, SIPs, or stock portfolio.
- **Recurring expense automation**: No auto-detected or rule-based recurring entries.
- **iOS support**: iOS config exists in `app.json` but is untested and unsupported.
- **Web app**: React Native only.
- **Multi-currency**: INR (₹) only.

---

## 6. Constraints

| Constraint | Detail |
|---|---|
| Offline-first | App must be fully functional without internet (ADR 0001, `OFL-001`): opens from saved data in about a second on any network, every change is saved on the phone first and synced in the background |
| Dual-storage architecture | **Supabase Postgres** for authenticated user transactions, categories, and Gullak logs; on-device **SQLCipher encrypted SQLite** (`expo-sqlite`) for AutoLog events and review queues; **AsyncStorage** for local preferences and pending offline sync queues. |
| No backend application server | Supabase handles auth, storage, and edge functions. No custom Express/FastAPI server. |
| Indian number format | All amounts displayed in Indian grouping (`₹1,00,000`) via `formatCurrency` |
| Date = local day | "Today" always means the device's local date. UTC is never used for date boundaries. |
| 60 FPS on mid-range Android | Target devices: 4 GB RAM, Android 11–14, mid-range Snapdragon/MediaTek |

---

## 7. UX Principles

1. **Speed above all**: Logging a transaction must take ≤ 3 taps and < 5 seconds.
2. **No friction for common flows**: The add-expense screen opens ready to type an amount — no modal chains.
3. **Instant feedback**: Balance, streak, and Gullak update immediately on every add/delete.
4. **Tactile delight**: Spring animations, swipe gestures, haptic-style micro-interactions. The app should feel premium.
5. **Honest errors**: Never silently fail. If a sync fails, the user is shown a SyncFailedBanner that opens a list; each entry can be retried or discarded.
6. **Dark by default**: Both light and dark themes are first-class. Brand: mint green + peach coral on navy.

---

## 8. Success Metrics

| Metric | Target |
|---|---|
| Daily active retention (D7) | > 40% |
| Avg. transactions logged per DAU per day | ≥ 2 |
| Crash-free session rate | > 99.5% |
| Offline logging success rate | 100% (nothing lost while offline) |
| Sync conflict rate (failed sync items) | < 1% of all writes |
| Savings streak ≥ 3 days (among DAUs) | > 30% of DAUs |

---

## 9. Roadmap (Candidate Features)

These are **not committed**. They are tracked here to inform architectural decisions.

| Priority | Feature | Notes |
|---|---|---|
| P1 | **Recurring expense templates** | One-tap log for fixed monthly bills (rent, EMI). No auto-creation — user always confirms. |
| P1 | **Budget categories (spending caps per category)** | Alert when Food & Drinks exceeds ₹5,000/month |
| P2 | **Export to CSV / PDF** | Monthly statement for tax or personal records |
| P2 | **iOS TestFlight release** | Requires testing all native modules on iOS |
| P2 | **Widget (Android home screen)** | Today's remaining allowance + Gullak balance |
| P3 | **Goal-based savings** | Park Gullak funds toward named goals (e.g. "Laptop ₹60,000") |

---

## 10. Technical Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Offline queue loss on crash mid-write | Low | High | Write-ahead queue before every request (OPT-60), one writer per key (`runExclusive`, OPT-61), flushes remove only confirmed items (OPT-72) |
| Rollover fires before hydration (budget miscalculation) | Low | High | `registerExpensesLoadedGetter` guard in `checkAndRollover`; tested in `dailyBudgetStore.test.ts` |
| Income misclassification after category rename | Medium | Medium | Direction comes from the explicit `type` field only; category names never decide it (`TXN-001` / `TXN-002`, ADR 0023) |
| OTA to wrong runtime version | Low | High | `runtimeVersion.policy: "appVersion"` prevents mismatched bundle delivery |
| AsyncStorage key collision across users | Low | Critical | All keys are scoped per `userId`; `resetExpenses`/`resetCategories` clear on sign-out |
| Category orphan after delete | Eliminated | N/A | DB `ON DELETE SET NULL` + UI block if expenses attached |
