/** Monthly tab: each day coloured by how much was spent, compared with the other days of that month. */
import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { format } from 'date-fns/format';
import { parseISO } from 'date-fns/parseISO';
import { useTheme } from '../../store/themeStore';
import { BorderRadius, FontFamily, FontSize, ScreenHue, Spacing } from '../../config/theme';
import { formatCurrency } from '../../lib/formatters';
import { FIXED_SHAPE_MAX_FONT_SCALE } from '../../lib/fontScale';
import { PRESS_DIM_OPACITY } from '../../lib/pressFeedback';
import { buildSpendCalendar, DaySpendLevel } from '../../lib/insights/spendCalendar';
import { PressableOpacity } from '../../components/ui/PressableOpacity';
import type { TotalsByDateKey } from '../../money/ledger';

interface Props {
  spentByDate: TotalsByDateKey;
  monthStart: string;
  monthEnd: string;
  todayKey: string;
  userCreatedKey: string | null;
  onDayPress: (dateKey: string) => void;
}

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const LEGEND: { level: DaySpendLevel; label: string }[] = [
  { level: 'noSpend', label: 'No spend' },
  { level: 'low', label: 'Less' },
  { level: 'mid', label: 'More' },
  { level: 'high', label: 'Most' },
];

export const SpendCalendarCard: React.FC<Props> = React.memo(({
  spentByDate, monthStart, monthEnd, todayKey, userCreatedKey, onDayPress,
}) => {
  const { colors } = useTheme();
  const { leadingBlanks, days } = useMemo(
    () => buildSpendCalendar(spentByDate, monthStart, monthEnd, todayKey, userCreatedKey),
    [spentByDate, monthStart, monthEnd, todayKey, userCreatedKey]
  );

  // One coral in three strengths, the same as the top card. Navy text on the full one.
  const fill: Record<DaySpendLevel, string> = {
    outside: 'transparent',
    noSpend: colors.mintGreenSoft,
    low: `${ScreenHue.insights.cardFill}4D`,
    mid: `${ScreenHue.insights.cardFill}8C`,
    high: ScreenHue.insights.cardFill,
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.grid}>
        {WEEKDAYS.map((d, i) => (
          <View key={`w${i}`} style={styles.slot} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Text style={[styles.weekday, { color: colors.textSecondary }]} maxFontSizeMultiplier={FIXED_SHAPE_MAX_FONT_SCALE}>{d}</Text>
          </View>
        ))}
        {Array.from({ length: leadingBlanks }, (_, i) => <View key={`b${i}`} style={styles.slot} />)}
        {days.map((d) => (
          <View key={d.dateKey} style={styles.slot}>
            <PressableOpacity
              activeOpacity={PRESS_DIM_OPACITY}
              disabled={d.amount <= 0}
              onPress={() => onDayPress(d.dateKey)}
              accessible
              accessibilityRole={d.amount > 0 ? 'button' : 'text'}
              accessibilityLabel={`${format(parseISO(d.dateKey), 'd MMMM')}${d.isToday ? ', today' : ''}${
                d.amount > 0 ? `, ${formatCurrency(d.amount)} spent` : d.level === 'noSpend' ? ', nothing spent' : ''
              }`}
              style={[styles.day, { backgroundColor: fill[d.level] }, d.isToday && { borderWidth: 2, borderColor: colors.textPrimary }]}
            >
              <Text
                maxFontSizeMultiplier={FIXED_SHAPE_MAX_FONT_SCALE}
                style={[
                  styles.dayText,
                  { color: d.level === 'noSpend' ? colors.mintText : d.level === 'high' ? colors.forestGreen : d.level === 'outside' && !d.isToday ? colors.textMuted : colors.textPrimary },
                ]}
              >
                {d.day}
              </Text>
            </PressableOpacity>
          </View>
        ))}
      </View>

      <View style={styles.legend}>
        {LEGEND.map(({ level, label }) => (
          <View key={level} style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: fill[level], borderColor: level === 'noSpend' ? colors.mintText : colors.border }]} />
            <Text style={[styles.legendText, { color: colors.textSecondary }]}>{label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: { borderRadius: BorderRadius.card, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.group },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  // 14.28, not 100/7: a rounded-up seventh cell would wrap to the next row.
  slot: { width: '14.28%', padding: Spacing.nano },
  weekday: { textAlign: 'center', fontSize: FontSize.caption, fontFamily: FontFamily.medium, marginBottom: Spacing.micro },
  day: { height: 40, borderRadius: BorderRadius.input, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontSize: FontSize.bodySmall, fontFamily: FontFamily.semibold, fontVariant: ['tabular-nums'] },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.block, rowGap: Spacing.micro, marginTop: Spacing.group, paddingHorizontal: Spacing.micro },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 12, height: 12, borderRadius: 4, borderWidth: 1 },
  legendText: { fontSize: FontSize.caption, fontFamily: FontFamily.medium },
});
