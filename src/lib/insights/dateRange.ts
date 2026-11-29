/**
 * Custom date range insights (INS-012): the range itself, its daily average and the comparison with the same number
 * of days just before it. Totals come from the money ledger (MNY-001); nothing is re-classified here. Pure.
 */
import { DateKey, addDaysToDateKey, countDaysInclusive, isDateKeyWithin, toDateKey } from '../../money/dateKeys';
import { LedgerSourceRow, buildLedgerEntries, spendingTotalsByDateKey, sumTotalsBetweenDateKeys } from '../../money/ledger';
import { round2 } from '../formatters';

export type RangePreset = 'last7' | 'last30' | 'last90' | 'thisYear';

export const RANGE_PRESETS: readonly { key: RangePreset; label: string }[] = [
  { key: 'last7', label: 'Last 7 days' },
  { key: 'last30', label: 'Last 30 days' },
  { key: 'last90', label: 'Last 90 days' },
  { key: 'thisYear', label: 'This year' },
];

/** The first day a range can start: sign-up or the first entry, whichever came first. */
export function historyStartKey(
  rows: readonly { expense_date?: string | null }[],
  userCreatedKey: DateKey | null | undefined,
  todayKey: DateKey
): DateKey {
  let first = userCreatedKey && userCreatedKey < todayKey ? userCreatedKey : todayKey;
  for (const row of rows) {
    const d = toDateKey(row.expense_date);
    if (d && d < first) first = d;
  }
  return first;
}

/** A preset always ends today (today counts as one of its days) and never starts before the history does. */
export function presetRange(preset: RangePreset, todayKey: DateKey, historyStart: DateKey): { start: DateKey; end: DateKey } {
  const raw =
    preset === 'thisYear'
      ? `${todayKey.slice(0, 4)}-01-01`
      : addDaysToDateKey(todayKey, preset === 'last7' ? -6 : preset === 'last30' ? -29 : -89);
  return { start: raw < historyStart ? historyStart : raw, end: todayKey };
}

export interface RangeSummary {
  days: number;
  total: number;
  /** Number of spending entries. */
  count: number;
  /** total / days, not rounded. */
  dailyAverage: number;
  /** Uncategorised spending is under 'others'. Biggest first. */
  categories: { id: string; amount: number }[];
  /** null when nothing was spent. A tie goes to the later day. */
  topDay: { dateKey: DateKey; amount: number } | null;
  /** The same number of days just before `start`. null when they begin before the history does. */
  previous: { start: DateKey; end: DateKey; total: number; percentChange: number | null } | null;
}

export function computeRangeSummary(
  rows: readonly LedgerSourceRow[],
  start: DateKey,
  end: DateKey,
  historyStart: DateKey
): RangeSummary {
  const entries = buildLedgerEntries(rows);
  const totalsByDate = spendingTotalsByDateKey(entries);
  const days = countDaysInclusive(start, end);

  let count = 0;
  const byCategory = new Map<string, number>();
  for (const e of entries) {
    if (e.kind !== 'spending' || !e.dateKey || !isDateKeyWithin(e.dateKey, start, end)) continue;
    count++;
    const id = e.categoryId || 'others';
    byCategory.set(id, round2((byCategory.get(id) || 0) + e.amountCountedAfterMoneyBack));
  }

  let topDay: RangeSummary['topDay'] = null;
  for (const [dateKey, amount] of Object.entries(totalsByDate)) {
    if (amount <= 0 || !isDateKeyWithin(dateKey, start, end)) continue;
    if (!topDay || amount > topDay.amount || (amount === topDay.amount && dateKey > topDay.dateKey)) {
      topDay = { dateKey, amount };
    }
  }

  const total = sumTotalsBetweenDateKeys(totalsByDate, start, end);
  const prevStart = addDaysToDateKey(start, -days);
  let previous: RangeSummary['previous'] = null;
  if (days > 0 && prevStart >= historyStart) {
    const prevEnd = addDaysToDateKey(start, -1);
    const prevTotal = sumTotalsBetweenDateKeys(totalsByDate, prevStart, prevEnd);
    previous = {
      start: prevStart,
      end: prevEnd,
      total: prevTotal,
      percentChange: prevTotal > 0 ? Math.round(((total - prevTotal) / prevTotal) * 100) : null,
    };
  }

  return {
    days,
    total,
    count,
    dailyAverage: days > 0 ? total / days : 0,
    categories: [...byCategory].map(([id, amount]) => ({ id, amount })).sort((a, b) => b.amount - a.amount),
    topDay,
    previous,
  };
}
