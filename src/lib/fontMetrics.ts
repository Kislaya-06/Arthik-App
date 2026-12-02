/**
 * fontMetrics.ts
 *
 * Horizontal advance widths of the Figtree glyphs the app uses, in 1/1000 em, read straight from the font
 * files shipped in @expo-google-fonts/figtree (hmtx table). Digits use the equal-width `tnum` glyphs, so a
 * rolling digit never changes the width of the number; RollingText must render them with `tabular-nums`.
 *
 * Generated once; regenerate only if the app switches font family.
 */

/** Characters covered, in the same order as every advance array below. */
export const METRIC_CHARS =
  " !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~₹−·–—×…";

export const FONT_ADVANCES: Record<string, number[]> = {
  Figtree_400Regular: [
    247, 298, 320, 629, 563, 786, 644, 200, 352, 352, 481, 623, 226, 417, 208, 389,
    623, 623, 623, 623, 623, 623, 623, 623, 623, 623, 253, 259, 623, 623, 623, 504,
    989, 677, 611, 721, 688, 592, 543, 760, 751, 271, 515, 610, 520, 846, 774, 776,
    579, 780, 626, 614, 552, 707, 693, 960, 614, 604, 641, 324, 389, 324, 551, 438,
    221, 510, 586, 541, 586, 546, 369, 587, 558, 232, 269, 485, 220, 851, 558, 580,
    591, 578, 338, 466, 378, 558, 520, 784, 475, 526, 491, 385, 257, 385, 567, 622,
    623, 254, 550, 1100, 623, 613,
  ],
  Figtree_500Medium: [
    244, 302, 345, 629, 561, 793, 645, 212, 360, 360, 483, 626, 235, 414, 219, 401,
    626, 626, 626, 626, 626, 626, 626, 626, 626, 626, 266, 271, 626, 626, 626, 506,
    990, 687, 611, 722, 691, 591, 546, 756, 751, 276, 525, 625, 524, 849, 774, 779,
    586, 782, 631, 612, 561, 706, 701, 967, 632, 616, 638, 329, 401, 329, 559, 437,
    233, 516, 589, 542, 588, 548, 376, 591, 561, 240, 275, 500, 227, 857, 561, 580,
    594, 581, 349, 466, 384, 561, 530, 798, 492, 540, 488, 388, 257, 388, 595, 616,
    626, 256, 550, 1100, 626, 640,
  ],
  Figtree_600SemiBold: [
    241, 307, 376, 630, 558, 802, 646, 227, 370, 370, 485, 629, 245, 411, 232, 415,
    629, 629, 629, 629, 629, 629, 629, 629, 629, 629, 282, 287, 629, 629, 629, 509,
    991, 699, 612, 723, 695, 590, 550, 750, 750, 282, 537, 644, 530, 853, 774, 783,
    594, 785, 637, 610, 572, 705, 711, 975, 653, 630, 635, 336, 415, 336, 569, 436,
    247, 524, 592, 544, 591, 551, 384, 596, 565, 250, 282, 517, 236, 864, 564, 581,
    597, 586, 363, 466, 393, 564, 542, 815, 512, 556, 483, 391, 257, 391, 628, 609,
    629, 258, 550, 1100, 629, 671,
  ],
  Figtree_700Bold: [
    238, 312, 412, 631, 554, 813, 647, 245, 382, 382, 488, 632, 257, 408, 248, 432,
    632, 632, 632, 632, 632, 632, 632, 632, 632, 632, 301, 305, 632, 632, 632, 513,
    992, 714, 612, 725, 700, 589, 554, 743, 750, 289, 552, 666, 537, 857, 773, 787,
    603, 789, 645, 607, 584, 704, 722, 985, 679, 647, 632, 344, 432, 344, 581, 434,
    263, 533, 596, 546, 595, 554, 393, 601, 570, 262, 291, 538, 246, 872, 568, 581,
    601, 592, 379, 466, 402, 568, 556, 835, 536, 576, 477, 394, 256, 394, 667, 600,
    632, 260, 550, 1100, 632, 709,
  ],
};
const FALLBACK_FAMILY = 'Figtree_700Bold';

/** Advance width of one character, in em. Unknown characters fall back to the width of "0". */
export function getAdvanceEm(family: string | undefined, ch: string): number {
  const table = FONT_ADVANCES[family ?? FALLBACK_FAMILY] ?? FONT_ADVANCES[FALLBACK_FAMILY];
  const idx = METRIC_CHARS.indexOf(ch);
  const raw = idx >= 0 ? table[idx] : table[METRIC_CHARS.indexOf('0')];
  return raw / 1000;
}

/** Natural single-line width (px) of `text` set in `family` at `fontSize`; `trackingEm` = letter spacing in em. */
export function measureTextWidth(text: string, family: string | undefined, fontSize: number, trackingEm = 0): number {
  let em = 0;
  for (const ch of text) em += getAdvanceEm(family, ch) + trackingEm;
  return em * fontSize;
}

/** Widest digit advance (em) for a family — the clip-box width for a digit wheel. */
export function getMaxDigitEm(family: string | undefined): number {
  let max = 0;
  for (let d = 0; d <= 9; d++) max = Math.max(max, getAdvanceEm(family, String(d)));
  return max;
}
