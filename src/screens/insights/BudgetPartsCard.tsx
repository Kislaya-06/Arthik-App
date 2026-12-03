/**
 * Under the top card, only when the budget changed inside the week / month (INS-004 point 6): one row per budget, newest
 * first, each with its own days, spending and amount.
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../../store/themeStore';
import { BorderRadius, FontFamily, FontSize, LineHeight, Spacing } from '../../config/theme';
import { formatCurrency } from '../../lib/formatters';
import type { BudgetPart } from '../../money';

const NAME: Record<BudgetPart['kind'], string> = {
  daily: 'Daily budget', weekly: 'Weekly budget', monthly: 'Monthly budget', none: 'No budget',
};

interface Props {
  title: string;
  parts: Array<BudgetPart & { label: string; isRunning: boolean }>;
}

export const BudgetPartsCard: React.FC<Props> = ({ title, parts }) => {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.textSecondary }]}>{title}</Text>
      {parts.map((p, i) => {
        const amount = p.kind === 'none' ? `${formatCurrency(p.spent)} spent` : `${formatCurrency(p.spent)} of ${formatCurrency(p.budget)}`;
        const note = p.over > 0 ? `${formatCurrency(p.over)} over` : p.isRunning && p.kind !== 'none' ? `${formatCurrency(p.left)} left` : null;
        return (
          <View
            key={`${p.kind}_${p.ranges[0].start}`}
            accessible
            accessibilityLabel={`${p.label}, ${NAME[p.kind]}: ${amount}${note ? `, ${note}` : ''}.`}
            style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderSubtle }]}
          >
            <View style={styles.side}>
              <Text style={[styles.strong, { color: colors.textPrimary }]}>{p.label}</Text>
              <Text style={[styles.small, { color: colors.textSecondary }]}>{NAME[p.kind]}</Text>
            </View>
            <View style={[styles.side, styles.right]}>
              <Text style={[styles.strong, styles.rightText, { color: colors.textPrimary }]}>{amount}</Text>
              {note && (
                <Text style={[styles.small, styles.rightText, { color: p.over > 0 ? colors.coralText : colors.textSecondary }]}>{note}</Text>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    marginTop: Spacing.surface,
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    paddingHorizontal: Spacing.row,
    paddingTop: Spacing.row,
    paddingBottom: Spacing.micro,
  },
  title: { fontSize: 13, lineHeight: LineHeight.bodySmall, fontFamily: FontFamily.medium },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.group, paddingVertical: Spacing.group },
  side: { flexShrink: 1 },
  right: { alignItems: 'flex-end' },
  rightText: { textAlign: 'right' },
  strong: { fontSize: FontSize.bodySmall, lineHeight: LineHeight.bodySmall, fontFamily: FontFamily.semibold },
  small: { fontSize: FontSize.caption, lineHeight: LineHeight.caption, fontFamily: FontFamily.medium },
});
