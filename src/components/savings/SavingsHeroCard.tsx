import React from 'react';
import { View, Text, StyleSheet, Animated, Pressable, useAnimatedValue } from 'react-native';
import { PressableOpacity } from '../ui/PressableOpacity';
import Plus from 'lucide-react-native/icons/plus';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Stop, Rect } from 'react-native-svg';
import { PiggyBankCoinIcon } from '../PiggyBankCoinIcon';
import { MoneyHelpBadge } from '../MoneyExplainerModal';
import { AmountText } from '../ui/AmountText';
import { Spacing, Motion, ScreenHue } from '../../config/theme';
import { styles } from '../../screens/SavingsScreen.styles';
import { formatCurrency } from '../../lib/formatters';
import { PRESS_DIM_OPACITY } from '../../lib/pressFeedback';
import { useReduceMotion } from '../../hooks/useReduceMotion';

export interface SavingsHeroCardProps {
  heroCardSize: { width: number; height: number };
  setHeroCardSize: (size: { width: number; height: number }) => void;
  budgetCadence: string;
  onOpenExplainer: () => void;
  triggerPiggyBounce: () => void;
  heroPiggyScale: Animated.Value;
  totalAccumulatedSavings: number;
  effectiveBestStreak: number;
  savedDaysCount: number;
  onOpenDepositModal: () => void;
  /** The plan's amount for the running cadence. */
  budgetAmount: number;
  onChangeBudget: () => void;
  isDark: boolean;
}

