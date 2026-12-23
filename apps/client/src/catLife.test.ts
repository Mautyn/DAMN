import { readFileSync } from 'node:fs';
import { Tile, TileMap } from '@damn/shared';
import { expect, test } from 'vitest';
import { parseSprite } from '../../../packages/art/src/format.js';
import { createTown } from '../../server/src/town.js';
import { createCatLife, PERCHES, type CatState } from './catLife.js';

const town = createTown();
const FRAME = 1 / 30;
const HOURS = 2;
/** The real time matters for the size of the numbers. */
const START = Date.UTC(2026, 11, 23) / 1000;

function* watch() {
  const life = createCatLife(town);
  if (!life) throw new Error('There is no cat in town');
  for (let i = 0; i < (HOURS * 3600) / FRAME; i++) yield life(START + i * FRAME);
}

test('it moves without leaps in place and never through anything', () => {
  let last: CatState | null = null;
  let farthest = 0;
  let inside = 0;
  let highest = 0;
  for (const state of watch()) {
    const { foot, up } = state;
    if (last) {
      farthest = Math.max(farthest, Math.hypot(foot.x - last.foot.x, foot.y - last.foot.y));
      highest = Math.max(highest, Math.abs(up - last.up));
    }
    if (town.isSolid(Math.floor(foot.x), Math.floor(foot.y))) inside++;
    last = state;
  }
  expect(inside).toBe(0);
  expect(farthest).toBeLessThan(0.15);
  expect(highest).toBeLessThan(0.1);
});

test('it does everything it can and visits all kinds of places', () => {
  const actions = new Set<string>();
  const perches = new Set<Tile | undefined>();
  for (const { action, perch } of watch()) {
    actions.add(action);
    perches.add(perch?.tile);
  }
  expect([...actions].sort()).toEqual(
    ['groom', 'jump', 'lie', 'sit', 'sleep', 'stretch', 'walk'].sort(),
  );
  for (const tile of [Tile.bench, Tile.rankingBoard, Tile.stallFood, Tile.cottage, undefined])
    expect(perches).toContain(tile);
});

test('everyone sees the same cat, whenever they come', () => {
  const [a, b] = [createCatLife(town), createCatLife(town)];
  a?.(START);
  for (const time of [START + 3, START + 45, START + 1000]) expect(a?.(time)).toEqual(b?.(time));
});

test('a map without its home has no cat', () => {
  expect(createCatLife(new TileMap(5, 5))).toBeNull();
});

/** The pictures that are not named like their tiles. */
const PICTURES: Record<string, string> = {
  tallCottage: 'cottage-tall',
  longCottage: 'cottage-long',
  hut: 'cottage-hut',
};

test('it lies on something on every perch', () => {
  /** Half of the width of its body. */
  const REACH = 6;
  for (const [tile, { x, height }] of Object.entries(PERCHES)) {
    const name = Object.entries(Tile).find(([, id]) => id === Number(tile))?.[0] ?? '';
    const id = PICTURES[name] ?? name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
    const file = new URL(`../../../packages/art/sprites/objects/${id}.sprite`, import.meta.url);
    const sprite = parseSprite(`objects/${id}`, readFileSync(file, 'utf8'));
    for (const [frame, rows] of sprite.frames) {
      const row = rows[sprite.height - height] ?? '';
      const under = row.slice(sprite.width / 2 + x - REACH, sprite.width / 2 + x + REACH);
      expect(under, `${id} ${frame}`).toMatch(/^[^.]{12}$/);
    }
  }
});
