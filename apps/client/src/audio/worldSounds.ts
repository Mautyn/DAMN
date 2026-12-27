import {
  isQuestDone,
  ITEMS,
  Location,
  MONSTER_NAMES,
  OverflowStage,
  specialOf,
  Tile,
  TileMap,
  type ClassId,
  type EntityState,
  type Feat,
  type SpecialEffect,
  type SpecialId,
  type Vector,
} from '@damn/shared';
import { bagsOf } from '../bags.js';
import type { WorldMessage } from '../connection.js';
import type { Audio, Placement } from './audio.js';
import type { EffectName } from './effects.js';
import { createPainMeter, createPulse } from './health.js';
import type { TrackName } from './music.js';

/**
 * In tiles. Must stay below the distance at which the server stops sending objects, because an
 * object that is gone from within this distance is taken for dead.
 */
export const HEARING = 13;
const MAX_PAN = 0.7;
/** Ticks between two sounds of the sack of a running treasurer. */
const JINGLE_TICKS = 8;
/** Loot is never quieter than this, however far away its monster died. */
const MIN_LOOT_VOLUME = 0.6;
const FEAT_SOUNDS: Record<Feat, EffectName> = {
  cleave: 'cleave',
  stun: 'stun',
  raise: 'slam',
  hurl: 'hurl',
  blink: 'blink',
  blast: 'explosion',
  thorns: 'thorns',
};
/** The floor that is about to become dangerous. */
const WARNINGS: Partial<Record<Tile, EffectName>> = {
  [Tile.lane]: 'warn-lane',
  [Tile.waking]: 'warn-well',
  [Tile.rising]: 'warn-water',
  [Tile.embers]: 'warn-fire',
  [Tile.sprouts]: 'warn-sprouts',
};
/** A warning is never quieter than this, however far away its place is. */
const MIN_WARNING_VOLUME = 0.6;
/** A monster that fires this many projectiles in one tick sounds heavier. */
const VOLLEY = 12;
/** Weapons sound deeper from this tier on. */
const DEEPER = { tier: 7, pitch: 0.88 };
/** Specials without the message `strikes`. */
const SILENT_KINDS = new Set<SpecialEffect['kind']>(['slow', 'haste', 'heal']);
/** A well that overflows is heard at least this loud, because it calls everyone around. */
const MIN_WELL_VOLUME = 0.3;
const MUSIC: Record<Location, TrackName> = {
  [Location.town]: 'town',
  [Location.outlands]: 'outlands',
  [Location.vault]: 'town',
  [Location.mootHall]: 'town',
  [Location.crypt]: 'dungeon',
  [Location.nest]: 'dungeon',
  [Location.bottom]: 'dungeon',
  [Location.barn]: 'dungeon',
  [Location.warren]: 'dungeon',
  [Location.hollow]: 'dungeon',
  [Location.rootwood]: 'dungeon',
  [Location.loom]: 'dungeon',
  [Location.fen]: 'dungeon',
  [Location.field]: 'dungeon',
  [Location.hoard]: 'dungeon',
  [Location.nightmares]: 'dungeon',
  [Location.treasury]: 'dungeon',
};

