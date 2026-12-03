import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  ScrollView,
  Animated,
  Alert,
  useAnimatedValue,
  NativeSyntheticEvent,
  NativeScrollEvent,
  Easing as RNEasing,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { format } from 'date-fns/format';
import { parseISO } from 'date-fns/parseISO';
import { AmbientBackground } from '../components/AmbientBackground';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppRefreshControl } from '../components/AppRefreshControl';

import * as Haptics from 'expo-haptics';
import { useTheme } from '../store/themeStore';
import { formatCurrency } from '../lib/formatters';
import { Motion } from '../config/theme';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { useScrollDirection } from '../hooks/useScrollDirection';
import { useSavingsDashboard } from '../hooks/useSavingsDashboard';
import { useDailyBudgetStore, runWaterfall, GullakDeposit, BudgetPeriodRecord } from '../store/dailyBudgetStore';
import { useExpenseStore } from '../store/expenseStore';
import { isDateInPeriod } from '../lib/dateFilters';
import { isDateKeyWithin, monthBoundsOfDateKey, todayDateKey } from '../money/dateKeys';
import { overspendFundingBetweenDates } from '../money/overspendFunding';
import { computeMonthlyGullakSavings } from '../lib/monthlyInsightsUtils';
import { groupSavingsHistory, pageSavingsGroups } from '../lib/savingsHistoryGroups';
import { StreakCalendarModal } from '../components/StreakCalendarModal';
import { BudgetEditModal } from '../components/BudgetEditModal';
import { DepositGullakModal } from '../components/DepositGullakModal';
import { MoneyExplainerModal } from '../components/MoneyExplainerModal';
import { checkDepositRemoval, depositRemovalMessage } from '../lib/removalCheck';
import { CompositeScreenProps, useScrollToTop } from '@react-navigation/native';
import { useNavBarContentInset } from '../hooks/useNavBarMetrics';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { TabParamList, RootStackParamList } from '../types';
import { SavingsHeader } from '../components/savings/SavingsHeader';
import { SavingsHeroCard } from '../components/savings/SavingsHeroCard';
import { SavingsBudgetRow } from '../components/savings/SavingsBudgetRow';
import { ScheduledBudgetNotices } from '../components/savings/ScheduledBudgetNotices';
import { SavingsHistorySection } from '../components/savings/SavingsHistorySection';
import { styles } from './SavingsScreen.styles';

const FILTERS = ['All', 'This Week', 'This Month', 'Deposits'] as const;
const INITIAL_RECORDS_COUNT = 8;
const RECORDS_PAGE_SIZE = 8;
/** Older history is added this far (px) before the end of the list is reached. */
const LOAD_MORE_DISTANCE = 400;

type SavingsScreenProps = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, 'Savings'>,
  NativeStackScreenProps<RootStackParamList>
>;

