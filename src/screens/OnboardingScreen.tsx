import React, { useState, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, useWindowDimensions, FlatList } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';
import { PressableOpacity } from '../components/ui/PressableOpacity';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types';
import { Spacing, BorderRadius, ControlHeight, FontSize, FontFamily, Motion, amountTracking } from '../config/theme';
import { GradientIconBadge } from '../components/GradientIconBadge';
import { PiggyBankCoinIcon } from '../components/PiggyBankCoinIcon';
import { useTheme } from '../store/themeStore';
import { useReduceMotion } from '../hooks/useReduceMotion';
import ArrowDown from 'lucide-react-native/icons/arrow-down';
import Wallet from 'lucide-react-native/icons/wallet';
import Utensils from 'lucide-react-native/icons/utensils';
import Users from 'lucide-react-native/icons/users';
import Svg, { Circle } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';

type Props = NativeStackScreenProps<RootStackParamList, 'Onboarding'>;
type ThemeColors = ReturnType<typeof useTheme>['colors'];

/** Sample figures only: the slides draw the real parts of the app, not decoration. */
const RING = 168;
const RING_STROKE = 18;

/** 1: today's budget ring, as on Home. */
const BudgetRing = ({ colors }: { colors: ThemeColors }) => {
  const r = (RING - RING_STROKE) / 2;
  const length = 2 * Math.PI * r;
  return (
    <View style={styles.ring}>
      <Svg width={RING} height={RING}>
        <Circle cx={RING / 2} cy={RING / 2} r={r} stroke={colors.borderSubtle} strokeWidth={RING_STROKE} fill="none" />
        <Circle cx={RING / 2} cy={RING / 2} r={r} stroke={colors.mint} strokeWidth={RING_STROKE} fill="none" strokeLinecap="round"
          strokeDasharray={`${length * 0.6} ${length}`} rotation={-90} origin={`${RING / 2}, ${RING / 2}`} />
      </Svg>
      <View style={styles.ringCenter}>
        <Text style={[styles.sampleAmount, { color: colors.textPrimary }]}>₹150</Text>
        <Text style={[styles.sampleLabel, { color: colors.textSecondary }]}>left today</Text>
      </View>
    </View>
  );
};

const SampleRow = ({ colors, isDark, color, icon: Icon, title, value, valueColor }: {
  colors: ThemeColors; isDark: boolean; color: string; icon: React.FC<{ size: number; color: string }>; title: string; value: string; valueColor?: string;
}) => (
  <View style={[styles.sampleRow, { backgroundColor: colors.card, borderColor: colors.borderSubtle }]}>
    <GradientIconBadge size={40} color={color} isDark={isDark}>
      {({ iconColor }) => <Icon size={20} color={iconColor} />}
    </GradientIconBadge>
    <Text style={[styles.sampleTitle, { color: colors.textPrimary }]} numberOfLines={1}>{title}</Text>
    <Text style={[styles.sampleValue, { color: valueColor || colors.textPrimary }]}>{value}</Text>
  </View>
);

const Gullak: React.FC<{ size: number; color: string }> = ({ size, color }) => <PiggyBankCoinIcon size={size} color={color} />;

/** 2: what is not spent moves to Gullak at night. */
const NightlySaving = ({ colors, isDark }: { colors: ThemeColors; isDark: boolean }) => (
  <View style={styles.sampleStack}>
    <SampleRow colors={colors} isDark={isDark} color="#FED9B7" icon={Wallet} title="Left tonight" value="₹150" />
    <ArrowDown size={22} color={colors.textSecondary} />
    <SampleRow colors={colors} isDark={isDark} color="#ADEBB3" icon={Gullak} title="Gullak" value="+₹150" valueColor={colors.mintText} />
  </View>
);

/** 3: a split bill and who owes you. */
const SplitBill = ({ colors, isDark }: { colors: ThemeColors; isDark: boolean }) => (
  <View style={styles.sampleStack}>
    <SampleRow colors={colors} isDark={isDark} color="#E8A29A" icon={Utensils} title="Team dinner" value="₹900" />
    <ArrowDown size={22} color={colors.textSecondary} />
    <SampleRow colors={colors} isDark={isDark} color="#B8D4F4" icon={Users} title="Asha owes you" value="₹450" valueColor={colors.coralText} />
  </View>
);

const OnboardingPaginationDot: React.FC<{
  isActive: boolean;
  activeColor: string;
  inactiveColor: string;
  reduceMotion: boolean;
}> = React.memo(({ isActive, activeColor, inactiveColor, reduceMotion }) => {
  const targetWidth = isActive ? 28 : 8;
  const targetOpacity = isActive ? 1.0 : 0.4;
  const widthVal = useSharedValue(targetWidth);
  const opacityVal = useSharedValue(targetOpacity);

  useEffect(() => {
    if (reduceMotion) {
      widthVal.value = targetWidth;
      opacityVal.value = targetOpacity;
      return;
    }
    widthVal.value = withSpring(targetWidth, Motion.springs.settle);
    opacityVal.value = withSpring(targetOpacity, Motion.springs.settle);
  }, [isActive, targetWidth, targetOpacity, reduceMotion, widthVal, opacityVal]);

  const animatedStyle = useAnimatedStyle(() => ({
    width: widthVal.value,
    opacity: opacityVal.value,
  }));

  return (
    <Animated.View
      style={[
        styles.dotBase,
        { backgroundColor: isActive ? activeColor : inactiveColor },
        animatedStyle,
      ]}
    />
  );
});

