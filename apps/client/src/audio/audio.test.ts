import {
  Kind,
  Location,
  Look,
  Tile,
  Motion,
  type ClassId,
  type EntityState,
  type MonsterName,
} from '@damn/shared';
import { describe, expect, it } from 'vitest';
import type { WorldMessage } from '../connection.js';
import type { Placement } from './audio.js';
import { createLimiter, EFFECTS, renderEffect, type EffectName } from './effects.js';
import { VOICES } from './monsterVoices.js';
import { barsOf, chordNote, renderTrack, TRACKS, type TrackName } from './music.js';
import { frequencyOf, MAX_RESONANCE, pitchOf, SAMPLE_RATE } from './synth.js';
import { createWorldSounds, HEARING } from './worldSounds.js';

const peakOf = (samples: Float32Array) =>
  samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
const trackNames = Object.keys(TRACKS) as TrackName[];
const effectNames = Object.keys(EFFECTS) as EffectName[];

describe('synth', () => {
  it('reads note names', () => {
    expect(frequencyOf(pitchOf('A4'))).toBe(440);
    expect(pitchOf('Bb4')).toBe(pitchOf('A#4'));
    expect(() => pitchOf('H4')).toThrow('Unknown note');
  });

  it('builds chords', () => {
    expect([0, 1, 2, 3].map((i) => chordNote('Dm', 4, i))).toEqual(
      ['D4', 'F4', 'A4', 'D5'].map(pitchOf),
    );
    expect(chordNote('Eb', 4, 1)).toBe(pitchOf('G4'));
  });
});

describe('music', () => {
  it.each(trackNames)('%s loops without a gap or a click', (name) => {
    const { step, bass } = TRACKS[name];
    const samples = renderTrack(name);
    const steps = barsOf(TRACKS[name]).length * bass.split(' ').length;
    expect(samples.length).toBe(Math.round(steps * step * SAMPLE_RATE));
    expect(samples.every(Number.isFinite)).toBe(true);
    expect(peakOf(samples)).toBeLessThanOrEqual(0.5001);
    // Every bar begins and ends with a fade, so the seam is only the echo flowing on.
    expect(Math.abs((samples[0] ?? 1) - (samples.at(-1) ?? 1))).toBeLessThan(0.05);
  });

  it.each(trackNames)('the melody of %s starts most bars on a note of the chord', (name) => {
    const bars = barsOf(TRACKS[name]).filter(({ melody }) => !melody.trim().startsWith('.'));
    const fits = bars.filter(({ chord, melody }) => {
      const pitch = pitchOf(melody.trim().split(' ')[0] as string) % 12;
      return [0, 1, 2].some((i) => chordNote(chord, 4, i) % 12 === pitch);
    });
    expect(fits.length / bars.length).toBeGreaterThan(0.9);
  });
});

describe('effects', () => {
  it.each(effectNames)('%s starts and ends in silence', (name) => {
    const samples = renderEffect(name);
    expect(peakOf(samples)).toBeCloseTo(EFFECTS[name].peak);
    expect(Math.abs(samples[0] ?? 1)).toBeLessThan(0.01);
    expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.01);
  });

  it('rings longer for rarer bags', () => {
    const lengths = (['basic', 'rare', 'collector'] as const).map(
      (rarity) => renderEffect(`bag-${rarity}`).length,
    );
    expect(lengths).toEqual(lengths.toSorted((a, b) => a - b));
    expect(new Set(lengths).size).toBe(3);
  });

  it('leaves out effects that a large fight has too many of', () => {
    const allows = createLimiter();
    let started = 0;
    // 200 hits spread over a tenth of a second.
    for (let i = 0; i < 200; i++) if (allows('shoot', i / 2000, 0.12)) started++;
    expect(started).toBe(EFFECTS.shoot.limit);
    // Rare effects are not crowded out, and later there is room again.
    expect(allows('levelUp', 0.1, 1)).toBe(true);
    expect(allows('shoot', 1, 0.1)).toBe(true);
  });

  it('counts the cries of all monsters together, but not with their deaths', () => {
    const allows = createLimiter();
    const names = ['wolf', 'toad', 'raven', 'ghoul', 'bies', 'mora'] as const;
    expect(names.filter((name) => allows(`${name}-hurt`, 0, 0.2))).toHaveLength(4);
    expect(allows('wolf-death', 0, 0.5)).toBe(true);
  });

  it('does not let a monster stutter under a fast weapon', () => {
    const allows = createLimiter();
    const times = [0, 0.05, 0.1, 0.15];
    expect(times.filter((time) => allows('wolf-hurt', time, 0.2))).toEqual([0, 0.15]);
  });
});

