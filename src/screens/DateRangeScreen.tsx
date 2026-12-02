/**
 * Custom date range insights (INS-012): any start and end day. Works from the data already on the phone (OFL-001).
 * Numbers come from the money ledger and the Insights helpers; this screen only picks the days and shows them.
 */
import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import Svg, { Defs, LinearGradient, Stop, Rect } from 'react-native-svg';
import { parseISO } from 'date-fns/parseISO';
import { format } from 'date-fns/format';
import ChartPie from 'lucide-react-native/icons/chart-pie';
import Wallet from 'lucide-react-native/icons/wallet';
import IndianRupee from 'lucide-react-native/icons/indian-rupee';
import Flame from 'lucide-react-native/icons/flame';
import ShoppingBag from 'lucide-react-native/icons/shopping-bag';

import { ScreenHeader } from '../components/ui/ScreenHeader';
import { EmptyState } from '../components/ui/EmptyState';
import { AppButton } from '../components/ui/AppButton';
import { AmountText } from '../components/ui/AmountText';
import { PressableOpacity } from '../components/ui/PressableOpacity';
import { CustomDatePickerModal } from '../components/CustomDatePickerModal';
import { AnimatedCategoryDonut } from '../components/AnimatedCategoryDonut';
import { BehavioralInsightRow } from '../components/BehavioralInsightRow';
import { InsightList } from '../components/InsightList';
import { InsightsExtraSections } from './insights/InsightsExtraSections';
import { styles as insightStyles } from './insights/InsightsScreen.styles';
import { buildAllowanceHistory } from './insights/useInsightsData';
import { InsightsExtras, useInsightsWaterfall } from './insights/useInsightsExtras';
import { CHART_COLORS } from './insights/periodUtils';

import { RootStackParamList } from '../types';
import { useExpenseStore } from '../store/expenseStore';
import { useCategoryStore } from '../store/categoryStore';
import { useDailyBudgetStore } from '../store/dailyBudgetStore';
import { useAuthStore } from '../store/authStore';
import { useTheme } from '../store/themeStore';
import { Spacing, BorderRadius, FontSize, FontFamily, ControlHeight, ScreenHue, CATEGORY_PALETTE } from '../config/theme';
import { formatCurrency, round2 } from '../lib/formatters';
import { getCategoryIcon } from '../lib/iconUtils';
import { PRESS_DIM_OPACITY } from '../lib/pressFeedback';
import { toDateKey } from '../money/dateKeys';
import { allowanceForActiveDays } from '../money/budgetAllowance';
import { buildLedgerEntries, spendingTotalsByDateKey, sumKindBetweenDateKeys } from '../money/ledger';
import { summarizeScope } from '../lib/moneyWaterfall';
import { computeLargestSingleOutflow } from '../lib/weeklyInsightsUtils';
import { computeMonthlyGullakSavings } from '../lib/monthlyInsightsUtils';
import { computeNoSpendDays, computeSmallLeaks, computeTimeOfDay, computeTopPlaces } from '../lib/insights/habits';
import { computeSplitSummary, computeGullakSources } from '../lib/insights/moneyFlows';
import { dustyColor } from '../lib/colorUtils';
import {
  RANGE_PRESETS, RangePreset, historyStartKey, presetRange, computeRangeSummary,
} from '../lib/insights/dateRange';

type Props = NativeStackScreenProps<RootStackParamList, 'DateRange'>;

