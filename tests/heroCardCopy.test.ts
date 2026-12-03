import { describe, it, expect } from 'vitest';
import { heroCardCopy, type HeroCardCopyInput } from '../src/lib/heroCardCopy';

describe('heroCardCopy: Budget Mode words, each number once', () => {
  const daily: HeroCardCopyInput = {
    filter: 'Daily', primaryAmount: 140, totalAvailable: 250, budgetPool: 250, periodSpent: 110, periodIncome: 0,
    remainingIncome: 0, remainingDeposits: 0, isOver: false, gullakDrawn: 0, todayBudget: 250, todayRemaining: 140, cadence: null,
  };
  const weekly: NonNullable<HeroCardCopyInput['cadence']> = {
    cadence: 'weekly', periodStart: '2026-10-05', periodEnd: '2026-10-11', activeStart: '2026-10-05', activeEnd: '2026-10-11',
    budget: 2500, spent: 1000, remaining: 1500, isOver: false, overBy: 0, rolloverLabelDate: '2026-10-11', remainingDays: 4, suggestedDailyPace: 375,
  };
  const weeklyOver = { ...weekly, spent: 2900, remaining: 0, isOver: true, overBy: 400, suggestedDailyPace: 0 };

  it('a normal day: no caption, plain columns', () => {
    expect(heroCardCopy(daily)).toEqual({
      title: 'Left today',
      caption: null,
      columns: [{ label: 'Spent', amount: 110 }, { label: 'Budget', amount: 250 }],
      strip: 'Unspent budget goes to Gullak tonight',
    });
  });

  it('with income the second column says so, and the strip names the budget part that is saved', () => {
    const r = heroCardCopy({ ...daily, primaryAmount: 1640, totalAvailable: 1750, periodIncome: 1500, remainingIncome: 1500 });
    expect(r.columns[1]).toEqual({ label: 'Budget + income', amount: 1750 });
    expect(r.strip).toBe('₹140 goes to Gullak tonight');
    expect(heroCardCopy({ ...daily, filter: 'All', totalAvailable: 2750, periodIncome: 1500 }).columns[1].label).toBe('Budget + money added');
  });

  it('over budget: Gullak is named once, in the strip on Daily and in the caption on pills without a strip', () => {
    const over = { ...daily, primaryAmount: 210, periodSpent: 460, isOver: true, todayRemaining: 0 };
    expect(heroCardCopy(over)).toMatchObject({ title: 'Over budget today', caption: null, strip: 'Nothing goes to Gullak tonight' });
    expect(heroCardCopy({ ...over, gullakDrawn: 210 })).toMatchObject({ caption: null, strip: '₹210 taken from Gullak' });
    expect(heroCardCopy({ ...over, filter: 'Monthly', gullakDrawn: 210 })).toMatchObject({
      title: 'Over budget this month', caption: { text: '₹210 taken from Gullak', fromGullak: true }, strip: null,
    });
  });

  it('nothing spent: the card keeps both columns, like every other day', () => {
    const r = heroCardCopy({ ...daily, primaryAmount: 250, periodSpent: 0, totalAvailable: 250, budgetPool: 250, todayRemaining: 250 });
    expect(r.columns).toEqual([{ label: 'Spent', amount: 0 }, { label: 'Budget', amount: 250 }]);
    // A weekly pill of a daily budget has no Gullak row.
    expect(heroCardCopy({ ...daily, filter: 'Weekly', primaryAmount: 1000, totalAvailable: 1000, budgetPool: 1000, periodSpent: 0 }).strip).toBeNull();
  });

  it('budget gone but income left: says why', () => {
    const r = heroCardCopy({ ...daily, primaryAmount: 1290, periodSpent: 460, totalAvailable: 1750, periodIncome: 1500, remainingIncome: 1290, todayRemaining: 0 });
    expect(r).toMatchObject({ title: 'Left today', caption: { text: 'Budget used up' }, strip: 'Nothing goes to Gullak tonight' });
  });

  it('no money in the period: the big number is the spending', () => {
    const r = heroCardCopy({ ...daily, primaryAmount: 80, totalAvailable: 0, budgetPool: 0, periodSpent: 80, todayBudget: 0, todayRemaining: 0 });
    expect(r).toMatchObject({ title: 'Spent today', caption: null, strip: null });
  });

  it('a daily budget on Weekly / Monthly reaches only up to today, and the title says so', () => {
    expect(heroCardCopy({ ...daily, filter: 'Weekly' }).title).toBe('Left so far this week');
    expect(heroCardCopy({ ...daily, filter: 'Monthly' }).title).toBe('Left so far this month');
    expect(heroCardCopy(daily).title).toBe('Left today');
  });

  it('weekly budget on its own pill', () => {
    const own = { ...daily, filter: 'Weekly', primaryAmount: 1500, cadence: weekly };
    expect(heroCardCopy(own)).toEqual({
      title: 'Left this week',
      caption: null,
      columns: [{ label: 'Spent', amount: 1000 }, { label: 'Budget', amount: 2500 }],
      strip: 'Unspent budget goes to Gullak on Sunday',
    });
    // The big number is the budget alone: 1500 + 1000 income left = 3500 - 1000 spent still adds up on the card.
    const withIncome = heroCardCopy({ ...own, periodIncome: 1000, remainingIncome: 1000 });
    expect(withIncome.caption?.text).toBe('+ ₹1,000 income left');
    expect(withIncome.columns[1]).toEqual({ label: 'Budget + income', amount: 3500 });
    expect(heroCardCopy({ ...own, isOver: true, primaryAmount: 400, cadence: weeklyOver })).toMatchObject({
      title: 'Over budget this week', strip: 'Nothing goes to Gullak on Sunday',
    });
  });

  it('weekly budget on the Daily pill: target, what is left, and the strip without a repeated amount', () => {
    expect(heroCardCopy({ ...daily, primaryAmount: 110, cadence: weekly })).toEqual({
      title: 'Spent today',
      caption: null,
      columns: [{ label: 'Daily target', amount: 375 }, { label: 'Left this week', amount: 1500 }],
      strip: 'Unspent budget goes to Gullak on Sunday',
    });
    expect(heroCardCopy({ ...daily, primaryAmount: 110, isOver: true, cadence: weeklyOver }).columns).toEqual([
      { label: 'Over this week', amount: 400 }, { label: 'Weekly budget', amount: 2500 },
    ]);
  });

  it('weekly / monthly budget on the pills of another length', () => {
    const monthly = { ...weekly, cadence: 'monthly' as const };
    expect(heroCardCopy({ ...daily, filter: 'Monthly', cadence: weekly })).toMatchObject({ title: 'Monthly estimate', strip: '4 days left this week' });
    expect(heroCardCopy({ ...daily, filter: 'Weekly', cadence: monthly })).toMatchObject({ title: 'Weekly target', strip: '4 days left, about ₹375/day' });
    expect(heroCardCopy({ ...daily, filter: 'Monthly', primaryAmount: 1500, cadence: monthly }).strip).toBe('Unspent budget goes to Gullak at month end');
    expect(heroCardCopy({ ...daily, filter: 'All', primaryAmount: 9000, cadence: weekly })).toMatchObject({ title: 'Left in total', strip: '₹1,500 goes to Gullak on Sunday' });
  });
});
