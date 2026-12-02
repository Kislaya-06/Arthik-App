import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Text, StyleSheet, Pressable, LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  Easing,
  interpolate,
  Extrapolation,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import * as Haptics from 'expo-haptics';
import Trash2 from 'lucide-react-native/icons/trash';
import { BorderRadius, ThemeColors, FontFamily, FontSize } from '../config/theme';
import { useReduceMotion } from '../hooks/useReduceMotion';

export interface SwipeableHistoryRowProps {
  children: React.ReactNode;
  /** Runs AFTER the delete animation (red fill, slide out, collapse) has finished: the row is gone by then. */
  onDelete: () => void;
  /** Runs when Delete is tapped, before any animation. Return false to stop (the row just closes again). */
  onDeleteRequest?: () => boolean;
  /** Changes when a recycled list cell gets another item, so the old row's "deleted" look is cleared. */
  resetKey?: string;
  deleteLabel?: string;
  colors: ThemeColors;
  isDark: boolean;
  disabled?: boolean;
  isOpen?: boolean;
  onSwipeOpen?: () => void;
  onSwipeClose?: () => void;
}

const ACTION_WIDTH = 80;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const EASE_IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);
const SLIDE_OUT_MS = 240;
const COLLAPSE_MS = 200;

// Apple Fluid Interfaces momentum projection (0.992 deceleration for crisp responsive feel)
function project(velocity: number, decelerationRate = 0.992) {
  'worklet';
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

// Apple Fluid Interfaces rubber-banding resistance past boundary
function rubberband(overshoot: number, dimension: number, constant = 0.5) {
  'worklet';
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

export const SwipeableHistoryRow: React.FC<SwipeableHistoryRowProps> = ({
  children,
  onDelete,
  onDeleteRequest,
  resetKey,
  deleteLabel = 'Delete',
  colors,
  isDark: _isDark,
  disabled = false,
  isOpen,
  onSwipeOpen,
  onSwipeClose,
}) => {
  const reduceMotion = useReduceMotion();
  const translateX = useSharedValue(0);
  const contextX = useSharedValue(0);
  const btnScale = useSharedValue(1);
  const rowWidth = useSharedValue(0);
  const rowHeight = useSharedValue(0);
  const collapse = useSharedValue(0); // 0 = full height, 1 = gone
  const removing = useSharedValue(false);
  const fillP = useSharedValue(0); // 0 = rounded button, 1 = button grown into the full-bleed row
  const [swipedOpen, setSwipedOpen] = useState(false);

  // A recycled list cell now shows another item: clear the previous row's "deleted" look.
  useEffect(() => {
    translateX.value = 0;
    collapse.value = 0;
    fillP.value = 0;
    removing.value = false;
    setSwipedOpen(false);
  }, [resetKey, translateX, collapse, fillP, removing]);

  // Sync with external multi-row coordination (close if another row opened)
  useEffect(() => {
    if (removing.value) return;
    if (isOpen === false && translateX.value !== 0) {
      if (reduceMotion) {
        translateX.value = 0;
      } else {
        translateX.value = withSpring(0, { mass: 0.6, damping: 22, stiffness: 320 });
      }
      setSwipedOpen(false);
    }
  }, [isOpen, reduceMotion, translateX]);

  const triggerLightHaptic = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }, []);

  const triggerMediumHaptic = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  }, []);

  const handleOpenNotify = useCallback(() => {
    setSwipedOpen(true);
    onSwipeOpen?.();
  }, [onSwipeOpen]);

  const handleCloseNotify = useCallback(() => {
    setSwipedOpen(false);
    onSwipeClose?.();
  }, [onSwipeClose]);

  const closeSwipe = useCallback(() => {
    if (removing.value) return;
    if (reduceMotion) {
      translateX.value = 0;
    } else {
      translateX.value = withSpring(0, { mass: 0.6, damping: 22, stiffness: 320 });
    }
    handleCloseNotify();
  }, [reduceMotion, translateX, removing, handleCloseNotify]);

  // Delete: the row slides out and the red fills the whole row, then the row folds away (no dialog).
  // The real delete waits in the Undo bar (undoDeleteStore); `onDelete` starts that once the row is gone.
  const handleDeletePress = useCallback(() => {
    if (removing.value) return;
    triggerMediumHaptic();
    if (onDeleteRequest && onDeleteRequest() === false) {
      closeSwipe();
      return;
    }
    if (reduceMotion) {
      closeSwipe();
      onDelete();
      return;
    }
    removing.value = true;
    setSwipedOpen(false);
    fillP.value = withTiming(1, { duration: SLIDE_OUT_MS, easing: EASE_OUT });
    translateX.value = withTiming(
      -((rowWidth.value || 400) + 8),
      { duration: SLIDE_OUT_MS, easing: EASE_OUT },
      (slid) => {
        if (!slid) return;
        collapse.value = withTiming(1, { duration: COLLAPSE_MS, easing: EASE_IN_OUT }, (folded) => {
          if (folded) scheduleOnRN(onDelete);
        });
      }
    );
  }, [removing, triggerMediumHaptic, onDeleteRequest, closeSwipe, reduceMotion, onDelete, translateX, rowWidth, collapse, fillP]);

  const panGesture = useMemo(() => {
    if (disabled) {
      return Gesture.Pan().enabled(false);
    }

    return Gesture.Pan()
      .activeOffsetX([-10, 10])
      .failOffsetY([-8, 8])
      .onStart(() => {
        'worklet';
        contextX.value = translateX.value;
      })
      .onUpdate((e) => {
        'worklet';
        if (removing.value) return;
        const next = contextX.value + e.translationX;
        if (next > 0) {
          // Dragging right past 0: soft rubber-banding resistance
          translateX.value = rubberband(next, ACTION_WIDTH, 0.35);
        } else if (next < -ACTION_WIDTH) {
          // Dragging left past action width: smooth elastic stretch
          const overshoot = next + ACTION_WIDTH;
          translateX.value = -ACTION_WIDTH + rubberband(overshoot, ACTION_WIDTH * 1.4, 0.45);
        } else {
          // Direct 1:1 finger tracking
          translateX.value = next;
        }
      })
      .onEnd((e) => {
        'worklet';
        if (removing.value) return;
        const projected = translateX.value + project(e.velocityX, 0.992);

        // Snap open if projected past 45% or flicked fast left (< -400px/s)
        if (projected < -ACTION_WIDTH * 0.45 || e.velocityX < -400) {
          translateX.value = withSpring(-ACTION_WIDTH, {
            mass: 0.6,
            damping: 22,
            stiffness: 320,
            velocity: e.velocityX,
          });
          scheduleOnRN(triggerLightHaptic);
          scheduleOnRN(handleOpenNotify);
        } else {
          // Snap closed
          translateX.value = withSpring(0, {
            mass: 0.6,
            damping: 22,
            stiffness: 320,
            velocity: e.velocityX,
          });
          scheduleOnRN(handleCloseNotify);
        }
      });
  }, [disabled, translateX, contextX, removing, triggerLightHaptic, handleOpenNotify, handleCloseNotify]);

  // Foreground row animation
  const animatedRowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  // Dynamic underlay expansion (fills revealed space if user overswipes)
  const animatedUnderlayStyle = useAnimatedStyle(() => {
    const w = Math.max(ACTION_WIDTH, -translateX.value);
    // Strictly zero opacity when closed/resting at 0; fades in only when finger drags left
    const opacity = interpolate(
      translateX.value,
      [-12, 0],
      [1, 0],
      Extrapolation.CLAMP
    );
    return {
      width: w,
      opacity,
    };
  });

  // Action button content choreography (scale, opacity & press response)
  const animatedActionContentStyle = useAnimatedStyle(() => {
    const opacity = interpolate(
      translateX.value,
      [-ACTION_WIDTH * 0.75, 0],
      [1, 0],
      Extrapolation.CLAMP
    );
    const scale = interpolate(
      translateX.value,
      [-ACTION_WIDTH, 0],
      [1, 0.6],
      Extrapolation.CLAMP
    );

    // Keeps icon + label near the right edge while the underlay grows (overswipe and delete slide-out).
    const shift = (Math.max(ACTION_WIDTH, -translateX.value) - ACTION_WIDTH) / 2;
    return {
      opacity,
      transform: [{ translateX: shift }, { scale: scale * btnScale.value }],
    };
  });

  // While deleting, the SAME button grows into the full-bleed row (corners square off, insets close) in step with the
  // slide-out: no second layer fading in, so nothing blinks.
  const animatedUnderlayInsetStyle = useAnimatedStyle(() => {
    const k = 1 - fillP.value;
    return { paddingVertical: 5 * k, paddingRight: 6 * k, paddingLeft: 4 * k };
  });
  const animatedButtonShapeStyle = useAnimatedStyle(() => ({
    height: `${86 + 14 * fillP.value}%`,
    borderRadius: BorderRadius.input * (1 - fillP.value),
  }));

  // After the slide-out the row folds to zero height; maxHeight is a big constant until then.
  const animatedWrapperStyle = useAnimatedStyle(() => ({
    maxHeight: collapse.value > 0 ? rowHeight.value * (1 - collapse.value) : 10000,
  }));

  const handleLayout = useCallback(
    (e: LayoutChangeEvent) => {
      if (removing.value) return;
      rowWidth.value = e.nativeEvent.layout.width;
      rowHeight.value = e.nativeEvent.layout.height;
    },
    [removing, rowWidth, rowHeight]
  );

  const handleBtnPressIn = useCallback(() => {
    if (!reduceMotion) {
      btnScale.value = withSpring(0.92, { damping: 20, stiffness: 400 });
    }
  }, [reduceMotion, btnScale]);

  const handleBtnPressOut = useCallback(() => {
    if (!reduceMotion) {
      btnScale.value = withSpring(1, { damping: 18, stiffness: 360 });
    }
  }, [reduceMotion, btnScale]);

  const deleteBgColor = colors.peachCoral;
  const deleteContentColor = colors.forestGreen;

  return (
    <Animated.View style={[styles.wrapper, animatedWrapperStyle]} onLayout={handleLayout}>
      {/* Dynamic Background Underlay */}
      <Animated.View style={[styles.underlay, animatedUnderlayStyle, animatedUnderlayInsetStyle]}>
        <Animated.View style={[styles.deleteBtn, { backgroundColor: deleteBgColor }, animatedButtonShapeStyle]}>
        <Pressable
          onPress={handleDeletePress}
          onPressIn={handleBtnPressIn}
          onPressOut={handleBtnPressOut}
          style={styles.deleteHit}
          accessibilityRole="button"
          accessibilityLabel={`${deleteLabel} transaction`}
        >
          <Animated.View style={[styles.actionContent, animatedActionContentStyle]}>
            <Trash2 size={20} color={deleteContentColor} strokeWidth={2.4} />
            <Text style={[styles.deleteText, { color: deleteContentColor }]}>
              {deleteLabel}
            </Text>
          </Animated.View>
        </Pressable>
        </Animated.View>
      </Animated.View>

      {/* Foreground Row */}
      <GestureDetector gesture={panGesture}>
        <Animated.View
          style={[
            styles.foreground,
            animatedRowStyle,
            { backgroundColor: colors.background },
          ]}
        >
          {children}

          {/* Transparent full-card tap overlay when open (tap anywhere closes instantly) */}
          {swipedOpen && (
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={closeSwipe}
              accessibilityRole="button"
              accessibilityLabel="Cancel swipe action"
            />
          )}
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
    overflow: 'hidden',
  },
  underlay: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 5,
    paddingRight: 6,
    paddingLeft: 4,
    zIndex: 1,
  },
  deleteBtn: {
    width: '100%',
    height: '86%',
    borderRadius: BorderRadius.input,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteHit: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionContent: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  deleteText: {
    fontSize: FontSize.caption,
    fontFamily: FontFamily.semibold,
    letterSpacing: 0.3,
  },
  foreground: {
    width: '100%',
    zIndex: 2,
  },
});
