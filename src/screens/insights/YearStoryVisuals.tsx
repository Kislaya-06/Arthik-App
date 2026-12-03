/**
 * The drawing under the text of each year story slide, made from that slide's own numbers. It fills the space the text leaves. Navy ink on the
 * story's coral; one layer grows per slide (transform only), still with reduced motion. Decorative for screen
 * readers: the slide's label already says the numbers.
 */
import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { PIGGY_BODY_PATH, PIGGY_TAIL_PATH, PiggyBankCoinIcon } from '../../components/PiggyBankCoinIcon';
import { FontFamily, FontSize, Spacing } from '../../config/theme';
import { formatCurrency } from '../../lib/formatters';
import type { YearStorySlide } from '../../lib/insights/yearStory';
import { useTheme } from '../../store/themeStore';

const GROW = { duration: 600, easing: Easing.bezier(0.23, 1, 0.32, 1) } as const;
const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** Free space under the slide's text. */
export interface VisualArea {
  width: number;
  height: number;
}

/** 0 to 1 once, when the slide opens. */
function useGrow() {
  const reduced = useReducedMotion();
  const p = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    p.set(reduced ? 1 : withTiming(1, GROW));
  }, [p, reduced]);
  return p;
}

const MonthBars: React.FC<{ amounts: number[]; ink: string }> = ({ amounts, ink }) => {
  const p = useGrow();
  const grow = useAnimatedStyle(() => ({ transform: [{ scaleY: p.get() }] }));
  const max = Math.max(...amounts);
  const peak = amounts.indexOf(max);
  return (
    <View style={styles.fill}>
      <Animated.View style={[styles.plot, styles.fromBottom, grow]}>
        {amounts.map((a, i) => (
          <View
            key={i}
            style={[
              styles.monthBar,
              { backgroundColor: ink, height: a > 0 ? `${Math.max(3, (a / max) * 100)}%` : 3 },
              i !== peak && styles.quiet,
            ]}
          />
        ))}
      </Animated.View>
      <View style={styles.row}>
        {MONTHS.map((m, i) => (
          <Text key={i} style={[styles.axis, { color: ink }, i === peak && styles.strong]} maxFontSizeMultiplier={1.1}>{m}</Text>
        ))}
      </View>
    </View>
  );
};

const CategoryBars: React.FC<{ items: { name: string; amount: number }[]; ink: string }> = ({ items, ink }) => {
  const p = useGrow();
  const grow = useAnimatedStyle(() => ({ transform: [{ scaleX: p.get() }] }));
  return (
    <View style={styles.fill}>
      {items.map((c, i) => (
        <View key={i} style={styles.categoryRow}>
          <View style={styles.between}>
            <Text style={[styles.name, { color: ink }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{c.name}</Text>
            <Text style={[styles.name, styles.value, { color: ink }]} maxFontSizeMultiplier={1.2}>{formatCurrency(c.amount)}</Text>
          </View>
          <Animated.View
            style={[
              styles.categoryBar,
              styles.fromLeft,
              { backgroundColor: ink, width: `${Math.max(2, (c.amount / items[0].amount) * 100)}%` },
              i > 0 && styles.quiet,
              grow,
            ]}
          />
        </View>
      ))}
    </View>
  );
};

/** One dot per visit, as big as the space allows. */
const VisitDots: React.FC<{ count: number; ink: string; area: VisualArea }> = ({ count, ink, area }) => {
  let step = 64;
  while (step > 6 && Math.ceil(count / Math.floor(area.width / step)) * step > area.height) step--;
  const size = step * 0.72;
  return (
    <View style={styles.dots}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ width: size, height: size, borderRadius: size / 2, margin: (step - size) / 2, backgroundColor: ink }} />
      ))}
    </View>
  );
};

/** The whole year, one column per month from the 1st down: filled = a day with no spending. */
const YearGrid: React.FC<{ months: boolean[][]; ink: string }> = ({ months, ink }) => (
  <View style={[styles.fill, styles.columns]}>
    {months.map((days, m) => (
      <View key={m} style={styles.fill}>
        <Text style={[styles.monthLetter, { color: ink }]} maxFontSizeMultiplier={1.1}>{MONTHS[m]}</Text>
        {Array.from({ length: 31 }, (_, d) => (
          <View key={d} style={[styles.yearCell, d < days.length && { backgroundColor: ink }, !days[d] && styles.faint]} />
        ))}
      </View>
    ))}
  </View>
);

const MonthCalendar: React.FC<{ calendar: Extract<YearStorySlide, { kind: 'bestMonth' }>['calendar']; ink: string }> = ({ calendar, ink }) => {
  const shade = { outside: 0, noSpend: 0.08, low: 0.2, mid: 0.45, high: 1 } as const;
  const cells = [...Array<null>(calendar.leadingBlanks).fill(null), ...calendar.days];
  const weeks = Array.from({ length: Math.ceil(cells.length / 7) }, (_, w) => cells.slice(w * 7, w * 7 + 7));
  return (
    <View style={styles.fill}>
      <View style={styles.columns}>
        {WEEKDAYS.map((d, i) => (
          <Text key={i} style={[styles.axis, { color: ink }]} maxFontSizeMultiplier={1.1}>{d}</Text>
        ))}
      </View>
      {weeks.map((week, w) => (
        <View key={w} style={styles.week}>
          {Array.from({ length: 7 }, (_, i) => {
            const day = week[i];
            return <View key={i} style={[styles.calendarDay, day && { backgroundColor: ink, opacity: shade[day.level] }]} />;
          })}
        </View>
      ))}
    </View>
  );
};

