import React, { useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  useAnimatedValue,
} from 'react-native';
import Svg, { Defs, Line, LinearGradient, Stop, Rect } from 'react-native-svg';
import {
  ThemeColors,
  FontFamily,
  FontSize,
  LineHeight,
  Spacing,
} from '../config/theme';
import { formatCurrency } from '../lib/formatters';
import { lineChartHeight } from '../lib/chartUtils';

export interface SpendingDayData {
  day: string;
  dateStr: string;
  amount: number;
  /** The reference amount of this bar (the day's budget, the average month). Drawn as a dashed line; 0 = none. */
  line?: number;
  startDate?: string;
  endDate?: string;
}

export interface SpendingFlowChartProps {
  title?: string;
  data: SpendingDayData[];
  maxDay: SpendingDayData | null;
  isDark: boolean;
  colors: ThemeColors;
  subTitle?: string;
  /** What the dashed line is, with its amount ("₹250 daily budget"). */
  lineLabel?: string | null;
  onDayPress?: (item: SpendingDayData) => void;
  triggerKey?: string | number;
}

const PLOT_HEIGHT = 130;
const BAR_WIDTH = 32;
const BAR_RADIUS = 10;
/** A bar that stays within its line is quieter than one that crosses it. */
const WITHIN_OPACITY = 0.5;

import { useReduceMotion } from '../hooks/useReduceMotion';
import { PressableOpacity } from './ui/PressableOpacity';
import { PRESS_DIM_OPACITY } from '../lib/pressFeedback';

interface FlowBarColumnProps {
  item: SpendingDayData;
  index: number;
  totalBars?: number;
  targetHeight: number;
  isPeak: boolean;
  isDark: boolean;
  colors: ThemeColors;
  gradStart: string;
  gradEnd: string;
  triggerKey?: string | number;
  reduceMotion: boolean;
  onPress?: () => void;
}

const FlowBarColumn: React.FC<FlowBarColumnProps> = React.memo(({
  item,
  index,
  totalBars,
  targetHeight,
  isPeak,
  isDark,
  colors,
  gradStart,
  gradEnd,
  triggerKey,
  reduceMotion,
  onPress,
}) => {
  const animValue = useAnimatedValue(0);

  useEffect(() => {
    if (reduceMotion) {
      animValue.setValue(1);
      return;
    }
    animValue.setValue(0);
    const delay = totalBars && totalBars > 0
      ? Math.min(index * (100 / totalBars), 100)
      : Math.min(index * 14, 100);
    Animated.sequence([
      Animated.delay(delay),
      Animated.spring(animValue, {
        toValue: 1,
        tension: 110,
        friction: 12,
        useNativeDriver: true,
      }),
    ]).start();
  }, [triggerKey, index, totalBars, reduceMotion]);

  const line = item.line ?? 0;
  const isOver = line > 0 && item.amount > line;

  const animatedTranslateY = animValue.interpolate({
    inputRange: [0, 1],
    outputRange: [targetHeight, 0],
    // No overshoot: a bar must never cross its line for a moment.
    extrapolate: 'clamp',
  });

  return (
    <PressableOpacity activeOpacity={PRESS_DIM_OPACITY}
      style={styles.column}
      onPress={onPress}
      hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
      accessibilityRole="button"
      accessibilityLabel={`${item.day}: ${formatCurrency(item.amount)}${line > 0 ? `, ${isOver ? 'above' : 'within'} ${formatCurrency(line)}` : ''}`}
    >
      <View style={styles.plot}>
        {item.amount > 0 ? (
          <View style={[styles.bar, { height: targetHeight }]}>
            <Animated.View
              style={{ opacity: line > 0 && !isOver ? WITHIN_OPACITY : 1, transform: [{ translateY: animatedTranslateY }] }}
            >
              <Svg width={BAR_WIDTH} height={targetHeight}>
                <Defs>
                  <LinearGradient id={`grad_${item.day}`} x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0%" stopColor={gradStart} />
                    <Stop offset="100%" stopColor={gradEnd} />
                  </LinearGradient>
                </Defs>
                <Rect width={BAR_WIDTH} height={targetHeight} rx={Math.min(BAR_RADIUS, targetHeight / 2)} fill={`url(#grad_${item.day})`} />
              </Svg>
            </Animated.View>
          </View>
        ) : (
          <View style={[styles.emptyBar, { backgroundColor: colors.chartTrack }]} />
        )}
      </View>

      {/* Day / Week Label */}
      <Text
        style={[
          styles.dayLabel,
          {
            color: isPeak
              ? colors.coralText
              : (isDark ? colors.textMuted : colors.textSecondary),
            fontFamily: isPeak ? FontFamily.semibold : FontFamily.medium,
          },
        ]}
      >
        {item.day}
      </Text>
    </PressableOpacity>
  );
});

