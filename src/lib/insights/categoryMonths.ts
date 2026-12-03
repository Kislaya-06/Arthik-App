/** Category Detail: what one category cost in each of the last 6 months, and the average month (INS-013). Pure. */
import { DateKey, addDaysToDateKey, monthBoundsOfDateKey } from '../../money/dateKeys';
import { buildLedgerEntries, LedgerSourceRow, sumKindBetweenDateKeys } from '../../money/ledger';
import { round2 } from '../formatters';

export const CATEGORY_MONTHS = 6;

export interface CategoryMonth {
  start: DateKey;
  end: DateKey;
  amount: number;
}

export interface CategoryMonths {
  /** Oldest first. Months before the history start are left out. */
  months: CategoryMonth[];
  /** Of the finished months; null with fewer than 2 of them. */
  average: number | null;
}

/**
 * `rows` = the category's own rows. The window ends at the month of `lastKey`, never after today.
 * null with fewer than 2 months to compare, or when nothing was spent in them.
 */
export function computeCategoryMonths(
  rows: readonly LedgerSourceRow[],
  lastKey: DateKey,
  todayKey: DateKey,
  historyStart: DateKey
): CategoryMonths | null {
  const entries = buildLedgerEntries(rows);
  const months: CategoryMonth[] = [];
  let day = lastKey < todayKey ? lastKey : todayKey;
  while (months.length < CATEGORY_MONTHS) {
    const { firstDateKey: start, lastDateKey: end } = monthBoundsOfDateKey(day);
    if (end < historyStart) break;
    months.unshift({ start, end, amount: sumKindBetweenDateKeys(entries, 'spending', start, end) });
    day = addDaysToDateKey(start, -1);
  }
  if (months.length < 2 || months.every((m) => m.amount <= 0)) return null;
  const finished = months.filter((m) => m.end < todayKey);
  return {
    months,
    average: finished.length >= 2 ? round2(finished.reduce((s, m) => s + m.amount, 0) / finished.length) : null,
  };
}
