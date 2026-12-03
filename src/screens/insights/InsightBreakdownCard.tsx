/**
 * A wide card of the Insights grid: one amount split into parts, as a stacked bar with one small column per part.
 * "When you spend" (time of day) and "Gullak inflow" (where the money came from).
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../../store/themeStore';
import { BorderRadius, FontFamily, FontSize, LineHeight, Spacing } from '../../config/theme';
import { formatCurrency } from '../../lib/formatters';
import { dustyColor } from '../../lib/colorUtils';

export interface BreakdownSegment {
  label: string;
  /** Small line under the label ("5 AM – 12 PM"). */
  hint?: string;
  amount: number;
  color: string;
}

interface Props {
  title: string;
  headline: string;
  segments: BreakdownSegment[];
  /** An extra line under the columns, kept out of the bar (e.g. Gullak used to cover overspending). */
  extraLine?: { label: string; amount: number } | null;
  footnote?: string;
}

export const InsightBreakdownCard: React.FC<Props> = ({ title, headline, segments, extraLine, footnote }) => {
  const { colors } = useTheme();
  const total = segments.reduce((s, x) => s + x.amount, 0);
  const shown = segments.filter((s) => s.amount > 0);
  const share = (amount: number) => (amount / total < 0.005 ? '<1%' : `${Math.round((amount / total) * 100)}%`);
  const summary = shown.map((s) => `${s.label}${s.hint ? ` (${s.hint})` : ''} ${formatCurrency(s.amount)}, ${share(s.amount)}`).join('. ');

  return (
    <View
      accessible
      accessibilityLabel={`${title}: ${headline}. ${summary}.${extraLine ? ` ${extraLine.label} ${formatCurrency(extraLine.amount)}.` : ''}${footnote ? ` ${footnote}` : ''}`}
      style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
    >
      <Text style={[styles.title, { color: colors.textSecondary }]}>{title}</Text>
      <Text style={[styles.headline, { color: colors.textPrimary }]}>{headline}</Text>

      <View style={[styles.bar, { backgroundColor: colors.chartTrack }]}>
        {shown.map((s) => <View key={s.label} style={{ flex: s.amount / total, backgroundColor: dustyColor(s.color) }} />)}
      </View>

      <View style={styles.columns}>
        {shown.map((s) => (
          <View key={s.label} style={styles.column}>
            <View style={styles.shareRow}>
              <View style={[styles.dot, { backgroundColor: dustyColor(s.color) }]} />
              <Text style={[styles.strong, { color: colors.textPrimary }]}>{share(s.amount)}</Text>
            </View>
            <Text style={[styles.small, { color: colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {formatCurrency(s.amount)}
            </Text>
            <Text style={[styles.small, { color: colors.textSecondary }]}>{s.label}</Text>
            {s.hint ? <Text style={[styles.hint, { color: colors.textSecondary }]}>{s.hint}</Text> : null}
          </View>
        ))}
      </View>

      {extraLine && (
        <View style={[styles.extraRow, { borderTopColor: colors.borderSubtle }]}>
          <Text style={[styles.small, { color: colors.textSecondary }]}>{extraLine.label}</Text>
          <Text style={[styles.strong, { color: colors.coralText }]}>−{formatCurrency(extraLine.amount)}</Text>
        </View>
      )}

      {!!footnote && <Text style={[styles.hint, styles.footnote, { color: colors.textSecondary }]}>{footnote}</Text>}
    </View>
  );
};

const styles = StyleSheet.create({
  card: { flex: 1, borderRadius: BorderRadius.card, borderWidth: 1, padding: Spacing.row },
  title: { fontSize: 13, lineHeight: LineHeight.bodySmall, fontFamily: FontFamily.medium },
  headline: { fontSize: FontSize.body, fontFamily: FontFamily.semibold, marginTop: Spacing.nano },
  bar: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', marginVertical: Spacing.group, gap: 2 },
  columns: { flexDirection: 'row', gap: Spacing.element },
  column: { flex: 1, minWidth: 0 },
  shareRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.micro },
  dot: { width: 8, height: 8, borderRadius: 4 },
  strong: { fontSize: FontSize.bodySmall, lineHeight: LineHeight.bodySmall, fontFamily: FontFamily.semibold },
  small: { fontSize: FontSize.caption, lineHeight: LineHeight.caption, fontFamily: FontFamily.medium },
  hint: { fontSize: 11, lineHeight: LineHeight.caption, fontFamily: FontFamily.medium },
  extraRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.element,
    paddingTop: Spacing.element,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footnote: { marginTop: Spacing.element },
});
