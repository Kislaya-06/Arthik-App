import React from 'react';
import { View, Text } from 'react-native';
import { PressableOpacity } from '../ui/PressableOpacity';
import Animated from 'react-native-reanimated';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Clock from 'lucide-react-native/icons/clock';
import X from 'lucide-react-native/icons/x';
import { PiggyBankCoinIcon } from '../PiggyBankCoinIcon';
import { GradientIconBadge } from '../GradientIconBadge';
import { AnimatedToggle } from '../AnimatedToggle';
import { AmountText } from '../ui/AmountText';
import { Spacing, FontFamily, ScreenHue } from '../../config/theme';
import { formatCurrency } from '../../lib/formatters';
import { useTheme } from '../../store/themeStore';
import { useSavingsDashboard } from '../../hooks/useSavingsDashboard';
import { styles } from '../../screens/SavingsScreen.styles';
import { PRESS_DIM_OPACITY } from '../../lib/pressFeedback';

const OVER_BUDGET_CORAL = '#FF7A6E';

export interface BudgetHubSectionProps {
  dashboard: ReturnType<typeof useSavingsDashboard>;
  allowanceCardSize: { width: number; height: number };
  setAllowanceCardSize: (size: { width: number; height: number }) => void;
  cardTitle: string;
  cardDateBadge: string;
  cardBudget: number;
  cardSpent: number;
  cardTarget: number;
  cardIsOver: boolean;
  cardProgressRatio: number;
  animatedProgressStyle?: any;
  animatedProgressWidth?: any;
  cadencePeriodSummary: any;
  handleCancelScheduled: () => void;
  pendingPlanChange: any;
  cancelPendingPlanChange: () => void;
  isOverBudget: boolean;
  overspendHint: string;
  budgetCadence?: string;
  weeklyBudgetAmount?: number;
  monthlyBudgetAmount?: number;
  toggleValue?: boolean;
  onToggleBudgetMode?: (val: boolean) => void;
  isScheduledSwitch?: boolean;
}

