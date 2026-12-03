import { describe, it, expect } from 'vitest';
import { historyMonths, historyResultLine, monthSectionIndex, HistorySection } from '../src/lib/historyRows';

const day = (dateStr: string, entries: number, totalSpent = 0, totalIncome = 0): HistorySection => ({
  title: dateStr, dateStr, totalSpent, totalIncome, data: Array.from({ length: entries }, () => ({}) as any),
});
const newestFirst = [day('2026-12-02', 2, 500), day('2026-12-01', 1, 0, 1000), day('2026-10-30', 3, 310.5)];

describe('History month jump', () => {
  it('lists only months with entries, in list order, with their entry count', () => {
    expect(historyMonths(newestFirst)).toEqual([{ key: '2026-12', count: 3 }, { key: '2026-10', count: 3 }]);
    expect(historyMonths([...newestFirst].reverse()).map((m) => m.key)).toEqual(['2026-10', '2026-12']);
  });

  it('jumps to the first day of the month as the list shows it, in both orders', () => {
    expect(monthSectionIndex(newestFirst, '2026-10')).toBe(2);
    expect(monthSectionIndex([...newestFirst].reverse(), '2026-12')).toBe(1);
    expect(monthSectionIndex(newestFirst, '2026-11')).toBe(-1);
  });
});

describe('History result line', () => {
  it('adds up the day headings', () => {
    expect(historyResultLine(newestFirst)).toBe('6 entries, ₹810.50 spent, ₹1,000 added');
  });

  it('leaves out money that is zero', () => {
    expect(historyResultLine([day('2026-12-02', 1)])).toBe('1 entry');
  });
});
