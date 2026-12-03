import React, { useMemo, useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
} from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { EmptyState } from '../components/ui/EmptyState';
import Receipt from 'lucide-react-native/icons/receipt';
import { format } from 'date-fns/format';
import { parseISO } from 'date-fns/parseISO';
import { GradientIconBadge } from '../components/GradientIconBadge';
import { SpendingDayData, SpendingFlowChart } from '../components/SpendingFlowChart';
import { TransactionRow } from '../components/TransactionRow';
import { AmountText } from '../components/ui/AmountText';

import { RootStackParamList } from '../types';
import { useCategoryStore, OTHERS_COLOR } from '../store/categoryStore';
import { useExpenseStore, Expense } from '../store/expenseStore';
import { useTheme } from '../store/themeStore';
import { getCategoryIcon } from '../lib/iconUtils';
import { classifyTransaction, isIncomeTransaction } from '../lib/transactionUtils';
import { sumCountedSpending } from '../money/ledger';
import { isDateInBounds, UNCATEGORISED_NAME } from '../lib/insightsCommon';
import { computeCategoryMonths } from '../lib/insights/categoryMonths';
import { historyStartKey } from '../lib/insights/dateRange';
import { formatCurrency } from '../lib/formatters';
import { toDateKey } from '../money/dateKeys';
import { useAuthStore } from '../store/authStore';
import { Spacing, BorderRadius, FontSize, FontFamily, LineHeight } from '../config/theme';
import { PressableOpacity } from '../components/ui/PressableOpacity';
import { PRESS_DIM_OPACITY } from '../lib/pressFeedback';

type Props = NativeStackScreenProps<RootStackParamList, 'CategoryDetail'>;

const categoryExpenseKey = (item: Expense): string => item.id;

/** Insights groups spending that has no category under the id 'others'. It is not a saved category. */
const UNCATEGORISED = { id: 'others', name: UNCATEGORISED_NAME, icon: 'IndianRupee', color: OTHERS_COLOR };

interface CategoryExpenseItemProps {
  item: Expense;
  category: ReturnType<typeof useCategoryStore.getState>['categories'][number] | undefined;
  colors: ReturnType<typeof useTheme>['colors'];
  isDark: boolean;
  onPress: (id: string) => void;
}

const CategoryExpenseItem: React.FC<CategoryExpenseItemProps> = React.memo(({
  item,
  category,
  colors,
  isDark,
  onPress,
}) => {
  const isIncome = isIncomeTransaction(item);
  const handlePress = useCallback(() => onPress(item.id), [onPress, item.id]);
  return (
    <TransactionRow
      expense={item}
      category={category}
      isIncome={isIncome}
      colors={colors}
      isDark={isDark}
      onPress={handlePress}
    />
  );
});