const dayLabel = (key: string) => format(parseISO(key), 'd MMM yyyy');
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const DateRangeScreen: React.FC<Props> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const expenses = useExpenseStore((s) => s.expenses);
  const isExpensesLoaded = useExpenseStore((s) => s.isExpensesLoaded);
  const categories = useCategoryStore((s) => s.categories);
  const dailyRecords = useDailyBudgetStore((s) => s.dailyRecords);
  const gullakDeposits = useDailyBudgetStore((s) => s.gullakDeposits);
  const budgetPeriods = useDailyBudgetStore((s) => s.budgetPeriods);
  const planChanges = useDailyBudgetStore((s) => s.planChanges);
  const allowancePauses = useDailyBudgetStore((s) => s.allowancePauses);
  const isBudgetModeEnabled = useDailyBudgetStore((s) => s.isBudgetModeEnabled);
  const isAutoRenew = useDailyBudgetStore((s) => s.isAutoRenew);
  const budgetCadence = useDailyBudgetStore((s) => s.budgetCadence);
  const dailyBudgetAmount = useDailyBudgetStore((s) => s.dailyBudgetAmount);
  const weeklyBudgetAmount = useDailyBudgetStore((s) => s.weeklyBudgetAmount);
  const monthlyBudgetAmount = useDailyBudgetStore((s) => s.monthlyBudgetAmount);
  const userCreatedAt = useAuthStore((s) => s.user?.created_at);

  const todayKey = toDateKey(new Date());
  const userCreatedKey = userCreatedAt ? toDateKey(new Date(userCreatedAt)) : null;
  const historyStart = useMemo(
    () => historyStartKey(expenses, userCreatedKey, todayKey),
    [expenses, userCreatedKey, todayKey]
  );

  // A preset is kept as a preset, so it still ends today after midnight.
  const [selection, setSelection] = useState<{ preset: RangePreset } | { start: string; end: string }>({ preset: 'last30' });
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);

  const { start, end } = 'preset' in selection ? presetRange(selection.preset, todayKey, historyStart) : selection;
  const activePreset = 'preset' in selection ? selection.preset : null;
  const rangeLabel = start === end ? dayLabel(start) : `${dayLabel(start)} – ${dayLabel(end)}`;

  const summary = useMemo(
    () => computeRangeSummary(expenses, start, end, historyStart),
    [expenses, start, end, historyStart]
  );

  const slices = useMemo(
    () =>
      summary.categories.map((c, index) => {
        const cat = categories.find((x) => x.id === c.id);
        return {
          id: c.id,
          name: cat?.name || (c.id === 'others' ? 'Others' : 'Unknown'),
          amount: c.amount,
          percentage: summary.total > 0 ? Math.round((c.amount / summary.total) * 100) : 0,
          color: cat?.color || CHART_COLORS[index % CHART_COLORS.length],
          canOpen: !!cat || c.id === 'others',
        };
      }),
    [summary, categories]
  );

  const income = useMemo(
    () => sumKindBetweenDateKeys(buildLedgerEntries(expenses), 'income', start, end),
    [expenses, start, end]
  );

  const largest = useMemo(
    () => computeLargestSingleOutflow(expenses, categories, { start: parseISO(start), end: parseISO(end) }, summary.total),
    [expenses, categories, start, end, summary.total]
  );

  // Budget and Gullak follow today's mode (GUL-002); each past day is still priced from history (INS-004).
  const budget = useMemo(() => {
    if (!isBudgetModeEnabled) return 0;
    const history = buildAllowanceHistory({
      planChanges, dailyRecords, isBudgetModeEnabled, isAutoRenew, allowancePauses,
      budgetCadence, dailyBudgetAmount, weeklyBudgetAmount, monthlyBudgetAmount,
    });
    return round2(allowanceForActiveDays(history, start, end, userCreatedKey));
  }, [planChanges, dailyRecords, isBudgetModeEnabled, isAutoRenew, allowancePauses, budgetCadence, dailyBudgetAmount, weeklyBudgetAmount, monthlyBudgetAmount, start, end, userCreatedKey, todayKey]);

  const waterfall = useInsightsWaterfall(todayKey);

  const extras = useMemo<InsightsExtras>(() => {
    const range = { start, end };
    const hasSpending = summary.total > 0;
    const gullakSources = isBudgetModeEnabled
      ? computeGullakSources(
          computeMonthlyGullakSavings(dailyRecords, gullakDeposits, { start: parseISO(start), end: parseISO(end) }, budgetPeriods).autoSaved,
          gullakDeposits,
          summarizeScope(waterfall, (d) => d >= start && d <= end).gullakDrawn,
          range
        )
      : null;
    return {
      heading: { projection: null, runway: null, gullakEta: null, isPureMode: !isBudgetModeEnabled },
      habits: {
        noSpend: hasSpending
          ? computeNoSpendDays(spendingTotalsByDateKey(buildLedgerEntries(expenses)), range, todayKey, historyStart)
          : null,
        timeOfDay: computeTimeOfDay(expenses, range),
        smallLeaks: computeSmallLeaks(expenses, range),
        topPlaces: computeTopPlaces(expenses, range),
        categoryShifts: [],
      },
      others: { split: computeSplitSummary(expenses, range, todayKey), gullakSources, bestWorst: null },
      yearStory: null,
    };
  }, [expenses, start, end, summary.total, isBudgetModeEnabled, dailyRecords, gullakDeposits, budgetPeriods, waterfall, todayKey, historyStart]);

  // The picker resets its choice when `value` changes, so it must stay the same object while it is open.
  const pickerValue = useMemo(() => parseISO(picking === 'to' ? end : start), [picking, start, end]);

  const openCategory = (categoryId: string) =>
    navigation.navigate('CategoryDetail', { categoryId, startDate: start, endDate: end, dateRangeLabel: rangeLabel });

  const prev = summary.previous;
  const comparison = !prev
    ? null
    : prev.percentChange === null
      ? `${formatCurrency(0)} spent in the ${plural(summary.days, 'day', 'days')} before`
      : prev.percentChange === 0
        ? `About the same as the ${plural(summary.days, 'day', 'days')} before (${formatCurrency(prev.total)})`
        : `${Math.abs(prev.percentChange)}% ${prev.percentChange > 0 ? 'more' : 'less'} than the ${plural(summary.days, 'day', 'days')} before (${formatCurrency(prev.total)})`;

  const dateField = (which: 'from' | 'to', label: string, value: string) => (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>{label}</Text>
      <PressableOpacity
        activeOpacity={PRESS_DIM_OPACITY}
        onPress={() => setPicking(which)}
        accessibilityRole="button"
        accessibilityLabel={`${label} date, ${dayLabel(value)}`}
        style={[styles.fieldPill, { backgroundColor: colors.inputBg, borderColor: colors.borderSubtle }]}
      >
        <Text style={[styles.fieldValue, { color: colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
          {dayLabel(value)}
        </Text>
      </PressableOpacity>
    </View>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top, backgroundColor: colors.background }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <ScreenHeader title="Date Range" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, Spacing.block) + Spacing.section }]}
      >
        <View style={styles.presets}>
          {RANGE_PRESETS.map((p) => (
            <AppButton
              key={p.key}
              label={p.label}
              accessibilityLabel={activePreset === p.key ? `${p.label}, selected` : p.label}
              size="compact"
              variant={activePreset === p.key ? 'primary' : 'secondary'}
              onPress={() => {
                setSelectedCategoryId(null);
                setSelection({ preset: p.key });
              }}
            />
          ))}
        </View>

        <View style={styles.fields}>
          {dateField('from', 'From', start)}
          {dateField('to', 'To', end)}
        </View>

        {/* The flag stays false after a failed first download, so rows already on the phone must still show. */}
        {!isExpensesLoaded && expenses.length === 0 ? (
          <ActivityIndicator style={styles.loading} color={colors.mintGreen} accessibilityLabel="Loading your entries" />
        ) : (
          <>
            <View style={[insightStyles.heroCard, styles.hero]}>
              <View style={StyleSheet.absoluteFill}>
                <Svg width="100%" height="100%">
                  <Defs>
                    <LinearGradient id="rangeGradient" x1="0%" y1="100%" x2="100%" y2="0%">
                      <Stop offset="0%" stopColor={ScreenHue.insights.from} />
                      <Stop offset="100%" stopColor={ScreenHue.insights.to} />
                    </LinearGradient>
                  </Defs>
                  <Rect width="100%" height="100%" fill="url(#rangeGradient)" />
                </Svg>
              </View>
              <Text style={insightStyles.heroLabel}>Total Spent</Text>
              <View style={insightStyles.heroAmountRow}>
                <AmountText role="hero" value={summary.total} color="#2D1E1E" showDecimals={summary.total % 1 !== 0} rolling />
              </View>
              <Text style={[insightStyles.heroProgressText, styles.heroLine]}>
                {`${plural(summary.days, 'day', 'days')}, ${plural(summary.count, 'entry', 'entries')}, ${formatCurrency(Math.round(summary.dailyAverage))}/day`}
              </Text>
              {comparison && <Text style={[insightStyles.heroProgressText, styles.heroLine]}>{comparison}</Text>}
            </View>

            <View style={styles.cards}><InsightList>
              {budget > 0 && (
                <BehavioralInsightRow
                  icon={Wallet}
                  badgeColor={colors.mintGreen}
                  title="Budget for these days"
                  headline={formatCurrency(budget)}
                  detail="Daily share of each budget"
                />
              )}
              {income > 0 && (
                <BehavioralInsightRow
                  icon={IndianRupee}
                  badgeColor={CATEGORY_PALETTE[2]}
                  title="Income"
                  headline={formatCurrency(income)}
                  detail="Added in this range"
                />
              )}
              {summary.topDay && summary.days > 1 && (
                <BehavioralInsightRow
                  icon={Flame}
                  badgeColor={CATEGORY_PALETTE[3]}
                  title="Highest day"
                  headline={formatCurrency(summary.topDay.amount)}
                  detail={format(parseISO(summary.topDay.dateKey), 'EEEE, d MMM yyyy')}
                />
              )}
              {largest && (
                <BehavioralInsightRow
                  icon={largest.categoryIcon ? getCategoryIcon(largest.categoryIcon) : ShoppingBag}
                  badgeColor={largest.categoryColor}
                  title="Largest purchase"
                  headline={largest.expense.notes || largest.categoryName}
                  value={formatCurrency(largest.expense.amount)}
                  detail={`${largest.categoryName}, ${format(parseISO(largest.expense.expense_date.split('T')[0]), 'd MMM yyyy')}`}
                  pillText={largest.shouldShowPill ? `${largest.outflowPercent}% of range` : null}
                  onPress={() => navigation.navigate('ExpenseDetail', { expenseId: largest.expense.id! })}
                />
              )}
            </InsightList></View>

            {summary.total > 0 ? (
              <>
                <Text accessibilityRole="header" style={[insightStyles.sectionTitle, { color: colors.textPrimary, fontFamily: FontFamily.heading }]}>
                  By Category
                </Text>
                <View style={styles.donut}>
                  <AnimatedCategoryDonut
                    categories={slices}
                    totalAmount={summary.total}
                    topCategory={slices[0] ?? null}
                    palette={CHART_COLORS}
                    size={156}
                    strokeWidth={22}
                    isDark={isDark}
                    textColorPrimary={colors.textPrimary}
                    textColorSecondary={colors.textSecondary}
                    triggerKey={`${start}_${end}`}
                    isFocused
                    selectedId={selectedCategoryId}
                    onSelectCategory={setSelectedCategoryId}
                  />
                </View>
                <View style={insightStyles.legendGrid}>
                  {slices.map((s) => (
                    <PressableOpacity
                      activeOpacity={PRESS_DIM_OPACITY}
                      key={s.id}
                      disabled={!s.canOpen}
                      onPress={() => openCategory(s.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`${s.name}, ${formatCurrency(s.amount)}, ${s.percentage}%`}
                      style={[insightStyles.legendItem, { opacity: !selectedCategoryId || selectedCategoryId === s.id ? 1 : 0.35 }]}
                    >
                      <View style={[insightStyles.legendDot, { backgroundColor: dustyColor(s.color) }]} />
                      <View style={styles.legendText}>
                        <Text style={[insightStyles.legendName, { color: colors.textPrimary, fontFamily: FontFamily.semibold }]} numberOfLines={2}>
                          {s.name}
                        </Text>
                        <Text
                          style={[insightStyles.legendSubtext, { color: colors.textSecondary, fontFamily: FontFamily.medium }]}
                          numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
                        >
                          {formatCurrency(s.amount)}  {s.percentage}%
                        </Text>
                      </View>
                    </PressableOpacity>
                  ))}
                </View>
              </>
            ) : (
              <EmptyState
                size="section"
                icon={ChartPie}
                title="No spending in these dates"
                subtitle="Pick other dates to see your spending."
                action={{ label: 'Change Dates', onPress: () => setPicking('from') }}
                style={insightStyles.emptyState}
              />
            )}

            <InsightsExtraSections
              part="rest"
              period="Range"
              extras={extras}
              categories={categories}
              onOpenCategory={openCategory}
              onOpenLedger={() => navigation.navigate('Ledger')}
            />
          </>
        )}
      </ScrollView>

      <CustomDatePickerModal
        visible={picking !== null}
        title={picking === 'to' ? 'To date' : 'From date'}
        value={pickerValue}
        minDate={parseISO(picking === 'to' ? start : historyStart)}
        maxDate={parseISO(picking === 'to' ? todayKey : end)}
        onConfirm={(date) => {
          const key = toDateKey(date);
          setSelectedCategoryId(null);
          setSelection(picking === 'to' ? { start, end: key } : { start: key, end });
        }}
        onClose={() => setPicking(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: Spacing.gutter },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.element },
  fields: { flexDirection: 'row', gap: Spacing.group, marginTop: Spacing.block },
  field: { flex: 1 },
  fieldLabel: { fontSize: FontSize.caption, fontFamily: FontFamily.semibold, marginBottom: Spacing.micro },
  fieldPill: {
    height: ControlHeight.row,
    borderRadius: BorderRadius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.group,
  },
  fieldValue: { fontSize: FontSize.body, fontFamily: FontFamily.semibold },
  loading: { marginTop: Spacing.section },
  hero: { marginTop: Spacing.surface },
  heroLine: { marginTop: Spacing.element, fontFamily: FontFamily.medium },
  cards: { marginTop: Spacing.surface },
  donut: { alignItems: 'center' },
  legendText: { flex: 1 },
});
