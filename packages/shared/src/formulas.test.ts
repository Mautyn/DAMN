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
  expect(playerDamage(100, 5, 25)).toBeCloseTo(210);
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
  { level: 1, hp: 46, defence: 1, damage: 12, xp: 15 },
  { level: 10, hp: 151, defence: 8, damage: 42, xp: 60 },
  { level: 20, hp: 436, defence: 16, damage: 75, xp: 110 },
  { level: 50, hp: 2598, defence: 40, damage: 174, xp: 260 },
])('a monster of level $level is as strong as designed', ({ level, hp, defence, damage, xp }) => {
  expect(monsterHp(70, level)).toBe(hp);
  expect(Math.round(monsterDefence(level))).toBe(defence);
  expect(Math.round(monsterDamage(12, level))).toBe(damage);
  expect(monsterXp(level)).toBe(xp);
});

test('monsters get their full HP only far away, but a boss has it on every level', () => {
  const share = (level: number) => monsterHp(1e6, level) / monsterHp(1e6, level, 'boss');
  const shares = Array.from({ length: MAX_LEVEL }, (_, i) => share(i + 1));
  expect(shares).toEqual(shares.toSorted((a, b) => a - b));
  expect(shares[0]).toBeCloseTo(0.65);
  expect(share(39)).toBeLessThan(1);
  expect(share(40)).toBe(1);
  expect(share(MAX_LEVEL)).toBe(1);
});

test('elites, leaders and minibosses have less than their designed HP on every level', () => {
  for (const level of [1, 20, MAX_LEVEL]) {
    const share = (rank: MonsterRank) => monsterHp(1e6, level, rank) / monsterHp(1e6, level);
    expect(share('elite')).toBeCloseTo(0.6);
    expect(share('leader')).toBeCloseTo(0.6);
    expect(share('miniboss')).toBeCloseTo(0.75);
    expect(share('mighty')).toBe(1);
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
  expect(xpToNext(1)).toBe(41);
  expect(xpToNext(10)).toBe(1350);
  expect(xpToNext(49)).toBe(63_181);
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
  expect(gainXp(progress, 40)).toBe(0);
  expect(progress).toMatchObject({ level: 1, xp: 40 });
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
