import { Location, type DescentState } from '@damn/shared';
import { expect, test } from 'vitest';
import { describeWell } from './descent.js';

const state: DescentState = {
  depth: 1,
  curses: ['thirst'],
  isCleared: true,
  ways: [
    { portal: 7, curse: 'haste' },
    { portal: 8, curse: null },
  ],
  reward: ['elixir-hp'],
};

test('a well says what waits behind it', () => {
  const down = { to: Location.crypt };
  const out = { to: Location.outlands };
  expect(describeWell(null, out)).toBeNull();
  expect(describeWell(state, { ...down, id: 7 })).toBe(
    'Go deeper: Curse of Haste\nMonsters are 20% faster',
  );
  expect(describeWell(state, { ...down, id: 8 })).toBe('Go deeper: Sunken Crypt');
  expect(describeWell(state, out)).toBe('Leave with your reward: 1 item');
  expect(describeWell({ ...state, isCleared: false }, out)).toBe('Leave with half of your reward');
  expect(describeWell({ ...state, reward: [] }, out)).toBeNull();
});
