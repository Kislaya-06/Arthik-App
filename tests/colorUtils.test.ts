import { describe, it, expect } from 'vitest';
import { CATEGORY_PALETTE } from '../src/config/theme';
import { tintColor, shadeColor, getBadgeGradientColors, getCategoryChipGradient, getBadgeColors, dustyColor, pastelColor } from '../src/lib/colorUtils';

describe('colorUtils', () => {
  describe('tintColor', () => {
    it('lightens color towards white by the given factor', () => {
      // #B8E0C8 -> tint 0.15
      const tinted = tintColor('#B8E0C8', 0.15);
      expect(tinted).toBe('#C3E5D0');
    });

    it('returns #FFFFFF when factor is 1', () => {
      expect(tintColor('#FF857A', 1)).toBe('#FFFFFF');
    });

    it('returns original uppercase hex when factor is 0', () => {
      expect(tintColor('#FF857A', 0)).toBe('#FF857A');
    });

    it('handles 3-character hex shorthand', () => {
      expect(tintColor('#FFF', 0.5)).toBe('#FFFFFF');
      expect(tintColor('#000', 0.5)).toBe('#808080');
    });
  });

  describe('shadeColor', () => {
    it('darkens color towards black by the given factor', () => {
      // #B8E0C8 -> shade 0.10
      const shaded = shadeColor('#B8E0C8', 0.10);
      expect(shaded).toBe('#A6CAB4');
    });

    it('returns #000000 when factor is 1', () => {
      expect(shadeColor('#FF857A', 1)).toBe('#000000');
    });

    it('returns original uppercase hex when factor is 0', () => {
      expect(shadeColor('#FF857A', 0)).toBe('#FF857A');
    });
  });

  describe('getBadgeGradientColors', () => {
    it('produces 3-stop gradient with brand navy icon for light and pastel colors', () => {
      const coralColors = getBadgeGradientColors('#FF857A', true);
      expect(coralColors.startColor).toBe('#FFA097');
      expect(coralColors.midColor).toBe('#FF857A');
      expect(coralColors.endColor).toBe('#DB7269');
      // For light/pastel colors, iconColor is brand navy #1A2B4C
      expect(coralColors.iconColor).toBe('#1A2B4C');
      expect(coralColors.strokeColor).toBe('rgba(255, 255, 255, 0.15)');

      const mintColors = getBadgeGradientColors('#ADEBB3', false);
      expect(mintColors.midColor).toBe('#ADEBB3');
      expect(mintColors.iconColor).toBe('#1A2B4C');
      expect(mintColors.strokeColor).toBe('rgba(0, 0, 0, 0.05)');
    });

    it('uses white iconColor for dark custom category colors', () => {
      const darkColors = getBadgeGradientColors('#1A2B4C', true);
      expect(darkColors.iconColor).toBe('#FFFFFF');
    });

    it('falls back safely when empty or invalid string is provided', () => {
      const fallback = getBadgeGradientColors('');
      expect(fallback.midColor).toBe('#ADEBB3');
      expect(fallback.iconColor).toBe('#1A2B4C');
    });
  });

  describe('getBadgeColors', () => {
    const rgb = (hex: string) => {
      const n = parseInt(hex.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    };
    const spread = (hex: string) => Math.max(...rgb(hex)) - Math.min(...rgb(hex));
    const lum = (hex: string) => {
      const [r, g, b] = rgb(hex).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };

    it('the navy icon is readable on every colour a user can pick, in every theme', () => {
      for (const c of [...CATEGORY_PALETTE, '#ADEBB3', '#3B82F6', '#FBBF24', '#1A2B4C', '#888888', '']) {
        for (const isDark of [true, false]) {
          const b = getBadgeColors(c, isDark);
          expect((lum(b.backgroundColor) + 0.05) / (lum(b.iconColor) + 0.05), `${c} ${isDark}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    });

    it('is a soft solid colour: not neon, a faded colour still has a hue, a true grey stays grey', () => {
      expect(spread(getBadgeColors('#FF0000', true).backgroundColor)).toBeLessThan(90);
      expect(spread(getBadgeColors('#9988A1', true).backgroundColor)).toBeGreaterThan(40);
      expect(spread(getBadgeColors('#888888', true).backgroundColor)).toBe(0);
    });
  });

  describe('dustyColor', () => {
    it('keeps the hue family but cuts the saturation', () => {
      const spread = (hex: string) => {
        const n = parseInt(hex.slice(1), 16);
        const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
        return Math.max(...c) - Math.min(...c);
      };
      expect(spread(dustyColor('#4A90E2'))).toBeLessThan(spread('#4A90E2'));
      expect(dustyColor('#4A90E2')).toMatch(/^#[0-9A-F]{6}$/);
      expect(dustyColor('')).toMatch(/^#[0-9A-F]{6}$/);
    });

    it('a faded category (Entertainment) keeps its purple on Insights, a true grey stays grey', () => {
      for (const c of [dustyColor('#9988A1'), pastelColor('#9988A1', true), pastelColor('#9988A1')]) {
        const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
        expect(Math.min(r, b) - g, c).toBeGreaterThan(20);
      }
      expect(dustyColor('#888888')).toBe('#888888');
    });
  });

  describe('getCategoryChipGradient', () => {
    it('creates lightened, soft pastel gradient for selected category pills', () => {
      const chipGradient = getCategoryChipGradient('#FF857A', true);
      // Softened top-left luminous highlight
      expect(chipGradient.startColor).toBe('#FFB3AD');
      // Softened center
      expect(chipGradient.midColor).toBe('#FF9D95');
      // Gently softened base
      expect(chipGradient.endColor).toBe('#FF8C82');
      // Uses brand navy #1A2B4C for soft legibility without harsh eye strain
      expect(chipGradient.contentColor).toBe('#1A2B4C');
      expect(chipGradient.strokeColor).toBe('rgba(255, 255, 255, 0.22)');
    });

    it('uses white contentColor for dark category colors', () => {
      const darkChip = getCategoryChipGradient('#1A2B4C', true);
      expect(darkChip.contentColor).toBe('#FFFFFF');
    });
  });
});

