/** Geometry of the "filling" card surface (`components/ui/FillSurface`): pure, so it can be tested without a screen. */

/** How far the wavy edge swings to each side of its centre line (dp). */
export const FILL_WAVE = 5;

const waveCount = (height: number) => Math.max(1, Math.round(height / 48));

/** Height of one full wave (out and back in). Moving the shape up by exactly this much looks like no move at all. */
export const fillWavePeriod = (height: number): number => (height / waveCount(height)) * 2;

/**
 * Filled shape for a surface of `height`: straight on the left, a soft wave on the right edge.
 * It is one period taller than the surface, so it can slide up in a loop without a gap.
 */
export function fillEdgePath(width: number, height: number): string {
  const waves = waveCount(height) + 2;
  const step = fillWavePeriod(height) / 2;
  let d = `M0 0H${width}`;
  for (let i = 0; i < waves; i++) {
    const x = width + (i % 2 === 0 ? FILL_WAVE * 2 : -FILL_WAVE * 2); // a quadratic reaches half of its control offset
    d += `Q${x} ${step * (i + 0.5)} ${width} ${step * (i + 1)}`;
  }
  return `${d}V${step * waves}H0Z`;
}

/** Share of the surface to fill. Anything that is not a real number is empty. */
export const clampFill = (ratio: number): number => (Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0);
