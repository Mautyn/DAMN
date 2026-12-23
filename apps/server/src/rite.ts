import {
  HAZARDS,
  middleOf,
  RITE_GATHER,
  RITE_SPENT,
  SPENT_SHARE,
  Tile,
  toTicks,
  WALL_WARNING,
  type Attack,
  type Cast,
  type EntityState,
  type Hazard,
  type Rite,
  type Side,
  type TileChange,
  type Vector,
} from '@damn/shared';
import { wither } from './combat.js';
import { expose, type Monster } from './monsters.js';
import type { Player } from './world.js';

/** Runs the rites of `@damn/shared`: the parts of a fight in which nobody can hurt the boss. */

/** The boss walks to the middle for no longer than this many ticks and then simply is there. */
const MAX_GATHER = toTicks(2 * RITE_GATHER);

/** A part of the floor that is, or is about to be, something else. */
interface Patch {
  tiles: Set<TileChange>;
  /** What the warning looks like, for this many more ticks. */
  before: Tile;
  warning: number;
  /** Null when the warning is all there is. */
  hazard: Hazard | null;
  lasts: number;
}

/** What a rite needs from the arena. */
interface Stage {
  boss: Monster;
  /** All tiles that a player can stand on and that may change, as they usually are. */
  floor: readonly TileChange[];
  paint: (at: Vector, tile: Tile) => void;
  /** Makes the boss fire from this point in this direction. */
  fire: (at: Vector, attack: Attack, angle: number) => void;
  kill: (player: Player, killer: Monster | null) => void;
}

const isWarning = ({ warning }: Patch) => warning > 0;
const distance = (a: Vector, b: Vector) => Math.hypot(a.x - b.x, a.y - b.y);

/** The point under the feet of someone who stands in the middle of a tile. */
const standingOn = ({ x, y }: Vector): Vector => ({ x: x + 0.5, y: y + 0.7 });

export class RiteRun {
  private stage: 'gather' | 'rite' | 'spent' = 'gather';
  /** Ticks since the stage began. */
  private age = 0;
  private readonly casts: Cast[];
  private patches: Patch[] = [];
  /** The curtains whose walls glow. */
  private curtains: { ticks: number; shots: { at: Vector; angle: number }[]; attack: Attack }[] =
    [];

  constructor(
    private readonly rite: Rite,
    private readonly arena: Stage,
  ) {
    this.casts = rite.casts.toSorted((a, b) => a.at - b.at);
    Object.assign(arena.boss, { stance: 'warded', charge: null });
  }

  private get spent() {
    return this.rite.spent ?? RITE_SPENT;
  }

  /** Whether nobody can hurt the boss, and the ticks until that or its weakness is over. */
  get state() {
    const isWarded = this.stage !== 'spent';
    const total = isWarded ? this.rite.seconds : this.spent;
    const rest = this.stage === 'gather' ? RITE_GATHER : 0;
    return { isWarded, left: Math.max(1, toTicks(total + rest) - this.age) };
  }

  /** Runs one tick. Returns whether there is more to come. */
  tick(players: Player[]): boolean {
    const { boss } = this.arena;
    this.age++;
    if (this.stage === 'gather') {
      const isLate = this.age >= MAX_GATHER;
      if (isLate) Object.assign(boss, { x: boss.home.x, y: boss.home.y });
      const isThere = distance(boss, boss.home) < 0.01;
      if (this.age >= toTicks(RITE_GATHER) && isThere) this.enter('rite');
      return true;
    }
    if (this.stage === 'spent') {
      if (this.age < toTicks(this.spent)) return true;
      boss.stance = null;
      return false;
    }
    while (this.casts[0] && toTicks(this.casts[0].at) < this.age)
      this.cast(this.casts.shift() as Cast, players);
    this.runCurtains();
    this.runPatches();
    this.burn(players);
    if (this.age >= toTicks(this.rite.seconds)) {
      this.clear();
      this.enter('spent');
      boss.stance = 'spent';
      expose(boss, SPENT_SHARE, toTicks(this.spent));
    }
    return true;
  }

  /** Makes the floor what it was. */
  clear() {
    this.patches = [];
    this.curtains = [];
    this.paint();
  }

  private enter(stage: RiteRun['stage']) {
    this.stage = stage;
    this.age = 0;
  }

  private cast(cast: Cast, players: Player[]) {
    const { boss, fire, floor } = this.arena;
    const { home } = boss;
    switch (cast.t) {
      case 'throw': {
        const { attack, from } = cast;
        const origins = from?.map(({ x, y }) => ({ x: home.x + x, y: home.y + y })) ?? [boss];
        for (const at of origins) fire(at, attack, aim(at, attack, players) + (attack.turn ?? 0));
        return;
      }
      case 'noose': {
        const { attack, radius, hole } = cast;
        const count = attack.projectiles;
        const one = { ...attack, projectiles: 1 };
        for (const player of players) {
          const start = Math.random() * 2 * Math.PI;
          for (let i = hole; i < count; i++) {
            const angle = start + (i / count) * 2 * Math.PI;
            const at = {
              x: player.x + Math.cos(angle) * radius,
              y: player.y + Math.sin(angle) * radius,
            };
            const { x, y } = middleOf(at);
            // Not from inside a wall or from behind it.
            if (this.isFloor(x, y)) fire(at, one, angle + Math.PI);
          }
        }
        return;
      }
      case 'curtain':
        return this.announce(cast);
      case 'ground': {
        const { hazard, area, warning, lasts } = cast;
        const x = Math.floor(home.x);
        const y = Math.floor(home.y);
        const tiles = floor.filter((tile) => area({ x: tile.x - x, y: tile.y - y }));
        return this.lay(tiles, hazard, warning, lasts);
      }
      case 'spots': {
        const { hazard, radius, warning, lasts } = cast;
        const tiles = floor.filter((tile) =>
          players.some((player) => distance(standingOn(tile), player) <= radius),
        );
        return this.lay(tiles, hazard, warning, lasts);
      }
    }
  }

