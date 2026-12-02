/**
 * One row of an Insights list. It has no card of its own: put rows inside <InsightList>, which draws the one
 * surface and the hairlines between rows (like the grouped lists of big finance apps).
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import { useTheme } from '../store/themeStore';
import { Spacing, FontSize, FontFamily } from '../config/theme';
import { GradientIconBadge } from './GradientIconBadge';
import { PressableOpacity } from './ui/PressableOpacity';
import { PRESS_DIM_OPACITY } from '../lib/pressFeedback';

export interface BehavioralInsightRowProps {
  icon: React.FC<{ size: number; color: string; strokeWidth?: number }>;
  badgeColor: string;
  title: string;
  headline: string;
  detail: string;
  /** The key number, big on the right (like a bank app row): the name goes in `headline`. */
  value?: string;
  /** Short result on the right ("54% of year", "Over"): plain coloured text, no box. */
  pillText?: string | null;
  pillColor?: string;
  onPress?: () => void;
  accessibilityLabel?: string;
}

export const BehavioralInsightRow: React.FC<BehavioralInsightRowProps> = ({
  icon: Icon,
  badgeColor,
  title,
  headline,
  detail,
  value,
  pillText,
  pillColor,
  onPress,
  accessibilityLabel,
}) => {
  const { colors, isDark } = useTheme();

  return (
    <PressableOpacity
      activeOpacity={PRESS_DIM_OPACITY}
      style={styles.container}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'summary'}
      accessibilityLabel={accessibilityLabel || `${title}: ${headline}. ${detail}`}
    >
      <GradientIconBadge size={40} color={badgeColor} isDark={isDark}>
        {({ iconColor }) => <Icon size={20} color={iconColor} strokeWidth={2.2} />}
      </GradientIconBadge>

      <View style={styles.textWrapper}>
        <Text style={[styles.title, { color: colors.textSecondary, fontFamily: FontFamily.medium }]} numberOfLines={2} maxFontSizeMultiplier={1.3}>
          {title}
        </Text>
        <Text style={[styles.headline, { color: colors.textPrimary, fontFamily: FontFamily.semibold }]} maxFontSizeMultiplier={1.3}>
          {headline}
        </Text>
        <Text style={[styles.detail, { color: colors.textMuted, fontFamily: FontFamily.medium }]} maxFontSizeMultiplier={1.3}>
          {detail}
        </Text>
      </View>

      {(!!pillText || !!onPress || !!value) && (
        <View style={styles.trailing}>
          {(!!value || !!onPress) && (
            <View style={styles.valueRow}>
              {!!value && (
                <Text style={[styles.value, { color: colors.textPrimary, fontFamily: FontFamily.semibold }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                  {value}
                </Text>
              )}
              {!!onPress && <ChevronRight size={16} color={colors.textMuted} />}
            </View>
          )}
          {!!pillText && (
            <Text
              style={[styles.pillText, { color: pillColor || colors.textSecondary, fontFamily: FontFamily.semibold }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
            >
              {pillText}
            </Text>
          )}
        </View>
      )}
    </PressableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.block,
    paddingHorizontal: Spacing.block,
    gap: Spacing.block,
  },
  textWrapper: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 12.5,
    lineHeight: 16,
  },
  headline: {
    fontSize: FontSize.body,
    lineHeight: 22,
    marginTop: 1,
  },
  detail: {
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 2,
  },
  trailing: {
    alignItems: 'flex-end',
    gap: 2,
    flexShrink: 1,
    maxWidth: '40%',
  },
  valueRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.micro },
  value: { fontSize: FontSize.body, lineHeight: 22 },
  pillText: {
    fontSize: 12.5,
    lineHeight: 16,
  },
});
