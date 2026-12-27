import {
  BOSS_HP_PER_PLAYER,
  CHARGE_WIDTH,
  FLOOD_WARNING,
  isBlocked,
  middleOf,
  monsterDamage,
  riteOf,
  TICKS_PER_SECOND,
  Tile,
  WELL_WARNING,
  type Attack,
  type EntityState,
  type FloodArea,
  type TileChange,
  type TileMap,
  type Vector,
} from '@damn/shared';
import { drown, hurt, isWaiting } from './combat.js';
import { createMonster, leap, reset, type Charge, type Monster } from './monsters.js';
import { RiteRun } from './rite.js';
import type { Player } from './world.js';

/** The room of a boss and what happens to it during the fight. See docs/GDD.md. */

/** Where a room lies on the map, in tiles, with its walls. */
export interface Arena {
  left: number;
  top: number;
  width: number;
  height: number;
  /** The tiles of its only door. */
  door: Vector[];
}

/** From the first sign of a fight to the shut gate, so that a whole party can get in. */
export const GATE_TICKS = 4 * TICKS_PER_SECOND;
/** How far outside the door a player is who goes straight to the boss, in tiles. */
const DOORSTEP = 3;
/** How far from the boss its helpers appear, in tiles. */
const SUMMON_DISTANCE = 4;
/** How far from the walls the water of `edge` reaches, in tiles. */
const EDGE = 3;
/** How far apart the wells in the arena of a dead boss are at least, in tiles. */
const APART = 3.5;
/** A boss does not leap out of a well this close to it, in tiles. */
const TOO_CLOSE = 2;

/** How far from the middle of a boss that runs players get hit, in tiles. */
const CHARGE_REACH = 1.6;

const ticks = (seconds: number) => Math.round(seconds * TICKS_PER_SECOND);

/** Changes the map of an instance and remembers what to tell the clients. */
export class Changes {
  /** The number of the last change. */
  last = 0;
  /** By the index of the tile, the number of its last change. */
  private readonly changed = new Map<number, number>();

  constructor(private readonly map: TileMap) {}

  at = (x: number, y: number) => this.map.at(x, y);
  isBlocked = ({ x, y }: Vector) => isBlocked(this.map, x, y);

  set({ x, y }: Vector, tile: Tile) {
    if (this.map.at(x, y) === tile) return;
    this.map.fill(tile, x, y);
    this.changed.set(y * this.map.width + x, ++this.last);
  }

  /** The tiles that have changed after this change, as they are now. */
  since(change: number): TileChange[] {
    return [...this.changed]
      .filter(([, number]) => number > change)
      .map(([index]) => {
        const x = index % this.map.width;
        const y = (index - x) / this.map.width;
        return { x, y, tile: this.map.at(x, y) };
      });
  }
}

/** How far a point is from the way of a charge. */
function distanceToLine({ x, y }: Vector, { from, to }: Charge) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const part = ((x - from.x) * dx + (y - from.y) * dy) / (dx * dx + dy * dy || 1);
  const along = Math.max(0, Math.min(1, part));
  return Math.hypot(from.x + dx * along - x, from.y + dy * along - y);
}

/** The part of an instance that a fight works on. */
interface Place {
  players: ReadonlySet<Player>;
  monsters: Set<Monster>;
  nextId: () => number;
  /** Called with a player whom the arena has killed, and the boss if it was not the water. */
  kill: (player: Player, killer: Monster | null) => void;
  /** Makes the boss fire from this place in this direction. */
  fire: (at: Vector, attack: Attack, angle: number) => void;
}

/**
 * The fight with the boss of a dungeon. When it starts, the gate shuts and nobody else gets in.
 * It ends when the boss dies, and starts from the beginning when no player is left inside.
 */
export class BossFight {
  /** Ticks until the gate shuts, or null when nobody is fighting. At 0 it is shut. */
  private countdown: number | null = null;
  /** What the floor and the door are when nothing happens to them. */
  private readonly floor: TileChange[] = [];
  private readonly door: TileChange[];
  /** The usual tile of the floor. */
  private readonly ground: Tile | undefined;
  /** The mouths of the wells in the floor, if it has any, and those about to erupt. */
  private readonly wells: Vector[] = [];
  private awake: Vector[] = [];
  private helpers: Monster[] = [];
  /** The charge whose lane is on the floor, and who has already been hit by it. */
  private charge: Charge | null = null;
  private readonly trampled = new Set<Player>();
  /** The phase that the water and the helpers belong to. */
  private phase = -1;
  /** Ticks since the phase started. */
  private age = 0;
  /** What the phase begins with, until it is over. */
  private rite: RiteRun | null = null;

