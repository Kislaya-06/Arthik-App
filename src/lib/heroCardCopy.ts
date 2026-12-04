/**
 * Words and side numbers of the Home card in Budget Mode (Pure Mode has its own title and Inflow / Outflow columns).
 * Every number shows once (only the Gullak row may repeat what is left): the title names the big amount, two columns say
 * what it is made of, and the caption has the news of the pill (Gullak paid, budget used up, days left). The Gullak row is
 * about now, so it is the same on every pill and the card never changes height. Display only: it picks from numbers
 * `heroMoney` already worked out.
 */
import { formatCurrency, round2 } from './formatters';
import type { PeriodSummaryInfo } from './budgetPeriods';
import { isCountedExpense } from './transactionUtils';

export interface HeroCardCopyInput {
  filter: string;
  /** Budget + income + deposits of the pill (the ring's base, UX-004). */
  totalAvailable: number;
  /** The budget part of `totalAvailable`. */
  budgetPool: number;
  periodSpent: number;
  periodIncome: number;
  remainingIncome: number;
  remainingDeposits: number;
  isOver: boolean;
  gullakDrawn: number;
  /** Gullak total now, the same number as the Savings card. */
  gullakBalance: number;
  todayBudget: number;
  todayRemaining: number;
  /** Set only for a weekly / monthly budget. */
  cadence: PeriodSummaryInfo | null;
  /** The pill of the running budget. Default: from `cadence`, else Daily. */
  budgetPill?: BudgetPill;
  /** Days of the Weekly / Monthly view up to today, for the daily average. */
  daysSoFar?: number;
}

export type BudgetPill = 'Daily' | 'Weekly' | 'Monthly';

export const budgetPillOf = (cadence: string): BudgetPill =>
  cadence === 'weekly' ? 'Weekly' : cadence === 'monthly' ? 'Monthly' : 'Daily';

const PILL_DAYS: Record<string, number> = { Daily: 1, Weekly: 7, Monthly: 31 };

/** UX-005: only the budget's own pill and All say "Left". Every other pill says "Spent". */
export const isSpentPill = (filter: string, budgetPill: BudgetPill): boolean => filter !== 'All' && filter !== budgetPill;

export interface TopCategory {
  /** First word of the category name: it has to fit inside the ring. */
  name: string;
  amount: number;
}

/** UX-005: the biggest category of the spending shown on a Spent pill. */
export function topCategoryShare(
  rows: Array<{ amount: number | string; category_id?: string | null; type?: string; transaction_class?: string | null }>,
  nameOf: (categoryId: string) => string | undefined,
): TopCategory | null {
  const totals = new Map<string, number>();
  for (const r of rows) {
    if (!isCountedExpense(r)) continue;
    const name = (r.category_id && nameOf(r.category_id)) || 'Other';
    totals.set(name, round2((totals.get(name) || 0) + (Number(r.amount) || 0)));
  }
  let top: TopCategory | null = null;
  for (const [name, amount] of totals) if (amount > (top?.amount ?? 0)) top = { name, amount };
  return top && { name: top.name.split(/[\s&/,]+/)[0], amount: top.amount };
}

export interface HeroCardColumn {
  label: string;
  amount: number;
}

export interface HeroCardCopy {
  title: string;
  caption: { text: string; fromGullak: boolean } | null;
  columns: [HeroCardColumn, HeroCardColumn];
  /** The Gullak row at the bottom, never dependent on the pill; null (no running budget) hides it. */
  strip: string | null;
}

const PERIOD: Record<string, string> = { Daily: 'today', Weekly: 'this week', Monthly: 'this month', All: 'in total' };

const budgetLabel = (extra: number, income: number): string => {
  if (extra <= 0) return 'Budget';
  return round2(extra - income) === 0 ? 'Budget + income' : 'Budget + other money';
};

