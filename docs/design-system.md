# Arthik — Unified Design System & UI Specification

> **Document Type:** Canonical Human & AI Agent Design System Specification (Contract & Usage Guide)  
> **Target Framework:** React Native 0.86 + Expo SDK 57 (Android-first, Quicksand)  
> **Status:** Single Approved Source of Truth for all UI, Styling, and Interaction Design  
> **Last Updated:** December 2026 (v2.1.0, [ADR 0026](adr/0026-two-fonts-sentence-case-scarce-mint.md): one font, sentence case, mint only for actions; [ADR 0027](adr/0027-filling-cards-and-tinted-tiles.md): filling cards and tinted tiles)

---

## 1. Sources of Truth & Governance

The Arthik Design System is governed by two complementary layers of authority:

1. **Runtime Token Source of Truth:** [`src/config/theme.ts`](../src/config/theme.ts)  
   Every numeric spacing, radius, font size, control height, and color value lives strictly in `src/config/theme.ts`. No file may hardcode alternative or ad-hoc design numbers.
2. **Canonical Design Specification & Contract:** [`docs/design-system.md`](design-system.md) (This Document)  
   Contains the human & AI design contract, core principles, token reference tables, component anatomy, motion physics, financial amount hierarchy, anti-patterns, and the audit checklist.

### Token Governance & Adding New Tokens
- **Never add numeric duplicates:** Do not create a new token if an existing semantic token satisfies the role.
- **Rule of Semantic Role:** If a new design requirement emerges, evaluate it against the 7-question criteria (Single role? Not numeric coincidence? Understandable? Frequent? Future-proof? Component vs Token? Local geometry?).
- **Token Registration Process:**
  1. Add the token to `src/config/theme.ts` under its proper semantic object.
  2. Document the semantic purpose, allowed exceptions, and examples in this document.
  3. Verify with `npm test` and `npx tsc --noEmit`.

---

## 2. Core Design Principles

1. **Consistency over one-off polish:** The same semantic role must look and behave identically everywhere.
2. **Semantic tokens, not magic numbers:** Use role-based spacing, type, radius, control height, color, icon, and motion tokens.
3. **Financial hierarchy first:** The most important amount gets the strongest visual emphasis; supporting numbers step down systematically.
4. **Premium, not boxy:** Use generous whitespace, crisp typography, precise alignment, subtle surfaces, and progressive disclosure before adding another card or border.
5. **One visual language across themes:** Light, Dark, and AMOLED change colors and contrast, never layout hierarchy or component anatomy.
6. **Reusable primitives before screen-specific styles:** Recurring patterns belong in shared components (`src/components/ui/`) rather than ad-hoc inline styles.
7. **Mint is scarce:** mint means tappable, selected or money in (plus Gullak badges). Plain information is neutral (`textSecondary` on `cardSubtle`).
8. **A pill can be tapped:** the pill shape is for buttons, filters and choices. A status, date, share or note is plain text of at least 12px, coloured only when it is good (`mintText`) or a warning (`coralText`).
9. **One filled button per screen:** every other action is a text link (`mintText`), `outline` or `ghost`.
10. **Accessibility is foundational:** Secondary text is at least 4.5:1. Minimum 44dp touch targets, readable contrast in all 3 themes, scalable text, and clear feedback states.

---

## 3. Spacing System & Spatial Rhythm

Arthik enforces a strict **4/8-point spatial grid**. Numeric values reflect recurring spatial functions, not ad-hoc pixel nudging.

### Spacing Tokens (`Spacing` in `src/config/theme.ts`)

| Token Name | Value | Semantic Role | Intended Usage | Allowed Exceptions |
| :--- | :--- | :--- | :--- | :--- |
| `Spacing.nano` | `2px` | Optical Leading Offset | Micro vertical nudges between tightly stacked title/subtitle texts | None |
| `Spacing.micro` | `4px` | Micro Element Gap | Badge internal padding, chart track gaps, indicator dot margins | None |
| `Spacing.element` | `8px` | Adjacent Related Items | Icon-to-text gap, input-label margin, compact chip spacing | None |
| `Spacing.group` | `12px` | Sibling Cluster Gap | Modal action button gaps, card internal sub-group spacing | None |
| `Spacing.row` | `14px` | List Row Rhythm | Vertical padding of list rows and dialog rows | None |
| `Spacing.block` | `16px` | Container & Block Gap | Vertical rhythm between cards, standard form input spacing | None |
| `Spacing.surface` | `20px` | Card Internal Padding | Standard content card padding, dialog internal padding | Compact cards (16px) |
| `Spacing.gutter` | `24px` | Screen Gutter & Hero Pad | Canonical screen horizontal padding (`paddingHorizontal: 24`), Hero card padding | None |
| `Spacing.section` | `32px` | Section Boundary | Separation between major screen sections, bottom scroll buffer | Small screens (<360dp width) |

### Screen Layout & Gutters
- **Canonical Gutter:** All standard screens use `Spacing.gutter` (`24px`) for outer horizontal padding. Full-bleed visuals are explicit exceptions.
- **Section Anatomy:** Standard section follows: `section heading -> optional helper/action -> content -> Spacing.section`.
- **Do not double-pad:** Never apply card-level padding to a container and then duplicate that padding on its child contents.

---

## 4. Typography Scale & Font Architecture

One font: **Quicksand** for everything, amounts included (owner decision 3 Dec 2026). `FontFamily.heading` is for names and titles of 18px and up. Quicksand has no equal-width digits, so `tabular-nums` changes nothing and `RollingText` uses the real digit widths from `src/lib/fontMetrics.ts`. Never add a second font. The scale is strictly role-based.

### Typography Tokens (`FontSize` & `FontFamily` in `src/config/theme.ts`)

Font weights: `FontFamily.regular` (400), `FontFamily.medium` (500), `FontFamily.semibold` (600), `FontFamily.bold` (700); `FontFamily.heading` is the same 700 file.

**Bold is scarce (ADR 0026):** `FontFamily.bold` is only for amounts and numbers of 20px and up, the labels of filled / full-width buttons and dialog buttons, keypad keys, the ring's number and badge initials. Row titles, row amounts, labels, pills, chips and text links are `semibold`; helper text is `medium`.

| Token Name | Size | Line Height | Semantic Role |
| :--- | :--- | :--- | :--- |
| `FontSize.micro` | `11px` | `LineHeight.micro` 14 | Chart axis labels, compact calendar cell dates, badge text |
| `FontSize.caption` | `12px` | `LineHeight.caption` 16 | Timestamps, compact tags, status pills |
| `FontSize.bodySmall` | `14px` | `LineHeight.bodySmall` 18 | Section and field labels (semibold, sentence case), secondary body text, subtitles, helper notes, compact button labels |
| `FontSize.body` | `16px` | `LineHeight.body` 22 | Body text, input text, row labels, 48px button labels, paired 60px sheet buttons |
| `FontSize.titleSmall` | `18px` | `LineHeight.titleSmall` 24 | Single full-width 60px CTA labels, prominent alert titles |
| `FontSize.titleMedium` | `20px` | `LineHeight.titleMedium` 26 | **Pushed-page header titles**, modal / sheet titles, section titles |
| `FontSize.titleLarge` | `28px` | `LineHeight.titleLarge` 34 | **Main tab titles only** (the Home greeting, History, Insights, Gullak) and onboarding / update screens |
| `FontSize.display` | `34px` | `LineHeight.display` 42 | Hero amounts, auth headline |
| `FontSize.cta` | `18px` | — | Deprecated alias of `titleSmall`; do not use in new code |
| `FontSize.sectionTitle` | `20px` | — | Deprecated alias of `titleMedium`; do not use in new code |
| `FontSize.screenTitle` | `30px` | — | Deprecated; use `titleLarge` or `display` |

Intermediate literals (`11`, `13`, `15`) are allowed only where §9.3 of `AGENTS.md` permits (chart and fixed-shape geometry).

### Letter Spacing

**Big amounts are tight:** numbers of 20px and up use `amountTracking(fontSize)` (−2%); smaller ones have no tracking. `AmountText` and `RollingText` do it by themselves.

**User text is plain words** (owner rule, 3 Dec 2026): no brackets, arrows, middle dots, slashes or technical words in anything a person reads. Use a comma, a new line or a second sentence: "Weekly, ₹300" then "Takes effect tomorrow, Fri 4 Dec". Settings steps are separated by commas. A raw error or an id is never shown. Buttons read like a sentence: "Save ₹500 as income", "Settle ₹500 with Rahul" (`SPL-005`).

Labels are **sentence case** without letter spacing ("Category", "You will get back"). Capitals are only for the segment badge, `BETA` and the ring's `SPENT`. `tests/uiConsistency.test.ts` fails if another file uses `textTransform: 'uppercase'`.

---

### Large System Font Safety (OPT-42)
- Text in a container that can grow must simply grow: use `minHeight`, not a fixed `height`.
- Text inside a **fixed-size shape** (status badge, segmented/category pill, keypad key, calendar day cell, short fixed-height button) sets `maxFontSizeMultiplier={FIXED_SHAPE_MAX_FONT_SCALE}` (`src/lib/fontScale.ts`, `1.3`). At normal and moderately large fonts (up to 1.3x) nothing changes; above that the shape keeps its size and the text stops growing.
- Bottom navigation labels keep their own cap (`NAV_LABEL_MAX_FONT_SCALE`, `1.15`).
- Never use `allowFontScaling={false}` to fix clipping (only the digit layers of `RollingText` do, because they are measured glyph by glyph).
- A pill with an invisible width placeholder (`BouncyCategoryFilter`) puts the SAME cap on the placeholder and the visible label, so the width stays exact.

## 5. Financial Number Hierarchy

Every financial figure in Arthik represents **real money**. Numbers must be clearly prioritised so the user's eye immediately grasps their financial state.

### Amount Tiers
- **Tier A — Hero Financial Amount (`FontSize.display` / `34px`):**
  - Used for: Current Day's Allowance, Total Balance, Period Total Spent, Gullak Accumulated Savings.
  - Exactly one Tier A amount dominates any given viewport/hero card.
- **Tier B — Primary Contextual Amount (`FontSize.titleLarge` / `28px` or `FontSize.titleMedium` / `20px`):**
  - Used for: Remaining budget in a major card, monthly/weekly recap headers, net cash flow.