  constructor(
    private readonly arena: Arena,
    private readonly boss: Monster,
    private readonly changes: Changes,
    private readonly place: Place,
  ) {
    const { left, top, width, height, door } = arena;
    const tileOf = ({ x, y }: Vector) => ({ x, y, tile: changes.at(x, y) });
    this.door = door.map(tileOf);
    this.ground = this.door[0]?.tile;
    for (let y = top + 1; y < top + height - 1; y++)
      for (let x = left + 1; x < left + width - 1; x++) {
        const tile = tileOf({ x, y });
        if (tile.tile === this.ground) this.floor.push(tile);
        if (tile.tile === Tile.shaft) this.wells.push({ x, y });
      }
  }

  /** Whether a point is in the arena and not in its door. */
  private isInside = (body: Vector) => {
    // The feet of someone by the bottom wall are already on its tile.
    const { x, y } = middleOf(body);
    const { left, top, width, height } = this.arena;
    return x >= left + 1 && y >= top + 1 && x < left + width - 1 && y < top + height - 1;
  };

  private playersInside = () =>
    [...this.place.players].filter(
      (player) => !player.isDead && !isWaiting(player) && this.isInside(player),
    );

  /** The boss cares only about those in its arena, or it could be lured out of it. */
  targets<T extends EntityState>(monster: Monster, players: ReadonlySet<T>): ReadonlySet<T> {
    return monster === this.boss ? new Set([...players].filter(this.isInside)) : players;
  }

  /** Nobody can hurt the boss from a safe place outside. */
  isOutOfReach = (target: EntityState, attacker: EntityState) =>
    target === this.boss && !this.isInside(attacker);

  /** Runs one tick, after the monsters. */
  tick() {
    const { boss } = this;
    if (boss.hp <= 0) return;
    const inside = this.playersInside();
    const isFighting = boss.state === 'chase' || boss.state === 'fight';
    if (this.countdown === 0) {
      if (inside.length === 0) return this.stop();
    } else if (!isFighting || inside.length === 0) {
      this.countdown = null;
    } else {
      this.countdown = (this.countdown ?? GATE_TICKS) - 1;
      if (this.countdown === 0) this.shut();
    }
    if (boss.phase !== this.phase) this.enterPhase();
    if (this.rite) {
      // Before the door shuts everyone can still walk out.
      if (inside.length === 0) return this.stop();
      if (!this.rite.tick(inside)) {
        this.rite = null;
        this.startPhase();
      }
    } else {
      this.moveWater();
      this.moveWells();
      this.age++;
    }
    this.markCharge();
    if (this.charge?.warning === 0) this.trample(this.charge, inside);
    for (const player of inside) {
      const { x, y } = middleOf(player);
      const isInWater = this.changes.at(Math.floor(x), Math.floor(y)) === Tile.flood;
      if (isInWater && drown(player)) this.place.kill(player, null);
    }
  }

