import { describe, it, expect } from 'vitest';
import { stackCopy, groupNotificationsByDate, stackRepeatedNotifications, notificationTimeLabel, datedCopy, isAlertType } from '../src/lib/notificationGroups';

// Friday 20 Nov 2026, 10:00 local (week Mon 16 – Sun 22)
const NOW = new Date(2026, 10, 20, 10, 0, 0);
const n = (id: string, y: number, m: number, d: number, h = 9) => ({
  id,
  createdAt: new Date(y, m, d, h, 0, 0).toISOString(),
});

describe('groupNotificationsByDate (Notifications screen sections)', () => {
  it('today, yesterday, this week, this month, then month names; newest-first order kept', () => {
    const list = [
      n('a', 2026, 10, 20, 8),
      n('b', 2026, 10, 19),
      n('c', 2026, 10, 17),
      n('d', 2026, 10, 16, 0),
      n('e', 2026, 10, 15),
      n('f', 2026, 10, 2),
      n('g', 2026, 9, 27),
      n('h', 2026, 9, 1),
      n('i', 2025, 11, 31),
    ];
    const groups = groupNotificationsByDate(list, NOW);
    expect(groups.map((g) => [g.label, g.items.map((i) => i.id)])).toEqual([
      ['Today', ['a']],
      ['Yesterday', ['b']],
      ['This week', ['c', 'd']],
      ['This month', ['e', 'f']],
      ['October', ['g', 'h']],
      ['December 2025', ['i']],
    ]);
  });

  it('on a Monday "this week" has nothing older than yesterday, so last week falls into this month', () => {
    const monday = new Date(2026, 10, 16, 10, 0, 0);
    const groups = groupNotificationsByDate([n('y', 2026, 10, 15), n('x', 2026, 10, 14)], monday);
    expect(groups.map((g) => g.label)).toEqual(['Yesterday', 'This month']);
    expect(groups.find((g) => g.items.some((i) => i.id === 'y'))!.label).toBe('Yesterday');
    expect(groups.find((g) => g.items.some((i) => i.id === 'x'))!.label).toBe('This month');
  });

  it('a bad date never crashes the screen (goes to the oldest group)', () => {
    const groups = groupNotificationsByDate([n('a', 2026, 10, 20), { id: 'bad', createdAt: 'not a date' }], NOW);
    expect(groups.map((g) => g.label)).toEqual(['Today', 'Earlier']);
  });

  it('empty list → no groups', () => {
    expect(groupNotificationsByDate([], NOW)).toEqual([]);
  });
});

describe('stackRepeatedNotifications: routine Gullak savings fold into one row', () => {
  const r = (id: string, type = 'savings_rollover') => ({ id, type });

  it('folds 3 or more Gullak savings in a row into one stack, in order', () => {
    const out = stackRepeatedNotifications([r('a'), r('b'), r('c'), r('d')]);
    expect(out).toEqual([{ kind: 'stack', key: 'stack-a', items: [r('a'), r('b'), r('c'), r('d')] }]);
  });

  it('leaves one or two in a section as they are', () => {
    const out = stackRepeatedNotifications([r('a'), r('x', 'budget_exceeded'), r('b')]);
    expect(out.map((e) => e.kind)).toEqual(['single', 'single', 'single']);
  });

  it('never folds alerts: an alert between savings keeps its own row and does not break the fold', () => {
    const out = stackRepeatedNotifications([r('a'), r('x', 'budget_exceeded'), r('b'), r('c'), r('y', 'weekly_recap')]);
    expect(out.map((e) => (e.kind === 'stack' ? `stack:${e.items.map((i) => i.id).join('')}` : e.item.id))).toEqual(['stack:abc', 'x', 'y']);
  });

  it('never folds budget alerts even when there are many', () => {
    const out = stackRepeatedNotifications([r('a', 'budget_exceeded'), r('b', 'budget_exceeded'), r('c', 'budget_exceeded')]);
    expect(out.every((e) => e.kind === 'single')).toBe(true);
  });
});

describe('notificationTimeLabel: the time under a date heading never repeats the heading', () => {
  // NOW = Friday 20 Nov 2026, 10:00 local
  const at = (y: number, m: number, d: number, h: number, min = 0) => new Date(y, m, d, h, min, 0).toISOString();

  it('very recent: "Just now", then minutes', () => {
    expect(notificationTimeLabel(at(2026, 10, 20, 9, 59, ), NOW)).toBe('1m ago');
    expect(notificationTimeLabel(new Date(NOW.getTime() - 20_000).toISOString(), NOW)).toBe('Just now');
  });

  it('earlier today and yesterday show the clock time (the heading already says the day)', () => {
    expect(notificationTimeLabel(at(2026, 10, 20, 7, 5), NOW)).toBe('7:05 AM');
    expect(notificationTimeLabel(at(2026, 10, 19, 16, 28), NOW)).toBe('4:28 PM');
  });

  it('earlier this week shows the weekday, older shows the date', () => {
    expect(notificationTimeLabel(at(2026, 10, 17, 9), NOW)).toBe('Tue');
    expect(notificationTimeLabel(at(2026, 9, 27, 9), NOW)).toBe('27 Oct');
  });
});

describe('datedCopy: an old message names its day', () => {
  const sent = new Date(2026, 10, 18, 9, 0, 0).toISOString();

  it('keeps today words on the day it was sent', () => {
    expect(datedCopy('80% of today\'s budget used', new Date(2026, 10, 20, 1).toISOString(), NOW)).toBe('80% of today\'s budget used');
  });

  it('writes the date on any later day', () => {
    expect(datedCopy('₹250 saved yesterday', sent, NOW)).toBe('₹250 saved on 17 Nov');
    expect(datedCopy("80% of today's budget used", sent, NOW)).toBe("80% of 18 Nov's budget used");
    expect(datedCopy("Today won't add to your Gullak.", sent, NOW)).toBe("18 Nov won't add to your Gullak.");
    expect(datedCopy('It starts from tomorrow. It moves tonight.', sent, NOW)).toBe('It starts from 19 Nov. It moves on 18 Nov.');
    expect(datedCopy('Saved yesterday', new Date(2025, 11, 31).toISOString(), NOW)).toBe('Saved on 30 Dec 2025');
  });

  it('only money alerts get the unread dot', () => {
    expect(['budget_warning', 'budget_exceeded', 'pure_deficit_balanced'].every(isAlertType)).toBe(true);
    expect(['savings_rollover', 'gullak_reward', 'weekly_recap', 'general'].some(isAlertType)).toBe(false);
  });
});

describe('stackCopy: the folded Gullak row says how much', () => {
  const at = (m: number, d: number, amount?: number) => ({ createdAt: new Date(2026, m, d, 9).toISOString(), data: { amount } });

  it('adds the amounts and names the days', () => {
    expect(stackCopy([at(10, 25, 250), at(10, 22, 100), at(10, 20, 400)])).toEqual({
      title: '₹750 added to your Gullak',
      detail: '3 savings, 20 to 25 Nov',
    });
    expect(stackCopy([at(11, 2, 1), at(10, 29, 1), at(10, 28, 1)]).detail).toBe('3 savings, 28 Nov to 2 Dec');
    expect(stackCopy([at(10, 25, 1), at(10, 25, 1), at(10, 25, 1)]).detail).toBe('3 savings, 25 Nov');
  });

  it('never shows a partial total when one amount is unknown', () => {
    expect(stackCopy([at(10, 25, 250), at(10, 22), at(10, 20, 400)])).toEqual({
      title: '3 savings added to your Gullak',
      detail: '20 to 25 Nov',
    });
  });
});
