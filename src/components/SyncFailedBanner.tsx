import React, { useEffect, useState } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  useAnimatedValue,
} from 'react-native';
import { PressableOpacity } from './ui/PressableOpacity';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AlertCircle from 'lucide-react-native/icons/circle-alert';
import { useExpenseStore } from '../store/expenseStore';
import { SyncFailedSheet } from './SyncFailedSheet';
import { useTheme } from '../store/themeStore';
import { Spacing, BorderRadius, FontFamily, Motion } from '../config/theme';
import { useReduceMotion } from '../hooks/useReduceMotion';

export const SyncFailedBanner: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { isDark } = useTheme();
  const reduceMotion = useReduceMotion();

  const failedSyncItems = useExpenseStore((s) => s.failedSyncItems);
  const [reviewing, setReviewing] = useState(false);

  const isVisible = failedSyncItems.length > 0;
  const [shouldRender, setShouldRender] = useState(isVisible);
  const translateY = useAnimatedValue(-100);
  const opacity = useAnimatedValue(0);

  useEffect(() => {
    if (reduceMotion) {
      if (isVisible) {
        setShouldRender(true);
        translateY.setValue(0);
        opacity.setValue(1);
      } else {
        translateY.setValue(-100);
        opacity.setValue(0);
        setShouldRender(false);
      }
      return;
    }

    if (isVisible) {
      setShouldRender(true);
      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          stiffness: Motion.springs.sheet.stiffness,
          damping: Motion.springs.sheet.damping,
          mass: Motion.springs.sheet.mass,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: -100,
          duration: 250,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start(() => {
        setShouldRender(false);
      });
    }
  }, [isVisible, reduceMotion, translateY, opacity]);

  if (!shouldRender) return null;

  const count = failedSyncItems.length;
  const message = `${count} transaction${count > 1 ? 's' : ''} couldn't be saved. Tap to review`;

  const bgColor = isDark ? '#3B1219' : '#FEF2F2';
  const borderColor = isDark ? '#7F1D1D' : '#FCA5A5';
  const textColor = isDark ? '#FCA5A5' : '#991B1B';

  return (
    <>
    <Animated.View
      pointerEvents={isVisible ? 'auto' : 'none'}
      style={[
        styles.wrapper,
        {
          top: Math.max(insets.top, 12) + 6,
          transform: [{ translateY }],
          opacity,
        },
      ]}
    >
      <PressableOpacity
        activeOpacity={0.85}
        onPress={() => setReviewing(true)}
        style={[
          styles.container,
          {
            backgroundColor: bgColor,
            borderColor: borderColor,
          },
        ]}
      >
        <AlertCircle size={15} color={textColor} />
        <Text
          numberOfLines={2}
          style={[
            styles.text,
            { color: textColor, fontFamily: FontFamily.semibold },
          ]}
        >
          {message}
        </Text>
      </PressableOpacity>
    </Animated.View>
    <SyncFailedSheet visible={reviewing} onClose={() => setReviewing(false)} />
    </>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: Spacing.block,
    right: Spacing.block,
    zIndex: 9998,
    alignItems: 'center',
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.element,
    paddingHorizontal: Spacing.block,
    paddingVertical: 10,
    borderRadius: BorderRadius.pill,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 6,
  },
  text: {
    fontSize: 12.5,
    flexShrink: 1,
  },
});