export function heroCardCopy(i: HeroCardCopyInput): HeroCardCopy {
  const when = PERIOD[i.filter] ?? 'in total';
  const c = i.cadence;
  const gullakCaption = i.gullakDrawn > 0 ? { text: `${formatCurrency(i.gullakDrawn)} taken from Gullak`, fromGullak: true } : null;

  // What is in Gullak and what the unspent budget adds to it. An empty Gullak keeps the sentence that explains the idea.
  const savedAt = (left: number, whenSaved: string): string => {
    if (i.gullakBalance > 0) return `${formatCurrency(i.gullakBalance)} in Gullak, +${formatCurrency(Math.max(0, left))} ${whenSaved}`;
    return left > 0 ? `Unspent ${formatCurrency(left)} goes to Gullak ${whenSaved}` : `Nothing goes to Gullak ${whenSaved}`;
  };
  const strip = c
    ? c.budget > 0
      ? savedAt(c.isOver ? 0 : c.remaining, c.cadence === 'weekly' ? 'on Sunday' : 'at month end')
      : null
    : i.todayBudget > 0
      ? savedAt(i.todayRemaining, 'tonight')
      : null;

  const own = c ? budgetPillOf(c.cadence) : i.budgetPill ?? 'Daily';

  // A pill that is not the budget's own: what was spent, then the guide (shorter time) or the average (longer time).
  if (isSpentPill(i.filter, own)) {
    const shorter = !!c && PILL_DAYS[i.filter] < PILL_DAYS[own];
    const period = c?.cadence === 'weekly' ? 'this week' : 'this month';
    let columns: [HeroCardColumn, HeroCardColumn];
    if (c && shorter) {
      const pace = i.filter === 'Daily'
        ? { label: 'Daily guide', amount: c.suggestedDailyPace }
        : { label: 'Weekly guide', amount: c.suggestedWeeklyPace ?? Math.round((c.remaining / c.remainingDays) * 7) };
      columns = c.isOver
        ? [{ label: `Over ${period}`, amount: c.overBy }, { label: c.cadence === 'weekly' ? 'Weekly budget' : 'Monthly budget', amount: c.budget }]
        : [pace, { label: `Left ${period}`, amount: c.remaining }];
    } else {
      columns = [
        { label: 'Daily average', amount: round2(i.periodSpent / Math.max(1, i.daysSoFar ?? 1)) },
        { label: 'Income added', amount: i.periodIncome },
      ];
    }
    return { title: `Spent ${when}`, caption: gullakCaption, columns, strip };
  }

  if (c && i.filter !== 'All') {
    const period = c.cadence === 'weekly' ? 'this week' : 'this month';
    const extra = round2(i.periodIncome + i.remainingDeposits);
    return {
      title: c.isOver ? `Over budget ${period}` : `Left ${period}`,
      // The big number is the budget alone, so income that is still there is told beside it.
      caption: gullakCaption ?? (i.remainingIncome > 0 ? { text: `+ ${formatCurrency(i.remainingIncome)} income left`, fromGullak: false } : null),
      columns: [
        { label: 'Spent', amount: c.spent },
        { label: budgetLabel(extra, i.periodIncome), amount: round2(c.budget + extra) },
      ],
      strip,
    };
  }

  const hasMoney = i.totalAvailable > 0 || i.isOver;
  // More spent than the period had (or than today's budget), yet income is left: say why the budget is gone.
  const usedUp =
    !i.isOver && i.budgetPool > 0 && (i.periodSpent > i.totalAvailable || (i.filter === 'Daily' && i.periodSpent >= i.budgetPool));

  return {
    title: !hasMoney ? `Spent ${when}` : i.isOver ? `Over budget ${when}` : `Left ${when}`,
    caption: gullakCaption ?? (usedUp ? { text: 'Budget used up', fromGullak: false } : null),
    columns: [
      { label: 'Spent', amount: i.periodSpent },
      {
        label: i.filter === 'All' ? 'Money in' : budgetLabel(round2(i.totalAvailable - i.budgetPool), i.periodIncome),
        amount: i.totalAvailable,
      },
    ],
    strip,
  };
}
