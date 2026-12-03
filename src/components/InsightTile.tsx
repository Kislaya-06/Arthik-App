/** One small number card of the Insights grid: the number first, then what it is, then one or two short notes. */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import { useTheme } from '../store/themeStore';
import { BorderRadius, FontFamily, FontSize, LineHeight, Spacing } from '../config/theme';
import { PRESS_DIM_OPACITY } from '../lib/pressFeedback';
import { GradientIconBadge } from './GradientIconBadge';
import { PressableOpacity } from './ui/PressableOpacity';
import { RollingText } from './RollingText';

const RING = 40;
const RING_STROKE = 5;

/** A share of a whole, drawn at the top right of a tile (days left, no-spend days, Gullak milestone). */
export const TileRing: React.FC<{ share: number; color: string }> = ({ share, color }) => {
  const { colors } = useTheme();
  const r = (RING - RING_STROKE) / 2;
  const length = 2 * Math.PI * r;
  const ring = { cx: RING / 2, cy: RING / 2, r, strokeWidth: RING_STROKE, fill: 'none' };
  return (
    <Svg width={RING} height={RING}>
      <Circle {...ring} stroke={colors.textPrimary} strokeOpacity={0.14} />
      {share > 0 && (
        <Circle
          {...ring}
          stroke={color}
          strokeLinecap="round"
          strokeDasharray={`${length * Math.min(1, share)} ${length}`}
          rotation={-90}
          origin={`${RING / 2}, ${RING / 2}`}
        />
      )}
    </Svg>
  );
};

export interface InsightTileProps {
  /** Always a number (₹, days, %, count). A name goes in `note`. */
  value: string;
  valueColor?: string;
  label: string;
  /** Tinted background (Light only: on Dark / AMOLED the tints are the card colour); without it the tile is a plain card. */
  tint?: string;
  /** Small drawing at the top right (a ring). */
  accessory?: React.ReactNode;
  /** Icon badge at the top right, when there is no `accessory`. */
  icon?: React.FC<{ size: number; color: string; strokeWidth?: number }>;
  badgeColor?: string;
  /** Strong line under the label, and a short coloured result after it ("On track", "+40%"). */
  note?: string;
  pill?: string | null;
  pillColor?: string;
  /** Quiet line under the note. */
  detail?: string;
  onPress?: () => void;
  /** Without it the tile reads out everything it shows. */
  accessibilityLabel?: string;
  children?: React.ReactNode;
}

export const InsightTile: React.FC<InsightTileProps> = ({
  value, valueColor, label, tint, accessory, icon: Icon, badgeColor, note, pill, pillColor, detail, onPress, accessibilityLabel, children,
}) => {
  const { colors, isDark } = useTheme();
  const drawing = accessory ?? (Icon ? (
    <GradientIconBadge size={32} color={badgeColor} isDark={isDark}>
      {({ iconColor }) => <Icon size={16} color={iconColor} strokeWidth={2.2} />}
    </GradientIconBadge>
  ) : null);
  const chevron = onPress ? <ChevronRight size={16} color={colors.textSecondary} /> : null;

  return (
    <PressableOpacity
      activeOpacity={PRESS_DIM_OPACITY}
      onPress={onPress}
      disabled={!onPress}
      accessible
      accessibilityRole={onPress ? 'button' : 'summary'}
      accessibilityLabel={accessibilityLabel ?? `${label}: ${[value, note, pill, detail].filter(Boolean).join('. ')}`}
      style={[styles.tile, { backgroundColor: tint ?? colors.card, borderColor: (!isDark && tint) || colors.border }]}
    >
      <View style={styles.top}>
        <RollingText
          text={value}
          minScale={0.6}
          containerStyle={styles.value}
          style={{ fontSize: 24, lineHeight: 30, fontFamily: FontFamily.bold, color: valueColor || colors.textPrimary }}
        />
        {drawing ?? chevron}
      </View>
      <View style={styles.labelRow}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
        {drawing ? chevron : null}
      </View>
      {note || pill ? (
        <Text style={[styles.note, { color: colors.textPrimary }]}>
          {note}
          {note && pill ? '  ' : ''}
          {pill ? <Text style={{ color: pillColor || colors.textSecondary }}>{pill}</Text> : null}
        </Text>
      ) : null}
      {detail ? <Text style={[styles.detail, { color: colors.textSecondary }, !note && !pill && styles.detailAlone]}>{detail}</Text> : null}
      {children}
    </PressableOpacity>
  );
};

/** Tiles in rows of two. A `wide` item takes its own row and never leaves a gap; a last single tile fills its row. */
export interface InsightGridItem {
  key: string;
  node: React.ReactNode;
  wide?: boolean;
}

export function gridRows(items: InsightGridItem[]): InsightGridItem[][] {
  const rows: InsightGridItem[][] = [];
  let open: InsightGridItem[] | null = null;
  for (const item of items) {
    if (item.wide) {
      rows.push([item]);
    } else if (open) {
      open.push(item);
      open = null;
    } else {
      open = [item];
      rows.push(open);
    }
  }
  return rows;
}

export const InsightGrid: React.FC<{ items: InsightGridItem[] }> = ({ items }) => (
  <View style={styles.grid}>
    {gridRows(items).map((row) => (
      <View key={row[0].key} style={styles.row}>
        {row.map((item) => <React.Fragment key={item.key}>{item.node}</React.Fragment>)}
      </View>
    ))}
  </View>
);

const styles = StyleSheet.create({
  grid: { gap: Spacing.group },
  row: { flexDirection: 'row', gap: Spacing.group },
  tile: { flex: 1, minWidth: 0, borderRadius: BorderRadius.card, borderWidth: 1, padding: Spacing.row },
  top: { flexDirection: 'row', alignItems: 'center', minHeight: 40, gap: Spacing.element },
  value: { flex: 1, minWidth: 0 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.micro },
  label: { flex: 1, fontSize: 13, lineHeight: LineHeight.bodySmall, fontFamily: FontFamily.medium },
  note: { fontSize: FontSize.caption, lineHeight: LineHeight.caption, fontFamily: FontFamily.semibold, marginTop: Spacing.element },
  detail: { fontSize: FontSize.caption, lineHeight: LineHeight.caption, fontFamily: FontFamily.medium, marginTop: Spacing.nano },
  detailAlone: { marginTop: Spacing.element },
});
