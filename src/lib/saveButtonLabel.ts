import { formatCurrency } from './formatters';

/** What the Save button says: first what is still missing, then what will be saved. */
export function saveButtonLabel(s: { amount: number; isDivisionByZero: boolean; missingCategory: boolean; isEdit: boolean }): string {
  if (s.isDivisionByZero) return 'Cannot divide by 0';
  if (!(s.amount > 0)) return 'Enter an amount';
  if (s.missingCategory) return 'Choose a category';
  return `${s.isEdit ? 'Update' : 'Save'} ${formatCurrency(s.amount)}`;
}
