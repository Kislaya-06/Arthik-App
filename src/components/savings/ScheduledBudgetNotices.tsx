import React from 'react';
import { View, Text } from 'react-native';
import Clock from 'lucide-react-native/icons/clock';
import X from 'lucide-react-native/icons/x';
import { PressableOpacity } from '../ui/PressableOpacity';
import { PRESS_DIM_OPACITY } from '../../lib/pressFeedback';
import { formatCurrency } from '../../lib/formatters';
import { plannedLines } from '../../lib/cadenceSwitch';
import { useTheme } from '../../store/themeStore';
import { styles } from '../../screens/SavingsScreen.styles';
import type { BudgetPlanChange } from '../../types';

interface NoticeProps {
  title: string;
  subtitle: string;
  onCancel: () => void;
}

const Notice: React.FC<NoticeProps> = ({ title, subtitle, onCancel }) => {
  const { colors } = useTheme();
  return (
    <View style={[styles.scheduledBanner, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Clock size={16} color={colors.textPrimary} />
      <View style={styles.scheduledBannerText}>
        <Text style={[styles.scheduledBannerTitle, { color: colors.textPrimary }]}>{title}</Text>
        <Text style={[styles.scheduledBannerSubtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
      </View>
      <PressableOpacity
        activeOpacity={PRESS_DIM_OPACITY}
        accessibilityRole="button"
        accessibilityLabel="Cancel scheduled change"
        onPress={onCancel}
        hitSlop={16}
      >
        <X size={16} color={colors.textSecondary} />
      </PressableOpacity>
    </View>
  );
};

export interface ScheduledBudgetNoticesProps {
  scheduledNextDailyBudget: number | null;
  onCancelScheduled: () => void;
  /** Every plan row that starts after today, in order. */
  plannedChanges: BudgetPlanChange[];
  onCancelPendingPlan: () => void;
}

/** Savings: budget changes that start later, each with a cancel button. Nothing is drawn when nothing is scheduled. */
export const ScheduledBudgetNotices: React.FC<ScheduledBudgetNoticesProps> = React.memo(({
  scheduledNextDailyBudget,
  onCancelScheduled,
  plannedChanges,
  onCancelPendingPlan,
}) => {
  const carried = plannedChanges[0]?.isEnabled ? plannedChanges[0].carriedOverAmount ?? 0 : 0;
  return (
    <>
      {scheduledNextDailyBudget !== null && scheduledNextDailyBudget > 0 && (
        <Notice
          title={`Tomorrow's budget: ${formatCurrency(scheduledNextDailyBudget)}`}
          subtitle="Starts at 12:00 AM"
          onCancel={onCancelScheduled}
        />
      )}
      {plannedChanges.length > 0 && (
        <Notice
          title={plannedChanges[0].isEnabled ? `Next: ${plannedChanges[0].cadence} budget` : 'Next: Pure Mode'}
          subtitle={[...plannedLines(plannedChanges), ...(carried > 0 ? [`About ${formatCurrency(carried)} will be carried forward`] : [])].join('\n')}
          onCancel={onCancelPendingPlan}
        />
      )}
    </>
  );
});