describe('monster voices', () => {
  const names = Object.keys(VOICES) as MonsterName[];

  it.each(names)('%s cries out briefly and takes longer to die', (name) => {
    const hurt = renderEffect(`${name}-hurt`).length / SAMPLE_RATE;
    const death = renderEffect(`${name}-death`).length / SAMPLE_RATE;
    expect(hurt).toBeLessThan(0.35);
    expect(death).toBeGreaterThan(hurt * 1.5);
    expect(death).toBeLessThan(2.5);
  });

  it('gives every monster its own sounds', () => {
    const sounds = Object.values(VOICES).flatMap(({ hurt, death }) => [hurt, death]);
    expect(new Set(sounds.map((notes) => JSON.stringify(notes))).size).toBe(sounds.length);
  });
});

describe('monster throats', () => {
  const notes = Object.values(VOICES).flatMap(({ hurt, death }) => [...hurt, ...death]);

  it('growl instead of squeaking', () => {
    const growls = notes.filter(({ wave }) => wave === 'growl');
    expect(growls.length).toBeGreaterThan(50);
    for (const { frequency, slideTo = 0 } of growls)
      expect(Math.max(frequency, slideTo)).toBeLessThan(500);
    // Square waves are what made them sound like toys.
    expect(notes.filter(({ wave }) => wave === 'square' || wave === 'pulse')).toEqual([]);
  });

  it('stay within what the filter can do', () => {
    for (const { resonances = [], opening = 1 } of notes)
      expect(Math.max(0, ...resonances) * Math.max(1, opening)).toBeLessThan(MAX_RESONANCE);
  });
});

