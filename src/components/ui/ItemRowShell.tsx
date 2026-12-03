import React from 'react';
import { View, Text, StyleSheet, Pressable, Animated, useAnimatedValue } from 'react-native';
import { ThemeColors, FontFamily, FontSize, LineHeight, Spacing, BorderRadius, Motion } from '../../config/theme';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import { AmountText } from './AmountText';
import { formatCurrency } from '../../lib/formatters';

export interface ItemRowShellProps {
  iconBadge: React.ReactNode;
  title: string;
  subtitle: string;
  amount: number;
  direction?: 'income' | 'expense';
  signed?: boolean;
  dateStr: string;
  colors: ThemeColors;
  isDark: boolean;
  onPress?: () => void;
  phaseAOpacity?: Animated.AnimatedInterpolation<number> | Animated.Value;
  phaseATranslateY?: Animated.AnimatedInterpolation<number> | Animated.Value;
}

const ItemRowShellBase: React.FC<ItemRowShellProps> = ({
  iconBadge,
  title,
  subtitle,
  amount,
  direction = 'expense',
  signed = true,
  dateStr,
  colors,
  isDark,
  onPress,
  phaseAOpacity,
  phaseATranslateY,
}) => {
  const reduceMotion = useReduceMotion();
  const pressScale = useAnimatedValue(1);

  const handlePressIn = () => {
    if (reduceMotion) return;
    Animated.spring(pressScale, {
      toValue: Motion.scale.press,
      tension: Motion.springs.press.tension,
      friction: Motion.springs.press.friction,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    if (reduceMotion) return;
    Animated.spring(pressScale, {
      toValue: 1,
      tension: Motion.springs.release.tension,
      friction: Motion.springs.release.friction,
      useNativeDriver: true,
    }).start();
  };

  // The line is on the outer view: inside the rounded press area its ends were cut into little curves.
  const dividerStyle = [styles.divider, { borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)' }];

  const a11yLabel = `${title}, ${direction} ${formatCurrency(amount)}, ${subtitle}${dateStr ? `, ${dateStr}` : ''}`;

  const isPhaseAActive = phaseAOpacity !== undefined || phaseATranslateY !== undefined;

  const rowContent = (
    <Animated.View
      style={[
        styles.txRow,
        {
          transform: [{ scale: pressScale }],
        },
      ]}
    >
      <Animated.View
        style={[
          styles.badgeAndMiddle,
          isPhaseAActive
            ? {
                opacity: phaseAOpacity ?? 1,
                transform: phaseATranslateY ? [{ translateY: phaseATranslateY }] : undefined,
              }
            : null,
        ]}
      >
        {iconBadge}
        <View style={styles.txMiddle}>
          <Text style={[styles.txTitle, { color: colors.textPrimary }]} numberOfLines={2}>
            {title}
          </Text>
          <Text style={[styles.txSubtitle, { color: colors.textSecondary }]} numberOfLines={2}>
            {subtitle}
          </Text>
        </View>
      </Animated.View>
      <View style={styles.txRight}>
        <AmountText
          role="row"
          value={amount}
          direction={direction}
          signed={signed}
          fit
        />
        {dateStr ? <Text style={[styles.txDate, { color: colors.textMuted }]}>{dateStr}</Text> : null}
      </View>
    </Animated.View>
  );

  if (onPress) {
    return (
      <View style={dividerStyle}>
        <Pressable
          onPress={onPress}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          style={({ pressed }) => [
            styles.pressableContainer,
            {
              backgroundColor: pressed
                ? (isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(0, 0, 0, 0.02)')
                : 'transparent',
            },
          ]}
          accessible
          accessibilityRole="button"
          accessibilityLabel={a11yLabel}
        >
          {rowContent}
        </Pressable>
      </View>
    );
  }

  return (
    <View
      style={dividerStyle}
      accessible
      accessibilityLabel={a11yLabel}
    >
      {rowContent}
    </View>
  );
};

export const ItemRowShell = React.memo(ItemRowShellBase);

const styles = StyleSheet.create({
  divider: {
    borderBottomWidth: 1,
  },
  pressableContainer: {
    borderRadius: BorderRadius.card,
    overflow: 'hidden',
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  badgeAndMiddle: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  txMiddle: {
    flex: 1,
    marginStart: Spacing.group,
    justifyContent: 'center',
  },
  txTitle: {
    fontSize: FontSize.body,
    lineHeight: LineHeight.body,
    fontFamily: FontFamily.semibold,
    letterSpacing: -0.2,
  },
  txSubtitle: {
    fontSize: FontSize.bodySmall,
    lineHeight: LineHeight.bodySmall,
    fontFamily: FontFamily.medium,
    marginTop: 2,
  },
  txRight: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    marginStart: Spacing.group,
    // Shrinks (never below the title's share) so a huge amount fits instead of squeezing the title away.
    flexShrink: 1,
    maxWidth: '55%',
  },
  txDate: {
    fontSize: FontSize.caption,
    lineHeight: LineHeight.caption,
    fontFamily: FontFamily.medium,
    marginTop: 2,
  },
});
