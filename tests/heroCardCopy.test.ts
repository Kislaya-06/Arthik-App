import { describe, it, expect } from 'vitest';
import { heroCardCopy, type HeroCardCopyInput } from '../src/lib/heroCardCopy';

describe('heroCardCopy: Budget Mode words, each number once', () => {
  const daily: HeroCardCopyInput = {
    filter: 'Daily', totalAvailable: 250, budgetPool: 250, periodSpent: 110, periodIncome: 0,
    remainingIncome: 0, remainingDeposits: 0, isOver: false, gullakDrawn: 0, gullakBalance: 0, todayBudget: 250, todayRemaining: 140, cadence: null,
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
      strip: 'Unspent ₹140 goes to Gullak tonight',
    });
  });

  it('with income the second column says so, and the strip names the budget part that is saved', () => {
    const r = heroCardCopy({ ...daily, totalAvailable: 1750, periodIncome: 1500, remainingIncome: 1500 });
    expect(r.columns[1]).toEqual({ label: 'Budget + income', amount: 1750 });
    expect(r.strip).toBe('Unspent ₹140 goes to Gullak tonight');
    expect(heroCardCopy({ ...daily, filter: 'All', totalAvailable: 2750, periodIncome: 1500 }).columns[1].label).toBe('Money in');
    // INS-004: older money paid Pure Mode days of this week.
    expect(heroCardCopy({ ...daily, filter: 'Weekly', budgetPill: 'Weekly', totalAvailable: 650 }).columns[1].label).toBe('Budget + other money');
  });

  it('over budget: what Gullak paid is in the caption on every pill', () => {
    const over = { ...daily, periodSpent: 460, isOver: true, todayRemaining: 0 };
    expect(heroCardCopy(over)).toMatchObject({ title: 'Over budget today', caption: null, strip: 'Nothing goes to Gullak tonight' });
    expect(heroCardCopy({ ...over, gullakDrawn: 210 })).toMatchObject({
      caption: { text: '₹210 taken from Gullak', fromGullak: true }, strip: 'Nothing goes to Gullak tonight',
    });
    expect(heroCardCopy({ ...over, filter: 'Monthly', gullakDrawn: 210 })).toMatchObject({
      title: 'Spent this month', caption: { text: '₹210 taken from Gullak', fromGullak: true }, strip: 'Nothing goes to Gullak tonight',
    });
  });

  it('money in Gullak: the row says how much is there and what is added', () => {
    const g = { ...daily, gullakBalance: 4200 };
    expect(heroCardCopy(g).strip).toBe('₹4,200 in Gullak, +₹140 tonight');
    expect(heroCardCopy({ ...g, todayRemaining: 0 }).strip).toBe('₹4,200 in Gullak, +₹0 tonight');
    expect(heroCardCopy({ ...g, filter: 'Weekly', cadence: weekly }).strip).toBe('₹4,200 in Gullak, +₹1,500 on Sunday');
  });

  it('nothing spent: the card keeps both columns, like every other day', () => {
    const r = heroCardCopy({ ...daily, periodSpent: 0, totalAvailable: 250, budgetPool: 250, todayRemaining: 250 });
    expect(r.columns).toEqual([{ label: 'Spent', amount: 0 }, { label: 'Budget', amount: 250 }]);
  });

  it('the Gullak row is the same on every pill, so the card keeps one height', () => {
    const skipped = { ...daily, todayBudget: 0, todayRemaining: 0 };
    const monthly = { ...weekly, cadence: 'monthly' as const };
    const cases = [daily, { ...daily, gullakBalance: 4200, gullakDrawn: 210 }, skipped, { ...daily, cadence: weekly }, { ...daily, cadence: weeklyOver, isOver: true }, { ...daily, cadence: monthly }];
    for (const input of cases) {
      const strips = ['All', 'Daily', 'Weekly', 'Monthly'].map((filter) => heroCardCopy({ ...input, filter }).strip);
      expect(new Set(strips).size).toBe(1);
    }
    expect(heroCardCopy(skipped).strip).toBeNull();
  });

  it('budget gone but income left: says why', () => {
    const r = heroCardCopy({ ...daily, periodSpent: 460, totalAvailable: 1750, periodIncome: 1500, remainingIncome: 1290, todayRemaining: 0 });
    expect(r).toMatchObject({ title: 'Left today', caption: { text: 'Budget used up' }, strip: 'Nothing goes to Gullak tonight' });
  });

  it('no money in the period: the big number is the spending', () => {
    const r = heroCardCopy({ ...daily, totalAvailable: 0, budgetPool: 0, periodSpent: 80, todayBudget: 0, todayRemaining: 0 });
    expect(r).toMatchObject({ title: 'Spent today', caption: null, strip: null });
  });

  it('UX-005: a daily budget on Weekly / Monthly shows spending, the daily average and income', () => {
    expect(heroCardCopy({ ...daily, filter: 'Monthly', periodSpent: 652, periodIncome: 146, daysSoFar: 4 })).toMatchObject({
      title: 'Spent this month',
      columns: [{ label: 'Daily average', amount: 163 }, { label: 'Income added', amount: 146 }],
    });
    expect(heroCardCopy(daily).title).toBe('Left today');
  });

  it('weekly budget on its own pill (daily/all-in-one style + whole week)', () => {
    const own = { ...daily, filter: 'Weekly', totalAvailable: 2500, budgetPool: 2500, periodSpent: 1000, cadence: weekly };
    expect(heroCardCopy(own)).toEqual({
      title: 'Left this week',
      caption: null,
      columns: [{ label: 'Spent', amount: 1000 }, { label: 'Budget', amount: 2500 }],
      strip: 'Unspent ₹1,500 goes to Gullak on Sunday',
    });
    // Case 2: income added, budget still has room -> Budget + income, no "Budget used up" caption.
    const withIncome = heroCardCopy({ ...own, totalAvailable: 3500, periodIncome: 1000, remainingIncome: 1000 });
    expect(withIncome.caption).toBeNull();
    expect(withIncome.columns).toEqual([{ label: 'Spent', amount: 1000 }, { label: 'Budget + income', amount: 3500 }]);
    // Case 4: budget used up while income covers the rest -> "Budget used up" caption.
    const usedUpByIncome = heroCardCopy({
      ...own, totalAvailable: 3500, periodIncome: 1000, periodSpent: 2900, remainingIncome: 600, cadence: weeklyOver,
    });
    expect(usedUpByIncome).toMatchObject({
      title: 'Left this week',
      caption: { text: 'Budget used up', fromGullak: false },
      columns: [{ label: 'Spent', amount: 2900 }, { label: 'Budget + income', amount: 3500 }],
      strip: 'Nothing goes to Gullak on Sunday',
    });
    // Case 3: over budget + income -> Gullak draw caption.
    expect(heroCardCopy({ ...own, isOver: true, periodSpent: 2900, gullakDrawn: 400, cadence: weeklyOver })).toMatchObject({
      title: 'Over budget this week',
      caption: { text: '₹400 taken from Gullak', fromGullak: true },
      strip: 'Nothing goes to Gullak on Sunday',
    });
  });

  it('UX-005: a shorter pill than the budget shows spending, the guide and what is left', () => {
    expect(heroCardCopy({ ...daily, cadence: weekly })).toEqual({
      title: 'Spent today',
      caption: null,
      columns: [{ label: 'Daily guide', amount: 375 }, { label: 'Left this week', amount: 1500 }],
      strip: 'Unspent ₹1,500 goes to Gullak on Sunday',
    });
    expect(heroCardCopy({ ...daily, isOver: true, cadence: weeklyOver }).columns).toEqual([
      { label: 'Over this week', amount: 400 }, { label: 'Weekly budget', amount: 2500 },
    ]);
    const monthly = { ...weekly, cadence: 'monthly' as const, suggestedWeeklyPace: 2625 };
    expect(heroCardCopy({ ...daily, filter: 'Weekly', cadence: monthly })).toMatchObject({
      title: 'Spent this week', columns: [{ label: 'Weekly guide', amount: 2625 }, { label: 'Left this month', amount: 1500 }],
    });
  });

  it('UX-005: a longer pill than the budget never estimates one', () => {
    expect(heroCardCopy({ ...daily, filter: 'Monthly', cadence: weekly, periodSpent: 900, daysSoFar: 9 })).toMatchObject({
      title: 'Spent this month', columns: [{ label: 'Daily average', amount: 100 }, { label: 'Income added', amount: 0 }],
    });
    const monthly = { ...weekly, cadence: 'monthly' as const };
    expect(heroCardCopy({ ...daily, filter: 'Monthly', cadence: monthly }).strip).toBe('Unspent ₹1,500 goes to Gullak at month end');
    expect(heroCardCopy({ ...daily, filter: 'All', cadence: weekly })).toMatchObject({ title: 'Left in total', strip: 'Unspent ₹1,500 goes to Gullak on Sunday' });
  });
});
