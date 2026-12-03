import React, { useEffect, useCallback, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Animated,
  Easing,
  useAnimatedValue,
  type ViewStyle,
  PixelRatio,
} from 'react-native';
import Reanimated, { cubicBezier } from 'react-native-reanimated';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Stop, Rect } from 'react-native-svg';
import Home from 'lucide-react-native/icons/house';
import Clock from 'lucide-react-native/icons/clock';
import BarChart2 from 'lucide-react-native/icons/chart-no-axes-column';
import Plus from 'lucide-react-native/icons/plus';
import { PiggyBankCoinIcon } from './PiggyBankCoinIcon';
import { useNavBarStore } from '../store/navBarStore';
import { useDailyBudgetStore } from '../store/dailyBudgetStore';
import { useTheme } from '../store/themeStore';
import { FontFamily, Motion } from '../config/theme';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { useNavBarMetrics } from '../hooks/useNavBarMetrics';
import {
  NAV_LABEL_MAX_FONT_SCALE,
  NAV_LABEL_FONT_SIZE,
  navLabelScale,
  NAV_PURE_FAB_GAP,
  NAV_PURE_FAB_INNER,
  NAV_PURE_FAB_SIZE,
  NAV_PURE_PAD_X,
  NAV_PURE_TAB_MIN_WIDTH,
} from '../lib/navBarLayout';
import * as Haptics from 'expo-haptics';
import { useExpenseStore, Expense } from '../store/expenseStore';
import { useCategoryStore } from '../store/categoryStore';
import { recentRepeatables } from '../lib/quickAdd';
import { RepeatEntrySheet } from './RepeatEntrySheet';
import { TourTarget } from './tour/TourTarget';

// Tab capsule motion is a CSS transition, never useAnimatedStyle: the resting look must live in React props.
// Reanimated 4.5 copies settled useAnimatedStyle values back into React state only if the JS thread is free
// 1-2s after the animation; a busy tab mount missed it and an old capsule stayed lit.
const CAPSULE_MS = 180;
const CAPSULE_EASING = cubicBezier(0.33, 1, 0.68, 1);
const capsuleTransition = (property: (keyof ViewStyle)[], reduceMotion: boolean) => ({
  transitionProperty: property,
  transitionDuration: reduceMotion ? 0 : CAPSULE_MS,
  transitionTimingFunction: CAPSULE_EASING,
});

// ─── Dual-Layer Cross-Fading Icon ───────────────────────────────────────────
const AnimatedIcon = ({
  icon: Icon,
  active,
  reduceMotion,
}: {
  icon: any;
  active: boolean;
  reduceMotion: boolean;
}) => {
  const { colors } = useTheme();

  return (
    <View style={styles.iconWrapper}>
      {/* Inactive Icon layer */}
      <View style={styles.iconLayer}>
        <Icon size={20} color={colors.navBarIcon} />
      </View>
      {/* Active Icon layer (Mint Green) */}
      <Reanimated.View style={[styles.iconLayer, { opacity: active ? 1 : 0 }, capsuleTransition(['opacity'], reduceMotion)]}>
        <Icon size={20} color={colors.mintGreen} />
      </Reanimated.View>
    </View>
  );
};

// ─── Expanding Active Capsule Tab Item ──────────────────────────────────────
const ReanimatedPressable = Reanimated.createAnimatedComponent(Pressable);

interface CapsuleTabItemProps {
  icon: any;
  label: string;
  active: boolean;
  onPress: () => void;
  /** Room for the label when active (responsive; 50 on normal phones). */
  labelMax: number;
  /** Width of the icon-only slot (44 on normal phones). */
  minWidth: number;
  /** Optional animated right margin when active to balance wing padding (Insights). */
  activeMarginRight?: number;
}

