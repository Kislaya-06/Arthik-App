/**
 * Words and side numbers of the Home card in Budget Mode (Pure Mode has its own title and Inflow / Outflow columns).
 * Every number shows once (only the Gullak row may repeat what is left): the title names the big amount, two columns say
 * what it is made of, and the caption has the news of the pill (Gullak paid, budget used up, days left). The Gullak row is
 * about now, so it is the same on every pill and the card never changes height. Display only: it picks from numbers
 * `heroMoney` already worked out.
 */
import { formatCurrency, round2 } from './formatters';
import type { PeriodSummaryInfo } from './budgetPeriods';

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

const budgetLabel = (extra: number, income: number, isAll = false): string => {
  if (extra <= 0) return 'Budget';
  if (round2(extra - income) === 0) return 'Budget + income';
  // Only All counts new money put into Gullak. Elsewhere the rest is older money that paid Pure Mode days.
  return isAll ? 'Budget + money added' : 'Budget + other money';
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

  if (c) {
    const isWeekly = c.cadence === 'weekly';
    const period = isWeekly ? 'this week' : 'this month';
    const budgetName = isWeekly ? 'Weekly budget' : 'Monthly budget';

    if (i.filter === 'Daily') {
      return {
        title: 'Spent today',
        caption: gullakCaption,
        columns: c.isOver
          ? [{ label: `Over ${period}`, amount: c.overBy }, { label: budgetName, amount: c.budget }]
          : [{ label: 'Daily target', amount: c.suggestedDailyPace }, { label: `Left ${period}`, amount: c.remaining }],
        strip,
      };
    }
    if (i.filter === (isWeekly ? 'Weekly' : 'Monthly')) {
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
    if (i.filter !== 'All') {
      const days = `${c.remainingDays} ${c.remainingDays === 1 ? 'day' : 'days'} left`;
      return {
        title: isWeekly ? 'Monthly estimate' : 'Weekly target',
        caption: gullakCaption ?? {
          text: isWeekly ? `${days} this week` : `${days}, about ${formatCurrency(c.suggestedDailyPace)}/day`,
          fromGullak: false,
        },
        columns: [
          { label: `Spent ${when}`, amount: i.periodSpent },
          { label: budgetName, amount: c.budget },
        ],
        strip,
      };
    }
  }

  const hasMoney = i.totalAvailable > 0 || i.isOver;
  // More spent than the period had (or than today's budget), yet income is left: say why the budget is gone.
  const usedUp =
    !i.isOver && i.budgetPool > 0 && (i.periodSpent > i.totalAvailable || (i.filter === 'Daily' && i.periodSpent >= i.budgetPool));

  // A daily budget reaches only up to today here; Insights counts the full week / month, so the title says which one.
  const soFar = i.filter === 'Weekly' || i.filter === 'Monthly' ? 'so far ' : '';

  return {
    title: !hasMoney ? `Spent ${when}` : i.isOver ? `Over budget ${when}` : `Left ${soFar}${when}`,
    caption: gullakCaption ?? (usedUp ? { text: 'Budget used up', fromGullak: false } : null),
    columns: [
      { label: 'Spent', amount: i.periodSpent },
      { label: budgetLabel(round2(i.totalAvailable - i.budgetPool), i.periodIncome, i.filter === 'All'), amount: i.totalAvailable },
    ],
    strip,
  };
}
