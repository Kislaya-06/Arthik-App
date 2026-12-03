/**
 * Monthly "Daily spending" calendar. It shows how much was spent on a day compared with the other days of
 * that month. It never says over / under budget: a weekly or monthly budget can be spent on any of its days.
 */
import { addDaysToDateKey, type DateKey } from '../../money/dateKeys';
import type { TotalsByDateKey } from '../../money/ledger';

/** outside = future, or before the user joined; noSpend = a finished day with nothing spent. */
export type DaySpendLevel = 'outside' | 'noSpend' | 'low' | 'mid' | 'high';

export interface CalendarDay {
  dateKey: DateKey;
  day: number;
  amount: number;
  level: DaySpendLevel;
  isToday: boolean;
}

export interface SpendCalendar {
  /** Empty cells before day 1 (the week starts on Monday). */
  leadingBlanks: number;
  days: CalendarDay[];
}

/**
 * Levels use the month's median spending day, so one rent payment does not make every other day look empty:
 * low = up to the median, mid = up to twice the median, high = more.
 */
export function buildSpendCalendar(
  spentByDate: TotalsByDateKey,
  monthStart: DateKey,
  monthEnd: DateKey,
  todayKey: DateKey,
  userCreatedKey?: DateKey | null
): SpendCalendar {
  const keys: DateKey[] = [];
  for (let d = monthStart; d <= monthEnd; d = addDaysToDateKey(d, 1)) keys.push(d);

  const amounts = keys.map((k) => spentByDate[k] || 0).filter((a) => a > 0).sort((a, b) => a - b);
  const half = Math.floor(amounts.length / 2);
  const median = amounts.length === 0 ? 0 : amounts.length % 2 ? amounts[half] : (amounts[half - 1] + amounts[half]) / 2;

  const days = keys.map((dateKey): CalendarDay => {
    const amount = Math.max(0, spentByDate[dateKey] || 0);
    const beforeJoining = Boolean(userCreatedKey && dateKey < userCreatedKey);
    const level: DaySpendLevel =
      amount > 0
        ? amount <= median ? 'low' : amount <= median * 2 ? 'mid' : 'high'
        : dateKey >= todayKey || beforeJoining ? 'outside' : 'noSpend';
    return { dateKey, day: Number(dateKey.slice(8)), amount, level, isToday: dateKey === todayKey };
  });

  const [y, m, d] = monthStart.split('-').map(Number);
  return { leadingBlanks: (new Date(y, m - 1, d).getDay() + 6) % 7, days };
}
