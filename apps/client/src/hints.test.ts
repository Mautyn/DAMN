import { expect, test } from 'vitest';
import { hintFor, parseDone, type Hint, type Situation } from './hints.js';

const fight: Situation = {
  level: 1,
  isSafe: false,
  isMonsterNear: true,
  canUseItem: true,
  health: 1,
  healthPotions: 2,
};
const next = (change: Partial<Situation>, ...done: Hint[]) =>
  hintFor({ ...fight, ...change }, new Set(done));

test('shooting comes first and then the class item', () => {
  expect(next({})).toBe('shoot');
  expect(next({}, 'shoot')).toBe('item');
  expect(next({}, 'shoot', 'item')).toBeNull();
});

test('the class item waits for a monster and mana', () => {
  expect(next({ isMonsterNear: false }, 'shoot')).toBeNull();
  expect(next({ canUseItem: false }, 'shoot')).toBeNull();
});

test('potions are the most urgent when health is low', () => {
  expect(next({ health: 0.5 })).toBe('potion');
  expect(next({ health: 0.5, healthPotions: 0 })).toBe('shoot');
  expect(next({ health: 0.5 }, 'potion', 'shoot', 'item')).toBeNull();
});

test('there are none in safe places and on higher levels', () => {
  expect(next({ isSafe: true, health: 0.1 })).toBeNull();
  expect(next({ level: 10 })).toBe('shoot');
  expect(next({ level: 11 })).toBeNull();
});

test('only the hints of the same character count as done', () => {
  const text = JSON.stringify({ character: 7, done: ['shoot', 'nonsense'] });
  expect(parseDone(text, 7)).toEqual(new Set(['shoot']));
  expect(parseDone(text, 8)).toEqual(new Set());
});

test.each([null, 'nonsense', 'null', '{"character":7,"done":5}', '{"character":7,"done":null}'])(
  'starts from the beginning with %s',
  (text) => {
    expect(parseDone(text, 7)).toEqual(new Set());
  },
);
