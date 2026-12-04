/**
 * Which budget savings to celebrate (the confetti screen on Home). Pure, read only.
 * Only money a BUDGET saved counts (daily records, finished weekly / monthly budgets). Gullak deposits are
 * never passed in, so the user's own deposit can never start a celebration.
 */
import { addDaysToDateKey, DateKey } from '../money/dateKeys';
import { periodSavedDateKey } from '../money/gullakSaved';
import { round2 } from './formatters';
import type { DailyRecord } from './budgetCalculations';
import type { BudgetCadence, BudgetPeriodRecord } from '../types';

/** After days away, one screen adds up at most this many days. */
export const CELEBRATION_WINDOW_DAYS = 7;

export interface SavingsCelebrationData {
  amount: number;
  /** Day of the newest saving: remembered, so it is celebrated once. */
  lastDate: DateKey;
  /** Number of savings added up in `amount`. */
  count: number;
  cadence: BudgetCadence;
}

export function pickSavingsCelebration(input: {
  records: Record<string, DailyRecord>;
  periods: Record<string, BudgetPeriodRecord>;
  today: DateKey;
  /** `lastDate` of the previous celebration; null = never celebrated, then only yesterday counts. */
  since: DateKey | null;
}): SavingsCelebrationData | null {
  const { records, periods, today, since } = input;
  const windowStart = addDaysToDateKey(today, -CELEBRATION_WINDOW_DAYS);
  const after = since === null ? addDaysToDateKey(today, -2) : since > windowStart ? since : windowStart;

  const saved: Array<{ date: DateKey; amount: number; cadence: BudgetCadence }> = [
    ...Object.values(records)
      .filter((r) => r.isFinalized && r.status === 'saved')
      .map((r) => ({ date: r.date, amount: r.saved, cadence: 'daily' as const })),
    ...Object.values(periods).map((p) => ({ date: periodSavedDateKey(p), amount: p.amountSaved, cadence: p.cadence })),
  ]
    .filter((s) => s.amount > 0 && s.date > after && s.date < today)
    .sort((a, b) => a.date.localeCompare(b.date));

  const newest = saved[saved.length - 1];
  if (!newest) return null;
  return {
    amount: round2(saved.reduce((sum, s) => sum + s.amount, 0)),
    lastDate: newest.date,
    count: saved.length,
    cadence: newest.cadence,
  };
}

const UNIT = { daily: 'days', weekly: 'weeks', monthly: 'months' } as const;

export function celebrationCopy(
  data: SavingsCelebrationData,
  today: DateKey,
  streak: number
): { title: string; body: string; streakLine: string | null } {
  const when =
    data.count > 1
      ? 'from your recent budgets'
      : data.cadence === 'weekly'
        ? "from last week's budget"
        : data.cadence === 'monthly'
          ? "from last month's budget"
          : data.lastDate === addDaysToDateKey(today, -1)
            ? "from yesterday's budget"
            : 'from your budget';
  return {
    title: 'You saved money!',
    body: `Added to your Gullak ${when}.`,
    streakLine: streak >= 2 ? `${streak} ${UNIT[data.cadence]} in a row` : null,
  };
}
