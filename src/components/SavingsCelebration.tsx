/**
 * "You saved money" celebration: two party poppers pop up from the bottom corners and burst, then confetti rains
 * from the top and fades out near the bottom. One clock drives every piece on the UI thread (transform and opacity).
 * Reduce motion: the card only. Logic: lib/savingsCelebration.ts.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../store/themeStore';
import { useScrimColor } from '../hooks/useScrimColor';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { AppButton } from './ui/AppButton';
import { GradientIconBadge } from './GradientIconBadge';
import { PiggyBankCoinIcon } from './PiggyBankCoinIcon';
import { RollingText } from './RollingText';
import { formatCurrency } from '../lib/formatters';
import { saveSuccessHaptic } from '../lib/saveFeedback';
import { celebrationCopy, SavingsCelebrationData } from '../lib/savingsCelebration';
import {
  amountTracking,
  BorderRadius,
  CATEGORY_PALETTE,
  FontFamily,
  FontSize,
  LineHeight,
  Motion,
  ScreenHue,
  Spacing,
} from '../config/theme';

const SECONDS = 4.2; // length of the whole show
const POP_AT = 0.35; // the poppers burst
const GRAVITY = 1400; // dp/s²
const DRAG = 2.2; // air resistance: pieces shoot fast, then float down
const BURST_PER_SIDE = 26;
const RAIN = 36;
const POPPER = 72;

interface Piece {
  x0: number;
  y0: number;
  vx: number;
  vy: number;
  delay: number;
  rain: boolean;
  sway: number;
  spin: number;
  flip: number;
  w: number;
  h: number;
  round: boolean;
  color: string;
}

const between = (a: number, b: number) => a + Math.random() * (b - a);

function makePieces(W: number, H: number, palette: readonly string[]): Piece[] {
  const piece = (p: Pick<Piece, 'x0' | 'y0' | 'vx' | 'vy' | 'delay' | 'rain'>, i: number): Piece => {
    const shape = i % 5; // 0-2 paper, 3 streamer, 4 dot
    return {
      ...p,
      sway: between(8, 26),
      spin: between(-420, 420),
      flip: between(5, 11),
      w: shape === 3 ? 4 : between(7, 10),
      h: shape === 3 ? between(16, 22) : shape === 4 ? 8 : between(10, 15),
      round: shape === 4,
      color: palette[i % palette.length],
    };
  };
  const burst = Array.from({ length: BURST_PER_SIDE * 2 }, (_, i) => {
    const left = i % 2 === 0;
    return piece(
      {
        x0: left ? POPPER * 0.7 : W - POPPER * 0.7,
        y0: H - POPPER * 1.3,
        vx: (left ? 1 : -1) * between(40, W * 2),
        vy: -between(H * 1.3, H * 2.8),
        delay: POP_AT + between(0, 0.12),
        rain: false,
      },
      i
    );
  });
  const rain = Array.from({ length: RAIN }, (_, i) =>
    piece(
      {
        x0: ((i + Math.random()) / RAIN) * W,
        y0: -30,
        vx: 0,
        vy: between(H * 0.32, H * 0.55),
        delay: POP_AT + 0.35 + between(0, 1.3),
        rain: true,
      },
      i + 2
    )
  );
  return [...burst, ...rain];
}

const Confetto: React.FC<{ piece: Piece; clock: SharedValue<number>; height: number }> = ({ piece: p, clock, height }) => {
  const style = useAnimatedStyle(() => {
    const t = clock.value - p.delay;
    if (t <= 0) return { opacity: 0, transform: [{ translateX: p.x0 }, { translateY: p.y0 }] };
    const slow = (1 - Math.exp(-DRAG * t)) / DRAG;
    const fallSpeed = GRAVITY / DRAG;
    const x = p.x0 + (p.rain ? 0 : p.vx * slow) + Math.sin(t * p.flip * 0.45) * p.sway;
    const y = p.y0 + (p.rain ? p.vy * t : fallSpeed * t + (p.vy - fallSpeed) * slow);
    // Fades while it comes down, and everything is gone when the show ends.
    const low = y > height * 0.6 && (p.rain || t > 0.6) ? Math.max(0, 1 - (y - height * 0.6) / (height * 0.33)) : 1;
    const end = Math.min(1, Math.max(0, (SECONDS - clock.value) / 0.6));
    return {
      opacity: low * end,
      transform: [
        { translateX: x },
        { translateY: y },
        { rotate: `${p.spin * t}deg` },
        { scaleY: Math.cos(t * p.flip) }, // paper turning over in the air
      ],
    };
  });
  return (
    <Animated.View
      style={[styles.piece, { width: p.w, height: p.h, borderRadius: p.round ? p.w / 2 : 2, backgroundColor: p.color }, style]}
    />
  );
};

const Popper: React.FC<{ side: 'left' | 'right'; clock: SharedValue<number>; color: string; band: string }> = ({
  side,
  clock,
  color,
  band,
}) => {
  const dir = side === 'left' ? 1 : -1;
  const style = useAnimatedStyle(() => {
    const t = clock.value;
    const rise = Math.min(1, t / (POP_AT - 0.1));
    const eased = 1 - Math.pow(1 - rise, 3);
    const kick = t > POP_AT ? Math.exp(-(t - POP_AT) * 9) : 0; // recoil at the burst
    const squeeze = t > POP_AT - 0.1 && t < POP_AT ? 0.88 : 1 + kick * 0.22;
    return {
      opacity: Math.min(1, Math.max(0, (1.7 - t) / 0.35)),
      transform: [
        { translateX: -dir * ((1 - eased) * POPPER + kick * 14) },
        { translateY: (1 - eased) * POPPER + kick * 14 },
        { rotate: `${dir * 40}deg` },
        { scale: squeeze },
      ],
    };
  });
  return (
    <Animated.View style={[styles.popper, side === 'left' ? styles.popperLeft : styles.popperRight, style]}>
      {/* A cone, mouth up */}
      <Svg width={POPPER} height={POPPER} viewBox="0 0 72 72">
        <Path d="M36 70 L14 16 Q36 28 58 16 Z" fill={color} />
        <Path d="M20 31 Q36 40 52 31 L48 41 Q36 47 24 41 Z" fill={band} />
        <Path d="M28 51 Q36 55 44 51 L41 58 Q36 60 31 58 Z" fill={band} />
        <Path d="M14 16 Q36 4 58 16 Q36 28 14 16 Z" fill={band} />
      </Svg>
    </Animated.View>
  );
};

