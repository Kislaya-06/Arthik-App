/**
 * insightsCommon.ts
 *
 * Shared types and pure utility functions across Weekly, Monthly, and Yearly Insights.
 * Invariant: Real money only. Pure functions only. No React or side-effects.
 */

import { parseISO } from 'date-fns/parseISO';
import { toDateKey, isDateKeyWithin } from '../money/dateKeys';
import { formatCurrency } from './formatters';

/** Spending with no category. Not "Others": that is a real category the user can pick (INS-012). */
export const UNCATEGORISED_NAME = 'Uncategorised';

export interface ExpenseLike {
  id: string;
  amount: number;
  expense_date: string;
  category_id?: string | null;
  payment_mode?: string;
  note?: string | null;
  type?: 'expense' | 'income' | string;
  transaction_class?: string | null;
}

/**
 * The line under "Days left" in Budget Mode, shared by the Weekly and Monthly tile (INS-001).
 * A pace is shown only while budget is left: income never makes an overspent budget "safe".
 */
export function budgetPaceNote(p: {
  isCurrentPeriod: boolean;
  /** Spent more than budget + income. */
  isOver: boolean;
  /** Over the budget, but within budget + income. */
  isOverWithinIncome: boolean;
  safeDailyPace: number;
  /** The budget open now is shorter than the tab (INS-001 point 6). */
  openBudgetSpan?: 'today' | 'week';
}): string {
  if (p.openBudgetSpan === 'today') {
    if (p.isOver) return 'Over budget today';
    return p.safeDailyPace > 0 ? `${formatCurrency(p.safeDailyPace)} is safe today` : 'Budget used up today';
  }
  if (p.isOver) return p.isCurrentPeriod ? 'Over budget, spend with care' : 'Over budget';
  if (p.isOverWithinIncome) return 'Over budget, within income';
  if (!p.isCurrentPeriod) return 'Within budget';
  return p.safeDailyPace > 0 ? `${formatCurrency(p.safeDailyPace)}/day is safe` : 'Budget used up';
}

/** The summary line for the same "over the budget, within income" case. */
export const overWithinIncomeText = (over: number, period: 'week' | 'month'): string =>
  `${formatCurrency(over)} over budget, but within this ${period}'s income.`;

/**
 * Normalizes Date, number timestamp, or ISO string into a canonical 'yyyy-MM-dd' string.
 */
export function toDateStr(d: Date | number | string): string {
  return toDateKey(d);
}

/**
 * Normalizes Date, number timestamp, or ISO string into a Date object.
 */
export function toDateObj(d?: Date | number | string): Date {
  if (!d) return new Date();
  if (d instanceof Date) return d;
  if (typeof d === 'number') return new Date(d);
  return parseISO(d);
}

/**
 * Checks if a 'yyyy-MM-dd' date string falls within [start, end] inclusive.
 */
export const isDateInBounds = isDateKeyWithin;
export { isDateKeyWithin };
