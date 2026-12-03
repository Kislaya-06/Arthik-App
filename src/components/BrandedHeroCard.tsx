import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  LayoutChangeEvent,
  Animated,
  useAnimatedValue,
} from 'react-native';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { PressableOpacity } from './ui/PressableOpacity';
import Svg, { Path, Defs, LinearGradient, Stop } from 'react-native-svg';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import { DonutChart } from './DonutChart';
import { RollingText } from './RollingText';
import { PiggyBankCoinIcon } from './PiggyBankCoinIcon';
import { amountTracking, Spacing, ThemeColors, FontFamily, FontSize, Motion } from '../config/theme';
import { formatCurrency, round2 } from '../lib/formatters';
import { calculatePureHeroMetrics } from '../lib/homeCalculations';
import { heroCardCopy } from '../lib/heroCardCopy';
import { useDailyBudgetStore } from '../store/dailyBudgetStore';
import { PeriodSummaryInfo } from '../lib/budgetPeriods';
import { monthlyAllowanceFromWeeklyBudget } from '../money/budgetAllowance';
import { todayDateKey } from '../money/dateKeys';

export type BrandedHeroCardProps = {
  primaryAmount: number;
  totalAvailable: number;
  /** The budget part of `totalAvailable`. */
  periodBudgetPool: number;
  periodSpent: number;
  isOverBudgetPeriod: boolean;
  activeFilter: string;
  todayBudget: number;
  todayRemaining: number;
  todayRecordSpent: number;
  colors: ThemeColors;
  isDark: boolean;
  onNavigateSavings: () => void;
  periodIncome?: number;
  remainingIncome?: number;
  remainingDeposits?: number;
  gullakDrawnAmount?: number;
  cadencePeriodSummary?: PeriodSummaryInfo | null;
  /** e.g. "Add only ₹50 today": part of today's budget is money carried over from the last plan. */
  carryNote?: string | null;
  /** Tap on the card: opens the details sheet (budget, money in, Gullak of the period). */
  onOpenDetails?: () => void;
};

// Corner & layout geometry constants
const DEFAULT_WIDTH = 340;
const CORNER_RADIUS = 24;
const POD_SIZE = 94; // same chart pod in Budget Mode and Pure Mode
const GAP = 8;

/**
 * Generates an SVG path for a card with an organic concentric circular socket in the top-right corner.
 * The cutout follows the exact same circular curvature as the chart pod with an equidistant gap,
 * eliminating any flat corners under the circle.
 */
export function buildNotchedCardPath(
  w: number,
  h: number,
  r: number,
  podSize: number,
  gap: number
): string {
  if (w <= 0 || h <= 0) return '';

  const Rc = podSize / 2;
  const Cx = w - Rc;
  const Cy = Rc;
  const Rcradle = Rc + gap;
  const r1 = 16;
  const r2 = 16;

  // Top fillet blending horizontal top edge into concentric circular arc
  const d1 = Math.sqrt(Math.max(1, Math.pow(Rcradle + r1, 2) - Math.pow(Cy - r1, 2)));
  const x_f1 = Cx - d1;
  const T1_x = x_f1 + r1 * (d1 / (Rcradle + r1));
  const T1_y = r1 + r1 * ((Cy - r1) / (Rcradle + r1));

  // Right fillet blending concentric circular arc into vertical right edge
  const d2 = Math.sqrt(Math.max(1, Math.pow(Rcradle + r2, 2) - Math.pow(Rc - r2, 2)));
  const y_f2 = Cy + d2;
  const T2_x = Cx + Rcradle * ((Rc - r2) / (Rcradle + r2));
  const T2_y = Cy + Rcradle * (d2 / (Rcradle + r2));

  return [
    `M ${r},0`,
    `L ${x_f1.toFixed(2)},0`,
    `A ${r1},${r1} 0 0 1 ${T1_x.toFixed(2)},${T1_y.toFixed(2)}`,
    `A ${Rcradle},${Rcradle} 0 0 0 ${T2_x.toFixed(2)},${T2_y.toFixed(2)}`,
    `A ${r2},${r2} 0 0 1 ${w},${y_f2.toFixed(2)}`,
    `L ${w},${(h - r).toFixed(2)}`,
    `A ${r},${r} 0 0 1 ${(w - r).toFixed(2)},${h}`,
    `L ${r},${h}`,
    `A ${r},${r} 0 0 1 0,${(h - r).toFixed(2)}`,
    `L 0,${r}`,
    `A ${r},${r} 0 0 1 ${r},0`,
    'Z',
  ].join(' ');
}