export const BudgetHubSection: React.FC<BudgetHubSectionProps> = React.memo(({
  dashboard,
  allowanceCardSize,
  setAllowanceCardSize,
  cardTitle,
  cardDateBadge,
  cardBudget,
  cardSpent,
  cardTarget,
  cardIsOver,
  cardProgressRatio,
  animatedProgressStyle,
  animatedProgressWidth,
  cadencePeriodSummary,
  handleCancelScheduled,
  pendingPlanChange,
  cancelPendingPlanChange,
  isOverBudget,
  overspendHint,
  toggleValue: propToggleValue,
  onToggleBudgetMode,
  isScheduledSwitch = false,
}) => {
  const { isDark, colors } = useTheme();
  // Quiet card (owner request 2026-12-02): a normal card, violet only for the progress bar and the badge.
  const amber = isDark ? '#FDE68A' : '#B45309';
  const {
    isAutoRenew,
    handleToggleAutoRenew,
    scheduledNextDailyBudget,
    openBudgetModal,
  } = dashboard;

  const activeToggleValue = propToggleValue !== undefined ? propToggleValue : isAutoRenew;
  const handleToggle = onToggleBudgetMode || handleToggleAutoRenew;

  return (
    <View
      style={[
        styles.unifiedBudgetCard,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          borderWidth: 1,
          overflow: 'hidden',
        },
      ]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width > 0 && height > 0 && (width !== allowanceCardSize.width || height !== allowanceCardSize.height)) {
          setAllowanceCardSize({ width, height });
        }
      }}
    >
      {/* Row 1: Title + Date Pill inline left, Status indicator right */}
      <View style={styles.ucTopRow}>
        <View style={styles.ucTitleRow}>
          <Text style={[styles.ucTitle, { color: colors.textPrimary }]}>
            {cardTitle}
          </Text>
          <View>
            <Text style={[styles.ucDateBadgeText, { color: colors.textSecondary }]}>
              {cardDateBadge}
            </Text>
          </View>
        </View>

        {/* Unboxed High-Visibility Status Indicator */}
        {cardBudget > 0 && (
          <View style={styles.ucStatusRow}>
            <View
              style={[
                styles.ucStatusDot,
                {
                  backgroundColor: cardIsOver
                    ? colors.peachCoral
                    : cardProgressRatio >= 0.8
                    ? '#FBBF24'
                    : colors.mintText,
                },
              ]}
            />
            <Text
              style={[
                styles.ucStatusText,
                {
                  color: cardIsOver
                    ? colors.coralText
                    : cardProgressRatio >= 0.8
                    ? amber
                    : colors.mintText,
                },
              ]}
            >
              {cardIsOver ? 'Over budget' : cardProgressRatio >= 0.8 ? 'Near limit' : 'On track'}
            </Text>
          </View>
        )}
      </View>

      {/* Body: Always Active */}
      <View style={styles.ucBody}>
          {/* Row 2: Hero Amount & Budget Change */}
          <View style={styles.ucHeroRow}>
            <View style={styles.ucHeroLeft}>
              <Text
                style={[
                  styles.ucHeroLabel,
                  { color: cardIsOver ? colors.coralText : colors.textSecondary },
                ]}
              >
                {cardIsOver ? 'Exceeded by' : 'Left to spend'}
              </Text>
              <View style={styles.ucAmountRow}>
                <AmountText
                  role="primary"
                  value={cardTarget}
                  color={cardIsOver ? colors.coralText : colors.textPrimary}
                  rolling
                />
              </View>
            </View>

            {/* Right Column: Highlighted Change Action Button */}
            <View style={styles.ucHeroRight}>
              <PressableOpacity
                onPress={() => openBudgetModal('recurring')}
                activeOpacity={0.75}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={styles.ucChangeBtn}
              >
                <Text style={[styles.ucChangeBtnText, { color: colors.mintText }]}>
                  Change
                </Text>
                <ChevronRight size={14} color={colors.mintText} strokeWidth={2.5} />
              </PressableOpacity>
            </View>
          </View>

          {/* Row 3: Progress Bar */}
          <View
            style={[
              styles.ucProgressTrack,
              { backgroundColor: colors.chartTrack },
            ]}
            accessibilityLabel={`Spent ${formatCurrency(cardSpent)} of ${formatCurrency(cardBudget)} budget`}
            accessibilityRole="progressbar"
          >
            <Animated.View
              style={[
                styles.ucProgressFill,
                {
                  backgroundColor: cardIsOver ? OVER_BUDGET_CORAL : ScreenHue.gullak.from,
                },
                animatedProgressStyle ?? (animatedProgressWidth ? { width: animatedProgressWidth } : undefined),
              ]}
            />
          </View>

          {/* Under-bar spending split */}
          <View style={styles.ucProgressLabels}>
            <Text style={[styles.ucProgressLabelText, { color: colors.textSecondary }]}>
              Spent <Text style={[styles.ucProgressLabelValue, { color: colors.textPrimary }]}>{formatCurrency(cardSpent)}</Text>
            </Text>
            <Text style={[styles.ucProgressLabelText, { color: colors.textSecondary }]}>
              <Text style={[styles.ucProgressLabelValue, { color: colors.textPrimary }]}>{formatCurrency(cardBudget)}</Text>{' '}
              {cadencePeriodSummary?.carriedOverAmount &&
              cadencePeriodSummary.carriedOverAmount > 0 &&
              cadencePeriodSummary.carryMode === 'additive'
                ? `budget (incl. ${formatCurrency(cadencePeriodSummary.carriedOverAmount)} carry-over)`
                : 'budget'}
            </Text>
          </View>

          {/* Scheduled Tomorrow Budget Banner (if active) */}
          {scheduledNextDailyBudget !== null && scheduledNextDailyBudget > 0 && (
            <View style={[styles.scheduledBanner, { backgroundColor: colors.cardSubtle, borderColor: colors.borderSubtle }]}>
              <Clock size={15} color={colors.textPrimary} style={{ marginRight: Spacing.element }} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.scheduledBannerTitle, { color: colors.textPrimary, fontFamily: FontFamily.semibold }]}>
                  Tomorrow's Budget: {formatCurrency(scheduledNextDailyBudget)}
                </Text>
                <Text style={[styles.scheduledBannerSubtitle, { color: colors.textSecondary, fontFamily: FontFamily.medium }]}>
                  Starts at 12:00 AM
                </Text>
              </View>
              <PressableOpacity activeOpacity={PRESS_DIM_OPACITY} accessibilityRole="button" accessibilityLabel="Cancel scheduled change" onPress={handleCancelScheduled} hitSlop={8}>
                <X size={16} color={colors.textSecondary} />
              </PressableOpacity>
            </View>
          )}

          {/* Scheduled Next Cadence or Mode Switch Banner (if active) */}
          {pendingPlanChange && (
            <View
              style={[
                styles.scheduledBanner,
                {
                  backgroundColor: colors.cardSubtle,
                  borderColor: colors.borderSubtle,
                },
              ]}
            >
              <Clock size={15} color={colors.textPrimary} style={{ marginRight: Spacing.element }} />
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.scheduledBannerTitle,
                    { color: colors.textPrimary, fontFamily: FontFamily.semibold },
                  ]}
                >
                  {pendingPlanChange.isEnabled
                    ? `Tomorrow: Switch to ${pendingPlanChange.cadence.charAt(0).toUpperCase() + pendingPlanChange.cadence.slice(1)} (${formatCurrency(pendingPlanChange.amount)})`
                    : 'Tomorrow: Switching to Pure Mode'}
                </Text>
                <Text
                  style={[
                    styles.scheduledBannerSubtitle,
                    { color: colors.textSecondary, fontFamily: FontFamily.medium },
                  ]}
                >
                  {pendingPlanChange.isEnabled
                    ? pendingPlanChange.carriedOverAmount && pendingPlanChange.carriedOverAmount > 0
                      ? `About ${formatCurrency(pendingPlanChange.carriedOverAmount)} will be carried forward at midnight`
                      : 'Starts at 12:00 AM'
                    : 'Starts at 12:00 AM'}
                </Text>
              </View>
              <PressableOpacity activeOpacity={PRESS_DIM_OPACITY} accessibilityRole="button" accessibilityLabel="Cancel scheduled change" onPress={cancelPendingPlanChange} hitSlop={8}>
                <X size={16} color={colors.textSecondary} />
              </PressableOpacity>
            </View>
          )}

          {/* Row 4: Dedicated Mode Toggle Row (Unboxed) */}
          <View style={styles.ucAutoSaveCapsule}>
            <View style={styles.ucAutoSaveLeft}>
              <GradientIconBadge size={40} color="#ADEBB3" isDark={isDark}>
                {({ iconColor }) => <PiggyBankCoinIcon size={20} color={iconColor} />}
              </GradientIconBadge>
              <View style={styles.ucAutoSaveTextWrap}>
                <Text style={[styles.ucAutoSaveLabel, { color: colors.textPrimary }]}>
                  Auto-save unspent to Gullak
                </Text>
                <Text
                  style={[
                    styles.ucFooterHint,
                    {
                      color: isScheduledSwitch && !activeToggleValue
                        ? amber
                        : isOverBudget
                        ? colors.coralText
                        : colors.textSecondary,
                      fontFamily: (isScheduledSwitch && !activeToggleValue) || isOverBudget
                        ? FontFamily.semibold
                        : FontFamily.medium,
                    },
                  ]}
                >
                  {isScheduledSwitch && !activeToggleValue
                    ? 'Pure Mode starts tomorrow. Tap to cancel.'
                    : overspendHint}
                </Text>
              </View>
            </View>
            <AnimatedToggle
              value={activeToggleValue}
              onValueChange={handleToggle}
              width={52}
              height={26}
            />
          </View>
        </View>
    </View>
  );
});
