import { expect, test } from 'vitest';
import { newProgress } from './character.js';
import {
  fireRate,
  gainXp,
  monsterDamage,
  monsterDefence,
  monsterHp,
  monsterXp,
  playerDamage,
  reduceDamage,
  rewardShare,
  xpBetween,
  xpToNext,
} from './formulas.js';
import type { MonsterRank } from './monster.js';
import { MAX_LEVEL } from './stats.js';

test('the damage of a player grows with the weapon, its tier and attack', () => {
  expect(playerDamage(100, 0, 0)).toBe(50);
  expect(playerDamage(100, 0, 25)).toBe(100);
  expect(playerDamage(100, 5, 25)).toBeCloseTo(228.78);
});

test('defence reduces damage, but never below 15%', () => {
  expect(reduceDamage(20, 5)).toBe(15);
  expect(reduceDamage(20, 17)).toBe(3);
  expect(reduceDamage(20, 1000)).toBe(3);
});

test('dexterity raises the fire rate', () => {
  expect(fireRate(1.6, 0)).toBe(1.6);
  expect(fireRate(1.6, 75)).toBe(3.2);
});

test.each([
  // The table in docs/GDD.md, section 6.
  { level: 1, hp: 35, defence: 1, damage: 7, xp: 15 },
  { level: 10, hp: 102, defence: 8, damage: 30, xp: 60 },
  { level: 20, hp: 309, defence: 19, damage: 69, xp: 110 },
  { level: 50, hp: 3617, defence: 111, damage: 182, xp: 260 },
])('a monster of level $level is as strong as designed', ({ level, hp, defence, damage, xp }) => {
  expect(monsterHp(70, level)).toBe(hp);
  expect(Math.round(monsterDefence(level))).toBe(defence);
  expect(Math.round(monsterDamage(12, level))).toBe(damage);
  expect(monsterXp(level)).toBe(xp);
});

test('the higher the level, the harder dungeons are compared to the Outlands', () => {
  for (const strength of [
    (level: number, isInDungeon: boolean) => monsterHp(1e6, level, 'elite', isInDungeon),
    (level: number, isInDungeon: boolean) => monsterDamage(12, level, 'elite', isInDungeon),
  ]) {
    const share = (level: number) => strength(level, true) / strength(level, false);
    const shares = Array.from({ length: 35 }, (_, i) => share(i + 10));
    for (const [i, value] of shares.entries())
      expect(value).toBeGreaterThan(i === 0 ? 0.99 : (shares[i - 1] as number));
    expect(share(MAX_LEVEL)).toBeCloseTo(share(44));
    // Most of it comes at the end.
    const middle = shares[Math.floor(shares.length / 2)] as number;
    expect(share(44) - middle).toBeGreaterThan(2 * (middle - (shares[0] as number)));
  }
});

test('below the hardest dungeons every level adds more than usual', () => {
  const growth = (level: number) =>
    monsterHp(1e6, level + 2, 'boss', true) / monsterHp(1e6, level, 'boss', true);
  expect(growth(52)).toBeGreaterThan(1.05 * growth(50));
  expect(growth(60)).toBeGreaterThan(1.05 * growth(50));
});

test('only regular monsters of the hardest dungeons have less HP and hit harder', () => {
  // Minions have no changes of their own, so they show what the place alone does.
  const hp = (level: number, isInDungeon = true) =>
    monsterHp(1e6, level, 'regular', isInDungeon) / monsterHp(1e6, level, 'minion', isInDungeon);
  const damage = (level: number, isInDungeon = true) =>
    monsterDamage(12, level, 'regular', isInDungeon) /
    monsterDamage(12, level, 'minion', isInDungeon);
  // The deeper levels go beyond the highest level of a player.
  for (const level of [44, 48, MAX_LEVEL, MAX_LEVEL + 10]) {
    expect(hp(level)).toBeCloseTo(0.6);
    expect(damage(level)).toBeCloseTo(1.2);
    expect(hp(level, false)).toBe(1);
    expect(damage(level, false)).toBe(1);
  }
  expect(hp(39)).toBe(1);
  expect(damage(39)).toBe(1);
});

test('elites, leaders, minibosses and the mighty have less than their designed HP on every level', () => {
  for (const level of [1, 20, MAX_LEVEL]) {
    const share = (rank: MonsterRank) => monsterHp(1e6, level, rank) / monsterHp(1e6, level);
    expect(share('elite')).toBeCloseTo(0.6);
    expect(share('leader')).toBeCloseTo(0.6);
    expect(share('miniboss')).toBeCloseTo(0.75);
    expect(share('mighty')).toBeCloseTo(0.8);
  }
});

test('a monster more than 5 levels below gives less and less, but at least 10%', () => {
  expect(rewardShare(1, 20)).toBe(1);
  expect(rewardShare(10, 5)).toBe(1);
  expect(rewardShare(10, 4)).toBeCloseTo(0.85);
  expect(rewardShare(10, 3)).toBeCloseTo(0.7);
  expect(rewardShare(20, 9)).toBeCloseTo(0.1);
  expect(rewardShare(20, 1)).toBe(0.1);
});

test('the XP curve follows the formula and only rises', () => {
  expect(xpToNext(1)).toBe(37);
  expect(xpToNext(10)).toBe(1120);
  expect(xpToNext(49)).toBe(48_868);
  for (let level = 2; level < MAX_LEVEL; level++)
    expect(xpToNext(level)).toBeGreaterThan(xpToNext(level - 1));
});

test('the first levels take a few kills and each later one takes more', () => {
  const kills = (level: number) => xpToNext(level) / monsterXp(level);
  expect(Math.ceil(kills(1))).toBe(3);
  expect(kills(5)).toBeLessThan(12);
  for (let level = 2; level < MAX_LEVEL; level++)
    expect(kills(level)).toBeGreaterThan(kills(level - 1));
});

test('XP above what a level needs counts towards the next one', () => {
  const progress = newProgress();
  expect(gainXp(progress, 36)).toBe(0);
  expect(progress).toMatchObject({ level: 1, xp: 36 });
  expect(gainXp(progress, 11)).toBe(1);
  expect(progress).toMatchObject({ level: 2, xp: 10 });
  expect(gainXp(progress, xpToNext(2) + xpToNext(3))).toBe(2);
  expect(progress).toMatchObject({ level: 4, xp: 10 });
});

test('levelling stops at the highest level', () => {
  const progress = { ...newProgress(), level: MAX_LEVEL - 1, xp: 0 };
  expect(gainXp(progress, 1_000_000)).toBe(1);
  expect(progress).toMatchObject({ level: MAX_LEVEL, xp: 0 });
  expect(gainXp(progress, 1_000_000)).toBe(0);
  expect(progress).toMatchObject({ level: MAX_LEVEL, xp: 0 });
});

test('the XP gained is known from the progress before and after', () => {
  const before = { ...newProgress(), level: 3, xp: 20 };
  for (const xp of [0, 35, xpToNext(3), xpToNext(3) + xpToNext(4) + 7]) {
    const after = { ...before };
    gainXp(after, xp);
    expect(xpBetween(before, after)).toBe(xp);
  }
  const last = { ...before, level: MAX_LEVEL - 1 };
  const after = { ...last };
  gainXp(after, 1_000_000);
  expect(xpBetween(last, after)).toBe(xpToNext(MAX_LEVEL - 1) - 20);
  expect(xpBetween(after, after)).toBe(0);
});
