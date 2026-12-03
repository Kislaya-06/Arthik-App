import React, { useRef, useEffect } from 'react';
import {
  View, Text, StyleSheet, Pressable,
} from 'react-native';
import Reanimated, {
  useSharedValue,
  useAnimatedStyle,
  withSequence,
  withTiming,
  withSpring,
  withDelay,
  cancelAnimation,
  Easing as REasing,
} from 'react-native-reanimated';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import * as Haptics from 'expo-haptics';
import { Spacing, FontSize, FontFamily } from '../../config/theme';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import { useTheme } from '../../store/themeStore';

export interface PeriodNavigatorProps {
  dateLabel: string;
  subLabel: string;
  offset: number;
  minOffset: number;
  dotCount: number;
  activeDotIndex: number;
  hasPrevData: boolean;  // false → grey left arrow (no expenses in prev period)
  onPrev: () => void;
  onNext: () => void;
}

export const PeriodNavigator: React.FC<PeriodNavigatorProps> = ({
  dateLabel, subLabel, offset, minOffset, dotCount, activeDotIndex, hasPrevData, onPrev, onNext,
}) => {
  const { colors } = useTheme();
  // It sits on the coral top card, which is bright in every theme.
  const ink = colors.forestGreen;
  const arrowBg = 'rgba(26, 43, 76, 0.10)';
  const isAtCurrent = offset === 0;
  // Block going back if at oldest period with data
  const isAtOldest = offset <= minOffset || hasPrevData === false;

  // Each dot slot is (inactive dot width 6 + gap 8) = 14px
  const DOT_SLOT = 14;

  // Elastic pill animation: independent left position and width values
  const slideLeft = useSharedValue(activeDotIndex * DOT_SLOT);
  const slideWidth = useSharedValue(16);
  const reduceMotion = useReduceMotion();
  const prevIndex = useRef(activeDotIndex);

  useEffect(() => {
    const from = prevIndex.current;
    const to = activeDotIndex;
    if (from === to) return;
    prevIndex.current = to;

    cancelAnimation(slideLeft);
    cancelAnimation(slideWidth);

    const targetLeft = to * DOT_SLOT;

    if (reduceMotion) {
      slideLeft.value = targetLeft;
      slideWidth.value = 16;
      return;
    }

    const distance = Math.abs(to - from);
    const maxStretch = 16 + distance * DOT_SLOT;

    const springCfg = { stiffness: 447.4, damping: 49, mass: 1 };
    const timeCfg = { duration: 130, easing: REasing.out(REasing.quad) };

    if (to > from) {
      // Moving right: width stretches first, then left springs forward while width shrinks
      slideWidth.value = withSequence(
        withTiming(maxStretch, timeCfg),
        withSpring(16, springCfg)
      );
      slideLeft.value = withSequence(
        withDelay(130, withSpring(targetLeft, springCfg))
      );
    } else {
      // Moving left: leading edge (left) springs forward immediately with spring deceleration,
      // while width stretches to keep trailing edge anchored, then shrinks back
      slideLeft.value = withSpring(targetLeft, springCfg);
      slideWidth.value = withSequence(
        withTiming(maxStretch, timeCfg),
        withSpring(16, springCfg)
      );
    }
  }, [activeDotIndex, slideLeft, slideWidth, reduceMotion]);

  const pillStyle = useAnimatedStyle(() => ({
    left: slideLeft.value,
    width: slideWidth.value,
  }));

  return (
    <View style={navStyles.container}>
      {/* Arrow row */}
      <View style={navStyles.row}>
        <Pressable
          accessibilityRole="button" accessibilityLabel="Previous period"
          onPress={() => {
            Haptics.selectionAsync().catch(() => { });
            onPrev();
          }}
          disabled={isAtOldest}
          hitSlop={12}
          style={({ pressed }) => [
            navStyles.arrowBtn,
            { backgroundColor: arrowBg },
            isAtOldest && navStyles.arrowDisabled,
            pressed && !isAtOldest && {
              opacity: 0.7,
              transform: [{ scale: reduceMotion ? 1 : 0.92 }],
            },
          ]}
        >
          <ChevronLeft size={16} color={ink} />
        </Pressable>

        <View style={navStyles.labelBlock}>
          <Text
            style={[navStyles.dateLabel, { color: ink, fontFamily: FontFamily.semibold }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
          >
            {dateLabel}
          </Text>
          {!!subLabel && (
            <Text
              style={[navStyles.subLabel, { color: ink, fontFamily: FontFamily.medium }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              {subLabel}
            </Text>
          )}
        </View>

        <Pressable
          accessibilityRole="button" accessibilityLabel="Next period"
          onPress={() => {
            Haptics.selectionAsync().catch(() => { });
            onNext();
          }}
          disabled={isAtCurrent}
          hitSlop={12}
          style={({ pressed }) => [
            navStyles.arrowBtn,
            { backgroundColor: arrowBg },
            isAtCurrent && navStyles.arrowDisabled,
            pressed && !isAtCurrent && {
              opacity: 0.7,
              transform: [{ scale: reduceMotion ? 1 : 0.92 }],
            },
          ]}
        >
          <ChevronRight size={16} color={ink} />
        </Pressable>
      </View>

      {/* Pagination dots with stretchy elastic sliding pill */}
      {dotCount > 1 && (
        <View style={navStyles.dotsRow}>
          {/* Static ghost dots with left-to-right emergence progression */}
          {Array.from({ length: dotCount }).map((_, i) => {
            // Older history on the left is softly faded, smoothly emerging towards the current period on the right
            const progress = dotCount > 1 ? i / (dotCount - 1) : 1;
            const dotOpacity = 0.2 + progress * 0.45;
            const dotScale = 0.82 + progress * 0.18;

            return (
              <View
                key={i}
                style={[
                  navStyles.dot,
                  { width: i === activeDotIndex ? 16 : 6 },
                  {
                    backgroundColor: ink,
                    opacity: dotOpacity,
                    transform: [{ scale: dotScale }],
                  },
                ]}
              />
            );
          })}
          {/* Animated pill that stretches and snaps over the dots */}
          <Reanimated.View
            style={[
              navStyles.dot,
              navStyles.activePill,
              { backgroundColor: ink },
              pillStyle,
            ]}
          />
        </View>
      )}
    </View>
  );
};

export const navStyles = StyleSheet.create({
  container: { alignItems: 'center', marginTop: Spacing.group },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.group },
  arrowBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowDisabled: { opacity: 0.35 },
  labelBlock: { alignItems: 'center', minWidth: 160, maxWidth: 220, flexShrink: 1 },
  dateLabel: { fontSize: FontSize.cta },
  subLabel: { fontSize: FontSize.bodySmall, marginTop: Spacing.nano },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.element,
    marginTop: Spacing.element,
    position: 'relative',
  },
  dot: { height: 6, borderRadius: 3 },
  // Absolutely-positioned elastic pill drawn on top of the ghost dots
  activePill: {
    position: 'absolute',
    top: 0,
    left: 0,
    height: 6,
    borderRadius: 3,
  },
});
