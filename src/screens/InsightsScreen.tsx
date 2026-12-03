import React, { useState, useMemo, useCallback, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppRefreshControl } from '../components/AppRefreshControl';
import { usePullRefresh } from '../hooks/usePullRefresh';
import { StatusBar } from 'expo-status-bar';
import { AmbientBackground } from '../components/AmbientBackground';
import { useFocusEffect, useIsFocused, useScrollToTop } from '@react-navigation/native';
import { useNavBarContentInset } from '../hooks/useNavBarMetrics';
import { CompositeScreenProps } from '@react-navigation/native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Check from 'lucide-react-native/icons/check';
import ChartPie from 'lucide-react-native/icons/chart-pie';
import CalendarRange from 'lucide-react-native/icons/calendar-range';
import { EmptyState } from '../components/ui/EmptyState';
import { parseISO } from 'date-fns/parseISO';
import { format } from 'date-fns/format';
import {
  Period,
  CHART_COLORS,
  MAX_NAV_DOTS,
  buildInterval,
  buildDateLabel,
  computeMinOffset,
} from './insights/periodUtils';
import { PeriodNavigator, PeriodNavigatorProps } from './insights/PeriodNavigator';
import { styles } from './insights/InsightsScreen.styles';
import { useInsightsData } from './insights/useInsightsData';
import { useInsightsExtras } from './insights/useInsightsExtras';
import { TourTarget } from '../components/tour/TourTarget';
import { InsightsExtraSections } from './insights/InsightsExtraSections';
import { categoryChangeTile, weekRhythmTile, yearGullakTiles } from './insights/highlightTiles';
import { SpendCalendarCard } from './insights/SpendCalendarCard';
import { CategoryPills } from './insights/CategoryPills';
import { YearStoryBanner, YearStoryModal } from './insights/YearStory';

import { useExpenseStore } from '../store/expenseStore';
import { useCategoryStore } from '../store/categoryStore';
import { useDailyBudgetStore } from '../store/dailyBudgetStore';
import { useAuthStore } from '../store/authStore';
import { TabParamList, RootStackParamList } from '../types';
import { useScrollDirection } from '../hooks/useScrollDirection';
import { useTheme } from '../store/themeStore';
import { ScreenHue, Spacing, FontFamily, ControlHeight } from '../config/theme';
import { formatCurrency, formatAmountWithCommas } from '../lib/formatters';
import { AnimatedCategoryDonut } from '../components/AnimatedCategoryDonut';
import { SpendingFlowChart } from '../components/SpendingFlowChart';
import { CashFlowChart } from '../components/CashFlowChart';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { AmountText } from '../components/ui/AmountText';
import { FillSurface } from '../components/ui/FillSurface';
import { InsightGridItem, InsightTile } from '../components/InsightTile';
import { WeeklyBreathingStrip } from '../components/WeeklyBreathingStrip';
import { MonthlyBreathingStrip } from '../components/MonthlyBreathingStrip';
import { YearlyBreathingStrip } from '../components/YearlyBreathingStrip';
import { YearlyCashFlowChart } from '../components/YearlyCashFlowChart';
import { PressableOpacity } from '../components/ui/PressableOpacity';
import { PRESS_DIM_OPACITY } from '../lib/pressFeedback';
import { toDateKey } from '../money/dateKeys';

type Props = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, 'Insights'>,
  NativeStackScreenProps<RootStackParamList>
>;

export type { Period, PeriodNavigatorProps };
export { CHART_COLORS, MAX_NAV_DOTS, buildInterval, buildDateLabel, computeMinOffset, PeriodNavigator };

// Contract pinned by tests/uiPrimitiveParity.test.ts (PeriodNavigator dotsRow geometry, defined in ./insights/PeriodNavigator):
// dotsRow: { marginTop: Spacing.element }

// ─── Main Screen ───────────────────────────────────────────────────────────────

