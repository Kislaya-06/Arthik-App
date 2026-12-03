/**
 * A week or month in which the budget changed (Pure Mode, daily, weekly, monthly), split into one part per budget
 * (INS-004 point 6). Each part is compared with its own budget only, so spending of Pure Mode days or of an old budget
 * never eats the new one, and the running part shows the number Home shows.
 */
import { format } from 'date-fns/format';
import { parseISO } from 'date-fns/parseISO';
import { round2 } from '../lib/formatters';
import { resolvePlanForDate } from '../lib/periods/core';
import { buildBudgetPools, isPoolClosedOn, poolKeyFor } from '../lib/periods/pools';
import { AllowanceHistory, dayAllowanceFromHistory } from './budgetAllowance';
import { calculateBudgetStatus } from './budgetStatus';
import { DateKey, addDaysToDateKey, countDaysInclusive } from './dateKeys';
import type { TotalsByDateKey } from './ledger';

export interface BudgetPart {
  /** 'none' = Pure Mode days. */
  kind: 'daily' | 'weekly' | 'monthly' | 'none';
  /** Usually one stretch; two when the same weekly / monthly budget came back after Pure Mode (PUR-002). */
  ranges: Array<{ start: DateKey; end: DateKey }>;
  budget: number;
  spent: number;
  left: number;
  over: number;
}

type Draft = Pick<BudgetPart, 'kind' | 'ranges'> & {
  days: DateKey[];
  /** Weekly / monthly budgets of this part, with the days each one was open here. */
  openDays: Map<string, number>;
};

/** The part that ends last comes last. One part = nothing changed in the range. */
export function budgetPartsOfRange(
  h: AllowanceHistory,
  start: DateKey,
  end: DateKey,
  spentByDate: TotalsByDateKey,
  /** The waterfall's pools: their budget includes money returned from Gullak after Pure Mode. */
  funded: Record<string, { budget: number }> = {}
): BudgetPart[] {
  if (h.planChanges.length === 0) return [];
  const pools = buildBudgetPools(h.planChanges, end, h.pauses);
  const drafts: Draft[] = [];
  let latest: Draft | undefined;

  for (let d = start; d <= end; d = addDaysToDateKey(d, 1)) {
    const plan = resolvePlanForDate(h.planChanges, d);
    const kind = plan ? (plan.isEnabled ? plan.cadence : 'none') : h.fallbackPlan ? h.fallbackPlan.cadence ?? 'daily' : 'none';
    const pool = kind === 'weekly' || kind === 'monthly' ? pools[poolKeyFor(kind, d)] : undefined;
    const openKey = pool && !isPoolClosedOn(pool, d) ? pool.key : null;

    let current = latest;
    if (current && current.kind === kind) {
      current.ranges[current.ranges.length - 1].end = d;
    } else {
      current = openKey ? drafts.find((p) => p.openDays.has(openKey)) : undefined;
      if (current) {
        current.ranges.push({ start: d, end: d });
      } else {
        current = { kind, ranges: [{ start: d, end: d }], days: [], openDays: new Map() };
        drafts.push(current);
      }
    }
    latest = current;
    current.days.push(d);
    if (openKey) current.openDays.set(openKey, (current.openDays.get(openKey) || 0) + 1);
  }

  const lastDay = (p: Draft) => p.ranges[p.ranges.length - 1].end;
  drafts.sort((a, b) => lastDay(a).localeCompare(lastDay(b)));

  return drafts.map(({ kind, ranges, days, openDays }) => {
    let budget = 0;
    if (kind === 'daily') for (const d of days) budget += dayAllowanceFromHistory(h, d);
    for (const [key, open] of openDays) {
      const pool = pools[key];
      const amount = funded[key]?.budget ?? pool.budget;
      // A budget that lies inside the range counts in full, also when it ended early. One that reaches outside it
      // (a month seen from one week, a week across two months) counts by its days.
      const inside = pool.startedOn >= start && pool.periodEnd <= end;
      budget += inside ? amount : (amount * open) / countDaysInclusive(pool.startedOn, pool.periodEnd);
    }
    const spent = round2(days.reduce((sum, d) => sum + (spentByDate[d] || 0), 0));
    const status = calculateBudgetStatus(round2(budget), spent);
    return {
      kind, ranges, budget: round2(budget), spent,
      left: status.budgetLeftUnspent,
      over: kind === 'none' ? 0 : round2(Math.max(0, spent - round2(budget))),
    };
  });
}

/** "Fri to Sun" in a week, "18 to 31 Dec" in a month. */
export function budgetPartLabel(part: Pick<BudgetPart, 'ranges'>, period: 'Weekly' | 'Monthly'): string {
  const last = period === 'Weekly' ? 'EEE' : 'd MMM';
  return part.ranges
    .map(({ start, end }) =>
      start === end ? format(parseISO(end), last) : `${format(parseISO(start), period === 'Weekly' ? 'EEE' : 'd')} to ${format(parseISO(end), last)}`)
    .join(', ');
}
