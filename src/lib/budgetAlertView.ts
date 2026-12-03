import { overspendFundingBetweenDates } from '../money/overspendFunding';
import type { BudgetPeriodRecord } from '../types';
import type { DailyRecord } from './budgetCalculations';
import type { WaterfallResult } from './moneyWaterfall';
import { formatCurrency } from './formatters';
import { Cadence, PERIOD_WORD, limitCopy } from './notificationPolicy';

/**
 * How a budget alert reads in the bell TODAY. The alert is saved once, at the moment the budget was crossed, so later
 * edits, deletes or money back leave its amount behind. Display only: the saved alert and every total stay as they are.
 */
export interface BudgetAlertView {
  title: string;
  message: string;
  /** Red: Gullak paid, or nothing covered it. Otherwise the calmer orange. */
  isSerious: boolean;
}

/** What the live text needs; the same data the Savings history shows. */
export interface BudgetAlertMoney {
  dailyRecords: Record<string, DailyRecord>;
  budgetPeriods: Record<string, BudgetPeriodRecord>;
  waterfall: WaterfallResult;
}

interface AlertLike {
  type: string;
  title: string;
  message: string;
  data?: { date?: string; periodKey?: string };
}

/** The day, or the one finished week / month, this alert is about. Null: not known for sure, keep the saved text. */
function alertScope(n: AlertLike, m: BudgetAlertMoney) {
  const periodKey = n.data?.periodKey;
  if (periodKey) {
    // shortcut: a running week / month, or one split by a plan change, keeps the saved text; add if users report it.
    const matches = Object.values(m.budgetPeriods).filter((p) => `${p.cadence}_${p.periodStart}` === periodKey);
    if (matches.length !== 1) return null;
    const p = matches[0];
    return { cadence: p.cadence as Cadence, budget: p.budgetAmount, spent: p.spentAmount, start: p.activeStart, end: p.activeEnd };
  }
  const date = n.data?.date;
  const record = date ? m.dailyRecords[date] : undefined;
  return date && record ? { cadence: 'daily' as Cadence, budget: record.budget, spent: record.spent, start: date, end: date } : null;
}

/** Older messages said "limit" and "allowance"; the app says "budget" everywhere now. */
export const inBudgetWords = (text: string): string => text.replace(/\b(limit|allowance)\b/g, 'budget');

/** `money` is null while the entries are not loaded. */
export function budgetAlertView(n: AlertLike, money: BudgetAlertMoney | null): BudgetAlertView {
  const saved = { title: inBudgetWords(n.title), message: inBudgetWords(n.message) };
  if (n.type !== 'budget_exceeded') return { ...saved, isSerious: false };

  const scope = money && alertScope(n, money);
  if (!money || !scope || !(scope.budget > 0)) {
    const isCalm = /is used up$/.test(saved.title) || /: covered from your Income\.$/.test(saved.message);
    return { ...saved, isSerious: !isCalm };
  }

  const { cadence, budget, spent } = scope;
  const { coveredByIncome, coveredByGullak } = overspendFundingBetweenDates(money.waterfall, scope.start, scope.end);
  const over = spent - budget;
  if (over <= -0.01) {
    return {
      title: `Back within ${PERIOD_WORD[cadence]} budget`,
      message: `${formatCurrency(spent)} spent of ${formatCurrency(budget)}.`,
      isSerious: false,
    };
  }
  const isCovered = coveredByIncome + coveredByGullak >= over - 0.01;
  const { title, body } = limitCopy({
    kind: 'exceeded',
    cadence,
    spent,
    budget,
    remaining: 0,
    // Partly covered: say the plain amounts, never "covered".
    incomeCovered: isCovered ? coveredByIncome : 0,
    gullakCovered: isCovered ? coveredByGullak : 0,
  });
  return { title, message: body, isSerious: over >= 0.01 && (coveredByGullak > 0 || !isCovered) };
}
