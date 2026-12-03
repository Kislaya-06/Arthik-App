import type { Expense } from '../store/expense/types';
import { grossAmountOf } from './splitLedger';

type Update = (
  id: string,
  amount: number,
  categoryId: string,
  note: string,
  paymentMode: Expense['payment_mode'],
  date: string,
  type: Expense['type']
) => Promise<void>;

/**
 * Moves every entry of one category to another (CAT-002). Only the category changes: each row is saved with the
 * amount PAID (SPL-001), through the normal update, so offline queues and budgets behave as for any edit.
 * Stops at the first failure; the entries already moved stay moved.
 */
export async function moveCategoryEntries(rows: readonly Expense[], toId: string, update: Update): Promise<void> {
  for (const e of rows) {
    await update(e.id, grossAmountOf(e), toId, e.note || '', e.payment_mode, e.expense_date, e.type);
  }
}
