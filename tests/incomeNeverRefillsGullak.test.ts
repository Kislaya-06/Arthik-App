import { describe, it, expect } from 'vitest';
import { readSplitSource } from './helpers/readSplitSource';
import { applyRecoveries } from '../src/lib/splitLedger';
import { computeMoneyWaterfall, classifyForWaterfall } from '../src/lib/moneyWaterfall';

// WAT-002 (changed 2026-12-04): income is money only from the moment it is added.
const day = (d: string, time: string) => new Date(`${d}T${time}:00`).toISOString(); // local time
const row = (id: string, type: 'income' | 'expense', amount: number, date: string, createdAt: string, note = '') =>
  ({ id, type, amount, expense_date: date, created_at: createdAt, note });
const run = (rows: ReturnType<typeof row>[], deposits: any[] = []) =>
  computeMoneyWaterfall({
    txs: classifyForWaterfall(rows),
    deposits,
    resolvePool: (d) => ({ key: d, budget: 0, pure: true }),
    savings: { credits: [{ date: '2026-12-03', amount: 100 }], pools: [] },
  });

describe('WAT-002: later income never goes back into Gullak', () => {
  it('income added after a spend of the same day leaves the Gullak draw in place', () => {
    const r = run([
      row('out', 'expense', 58, '2026-12-04', day('2026-12-04', '00:24')),
      row('gift', 'income', 46, '2026-12-04', day('2026-12-04', '15:03')),
      row('parcel', 'expense', 23, '2026-12-04', day('2026-12-04', '15:12')),
    ]);
    expect(r.gullakBalance).toBe(42);
    expect(r.incomeRemaining).toBe(23);
    expect(r.byExpense.out.fromGullak).toBe(58);
    expect(r.byExpense.parcel.fromIncome).toBe(23);
  });

  it('income dated in the past pays nothing before the day it was added', () => {
    const r = run([
      row('out', 'expense', 40, '2026-12-04', day('2026-12-04', '10:00')),
      row('late', 'income', 500, '2026-12-01', day('2026-12-05', '09:00')),
    ]);
    expect(r.gullakBalance).toBe(60);
    expect(r.incomeRemaining).toBe(500);
    expect(r.byDate['2026-12-01'].incomeReceived).toBe(500);
  });

  it('later income still pays what nothing covered', () => {
    const r = run([
      row('big', 'expense', 150, '2026-12-04', day('2026-12-04', '10:00')),
      row('pay', 'income', 80, '2026-12-04', day('2026-12-04', '11:00')),
    ]);
    expect([r.gullakBalance, r.deficit, r.incomeRemaining]).toEqual([0, 0, 30]);
  });

  it('the automatic Pure Mode balance income (PUR-001) still counts on its own date', () => {
    const r = run([
      row('out', 'expense', 40, '2026-12-04', day('2026-12-04', '10:00')),
      row('auto', 'income', 40, '2026-12-04', day('2026-12-06', '00:01'), 'Balance added for Budget Mode'),
    ]);
    expect(r.gullakBalance).toBe(100);
  });

  it('a from-income deposit dated before its income was added still moves the money', () => {
    const r = run(
      [row('late', 'income', 50, '2026-12-01', day('2026-12-05', '09:00'))],
      [{ date: '2026-12-01', amount: 50, source: 'income', created_at: day('2026-12-05', '09:05') }],
    );
    expect([r.gullakBalance, r.incomeRemaining]).toEqual([150, 0]);
  });
});

it('WAT-002 #4 / SPL-003: money back returns to Gullak, later income does not', () => {
  const rows: any[] = [
    row('out', 'expense', 58, '2026-12-04', day('2026-12-04', '10:00')),
    { ...row('back', 'income', 58, '2026-12-04', day('2026-12-04', '11:00')), transaction_class: 'recovery',
      recovery_allocations: [{ expense_id: 'out', amount: 58 }] },
    row('pay', 'income', 46, '2026-12-04', day('2026-12-04', '12:00')),
  ];
  const r = run(applyRecoveries(rows) as any);
  expect([r.gullakBalance, r.incomeRemaining]).toEqual([100, 46]);
});

it('WAT-002: an upload keeps the time of entry', () => {
  const source = readSplitSource('src/store/expenseStore.ts');
  expect(source).toMatch(/transferRuleId \?\? null,\s+created_at: nowIso,/);
  expect(source).toContain('created_at: item.created_at,');
});

it('WAT-002: a bank message logged later keeps the time of the message', () => {
  const ledger = readSplitSource('src/features/autoLog/ledger.ts');
  expect(ledger).toContain('new Date(Math.min(tx.occurredAt, Date.now())).toISOString()');
  expect(ledger).toContain('created_at: createdAt');
  expect(readSplitSource('src/store/expenseStore.ts')).toContain('options?.createdAt ?? new Date().toISOString()');
});
