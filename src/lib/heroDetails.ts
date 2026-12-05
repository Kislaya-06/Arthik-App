/**
 * heroDetails.ts — what the Home card's tap-to-open details sheet shows.
 *
 * The card stays calm (its words: heroCardCopy.ts). The sheet holds the full story of the same period, using the
 * SAME numbers the card already shows (no second calculation of budget, income or Gullak draw), so the two can
 * never disagree. Pure functions only.
 */
import { periodSavedDateKey } from '../money/gullakSaved';
import { round2 } from './formatters';
import { isRecoveryClass } from './transactionUtils';

// ─────────────────────────────────────────────────────────────────────────────
// Numbers for the sheet
// ─────────────────────────────────────────────────────────────────────────────

/** Money that came back (friend paid back / refund) in the rows of a period. Never income (SPL-003). */
export const moneyBackInRows = (rows: ReadonlyArray<{ amount: number | string; transaction_class?: string | null; gross_amount?: number | null }>): number => {
  let sum = 0;
  for (const r of rows) if (isRecoveryClass(r)) sum += Number(r.gross_amount ?? r.amount) || 0;
  return round2(sum);
};

/** Budget the app saved to Gullak by itself in a period: finalized saved days plus finished weekly / monthly periods. */
export function autoSavedInScope(
  records: Record<string, { date: string; saved?: number; isFinalized?: boolean; status?: string }>,
  periods: Record<string, { activeEnd: string; amountSaved?: number }>,
  inScope: (date: string) => boolean
): number {
  let sum = 0;
  for (const r of Object.values(records)) {
    if (r.isFinalized && r.status === 'saved' && inScope(r.date)) sum += Number(r.saved) || 0;
  }
  for (const p of Object.values(periods)) {
    if (inScope(periodSavedDateKey(p))) sum += Number(p.amountSaved) || 0;
  }
  return round2(sum);
}

export interface HeroDetailsInput {
  isBudgetMode: boolean;
  /** Budget given so far in this period. */
  budgetGiven: number;
  /** Everything spent in the period (counted amounts). */
  spent: number;
  /** New money that came in from outside (money back is NOT in here). */
  incomeReceived: number;
  incomeLeft: number;
  moneyBack: number;
  /** Money that went into Gullak: saved budget + what the user put in. */
  gullakAdded: number;
  /** Money taken out of Gullak to pay for overspending. */
  gullakDrawn: number;
  /** Gullak total right now. Only passed for the All view. */
  gullakNow: number | null;
  /** Active period/today remaining budget, preserving today's unspent allowance in All view. */
  activeBudgetLeft?: number;
  /** Real unspent inflow balance remaining (so All-time sheet agrees with All-time card). */
  unspentInflowLeft?: number;
  /** Pre-period balance / Pure-mode Gullak draws used inside this period. */
  otherMoneyUsed?: number;
  /** Income of this period moved to Gullak via manual "from income" deposits. */
  incomeMovedToGullak?: number;
  /** Active Weekly / Monthly budget context when viewing a shorter Spent pill with no standalone budget. */
  runningBudget?: { title: string; budget: number; spent: number; remaining: number };
}

export interface DetailRow {
  id: string;
  label: string;
  amount: number;
  /** 'bad' = money going out of savings / over budget, 'good' = money kept or coming in. */
  tone?: 'good' | 'bad' | 'neutral';
}

export interface DetailSection {
  id: 'budget' | 'money_in' | 'gullak';
  title: string;
  rows: DetailRow[];
}

export interface HeroDetails {
  sections: DetailSection[];
  totalSpent: number;
}

