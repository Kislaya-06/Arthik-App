import { describe, it, expect } from 'vitest';
import {
  buildHeroDetails, moneyBackInRows, autoSavedInScope, heroDetailsTitle, withTillToday,
} from '../src/lib/heroDetails';

describe('buildHeroDetails', () => {
  const base = {
    isBudgetMode: true, budgetGiven: 3400, spent: 3842.06, incomeReceived: 4499, incomeLeft: 101.5,
    moneyBack: 300, gullakAdded: 120, gullakDrawn: 664.56, gullakNow: 50,
  };

  it('Budget mode: budget, money in and Gullak', () => {
    const d = buildHeroDetails(base);
    expect(d.sections.map((s) => s.id)).toEqual(['budget', 'money_in', 'gullak']);
    const budget = d.sections[0].rows;
    expect(budget.map((r) => r.amount)).toEqual([3400, 3400]); // spent is capped at the budget; ₹0 left is hidden
    const moneyIn = d.sections[1].rows;
    expect(moneyIn.find((r) => r.id === 'received')!.amount).toBe(4499);
    expect(moneyIn.find((r) => r.id === 'spent')!.amount).toBe(4397.5);
    expect(moneyIn.find((r) => r.id === 'left')!.amount).toBe(101.5);
    expect(d.sections[2].rows.map((r) => r.id)).toEqual(['added', 'drawn', 'now']);
    expect(d.totalSpent).toBe(3842.06);
  });

  it('hides ₹0 rows, and a section with no row left', () => {
    const d = buildHeroDetails({ ...base, spent: 0, incomeReceived: 0, incomeLeft: 0, gullakAdded: 0, gullakDrawn: 0, gullakNow: 0 });
    expect(d.sections.map((s) => s.id)).toEqual(['budget']);
    expect(d.sections[0].rows.map((r) => r.id)).toEqual(['given', 'left']);
  });

  it('hides "In Gullak now" outside the All view', () => {
    const d = buildHeroDetails({ ...base, moneyBack: 0, gullakNow: null });
    expect(d.sections[2].rows.some((r) => r.id === 'now')).toBe(false);
  });

  it('budget left is positive while budget remains', () => {
    const d = buildHeroDetails({ ...base, spent: 1000 });
    expect(d.sections[0].rows.map((r) => r.amount)).toEqual([3400, 1000, 2400]);
  });

  it('Pure Mode: no budget block and no Gullak block (GUL-002)', () => {
    const d = buildHeroDetails({ ...base, isBudgetMode: false });
    expect(d.sections.map((s) => s.id)).toEqual(['money_in']);
    expect(d.sections[0].rows.map((r) => r.id)).toEqual(['received']);
  });

  it('no budget set: no budget block', () => {
    expect(buildHeroDetails({ ...base, budgetGiven: 0 }).sections.map((s) => s.id)).toEqual(['money_in', 'gullak']);
  });

  it('preserves activeBudgetLeft when lifetime spent exceeds total budgetGiven in All view', () => {
    // 37 days @ 100/day = 3700 budgetGiven, spent = 4666.06. Today is active with 100 remaining.
    const d = buildHeroDetails({
      ...base,
      budgetGiven: 3700,
      spent: 4666.06,
      activeBudgetLeft: 100,
    });
    const budgetRows = d.sections.find((s) => s.id === 'budget')!.rows;
    expect(budgetRows.find((r) => r.id === 'given')!.amount).toBe(3700);
    expect(budgetRows.find((r) => r.id === 'used')!.amount).toBe(3600);
    expect(budgetRows.find((r) => r.id === 'left')!.amount).toBe(100);
  });

  it('reflects unspentInflowLeft under Money in so sheet breakdown matches Home Card total remaining', () => {
    const d = buildHeroDetails({
      ...base,
      budgetGiven: 3700,
      spent: 4666.06,
      activeBudgetLeft: 100,
      unspentInflowLeft: 32.94,
    });
    const moneyInRows = d.sections.find((s) => s.id === 'money_in')!.rows;
    expect(moneyInRows.find((r) => r.id === 'left')!.amount).toBe(32.94);
  });

  it('hard-caps Taken from Gullak at Added to Gullak so overdraft never shows in sheet', () => {
    const d = buildHeroDetails({
      ...base,
      gullakAdded: 1282,
      gullakDrawn: 1287.06,
      gullakNow: 0,
    });
    const gullakRows = d.sections.find((s) => s.id === 'gullak')!.rows;
    expect(gullakRows.find((r) => r.id === 'added')!.amount).toBe(1282);
    expect(gullakRows.find((r) => r.id === 'drawn')!.amount).toBe(1282); // Capped at 1282!
    expect(gullakRows.some((r) => r.id === 'now')).toBe(false); // ₹0 rows are hidden
  });

  it('hard-caps Still unspent at incomeReceived so unspent can never exceed received', () => {
    const d = buildHeroDetails({
      ...base,
      incomeReceived: 1099,
      incomeLeft: 4699, // caller passing larger amount
      unspentInflowLeft: 4699,
    });
    const moneyInRows = d.sections.find((s) => s.id === 'money_in')!.rows;
    expect(moneyInRows.find((r) => r.id === 'received')!.amount).toBe(1099);
    expect(moneyInRows.find((r) => r.id === 'left')!.amount).toBe(1099); // Hard-capped at 1099!
  });

  it('reconciles All-time sheet to exact numbers from owner report', () => {
    // Total lifetime spent: 4666.06. Total budget given: 3700. Money received: 1099. Today remaining budget: 100.
    // Total spendable: 3700 + 1099 = 4799. Total remaining: 4799 - 4666.06 = 132.94.
    // Unspent income: 132.94 - 100 = 32.94.
    const d = buildHeroDetails({
      isBudgetMode: true,
      budgetGiven: 3700,
      spent: 4666.06,
      incomeReceived: 1099,
      incomeLeft: 32.94,
      moneyBack: 0,
      gullakAdded: 1282,
      gullakDrawn: 1282,
      gullakNow: 0,
      activeBudgetLeft: 100,
      unspentInflowLeft: 32.94,
    });
    const budgetRows = d.sections.find((s) => s.id === 'budget')!.rows;
    expect(budgetRows.find((r) => r.id === 'given')!.amount).toBe(3700);
    expect(budgetRows.find((r) => r.id === 'used')!.amount).toBe(3600);
    expect(budgetRows.find((r) => r.id === 'left')!.amount).toBe(100);

    const moneyInRows = d.sections.find((s) => s.id === 'money_in')!.rows;
    expect(moneyInRows.find((r) => r.id === 'received')!.amount).toBe(1099);
    expect(moneyInRows.find((r) => r.id === 'left')!.amount).toBe(32.94);

    const gullakRows = d.sections.find((s) => s.id === 'gullak')!.rows;
    expect(gullakRows.find((r) => r.id === 'added')!.amount).toBe(1282);
    expect(gullakRows.find((r) => r.id === 'drawn')!.amount).toBe(1282);
    expect(gullakRows.some((r) => r.id === 'now')).toBe(false); // ₹0 rows are hidden
  });

  it('shows "From earlier balance" under Money in when pre-period money funded spending in the view', () => {
    const d = buildHeroDetails({
      isBudgetMode: true,
      budgetGiven: 400,
      spent: 1148,
      incomeReceived: 271,
      incomeLeft: 0,
      moneyBack: 0,
      gullakAdded: 100,
      gullakDrawn: 99.91,
      gullakNow: null,
      activeBudgetLeft: 0,
      otherMoneyUsed: 377.09,
    });
    const moneyIn = d.sections.find((s) => s.id === 'money_in')!.rows;
    expect(moneyIn.find((r) => r.id === 'earlier')).toEqual({
      id: 'earlier', label: 'From earlier balance', amount: 377.09, tone: 'neutral',
    });
    expect(buildHeroDetails({ ...base, otherMoneyUsed: 0 }).sections.find((s) => s.id === 'money_in')!.rows.some((r) => r.id === 'earlier')).toBe(false);
  });

  it('shows active Monthly/Weekly running budget context on shorter Spent pills when budgetGiven is 0', () => {
    const d = buildHeroDetails({
      isBudgetMode: true,
      budgetGiven: 0,
      spent: 500,
      incomeReceived: 0,
      incomeLeft: 0,
      moneyBack: 0,
      gullakAdded: 0,
      gullakDrawn: 0,
      gullakNow: null,
      runningBudget: { title: 'Monthly budget', budget: 3000, spent: 500, remaining: 2500 },
    });
    const budget = d.sections.find((s) => s.id === 'budget')!;
    expect(budget.title).toBe('Monthly budget');
    expect(budget.rows.map((r) => [r.label, r.amount])).toEqual([
      ['Total budget', 3000],
      ['Spent so far', 500],
      ['Remaining', 2500],
    ]);
  });

  it('Bug A: shows gross Income received and "Moved to Gullak" row when income was deposited to Gullak', () => {
    const d = buildHeroDetails({
      isBudgetMode: true,
      budgetGiven: 300,
      spent: 450,
      incomeReceived: 100, // 500 gross - 400 moved to Gullak
      incomeLeft: 0,
      moneyBack: 0,
      gullakAdded: 400,
      gullakDrawn: 50,
      gullakNow: null,
      incomeMovedToGullak: 400,
    });
    const moneyIn = d.sections.find((s) => s.id === 'money_in')!.rows;
    expect(moneyIn.map((r) => [r.label, r.amount])).toEqual([
      ['Income received', 500],
      ['Moved to Gullak', 400],
      ['Spent from income', 100],
    ]);
  });

  it('Bug B: does not hide Withdrawn from Gullak on shorter periods when savings came from an earlier period', () => {
    const d = buildHeroDetails({
      isBudgetMode: true,
      budgetGiven: 300,
      spent: 500,
      incomeReceived: 0,
      incomeLeft: 0,
      moneyBack: 0,
      gullakAdded: 0,
      gullakDrawn: 200,
      gullakNow: null, // Weekly / Monthly / Daily (not All)
    });
    const gullak = d.sections.find((s) => s.id === 'gullak')!.rows;
    expect(gullak).toEqual([{ id: 'drawn', label: 'Withdrawn from Gullak', amount: 200, tone: 'bad' }]);
  });
});