export const OnboardingScreen: React.FC<Props> = ({ navigation }) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const { colors, isDark } = useTheme();
  const reduceMotion = useReduceMotion();

  const flatListRef = useRef<FlatList>(null);
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: Array<{ index: number | null }> }) => {
    if (viewableItems[0] && viewableItems[0].index !== null) {
      setCurrentIndex(viewableItems[0].index);
    }
  }).current;
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 50 }).current;

  const slides = [
    {
      title: 'Set a daily budget',
      subtitle: 'See what is left for today at a glance',
      illustration: <BudgetRing colors={colors} />,
      showSkip: true,
      buttonLabel: 'Next',
    },
    {
      title: 'Save what you don’t spend',
      subtitle: 'Every night the unspent budget goes to your Gullak',
      illustration: <NightlySaving colors={colors} isDark={isDark} />,
      showSkip: true,
      buttonLabel: 'Next',
    },
    {
      title: 'Split bills with friends',
      subtitle: 'Know who owes you and mark it paid',
      illustration: <SplitBill colors={colors} isDark={isDark} />,
      showSkip: false,
      buttonLabel: 'Get Started',
    },
  ];

  const finishOnboarding = async () => {
    try {
      await AsyncStorage.setItem('@arthik_has_seen_onboarding', 'true');
    } catch {}
    navigation.replace('Auth');
  };

  const handlePressNext = () => {
    if (currentIndex < slides.length - 1) {
      flatListRef.current?.scrollToIndex({
        index: currentIndex + 1,
        animated: true,
      });
    } else {
      finishOnboarding();
    }
  };

  const handlePressSkip = () => {
    finishOnboarding();
  };

  const currentSlide = slides[currentIndex];
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {/* Skip Button */}
      {currentSlide.showSkip && (
        <PressableOpacity style={[styles.skipButton, { top: insets.top + Spacing.block }]} onPress={handlePressSkip} activeOpacity={0.7}>
          <Text style={[styles.skipText, { color: colors.textSecondary }]}>Skip</Text>
        </PressableOpacity>
      )}

      {/* Main content Area (FlatList Swipe) */}
      <FlatList
        ref={flatListRef}
        data={slides}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        bounces={false}
        keyExtractor={(_, index) => index.toString()}
        renderItem={({ item }) => (
          <View style={[styles.content, { width, paddingBottom: Math.max(insets.bottom, Spacing.block) + 140 }]}>
            <View style={styles.illustrationWrapper}>
              {item.illustration}
            </View>
            <Text style={[styles.title, { color: colors.textPrimary }]}>{item.title}</Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{item.subtitle}</Text>
          </View>
        )}
      />

      {/* Bottom Controls (Footer) */}
      <View style={[styles.footerContainer, { paddingBottom: Math.max(insets.bottom, Spacing.block) + Spacing.block }]}>
        {/* Pagination indicators */}
        <View style={styles.paginationRow}>
          {slides.map((_, index) => (
            <OnboardingPaginationDot
              key={index}
              isActive={index === currentIndex}
              activeColor={colors.mint}
              inactiveColor={
                isDark
                  ? 'rgba(255, 255, 255, 0.35)'
                  : 'rgba(26, 43, 76, 0.22)'
              }
              reduceMotion={reduceMotion}
            />
          ))}
        </View>

        {/* CTA Action Button */}
        <PressableOpacity
          style={[styles.button, { backgroundColor: colors.mint }]}
          onPress={handlePressNext}
          activeOpacity={0.8}
        >
          <Text style={[styles.buttonText, { color: colors.forestGreen }]}>{currentSlide.buttonLabel}</Text>
        </PressableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FB',
    justifyContent: 'center',
    position: 'relative',
  },
  skipButton: {
    position: 'absolute',
    right: Spacing.gutter,
    zIndex: 10,
  },
  skipText: {
    fontSize: FontSize.body,
    color: '#8A8FA3',
    fontFamily: FontFamily.semibold,
  },
  content: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.gutter,
  },
  illustrationWrapper: {
    width: '100%',
    height: 230,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 40,
  },
  title: {
    fontSize: FontSize.titleLarge,
    color: '#1A2B4C',
    fontFamily: FontFamily.heading,
    textAlign: 'center',
    marginTop: 40,
  },
  subtitle: {
    fontSize: FontSize.titleSmall,
    color: '#8A8FA3',
    fontFamily: FontFamily.medium,
    textAlign: 'center',
    paddingHorizontal: Spacing.section,
    marginTop: Spacing.group,
    lineHeight: 26,
  },
  footerContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: Spacing.gutter,
    alignItems: 'center',
    zIndex: 10,
  },
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.section,
  },
  dotBase: {
    height: 8,
    borderRadius: 4,
    marginHorizontal: 5,
  },
  button: {
    width: '100%',
    borderRadius: BorderRadius.pill,
    backgroundColor: '#B8E0C8',
    height: ControlHeight.cta,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#1A2B4C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  buttonText: {
    fontSize: FontSize.titleSmall,
    color: '#1A2B4C',
    fontFamily: FontFamily.bold,
  },
  // Slide drawings
  ring: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  ringCenter: { position: 'absolute', alignItems: 'center' },
  sampleAmount: { fontSize: FontSize.titleLarge, letterSpacing: amountTracking(FontSize.titleLarge), fontFamily: FontFamily.bold },
  sampleLabel: { fontSize: FontSize.bodySmall, fontFamily: FontFamily.medium },
  sampleStack: { width: '100%', maxWidth: 320, alignItems: 'center', gap: Spacing.element },
  sampleRow: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: Spacing.group, padding: Spacing.surface, borderRadius: BorderRadius.card, borderWidth: 1 },
  sampleTitle: { flex: 1, fontSize: FontSize.body, fontFamily: FontFamily.semibold },
  sampleValue: { fontSize: FontSize.body, fontFamily: FontFamily.semibold },
});


