import { describe, it, expect } from 'vitest';
import { saveButtonLabel } from '../src/lib/saveButtonLabel';

const ready = { amount: 250, isDivisionByZero: false, missingCategory: false, isEdit: false };

describe('saveButtonLabel', () => {
  it('says what is missing, amount first', () => {
    expect(saveButtonLabel({ ...ready, amount: 0, missingCategory: true })).toBe('Enter an amount');
    expect(saveButtonLabel({ ...ready, missingCategory: true })).toBe('Choose a category');
  });

  it('then says what will be saved', () => {
    expect(saveButtonLabel(ready)).toBe('Save ₹250');
    expect(saveButtonLabel({ ...ready, isEdit: true })).toBe('Update ₹250');
    expect(saveButtonLabel({ ...ready, isDivisionByZero: true })).toBe('Cannot divide by 0');
  });
});
