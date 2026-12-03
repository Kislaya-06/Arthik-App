import React from 'react';
import { useTheme } from '../store/themeStore';
import { formatCurrency, formatAmountWithCommas } from '../lib/formatters';
import { SmartTakeawayResult, WeeklyMonthlyBudgetShare } from '../lib/weeklyInsightsUtils';
import type { BudgetCadence } from '../types';
import { budgetPaceNote } from '../lib/insightsCommon';
import { BreathingStripShell } from './BreathingStripShell';

export interface WeeklyBreathingStripProps {
  takeaway: SmartTakeawayResult;
  isBudgetMode: boolean;
  safeDailyPace: number;
  isCurrentWeek: boolean;
  remainingDays: number;
  transactionCount: number;
  totalWeekSavings: number;
  savedDaysCount: number;
  /** Rupees over the budget while budget + income still covers the spending (INS-001). */
  overWithinIncome?: number;
  isOverBudget?: boolean;
  weeklyDailyBurnPace?: number;
  onPressSavings?: () => void;
  /** Second row of tiles. */
  children?: React.ReactNode;
  budgetCadence?: BudgetCadence;
  savedPillLabel?: string;
  monthlyBudgetShare?: WeeklyMonthlyBudgetShare | null;
}

export const WeeklyBreathingStrip: React.FC<WeeklyBreathingStripProps> = ({
  takeaway,
  isBudgetMode,
  safeDailyPace,
  isCurrentWeek,
  remainingDays,
  transactionCount,
  totalWeekSavings,
  savedDaysCount,
  overWithinIncome = 0,
  isOverBudget = false,
  weeklyDailyBurnPace = 0,
  onPressSavings,
  children,
  budgetCadence,
  savedPillLabel,
  monthlyBudgetShare,
}) => {
  const { colors, isDark } = useTheme();

  const leftSubtext = isBudgetMode
    ? budgetPaceNote({
        isCurrentPeriod: isCurrentWeek,
        isOver: isOverBudget,
        isOverWithinIncome: overWithinIncome > 0,
        safeDailyPace,
      })
    : `Across ${transactionCount} logged ${transactionCount === 1 ? 'transaction' : 'transactions'}`;

  const isMonthlyCadence = isBudgetMode && budgetCadence === 'monthly';
  const showSafePace = isBudgetMode && isCurrentWeek;

  const rightTileConfig =
    isMonthlyCadence && monthlyBudgetShare
      ? {
        label: 'Month budget share',
        value: `${monthlyBudgetShare.percentage}%`,
        valueColor:
          monthlyBudgetShare.status !== 'on_track'
            ? isDark
              ? colors.peachCoral
              : '#E05638'
            : colors.textPrimary,
        pillText: monthlyBudgetShare.pillText,
        pillIcon: monthlyBudgetShare.pillIcon,
        pillVariant: monthlyBudgetShare.status === 'on_track' ? ('mint' as const) : ('neutral' as const),
        subtext: monthlyBudgetShare.subtext,
        onPress: onPressSavings,
        accessibilityLabel: `Monthly budget share: ${monthlyBudgetShare.percentage}%. ${monthlyBudgetShare.subtext}.`,
      }
      : {
        label: 'Added to Gullak',
        value:
          totalWeekSavings > 0
            ? `+${formatCurrency(totalWeekSavings)}`
            : formatCurrency(0),
        valueColor:
          totalWeekSavings > 0
            ? colors.inkGullak
            : colors.textPrimary,
        pillText:
          savedPillLabel ||
          `${savedDaysCount} ${savedDaysCount === 1 ? 'Saved Day' : 'Saved Days'}`,
        pillVariant: 'neutral' as const,
        onPress: onPressSavings,
        accessibilityLabel: `Gullak savings this week: ${totalWeekSavings > 0
            ? `+${formatCurrency(totalWeekSavings)}`
            : formatCurrency(0)
          } across ${savedPillLabel || `${savedDaysCount} saved days`}. Tap to open Savings.`,
      };

  return (
    <BreathingStripShell
      takeawayText={takeaway.isEmptyPeriod ? null : takeaway.text}
      takeawayStatus={takeaway.status}
      leftTile={{
        // A finished week has nothing left to pace: it shows what was really spent per day instead.
        label: showSafePace ? (remainingDays === 1 ? 'Day left' : 'Days left') : 'Daily burn',
        value: showSafePace ? String(remainingDays) : `₹${formatAmountWithCommas(String(weeklyDailyBurnPace))}`,
        daysRing: showSafePace ? { left: remainingDays, total: 7 } : undefined,
        subtext: leftSubtext,
        accessibilityLabel: showSafePace
          ? `${remainingDays} ${remainingDays === 1 ? 'day' : 'days'} left. ${leftSubtext}.`
          : `Average daily burn: ${formatCurrency(weeklyDailyBurnPace)} per day across ${transactionCount} transactions.${isBudgetMode ? ` ${leftSubtext}.` : ''}`,
      }}
      rightTile={rightTileConfig}
    >
      {children}
    </BreathingStripShell>
  );
};
