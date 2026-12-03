import { describe, it, expect } from 'vitest';
import { budgetAlertView, BudgetAlertMoney } from '../src/lib/budgetAlertView';

const DAY = '2026-12-01';
const alert = {
  type: 'budget_exceeded',
  title: "Over today's limit",
  message: '₹3,014 over limit: covered from your Income.',
  data: { date: DAY } as { date?: string; periodKey?: string },
};

const money = (spent: number, incomeUsed = 0, gullakDrawn = 0, budget = 250): BudgetAlertMoney =>
  ({
    dailyRecords: { [DAY]: { date: DAY, budget, spent, saved: 0, isFinalized: true, status: 'missed' } },
    budgetPeriods: {},
    waterfall: { byDate: { [DAY]: { incomeUsed, gullakDrawn } }, byExpenseId: {}, pools: {} },
  }) as any;

describe('budgetAlertView (NOT-001: the bell shows the amounts of now, display only)', () => {
  it('an edited day shows its amount of now, in calm colour when income paid', () => {
    expect(budgetAlertView(alert, money(2494, 2244))).toEqual({
      title: "Over today's budget",
      message: '₹2,244 over budget: covered from your Income.',
      isSerious: false,
    });
  });

  it('red when Gullak paid, also in part, or when nothing covered it', () => {
    expect(budgetAlertView(alert, money(350, 0, 100))).toMatchObject({ message: '₹100 over budget: drawn from your Gullak.', isSerious: true });
    expect(budgetAlertView(alert, money(350, 60, 40)).isSerious).toBe(true);
    const partly = budgetAlertView(alert, money(350, 60, 0));
    expect(partly.isSerious).toBe(true);
    expect(partly.message).not.toContain('covered');
  });

  it('exactly the budget is calm; a day that is under again says so', () => {
    expect(budgetAlertView(alert, money(250))).toMatchObject({ title: "Today's budget is used up", isSerious: false });
    expect(budgetAlertView(alert, money(150.5))).toEqual({
      title: "Back within today's budget",
      message: '₹150.50 spent of ₹250.',
      isSerious: false,
    });
  });

  it('keeps the saved amount, in budget words, while data is missing', () => {
    const saved = { title: "Over today's budget", message: '₹3,014 over budget: covered from your Income.', isSerious: false };
    expect(budgetAlertView(alert, null)).toEqual(saved);
    expect(budgetAlertView(alert, money(0, 0, 0, 0))).toEqual(saved);
    expect(budgetAlertView({ ...alert, data: undefined }, money(2494, 2244))).toEqual(saved);
    expect(budgetAlertView({ ...alert, message: '₹50 over limit: drawn from your Gullak.' }, null).isSerious).toBe(true);
  });

  it('a week uses its one finished record; a split week keeps the saved text', () => {
    const week = { cadence: 'weekly', periodStart: '2026-11-30', activeStart: '2026-11-30', activeEnd: '2026-12-06', budgetAmount: 1000, spentAmount: 1200 };
    const weekAlert = { ...alert, data: { date: DAY, periodKey: 'weekly_2026-11-30' } };
    const one = { ...money(0, 200), budgetPeriods: { a: week } } as any;
    expect(budgetAlertView(weekAlert, one)).toMatchObject({ title: "Over this week's budget", message: '₹200 over budget: covered from your Income.' });
    const split = { ...one, budgetPeriods: { a: week, b: week } } as any;
    expect(budgetAlertView(weekAlert, split).message).toContain('₹3,014');
  });

  it('an 80% warning keeps its text and is never red', () => {
    const warning = { ...alert, type: 'budget_warning', title: "85% of today's limit used", message: '₹40 left of ₹250.' };
    expect(budgetAlertView(warning, money(2494))).toEqual({ title: "85% of today's budget used", message: '₹40 left of ₹250.', isSerious: false });
  });
});
