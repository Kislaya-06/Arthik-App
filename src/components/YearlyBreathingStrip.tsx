import React from 'react';
import { useTheme } from '../store/themeStore';
import { formatCurrency, formatCompactCurrency } from '../lib/formatters';
import { SmartYearlyTakeawayResult } from '../lib/yearlyInsightsUtils';
import { BreathingStripShell, SecondTileProps, secondTile } from './BreathingStripShell';

export interface YearlyBreathingStripProps extends SecondTileProps {
  takeaway: SmartYearlyTakeawayResult;
  netCashFlow: number;
  isSurplus: boolean;
  totalInflow: number;
  totalOutflow: number;
  totalYearSavings: number;
  savingsRate: number | null;
  savedDaysCount: number;
  isCurrentYear: boolean;
  transactionCount: number;
  isBudgetMode: boolean;
  /** Second row of tiles. */
  children?: React.ReactNode;
}

export const YearlyBreathingStrip: React.FC<YearlyBreathingStripProps> = ({
  takeaway,
  netCashFlow,
  isSurplus,
  totalInflow,
  totalOutflow,
  totalYearSavings,
  savingsRate,
  savedDaysCount,
  transactionCount,
  isBudgetMode,
  children,
  ...second
}) => {
  const { colors, isDark } = useTheme();

  // Title for Left Tile:
  // If surplus: "Net saved"
  // If deficit: "Net overspent"
  // If pure mode with 0 inflow: "Net spent"
  const leftTileTitle =
    totalInflow === 0 && !isBudgetMode
      ? 'Net spent'
      : isSurplus
      ? 'Net saved'
      : 'Net overspent';

  const leftTileColor =
    totalInflow === 0 && !isBudgetMode
      ? colors.textPrimary
      : isSurplus
      ? isDark
        ? colors.mintGreen
        : colors.forestGreen
      : isDark
      ? '#FF7A6E'
      : '#E06D53';

  const absNet = Math.abs(netCashFlow);
  const netSign = netCashFlow > 0 ? '+' : netCashFlow < 0 ? '−' : '';

  const leftSubtext =
    totalInflow > 0
      ? `${formatCompactCurrency(totalInflow, { trimTrailingZero: true })} in, ${formatCompactCurrency(totalOutflow, { trimTrailingZero: true })} out`
      : `Across ${transactionCount} logged ${transactionCount === 1 ? 'transaction' : 'transactions'}`;

  const rightPillText =
    savingsRate !== null && savingsRate > 0
      ? `${savingsRate}% saved`
      : `${savedDaysCount} ${savedDaysCount === 1 ? 'Saved Day' : 'Saved Days'}`;

  return (
    <BreathingStripShell
      takeawayText={takeaway.text}
      takeawayStatus={takeaway.status}
      leftTile={{
        label: leftTileTitle,
        value: formatCompactCurrency(netCashFlow, {
          showPlus: true,
          trimTrailingZero: true,
        }),
        valueColor: leftTileColor,
        subtext: leftSubtext,
        accessibilityLabel: `Annual Net Cash Flow: ${netSign}${formatCurrency(absNet)}. Total inflow: ${formatCurrency(totalInflow)}, total outflow: ${formatCurrency(totalOutflow)}.`,
      }}
      rightTile={secondTile(second, {
        label: 'Gullak', saved: Math.round(totalYearSavings), note: rightPillText, period: 'year',
      }, colors)}
    >
      {children}
    </BreathingStripShell>
  );
};
