/** Add Transaction: one line under the amount with what stays of the running budget, counting the amount being typed. Display only. */
import React, { useMemo } from 'react';
import { Text, StyleSheet } from 'react-native';
import { format } from 'date-fns/format';
import { useTheme } from '../store/themeStore';
import { useDailyBudgetStore } from '../store/dailyBudgetStore';
import { useMoneySnapshot } from '../hooks/useMoneySnapshot';
import { allowanceCardMoney, budgetLeftAfterTyping } from '../money/scopeMoney';
import { toDateKey } from '../money/dateKeys';
import { calculateTodayMetrics } from '../lib/budgetCalculations';
import { formatCurrency } from '../lib/formatters';
import { FontFamily, FontSize, LineHeight, Spacing } from '../config/theme';

const PERIOD = { daily: 'today', weekly: 'this week', monthly: 'this month' } as const;

interface Props {
  typedAmount: number;
  date: Date;
}

/** Nothing is drawn without a budget, or when the chosen date is outside the running budget period. */
export const BudgetLeftText: React.FC<Props> = ({ typedAmount, date }) => {
  const { colors } = useTheme();
  const snapshot = useMoneySnapshot();
  const getTodayRecord = useDailyBudgetStore((s) => s.getTodayRecord);
  const today = toDateKey(new Date());
  const money = useMemo(
    () => allowanceCardMoney(snapshot, { today, todayMetrics: calculateTodayMetrics(getTodayRecord()) }),
    [snapshot, today, getTodayRecord]
  );

  const period = money.isCadenceMode ? money.cadencePeriodSummary : null;
  const dateKey = format(date, 'yyyy-MM-dd');
  const inPeriod = dateKey >= (period?.activeStart ?? today) && dateKey <= (period?.activeEnd ?? today);
  if (!snapshot.isBudgetModeEnabled || money.budget <= 0 || !inPeriod) return null;

  const left = budgetLeftAfterTyping(money, typedAmount);
  const when = PERIOD[period ? period.cadence : 'daily'];

  return left < 0 ? (
    <Text style={[styles.line, { color: colors.coralText }]}>
      <Text style={styles.amount}>{formatCurrency(-left)}</Text>{` over ${when}'s budget`}
    </Text>
  ) : (
    <Text style={[styles.line, { color: colors.textSecondary }]}>
      <Text style={[styles.amount, { color: colors.textPrimary }]}>{formatCurrency(left)}</Text>{` left ${when}`}
    </Text>
  );
};

const styles = StyleSheet.create({
  line: {
    fontSize: FontSize.bodySmall,
    lineHeight: LineHeight.bodySmall,
    fontFamily: FontFamily.medium,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    marginHorizontal: Spacing.gutter,
  },
  amount: { fontFamily: FontFamily.semibold },
});