- **Tier C — Row & Analytical Amount (`FontSize.body` or `FontSize.bodySmall` / `16px`–`14px`):**
  - Used for: Transaction list amounts, category breakdown sums, insight list rows.
- **Tier D — Compact Supporting Amount (`FontSize.caption` or `FontSize.micro` / `12px`–`11px`):**
  - Used for: Percentage changes, chart axis annotations, mini comparison tags.

### Formatting & Currency Alignment
- Always use `formatCurrency` or `formatAmountWithCommas` from `src/lib/formatters.ts` (Indian numbering: ₹1,50,000). Whole rupees show no decimals; an amount with paise always shows two digits (₹13,834.50, never ₹13,834.5) — `formatRupeeNumber`, shared with `AmountText`.
- Hide redundant `.00` on whole numbers; retain meaningful paise where entered or calculated.
- One `₹` style: in a shown amount, `₹` is part of the same text as the number (same size, no gap), the hero role included.
- Words: say "budget" and "balance" (never allowance, vault, spending pool or daily limit); the savings pot is "Gullak".
- Main tab headers are one line, at least 44 high (`minHeight: 44`), `Spacing.block` below the top inset, so content starts at the same y on every tab. Home's header is "Hi, {name}" in the tab title style.
- Amount inputs only (Add Transaction, amount popups) draw `₹` as its own smaller element: wrap it and the amount in `flexDirection: 'row'` with `alignItems: 'center'`.
- Never abbreviate financial figures (`1.2K`, `3.5L`) unless explicitly specified in compact chart tags.
- Positive inflows use consistent `+₹` styling; expense outflows use `-₹` or unadorned `₹`.
- Amount colour comes from `AmountText` `direction`: income = `colors.mintText`, expense = `colors.textPrimary` (plain: only money coming in is coloured; a warning passes its own `color`, e.g. coral). Transaction rows always show the category icon in the badge, never a letter.
- **"What's new" tour** (`src/components/tour/`): the screen dims with the popup scrim (`useScrimColor`) and a cut-out around the feature (no ring, no pulse); the card is a `card` surface with an `AppButton` `standard` Next / Got it and a text Skip. Mark a feature with `<TourTarget id=…>`; steps live in `src/lib/whatsNewTour.ts`. Never colour an amount with `mint` / `mintDark` / `peachCoral` directly: on Light they are 1.4–2.2:1.

---

## 6. Radius Scale & Shape Architecture

Corner radii reflect surface elevation and interaction roles.

### Radius Tokens (`BorderRadius` in `src/config/theme.ts`)

| Token Name | Value | Semantic Role | Intended Usage | Allowed Exceptions |
| :--- | :--- | :--- | :--- | :--- |
| `BorderRadius.input` | `16px` | Control & Inner Box Radius | Inputs, boxes and banners inside a card or sheet | An auth input's 2px focus ring is 18 (16 + 2) |
| `BorderRadius.card` | `24px` | Surface Radius | Every card on a page (hero and chart cards too), alert dialogs | None |
| `BorderRadius.cardLarge` | `28px` | Sheet Radius | Sheets and popups only: modal sheets, the Add keypad panel, date picker, update dialog | None |
| `BorderRadius.pill` | `9999px` | Stadium Pill Radius | Every button, segmented controls, filter pills, choice chips, floating capsule bar | Never on plain information (a status, date or share is text). `BETA` and count badges stay |

Small badge corners (`4`–`8`) stay literal where no token fits (§9.3 of `AGENTS.md`).

> **Circle Geometry Exception:** Circles (such as icon buttons or avatars) use literal `borderRadius: size / 2` (e.g., width 40 $\to$ radius 20). Never use radius tokens for circles.

---

## 7. Control Dimensions & Touch Target Anatomy

### Control Heights (`ControlHeight` in `src/config/theme.ts`)

| Token Name | Value | Semantic Role | Intended Usage |
| :--- | :--- | :--- | :--- |
| `ControlHeight.compact` | `36px` | Compact Control Height | Small pill actions inside content: Change, See More, Edit profile, Split equally, Add person, Create Category, empty-state actions, AutoLog "Fix" (never a dialog button) |
| `ControlHeight.standard` | `48px` | Standard Touch Target | **Every button in a centered dialog** (alert, date picker, pause budget, edit profile, delete account, update popup, money explainer), full-width buttons inside a card or content block (Deposit to Gullak, Automatic Logging review choices), segmented controls, search bars |
| `ControlHeight.row` | `56px` | Row & Form Field Height | Stand-alone text inputs (Add Category name, the Gullak amount field, auth fields); minimum height of a grouped form row (`FormRow`) |
| `ControlHeight.cta` | `60px` | Page / sheet button | **Every full-width button at the bottom of a page or bottom sheet**, and every button stacked with it: Save, Continue, Edit / Delete Expense, Log Out, Delete Account, "Not now", "Skip for now" |

- **Button size ladder (21 Nov 2026, like large apps: one size per role, never per screen):** 60 for page and bottom-sheet buttons (budget edit, cadence switch, Gullak deposit, period renewal, money back, Vault spending guard, welcome back), and a button stacked with a 60 button is 60 too, whatever its variant (outline, ghost, danger). 48 for centered dialogs and for full-width buttons inside a card / content block. 36 for small pill actions inside content. Pill heights come from `ControlHeight`, never from `paddingVertical`. Nothing in between: 44 / 46 / 50 / 52 / 56 are not button heights (`tests/uiConsistency.test.ts`, `tests/buttonSizeLadder.test.ts`). There is no exception: the Add Transaction save button stays 60 even while the keyboard is open (owner decision 2026-11-21; it used to shrink to ~48, which read as the button jumping). Keypad keys and icon buttons (32–48 circles) are not buttons in this sense.
- **Button gaps (2 Dec 2026, owner request: one gap everywhere):** 12 (`Spacing.group`) between two buttons of 48 or 60, side by side or stacked; 8 (`Spacing.element`) between 36dp pills and chips; 24 (`Spacing.gutter`) between page content and its bottom button block. All bottom actions of a page sit in ONE block that sets `gap` once (never a margin on single buttons), in this order: main action, other actions, delete. Example: Expense Detail = Edit, Split this expense, Delete. Guarded by `tests/buttonSizeLadder.test.ts`.
- **CTA labels:** a single full-width 60px CTA uses `FontSize.titleSmall` (18) bold, the same as `AppButton size="cta"`. Two side-by-side 60px sheet buttons use `FontSize.body` (16) bold. 48px buttons use `FontSize.body`.
- **Close (X) buttons** on sheets and dialogs: 36dp circle (`borderRadius: 18`), 18px icon, `hitSlop` 8+ so the touch area is at least 44dp.
- **Minimum Hit Area:** Every interactive element must provide at least a **44dp $\times$ 44dp** touch target (`hitSlop`).
- **Filter Containers:** Screen, Tab, and Modal Segmented Controls must strictly use `ControlHeight.standard` (`48px`), including the Add Transaction choices Cash / UPI / Card (income: Added via) and What is this money? (full width, on `cardSubtle`). The Add Transaction Expense | Income switch is the one exception: 56dp (`ControlHeight.row`), because it switches the whole page.

---

## 8. Surfaces, Elevation & Theme Architecture

Arthik supports three distinct themes: **Light**, **Dark**, and true obsidian **AMOLED**.

### Theme Tokens (`src/config/theme.ts`)
- **Light:** Off-white base `#F8F9FB`, white cards `#FFFFFF`, cardSubtle `#F5F6F9`, borders `#E0E2E8`.
- **Dark:** Midnight navy base `#0B111E`, cards `#131D2F`, cardSubtle `#1A263B`, borders `#243248`.
- **AMOLED:** Pure black base `#000000`, cards `#121215`, cardSubtle `#1C1C20`, borders `#2A2A30` (raised 2 Dec 2026: on pure black the old near-black surfaces looked dull; only the page itself is pure black).

### Text accent tokens (mint / coral used as text)
| Token | Light | Dark / AMOLED | Use |
| :--- | :--- | :--- | :--- |
| `colors.mintText` | `#2E7A53` (>= 4.8:1 on card, background, cardSubtle) | `#B8E0C8` (brand mint, unchanged) | Income amounts, positive totals, mint links on plain surfaces ("See all", network status) |
| `colors.coralText` | `#B9473A` (>= 4.8:1) | `#F4B8AE` (brand coral, unchanged) | Expense amounts, amounts owed |

Every text (and the icon next to it) uses these tokens, never `mint` / `mintGreen` / `mintDark` / `mintGreenDark` / `coral` / `peachCoral` directly. Where Dark used `mintGreenDark` on purpose, write `colors.isDark ? colors.mintGreenDark : colors.mintText`. The brand fills (`mintGreen`, `peachCoral`) stay for pills, badges, chart segments and backgrounds. `tests/uiConsistency.test.ts` checks the Light contrast and that Dark / AMOLED keep the brand values.

### Scrim (dimmed background behind popups)
Every centered dialog and bottom sheet dims the screen with the same theme value from `src/lib/scrim.ts` (hook: `useScrimColor()`): Light `rgba(15, 23, 42, 0.45)`, Dark `rgba(0, 0, 0, 0.72)`, AMOLED `rgba(0, 0, 0, 0.88)`. Never write a popup's own black overlay.

