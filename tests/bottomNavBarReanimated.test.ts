import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('OPT-10: BottomNavBar Reanimated Tab Capsule Parity', () => {
  const navBarPath = path.resolve(__dirname, '../src/components/BottomNavBar.tsx');
  const source = fs.readFileSync(navBarPath, 'utf8');

  // A useAnimatedStyle capsule stayed lit after a busy JS thread: its resting look must come from React props.
  it('animates the capsule with CSS transitions, never useAnimatedStyle', () => {
    expect(source).toMatch(/from 'react-native-reanimated'/);
    expect(source).not.toMatch(/useAnimatedStyle\(|useSharedValue\(/);
    expect(source).toContain('transitionProperty: property');
  });

  it('completely eliminates useNativeDriver: false from CapsuleTabItem', () => {
    const capsuleItemSection = source.slice(
      source.indexOf('const CapsuleTabItem ='),
      source.indexOf('const CenterAddButton =')
    );
    expect(capsuleItemSection).not.toContain('useNativeDriver: false');
    expect(capsuleItemSection).not.toContain('Animated.timing');
  });

  it('uses 180ms out-cubic timing for active capsule transitions', () => {
    expect(source).toContain('const CAPSULE_MS = 180;');
    expect(source).toContain('cubicBezier(0.33, 1, 0.68, 1)');
  });

  it('preserves exact capsule padding and margin values', () => {
    expect(source).toContain('paddingHorizontal: active ? 11 : 7');
    expect(source).toContain('marginLeft: showLabel ? 5 : 0');
  });
});
