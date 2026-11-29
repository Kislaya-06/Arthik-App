import React, { useMemo, useCallback } from 'react';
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
import Svg, { Defs, LinearGradient, Stop, Rect } from 'react-native-svg';
import { GradientIconBadge } from '../components/GradientIconBadge';
import { TransactionRow } from '../components/TransactionRow';
import { AmountText } from '../components/ui/AmountText';

import { RootStackParamList } from '../types';
import { useCategoryStore, OTHERS_COLOR } from '../store/categoryStore';
import { useExpenseStore, Expense } from '../store/expenseStore';
import { useTheme } from '../store/themeStore';
import { getCategoryIcon } from '../lib/iconUtils';
import { classifyTransaction, isIncomeTransaction } from '../lib/transactionUtils';
import { sumCountedSpending } from '../money/ledger';
import { isDateInBounds } from '../lib/insightsCommon';
import { Spacing, BorderRadius, FontSize, FontFamily, LineHeight, LetterSpacing } from '../config/theme';
import { PressableOpacity } from '../components/ui/PressableOpacity';
import { PRESS_DIM_OPACITY } from '../lib/pressFeedback';

type Props = NativeStackScreenProps<RootStackParamList, 'CategoryDetail'>;

const categoryExpenseKey = (item: Expense): string => item.id;

/** Insights groups spending that has no category under the id 'others'. It is not a saved category. */
const UNCATEGORISED = { id: 'others', name: 'Others', icon: 'IndianRupee', color: OTHERS_COLOR };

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
  const { categoryId, startDate, endDate, dateRangeLabel } = route.params;
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const categories = useCategoryStore((s) => s.categories);
  const fetchCategories = useCategoryStore((s) => s.fetchCategories);
  const expenses = useExpenseStore((s) => s.expenses);
  const fetchExpenses = useExpenseStore((s) => s.fetchExpenses);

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

  const categoryExpenses = useMemo(() =>
    expenses
      .filter((e) => {
        // Same rows as the Insights "Others" slice: spending only, not every row without a category.
        if (isUncategorised ? !!e.category_id || classifyTransaction(e) !== 'spending' : e.category_id !== categoryId) return false;
        if (startDate && endDate) {
          const cleanDate = e.expense_date?.split('T')[0]?.trim();
          return cleanDate ? isDateInBounds(cleanDate, startDate, endDate) : false;
        }
        return true;
      })
      .sort((a, b) => b.expense_date.localeCompare(a.expense_date)),
  [expenses, categoryId, isUncategorised, startDate, endDate]);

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

  return (
    <View style={[styles.container, { paddingTop: insets.top, backgroundColor: colors.background }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      {/* Header */}
      <ScreenHeader
        inset={false}
        title={category.name}
        titleAccessory={
          <GradientIconBadge size={36} color={categoryColor} isDark={isDark}>
            {({ iconColor }) => <CategoryIcon size={18} color={iconColor} strokeWidth={2.2} />}
          </GradientIconBadge>
        }
      />

      {/* Summary Card */}
      <View style={[
        styles.summaryCard,
        {
          backgroundColor: categoryColor,
          borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(0, 0, 0, 0.08)',
          borderWidth: 1,
        }
      ]}>
        {/* Gradient Overlay for 3D effect */}
        <View style={StyleSheet.absoluteFill}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="catCardGrad" x1="0%" y1="100%" x2="100%" y2="0%">
                <Stop offset="0%" stopColor="#000000" stopOpacity={0.05} />
                <Stop offset="100%" stopColor={colors.white} stopOpacity={0.3} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#catCardGrad)" />
          </Svg>
        </View>

        {/* Decorative circles from InsightsScreen */}
        <View style={styles.summaryCircle1} />
        <View style={styles.summaryCircle2} />

        <Text style={[styles.summaryLabel, { fontFamily: FontFamily.bold }]}>
          {dateRangeLabel ? `TOTAL SPENT (${dateRangeLabel.toUpperCase()})` : 'TOTAL SPENT'}
        </Text>
        <View style={styles.summaryAmountRow}>
          <AmountText
            role="hero"
            value={totalSpent}
            color="#2D1E1E"
            showDecimals={totalSpent % 1 !== 0}
            rolling
          />
        </View>
        <Text style={[styles.summaryCount, { fontFamily: FontFamily.medium }]}>
          {categoryExpenses.length}{' '}
          {categoryExpenses.length === 1 ? 'transaction' : 'transactions'}
        </Text>
      </View>

      {/* Transactions Section Header */}
      <Text style={[styles.sectionTitle, { color: colors.textPrimary, fontFamily: FontFamily.bold }]}>
        Transactions
      </Text>

      {/* List */}
      {categoryExpenses.length === 0 ? (
        <EmptyState
          size="section"
          icon={Receipt}
          title="No transactions yet"
          subtitle={dateRangeLabel ? `Nothing in this category for ${dateRangeLabel}.` : 'Transactions in this category will appear here.'}
          style={styles.emptyState}
        />
      ) : (
        <FlashList
          data={categoryExpenses}
          keyExtractor={categoryExpenseKey}
          renderItem={renderItem}
          extraData={listExtraData}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, Spacing.block) + Spacing.section }}
          // Same as before: a row added at the top shows at the top, the list does not shift.
          maintainVisibleContentPosition={{ disabled: true }}
        />
      )}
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


  // Summary Card
  summaryCard: {
    borderRadius: BorderRadius.cardLarge,
    padding: Spacing.gutter,
    marginTop: Spacing.block,
    overflow: 'hidden',
    position: 'relative',
  },
  summaryCircle1: {
    position: 'absolute',
    top: -40,
    right: -20,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  summaryCircle2: {
    position: 'absolute',
    bottom: -60,
    right: 40,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  summaryLabel: {
    fontSize: FontSize.caption,
    letterSpacing: LetterSpacing.label,
    textTransform: 'uppercase',
    color: 'rgba(60, 35, 35, 0.8)',
  },
  summaryAmountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Spacing.element,
  },
  summaryCount: {
    fontSize: FontSize.bodySmall,
    marginTop: Spacing.element,
    color: 'rgba(45, 30, 30, 0.7)',
  },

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
