import { describe, expect, it } from 'vitest';
import { dayAllowanceFromHistory, AllowanceHistory } from '../src/money/budgetAllowance';

const history: AllowanceHistory = {
  planChanges: [{ effectiveFrom: '2026-11-01', isEnabled: true, cadence: 'daily', amount: 250 } as any],
  dailyRecords: { '2026-11-10': { budget: 300, status: 'saved' } },
  todayKey: '2026-11-20',
  isAutoRenew: true,
  fallbackPlan: null,
};

describe('INS-004: a daily-plan day without a record (owner decision 2026-12-03)', () => {
  it('is worth nothing in the past: the app never counted it', () => {
    expect(dayAllowanceFromHistory(history, '2026-11-11')).toBe(0);
  });
  it('uses the plan amount today and later: the record does not exist yet', () => {
    expect(dayAllowanceFromHistory(history, '2026-11-20')).toBe(250);
    expect(dayAllowanceFromHistory(history, '2026-11-25')).toBe(250);
  });
  it('uses the record budget when the app counted the day', () => {
    expect(dayAllowanceFromHistory(history, '2026-11-10')).toBe(300);
  });
});
