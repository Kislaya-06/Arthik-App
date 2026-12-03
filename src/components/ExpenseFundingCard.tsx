import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../store/themeStore';
import { Spacing, BorderRadius, FontSize, FontFamily, LineHeight } from '../config/theme';
import { formatCurrency, round2 } from '../lib/formatters';
import { GradientIconBadge } from './GradientIconBadge';
import { PiggyBankCoinIcon } from './PiggyBankCoinIcon';
import { ExpenseFundingBreakdown } from '../lib/transactionFunding';
import Calendar from 'lucide-react-native/icons/calendar';
import Wallet from 'lucide-react-native/icons/wallet';

/** Where an expense was paid from: one line for each source, each fact once. */
export const ExpenseFundingCard: React.FC<{ funding: ExpenseFundingBreakdown }> = ({ funding }) => {
  const { colors, isDark } = useTheme();
  if (funding.isIncome || funding.isTransfer) return null;

  const rows = [
    funding.coveredByBudget > 0 && { key: 'b', text: `${formatCurrency(funding.coveredByBudget)} from your daily budget`, over: false, alert: false, col: '#ADEBB3', icon: (c: string) => <Calendar size={16} color={c} strokeWidth={2.2} /> },
    funding.coveredByIncome > 0 && { key: 'i', text: `${formatCurrency(funding.coveredByIncome)} paid from income`, over: funding.isOverBudget, alert: false, col: colors.mint, icon: (c: string) => <Wallet size={16} color={c} strokeWidth={2.2} /> },
    funding.coveredByGullak > 0 && { key: 'g', text: `${formatCurrency(funding.coveredByGullak)} paid from Gullak`, over: funding.isOverBudget, alert: true, col: '#ADEBB3', icon: (c: string) => <PiggyBankCoinIcon size={16} color={c} /> },
  ].filter(Boolean) as { key: string; text: string; over: boolean; alert: boolean; col: string; icon: (c: string) => React.ReactNode }[];
  // Nothing paid it, or only a part: the explanation says why ("not covered yet", "no budget on this day").
  const covered = round2(funding.coveredByBudget + funding.coveredByIncome + funding.coveredByGullak);
  const showWhy = covered < round2(funding.totalAmount);

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.borderSubtle, borderWidth: isDark ? 1 : 0 }]}>
      {rows.map((r) => (
        <View key={r.key} style={styles.row}>
          <GradientIconBadge size={32} color={r.col} isDark={isDark}>{({ iconColor }) => r.icon(iconColor)}</GradientIconBadge>
          <Text style={[styles.text, { color: r.alert ? colors.coralText : colors.textPrimary }]}>
            {r.text}
            {r.over ? <Text style={{ color: colors.coralText }}>, over budget</Text> : null}
          </Text>
        </View>
      ))}
      {showWhy ? <Text style={[styles.why, { color: funding.isOverBudget ? colors.coralText : colors.textSecondary }]}>{funding.explanation}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  card: { borderRadius: BorderRadius.card, paddingHorizontal: Spacing.surface, paddingVertical: Spacing.element, marginTop: Spacing.block },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.group, paddingVertical: Spacing.element },
  text: { flex: 1, fontSize: FontSize.bodySmall, lineHeight: LineHeight.bodySmall, fontFamily: FontFamily.semibold },
  why: { fontSize: FontSize.caption, lineHeight: LineHeight.caption, fontFamily: FontFamily.medium, paddingVertical: Spacing.element },
});