### Screen hues (`ScreenHue` in `src/config/theme.ts`)
Home mint is the brand. Savings (Gullak) has one vivid hero card, and since 3 Dec 2026 Insights has one too: a bright coral card, the partner of the mint card on Home (ADR 0027) (owner request 2026-11-21: the softened tints `#8267C1` / `#E0887B` looked dull and were reverted to the original hues):
| Token | Value | Use |
| :--- | :--- | :--- |
| `ScreenHue.gullak.from` → `.to` | `#8B5CF6` → `#581C87` | Gullak hero card. The Deposit and Change budget sheets are normal `BottomSheetModal`s; only the header badge is violet (ADR 0027 point 15). The Gullak card uses the type and anatomy of the Home card (16 semibold label, 40 bold amount, two columns of 13 medium + 18 semibold, a 76dp round piggy at the top right): total, "Saved in Dec", "Deposited in Dec" and the Deposit button; the budget and its "Change" link are one plain line under it (`SavingsBudgetRow`). White text is ~4.2:1 on `from` and higher towards `to`, so card text on it stays large or bold. |
| `ScreenHue.gullak.ink` | `#5B21B6` | Violet used as text on white (Deposit button). |
| `ScreenHue.insights.from` → `.to` | `#F07167` → `#FED0A8` | Top glow on Insights and on the Expense side of Add Transaction. |
| `ScreenHue.insights.card` → `.cardFill`, `.cardOver` | `#F9CFC6` → `#F2988A`, `#EE8475` | Every card that fills with spending: Insights and Custom date range top card. Base, filled part, over budget. The same in Light, Dark and AMOLED. Text, arrows and dots on it are `colors.forestGreen` (navy), never `textPrimary` (white on Dark). `cardFill` is also the calendar's "Most" day with navy text (55% and 30% of it = "More" and "Less", normal text). |
| (same hue) | | Insights full-screen year story (its entry on the Yearly tab is a normal `colors.card` card) (`src/screens/insights/YearStory.tsx`), text in `colors.forestGreen`. Text on top; under it a drawing of the slide's own numbers (`YearStoryVisuals.tsx`) fills the rest of the screen: navy ink at full or lower opacity, mint only for the Gullak. One layer grows once (600 ms ease-out, transform only, still with reduced motion). "Tap to continue" is on the first slide only. On Android the story's gradient is sized to the full screen so it also fills behind the navigation bar. |

The ambient top glow (`TONES` in `src/lib/ambientBackground.ts`) uses the same values. Never write these hex values in a component; import `ScreenHue`. Add Transaction passes `tone` by side: the Insights coral on Expense (spending), Home mint on Income. When a screen's tone changes, `AmbientBackground` fades the old wash + glow out over 240 ms (none with reduce motion).

### Filling cards and tinted tiles (ADR 0027)
| Token | Light / Dark / AMOLED | Use |
| :--- | :--- | :--- |
| `tintGullak` | `#F3EFFE` / `card` / `card` | Gullak tile |
| `tintDays` | `#E8F1FD` / `card` / `card` | Days left / daily burn tile |
| `tintPurchase` | `#FDF4DF` / `card` / `card` | Largest purchase tile |
| `inkDays`, `inkGullak`, `inkPurchase` | navy / `#7DB8FF`, `#BFA2FF`, `#FFCB66` (Dark and AMOLED) | The number on those tiles (and the days ring). **One bright card per screen, calm tiles:** on Dark / AMOLED a tile is a plain card with a border and only its number has colour, because dark blue, brown and olive tiles looked muddy. Light keeps tinted tiles with navy numbers |

- **`<FillSurface />`** (`src/components/ui/FillSurface.tsx`): the card is the progress bar. `ratio` = share of the budget used; `ratio={null}` = no budget, plain tint. 500 ms ease-out, transform only, off with reduce motion. Its edge drifts like slow water when the screen opens (one wave in 6 s, 5dp each way, then it rests): the shape slides up by one wave on the native driver; the fill level and the text never move. It does not run when the screen or the app is not in front, with reduce motion, and when the card is empty or full. **Decorative motion must rest within 6 seconds** (ADR 0027 point 14): no endless loop in a background or a card, an idle screen draws no frames. Only on the Insights and Custom date range top cards (ADR 0027 point 11). Always write the amounts on it too (colour is never the only signal).
- **`<SlideToConfirm />`** (`src/components/ui/SlideToConfirm.tsx`): the last step of a RARE money move, where a stray tap must not be enough: Gullak deposit, "mark as paid", "mark as money back", changing the budget type. 60dp track, 48dp white thumb, the label says what happens ("Slide to deposit ₹500"). It confirms on release past 85% of the way, fires once, and goes back without a bounce otherwise; a tap only nudges the thumb. A screen reader confirms with a double tap. Never use it for everyday saves (Save Expense), for deletes (confirm dialog or Undo bar) or for anything that is not money.
- **History header**: the month pill shares the 44dp height and curve of the round Search and Filter buttons (owner decision 4 Dec 2026, an exception to the 36 / 48 / 60 button ladder), 16px semibold label, and its down chevron sits 5dp low in its box so it reads as centred beside the letters.
- **History list** (`HistoryScreen`): each day heading shows the day with its totals on the right ("−₹X   +₹Y"). Under a heading a row's right side is only the amount; the time it was logged sits in the subtitle ("Food, UPI, 4:12 PM"), for entries added on their own day. The header's month button (36dp pill, "Dec" or "Dec '25") names the month at the top of the list and opens `history/HistoryMonthSheet` (56dp rows, only months with entries). With a search, category or filter on, one plain line above the list says "12 entries, ₹4,310 spent, ₹500 added" (the sum of the day headings).
- **History filter sheet** (`src/screens/history/HistoryFilterSheet.tsx`): equal columns of 36dp chips (3 for short labels, 2 for amounts) that line up with the 56dp boxes below them. Choices stay a draft until "Show N entries"; closing keeps the old filters. Active filters show as removable chips under the category pills, and the filter button turns mint.
- **Text on every `tint*` is `textPrimary`** (on the coral top card it is navy in every theme); labels may be `textSecondary` on the tile tints, never on a fill (contrast, `tests/fillingCards.test.ts`).
- **`<InsightTile />`** (`src/components/InsightTile.tsx`): number 24 bold, 13px label, then an optional strong `note` (a name) with a short coloured result (`pill`, "On track", "+40%") and a quiet `detail`. `value` is always a number; a name goes in `note`. Top right: a 32dp icon badge (`icon` + `badgeColor`) or a `TileRing` for a share of a whole; a chevron when it can be tapped. Lay tiles out with `InsightGrid` (same file): rows of two, a `wide` item on its own row, a last single tile fills its row.
- **`<BudgetPartsCard />`** (Weekly / Monthly Insights, only after a budget switch): plain card right under the top card, one row per budget. Title = the newest switch in a few words, 14px semibold ("Switched to weekly on Fri"). Left = days and budget type, right = "₹140 of ₹200" and what is left or over; only the over amount is `coralText`.
- **Second Insights tile** (`secondTile` in `BreathingStripShell`): "Added to Gullak" on `tintGullak`, or "Money in" as a plain card with a `mintText` number when the period has no budget. Same place on every tab. A tile that needs more words takes a full row (`wideTile`: the month budget share, with a `TileRing`).
- **`<SpendCalendarCard />`** (Monthly Insights): 40dp day cells, radius `BorderRadius.input`, mint = no spending, three coral strengths, today outlined, a day with spending opens History.
- **`<CategoryPills />`** (By Category, inside `CategoryBreakdownCard`, the one card for Insights and Custom date range): 36dp pills in `pastelColor(slice colour)` with navy text (a faded colour such as Entertainment gets a minimum saturation here and in `dustyColor`, so it matches its icon; a true grey stays grey); tap selects the donut slice, the others fade to 35%. The text beside the donut opens the category.
- **`<BudgetLeftText />`** (Add Transaction): one centred 14px line under the amount, no box. The amount is `textPrimary` semibold and the words `textSecondary`; over budget the whole line is `coralText`. It belongs to the amount, so it never becomes a bar, card or pill.

### Pill & Container Surface Rule
- **Segmented Control Containers:** Strictly use `colors.cardSubtle` with border `colors.borderSubtle`. Never use raw card background or pitch-black for pill tracks; tracks must maintain an elevated, subtle surface across all themes.
- **Active Pill Contrast:** Active pill background uses `colors.mintGreen` or `colors.peachCoral`. Active label text must strictly use deep contrast `colors.forestGreen` (`#1A2B4C`) + `FontFamily.semibold`. **Never use white or matching light text on an active pill.**

---

## 9. Reusable Component Specifications

### Canonical UI Primitives (`src/components/ui/`)
1. **`<AppButton />`**:
   - Variants: `primary` (mint + navy text), `secondary` (cardSubtle + textPrimary, 1px borderSubtle), `outline`, `danger`, `ghost`.
   - Sizes: `cta` 60 (18px label), `standard` 48 (16px label, default), `compact` 36 (14px label). Always `BorderRadius.pill`. Press = scale 0.97 spring (`Motion.springs.press` / `release`), off with reduce motion. Disabled = 50% opacity. `loading` shows a spinner in the label colour.
   - `danger` uses the alert dialog palette (`alertButtonPalette('destructive', …)`): `#DC2626` + white in Light, soft red + navy text in Dark, soft red + black in AMOLED (all >= 4.5:1). An icon on a danger button must use the same text colour.
   - Use it for every real button (Save, Cancel, Continue, Log Out, Delete Account). Hand-made buttons remain only where the look is special and documented (Add Transaction save, Add Category save, Budget / Cadence / Gullak sheet footers, auth screens).
1b. **`<HeaderBackButton />`** (`src/components/ui/HeaderBackButton.tsx`):
   - The only back button. Plain 24px `ArrowLeft` in `textPrimary`, no circle, `hitSlop` 10 (44dp), dims on press, `accessibilityLabel="Go back"`. Default action: go back if possible; pass `onPress` for a custom one (Reset Password falls back to Auth) and `disabled` while saving.
   - Never draw an `ArrowLeft` back button by hand (the step-back arrows inside the Gullak deposit and period renewal sheets are the only other arrows). Pages with a title use it through `ScreenHeader`; only Auth and Profile Setup (arrow above their own big heading) use it directly.
1b-ii. **`<ScreenHeader />`** (`src/components/ui/ScreenHeader.tsx`) — the title bar of every pushed page:
   - **Header rule:** main tabs (History, Insights, Savings) show a 28px left-aligned title and no back button (iOS large-title pattern). Every pushed page uses `ScreenHeader`: a 48dp bar 4dp below the safe area, back arrow on the left, optional actions on the right (16dp apart, icons 20px with `hitSlop` 12), and a **20px bold title centred on the whole bar** (Apple HIG navigation bar, Material 3 center-aligned top app bar). Content starts 8dp below the bar.
   - The title sits in an absolute layer inset by the same amount on both sides (the wider of back side and measured right side), so it is exactly centred and never jumps when the actions are measured. Long titles shrink to 80% on one line (`adjustsFontSizeToFit`), and the title is announced as a heading (`accessibilityRole="header"`, also on the three tab titles).
   - Props: `title`, `showBack` (default true), `onBack`, `backDisabled`, `right`, `inset` (default true = screen gutter; pass false when the parent already pads), `style` (e.g. `marginTop: insets.top + Spacing.micro` on screens without a safe-area padded container).