const CapsuleTabItem = React.memo<CapsuleTabItemProps>(({
  icon,
  label,
  active,
  onPress,
  labelMax,
  minWidth,
  activeMarginRight,
}) => {
  const { isDark } = useTheme();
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

  const activeBg = isDark ? 'rgba(184, 224, 200, 0.16)' : 'rgba(184, 224, 200, 0.22)';
  const activeBorder = isDark ? 'rgba(184, 224, 200, 0.3)' : 'rgba(184, 224, 200, 0.35)';

  const labelScale = navLabelScale(labelMax, PixelRatio.getFontScale());
  const showLabel = active && labelScale > 0;

  const capsuleStyle = {
    backgroundColor: active ? activeBg : 'rgba(184, 224, 200, 0)',
    borderColor: active ? activeBorder : 'rgba(184, 224, 200, 0)',
    paddingHorizontal: active ? 11 : 7,
    ...capsuleTransition(['backgroundColor', 'borderColor', 'paddingHorizontal'], reduceMotion),
  };

  const labelStyle = {
    maxWidth: showLabel ? labelMax : 0,
    opacity: showLabel ? 1 : 0,
    marginLeft: showLabel ? 5 : 0,
    ...capsuleTransition(['maxWidth', 'opacity', 'marginLeft'], reduceMotion),
    // The text fades in a beat after the capsule starts to open.
    transitionDelay: [0, active && !reduceMotion ? 60 : 0, 0],
    transitionDuration: reduceMotion ? 0 : [CAPSULE_MS, 120, CAPSULE_MS],
  };

  const wrapperStyle = activeMarginRight
    ? { marginRight: active ? activeMarginRight : 0, ...capsuleTransition(['marginRight'], reduceMotion) }
    : null;

  return (
    <ReanimatedPressable
      accessibilityRole="tab" accessibilityState={{ selected: active }} accessibilityLabel={label}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      unstable_pressDelay={0}
      pressRetentionOffset={{ top: 20, bottom: 20, left: 16, right: 16 }}
      style={[
        styles.tabPressable,
        { minWidth },
        wrapperStyle,
      ]}
      hitSlop={{ top: 12, bottom: 12, left: 10, right: 10 }}
    >
      <Animated.View style={{ transform: [{ scale: pressScale }] }}>
        <Reanimated.View
          style={[
            styles.capsule,
            capsuleStyle,
          ]}
        >
          <AnimatedIcon icon={icon} active={active} reduceMotion={reduceMotion} />

          <Reanimated.View
            style={[
              {
                overflow: 'hidden',
                justifyContent: 'center',
                height: 22,
              },
              labelStyle,
            ]}
          >
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              maxFontSizeMultiplier={NAV_LABEL_MAX_FONT_SCALE}
              style={[
                styles.tabLabel,
                { color: '#FFFFFF' },
                labelScale > 0 && labelScale < 1 && { fontSize: NAV_LABEL_FONT_SIZE * labelScale },
              ]}
            >
              {label}
            </Text>
          </Reanimated.View>
        </Reanimated.View>
      </Animated.View>
    </ReanimatedPressable>
  );
});