const BrandedHeroCardBase: React.FC<BrandedHeroCardProps> = ({
  primaryAmount,
  totalAvailable,
  periodBudgetPool,
  periodSpent,
  isOverBudgetPeriod,
  activeFilter,
  todayBudget,
  todayRemaining,
  todayRecordSpent,
  colors,
  isDark,
  onNavigateSavings,
  cadencePeriodSummary,
  periodIncome = 0,
  remainingIncome = 0,
  remainingDeposits = 0,
  gullakDrawnAmount = 0,
  carryNote = null,
  onOpenDetails,
}) => {
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({
    width: DEFAULT_WIDTH,
    height: 250,
  });

  // The notched card is drawn from the measured size. Until the first layout we only have a guess, and the pod
  // (absolutely positioned at the real right edge) would sit off the notch for a frame, then jump. So the card
  // stays invisible until it has been measured once (a single frame on mount; never again afterwards).
  const [measured, setMeasured] = useState(false);

  const isBudgetModeEnabled = useDailyBudgetStore((s) => s.isBudgetModeEnabled);
  const budgetCadence = useDailyBudgetStore((s) => s.budgetCadence);
  const isCadenceMode = isBudgetModeEnabled && budgetCadence !== 'daily';
  const podSize = POD_SIZE;

  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setMeasured(true);
      setDimensions((prev) => {
        if (Math.abs(prev.width - width) < 1 && Math.abs(prev.height - height) < 1) {
          return prev;
        }
        return { width: Math.round(width), height: Math.round(height) };
      });
    }
  }, []);

  const cardPath = useMemo(() => {
    const h = dimensions.height > 0 ? dimensions.height : 250;
    return buildNotchedCardPath(dimensions.width, h, CORNER_RADIUS, podSize, GAP);
  }, [dimensions.width, dimensions.height, podSize]);

  // In Pure Mode, inflow represents all funds deposited/received into the account during this period:
  // (Historical active daily budget allowances + Transaction Income + External deposits)
  const pureInflow = activeFilter === 'All' ? totalAvailable : periodIncome;
  const pureMetrics = useMemo(() => {
    const metrics = calculatePureHeroMetrics(activeFilter, pureInflow, periodSpent);
    if (activeFilter === 'All') return metrics;
    // The big number is what was spent; income shows beside it.
    return { ...metrics, title: calculatePureHeroMetrics(activeFilter, 0, periodSpent).title, totalRemaining: metrics.totalExpense, isDeficit: false };
  }, [activeFilter, pureInflow, periodSpent]);

  const effectivePrimaryAmount = useMemo(() => {
    if (!isBudgetModeEnabled) return pureMetrics.totalRemaining;
    if (isCadenceMode && cadencePeriodSummary) {
      if (budgetCadence === 'weekly') {
        if (activeFilter === 'Weekly') {
          return cadencePeriodSummary.isOver ? cadencePeriodSummary.overBy : cadencePeriodSummary.remaining;
        }
        if (activeFilter === 'Daily') {
          return todayRecordSpent;
        }
        if (activeFilter === 'Monthly') {
          return cadencePeriodSummary.projectedMonthlyBudget ?? Math.round(monthlyAllowanceFromWeeklyBudget(cadencePeriodSummary.budget, todayDateKey()));
        }
      } else if (budgetCadence === 'monthly') {
        if (activeFilter === 'Monthly') {
          return cadencePeriodSummary.isOver ? cadencePeriodSummary.overBy : cadencePeriodSummary.remaining;
        }
        if (activeFilter === 'Weekly') {
          return cadencePeriodSummary.suggestedWeeklyPace ?? Math.round((cadencePeriodSummary.remaining / cadencePeriodSummary.remainingDays) * 7);
        }
        if (activeFilter === 'Daily') {
          return todayRecordSpent;
        }
      }
    }
    return primaryAmount;
  }, [isBudgetModeEnabled, isCadenceMode, cadencePeriodSummary, budgetCadence, activeFilter, todayRecordSpent, pureMetrics.totalRemaining, primaryAmount]);

  const effectiveIsOver = useMemo(() => {
    if (!isBudgetModeEnabled) return pureMetrics.isDeficit;
    if (isCadenceMode && cadencePeriodSummary) {
      if (budgetCadence === 'weekly') {
        if (activeFilter === 'Weekly') return cadencePeriodSummary.isOver;
        if (activeFilter === 'Daily') return cadencePeriodSummary.isOver;
        if (activeFilter === 'Monthly') return false;
      } else if (budgetCadence === 'monthly') {
        if (activeFilter === 'Monthly') return cadencePeriodSummary.isOver;
        if (activeFilter === 'Weekly') return false;
        if (activeFilter === 'Daily') return cadencePeriodSummary.isOver;
      }
    }
    return isOverBudgetPeriod;
  }, [isBudgetModeEnabled, isCadenceMode, cadencePeriodSummary, budgetCadence, activeFilter, pureMetrics.isDeficit, isOverBudgetPeriod]);

  // Budget Mode words and columns. Pure Mode keeps its own title and Inflow / Outflow.
  const budgetCopy = useMemo(
    () =>
      isBudgetModeEnabled
        ? heroCardCopy({
            filter: activeFilter,
            primaryAmount: round2(effectivePrimaryAmount),
            totalAvailable,
            budgetPool: periodBudgetPool,
            periodSpent,
            periodIncome,
            remainingIncome,
            remainingDeposits,
            isOver: effectiveIsOver,
            gullakDrawn: gullakDrawnAmount,
            todayBudget,
            todayRemaining,
            cadence: isCadenceMode ? cadencePeriodSummary ?? null : null,
          })
        : null,
    [isBudgetModeEnabled, activeFilter, effectivePrimaryAmount, totalAvailable, periodBudgetPool, periodSpent, periodIncome, remainingIncome, remainingDeposits, effectiveIsOver, gullakDrawnAmount, todayBudget, todayRemaining, isCadenceMode, cadencePeriodSummary]
  );

  // Curated Card Colors (Mint Green signature card)
  // Contrast: Dark Navy typography on Mint Green (#B8E0C8) provides 9.8:1 AAA contrast
  const mintBase = colors.mintGreen; // #B8E0C8
  const cardBorderColor = isDark ? 'rgba(184, 224, 200, 0.35)' : 'rgba(26, 43, 76, 0.12)';
  const textColorPrimary = colors.forestGreen;
  const textColorSecondary = isDark ? 'rgba(26, 43, 76, 0.85)' : 'rgba(26, 43, 76, 0.80)';

  // The ring reads the spending of the same stretch as the card: today, the running budget period, or the pill.
  const ringSpent = !isBudgetModeEnabled
    ? pureMetrics.outflow
    : isCadenceMode && cadencePeriodSummary
      ? activeFilter === 'Daily'
        ? todayRecordSpent
        : activeFilter.toLowerCase() === budgetCadence
          ? cadencePeriodSummary.spent
          : periodSpent
      : periodSpent;

  // Numbers are handed to <RollingText/> as their FINAL value. Each digit rolls on its own (odometer style,
  // native thread) whenever the value changes. Numbers render statically on screen entry without focus delay.
  const innerWidth = Math.max(0, (dimensions.width || DEFAULT_WIDTH) - 36); // cardInner: paddingHorizontal 18 x 2
  const metricAmountMaxWidth = Math.max(0, innerWidth / 2 - 30); // half the card minus (trend chip 24 + gap 6)
  // Budget Mode: dark red, readable on mint in every theme (colors.danger is pale on Dark / AMOLED).
  const overColor = isBudgetModeEnabled ? '#991B1B' : colors.danger;
  const primaryAmountStyle = StyleSheet.flatten([
    styles.primaryAmount,
    isBudgetModeEnabled && styles.primaryAmountBudget,
    { color: effectiveIsOver ? overColor : textColorPrimary },
  ]);
  const metricAmountStyle = StyleSheet.flatten([styles.metricAmount, { color: textColorPrimary }]);

  const reduceMotion = useReduceMotion();
  const pressScale = useAnimatedValue(1);

  const handlePressIn = useCallback(() => {
    if (reduceMotion || !onOpenDetails) return;
    Animated.spring(pressScale, {
      toValue: Motion.scale.press,
      tension: Motion.springs.press.tension,
      friction: Motion.springs.press.friction,
      useNativeDriver: true,
    }).start();
  }, [reduceMotion, onOpenDetails, pressScale]);

  const handlePressOut = useCallback(() => {
    if (reduceMotion || !onOpenDetails) return;
    Animated.spring(pressScale, {
      toValue: 1,
      tension: Motion.springs.release.tension,
      friction: Motion.springs.release.friction,
      useNativeDriver: true,
    }).start();
  }, [reduceMotion, onOpenDetails, pressScale]);

  return (
    <View style={styles.outerWrapper}>
      {/* ── Main Container (Measures Content). Tap opens the details sheet. ── */}
      <Pressable
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={onOpenDetails}
        disabled={!onOpenDetails}
        accessibilityRole={onOpenDetails ? 'button' : undefined}
        accessibilityLabel={onOpenDetails ? 'Show details' : undefined}
        accessibilityHint={onOpenDetails ? 'Opens the full breakdown for this period' : undefined}
      >
        <Animated.View
          style={[
            styles.cardContainer,
            !measured && styles.cardMeasuring,
            { transform: [{ scale: pressScale }] },
          ]}
          onLayout={handleLayout}
        >
        {/* ── SVG Notched Background ── */}
        {dimensions.width > 0 && dimensions.height > 0 && (
          <Svg
            width={dimensions.width}
            height={dimensions.height}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          >
            <Defs>
              <LinearGradient id="mintCardGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor="#C4EBD4" />
                <Stop offset="50%" stopColor={mintBase} />
                <Stop offset="100%" stopColor="#A8DCBE" />
              </LinearGradient>
            </Defs>
            <Path
              d={cardPath}
              fill="url(#mintCardGrad)"
              stroke={cardBorderColor}
              strokeWidth={1}
            />
          </Svg>
        )}

        {/* ── Inner Content ── */}
        <View style={styles.cardInner}>
          {/* Top Section: Constrained width to clear the notched chart pod */}
          <View style={[styles.topSection, { paddingRight: podSize + GAP + 6 }]}>
            {/* Label & Amount. The chevron says the card opens its breakdown (no separate hint line under it). */}
            <View style={styles.primaryLabelRow}>
              <Text
                style={[styles.primaryLabel, { color: textColorSecondary }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
              >
                {budgetCopy ? budgetCopy.title : pureMetrics.title}
              </Text>
              {onOpenDetails ? <ChevronRight size={16} color={textColorSecondary} strokeWidth={2.5} /> : null}
            </View>
            <RollingText
              text={formatCurrency(round2(effectivePrimaryAmount))}
              style={primaryAmountStyle}
              fitWidth={Math.max(0, innerWidth - (podSize + GAP + 6))}
              minScale={0.55}
            />

            {/* One line of news (Gullak paid, budget used up), inside topSection so it clears the chart pod. Usually absent. */}
            {budgetCopy?.caption ? (
              <View style={styles.captionRow}>
                {budgetCopy.caption.fromGullak ? <PiggyBankCoinIcon size={14} color={textColorPrimary} /> : null}
                <Text style={[styles.captionText, { color: textColorPrimary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                  {budgetCopy.caption.text}
                </Text>
              </View>
            ) : null}
          </View>

          {/* ── Inflow & Outflow / Net Footer Row ── */}
          {budgetCopy ? (
            /* Budget Mode: what the big number is made of. No + / - signs: the labels say it. */
            <View style={[styles.metricsRow, styles.metricsRowBudget]}>
              {budgetCopy.columns.map((col, i) => (
                <View key={i} style={styles.metricCol}>
                  <Text style={[styles.metricColLabel, styles.metricColLabelBudget]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                    {col.label}
                  </Text>
                  <View style={styles.metricAmountRow}>
                    <RollingText
                      text={formatCurrency(col.amount)}
                      style={metricAmountStyle}
                      fitWidth={metricAmountMaxWidth}
                      minScale={0.6}
                    />
                  </View>
                </View>
              ))}
            </View>
          ) : (
            /* Pure Mode: 2-Column Footer Row (Inflow +₹, Outflow −₹) */
            <View style={styles.metricsRow}>
              {/* Inflow Column */}
              <View style={styles.metricCol}>
                <Text style={styles.metricColLabel}>Inflow</Text>
                <View style={styles.metricAmountRow}>
                  <RollingText
                    text={`+${formatCurrency(pureMetrics.inflow)}`}
                    style={metricAmountStyle}
                    fitWidth={metricAmountMaxWidth}
                    minScale={0.6}
                  />
                </View>
              </View>

              {/* Outflow Column */}
              <View style={styles.metricCol}>
                <Text style={styles.metricColLabel}>Outflow</Text>
                <View style={styles.metricAmountRow}>
                  <RollingText
                    text={`−${formatCurrency(pureMetrics.outflow)}`}
                    style={metricAmountStyle}
                    fitWidth={metricAmountMaxWidth}
                    minScale={0.6}
                  />
                </View>
              </View>
            </View>
          )}

          {/* Daily Gullak Rollover Strip (Budget mode only) */}
          {budgetCopy?.strip ? (
            <PressableOpacity
              activeOpacity={0.75}
              onPress={onNavigateSavings}
              style={styles.rolloverStrip}
            >
              <PiggyBankCoinIcon size={16} color="#15803D" />
              <RollingText
                text={budgetCopy.strip}
                style={StyleSheet.flatten([styles.rolloverTextFont, { color: textColorPrimary }])}
                containerStyle={styles.rolloverText}
                fitWidth={Math.max(0, innerWidth - 70)}
                minScale={0.8}
              />
              <ChevronRight size={14} color={textColorSecondary} />
            </PressableOpacity>
          ) : null}
          {budgetCopy?.strip && carryNote ? (
            <Text style={[styles.carryNote, { color: textColorPrimary }]} numberOfLines={2}>
              {carryNote}
            </Text>
          ) : null}
        </View>

        {/* ── Top-Right Chart Pod (Docked in the Notched Pocket) ── */}
        <View
          style={[
            styles.chartPod,
            {
              width: podSize,
              height: podSize,
              borderRadius: podSize / 2,
              backgroundColor: mintBase,
              borderColor: cardBorderColor,
            },
          ]}
          pointerEvents="none"
        >
          {/* One expense ring in BOTH modes: spent / money of the period, real percent with a second lap (UX-004). */}
          <DonutChart
            size={82}
            strokeWidth={9.5}
            spent={ringSpent}
            total={isBudgetModeEnabled ? totalAvailable : pureMetrics.inflow}
            colors={colors}
            trackColor={isBudgetModeEnabled ? 'rgba(26, 43, 76, 0.14)' : 'rgba(255, 255, 255, 0.65)'}
            baseColor={isBudgetModeEnabled ? 'transparent' : 'rgba(255, 255, 255, 0.92)'}
            label={isBudgetModeEnabled ? 'spent' : 'SPENT'}
            spentColor={effectiveIsOver ? '#EF4444' : '#E05A47'}
            overflowColor="#991B1B"
            textColor={effectiveIsOver ? (isBudgetModeEnabled ? overColor : '#EF4444') : textColorPrimary}
            subtextColor={textColorSecondary}
            triggerKey={activeFilter}
          />
        </View>
        </Animated.View>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  carryNote: { fontSize: FontSize.caption, fontFamily: FontFamily.semibold, marginTop: 6 },
  outerWrapper: {
    width: '100%',
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 4,
  },
  cardContainer: {
    width: '100%',
    position: 'relative',
    minHeight: 160,
  },
  cardMeasuring: {
    opacity: 0,
  },
  cardInner: {
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  topSection: {
    justifyContent: 'flex-start',
  },
  primaryLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginBottom: Spacing.nano,
  },
  primaryLabel: {
    fontSize: FontSize.body, // 16px (~1.5x of 11px metricColLabel for strong card heading hierarchy)
    fontFamily: FontFamily.semibold,
    letterSpacing: 0.15,
    flexShrink: 1,
  },
  primaryAmount: {
    fontSize: 32,
    fontFamily: FontFamily.bold,
    marginTop: 0,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  // Budget Mode only: the amount is the one thing to read first.
  primaryAmountBudget: {
    fontSize: 40,
    letterSpacing: amountTracking(40),
  },
  // Plain text, not a box: it is information, not a control.
  captionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: Spacing.micro,
  },
  captionText: {
    fontSize: FontSize.bodySmall,
    fontFamily: FontFamily.medium,
    includeFontPadding: false,
    flexShrink: 1,
  },
  // Inflow & Outflow unboxed layout matching user reference
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginTop: Spacing.group,
  },
  metricsRowBudget: {
    marginTop: 20,
  },
  metricCol: {
    flex: 1,
    minWidth: 0,
  },
  pureMetricCol: {
    flex: 1,
    minWidth: 0,
  },
  metricColLabel: {
    fontSize: 12,
    fontFamily: FontFamily.medium,
    color: 'rgba(26, 43, 76, 0.70)',
    marginBottom: 2,
  },
  metricColLabelBudget: {
    fontSize: 13,
    color: 'rgba(26, 43, 76, 0.82)',
  },
  metricAmountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metricAmount: {
    fontSize: 18,
    fontFamily: FontFamily.semibold,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  pureMetricAmount: {
    fontSize: 16,
    fontFamily: FontFamily.semibold,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  rolloverStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(26, 43, 76, 0.18)',
  },
  rolloverText: {
    flex: 1,
  },
  rolloverTextFont: {
    fontSize: FontSize.caption,
    fontFamily: FontFamily.semibold,
  },
  chartPod: {
    position: 'absolute',
    top: 0,
    right: 0,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
});

export const BrandedHeroCard = React.memo(BrandedHeroCardBase);
