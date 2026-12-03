/**
 * A card whose background IS the progress bar: it fills from the left with a soft wavy edge as money is used
 * (ADR 0027). Only a transform moves. `ratio={null}` = nothing to measure (no budget): a plain tinted card.
 * The edge drifts like slow water when the screen opens: the shape slides up by exactly one wave, on the UI thread, and
 * rests (an idle screen must not keep drawing frames). The fill level and the text never move with it. It does not run when
 * the screen or the app is not in front, with reduce motion, and when no edge is visible (empty or full).
 */
import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Animated as RNAnimated, View, StyleSheet, StyleProp, ViewStyle, AccessibilityRole, useAnimatedValue } from 'react-native';
import Animated, { Easing, SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import { useAppActive } from '../../hooks/useAppActive';
import { useRestKey } from '../../hooks/useRestKey';
import { useSafeIsFocused } from '../../hooks/useFocusEntry';
import { clampFill, fillEdgePath, fillWavePeriod, FILL_WAVE } from '../../lib/fillEdge';

/** One wave passes in this time, then the edge is still: slow enough to read over. */
const WAVE_MS = 6000;
/** Just after the 500ms fill has landed. */
const REST_MS = 520;

/** The sideways fill position. Keyed on the rest key and mounted only after layout, so its first-render style is the real one. */
const FillTravel: React.FC<{ progress: SharedValue<number>; width: number; children: React.ReactNode }> = ({ progress, width, children }) => {
  // 0 hides the whole wave on the left, 1 pushes it past the right edge (the shape starts one wave early, so no gap opens on the left).
  const style = useAnimatedStyle(
    () => ({ transform: [{ translateX: -width - FILL_WAVE + progress.value * (width + FILL_WAVE * 2) }] }),
    [width]
  );
  return <Animated.View style={style}>{children}</Animated.View>;
};

interface Props {
  ratio: number | null;
  baseColor: string;
  fillColor: string;
  style?: StyleProp<ViewStyle>;
  accessible?: boolean;
  accessibilityRole?: AccessibilityRole;
  accessibilityLabel?: string;
  children: React.ReactNode;
}

export const FillSurface: React.FC<Props> = ({ ratio, baseColor, fillColor, style, children, ...a11y }) => {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const reduceMotion = useReduceMotion();
  const target = ratio === null ? 0 : clampFill(ratio);
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = reduceMotion ? target : withTiming(target, { duration: 500, easing: Easing.out(Easing.cubic) });
  }, [target, reduceMotion, progress]);

  const [restKey, restAfter] = useRestKey();
  useEffect(() => {
    restAfter(REST_MS, () => { progress.value = target; });
  }, [target, reduceMotion, size.w, progress, restAfter]);

  const drift = useAnimatedValue(0);
  const focused = useSafeIsFocused();
  const appActive = useAppActive();
  const drifting = target > 0 && target < 1 && focused && appActive && !reduceMotion;

  // Layout effect: it is cleaned up when a tab is frozen (freezeOnBlur), so a hidden screen never keeps animating.
  useLayoutEffect(() => {
    if (!drifting) return;
    drift.setValue(0);
    const wave = RNAnimated.timing(drift, { toValue: 1, duration: WAVE_MS, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false });
    wave.start();
    return () => wave.stop();
  }, [drifting, drift]);

  const period = fillWavePeriod(size.h);
  const path = useMemo(() => fillEdgePath(size.w + FILL_WAVE, size.h), [size]);

  return (
    <View
      {...a11y}
      style={[style, styles.clip, { backgroundColor: baseColor }]}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      }}
    >
      {/* The drift wraps the keyed layer: remounting the native-driver view itself would stop the wave. */}
      {ratio !== null && size.w > 0 && (
        <RNAnimated.View pointerEvents="none" style={[styles.fill, { transform: [{ translateY: drift.interpolate({ inputRange: [0, 1], outputRange: [0, -period] }) }] }]}>
          <FillTravel key={restKey} progress={progress} width={size.w}>
            <Svg width={size.w + FILL_WAVE * 2 + 2} height={size.h + period}>
              <Path d={path} fill={fillColor} />
            </Svg>
          </FillTravel>
        </RNAnimated.View>
      )}
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  fill: { position: 'absolute', left: -FILL_WAVE, top: 0 },
});
