import { describe, it, expect } from 'vitest';
import { formatSignedPercent } from '../src/lib/formatters';

describe('formatSignedPercent', () => {
  it('shows the sign only when the rounded percent is not zero', () => {
    expect(formatSignedPercent(120, 12)).toBe('+12%');
    expect(formatSignedPercent(-50, 5)).toBe('−5%');
    expect(formatSignedPercent(3, 0)).toBe('0%'); // ₹3 on a ₹1000 base rounds to 0
    expect(formatSignedPercent(0, 0)).toBe('0%');
  });
});
