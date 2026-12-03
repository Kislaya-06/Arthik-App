import React from 'react';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import Animated, { cubicBezier } from 'react-native-reanimated';
import { Motion } from '../../config/theme';

const EASING = cubicBezier(0.23, 1, 0.32, 1);

// A CSS transition, never useAnimatedStyle: the resting angle must live in React props, because a busy
// JS thread can drop a settled animated value and the chevron then points the old way.
export const ChevronRotator: React.FC<{ isOpen: boolean; color: string; reduceMotion: boolean }> = React.memo(
  ({ isOpen, color, reduceMotion }) => (
    <Animated.View
      style={{
        transform: [{ rotate: isOpen ? '180deg' : '0deg' }],
        transitionProperty: 'transform',
        transitionDuration: reduceMotion ? 0 : Motion.duration.snappy,
        transitionTimingFunction: EASING,
      }}
    >
      <ChevronDown size={18} color={color} />
    </Animated.View>
  )
);
