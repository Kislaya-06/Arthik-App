# Automatic Logging (Beta) — Architecture

This file explains **how the code implements** Automatic Logging. Product behaviour for the email source: [`specs/EMAIL_AUTO_LOGGING_SPEC.md`](specs/EMAIL_AUTO_LOGGING_SPEC.md). The "spec §" numbers in §5 point to the original product spec, which is not kept in this repo.

## 1. The problem, in one line
Typing every UPI payment is tedious. Bank SMS and bank transaction emails already describe every confirmed payment with exact account numbers and amounts. By focusing strictly on these **two authoritative bank sources** (Bank SMS + Bank Email alerts), Arthik turns real bank transactions into expenses automatically while eliminating phantom duplicate reviews from payment-app intermediaries (Option A).

## 2. Three modes (never mix them)
| Mode | What it does | Creates transactions? |
|---|---|---|
| **Discovery** | Learns banks, accounts (last 4), message formats from old SMS | **Never** |
| **Recovery** | Re-checks the signed-out / paused gap through the normal rules | Yes (normal rules + review) |
| **Live** | New SMS / bank emails after the *live boundary* | Yes |

On screen (owner, 2026-12-03) Discovery reads "Learning", Recovery reads "Catching up", the unreadable-message title reads
"Help us read this" and an unnamed event reads "Bank message". Code and this document keep the mode names.
Pending Review rows that are already logged and only miss a category show two category buttons of the right side
(`CAT-004`); they call `setEventCategory`, the same function the review sheet uses.

The **live boundary** is `meta.live_since`, written when setup completes. Queue events older than it are dropped.

## 3. Data flow
```
Bank SMS ────► SmsReceiver.kt ─┐  (native privacy gate: FinancialFilter.kt
Bank Email ──► Listener.kt ────┤   drops personal senders, OTPs, non-money text;
(via notif)                    │   payment-app notifications are skipped)
                               ▼
                   EventQueue (app-private jsonl file)
                               │  AutoLogHeadlessService wakes JS
                               ▼  (+ periodic expo-background-task, + app open)
               service.processQueue()  ── serialised, one job at a time
                               ▼
                     engine.processSms / processEmail
       parse → noise filter → account identity (AUT-005) → user rules → tracked-account filter → dedupe
       → card bill / own transfer → cross-source match (SMS ↔ Email) → confidence
                               ▼
            logged  |  pending (Pending Review)  |  ignored / transfer / merged
                               ▼
            ledger.createTransaction() → expenseStore (app open) or Supabase (headless)
```