// ─── Center Flush Action Button (+) ──────────────────────────────────────────
const CenterAddButton = React.memo<{ onPress: () => void; onLongPress: () => void; tourId: string }>(({ onPress, onLongPress, tourId }) => {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const scale = useAnimatedValue(1);

  const handlePressIn = () => {
    if (reduceMotion) return;
    Animated.spring(scale, {
      toValue: Motion.scale.press,
      tension: Motion.springs.press.tension,
      friction: Motion.springs.press.friction,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    if (reduceMotion) return;
    Animated.spring(scale, {
      toValue: 1,
      tension: Motion.springs.release.tension,
      friction: Motion.springs.release.friction,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel="Add transaction"
      accessibilityHint="Long press to add a recent spend again"
      accessibilityActions={[{ name: 'longpress', label: 'Add a recent spend again' }]}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === 'longpress' && onLongPress()}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={400}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      unstable_pressDelay={0}
      pressRetentionOffset={{ top: 20, bottom: 20, left: 16, right: 16 }}
      style={styles.addButtonWrapper}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
    >
      <TourTarget id={tourId}>
      <Animated.View
        style={[
          styles.addButton,
          {
            backgroundColor: colors.mintGreen,
            shadowColor: colors.mintGreen,
            transform: [{ scale }],
          },
        ]}
      >
        <Plus size={22} color={colors.forestGreen} strokeWidth={2.8} />
      </Animated.View>
      </TourTarget>
    </Pressable>
  );
});

// ─── Individual Floating Action Button (+) for Pure Mode ─────────────────────
const IndividualAddButton = React.memo<{ onPress: () => void; onLongPress: () => void; tourId: string }>(({ onPress, onLongPress, tourId }) => {
  const { colors, isDark } = useTheme();
  const reduceMotion = useReduceMotion();
  const scale = useAnimatedValue(1);

  const handlePressIn = () => {
    if (reduceMotion) return;
    Animated.spring(scale, {
      toValue: Motion.scale.press,
      tension: Motion.springs.press.tension,
      friction: Motion.springs.press.friction,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    if (reduceMotion) return;
    Animated.spring(scale, {
      toValue: 1,
      tension: Motion.springs.release.tension,
      friction: Motion.springs.release.friction,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel="Add transaction"
      accessibilityHint="Long press to add a recent spend again"
      accessibilityActions={[{ name: 'longpress', label: 'Add a recent spend again' }]}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === 'longpress' && onLongPress()}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={400}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      unstable_pressDelay={0}
      pressRetentionOffset={{ top: 20, bottom: 20, left: 16, right: 16 }}
      style={styles.individualFabWrapper}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
    >
      <TourTarget id={tourId}>
      <Animated.View
        style={[
          styles.individualFabRing,
          {
            backgroundColor: colors.navBarBg,
            borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.18)',
            transform: [{ scale }],
          },
        ]}
      >
        <View style={[styles.individualFab, { backgroundColor: colors.mintGreen, shadowColor: colors.mintGreen }]}>
          <Plus size={22} color={colors.forestGreen} strokeWidth={2.8} />
        </View>
      </Animated.View>
      </TourTarget>
    </Pressable>
  );
});

// ─── Main Bottom Navigation Bar Component ───────────────────────────────────
export const BottomNavBar: React.FC<BottomTabBarProps> = ({ state, navigation }) => {
  const { colors, isDark } = useTheme();
  const isVisible = useNavBarStore((s) => s.isVisible);
  // Responsive spacing for this phone (bottom gap above system navigation, margins, label room).
  const m = useNavBarMetrics();
  const isBudgetModeEnabled = useDailyBudgetStore((s) => s.isBudgetModeEnabled);
  const translateY = useAnimatedValue(0);
  const modeAnim = useAnimatedValue(isBudgetModeEnabled ? 1 : 0);

  const reduceMotion = useReduceMotion();

  useEffect(() => {
    if (reduceMotion) {
      modeAnim.setValue(isBudgetModeEnabled ? 1 : 0);
      return;
    }
    Animated.timing(modeAnim, {
      toValue: isBudgetModeEnabled ? 1 : 0,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [isBudgetModeEnabled, modeAnim, reduceMotion]);

  const bottomOffset = m.bottomGap;

  useEffect(() => {
    if (reduceMotion) {
      translateY.setValue(isVisible ? 0 : 160 + m.bottomGap);
      return;
    }
    Animated.spring(translateY, {
      toValue: isVisible ? 0 : 160 + m.bottomGap,
      useNativeDriver: true,
      bounciness: 0,
      speed: 14,
    }).start();
  }, [isVisible, translateY, m.bottomGap, reduceMotion]);

  const opacity = translateY.interpolate({
    inputRange: [0, 150],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  const stateRef = useRef(state);
  stateRef.current = state;

  const getRouteIndex = useCallback(
    (name: string) => stateRef.current.routes.findIndex((r) => r.name === name),
    []
  );

  const navigateTo = useCallback(
    (routeName: string, routeIndex: number) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

      const currentState = stateRef.current;
      const event = navigation.emit({
        type: 'tabPress',
        target: currentState.routes[routeIndex]?.key || '',
        canPreventDefault: true,
      });

      if (currentState.index !== routeIndex && !event.defaultPrevented) {
        navigation.navigate(routeName);
      }
    },
    [navigation]
  );

  const handleAddExpense = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    navigation.navigate('AddExpense');
  }, [navigation]);

  // "Add again": read once when opened, so the bar does not re-render on every expense change.
  const [repeatEntries, setRepeatEntries] = useState<Expense[] | null>(null);
  const openRepeat = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    const expenses = useExpenseStore.getState().expenses;
    const byId = new Map(expenses.map((e) => [e.id, e]));
    setRepeatEntries(recentRepeatables(expenses).map((r) => byId.get(r.id)!));
  }, []);
  const closeRepeat = useCallback(() => setRepeatEntries(null), []);
  const pickRepeat = useCallback(
    (expenseId: string) => {
      setRepeatEntries(null);
      navigation.navigate('AddExpense', { repeatFrom: expenseId });
    },
    [navigation]
  );
  const newFromRepeat = useCallback(() => {
    setRepeatEntries(null);
    navigation.navigate('AddExpense');
  }, [navigation]);

  const onPressHome = useCallback(() => navigateTo('Home', getRouteIndex('Home')), [navigateTo, getRouteIndex]);
  const onPressHistory = useCallback(() => navigateTo('History', getRouteIndex('History')), [navigateTo, getRouteIndex]);
  const onPressSavings = useCallback(() => navigateTo('Savings', getRouteIndex('Savings')), [navigateTo, getRouteIndex]);
  const onPressInsights = useCallback(() => navigateTo('Insights', getRouteIndex('Insights')), [navigateTo, getRouteIndex]);

  const scrimHeight = m.bottomGap + m.barHeight + 28;

  return (
    <>
      {/* ── Ambient Bottom Scrim / Soft Gradient Dissolve ── */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.scrimContainer,
          {
            height: scrimHeight,
            transform: [{ translateY }],
            opacity,
          },
        ]}
      >
        <Svg height={scrimHeight} width="100%">
          <Defs>
            <SvgLinearGradient id="navBarScrim" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.background} stopOpacity="0" />
              <Stop offset="0.35" stopColor={colors.background} stopOpacity="0.4" />
              <Stop offset="0.75" stopColor={colors.background} stopOpacity="0.9" />
              <Stop offset="1" stopColor={colors.background} stopOpacity="1" />
            </SvgLinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height={scrimHeight} fill="url(#navBarScrim)" />
        </Svg>
      </Animated.View>

      <Animated.View
        style={[
          styles.outerContainer,
          {
            bottom: bottomOffset,
            left: m.sideMargin,
            right: m.sideMargin,
            transform: [{ translateY }],
            opacity,
          },
        ]}
        pointerEvents="box-none"
      >
      {/* ── Mode 2 (Budget ON): 5-Tab Unified Pill Bar ── */}
      <Animated.View
        style={[
          styles.barRow,
          {
            opacity: modeAnim,
            transform: [
              {
                scale: modeAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.95, 1],
                  extrapolate: 'clamp',
                }),
              },
            ],
          },
        ]}
        pointerEvents={isBudgetModeEnabled ? 'auto' : 'none'}
      >
        <View
          style={[
            styles.pillBar,
            {
              maxWidth: m.barWidth,
              backgroundColor: colors.navBarBg,
              borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.18)',
            },
          ]}
        >
          {/* Left Wing: Home & History */}
          <View style={styles.tabWing}>
            <CapsuleTabItem
              labelMax={m.budgetLabelMax}
              minWidth={m.tabMinWidth}
              icon={Home}
              label="Home"
              active={state.index === getRouteIndex('Home')}
              onPress={onPressHome}
            />
            <CapsuleTabItem
              labelMax={m.budgetLabelMax}
              minWidth={m.tabMinWidth}
              icon={Clock}
              label="History"
              active={state.index === getRouteIndex('History')}
              onPress={onPressHistory}
            />
          </View>

          {/* Center Zone: Locked at 50% */}
          <View style={[styles.centerContainer, { width: m.centerSlot }]}>
            <CenterAddButton onPress={handleAddExpense} onLongPress={openRepeat} tourId={isBudgetModeEnabled ? 'nav.plus' : 'nav.plus.hidden'} />
          </View>

          {/* Right Wing: Savings & Insights */}
          <View style={styles.tabWing}>
            <CapsuleTabItem
              labelMax={m.budgetLabelMax}
              minWidth={m.tabMinWidth}
              icon={PiggyBankCoinIcon}
              label="Savings"
              active={state.index === getRouteIndex('Savings')}
              onPress={onPressSavings}
            />
            <CapsuleTabItem
              labelMax={m.budgetLabelMax}
              minWidth={m.tabMinWidth}
              icon={BarChart2}
              label="Insights"
              active={state.index === getRouteIndex('Insights')}
              onPress={onPressInsights}
              activeMarginRight={5}
            />
          </View>
        </View>
      </Animated.View>

      {/* ── Mode 1 (Pure Mode / Budget OFF): 3-Tab Pill on Left + Individual Circular FAB on Right ── */}
      <Animated.View
        style={[
          styles.barRow,
          StyleSheet.absoluteFill,
          {
            opacity: modeAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [1, 0],
              extrapolate: 'clamp',
            }),
            transform: [
              {
                scale: modeAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 0.95],
                  extrapolate: 'clamp',
                }),
              },
            ],
          },
        ]}
        pointerEvents={!isBudgetModeEnabled ? 'auto' : 'none'}
      >
        <View style={styles.pureModeContainer}>
          {/* 3-Tab Capsule Pill */}
          <View
            style={[
              styles.purePillBar,
              {
                width: m.purePillWidth,
                backgroundColor: colors.navBarBg,
                borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.18)',
              },
            ]}
          >
            <CapsuleTabItem
              labelMax={m.pureLabelMax}
              minWidth={NAV_PURE_TAB_MIN_WIDTH}
              icon={Home}
              label="Home"
              active={state.index === getRouteIndex('Home')}
              onPress={onPressHome}
            />
            <CapsuleTabItem
              labelMax={m.pureLabelMax}
              minWidth={NAV_PURE_TAB_MIN_WIDTH}
              icon={Clock}
              label="History"
              active={state.index === getRouteIndex('History')}
              onPress={onPressHistory}
            />
            <CapsuleTabItem
              labelMax={m.pureLabelMax}
              minWidth={NAV_PURE_TAB_MIN_WIDTH}
              icon={BarChart2}
              label="Insights"
              active={state.index === getRouteIndex('Insights')}
              onPress={onPressInsights}
            />
          </View>

          {/* Individual Floating Circular FAB (+) */}
          <IndividualAddButton onPress={handleAddExpense} onLongPress={openRepeat} tourId={isBudgetModeEnabled ? 'nav.plus.hidden' : 'nav.plus'} />
        </View>
      </Animated.View>
    </Animated.View>
      <RepeatEntrySheet
        visible={repeatEntries !== null}
        entries={repeatEntries ?? []}
        categories={useCategoryStore.getState().categories}
        colors={colors}
        isDark={isDark}
        onPick={pickRepeat}
        onNew={newFromRepeat}
        onClose={closeRepeat}
      />
    </>
  );
};

