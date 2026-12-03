import React, { useMemo } from 'react';
import { View, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { getBadgeColors } from '../lib/colorUtils';

/**
 * The app's one icon badge (name kept: AGENTS.md §9.9). It is a soft solid pastel of `color` with a navy
 * icon on a rounded square: no gradient, no rim light. A circle is only for people (Ledger initials, via `style`)
 * and for the 24dp badge inside a category chip, where it follows the chip's round end.
 */
const badgeRadius = (size: number) => (size <= 24 ? size / 2 : Math.round(size * 0.32));

export interface GradientIconBadgeProps {
  size?: number;
  color?: string;
  isDark?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode | ((props: { iconColor: string }) => React.ReactNode);
}

export const GradientIconBadge: React.FC<GradientIconBadgeProps> = ({
  size = 48,
  color = '#ADEBB3',
  isDark = false,
  style,
  children,
}) => {
  const { backgroundColor, iconColor } = useMemo(() => getBadgeColors(color, isDark), [color, isDark]);

  return (
    <View style={[styles.container, { width: size, height: size, borderRadius: badgeRadius(size), backgroundColor }, style]}>
      {typeof children === 'function' ? children({ iconColor }) : children}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
