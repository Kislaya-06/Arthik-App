import React, { useMemo } from 'react';
import { View, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { getSubtleBadgeColors } from '../lib/colorUtils';

/**
 * The app's one icon badge (name kept: AGENTS.md §9.9). It is a quiet flat wash of `color` with the icon in
 * a readable shade of it: no gradient, no rim light.
 */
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
  const { backgroundColor, iconColor } = useMemo(() => getSubtleBadgeColors(color, isDark), [color, isDark]);

  return (
    <View style={[styles.container, { width: size, height: size, borderRadius: size / 2, backgroundColor }, style]}>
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
