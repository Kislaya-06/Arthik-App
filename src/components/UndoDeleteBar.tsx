import React from 'react';
import { Text, StyleSheet } from 'react-native';
import Animated, { FadeInDown, FadeOutDown, Easing } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../store/themeStore';
import { useUndoDeleteStore } from '../store/undoDeleteStore';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { PressableOpacity } from './ui/PressableOpacity';
import { PRESS_DIM_OPACITY } from '../lib/pressFeedback';
import { BorderRadius, FontFamily, FontSize, LineHeight, Spacing } from '../config/theme';

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

/** "Deleted ₹90. Undo" bar of History swipe-delete (see undoDeleteStore). `bottom` = space above the nav bar. */
export const UndoDeleteBar: React.FC<{ bottom: number }> = ({ bottom }) => {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const pending = useUndoDeleteStore((s) => s.pending);
  const undo = useUndoDeleteStore((s) => s.undo);

  if (!pending) return null;
  return (
    <Animated.View
      key={pending.id}
      entering={reduceMotion ? undefined : FadeInDown.duration(200).easing(EASE_OUT)}
      exiting={reduceMotion ? undefined : FadeOutDown.duration(160)}
      style={[styles.bar, { bottom, backgroundColor: colors.card, borderColor: colors.border }]}
      accessibilityLiveRegion="polite"
    >
      <Text style={[styles.message, { color: colors.textPrimary }]} numberOfLines={2}>
        {pending.message}
      </Text>
      <PressableOpacity
        activeOpacity={PRESS_DIM_OPACITY}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          undo();
        }}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        style={styles.undoBtn}
        accessibilityRole="button"
        accessibilityLabel="Undo delete"
      >
        <Text style={[styles.undoText, { color: colors.mintText }]}>Undo</Text>
      </PressableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: Spacing.gutter,
    right: Spacing.gutter,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: BorderRadius.input,
    paddingLeft: 16,
    paddingRight: 4,
    minHeight: 48,
  },
  message: {
    flex: 1,
    fontSize: FontSize.bodySmall,
    lineHeight: LineHeight.bodySmall,
    fontFamily: FontFamily.medium,
    paddingVertical: 8,
  },
  undoBtn: {
    minHeight: 44,
    minWidth: 56,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  undoText: {
    fontSize: FontSize.body,
    fontFamily: FontFamily.semibold,
  },
});
