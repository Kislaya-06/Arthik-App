import React from 'react';
import { View, Text, StyleSheet, Pressable, StyleProp, ViewStyle, TextStyle } from 'react-native';
import { useTheme } from '../store/themeStore';
import { Spacing, FontSize, FontFamily } from '../config/theme';
import { RollingText } from './RollingText';

export interface BreathingStripTileConfig {
  label: string;
  value: string;
  valueColor?: string;
  unit?: string;
  subtext?: string;
  subtextFontFamily?: string;
  subtextStyle?: StyleProp<TextStyle>;
  subtextNumberOfLines?: number;
  adjustsFontSizeToFit?: boolean;
  minimumFontScale?: number;
  /** Short note under the number: plain text, never a box. */
  pillText?: string;
  /** Status dot before the note (INS-002). Never an emoji in the text. */
  pillIcon?: 'onTrack' | 'highBurn';
  pillVariant?: 'mint' | 'neutral';
  pillTextColor?: string;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'none' | 'header' | 'link' | 'image' | 'text';
}

export interface BreathingStripShellProps {
  /** null = no takeaway line (e.g. an empty week whose hero already says "No spending yet"). */
  takeawayText: string | null;
  takeawayStatus?: 'coral' | 'mintGreen' | 'neutral' | string;
  dotColor?: string;
  leftTile: BreathingStripTileConfig;
  rightTile: BreathingStripTileConfig;
  style?: StyleProp<ViewStyle>;
}

export const BreathingStripShell: React.FC<BreathingStripShellProps> = ({
  takeawayText,
  takeawayStatus,
  dotColor: customDotColor,
  leftTile,
  rightTile,
  style,
}) => {
  const { colors } = useTheme();

  // Vibrant status dot: coral for alerts, mint green for takeaways/positive
  const dotColor =
    customDotColor ||
    (takeawayStatus === 'coral' ? '#FF7A6E' : colors.mintGreen);

  const renderTile = (tile: BreathingStripTileConfig, isRight: boolean) => {
    const Container = tile.onPress ? Pressable : View;
    const containerProps = tile.onPress
      ? {
          onPress: tile.onPress,
          disabled: !tile.onPress,
          hitSlop: 6,
          accessibilityRole: tile.accessibilityRole || 'button',
          accessibilityLabel: tile.accessibilityLabel,
        }
      : {
          accessible: true,
          accessibilityLabel: tile.accessibilityLabel,
        };

    return (
      <Container
        style={isRight ? styles.tileColRight : styles.tileCol}
        {...(containerProps as any)}
      >
        <Text
          style={[
            styles.tileLabel,
            { color: colors.textSecondary, fontFamily: FontFamily.semibold },
          ]}
        >
          {tile.label}
        </Text>

        <View style={styles.valueRow}>
          <RollingText
            text={tile.value}
            style={{
              fontSize: 20,
              lineHeight: 26,
              fontFamily: FontFamily.bold,
              color: tile.valueColor || colors.textPrimary,
            }}
          />
          {tile.unit ? (
            <Text
              style={[
                styles.tileUnit,
                { color: colors.textSecondary, fontFamily: FontFamily.medium },
              ]}
            >
              {tile.unit}
            </Text>
          ) : null}
        </View>

        {tile.subtext ? (
          <Text
            style={[
              styles.tileSubtext,
              {
                color: colors.textSecondary,
                fontFamily: tile.subtextFontFamily || FontFamily.medium,
              },
              tile.subtextStyle,
            ]}
            numberOfLines={tile.subtextNumberOfLines ?? 2}
            adjustsFontSizeToFit={tile.adjustsFontSizeToFit}
            minimumFontScale={tile.minimumFontScale}
          >
            {tile.subtext}
          </Text>
        ) : null}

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
                styles.noteText,
                {
                  color: tile.pillTextColor || (tile.pillVariant === 'mint' ? colors.mintText : colors.textSecondary),
                  fontFamily: FontFamily.medium,
                },
              ]}
              numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
            >
              {tile.pillText}
            </Text>
          </View>
        ) : null}
      </Container>
    );
  };

  return (
    <View
      style={[
        styles.container,
        style,
      ]}
    >
      {/* ── Top Row: Smart Takeaway (left out when it would only repeat the hero) ── */}
      {takeawayText ? (
        <>
          <View style={styles.takeawayRow}>
            <View style={[styles.statusDot, { backgroundColor: dotColor }]} />
            <Text
              style={[
                styles.takeawayText,
                { color: colors.textPrimary, fontFamily: FontFamily.semibold },
              ]}
            >
              {takeawayText}
            </Text>
          </View>

          {/* Subtle Divider */}
          <View
            style={[styles.divider, { backgroundColor: colors.borderSubtle }]}
          />
        </>
      ) : null}

      {/* ── Bottom Row: Dual Spacious Tiles ── */}
      <View style={styles.dualTilesRow}>
        {renderTile(leftTile, false)}

        {/* Vertical Divider */}
        <View
          style={[
            styles.verticalDivider,
            { backgroundColor: colors.borderSubtle },
          ]}
        />

        {renderTile(rightTile, true)}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    // No card: the verdict and the two numbers sit straight on the screen, under the hero.
    paddingHorizontal: Spacing.micro,
    marginBottom: 0,
  },
  takeawayRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.element,
    marginBottom: 12,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 5,
    flexShrink: 0,
  },
  takeawayText: {
    fontSize: FontSize.bodySmall, // 14
    lineHeight: 19,
    flex: 1,
  },
  divider: {
    height: 1,
    width: '100%',
    marginBottom: 12,
  },
  dualTilesRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  tileCol: {
    flex: 1,
    paddingRight: 10,
  },
  verticalDivider: {
    width: 1,
    alignSelf: 'stretch',
    marginHorizontal: 2,
  },
  tileColRight: {
    flex: 1,
    paddingLeft: 12,
  },
  tileLabel: {
    fontSize: 12.5,
    marginBottom: Spacing.nano,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  tileUnit: {
    fontSize: 12.5,
  },
  tileSubtext: {
    fontSize: 12,
    lineHeight: 16,
    marginTop: 4,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.micro,
    marginTop: 4,
  },
  noteText: {
    fontSize: 12,
    lineHeight: 16,
    flexShrink: 1,
  },
  pillDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
});
