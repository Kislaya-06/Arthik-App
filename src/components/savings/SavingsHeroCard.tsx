import React from 'react';
import { View, Text, StyleSheet, Animated, Pressable, useAnimatedValue } from 'react-native';
import { PressableOpacity } from '../ui/PressableOpacity';
import Plus from 'lucide-react-native/icons/plus';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Stop, Rect } from 'react-native-svg';
import { PiggyBankCoinIcon } from '../PiggyBankCoinIcon';
import { AmountText } from '../ui/AmountText';
import { Motion, ScreenHue } from '../../config/theme';
import { styles } from '../../screens/SavingsScreen.styles';
import { formatCurrency } from '../../lib/formatters';
import { useReduceMotion } from '../../hooks/useReduceMotion';

export interface SavingsHeroCardProps {
  heroCardSize: { width: number; height: number };
  setHeroCardSize: (size: { width: number; height: number }) => void;
  triggerPiggyBounce: () => void;
  heroPiggyScale: Animated.Value;
  totalAccumulatedSavings: number;
  /** "Dec": the month of the two columns. */
  monthName: string;
  /** Unspent budget and deposits that went into Gullak this month (INS-002, the Insights numbers). */
  savedThisMonth: number;
  depositedThisMonth: number;
  onOpenDepositModal: () => void;
  isDark: boolean;
}

export const SavingsHeroCard: React.FC<SavingsHeroCardProps> = React.memo(({
  heroCardSize,
  setHeroCardSize,
  triggerPiggyBounce,
  heroPiggyScale,
  totalAccumulatedSavings,
  monthName,
  savedThisMonth,
  depositedThisMonth,
  onOpenDepositModal,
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

      {/* Same anatomy as the Home card: label, big number, two columns, and a round piece at the top right. */}
      <View style={styles.heroTopRow}>
        <View style={styles.heroAmountBlock}>
          <Text style={styles.heroTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
            Total saved
          </Text>
          <AmountText role="hero" value={totalAccumulatedSavings} color="#FFFFFF" rolling style={styles.heroAmount} />
        </View>
        <PressableOpacity activeOpacity={0.75} onPress={triggerPiggyBounce} style={styles.heroIconWrap}>
          <Animated.View style={{ transform: [{ scale: heroPiggyScale }] }}>
            <PiggyBankCoinIcon size={44} color="#FFFFFF" />
          </Animated.View>
        </PressableOpacity>
      </View>

      {/* Money that went in this month, by source. Overspending that used Gullak is in the history below. */}
      <View style={styles.heroColumns}>
        {[
          { label: `Saved in ${monthName}`, amount: savedThisMonth },
          { label: `Deposited in ${monthName}`, amount: depositedThisMonth },
        ].map((col) => (
          <View key={col.label} style={styles.heroColumn}>
            <Text style={styles.heroColumnLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              {col.label}
            </Text>
            <Text style={styles.heroColumnAmount} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
              {formatCurrency(col.amount)}
            </Text>
          </View>
        ))}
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
