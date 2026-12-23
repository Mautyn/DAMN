import {
  BOSS_HP_PER_PLAYER,
  isInSight,
  Kind,
  monsterLevelsAt,
  OverflowStage,
  TICKS_PER_SECOND,
  Tile,
  typicalLevel,
  zoneAt,
  type MonsterKind,
  type OverflowState,
  type TileMap,
  type Vector,
  type ZoneName,
} from '@damn/shared';
import type { Changes } from './arena.js';
import { playerStats } from './combat.js';
import { isHidden } from './effects.js';
import { isIn, NO_CHESTS, type Lair } from './lairs.js';
import { createMonster, pursue, type Monster, type Spawn } from './monsters.js';
import type { Player } from './world.js';

/** Wells that burst out of the ground of the Outlands near a player. See docs/GDD.md. */

const ticks = (seconds: number) => Math.round(seconds * TICKS_PER_SECOND);

/** Ticks of walking or fighting in the Outlands before the first well, and between two of them. */
const FIRST = { min: ticks(120), max: ticks(180) };
const NEXT = { min: ticks(240), max: ticks(360) };
/** Ticks until another try when there was no room or the player was not ready. */
const RETRY_TICKS = ticks(2);
/** Between the first sign and the well, enough to walk away. */
export const RUMBLE_TICKS = ticks(3);
/** Between the death of the last monster of a wave and the next wave. */
export const PAUSE_TICKS = ticks(2.5);
/** The next wave comes after this time even if somebody of the last one is still alive. */
export const WAVE_TICKS = ticks(40);
/** How long the open chest stands there. */
export const CHEST_TICKS = ticks(60);
/** How long nobody has to be near for the well to dry up. */
export const DRY_TICKS = ticks(20);

/** No well opens closer to the starting point, in tiles, so that new characters are left alone. */
const NOVICE = 40;
/** How many levels a player can be below or above the monsters for a well to open. */
const LEVELS = { below: 3, above: 10 };
/** The part of the HP a player needs for it. */
const READY = 0.6;
/** How far from the player the middle of the well is, in tiles. In sight, but easy to walk away from. */
const DISTANCE = { min: 8, max: 12 };
/** How many places are tried at once. */
const TRIES = 30;
/** From the middle tile of the well to the edge of the open ground it needs, in tiles. */
const ROOM = 3;
/** No player, monster, home of a monster or portal is closer to the middle of the well, in tiles. */
const PRIVACY = 4;
/** The same for lairs. */
const LAIR_MARGIN = 10;
/** No well opens for a player this close to a lair, who may be fighting its miniboss, in tiles. */
const LAIR_FIGHT = 6;
/** How far from the middle of the well its monsters climb out, in tiles. */
const CLIMB = 2.7;
/** From the middle of the well to where a body fits next to it, in tiles. */
const EDGE = 2.4;
/** Whoever is this close to the well takes part, so more monsters come. */
const COMPANY = 20;
/** Farther than this nobody is at the well any more, in tiles. */
const NEARBY = 30;
/** From how far players learn about a well and cannot get another one, in tiles. */
const HEARD = 60;
/** How many more monsters come for every player after the first one, as a part of a wave. */
const MORE_PER_PLAYER = 0.75;
const MOST_PLAYERS = 5;
/** The radius of the spilled water in each stage, in tiles. */
const SPILL: Record<OverflowStage, number> = {
  [OverflowStage.rumble]: 1.9,
  [OverflowStage.first]: 2.6,
  [OverflowStage.second]: 3.4,
  [OverflowStage.third]: 4.2,
  [OverflowStage.boss]: 5.2,
  [OverflowStage.chest]: 5.2,
};
/** The only tiles that water covers. Everything else stands in its way or is a road. */
const BARE = new Set<Tile>([
  Tile.grass,
  Tile.deepwood,
  Tile.mire,
  Tile.bog,
  Tile.cinderlands,
  Tile.blacklands,
]);