  private isFloor = (x: number, y: number) =>
    this.arena.floor.some((tile) => tile.x === Math.floor(x) && tile.y === Math.floor(y));

  private lay(tiles: TileChange[], hazard: Hazard, warning: number, lasts: number) {
    const { before } = HAZARDS[hazard];
    this.patches.push({
      tiles: new Set(tiles),
      before,
      warning: toTicks(warning),
      hazard,
      lasts: toTicks(lasts),
    });
    this.paint();
  }

  /** Lights up the tiles by a wall that projectiles are about to come out of. */
  private announce({ side, gaps, width, attack }: Extract<Cast, { t: 'curtain' }>) {
    const { boss, floor } = this.arena;
    const [across, along] =
      side === 'left' || side === 'right' ? (['y', 'x'] as const) : (['x', 'y'] as const);
    const isFirst = side === 'left' || side === 'top';
    /** The tile nearest to the wall in every row or column. */
    const edge = new Map<number, TileChange>();
    for (const tile of floor) {
      const known = edge.get(tile[across]);
      if (!known || (isFirst ? tile[along] < known[along] : tile[along] > known[along]))
        edge.set(tile[across], tile);
    }
    const middle = Math.floor(boss.home[across]);
    const tiles = [...edge.values()].filter((tile) =>
      gaps.every((gap) => Math.abs(tile[across] - middle - gap) > (width - 1) / 2),
    );
    const warning = toTicks(WALL_WARNING);
    this.patches.push({
      tiles: new Set(tiles),
      before: Tile.waking,
      warning,
      hazard: null,
      lasts: 0,
    });
    this.paint();
    const shots = tiles.map((tile) => ({ at: standingOn(tile), angle: INWARDS[side] }));
    this.curtains.push({ ticks: warning, shots, attack });
  }

  private runCurtains() {
    for (const curtain of this.curtains) {
      if (curtain.ticks-- > 0) continue;
      for (const { at, angle } of curtain.shots) this.arena.fire(at, curtain.attack, angle);
    }
    this.curtains = this.curtains.filter(({ ticks }) => ticks >= 0);
  }

  private runPatches() {
    let changes = false;
    for (const patch of this.patches) {
      const warned = isWarning(patch);
      if (warned) patch.warning--;
      else patch.lasts--;
      changes ||= warned !== isWarning(patch) || (!warned && patch.lasts <= 0);
    }
    if (!changes) return;
    this.patches = this.patches.filter((patch) => isWarning(patch) || patch.lasts > 0);
    this.paint();
  }

  /** What hurts covers what only warns. */
  private paint() {
    for (const tile of this.arena.floor) {
      const here = this.patches.filter(({ tiles }) => tiles.has(tile));
      const active = here.findLast((patch) => !isWarning(patch) && patch.hazard);
      const warning = here.findLast(isWarning);
      this.arena.paint(
        tile,
        active?.hazard ? HAZARDS[active.hazard].tile : (warning?.before ?? tile.tile),
      );
    }
  }

  /** Hurts whoever stands in something, but for water, which does so in every phase. */
  private burn(players: Player[]) {
    const { boss, kill } = this.arena;
    for (const player of players) {
      const middle = middleOf(player);
      const [x, y] = [Math.floor(middle.x), Math.floor(middle.y)];
      const damage = Math.max(
        0,
        ...this.patches
          .filter((patch) => !isWarning(patch) && hasTile(patch, x, y))
          .map(({ hazard }) => (hazard ? HAZARDS[hazard].damage : 0)),
      );
      if (damage > 0 && !player.isDead && wither(player, damage)) kill(player, boss);
    }
  }
}

const INWARDS: Record<Side, number> = {
  left: 0,
  right: Math.PI,
  top: Math.PI / 2,
  bottom: -Math.PI / 2,
};

const hasTile = ({ tiles }: Patch, x: number, y: number) =>
  [...tiles].some((tile) => tile.x === x && tile.y === y);

/** The direction from here to the nearest player, or 0 for an attack that is not aimed. */
function aim(from: Vector, { fixed }: Attack, players: readonly EntityState[]) {
  const [nearest] = players.toSorted((a, b) => distance(from, a) - distance(from, b));
  return fixed || !nearest ? 0 : Math.atan2(nearest.y - from.y, nearest.x - from.x);
}
