import { describe, it, expect } from 'vitest';
import {
  NO_FILTERS, HistoryFilters, activeFilterChips, amountLabel, applyHistoryFilters, datesOf, parseAmountLimit,
} from '../src/lib/historyFilters';
import type { Expense } from '../src/store/expense/types';

const TODAY = '2026-12-02'; // a Wednesday
const row = (id: string, over: Partial<Expense> = {}): Expense => ({
  id, user_id: 'u', amount: 100, type: 'expense', payment_mode: 'upi', expense_date: TODAY, ...over,
});
const rows = [
  row('chai', { amount: 20, payment_mode: 'cash' }),
  row('rent', { amount: 8000, expense_date: '2026-11-30', payment_mode: 'card' }),
  row('dinner', { amount: 300, gross_amount: 900, split_person: 'Asha', split_amount: 600 }), // 600 came back
  row('salary', { amount: 50000, type: 'income', expense_date: '2026-11-01' }),
  row('asha', { amount: 600, type: 'income', transaction_class: 'recovery' }),
  row('own', { amount: 500, transaction_class: 'self_transfer', expense_date: '2025-12-31' }),
];
const deposits = [{ id: 'g', amount: 250, date: TODAY, source: 'income' as const, created_at: '' }];
const ids = (over: Partial<HistoryFilters>) => {
  const r = applyHistoryFilters(rows, deposits, { ...NO_FILTERS, ...over }, TODAY);
  return [...r.expenses, ...r.deposits].map((x) => x.id);
};

describe('History filters', () => {
  it('shows everything when nothing is chosen', () => {
    expect(ids({})).toEqual(['chai', 'rent', 'dinner', 'salary', 'asha', 'own', 'g']);
    expect(activeFilterChips(NO_FILTERS)).toEqual([]);
  });
  it('types: money back and own transfers are never expenses or income; several types add up', () => {
    expect(ids({ types: ['spending'] })).toEqual(['chai', 'rent', 'dinner']);
    expect(ids({ types: ['income'] })).toEqual(['salary']);
    expect(ids({ types: ['moneyBack', 'selfTransfer'] })).toEqual(['asha', 'own']);
    expect(ids({ types: ['split'] })).toEqual(['dinner']);
    expect(ids({ types: ['gullak'] })).toEqual(['g']);
  });
  it('amount: both ends count, and a split is compared by the amount paid (what its row shows)', () => {
    expect(ids({ max: 250 })).toEqual(['chai', 'g']);
    expect(ids({ min: 900, max: 8000 })).toEqual(['rent', 'dinner']);
    expect(ids({ max: 0 })).toEqual([]);
  });
  it('paid with: a Gullak deposit has no payment mode', () => {
    expect(ids({ payments: ['cash', 'card'] })).toEqual(['chai', 'rent']);
    expect(ids({ payments: ['cash'], types: ['gullak'] })).toEqual([]);
  });
  it('dates: weeks start on Monday, presets win over own dates, one side may be open', () => {
    const dates = (over: Partial<HistoryFilters>, today = TODAY) => datesOf({ ...NO_FILTERS, ...over }, today);
    expect(dates({ preset: 'thisWeek' })).toEqual({ from: '2026-11-30', to: '2026-12-06' });
    expect(dates({ preset: 'lastMonth' })).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(dates({ preset: 'lastMonth' }, '2026-01-31')).toEqual({ from: '2025-12-01', to: '2025-12-31' });
    expect(dates({ preset: 'last90' })).toEqual({ from: '2026-09-04', to: TODAY });
    expect(ids({ to: '2026-11-30' })).toEqual(['rent', 'salary', 'own']);
    expect(ids({ from: '2026-11-30', to: '2026-11-30' })).toEqual(['rent']);
    expect(ids({ preset: 'thisYear' })).not.toContain('own');
  });
  it('every active filter gets a chip that removes only itself', () => {
    const f: HistoryFilters = {
      ...NO_FILTERS, types: ['spending', 'split'], from: '2026-11-01', max: 500, payments: ['upi'], oldestFirst: true,
    };
    const chips = activeFilterChips(f);
    expect(chips.map((c) => c.label)).toEqual(['Expenses', 'Split', 'From 1 Nov 2026', 'Up to ₹500', 'UPI', 'Oldest first']);
    expect(chips[1].without).toEqual({ ...f, types: ['spending'] });
    expect(chips.reduce((acc, c) => activeFilterChips(acc).find((x) => x.key === c.key)!.without, f)).toEqual(NO_FILTERS);
  });
  it('reads the amount boxes', () => {
    expect(['', '.', '0', '99.5'].map(parseAmountLimit)).toEqual([null, null, 0, 99.5]);
    expect(amountLabel(500, 2000)).toBe('₹500 to ₹2,000');
    expect(amountLabel(2000, null)).toBe('₹2,000 or more');
  });
});