/** The Gullak fills up with mint. A drawing, not a gauge: there is no target to measure against. */
const FillingGullak: React.FC<{ ink: string; fill: string; area: VisualArea }> = ({ ink, fill, area }) => {
  const size = Math.min(area.width, area.height);
  const p = useGrow();
  const windowStyle = useAnimatedStyle(() => ({ transform: [{ translateY: size * (1 - p.get()) }] }));
  const contentStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -size * (1 - p.get()) }] }));
  return (
    <View style={[styles.piggy, { width: size, height: size }]}>
      <PiggyBankCoinIcon size={size} color={ink} />
      <Animated.View style={[StyleSheet.absoluteFill, styles.clip, windowStyle]}>
        <Animated.View style={contentStyle}>
          <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
            <Path d={PIGGY_TAIL_PATH} fill={fill} />
            <Path d={PIGGY_BODY_PATH} fill={fill} />
            <Path d="M 15.4 12.2 A 0.85 0.85 0 0 0 17.1 12.2" stroke={ink} strokeWidth={1.05} strokeLinecap="round" />
          </Svg>
        </Animated.View>
      </Animated.View>
    </View>
  );
};

interface Props {
  slide: YearStorySlide;
  categoryName: (id: string) => string;
  /** The earlier slides in short, for the last one. */
  recap: { label: string; big: string }[];
  area: VisualArea;
}

export const YearStoryVisual: React.FC<Props> = ({ slide, categoryName, recap, area }) => {
  const { colors } = useTheme();
  const ink = colors.forestGreen;
  switch (slide.kind) {
    case 'totals':
      return slide.spent > 0 ? <MonthBars amounts={slide.byMonth} ink={ink} /> : null;
    case 'topCategory':
      return <CategoryBars items={slide.top.map((c) => ({ name: categoryName(c.categoryId), amount: c.amount }))} ink={ink} />;
    case 'topPlace':
      return <VisitDots count={slide.count} ink={ink} area={area} />;
    case 'noSpend':
      return <YearGrid months={slide.freeDays} ink={ink} />;
    case 'bestMonth':
      return <MonthCalendar calendar={slide.calendar} ink={ink} />;
    case 'gullak':
      return <FillingGullak ink={ink} fill={colors.mintGreen} area={area} />;
    case 'closing':
      return (
        <View style={styles.fill}>
          {recap.map((r) => (
            <View key={r.label} style={[styles.recapRow, { borderTopColor: `${ink}2E` }]}>
              <Text style={[styles.name, styles.recapLabel, { color: ink }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{r.label}</Text>
              <Text style={[styles.recapValue, { color: ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.2}>{r.big}</Text>
            </View>
          ))}
        </View>
      );
  }
};

const styles = StyleSheet.create({
  fill: { flex: 1 },
  columns: { flexDirection: 'row', gap: Spacing.micro },
  fromBottom: { transformOrigin: 'bottom' },
  fromLeft: { transformOrigin: 'left' },
  quiet: { opacity: 0.35 },
  faint: { opacity: 0.16 },
  strong: { fontFamily: FontFamily.bold },
  row: { flexDirection: 'row', gap: Spacing.micro, marginTop: Spacing.element },
  plot: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.micro, flex: 1 },
  monthBar: { flex: 1, borderRadius: 6 },
  axis: { flex: 1, textAlign: 'center', fontSize: FontSize.caption, fontFamily: FontFamily.medium },
  categoryRow: { flex: 1, maxHeight: 112, paddingBottom: Spacing.block },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.group },
  name: { flexShrink: 1, fontSize: FontSize.body, fontFamily: FontFamily.medium },
  value: { flexShrink: 0, fontFamily: FontFamily.semibold },
  recapRow: { flex: 1, maxHeight: 96, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.group, borderTopWidth: 1 },
  recapLabel: { flexShrink: 0 },
  recapValue: { flex: 1, textAlign: 'right', fontSize: FontSize.titleMedium, fontFamily: FontFamily.bold },
  categoryBar: { flex: 1, borderRadius: 10, marginTop: Spacing.element },
  dots: { flexDirection: 'row', flexWrap: 'wrap' },
  monthLetter: { textAlign: 'center', fontSize: FontSize.caption, fontFamily: FontFamily.medium, marginBottom: Spacing.micro },
  yearCell: { flex: 1, borderRadius: 4, marginBottom: 3 },
  week: { flex: 1, flexDirection: 'row', gap: Spacing.micro, marginTop: Spacing.micro },
  calendarDay: { flex: 1, borderRadius: 12 },
  piggy: { margin: 'auto' },
  clip: { overflow: 'hidden' },
});