1b-iii. **`<EmptyState />`** (`src/components/ui/EmptyState.tsx`): the one empty state; see §11.
1c. **Press feedback** (`src/lib/pressFeedback.ts`):
   - Rows, icon buttons, chips, pills, links and small buttons: `PressableOpacity activeOpacity={PRESS_DIM_OPACITY}` (0.7). Always pass `activeOpacity`: the component's 0.2 default makes the element nearly vanish (`tests/uiConsistency.test.ts`).
   - Real buttons: `AppButton` (scale).
   - Only full-screen backdrops and invisible tap areas may use a raw `Pressable` without feedback (`tests/uiConsistency.test.ts` lists the three exceptions).
2. **`<AmountText />`**:
   - Shared wrapper ensuring consistent `₹` symbol placement, font sizing, and optional rolling digit animations.
3. **`<SegmentedControl />`**:
   - Container height 48px, deep text contrast.
   - **Label size**: 15px semibold (16px on Add Transaction), the same size for every label of one control; `BouncyCategoryFilter` uses 15px too. `segmentedLabelFit` makes all labels smaller together only when the longest does not fit its slot. Never `adjustsFontSizeToFit` in a pill: React Native's Android search loses pixels on every step, so a 14px label that fits was drawn at about 12px.
   - **Liquid pill** (`src/lib/segmentedMotion.ts`): the pill's left and right edges ride two springs on the UI thread. The edge in the direction of travel uses `LEADING_EDGE_SPRING` (`stiffness 700, damping 46`), the back edge `trailingSpringFor(slots)` (`stiffness 420 + 80 per extra slot`, 0.97 of critical damping), so the pill stretches while it moves and lands at its exact width (under 1px overshoot). The trailing edge is distance-aware on purpose: with one fixed spring an All -> Monthly jump stretched the pill to 1.56x (a blob); now it is about 19% / 28% / 29% for 1 / 2 / 3 slots and every jump lands in about 285ms.
   - **Transform-only drawing (ADR 0020)**: the pill is two round caps + a flat middle that is scaled + one shadow box (`pillPiecesFor`). `width` is never animated (a layout prop: Yoga + shadow-tree commit every frame), and only the flat middle is scaled, so the round corners never squash. Shadow = `PILL_BOX_SHADOW` on a fill-less box drawn under the pill. Pill colours must be opaque (`isOpaqueColor`; anything else falls back to one scaled box). The scaled pieces use a FIXED base width (`PILL_PIECE_BASE` in `SegmentedControl`, `BODY_BASE_WIDTH` in `BouncyCategoryFilter`), never the measured slot width: on the first layout the native view gets a new width one frame before the UI-thread transform does, which drew the pill stretched across every option for one frame.
   - **Label colour follows the pill**: each label is drawn twice (inactive colour + active colour on top). The top copy's *opacity* follows the pill's live centre (`labelActiveProgress`). Opacity on a View is a cheap GPU property, so this does not bring back the per-frame `setTextColor` cost removed in FIN-13.
   - **Geometry**: slot width comes from `optionWidthFor` (border excluded). Ignoring the border made the pill drift up to ~1.5px off the labels on the last option.
   - **Labels**: each label is drawn twice; the inactive-colour copy fades out (`inactiveLabelOpacity`) as the active copy fades in, so no grey fringe shows around the active text.
   - **Haptics**: selection tick only when the selection really changes (like `UISegmentedControl`); on iOS also a soft impact when the pill lands. Android gets the single tick only (no double buzz). Honours OS reduce-motion (snap, no stretch, no wait).
   - **`commitOnSettle`**: heavy screens (Home, Expense | Income, Insights, Savings history) receive `onChange` only when the pill has LANDED (both edges within 1px; exact per tap from `pillLandingMs`, ~300-350ms). A React commit during the glide pauses Reanimated's UI commits and freezes the pill, so nothing commits mid-glide. `PILL_COMMIT_MS` (= `PILL_SETTLE_MS`, 320ms) is only the fallback before the control is measured. The soft landing tick (iOS) fires at the same landing time. Rapid taps debounce clean. Any other touch delivers the pending value first (touch fence, `selectionCommitFence.ts`), so a form can never save a stale value. Cheap forms (Cash/UPI, Profile) report at once.
4. **`<GradientIconBadge />`**:
   - Mandatory for all category icons, feature badges, and Gullak/PiggyBank symbols. Despite the name it is a soft **solid pastel** of the colour with a **navy icon** (`#1A2B4C`) on a **rounded square** (3 Dec 2026, `getBadgeColors` in `src/lib/colorUtils.ts`): the same look as the Home card and the Insights category pills. The hue is kept; lightness is fixed (0.75 on Dark / AMOLED, 0.86 on Light) and saturation held (0.38 to 0.60 / 0.45 to 0.70; a true grey stays grey), so every badge has the same weight and the icon is readable on any colour a user picks (`tests/colorUtils.test.ts`). Corner = 32% of the size. No gradient, no rim light.
   - **Things are rounded squares, people are circles**: only `PersonInitial` (Ledger, bold letter at 45% of the circle) is round, plus the 24dp badge inside a category chip, which follows the chip's round end. A transaction always shows its category icon, never the first letter of its note.
   - The icon takes the render-prop `iconColor` (or `colors.forestGreen`), never `colors.textPrimary`: that is white on Dark / AMOLED and disappears on the pastel.
   - **Grouped lists (Ledger pattern)**: long lists of similar rows (Ledger, Savings history, Notifications) are split into groups. Each group has a sentence-case label ("This week", "Yesterday, 1 Dec"; `FontSize.bodySmall`, semibold, `textSecondary`, no capitals, no tracking since 2 Dec 2026) with an optional total on the right (History day-header wording "−₹X  •  +₹Y", `mintText` / `coralText`), then ONE card (`colors.card`, `borderSubtle`, `BorderRadius.card`) holding the rows, separated by a hairline `borderSubtle` divider (none under the last row). More of the list shows whole groups, never half a group: Savings history loads them as the user scrolls near the end (no button), History keeps its "See More" button (ADR 0015). Dates inside a group skip the year when it is this year. Row amounts use `mintText` / `coralText`.
   - **Keypad (`KeyButton`, `keypad*` tokens)**: digits sit on the neutral key surface; operators (÷ × − +) use a soft mint tint with a mint sign, and delete a soft coral tint with a coral icon (Light: `#E8F5EC` / `#2E7A53`, `#FCE9E6` / `#B9473A`; Dark & AMOLED: 16% brand tints with `#B8E0C8` / `#F4B8AE`). Never solid fills: the amount and the Save button must lead.
   - **Insights cards**: the key numbers under the top card are `InsightTile`s (ADR 0027); every other insight is an `InsightTile` without a tint, in one "Highlights" section (`InsightsExtraSections`, `highlightTiles.tsx`); a card that shows a split of one amount into 2+ parts (time of day, Gullak sources) is a wide `InsightBreakdownCard` (one part: a plain tile with a sentence, never a bar filled 100%) (`src/screens/insights/`): one 10dp stacked bar in `CATEGORY_PALETTE` colours, one small column per non-zero part (share, amount, name, hours), an optional line kept out of the bar. Gullak parts and badges use `#ADEBB3` (§9.9).
   - **No emoji as icons in data**: pills, badges and rows that show numbers or status use drawn icons (Lucide, `PiggyBankCoinIcon`, a coloured status dot), never emoji in the text (🐷 🟢 ⚠️ 🎉 📅 🪙 ✎ were removed in 2026-11). The notes under the Insights numbers are plain text; `pillIcon: 'onTrack' | 'highBurn'` draws a status dot before them in `BreathingStripShell` (INS-002). A one-off celebration title (e.g. "You're Up to Date 🎉") may keep its emoji.
   - **Savings history rows** (`SavingsRecordRow`): every row has a 44dp badge (mint piggy for a deposit, `cardSubtle` tile with a calendar icon for a day or period), so the text starts at one line. Saved = mint "+₹250" / "Saved". Over budget with no Gullak money used = grey "₹0" / "Saved". Red (`coralText`) only when Gullak money was used: "-₹31" / "From Gullak". A day without a budget (Pure Mode or a skipped day) = "Spent ₹40" or "Nothing spent", with a grey "No budget" and no amount on the right; never "Untracked". The group total uses the same numbers.
   - **Info badge (`MoneyHelpBadge`, `src/components/MoneyExplainerModal.tsx`)**: the small tappable line icon (lucide `Info`) next to a title that opens a "how it works" explainer. `textSecondary` by default, white on the violet Gullak cards (`color` prop), announced as "How this works". It never uses mint, warning amber or a "!".
5. **`<RollingText />`**:
   - Vertical odometer-style digit rolling animations on amount updates and screen focus across Home, Savings, and Insights.
   - Zero-flash planning: rolls are planned synchronously during render on frame 0, mounting `DigitWheel`s immediately from the old value to the new value with zero frames of static new text leaking to the display.
   - Feel (`src/lib/rollingText.ts`): `ROLL_DURATION_MS` 460, `ROLL_EASING` `(0.22, 1, 0.36, 1)` long soft landing, `ROLL_STAGGER_MS` 18 (left-to-right ripple). No per-glyph opacity animation on purpose: it would add hundreds of animated nodes per roll on Home.
6. **`<AnimatedToggle />`** (the only on/off switch; no native `<Switch />` anywhere):
   - "Squish" motion from `src/lib/toggleMotion.ts`, all on the UI thread (Reanimated): fast and fluid slide (`SLIDE_SPRING` stiffness 720, damping 44) with subtle press cushion (`PRESS_STRETCH_FACTOR` 0.25) so the thumb does not awkwardly elongate in place before moving. During the slide the thumb is longest mid-trip (front edge leads, back edge lags, `sin(pi * progress)`), then lands with a tiny squash.
   - One clamped slide spring (`SLIDE_SPRING`), so the thumb never pokes past the track end. The resting edge stays on the track end while pressed, so the stretch always grows toward the middle.
   - Look (21 Nov 2026): no "ON / OFF" words. OFF = neutral track (Light `#E2E8F0`, Dark/AMOLED `rgba(255,255,255,0.16)`) with a white thumb; ON = the whole track filled with `onColor` (default `colors.mintGreen`) and a thumb that contrasts with that fill (`toggleThumbOnColor`: navy `#1A2B4C` on a light fill, white on a dark fill). `offColor` is the OFF thumb colour, `trackColor` the OFF track.
   - Fill and thumb cross-fade over `colorDuration` (200ms) using layer **opacity**, never per-frame colour interpolation (FIN-13 rule). Selection haptic on every change. Honours OS reduce-motion (instant, no stretch).
   - Geometry is unchanged (1px border, 2.5/3px padding, same thumb size and travel for 50x26, 52x26 and 58x30). Public props unchanged; optional `stretch`, `colorDuration`, `pressScale`, `haptics`.
   - Controlled: the thumb moves only when `value` changes, so a handler that refuses the change keeps the switch where it was.
