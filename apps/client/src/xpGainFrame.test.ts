import { describe, expect, it } from 'vitest';
import { xpGainsAt, XP_GAIN_SECONDS } from './xpGainFrame.js';

describe('the XP above the character', () => {
  it('rises and fades out at the end', () => {
    const lines = [0, 0.2, 0.6, XP_GAIN_SECONDS].map((age) => xpGainsAt([age], false)[0]);
    const heights = lines.map((line) => line?.height ?? NaN);
    expect(heights).toEqual(heights.toSorted((a, b) => a - b));
    expect(heights[2]).toBeGreaterThan(heights[0] as number);
    expect(lines.map((line) => line?.alpha)).toEqual([1, 1, 1, 0]);
  });

  it('keeps the kills shortly after each other apart, the newest at the bottom', () => {
    const [oldest, middle, newest] = xpGainsAt([0.2, 0.1, 0], false).map(({ height }) => height);
    expect(newest).toBe(xpGainsAt([0], false)[0]?.height);
    expect(middle).toBeGreaterThanOrEqual((newest as number) + 9);
    expect(oldest).toBeGreaterThanOrEqual((middle as number) + 9);
  });

  it('makes room for the words of a new level', () => {
    const [alone] = xpGainsAt([0], false);
    const [above] = xpGainsAt([0], true);
    expect(above?.height).toBeGreaterThan((alone?.height as number) + 9);
  });
});
