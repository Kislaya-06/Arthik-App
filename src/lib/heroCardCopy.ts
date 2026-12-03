/**
 * Words and side numbers of the Home card in Budget Mode (Pure Mode has its own title and Inflow / Outflow columns).
 * Every number shows once: the title names the big amount, two columns say what it is made of, and the caption and
 * strip appear only with news (Gullak paid, budget used up, what is saved tonight). Display only: it picks from
 * numbers `heroMoney` already worked out.
 */
import { formatCurrency, round2 } from './formatters';
import type { PeriodSummaryInfo } from './budgetPeriods';

export interface HeroCardCopyInput {
  filter: string;
  /** The big number on the card. */
  primaryAmount: number;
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
  todayBudget: number;
  todayRemaining: number;
  /** Set only for a weekly / monthly budget. */
  cadence: PeriodSummaryInfo | null;
}

export interface HeroCardColumn {
  label: string;
  amount: number;
}

export interface HeroCardCopy {
  title: string;
  caption: { text: string; fromGullak: boolean } | null;
  columns: [HeroCardColumn, HeroCardColumn];
  /** The Gullak row at the bottom; null hides it. */
  strip: string | null;
}

const PERIOD: Record<string, string> = { Daily: 'today', Weekly: 'this week', Monthly: 'this month', All: 'in total' };

const budgetLabel = (extra: number, income: number): string => {
  if (extra <= 0) return 'Budget';
  return round2(extra - income) === 0 ? 'Budget + income' : 'Budget + money added';
};

export function heroCardCopy(i: HeroCardCopyInput): HeroCardCopy {
  const when = PERIOD[i.filter] ?? 'in total';
  const c = i.cadence;
  const taken = i.gullakDrawn > 0 ? `${formatCurrency(i.gullakDrawn)} taken from Gullak` : null;
  const gullakCaption = taken ? { text: taken, fromGullak: true } : null;

  // What happens to the unspent budget. The amount is named only when the card does not show it yet.
  const savedAt = (left: number, whenSaved: string, shown = i.primaryAmount): string => {
    if (left <= 0) return `Nothing goes to Gullak ${whenSaved}`;
    return left === shown
      ? `Unspent budget goes to Gullak ${whenSaved}`
      : `${formatCurrency(left)} goes to Gullak ${whenSaved}`;
  };

  if (c) {
    const isWeekly = c.cadence === 'weekly';
    const period = isWeekly ? 'this week' : 'this month';
    const budgetName = isWeekly ? 'Weekly budget' : 'Monthly budget';
    const saved = savedAt(c.isOver ? 0 : c.remaining, isWeekly ? 'on Sunday' : 'at month end', c.remaining);

    if (i.filter === 'Daily') {
      return {
        title: 'Spent today',
        caption: gullakCaption,
        columns: c.isOver
          ? [{ label: `Over ${period}`, amount: c.overBy }, { label: budgetName, amount: c.budget }]
          : [{ label: 'Daily target', amount: c.suggestedDailyPace }, { label: `Left ${period}`, amount: c.remaining }],
        strip: saved,
      };
    }
    if (i.filter === (isWeekly ? 'Weekly' : 'Monthly')) {
      const extra = round2(i.periodIncome + i.remainingDeposits);
      return {
        title: c.isOver ? `Over budget ${period}` : `Left ${period}`,
        // The big number is the budget alone, so income that is still there is told beside it.
        caption: i.remainingIncome > 0 ? { text: `+ ${formatCurrency(i.remainingIncome)} income left`, fromGullak: false } : null,
        columns: [
          { label: 'Spent', amount: c.spent },
          { label: budgetLabel(extra, i.periodIncome), amount: round2(c.budget + extra) },
        ],
        strip: taken ?? saved,
      };
    }
    if (i.filter !== 'All') {
      const days = `${c.remainingDays} ${c.remainingDays === 1 ? 'day' : 'days'} left`;
      return {
        title: isWeekly ? 'Monthly estimate' : 'Weekly target',
        caption: gullakCaption,
        columns: [
          { label: `Spent ${when}`, amount: i.periodSpent },
          { label: budgetName, amount: c.budget },
        ],
        strip: isWeekly ? `${days} this week` : `${days}, about ${formatCurrency(c.suggestedDailyPace)}/day`,
      };
    }
  }

  const hasMoney = i.totalAvailable > 0 || i.isOver;
  // More spent than the period had (or than today's budget), yet income is left: say why the budget is gone.
  const usedUp =
    !i.isOver && i.budgetPool > 0 && (i.periodSpent > i.totalAvailable || (i.filter === 'Daily' && i.periodSpent >= i.budgetPool));
  // Daily budget: only the Daily pill has the row. Weekly / monthly budget: the All pill keeps it too.
  const strip = c
    ? c.budget > 0
      ? savedAt(c.isOver ? 0 : c.remaining, c.cadence === 'weekly' ? 'on Sunday' : 'at month end')
      : null
    : i.filter === 'Daily' && i.todayBudget > 0
      ? taken ?? savedAt(i.todayRemaining, 'tonight')
      : null;

  // A daily budget reaches only up to today here; Insights counts the full week / month, so the title says which one.
  const soFar = i.filter === 'Weekly' || i.filter === 'Monthly' ? 'so far ' : '';

  return {
    title: !hasMoney ? `Spent ${when}` : i.isOver ? `Over budget ${when}` : `Left ${soFar}${when}`,
    caption: taken && strip !== taken ? gullakCaption : usedUp ? { text: 'Budget used up', fromGullak: false } : null,
    columns: [
      { label: 'Spent', amount: i.periodSpent },
      { label: budgetLabel(round2(i.totalAvailable - i.budgetPool), i.periodIncome), amount: i.totalAvailable },
    ],
    strip,
  };
}
