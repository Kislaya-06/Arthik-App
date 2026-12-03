import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View, useWindowDimensions, useAnimatedValue } from 'react-native';
import Svg, { Defs, Ellipse, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../store/themeStore';
import { useAmbientStore } from '../store/ambientStore';
import { useSafeIsFocused } from '../hooks/useFocusEntry';
import {
  AMBIENT_ENABLED,
  AmbientMode,
  FADE_STOPS,
  GLOW_PROFILE,
  GLOW_RX,
  GLOW_RY,
  GRAIN_TILE_DP,
  GUST_ENVELOPE_STOPS,
  GUST_SLOTS,
  GUST_START,
  GustPlan,
  Palette,
  ToneKey,
  WASH_BOTTOM_SHARE,
  WIND_FADE_MS,
  WIND_REST_MS,
  firstGustDelayMs,
  getAmbientHeight,
  getGrainGrid,
  getPalette,
  gustCentre,
  planGust,
  toneForRoute,
} from '../lib/ambientBackground';
import { GRAIN_TILE_URI } from '../lib/ambientGrain';
import { WIND_SPRITE_URI } from '../lib/ambientWind';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { useAppActive } from '../hooks/useAppActive';

/**
 * Light across the TOP of a screen (see lib/ambientBackground.ts for the design): a tinted glow strongest at the very top,
 * fine film grain, and soft gusts of wind that drift in from the left or right edge and melt into the grain.
 *
 * Put it as the FIRST child of a screen's root view. It paints under everything else, ignores touches and is hidden from
 * screen readers. Its colour follows the screen automatically (green / violet / orange), it eases away to nothing where the
 * first card begins (no edge), and the user can switch it off in Profile.
 *
 * Why it can not stutter: a gust is a single native-driver animation over its whole life. There is no loop, so no loop point.
 * Why it does not cost battery: the wind blows once when the screen opens and is still after WIND_REST_MS. It blows again
 * (with new gusts) when the screen or the app comes back to the front.
 */

function useRouteNameSafe(): string | undefined {
  try {
    const nav = require('@react-navigation/native');
    return nav.useRoute().name;
  } catch {
    return undefined;
  }
}

/** One gust of wind. */
const Gust: React.FC<{ slot: number; palette: Palette; screenWidth: number; height: number; running: boolean }> = ({
  slot,
  palette,
  screenWidth,
  height,
  running,
}) => {
  const [plan] = useState<GustPlan>(() => planGust(Math.random, screenWidth));
  const [delayMs] = useState(() => firstGustDelayMs(slot, Math.random));
  const life = useAnimatedValue(0); // 0..1 over the gust's whole life (linear): opacity, spread, tilt, lift
  const pos = useAnimatedValue(0); // 0..1 eased: how far it has drifted in

  // Layout effect on purpose: it is cleaned up when a tab is frozen (freezeOnBlur) and re-run when it is revealed,
  // so a hidden screen never keeps animating in the background.
  useLayoutEffect(() => {
    if (!running) return;
    life.setValue(0); // invisible at 0, so nothing can pop
    pos.setValue(0);
    const anim = Animated.parallel([
      Animated.timing(life, { toValue: 1, duration: plan.durationMs, easing: Easing.linear, useNativeDriver: true }),
      Animated.timing(pos, { toValue: 1, duration: plan.durationMs, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]);
    const start = setTimeout(() => anim.start(), delayMs);
    return () => {
      clearTimeout(start);
      anim.stop();
    };
  }, [running, plan, delayMs, life, pos]);

  const mirror = plan.side === 'right' ? -1 : 1;
  const startX = GUST_START * screenWidth;
  const endX = gustCentre(plan, 1) * screenWidth;

  const translateX = pos.interpolate({
    inputRange: [0, 1],
    outputRange: plan.side === 'left' ? [startX, endX] : [screenWidth - startX, screenWidth - endX],
  });
  const translateY = life.interpolate({ inputRange: [0, 1], outputRange: [0, plan.lift] });
  const rotate = life.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${plan.tiltDeg}deg`] });
  const scaleX = life.interpolate({ inputRange: [0, 1], outputRange: [mirror, mirror * plan.spread] });
  const opacity = life.interpolate({
    inputRange: GUST_ENVELOPE_STOPS.map((s) => s.life),
    outputRange: GUST_ENVELOPE_STOPS.map((s) => s.opacity * plan.strength * palette.gustPeak),
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: -plan.widthDp / 2, // centred on x = 0 at rest, then moved by translateX
        top: plan.y * height - plan.heightDp / 2,
        width: plan.widthDp,
        height: plan.heightDp,
        opacity,
        transform: [{ translateX }, { translateY }, { rotate }, { scaleX }],
      }}
    >
      <Image
        source={{ uri: WIND_SPRITE_URI }}
        resizeMode="stretch"
        fadeDuration={0}
        style={{ width: plan.widthDp, height: plan.heightDp, tintColor: palette.gust }}
      />
    </Animated.View>
  );
};

/** Tinted base + a glow centred on the top edge: the strongest light is at the very top. */
const ToneWash: React.FC<{ palette: Palette; width: number; height: number; idSuffix: string }> = ({
  palette,
  width,
  height,
  idSuffix,
}) => (
  <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
    <Defs>
      <LinearGradient id={`ambient-wash${idSuffix}`} x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor={palette.wash} stopOpacity={palette.washAlpha} />
        <Stop offset="1" stopColor={palette.wash} stopOpacity={palette.washAlpha * WASH_BOTTOM_SHARE} />
      </LinearGradient>
      <RadialGradient id={`ambient-glow${idSuffix}`} cx="50%" cy="50%" r="50%">
        {GLOW_PROFILE.map((s) => (
          <Stop key={s.offset} offset={s.offset} stopColor={palette.glow} stopOpacity={palette.glowAlpha * s.share} />
        ))}
      </RadialGradient>
    </Defs>
    <Rect x="0" y="0" width={width} height={height} fill={`url(#ambient-wash${idSuffix})`} />
    <Ellipse cx={width / 2} cy={0} rx={width * GLOW_RX} ry={height * GLOW_RY} fill={`url(#ambient-glow${idSuffix})`} />
  </Svg>
);

/** How long the old colour takes to fade out when the colour changes on a screen (Add Transaction: Expense <-> Income). */
const TONE_FADE_MS = 240;

export interface AmbientBackgroundProps {
  /** Override the colour. By default it follows the screen's route (Savings violet, Insights orange, everything else green). */
  tone?: ToneKey;
}

export const AmbientBackground: React.FC<AmbientBackgroundProps> = ({ tone }) => {
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const routeName = useRouteNameSafe();
  const userEnabled = useAmbientStore((s) => s.enabled);
  const hydrated = useAmbientStore((s) => s.hydrated);

  const height = getAmbientHeight(insets.top);
  const resolvedTone: ToneKey = tone ?? toneForRoute(routeName);
  const mode: AmbientMode = !isDark ? 'light' : colors.background === '#000000' ? 'amoled' : 'dark';
  const palette = useMemo(() => getPalette(resolvedTone, mode), [resolvedTone, mode]);
  const grid = useMemo(() => getGrainGrid(width, height), [width, height]);

  const focused = useSafeIsFocused();
  const appActive = useAppActive();
  const reduceMotion = useReduceMotion();
  const visible = AMBIENT_ENABLED && userEnabled && hydrated;
  const running = visible && focused && appActive && !reduceMotion;

  // One round of wind per visit: it fades to nothing and then every animation stops, so the idle screen draws no frames.
  const [rested, setRested] = useState(false);
  const wind = useAnimatedValue(1);
  useLayoutEffect(() => {
    if (!running) return;
    setRested(false);
    wind.setValue(1);
    const calm = Animated.timing(wind, {
      toValue: 0,
      delay: WIND_REST_MS - WIND_FADE_MS,
      duration: WIND_FADE_MS,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    });
    calm.start(({ finished }) => {
      if (finished) setRested(true);
    });
    return () => calm.stop();
  }, [running, wind]);

  // When the colour changes while the screen is open, the old wash fades out over the new one (no hard swap).
  // Layout effect: the old layer is in place before the first frame with the new colour is drawn.
  const prevPaletteRef = useRef(palette);
  const [fadingPalette, setFadingPalette] = useState<Palette | null>(null);
  const fadeOut = useAnimatedValue(1);
  useLayoutEffect(() => {
    const prev = prevPaletteRef.current;
    prevPaletteRef.current = palette;
    if (prev === palette || reduceMotion) return;
    setFadingPalette(prev);
    fadeOut.setValue(1);
    const anim = Animated.timing(fadeOut, {
      toValue: 0,
      duration: TONE_FADE_MS,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    anim.start(({ finished }) => {
      if (finished) setFadingPalette(null);
    });
    return () => anim.stop();
  }, [palette, reduceMotion, fadeOut]);

  if (!visible) return null;

  return (
    <View
      style={[styles.layer, { height }]}
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <ToneWash palette={palette} width={width} height={height} idSuffix="" />
      {fadingPalette && (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: fadeOut }]} pointerEvents="none">
          <ToneWash palette={fadingPalette} width={width} height={height} idSuffix="-out" />
        </Animated.View>
      )}

      {/* Gusts of wind from the left and right edges (under the grain, so they are seen only through it) */}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: wind }]} pointerEvents="none">
        {Array.from({ length: GUST_SLOTS }).map((_, slot) => (
          // A new key after each rest: the next round gets new random gusts.
          <Gust key={`${slot}-${rested}`} slot={slot} palette={palette} screenWidth={width} height={height} running={running && !rested} />
        ))}
      </Animated.View>

      {/* Film grain */}
      <View style={styles.grain} pointerEvents="none">
        {Array.from({ length: grid.rows }).map((_, r) =>
          Array.from({ length: grid.cols }).map((__, c) => (
            <Image
              key={`${r}-${c}`}
              source={{ uri: GRAIN_TILE_URI }}
              resizeMode="stretch"
              fadeDuration={0}
              style={{
                position: 'absolute',
                left: c * GRAIN_TILE_DP,
                top: r * GRAIN_TILE_DP,
                width: GRAIN_TILE_DP,
                height: GRAIN_TILE_DP,
                opacity: palette.grainOpacity,
              }}
            />
          ))
        )}
      </View>

      {/* Ease away to nothing: smootherstep, zero slope at both ends, so there is no edge anywhere */}
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="ambient-fade" x1="0" y1="0" x2="0" y2="1">
            {FADE_STOPS.map((s) => (
              <Stop key={s.offset} offset={s.offset} stopColor={colors.background} stopOpacity={s.alpha} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width={width} height={height} fill="url(#ambient-fade)" />
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
  },
  grain: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
});

export default AmbientBackground;
