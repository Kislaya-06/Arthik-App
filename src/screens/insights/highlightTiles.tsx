/** The Highlights tiles that Insights puts first: the week's rhythm, the month's / year's category change, the year's Gullak bests. */
import React from 'react';
import TrendingUp from 'lucide-react-native/icons/trending-up';
import TrendingDown from 'lucide-react-native/icons/trending-down';
import ShoppingBag from 'lucide-react-native/icons/shopping-bag';
import CalendarDays from 'lucide-react-native/icons/calendar-days';
import Flame from 'lucide-react-native/icons/flame';
import Trophy from 'lucide-react-native/icons/trophy';
import { InsightGridItem, InsightTile } from '../../components/InsightTile';
import { PiggyBankCoinIcon } from '../../components/PiggyBankCoinIcon';
import type { ThemeColors } from '../../config/theme';
import { formatCurrency } from '../../lib/formatters';
import { getCategoryIcon } from '../../lib/iconUtils';
import type { WeekdayVsWeekendResult } from '../../lib/weeklyInsightsUtils';
import type { MonthlyCategoryShiftResult } from '../../lib/monthlyInsightsUtils';
import type { AnnualCategoryTrajectoryResult } from '../../lib/yearlyInsightsUtils';
import type { YearlyGullakMetrics } from '../../lib/chartUtils';

const PiggyIcon: React.FC<{ size: number; color: string }> = ({ size, color }) => <PiggyBankCoinIcon size={size} color={color} />;

/** Finished week / weekend: the weekend share. Running week, Monday to Friday: the average per day so far. */
export function weekRhythmTile(w: WeekdayVsWeekendResult, dailyAverage: number): InsightGridItem {
  const split = w.mode === 'weekend_split';
  return {
    key: 'rhythm',
    node: (
      <InsightTile
        value={split ? `${w.weekendSharePercent}%` : formatCurrency(dailyAverage)}
        label={split ? 'Spent on Sat–Sun' : 'Daily average so far'}
        icon={split ? CalendarDays : Flame}
        badgeColor={split ? '#84DCC6' : '#FED9B7'}
        note={split ? w.headline : w.detail}
        detail={split ? w.detail : w.pillText}
        accessibilityLabel={`${w.title}: ${w.headline}. ${w.detail}. ${w.pillText}`}
      />
    ),
  };
}

/** The category that moved the most, or the top one when nothing moved enough. */
export function categoryChangeTile(
  c: MonthlyCategoryShiftResult | AnnualCategoryTrajectoryResult,
  words: { versus: string; period: 'month' | 'year' },
  { colors, isDark }: { colors: ThemeColors; isDark: boolean },
  onOpen: (categoryId: string) => void
): InsightGridItem {
  const onPress = () => onOpen(c.categoryId);
  const amount = formatCurrency('annualAmount' in c ? c.annualAmount : c.currentAmount);
  if (c.mode === 'category_shift') {
    const up = c.isIncrease;
    const sign = up ? '+' : '−';
    return {
      key: 'change',
      node: (
        <InsightTile
          value={`${sign}${formatCurrency(c.absDelta)}`}
          label={up ? 'Biggest increase' : 'Biggest drop'}
          icon={up ? TrendingUp : TrendingDown}
          badgeColor={up ? (isDark ? '#F59682' : '#E06D53') : (isDark ? '#7CD49A' : '#3DA862')}
          note={c.categoryName}
          pill={`${sign}${c.shiftPercent}%`}
          pillColor={up ? colors.coralText : colors.mintText}
          detail={`${amount} in all, vs ${words.versus}`}
          onPress={onPress}
        />
      ),
    };
  }
  return {
    key: 'change',
    node: (
      <InsightTile
        value={amount}
        label="Top category"
        icon={c.categoryIcon ? getCategoryIcon(c.categoryIcon) : ShoppingBag}
        badgeColor={c.categoryColor}
        note={c.categoryName}
        detail={`${c.txnCount} ${c.txnCount === 1 ? 'transaction' : 'transactions'}, ${c.percentageOfTotal}% of ${words.period}`}
        onPress={onPress}
      />
    ),
  };
}

/** The year's best Gullak month, and the best streak (Budget Mode) or the number of deposits (Pure Mode). */
export function yearGullakTiles(
  m: YearlyGullakMetrics, depositCount: number, isBudgetMode: boolean, onOpenSavings: () => void
): InsightGridItem[] {
  const { month, amount } = m.bestSavingsMonth;
  return [
    {
      key: 'peak',
      node: (
        <InsightTile
          value={formatCurrency(Math.round(amount))}
          label="Best savings month"
          icon={PiggyIcon}
          badgeColor="#ADEBB3"
          note={amount > 0 ? month : 'No savings'}
          detail="Daily savings and your own deposits"
          onPress={onOpenSavings}
        />
      ),
    },
    {
      key: 'streak',
      node: (
        <InsightTile
          value={isBudgetMode ? `${m.bestStreakInYear} ${m.bestStreakInYear === 1 ? 'day' : 'days'}` : String(depositCount)}
          label={isBudgetMode ? 'Best streak' : depositCount === 1 ? 'Gullak deposit' : 'Gullak deposits'}
          icon={Trophy}
          badgeColor="#FED9B7"
          note={isBudgetMode ? 'Within budget' : 'Logged this year'}
          onPress={onOpenSavings}
        />
      ),
    },
  ];
}
