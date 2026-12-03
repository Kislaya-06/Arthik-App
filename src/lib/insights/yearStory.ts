/**
 * "Your <year> in Arthik": the slides of the year story (Yearly tab). Pure: it only arranges numbers the other
 * Insights helpers already compute. A slide with nothing to say is left out.
 */
import { DateKey, monthBoundsOfDateKey, toDateKey } from '../../money/dateKeys';
import { buildLedgerEntries, spendingTotalsByDateKey } from '../../money/ledger';
import { round2 } from '../formatters';
import { classifyTransaction } from '../transactionUtils';
import { HabitRow, computeNoSpendDays, computeTopPlaces } from './habits';
import type { BestWorstMonth } from './moneyFlows';
import { buildSpendCalendar, SpendCalendar } from './spendCalendar';

export const YEAR_STORY_MIN_DAYS = 30;

export type YearStorySlide =
  /** byMonth: January to December. */
  | { kind: 'totals'; spent: number; inflow: number; entries: number; byMonth: number[] }
  /** top: up to 5 categories, biggest first (the first one is this slide's category). */
  | { kind: 'topCategory'; categoryId: string; amount: number; share: number; top: { categoryId: string; amount: number }[] }
  | { kind: 'topPlace'; name: string; total: number; count: number }
  /** freeDays[month][day]: true on the counted no-spend days. */
  | { kind: 'noSpend'; count: number; longest: number; freeDays: boolean[][] }
  | { kind: 'bestMonth'; monthKey: DateKey; moneyLeft: number; calendar: SpendCalendar }
  | { kind: 'gullak'; added: number }
  | { kind: 'closing'; year: number };

export interface YearStoryInput {
  year: number;
  rows: readonly HabitRow[];
  todayKey: DateKey;
  userCreatedKey?: DateKey | null;
  /** The year's inflow as the Yearly tab shows it (INS-006). */
  inflow: number;
  bestWorst: BestWorstMonth | null;
  /** Money added to Gullak in the year; null in Pure Mode (GUL-002). */
  gullakAdded: number | null;
}

/** null when the year has fewer than 30 days with an entry. */
export function buildYearStory(input: YearStoryInput): YearStorySlide[] | null {
  const { year, rows, todayKey } = input;
  const range = { start: `${year}-01-01`, end: `${year}-12-31` };
  const yearRows = rows.filter((r) => toDateKey(r.expense_date).startsWith(`${year}-`));
  if (new Set(yearRows.map((r) => toDateKey(r.expense_date))).size < YEAR_STORY_MIN_DAYS) return null;

  const slides: YearStorySlide[] = [];
  const spendingRows = yearRows.filter((r) => classifyTransaction(r) === 'spending' && (Number(r.amount) || 0) > 0);
  const spent = round2(spendingRows.reduce((s, r) => s + Number(r.amount), 0));
  const byMonth: number[] = Array(12).fill(0);
  for (const r of spendingRows) byMonth[Number(toDateKey(r.expense_date).slice(5, 7)) - 1] += Number(r.amount);
  slides.push({ kind: 'totals', spent, inflow: round2(input.inflow), entries: yearRows.length, byMonth: byMonth.map(round2) });

  const byCategory = new Map<string, number>();
  for (const r of spendingRows) if (r.category_id) byCategory.set(r.category_id, (byCategory.get(r.category_id) || 0) + Number(r.amount));
  const top = [...byCategory]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([categoryId, amount]) => ({ categoryId, amount: round2(amount) }));
  if (top[0] && spent > 0) slides.push({ kind: 'topCategory', ...top[0], share: top[0].amount / spent, top });

  const place = computeTopPlaces(yearRows, range, 1)[0];
  if (place) slides.push({ kind: 'topPlace', ...place });

  const spentByDate = spendingTotalsByDateKey(buildLedgerEntries(yearRows));
  const monthCalendar = (start: DateKey) =>
    buildSpendCalendar(spentByDate, start, monthBoundsOfDateKey(start).lastDateKey, todayKey, input.userCreatedKey);

  const noSpend = computeNoSpendDays(spentByDate, range, todayKey, input.userCreatedKey);
  if (noSpend && noSpend.count > 0) {
    const freeDays = byMonth.map((_, m) =>
      monthCalendar(`${year}-${String(m + 1).padStart(2, '0')}-01`).days.map((d) => d.level === 'noSpend'));
    slides.push({ kind: 'noSpend', count: noSpend.count, longest: noSpend.longest?.length ?? 0, freeDays });
  }

  if (input.bestWorst) {
    const { monthKey, moneyLeft } = input.bestWorst.best;
    slides.push({ kind: 'bestMonth', monthKey, moneyLeft, calendar: monthCalendar(monthKey) });
  }

  if (input.gullakAdded !== null && input.gullakAdded > 0) slides.push({ kind: 'gullak', added: round2(input.gullakAdded) });

  slides.push({ kind: 'closing', year });
  return slides;
}
