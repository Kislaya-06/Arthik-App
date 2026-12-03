import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Reanimated 4.5 can drop a settled `useAnimatedStyle` value when the JS thread is busy 1-2s after the
 * animation; the view then shows its FIRST-render style again. So once something has landed, remount the
 * animated view (use the returned number in its `key`): its first-render style, and so its React props,
 * is then the resting look. The `useAnimatedStyle` calls must live inside the remounted component.
 */
export function useRestKey() {
  const [restKey, setRestKey] = useState(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stop = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  /** `land` puts the shared values exactly on the target before the remount reads them. */
  const restAfter = useCallback((ms: number, land?: () => void) => {
    stop();
    timerRef.current = setTimeout(() => {
      land?.();
      setRestKey((k) => k + 1);
    }, ms);
  }, [stop]);

  useEffect(() => stop, [stop]);

  return [restKey, restAfter] as const;
}
