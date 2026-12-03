import { describe, it, expect } from 'vitest';
import { recentRowDateLabel, historyRowTimeLabel } from '../src/lib/historyRows';
import { formatCurrency, formatRupeeNumber } from '../src/lib/formatters';

// Worst-case values for the transaction row (break-ui). Notes max 250 chars (MAX_NOTE_CHARS), category name 24.
describe('transaction row worst-case values', () => {
  it('formats extreme and float amounts', () => {
    expect(formatCurrency(0.1 + 0.2)).toBe('₹0.30');
    expect(formatCurrency(NaN)).toBe('₹0');
    expect(formatCurrency(-42.5)).toBe('-₹42.50');
    expect(formatRupeeNumber(123456789.5)).toBe('12,34,56,789.50');
    expect(formatRupeeNumber(99999999999)).toBe('99,99,99,99,999');
  });

  it('date labels survive bad data', () => {
    expect(historyRowTimeLabel('2026-12-02', 'garbage')).toBe('');
    expect(recentRowDateLabel('2026-12-02', 'garbage', '2026-12-02')).toBe('2026-12-02');
  });
});
