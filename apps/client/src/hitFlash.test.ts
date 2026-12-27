import { describe, expect, it } from 'vitest';
import { flashAt, flashStart, MONSTER_FLASH, PLAYER_FLASH, recoilAt } from './hitFlash.js';

const moments = Array.from({ length: 100 }, (_, i) => i / 200);

describe.each([
  ['a monster', MONSTER_FLASH],
  ['the player', PLAYER_FLASH],
])('the flash of %s', (_, flash) => {
  it('starts at once and is soon over', () => {
    expect(flashAt(flash, 0)).toEqual({ alpha: flash.steps[0], shift: 1 });
    expect(flashAt(flash, 0.35)).toBeNull();
    expect(flashAt(flash, Infinity)).toBeNull();
  });

  it('never covers the character completely', () => {
    for (const age of moments) expect(flashAt(flash, age)?.alpha ?? 0).toBeLessThan(1);
  });

  it('ends before another hit starts it again', () => {
    expect(flashStart(flash, -Infinity, 5)).toBe(5);
    expect(flashStart(flash, 5, 5.05)).toBe(5);
    expect(flashStart(flash, 5, 5.5)).toBe(5.5);
  });
});

it('the flash of the player lasts longer than that of a monster', () => {
  const lengthOf = (flash: typeof PLAYER_FLASH) => flash.steps.length * flash.stepSeconds;
  expect(lengthOf(PLAYER_FLASH)).toBeGreaterThan(2 * lengthOf(MONSTER_FLASH) - 0.01);
});

it('a hit stops a monster for 0.05 s, and it recovers before the flash is over', () => {
  expect(recoilAt(0)).toEqual({ isStopped: true, left: 1, shift: 3 });
  expect(recoilAt(0.049)).toEqual({ isStopped: true, left: 1, shift: 3 });
  expect(recoilAt(0.051)?.isStopped).toBe(false);
  const lefts = moments.map((age) => recoilAt(age)?.left ?? 0);
  expect(lefts).toEqual(lefts.toSorted((a, b) => b - a));
  expect(recoilAt(MONSTER_FLASH.steps.length * MONSTER_FLASH.stepSeconds)).toBeNull();
  expect(recoilAt(Infinity)).toBeNull();
});
