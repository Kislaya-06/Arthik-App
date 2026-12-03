import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../store/themeStore';
import type { Expense } from '../store/expenseStore';
import type { Category } from '../store/categoryStore';
import { BorderRadius, FontFamily, FontSize, LineHeight, Spacing } from '../config/theme';
import { formatCurrency } from '../lib/formatters';
import { isIncomeTransaction } from '../lib/transactionUtils';
import type { MoreFromName } from '../lib/moreFromName';
import { TransactionRow } from './TransactionRow';

/** Expense Detail: this month's total under the same name, and the last entries. */
export const MoreFromNameCard: React.FC<{
  name: string;
  more: MoreFromName;
  categories: Category[];
  onOpen: (expenseId: string) => void;
}> = ({ name, more, categories, onOpen }) => {
  const { colors, isDark } = useTheme();
  const verb = more.recent[0] && isIncomeTransaction(more.recent[0]) ? 'added' : 'spent';
  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.borderSubtle }]}>
      <Text accessibilityRole="header" numberOfLines={2} style={[styles.title, { color: colors.textPrimary }]}>
        More from {name}
      </Text>
      <Text style={[styles.sub, { color: colors.textSecondary }]}>
        In {more.month}: {formatCurrency(more.monthTotal)} {verb}, {more.monthCount} {more.monthCount === 1 ? 'time' : 'times'}
      </Text>
      <View style={styles.rows}>
      {more.recent.map((e: Expense) => (
        <TransactionRow
          key={e.id}
          expense={e}
          category={categories.find((c) => c.id === e.category_id)}
          isIncome={isIncomeTransaction(e)}
          colors={colors}
          isDark={isDark}
          onPress={() => onOpen(e.id)}
        />
      ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  // The last row's divider hides under the card edge (it poked out past the rounded corners).
  rows: { marginBottom: -1 },
  card: { overflow: 'hidden', borderRadius: BorderRadius.card, borderWidth: 1, paddingHorizontal: Spacing.group, paddingTop: Spacing.surface, marginTop: Spacing.gutter },
  title: { fontSize: FontSize.body, lineHeight: LineHeight.body, fontFamily: FontFamily.semibold, paddingHorizontal: Spacing.micro },
  sub: { fontSize: FontSize.bodySmall, lineHeight: LineHeight.bodySmall, fontFamily: FontFamily.medium, marginTop: Spacing.nano, marginBottom: Spacing.micro, paddingHorizontal: Spacing.micro },
});
