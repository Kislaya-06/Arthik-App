import { describe, it, expect } from 'vitest';
import { buildLedgerTimeline } from '../src/lib/ledgerTimeline';

const split = (expenseId: string, date: string) => ({
  expenseId, date, note: '', theirShare: 10, settled: 0, outstanding: 10, isSettled: false,
});
const pay = (id: string, date: string) => ({ id, date, amount: 10 });
const ids = (months: ReturnType<typeof buildLedgerTimeline>) => months.map((m) => [m.label, m.items.map((i) => i.id)]);

describe('buildLedgerTimeline (Ledger person page, SPL-002)', () => {
  it('joins every expense and payment in one list, newest first, by month; the year only when it is not this year', () => {
    const months = buildLedgerTimeline(
      { splits: [split('e2', '2026-12-01'), split('e1', '2026-11-29'), split('e0', '2025-12-30')], payments: [pay('p1', '2026-11-30')] },
      () => null,
      '2026-12-04'
    );
    expect(ids(months)).toEqual([
      ['December', ['e2']],
      ['November', ['p1', 'e1']],
      ['December 2025', ['e0']],
    ]);
  });

  it('same day: the later entry is on top; without times the payment is above the expense', () => {
    const person = { splits: [split('e', '2026-12-01')], payments: [pay('p', '2026-12-01')] };
    const times: Record<string, string> = { p: '2026-12-01T04:00:00Z', e: '2026-12-01T09:00:00Z' };
    expect(ids(buildLedgerTimeline(person, (id) => times[id], '2026-12-04'))).toEqual([['December', ['e', 'p']]]);
    expect(ids(buildLedgerTimeline(person, () => null, '2026-12-04'))).toEqual([['December', ['p', 'e']]]);
  });

  it('a row without a date never crashes the page', () => {
    expect(ids(buildLedgerTimeline({ splits: [split('e', '')], payments: [] }, () => null, '2026-12-04'))).toEqual([['No date', ['e']]]);
  });
});
