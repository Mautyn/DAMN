import { Kind } from '@damn/shared';
import { expect, test } from 'vitest';
import { describeRevenge } from './nemesis.js';

test('revenge says only what the player really gets back', () => {
  const nemesis = { name: 'Gorzyn the Grim', kind: Kind.ghoul, level: 3, x: 0, y: 0, kills: 1 };
  const after = (points: number, luck: number) =>
    describeRevenge({ ...nemesis, stake: { points, luck } });
  expect(after(1234.5, 10)).toBe(
    'Revenge! Gorzyn the Grim is dead. You take back 1,234 points and 0.1 luck.',
  );
  expect(after(0.4, 0)).toBe('Revenge! Gorzyn the Grim is dead.');
});
