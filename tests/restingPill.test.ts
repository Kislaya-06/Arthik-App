import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

// Reanimated 4.5 can drop a settled animated style under a busy JS thread; the first-render style then
// returns. So pills are remounted (keyed on useRestKey) once they land. See ADR 0020.
const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

describe('pills are remounted at rest, so their resting look lives in React props', () => {
  for (const [file, layers] of [
    ['src/components/ui/SegmentedControl.tsx', ['PillLayer', 'LabelLayers']],
    ['src/components/BouncyCategoryFilter.tsx', ['Highlight', 'FilterLabels']],
  ] as const) {
    it(`${file}: every animated layer is keyed on restKey and no visibility gate is animated`, () => {
      const src = read(file);
      for (const name of layers) expect(src).toMatch(new RegExp(`<${name}\\s+key=\\{\`\\$\\{restKey\\}`));
      expect(src).not.toMatch(/pillGroupStyle|highlightGroupStyle/);
    });
  }
});
