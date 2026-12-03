import { format } from 'date-fns/format';
import { parseISO } from 'date-fns/parseISO';
import { subDays } from 'date-fns/subDays';
import { formatCurrency } from './formatters';
import type { Expense } from '../store/expense/types';
import type { GullakDeposit } from '../store/dailyBudgetStore';

/** One transaction line of History: a normal expense/income, or a Gullak (savings jar) deposit. */
export type HistoryItem =
  | { kind: 'expense'; data: Expense; date: string; created_at: string }
  | { kind: 'gullak'; data: GullakDeposit; date: string; created_at: string };

/** One day of History with its totals and its items. */
export interface HistorySection {
  title: string;
  dateStr: string;
  totalSpent: number;
  totalIncome: number;
  data: HistoryItem[];
}

/**
 * One flat row of the History list (OPT-30). The old SectionList had sections of items;
 * FlashList wants one flat array, so every day becomes a header row followed by its item rows.
 */
export type HistoryRow =
  | { type: 'header'; key: string; section: HistorySection }
  | { type: 'expense' | 'gullak'; key: string; item: HistoryItem };

/** Flatten days into rows. Item keys are the same as the old SectionList keys. */
export function buildHistoryRows(sections: readonly HistorySection[]): HistoryRow[] {
  const out: HistoryRow[] = [];
  for (const section of sections) {
    out.push({ type: 'header', key: `header-${section.dateStr}`, section });
    for (const item of section.data) {
      out.push({ type: item.kind, key: `${item.kind}-${item.data.id}`, item });
    }
  }
  return out;
}

/** Row index of each day's header when all days are flattened (header + its items, day after day). */
export function buildHeaderRowIndexes(sections: readonly HistorySection[]): number[] {
  const out: number[] = [];
  let acc = 0;
  for (const section of sections) {
    out.push(acc);
    acc += 1 + section.data.length;
  }
  return out;
}

/** Months that have entries, in list order, with how many entries each has. `key` is 'yyyy-MM'. */
export function historyMonths(sections: readonly HistorySection[]): { key: string; count: number }[] {
  const out: { key: string; count: number }[] = [];
  for (const section of sections) {
    const key = section.dateStr.slice(0, 7);
    const last = out[out.length - 1];
    if (last?.key === key) last.count += section.data.length;
    else out.push({ key, count: section.data.length });
  }
  return out;
}

/** The day to scroll to for a month: its first day in list order (newest or oldest first). -1 = no such month. */
export const monthSectionIndex = (sections: readonly HistorySection[], monthKey: string): number =>
  sections.findIndex((s) => s.dateStr.startsWith(monthKey));

/** The line above a search or filter result. The money is the sum of the day headings, never a second rule. */
export function historyResultLine(sections: readonly HistorySection[]): string {
  let count = 0;
  let spent = 0;
  let income = 0;
  for (const s of sections) {
    count += s.data.length;
    spent += s.totalSpent;
    income += s.totalIncome;
  }
  const parts = [`${count} ${count === 1 ? 'entry' : 'entries'}`];
  if (spent > 0) parts.push(`${formatCurrency(spent)} spent`);
  if (income > 0) parts.push(`${formatCurrency(income)} added`);
  return parts.join(', ');
}

/**
 * When a History row was logged. The day heading already names the date, so the row shows only the time,
 * and only when it was logged on that same day (a back-dated entry's log time is not when the money moved,
 * so it shows nothing).
 */
export function historyRowTimeLabel(expenseDate: string, createdAt: string | null | undefined): string {
  if (!createdAt) return '';
  const d = parseISO(createdAt);
  if (Number.isNaN(d.getTime())) return '';
  return format(d, 'yyyy-MM-dd') === expenseDate ? format(d, 'h:mm a') : '';
}

/**
 * Right-hand line of a Home / Category row (no day heading above it): the time for today's entries,
 * "Yesterday" for yesterday's, the day and month for older ones. `today` is the local day, 'yyyy-MM-dd'.
 */
export function recentRowDateLabel(expenseDate: string, createdAt: string | null | undefined, today: string): string {
  try {
    if (createdAt && expenseDate === today) return format(parseISO(createdAt), 'h:mm a');
    if (expenseDate === format(subDays(parseISO(today), 1), 'yyyy-MM-dd')) return 'Yesterday';
    return format(parseISO(expenseDate), 'd MMM');
  } catch {
    return expenseDate;
  }
}