7. **`<BouncyCategoryFilter />`**:
   - Horizontal category filter pill bar for `HistoryScreen`.
   - Edge fades: a 28px fade into `colors.cardSubtle` appears on a side only while more pills are hidden there (left after scrolling, right until the end). They never take touches. The Add form's category chips do the same: their left fade appears only once the row is scrolled (at rest it darkened the first chip). Their badge anatomy is under "Add Transaction amount, chips & save button".
   - UI-thread `react-native-reanimated` worklets (`useSharedValue`, `useAnimatedStyle`, `withSpring`, `cancelAnimation`).
   - Hardware-accelerated transform-only animation (`transform: [{ translateX: pillX.value }]`, static `left: 0`), preventing per-frame Android native relayout passes.
   - Apple-calibrated critically damped spring slide (`stiffness: 447.4, damping: 49, mass: 1, overshootClamping: true`) preserving pure stadium pill geometry (`BorderRadius.pill`) with zero scale distortion.
   - Synchronous touch-driven dispatch (`handleSelect` launches animation immediately on touch before `onChange` state updates).
   - Zero-shift typography architecture: invisible placeholder (`hiddenPlaceholder` with `opacity: 0`) locks tab width; the placeholder and both label layers use the same `FontFamily.semibold`.
   - Fixed outer container height `ControlHeight.standard` (`48px`), stadium pill geometry (`BorderRadius.pill`), with clipping `overflow: 'hidden'` preserving rounded ends.

8. **`<Skeleton />`** (`src/components/ui/Skeleton.tsx`, motion numbers in `src/lib/skeletonMotion.ts`):
   - A `colors.cardSubtle` placeholder shape (width, height, radius; default radius `BorderRadius.pill`) for content that is still loading.
   - Gentle opacity pulse on the UI thread (`0.55` to `1`, `700ms` each way, forever). With reduce motion ON it does not pulse and rests at `0.8`.
   - **Rule:** use it only where it replaces a block of content (a list, a card, a grid), shaped like what will replace it. Keep `ActivityIndicator` inside buttons, next to a short label (for example the month label of the streak calendar, "Loading categories..."), and for operations that report progress (scanning, recovering). Never hide data that is already on screen behind a skeleton.
   - The screen that shows a skeleton labels the group for screen readers (`accessibilityLabel`, `accessibilityState={{ busy: true }}`); the shapes themselves are hidden.

9. **`<SwipeableHistoryRow />`** (`src/components/SwipeableHistoryRow.tsx`):
   - Native gesture-driven swipeable container for transaction and Gullak feed items in `HistoryScreen`.
   - Built on `react-native-gesture-handler` (`Gesture.Pan()`) with strict directional activation thresholds (`activeOffsetX([-10, 10])`, `failOffsetY([-8, 8])`) guaranteeing uninterrupted vertical scrolling in `@shopify/flash-list`.
   - Apple Fluid Interfaces architecture: `contextX` tracking to eliminate touch-start jumps, exponential momentum projection (`project(velocityX, 0.992)`), progressive rubber-banding (`rubberband(overshoot, ACTION_WIDTH * 1.4, 0.45)`), and ultra-snappy velocity handoff springs (`mass: 0.6, damping: 22, stiffness: 320`).
   - Dynamic expanding underlay (`Math.max(ACTION_WIDTH, -translateX.value)`) eliminating empty gaps during overswipe, accompanied by choreographed scale/opacity transitions and press compression (`scale: 0.92`).
   - **Clear all in Notifications** (owner-approved 2026-12-03) uses the same 5 s Undo bar: the list hides at once, no dialog.
   - **Delete has no dialog** (owner-approved 2026-12-02): tap Delete → `onDeleteRequest` (money check, false = row stays) → the SAME red (`peachCoral`) button grows into the full-bleed row (corners square off, insets close; no second layer, so no blink) while the row slides out (240 ms ease-out) → the row folds to zero height (200 ms) → `onDelete` starts the 5 s Undo window (`UndoDeleteBar`, `src/store/undoDeleteStore.ts`). `resetKey` (the item id) clears a recycled cell. Reduced motion: no animation, the row just goes to the Undo bar.
   - Multi-row coordination (`isOpen`, `onSwipeOpen`, `onSwipeClose`) ensuring at most one row remains revealed at any moment across the feed.
   - Reveals a brand-aligned underlay action button (`colors.peachCoral` / `#F4B8AE` background with high-contrast `colors.forestGreen` / `#1A2B4C` icon and text) with tactile haptic feedback (`Haptics.ImpactFeedbackStyle.Light` on snap open, `Medium` on destructive press) and explicit confirmation dialog, protecting against accidental deletions.

10. **`<AppAlertModal />`** (`src/components/ui/AppAlertModal.tsx`, store in `src/store/alertStore.ts`):
    - Unified, themed replacement for stock white Android `AlertDialog` across Light, Dark, and AMOLED themes.
    - Glassmorphic card styling (`BorderRadius.card`), WCAG AAA text contrast (`colors.textPrimary` bold 18px title, `colors.textSecondary` medium 14.5px message), and the shared scrim from `src/lib/scrim.ts` (`0.45` slate Light, `0.72` Dark, `0.88` AMOLED), the same one every popup uses.
    - Ease-out motion, no spring and no bounce (`scale: 0.95 -> 1.0` over 200 ms on `(0.23, 1, 0.32, 1)`, `opacity: 0 -> 1`) with fast 130ms exit choreography.
    - Tactile pill buttons (`BorderRadius.pill`, 48px height): `0.96` press compression, `expo-haptics` tactile feedback, danger/mint/subtle variant styling from `src/lib/alertButtonPalette.ts`. Every button is >= 4.5:1 in all three themes: destructive is `#DC2626` + white in Light, `colors.danger` + dark text (`#1A2B4C`, AMOLED `#000`) in Dark/AMOLED (white on the soft red was 2.77:1). Button labels are capped at `FIXED_SHAPE_MAX_FONT_SCALE`.
    - Safe lifecycle: the first tap closes the dialog and every later tap is ignored (a double tap on Delete runs it once); the chosen action runs exactly once after the exit, even if the exit animation is interrupted; the entrance plays once per alert (`id`); an alert asked for while another is open is queued, not swapped in (the same title + message is ignored as a duplicate).
    - Edge-to-edge window (`statusBarTranslucent` + `navigationBarTranslucent`), so the scrim also dims the system navigation bar.
    - Defensive UX: automatic keyboard dismissal on trigger so the card is never obscured, and capped message `ScrollView` (`maxHeight: 220`) ensuring long multi-line alerts never push action buttons off-screen.
    - Zero-touch runtime interception: `patchNativeAlert()` routes all legacy `Alert.alert` calls automatically.

### Home Card Details Sheet & Hero Card Geometry (`BrandedHeroCard`)
- **Hero card content, Budget Mode (3 Dec 2026):** no boxes inside the card, and every number shows once (only the Gullak row may repeat what is left). The words come from `heroCardCopy` (`src/lib/heroCardCopy.ts`). Only the budget pill (the one Home opens on) and All say "Left"; every other pill says "Spent" and its ring shows the biggest category's share ("38% Food") (`UX-005`). Title, one 40px amount (shrinks to clear the ring; literal size, only on this card), two columns (see "Nothing spent" below) without + / − signs (**Spent** and **Budget** / **Budget + income** / **Money in** (All) / **Budget + other money** (older money paid Pure Mode days of the view); 13px label, 18px amount), and the Gullak row under a hairline (the same on every pill, see "One height" below). The ring says "spent" in small letters on a quiet navy-tint track. Over budget uses `#991B1B`, which is readable on mint in every theme.
- `HeroDetailsSheet` is a `BottomSheetModal` (with `swipeToDismiss`: grab handle 40×5, drag follows the finger, backdrop lightens with the drag, closes past 28% of the sheet height or on a flick > 900pt/s, otherwise springs back) with `colors.cardSubtle` section cards (`BorderRadius.input`, `Spacing.block`), caption section labels and `FontSize.bodySmall` rows. No new tokens.
- The Home ring (`DonutChart`, used in BOTH Budget Mode and Pure Mode) sweeps on the UI thread via `useRingSweep`: from empty the first time it is shown, then it glides from where it is whenever the value changes (pill switch, new expense). Coming back to Home does NOT replay the sweep (an unchanged number stays still, like an instrument).
- The ring shows the REAL spent percent (`UX-004`, `src/lib/heroRing.ts`): ₹460 of ₹250 = `184%`. Above 100% a second, darker lap (`#991B1B` over the `#EF4444` first lap) is drawn from the top, at most two laps; the text caps at `999%+`.
- **The line under the amount is only for news**: "₹276 taken from Gullak" (first, on every pill) or "Budget used up" (while income or other money is left after the running budget is gone). On a normal day the line is blank, but its place stays. The Gullak row says what is in Gullak (the Savings card number, `totalAccumulatedSavings`) and what tonight adds: "₹4,200 in Gullak, +₹140 tonight" ("on Sunday" / "at month end" for a weekly / monthly budget). While Gullak is empty it says "Unspent ₹140 goes to Gullak tonight". The budget is never called "Income" or "allowance" here.
- **One height (owner, 3 Dec 2026):** the Home card has the same height on All / Daily / Weekly / Monthly, so Recent Transactions never moves when the pill changes. The top (title, amount, line, columns, ring) belongs to the pill; the row under the hairline (Gullak) is about now and never depends on the pill. The line under the amount always keeps its place (`captionSlot`, Budget Mode). Never add a part to this card that shows on some pills only.
- **Pure Mode card** looks like the Budget card (3 Dec 2026): 40px amount, the same ring ("spent") and the same column style, with **Inflow** and **Outflow** without + / − signs. Title from `getPureHeroTitle`; no line, no Gullak row, and no details sheet (it would only repeat the card).
- **Nothing spent:** the two columns stay ("Spent ₹0", "Budget"), so the card looks the same on every pill and every day (owner, 3 Dec 2026).
- The details sheet hides ₹0 rows, and a section with no row left (`buildHeroDetails`). When pre-period funds (`otherMoneyUsed`) paid part of the period's spending, `"From earlier balance"` is shown under `Money in`, and `"from income"` Gullak deposits in the period appear as `"Moved to Gullak"`, so the sheet reconciles with `Budget + other money` and `Total spent`.
- The card opens its breakdown: a 16px chevron after the title says so (no hint line under the card). The **Recent Transactions** link reads **See all ›**.
- **Recent Transactions** (heading written with two capitals, 20px like every section title; owner, 3 Dec 2026) have no day headings (tried and removed the same day: the owner found them confusing). The date sits under the amount of each row (`recentRowDateLabel`). Day headings are only in History. `ItemRowShell` has no side padding: icons and amounts sit on the same edges as the heading. The heading is 24dp under what is above it, with no line under it.
- **Money friends owe is not on Home** (owner, 3 Dec 2026): the row "₹2,050 to get back from 4 people" made the card too tall and was removed. It is only in the Ledger, opened from the people button in the Home header, which has no dot: red is for alerts.
- Splash: entrance/exit are single Reanimated clocks; the bloom is a full-screen centred layer above all splash content; handoff goes through the mint `SplashCover` (above the navigator, below the app-lock overlay). The Home card is a `Pressable` and shows at most one caption line.
- **Hero card caption boundary**: in `BrandedHeroCard`, `captionRow` is nested inside `topSection`, sharing the exact `paddingRight: podSize + GAP + 6` constraint to prevent the line from protruding into the top-right circular chart pod and SVG socket cutout.
- **Money taken from Gullak** is one 14px navy line with a `PiggyBankCoinIcon`, without a box. It is said once, in the line under the amount, never in the Gullak row.