type Wave = readonly MonsterKind[];
/** Many that die quickly, led by those who live in the depths and at the end by an elite. */
const wavesOf = (minion: MonsterKind, elite: MonsterKind): readonly [Wave, Wave, Wave] => {
  const { drowner, leech, rusalka, 'drowned-knight': knight } = Kind;
  return [
    [drowner, minion, minion, leech, minion, minion],
    [rusalka, minion, leech, minion, knight, minion, leech, minion, rusalka],
    [
      elite,
      minion,
      knight,
      minion,
      rusalka,
      minion,
      leech,
      minion,
      knight,
      minion,
      rusalka,
      minion,
    ],
  ];
};
/** For one player. */
export const WAVES: Record<ZoneName, readonly [Wave, Wave, Wave]> = {
  Meadows: wavesOf(Kind['lesser-ghoul'], Kind.scarecrow),
  Deepwood: wavesOf(Kind['lesser-wolf'], Kind.borovoy),
  Mire: wavesOf(Kind['lesser-toad'], Kind.vodyanoy),
  Cinderlands: wavesOf(Kind['lesser-ember-skull'], Kind.zmey),
  Blacklands: wavesOf(Kind['lesser-striga'], Kind.koshchei),
};

const distance = (a: Vector, b: Vector) => Math.hypot(a.x - b.x, a.y - b.y);
const between = ({ min, max }: { min: number; max: number }) =>
  min + Math.floor(Math.random() * (max - min));

/** For a new character. See `calm` of a player. */
export const firstCalm = () => between(FIRST);

interface Well {
  /** Its middle tile. */
  tile: Vector;
  zone: ZoneName;
  level: number;
  /** What its clients know. Replaced on every change, never modified. */
  state: OverflowState;
  /** Ticks since the stage began. */
  age: number;
  /** Ticks since the last monster of the wave died. */
  quiet: number;
  /** Ticks for which nobody has been near. */
  alone: number;
  /** Everyone who climbed out and is alive. */
  group: Set<Monster>;
  /** Its miniboss, once it has climbed out. */
  keeper: Monster | null;
  /** What was there before, to put it back. */
  before: Map<string, Vector & { tile: Tile }>;
}

/** The part of an instance that the wells work on. */
interface Place {
  map: TileMap;
  changes: Changes;
  /** The starting point of the Outlands. */
  start: Vector;
  homes: readonly Spawn[];
  players: ReadonlySet<Player>;
  monsters: Set<Monster>;
  portals: ReadonlySet<Vector>;
  nextId: () => number;
  appear: (monster: Monster) => void;
}

/** The wells that overflow in one copy of the Outlands. */
export class Overflows {
  private readonly wells = new Set<Well>();
  private readonly lairs: Set<Lair>;
  /** The steps each player had taken a tick ago, to notice who does nothing. */
  private readonly steps = new WeakMap<Player, number>();
  /** The tiles of the chests. Replaced on every change, never modified. */
  chests = NO_CHESTS;

  constructor(private readonly place: Place) {
    this.lairs = new Set(place.homes.flatMap(({ lair }) => (lair ? [lair] : [])));
  }

  tick() {
    for (const player of this.place.players) this.wait(player);
    for (const well of this.wells) this.run(well);
  }

  /** The nearest well that this player has heard of. The same object until something changes. */
  near(player: Vector): OverflowState | null {
    let found: OverflowState | null = null;
    for (const { state } of this.wells)
      if (distance(state, player) <= (found ? distance(found, player) : HEARD)) found = state;
    return found;
  }

  /**
   * Call it when a monster dies. The death of the miniboss of a well ends the fight, and this
   * returns the tile of its chest.
   */
  bury(monster: Monster): Vector | null {
    const well = [...this.wells].find(({ keeper }) => keeper === monster);
    if (!well) return null;
    this.enter(well, OverflowStage.chest);
    return well.tile;
  }

  /** Counts down to the next well of a player. Doing nothing does not count. */
  private wait(player: Player) {
    const isIdle = player.combat === 0 && this.steps.get(player) === player.steps;
    this.steps.set(player, player.steps);
    if (isIdle || player.isDead || this.near(player) || --player.calm > 0) return;
    const spot = this.isReady(player) && this.findSpot(player);
    if (spot) this.open(spot);
    else player.calm = RETRY_TICKS;
  }

