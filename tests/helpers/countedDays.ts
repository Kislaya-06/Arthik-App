import { resolvePlanForDate } from '../../src/lib/periods/core';
import { addDaysToDateKey } from '../../src/money/dateKeys';
import type { BudgetPlanChange } from '../../src/types';

/** The day records the app saved for every daily Budget Mode day of the range (INS-004: only these count). */
export function countedDays(planChanges: BudgetPlanChange[], from: string, to: string) {
  const records: Record<string, { date: string; budget: number; spent: number; saved: number; isFinalized: boolean; status: 'saved' }> = {};
  for (let d = from; d <= to; d = addDaysToDateKey(d, 1)) {
    const plan = resolvePlanForDate(planChanges, d);
    if (!plan?.isEnabled || plan.cadence !== 'daily') continue;
    const budget = Number(plan.amount);
    records[d] = { date: d, budget, spent: 0, saved: budget, isFinalized: true, status: 'saved' };
  }
  return records;
}
