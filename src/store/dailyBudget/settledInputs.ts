import type { DailyBudgetState } from './types';
import type { Expense } from '../expense/types';
import { useAuthStore } from '../authStore';
import { areExpensesFreshFromServer, areExpensesLoaded, getCurrentExpenses } from './expenseBridge';
import { hasDeficitCheckPending } from './deficitCheck';
import { isOpenDayKnown } from './lastOpenSync';

/**
 * Everything the budget sync and the rollover read. Every zustand `set` makes a new state object and lists are never
 * changed in place, so comparing references finds every change. A run that left the state as it was would do exactly
 * nothing when all of these are still the same: it can be skipped.
 * Anything new those two functions read from OUTSIDE the budget store must be added here.
 */
export const readSettledInputs = (state: DailyBudgetState, expenses: Expense[], todayStr: string): readonly unknown[] => {
  const user = useAuthStore.getState().user;
  return [
    state,
    expenses,
    getCurrentExpenses(),
    todayStr,
    user?.id,
    user?.created_at,
    areExpensesLoaded(),
    areExpensesFreshFromServer(),
    !!user && hasDeficitCheckPending(user.id),
    isOpenDayKnown(user?.id),
  ];
};

/**
 * The store's own records object when `copy` holds exactly the same entries, else `copy`. The money waterfall reuses
 * a result only for the same references, so an untouched copy would work all the money out a second time.
 */
export const reuseRecords = <T extends Record<string, unknown>>(copy: T, current: T): T => {
  const keys = Object.keys(copy);
  const same = keys.length === Object.keys(current).length && keys.every((k) => copy[k] === current[k]);
  return same ? current : copy;
};

export const sameInputs = (a: readonly unknown[] | null, b: readonly unknown[]): boolean =>
  !!a && a.every((value, i) => Object.is(value, b[i]));