const styles = StyleSheet.create({
  scrimContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 90,
  },
  outerContainer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 99,
  },
  barRow: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pureModeContainer: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Same height, radius and padding as the budget pill (pillBar); width comes from m.purePillWidth.
  purePillBar: {
    height: 68,
    borderRadius: 34,
    flexDirection: 'row',
    alignItems: 'center',
    // End tabs sit exactly 10dp from the edge, whatever the active label's length.
    justifyContent: 'space-between',
    paddingHorizontal: NAV_PURE_PAD_X,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 10,
    marginRight: NAV_PURE_FAB_GAP,
  },
  individualFabWrapper: {
    height: 68,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Outer layer: same height, border and shadow as purePillBar.
  individualFabRing: {
    width: NAV_PURE_FAB_SIZE,
    height: NAV_PURE_FAB_SIZE,
    borderRadius: NAV_PURE_FAB_SIZE / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 10,
  },
  // Inner layer: 10dp inset, like the active tab capsule.
  individualFab: {
    width: NAV_PURE_FAB_INNER,
    height: NAV_PURE_FAB_INNER,
    borderRadius: NAV_PURE_FAB_INNER / 2,
    alignItems: 'center',
    justifyContent: 'center',
    // Soft mint glow: half of the old one (Android takes its strength from elevation).
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  pillBar: {
    width: '100%',
    maxWidth: 400,
    height: 68,
    borderRadius: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 10,
  },
  tabWing: {
    flex: 1,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 0,
  },
  centerContainer: {
    width: 68,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabPressable: {
    height: '100%',
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  capsule: {
    height: 48,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  iconWrapper: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontFamily: FontFamily.semibold,
    fontSize: 13.5,
    letterSpacing: 0.15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  addButtonWrapper: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.45,
    shadowRadius: 8,
    elevation: 6,
  },
});
