import { describe, it, expect, vi } from 'vitest';

vi.mock('react-native', () => ({ View: 'View', Text: 'Text', StyleSheet: { create: (s: unknown) => s, hairlineWidth: 1 } }));
vi.mock('../src/components/RollingText', () => ({ RollingText: 'RollingText' }));
vi.mock('../src/components/ui/PressableOpacity', () => ({ PressableOpacity: 'PressableOpacity' }));
vi.mock('../src/store/themeStore', () => ({ useTheme: () => ({ colors: {}, isDark: false }) }));

import { gridRows, InsightTile } from '../src/components/InsightTile';

const half = (key: string) => ({ key, node: null });
const wide = (key: string) => ({ key, node: null, wide: true });
const keys = (items: Parameters<typeof gridRows>[0]) => gridRows(items).map((row) => row.map((i) => i.key));

describe('Insights grid', () => {
  it('pairs tiles, gives a wide card its own row, and never leaves a gap beside a tile that has a partner', () => {
    expect(keys([half('a'), half('b'), wide('W'), half('c')])).toEqual([['a', 'b'], ['W'], ['c']]);
    expect(keys([half('a'), wide('W'), half('b'), half('c')])).toEqual([['a', 'b'], ['W'], ['c']]);
    expect(keys([])).toEqual([]);
  });

  it('a tile reads out everything it shows', () => {
    const el = InsightTile({ value: '₹850', label: 'Higher than usual', note: 'Shopping', pill: '+40%', detail: 'Usually ₹600' }) as any;
    expect(el.props.accessibilityLabel).toBe('Higher than usual: ₹850. Shopping. +40%. Usually ₹600');
    expect(el.props.accessibilityRole).toBe('summary');
  });
});
