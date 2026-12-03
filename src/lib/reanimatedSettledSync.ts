/**
 * Turns off Reanimated's "copy settled values back into React" timer (owner-approved, 3 Dec 2026).
 *
 * Reanimated's native `getSettledUpdates` first DELETES values older than 2s and only then hands out those older
 * than 1s. When the JS thread is busy in that window the value is lost, and the view shows its first-render style
 * again (invisible popup, closed swipe row, empty ring). If JS never calls it, native keeps every value until the
 * view unmounts, so nothing can revert. Must run before the first animated view mounts (imported first in index.ts).
 *
 * shortcut: deep import pinned to reanimated 4.5.1; tests/reanimatedSettledSync.test.ts fails on an upgrade, re-check then.
 */
const { PropsRegistryGarbageCollector } = require('react-native-reanimated/src/PropsRegistryGarbageCollector');

if (typeof PropsRegistryGarbageCollector?.syncPropsBackToReact === 'function') {
  PropsRegistryGarbageCollector.syncPropsBackToReact = () => {};
  PropsRegistryGarbageCollector.registerInterval = () => {};
} else if (__DEV__) {
  console.warn('Reanimated changed: the settled-sync patch did nothing (src/lib/reanimatedSettledSync.ts).');
}