export const CategoryDetailScreen: React.FC<Props> = ({ route, navigation }) => {
  const { categoryId } = route.params;
  // The dates the page opened with, until a month of the chart is tapped.
  const [pickedMonth, setPickedMonth] = useState<SpendingDayData | null>(null);
  const startDate = pickedMonth?.startDate ?? route.params.startDate;
  const endDate = pickedMonth?.endDate ?? route.params.endDate;
  const dateRangeLabel = pickedMonth ? format(parseISO(pickedMonth.dateStr), 'MMMM yyyy') : route.params.dateRangeLabel;
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const categories = useCategoryStore((s) => s.categories);
  const fetchCategories = useCategoryStore((s) => s.fetchCategories);
  const expenses = useExpenseStore((s) => s.expenses);
  const fetchExpenses = useExpenseStore((s) => s.fetchExpenses);
  const userCreatedAt = useAuthStore((s) => s.user?.created_at);

  useFocusEffect(
    useCallback(() => {
      fetchCategories();
      fetchExpenses();
    }, [fetchCategories, fetchExpenses]),
  );

  const isUncategorised = categoryId === UNCATEGORISED.id;
  const savedCategory = categories.find((c) => c.id === categoryId);
  const category = useMemo(
    () => savedCategory ?? (isUncategorised ? (UNCATEGORISED as NonNullable<typeof savedCategory>) : undefined),
    [savedCategory, isUncategorised]
  );
  const CategoryIcon = getCategoryIcon(category?.icon || '');
  const categoryColor = category?.color || '#ADEBB3';

  // Same rows as the Insights "Uncategorised" slice: spending only, not every row without a category.
  const allCategoryExpenses = useMemo(() =>
    expenses
      .filter((e) => (isUncategorised ? !e.category_id && classifyTransaction(e) === 'spending' : e.category_id === categoryId))
      .sort((a, b) => b.expense_date.localeCompare(a.expense_date)),
  [expenses, categoryId, isUncategorised]);

  const categoryExpenses = useMemo(() => {
    if (!startDate || !endDate) return allCategoryExpenses;
    return allCategoryExpenses.filter((e) => {
      const cleanDate = toDateKey(e.expense_date);
      return cleanDate ? isDateInBounds(cleanDate, startDate, endDate) : false;
    });
  }, [allCategoryExpenses, startDate, endDate]);

  // The last 6 months up to the dates the page opened with (INS-013). Tapping a month does not move the window.
  const todayKey = toDateKey(new Date());
  const windowEnd = route.params.endDate ?? todayKey;
  const chart = useMemo(() => {
    const historyStart = historyStartKey(expenses, userCreatedAt ? toDateKey(new Date(userCreatedAt)) : null, todayKey);
    const result = computeCategoryMonths(allCategoryExpenses, windowEnd, todayKey, historyStart);
    return result && {
      average: result.average,
      bars: result.months.map((m): SpendingDayData => ({
        day: format(parseISO(m.start), 'MMM'),
        dateStr: m.start,
        startDate: m.start,
        endDate: m.end,
        amount: m.amount,
        line: result.average ?? 0,
      })),
    };
  }, [expenses, allCategoryExpenses, userCreatedAt, windowEnd, todayKey]);

  const totalSpent = useMemo(
    () => sumCountedSpending(categoryExpenses),
    [categoryExpenses, category]
  );

  const handleExpensePress = useCallback((id: string) => {
    navigation.navigate('ExpenseDetail', { expenseId: id });
  }, [navigation]);

  const renderItem = useCallback(({ item }: { item: Expense }) => (
    <CategoryExpenseItem
      item={item}
      category={category}
      colors={colors}
      isDark={isDark}
      onPress={handleExpensePress}
    />
  ), [category, colors, isDark, handleExpensePress]);

  // Rows only re-render when data or this value changes, so list every non-data input of renderItem.
  const listExtraData = useMemo(() => ({ category, colors, isDark }), [category, colors, isDark]);

  if (!category) {
    return (
      <View style={[styles.notFound, { paddingTop: insets.top, backgroundColor: colors.background }]}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <Text style={[styles.notFoundText, { color: colors.textSecondary, fontFamily: FontFamily.medium }]}>
          Category not found
        </Text>
        <PressableOpacity activeOpacity={PRESS_DIM_OPACITY} onPress={() => navigation.goBack()} style={[styles.notFoundBack, { backgroundColor: colors.mint }]}>
          <Text style={[styles.notFoundBackText, { color: colors.forestGreen, fontFamily: FontFamily.bold }]}>
            Go Back
          </Text>
        </PressableOpacity>
      </View>
    );
  }

  const header = (
    <>
      <View style={[styles.summaryCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.summaryText}>
          <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>
            {dateRangeLabel ?? 'All time'}
          </Text>
          <AmountText role="hero" value={totalSpent} color={colors.textPrimary} showDecimals={totalSpent % 1 !== 0} rolling />
          <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>
            {`Spent in ${categoryExpenses.length} ${categoryExpenses.length === 1 ? 'transaction' : 'transactions'}`}
          </Text>
        </View>
        <GradientIconBadge size={56} color={categoryColor} isDark={isDark}>
          {({ iconColor }) => <CategoryIcon size={26} color={iconColor} strokeWidth={2.2} />}
        </GradientIconBadge>
      </View>

      {chart && (
        <SpendingFlowChart
          title={`Last ${chart.bars.length} months`}
          subTitle="Tap a month to open it"
          data={chart.bars}
          maxDay={pickedMonth}
          lineLabel={chart.average !== null && chart.average > 0 ? `${formatCurrency(Math.round(chart.average))} a month on average` : null}
          isDark={isDark}
          colors={colors}
          // Tap the picked month again to go back to the dates the page opened with.
          onDayPress={(m) => setPickedMonth((cur) => (cur?.dateStr === m.dateStr ? null : m))}
        />
      )}

      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.textPrimary, fontFamily: FontFamily.heading }]}>
        Transactions
      </Text>
    </>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top, backgroundColor: colors.background }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      {/* Header */}
      <ScreenHeader
        inset={false}
        title={category.name}
      />

      <FlashList
        data={categoryExpenses}
        keyExtractor={categoryExpenseKey}
        renderItem={renderItem}
        extraData={listExtraData}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <EmptyState
            size="section"
            icon={Receipt}
            title="No transactions yet"
            subtitle={dateRangeLabel ? `Nothing in this category for ${dateRangeLabel}.` : 'Transactions in this category will appear here.'}
            style={styles.emptyState}
          />
        }
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, Spacing.block) + Spacing.section }}
        // Same as before: a row added at the top shows at the top, the list does not shift.
        maintainVisibleContentPosition={{ disabled: true }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FB',
    paddingHorizontal: Spacing.gutter,
  },
  notFound: {
    flex: 1,
    backgroundColor: '#F8F9FB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notFoundText: {
    fontSize: FontSize.body,
    color: '#8A8FA3',
    marginBottom: Spacing.block,
  },
  notFoundBack: {
    backgroundColor: '#B8E0C8',
    borderRadius: BorderRadius.pill,
    paddingHorizontal: Spacing.gutter,
    paddingVertical: Spacing.group,
  },
  notFoundBackText: {
    fontSize: FontSize.body,
    color: '#1A2B4C',
  },


  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.group,
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    padding: Spacing.surface,
    marginTop: Spacing.block,
  },
  summaryText: { flex: 1, minWidth: 0, gap: Spacing.micro },
  summaryLabel: { fontSize: FontSize.bodySmall, lineHeight: LineHeight.bodySmall, fontFamily: FontFamily.medium },

  // Section
  sectionTitle: {
    fontSize: FontSize.titleMedium,
    lineHeight: LineHeight.titleMedium,
    marginTop: Spacing.section,
    marginBottom: Spacing.block,
  },

  // Empty
  emptyState: {
    marginTop: Spacing.section,
  },
});