// ─── Main Savings Screen ──────────────────────────────────────────────────────
export const SavingsScreen: React.FC<SavingsScreenProps> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  // Bottom padding follows the responsive nav bar (+20 extra room, as before); tapping the active tab scrolls up.
  const navBarInset = useNavBarContentInset(20);
  const scrollRef = useRef<ScrollView>(null);
  useScrollToTop(scrollRef);
  const { colors, isDark } = useTheme();
  const handleScroll = useScrollDirection();

  const dashboard = useSavingsDashboard();
  const {
    totalAccumulatedSavings,
    effectiveStreak,
    dailyBudgetAmount,
    filteredRecords,
    activeFilter,
    setActiveFilter,
    refreshing,
    onRefresh,
    budgetModal,
    openBudgetModal,
    closeBudgetModal,
    scheduledNextDailyBudget,
    cancelScheduledNextDailyBudget,
  } = dashboard;

  const [streakCalendarVisible, setStreakCalendarVisible] = useState(false);
  const [depositModalVisible, setDepositModalVisible] = useState(false);
  const [explainerVisible, setExplainerVisible] = useState(false);
  const [heroCardSize, setHeroCardSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });

  const expenses = useExpenseStore((s) => s.expenses);
  const dailyRecords = useDailyBudgetStore((s) => s.dailyRecords);
  const allowancePauses = useDailyBudgetStore((s) => s.allowancePauses);
  const gullakDeposits = useDailyBudgetStore((s) => s.gullakDeposits);
  const removeGullakDeposit = useDailyBudgetStore((s) => s.removeGullakDeposit);
  const budgetCadence = useDailyBudgetStore((s) => s.budgetCadence);
  const weeklyBudgetAmount = useDailyBudgetStore((s) => s.weeklyBudgetAmount);
  const monthlyBudgetAmount = useDailyBudgetStore((s) => s.monthlyBudgetAmount);
  const budgetPeriods = useDailyBudgetStore((s) => s.budgetPeriods);
  const isBudgetModeEnabled = useDailyBudgetStore((s) => s.isBudgetModeEnabled);
  const planChanges = useDailyBudgetStore((s) => s.planChanges);
  const getPendingPlanChange = useDailyBudgetStore((s) => s.getPendingPlanChange);
  const cancelPendingPlanChange = useDailyBudgetStore((s) => s.cancelPendingPlanChange);

  const pendingPlanChange = useMemo(() => getPendingPlanChange(), [getPendingPlanChange, planChanges]);
  const handleCancelPendingPlan = useCallback(() => {
    if (!pendingPlanChange) return;

    let title = 'Discard Scheduled Switch?';
    let message = 'Your scheduled plan change will be cancelled.';
    let destructiveLabel = 'Discard';

    if (!isBudgetModeEnabled && pendingPlanChange.isEnabled) {
      title = 'Cancel Budget Activation?';
      message = "Smart Budget won't activate tomorrow. You'll stay in Pure Mode.";
      destructiveLabel = 'Cancel Activation';
    } else if (isBudgetModeEnabled && !pendingPlanChange.isEnabled) {
      title = 'Stay in Budget Mode?';
      message = 'Your scheduled switch to Pure Mode will be cancelled.';
      destructiveLabel = 'Stay in Budget';
    } else if (isBudgetModeEnabled && pendingPlanChange.isEnabled) {
      const targetCadence = pendingPlanChange.cadence.charAt(0).toUpperCase() + pendingPlanChange.cadence.slice(1);
      const currentCadenceLabel = budgetCadence.charAt(0).toUpperCase() + budgetCadence.slice(1);

      title = 'Discard Scheduled Switch?';
      message = `Your upcoming ${targetCadence} budget of ${formatCurrency(pendingPlanChange.amount)} will be cancelled. Your current ${currentCadenceLabel} budget remains active.`;
      destructiveLabel = 'Discard Switch';
    }

    Alert.alert(title, message, [
      { text: 'Keep', style: 'cancel' },
      {
        text: destructiveLabel,
        style: 'destructive',
        onPress: () => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          cancelPendingPlanChange();
        },
      },
    ]);
  }, [cancelPendingPlanChange, pendingPlanChange, isBudgetModeEnabled, budgetCadence]);

  const handleDeleteDeposit = useCallback((id: string, amount: number) => {
    // Rules 9 and 12: removing a wrong deposit is a correction; it must not leave spending uncovered.
    const money = checkDepositRemoval(id);
    if (money.blocked) {
      Alert.alert('Add Income First', money.blocked);
      return;
    }
    const deposit = useDailyBudgetStore.getState().gullakDeposits.find((d) => d.id === id);
    Alert.alert(
      'Remove Deposit',
      depositRemovalMessage(deposit ?? { amount }),
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => removeGullakDeposit(id),
        },
      ]
    );
  }, [removeGullakDeposit]);

  const todayKey = todayDateKey();
  // What overspending took from Gullak, from the same money waterfall that gives the Gullak total (GUL-001 / GUL-008).
  // The store values below are what runWaterfall reads; equal inputs are served from its cache.
  const waterfall = useMemo(
    () => runWaterfall(),
    [todayKey, expenses, dailyRecords, gullakDeposits, budgetPeriods, planChanges, allowancePauses, isBudgetModeEnabled, dailyBudgetAmount]
  );

  // Same numbers as "Added to Gullak" on the Monthly Insights tab (INS-002).
  const monthSavings = useMemo(() => {
    const { firstDateKey, lastDateKey } = monthBoundsOfDateKey(todayKey);
    const month = { start: parseISO(firstDateKey), end: parseISO(lastDateKey) };
    return computeMonthlyGullakSavings(dailyRecords, gullakDeposits, month, budgetPeriods);
  }, [todayKey, dailyRecords, gullakDeposits, budgetPeriods]);

  const depositItems = useMemo(() => {
    return gullakDeposits.map((dep) => ({
      id: dep.id,
      type: 'deposit' as const,
      date: dep.date,
      deposit: dep,
      dailyRecord: undefined,
      period: undefined as BudgetPeriodRecord | undefined,
      gullakDrawn: 0,
    }));
  }, [gullakDeposits]);

  const unifiedList = useMemo(() => {
    if (activeFilter === 'Deposits') {
      return depositItems;
    }
    const periods = Object.values(budgetPeriods)
      .filter((p) => p.status === 'saved' || p.status === 'missed' || p.status === 'even' || p.amountSaved > 0);
    // A day inside a listed week / month is already counted by that row: its Gullak use is never shown twice.
    const inListedPeriod = (date: string) => periods.some((p) => isDateKeyWithin(date, p.activeStart, p.activeEnd));

    const dailyItems = filteredRecords.map((rec) => ({
      id: `daily_${rec.date}`,
      type: 'daily' as const,
      date: rec.date,
      dailyRecord: rec,
      deposit: undefined as GullakDeposit | undefined,
      period: undefined as BudgetPeriodRecord | undefined,
      gullakDrawn: inListedPeriod(rec.date) ? 0 : waterfall.byDate[rec.date]?.gullakDrawn ?? 0,
    }));

    const periodItems = periods.map((p) => ({
      id: `period_${p.id || p.periodStart}`,
      type: 'period' as const,
      date: p.activeEnd || p.periodEnd || p.periodStart,
      dailyRecord: undefined,
      deposit: undefined as GullakDeposit | undefined,
      period: p,
      gullakDrawn: overspendFundingBetweenDates(waterfall, p.activeStart, p.activeEnd).coveredByGullak,
    }));

    const matchingDeposits = depositItems.filter((d) => {
      if (activeFilter === 'All') return true;
      return isDateInPeriod(d.date, activeFilter === 'This Week' ? 'week' : 'month', new Date());
    });

    const matchingPeriods = periodItems.filter((p) => {
      if (activeFilter === 'All') return true;
      return isDateInPeriod(p.date, activeFilter === 'This Week' ? 'week' : 'month', new Date());
    });

    return [...dailyItems, ...matchingPeriods, ...matchingDeposits].sort((a, b) => b.date.localeCompare(a.date));
  }, [activeFilter, filteredRecords, depositItems, budgetPeriods, waterfall]);

  const [visibleRecordsCount, setVisibleRecordsCount] = useState(INITIAL_RECORDS_COUNT);

  // Reset visible count whenever the active filter changes
  useEffect(() => {
    setVisibleRecordsCount(INITIAL_RECORDS_COUNT);
  }, [activeFilter]);

  // Week groups for a daily budget, month groups for weekly / monthly budgets. Always whole groups, so a group's
  // total matches the rows under it.
  const historyGroups = useMemo(
    () => groupSavingsHistory(unifiedList, budgetCadence === 'daily' ? 'week' : 'month', new Date()),
    [unifiedList, budgetCadence]
  );
  const { shown: visibleGroups, hiddenCount } = useMemo(
    () => pageSavingsGroups(historyGroups, visibleRecordsCount),
    [historyGroups, visibleRecordsCount]
  );

  // Older history loads by itself near the end of the list. Also checked when the content size changes: a first page
  // shorter than the screen can never be scrolled.
  const scrollPos = useRef({ y: 0, viewport: 0, content: 0 });
  const shownCount = unifiedList.length - hiddenCount;
  const loadMoreNearEnd = (change: Partial<typeof scrollPos.current>) => {
    const { y, viewport, content } = Object.assign(scrollPos.current, change);
    if (hiddenCount === 0 || !viewport || !content || y + viewport < content - LOAD_MORE_DISTANCE) return;
    setVisibleRecordsCount(shownCount + RECORDS_PAGE_SIZE);
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    handleScroll(e);
    loadMoreNearEnd({ y: e.nativeEvent.contentOffset.y });
  };

  // Scheduled budget cancellation handler
  const handleCancelScheduled = useCallback(() => {
    Alert.alert(
      "Discard Tomorrow's Budget?",
      'Your scheduled budget change will be removed.',
      [
        { text: 'Keep', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: cancelScheduledNextDailyBudget },
      ]
    );
  }, [cancelScheduledNextDailyBudget]);

  // Priority 1 Animations: Piggy Bounce, Flame Breathe ────
  const heroPiggyScale = useAnimatedValue(1);
  const prevSavingsRef = useRef(totalAccumulatedSavings);

  const reduceMotion = useReduceMotion();

  const triggerPiggyBounce = useCallback(() => {
    if (reduceMotion) return;
    Animated.sequence([
      Animated.timing(heroPiggyScale, {
        toValue: 1.08,
        duration: Motion.duration.press,
        easing: RNEasing.out(RNEasing.quad),
        useNativeDriver: true,
      }),
      Animated.spring(heroPiggyScale, {
        toValue: 1,
        stiffness: Motion.springs.settle.stiffness,
        damping: Motion.springs.settle.damping,
        mass: Motion.springs.settle.mass,
        useNativeDriver: true,
      }),
    ]).start();
  }, [heroPiggyScale, reduceMotion]);

  useEffect(() => {
    if (totalAccumulatedSavings > prevSavingsRef.current) {
      triggerPiggyBounce();
    }
    prevSavingsRef.current = totalAccumulatedSavings;
  }, [totalAccumulatedSavings, triggerPiggyBounce]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <AmbientBackground />
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: 16,
            paddingBottom: navBarInset,
          },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <AppRefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        onScroll={onScroll}
        onLayout={(e) => loadMoreNearEnd({ viewport: e.nativeEvent.layout.height })}
        onContentSizeChange={(_w, h) => loadMoreNearEnd({ content: h })}
        scrollEventThrottle={32}
      >
        {/* ── Header ── */}
        <SavingsHeader
          budgetCadence={budgetCadence}
          effectiveStreak={effectiveStreak}
          onOpenStreakCalendar={() => setStreakCalendarVisible(true)}
          colors={colors}
          isDark={isDark}
        />

        {/* ── Hero Card: Total Accumulated Savings ── */}
        <SavingsHeroCard
          heroCardSize={heroCardSize}
          setHeroCardSize={setHeroCardSize}
          triggerPiggyBounce={triggerPiggyBounce}
          heroPiggyScale={heroPiggyScale}
          totalAccumulatedSavings={totalAccumulatedSavings}
          monthName={format(parseISO(todayKey), 'MMM')}
          savedThisMonth={monthSavings.autoSaved}
          depositedThisMonth={monthSavings.manualDeposits}
          onOpenDepositModal={() => setDepositModalVisible(true)}
          isDark={isDark}
        />

        {/* ── The budget that feeds the Gullak ── */}
        <SavingsBudgetRow
          budgetCadence={budgetCadence}
          budgetAmount={budgetCadence === 'weekly' ? weeklyBudgetAmount : budgetCadence === 'monthly' ? monthlyBudgetAmount : dailyBudgetAmount}
          onChangeBudget={openBudgetModal}
          colors={colors}
        />

        {/* ── Budget changes that start tomorrow ── */}
        <ScheduledBudgetNotices
          scheduledNextDailyBudget={scheduledNextDailyBudget}
          onCancelScheduled={handleCancelScheduled}
          pendingPlanChange={pendingPlanChange}
          onCancelPendingPlan={handleCancelPendingPlan}
        />

        {/* ── Day-by-Day Savings History ── */}
        <SavingsHistorySection
          budgetCadence={budgetCadence}
          filters={FILTERS}
          activeFilter={activeFilter}
          setActiveFilter={(key) => setActiveFilter(key as any)}
          groups={visibleGroups}
          onOpenExplainer={() => setExplainerVisible(true)}
          onNavigateDeposit={(depositId) => navigation.navigate('GullakDepositDetail', { depositId })}
          handleDeleteDeposit={handleDeleteDeposit}
          colors={colors}
          isDark={isDark}
        />
      </ScrollView>

      {/* ── Edit Budget Modal ── */}
      <BudgetEditModal
        visible={budgetModal.visible}
        mode={budgetModal.mode}
        initialAmount={budgetModal.initialAmount}
        onClose={closeBudgetModal}
      />

      {/* ── Interactive Streak Calendar Modal ── */}
      <StreakCalendarModal
        visible={streakCalendarVisible}
        onClose={() => setStreakCalendarVisible(false)}
      />

      {/* ── Deposit to Gullak Modal ── */}
      <DepositGullakModal
        visible={depositModalVisible}
        onClose={() => setDepositModalVisible(false)}
      />

      {/* ── Money Explainer Modal ── */}
      <MoneyExplainerModal
        visible={explainerVisible}
        topic="rollover_savings"
        onClose={() => setExplainerVisible(false)}
      />
    </View>
  );
};