/** Finds out from the server's messages what there is to hear. */
export function createWorldSounds(
  audio: Pick<Audio, 'play' | 'setMusic' | 'setTense'>,
  /** From a direction in the world to one on the screen, which the camera may have turned. */
  toScreen = (direction: Vector) => direction,
) {
  let listener: Vector = { x: 0, y: 0 };
  let known = new Map<number, EntityState>();
  let effects = new Set<number>();
  /** The tiles of the open chests in lairs. */
  let chests: Vector[] = [];
  let location: Location | null = null;
  let map = new TileMap(0, 0);
  /** Unknown until the first snapshot. */
  let level = Infinity;
  /** The HP in the last snapshot of this place. */
  let life = { hp: 0, maxHp: 0 };
  const pain = createPainMeter();
  const pulse = createPulse();
  let ownClass: ClassId = 'warrior';
  let ownPitch = 1;
  /** How many snapshots of this place there were. */
  let snapshots = 0;
  /** The IDs of the open portals. */
  let portals = new Set<number>();
  /** The IDs of the missions that are done. Unknown until the first list. */
  let missions: Set<string> | null = null;
  /** How many projectiles each monster has fired in this tick. */
  let volleys = { tick: 0, shots: new Map<number, number>() };
  /** The IDs of what lies on the ground for the player. Unknown until the first list. */
  let drops: Set<number> | null = null;
  /** How many items the player carries. Unknown until the first list. */
  let items = Infinity;
  /** How many elixirs the player has drunk. Unknown until the first list. */
  let elixirs = Infinity;
  /** How many potions of each kind the player carries. Unknown until the first snapshot. */
  let potions: [number, number] | null = null;

  const distanceTo = ({ x, y }: Vector) => Math.hypot(x - listener.x, y - listener.y);
  const placementOf = (at: Vector): Placement => {
    const { x } = toScreen({ x: at.x - listener.x, y: at.y - listener.y });
    return {
      volume: 1 - distanceTo(at) / HEARING,
      pan: Math.max(-1, Math.min(1, x / HEARING)) * MAX_PAN,
    };
  };

  const isHeard = (at: Vector) => distanceTo(at) < HEARING;
  /** One that must be heard, at least this loud. */
  const playLoud = (name: EffectName, at: Vector, least: number) => {
    const { volume, pan } = placementOf(at);
    audio.play(name, { volume: Math.max(least, volume), pan });
  };
  /** What a special does. */
  const playSpecial = (id: SpecialId, at: Vector) =>
    audio.play(`special-${specialOf(id).kind}`, placementOf(at));
  const nearestOf = (spots: readonly Vector[]) =>
    spots.toSorted((a, b) => distanceTo(a) - distanceTo(b))[0];

  /** The gate of an arena is shut for as long as the boss fights. */
  const playMusic = () => {
    if (location !== null) audio.setMusic(map.tiles.includes(Tile.gate) ? 'boss' : MUSIC[location]);
  };

  return {
    receive(message: WorldMessage) {
      switch (message.t) {
        case 'entered':
          known = new Map();
          effects = new Set();
          chests = [];
          drops = null;
          level = Infinity;
          life = { hp: 0, maxHp: 0 };
          potions = null;
          portals = new Set();
          snapshots = 0;
          ownClass = message.class;
          pain.reset();
          pulse.reset();
          audio.setTense(false);
          if (location !== null && location !== message.location) audio.play('travel');
          location = message.location;
          map = new TileMap(message.width, message.height, message.tiles);
          return playMusic();
        case 'died':
          audio.play('death');
          audio.setTense(false);
          // The way back to town is part of it and has no sound of its own.
          location = null;
          return;
        case 'tiles':
          for (const { x, y, tile } of message.tiles) map.fill(tile, x, y);
          // The wells of the Outlands that wake have a sound of their own, see `overflow`.
          if (location !== Location.outlands)
            for (const [tile, name] of Object.entries(WARNINGS)) {
              const nearest = nearestOf(message.tiles.filter((one) => one.tile === Number(tile)));
              if (nearest) playLoud(name, nearest, MIN_WARNING_VOLUME);
            }
          return playMusic();
        case 'rite':
          if (message.rite) audio.play(message.rite.isWarded ? 'ward' : 'spent');
          return;
        case 'inventory':
          if (message.items.length > items) audio.play('loot');
          items = message.items.length;
          {
            const weapon = message.items.find(({ position }) => position === 0);
            const { tier = 0 } = (weapon && ITEMS.get(weapon.item)) ?? {};
            ownPitch = tier >= DEEPER.tier ? DEEPER.pitch : 1;
          }
          return;
        case 'drops': {
          const before = drops;
          drops = new Set(message.drops.map(({ id }) => id));
          // Those that already lay there before a lost connection are not news.
          if (!before) return;
          for (const { at, rarity } of bagsOf(message.drops.filter(({ id }) => !before.has(id))))
            playLoud(`bag-${rarity}`, at, MIN_LOOT_VOLUME);
          return;
        }
        case 'elixirs': {
          const drunk = Object.values(message.elixirs).reduce((sum, count) => sum + count, 0);
          if (drunk > elixirs) audio.play('drink');
          elixirs = drunk;
          return;
        }
        case 'chests': {
          // Those that were open before the player came are not news.
          const isNew = ({ x, y }: Vector) => !chests.some((old) => old.x === x && old.y === y);
          for (const chest of message.open.filter(isNew))
            if (distanceTo(chest) < HEARING) audio.play('loot', placementOf(chest));
          chests = message.open;
          return;
        }
        case 'overflow': {
          if (!message.well) return;
          const isStart = message.well.stage === OverflowStage.rumble;
          return playLoud(isStart ? 'rumble' : 'gush', message.well, MIN_WELL_VOLUME);
        }
        case 'portals': {
          const before = portals;
          portals = new Set(message.portals.map(({ id }) => id));
          // Those that were open before the player came are not news.
          if (snapshots <= 1) return;
          for (const portal of message.portals)
            if (!before.has(portal.id) && isHeard(portal))
              audio.play('portal', placementOf(portal));
          return;
        }
        case 'quests': {
          const before = missions;
          missions = new Set(message.quests.filter(isQuestDone).map(({ id }) => id));
          if (before && [...missions].some((id) => !before.has(id))) audio.play('mission');
          return;
        }
        case 'fired': {
          const { shot, shooter, tick } = message;
          if (!shot.hostile) {
            const classId = known.get(shooter)?.class;
            if (classId && isHeard(shot)) audio.play(`shoot-${classId}`, placementOf(shot));
            return;
          }
          if (volleys.tick !== tick) volleys = { tick, shots: new Map() };
          const count = (volleys.shots.get(shooter) ?? 0) + 1;
          volleys.shots.set(shooter, count);
          if (!isHeard(shot)) return;
          if (count === 1) audio.play('enemy-shot', placementOf(shot));
          if (count === VOLLEY) audio.play('enemy-volley', placementOf(shot));
          return;
        }
        case 'feat':
          if (isHeard(message)) audio.play(FEAT_SOUNDS[message.feat], placementOf(message));
          return;
        case 'wave':
          if (isHeard(message)) audio.play('wave', placementOf(message));
          return;
        case 'strikes': {
          const nearest = nearestOf(message.spots);
          if (nearest && isHeard(nearest)) playSpecial(message.special, nearest);
          return;
        }
        case 'effects': {
          for (const effect of message.effects) {
            if (effects.has(effect.id) || !isHeard(effect)) continue;
            audio.play(`power-${effect.class}`, placementOf(effect));
            // These strike no monster, so nothing else would tell.
            const { special } = effect;
            if (special && SILENT_KINDS.has(specialOf(special).kind)) playSpecial(special, effect);
          }
          effects = new Set(message.effects.map(({ id }) => id));
          return;
        }
        case 'snapshot': {
          if (message.level > level) audio.play('levelUp');
          level = message.level;
          // Taking off a ring lowers both, which does not hurt.
          if (message.hp < life.hp && message.maxHp >= life.maxHp)
            audio.play(pain.feel(message.tick, (life.hp - message.hp) / message.maxHp));
          life = { hp: message.hp, maxHp: message.maxHp };
          snapshots++;
          const beat = pulse.next(message.tick, message.hp / message.maxHp);
          audio.setTense(pulse.isLow());
          if (beat) audio.play('heartbeat', { volume: beat, pan: 0 });
          const { healthPotions, manaPotions } = message;
          if (potions) {
            const [health, mana] = potions;
            if (healthPotions < health || manaPotions < mana) audio.play('drink');
            if (healthPotions > health || manaPotions > mana) audio.play('loot');
          }
          potions = [healthPotions, manaPotions];
          listener = { x: message.x, y: message.y };
          const now = new Map(message.entities.map((entity) => [entity.id, entity]));
          const heard: { name: EffectName; at: Vector }[] = [];
          for (const [id, before] of known) {
            const after = now.get(id);
            const monster = MONSTER_NAMES.get(before.kind);
            // The HP of players is secret, and those who are gone have only left.
            if (!monster) continue;
            // A monster without health is getting away, and has not died when it is gone.
            if (before.health === 0) continue;
            if (!after) heard.push({ name: `${monster}-death`, at: before });
            else if (after.health === 0) heard.push({ name: 'escape', at: after });
            else if (after.health < before.health)
              heard.push({ name: `${monster}-hurt`, at: after });
            const hasMoved = after && (after.x !== before.x || after.y !== before.y);
            if (monster === 'treasurer' && hasMoved && message.tick % JINGLE_TICKS === 0)
              heard.push({ name: 'jingle', at: after });
          }
          known = now;
          // Nearest first, because not all of them may fit.
          heard
            .filter(({ at }) => distanceTo(at) < HEARING)
            .sort((a, b) => distanceTo(a.at) - distanceTo(b.at))
            .forEach(({ name, at }) => audio.play(name, placementOf(at)));
        }
      }
    },
    /** The player's own shot, which the server does not announce. */
    shoot() {
      audio.play(`shoot-${ownClass}`, { volume: 1, pan: 0, pitch: ownPitch });
    },
  };
}
