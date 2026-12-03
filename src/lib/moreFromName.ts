import { format } from 'date-fns/format';
import { parseISO } from 'date-fns/parseISO';
import type { Expense } from '../store/expense/types';
import { classifyTransaction } from './transactionUtils';
import { round2 } from './formatters';

export interface MoreFromName {
  /** "August", with the year when it is not this year. */
  month: string;
  /** Counted amount (paid minus money back, SPL-001) and number of entries in that month, the open one included. */
  monthTotal: number;
  monthCount: number;
  /** The other entries with this name, newest first, three at most. */
  recent: Expense[];
}

const nameOf = (e: Expense) => (e.note || '').trim().toLowerCase();

/** What else was logged under the same note. Display only. Null without a note or without a second entry. */
export function moreFromName(open: Expense, all: readonly Expense[], thisYear = format(new Date(), 'yyyy')): MoreFromName | null {
  const name = nameOf(open);
  const kind = classifyTransaction(open);
  if (!name || (kind !== 'spending' && kind !== 'income')) return null;
  const others = all.filter((e) => e.id !== open.id && nameOf(e) === name && classifyTransaction(e) === kind);
  if (others.length === 0) return null;
  const monthKey = open.expense_date.slice(0, 7);
  const inMonth = [open, ...others].filter((e) => e.expense_date.startsWith(monthKey));
  const newest = (a: Expense, b: Expense) =>
    b.expense_date.localeCompare(a.expense_date) || (b.created_at || '').localeCompare(a.created_at || '');
  return {
    month: format(parseISO(`${monthKey}-01`), monthKey.startsWith(thisYear) ? 'MMMM' : 'MMMM yyyy'),
    monthTotal: round2(inMonth.reduce((sum, e) => sum + (Number(e.amount) || 0), 0)),
    monthCount: inMonth.length,
    recent: others.sort(newest).slice(0, 3),
  };
}
