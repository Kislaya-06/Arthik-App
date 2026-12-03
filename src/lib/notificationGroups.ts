import { WEEK_OPTIONS } from '../money/dateKeys';
import { formatCurrency } from './formatters';
import { format } from 'date-fns/format';
import { parseISO } from 'date-fns/parseISO';
import { addDays } from 'date-fns/addDays';
import { startOfWeek } from 'date-fns/startOfWeek';
import { differenceInCalendarDays } from 'date-fns/differenceInCalendarDays';

/**
 * Notifications screen sections: TODAY, YESTERDAY, THIS WEEK (Monday start), THIS MONTH, then month names
 * (year only when it is not this year). Newest-first order is kept; a bad date goes to EARLIER.
 */
export interface NotificationGroup<T> {
  key: string;
  label: string;
  items: T[];
}

function labelFor(createdAt: string, now: Date): { key: string; label: string } {
  const d = parseISO(createdAt);
  if (Number.isNaN(d.getTime())) return { key: 'earlier', label: 'Earlier' };
  const days = differenceInCalendarDays(now, d);
  if (days <= 0) return { key: 'today', label: 'Today' };
  if (days === 1) return { key: 'yesterday', label: 'Yesterday' };
  if (differenceInCalendarDays(d, startOfWeek(now, WEEK_OPTIONS)) >= 0) return { key: 'week', label: 'This week' };
  if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) return { key: 'month', label: 'This month' };
  const year = d.getFullYear() === now.getFullYear() ? '' : ` ${format(d, 'yyyy')}`;
  return { key: format(d, 'yyyy-MM'), label: `${format(d, 'MMMM')}${year}` };
}

export function groupNotificationsByDate<T extends { createdAt: string }>(items: T[], now: Date): NotificationGroup<T>[] {
  const groups: NotificationGroup<T>[] = [];
  const byKey = new Map<string, NotificationGroup<T>>();
  for (const item of items) {
    const { key, label } = labelFor(item.createdAt, now);
    let group = byKey.get(key);
    if (!group) {
      group = { key, label, items: [] };
      byKey.set(key, group);
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups;
}

/** Only these get the unread dot: something about the user's money needs a look. */
const ALERT_TYPES = new Set(['budget_warning', 'budget_exceeded', 'pure_deficit_balanced']);
export const isAlertType = (type: string): boolean => ALERT_TYPES.has(type);

/** Routine "₹X added to your Gullak" messages. Only these fold; alerts and recaps always stand alone. */
const STACKABLE_TYPES = new Set(['savings_rollover']);
/** Fewer than this in one section are shown one by one. */
const MIN_STACK = 3;

export type NotificationEntry<T> =
  | { kind: 'single'; item: T }
  | { kind: 'stack'; key: string; items: T[] };

/**
 * Inside one date section, 3 or more Gullak savings become ONE row (`stackCopy`), even with
 * alerts between them; it stands where the newest one was and opens to show each. Nothing is removed: every
 * notification stays in the bell, and every other type keeps its own row and order.
 */
export function stackRepeatedNotifications<T extends { id: string; type: string }>(items: T[]): NotificationEntry<T>[] {
  const routine = items.filter((item) => STACKABLE_TYPES.has(item.type));
  const fold = routine.length >= MIN_STACK;
  return items.flatMap((item): NotificationEntry<T>[] => {
    if (!fold || !STACKABLE_TYPES.has(item.type)) return [{ kind: 'single', item }];
    return item === routine[0] ? [{ kind: 'stack', key: `stack-${item.id}`, items: routine }] : [];
  });
}

/** The folded row: "₹750 added to your Gullak" with "3 savings, 20 to 25 Nov" below. `items` are newest first. */
export function stackCopy(items: { createdAt: string; data?: { amount?: number } }[]): { title: string; detail: string } {
  const amounts = items.map((i) => i.data?.amount);
  const count = `${items.length} savings`;
  const isTotalKnown = amounts.every((a): a is number => typeof a === 'number' && a > 0);
  const title = isTotalKnown
    ? `${formatCurrency(amounts.reduce((sum, a) => sum + a, 0))} added to your Gullak`
    : `${count} added to your Gullak`;
  const last = parseISO(items[0].createdAt);
  const first = parseISO(items[items.length - 1].createdAt);
  if (Number.isNaN(first.getTime()) || Number.isNaN(last.getTime())) return { title, detail: count };
  const to = format(last, 'd MMM');
  const from = format(first, first.getMonth() === last.getMonth() ? 'd' : 'd MMM');
  const range = format(first, 'd MMM') === to ? to : `${from} to ${to}`;
  return { title, detail: isTotalKnown ? `${count}, ${range}` : range };
}

const DAY_WORDS: Record<string, number> = { today: 0, tonight: 0, yesterday: -1, tomorrow: 1 };

/**
 * A message written as "today" or "yesterday" is wrong a day later, so on any later day the bell shows the date
 * instead. Display only: the saved text stays as it was sent.
 */
export function datedCopy(text: string, createdAt: string, now: Date): string {
  const sent = parseISO(createdAt);
  if (Number.isNaN(sent.getTime()) || differenceInCalendarDays(now, sent) <= 0) return text;
  return text.replace(/\b(from )?\b(today|tonight|yesterday|tomorrow)\b('s)?/gi, (_m, from, word: string, owns) => {
    const day = addDays(sent, DAY_WORDS[word.toLowerCase()]);
    const date = format(day, day.getFullYear() === now.getFullYear() ? 'd MMM' : 'd MMM yyyy');
    // "on 2 Dec" in the middle of a sentence; no "on" after "from", before "'s" or at the start of a sentence.
    const bare = from || owns || word[0] !== word[0].toLowerCase();
    return `${from || ''}${bare ? '' : 'on '}${date}${owns || ''}`;
  });
}

/**
 * Right-hand time of a notification row. The date heading above it already names the day, so the row never repeats
 * it ("1d ago" under YESTERDAY): under an hour → "Just now" / "12m ago"; today or yesterday → the clock time;
 * earlier this week → the weekday; older → "27 Oct". A bad date shows nothing.
 */
export function notificationTimeLabel(createdAt: string, now: Date): string {
  const d = parseISO(createdAt);
  if (Number.isNaN(d.getTime())) return '';
  const mins = Math.floor((now.getTime() - d.getTime()) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const days = differenceInCalendarDays(now, d);
  if (days <= 1) return format(d, 'h:mm a');
  if (differenceInCalendarDays(d, startOfWeek(now, WEEK_OPTIONS)) >= 0) return format(d, 'EEE');
  return format(d, 'd MMM');
}
