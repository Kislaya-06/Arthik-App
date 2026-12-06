# Changelog

User-facing changes to **Arthik**, newest first. Format: [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
versions: [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Kept short on purpose (condensed on 21 Nov 2026). The full per-change detail — files, tests, rule IDs — is in git
history; performance / offline-safety / security work is recorded in [`docs/optimisation.md`](docs/optimisation.md),
design decisions in [`docs/adr/`](docs/adr/), money rules in
[`docs/ARTHIK_CANONICAL_RULES.md`](docs/ARTHIK_CANONICAL_RULES.md).

Each entry says whether it ships by **OTA** (JS only) or needs a **new APK**.

## [Unreleased] — OTA updates on 2.1.0 (JS only, no new APK)

- **Fix (OTA): Pending Review cards now clearly separate the amount from the payee name** (`AutoLogReviewScreen`) so they never run together (e.g. `₹46  Navi Limited` instead of `₹46Navi Limited`), with bolder amount hierarchy and clean multi-line alignment.
- **Fix (OTA): Home Weekly and Monthly cards now show the full week / month consistently after a mid-period switch**
  and use the same all-in-one formula as Daily (`Left = available − spent`, showing `"Budget used up"` when income
  covers spending past the budget, and counting earlier ended budgets only for what they paid so Gullak savings are
  never counted twice; `UX-005`, `INS-004`). The details sheet now shows `"From earlier balance"` when older money
  funded spending in the period, `All` keeps your active Weekly/Monthly remaining budget separate from unspent income,
  `Weekly guide` never exceeds the remaining monthly budget in the last 6 days of a month, cross-tab details sheets
  no longer show a stale daily budget (showing your active Monthly/Weekly budget context instead), `Month budget share` stays `On Track` within a partial month's fair weekly share, `"from income"` Gullak deposits reduce only that period's spendable income on Daily/Weekly/Monthly (never `All`) and appear as `"Moved to Gullak"`, shorter-period details sheets keep draws from earlier Gullak visible, and Insights matches Home's full Weekly/Monthly budget in a new account's first period (`BUD-009`, `INS-004`).
- **Change (OTA): the app opens a little faster.** The green start screen is shorter: a fresh download that matches your
  saved entries no longer redraws everything, and a budget update works your money out once instead of twice.
  Amounts are the same as before.
- **Change (OTA): Home, Savings and Insights respond faster when you come back to them.** The app no longer works out
  your budget and Gullak again when nothing has changed. Amounts are the same as before.
- **Fix (OTA): moving away from Home and back is light again.** The celebration made Home redraw on every tab change.
- **Change (OTA): the month button on History is as tall and round as Search and Filter**, with bigger text and a
  centred arrow.
- **Fix (OTA): the weekly / monthly renewal popup no longer repeats the saved amount** after the celebration showed it.
- **Addition (OTA): a celebration when your budget saves money.** On your first visit after a daily, weekly or monthly
  budget puts money in Gullak, two party poppers burst and confetti falls. It shows the amount and your streak, once.
  Your own Gullak deposits never start it.
- **Change (OTA): Home opens on your budget tab** each time you open the app. The dot under that tab is gone.
- **Change (OTA): on the other tabs the circle shows your top category** and its share of that spending.
- **Change (OTA): the four Home tabs follow one rule.** Your budget tab and All show what is left.
  The other tabs show what you spent, with a guide or your daily average. No more estimated budgets (`UX-005`).
- **Fix (OTA): Automatic Logging keeps the time of the bank message**, also when an entry is saved days later.
- **Fix (OTA): new income no longer goes into Gullak.** Income you add stays income. It does not refill what Gullak
  paid for a spend logged earlier, even on the same day or when you date it in the past. Gullak grows only from unspent
  budget and your own deposits (`WAT-002`). Older Gullak and income amounts are worked out again; the total is unchanged.

### Changed (Insights)
- **Old weeks, months and years stay true in Pure Mode (OTA)**: each one is judged by the budget it had. Turning Budget Mode off no longer hides "₹200 over" of last
  week, the budgets of a week with a switch, or "X of Y months kept within budget". Custom date range does the same (`INS-004`, `INS-012`).
- **"Safe" is only what you can spend now (OTA)**: a daily budget shows today ("₹60 left of ₹100 today"), a weekly budget on the Monthly tab shows this week. Money that older days
  left is in Gullak and is no longer called safe (`INS-001`).
- **Cash Flow counts a budget when you get it (OTA)**: a monthly ₹3,100 that starts on 4 December is ₹3,100 in on that day, also when you end it early. Yearly inflow, net saved
  and best / tightest month can change because of this. Your balance and Gullak do not change (`INS-006`, `INS-011`).
- **Best streak for every budget (OTA)**: a weekly or monthly budget now counts weeks or months in a row (`INS-011`).
- **Tiles keep their place (OTA)**: Gullak is always the second tile. Without a budget the same place shows "Money in". The month budget share has its own tile, and a monthly budget's savings
  also show in the week it ended (`GUL-002`, `INS-002`).
- **A short line says what changed (OTA)**: "Switched to weekly on Fri" above the budgets of that week or month (`INS-004`).

### Changed (Ledger)
- **A clearer Ledger (OTA)**: one simple row per person with what they owe. Tap a person to open their own page: expenses and payments are in one list by month,
  with category icons and "Settled", "₹500 left" or "Not paid yet". The settle button is at the bottom. When nobody owes you, the card says
  "All settled up", not ₹0. No amounts or rules changed (`SPL-002`). The "What's new" tour points to it.

### Fixed (Insights)
- **No false "Over budget" (OTA)**: a week or month without any budget (Pure Mode, or before you joined) is no longer judged against a budget of ₹0 (`INS-004`).
- **Right days after a night (OTA)**: when the app stays open and the day or week changes, days left, the safe amount per day and the weekly chart are now right. Insights also
  refreshes when you come back to it on a new day (`INS-001`).
- **No budget money from before you joined (OTA)**: an old entry from before sign-up no longer adds budget money to that week, month or year. Sign-up just
  after midnight counts from your own day. Inflow in Yearly can be lower because of this. Your balance and Gullak do not change (`INS-004`, `INS-006`).
- **Old weeks and months keep their own budget (OTA)**: after a switch, a week you had on a daily budget is no longer measured with your new monthly budget, and
  its saved days no longer read "0 Saved Weeks" (`INS-002`).
- **One answer for a monthly budget (OTA)**: the Weekly tab no longer says "Healthy pace" when the top card says you are over the week's part (`INS-002`).
- **Cash Flow adds up (OTA)**: the monthly chart also counts entries dated before you joined, like the top card. Only the budget starts on the day you joined (`INS-006`).
- **Fair "Higher than usual" (OTA)**: for a new user the average leaves out the weeks and months before the first day of your history (`INS-014`).
- **Small words (OTA)**: on Saturday the weekend average counts only Saturday, a finished month or year no longer says "so far" or "in progress", and an empty year says that nothing was logged.

### Fixed (Offline entries, budgets and Automatic Logging)
- **Offline changes stay (OTA)**: an entry or category you delete or edit offline no longer comes back after a restart. An edit or delete made
  while the entry is still being saved is kept. Retry on an unsaved edit now really saves it. An entry in a category you made offline keeps that category (`OFL-001`).
- **Right budget for past days (OTA)**: a past expense uses the budget of its own day, not today's. Days you chose not to count, and
  Weekly, Monthly or Pure Mode days, no longer get a daily budget or add money to Gullak (`INS-004`, `ROL-004`, `HEA-002`).
- **Money back (OTA)**: after a refresh your budget uses the amount after money back, so there are no false over-budget alerts (`SPL-003`).
- **Gullak (OTA)**: a deposit you deleted no longer comes back. From this update on, the same is true when you delete it on another phone. A deposit added while the app loads is kept.
- **Weekly and Monthly history (OTA)**: finished weeks and months are now saved to your account, so they are there on a new phone.
- **Your settings (OTA)**: changing your name no longer brings back an old budget, and a budget of ₹500 that you chose stays ₹500 (`HEA-001`).
- **Automatic Logging (OTA)**: a bank SMS that arrives late is no longer logged twice (`AUT-001`).
- **Notifications (OTA)**: messages about carried money, such as "Add only ₹200 today", are now kept in the bell too (`CAR-001`).

### Added (Budget switch)
- **A simpler budget switch (OTA)**: all six switches between Daily, Weekly and Monthly use one short sheet. Start tomorrow, or on
  Monday or the 1st. If the new budget starts inside a week or month, give it an amount for only the days left or the full amount. Choose where
  the money left goes. Your running budget stays until the switch starts, Savings shows what is planned with real dates,
  and you can cancel before it starts, also offline. A high amount now only warns (`BPR-002`).

### Fixed (Budget switch)
- **Carry forward counted twice (OTA)**: when a week or month ended by itself right before a switch with "Carry forward", its leftover went to
  Gullak and was carried too. It is now only in Gullak. If this happened to you, your total can become lower by that amount (`CAR-001`).
- **Right numbers after a budget switch (OTA)**: when you change the budget in the middle of a week or month, Insights shows
  the running budget alone. A weekly budget has the same amount as on Home. A new card lists every budget of that week or month with its
  days, spending and amount. Days with no budget no longer count against one. Charts, Yearly
  and Custom date range share a budget that started in the middle over the days it really had. Home no longer says "Over budget" by mistake after a switch from Weekly, Monthly
  or Pure Mode to Daily: older money that paid Pure Mode days shows as "Budget + other money". Your balance and Gullak do not change (`BUD-009`, `INS-001`, `INS-004`, `INS-007`).

### Changed (Notifications)
- **Notifications (OTA)**: "Clear all" can be undone for 5 seconds, and "Mark all as read" shows only when something is unread.
  An over-budget alert shows that day's amount of now, also after you edit an entry or get money back, and opens that day
  in History. It is red only when Gullak paid or nothing covered it, else orange. Folded Gullak savings show their total.
  Older alerts say "budget", not "limit". No calculation changed.

### Changed (Words)
- **Plain words everywhere (OTA)**: brackets, arrows, dots and technical words are gone from budget changes, dialogs, Insights,
  splits, notifications, help and Automatic Logging. A scheduled budget now says "Weekly, ₹300" and, on the next line,
  "Takes effect tomorrow, Fri 4 Dec". Entries that could not be saved say why in plain words.
  Review buttons read "Save ₹500 as income" and "Settle ₹500 with Rahul" (`SPL-005`), and the income that balances a Pure Mode
  deficit is called "Balance added for Budget Mode" (`PUR-001`, older entries keep their note). No calculation changed.

### Changed (Savings)
- **Savings history (OTA)**: a day in Pure Mode says "No budget" and what you spent, not "Untracked". No calculation changed.

### Changed (Home)
- **Steady Home card (OTA)**: the card keeps one height on All, Daily, Weekly and Monthly, so Recent Transactions no longer
  jumps. The Gullak row shows on every one of them, and money taken from Gullak is always the line under the amount. No calculation changed.
- **Easier to read switches (OTA)**: the words in All / Daily / Weekly / Monthly and every similar switch are bigger. They
  were drawn smaller than planned on Android.
- **Home (OTA)**: what friends owe you is only in the Ledger, and the Ledger button has no red dot. The Gullak row says what is in your Gullak
  and what tonight adds ("₹4,200 in Gullak, +₹140 tonight"). In Recent Transactions the date is under each amount
  again, without day headings, and row icons line up with the headings (History and category pages too). No calculation changed.

### Changed (Add Transaction)
- **Add Transaction (OTA)**: the note is the last row of the details card. "Enter an amount" opens the keypad, and
  picking Cash, UPI or Card keeps it open. The category picked for you is listed first. A new entry uses the way you
  last paid for that category until you tap another. The "Paid via" heading is gone.

### Changed (Categories, budget sheets, sign-in, Automatic Logging, Help)
- **Categories (OTA)**: a used category can be deleted after moving all its entries to another category of the same side
  (`CAT-002`, only the category changes). The picked colour ring shows on AMOLED. Save stays at the bottom.
- **Budget sheets (OTA)**: Change budget is a plain sheet like Deposit. The switch sheet asks one question; details are
  under "How this works".
- **Sign-in and setup (OTA)**: errors show under their field, Log In sits above Google, names allow 30 characters,
  setup has no progress bar or avatar, the onboarding slides draw real features, and an empty Home says "Add your first expense".
- **Automatic Logging (OTA)**: "Learning" and "Catching up" instead of Discovery and Recovery, shorter setup steps with
  "Learn more", no long dashes, and two category buttons on review rows that only miss a category.
- **FAQ (OTA)**: shorter answers; streak colours are drawn as dots.
- **Unsaved entries (OTA)**: the banner opens a list; each entry can be retried or discarded on its own.

### Added
- **Clearer Insights (OTA)**: the weekly chart has a dashed line at your daily budget (Daily budget only), so a day over it is seen at once.
  Both day counts on the page are the same. A low "months kept within budget" score has no green tick. Spending without a
  category is called "Uncategorised", not "Others". Custom date range shows the same category pills as Insights. No totals changed.
- **Category page with 6 months (OTA)**: a category opens with a plain card, a bar for each of the last 6 months and a line at your average
  month. Tap a month to see its entries (`INS-013`).
- **Year story with drawings (OTA)**: every slide now fills the screen with a drawing of your own numbers: month bars, category bars, a dot for
  each visit, your no-spend days, your best month, a filling Gullak and a short recap. The coin on the Gullak pig now
  shows a correct ₹ sign everywhere in the app.
- **Calmer Notifications (OTA)**: the unread dot shows only on money alerts. Three or more daily Gullak savings
  in one date section fold into one row, also with alerts between them. A message read on a later day shows the
  date instead of "today" or "yesterday". Nothing is removed.
- **Cleaner Ledger (OTA)**: the people of a group sit in one card with lines between them. The paid-back bar and its
  "back of" line show only after some money has come back. No numbers changed.
- **Simpler Savings (OTA)**: the Gullak card now looks like the Home card: your total in big type, what you saved and deposited this month, and the Deposit button. Your budget and "Change" are one line under it. Best streak is in the Streak Calendar.
- **Calmer Savings history (OTA)**: a day over budget is a grey "₹0 Saved". Red shows only when money left your Gullak ("-₹31 From Gullak"). Every row has an icon, a deposit says "Manual deposit" once, and older entries load as you scroll ("See More" is gone). Balances did not change; a week or month total in the history now takes away only money that came from Gullak.
- **Deposit to Gullak looks like the other sheets (OTA)**: a plain bottom sheet with a violet icon, shorter text and bigger keys.
- **Bigger keys (OTA)**: number keys in the Deposit, Budget and Not enough balance popups are 48dp, the same as Add Transaction.
- **Clearer "Not enough balance" (OTA)**: when an expense is bigger than your balance, the sheet says once what you have and what to add, with the exact amount already typed. The warning icon, repeated lines and Cancel button are gone, and it looks like the Deposit sheet. Fixed: for an edited or past-day expense it no longer says your balance is ₹0. Same rules.
- **Fits small and normal screens (OTA, fix)**: on Add Transaction Cash / UPI / Card show above the keypad (48dp keys, tighter
  gaps), and pressing "Choose a category" closes the keypad. On narrow phones tab names are never cut (icons only when
  they cannot fit), and the Gullak line on Home and the Gullak filters shrink to fit.
- **Switches, popups and fills stay correct (OTA, fix)**: after a slow screen load, popups could turn invisible and block taps, and switches, FAQ arrows, the category ring and the Insights top card could show an old state. The History swipe row and the Home ring are fixed too.
- **Selected pill stays visible (OTA, fix)**: after a slow screen load, the green selected pill could disappear on Home,
  History, Savings and Insights. It now stays on the selected option.
- **Tab bar shows only the open tab (OTA, fix)**: after a slow screen load, an old tab could stay highlighted next to
  the real one. The tab capsule now always follows the open tab.
- **Calmer Home (OTA)**: the greeting is one line, so more transactions fit. The Pure Mode card now looks like the Budget card. The details sheet hides ₹0 rows.
- **Insights match Home on uncounted days (OTA, fix)**: a past daily-budget day that the app never counted (no record) is
  now ₹0 in Insights too, so past budgets and yearly Inflow can be lower than before (`INS-004`).
- **Same words and layout everywhere (OTA)**: the app says only "budget" and "balance" (no more allowance, vault, pool or
  daily limit), the savings pot is called "Gullak", the ₹ sign has one style on big amounts, and History and Savings
  headers are as tall as Home and Insights.
- **Shorter Insights (OTA)**: every insight is now a small tile with its number first, two in a row, with a ring or an icon.
  Highlights, Savings & Gullak, Habits and Others & Gullak are one section, "Highlights". Nothing was removed: the same
  facts, numbers and taps. Custom date range uses the same tiles.
- **Expense Detail starts with the name (OTA)**: the note (or the category) and the amount are on top. Date, time and
  payment are one row of small columns. The time is new here.
- **Categories in two rows (OTA)**: Add Transaction shows about twice as many categories without scrolling.
- **Background comes to rest (OTA)**: the moving light at the top and the wave on the filled card play when a screen opens
  and are still after 6 seconds. An idle Home, History or Insights now draws no frames, which saves battery.
- **Save says what is missing (OTA)**: "Enter an amount", then "Choose a category", then "Save ₹250".
- **Shorter funding card (OTA)**: Expense Detail says each source of the money once, in one line. No numbers changed.
- **Expense Detail (OTA)**: the Edit, Split and Delete buttons sit at the bottom of the screen.
- **History month jump (OTA)**: a button in the History header names the month you are looking at. Tap it to go to
  any month that has entries. The "What's new" tour points to it.
- **Totals for search and filters (OTA)**: with a search, category or filter on, History shows how many entries match,
  what was spent and what was added (the same amounts as the day headings).
- **Easier History rows (OTA)**: the time moved under the name, so the right side is only the amount. Gullak rows show
  their time too.
- **Filters in History (OTA)**: a new button next to search filters by type (expenses, income, split, money back, own transfers, Gullak), amount (up to, between, or your own minimum and maximum), date (today to this year, or your own dates) and how you paid, and can show the oldest first. You see how many entries match before you apply. Active filters show as chips you can remove one by one.
- **Slide to confirm (OTA)**: a Gullak deposit, marking money as paid back, and changing the budget type now need a slide, so a stray tap cannot move money. Saving an expense is still one tap.
- **Same space between buttons everywhere (OTA)**: buttons that sit together now have one gap on every screen and popup. Expense Detail shows Edit, Split and Delete as one group. Icons on green buttons are now dark in Dark and AMOLED.
- **Insights you can read at a glance (OTA)**: the top card is now a soft coral card that fills up as you use your budget, with the percent and the amount left on it (a plain card without a budget). Below it, four tiles show one number each: days left with the safe daily amount, Gullak savings, largest purchase and expenses logged. The Monthly tab has a new "Daily Spending" calendar that shades each day by how much you spent; tap a day to open it in History. Categories are now colour pills that match the chart. "Largest purchase" moved from Highlights to its tile. Same calculations. ADR 0027; the "What's new" tour shows the card and the tiles.
- **Richer colours in Dark and AMOLED (OTA)**: Insights has one bright coral card with plain tiles whose numbers are blue, violet and amber. On AMOLED the page stays pure black, and cards, pills and borders stand out from it. Light gets the same coral card.
- **Moving wave (OTA)**: the edge of the filled cards (Insights) drifts slowly like water when the screen opens. Text stays still. It stops when the screen is not in view or "reduce motion" is on.
- **Straighter layout (OTA)**: lines between transactions run the full width, a Gullak amount without a time is centred in its History row, "See all" on Home meets the edge of the list, and the Smart Budget card on Profile lines up with the cards below it.
- **Budget left on Add Transaction (OTA)**: in Budget Mode, one line under the amount shows what stays of today's (or this week's / month's) budget while you type ("₹110 left today", or "₹50 over today's budget" in coral). New expenses only.
- **Shorter Savings screen (OTA)**: the Daily / Weekly / Monthly Allowance card is gone, because Home already shows the same numbers. Your budget and its "Change" link stay on Savings, and a budget change that starts tomorrow still shows below it with a cancel button. The "Auto-save unspent" switch was the same switch as Smart Budget & Gullak on Profile, so it is now only there. No numbers changed.
- **Swipe-delete without a popup (OTA)**: in History, tapping Delete after a swipe no longer opens a dialog. The red fills the whole row, the row slides out and folds away, and an "Undo" bar stays for 5 seconds. Nothing is deleted until the bar goes (or you leave the app). If the delete would leave spending uncovered, the row stays and "Add Income First" shows as before. Detail screens still ask first.
- **Popups no longer bounce (OTA)**: dialogs (like "Delete Expense?") now fade and grow in smoothly and stop, instead of springing past their size and back. Bottom sheets and popups slide in and settle without a wobble. Same buttons, same taps.
- **Long amounts no longer squeeze row titles (OTA)**: in History / Home rows a very large amount now shrinks to fit on one line instead of pushing the title away, and screen readers also hear "income" or "expense" and the time. Same numbers, same taps.
- **Easier to read, calmer look (OTA)**: small labels are normal text instead of capitals and most dot-joined lines are gone. Grey text is darker on Light and brighter on Dark / AMOLED. Mint is kept for buttons, selected options and money in. Savings has one main button (Deposit to Gullak), "Change" is a link, and Profile text is shorter. Bold is kept for big amounts and main buttons; rows, labels and tabs are lighter. Big amounts are slightly tighter, card corners match on every screen, and "Your <year> in Arthik" is a normal card, so Insights has one coral card. Statuses, dates and notes ("11% saved", "Over Limit") are plain text; only things you can tap look like pills. Same numbers, same taps (ADR 0026).
- **Less "AI-looking" text (OTA)**: emoji are gone from titles ("Welcome back", "You're up to date", "Password updated"), and long dashes in messages and notifications became normal sentences or colons. Same screens, same numbers.
- **Clearer Home card (OTA)**: in Budget Mode the card now says each number once. "Left today" with one bigger amount, then Spent and Budget ("Budget + income" when money came in), without + / − signs and without the "of ₹250 daily allowance" line. A line under the amount appears only for news, like "₹276 taken from Gullak" or "Budget used up". Over budget is a darker, easier to read red. With a weekly or monthly budget the daily target shows once, beside what is left. The boxes and arrow circles are gone. Pure Mode keeps its layout. Same calculations.
- **Calmer Savings, History and Detail screens (OTA)**: only the Gullak card on Savings is violet. Group headings are normal text ("This week", "Yesterday, 1 Dec") instead of capitals, as are the Add Transaction labels (Category, Paid via) and Funding source. History subtitles use commas on one line ("Food & Drinks, UPI, split"). Insights donut, bars and dots use softer colours. Expense Detail has a smaller icon, no "EXPENSE" tag, and shorter funding text. Text and layout only, no numbers changed.
- **No more star-sparkle icon (OTA)**: the sparkle icon is gone from the whole app. Saved days now show a check mark, Gullak notifications show the Gullak icon, "Paid from Income" shows a coin hand, the update popups show a download arrow, the "Budget Modes" help topic shows sliders, the AMOLED theme option shows a phone, and the decorative sparkles on the welcome screens and buttons were removed.
- **New icon look everywhere (OTA)**: category, Gullak, insight, notification and empty-state icons are now a dark icon on a soft solid colour with rounded corners, the same on Light, Dark and AMOLED, instead of glossy discs. A transaction always shows its category icon instead of the first letter of its note. People in the Ledger keep their letter in a circle. On Insights, a faded category like Entertainment is now clearly purple in the chart and pills too, like its icon. Same saved category colours and sizes.
- **Insights reads like a bank app (OTA)**: no more dot-joined lines ("1033% vs same days last month · ₹1632/day avg"). The key number now sits on the right of each row (Largest purchase, Top category, Small spends, Best month …) and the name on the left; the hero shows the comparison on the left and the daily average on the right. Comparisons now show + or − ("+1033% vs last month"). Shorter labels everywhere ("Money runway: About 178 days", "Habits", "Highlights"). Text and layout only, no numbers changed.
- **Insights consistency and shorter text (OTA)**: every section heading on Insights now has the same space above it (Cash Flow / Spending Flow were twice as far). The Weekly / Monthly / Yearly pill now sits at the same height as Home's pill, so switching tabs no longer makes it jump. Long lines became short ones ("On track: ₹733/day safe pace, 30 days left.", "₹21,986 left of ₹25,250 · incl. ₹17,500 income", "Under budget · +₹1,200 saved to Gullak."). In the date picker, Cancel and Done are the same width. Text only, no numbers changed.
- **Insights layout (OTA)**: Custom date range moved to a calendar icon in the header, and the Weekly / Monthly / Yearly tabs now use the full width below it. The hero's comparison chips became one plain line, and the verdict + two numbers under the hero no longer sit inside a card.
- **Insights summary polish (OTA)**: the hero card's budget bar is thicker with larger text, its chips wrap instead of running past the card edge, and the card's colour now always fills the whole card. The two-tile strip (Safe daily pace, Auto-saved to Gullak) uses normal-case labels and slightly larger small text.
- **Custom date range insights (OTA)**: Insights has a new calendar icon (top right, "Custom date range"). Pick any start and end date (or
  last 7 / 30 / 90 days, this year) to see total spent, daily average, categories, the same number of days before,
  highest day, largest purchase, habits and shared expenses. Budget Mode also shows the estimated budget for those days
  (no over-budget warning) and where Gullak money came from. Works offline. Rule `INS-012`. A one-step "What's new"
  tour points to it.

### Fixed
- **No false "safe" pace on Insights (OTA)**: "₹X/day is safe" now counts your budget only, never income. Over the
  budget, the tile says "Over budget, within income" and the summary names the amount over. Rule `INS-001`.
- **Largest purchase shows its name (OTA)**: Insights and Custom date range showed the category (Others) instead of
  your note. They now show the note.
- **Home and Insights say what "left" means (OTA)**: with a daily budget, Home says "Left so far this week" (up to
  today) and Insights says "left … for the full week". No number changed.
- **"Added to Gullak" (OTA)**: the Insights tile had the name "Auto-saved to Gullak", but it also counts your own
  deposits. Same number. Rule `INS-002`.
- **Profile setup tells you when the save fails (OTA)**: a message now shows above the button. Before, nothing happened.
- **Empty Home (OTA)**: says "No transactions yet" with an "Add your first one" button.
- **"Others" drill-down (OTA)**: tapping spending that has no category showed "Category not found". It now lists
  those entries.

### Changed
- **Fix: Pure Mode tab bar (OTA)**: the active tab highlight now sits 10dp from the pill edge on all sides. The + button
  is now 68dp, as tall as the pill: a dark ring with the 48dp mint circle inside. Budget Mode is unchanged.
- **Automatic Logging (Beta) for everyone**: the server rollout audience is now `all` (set on 29 Nov 2026, no app
  update needed). It stays off until the user sets it up. The FAQ answer says so (OTA).
- **Fix: Automatic Logging FAQ (OTA)**: the answers no longer say payment-app notifications are read. The sources are
  bank SMS and, if turned on, bank alert emails.
- **Fix: Automatic Logging wording (OTA)**: the sign-out popup, the email screens and "How it works" no longer
  mention payment-app detection. They also say that only a known bank's email is logged on its own.
- **Refactor: one home for repeated money totals (OTA)**: per-day and date-range totals, outside "new money", the
  income balance and most paise rounding now use shared functions. No figure changes.
- **Simpler money rules (OTA)**: Gullak is now one running balance. When a budget ends, also at a switch, the
  leftover goes to Gullak unless you choose Carry forward (which now has one meaning). Switching to Pure Mode moves the
  running week / month leftover to Gullak; coming back in the same period returns it, minus what Pure Mode took from
  Gullak. The paused allowance is gone. Pure Mode Day / Week / Month show only that period's income and spending, and a
  "new money" deposit counts only in All. Away 7+ days with nothing logged, you choose: save, don't count, or add what
  you spent. Editing and deleting now use the same "add income first" check as adding. A new-week / new-month budget
  change applies at once when nothing is spent yet, and starting with only a few days left shows a short note.

### Fixed
- **Savings dates, recaps and rounding (OTA)** (`INS-002`, `INS-006`, `NOT-001`): a finished week or month's savings now
  count on the day it ended on every screen (a week across New Year moves to the new year). Weekly and monthly recaps no
  longer call today's leftover "added to your Gullak". Cash-flow chart totals match the Inflow figure, and a month spent
  exactly to its budget (with paise) now counts as kept.
- **Insights charts use your real budget history (OTA)** (`INS-004`, `INS-006`): the yearly bars, the monthly cash-flow
  chart and the discipline score no longer apply today's budget to past days. Money from past Budget Mode days stays
  after a switch to Pure Mode. The discipline score judges only days that had a budget. On the Weekly tab, a past week's
  "month budget share" uses the monthly budget of that week.
- **Gullak calculation (OTA)**: money taken from a weekly / monthly Gullak is now subtracted; Pure Mode spending no
  longer silently eats later savings; a day saved with no budget can no longer turn into savings; Home "All" no longer
  counts budget for days that never got one; "Carry forward" uses the real leftover at midnight. If your Gullak number
  changes, a note in notifications says so.
- **Carried money (OTA)**: money still waiting from "Carry forward" now goes to Gullak if you switch to Pure Mode or
  save it, instead of disappearing.
- **Delete checks (OTA)**: deleting from History (swipe), from a deposit's own screen, or deleting a "money back"
  entry now uses the same "add income first" check as everywhere else. A back-dated expense is checked against its own
  day too.
- **Home "All" total (OTA)**: it is now the same number as your account total, including after Pure Mode followed by
  Carry forward, and it no longer counts weeks you chose not to count.
- **Long breaks (OTA)**: a second long break asks its own question, and the question survives a reinstall (needs the
  `last_open_day` SQL; without it the phone remembers).

### Added
- **Notes in Automatic Logging review (OTA)**: the review sheet has an optional Note. Leave it empty and the payee
  name is saved as before; for a transaction that only needs a category, an empty note keeps the saved one.
- **Add again (OTA)**: press and hold + (either tab bar) to see your last few plain spends; pick one and Add Transaction
  opens filled in for today (amount, category, note, payment). Splits and money back are never offered.
- **Category pre-pick on Add (OTA)**: a new entry starts on the category you used most at this time of day in the last
  60 days (3+ entries, more than half of them); edits and repeats are never changed.
- **Letter avatars (OTA)**: each row shows the first letter of its note (Z for Zomato) in the category badge; money
  back rows and rows with no note keep the category icon.
- **"What's new" tour (OTA)**: shown once after this update to people who already have entries. Each Next opens the
  screen where the feature lives, dims everything else and explains it in a card; Skip or Back ends it.
- **Twelve new Insights (OTA)** (`INS-007..INS-011`), in three new sections:
  - *Where you're heading* (right under the summary, the cards to act on): week / month-end spending estimate with the
    daily cut needed (`INS-007`), money runway in days (`INS-008`), next Gullak milestone ETA (`INS-009`).
  - *Your habits*: no-spend days with the longest run, small spends under ₹200 that add up, when you spend (time of
    day, from entries added on the same day), categories far above or below your own average (a big rise reads "4x"),
    top places from your notes (places you went 2+ times, most visits first; a one-time buy is not a place).
  - *Money with others & Gullak*: money still owed to you leads, then paid for others / came back / refunds (opens the
    Ledger); where Gullak money came from (`INS-010`, one sentence when it all came from one source), best month and the month with least money left (`INS-011`).
  - *Your <year> in Arthik*: a tap-through year story on the Yearly tab (years with 30+ days of entries).
- **Split expenses and money back** (`SPL-001..006`): split with friends, see who owes what in the new Ledger (Owes
  you / Settled groups, tally bars, Mark as paid, Settle all). A friend paying back is never income; refunds go back to
  their expense. Payback review asks "Is this their payment?" and lets you choose the person, then confirm.
- **Income categories** (Salary, Freelance, Interest, Gift, Other Income) and an Expense | Income switch on Add
  Transaction. Review requires a category, so an auto-logged item can no longer loop back to review.
- **Home card breakdown**: tap the Home card for budget, money in and Gullak; swipe down to close.
- **Welcome Back savings** (`ROL-004`): after days with no activity, one tap saves the unspent budget to Gullak.
- **Automatic Logging**: choose a category or Undo right from the notification; categories learned from your own
  history (`AUT-007`); alerts without an account number go to your only account at that bank (`AUT-006`); only real
  bank accounts are listed, "Not my account" hides one for good (`AUT-005`); account names; a weekly summary; steps to
  keep it running on Xiaomi, OPPO, vivo and Samsung; more bank SMS formats (Bank of Baroda, Union Bank, Indian Bank,
  Axis UPI, EMI debits, more card spends).
- **Spending guard top-up**: add money inside the guard sheet when the balance is ₹0, without losing the typed amount.
- **Notices**: "Carried money has run out" (`CAR-001`, `NOT-001`); money-waterfall limit alerts.
- **Animated streak flame**: a layered fire in the original colours (red tips, yellow base, white-hot centre) whose
  flames lick, dance and throw small sparks; it grows with the streak and stays still with reduce motion.
- **Tactile saves**: a soft success buzz when you save an expense, deposit to Gullak or change your budget.

### Changed
- **Amount colours (OTA)**: spending amounts are plain text colour; only money coming in is green (warnings still pass
  their own coral).
- **Others category (OTA)**: a grey ₹ icon and its own grey colour (old DollarSign / mint rows are migrated on load).
- **Savings streak at 0 (OTA)**: says "Start a streak today" without a flame.
- **Refactor (no visible change, OTA)**: the Home card and the Savings allowance card get their numbers from one
  place, the Money Scope module (`src/money/scopeMoney.ts`, ADR 0022). Every figure is the same as before.
- **Refactor (no visible change, OTA)**: one transaction classifier (`classifyTransaction`, ADR 0023). Whether a row
  is income or spending comes from its type only; the unused category-name fallback (`TXN-002`) is retired. Every
  stored transaction is counted exactly as before.
- **Refactor (no visible change, OTA)**: "weeks start on Monday" is defined once (`WEEK_OPTIONS`,
  `src/money/dateKeys.ts`) and used by every week calculation.
- **Automatic Logging reads only bank SMS and bank emails**: payment-app notifications (Google Pay, PhonePe …) are no
  longer used, because they miss the account number and caused duplicate reviews.
- **Budget modes**: switching between Pure Mode and Budget Mode takes effect at midnight; switching back the same day
  cancels it (`PUR-003`). Weekly / Monthly targets support carry-over by allocation (`CAR-001`). One monthly rate based
  on real calendar days (`BUD-009`). Budget changes apply today when nothing is spent yet.
- **Home**: the ring shows your real number (for example 184 % when over budget, `UX-004`) and no longer replays on
  every visit; the card says each thing once; "Available" replaces "Income" for budget money; one offline message at
  a time.
- **Add Transaction**: calmer layout — date, split, between-my-own-accounts and note in one card; the amount shows red
  for spending and green for income; every category has its own coloured icon; the Save button shows what you will
  save ("Save ₹250") and keeps its size; "Yes, always" for own-account transfers asks for a short note to remember.
- **One consistent look** (ADR 0020 / 0021): centred page titles with one header and back button, tap feedback
  everywhere, three button sizes by role, one dimmed backdrop, one empty-state design, switches that fill with colour,
  pills that glide without stutter, deeper green / coral text in Light theme.
- **Lists and screens**: History rows show the time, savings history is grouped by week with totals, notifications
  are grouped into Today / Yesterday / This week (daily Gullak savings fold into one row), Profile settings in clear
  groups, Help Centre style FAQ, text wraps instead of being cut off.
- **Savings and Insights** keep their vivid purple and coral cards. Insights: today counts as an active day for the
  safe daily pace (`INS-001`), weekly / monthly savings follow period rollovers, "last week" instead of "prev week".
- **Money text**: paise always show two digits (₹13,834.50); spending exactly the budget no longer says "₹0 over".
- **Faster and smoother**: opens from the data on the phone, even offline (`OFL-001`); refresh skips the download when
  nothing changed; less work after every save; animations on the UI thread; History on a recycling list.

### Fixed
- **Review buttons work on the first tap (OTA)**: "Not a transaction", "Discard review" / "Delete transaction" and
  "Mark as Self Transfer" now ask inside the review sheet instead of a second popup on top of it, which sometimes
  needed two taps. A fast double tap can no longer run an action twice.
- **Insights count only real budget days (OTA)** (`INS-004`, `INS-006`): the Weekly / Monthly budget pool and the
  Yearly inflow no longer add the daily allowance for days you were in Pure Mode or had the allowance paused. Each day
  uses the rate that was set that day, and past budget days still count after you switch to Pure Mode. Pauses are now
  remembered (new `profiles.allowance_pauses` column, owner runs
  `supabase/migrations/20261124205400_allowance_pauses.sql`), so a paused day counts no budget even with nothing spent.
- **Streak follows past changes (OTA)** (`ROL-002`): adding, editing or getting money back on a past day's spending
  now also updates the best streak, not only the current one.
- **Savings card switch (OTA)**: the Budget Mode switch on the purple Savings card turns white when on, instead of green.
- **Nothing lost offline**: every save is queued on the phone before it is sent; budget changes, Gullak deposits,
  categories and remembered transfer notes made offline always reach the server.
- **Budget Mode start**: a scheduled switch to Budget Mode no longer leaves the first day's allowance at ₹0.
- **Money correctness**: yearly inflow no longer double-counts Gullak income (`GUL-004`); scheduled plans activate
  after a multi-day break (`BPR-002`, `ROL-001`); Home "All" and the account total agree on a carry gap week
  (`CAR-001`, `BAL-001`); a friend's payback no longer comes back for review; self-transfers are never spending or
  income (`TXN-003`).
- **Reliability**: no false "You are offline" banner on slow networks; a deleted category no longer drops an offline
  expense; no double delete on a double tap; no blink on pull-to-refresh, tab switch or swipe-to-delete.

### Security
- Login session stored encrypted on the phone (SEC-02); Log Out removes this phone's copy of your data but keeps
  unsynced changes (SEC-01); app updates download only from Arthik's own GitHub releases (SEC-03).
- **Security audit fixes (22 Nov 2026, OTA)**: sign-in links work only with a one-time code, so a link from another
  app can no longer sign you into a different account (SEC-05); switching accounts without Log Out never mixes one
  account's spending into another's savings (SEC-06); App Lock now stays on after the splash, covers open sheets and no
  longer shows an error screen when it locks (SEC-07); notification Undo / category buttons do nothing while Arthik is
  locked (SEC-08, `AUT-007`); Log Out clears your notifications so the next account never sees them (SEC-09); payment
  app emails (Paytm, CRED…) go to Review instead of being logged, as anyone can use that name (SEC-10, `AUT-001`);
  update links accept only Arthik's release files (SEC-03).
- **Hardening (22 Nov 2026, OTA)**: deleting your account no longer erases another account's unsynced changes on the
  same phone and stops Automatic Logging capture (SEC-12); a new password can be set only after opening a real reset
  link (SEC-13); Automatic Logging notifications hide amounts on the lock screen on new installs (SEC-14).

### Database (owner runs the SQL once; app code ships by OTA)
- Split expenses columns; income categories migration; expenses list index (OPT-65); sign-up name safety + expense
  change counter (SEC-04, `supabase/migrations/20261116120000_signup_name_safety_and_expense_counter.sql`).
- Rows may only point at your own rows (transfer rule, money-back share, category; a share only on your own
  expense), Automatic Logging profile rules for signed-in users only, sign-up trigger with an empty search path
  (SEC-11, `supabase/migrations/20261122120000_rls_reference_ownership.sql`).

## [2.1.0] — 2026-10-07 — Bank emails in Automatic Logging (new APK)

### Added
- Bank / payment alert emails (Gmail, Outlook, Samsung Email, Yahoo Mail and others) as an optional third Automatic
  Logging source, off by default, with its own screen; only the alert text on the phone is read, nothing leaves it.

### Changed
- A shared transaction reference now matches an SMS and a payment notification at any delay (was 15 minutes).

## [2.0.0] — 2026-10-06 — Automatic Logging (Beta) and in-app updates (new APK)

### Added
- **Automatic Logging (Beta, Android)**: bank SMS and payment-app notifications (Google Pay, PhonePe, Paytm and
  others) become transactions. Setup wizard with Discovery, Automatic Logging Center, Pending Review inbox ("Remember
  Zomato → Food?"), "Why was this logged?", Welcome Back recovery of missed transactions, encrypted on-phone database.
  Rolled out from the server (`app_config.feature_flags.autolog`); a one-time "New in Arthik 2.0" screen for existing
  users.
- **In-app mandatory updates**: Update Required screen that downloads and installs the new APK inside the app.
- **Budget modes**: Pure Mode, and Daily / Weekly / Monthly budgets with next-day cadence switching, carry-forward
  choice, period renewal sheet, Digital Vault spending guard and no proration (ADR 0010–0012).
- **Insights redesign**: Weekly, Monthly and Yearly views with fair day-matched comparisons, cash flow charts,
  behavioural insights and Gullak milestones.
- AMOLED theme with a three-way theme picker; money explainer badges; smart notifications (one policy, evening nudge
  only on days with no expense, Gullak morning reward, weekly and monthly recaps, four Android channels).

### Fixed
- One-tap Google sign-in (PKCE); "Auto-save unspent to Gullak" stays off when you turn it off.

## [1.2.4 OTA] — 2026-10-03

### Added
- Pull up on Home to open History, with a countdown ring; one pull-to-refresh animation across the app.
- Offline-first app: opens without internet; categories, Gullak deposits, profile and budget changes work offline
  and sync later.
- Gullak deposits from income or new money, a deposit detail screen, and a calculator keypad.
- FAQ / Help Centre, biometric App Lock, note suggestions, animated splash, themed update popup.

### Changed
- Design system unified (one set of tokens and UI primitives); English-only app text.
- Overspending is covered by income first, then Gullak.

### Fixed
- Daily budget settings no longer reset on launch; ₹0 allowance turns Budget Mode off; paise kept on every card.

## [1.2.4] — 2026-09-19
- **Added**: Update Required screen with remote version control.
- **Security**: deep link session takeover guard, Android auto-backup off, category isolation in row-level security,
  database bounds checks.
- **Fixed**: changing the daily budget no longer rewrites past days; zero-spend days kept on sync; streaks count only
  days after sign-up; paise on large amounts; correct nightly savings notification; midnight refresh on return.

## [1.2.3] — 2026-09-16
- **Fixed**: new users start with the daily limit off; budgets corrupted to ₹500 by an old default heal themselves;
  phantom days removed.
- **Security**: full account and data deletion (Edge Function), hardened row-level security, PKCE sign-in.
- **Reliability**: client-made IDs (no duplicate inserts), offline queue flushed on launch, 1,000+ expenses paged,
  Sync Failed banner with retry.

## [1.2.2] — 2026-09-16
- **Added**: offline-first sync with optimistic updates, offline banner, app-wide error screen, overspending taken
  from Gullak savings.

## [1.2.1] — 2026-09-14
- **Added**: daily allowance linked to the Home summary card; long names scale to fit.
- **Fixed**: crash on Log Out; time-zone-safe date filters; equal form control heights.

## [1.2.0] — 2026-09-13
- **Added**: floating bottom navigation bar; daily budget with rollover, savings streak and Gullak.

## [1.0.0] — 2026-09-10
- First release: email and Google sign-in, expenses with categories and payment modes (Cash, UPI, Card), notes,
  custom keypad and calendar, category and monthly charts, Light and Dark themes.