### Expense Detail actions & funding (`ExpenseDetailScreen`, `ExpenseFundingCard`)
- **Name, then amount**: 56dp category badge, the name (the note in full, or the category without a note; the same name History shows), the category (or "No note added") in grey, then the hero amount. Date, time and payment sit in one row of small columns (icon, value, label) at the top of the details card. The time shows only when the entry was added on its own day (`historyRowTimeLabel`).
- Edit and Delete appear ONCE, at the bottom (thumb reach): `AppButton` primary "Edit Expense" (pencil icon) and a quiet `ghost` "Delete Expense" in `colors.coralText` with a trash icon (the confirm dialog guards it). No header icons.
- The type (Income / Transfer / Money back, `StatusBadge`: coloured text, no box) is centred under the centred amount.
- **Funding card** (`ExpenseFundingCard`, 3 Dec 2026): one line for each source (32dp badge + "₹180 paid from income, over budget"), no title, badge or callout that repeats it. Gullak lines and "over budget" are `coralText`. The explanation line shows only when the sources do not cover the amount.
- **No list of other entries** (owner, 3 Dec 2026): the "More from {name}" card was removed, and the buttons sit at the bottom of the screen (`actionsContainer`, `marginTop: 'auto'`); a long page scrolls to them.
- In Budget Mode the funding card explains where the money came from, so the "Deducted from" row is not repeated in the details card (it stays in Pure Mode and for income, where the card is not drawn).

