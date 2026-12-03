import { format } from 'date-fns/format';
import { parseISO } from 'date-fns/parseISO';
import { startOfWeek } from 'date-fns/startOfWeek';
import { endOfWeek } from 'date-fns/endOfWeek';
import type { Expense } from '../store/expense/types';
import type { GullakDeposit } from '../store/dailyBudget/types';
import { DateKey, WEEK_OPTIONS, addDaysToDateKey, monthBoundsOfDateKey, toDateKey } from '../money/dateKeys';
import { classifyTransaction } from './transactionUtils';
import { grossAmountOf, splitAllocationsOf } from './splitLedger';
import { formatCurrency } from './formatters';

/** The filter sheet of History. Display only: it picks which rows show, it never changes an amount. */
export type HistoryTypeKey = 'spending' | 'income' | 'split' | 'moneyBack' | 'selfTransfer' | 'gullak';
export type HistoryPayment = Expense['payment_mode'];
export type HistoryDatePreset = 'today' | 'thisWeek' | 'thisMonth' | 'lastMonth' | 'last90' | 'thisYear';

export interface HistoryFilters {
  /** Empty = every type. Several = any of them. */
  types: HistoryTypeKey[];
  payments: HistoryPayment[];
  /** A preset is kept as a preset, so "Today" is still today after midnight. */
  preset: HistoryDatePreset | null;
  /** Own dates, used when there is no preset. Either side may be open. */
  from: DateKey | null;
  to: DateKey | null;
  /** Both ends count. Compared with the amount paid, which is what the row shows. */
  min: number | null;
  max: number | null;
  oldestFirst: boolean;
}

export const NO_FILTERS: HistoryFilters = {
  types: [], payments: [], preset: null, from: null, to: null, min: null, max: null, oldestFirst: false,
};

export const TYPE_OPTIONS: readonly { key: HistoryTypeKey; label: string }[] = [
  { key: 'spending', label: 'Expenses' },
  { key: 'income', label: 'Income' },
  { key: 'split', label: 'Split' },
  { key: 'moneyBack', label: 'Money back' },
  { key: 'selfTransfer', label: 'Own transfers' },
  { key: 'gullak', label: 'Gullak' },
];
export const PAYMENT_OPTIONS: readonly { key: HistoryPayment; label: string }[] = [
  { key: 'upi', label: 'UPI' },
  { key: 'cash', label: 'Cash' },
  { key: 'card', label: 'Card' },
];
export const DATE_OPTIONS: readonly { key: HistoryDatePreset; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'thisWeek', label: 'This week' },
  { key: 'thisMonth', label: 'This month' },
  { key: 'lastMonth', label: 'Last month' },
  { key: 'last90', label: 'Last 90 days' },
  { key: 'thisYear', label: 'This year' },
];
export const AMOUNT_OPTIONS: readonly { min: number | null; max: number | null }[] = [
  { min: null, max: 100 },
  { min: null, max: 500 },
  { min: 500, max: 2000 },
  { min: 2000, max: null },
];

export const amountLabel = (min: number | null, max: number | null): string =>
  min !== null && max !== null
    ? `${formatCurrency(min)} to ${formatCurrency(max)}`
    : max !== null
      ? `Up to ${formatCurrency(max)}`
      : `${formatCurrency(min ?? 0)} or more`;

/** Text of an amount box to a number. Empty or not a number = no limit. */
export const parseAmountLimit = (text: string): number | null => {
  const n = parseFloat(text);
  return Number.isFinite(n) ? n : null;
};

export function datesOf(f: HistoryFilters, todayKey: DateKey): { from: DateKey | null; to: DateKey | null } {
  const month = monthBoundsOfDateKey(todayKey);
  switch (f.preset) {
    case 'today':
      return { from: todayKey, to: todayKey };
    case 'thisWeek': {
      const today = parseISO(todayKey);
      return { from: toDateKey(startOfWeek(today, WEEK_OPTIONS)), to: toDateKey(endOfWeek(today, WEEK_OPTIONS)) };
    }
    case 'thisMonth':
      return { from: month.firstDateKey, to: month.lastDateKey };
    case 'lastMonth': {
      const last = monthBoundsOfDateKey(addDaysToDateKey(month.firstDateKey, -1));
      return { from: last.firstDateKey, to: last.lastDateKey };
    }
    case 'last90':
      return { from: addDaysToDateKey(todayKey, -89), to: todayKey };
    case 'thisYear':
      return { from: `${todayKey.slice(0, 4)}-01-01`, to: `${todayKey.slice(0, 4)}-12-31` };
    default:
      return { from: f.from, to: f.to };
  }
}

/** The rows that pass every filter. Their order does not change here (see `oldestFirst`). */
export function applyHistoryFilters(
  expenses: readonly Expense[],
  deposits: readonly GullakDeposit[],
  f: HistoryFilters,
  todayKey: DateKey
): { expenses: Expense[]; deposits: GullakDeposit[] } {
  const { from, to } = datesOf(f, todayKey);
  const fits = (rawDate: string, amount: number) => {
    const date = toDateKey(rawDate);
    return (
      (!from || date >= from) && (!to || date <= to) &&
      (f.min === null || amount >= f.min) && (f.max === null || amount <= f.max)
    );
  };
  const typeFits = (e: Expense) =>
    f.types.length === 0 ||
    f.types.includes(classifyTransaction(e)) ||
    (f.types.includes('split') && splitAllocationsOf(e).length > 0);
  return {
    expenses: expenses.filter(
      (e) =>
        typeFits(e) &&
        (f.payments.length === 0 || f.payments.includes(e.payment_mode)) &&
        fits(e.expense_date, grossAmountOf(e))
    ),
    // A Gullak deposit has no payment mode, so any "Paid with" choice leaves it out.
    deposits:
      f.payments.length > 0 || (f.types.length > 0 && !f.types.includes('gullak'))
        ? []
        : deposits.filter((d) => fits(d.date, d.amount)),
  };
}

const day = (key: DateKey) => format(parseISO(key), 'd MMM yyyy');

export interface FilterChip {
  key: string;
  label: string;
  /** The filters that stay when this chip is removed. */
  without: HistoryFilters;
}

/** One chip for each active filter. Empty = nothing is filtered. */
export function activeFilterChips(f: HistoryFilters): FilterChip[] {
  const chips: FilterChip[] = [];
  for (const o of TYPE_OPTIONS) {
    if (f.types.includes(o.key)) {
      chips.push({ key: o.key, label: o.label, without: { ...f, types: f.types.filter((t) => t !== o.key) } });
    }
  }
  const dateLabel = f.preset
    ? DATE_OPTIONS.find((o) => o.key === f.preset)!.label
    : f.from && f.to
      ? f.from === f.to ? day(f.from) : `${day(f.from)} to ${day(f.to)}`
      : f.from ? `From ${day(f.from)}` : f.to ? `Until ${day(f.to)}` : null;
  if (dateLabel) chips.push({ key: 'date', label: dateLabel, without: { ...f, preset: null, from: null, to: null } });
  if (f.min !== null || f.max !== null) {
    chips.push({ key: 'amount', label: amountLabel(f.min, f.max), without: { ...f, min: null, max: null } });
  }
  for (const o of PAYMENT_OPTIONS) {
    if (f.payments.includes(o.key)) {
      chips.push({ key: o.key, label: o.label, without: { ...f, payments: f.payments.filter((p) => p !== o.key) } });
    }
  }
  if (f.oldestFirst) chips.push({ key: 'sort', label: 'Oldest first', without: { ...f, oldestFirst: false } });
  return chips;
}
