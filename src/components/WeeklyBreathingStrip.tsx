import React from 'react';
import { useTheme } from '../store/themeStore';
import { formatCurrency, formatAmountWithCommas } from '../lib/formatters';
import { SmartTakeawayResult, WeeklyMonthlyBudgetShare } from '../lib/weeklyInsightsUtils';
import { budgetPaceNote } from '../lib/insightsCommon';
import { BreathingStripShell, SecondTileProps, secondTile } from './BreathingStripShell';

export interface WeeklyBreathingStripProps extends SecondTileProps {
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
  /** The budget open now is shorter than the tab (INS-001 point 6). */
  openBudgetSpan?: 'today' | 'week';
  weeklyDailyBurnPace?: number;
  /** Second row of tiles. */
  children?: React.ReactNode;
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
  openBudgetSpan,
  weeklyDailyBurnPace = 0,
  children,
  savedPillLabel,
  monthlyBudgetShare,
  ...second
}) => {
  const { colors } = useTheme();

  const leftSubtext = isBudgetMode
    ? budgetPaceNote({
        isCurrentPeriod: isCurrentWeek,
        isOver: isOverBudget,
        isOverWithinIncome: overWithinIncome > 0,
        safeDailyPace,
        openBudgetSpan,
      })
    : `Across ${transactionCount} logged ${transactionCount === 1 ? 'transaction' : 'transactions'}`;

  const showSafePace = isBudgetMode && isCurrentWeek;
  const isShareHigh = !!monthlyBudgetShare && monthlyBudgetShare.status !== 'on_track';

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
      rightTile={secondTile(second, {
        label: 'Added to Gullak',
        saved: totalWeekSavings,
        note: savedPillLabel || `${savedDaysCount} ${savedDaysCount === 1 ? 'Saved Day' : 'Saved Days'}`,
        period: 'week',
      }, colors)}
      wideTile={isBudgetMode && monthlyBudgetShare ? {
        label: 'Month budget share',
        value: `${monthlyBudgetShare.percentage}%`,
        valueColor: isShareHigh ? colors.coralText : colors.textPrimary,
        shareRing: { share: monthlyBudgetShare.percentage / 100, color: isShareHigh ? colors.coralText : colors.mintText },
        pillText: monthlyBudgetShare.pillText,
        pillIcon: monthlyBudgetShare.pillIcon,
        pillVariant: isShareHigh ? 'neutral' : 'mint',
        subtext: monthlyBudgetShare.subtext,
        accessibilityLabel: `Month budget share: ${monthlyBudgetShare.percentage}%. ${monthlyBudgetShare.pillText}. ${monthlyBudgetShare.subtext}.`,
      } : null}
    >
      {children}
    </BreathingStripShell>
  );
};
