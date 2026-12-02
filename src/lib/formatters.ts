import { format } from 'date-fns/format';
import { isToday } from 'date-fns/isToday';
import { isYesterday } from 'date-fns/isYesterday';
import { parseISO } from 'date-fns/parseISO';

/**
 * Safely rounds a number to 2 decimal places, eliminating IEEE-754 floating-point drift.
 * e.g. 17.500000000000004 → 17.5
 */
export const round2 = (n: number): number => Math.round((Number(n) || 0) * 100) / 100;

const wholeRupeeFormatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const paiseFormatter = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Formats a non-negative amount with Indian grouping and no ₹ sign.
 * Whole rupees show no decimals; an amount with paise always shows two digits (never a lone ".5").
 * e.g. 125000 → "1,25,000", 1250.5 → "1,250.50", 52000.004 → "52,000"
 */
export const formatRupeeNumber = (abs: number): string => {
  const r = round2(abs);
  return Number.isInteger(r) ? wholeRupeeFormatter.format(r) : paiseFormatter.format(r);
};

/**
 * Formats a number as Indian Rupee currency string.
 * Whole rupees show no decimals; an amount with paise shows exactly 2 decimal places.
 * e.g. 52000.75 → "₹52,000.75", 13834.5 → "₹13,834.50", 52000 → "₹52,000"
 */
export const formatCurrency = (n: number): string => {
  const val = Number(n) || 0;
  const isNeg = val < 0;
  const absVal = Math.abs(val);
  const formatted = formatRupeeNumber(absVal);
  return (isNeg ? '-₹' : '₹') + formatted;
};

/**
 * Formats a date for display with optional relative labels.
 * showRelative = true → "Today, 15 Jul" | "Yesterday, 14 Jul"
 * otherwise → "15 Jul, 2025"
 */
export const formatDate = (
  date: Date | string,
  showRelative = false,
): string => {
  const d = typeof date === 'string' ? parseISO(date) : date;
  if (showRelative) {
    if (isToday(d)) return `Today, ${format(d, 'd MMM')}`;
    if (isYesterday(d)) return `Yesterday, ${format(d, 'd MMM')}`;
  }
  return format(d, 'd MMM, yyyy');
};

/**
 * Formats a raw number string with Indian commas while preserving decimals in progress.
 * e.g. "1000" → "1,000", "100000" → "1,00,000", "1000.5" → "1,000.5", "1000." → "1,000."
 */
export const formatAmountWithCommas = (rawStr: string): string => {
  if (!rawStr) return '';
  const clean = rawStr.replace(/[^0-9.]/g, '');
  if (!clean) return '';

  const dotIndex = clean.indexOf('.');
  let integerPart = dotIndex >= 0 ? clean.slice(0, dotIndex) : clean;
  const decimalPart = dotIndex >= 0 ? clean.slice(dotIndex) : '';

  // Remove leading zeros unless it's just "0" or "0."
  if (integerPart.length > 1 && integerPart.startsWith('0')) {
    integerPart = integerPart.replace(/^0+/, '') || '0';
  }

  if (!integerPart && decimalPart) {
    return '0' + decimalPart;
  }

  if (!integerPart) {
    return '';
  }

  const lastThree = integerPart.slice(-3);
  const otherNumbers = integerPart.slice(0, -3);

  const formattedInt =
    otherNumbers !== ''
      ? otherNumbers.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + lastThree
      : lastThree;

  return formattedInt + decimalPart;
};

/**
 * Strips commas from a formatted amount string to get the pure numeric string.
 * e.g. "1,00,000.50" → "100000.50"
 */
export const cleanAmountString = (val: string): string => {
  return val.replace(/,/g, '');
};

export interface CompactCurrencyOptions {
  showPlus?: boolean;
  trimTrailingZero?: boolean;
}

/**
 * Compact Rupee formatter for tight badges and chart centers (e.g. ₹500, +₹5.0k, −₹2.2k, ₹1.2L, ₹1.5Cr).
 * Uses Indian numbering scale: k (thousand), L (lakh), Cr (crore).
 * Negative values use unicode minus '−' (\u2212).
 */
export const formatCompactCurrency = (
  n: number,
  options?: CompactCurrencyOptions
): string => {
  const val = Number(n) || 0;
  const isNeg = val < 0;
  const abs = Math.abs(val);

  let formattedNum: string;
  let suffix = '';

  if (abs >= 10000000) {
    const raw = (abs / 10000000).toFixed(1);
    formattedNum = options?.trimTrailingZero ? raw.replace(/\.0$/, '') : raw;
    suffix = 'Cr';
  } else if (abs >= 100000) {
    const raw = (abs / 100000).toFixed(1);
    formattedNum = options?.trimTrailingZero ? raw.replace(/\.0$/, '') : raw;
    suffix = 'L';
  } else if (abs >= 1000) {
    const raw = (abs / 1000).toFixed(1);
    formattedNum = options?.trimTrailingZero ? raw.replace(/\.0$/, '') : raw;
    suffix = 'k';
  } else {
    formattedNum = `${Math.round(abs)}`;
  }

  const sign = isNeg ? '−' : (options?.showPlus && val > 0 ? '+' : '');
  return `${sign}₹${formattedNum}${suffix}`;
};

/** "+12%" / "−5%" for a change; "0%" with no sign when it rounds to nothing. */
export const formatSignedPercent = (diff: number, pct: number): string =>
  `${pct > 0 ? (diff > 0 ? '+' : '−') : ''}${pct}%`;
