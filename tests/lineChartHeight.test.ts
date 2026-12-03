/** Bars and dashed line of SpendingFlowChart share one scale. */
import { describe, it, expect } from 'vitest';
import { lineChartHeight } from '../src/lib/chartUtils';

describe('lineChartHeight', () => {
  it('a bar is above the line only when its amount is', () => {
    const line = lineChartHeight(250, 250, 9000, 130);
    expect(line).toBe(40); // kept visible beside a huge bar
    expect(lineChartHeight(240, 250, 9000, 130)).toBeLessThan(line);
    expect(lineChartHeight(260, 250, 9000, 130)).toBeGreaterThan(line);
    expect(lineChartHeight(9000, 250, 9000, 130)).toBe(130);
  });

  it('the line is at the top when every bar is below it', () => {
    expect(lineChartHeight(250, 250, 100, 130)).toBe(130);
    expect(lineChartHeight(125, 250, 100, 130)).toBe(65);
  });

  it('nothing spent has no height', () => {
    expect(lineChartHeight(0, 250, 100, 130)).toBe(0);
    expect(lineChartHeight(0, 0, 0, 130)).toBe(0);
  });
});
