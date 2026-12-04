/**
 * The budget that is open right now, when it is shorter than the week / month on screen: today for a daily budget, this
 * week for a weekly budget on the Monthly tab (INS-001 point 6). What older days or weeks left is in Gullak already, so it
 * is never "left" or "safe" again. Same numbers as Home.
 */
import { getCurrentPeriodSummary, resolvePlanForDate, getPeriodBounds } from '../lib/budgetPeriods';
import { AllowanceHistory, dayAllowanceFromHistory } from './budgetAllowance';
import { calculateBudgetStatus } from './budgetStatus';
import { DateKey } from './dateKeys';
import { TotalsByDateKey, sumTotalsBetweenDateKeys } from './ledger';

export interface OpenBudget {
  span: 'today' | 'week';
  end: DateKey;
  budget: number;
  spent: number;
  left: number;
  over: number;
}

export function openBudgetOfView(
  h: AllowanceHistory,
  view: 'Weekly' | 'Monthly',
  spentByDate: TotalsByDateKey,
  /** The waterfall's pools: their budget includes money returned from Gullak after Pure Mode. */
  funded?: Record<string, { budget: number }>
): OpenBudget | null {
  if (!h.isAutoRenew) return null;
  const today = h.todayKey;
  const plan = resolvePlanForDate(h.planChanges, today);
  if (plan && !plan.isEnabled) return null;
  const cadence = plan ? plan.cadence : h.fallbackPlan ? h.fallbackPlan.cadence ?? 'daily' : null;

  let open: Pick<OpenBudget, 'span' | 'end' | 'budget' | 'spent'>;
  if (cadence === 'daily') {
    open = { span: 'today', end: today, budget: dayAllowanceFromHistory(h, today), spent: spentByDate[today] || 0 };
  } else if (cadence === 'weekly' && view === 'Monthly') {
    const { start, end } = getPeriodBounds('weekly', today);
    const running = getCurrentPeriodSummary(h.planChanges, spentByDate, today, undefined, funded);
    open = {
      span: 'week', end,
      budget: running?.budget ?? h.fallbackPlan?.weeklyBudgetAmount ?? 0,
      spent: running?.spent ?? sumTotalsBetweenDateKeys(spentByDate, start, today),
    };
  } else {
    return null;
  }
  if (open.budget <= 0) return null;
  const status = calculateBudgetStatus(open.budget, open.spent);
  return { ...open, left: status.budgetLeftUnspent, over: status.amountSpentOverBudget };
}
