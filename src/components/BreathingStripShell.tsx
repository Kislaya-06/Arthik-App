import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../store/themeStore';
import { Spacing, FontSize, FontFamily, LineHeight } from '../config/theme';
import type { ThemeColors } from '../config/theme';
import { formatCurrency } from '../lib/formatters';
import { InsightTile, TileRing } from './InsightTile';

export interface BreathingStripTileConfig {
  label: string;
  value: string;
  valueColor?: string;
  subtext?: string;
  /** Short note under the number: plain text, never a box. */
  pillText?: string;
  /** Status dot before the note (INS-002). Never an emoji in the text. */
  pillIcon?: 'onTrack' | 'highBurn';
  pillVariant?: 'mint' | 'neutral';
  /** Days ring at the top right: how much of the period is still left. */
  daysRing?: { left: number; total: number };
  /** Share ring at the top right: how much is used. */
  shareRing?: { share: number; color: string };
  /** Plain card instead of the tint of its place. */
  isPlain?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
}

export interface SecondTileProps {
  /** false = the period has no budget of its own: money in takes the place of Gullak (GUL-002). */
  showsGullak?: boolean;
  moneyIn?: number;
  moneyInNote?: string;
  /** Left out when Savings cannot open (Pure Mode). */
  onPressSavings?: () => void;
}

/** The second tile of every tab: what went to Gullak, or the money that came in. One place, never empty. */
export function secondTile(
  { showsGullak = true, moneyIn = 0, moneyInNote, onPressSavings }: SecondTileProps,
  gullak: { label: string; saved: number; note: string; period: string },
  colors: ThemeColors
): BreathingStripTileConfig {
  if (!showsGullak) {
    return {
      label: 'Money in',
      value: formatCurrency(moneyIn),
      valueColor: moneyIn > 0 ? colors.mintText : colors.textPrimary,
      pillText: moneyInNote,
      isPlain: true,
      accessibilityLabel: `Money in this ${gullak.period}: ${formatCurrency(moneyIn)}. ${moneyInNote ?? ''}`.trim(),
    };
  }
  const value = gullak.saved > 0 ? `+${formatCurrency(gullak.saved)}` : formatCurrency(0);
  return {
    label: gullak.label,
    value,
    valueColor: gullak.saved > 0 ? colors.inkGullak : colors.textPrimary,
    pillText: gullak.note,
    pillVariant: 'neutral',
    onPress: onPressSavings,
    accessibilityLabel: `Gullak this ${gullak.period}: ${value}, ${gullak.note}.${onPressSavings ? ' Tap to open Savings.' : ''}`,
  };
}

export interface BreathingStripShellProps {
  /** null = no takeaway line (e.g. an empty week whose hero already says "No spending yet"). */
  takeawayText: string | null;
  takeawayStatus?: 'coral' | 'mintGreen' | 'neutral' | string;
  leftTile: BreathingStripTileConfig;
  rightTile: BreathingStripTileConfig;
  /** A full-width tile between the two rows. */
  wideTile?: BreathingStripTileConfig | null;
  /** Second row of the grid (largest purchase, expenses logged). */
  children?: React.ReactNode;
}

/** The verdict line and the grid of number tiles under the Insights top card. */
export const BreathingStripShell: React.FC<BreathingStripShellProps> = ({
  takeawayText,
  takeawayStatus,
  leftTile,
  rightTile,
  wideTile,
  children,
}) => {
  const { colors } = useTheme();

  const renderTile = (tile: BreathingStripTileConfig, tint?: string, ink?: string) => (
    <InsightTile
      value={tile.value}
      valueColor={tile.valueColor ?? ink}
      label={tile.label}
      tint={tile.isPlain ? undefined : tint}
      accessory={tile.daysRing
        ? <TileRing share={tile.daysRing.left / Math.max(1, tile.daysRing.total)} color={colors.inkDays} />
        : tile.shareRing ? <TileRing {...tile.shareRing} /> : undefined}
      onPress={tile.onPress}
      accessibilityLabel={tile.accessibilityLabel}
    >
      {tile.pillText ? (
        <View style={styles.noteRow}>
          {tile.pillIcon ? (
            <View
              style={[
                styles.pillDot,
                { backgroundColor: tile.pillIcon === 'highBurn' ? colors.coralText : colors.mintText },
              ]}
            />
          ) : null}
          <Text
            style={[
              styles.note,
              styles.noteText,
              { color: tile.pillVariant === 'mint' ? colors.mintText : colors.textSecondary },
            ]}
          >
            {tile.pillText}
          </Text>
        </View>
      ) : null}
      {tile.subtext ? <Text style={[styles.note, styles.subtext, { color: colors.textPrimary }]}>{tile.subtext}</Text> : null}
    </InsightTile>
  );

  return (
    <View>
      {takeawayText ? (
        <View style={styles.takeawayRow}>
          <View
            style={[
              styles.statusDot,
              { backgroundColor: takeawayStatus === 'coral' ? '#FF7A6E' : colors.mintGreen },
            ]}
          />
          <Text style={[styles.takeawayText, { color: colors.textPrimary }]}>{takeawayText}</Text>
        </View>
      ) : null}

      <View style={styles.grid}>
        <View style={styles.row}>
          {renderTile(leftTile, colors.tintDays, colors.inkDays)}
          {renderTile(rightTile, colors.tintGullak)}
        </View>
        {wideTile ? <View style={styles.row}>{renderTile(wideTile)}</View> : null}
        {children ? <View style={styles.row}>{children}</View> : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  takeawayRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.element,
    paddingHorizontal: Spacing.micro,
    marginBottom: Spacing.group,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4, marginTop: 5, flexShrink: 0 },
  takeawayText: { fontSize: FontSize.bodySmall, lineHeight: 19, fontFamily: FontFamily.semibold, flex: 1 },
  grid: { gap: Spacing.group },
  row: { flexDirection: 'row', gap: Spacing.group },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.micro, marginTop: Spacing.element },
  note: { fontSize: FontSize.caption, lineHeight: LineHeight.caption, fontFamily: FontFamily.semibold },
  noteText: { flexShrink: 1 },
  subtext: { marginTop: Spacing.element },
  pillDot: { width: 7, height: 7, borderRadius: 3.5 },
});
