import React from 'react';
import { useTheme } from '../store/themeStore';
import { formatCurrency, formatAmountWithCommas } from '../lib/formatters';
import { SmartMonthlyTakeawayResult } from '../lib/monthlyInsightsUtils';
import { budgetPaceNote } from '../lib/insightsCommon';
import { BreathingStripShell, SecondTileProps, secondTile } from './BreathingStripShell';

export interface MonthlyBreathingStripProps extends SecondTileProps {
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
  /** The budget open now is shorter than the tab (INS-001 point 6). */
  openBudgetSpan?: 'today' | 'week';
  monthlyDailyBurnPace?: number;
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
  openBudgetSpan,
  monthlyDailyBurnPace = 0,
  children,
  totalDays = 30,
  savedPillLabel,
  ...second
}) => {
  const { colors } = useTheme();

  const showSafePace = isBudgetMode && isCurrentMonth;

  const leftSubtext = isBudgetMode
    ? budgetPaceNote({
        isCurrentPeriod: isCurrentMonth,
        isOver: isOverBudget,
        isOverWithinIncome: overWithinIncome > 0,
        safeDailyPace,
        openBudgetSpan,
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
      rightTile={secondTile(second, {
        label: 'Added to Gullak',
        saved: totalMonthSavings,
        note: savedPillLabel || `${savedDaysCount} ${savedDaysCount === 1 ? 'Saved Day' : 'Saved Days'}`,
        period: 'month',
      }, colors)}
    >
      {children}
    </BreathingStripShell>
  );
};
