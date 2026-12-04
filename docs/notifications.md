# Notifications — product spec

Single source of truth: [`src/lib/notificationPolicy.ts`](../src/lib/notificationPolicy.ts) (pure, unit-tested in `tests/notificationPolicy.test.ts`).

## Principles
1. **Relevance over volume.** A notification must tell the user something they cannot already see on the screen in front of them, in one short specific line. No emoji, no shouting.
2. **Deliver every necessary notification.** Notifications are scheduled when their domain trigger is met (morning Gullak reward / carry cover, evening recaps, or evening nudge). They are not artificially dropped or limited to one per day if both morning and evening messages are relevant.
3. **Never nag.** The evening nudge exists only on days with nothing logged, and goes quiet after 3 evenings without the app being opened.
4. **Be accurate.** Numbers come from what the user logged. When a user exceeds their limit, the Money Waterfall calculates in real time where the overspend is drawn from, and the alert states the breakdown explicitly: e.g. "₹300 over budget: ₹100 covered from Income, ₹200 drawn from Gullak" (or "covered from your Income" / "drawn from your Gullak").
5. **Own actions stay in the app.** Things caused by the user's action while the app is open (80% used, rollover, budget updated) go to the in-app bell only. The single exception is "over the limit" (silent banner).
6. **In-app bell layout.** Row times never repeat the date heading (`notificationTimeLabel`): "Just now" / "12m ago", then the clock time for today and yesterday, the weekday earlier this week, and "27 Oct" before that. The Notifications screen groups by date (Today, Yesterday, This week, This month, month names; `groupNotificationsByDate`). Only alerts (`budget_warning`, `budget_exceeded`, `pure_deficit_balanced`) show the unread dot. A message read on a later day shows the date in place of "today", "tonight", "yesterday" or "tomorrow" (`datedCopy`, display only), and a tray recap or reward saved into the bell keeps its delivery time. Inside a section, 3 or more "₹X added to your Gullak" (`savings_rollover`) messages, also with alerts between them, fold into one row that opens to show each one (`stackRepeatedNotifications`, `src/lib/notificationGroups.ts`). It shows the total, "₹750 added to your Gullak", with "3 savings, 20 to 25 Nov" below (`stackCopy`; the count only, if one amount is unknown). **Budget alerts show the amounts of now** (`budgetAlertView`, `src/lib/budgetAlertView.ts`, display only): a "budget crossed" alert is saved once, so after an edit, delete or money back its text is rebuilt from that day's record (or the one finished week / month) and the money waterfall; a day under budget again says "Back within 1 Dec's budget". The saved alert does not change. A running or split week / month, and missing data, keep the saved text. Old "limit" / "allowance" words show as "budget". The badge is red only when Gullak paid or nothing covered the overspend, else orange. **Clear all** has no dialog: the list hides and the real clear waits 5 seconds in the Undo bar (leaving the page or the app ends the wait; a message that arrives meanwhile stays). "Mark all as read" shows only while something is unread. Nothing is removed or hidden for good; alerts, recaps and every other type always stand alone.

## Why the evening nudge matters (domain rule)
In Budget Mode an empty day is a *full-allowance* day: the whole allowance rolls into the Gullak at midnight. Not logging inflates the Gullak, so for Gullak users the nudge is about accuracy, and its copy says so.

**Interaction with Automatic Logging**: If an expense is logged automatically (from a bank SMS or bank email alert) while the app is closed, it is recorded as a transaction at once. Because an expense is recorded for today, tonight's 20:30 evening nudge is cancelled/omitted and rollover accounts for the real spent amount (e.g. ₹349 spent out of ₹500 saves ₹151, not ₹500), so the Gullak is never falsely inflated.