describe('world sounds', () => {
  const player: EntityState = { id: 1, kind: Kind.player, x: 0, y: 0, health: 1 };
  const monster: EntityState = { id: 2, kind: Kind.drowner, x: 5, y: 0, health: 1 };

  function start(ownClass: ClassId = 'mage') {
    const heard: { name: EffectName; placement?: Placement }[] = [];
    const music: TrackName[] = [];
    const sounds = createWorldSounds({
      play: (name, placement) => heard.push({ name, placement }),
      setMusic: (name) => music.push(name),
    });
    const receive = (message: WorldMessage) => {
      heard.length = 0;
      sounds.receive(message);
      return heard.map(({ name }) => name);
    };
    const own = {
      x: 0,
      y: 0,
      level: 1,
      xp: 0,
      hp: 1,
      maxHp: 1,
      mana: 1,
      maxMana: 1,
      healthPotions: 2,
      manaPotions: 2,
      luck: 100,
      teleport: 0,
    };
    const snapshot = (...entities: EntityState[]) =>
      receive({ t: 'snapshot', tick: 0, steps: 0, ...own, entities });
    const enter = (location: Location = Location.outlands) =>
      receive({
        t: 'entered',
        self: 1,
        class: ownClass,
        location,
        width: 0,
        height: 0,
        tiles: new Uint8Array(),
      });
    enter();
    return { own, heard, music, sounds, receive, snapshot, enter };
  }

  it('hears the own death instead of the way to town', () => {
    const { receive, enter } = start();
    const nothing = { points: 0, luck: 0 };
    expect(receive({ t: 'died', killer: null, lost: nothing, left: nothing })).toEqual(['death']);
    expect(enter(Location.town)).toEqual([]);
    expect(enter(Location.outlands)).toEqual(['travel']);
  });

  it('plays the music of a boss while the gate of its arena is shut', () => {
    const { receive, music } = start();
    const enter = (tile: Tile) =>
      receive({
        t: 'entered',
        self: 1,
        class: 'mage',
        location: Location.crypt,
        width: 2,
        height: 1,
        tiles: Uint8Array.of(Tile.crypt, tile),
      });
    const change = (x: number, tile: Tile) => receive({ t: 'tiles', tiles: [{ x, y: 0, tile }] });
    enter(Tile.crypt);
    expect(music.at(-1)).toBe('dungeon');
    change(1, Tile.gate);
    expect(music.at(-1)).toBe('boss');
    change(0, Tile.flood);
    expect(music.at(-1)).toBe('boss');
    change(1, Tile.crypt);
    expect(music.at(-1)).toBe('dungeon');
    // Coming back after a lost connection, in the middle of the fight.
    enter(Tile.gate);
    expect(music.at(-1)).toBe('boss');
  });

  it('plays the music of the Outlands', () => {
    expect(start().music).toEqual(['outlands']);
  });

  it('hears hits and deaths of monsters, but not players leaving', () => {
    const { snapshot, heard } = start();
    const other = { ...player, id: 3 };
    expect(snapshot(player, other, monster)).toEqual([]);
    expect(snapshot(player, other, monster)).toEqual([]);
    expect(snapshot(player, other, { ...monster, health: 0.5 })).toEqual(['drowner-hurt']);
    expect(heard[0]?.placement?.volume).toBeCloseTo(1 - 5 / HEARING);
    expect(heard[0]?.placement?.pan).toBeGreaterThan(0);
    expect(snapshot(player, other)).toEqual(['drowner-death']);
    expect(snapshot(player)).toEqual([]);
  });

  it('hears the nearest first and nothing far away', () => {
    const { snapshot } = start();
    const far = { ...monster, id: 4, x: HEARING + 1 };
    const near = { ...monster, id: 5, kind: Kind.wolf, x: -1 };
    snapshot(player, monster, far, near);
    expect(snapshot(player, { ...monster, health: 0.5 })).toEqual(['wolf-death', 'drowner-hurt']);
  });

  it('does not take entering another location for a massacre', () => {
    const { snapshot, enter } = start();
    snapshot(player, monster);
    enter();
    expect(snapshot(player)).toEqual([]);
  });

  it('hears the journey to another location, but not coming back after a lost connection', () => {
    const { enter, music } = start();
    expect(enter()).toEqual([]);
    expect(enter(Location.town)).toEqual(['travel']);
    expect(music.at(-1)).toBe('town');
  });

  it('celebrates a new level, but not the level the player enters with', () => {
    const { snapshot, enter, own } = start();
    own.level = 7;
    expect(snapshot(player)).toEqual([]);
    own.level = 8;
    expect(snapshot(player)).toEqual(['levelUp']);
    expect(snapshot(player)).toEqual([]);
    enter();
    expect(snapshot(player)).toEqual([]);
  });

  it('hears potions picked up and drunk', () => {
    const { snapshot, own } = start();
    expect(snapshot(player)).toEqual([]);
    own.manaPotions++;
    expect(snapshot(player)).toEqual(['loot']);
    own.healthPotions--;
    expect(snapshot(player)).toEqual(['drink']);
    expect(snapshot(player)).toEqual([]);
  });

  it('hears new items, but not the ones the player enters with or moves', () => {
    const { receive } = start();
    const items = (...positions: number[]) =>
      receive({
        t: 'inventory',
        items: positions.map((position) => ({ position, item: 'bow-0' })),
      });
    expect(items(0)).toEqual([]);
    expect(items(0, 4)).toEqual(['loot']);
    expect(items(0, 5)).toEqual([]);
    expect(items(0)).toEqual([]);
  });

  it('hears what falls on the ground by its rarity, but not what already lay there', () => {
    const { receive, heard, enter } = start();
    const drops = (...items: [id: number, x: number, item: string][]) =>
      receive({ t: 'drops', drops: items.map(([id, x, item]) => ({ id, x, y: 0, item })) });
    expect(drops([1, 0, 'ring-0'])).toEqual([]);
    // One bag sounds once, like the rarest item in it, and is heard from far away.
    expect(drops([1, 0, 'ring-0'], [2, 12, 'bow-6'], [3, 12, 'rare-bow-6'])).toEqual(['bag-rare']);
    expect(heard[0]?.placement?.volume).toBe(0.6);
    expect(drops([2, 12, 'bow-6'], [3, 12, 'rare-bow-6'])).toEqual([]);
    expect(drops([4, 1, 'ring-0'], [5, 0, 'potion-health'])).toEqual(['bag-basic']);
    enter(Location.town);
    expect(drops([6, 0, 'ring-0'])).toEqual([]);
  });

  it('hears a class item once, when it is used', () => {
    const { receive } = start();
    const effects = [
      { id: 1, class: 'mage', player: 1, x: 3, y: 0 },
      { id: 2, class: 'shade', player: 2, x: 0, y: 0 },
      { id: 3, class: 'shade', player: 3, x: 20, y: 0 },
    ] as const;
    expect(receive({ t: 'effects', effects: effects.slice(0, 1) })).toEqual(['explosion']);
    expect(receive({ t: 'effects', effects: [...effects] })).toEqual(['item']);
    expect(receive({ t: 'effects', effects: [] })).toEqual([]);
  });

  it('hears the bow of an archer, but not of other classes', () => {
    for (const [ownClass, sound] of [
      ['archer', 'bow'],
      ['mage', 'shoot'],
    ] as const) {
      const { sounds, heard } = start(ownClass);
      sounds.shoot();
      expect(heard.map(({ name }) => name)).toEqual([sound]);
    }
  });

  it('hears shots of others nearby', () => {
    const { receive, snapshot } = start();
    const shot = {
      look: Look.pickaxe,
      motion: Motion.straight,
      mirrored: false,
      piercing: true,
      hostile: false,
      x: 3,
      y: 0,
      angle: 0,
      speed: 1,
      range: 1,
    };
    expect(receive({ t: 'fired', tick: 0, shooter: 2, shot })).toEqual(['shoot']);
    snapshot(player, { ...player, id: 2, class: 'archer' });
    expect(receive({ t: 'fired', tick: 0, shooter: 2, shot })).toEqual(['bow']);
    expect(receive({ t: 'fired', tick: 0, shooter: 2, shot: { ...shot, x: 20 } })).toEqual([]);
  });
});