  private isReady(player: Player) {
    const away = distance(player, this.place.start);
    const { level } = player.progress;
    const theirs = typicalLevel(monsterLevelsAt(away));
    return (
      away >= NOVICE &&
      player.teleport === null &&
      ![...this.lairs].some((lair) => isIn(lair, player, LAIR_FIGHT)) &&
      player.hp >= READY * playerStats(player).hp &&
      level >= theirs - LEVELS.below &&
      level <= theirs + LEVELS.above
    );
  }

  /** A place on open ground that the player can see, away from everything else, or null. */
  private findSpot(player: Vector): Vector | null {
    const { map, homes, players, monsters, portals } = this.place;
    const reach = DISTANCE.max + PRIVACY + 1;
    const taken: Vector[] = [...homes, ...players, ...monsters, ...portals].filter(
      (other) => distance(other, player) < reach,
    );
    for (let i = 0; i < TRIES; i++) {
      const angle = Math.random() * 2 * Math.PI;
      const away = DISTANCE.min + Math.random() * (DISTANCE.max - DISTANCE.min);
      const tile = {
        x: Math.floor(player.x + Math.cos(angle) * away),
        y: Math.floor(player.y + Math.sin(angle) * away),
      };
      const centre = centreOf(tile);
      if (taken.some((other) => distance(other, centre) < PRIVACY)) continue;
      if ([...this.lairs].some((lair) => isIn(lair, tile, LAIR_MARGIN))) continue;
      const isOpen = around(tile, ROOM).every(({ x, y }) => BARE.has(map.at(x, y)));
      if (isOpen && isInSight(map, player, centre)) return tile;
    }
    return null;
  }

  /** Makes the ground tremble around this tile. The well follows. */
  open(tile: Vector) {
    const centre = centreOf(tile);
    const away = distance(centre, this.place.start);
    const well: Well = {
      tile,
      zone: zoneAt(away).name,
      level: typicalLevel(monsterLevelsAt(away)),
      state: { ...centre, stage: OverflowStage.rumble },
      age: 0,
      quiet: 0,
      alone: 0,
      group: new Set(),
      keeper: null,
      before: new Map(),
    };
    this.wells.add(well);
    this.spill(well, Tile.waking);
    this.set(well, tile, Tile.shaft);
    for (const player of this.place.players)
      if (distance(player, centre) <= HEARD) player.calm = between(NEXT);
  }

  private run(well: Well) {
    const { stage } = well.state;
    well.age++;
    if (stage === OverflowStage.chest) {
      if (well.age >= CHEST_TICKS) this.close(well);
      return;
    }
    well.alone = this.playersWithin(well, NEARBY).length > 0 ? 0 : well.alone + 1;
    if (well.alone >= DRY_TICKS) return this.close(well);
    if (stage === OverflowStage.rumble) {
      if (well.age >= RUMBLE_TICKS) this.enter(well, OverflowStage.first);
      return;
    }
    this.rouse(well);
    if (stage === OverflowStage.boss) return;
    well.quiet = well.group.size === 0 ? well.quiet + 1 : 0;
    if (well.quiet >= PAUSE_TICKS || well.age >= WAVE_TICKS)
      this.enter(well, (stage + 1) as OverflowStage);
  }

  private enter(well: Well, stage: OverflowStage) {
    const { tile, zone, group, state } = well;
    Object.assign(well, { state: { ...state, stage }, age: 0, quiet: 0 });
    this.spill(well, Tile.spill);
    if (stage === OverflowStage.first) {
      for (const at of around(tile, 1)) this.set(well, at, Tile.spillFootprint);
      this.set(well, { x: tile.x, y: tile.y + 1 }, Tile.overflowingWell);
      for (const body of [...this.place.players, ...this.place.monsters]) pushOut(well, body);
    }
    if (stage === OverflowStage.chest) {
      well.keeper = null;
      for (const at of around(tile, 1)) this.set(well, at, Tile.spill);
      this.set(well, tile, Tile.lairChest);
      // Whoever is left goes down with the well.
      this.dismiss(group);
      return this.listChests();
    }
    const company = Math.min(MOST_PLAYERS, this.playersWithin(well, COMPANY).length || 1);
    if (stage === OverflowStage.boss) {
      const [keeper] = this.climbOut(well, [Kind.studnik]);
      if (!keeper) return;
      keeper.maxHp = keeper.hp = Math.round(keeper.hp * (1 + BOSS_HP_PER_PLAYER * (company - 1)));
      well.keeper = keeper;
      return;
    }
    const wave = WAVES[zone][stage - OverflowStage.first] ?? [];
    const count = Math.round(wave.length * (1 + MORE_PER_PLAYER * (company - 1)));
    this.climbOut(
      well,
      Array.from({ length: count }, (_, i) => wave[i % wave.length] as MonsterKind),
    );
  }

