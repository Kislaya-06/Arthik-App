import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  Pressable,
  ScrollView,
  Animated,
  Easing,
  useAnimatedValue,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { PressableOpacity } from './ui/PressableOpacity';
import X from 'lucide-react-native/icons/x';
import CheckCircle2 from 'lucide-react-native/icons/circle-check';
import ShieldCheck from 'lucide-react-native/icons/shield-check';
import Calendar from 'lucide-react-native/icons/calendar';
import Coins from 'lucide-react-native/icons/coins';
import Wallet from 'lucide-react-native/icons/wallet';
import Lightbulb from 'lucide-react-native/icons/lightbulb';
import Clock from 'lucide-react-native/icons/clock';
import Info from 'lucide-react-native/icons/info';
import Lock from 'lucide-react-native/icons/lock';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../store/themeStore';
import { Spacing, BorderRadius, FontSize, FontFamily, Motion } from '../config/theme';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { AppButton } from './ui/AppButton';
import {
  MoneyExplainerTopic,
  getMoneyExplainerContent,
} from '../lib/moneyExplainerContent';
import { useScrimColor } from '../hooks/useScrimColor';
import { PRESS_DIM_OPACITY } from '../lib/pressFeedback';


// ─── 1. Info icon ("how it works", never a warning) ─
export interface MoneyHelpBadgeProps {
  onPress: () => void;
  size?: number;
  highlight?: boolean;
  /** Icon colour. Default: the secondary text colour; violet Gullak cards pass white. */
  color?: string;
  style?: object;
  testID?: string;
}