export const SavingsHeroCard: React.FC<SavingsHeroCardProps> = React.memo(({
  heroCardSize,
  setHeroCardSize,
  budgetCadence,
  onOpenExplainer,
  triggerPiggyBounce,
  heroPiggyScale,
  totalAccumulatedSavings,
  effectiveBestStreak,
  savedDaysCount,
  onOpenDepositModal,
  budgetAmount,
  onChangeBudget,
  isDark,
}) => {
  const reduceMotion = useReduceMotion();
  const ctaScale = useAnimatedValue(1);

  const handleCtaPressIn = React.useCallback(() => {
    if (reduceMotion) return;
    Animated.spring(ctaScale, {
      toValue: Motion.scale.press,
      tension: Motion.springs.press.tension,
      friction: Motion.springs.press.friction,
      useNativeDriver: true,
    }).start();
  }, [reduceMotion, ctaScale]);

  const handleCtaPressOut = React.useCallback(() => {
    if (reduceMotion) return;
    Animated.spring(ctaScale, {
      toValue: 1,
      tension: Motion.springs.release.tension,
      friction: Motion.springs.release.friction,
      useNativeDriver: true,
    }).start();
  }, [reduceMotion, ctaScale]);

  return (
    <View
      style={[
        styles.heroCard,
        {
          backgroundColor: ScreenHue.gullak.to,
          borderColor: 'rgba(255, 255, 255, 0.12)',
          borderWidth: 1,
          overflow: 'hidden',
          elevation: isDark ? 0 : 2,
        },
      ]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width > 0 && height > 0 && (width !== heroCardSize.width || height !== heroCardSize.height)) {
          setHeroCardSize({ width, height });
        }
      }}
    >
      {/* Violet Premium Background Gradient */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg
          width={heroCardSize.width || '100%'}
          height={heroCardSize.height || '100%'}
          style={StyleSheet.absoluteFill}
        >
          <Defs>
            <SvgLinearGradient id="gullakCardGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor={ScreenHue.gullak.from} />
              <Stop offset="100%" stopColor={ScreenHue.gullak.to} />
            </SvgLinearGradient>
          </Defs>
          <Rect
            x="0"
            y="0"
            width={heroCardSize.width || '100%'}
            height={heroCardSize.height || '100%'}
            fill="url(#gullakCardGrad)"
          />
        </Svg>
      </View>

      {/* Header Row: Title on Left, Piggy Icon Badge on Right */}
      <View style={styles.heroTopRow}>
        <View style={styles.heroTitleWrap}>
          <Text style={[styles.heroSub, { color: 'rgba(255, 255, 255, 0.8)' }]}>
            Total saved
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1 }}>
            <Text
              style={[styles.heroTitle, { color: '#FFFFFF' }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {budgetCadence === 'weekly' ? 'Weekly' : budgetCadence === 'monthly' ? 'Monthly' : 'Daily'} Gullak
            </Text>
            <MoneyHelpBadge
              color="rgba(255, 255, 255, 0.8)"
              size={18}
              style={{ marginLeft: Spacing.element }}
              onPress={onOpenExplainer}
            />
          </View>
        </View>
        <PressableOpacity
          activeOpacity={0.75}
          onPress={triggerPiggyBounce}
          style={[styles.heroIconWrap, { backgroundColor: 'rgba(255, 255, 255, 0.15)' }]}
        >
          <Animated.View style={{ transform: [{ scale: heroPiggyScale }] }}>
            <PiggyBankCoinIcon size={28} color="#FFFFFF" />
          </Animated.View>
        </PressableOpacity>
      </View>

      {/* Large currency amount using canonical AmountText */}
      <View style={styles.heroAmountBlock}>
        <AmountText
          role="hero"
          value={totalAccumulatedSavings}
          color="#FFFFFF"
          rolling
        />
        {/* The budget that feeds the Gullak, and the link that changes it */}
        <View style={styles.heroBudgetRow}>
          <Text style={[styles.heroHelperText, { color: 'rgba(255, 255, 255, 0.8)' }]}>
            {budgetCadence === 'weekly' ? 'Weekly' : budgetCadence === 'monthly' ? 'Monthly' : 'Daily'} budget{' '}
            <Text style={styles.heroBudgetAmount}>{formatCurrency(budgetAmount)}</Text>
          </Text>
          <PressableOpacity
            activeOpacity={PRESS_DIM_OPACITY}
            onPress={onChangeBudget}
            hitSlop={{ top: 6, bottom: 6, left: 12, right: 12 }}
            accessibilityRole="button"
            accessibilityLabel="Change budget"
            style={styles.heroChangeBtn}
          >
            <Text style={styles.heroChangeText}>Change</Text>
            <ChevronRight size={14} color="#FFFFFF" strokeWidth={2.5} />
          </PressableOpacity>
        </View>
      </View>

      {/* Unboxed Minimal Stat Row */}
      <View style={[styles.heroStatsRow, { marginTop: 4, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.15)', paddingTop: 10 }]}>
        {/* Best Streak */}
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
          <View style={styles.heroStatTextWrap}>
            <Text style={[styles.heroStatLabel, { color: 'rgba(255, 255, 255, 0.7)' }]}>
              Best streak
            </Text>
            <Text style={[styles.heroStatValue, { color: '#FFFFFF' }]}>
              {effectiveBestStreak} {budgetCadence === 'weekly' ? (effectiveBestStreak === 1 ? 'week' : 'weeks') : budgetCadence === 'monthly' ? (effectiveBestStreak === 1 ? 'month' : 'months') : (effectiveBestStreak === 1 ? 'day' : 'days')}
            </Text>
          </View>
        </View>

        {/* Vertical Divider */}
        <View style={{ width: 1, height: '80%', backgroundColor: 'rgba(255,255,255,0.15)', alignSelf: 'center' }} />

        {/* Saved Days */}
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', paddingLeft: Spacing.block }}>
          <View style={styles.heroStatTextWrap}>
            <Text style={[styles.heroStatLabel, { color: 'rgba(255, 255, 255, 0.7)' }]}>
              {budgetCadence === 'weekly' ? 'Weeks saved' : budgetCadence === 'monthly' ? 'Months saved' : 'Days saved'}
            </Text>
            <Text style={[styles.heroStatValue, { color: '#FFFFFF' }]}>
              {savedDaysCount}
            </Text>
          </View>
        </View>
      </View>

      {/* Action: Deposit into Gullak */}
      <Pressable
        onPress={onOpenDepositModal}
        onPressIn={handleCtaPressIn}
        onPressOut={handleCtaPressOut}
        accessible
        accessibilityRole="button"
        accessibilityLabel="Deposit to Gullak"
      >
        <Animated.View
          style={[
            styles.depositCtaBtn,
            {
              backgroundColor: '#FFFFFF',
              borderColor: '#FFFFFF',
              marginTop: 12,
              transform: [{ scale: ctaScale }],
            },
          ]}
        >
          <Plus size={17} color={ScreenHue.gullak.ink} />
          <Text style={[styles.depositCtaBtnText, { color: ScreenHue.gullak.ink }]}>
            Deposit to Gullak
          </Text>
        </Animated.View>
      </Pressable>
    </View>
  );
});