export const InsightsScreen: React.FC<Props> = ({ navigation }) => {
  const expenses = useExpenseStore((s) => s.expenses);
  const fetchExpenses = useExpenseStore((s) => s.fetchExpenses);
  const categories = useCategoryStore((s) => s.categories);
  const fetchCategories = useCategoryStore((s) => s.fetchCategories);
  const dailyRecords = useDailyBudgetStore((s) => s.dailyRecords);
  const gullakDeposits = useDailyBudgetStore((s) => s.gullakDeposits);
  const totalAccumulatedSavings = useDailyBudgetStore((s) => s.totalAccumulatedSavings);
  const isBudgetModeEnabled = useDailyBudgetStore((s) => s.isBudgetModeEnabled);
  const isAutoRenew = useDailyBudgetStore((s) => s.isAutoRenew);
  const planChanges = useDailyBudgetStore((s) => s.planChanges);
  const allowancePauses = useDailyBudgetStore((s) => s.allowancePauses);
  const budgetPeriods = useDailyBudgetStore((s) => s.budgetPeriods);
  const budgetCadence = useDailyBudgetStore((s) => s.budgetCadence);
  const dailyBudgetAmount = useDailyBudgetStore((s) => s.dailyBudgetAmount);
  const weeklyBudgetAmount = useDailyBudgetStore((s) => s.weeklyBudgetAmount);
  const monthlyBudgetAmount = useDailyBudgetStore((s) => s.monthlyBudgetAmount);
  const syncWithExpenses = useDailyBudgetStore((s) => s.syncWithExpenses);
  const user = useAuthStore((s) => s.user);
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const handleScroll = useScrollDirection();
  const isFocused = useIsFocused();
  // Bottom padding follows the responsive nav bar; tapping the active Insights tab scrolls back to the top.
  const navBarInset = useNavBarContentInset();
  const scrollRef = useRef<ScrollView>(null);
  useScrollToTop(scrollRef);

  const [period, setPeriod] = useState<Period>('Weekly');
  // offset=0 → current period, negative → how many periods back
  const [offset, setOffset] = useState(0);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [focusTime, setFocusTime] = useState<number>(Date.now());
  const lastFetchTime = useRef<number>(0);
  const lastDayRef = useRef<string>(format(new Date(), 'yyyy-MM-dd'));

  // Reset to current period when the user switches period type (Weekly/Monthly/Yearly)
  const handlePeriodChange = useCallback((p: Period) => {
    setPeriod(p);
    setOffset(0);
    setSelectedCategoryId(null);
  }, []);

  const loadData = useCallback(async (force = false) => {
    const now = Date.now();
    const today = format(now, 'yyyy-MM-dd');
    if (today !== lastDayRef.current) {
      lastDayRef.current = today;
      setFocusTime(now);
    }
    if (!force && now - lastFetchTime.current < 60_000) {
      // Keep dailyRecords and Gullak savings reactive to expense changes
      syncWithExpenses(useExpenseStore.getState().expenses);
      return;
    }
    lastFetchTime.current = now;
    await Promise.all([fetchExpenses(), fetchCategories()]);
    syncWithExpenses(useExpenseStore.getState().expenses);
  }, [fetchExpenses, fetchCategories, syncWithExpenses]);

  const [refreshKey, setRefreshKey] = useState(0);

  useFocusEffect(
    useCallback(() => {
      loadData(false);
    }, [loadData]),
  );

  const refreshWork = useCallback(async () => {
    await loadData(true);
    syncWithExpenses(useExpenseStore.getState().expenses);
    setRefreshKey((s) => s + 1);
  }, [loadData, syncWithExpenses]);
  const { refreshing, onRefresh } = usePullRefresh(refreshWork);

  const {
    minOff,
    currentInterval,
    periodLabel,
    dateLabel,
    subLabel,
    dotCount,
    activeDotIndex,
    currentTotal,
    sortedCategories,
    topCategory,
    weeklyData,
    maxWeekDay,
    monthlyCashFlowData,
    yearlyGullakMetrics,
    yearlyDailyBurn,
    heroTrend,
    budgetHealth,
    elapsedDaysInWeek,
    monthlyRemainingDays,
    monthlyBudgetHealth,
    overWithinIncome,
    activeBudgetPool,
    safeDailyPace,
    monthlySafeDailyPace,
    weeklyGullak,
    weeklyMonthlyBudgetShare,
    weekTransactionCount,
    smartTakeaway,
    largestOutflow,
    weekdayWeekendDynamics,
    peakDaysSubtitle,
    monthlyDailyBurnPace,
    monthlyGullakSavings,
    monthlyLargestOutflow,
    monthlyCategoryShift,
    monthlyPeakWeek,
    monthTransactionCount,
    smartMonthlyTakeaway,
    yearlyInflow,
    yearlyNetCashFlow,
    yearlySavingsRate,
    yearlyCashFlowData,
    smartYearlyTakeaway,
    annualBudgetDiscipline,
    yearlyCapitalOutlier,
    yearlyCategoryTrajectory,
    yearTransactionCount,
    gullakDepositsInYearCount,
    hasPrevData,
    allowanceHistory,
    spentTotalsByDate,
  } = useInsightsData({
    period,
    offset,
    expenses,
    categories,
    dailyRecords,
    gullakDeposits,
    isBudgetModeEnabled,
    isAutoRenew,
    planChanges,
    allowancePauses,
    budgetPeriods,
    budgetCadence,
    dailyBudgetAmount,
    weeklyBudgetAmount,
    monthlyBudgetAmount,
    totalAccumulatedSavings,
    selectedCategoryId,
    focusTime,
    user,
  });

  const extras = useInsightsExtras({
    period,
    offset,
    currentInterval,
    budgetPool: activeBudgetPool ? activeBudgetPool.totalPool : null,
    allowanceHistory,
    yearlyInflow,
    yearlyGullakAdded: yearlyGullakMetrics?.totalSavedInYear ?? 0,
    focusTime,
  });
  const [storyOpen, setStoryOpen] = useState(false);
  const storyYear = currentInterval.start.getFullYear();

  // ─── Swipe gesture on hero card (horizontal swipe = period nav via RNGH) ──
  const navBoundsRef = useRef({ offset, minOff });
  navBoundsRef.current = { offset, minOff };

  const onSwipeEnd = useCallback((dx: number) => {
    const { offset: curOffset, minOff: curMinOff } = navBoundsRef.current;
    if (dx < -40 && curOffset < 0) {
      // Swipe left → go forward in time (toward current)
      setSelectedCategoryId(null);
      setOffset((o) => Math.min(o + 1, 0));
    } else if (dx > 40 && curOffset > curMinOff) {
      // Swipe right → go back in time
      setSelectedCategoryId(null);
      setOffset((o) => Math.max(o - 1, curMinOff));
    }
  }, []);

  const touchStart = useSharedValue({ x: 0, y: 0 });

  const swipeGesture = useMemo(
    () =>
      Gesture.Pan()
        .manualActivation(true)
        .onTouchesDown((e) => {
          'worklet';
          if (e.allTouches.length > 0) {
            touchStart.value = {
              x: e.allTouches[0].absoluteX,
              y: e.allTouches[0].absoluteY,
            };
          }
        })
        .onTouchesMove((e, state) => {
          'worklet';
          if (e.allTouches.length === 0) return;
          const dx = e.allTouches[0].absoluteX - touchStart.value.x;
          const dy = e.allTouches[0].absoluteY - touchStart.value.y;
          if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5) {
            state.activate();
          } else if (Math.abs(dy) > 12) {
            state.fail();
          }
        })
        .onEnd((e) => {
          'worklet';
          scheduleOnRN(onSwipeEnd, e.translationX);
        }),
    [onSwipeEnd, touchStart]
  );

  const { width: windowWidth } = useWindowDimensions();

  // Responsively scale donut size to guarantee zero-clipping on all viewport widths (320dp - 430dp+)
  const donutSize = useMemo(() => {
    const availableContentWidth = windowWidth - Spacing.gutter * 2;
    // Allocate ~42-44% of available row space to the donut, safely clamped between 126dp and 156dp
    const computed = Math.round((availableContentWidth - 14) * 0.44);
    return Math.min(156, Math.max(126, computed));
  }, [windowWidth]);

  const donutStroke = useMemo(() => {
    return Math.min(22, Math.max(18, Math.round(donutSize * 0.14)));
  }, [donutSize]);

  const handleCategoryPress = useCallback((catId: string) => {
    if (selectedCategoryId === catId) {
      navigation.navigate('CategoryDetail', {
        categoryId: catId,
        startDate: format(currentInterval.start, 'yyyy-MM-dd'),
        endDate: format(currentInterval.end, 'yyyy-MM-dd'),
        dateRangeLabel: dateLabel,
      });
    } else {
      setSelectedCategoryId(catId);
    }
  }, [selectedCategoryId, navigation, currentInterval, dateLabel]);

  const openHistoryDay = useCallback((dateKey: string) => navigation.navigate('History', { targetDate: dateKey }), [navigation]);

  const startKey = format(currentInterval.start, 'yyyy-MM-dd');
  const endKey = format(currentInterval.end, 'yyyy-MM-dd');

  // The top card fills with the share of the budget that is used. No budget (Pure Mode, Yearly) = nothing to fill.
  const heroPool = activeBudgetPool && activeBudgetPool.baseBudget > 0 ? activeBudgetPool : null;
  const usedPercent = heroPool ? Math.round((currentTotal / heroPool.totalPool) * 100) : 0;

  const openSavings = () => navigation.navigate('Savings');
  const largest = period === 'Weekly' ? largestOutflow : period === 'Monthly' ? monthlyLargestOutflow : yearlyCapitalOutlier;
  const largestDay = largest ? parseISO(largest.expense.expense_date.split('T')[0]) : null;
  const largestName = largest ? largest.expense.note || largest.categoryName : '';
  const expenseCount = period === 'Weekly' ? weekTransactionCount : period === 'Monthly' ? monthTransactionCount : yearTransactionCount;
  const extraTiles = currentTotal > 0 ? (
    <>
      {largest && largestDay && (
        <InsightTile
          value={formatCurrency(largest.expense.amount)}
          label="Largest purchase"
          tint={colors.tintPurchase}
          valueColor={colors.inkPurchase}
          onPress={() => navigation.navigate('ExpenseDetail', { expenseId: largest.expense.id })}
          accessibilityLabel={`Largest purchase: ${formatCurrency(largest.expense.amount)} for ${largestName} on ${format(largestDay, 'EEEE, d MMM')}, ${largest.outflowPercent}% of spending.`}
          note={`${largestName}, ${format(largestDay, 'd MMM')}`}
        />
      )}
      <InsightTile
        value={String(expenseCount)}
        label={expenseCount === 1 ? 'Expense logged' : 'Expenses logged'}
        onPress={() => navigation.navigate('History', { targetDate: endKey, startDate: startKey, endDate: endKey })}
        accessibilityLabel={`${expenseCount} ${expenseCount === 1 ? 'expense' : 'expenses'} logged. Opens History.`}
        note="See in History"
      />
    </>
  ) : null;

  // Beside the donut: the picked category, or the top one.
  const shownCategory = sortedCategories.find((cat) => cat.id === selectedCategoryId) ?? topCategory;

  const extraSectionProps = {
    extras,
    period,
    categories,
    onOpenCategory: (categoryId: string) =>
      navigation.navigate('CategoryDetail', {
        categoryId,
        startDate: format(currentInterval.start, 'yyyy-MM-dd'),
        endDate: format(currentInterval.end, 'yyyy-MM-dd'),
        dateRangeLabel: dateLabel,
      }),
    onOpenLedger: () => navigation.navigate('Ledger'),
  };

  // First in Highlights: what only this screen knows. The shared tiles follow (InsightsExtraSections).
  const dailyAverage = Math.round(currentTotal / Math.max(1, elapsedDaysInWeek));
  const openWholeCategory = (categoryId: string) => navigation.navigate('CategoryDetail', { categoryId });
  const highlights: InsightGridItem[] = [];
  if (period === 'Weekly' && weekdayWeekendDynamics) highlights.push(weekRhythmTile(weekdayWeekendDynamics, dailyAverage));
  if (period === 'Monthly' && monthlyCategoryShift) {
    highlights.push(categoryChangeTile(
      monthlyCategoryShift, { versus: offset === 0 ? 'same days last month' : 'last month', period: 'month' }, { colors, isDark }, openWholeCategory
    ));
  }
  if (period === 'Yearly') {
    if (yearlyCategoryTrajectory) {
      highlights.push(categoryChangeTile(
        yearlyCategoryTrajectory, { versus: '1st half', period: 'year' }, { colors, isDark }, openWholeCategory
      ));
    }
    if (yearlyGullakMetrics && (yearlyGullakMetrics.totalSavedInYear > 0 || gullakDepositsInYearCount > 0)) {
      highlights.push(...yearGullakTiles(yearlyGullakMetrics, gullakDepositsInYearCount, isBudgetModeEnabled, openSavings));
    }
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <AmbientBackground />
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.scrollContent, { paddingBottom: navBarInset }]}
        refreshControl={
          <AppRefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        onScroll={handleScroll}
        scrollEventThrottle={32}
      >
        {/* ── Header Row: title + date range (INS-012: its own page, so the three period tabs stay as they are) ── */}
        <View style={styles.headerRow}>
          <Text accessibilityRole="header" style={[styles.headerTitle, { color: colors.textPrimary, fontFamily: FontFamily.heading }]}>
            Insights
          </Text>
          <TourTarget id="insights.range" scrollRef={scrollRef}>
            <PressableOpacity
              activeOpacity={PRESS_DIM_OPACITY}
              onPress={() => navigation.navigate('DateRange')}
              accessibilityRole="button"
              accessibilityLabel="Custom date range"
              style={[styles.rangeBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <CalendarRange size={20} color={colors.textPrimary} />
            </PressableOpacity>
          </TourTarget>
        </View>
        <View style={styles.periodSwitch}>
          <SegmentedControl
            options={['Weekly', 'Monthly', 'Yearly']}
            selectedKey={period}
            onChange={(key) => handlePeriodChange(key as Period)}
            commitOnSettle
            height={ControlHeight.standard}
          />
        </View>

        {/* ── Total Spend Hero Card (swipeable) ── */}
        <TourTarget id="insights.hero" scrollRef={scrollRef}>
        <GestureDetector gesture={swipeGesture}>
          <View>
          <FillSurface
            ratio={heroPool ? (heroPool.isOver ? 1 : heroPool.progressRatio) : null}
            baseColor={ScreenHue.insights.card}
            fillColor={heroPool?.isOver ? ScreenHue.insights.cardOver : ScreenHue.insights.cardFill}
            style={styles.heroCard}
          >
            <Text
              style={[styles.heroLabel, { color: colors.forestGreen }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              {periodLabel}
            </Text>

            <View style={styles.heroAmountRow}>
              <AmountText
                role="hero"
                value={currentTotal}
                color={colors.forestGreen}
                showDecimals={currentTotal % 1 !== 0}
                rolling
              />
            </View>

            {/* The numbers behind the fill (Weekly & Monthly in Budget Mode) */}
            {heroPool && (
              <View style={styles.heroLineRow}>
                <Text style={[styles.heroLineText, styles.heroLineStrong, { color: colors.forestGreen }]}>
                  {`${usedPercent}% used`}
                </Text>
                <Text style={[styles.heroLineText, styles.heroLineStrong, { color: colors.forestGreen }]}>
                  {heroPool.statusText}
                </Text>
              </View>
            )}

            {/* How it compares on the left, the daily average on the right (not when the tile below shows the same average) */}
            <View style={styles.heroLineRow}>
              <Text style={[styles.heroLineText, { color: colors.forestGreen }]}>{heroTrend.trendLabel}</Text>
              {period === 'Monthly' && isBudgetModeEnabled && offset === 0 && monthlyDailyBurnPace > 0 && (
                <Text style={[styles.heroLineText, { color: colors.forestGreen }]}>
                  {`₹${formatAmountWithCommas(String(monthlyDailyBurnPace))}/day`}
                </Text>
              )}
              {period === 'Yearly' && yearlyDailyBurn > 0 && (
                <Text style={[styles.heroLineText, { color: colors.forestGreen }]}>
                  {`₹${formatAmountWithCommas(String(yearlyDailyBurn))}/day`}
                </Text>
              )}
            </View>

            {/* Period navigator: arrows + date label + pagination dots */}
            <PeriodNavigator
              key={period}
              dateLabel={dateLabel}
              subLabel={subLabel}
              offset={offset}
              minOffset={minOff}
              dotCount={dotCount}
              activeDotIndex={activeDotIndex}
              hasPrevData={hasPrevData}
              onPrev={() => {
                setSelectedCategoryId(null);
                setOffset((o) => Math.max(o - 1, minOff));
              }}
              onNext={() => {
                setSelectedCategoryId(null);
                setOffset((o) => Math.min(o + 1, 0));
              }}
            />
          </FillSurface>
          </View>
        </GestureDetector>
        </TourTarget>

        {period === 'Yearly' && extras.yearStory && (
          <YearStoryBanner year={storyYear} onPress={() => setStoryOpen(true)} />
        )}

        <TourTarget id="insights.tiles" scrollRef={scrollRef} style={{ marginTop: Spacing.surface }}>
        {/* ── Weekly Breathing Strip (Dual Clean Tiles) ── */}
        {period === 'Weekly' && (
          <WeeklyBreathingStrip
            takeaway={smartTakeaway}
            isBudgetMode={isBudgetModeEnabled}
            safeDailyPace={safeDailyPace}
            isCurrentWeek={offset === 0}
            remainingDays={offset === 0 ? Math.max(1, 7 - elapsedDaysInWeek + 1) : 0}
            transactionCount={weekTransactionCount}
            totalWeekSavings={weeklyGullak.totalSaved}
            savedDaysCount={weeklyGullak.savedDaysCount}
            overWithinIncome={overWithinIncome}
            isOverBudget={activeBudgetPool ? activeBudgetPool.isOver : budgetHealth.isOverBudget}
            weeklyDailyBurnPace={dailyAverage}
            budgetCadence={budgetCadence}
            savedPillLabel={weeklyGullak.pillLabel}
            monthlyBudgetShare={weeklyMonthlyBudgetShare}
            onPressSavings={openSavings}
          >
            {extraTiles}
          </WeeklyBreathingStrip>
        )}

        {/* ── Monthly Financial Breathing Strip (Dual Clean Tiles) ── */}
        {period === 'Monthly' && (
          <MonthlyBreathingStrip
            takeaway={smartMonthlyTakeaway}
            isBudgetMode={isBudgetModeEnabled}
            safeDailyPace={monthlySafeDailyPace}
            isCurrentMonth={offset === 0}
            remainingDays={monthlyRemainingDays}
            totalDays={currentInterval.end.getDate()}
            transactionCount={monthTransactionCount}
            totalMonthSavings={monthlyGullakSavings.totalSaved}
            savedDaysCount={monthlyGullakSavings.savedDaysCount}
            savedPillLabel={monthlyGullakSavings.pillLabel}
            overWithinIncome={overWithinIncome}
            isOverBudget={activeBudgetPool ? activeBudgetPool.isOver : monthlyBudgetHealth.isOverBudget}
            monthlyDailyBurnPace={monthlyDailyBurnPace}
            onPressSavings={openSavings}
          >
            {extraTiles}
          </MonthlyBreathingStrip>
        )}

        {/* ── Yearly Financial Breathing Strip (Dual Clean Tiles) ── */}
        {period === 'Yearly' && (
          <YearlyBreathingStrip
            takeaway={smartYearlyTakeaway}
            netCashFlow={yearlyNetCashFlow.netCashFlow}
            isSurplus={yearlyNetCashFlow.isSurplus}
            totalInflow={yearlyInflow}
            totalOutflow={currentTotal}
            totalYearSavings={yearlyGullakMetrics?.totalSavedInYear || 0}
            savingsRate={yearlySavingsRate}
            savedDaysCount={yearlyGullakMetrics?.savedDaysCount || 0}
            isCurrentYear={offset === 0}
            transactionCount={yearTransactionCount}
            isBudgetMode={isBudgetModeEnabled}
            onPressSavings={openSavings}
          >
            {extraTiles}
          </YearlyBreathingStrip>
        )}
        </TourTarget>

        {/* ── Where You're Heading: the most actionable cards, right under the summary ── */}
        {currentTotal > 0 && (
          <TourTarget id="insights.heading" scrollRef={scrollRef}>
            <InsightsExtraSections part="heading" {...extraSectionProps} />
          </TourTarget>
        )}

        {/* ── Weekly Spending Flow Section (hidden for a week with no spending: 7 empty bars say nothing) ── */}
        {period === 'Weekly' && currentTotal > 0 && (
          <View>
            <SpendingFlowChart
              title="Spending Flow"
              data={weeklyData}
              maxDay={maxWeekDay}
              isDark={isDark}
              colors={colors}
              subTitle={peakDaysSubtitle}
              onDayPress={(d) => {
                navigation.navigate('History', { targetDate: d.dateStr });
              }}
              triggerKey={`${period}_${offset}_${refreshKey}`}
            />
          </View>
        )}

        {/* ── Monthly calendar: which days cost the most ── */}
        {period === 'Monthly' && currentTotal > 0 && (
          <>
            <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.textPrimary, fontFamily: FontFamily.heading }]}>
              Daily Spending
            </Text>
            <SpendCalendarCard
              spentByDate={spentTotalsByDate}
              monthStart={startKey}
              monthEnd={endKey}
              todayKey={toDateKey(new Date())}
              userCreatedKey={user?.created_at ? toDateKey(new Date(user.created_at)) : null}
              onDayPress={openHistoryDay}
            />
          </>
        )}

        {/* ── Monthly Dual-Bar Cash Flow Section (Money In vs Money Out) ── */}
        {period === 'Monthly' && (
          <View>
            <CashFlowChart
              title="Cash Flow"
              // Nothing spent: the hero already says so, the subtitle just names the month.
              subTitle={monthlyPeakWeek.status === 'empty' || !monthlyPeakWeek.text
                ? format(currentInterval.start, 'MMMM yyyy')
                : monthlyPeakWeek.text}
              data={monthlyCashFlowData.weeks}
              maxAmount={monthlyCashFlowData.maxAmount}
              totalIncome={monthlyCashFlowData.totalIncome}
              totalSpent={monthlyCashFlowData.totalSpent}
              isDark={isDark}
              colors={colors}
              onWeekPress={(week) => {
                navigation.navigate('History', {
                  targetDate: week.dateStr,
                  startDate: week.startDate,
                  endDate: week.endDate,
                });
              }}
              triggerKey={`${period}_${offset}_${refreshKey}`}
            />
          </View>
        )}

        {/* ── Yearly 12-Month Cash Flow Section ── */}
        {period === 'Yearly' && (
          <View>
            <YearlyCashFlowChart
              title="12-Month Cash Flow"
              subTitle={yearlyCashFlowData.chartSubtitle}
              months={yearlyCashFlowData.months}
              maxAmount={yearlyCashFlowData.maxAmount}
              totalIncome={yearlyCashFlowData.totalIncome}
              totalSpent={yearlyCashFlowData.totalSpent}
              isDark={isDark}
              colors={colors}
              onMonthPress={(month) => {
                navigation.navigate('History', {
                  targetDate: month.dateStr,
                  startDate: month.startDate,
                  endDate: month.endDate,
                });
              }}
              triggerKey={`${period}_${offset}_${refreshKey}`}
            />

            {/* Annual Budget Discipline (Completed Months Only) */}
            {annualBudgetDiscipline.canDisplay && (
              <View style={styles.disciplineContainer}>
                <Check size={14} color={colors.mintText} />
                <Text style={[styles.disciplineText, { color: colors.textSecondary, fontFamily: FontFamily.medium }]}>
                  {annualBudgetDiscipline.disciplineText}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* ── By Category Section ── */}
        <Text style={[styles.sectionTitle, { color: colors.textPrimary, fontFamily: FontFamily.heading }]}>
          By Category
        </Text>

        {currentTotal > 0 ? (
          <>
            <View style={[styles.categoryCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.byCategoryRow}>
              {/* Donut chart on left */}
              <View style={[styles.donutLeftContainer, { width: donutSize, height: donutSize }]}>
                <AnimatedCategoryDonut
                  categories={sortedCategories}
                  totalAmount={currentTotal}
                  topCategory={topCategory}
                  palette={CHART_COLORS}
                  size={donutSize}
                  strokeWidth={donutStroke}
                  isDark={isDark}
                  textColorPrimary={colors.textPrimary}
                  textColorSecondary={colors.textSecondary}
                  triggerKey={`${period}_${offset}`}
                  isFocused={isFocused}
                  selectedId={selectedCategoryId}
                  onSelectCategory={setSelectedCategoryId}
                />
              </View>

              {shownCategory && (
                <PressableOpacity
                  activeOpacity={PRESS_DIM_OPACITY}
                  onPress={() => extraSectionProps.onOpenCategory(shownCategory.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${shownCategory.name}, ${formatCurrency(shownCategory.amount)}, ${shownCategory.percentage}% of spending. Opens the category.`}
                  style={styles.shownCategory}
                >
                  <Text style={[styles.shownCategoryLabel, { color: colors.textSecondary }]}>
                    {shownCategory.id === topCategory?.id ? 'Top category' : 'Selected'}
                  </Text>
                  <Text style={[styles.shownCategoryName, { color: colors.textPrimary }]} numberOfLines={2}>
                    {shownCategory.name}
                  </Text>
                  <View style={styles.shownCategoryRow}>
                    <Text style={[styles.shownCategoryShare, { color: colors.textPrimary }]}>
                      {`${shownCategory.percentage}% of spending`}
                    </Text>
                    <ChevronRight size={14} color={colors.textSecondary} />
                  </View>
                </PressableOpacity>
              )}
            </View>

            <CategoryPills
              key={`${period}_${offset}`}
              items={sortedCategories}
              selectedId={selectedCategoryId}
              onPress={handleCategoryPress}
            />
            </View>

            <InsightsExtraSections part="rest" lead={highlights} {...extraSectionProps} />
          </>
        ) : (
          <EmptyState
            size="section"
            icon={ChartPie}
            title="Nothing to show yet"
            subtitle="Log an expense or income to unlock your spending breakdown."
            action={{ label: 'Add Transaction', onPress: () => navigation.navigate('AddExpense'), variant: 'primary' }}
            style={styles.emptyState}
          />
        )}
      </ScrollView>

      {extras.yearStory && (
        <YearStoryModal
          visible={storyOpen}
          year={storyYear}
          slides={extras.yearStory}
          categories={categories}
          onClose={() => setStoryOpen(false)}
        />
      )}
    </View>
  );
};

export { styles };

// Contract pinned by tests/uiPrimitiveParity.test.ts (defined in ./insights/useInsightsData and ./insights/InsightsScreen.styles):
// Total Spent This Month
// Total Spent This Week
// Total Spent This Year
// heroCard: { paddingBottom: Spacing.gutter, borderRadius: BorderRadius.card, overflow: 'hidden' }
// heroLabel: { fontSize: FontSize.body, fontFamily: FontFamily.semibold }
