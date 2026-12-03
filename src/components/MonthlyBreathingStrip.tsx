import React from 'react';
import { useTheme } from '../store/themeStore';
import { formatCurrency, formatAmountWithCommas } from '../lib/formatters';
import { SmartMonthlyTakeawayResult } from '../lib/monthlyInsightsUtils';
import { budgetPaceNote } from '../lib/insightsCommon';
import { BreathingStripShell } from './BreathingStripShell';

export interface MonthlyBreathingStripProps {
  takeaway: SmartMonthlyTakeawayResult;
  isBudgetMode: boolean;
  safeDailyPace: number;
  isCurrentMonth: boolean;
  remainingDays: number;
  transactionCount: number;
  totalMonthSavings: number;
  savedDaysCount: number;
  /** Rupees over the budget while budget + income still covers the spending (INS-001). */
  overWithinIncome?: number;
  isOverBudget?: boolean;
  monthlyDailyBurnPace?: number;
  onPressSavings?: () => void;
  /** Second row of tiles. */
  children?: React.ReactNode;
  /** Days of the month, for the days ring. */
  totalDays?: number;
  savedPillLabel?: string;
}

export const MonthlyBreathingStrip: React.FC<MonthlyBreathingStripProps> = ({
  takeaway,
  isBudgetMode,
  safeDailyPace,
  isCurrentMonth,
  remainingDays,
  transactionCount,
  totalMonthSavings,
  savedDaysCount,
  overWithinIncome = 0,
  isOverBudget = false,
  monthlyDailyBurnPace = 0,
  onPressSavings,
  children,
  totalDays = 30,
  savedPillLabel,
}) => {
  const { colors } = useTheme();

  const showSafePace = isBudgetMode && isCurrentMonth;

  const leftSubtext = isBudgetMode
    ? budgetPaceNote({
        isCurrentPeriod: isCurrentMonth,
        isOver: isOverBudget,
        isOverWithinIncome: overWithinIncome > 0,
        safeDailyPace,
      })
    : `Across ${transactionCount} logged ${transactionCount === 1 ? 'transaction' : 'transactions'}`;

  return (
    <BreathingStripShell
      takeawayText={takeaway.isEmptyPeriod ? null : takeaway.text}
      takeawayStatus={takeaway.status}
      leftTile={{
        // A finished month has nothing left to pace: it shows what was really spent per day instead.
        label: showSafePace ? (remainingDays === 1 ? 'Day left' : 'Days left') : 'Daily burn',
        value: showSafePace ? String(remainingDays) : `₹${formatAmountWithCommas(String(monthlyDailyBurnPace))}`,
        daysRing: showSafePace ? { left: remainingDays, total: totalDays } : undefined,
        subtext: leftSubtext,
        accessibilityLabel: showSafePace
          ? `${remainingDays} ${remainingDays === 1 ? 'day' : 'days'} left. ${leftSubtext}.`
          : `Average daily burn: ${formatCurrency(monthlyDailyBurnPace)} per day across ${transactionCount} transactions.${isBudgetMode ? ` ${leftSubtext}.` : ''}`,
      }}
      rightTile={{
        label: 'Added to Gullak',
        value:
          totalMonthSavings > 0
            ? `+${formatCurrency(totalMonthSavings)}`
            : formatCurrency(0),
        valueColor:
          totalMonthSavings > 0
            ? colors.inkGullak
            : colors.textPrimary,
        pillText:
          savedPillLabel ||
          `${savedDaysCount} ${savedDaysCount === 1 ? 'Saved Day' : 'Saved Days'}`,
        pillVariant: 'neutral',
        onPress: onPressSavings,
        accessibilityLabel: `Gullak savings this month: ${totalMonthSavings > 0
            ? `+${formatCurrency(totalMonthSavings)}`
            : formatCurrency(0)
          } across ${savedPillLabel || `${savedDaysCount} saved days`}. Tap to open Savings.`,
      }}
    >
      {children}
    </BreathingStripShell>
  );
};
