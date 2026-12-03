import { getContrastTextColor } from '../config/theme';

/**
 * Mix a hex color with pure white (#FFFFFF) by the given factor (0..1).
 * Used to calculate the luminous highlight stop for badge gradients.
 */
export function tintColor(hex: string, factor: number): string {
  if (!hex || hex.length < 3) return '#FFFFFF';
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, 'F').slice(0, 6);

  const r = parseInt(full.substring(0, 2), 16) || 0;
  const g = parseInt(full.substring(2, 4), 16) || 0;
  const b = parseInt(full.substring(4, 6), 16) || 0;

  const f = Math.max(0, Math.min(1, factor));
  const newR = Math.round(r + (255 - r) * f);
  const newG = Math.round(g + (255 - g) * f);
  const newB = Math.round(b + (255 - b) * f);

  return `#${((1 << 24) + (newR << 16) + (newG << 8) + newB).toString(16).slice(1).toUpperCase()}`;
}

/**
 * Mix a hex color with pure black (#000000) by the given factor (0..1).
 * Used to calculate the deeper depth stop for badge gradients.
 */
export function shadeColor(hex: string, factor: number): string {
  if (!hex || hex.length < 3) return '#000000';
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);

  const r = parseInt(full.substring(0, 2), 16) || 0;
  const g = parseInt(full.substring(2, 4), 16) || 0;
  const b = parseInt(full.substring(4, 6), 16) || 0;

  const f = Math.max(0, Math.min(1, factor));
  const newR = Math.round(r * (1 - f));
  const newG = Math.round(g * (1 - f));
  const newB = Math.round(b * (1 - f));

  return `#${((1 << 24) + (newR << 16) + (newG << 8) + newB).toString(16).slice(1).toUpperCase()}`;
}

/**
 * Calculates a 3-stop diagonal gradient palette from any base category or status hex color.
 * Produces soft, tactile, high-end enamel badges that eliminate harsh eye strain and match
 * the app's signature aesthetic (like BrandedHeroCard's mint gradient).
 */
export function getBadgeGradientColors(baseHex: string, isDark = false): {
  startColor: string;
  midColor: string;
  endColor: string;
  strokeColor: string;
  iconColor: string;
} {
  const clean = (baseHex || '#ADEBB3').trim();
  // 0% luminous highlight, 50% base, 100% gentle depth
  const startColor = tintColor(clean, isDark ? 0.22 : 0.16);
  const midColor = clean;
  const endColor = shadeColor(clean, isDark ? 0.14 : 0.10);

  // Subtle border that creates a crisp rim light
  const strokeColor = isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(0, 0, 0, 0.05)';

  // Contrast check: if the base color is dark, use crisp white icon.
  // Otherwise use Arthik's signature brand navy (#1A2B4C, used in hero card and typography)
  // which looks far richer and softer on the eyes than jet black #000000.
  const isLightBg = getContrastTextColor(clean) === '#000000';
  const iconColor = isLightBg ? '#1A2B4C' : '#FFFFFF';

  return {
    startColor,
    midColor,
    endColor,
    strokeColor,
    iconColor,
  };
}

/** hex -> [h 0..360, s 0..1, l 0..1] */
function hexToHsl(hex: string): [number, number, number] {
  const full = hex.replace('#', '').trim();
  const six = full.length === 3 ? full.split('').map((c) => c + c).join('') : full.padEnd(6, '0').slice(0, 6);
  const r = (parseInt(six.substring(0, 2), 16) || 0) / 255;
  const g = (parseInt(six.substring(2, 4), 16) || 0) / 255;
  const b = (parseInt(six.substring(4, 6), 16) || 0) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}

/**
 * Chart colour that keeps its hue but not its neon (owner request 2026-12-02): saturation x0.6 (max 0.55),
 * lightness held between 0.5 and 0.7 so every slice reads on Light, Dark and AMOLED.
 */
export function dustyColor(hex: string): string {
  const [h, s, l] = hexToHsl((hex || '#ADEBB3').trim());
  const [r, g, b] = hslToRgb(h, s < 0.05 ? s : Math.max(0.35, Math.min(0.55, s * 0.6)), Math.max(0.5, Math.min(0.7, l)));
  return `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/** Solid pastel of a category for its Insights pill; the navy text on it reads in every theme. Same hue as its donut slice. */
export function pastelColor(hex: string, isDark = false): string {
  const [h, s] = hexToHsl((hex || '#ADEBB3').trim());
  const [r, g, b] = hslToRgb(h, s < 0.05 ? s : Math.max(isDark ? 0.38 : 0.45, Math.min(0.6, s * 0.75)), isDark ? 0.74 : 0.82);
  return `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/** Navy icon on every badge, like the text on the mint Home card. */
const BADGE_ICON_COLOR = '#1A2B4C';

/**
 * Icon badge (owner-approved 2026-12-03): a soft solid pastel of the colour with a navy icon, the same look as the
 * Home card and the Insights category pills. Coloured icons on a dark see-through wash looked muddy on black.
 * The hue is kept and the lightness is fixed, so every badge has the same weight; a faded colour gets enough
 * saturation to be told apart and a true grey stays grey.
 */
export function getBadgeColors(baseHex: string, isDark = false): { backgroundColor: string; iconColor: string } {
  const [h, s] = hexToHsl((baseHex || '#ADEBB3').trim());
  const sat = s < 0.05 ? s : isDark ? Math.max(0.38, Math.min(0.6, s * 0.75)) : Math.max(0.45, Math.min(0.7, s * 0.75));
  const [r, g, b] = hslToRgb(h, sat, isDark ? 0.75 : 0.86);
  return {
    backgroundColor: `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase()}`,
    iconColor: BADGE_ICON_COLOR,
  };
}

/**
 * Calculates a lightened, non-glaring 3-stop diagonal gradient specifically for selected category pills.
 * Softens raw saturated colors by 20-38% with a gentle gradient, eliminating eye strain in dark mode
 * while maintaining the category's unique color identity.
 */
export function getCategoryChipGradient(chipColor: string, isDark = false): {
  startColor: string;
  midColor: string;
  endColor: string;
  strokeColor: string;
  contentColor: string;
} {
  const clean = (chipColor || '#ADEBB3').trim();
  const isLightBg = getContrastTextColor(clean) === '#000000';

  // Lightened gradient stops: start is luminous pastel, mid is soft, end is gently softened base
  const startColor = tintColor(clean, isDark ? 0.38 : 0.30);
  const midColor = tintColor(clean, isDark ? 0.20 : 0.14);
  const endColor = tintColor(clean, isDark ? 0.06 : 0.02);

  const strokeColor = isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(0, 0, 0, 0.08)';
  const contentColor = isLightBg ? '#1A2B4C' : '#FFFFFF';

  return {
    startColor,
    midColor,
    endColor,
    strokeColor,
    contentColor,
  };
}

