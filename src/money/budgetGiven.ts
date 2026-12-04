/**
 * Budget money by the day it was given (INS-006): what "Money in" means in the charts, Yearly, and Best / Tightest month.
 *  - daily   : every day, its own budget.
 *  - weekly / monthly : the whole amount on the day the budget starts, also when it ends early (BPR-002).
 *    A week across two months is shared by its days: the second part is given on the 1st.
 * Money carried from an older budget was already given with that one, so it is never counted again (CAR-001).
 * The budget line of a week / month is another question (`budgetAllowance.ts`, BUD-009).
 */
import { resolvePlanForDate, carryForPeriod } from '../lib/periods/core';
import { buildBudgetPools, BudgetPool } from '../lib/periods/pools';
import { dailyCarryForDate, periodCarryForPeriod } from '../lib/periods/carry';
import { AllowanceHistory, dayAllowanceFromHistory, allowanceForActiveDays } from './budgetAllowance';
import { DateKey, addDaysToDateKey, countDaysInclusive, monthBoundsOfDateKey } from './dateKeys';

const poolsOf = new WeakMap<AllowanceHistory, BudgetPool[]>();
function startedPools(h: AllowanceHistory): BudgetPool[] {
  let pools = poolsOf.get(h);
  if (!pools) {
    pools = Object.values(buildBudgetPools(h.planChanges, h.todayKey, h.pauses));
    poolsOf.set(h, pools);
  }
  return pools;
}

/** The part of a daily budget that was paid with carried money. */
function carriedIntoDay(h: AllowanceHistory, dateKey: DateKey, dayBudget: number): number {
  const recordBudget = (d: DateKey) => h.dailyRecords[d]?.budget ?? (d === h.todayKey ? dayBudget : undefined);
  return dailyCarryForDate(h.planChanges, recordBudget, 0, dateKey)?.funded ?? 0;
}

/** Budget money given in the range: nothing before sign-up, nothing after today. Not rounded. */
export function budgetGivenBetween(
  h: AllowanceHistory,
  rangeStart: DateKey,
  rangeEnd: DateKey,
  userJoinedDateKey?: DateKey | null
): number {
  // An old account without plan history has no budget start days: the daily rate (INS-004 point 5).
  if (h.planChanges.length === 0) return allowanceForActiveDays(h, rangeStart, rangeEnd, userJoinedDateKey);
  const joined = userJoinedDateKey ?? '';
  const first = joined > rangeStart ? joined : rangeStart;
  const last = h.todayKey < rangeEnd ? h.todayKey : rangeEnd;
  let total = 0;

  for (let d = first; d <= last; d = addDaysToDateKey(d, 1)) {
    const plan = resolvePlanForDate(h.planChanges, d);
    if (plan && (!plan.isEnabled || plan.cadence !== 'daily')) continue;
    const dayBudget = dayAllowanceFromHistory(h, d);
    total += plan && dayBudget > 0 ? Math.max(0, dayBudget - carriedIntoDay(h, d, dayBudget)) : dayBudget;
  }

  for (const pool of startedPools(h)) {
    const plan = resolvePlanForDate(h.planChanges, pool.startedOn);
    const known = h.planChanges.filter((c) => c.effectiveFrom <= pool.startedOn);
    const spread = plan?.carryMode === 'allocation' ? periodCarryForPeriod(known, pool.periodStart)?.funded ?? 0 : 0;
    const carriedIn = carryForPeriod(plan, pool.periodStart) + spread;
    const given = Math.max(0, pool.budget - carriedIn);
    const end = pool.closedOn ? addDaysToDateKey(pool.closedOn, -1) : pool.periodEnd;
    const days = countDaysInclusive(pool.startedOn, end);
    for (let from = pool.startedOn; from <= end; ) {
      const monthEnd = monthBoundsOfDateKey(from).lastDateKey;
      const to = monthEnd < end ? monthEnd : end;
      const givenOn = joined > from && joined <= to ? joined : from;
      if (givenOn >= first && givenOn <= last) total += (given * countDaysInclusive(from, to)) / days;
      from = addDaysToDateKey(to, 1);
    }
  }
  return total;
}
