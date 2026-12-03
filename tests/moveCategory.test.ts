import { describe, it, expect, vi } from 'vitest';
import { moveCategoryEntries } from '../src/lib/moveCategory';

const row = (id: string, amount: number, extra: object = {}) =>
  ({ id, amount, category_id: 'a', note: 'x', payment_mode: 'upi', expense_date: '2026-12-01', type: 'expense', ...extra }) as any;

describe('moveCategoryEntries (CAT-002)', () => {
  it('changes only the category and keeps the amount paid, not the counted one (SPL-001)', async () => {
    const update = vi.fn(async () => {});
    await moveCategoryEntries([row('1', 200, { gross_amount: 500 }), row('2', 90)], 'b', update);
    expect(update.mock.calls).toEqual([
      ['1', 500, 'b', 'x', 'upi', '2026-12-01', 'expense'],
      ['2', 90, 'b', 'x', 'upi', '2026-12-01', 'expense'],
    ]);
  });

  it('stops at the first failure', async () => {
    const update = vi.fn(async () => { throw new Error('no'); });
    await expect(moveCategoryEntries([row('1', 1), row('2', 2)], 'b', update)).rejects.toThrow('no');
    expect(update).toHaveBeenCalledTimes(1);
  });
});
