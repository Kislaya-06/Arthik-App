import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const read = (p: string) => fs.readFileSync(path.resolve(__dirname, '..', p), 'utf8');

// The settled-sync patch reaches into Reanimated's source: a version change must force a re-check.
describe('Reanimated settled-sync patch', () => {
  it('is loaded before the app and any animated view', () => {
    const index = read('index.ts');
    const patch = index.indexOf("import './src/lib/reanimatedSettledSync';");
    expect(patch).toBeGreaterThan(-1);
    expect(patch).toBeLessThan(index.indexOf("import App from './App';"));
  });

  it('still matches the Reanimated it was written for', () => {
    expect(JSON.parse(read('node_modules/react-native-reanimated/package.json')).version).toBe('4.5.1');
    const gc = read('node_modules/react-native-reanimated/src/PropsRegistryGarbageCollector.ts');
    expect(gc).toContain('syncPropsBackToReact()');
    expect(gc).toContain('this.syncPropsBackToReact.bind(this)');
    expect(gc).toContain('registerInterval()');
  });
});
