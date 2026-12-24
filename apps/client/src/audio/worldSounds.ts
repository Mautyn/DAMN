import {
  Location,
  MONSTER_NAMES,
  OverflowStage,
  Tile,
  TileMap,
  type EffectState,
  type EntityState,
  type Feat,
  type Vector,
} from '@damn/shared';
import { bagsOf } from '../bags.js';
import type { WorldMessage } from '../connection.js';
import type { Audio, Placement } from './audio.js';
import type { EffectName } from './effects.js';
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
/** Thorns are quiet, because they grow every second. */
const FEAT_SOUNDS: Partial<Record<Feat, EffectName>> = {
  cleave: 'cleave',
  raise: 'slam',
  hurl: 'hurl',
  blink: 'blink',
  blast: 'explosion',
};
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
  audio: Pick<Audio, 'play' | 'setMusic'>,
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
          if (location !== null && location !== message.location) audio.play('travel');
          location = message.location;
          map = new TileMap(message.width, message.height, message.tiles);
          return playMusic();
        case 'died':
          audio.play('death');
          // The way back to town is part of it and has no sound of its own.
          location = null;
          return;
        case 'tiles':
          for (const { x, y, tile } of message.tiles) map.fill(tile, x, y);
          return playMusic();
        case 'rite':
          if (message.rite) audio.play(message.rite.isWarded ? 'ward' : 'spent');
          return;
        case 'inventory':
          if (message.items.length > items) audio.play('loot');
          items = message.items.length;
          return;
        case 'drops': {
          const before = drops;
          drops = new Set(message.drops.map(({ id }) => id));
          // Those that already lay there before a lost connection are not news.
          if (!before) return;
          for (const { at, rarity } of bagsOf(message.drops.filter(({ id }) => !before.has(id)))) {
            const { volume, pan } = placementOf(at);
            audio.play(`bag-${rarity}`, { volume: Math.max(MIN_LOOT_VOLUME, volume), pan });
          }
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
          const { volume, pan } = placementOf(message.well);
          const isStart = message.well.stage === OverflowStage.rumble;
          audio.play(isStart ? 'rumble' : 'gush', {
            volume: Math.max(MIN_WELL_VOLUME, volume),
            pan,
          });
          return;
        }
        case 'fired':
          if (distanceTo(message.shot) < HEARING) audio.play('shoot', placementOf(message.shot));
          return;
        case 'feat': {
          const name = FEAT_SOUNDS[message.feat];
          if (name && distanceTo(message) < HEARING) audio.play(name, placementOf(message));
          return;
        }
        case 'effects': {
          const isNew = ({ id }: EffectState) => !effects.has(id);
          for (const effect of message.effects.filter(isNew))
            if (distanceTo(effect) < HEARING)
              audio.play(effect.class === 'mage' ? 'explosion' : 'item', placementOf(effect));
          effects = new Set(message.effects.map(({ id }) => id));
          return;
        }
        case 'snapshot': {
          if (message.level > level) audio.play('levelUp');
          level = message.level;
          // Taking off a ring lowers both, which does not hurt.
          if (message.hp < life.hp && message.maxHp >= life.maxHp) audio.play('hurt');
          life = { hp: message.hp, maxHp: message.maxHp };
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
      audio.play('shoot');
    },
  };
}