const Show: React.FC = () => {
  const { width, height } = useWindowDimensions();
  const { colors } = useTheme();
  const clock = useSharedValue(0);
  const pieces = useMemo(
    () =>
      makePieces(width, height, [
        ScreenHue.gullak.from,
        colors.mintGreen,
        colors.peachCoral,
        CATEGORY_PALETTE[20], // gold
        CATEGORY_PALETTE[10], // sky
        CATEGORY_PALETTE[11], // rose
        colors.mintGreenDark,
      ]),
    [width, height] // eslint-disable-line react-hooks/exhaustive-deps
  );

  useEffect(() => {
    clock.value = withTiming(SECONDS, { duration: SECONDS * 1000, easing: Easing.linear });
    const timer = setTimeout(saveSuccessHaptic, POP_AT * 1000);
    return () => clearTimeout(timer);
  }, [clock]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" importantForAccessibility="no-hide-descendants">
      <Popper side="left" clock={clock} color={ScreenHue.gullak.from} band={colors.mintGreen} />
      <Popper side="right" clock={clock} color={ScreenHue.gullak.from} band={colors.peachCoral} />
      {pieces.map((p, i) => (
        <Confetto key={i} piece={p} clock={clock} height={height} />
      ))}
    </View>
  );
};

const EASE_OUT = Easing.bezier(...Motion.curves.easeOut);

/** The saved amount: its digits spin like a counter at the moment the poppers burst. */
const Amount: React.FC<{ text: string; color: string }> = ({ text, color }) => {
  const { width } = useWindowDimensions();
  const [roll, setRoll] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setRoll(1), POP_AT * 1000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <RollingText
      text={text}
      rollTrigger={roll}
      style={StyleSheet.flatten([styles.amount, { color }])}
      fitWidth={Math.min(width - Spacing.gutter * 2, 360) - Spacing.gutter * 2}
      minScale={0.6}
    />
  );
};

export const SavingsCelebration: React.FC<{
  data: SavingsCelebrationData | null;
  today: string;
  streak: number;
  onClose: () => void;
}> = ({ data, today, streak, onClose }) => {
  const { colors, isDark } = useTheme();
  const scrim = useScrimColor();
  const reduceMotion = useReduceMotion();
  if (!data) return null;
  const copy = celebrationCopy(data, today, streak);

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        <Animated.View entering={FadeIn.duration(Motion.duration.standard)} style={[StyleSheet.absoluteFill, { backgroundColor: scrim }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} importantForAccessibility="no" />
        </Animated.View>

        <Animated.View
          entering={FadeInDown.duration(Motion.duration.sheet).easing(EASE_OUT)}
          accessibilityViewIsModal
          style={[styles.card, { backgroundColor: colors.card, borderColor: colors.borderSubtle }]}
        >
          <GradientIconBadge size={72} color="#ADEBB3" isDark={isDark}>
            {({ iconColor }) => <PiggyBankCoinIcon size={40} color={iconColor} />}
          </GradientIconBadge>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>{copy.title}</Text>
          <Amount text={`+${formatCurrency(data.amount)}`} color={colors.mintText} />
          <Text style={[styles.body, { color: colors.textSecondary }]}>{copy.body}</Text>
          {copy.streakLine && <Text style={[styles.streak, { color: colors.textPrimary }]}>{copy.streakLine}</Text>}
          <AppButton label="Awesome" onPress={onClose} style={styles.button} />
        </Animated.View>

        {!reduceMotion && <Show />}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.gutter },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    padding: Spacing.gutter,
    alignItems: 'center',
    gap: Spacing.element,
  },
  title: { fontFamily: FontFamily.heading, fontSize: FontSize.titleMedium, textAlign: 'center' },
  amount: { fontFamily: FontFamily.bold, fontSize: FontSize.display, letterSpacing: amountTracking(FontSize.display) },
  body: { fontFamily: FontFamily.medium, fontSize: FontSize.body, lineHeight: LineHeight.body, textAlign: 'center' },
  streak: { fontFamily: FontFamily.semibold, fontSize: FontSize.body },
  button: { alignSelf: 'stretch', marginTop: Spacing.group },
  piece: { position: 'absolute', left: 0, top: 0 },
  popper: { position: 'absolute', bottom: Spacing.gutter },
  popperLeft: { left: 0 },
  popperRight: { right: 0 },
});
