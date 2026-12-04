import { describe, it, expect } from 'vitest';
import { topCategoryShare } from '../src/lib/heroCardCopy';

describe('UX-005: the ring of a Spent pill shows the biggest category', () => {
  const names: Record<string, string> = { f: 'Food & Drinks', t: 'Travel' };
  const spend = (amount: number, category_id: string | null, extra = {}) => ({ amount, category_id, type: 'expense', ...extra });

  it('picks the biggest category and keeps its first word', () => {
    expect(topCategoryShare([spend(30, 'f'), spend(50, 't'), spend(30, 'f')], (id) => names[id])).toEqual({ name: 'Food', amount: 60 });
  });

  it('entries without a category are "Other"; income and self transfers do not count', () => {
    const rows = [spend(20, null), { amount: 900, category_id: 't', type: 'income' }, spend(500, 't', { transaction_class: 'self_transfer' })];
    expect(topCategoryShare(rows, (id) => names[id])).toEqual({ name: 'Other', amount: 20 });
  });

  it('nothing spent: no category', () => {
    expect(topCategoryShare([spend(0, 'f')], (id) => names[id])).toBeNull();
  });
});