/** The sections of the sheet. Pure Mode has no budget and no Gullak (GUL-002). */
export function buildHeroDetails(i: HeroDetailsInput): HeroDetails {
  const sections: DetailSection[] = [];

  if (i.isBudgetMode && i.budgetGiven > 0) {
    const rawLeft = round2(Math.max(0, i.budgetGiven - i.spent));
    // Lifecycle preservation: active period/today's unspent budget is real cash allocated for today
    // and must never be wiped out by past historical finalized spending in the All-time sheet.
    const budgetLeft = i.activeBudgetLeft !== undefined
      ? Math.max(rawLeft, round2(i.activeBudgetLeft))
      : rawLeft;
    const used = round2(Math.min(i.budgetGiven - budgetLeft, i.spent));
    sections.push({
      id: 'budget',
      title: 'Budget',
      rows: [
        { id: 'given', label: 'Total budget', amount: round2(i.budgetGiven), tone: 'neutral' },
        { id: 'used', label: 'Spent from budget', amount: round2(used), tone: 'bad' },
        { id: 'left', label: 'Remaining budget', amount: round2(budgetLeft), tone: 'good' },
      ],
    });
  } else if (i.isBudgetMode && i.runningBudget && i.runningBudget.budget > 0) {
    sections.push({
      id: 'budget',
      title: i.runningBudget.title,
      rows: [
        { id: 'given', label: 'Total budget', amount: round2(i.runningBudget.budget), tone: 'neutral' },
        { id: 'used', label: 'Spent so far', amount: round2(i.runningBudget.spent), tone: 'bad' },
        { id: 'left', label: 'Remaining', amount: round2(i.runningBudget.remaining), tone: 'good' },
      ],
    });
  }

  const movedToGullak = round2(Math.max(0, i.incomeMovedToGullak || 0));
  const grossIncomeReceived = round2(i.incomeReceived + movedToGullak);
  const rawIncomeLeft = i.unspentInflowLeft !== undefined
    ? round2(i.unspentInflowLeft)
    : round2(i.incomeLeft);
  // Real money invariant: Money unspent cannot exceed liquid income received
  const effectiveIncomeLeft = Math.min(round2(i.incomeReceived), Math.max(0, rawIncomeLeft));

  // Same shape as Budget: white (came in) -> red (spent) -> green (left).
  // Money back is intentionally not shown here (it is never income and is already inside Total spent).
  const moneyIn: DetailRow[] = [{ id: 'received', label: 'Income received', amount: grossIncomeReceived, tone: 'neutral' }];
  if (i.isBudgetMode) {
    if (movedToGullak > 0) {
      moneyIn.push({ id: 'moved', label: 'Moved to Gullak', amount: movedToGullak, tone: 'neutral' });
    }
    const spentFromIncome = round2(Math.max(0, i.incomeReceived - effectiveIncomeLeft));
    moneyIn.push({ id: 'spent', label: 'Spent from income', amount: spentFromIncome, tone: 'bad' });
    moneyIn.push({ id: 'left', label: 'Unspent income', amount: round2(effectiveIncomeLeft), tone: 'good' });
    const earlierBalance = round2(Math.max(0, i.otherMoneyUsed || 0));
    if (earlierBalance > 0) {
      moneyIn.push({ id: 'earlier', label: 'From earlier balance', amount: earlierBalance, tone: 'neutral' });
    }
  }
  sections.push({ id: 'money_in', title: 'Money in', rows: moneyIn });

  if (i.isBudgetMode) {
    // On All time (`gullakNow !== null`), withdrawn cannot exceed total added. On shorter periods, draws can come from earlier Gullak.
    const effectiveGullakDrawn = i.gullakNow !== null
      ? Math.min(round2(i.gullakDrawn), round2(i.gullakAdded))
      : round2(i.gullakDrawn);
    const gullak: DetailRow[] = [
      { id: 'added', label: 'Saved to Gullak', amount: round2(i.gullakAdded), tone: 'neutral' },
      { id: 'drawn', label: 'Withdrawn from Gullak', amount: round2(effectiveGullakDrawn), tone: 'bad' },
    ];
    if (i.gullakNow !== null) gullak.push({ id: 'now', label: 'Gullak balance', amount: round2(i.gullakNow), tone: 'good' });
    sections.push({ id: 'gullak', title: 'Gullak', rows: gullak });
  }

  // A ₹0 row says nothing: hide it, and a section with no row left.
  const shown = sections.map((s) => ({ ...s, rows: s.rows.filter((r) => r.amount !== 0) })).filter((s) => s.rows.length > 0);
  return { sections: shown, totalSpent: round2(i.spent) };
}

/** Title of the sheet, e.g. "This week" / "All time". */
export const heroDetailsTitle = (filter: 'All' | 'Daily' | 'Weekly' | 'Monthly', isToday: boolean): string => {
  if (filter === 'All') return 'All time';
  if (filter === 'Daily') return isToday ? 'Today' : 'Selected day';
  return filter === 'Weekly' ? 'This week' : 'This month';
};

/**
 * Date line under the filter pills. A week or month that is still running says how far the numbers go
 * ("till today" / "till 18 Oct"), so nobody reads them as a full-period figure. Past periods are shown whole.
 */
export function withTillToday(
  label: string,
  filter: 'All' | 'Daily' | 'Weekly' | 'Monthly',
  periodContainsToday: boolean,
  todayLabel: string
): string {
  if (!periodContainsToday) return label;
  if (filter === 'Weekly') return `${label}, till today`;
  if (filter === 'Monthly') return `${label}, till ${todayLabel}`;
  return label;
}
