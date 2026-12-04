# ADR 0027: Cards that fill as money is used, and one number per tile

- Status: Active (owner-approved 2026-12-02)
- Amended 2026-12-03 (point 10): the top card is bright coral again, and Dark / AMOLED tiles are plain cards
- Amended 2026-12-03 (point 11): only Insights cards fill; the Savings allowance card and the Add Transaction bar are gone
- Amended 2026-12-03 (point 15): the Savings budget line moved under the Gullak card; calmer history; plain Deposit sheet
- Amends: ADR 0026 point 9
- Code: `src/components/ui/FillSurface.tsx`, `src/lib/fillEdge.ts`, `src/components/InsightTile.tsx`,
  `src/lib/insights/spendCalendar.ts`, `src/components/BudgetLeftText.tsx`, `tint*` in `src/config/theme.ts`;
  guarded by `tests/fillingCards.test.ts`, `tests/savingsProgressBarReanimated.test.ts`, `tests/breathingStrips.test.ts`

## Context

Insights had to be read line by line: a coral gradient card, a thin progress bar, then rows of text. The owner wanted
the state of the money to be clear before any text is read, and was ready to drop the coral card for it.

## Decision

1. **The card is the progress bar.** `FillSurface` fills from the left with a soft wavy edge. The fill always means
   "share of the budget used" (on Insights the pool is the period's budget plus its income, as the old progress bar counted it). No budget (Pure Mode, Yearly, Custom date range) = a plain tint with no fill, never a fake one.
   Over budget = full, in the stronger tint. The real percent and the amounts are always written on the card too, so
   colour is never the only signal.
2. *(Replaced by point 11.)* **Used in three places only**: the Insights top card, the amount box of the Savings allowance card, and the budget bar
   of Add Transaction. Home keeps its ring.
3. **One number per tile.** The numbers under the Insights top card are a 2x2 grid of `InsightTile`: number first (24 bold),
   label, one short note. Blue = days / pace, violet = Gullak, amber = largest purchase, plain card = expenses logged.
4. **Monthly calendar.** Each day is shaded against the middle (median) spending day of that month: up to it, up to twice
   it, more. It never says over or under budget, because a weekly or monthly budget may be spent on any of its days.
   Days before sign-up, today with nothing spent and future days are not shaded.
5. **Categories are pills** in a pastel of their donut slice. They can be tapped, so the pill shape is right (ADR 0026 point 10).
6. **Text on any `tint*` is `textPrimary`** (labels may be `textSecondary` on the tile tints). All pairs are at least 4.5:1 in
   Light, Dark and AMOLED.
7. *(Look and the 780dp limit replaced by point 11.)* **Add Transaction** shows what stays of the running budget with the typed amount counted. New expenses in Budget Mode only,
   for a date inside the running budget, and not on screens shorter than 780dp, where it would hide the category chips.

8. **The edge moves like slow water** (owner-approved 2026-12-02): one wave passes when the screen opens, 5dp each way, then it rests
   (point 14). Only the edge moves, never the text or the fill level. It does not run when the screen or the app is not in front, with reduce motion, and when
   the card is empty or full.
9. **Dark and AMOLED have real colour** (owner-approved 2026-12-02): the tints, the icon badges and the AMOLED cards were so
   close to black that they looked grey. Tints and badges now sit between that and the neon look rejected earlier; the AMOLED
   page stays pure black and its cards, pills and borders are raised.
10. **One bright card per screen, calm tiles** (owner-approved 2026-12-03): the owner still found Insights dull. Coral, amber and blue made dark
   enough for white text turn brown, olive and navy, and four tiles of equal strength left nothing to look at first.
   The top card now has one bright coral in every theme with navy text (`ScreenHue.insights.card*`), like the mint card on Home.
   The Add Transaction budget bar and the Savings allowance box (over budget only) use the same coral; the `tintSpend*` tokens are gone.
   On Dark / AMOLED the tiles are plain cards and only the number has colour (`ink*`); Light keeps its tints. Icon badges have
   more colour in every theme. Rejected: bright pastel tiles everywhere (too much light on AMOLED, every card asks for attention).
11. **Fills only on Insights** (owner request 2026-12-03). The Savings allowance card repeated Home (left, spent, budget, what
    rolls over tonight), and its switch was the Smart Budget switch of Profile, so the card is gone. The one thing people came
    for, "Change", is a text link beside the budget amount (inside the Gullak card at first, under it since point 15). Budget changes that start tomorrow keep their
    notice with a cancel button (`ScheduledBudgetNotices`), drawn only when something is scheduled.
    On Add Transaction the coral bar was a third bright block between the amount and the form and looked like a button. It is now
    one centred line under the amount (`BudgetLeftText`): "₹110 left today", or "₹50 over today's budget" in `coralText`. It is
    short enough for small screens, so the 780dp limit is gone. `tintGullakFill` is removed.
12. **Solid pastel icon badges** (owner-approved 2026-12-03). The see-through wash with a coloured icon turned brown and maroon
    on black, the first letter of a note said nothing the title did not say, and letters, line icons and the filled Gullak were
    three styles in one list. Every badge is now a soft solid pastel with a navy icon on a rounded square, and a transaction
    always shows its category icon. People in the Ledger keep their letter in a circle. This replaces the badge colours of points
    9 and 10. It is not the rejected "bright pastel tiles everywhere": a badge is 24 to 80dp, not a card.
    Considered: a grey tile with a coloured icon (calmer, but flat on AMOLED).
13. **Every insight is a tile** (owner-approved 2026-12-03). Each insight was a full-width row with three lines of text, so a tab
    had up to seven titled sections and the numbers were hard to find. The same facts are now tiles in rows of two
    (`InsightGrid`): number first, then label, note, quiet detail, with a small icon badge or a ring. A card that splits an amount
    (`InsightBreakdownCard`) or has several amounts (shared expenses) is wide. "Highlights", "Savings & Gullak", "Habits" and
    "Others & Gullak" are one section, "Highlights", so a tab has four (Weekly, Yearly) or five (Monthly) titled sections.
    Owner condition: no fact is removed, it only gets smaller or becomes a drawing. Tiles outside the top grid have no tint.
14. **Motion rests** (owner-approved 2026-12-03). The background wind and the wave never stopped, so Home, History, Savings and
    Insights drew about 60 frames a second while nobody touched them. Both now play once when the screen opens and are still after
    6 seconds, then again when the screen or the app comes back. Measured on the emulator after the change: 0 frames in 5 idle
    seconds on Home, History and Insights. Savings still draws frames for the streak flame, which is content, not background.
15. **Calmer Savings** (owner-approved 2026-12-03). The Gullak card said too much: total, budget, "Change", best streak, days
    saved and the button. It now has the total, what came in this month and Deposit. The
    first version (32px amount, one grey line) looked empty and unlike Home, so the card took the Home card's type and layout:
    40px amount, two columns ("Saved in Dec", "Deposited in Dec", the `INS-002` numbers) and a large piggy where Home has its ring. The budget and "Change" are one plain
    line under it (`SavingsBudgetRow`), and the best streak is in the Streak Calendar only.
    Most history rows were red "Over budget", although income had paid for them. A day over budget is now a grey "₹0 Saved", and
    red means one thing: Gullak money was used ("-₹31 From Gullak"), read from the money waterfall (`GUL-008`). Every row has an
    icon, and older groups load on scroll instead of with "See More".
    The Deposit sheet was a full violet popup unlike every other sheet. It is now a `BottomSheetModal` with a violet badge only.
    The owner had turned down a softer violet before and approved this change by name; the card and the Budget edit popup keep
    the vivid violet.
16. **Clearer Insights, category months and year story** (owner-approved 2026-12-03). The weekly chart was one tall bar and six empty
    tracks. It now has a dashed line at the daily budget (Daily budget only, point 4 still holds for the others). Category Detail
    lost its gradient card for a plain one and got the last 6 months with the average of the finished ones (`INS-013`). Custom
    date range uses the same category card as Insights. The year story was text on an empty coral page: each slide now has a
    drawing of its own numbers that fills the page. Sharing a slide as an image is not built: it needs a native library and a new APK.
17. **A week or month with a budget switch** (owner-approved 2026-12-04). One fill for two budgets said a wrong thing: money spent in
    Pure Mode or on the old budget filled the new one. The card now fills with the running budget alone,
    and `BudgetPartsCard` under it lists every budget. A finished week or month with a switch has no fill (`INS-004` point 6).
18. **One layout in every mode** (owner-approved 2026-12-04). Insights changed its tiles and even its old verdicts with the mode of today,
    and called money "left" that was in Gullak already. Now a period is judged by its own budget in every mode, the fill is the
    budget open now (today for a daily budget, `INS-001` point 6), and the tiles keep their places: days left or daily burn, then Gullak
    or "Money in". The month budget share got a full-width tile with a ring, so it no longer replaces Gullak. The title of `BudgetPartsCard`
    names the newest switch in a few words ("Switched to weekly on Fri"): the rows already explain the older budgets.

## Consequences

- Display only: every figure comes from the functions that already existed (`allowanceCardMoney`, `useInsightsData`).
- The animation is a transform on the UI thread (500 ms, ease-out), off with reduce motion.
- The wave is one React Native `Animated.timing` on the native driver (no loop). An endless Reanimated `withRepeat` was tried
  first and stopped the pills and the nav bar from finishing their own animations.
- `ScreenHue.insights` colours the top glow, the year story and the top card. Savings keeps its violet hero card.
- Ships by OTA.
