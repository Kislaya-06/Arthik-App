import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import * as Haptics from 'expo-haptics';
import ArrowRight from 'lucide-react-native/icons/arrow-right';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import { useTheme } from '../../store/themeStore';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import { BorderRadius, ControlHeight, FontFamily, FontSize, Motion } from '../../config/theme';

export interface SlideToConfirmProps {
  /** Says what the slide does: "Slide to deposit ₹500". */
  label: string;
  /** May return a promise; the thumb goes back once it is done (if the sheet is still open, for example after an error). */
  onConfirm: () => void | Promise<void>;
  disabled?: boolean;
  loading?: boolean;
  /** Colours for a coloured sheet. Default: mint track, navy text, white thumb. */
  trackColor?: string;
  labelColor?: string;
  thumbIconColor?: string;
}

const THUMB = 48;
const INSET = (ControlHeight.cta - THUMB) / 2;
/** Released past this share of the way = confirmed. Earlier = nothing happens and the thumb goes back. */
const CONFIRM_AT = 0.85;

/**
 * "Slide to …": the last step of a rare money move (Gullak deposit, marking money as paid back, changing the
 * budget type), where a stray tap must not be enough. Everyday saves stay normal buttons.
 */
export const SlideToConfirm: React.FC<SlideToConfirmProps> = ({
  label,
  onConfirm,
  disabled = false,
  loading = false,
  trackColor,
  labelColor,
  thumbIconColor,
}) => {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const text = labelColor ?? colors.forestGreen;
  const x = useSharedValue(0);
  const startX = useSharedValue(0);
  const travel = useSharedValue(1);
  const past = useSharedValue(false);
  const [confirmed, setConfirmed] = useState(false);
  const firing = useRef(false);
  const backTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(onConfirm);
  latest.current = onConfirm;
  const blocked = disabled || loading || confirmed;

  useEffect(() => () => {
    if (backTimer.current) clearTimeout(backTimer.current);
  }, []);

  const { confirm, tick } = useMemo(() => ({
    tick: () => {
      Haptics.selectionAsync().catch(() => {});
    },
    confirm: async () => {
      if (firing.current) return;
      firing.current = true;
      setConfirmed(true);
      try {
        await latest.current();
      } finally {
        // A finished sheet is closed by now. Still open = it did not work: the thumb goes back to try again.
        backTimer.current = setTimeout(() => {
          firing.current = false;
          setConfirmed(false);
          x.value = withTiming(0, { duration: Motion.duration.standard });
        }, 600);
      }
    },
  }), [x]);

  const gesture = useMemo(() => {
    const pan = Gesture.Pan()
      .enabled(!blocked)
      .activeOffsetX(8)
      .failOffsetY([-16, 16]) // a vertical scroll that starts on the button still scrolls
      .onStart(() => {
        startX.value = x.value;
        past.value = false;
      })
      .onUpdate((e) => {
        x.value = Math.min(travel.value, Math.max(0, startX.value + e.translationX));
        const isPast = x.value >= travel.value * CONFIRM_AT;
        if (isPast !== past.value) {
          past.value = isPast;
          if (isPast) scheduleOnRN(tick);
        }
      })
      .onEnd((_e, success) => {
        if (success && x.value >= travel.value * CONFIRM_AT) {
          x.value = withTiming(travel.value, { duration: reduceMotion ? 0 : Motion.duration.press });
          scheduleOnRN(confirm);
        } else {
          x.value = reduceMotion ? 0 : withSpring(0, Motion.springs.sheet);
        }
      });
    // A tap does nothing but show which way to go.
    const tap = Gesture.Tap().enabled(!blocked && !reduceMotion).onEnd(() => {
      x.value = withSequence(withTiming(28, { duration: Motion.duration.snappy }), withSpring(0, Motion.springs.sheet));
    });
    return Gesture.Race(pan, tap);
  }, [blocked, reduceMotion, confirm, tick, x, startX, travel, past]);

  const thumbStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const labelStyle = useAnimatedStyle(() => ({
    opacity: interpolate(x.value, [0, travel.value * 0.45], [1, 0], Extrapolation.CLAMP),
  }));

  return (
    <GestureHandlerRootView style={styles.root}>
      <GestureDetector gesture={gesture}>
        <View
          onLayout={(e) => {
            travel.value = Math.max(1, e.nativeEvent.layout.width - ControlHeight.cta);
          }}
          accessible
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ disabled: blocked, busy: loading }}
          // A screen reader cannot drag: its double tap confirms.
          accessibilityActions={[{ name: 'activate' }]}
          onAccessibilityAction={() => {
            if (!blocked) void confirm();
          }}
          style={[styles.track, { backgroundColor: trackColor ?? colors.mintGreen, opacity: disabled ? 0.5 : 1 }]}
        >
          <Animated.View style={[styles.labelBox, labelStyle]}>
            <Text style={[styles.label, { color: text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {label}
            </Text>
          </Animated.View>
          <Animated.View style={[styles.chevrons, labelStyle]}>
            {[0.35, 0.6, 1].map((opacity) => (
              <ChevronRight key={opacity} size={16} strokeWidth={2.5} color={text} opacity={opacity} style={styles.chevron} />
            ))}
          </Animated.View>
          <Animated.View style={[styles.thumb, { backgroundColor: colors.white }, thumbStyle]}>
            {loading || confirmed ? (
              <ActivityIndicator size="small" color={thumbIconColor ?? colors.forestGreen} />
            ) : (
              <ArrowRight size={22} strokeWidth={2.4} color={thumbIconColor ?? colors.forestGreen} />
            )}
          </Animated.View>
        </View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
};

const styles = StyleSheet.create({
  // Its own gesture root: these buttons live in Modals, where Android needs one.
  root: { alignSelf: 'stretch', flex: 0 },
  track: {
    height: ControlHeight.cta,
    borderRadius: BorderRadius.pill,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  labelBox: { paddingHorizontal: ControlHeight.cta },
  label: { fontSize: FontSize.body, fontFamily: FontFamily.bold, textAlign: 'center' },
  chevrons: { position: 'absolute', right: 16, flexDirection: 'row' },
  chevron: { marginLeft: -7 },
  thumb: {
    position: 'absolute',
    left: INSET,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
