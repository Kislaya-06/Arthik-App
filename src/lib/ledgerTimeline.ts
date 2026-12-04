import { format } from 'date-fns/format';
import { isValid } from 'date-fns/isValid';
import { parseISO } from 'date-fns/parseISO';
import type { LedgerPayment, LedgerSplitLine, PersonSummary } from './splitLedger';

export type LedgerTimelineItem =
  | { kind: 'expense'; id: string; date: string; split: LedgerSplitLine }
  | { kind: 'payment'; id: string; date: string; payment: LedgerPayment };

export interface LedgerTimelineMonth {
  key: string;
  label: string;
  items: LedgerTimelineItem[];
}

const monthLabel = (key: string, today: string): string => {
  const d = parseISO(`${key}-01`);
  if (!isValid(d)) return 'No date';
  return format(d, key.slice(0, 4) === today.slice(0, 4) ? 'MMMM' : 'MMMM yyyy');
};

/** One person's shared expenses and payments back as one list, newest first, by month. Display only (SPL-002). */
export function buildLedgerTimeline(
  person: Pick<PersonSummary, 'splits' | 'payments'>,
  createdAtOf: (id: string) => string | null | undefined,
  today: string
): LedgerTimelineMonth[] {
  const items: LedgerTimelineItem[] = [
    // Payments first: on a same-day tie with no time, the payment came after the expense it pays.
    ...person.payments.map((payment) => ({ kind: 'payment' as const, id: payment.id, date: payment.date, payment })),
    ...person.splits.map((split) => ({ kind: 'expense' as const, id: split.expenseId, date: split.date, split })),
  ];
  const time = (id: string) => Date.parse(createdAtOf(id) || '') || 0;
  items.sort((a, b) => b.date.localeCompare(a.date) || time(b.id) - time(a.id));

  const months: LedgerTimelineMonth[] = [];
  for (const item of items) {
    const key = item.date.slice(0, 7);
    let month = months[months.length - 1];
    if (!month || month.key !== key) {
      month = { key, label: monthLabel(key, today), items: [] };
      months.push(month);
    }
    month.items.push(item);
  }
  return months;
}
