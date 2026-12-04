/** Celebration screen: only budget savings, only recent ones, only once. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { celebrationCopy, pickSavingsCelebration } from '../src/lib/savingsCelebration';
import type { DailyRecord } from '../src/lib/budgetCalculations';
import type { BudgetPeriodRecord } from '../src/types';

const TODAY = '2026-12-04';
const day = (date: string, saved: number, status: DailyRecord['status'] = 'saved'): DailyRecord => ({
  date, budget: 500, spent: 500 - saved, saved, isFinalized: true, status,
});
const pick = (records: DailyRecord[], since: string | null = null, periods: BudgetPeriodRecord[] = []) =>
  pickSavingsCelebration({
    records: Object.fromEntries(records.map((r) => [r.date, r])),
    periods: Object.fromEntries(periods.map((p) => [p.id, p])),
    today: TODAY,
    since,
  });

it('Home does not re-render on every tab change for the celebration', () => {
  for (const f of ['src/screens/HomeScreen.tsx', 'src/hooks/useSavingsCelebration.ts']) {
    expect(readFileSync(f, 'utf8')).not.toMatch(/useIsFocused\(/);
  }
});

describe('pickSavingsCelebration', () => {
  it('nothing without a budget saving (a deposit is not an input at all)', () => {
    expect(pick([])).toBeNull();
    expect(pick([day('2026-12-03', 0, 'missed')])).toBeNull();
    expect(pick([day('2026-12-03', 0, 'even')])).toBeNull();
  });

  it('first time: only yesterday', () => {
    expect(pick([day('2026-12-02', 100), day('2026-12-03', 120)])).toEqual({
      amount: 120, lastDate: '2026-12-03', count: 1, cadence: 'daily',
    });
    expect(pick([day('2026-12-02', 100)])).toBeNull();
  });

  it('today is still running, so it is not a saving yet', () => {
    expect(pick([day(TODAY, 300)])).toBeNull();
  });

  it('once only', () => {
    expect(pick([day('2026-12-03', 120)], '2026-12-03')).toBeNull();
  });

  it('after days away adds up the new savings, at most 7 days back', () => {
    expect(pick([day('2026-11-20', 900), day('2026-12-01', 50.1), day('2026-12-03', 20.2)], '2026-11-01')).toMatchObject({
      amount: 70.3, count: 2,
    });
  });

  it('a weekly budget that ended yesterday counts', () => {
    const week = { id: 'w', cadence: 'weekly', activeEnd: '2026-12-03', amountSaved: 400 } as BudgetPeriodRecord;
    expect(pick([], null, [week])).toMatchObject({ amount: 400, cadence: 'weekly' });
  });

  it('copy: streak line from 2 in a row', () => {
    const data = pick([day('2026-12-03', 120)])!;
    expect(celebrationCopy(data, TODAY, 1)).toEqual({
      title: 'You saved money!', body: "Added to your Gullak from yesterday's budget.", streakLine: null,
    });
    expect(celebrationCopy(data, TODAY, 5)).toMatchObject({ streakLine: '5 days in a row' });
  });
});