  /** Brings monsters to the edge of the well, evenly all around it. */
  private climbOut({ tile, level, group }: Well, kinds: Wave): Monster[] {
    const centre = centreOf(tile);
    const turn = Math.random();
    return kinds.map((kind, i) => {
      const angle = ((i + turn) / kinds.length) * 2 * Math.PI;
      const x = centre.x + Math.cos(angle) * CLIMB;
      const y = centre.y + Math.sin(angle) * CLIMB;
      const home = { x, y, kind, level, overflow: true };
      const monster = createMonster(this.place.nextId(), home, group);
      this.place.appear(monster);
      return monster;
    });
  }

  /** Sends whoever has nothing to do after the nearest player. */
  private rouse(well: Well) {
    const players = this.playersWithin(well, COMPANY).filter((player) => !isHidden(player));
    for (const monster of well.group) {
      if (monster.state !== 'idle') continue;
      const [target] = players
        .filter((player) => distance(player, monster) < monster.species.giveUp)
        .toSorted((a, b) => distance(a, monster) - distance(b, monster));
      if (target) pursue(monster, target);
    }
  }

  /** Puts everything back as it was. */
  private close(well: Well) {
    this.dismiss(well.group);
    for (const { x, y, tile } of well.before.values()) this.place.changes.set({ x, y }, tile);
    this.wells.delete(well);
    this.listChests();
  }

  private dismiss(group: Set<Monster>) {
    for (const monster of group) this.place.monsters.delete(monster);
    group.clear();
  }

  private playersWithin({ state }: Well, reach: number) {
    return [...this.place.players].filter(
      (player) => !player.isDead && distance(player, state) <= reach,
    );
  }

  /** Covers the bare ground around the well as far as the water reaches now. */
  private spill(well: Well, tile: Tile) {
    const radius = SPILL[well.state.stage];
    for (const at of around(well.tile, Math.ceil(radius))) {
      const isFree = BARE.has(this.place.map.at(at.x, at.y)) || well.before.has(keyOf(at));
      const isStanding = this.place.map.isSolid(at.x, at.y);
      if (isFree && !isStanding && distance(at, well.tile) <= radius) this.set(well, at, tile);
    }
  }

  private set(well: Well, at: Vector, tile: Tile) {
    const key = keyOf(at);
    if (!well.before.has(key)) well.before.set(key, { ...at, tile: this.place.map.at(at.x, at.y) });
    this.place.changes.set(at, tile);
  }

  private listChests() {
    const open = [...this.wells].filter(({ state }) => state.stage === OverflowStage.chest);
    this.chests = open.length > 0 ? open.map(({ tile }) => tile) : NO_CHESTS;
  }
}

const keyOf = ({ x, y }: Vector) => `${x},${y}`;
const centreOf = ({ x, y }: Vector): Vector => ({ x: x + 0.5, y: y + 0.5 });

/** The tiles of a square with this one in the middle. */
function around({ x, y }: Vector, reach: number): Vector[] {
  const size = 2 * reach + 1;
  return Array.from({ length: size ** 2 }, (_, i) => ({
    x: x - reach + (i % size),
    y: y - reach + Math.floor(i / size),
  }));
}

/** Moves whoever stands where the well comes up to its edge, or they would be stuck in it. */
function pushOut({ state }: Well, body: Vector) {
  const x = body.x - state.x;
  const y = body.y - state.y;
  const away = Math.max(Math.abs(x), Math.abs(y));
  if (away >= EDGE) return;
  // From the very middle to the south.
  if (away === 0) body.y = state.y + EDGE;
  else Object.assign(body, { x: state.x + (x / away) * EDGE, y: state.y + (y / away) * EDGE });
}
