/**
 * When Home shows the "you saved money" confetti: once per saving, on the first open after a budget saved.
 * It waits for the lock screen, update popup, tour and other popups (`blocked`).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DevSettings } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { pickSavingsCelebration, SavingsCelebrationData } from '../lib/savingsCelebration';
import { addDaysToDateKey } from '../money/dateKeys';
import { useAuthStore } from '../store/authStore';
import { useExpenseStore } from '../store/expenseStore';
import { useDailyBudgetStore } from '../store/dailyBudgetStore';
import { useAppLockStore } from '../store/appLockStore';
import { useOtaStore } from '../store/otaStore';
import { useTourStore } from '../store/tourStore';

const seenKey = (userId: string) => `@arthik_savings_celebrated_${userId}`;
const SETTLE_MS = 700;

// Focus is read with useFocusEffect only: useIsFocused would re-render the whole Home screen on every tab change.
export function useSavingsCelebration({ today, blocked }: { today: string; blocked: boolean }) {
  const userId = useAuthStore((s) => s.user?.id);
  const expensesLoaded = useExpenseStore((s) => s.isExpensesLoaded);
  const hydrated = useDailyBudgetStore((s) => !!userId && s.hydratedForUserId === userId);
  const budgetOn = useDailyBudgetStore((s) => s.isBudgetModeEnabled);
  const records = useDailyBudgetStore((s) => s.dailyRecords);
  const periods = useDailyBudgetStore((s) => s.budgetPeriods);
  const locked = useAppLockStore((s) => s.isLocked);
  const otaVisible = useOtaStore((s) => s.visible);
  const touring = useTourStore((s) => s.step !== null);

  const [seen, setSeen] = useState<{ userId: string; since: string | null } | null>(null);
  const [shown, setShown] = useState<SavingsCelebrationData | null>(null);

  useEffect(() => {
    setShown(null);
    if (!userId) return;
    let live = true;
    AsyncStorage.getItem(seenKey(userId))
      .then((since) => live && setSeen({ userId, since }))
      .catch(() => {}); // unreadable storage: never risk celebrating on every launch
    return () => {
      live = false;
    };
  }, [userId]);

  const seenReady = !!seen && seen.userId === userId;
  /** False until we know whether there is something to celebrate, so a later popup does not open and close again. */
  const decided = seenReady && (!budgetOn || (hydrated && expensesLoaded));
  const pending = useMemo(
    () => (decided && budgetOn ? pickSavingsCelebration({ records, periods, today, since: seen!.since }) : null),
    [decided, budgetOn, records, periods, today, seen]
  );

  const canShow = !blocked && !locked && !otaVisible && !touring;

  useFocusEffect(
    useCallback(() => {
      if (!pending || !userId || shown || !canShow) return;
      const timer = setTimeout(() => {
        setShown(pending);
        setSeen({ userId, since: pending.lastDate });
        AsyncStorage.setItem(seenKey(userId), pending.lastDate).catch(() => {});
      }, SETTLE_MS);
      return () => clearTimeout(timer);
    }, [pending, userId, shown, canShow])
  );

  // Leaving Home (a tapped notification) closes the popup.
  useFocusEffect(useCallback(() => () => setShown(null), []));

  // Developer menu only: look at the celebration without waiting for midnight. Saves nothing.
  useEffect(() => {
    if (!__DEV__) return;
    DevSettings.addMenuItem('Preview savings celebration', () =>
      setShown({ amount: 320, lastDate: addDaysToDateKey(today, -1), count: 1, cadence: 'daily' })
    );
  }, [today]);

  return {
    celebration: canShow ? shown : null,
    /** True while later popups must hold back: not decided yet, or a celebration is waiting or open. */
    celebrationDue: !decided || !!(pending || shown),
    closeCelebration: () => setShown(null),
    /** Savings up to this day were already celebrated, so later popups do not repeat them. */
    celebratedUpTo: seen?.since ?? null,
  };
}