## 4. Files
| Path | Role |
|---|---|
| `modules/arthik-autolog/` | Local Expo module (Kotlin): SMS read/receive, email notification listener, queue, headless service, settings intents. Autolinked from `./modules`. |
| `src/features/autoLog/parser.ts` | Pure SMS + email parsers, templates, masking, `mentionsBalance`. Unit-tested. |
| `src/features/autoLog/senders.ts` | Who sent a message (`AUT-005`): bank registry with every header of a bank (aliases), non-bank companies (funds, insurers, brokers), `resolveBank` / `resolveEmailSender` (re-exported by `parser.ts`), `canonicalAccountKey`. |
| `src/features/autoLog/accounts.ts` | Account identity (`AUT-005`): `messageAccountRole` (may this message own the account?), `accountForDigits`, `tidyAccounts` (cleanup of accounts saved by older versions); `soleBankAccount` (`AUT-006`); `recommendedAccountKeys` (setup hint). |
| `src/features/autoLog/merchants.ts` | `merchantKey` (one key per merchant: company words, gateways and web parts removed; old key still read), `categoryFromHistory` (`AUT-007`). |
| `src/features/autoLog/digest.ts` | Weekly summary: `weekStartOf` (Monday), `weeklyDigestCopy`. |
| `src/features/autoLog/autostart.ts` | Phone-maker Autostart steps (`autostartGuide`), shown by `components/autolog/AutostartGuideCard.tsx`. |
| `src/features/autoLog/matching.ts` | Pure matching rules + time windows. Unit-tested. |
| `src/features/autoLog/db.ts` | Encrypted SQLite (SQLCipher) per user. Key in SecureStore. |
| `src/features/autoLog/engine.ts` | The decision pipeline. |
| `src/features/autoLog/reviews.ts` | User decisions: classify, category, ignore, report problem. |
| `src/features/autoLog/service.ts` | Lifecycle: entry decision, setup, discovery, recovery, pause, sign-out, turn off. |
| `src/features/autoLog/ledger.ts` | Bridge into `expenseStore` / Supabase. |
| `src/features/autoLog/background.ts` | Headless task + periodic task + notification-action task (category buttons tapped while the app is closed). Imported in `index.ts`. |
| `src/features/autoLog/notify.ts` | Local notifications (preview, logged, needs review). The "logged" one always carries **Undo**, plus up to 2 category buttons when an expense has no category (`AUT-007`). |
| `src/features/autoLog/notificationActions.ts` | Handles a category or Undo tap (`handleNotificationAction`): a category tap saves only the category (`setTransactionCategory`), Undo removes the transaction; then the notification is removed. Safe to run twice. Used by the background task and the app's notification listener. While App Lock is locked (`{ locked: true }`) nothing changes and "Arthik is locked" asks the user to do it in the app (`AUT-007` point 3). |
| `src/lib/quickCategoryPick.ts`, `src/lib/quickCategories.ts` | The user's most used expense categories for those buttons; saved on the phone so they exist while the app is closed. |
| `src/features/autoLog/store.ts` | Zustand UI snapshot (not persisted). |
| `src/features/autoLog/remote.ts` | `autolog_profiles` table (no message content). |
| `src/features/autoLog/rollout.ts` | Beta rollout: `app_config.feature_flags.autolog` audience, existing-user detection, one-time intro. Live audience: `all` (since 29 Nov 2026); off until the user sets it up. |
| `src/screens/autolog/*` | Center, Setup, Welcome Back, Pending Review, Accounts, Info/Privacy, Email. |
| `src/components/autolog/*` | Shared UI, ReviewSheet, WhyLoggedCard, HomeBanner, Gate, EmailSourceInfo, RenameAccountSheet, AutostartGuideCard. |
| `modules/arthik-autolog/jvm-test/` | JVM unit tests for `FinancialFilter.kt` (the native privacy gate, no Android types), run with `npm run test:native`. Outside the native module and never packaged, so it needs no new APK. |

