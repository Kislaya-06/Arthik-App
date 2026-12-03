import { describe, it, expect } from 'vitest';
import { clampFill, fillEdgePath, fillWavePeriod, FILL_WAVE } from '../src/lib/fillEdge';
import { buildSpendCalendar } from '../src/lib/insights/spendCalendar';
import { budgetLeftAfterTyping } from '../src/money/scopeMoney';
import { pastelColor } from '../src/lib/colorUtils';
import { LightColors, DarkColors, AmoledColors, CATEGORY_PALETTE, ScreenHue } from '../src/config/theme';

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe('fill edge', () => {
  it('clamps anything to 0..1', () => {
    expect([-1, 0.4, 3, NaN, Infinity].map(clampFill)).toEqual([0, 0.4, 1, 0, 0]);
  });
  it('draws a closed shape one wave taller than the card, so the loop has no gap and no jump', () => {
    const d = fillEdgePath(300, 200);
    expect(fillWavePeriod(200)).toBe(100);
    expect(d.startsWith('M0 0H300Q')).toBe(true);
    expect(d.endsWith(' 300 300V300H0Z')).toBe(true);
    const xs = [...d.matchAll(/Q([\d.]+) /g)].map((m) => m[1]);
    expect(xs.slice(2)).toEqual(xs.slice(0, -2)); // shifted by one period, the edge is the same
    expect(fillWavePeriod(36)).toBe(72); // a low card still gets a long wave
    expect(d).toContain(`Q${300 + FILL_WAVE * 2} `);
  });
});

describe('spend calendar', () => {
  const spent = { '2026-12-01': 100, '2026-12-03': 100, '2026-12-04': 180, '2026-12-05': 5000 };
  const cal = buildSpendCalendar(spent, '2026-12-01', '2026-12-31', '2026-12-06', '2026-11-01');
  const level = (key: string, c = cal) => c.days.find((d) => d.dateKey === key)?.level;

  it('starts the week on Monday and has every day of the month', () => {
    expect(cal.leadingBlanks).toBe(1); // 1 December 2026 is a Tuesday
    expect(cal.days).toHaveLength(31);
    expect(buildSpendCalendar({}, '2026-11-01', '2026-11-30', '2026-12-06').leadingBlanks).toBe(6); // a Sunday
  });
  it('compares each day with the middle spending day of that month', () => {
    expect(['2026-12-01', '2026-12-04', '2026-12-05'].map((k) => level(k))).toEqual(['low', 'mid', 'high']);
  });
  it('calls only finished days after joining "no spend"', () => {
    expect(level('2026-12-02')).toBe('noSpend');
    expect(level('2026-12-06')).toBe('outside'); // today is not over yet
    expect(level('2026-12-20')).toBe('outside');
    const joinedLate = buildSpendCalendar(spent, '2026-12-01', '2026-12-31', '2026-12-06', '2026-12-03');
    expect(level('2026-12-02', joinedLate)).toBe('outside');
    expect(level('2026-12-01', joinedLate)).toBe('low'); // real spending always shows
  });
});

describe('budget left while typing', () => {
  it('counts the typed amount on top of what is spent', () => {
    expect(budgetLeftAfterTyping({ budget: 250, spent: 60 }, 0)).toBe(190);
    expect(budgetLeftAfterTyping({ budget: 250, spent: 60 }, 190)).toBe(0);
    expect(budgetLeftAfterTyping({ budget: 250, spent: 60 }, 250)).toBe(-60);
    expect(budgetLeftAfterTyping({ budget: 0.3, spent: 0.1 }, 0.2)).toBe(0);
  });
});

describe('raised AMOLED surfaces', () => {
  it('keeps the page pure black and grey text readable on every surface', () => {
    expect(AmoledColors.background).toBe('#000000');
    for (const bg of [AmoledColors.card, AmoledColors.cardSubtle, AmoledColors.navBarBg]) {
      expect(contrast(AmoledColors.textMuted, bg), `textMuted on ${bg}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(AmoledColors.textSecondary, bg), `textSecondary on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('text on the tinted cards is readable (4.5:1)', () => {
  it.each([['Light', LightColors], ['Dark', DarkColors], ['AMOLED', AmoledColors]] as const)('%s', (_name, c) => {
    for (const bg of [c.tintGullak, c.tintDays, c.tintPurchase]) {
      expect(contrast(c.textPrimary, bg), `textPrimary on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
    for (const bg of [c.tintGullak, c.tintDays, c.tintPurchase]) {
      expect(contrast(c.textSecondary, bg), `textSecondary on ${bg}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.mintText, bg), `mintText on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
    for (const ink of [c.inkDays, c.inkGullak, c.inkPurchase]) {
      expect(contrast(ink, c.card), `number ${ink}`).toBeGreaterThanOrEqual(4.5);
    }
    const { card, cardFill, cardOver } = ScreenHue.insights;
    for (const bg of [card, cardFill, cardOver]) {
      expect(contrast(c.forestGreen, bg), `coral card ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
    // The calendar's "More" day: 55% coral over the card, with normal text.
    const channel = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
    const more = [1, 3, 5].map((i) => Math.round(channel(cardFill, i) * 0.55 + channel(c.card, i) * 0.45).toString(16).padStart(2, '0')).join('');
    expect(contrast(c.textPrimary, `#${more}`), 'calendar More day').toBeGreaterThanOrEqual(4.5);
    for (const hex of CATEGORY_PALETTE) {
      expect(contrast(c.forestGreen, pastelColor(hex, c.isDark)), `pill ${hex}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
