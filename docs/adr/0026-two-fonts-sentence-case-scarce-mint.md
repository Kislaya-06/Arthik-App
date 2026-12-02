# ADR 0026: Two fonts, sentence case, and mint only for actions

- Status: Active (owner-approved 2026-12-02)
- Code: `src/config/theme.ts`, `src/lib/fontMetrics.ts`; guarded by `tests/uiConsistency.test.ts`, `tests/rollingText.test.ts`

## Context

Every text used Quicksand, a round display font whose digits have different widths, so small text was hard to read and
amounts in a list did not line up. Small labels were in capitals, mint coloured both buttons and plain information, and
the Light greys were about 3:1 on white.

## Decision

1. **Fonts**: `FontFamily.heading` (Quicksand Bold) is only for names and titles of 18px and up. All other text,
   amounts included, is Figtree (`regular` / `medium` / `semibold` / `bold`). Amounts use `tabular-nums`.
2. **Labels** are sentence case, 14px semibold, no letter spacing. Only the tiny segment badge is uppercase; the fixed
   marks `BETA` and the ring's `SPENT` stay.
3. **Mint** means something can be tapped, is selected, or money came in (and Gullak badges). Information (shares, lock
   lines, "how this works", context chips) is neutral.
4. **One filled button per screen.** Other actions are text links, outline or ghost buttons.
5. **Greys**: secondary text is at least 4.5:1 in every theme. The tab bar is dark in every theme, so its inactive icons
   use their own token (`navBarIcon`), not `textSecondary`.
6. **Bold is scarce**: only numbers of 20px and up, filled / dialog button labels, keypad keys, the ring's number and badge
   initials. Row titles, row amounts, labels, pills and links are semibold (uses of bold: 305 before, about 60 after).
7. **Corners**: page cards 24, sheets and popups 28, boxes and inputs inside them 16, buttons pill. No other card radius.
8. **Big amounts** (20px and up) have −2% letter spacing (`amountTracking` in `theme.ts`).
9. **One coloured hero per screen**: the year story entry under the coral Insights hero is a normal card.
10. **A pill shape means it can be tapped** (buttons, filters, choices). Statuses, dates, shares and notes are plain text,
    coloured only for good news or a warning. Only `BETA`, count badges and the short offline status keep a shape.

## Consequences

- Ships by OTA: the fonts are TTF assets loaded with `useFonts`; no native code changed.
- `RollingText` supports only Figtree, because its glyph widths are stored in `fontMetrics.ts`.
- The Save buttons of money back keep their dot ("Save as Income · ₹…"): canonical rule `SPL-005` fixes that text.
