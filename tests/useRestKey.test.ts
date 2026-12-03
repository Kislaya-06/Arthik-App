import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('react', async () => {
  const actual = await vi.importActual<any>('react');
  const rt = await import('./helpers/hookRuntime');
  return { ...actual, ...rt.reactHooks, default: { ...actual, ...rt.reactHooks } };
});

import { renderHook } from './helpers/hookRuntime';
import { useRestKey } from '../src/hooks/useRestKey';

describe('useRestKey', () => {
  afterEach(() => vi.useRealTimers());

  it('bumps the key once, for the last call only, after landing the shared values', () => {
    vi.useFakeTimers();
    const hook = renderHook(() => useRestKey(), undefined);
    const first = vi.fn();
    const keyWhenLanded: number[] = [];
    hook.result.current[1](100, first);
    hook.result.current[1](200, () => keyWhenLanded.push(hook.result.current[0]));
    vi.advanceTimersByTime(500);
    expect(first).not.toHaveBeenCalled();
    expect(keyWhenLanded).toEqual([0]);
    expect(hook.result.current[0]).toBe(1);
  });

  it('does nothing after unmount', () => {
    vi.useFakeTimers();
    const hook = renderHook(() => useRestKey(), undefined);
    const land = vi.fn();
    hook.result.current[1](100, land);
    hook.unmount();
    vi.advanceTimersByTime(500);
    expect(land).not.toHaveBeenCalled();
  });
});