## 5. Key rules → where they live
| Rule (spec §) | Code |
|---|---|
| Balance never an amount (§39) | `parser.extractAmount` + `RE_BALANCE_BEFORE` |
| Future / mandate / collect / failed ≠ txn (§39) | `parser.RE_FUTURE`, `RE_FAILED` |
| Never fuzzy-merge same source (§38.2) | `matching.isSameSourceDuplicate` (same reference, or identical text within `SAME_MESSAGE_WINDOW_MS` = 2 s) |
| Late SMS is not logged twice (`AUT-001`) | The receiver stores the bank's send time, the inbox shows the arrival time. When the close match finds too few, `service.catchUpInbox` counts identical stored messages over 2 days (`SMS_MAX_DELAY_MS`), minus the older identical ones that are in the inbox themselves. Real repeat payments are still all logged. |
| SMS & Email Dual-Core Priority (§16, §40) | Bank SMS and Bank Email are Tier-1 authoritative sources. Confirmed transactions on tracked accounts auto-log immediately; unknown category logs with `needs_category = 1` for 1-tap review. On the review sheet a category is required to save (there is no "None" option) and only categories of the chosen side are shown (`CAT-004`), so a reviewed transaction never comes back asking for a category. |
| Cross-Source Reconciliation (SMS ↔ Email) | When a payment generates both an SMS and an Email (or vice versa), they link together under "Why Logged" as a single transaction (`status = 'merged'`). |
| Repeat Transactions Protected (§38.2) | Real separate payments (e.g. ₹25 spent again 20 min later) have distinct timestamps/references and are ALWAYS logged as separate expenses; never falsely deduplicated. |
| Payment Apps Excluded (Option A) | Payment app push notifications (GPay/PhonePe) are skipped natively and in `service.processQueue` to prevent false duplicate reviews caused by missing bank account digits. |
| Legacy Previews Quietly Resolved | `engine.sweepAwaiting` gracefully reconciles any lingering `awaiting_sms` events with confirmed SMS/Email, or sets them to `ignored` without generating phantom review alerts. |
| Own transfer / card bill not expense (§38.4) | `engine.processSms` / `processEmail` transfer block, `isOwnTransferPair` |
| Only tracked accounts (§7, trust rule 4) | new accounts inserted with `tracked = 0`, shown as "New account found" |
| Only the account's own bank creates an account (`AUT-005`) | see §5a |
| Bank alert without account number (`AUT-006`) | `accounts.soleBankAccount`: the one visible account of that kind at that bank, if tracked; otherwise review "Which account?" |
| Category learned from the user (`AUT-007`) | remembered merchant preference (`db.getMerchantPref`, normalised key, old key still read) → `ledger.historyCategoryFor` (2+ own entries, ≥ 60%) → ask |
| Undo from the notification (`AUT-007`) | "logged" notification buttons: up to 2 categories + **Undo** (`notify.ts`, `UNDO_ACTION_ID`); `notificationActions.applyUndoTap` deletes the transaction, marks the event ignored, safe twice; failure → "Could not undo" |
| Discovery speed | `service.scan` writes Discovery in batches of 200 inside one database transaction (`db.inTransaction`, rolled back on error). Recovery never uses a transaction (it may call the ledger / network). |
| Weekly summary | `service.processQueue` → once per new week (Monday), about the week before: "N payments logged for you, M need your review" (`digest.ts`, `notify.notifyWeeklyDigest`, also in the in-app bell as `autolog_digest`). The first week only records the week; quiet on empty weeks or when notify is off. |
| Account nickname & recommended | `accounts.nickname` (schema 3, phone only, ≤ 24 characters, `service.renameAccount`) shown by `copy.accountLabel`; setup shows "Recommended" (balance seen or 3+ messages) and "Select recommended", never pre-selected. |
| Autostart guide | Center card with the phone maker's steps (Xiaomi / Redmi / POCO, OPPO / realme / OnePlus, vivo / iQOO, Samsung, Huawei / Honor, ASUS) and "Open settings"; hidden after "Done" (meta `autostart_guide_done`). |
| Narrow ignore rules (§11) | `rules` table: exact fingerprint or exact template; never amount-based |
| Unknown merchant → ask category (§17) | logged with `needs_category = 1` → appears in Pending Review |
| Money back from a person (`SPL-005`) | A logged credit can be a friend paying back. `ledger.moneyBackQuestionFor` (name + amount first, then name only) adds "X owes you ₹Y. Is this their payment?" to the notification while the app data is loaded; `ReviewSheet` lists everyone who owes money ("Paid back by someone?", name matches first) and `ExpenseDetailScreen` / `MoneyBackSheet` ask the same question for any logged income. Arthik only asks, never settles by itself. Tapping a person only CHOOSES them (nothing is chosen by itself; a likely match just gets a "Likely match" tag) and the footer button becomes "Settle ₹X with <person>"; pressing it completes the review without asking for a category (SPL-005 points 5–6, ADR 0017 and 0018). More money than owed: a note says the extra stays income. A remembered "income" preference does not auto-log a credit from a person who still owes money: `engine.paybackHoldQuestion` + `paybackGuard.shouldHoldCreditForPayback` send it to review with the settle question (SPL-005 point 7). A debit review also has "Expense, split with someone" (`SPL-001`). |
| Manual entry look-alike | `ledger.findManualLookalike` → `possible_duplicate` |
| Review Dismissal & Swipe Delete | `AutoLogReviewScreen.tsx` + `reviews.discardEvent`: swipe-to-reveal delete button with UI-thread spring and layout animation, plus header Clear All action; removes pre-logged ledger items and marks event as ignored without losing deduplication hash. |
| Concise Review Sheet & Direct Discard | `ReviewSheet.tsx`: 1-page concise bottom sheet combining compact fintech split-row receipt card, horizontal scrollable category chips with left/right SVG fade gradients (matching `ExpenseFormScreen`), 48px stadium pills for Remember Preference, Mark as Self Transfer (automating `self_transfer_rules` and `merchant_prefs` transfer routing), and Save & split, an optional Note (empty saves the payee name; `classifyEvent(..., { note })` → `engine.logEvent`, `setEventCategory(..., note)` → `ledger.setTransactionCategory`), with a 60dp primary Save button (`AppButton size="cta"`) and text-link secondary actions (44dp touch target). "Not a transaction" / "Discard" / "Mark as Self Transfer" confirm inside the sheet's footer, never in a dialog stacked on it, and run once per tap (`busyRef`). |
| Reset Learned Rules | `AutoLogCenterScreen.tsx` + `db.resetLearnedRules`: clears `merchant_prefs` and `rules` back to factory clean slate without touching tracked accounts or past transaction ledger history. |
| Vault Spending Guard (ADR 0011, `SEC-001`) | `ledger.isExceedingVaultLiquidity` → `exceeds_liquidity` review when, in Budget Mode, the expense is more than Total Account Remaining (the add form's rule). In Review the footer button reads **"Add ₹X income & log"** (`ledger.liquidityShortfall`) and does both. With the app closed (headless) stores are not loaded, no balance can be computed, and the expense is logged without this check; anything it cannot cover becomes a deficit that the next income pays |
| Data loss ≠ silent restore (§30–36) | `service.evaluateEntry`: no local DB + `autolog_profiles.enabled` → re-setup |
| Account Deletion Factory Wipe | `authStore.deleteAccount`: physically unlinks encrypted SQLite DB (`deleteLocalData(userId)`), purges SecureStore encryption keys, and executes `AsyncStorage.clear()`. |
| Clear cache keeps state (§36) | DB lives in app data, not cache |

## 5a. Account identity (`AUT-005`)
Only the bank that holds an account sends its alerts (UPI apps and handles like `@ybl` / `@oksbi` never do). Funds, insurers and billers also quote "your A/c XX1234", often under a header with a bank's name in it (`SBIMFS` = SBI Mutual Fund). Four layers keep the account list real:

| Layer | What | Code |
|---|---|---|
| 1. Who sent it | `bank` / `third_party` / `unknown` per header. All headers of one bank map to one code (slice: `SLCBNK`, `SLICE…`, `NESFB…` → `SLICE`). A header that continues a bank's name with a company suffix (`MF`, `AMC`, `LI`, `GEN`, `ERG`, `LOM`, `SEC`, `CAP`, `PRU`, `MET`, `HFL`…) is that company, not the bank. Emails: a bank name plus "Mutual Fund", "Life", "Insurance"… is `third_party`. | `senders.ts` |
| 2. Only the bank creates an account | `messageAccountRole`: bank → owner; third party → evidence; unknown → owner only if it already owns the account, shows the balance (`mentionsBalance`), or no other account has those digits. Evidence is stored `ignored` under `accountForDigits` (live only) and never becomes a transaction or a review, so a SIP debit plus the bank's own alert log once. | `accounts.ts`, `engine.recordEvidence` |
| 3. Cleanup of old data | `tidyAccounts`: old code of a known bank → merged into the bank's account (`db.moveAccount`, tracked if either was); accounts only non-bank senders named (sender read from the event template) → removed even if tracked; untracked unknown-header accounts sharing digits with a known bank's account and never showing a balance → removed. Messages move to the one account with those digits (`db.reassignEvents`). Runs once per `ACCOUNT_TIDY_VERSION` (meta `accounts_tidy`), daily, and at the end of every Discovery / Recovery scan; re-syncs `autolog_profiles.tracked_accounts` when something changed. Restoring a backup (`completeSetup.keepAccounts`, Setup `keyOf`) uses `canonicalAccountKey`. | `accounts.ts`, `service.tidyAndSync` |
| 4. "Not my account" | `accounts.hidden` (schema 2, added on open by `db.migrate`). `service.hideAccount` hides and stops tracking; `listAccounts` leaves hidden ones out, so they are never listed or re-added; new messages naming them stay `untracked`. "Hidden accounts" card → `unhideAccount` (stays off). | `db.ts`, `AutoLogAccountsScreen.tsx` |

Known trade-off: an unknown small bank whose account shares its last 4 digits with another account and never shows a balance is treated as evidence. The user can still see it from its own messages once one shows a balance.

## 6. Storage
- **On device (encrypted):** events (masked text for review), accounts (incl. `hidden`, `nickname`), rules, templates, merchant prefs, feedback (incl. `undo`). Old noise pruned after 180 days. Schema version 3 (columns added on open by `db.migrate`, nothing dropped).
- **Server:** `autolog_profiles` — enabled, setup/last-active/signed-out timestamps, tracked accounts as `{bank, bankCode, last4, kind}`.

## 7. Limits and constants (`matching.ts`)
Discovery: last 90 days, max 5,000 SMS. Recovery: gaps up to 30 days (longer → Learn only). Same message delivered twice: 2 s (email repost 60 s). SMS ↔ email identity window 48 h; same reference matches up to 30 days. Transfer window 15 min.

Remembered "own transfer" notes saved from a review (`ledger.saveSelfTransferRule` → `transferRulesStore.addRule`) also work offline: they are saved on the phone, queued, and sent before the expenses that point to them (`TXN-003`, `OFL-001`).

## 8. Tests
- `tests/autoLogEmail.test.ts` — email source: parser, identity scoring, every multi-source scenario from the email spec.
- `tests/autoLogParser.test.ts` — pure parser + matching rules.
- `tests/autoLogAccountIdentity.test.ts` — `AUT-005`: sender roles, bank aliases, non-bank evidence (no double count), cleanup of old accounts, "Not my account".
- `tests/autoLogImprovements.test.ts` — `AUT-006`, `AUT-007` (category memory, Undo), Discovery batches and rollback, recommended accounts, nickname, Autostart "Done", weekly summary.
- `tests/autoLogHelpers.test.ts` — merchant keys, history category, week start and summary text, Autostart guide per phone maker.
- **Native (Kotlin):** `modules/arthik-autolog/jvm-test/src/test/...` — `FinancialFilterTest` (12 tests: bank SMS kept; personal, OTP, no-money and blank messages dropped; bank email kept despite an OTP footer; security mails dropped; email app allow-list). Run with `npm run test:native` (needs a JDK on `JAVA_HOME`; the first run downloads Gradle and Kotlin). The module itself is unchanged.
- `tests/autoLogFlows.test.ts` — the real `db.ts`, `engine.ts`, `service.ts`, `reviews.ts` running against Node's built-in SQLite (`node:sqlite`, Node 22+). Native module, ledger, server and notifications are test doubles from `tests/helpers/autoLogTestEnv.ts`. Every trust rule in spec §47 has a test.
- Not unit-tested: the rest of the Kotlin module (queue file, multi-part SMS joining, email notification reading, inbox paging, headless start). Testing them needs the logic moved out of the Android classes, which is a native change (new APK), so it waits for an APK release the owner approves. Also the React screens — test those on a device. In dev builds the Center screen has **Developer test tools** that push fake events through the real pipeline.

## 9. Email notifications (v2.1)

**Why:** some banks / cards send an email but no SMS. SMS must not be mandatory.

**How it works:** email apps (Gmail, Outlook, Samsung Email, Yahoo Mail, Proton Mail, Spark, Zoho Mail) show a notification for each new email. The existing notification listener reads those notifications — sender, subject, preview — only when the user turned on email detection (`meta.email_enabled` + native `email_enabled`). No inbox access, no history.

```
Email app notification ─► PaymentNotificationListener.onEmailNotification
   (email switch ON? group summary? FinancialFilter.isFinancialEmail)
        ─► queue {type:'email'} ─► service.processQueue ─► engine.processEmail
             parseEmail (advice sentences like "never share your OTP" removed first)
             ─► noise filter ─► non-bank company? evidence only (AUT-005)
             ─► rules ─► account (bank: exact key · provider/unknown: tracked last 4 if unique; provider/unknown never log alone → review, AUT-001)
             ─► findIdentity(sms + email)
                   match ─► merge as a source (or take over a waiting notification / pending item)
                   ambiguous / weak ─► Pending Review "Might be a duplicate"
                   none ─► not a known bank name (provider / unknown)? review · no account? review · type rules ─► log
```

**Identity scoring** (`matching.ts`): same reference → 100 (any delay ≤ 30 days). Otherwise: amount + direction = 1, same last 4 = +2, same merchant = +2, same day = +1, within 30 min = +1, window 48 h. Different last 4 / merchant / reference → never. Same source → never (without reference). Score ≥ 3 with exactly one candidate → merge. Two or more ≥ 3 → ambiguous. Only weaker candidates → review (no silent duplicate, no arbitrary merge).

**SMS also checks emails:** a bank SMS that arrives after an email joins that transaction (and the other way round).

| File | Email part |
|---|---|
| `FinancialFilter.kt` | `EMAIL_APPS`, `isFinancialEmail` |
| `PaymentNotificationListener.kt` | `onEmailNotification` |
| `EventQueue.kt`, `ArthikAutoLogModule.kt` | `email_enabled` switch |
| `parser.ts` / `senders.ts` | `parseEmail`, `extractTxnTime` / `resolveEmailSender` (funds and insurers are `third_party`, never a bank email) |
| `matching.ts` | `identityScore`, `decideIdentity`, `IDENTITY_WINDOW_MS` |
| `engine.ts` | `processEmail`, `findIdentity`, email checks in `processSms` |
| `service.ts` | `setEmailEnabled`, `isEmailEnabled`, `emailSupported`, queue type `email` |
| `screens/autolog/AutoLogEmailScreen.tsx`, `components/autolog/EmailSourceInfo.tsx` | UI |
| `tests/autoLogEmail.test.ts` | Email parser, identity rules, every multi-source scenario |

**Limits:** only what the email notification shows (long emails are cut by the email app); emails whose notifications are muted are not seen; no historical email discovery (old emails are never read).

## 10. Known limitations (MVP)
- Formats read since 16 Nov 2026 (AL-01..AL-09, `tests/autoLogParser.test.ts`): loan account vs paying account, "Rs.450 Dr./Cr.", "Rs:200.00", Axis "UPI/P2M/ref/payee", card "spent ... on X", "reference number is", bank channel prefixes in names.
- Still not read: foreign-currency spends (go to review). UPI Lite / alerts without an account number are logged only when the user has exactly one account of that kind at that bank (`AUT-006`); otherwise they ask "Which account?". ATM withdrawals and investments are logged as normal expenses.
- Android only. iOS has no SMS access.
- Bank SMS formats vary; unknown formats go to review and are learned from user answers.
- Transfers are detected only when both accounts are tracked.
- Some OEMs (Xiaomi, Oppo, Vivo, Realme) also need "Autostart" enabled; Android cannot open that OEM screen directly, so the Center shows the maker's steps and opens Arthik's App info.
- Feedback ("Report a problem") is stored on device only; no upload.

## Entry time (`WAT-002`)

A logged transaction is saved with the time of its bank message (`created_at = occurredAt`, never in the future), also when it is processed or approved days later. The money order uses this time.