### Spending Flow chart (`SpendingFlowChart`)
- Spending bars use the expense coral (Dark `#F6C4BB → #E0887B`, Light `#F0A193 → #C9604F`); the peak day label is `colors.coralText`. Green is kept for "good" (saved, income).
- Bars are 32dp wide on no track; an empty day is a 3dp stub, so it never reads as a bar.
- **Reference line**: each item can have a `line` value (the day's own daily budget, or the average month), drawn dashed in `textPrimary` with its meaning at the top right (`lineLabel`). Bars within the line are at 50%, bars above it are solid. Bars and line share one scale (`lineChartHeight`): a bar crosses the line only when its amount does, and the line keeps at least 40dp beside one huge bar. Weekly / Monthly budget days and Pure Mode days have no line.
- Also used on Category Detail ("Last 6 months", `INS-013`): plain `colors.card` summary card with the category badge, then the chart, then the entries. Tapping a month shows it; tapping it again goes back.

### Split & Money Back Components (`src/components/split/`)
Built only from existing tokens and primitives (no new tokens): `SplitExtras` (a `FormRow` switch in the Add Transaction details card; once on, name / share fields + suggestion pills open inside the row; the switch calls `onReveal`, only text fields call `onFieldFocus`), `TransferExtras` (a one-line `FormRow` in the same details card; its explanation and the "Yes, always" / "Only this time" choice open inside it when on; "Yes, always" is never disabled: without a descriptive note it focuses the note field and the line under the pills turns `coralText` to say a note is needed), `MoneyBackExtras` (mode pills + person / expense option rows), `MoneyBackSheet` (`BottomSheetModal` with `AppButton` footer), `SplitDetailCard` (detail-screen card, `BorderRadius.card`, `Spacing.surface`). Pills use `BorderRadius.pill`; the active pill uses `colors.mintGreen` with `colors.forestGreen` text.

### AutoLog Review Sheet Specifications (`src/components/autolog/ReviewSheet.tsx`)
- **Compact Split-Row Receipt Card**: Top summary card employs a balanced split row (`summarySplitRow`): large amount (26px, `FontFamily.bold`) and merchant title on the left; account name (`accountPill`, plain text) and date/source on the right. Raw SMS text is condensed into a 1-line italic quote box (`summaryQuoteBox`), eliminating 30% vertical height and right-side void space.
- **Horizontal Category Chip Scroll with Edge Fades**: Matches `ExpenseFormScreen.tsx` with horizontal chip scrolling (`categoryList`), left/right SVG LinearGradient edge faders (`reviewCategoryFadeLeft`, `reviewCategoryFadeRight`), animated scale press feedback, the same 24dp category `GradientIconBadge` in unpicked chips, and category SVG gradient fills (`getCategoryChipGradient`). The chips show only the categories of the chosen side (income categories for income). There is no "None" chip: a category must be picked before the primary Save button turns on (only "Settle with <person>", "Mark as self transfer" and "Teach Format" work without one).
- **Uniform 48px Stadium Pills**: "Remember preference", "Mark as Self Transfer", and "Save and split with friends" strictly share uniform 48px stadium pill height (`ControlHeight.standard`, `BorderRadius.pill`).
- **Self Transfer Action & Invariant**: "Mark as Self Transfer" confirms and purges any pre-logged expense, updates status to `'transfer'`, registers the transfer rule in `self_transfer_rules`, and persists merchant preference to automatically route future transfers as non-expenses.
- **Optional Note**: "NOTE (OPTIONAL)" label + 48dp `inputBg` field (`noteInput`, max 200 characters, the ledger's cap); the placeholder is the payee name that is saved when the field is left empty. The sheet lifts above the keyboard (`avoidKeyboard`) whenever it is not Discovery.
- **Bottom Action Hierarchy**: 60dp primary Save button (`AppButton size="cta"`) and text-link secondary actions with a 44dp touch target ("Not a transaction" · "Delete transaction" / "Discard review").
- **In-sheet confirm (no stacked dialog)**: "Not a transaction", "Discard review" / "Delete transaction" and "Mark as Self Transfer" swap the footer for a short question with 60dp `cta` buttons and a Cancel (`confirm` state). Never open `Alert.alert` / `AppAlertModal` on top of this sheet: a dialog stacked on the sheet's Modal sometimes needed two taps on Android (guarded by `tests/reviewSheetLayout.test.ts`). `run` takes a synchronous `busyRef` so a fast second tap never runs an action twice.

---

## 10. Animation & Motion Physics

- **Apple WWDC-Calibrated Springs:** `BouncyCategoryFilter` uses a critically damped spring (`stiffness: 447.4, damping: 49, mass: 1, overshootClamping: true`). Its highlight is drawn transform-only like `SegmentedControl` (caps + scaled middle + shadow box), its labels cross-fade by opacity (never animated Text `color`), and the History list updates when the highlight lands (`categoryPillLandingMs`). `SegmentedControl` uses the two-edge liquid pill springs from `src/lib/segmentedMotion.ts` (see `<SegmentedControl />` above).
- **Create flows open from the bottom:** `AddExpense` and `EditExpense` use `fade_from_bottom` (rises quickly from the bottom and fades in, snappy task entrance like Google Pay and Splitwise); every detail page keeps `slide_from_right`.
- **Never animate a screen while its pill glides:** heavy re-renders wait for the pill to land (`commitOnSettle`, `pillLandingMs` / `categoryPillLandingMs`).
- **Pills animate transform / opacity / backgroundColor only.** Never `width`, `left`, `height` or Text `color` in a pill's animated style (`tests/pillButterySmooth.test.ts` fails if they come back).
- **Hardware-Accelerated Transform Sliding:** Sliding highlight pills animate exclusively via `translateX` (anchored at `left: 0`) and width, avoiding layout properties (`left`, `top`, `margin`) to guarantee 60/120fps motion without native Yoga relayout passes.
- **Fluid Layout Transitions & State Disclosures (Plans 001–006):**
  - **Onboarding Carousel Dots:** Morph between 8px circle and 28px stadium pill via `withSpring(targetWidth, Motion.springs.settle)` and active opacity interpolation.
  - **Ledger (4 Dec 2026, replaces the accordion):** two pages. `LedgerScreen` = the mint card, then people grouped "Owes you" / "Settled", one card per group, one simple row per person: `PersonInitial` 44, name, one line ("For 2 expenses", "₹1,300 paid back of ₹1,800" or "₹166.80 shared, all paid back"), the amount owed in `coralText`, chevron. The mint card shows what is still owed (Tier A) and, once some money has come back, a static tally bar (paid back / shared, `forestGreen`, track at 14%); when nobody owes anything it says "All settled up", never "₹0". `LedgerPersonScreen` = one person: `PersonInitial` 64 centred, "Owes you" + amount (or "All settled up"), one line "₹1,300 paid back of ₹1,800" when part is paid (no bar, owner decision 4 Dec 2026), then ONE list of expenses and payments, newest first, one card per month (`src/lib/ledgerTimeline.ts`; the year only when it is not this year). An expense is a square category badge with their share and "Settled" (grey), "₹500 left" or "Not paid yet" (`coralText`); a payment is the person's circle, "Paid you back", `+₹` in `mintText`. The 60dp "Settle ₹X" / "Settle all ₹X" button stays at the bottom. The bar never animates: it is a reading, not a celebration.
  - **App Lock Dissolve Exit:** Graceful 180ms dissolve (`opacity: 1 -> 0`, `scale: 1.0 -> 1.03`), unmounting cleanly on UI completion while immediately disabling pointer events.
  - **Dynamic Banner Layout Transitions:** Banners like `AutoLogHomeBanner` employ `LinearTransition.duration(240)` and snappy 180ms `FadeIn`/`FadeOut` to avoid jarring hero card displacement.
  - **Empty State Parity:** Screen empty states (e.g. `NotificationsScreen`) coordinate `opacity: 0 -> 1` and `scale: 0.96 -> 1.0` over 180ms (`Motion.duration.snappy`, `curves.easeOut`).
  - **Modal Spring Settle & Error Disclosure:** Profile dialogs settle with `Motion.springs.settle` (`scale: 0.95 -> 1.0`, `translateY: 12 -> 0`, `opacity: 0 -> 1`), and form validation errors reveal smoothly via `LinearTransition.duration(180)` and `FadeIn.duration(160)`.
- **Hand-made bottom sheet (Period Renewal; Cadence Switch uses `BottomSheetModal` since 4 Dec 2026):** one shared motion, `runSheetTransition` (`src/lib/sheetTransition.ts`): open = backdrop fade (220 ms; Vault 200 ms) + sheet spring `Motion.springs.sheet` from below (critically damped, damping 32: it settles with no bounce); close = backdrop 160 ms + slide 180 ms on the iOS drawer curve `(0.32, 0.72, 0, 1)`, then unmount; reduce motion = instant. Each sheet passes its own off-screen distance (500 / 450 / 400). New hand-made sheets use it; `BottomSheetModal` keeps its own gesture-driven motion.
- **Hidden popups do no work:** a popup that stays mounted while closed reads full-history store values through `useStoreWhileVisible` (last value while hidden, live value on open), so it never re-renders on background store changes.
- **Pull-to-refresh:** one native Material circle for the whole app (`AppRefreshControl`; Home hosts it through `RefreshScrollShell`). It drops once, spins, and slides up once. All four screens use the same `usePullRefresh` handler (`src/hooks/usePullRefresh.ts`), which keeps the circle on for at least 700 ms and never switches it off or re-configures it while it is refreshing; otherwise the native circle vanishes and pops back (blink).
- **Reduced Motion:** When `useReduceMotion()` (`src/hooks/useReduceMotion.ts`) is true, disable animations and use immediate snapping. It is the one app-wide hook: live (follows the OS setting while the app is open), one shared subscription (`src/lib/reduceMotionStore.ts`), and it starts from the value the system had when the app started, so there is no wrong first frame. Reanimated animations (`withTiming`, `withSpring`) already follow the system setting by default (`reduceMotion: ReduceMotion.System`), so no per-animation option is needed. `SegmentedControl`, `AnimatedToggle`, `useRingSweep` and `SplashScreen` still read Reanimated's `useReducedMotion()` (the same system value at startup). All layout transitions and spring effects bypass animation immediately when reduced motion is enabled.

- **Savings celebration** (`SavingsCelebration`): the only confetti in the app. A centred card (ease-out, no bounce), two party poppers from the bottom corners, a burst at 0.35 s, then rain from the top that fades near the bottom; 4.2 s in all, one linear clock, transform / opacity only, one success haptic at the burst, when the amount's digits spin (`RollingText`). Reduce motion: the card only. Colours come from `ScreenHue.gullak`, mint / coral tokens and `CATEGORY_PALETTE`. It shows once per budget saving (daily record or finished weekly / monthly budget, last 7 days, first time only yesterday), never for a Gullak deposit (`src/lib/savingsCelebration.ts`). The weekly / monthly renewal sheet comes after it and drops its "deposited to Gullak" line for a saving the confetti already showed.

### Haptics map (OPT-44)
Haptics have a fixed meaning. Never add a haptic to scrolling or to every keypad key (the small keypad of the Vault guard keeps the one it has today).

| Event | Haptic |
|---|---|
| Tab change | `impactAsync(Light)` in `BottomNavBar` (deliberate choice, kept) |
| Pill / segment change, toggle, picker or chip step | `selectionAsync()` |
| Primary button press (+ add) | `impactAsync(Medium)` |
| Save success (expense, deposit, budget, setup) | `notificationAsync(Success)` |
| Blocked action, validation error, guard sheet | `notificationAsync(Warning)` or `(Error)` |
| Destructive confirm (delete) | `impactAsync(Heavy)` once, on confirm |
| Swipe reveal | `impactAsync(Light)` |
Every call ends with `.catch(() => {})`. Save success is wired through `saveSuccessHaptic()` (`src/lib/saveFeedback.ts`) in the expense form (both save paths), the Gullak deposit and the budget save.

### Form field anatomy (stand-alone fields)
Sentence-case section label (14px semibold) → the control (56dp `ControlHeight.row`, `BorderRadius.pill`, `colors.inputBg`, no border) → optional one-line helper (caption, `textSecondary`, indented by `Spacing.surface`). Used where a form has one or two fields (Add Category name, the Gullak amount field, auth fields). Segmented options must fit at the control's normal size; shorten the label ("Paid back") instead of shrinking the font.

### Grouped form (Add Transaction, `FormGroup` / `FormRow`)
Choices made on every entry stay full-size sections; optional details go in ONE inset grouped card instead of a stack of labelled pills (ADR 0021, 2026-11-21 amendment).
- **Order**: amount (+ budget left) → (income only) What is this money? → Category chips (the one the form opened with first) → Cash / UPI / Card (no heading; income says "Added via") → details card (Date · Split with friends (expense) · Between my own accounts (new only) · Note, the field is the row, word counter once typed, recent notes under the card while focused). Every row is ONE 56dp line, no subtitle at rest; an explanation that matters only once a switch is on (self-transfer: "Won’t count as income, expense or Gullak" + the remember choice) opens inside the row, starting under the title. Sections are a label (`sectionLabel`, 12dp to the control) + control, `Spacing.gutter` between groups.
- **Choice controls** (payment way, What is this money?) are full-width 48dp (`ControlHeight.standard`) `SegmentedControl` tracks on `cardSubtle`, labels 16px; the payment way shows icons (16px). Never a thin 36dp track for a primary choice. The Expense | Income switch is one step bigger (full-width 56dp, `ControlHeight.row`) because it switches the whole page.
- **Switches** in rows are the app-wide `AnimatedToggle` size (58x30, as on Profile); never a smaller one in the same form.
- `FormGroup` (`src/components/ui/FormGroup.tsx`): `colors.card`, 1px `borderSubtle`, `BorderRadius.card`, gutter margins; hairline `borderSubtle` dividers between rows, inset to start under the title (none under the last row); `false` / `null` rows leave no gap.
- `FormRow`: 56dp minimum, a plain 20px line icon in `textSecondary` in a 24dp slot (the ON accent for a switch that is on; no icon tile), 16px semibold title, optional caption subtitle, a right accessory (value + chevron, switch, counter), `middle` to put a text field in place of the title, and `children` for content under the header line (full row width, `Spacing.block` padding, `Spacing.group` gap). Inline editors (split people) open inside their row; a panel inside a row is a borderless `cardSubtle` block (never a card inside a card).

### Add Transaction amount, chips & save button
- **Hero amount**: digits 56 bold, `₹` 40 semibold, both in one colour: `textMuted` while empty, then the side's amount colour (`coralText` expense, `mintText` income, like `AmountText`), `danger` when dividing by 0. No underline. No per-digit animation or haptic (the scale punch was removed for instant typing; see the haptics map).
- **Category chips** (also the Automatic Logging review sheet): 42dp stadium, `Spacing.element` inset on the left so a 24dp `GradientIconBadge` (category colour, 14px icon) sits concentric. A picked chip takes the category gradient and shows the plain icon in the same 24dp slot, so the chip never changes width. The `+` (manage) chip is a 42dp circle and always last. Add / Edit Transaction shows them in two rows that scroll together (`Spacing.element` apart), filled column by column, so the first categories stay on the left; five chips or fewer stay in one row.
- **Save button**: grey (`cardSubtle` + `borderSubtle`) until an amount and a needed category exist, then eases to `mintGreen` over 200 ms (`interpolateColor` on the UI thread; the label colour switches once). The label says what is missing, then what will be saved (`lib/saveButtonLabel.ts`): "Enter an amount", "Choose a category", then "Save ₹250" / "Update ₹250" (`formatCurrency`, shrinks to 85% before it is cut); "Cannot divide by 0" stays.

### Inset grouped lists
A list of settings-like rows (Profile settings, Manage Categories, FAQ questions, Ledger people) sits in one `colors.card` card (`BorderRadius.card`, 1px `borderSubtle`) with hairline / subtle dividers, not as rows on the bare background and not as one card per row. Insights facts are not rows: they are tiles (`InsightGrid`, ADR 0027 point 13). Expandable rows use the shared `ChevronRotator` (`src/components/ui/ChevronRotator.tsx`).

### FAQs & Help (help-centre layout)
48dp search field → the History topic pill filter (`BouncyCategoryFilter`, inside the gutter) → one group per topic: icon + topic name header, then an inset card of questions (16px semibold, 56dp minimum rows). A question opens in place (answer 14px on the 22px body line height) and the chevron turns. Nothing is open by default. No support button until a real support channel exists.

### Text that must stay readable (no `...` on important text)
- Amounts never end in `...`: they shrink (`adjustsFontSizeToFit`) first.
- Buttons, dialog buttons, sheet titles and badges: 1 line that shrinks to 85% (`minimumFontScale={0.85}`), never cut.
- Row titles and subtitles (transactions, ledger, notifications, categories, Insights categories): up to 2 lines; the row grows.
- Names, notes, merchants, banners and Auto Logging titles: at least 2 lines (never one clipped line). Detail screens show user text in full (Expense Detail note, insight details).
- Only fixed-size shapes (pills, nav, keypad) stay at 1 line, capped by `FIXED_SHAPE_MAX_FONT_SCALE`; keep their copy short.
- User-facing errors go through `toFriendlyMessage` (`src/lib/friendlyError.ts`): no database, server or code text on screen.
- Splash shows "Just a moment, still loading..." only after 2.5 s.

---

## 11. Empty, Loading, and Error States

Every data surface must cleanly handle 4 foundational states:
1. **Loading State:** `<Skeleton />` shapes (`colors.cardSubtle`, UI-thread pulse) where content is replaced; `ActivityIndicator` only inside buttons, next to a short label, or for progress of an operation. Avoid full-screen blocking spinners where partial skeleton UI is possible.
2. **Empty State:** always the shared `<EmptyState />` (`src/components/ui/EmptyState.tsx`): `GradientIconBadge` (theme mint) with the icon, a bold title, one muted line (`bodySmall`, max 300dp wide, centred) and an optional compact `AppButton` (`secondary` by default; `primary` only when it is THE action of the screen, e.g. "Add Transaction" on Insights).
   - `size="screen"` when the whole page is empty (72dp badge, 20px title): History, Notifications, Ledger, Automatic Logging Review. A screen empty state at the top of a scrolling list starts `EMPTY_STATE_TOP_OFFSET` (64dp) down.
   - **Say "nothing here" once per page**: when a period is empty, the hero states it once and one `EmptyState` gives the action. Supporting pieces must not repeat it: the Insights breathing strip drops its takeaway line (`isEmptyPeriod`), the weekly Spending Flow chart is hidden (7 empty bars say nothing), and the monthly Cash Flow subtitle shows the month name instead of a "no spending" line.
   - `size="section"` when one card or list inside a page is empty (56dp badge, 18px title): FAQ search, Savings history card, Category Detail list, Insights breakdown.
   - It has no motion of its own; a screen that fades its empty state in (History, Notifications) keeps its own animated wrapper. Home's empty list uses the `section` size: "No transactions yet" with the filled "Add your first expense" button (3 Dec 2026).
3. **Error State:** Non-intrusive alert banner or inline card with retry action.
4. **Offline State:** Non-blocking top banner (`OfflineBanner`) that closes by itself after 4 s (it sits over the screen header), then Home's inline "Offline, saved on phone" pill keeps showing it (`shouldShowHomeNetworkPill`); all cached items remain readable and interactive.

---

## 12. Strict Anti-Patterns (10 "NEVER" Rules)

1. **NEVER hardcode numeric spacing or font sizes:** Do not use `padding: 17`, `margin: 22`, or `fontSize: 19`.
2. **NEVER use ad-hoc hex colors in screens:** All colors must resolve from `useTheme()` / `src/config/theme.ts`.
3. **NEVER use low-contrast text on pills:** Never put white text on a mint green or peach pill; use `forestGreen`.
4. **NEVER invent new button heights:** Do not use 46px, 50px, 52px or 56px buttons; dialog buttons are 48 (`standard`), sheet and page CTAs are 60 (`cta`). Icon-only buttons (32–48 circles) are geometry, not button heights.
5. **NEVER create boxes-inside-boxes:** Avoid wrapping cards inside cards unless representing a distinctly nested interactive modal.
6. **NEVER use radius tokens on circles:** For circular avatars or icon buttons, strictly use `borderRadius = size / 2`.
7. **NEVER abbreviate real money:** Do not show `₹1.5K` for `₹1,500` on primary account balance or allowance cards.
8. **NEVER trigger auto-scroll on chip tap:** In horizontal category filter bars (`BouncyCategoryFilter`), user maintains full touch agency.
9. **NEVER draw an icon circle or tile by hand when `GradientIconBadge` exists:** icon badges must use that primitive.
10. **NEVER break cross-theme layout parity:** A screen in Dark or AMOLED mode must have the exact same padding, alignment, and hierarchy as Light mode.

---

## 13. Design Audit Checklist

Before declaring any UI task done, verify:
- [ ] Outer horizontal padding is strictly `Spacing.gutter` (`24px`).
- [ ] Typography uses semantic roles from `FontSize` & `FontFamily`.
- [ ] Financial amounts follow Tier A/B/C/D rules with `formatCurrency`.
- [ ] Buttons follow the two-tier rule (48 in centered dialogs, 60 in sheets and page CTAs); inputs use `ControlHeight.row`.
- [ ] Every tappable element gives press feedback (`AppButton` scale or `PRESS_DIM_OPACITY` dim); pushed pages use `ScreenHeader` (centred 20px title); popups use `useScrimColor()`.
- [ ] Colors come from `useTheme()` and look sharp in **Light, Dark, and AMOLED**.
- [ ] Interactive touch targets are $\ge 44\text{dp}$.
- [ ] Every icon-only button has `accessibilityRole="button"` and an `accessibilityLabel` that says what it does ("Go back", "Close", "Delete transaction"). `tests/ux01IconButtonLabels.test.ts` fails on any touchable without text and without a label (UX-01).
- [ ] Text fields set the keyboard correctly: `autoComplete` for name / email / password, `returnKeyType`, Enter moves to the next field and the last field submits (UX-02).
- [ ] A full-screen backdrop behind a sheet / modal has `accessible={false}` and `importantForAccessibility="no"` (it still closes on tap), and every `Modal` has `onRequestClose` (UX-06).
- [ ] No new hard-coded hex in screens / components: `tests/ux05to08Polish.test.ts` holds the count (484) and only lets it go down. `white`, `forestGreen`, `mint`, `coral` are the same in all three themes; use them instead of the literal (UX-08).
- [ ] A list that sits under a text field has `keyboardShouldPersistTaps="handled"` (first tap works) and `keyboardDismissMode="on-drag"` (UX-03).
- [ ] Sliding controls use `SegmentedControl` with proper contrast.
- [ ] No regression or visual glitches on small screens ($< 360\text{dp}$).

### Bottom Navigation (`BottomNavBar`)
- Look and animation are the original: Budget pill 68dp with a center + (48dp), Pure pill 68dp tall (same height, radius 34, tab capsule height 48, and animations as the Budget pill, with width 216dp tailored for 3 tabs without stretching across the screen; padding 9 + `space-between` + 36dp icon-only tabs, so an end capsule is always 10dp from the edge, the same as above and below it) with a separate two-layer + button, 10dp to the right: a 68dp ring (pill surface, border and shadow) with the 48dp mint circle inside (same size as the Budget Mode center add button); per-tab capsule (height 48, `rgba(184,224,200,0.22)` light / `0.16` dark) that fades in, label expanding 0 → room over 180ms, icon cross-fade to `mintGreen`, press scale spring (tension 70, friction 8) to 0.92 (tabs) / 0.88 (add).
- **Tab names are never cut** (`navLabelScale`): one size for every tab, full when the longest name fits its room, down to 0.85 when it nearly fits, and icons only below that (320dp phones).
- **Not enough balance sheet** (`VaultSpendingGuardModal`, `SEC-001`): a normal `BottomSheetModal` with the Deposit sheet's amount field, chips and keypad, one sentence ("You have ₹190. Add ₹310 more."), the Cash | UPI switch and one button. The exact amount is already typed; chips are round amounts above it. Too little: the button turns grey, says "Add at least ₹310" and does nothing. No warning icon, second status line or Cancel button (the X closes it).
- **Every keypad:** keys are `ControlHeight.standard` (48dp), also in the Deposit, Budget and Vault guard popups. In a sheet with a keypad the main button stays outside the scroll, so it is visible on small phones.
- **Add Transaction keypad:** 48dp keys with `Spacing.element` row gaps (panel 236), so Cash / UPI / Card stay above it on a 411x915dp phone. A payment tap keeps the keypad; "Enter an amount" reopens it. Pressing the Save button while it says "Choose a category" closes the keypad.
- Only SPACING is responsive, from `src/lib/navBarLayout.ts`: bottom gap `max(insetBottom, 12) + 8`; side margin `clamp(width × 0.04, 12, 16)`; bar width `min(width − 2 × margin, 400)`; center slot `clamp(width × 0.16, 56, 68)`; icon-only tab 44 (34 when the wing is short); active label room up to 50, reduced on narrow screens so the active capsule always fits its wing; labels follow the system font up to 1.15x and ellipsize.
- Inactive icons use `colors.navBarIcon` (the bar is dark in every theme), never `textSecondary`.
- Screens never hard-code bottom padding: use `useNavBarContentInset(extra)`.

### Screens updated 3 Dec 2026 (Categories, budget sheets, sign-in, Automatic Logging, Help)
- **Add / Edit Category**: the picked colour's ring is `textPrimary` (a black ring vanished on AMOLED); Save is a fixed bottom button.
- **Delete a used category**: `MoveCategorySheet` (same side only) then one "Move and delete" confirm (`CAT-002`).
- **Change budget** (`BudgetEditModal`): a plain `BottomSheetModal` with `SegmentedControl`, keypad and one 60dp Save; no violet fill, no Cancel button.
- **Cadence switch (4 Dec 2026)**: up to three short choices, each one label and one 48dp `SegmentedControl` with two options (Start, First budget, money left). A choice that does not apply is not drawn. The first amount is a 48dp box with "Edit" that opens the keypad in place. Then one or two plain lines say what will happen ("Sat 19 Dec to Sun 20 Dec: ₹200", "From Mon 21 Dec: ₹700 a week"), a too high amount adds one `coralText` line, and the slide ends it. No cards, notes or "How this works".
- **Sign-in**: a problem with one field is shown under it; wrong email or password stays a banner. Order: form, Log In, or, Google.
- **Profile setup**: no progress bar, no avatar. Names allow 30 characters in all.
- **Onboarding**: three drawings of real parts (budget ring, leftover to Gullak, split bill) with sample figures.
- **Automatic Logging**: setup steps keep one heading and one line, extra detail under `LearnMore`; SMS and email privacy text stays visible. Review rows that only miss a category show two category buttons and "More".
- **FAQ**: short answers; the streak colours are drawn as dots.
- **Not saved yet** (`SyncFailedSheet`): one row per failed entry with Retry and Discard (each discard confirms).

