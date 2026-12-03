import React from 'react';
import { View, Text } from 'react-native';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import { PressableOpacity } from '../ui/PressableOpacity';
import { PRESS_DIM_OPACITY } from '../../lib/pressFeedback';
import { formatCurrency } from '../../lib/formatters';
import { styles } from '../../screens/SavingsScreen.styles';
import type { ThemeColors } from '../../config/theme';

export interface SavingsBudgetRowProps {
  budgetCadence: string;
  /** The plan's amount for the running cadence. */
  budgetAmount: number;
  onChangeBudget: () => void;
  colors: ThemeColors;
}

/** One plain line under the Gullak card: the budget amount and the link that changes it. Never a box (ADR 0027). */
export const SavingsBudgetRow: React.FC<SavingsBudgetRowProps> = React.memo(({ budgetCadence, budgetAmount, onChangeBudget, colors }) => (
  <View style={styles.budgetRow}>
    <Text style={[styles.budgetLabel, { color: colors.textSecondary }]}>
      {budgetCadence === 'weekly' ? 'Weekly' : budgetCadence === 'monthly' ? 'Monthly' : 'Daily'} budget{' '}
      <Text style={[styles.budgetAmount, { color: colors.textPrimary }]}>{formatCurrency(budgetAmount)}</Text>
    </Text>
    <PressableOpacity
      activeOpacity={PRESS_DIM_OPACITY}
      onPress={onChangeBudget}
      hitSlop={{ top: 6, bottom: 6, left: 12, right: 12 }}
      accessibilityRole="button"
      accessibilityLabel="Change budget"
      style={styles.budgetChangeBtn}
    >
      <Text style={[styles.budgetChangeText, { color: colors.mintText }]}>Change</Text>
      <ChevronRight size={14} color={colors.mintText} strokeWidth={2.5} />
    </PressableOpacity>
  </View>
));