## Matrix
| Moment | Pure Mode (no Gullak) | Gullak, daily | Gullak, weekly / monthly | Channel |
|---|---|---|---|---|
| 20:30, nothing logged today (today + next 2 evenings, then silence) | "Nothing logged today — Add today's spends…" | "…If you spent nothing, ₹500 goes to your Gullak tonight." | "…Keep this week/month's balance accurate" | Reminders |
| 08:30 next morning, only if today was logged and ended with a real saving | – | "₹320 saved yesterday — Added to your Gullak. (7-day streak.)" | – | Gullak updates |
| 08:30 on start day of carry-funded period (CAR-001 Mode B) | – | "Today's ₹X budget is funded from your carried balance. ₹Y left." (gap: "₹X funded from carry. Add ₹Y…") | Weekly: "This week's ₹B is funded from your carried balance. ₹R left." (gap: "₹F funded from carry. Add ₹G to complete this week's budget.") · Monthly: "This month's …" | Gullak updates |
| 08:30 on the first day / week / month carried money no longer funds the budget (CAR-001) | – | "Carried money has run out — From today your ₹500 daily budget is no longer covered… Add ₹500 today to fund it." | Same once, weekly/monthly wording | Gullak updates |
| Sunday 19:00 (≥ 3 expenses that week) | "This week: ₹4,820 spent — Food led with ₹1,900, 12% less than last week" | "…5 of 7 days under budget, ₹850 added to your Gullak" | weekly: "Week wrap: ₹5,200 of ₹7,000. ₹1,800 left…" | Recaps |
| Last evening of month 21:00 (≥ 6 expenses) | "October: ₹32,400 spent — Top: Food ₹9,800, 61 transactions" | "+ ₹4,150 added to your Gullak" | monthly: "October wrap: ₹X of ₹Y" | Recaps |
| Crossing the budget (in app) | – | "Over today's budget — ₹X over budget: ₹A covered from Income, ₹B drawn from Gullak." | "Over this week's / month's budget" | Budget alerts (silent banner) |
| Spending exactly the limit (in app, same alert slot) | – | "Today's budget is used up — ₹500 spent of ₹500. Nothing left for your Gullak today." (never "₹0 over") | "This week's / month's budget is used up — … Nothing left for your Gullak this week / month." | Budget alerts (silent banner) |
| 80% used (in app) | – | in-app bell only | in-app bell only | – |
| Next-day rollover, scheduled budget applied (in app) | – | in-app bell only | in-app bell only | – |

Recap "added to your Gullak" (`NOT-001`): only finished days and finished budgets are counted. Today's leftover is not
counted, because it reaches Gullak at midnight.

Alerts saved before this wording (old "₹0 over" text) are rewritten once on the phone with the same new text (`fixLegacyZeroOverCopy`, notification store `version: 1` migrate). Real overspends and every other notification are left as they were.

Tapping: nudge → Add Expense; recaps → Insights; Gullak / budget alerts → Savings (Home if Budget Mode is off). In the in-app bell a budget alert opens History at its day (both modes).

### Carry-Forward Drawdown Notifications (`carry_cover` — CAR-001)
When a user switches cadence using Allocation Mode (CAR-001 Mode B), notifications keep them informed on the first day of each funded period:
- **Daily:** Sent at 08:30 on each funded morning (`carryCoverCopy`).
- **Weekly / Monthly:** Sent at 08:30 on the first calendar day of each funded week (Monday) or month (1st of month) (`periodCarryCoverCopy`).
- **Fully Funded Period:** e.g. *"This week's ₹5,000 is funded from your carried balance. ₹10,000 left."* (Monthly: *"This month's …"*).
- **Partial Gap Period:** e.g. *"₹2,000 funded from carry. Add ₹3,000 to complete this week's budget."* (Monthly: *"This month's …"*).
- **Funding-Ended Notice (once):** On the first day / week / month that carried money no longer funds the budget (the day after remaining carry reaches ₹0), ONE message is sent at 08:30: *"Carried money has run out — From today your ₹500 daily budget is no longer covered by carried money. Add ₹500 today to fund it."* (weekly: *"…From this week your ₹5,000 weekly budget … Add ₹5,000 this week to fund it."*, monthly: *"this month"*). Copy: `carryEndCopy`; built by `buildCarryEnds` from the last funded day/period; id `carry_end_${date}`.
- **In the bell:** a delivered message is kept in the in-app bell (type `carry_cover`, coins icon, tap opens Home).
- **Then Silence:** After that notice no more carry notifications are sent, and none on non-start days. Old "add on top" switches have no end notice. Uses channel `gullak` and unique ID `carry_${periodStart}` for funded periods.

### Pure Mode Deficit Balanced Notification (`pure_deficit_balanced` — PUR-001)
When the user switches from Pure Mode to Budget Mode while in deficit ($R < 0$), an inbox notification is posted to the in-app bell:
- **Title**: *"Pure Mode deficit balanced"*
- **Message**: *"You spent ₹{D} more than you had in Pure Mode. We added ₹{D} to Total Income so everything is balanced."*
- **Stable ID**: `pure_deficit_${dateStr}_${D}` (ensures idempotency across multiple sync passes).
- **PUR-002**: a pool left at a switch to Pure Mode moves to Gullak and sends no notification. There is no "Welcome back" amount message any more.
- **Calculation fix (one time):** if the 2026-11-28 recalculation changes the Gullak number, the bell gets "We fixed a calculation" with the old and new amounts.

### Scheduled Mode Switch Notifications (`PUR-003`)
When toggling between Pure Mode and Budget Mode, the switch takes effect tomorrow and an inbox notification confirms the schedule:
- **Scheduled Budget Mode**:
  - **ID**: `scheduled_budget_mode_${tomorrow}`
  - **Title**: *"Smart Budget & Gullak scheduled"*
  - **Message**: *"Smart Budget & Gullak will activate tomorrow at 12:00 AM. Today continues in Pure Mode."*
