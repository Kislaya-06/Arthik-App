import { format } from 'date-fns/format';
import { isToday } from 'date-fns/isToday';
import { isYesterday } from 'date-fns/isYesterday';
import { parseISO } from 'date-fns/parseISO';
import type { HistoryRow } from '../../lib/historyRows';

/** 'yyyy-MM' as "December 2026". */
export const monthTitle = (key: string): string => format(parseISO(`${key}-01`), 'MMMM yyyy');

/** The header button has little room: "Dec" in this year, "Dec '25" before it. */
export const monthShortTitle = (key: string): string =>
  format(parseISO(`${key}-01`), key.slice(0, 4) === format(new Date(), 'yyyy') ? 'MMM' : "MMM ''yy");

export const historyKeyExtractor = (row: HistoryRow): string => row.key;

/** Header rows and the two item kinds are recycled separately (they look different). */
export const historyItemType = (row: HistoryRow): string => row.type;

export const dateHeaderCache = new Map<string, { day: string; title: string }>();

export function getDateHeaderTitle(dateStr: string, todayKey: string): string {
  const cached = dateHeaderCache.get(dateStr);
  if (cached && cached.day === todayKey) return cached.title;
  const dateObj = parseISO(dateStr);
  const dayName = format(dateObj, 'EEEE');
  const dateFormatted = format(dateObj, 'd MMM');
  let title = `${dayName}, ${dateFormatted}`;
  if (isToday(dateObj)) {
    title = `Today, ${dateFormatted}`;
  } else if (isYesterday(dateObj)) {
    title = `Yesterday, ${dateFormatted}`;
  }
  dateHeaderCache.set(dateStr, { day: todayKey, title });
  return title;
}