export const SpendingFlowChart: React.FC<SpendingFlowChartProps> = ({
  title = 'Spending Flow',
  data,
  maxDay,
  isDark,
  colors,
  subTitle,
  lineLabel,
  onDayPress,
  triggerKey,
}) => {
  const reduceMotion = useReduceMotion();
  // Calculate highest amount in the set
  const maxAmount = useMemo(() => {
    return Math.max(...data.map((d) => d.amount), 0);
  }, [data]);

  const maxLine = Math.max(...data.map((d) => d.line ?? 0), 0);
  // Neighbours with the same amount share one line, so its dashes run on without a break.
  const lines: { from: number; to: number; value: number }[] = [];
  data.forEach((d, i) => {
    if (!d.line) return;
    const last = lines[lines.length - 1];
    if (last && last.to === i && last.value === d.line) last.to = i + 1;
    else lines.push({ from: i, to: i + 1, value: d.line });
  });
  const pct = (i: number) => `${(i / data.length) * 100}%`;

  // Spending is drawn in the app's expense coral (green means "good" everywhere else in Arthik).
  const gradStart = isDark ? '#F6C4BB' : '#F0A193';
  const gradEnd = isDark ? '#E0887B' : '#C9604F';

  return (
    <View style={styles.card}>
      {/* ── Card Header ── */}
      <View style={styles.headerRow}>
        <View style={styles.titleContainer}>
          <Text style={[styles.title, { color: colors.textPrimary, fontFamily: FontFamily.heading }]}>
            {title}
          </Text>
          {subTitle ? (
            <Text style={[styles.subTitle, { color: colors.textSecondary, fontFamily: FontFamily.medium }]}>
              {subTitle}
            </Text>
          ) : null}
        </View>
        {lineLabel ? (
          <View style={styles.lineKey}>
            <Svg width={16} height={2}>
              <Line x1={0} y1={1} x2={16} y2={1} stroke={colors.textPrimary} strokeWidth={2} strokeDasharray="4 2" />
            </Svg>
            <Text style={[styles.lineKeyText, { color: colors.textSecondary }]}>{lineLabel}</Text>
          </View>
        ) : null}
      </View>

      {/* ── Bars ── */}
      <View style={styles.chartContainer}>
        {data.map((d, idx) => {
          const isPeak = maxDay?.day === d.day && d.amount > 0;
          const targetHeight = lineChartHeight(d.amount, maxLine, maxAmount, PLOT_HEIGHT);

          return (
            <FlowBarColumn
              key={d.day}
              item={d}
              index={idx}
              totalBars={data.length}
              targetHeight={targetHeight}
              isPeak={isPeak}
              isDark={isDark}
              colors={colors}
              gradStart={gradStart}
              gradEnd={gradEnd}
              triggerKey={triggerKey}
              reduceMotion={reduceMotion}
              onPress={() => onDayPress?.(d)}
            />
          );
        })}
        {lines.length > 0 && (
          <View style={styles.lines} pointerEvents="none">
            <Svg width="100%" height={PLOT_HEIGHT}>
              {lines.map((l) => {
                const y = Math.max(1, PLOT_HEIGHT - lineChartHeight(l.value, maxLine, maxAmount, PLOT_HEIGHT));
                return (
                  <Line
                    key={l.from}
                    x1={pct(l.from)}
                    x2={pct(l.to)}
                    y1={y}
                    y2={y}
                    stroke={colors.textPrimary}
                    strokeWidth={1.5}
                    strokeDasharray="5 4"
                  />
                );
              })}
            </Svg>
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    marginTop: Spacing.surface,
    paddingHorizontal: 0,
    backgroundColor: 'transparent',
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 0,
  },
  titleContainer: {
    flex: 1,
  },
  title: {
    fontSize: FontSize.titleMedium,
    lineHeight: LineHeight.titleMedium,
    letterSpacing: -0.2,
  },
  subTitle: {
    fontSize: FontSize.bodySmall,
    marginTop: 2,
  },
  lineKey: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0, marginTop: Spacing.micro },
  lineKeyText: { fontSize: FontSize.caption, lineHeight: LineHeight.caption, fontFamily: FontFamily.medium },
  chartContainer: { flexDirection: 'row' },
  lines: { position: 'absolute', top: 0, left: 0, right: 0, height: PLOT_HEIGHT },
  column: {
    flex: 1,
    alignItems: 'center',
  },
  plot: { height: PLOT_HEIGHT, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: BAR_WIDTH, overflow: 'hidden' },
  emptyBar: { width: BAR_WIDTH, height: 3, borderRadius: 2 },
  dayLabel: {
    fontSize: FontSize.caption,
    marginTop: 8,
    textAlign: 'center',
  },
});

export default SpendingFlowChart;
