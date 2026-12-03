import { describe, it, expect } from 'vitest';
import { moreFromName } from '../src/lib/moreFromName';

const e = (id: string, note: string, date: string, amount: number, extra: object = {}) =>
  ({ id, note, expense_date: date, created_at: `${date}T10:00:00Z`, amount, type: 'expense', ...extra }) as any;

describe('moreFromName', () => {
  const open = e('1', 'Zomato', '2026-08-20', 200);

  it('counts the open entry month, with the counted amount (SPL-001: money back is already taken off)', () => {
    const r = moreFromName(open, [
      open,
      e('2', ' zomato ', '2026-08-02', 100, { gross_amount: 300 }),
      e('3', 'Zomato', '2026-09-01', 50),
    ], '2026')!;
    expect(r).toMatchObject({ month: 'August', monthTotal: 300, monthCount: 2 });
    expect(r.recent.map((x) => x.id)).toEqual(['3', '2']);
  });

  it('keeps income, money back and transfers apart', () => {
    const others = [e('2', 'Zomato', '2026-08-02', 100, { type: 'income' }), e('3', 'Zomato', '2026-08-03', 100, { transaction_class: 'self_transfer' })];
    expect(moreFromName(open, [open, ...others])).toBeNull();
  });

  it('nothing without a note', () => {
    const bare = e('1', '', '2026-08-20', 200);
    expect(moreFromName(bare, [bare, e('2', '', '2026-08-02', 100)])).toBeNull();
  });
});