describe('period helpers', () => {
  it('moneyBackInRows adds only money-back rows, using the amount received', () => {
    expect(moneyBackInRows([
      { amount: 100, transaction_class: 'recovery' },
      { amount: 50, transaction_class: 'normal' },
      { amount: 20, transaction_class: 'recovery' },
    ])).toBe(120);
  });

  it('autoSavedInScope adds finalized saved days and finished periods inside the scope only', () => {
    const records = {
      '2026-10-01': { date: '2026-10-01', saved: 100, isFinalized: true, status: 'saved' },
      '2026-10-02': { date: '2026-10-02', saved: 50, isFinalized: true, status: 'missed' },
      '2026-09-30': { date: '2026-09-30', saved: 70, isFinalized: true, status: 'saved' },
      '2026-10-03': { date: '2026-10-03', saved: 30, isFinalized: false, status: 'active' },
    };
    const periods = { a: { activeEnd: '2026-10-10', amountSaved: 40 }, b: { activeEnd: '2026-09-10', amountSaved: 999 } };
    expect(autoSavedInScope(records, periods, (d) => d >= '2026-10-01')).toBe(140);
    expect(autoSavedInScope(records, periods, () => true)).toBe(100 + 70 + 40 + 999);
  });

  it('titles and the "till today" date line', () => {
    expect(heroDetailsTitle('All', true)).toBe('All time');
    expect(heroDetailsTitle('Daily', true)).toBe('Today');
    expect(heroDetailsTitle('Daily', false)).toBe('Selected day');
    expect(heroDetailsTitle('Weekly', true)).toBe('This week');
    expect(withTillToday('12–18 Oct', 'Weekly', true, '18 Oct')).toBe('12–18 Oct, till today');
    expect(withTillToday('1–31 Oct 2026', 'Monthly', true, '18 Oct')).toBe('1–31 Oct 2026, till 18 Oct');
    expect(withTillToday('1–31 Sep 2026', 'Monthly', false, '18 Oct')).toBe('1–31 Sep 2026');
    expect(withTillToday('Since 14 Sep 2026', 'All', true, '18 Oct')).toBe('Since 14 Sep 2026');
    expect(withTillToday('Sunday, 18 Oct', 'Daily', true, '18 Oct')).toBe('Sunday, 18 Oct');
  });
});
