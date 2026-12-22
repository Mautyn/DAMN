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
  xpToNext,
} from './formulas.js';
import { PICKAXE } from './projectile.js';
import { MAX_LEVEL, statsOf } from './stats.js';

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
  { level: 1, hp: 70, defence: 1, damage: 12, xp: 15 },
  { level: 10, hp: 228, defence: 8, damage: 45, xp: 60 },
  { level: 20, hp: 844, defence: 16, damage: 82, xp: 110 },
])('a monster of level $level is as strong as designed', ({ level, hp, defence, damage, xp }) => {
  expect(monsterHp(70, level)).toBe(hp);
  expect(Math.round(monsterDefence(level))).toBe(defence);
  expect(Math.round(monsterDamage(12, level))).toBe(damage);
  expect(monsterXp(level)).toBe(xp);
});

test.each([
  // The slowest killer is the Welldigger, with a weapon of the tier usual for the level.
  { level: 1, tier: 0, seconds: 2.4 },
  { level: 10, tier: 3, seconds: 3.7 },
  { level: 20, tier: 6, seconds: 7.2 },
])('a Welldigger kills a monster of level $level in about $seconds s', (fight) => {
  const { attack, dexterity } = statsOf('welldigger', fight.level);
  const damage = playerDamage(PICKAXE.damage, fight.tier, attack);
  const hit = reduceDamage(damage, monsterDefence(fight.level));
  const seconds = monsterHp(70, fight.level) / hit / fireRate(PICKAXE.rate, dexterity);
  expect(Math.abs(seconds - fight.seconds)).toBeLessThan(0.15);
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
  expect(xpToNext(1)).toBe(220);
  expect(xpToNext(10)).toBe(5479);
  expect(xpToNext(19)).toBe(14_319);
  for (let level = 2; level < MAX_LEVEL; level++)
    expect(xpToNext(level)).toBeGreaterThan(xpToNext(level - 1));
});

test('XP above what a level needs counts towards the next one', () => {
  const progress = newProgress();
  expect(gainXp(progress, 219)).toBe(0);
  expect(progress).toMatchObject({ level: 1, xp: 219 });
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
