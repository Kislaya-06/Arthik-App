import { describe, it, expect } from 'vitest';
import { tintColor, shadeColor, getBadgeGradientColors, getCategoryChipGradient, getSubtleBadgeColors, dustyColor } from '../src/lib/colorUtils';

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

  describe('getSubtleBadgeColors', () => {
    const sat = (hex: string) => {
      const n = parseInt(hex.slice(1), 16);
      const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      return Math.max(r, g, b) - Math.min(r, g, b);
    };

    it('is dusty, not neon: the icon is far less saturated than the source colour', () => {
      const dark = getSubtleBadgeColors('#FF857A', true);
      expect(sat(dark.iconColor)).toBeLessThan(sat('#FF857A') * 0.6);
      expect(dark.backgroundColor).toMatch(/^rgba\(\d+, \d+, \d+, 0\.14\)$/);
    });

    it('is light on dark themes and deep on Light, whatever the source lightness', () => {
      const lum = (hex: string) => {
        const n = parseInt(hex.slice(1), 16);
        return (((n >> 16) & 255) + ((n >> 8) & 255) + (n & 255)) / 3;
      };
      for (const c of ['#FF857A', '#ADEBB3', '#1A2B4C']) {
        expect(lum(getSubtleBadgeColors(c, true).iconColor)).toBeGreaterThan(150);
        expect(lum(getSubtleBadgeColors(c, false).iconColor)).toBeLessThan(110);
      }
    });

    it('falls back to a mint family when empty', () => {
      expect(getSubtleBadgeColors('', true).iconColor).toMatch(/^#[0-9A-F]{6}$/);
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

