import {
  isBlocked,
  nemesisHp,
  takeRevenge,
  TICKS_PER_SECOND,
  type Nemesis,
  type TileMap,
  type Vector,
} from '@damn/shared';
import { createMonster, RESPAWN_TICKS, type Monster } from './monsters.js';
import type { Player } from './world.js';

/** How long to wait before looking again for a nemesis that is busy with someone else. */
const RETRY_TICKS = TICKS_PER_SECOND;
/** How far from its place, in tiles, a nemesis may appear when something stands there by now. */
const SEARCH_RADIUS = 10;

/** What makes a monster the nemesis of a player. */
export interface Crown {
  owner: Player;
  name: string;
  kills: number;
  /** Whether it is here only for its owner, because the monster that lived there is gone. */
  isGuest: boolean;
}

interface Place {
  map: TileMap;
  players: ReadonlySet<Player>;
  monsters: Set<Monster>;
  nextId: () => number;
  /** Brings a new monster. */
  appear: (monster: Monster) => void;
}

/** The living nemeses of the players in one copy of the Outlands. */
export class Nemeses {
  private readonly living = new Map<Player, Monster>();
  /** When to look for a nemesis that is not here. */
  private readonly returns = new Map<Player, number>();

  constructor(private readonly place: Place) {}

  /** Crowns the nemesis of everyone who has one and does not find it here yet. */
  tick(now: number) {
    for (const player of this.place.players) {
      const { nemesis } = player.progress;
      if (!nemesis || player.isDead) continue;
      const monster = this.living.get(player);
      // It can also vanish without being killed.
      if (monster && this.place.monsters.has(monster)) continue;
      this.living.delete(player);
      if ((this.returns.get(player) ?? 0) > now) continue;
      if (!this.crown(player, nemesis)) this.returns.set(player, now + RETRY_TICKS);
    }
  }

  /** Gives the crown to the monster that lives in its place, or brings one. */
  private crown(owner: Player, nemesis: Nemesis) {
    const { map, monsters, nextId, appear } = this.place;
    const { name, kind, level, x, y, kills } = nemesis;
    let monster = [...monsters].find(
      ({ home, crown }) =>
        !crown && home.kind === kind && home.level === level && home.x === x && home.y === y,
    );
    // Its HP must not change in the middle of a fight with someone else.
    if (monster && monster.state !== 'idle') return false;
    const isGuest = !monster;
    if (!monster) {
      const free = freePlace(map, nemesis);
      if (!free) return false;
      monster = createMonster(nextId(), { kind, level, ...free });
      appear(monster);
    }
    monster.crown = { owner, name, kills, isGuest };
    scaleHp(monster, nemesisHp(kills, monster.species.rank));
    this.living.set(owner, monster);
    return true;
  }

  /** Makes the nemesis of a player who leaves an ordinary monster again. */
  leave(player: Player) {
    const monster = this.living.get(player);
    this.living.delete(player);
    this.returns.delete(player);
    if (!monster?.crown) return;
    if (monster.crown.isGuest) this.place.monsters.delete(monster);
    else scaleHp(monster, 1 / nemesisHp(monster.crown.kills, monster.species.rank));
    monster.crown = null;
  }

  /**
   * Call it when a monster dies. Returns the player who takes revenge with that, if any. A nemesis
   * that others have killed comes back like every monster.
   */
  bury({ crown, attackers }: Monster, now: number): Player | null {
    if (!crown) return null;
    const { owner } = crown;
    this.living.delete(owner);
    if (!attackers.has(owner)) {
      this.returns.set(owner, now + RESPAWN_TICKS);
      return null;
    }
    takeRevenge(owner.progress);
    owner.mustSave = true;
    return owner;
  }

  /** The crowned monsters that this player can see. */
  near({ x, y }: Vector, reach: Vector) {
    return [...this.living.values()].filter(
      (monster) => Math.abs(monster.x - x) <= reach.x && Math.abs(monster.y - y) <= reach.y,
    );
  }
}

function scaleHp(monster: Monster, factor: number) {
  monster.maxHp = Math.round(monster.maxHp * factor);
  monster.hp = monster.health * monster.maxHp;
}

/** The closest free place, because another version of the game may have changed the map. */
function freePlace(map: TileMap, { x, y }: Vector): Vector | null {
  for (let away = 0; away <= SEARCH_RADIUS; away++)
    for (let dy = -away; dy <= away; dy++)
      for (let dx = -away; dx <= away; dx++) {
        const isOnRing = Math.max(Math.abs(dx), Math.abs(dy)) === away;
        if (isOnRing && !isBlocked(map, x + dx, y + dy)) return { x: x + dx, y: y + dy };
      }
  return null;
}
