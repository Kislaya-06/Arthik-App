import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const read = (p: string) => fs.readFileSync(path.resolve(__dirname, '../src', p), 'utf8');

// OPT-13: budget progress runs on the UI thread, in the shared FillSurface (ADR 0027).
describe('OPT-13: budget fill', () => {
  const fillSurface = read('components/ui/FillSurface.tsx');

  it('FillSurface: 500ms out-cubic, transform only, no motion with reduce motion', () => {
    expect(fillSurface).toMatch(/from 'react-native-reanimated'/);
    expect(fillSurface).toContain('reduceMotion ? target : withTiming(target, { duration: 500, easing: Easing.out(Easing.cubic) })');
    expect(fillSurface).toContain('transform: [{ translateX:');
    expect(fillSurface).not.toMatch(/width:\s*`/);
  });

  it('the wave only runs while its edge can be seen, plays once per visit, and stops when the screen is left', () => {
    expect(fillSurface).toContain('target > 0 && target < 1 && focused && appActive && !reduceMotion');
    expect(fillSurface).toContain('return () => wave.stop();');
    expect(fillSurface).not.toMatch(/withRepeat\(|\.loop\(/); // an idle screen must not keep drawing frames
  });
});
