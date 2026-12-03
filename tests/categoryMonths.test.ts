/** INS-013: one category over the last 6 months, average of finished months only. */
import { describe, it, expect } from 'vitest';
import { computeCategoryMonths } from '../src/lib/insights/categoryMonths';

const spend = (expense_date: string, amount: number, transaction_class: 'expense' | 'self_transfer' = 'expense') =>
  ({ expense_date, amount, type: 'expense' as const, transaction_class });

describe('computeCategoryMonths (INS-013)', () => {
  const rows = [spend('2026-09-10', 300), spend('2026-10-31', 500), spend('2026-11-01', 100), spend('2026-11-30', 600), spend('2026-12-02', 50)];

  it('shows 6 months up to the running one, which is not in the average', () => {
    const r = computeCategoryMonths(rows, '2026-12-31', '2026-12-03', '2025-01-01')!;
    expect(r.months.map((m) => m.amount)).toEqual([0, 0, 300, 500, 700, 50]);
    expect(r.months[5]).toMatchObject({ start: '2026-12-01', end: '2026-12-31' });
    expect(r.average).toBe(300); // (0 + 0 + 300 + 500 + 700) / 5
  });

  it('leaves out the months before the history starts', () => {
    const r = computeCategoryMonths(rows, '2026-12-03', '2026-12-03', '2026-10-05')!;
    expect(r.months.map((m) => m.amount)).toEqual([500, 700, 50]);
    expect(r.average).toBe(600);
  });

  it('ends at the month of an older range', () => {
    const r = computeCategoryMonths(rows, '2026-10-31', '2026-12-03', '2026-09-01')!;
    expect(r.months.map((m) => m.amount)).toEqual([300, 500]);
    expect(r.average).toBe(400);
  });

  it('no average with one finished month, no chart with one month or no spending', () => {
    expect(computeCategoryMonths(rows, '2026-12-03', '2026-12-03', '2026-11-01')!.average).toBeNull();
    expect(computeCategoryMonths(rows, '2026-12-03', '2026-12-03', '2026-12-01')).toBeNull();
    expect(computeCategoryMonths([], '2026-12-03', '2026-12-03', '2026-01-01')).toBeNull();
  });

  it('does not count own transfers', () => {
    const r = computeCategoryMonths([...rows, spend('2026-10-02', 9999, 'self_transfer')], '2026-12-03', '2026-12-03', '2026-10-01')!;
    expect(r.months[0].amount).toBe(500);
  });
});
