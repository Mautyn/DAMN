import {
  CLASSES,
  Kind,
  middleOf,
  MONSTERS,
  newProgress,
  TICKS_PER_SECOND,
  TileMap,
  WEAPONS,
  type ClassId,
} from '@damn/shared';
import { describe, expect, test } from 'vitest';
import { Instance, World } from './world.js';

/** A new character facing a monster of level 1 that stands this far to the right. */
function duel(classId: ClassId, distance: number) {
  let id = 0;
  const home = { x: 20 + distance, y: 20, level: 1, kind: Kind.drowner };
  const instance = new Instance(() => ++id, new TileMap(40, 40), [home]);
  for (const monster of instance.monsters)
    monster.species = { ...MONSTERS[Kind.drowner], speed: 0, detection: 0, pattern: [] };
  const { player } = new World().join(newProgress(), classId);
  Object.assign(player, { id: ++id, x: 20, y: 20 });
  instance.players.add(player);
  return { instance, player };
}

describe.each(CLASSES.map(({ id }) => id))('%s', (classId) => {
  const { range, projectiles, look, speed } = WEAPONS[classId];

  test('kills a monster at the end of its range within a few seconds and gets the XP', () => {
    const { instance, player } = duel(classId, range);
    let ticks = 0;
    for (; instance.monsters.size > 0 && ticks < 10 * TICKS_PER_SECOND; ticks++) {
      instance.queueShot(player, 0);
      instance.tick();
    }
    expect(ticks / TICKS_PER_SECOND).toBeLessThan(3.5);
    expect(player.progress.xp).toBe(15);
  });

  test('does not reach farther than its range', () => {
    const { instance, player } = duel(classId, range + 0.6);
    instance.queueShot(player, 0);
    for (let i = 0; i < TICKS_PER_SECOND; i++) instance.tick();
    expect([...instance.monsters]).toMatchObject([{ health: 1 }]);
  });

  test('others see its class and its projectiles', () => {
    const { instance, player } = duel(classId, 15);
    const watcher = { ...player, showsProjectiles: true };
    instance.queueShot(player, 0);
    instance.tick();
    expect(instance.snapshot(watcher).entities).toContainEqual(
      expect.objectContaining({ id: player.id, class: classId }),
    );
    const fired = instance.firedNear(watcher).map(({ shot }) => shot);
    expect(fired).toHaveLength(projectiles);
    for (const shot of fired)
      expect(shot).toMatchObject({ look, speed, range, hostile: false, ...middleOf(player) });
  });
});