export const MoneyHelpBadge: React.FC<MoneyHelpBadgeProps> = ({
  onPress,
  size = 20,
  highlight = false,
  color,
  style,
  testID,
}) => {
  const { colors } = useTheme();
  const scaleAnim = useAnimatedValue(1);
  const reduceMotion = useReduceMotion();

  useEffect(() => {
    if (highlight) {
      if (reduceMotion) return;
      Animated.sequence([
        Animated.timing(scaleAnim, {
          toValue: 1.08,
          duration: Motion.duration.press,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          stiffness: Motion.springs.settle.stiffness,
          damping: Motion.springs.settle.damping,
          mass: Motion.springs.settle.mass,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [highlight, scaleAnim, reduceMotion]);

  return (
    <Animated.View style={[{ transform: [{ scale: scaleAnim }] }, style]}>
      <PressableOpacity
        onPress={onPress}
        activeOpacity={0.75}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        testID={testID || 'money-help-badge'}
        accessibilityRole="button"
        accessibilityLabel="How this works"
      >
        <Info size={size} color={color ?? colors.textSecondary} strokeWidth={2} />
      </PressableOpacity>
    </Animated.View>
  );
};

// ─── 2. Icon Dictionary ───────────────────────────────────────────────────────
const ICON_MAP = {
  shield: ShieldCheck,
  calendar: Calendar,
  coins: Coins,
  wallet: Wallet,
  sparkles: Lightbulb,
  clock: Clock,
  lock: Lock,
  check: CheckCircle2,
};

// ─── 3. Full Explainer Modal ──────────────────────────────────────────────────
export interface MoneyExplainerModalProps {
  visible: boolean;
  topic: MoneyExplainerTopic;
  onClose: () => void;
}

export const MoneyExplainerModal: React.FC<MoneyExplainerModalProps> = ({
  visible,
  topic,
  onClose,
}) => {
  const scrim = useScrimColor();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const content = getMoneyExplainerContent(topic);
  const reduceMotion = useReduceMotion();

  const anim = useAnimatedValue(0);
  const [contentHeight, setContentHeight] = useState(1);
  const [visibleHeight, setVisibleHeight] = useState(1);
  const scrollY = useRef(new Animated.Value(0)).current;
  const indicatorOpacity = useRef(new Animated.Value(0)).current;
  const hideTimeout = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (hideTimeout.current) clearTimeout(hideTimeout.current);
    };
  }, []);

  useEffect(() => {
    if (visible) {
      if (reduceMotion) {
        anim.setValue(1);
        return;
      }
      anim.setValue(0);
      scrollY.setValue(0);
      indicatorOpacity.setValue(0);
      if (hideTimeout.current) clearTimeout(hideTimeout.current);

      Animated.spring(anim, {
        toValue: 1,
        stiffness: Motion.springs.sheet.stiffness,
        damping: Motion.springs.sheet.damping,
        mass: Motion.springs.sheet.mass,
        useNativeDriver: true,
      }).start();
    }
  }, [visible, anim, scrollY, indicatorOpacity, reduceMotion]);

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = event.nativeEvent.contentOffset.y;
    scrollY.setValue(y);

    Animated.timing(indicatorOpacity, {
      toValue: 1,
      duration: 150,
      useNativeDriver: true,
    }).start();

    if (hideTimeout.current) {
      clearTimeout(hideTimeout.current);
    }
    hideTimeout.current = setTimeout(() => {
      Animated.timing(indicatorOpacity, {
        toValue: 0,
        duration: 350,
        useNativeDriver: true,
      }).start();
    }, 800);
  };

  const isScrollable = contentHeight > visibleHeight + 4;
  const scrollRatio = visibleHeight > 0 && contentHeight > 0 ? visibleHeight / contentHeight : 1;
  const thumbHeight = Math.max(36, Math.min(visibleHeight * scrollRatio, visibleHeight - 20));
  const maxScroll = Math.max(1, contentHeight - visibleHeight);
  const maxThumbTranslate = Math.max(0, visibleHeight - thumbHeight);

  const thumbTranslateY = scrollY.interpolate({
    inputRange: [0, maxScroll],
    outputRange: [0, maxThumbTranslate],
    extrapolate: 'clamp',
  });

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        {/* Full-screen backdrop tap target */}
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: scrim },
          ]}
          onPress={onClose}
        />

        {/* Modal Card */}
        <Animated.View
          style={[
            styles.cardContainer,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              paddingBottom: Math.max(Spacing.surface, insets.bottom + Spacing.element),
              opacity: anim,
              transform: [
                {
                  scale: anim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.93, 1],
                  }),
                },
                {
                  translateY: anim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [24, 0],
                  }),
                },
              ],
            },
          ]}
        >
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.headerTitleWrap}>
              <Text
                style={[
                  styles.headerTitle,
                  { color: colors.textPrimary, fontFamily: FontFamily.heading },
                ]}
                numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
              >
                {content.title}
              </Text>
            </View>

            <PressableOpacity activeOpacity={PRESS_DIM_OPACITY}
              accessibilityRole="button" accessibilityLabel="Close"
              onPress={onClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={[styles.closeBtn, { backgroundColor: colors.cardSubtle, borderColor: colors.borderSubtle }]}
            >
              <X size={18} color={colors.textSecondary} />
            </PressableOpacity>
          </View>

          <Text
            style={[
              styles.subtitle,
              { color: colors.textSecondary, fontFamily: FontFamily.medium },
            ]}
          >
            {content.subtitle}
          </Text>

          {/* Smooth, Unblocked Scrollable List with Beside-the-Cards White Scrollbar */}
          <View style={styles.scrollWrapper}>
            <ScrollView
              style={styles.scrollList}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
              bounces={true}
              nestedScrollEnabled={true}
              keyboardShouldPersistTaps="handled"
              onScroll={handleScroll}
              scrollEventThrottle={16}
              onLayout={(e) => setVisibleHeight(e.nativeEvent.layout.height)}
              onContentSizeChange={(_, h) => setContentHeight(h)}
            >
              {content.items.map((item, index) => {
                const IconComp = ICON_MAP[item.iconName] || CheckCircle2;
                const accentColor = isDark ? '#93C5FD' : '#2563EB';
                const iconBg = isDark ? 'rgba(59, 130, 246, 0.14)' : 'rgba(37, 99, 235, 0.08)';

                return (
                  <View
                    key={index}
                    style={[
                      styles.itemCard,
                      {
                        backgroundColor: colors.cardSubtle,
                        borderColor: colors.borderSubtle,
                      },
                    ]}
                  >
                    <View style={[styles.itemIconWrap, { backgroundColor: iconBg }]}>
                      <IconComp size={18} color={accentColor} strokeWidth={2.2} />
                    </View>

                    <View style={styles.itemTextWrap}>
                      <View style={styles.itemTagRow}>
                        <Text
                          style={[
                            styles.itemTag,
                            {
                              color: colors.textSecondary,
                              fontFamily: FontFamily.semibold,
                            },
                          ]}
                        >
                          {item.tag}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.itemTitle,
                          { color: colors.textPrimary, fontFamily: FontFamily.semibold },
                        ]}
                      >
                        {item.title}
                      </Text>
                      <Text
                        style={[
                          styles.itemDescription,
                          { color: colors.textSecondary, fontFamily: FontFamily.medium },
                        ]}
                      >
                        {item.description}
                      </Text>
                    </View>
                  </View>
                );
              })}

              {/* Footer Tip Callout */}
              {content.footerTip ? (
                <View
                  style={[
                    styles.footerTipCard,
                    {
                      backgroundColor: colors.cardSubtle,
                      borderColor: colors.borderSubtle,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.footerTipText,
                      {
                        color: colors.textSecondary,
                        fontFamily: FontFamily.medium,
                      },
                    ]}
                  >
                    {content.footerTip}
                  </Text>
                </View>
              ) : null}
            </ScrollView>

            {/* Custom White Scrollbar Indicator (Beside Cards, Never Overlapping) */}
            {isScrollable ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.customScrollTrack,
                  { opacity: indicatorOpacity },
                ]}
              >
                <Animated.View
                  style={[
                    styles.customScrollThumb,
                    {
                      height: thumbHeight,
                      transform: [{ translateY: thumbTranslateY }],
                      backgroundColor: isDark ? '#FFFFFF' : 'rgba(15, 23, 42, 0.45)',
                    },
                  ]}
                />
              </Animated.View>
            ) : null}
          </View>

          {/* Sticky "Got It" CTA */}
          <AppButton
            label="Got It"
            size="standard"
            onPress={onClose}
            style={styles.gotItButton}
          />
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.gutter,
  },
  cardContainer: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '82%',
    borderRadius: BorderRadius.cardLarge,
    borderWidth: 1,
    paddingHorizontal: Spacing.surface,
    paddingTop: Spacing.surface,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 20,
    elevation: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.micro,
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: Spacing.element,
  },
  headerTitle: {
    fontSize: FontSize.cta,
    flex: 1,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subtitle: {
    fontSize: FontSize.bodySmall,
    lineHeight: 19,
    marginBottom: Spacing.element,
  },
  scrollWrapper: {
    flexShrink: 1,
    position: 'relative',
  },
  scrollList: {
    flexShrink: 1,
  },
  scrollContent: {
    paddingBottom: Spacing.element,
    paddingTop: Spacing.micro,
    paddingRight: 10,
  },
  customScrollTrack: {
    position: 'absolute',
    right: 0,
    top: Spacing.micro,
    bottom: Spacing.element,
    width: 3.5,
  },
  customScrollThumb: {
    width: 3.5,
    borderRadius: 2,
  },
  itemCard: {
    flexDirection: 'row',
    borderRadius: BorderRadius.input,
    borderWidth: 1,
    padding: Spacing.block,
    marginBottom: Spacing.group,
    alignItems: 'flex-start',
  },
  itemIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.group,
    marginTop: 2,
  },
  itemTextWrap: {
    flex: 1,
  },
  itemTagRow: {
    marginBottom: Spacing.nano,
  },
  itemTag: {
    fontSize: 11,
  },
  itemTitle: {
    fontSize: FontSize.bodySmall + 1,
    marginBottom: Spacing.micro,
  },
  itemDescription: {
    fontSize: FontSize.caption + 1,
    lineHeight: 18,
  },
  footerTipCard: {
    borderRadius: BorderRadius.input,
    borderWidth: 1,
    padding: Spacing.block,
    marginBottom: Spacing.group,
  },
  footerTipText: {
    fontSize: FontSize.caption + 1,
    lineHeight: 18,
  },
  gotItButton: {
    marginTop: Spacing.surface,
  },
});
