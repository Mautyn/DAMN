import {
  FEATS,
  Kind,
  Location,
  Look,
  Motion,
  QUESTS,
  SPECIAL_IDS,
  specialOf,
  Tile,
  type EntityState,
  type MonsterName,
} from '@damn/shared';
import { describe, expect, it } from 'vitest';
import type { WorldMessage } from '../connection.js';
import type { Placement } from './audio.js';
import { createPainMeter, createPulse } from './health.js';
import { loudnessOf } from './loudness.js';
import { createLimiter, EFFECTS, renderEffect, type EffectName } from './effects.js';
import { VOICES } from './monsterVoices.js';
import { barsOf, chordNote, renderTrack, TRACKS, type TrackName } from './music.js';
import { frequencyOf, pitchOf, SAMPLE_RATE } from './synth.js';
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

  it('is louder for better rewards', () => {
    const rewards = ['loot', 'bag-basic', 'bag-rare', 'levelUp', 'bag-collector'] as const;
    const loudness = rewards.map((name) => loudnessOf(renderEffect(name)));
    const steps = loudness.slice(1).map((loud, i) => loud - (loudness[i] ?? 0));
    expect(Math.min(...steps)).toBeGreaterThan(1);
  });

  it('is louder and longer the worse a hit is', () => {
    const hits = (['hurt-light', 'hurt', 'hurt-heavy'] as const).map((name) => renderEffect(name));
    const loudness = hits.map(loudnessOf);
    expect(loudness).toEqual(loudness.toSorted((a, b) => a - b));
    const lengths = hits.map(({ length }) => length);
    expect(lengths).toEqual(lengths.toSorted((a, b) => a - b));
  });

  it('renders versions that differ, but are equally loud', () => {
    const [one, two, three] = [0, 1, 2].map((variant) => renderEffect('shoot-mage', variant));
    expect(one).not.toEqual(two);
    expect(two).not.toEqual(three);
    expect(peakOf(two as Float32Array)).toBeCloseTo(EFFECTS['shoot-mage'].peak);
  });

  it('gives every class its own shot and power', () => {
    const names = effectNames.filter((name) => /^(shoot|power)-/.test(name));
    expect(names).toHaveLength(12);
    const notes = [...names, 'enemy-shot' as const].map((name) =>
      JSON.stringify(EFFECTS[name].notes),
    );
    expect(new Set(notes).size).toBe(13);
    const quietest = Math.min(
      ...names.filter((name) => name.startsWith('shoot')).map((name) => EFFECTS[name].peak),
    );
    expect(EFFECTS['enemy-shot'].peak).toBeLessThan(quietest);
  });

  it('never lets a light hit silence a heavier one', () => {
    const allows = createLimiter();
    expect(allows('hurt-light', 0, 0.1)).toBe(true);
    expect(allows('hurt-light', 0.4, 0.1)).toBe(false);
    expect(allows('hurt', 0.4, 0.2)).toBe(true);
    expect(allows('hurt', 0.45, 0.2)).toBe(false);
    expect(allows('hurt-heavy', 0.45, 0.4)).toBe(true);
    // The other way round it would only be noise.
    expect(allows('hurt', 0.5, 0.2)).toBe(false);
    expect(allows('hurt-light', 0.9, 0.1)).toBe(false);
    expect(allows('hurt-light', 1, 0.1)).toBe(true);
  });

  it('leaves out effects that a large fight has too many of', () => {
    const allows = createLimiter();
    let started = 0;
    // 200 hits spread over a tenth of a second.
    for (let i = 0; i < 200; i++) if (allows('shoot-archer', i / 2000, 0.12)) started++;
    expect(started).toBe(EFFECTS['shoot-archer'].limit);
    // Rare effects are not crowded out, and later there is room again.
    expect(allows('levelUp', 0.1, 1)).toBe(true);
    expect(allows('shoot-archer', 1, 0.1)).toBe(true);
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

describe('health', () => {
  it('counts a hail of small losses together', () => {
    const { feel } = createPainMeter();
    expect([0, 1, 2, 3].map((tick) => feel(tick, 0.015))).toEqual([
      'hurt-light',
      'hurt-light',
      'hurt',
      'hurt-light',
    ]);
    expect(feel(100, 0.05)).toBe('hurt');
    expect(feel(101, 0.12)).toBe('hurt-heavy');
    // Fire takes a little all the time.
    const burning = Array.from({ length: 40 }, (_, i) => feel(200 + i, 0.007));
    expect(new Set(burning)).toEqual(new Set(['hurt-light']));
  });

  it('beats faster with less health, and more quietly after a while', () => {
    const beats = (health: number, from: number, ticks: number) => {
      const pulse = createPulse();
      return Array.from({ length: ticks }, (_, i) => pulse.next(from + i, health)).filter(Boolean);
    };
    expect(beats(0.3, 0, 100)).toEqual([]);
    expect(beats(0.299, 0, 100)).toHaveLength(5);
    expect(beats(0.1, 0, 100)).toHaveLength(10);
    expect(beats(0.01, 0, 100)).toHaveLength(10);
    expect(beats(0.1, 0, 200).slice(-4)).toEqual([0.5, 0.5, 0.5, 0.5]);
    expect(beats(0, 0, 100)).toEqual([]);
  });

  it('keeps beating until health is clearly better', () => {
    const { next, isLow } = createPulse();
    next(0, 0.32);
    expect(isLow()).toBe(false);
    next(1, 0.29);
    next(2, 0.32);
    expect(isLow()).toBe(true);
    next(3, 0.35);
    expect(isLow()).toBe(false);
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

describe('world sounds', () => {
  const player: EntityState = { id: 1, kind: Kind.player, x: 0, y: 0, health: 1 };
  const monster: EntityState = { id: 2, kind: Kind.drowner, x: 5, y: 0, health: 1 };

  function start() {
    const heard: { name: EffectName; placement?: Placement }[] = [];
    const music: TrackName[] = [];
    const tension = { isTense: false };
    const sounds = createWorldSounds({
      play: (name, placement) => heard.push({ name, placement }),
      setMusic: (name) => music.push(name),
      setTense: (tense) => (tension.isTense = tense),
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
      follows: false,
    };
    const snapshot = (...entities: EntityState[]) =>
      receive({ t: 'snapshot', tick: 0, steps: 0, ...own, entities });
    const enter = (location: Location = Location.outlands) =>
      receive({
        t: 'entered',
        self: 1,
        class: 'mage',
        location,
        width: 0,
        height: 0,
        tiles: new Uint8Array(),
      });
    enter();
    const shoot = () => {
      heard.length = 0;
      sounds.shoot();
      return heard[0];
    };
    return { own, heard, music, tension, receive, snapshot, enter, shoot };
  }

  it('hears the own death instead of the way to town', () => {
    const { receive, enter } = start();
    const nothing = { points: 0, luck: 0 };
    expect(
      receive({ t: 'died', killer: null, lost: nothing, left: nothing, nemesis: null }),
    ).toEqual(['death']);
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

  it('hears the player being hit, but not healing or a ring taken off', () => {
    const { own, receive, enter } = start();
    const health = (hp: number, maxHp: number) => {
      return receive({ t: 'snapshot', tick: 0, steps: 0, ...own, hp, maxHp, entities: [] });
    };

    expect(health(100, 100)).toEqual([]);
    expect(health(98, 100)).toEqual(['hurt-light']);
    expect(health(90, 100)).toEqual(['hurt']);
    expect(health(60, 100)).toEqual(['hurt-heavy']);
    expect(health(80, 100)).toEqual([]);
    expect(health(70, 90)).toEqual([]);
    enter(Location.outlands);
    expect(health(40, 90)).toEqual([]);
  });

  it('hears the own heart and makes the music quieter when health is low', () => {
    const { own, receive, enter, tension } = start();
    const health = (tick: number, hp: number) =>
      receive({ t: 'snapshot', tick, steps: 0, ...own, hp, maxHp: 100, entities: [] });
    expect(health(0, 25)).toEqual(['heartbeat']);
    expect(tension.isTense).toBe(true);
    expect(health(1, 25)).toEqual([]);
    expect(health(40, 25)).toEqual(['heartbeat']);
    expect(health(41, 50)).toEqual([]);
    expect(tension.isTense).toBe(false);
    health(42, 20);
    enter(Location.town);
    expect(tension.isTense).toBe(false);
  });

  it('warns of what is about to happen to the floor, once for each kind', () => {
    const { receive, enter, heard } = start();
    const change = (...tiles: Tile[]) =>
      receive({ t: 'tiles', tiles: tiles.map((tile, x) => ({ x: x + 12, y: 0, tile })) });
    // A well of the Outlands has its own rumble.
    expect(change(Tile.waking)).toEqual([]);
    enter(Location.crypt);
    expect(change(Tile.lane, Tile.lane)).toEqual(['warn-lane']);
    expect(heard[0]?.placement?.volume).toBe(0.6);
    expect(change(Tile.waking)).toEqual(['warn-well']);
    expect(change(Tile.rising, Tile.crypt)).toEqual(['warn-water']);
    expect(change(Tile.embers)).toEqual(['warn-fire']);
    expect(change(Tile.sprouts)).toEqual(['warn-sprouts']);
    // By now it is too late.
    expect(change(Tile.flood, Tile.fire, Tile.brambles, Tile.crypt)).toEqual([]);
  });

  it('hears a portal that opens, but not one that was there before', () => {
    const { receive, snapshot } = start();
    const portals = (...ids: number[]) =>
      receive({
        t: 'portals',
        portals: ids.map((id) => ({ id, x: 1, y: 0, to: Location.crypt, isFull: false })),
      });
    snapshot(player);
    expect(portals(1)).toEqual([]);
    snapshot(player);
    expect(portals(1, 2)).toEqual(['portal']);
    expect(portals(2)).toEqual([]);
  });

  it('hears a mission that is done, but not one that already was', () => {
    const { receive } = start();
    const [first, second] = QUESTS;
    const quests = (...counts: number[]) =>
      receive({
        t: 'quests',
        quests: [first, second].flatMap((quest, i) =>
          quest ? [{ id: quest.id, count: counts[i] ?? 0, claimed: false }] : [],
        ),
      });
    expect(quests(first?.amount ?? 0, 0)).toEqual([]);
    expect(quests(first?.amount ?? 0, 1)).toEqual([]);
    expect(quests(first?.amount ?? 0, second?.amount ?? 0)).toEqual(['mission']);
  });

  it('shoots like the class, and deeper with a better weapon', () => {
    const { receive, shoot } = start();
    const wield = (item: string) => receive({ t: 'inventory', items: [{ position: 0, item }] });
    wield('staff-0');
    expect(shoot()).toEqual({ name: 'shoot-mage', placement: { volume: 1, pan: 0, pitch: 1 } });
    wield('staff-7');
    expect(shoot()?.placement?.pitch).toBeLessThan(1);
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

  it('hears the sack of a running treasurer, and his escape instead of a death', () => {
    const { snapshot } = start();
    const treasurer = { ...monster, kind: Kind.treasurer };
    snapshot(player, treasurer);
    expect(snapshot(player, treasurer)).toEqual([]);
    expect(snapshot(player, { ...treasurer, x: 6 })).toEqual(['jingle']);
    expect(snapshot(player, { ...treasurer, x: 6, health: 0 })).toEqual(['escape']);
    expect(snapshot(player, { ...treasurer, x: 6, health: 0 })).toEqual([]);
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
      { id: 1, class: 'mage', special: null, player: 1, x: 3, y: 0 },
      { id: 2, class: 'shade', special: null, player: 2, x: 0, y: 0 },
      { id: 3, class: 'shade', special: null, player: 3, x: 20, y: 0 },
    ] as const;
    expect(receive({ t: 'effects', effects: effects.slice(0, 1) })).toEqual(['power-mage']);
    expect(receive({ t: 'effects', effects: [...effects] })).toEqual(['power-shade']);
    expect(receive({ t: 'effects', effects: [] })).toEqual([]);
  });

  it('hears every feat and every special', () => {
    const { receive } = start();
    for (const feat of FEATS)
      expect(receive({ t: 'feat', feat, player: 1, x: 0, y: 0, spots: [] })).toHaveLength(1);
    expect(receive({ t: 'wave', x: 0, y: 0 })).toEqual(['wave']);
    SPECIAL_IDS.forEach((special, i) => {
      const name = `special-${specialOf(special).kind}`;
      const spots = [{ x: 1, y: 0 }];
      expect(receive({ t: 'strikes', special, spots })).toEqual([name]);
      const effect = { id: i, class: 'archer', special, player: 1, x: 0, y: 0 } as const;
      const isSilent = ['slow', 'haste', 'heal'].includes(specialOf(special).kind);
      expect(receive({ t: 'effects', effects: [effect] })).toEqual([
        'power-archer',
        ...(isSilent ? [name] : []),
      ]);
    });
  });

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

  it('hears shots of others nearby by their class', () => {
    const { receive, snapshot } = start();
    snapshot(player, { ...player, id: 3, class: 'welldigger' });
    expect(receive({ t: 'fired', tick: 0, shooter: 3, shot })).toEqual(['shoot-welldigger']);
    expect(receive({ t: 'fired', tick: 0, shooter: 3, shot: { ...shot, x: 20 } })).toEqual([]);
  });

  it('hears a monster shoot once per tick, and more when it fires a whole ring', () => {
    const { receive } = start();
    const fire = (tick: number, count: number) =>
      Array.from({ length: count }, () =>
        receive({ t: 'fired', tick, shooter: 2, shot: { ...shot, hostile: true } }),
      ).flat();
    expect(fire(1, 5)).toEqual(['enemy-shot']);
    expect(fire(2, 30)).toEqual(['enemy-shot', 'enemy-volley']);
  });
});