- **Scheduled Pure Mode**:
  - **ID**: `scheduled_pure_mode_${tomorrow}`
  - **Title**: *"Pure Mode scheduled"*
  - **Message**: *"Pure Mode will activate tomorrow at 12:00 AM. Today's budget and savings will finish normally."*
- **Same-Day Reversal (`removeNotification`)**: If the user flips the toggle back on the same day, the pending notification is cleanly removed from the store and inbox, leaving zero contradictory notices.

## Automatic Logging: money from someone who owes you (`SPL-005`)
When Automatic Logging logs a credit (while the app data is loaded) and the sender's name matches a person who still owes money, the "✓ ₹X logged" notification asks "Name owes you ₹Y. Is this their payment? Tap to answer." instead of the plain "Income" line. Name and amount are checked first, then name only. Tapping it opens the transaction, which offers "Yes, settle it". When the app data is not loaded (app closed) the normal notification is sent and the transaction screen asks the same question. Arthik never settles by itself. If "income" was remembered for that sender, such a credit is no longer logged automatically: it waits in review and the "needs review" notification asks the same "Name owes you ₹Y. Is this their payment?" question (SPL-005 point 7).

## Automatic Logging: choose a category from the notification
When Automatic Logging logs an **expense** with no known category, the "✓ ₹X logged" notification shows the user's **2 most used expense categories** plus **Undo** (Android's limit is 3 buttons; notifications cannot be swiped or dragged, so buttons are the way). Every other "logged" notification (known category, income, money-back question, no saved categories) shows **Undo** only (`AUT-007`).
- **Undo** (`autolog:undo`) removes that transaction without opening the app and keeps the message ignored so it is never logged again; a second tap does nothing. If it cannot be removed (offline with the app closed) the notification becomes "Could not undo. Tap to remove it in Arthik.".
- Tapping a button saves the category (only the category: `setTransactionCategory`), removes the notification and never opens the app. Tapping the notification body still opens the transaction.
- The top categories come from `pickQuickCategories` (`src/lib/quickCategoryPick.ts`: most used first, newest breaks ties, filled from the category list for new users, never income categories). `startQuickCategorySync` (`src/lib/quickCategories.ts`) saves them on the phone (`@arthik_quick_categories_<userId>`) so they exist while the app is closed.
- Buttons are registered as a notification category named from the set of category ids (`arthik-autolog-cat-<hash>`); button ids are `cat:<categoryId>`; the notification data carries `eventId` and `expenseId`.
- App closed or in background: background task `arthik-autolog-notification-action` (`background.ts`) runs `handleNotificationAction` (category or Undo). App open: the same handler runs from the notification listener in `App.tsx` and does not navigate. Running twice is harmless.
- No category buttons for income, money-back questions (SPL-005), an already known category, or when no categories are saved yet. If the save fails (for example offline) the notification becomes "Category not saved. Tap to choose it in Arthik." and the transaction stays in Review as "Logged, choose a category".
- The merchant is NOT remembered from a button tap (same default as the Review screen).
- **Lock screen**: the Automatic Logging channel is created with `lockscreenVisibility: PRIVATE` (amounts hidden on the lock screen). Android applies channel settings only when a channel is first created, so existing installs keep the user's own setting.
- **App Lock (`AUT-007` point 3)**: while Arthik is locked (app listener: `isLocked`; app closed: App Lock on, `isAppLockedNow`) a button changes nothing and the notification becomes "Arthik is locked · Nothing changed. Tap to open Arthik and do it there.".

## Automatic Logging: weekly summary
On the first check of a new week (weeks start Monday), Automatic Logging sends one notification about the week before: "Your week with Automatic Logging · N payments logged for you, M need your review." (or "Nothing to review."). It is also saved in the in-app bell (type `autolog_digest`, tap opens Automatic Logging). The first week after setup / the update only records the week; nothing is sent for an empty week or when notifications are off for that check. Channel: Automatic Logging. Code: `digest.ts`, `service.processQueue`, `notify.notifyWeeklyDigest`.

## How it stays true
Delivered recaps / Gullak rewards / carried money messages (`carry_cover`) are copied into the in-app bell (`archiveDeliveredNotifications`) only while someone is signed in, and Log Out clears the tray (`dismissAllNotificationsAsync`), so one account's amounts never reach another account's bell (SEC-01).
`notificationSync.ts` rebuilds the whole plan from the latest data (3 s after any expense / budget change, on app foreground, after login) and replaces the OS schedule; an identical plan is not rescheduled. Logging an expense therefore cancels tonight's nudge immediately.

## Channels (Android; users can mute each separately in system settings)
Budget alerts (high) · Reminders (default) · Gullak updates (default) · Weekly & monthly recaps (low). Created lazily. The old single MAX channel is deleted once on upgrade, together with the old repeating 20:00 reminder.

## Switch
Profile → Notifications toggle turns everything off (cancels the schedule) / on (asks OS permission if needed, rebuilds).
