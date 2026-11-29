/** INS-012: custom date range insights. */
import { describe, it, expect } from 'vitest';
import { computeRangeSummary, historyStartKey, presetRange } from '../src/lib/insights/dateRange';

const row = (expense_date: string, amount: number, extra: Record<string, unknown> = {}) => ({
  expense_date, amount, category_id: 'food', type: 'expense', ...extra,
});

describe('INS-012 range', () => {
  it('starts at sign-up or the first entry, whichever came first', () => {
    expect(historyStartKey([], '2026-03-10', '2026-11-30')).toBe('2026-03-10');
    expect(historyStartKey([row('2026-02-01', 5)], '2026-03-10', '2026-11-30')).toBe('2026-02-01');
    expect(historyStartKey([], null, '2026-11-30')).toBe('2026-11-30');
  });

  it('presets end today, include today and never start before the history', () => {
    expect(presetRange('last7', '2026-11-30', '2026-01-01')).toEqual({ start: '2026-11-24', end: '2026-11-30' });
    expect(presetRange('last30', '2026-11-30', '2026-01-01').start).toBe('2026-11-01');
    expect(presetRange('last90', '2026-11-30', '2026-01-01').start).toBe('2026-09-02');
    expect(presetRange('thisYear', '2026-11-30', '2025-05-05').start).toBe('2026-01-01');
    expect(presetRange('last90', '2026-11-30', '2026-11-20').start).toBe('2026-11-20');
  });

  it('totals only counted spending, both ends included, uncategorised under others', () => {
    const rows = [
      row('2026-11-09', 999),
      row('2026-11-10', 100.1),
      row('2026-11-12', 200.2, { category_id: null }),
      row('2026-11-12', 5000, { type: 'income' }),
      row('2026-11-12', 700, { transaction_class: 'self_transfer' }),
      row('2026-11-13', 999),
    ];
    const s = computeRangeSummary(rows, '2026-11-10', '2026-11-12', '2026-01-01');
    expect(s.days).toBe(3);
    expect(s.total).toBe(300.3);
    expect(s.count).toBe(2);
    expect(s.dailyAverage).toBeCloseTo(100.1);
    expect(s.categories).toEqual([{ id: 'others', amount: 200.2 }, { id: 'food', amount: 100.1 }]);
    expect(s.topDay).toEqual({ dateKey: '2026-11-12', amount: 200.2 });
  });

  it('compares with the same number of days just before', () => {
    const rows = [row('2026-11-07', 100), row('2026-11-09', 100), row('2026-11-10', 300)];
    expect(computeRangeSummary(rows, '2026-11-10', '2026-11-12', '2026-01-01').previous).toEqual({
      start: '2026-11-07', end: '2026-11-09', total: 200, percentChange: 50,
    });
  });

  it('hides the comparison without full earlier data, and the percent when nothing was spent then', () => {
    expect(computeRangeSummary([], '2026-11-10', '2026-11-12', '2026-11-08').previous).toBeNull();
    expect(computeRangeSummary([], '2026-11-10', '2026-11-10', '2026-01-01').previous?.percentChange).toBeNull();
  });

  it('a single day with nothing spent is valid', () => {
    const s = computeRangeSummary([], '2026-11-10', '2026-11-10', '2026-11-10');
    expect(s).toMatchObject({ days: 1, total: 0, count: 0, dailyAverage: 0, categories: [], topDay: null });
  });
});