  /** Up to this many places in the arena with nothing around them, apart from this one and each other. */
  freeSpots(from: Vector, count: number): Vector[] {
    const { x, y } = this.boss.home;
    const away = (a: Vector, b: Vector) => Math.hypot(a.x - b.x, a.y - b.y);
    const around = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => ({ dx, dy })));
    const isFree = (tile: Vector) =>
      around.every(({ dx, dy }) => this.changes.at(tile.x + dx, tile.y + dy) === this.ground);
    const spots = this.floor
      .filter(isFree)
      .map((tile) => ({ x: tile.x + 0.5, y: tile.y + 0.5 }))
      // Those near the middle are the easiest to notice.
      .toSorted((a, b) => away(a, { x, y }) - away(b, { x, y }));
    const chosen: Vector[] = [];
    for (const spot of spots)
      if (chosen.length < count && [from, ...chosen].every((other) => away(spot, other) >= APART))
        chosen.push(spot);
    return chosen;
  }

  /** Call it when a monster dies. The death of the boss opens the gate. */
  end(monster: Monster) {
    if (monster === this.boss) this.clear();
  }

  /** Everyone inside is gone, so the boss gets ready for the next ones. */
  private stop() {
    this.clear();
    reset(this.boss);
  }

  private clear() {
    this.countdown = null;
    this.phase = -1;
    this.rite?.clear();
    this.rite = null;
    for (const helper of this.helpers) this.place.monsters.delete(helper);
    this.helpers = [];
    this.charge = null;
    this.pour(Tile.flood, () => false);
    for (const tile of this.door) this.changes.set(tile, tile.tile);
  }

  private shut() {
    for (const tile of this.door) this.changes.set(tile, Tile.gate);
    for (const body of [...this.place.players, ...this.place.monsters]) this.pushOut(body);
    // Only now it is known how many there are. The part of the HP that is left stays the same.
    const players = this.playersInside().length;
    const more = 1 + BOSS_HP_PER_PLAYER * Math.max(0, players - 1);
    this.boss.maxHp = Math.round(this.boss.maxHp * more);
    this.boss.hp = this.boss.health * this.boss.maxHp;
  }

  /** Moves whoever stands in the door into the arena, or they would be stuck in the gate. */
  private pushOut(body: Vector) {
    const { left, top, width, height } = this.arena;
    const isInDoor = this.door.some(
      ({ x, y }) => body.x > x - 0.5 && body.x < x + 1.5 && body.y > y - 0.5 && body.y < y + 1.5,
    );
    if (!isInDoor || !this.changes.isBlocked(body)) return;
    // The nearest place a body fits in. The columns stand farther from the door.
    body.x = Math.max(left + 1.5, Math.min(left + width - 1.5, body.x));
    body.y = Math.max(top + 1.7, Math.min(top + height - 1.3, body.y));
  }

  /** A phase begins with its rite, if it has one, and everything else waits until that is over. */
  private enterPhase() {
    const { boss, place, changes } = this;
    this.phase = boss.phase;
    const rite = riteOf(boss.kind, boss.phase);
    this.rite?.clear();
    this.rite = null;
    if (!rite) return this.startPhase();
    // What is left from the phase before.
    this.pour(Tile.flood, () => false);
    this.awake = [];
    this.rite = new RiteRun(rite, {
      boss,
      floor: [...this.floor, ...this.wells.map(({ x, y }) => ({ x, y, tile: Tile.shaft }))],
      paint: (at, tile) => changes.set(at, tile),
      fire: place.fire,
      kill: place.kill,
    });
  }

  /** A place in the corridor right in front of the door, or null when the boss is dead. */
  doorstep(): Vector | null {
    const { left, top, width, height, door } = this.arena;
    const middle = door[Math.floor(door.length / 2)];
    if (!middle || this.boss.hp <= 0) return null;
    const out = {
      x: Number(middle.x === left + width - 1) - Number(middle.x === left),
      y: Number(middle.y === top + height - 1) - Number(middle.y === top),
    };
    // A corridor may turn right behind the door.
    for (let steps = DOORSTEP; steps > 0; steps--) {
      const spot = { x: middle.x + 0.5 + out.x * steps, y: middle.y + 0.7 + out.y * steps };
      if (!this.changes.isBlocked(spot)) return spot;
    }
    return null;
  }

  /** What the clients have to know about the rite, or null when there is none. */
  get riteState() {
    const { id, phase } = this.boss;
    return this.rite && { boss: id, phase, ...this.rite.state };
  }

  private startPhase() {
    this.age = 0;
    const { species, home, level } = this.boss;
    const { haste, isInDungeon } = home;
    const { kind, count = 0 } = species.phases?.[this.phase]?.summons ?? {};
    if (kind === undefined) return;
    for (let i = 0; i < count; i++) {
      const angle = ((i + 0.5) / count) * 2 * Math.PI;
      const at = {
        x: home.x + Math.cos(angle) * SUMMON_DISTANCE,
        y: home.y + Math.sin(angle) * SUMMON_DISTANCE,
      };
      const common = { kind, level, haste, isInDungeon, isHelper: true };
      const helper = createMonster(this.place.nextId(), { ...at, ...common });
      this.helpers.push(helper);
      this.place.monsters.add(helper);
    }
  }

  /** Floods the parts of the arena in turns, each after a warning. */
  private moveWater() {
    const flood = this.boss.species.phases?.[this.phase]?.flood;
    if (!flood) {
      // What is left from the phase before.
      if (this.age === 0) this.pour(Tile.flood, () => false);
      return;
    }
    const rises = ticks(flood.dry);
    const floods = rises + ticks(FLOOD_WARNING);
    const round = floods + ticks(flood.wet);
    const area = flood.areas[Math.floor(this.age / round) % flood.areas.length];
    const isWet = (tile: Vector) => !!area && this.isIn(area, tile);
    const time = this.age % round;
    if (time === 0) this.pour(Tile.flood, () => false);
    if (time === rises) this.pour(Tile.rising, isWet);
    if (time === floods) this.pour(Tile.flood, isWet);
  }

  /** Makes some of the wells glow, and after a while something bursts out of them. */
  private moveWells() {
    const { boss } = this;
    const wells = boss.species.phases?.[this.phase]?.wells;
    if (!wells) return;
    const wakes = ticks(wells.eruption.pause);
    const erupts = wakes + ticks(WELL_WARNING);
    const time = this.age % (erupts + 1);
    if (time === wakes) {
      const others = this.wells.filter(({ x, y }) => {
        const isClose = Math.hypot(x + 0.5 - boss.x, y + 0.7 - boss.y) < TOO_CLOSE;
        return !(wells.leaps && isClose);
      });
      this.awake = Array.from({ length: wells.count }, () => {
        return others.splice(Math.floor(Math.random() * others.length), 1);
      }).flat();
      const isNear = (a: Vector, b: Vector) => Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1;
      this.pour(Tile.waking, (tile) => this.awake.some((well) => isNear(well, tile)));
    }
    if (time !== erupts) return;
    this.pour(Tile.waking, () => false);
    this.awake.forEach(({ x, y }, i) => {
      const at = { x: x + 0.5, y: y + 0.7 };
      if (wells.leaps && i === 0) leap(boss, at);
      this.place.fire(at, wells.eruption, wells.eruption.turn ?? 0);
    });
  }

  /** Shows the lane of a charge from its warning to its end. */
  private markCharge() {
    const { charge } = this.boss;
    if (charge === this.charge) return;
    this.charge = charge;
    this.trampled.clear();
    if (charge) this.keepInside(charge);
    this.pour(
      Tile.lane,
      ({ x, y }) => !!charge && distanceToLine({ x: x + 0.5, y: y + 0.5 }, charge) <= CHARGE_WIDTH,
    );
  }

  /** Ends a charge before the door, which may still be open. */
  private keepInside(charge: Charge) {
    const { from, to } = charge;
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 0.1);
    for (let i = steps; i > 0 && !this.isInside(charge.to); i--) {
      const part = (i - 1) / steps;
      charge.to = { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part };
    }
  }

  /** Hits everyone on the lane whom the boss runs past, each once. */
  private trample({ attack }: Charge, players: Player[]) {
    const { boss } = this;
    const damage = monsterDamage(attack.charge ?? 0, boss.level, 'boss', boss.home.isInDungeon);
    for (const player of players) {
      const { x, y } = middleOf(player);
      const isOnLane = this.changes.at(Math.floor(x), Math.floor(y)) === Tile.lane;
      const isNear = Math.hypot(x - boss.x, y - boss.y) <= CHARGE_REACH;
      if (!isOnLane || !isNear || this.trampled.has(player)) continue;
      this.trampled.add(player);
      if (hurt(player, damage)) this.place.kill(player, boss);
    }
  }

  /** Puts water, a lane or the light of a well on these tiles of the floor and clears the others. */
  private pour(water: Tile, isWet: (tile: Vector) => boolean) {
    for (const tile of this.floor) this.changes.set(tile, isWet(tile) ? water : tile.tile);
  }

  private isIn(area: FloodArea, { x, y }: Vector) {
    const { left, top, width, height } = this.arena;
    const fromLeft = x - left;
    const fromTop = y - top;
    const isByWall =
      Math.min(fromLeft, fromTop, width - 1 - fromLeft, height - 1 - fromTop) <= EDGE;
    switch (area) {
      case 'left':
        return fromLeft < width / 2 - 1;
      case 'right':
        return fromLeft > width / 2;
      case 'top':
        return fromTop < height / 2 - 1;
      case 'bottom':
        return fromTop > height / 2;
      case 'edge':
        return isByWall;
      case 'middle':
        return !isByWall;
    }
  }
}
