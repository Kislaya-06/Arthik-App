import React from 'react';
import { FIXED_SHAPE_MAX_FONT_SCALE } from '../../lib/fontScale';
import { View, Text, StyleSheet, ViewStyle, TextStyle, StyleProp } from 'react-native';
import { useTheme } from '../../store/themeStore';
import { FontSize, FontFamily, LineHeight, Spacing } from '../../config/theme';

export type StatusBadgeVariant = 'success' | 'warning' | 'danger' | 'neutral' | 'gullak';

export interface StatusBadgeProps {
  label: string;
  variant?: StatusBadgeVariant;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  testID?: string;
}

/**
 * Standardized StatusBadge primitive for Arthik.
 * A status is plain coloured text (14px semibold), never a pill: a pill shape means it can be tapped (ADR 0026).
 */
export const StatusBadge: React.FC<StatusBadgeProps> = ({
  label,
  variant = 'neutral',
  icon,
  style,
  textStyle,
  accessibilityLabel,
  testID,
}) => {
  const { colors } = useTheme();
  const textColor =
    variant === 'success' || variant === 'gullak' ? colors.mintText
    : variant === 'warning' ? colors.coralText
    : variant === 'danger' ? colors.danger
    : colors.textSecondary;

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel || `${label} status`}
      testID={testID}
      style={[styles.badgeBase, style]}
    >
      {icon ? <View style={styles.iconContainer}>{icon}</View> : null}
      <Text
        numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}
        maxFontSizeMultiplier={FIXED_SHAPE_MAX_FONT_SCALE}
        style={[
          styles.labelText,
          {
            color: textColor,
          },
          textStyle,
        ]}
      >
        {label}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badgeBase: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  iconContainer: {
    marginRight: Spacing.micro,
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelText: {
    fontFamily: FontFamily.semibold,
    fontSize: FontSize.bodySmall,
    lineHeight: LineHeight.bodySmall,
    textAlign: 'center',
  },
});
