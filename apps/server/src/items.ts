import {
  equipmentOf,
  fits,
  isEquipped,
  ITEM_KINDS,
  ITEMS,
  POSITIONS,
  powerOf,
  weaponOf,
  type ClassId,
  type Item,
} from '@damn/shared';
import type { Db } from './db/migrate.js';
import { reachableDrop } from './loot.js';
import type { Instance, Player } from './world.js';

/** One copy of an item that a character carries. */
export interface CarriedItem {
  id: string;
  /** Unknown to this version when null, for example after a rollback. It only takes its place. */
  item: Item | null;
}
/** By position, see `ITEM_KINDS`. */
export type Carried = readonly (CarriedItem | null)[];
export const NOTHING: Carried = Array.from({ length: POSITIONS }, () => null);

interface Owner {
  accountId: number;
  character: number;
}

const placeOf = (position: number) =>
  isEquipped(position)
    ? { place: 'equipped', slot: position }
    : { place: 'backpack', slot: position - ITEM_KINDS.length };

/**
 * The items of characters. The database is the only truth: every change starts by reading what is
 * there and is a single statement, and returns what is there afterwards. Changes of one account
 * wait for each other, so requests sent at the same time cannot use one item twice.
 */
export function createItemStore(db: Db) {
  const last = new Map<number, Promise<unknown>>();

  function inOrder<T>({ accountId }: Owner, task: () => Promise<T>): Promise<T> {
    const result = (last.get(accountId) ?? Promise.resolve()).then(task);
    const settled = result
      .catch(() => {})
      .then(() => {
        if (last.get(accountId) === settled) last.delete(accountId);
      });
    last.set(accountId, settled);
    return result;
  }

  async function read({ accountId, character }: Owner): Promise<Carried> {
    const { rows } = await db.query(
      `SELECT id, definition, place, slot FROM items
       WHERE account_id = $1 AND character_id = $2`,
      [accountId, character],
    );
    const carried = [...NOTHING];
    for (const row of rows as { id: string; definition: string; place: string; slot: number }[]) {
      const position = row.slot + (row.place === 'equipped' ? 0 : ITEM_KINDS.length);
      carried[position] = { id: row.id, item: ITEMS.get(row.definition) ?? null };
    }
    return carried;
  }

  return {
    load: (owner: Owner) => inOrder(owner, () => read(owner)),

    /** Puts an item in the backpack, unless it is full. Doing it again changes nothing. */
    add: (owner: Owner, id: string, item: Item) =>
      inOrder(owner, async () => {
        const carried = await read(owner);
        const free = carried.findIndex((taken, position) => !taken && !isEquipped(position));
        if (free < 0) return carried;
        const { place, slot } = placeOf(free);
        await db.query(
          `INSERT INTO items (id, definition, account_id, character_id, place, slot)
           VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (id) DO NOTHING`,
          [id, item.id, owner.accountId, owner.character, place, slot],
        );
        return read(owner);
      }),

    /** Moves an item, and whatever is in its new position back to the old one. */
    move: (owner: Owner, classId: ClassId, from: number, to: number) =>
      inOrder(owner, async () => {
        const carried = await read(owner);
        const moved = carried[from];
        const swapped = carried[to];
        if (!moved?.item || from === to || !fits(moved.item, to, classId)) return carried;
        if (swapped && !(swapped.item && fits(swapped.item, from, classId))) return carried;
        const [before, after] = [placeOf(from), placeOf(to)];
        await db.query(
          `UPDATE items SET
             place = CASE WHEN id = $3 THEN $5 ELSE $7 END,
             slot = CASE WHEN id = $3 THEN $6::smallint ELSE $8::smallint END
           WHERE account_id = $1 AND character_id = $2 AND id IN ($3, $4)`,
          [
            owner.accountId,
            owner.character,
            moved.id,
            swapped?.id ?? moved.id,
            after.place,
            after.slot,
            before.place,
            before.slot,
          ],
        );
        return read(owner);
      }),

    /** Deletes an item and returns it with what is left. */
    remove: (owner: Owner, position: number) =>
      inOrder(owner, async () => {
        const carried = await read(owner);
        const removed = carried[position];
        if (!removed?.item) return { carried, removed: null };
        await db.query(
          'DELETE FROM items WHERE account_id = $1 AND character_id = $2 AND id = $3',
          [owner.accountId, owner.character, removed.id],
        );
        return { carried: await read(owner), removed: { id: removed.id, item: removed.item } };
      }),

    /** Resolves once every change so far is in the database. */
    async idle() {
      await Promise.all(last.values());
    },
  };
}

export type ItemStore = ReturnType<typeof createItemStore>;

/** Gives a player these items. The list is always replaced, which tells the game to send it. */
export function carry(player: Player, items: Carried) {
  player.items = items;
  player.equipment = equipmentOf(items.map((carried) => carried?.item));
  player.weapon = weaponOf(player.class, player.equipment);
  player.item.tier = powerOf(player.equipment.classItem);
}

/** A character in the game, whose items change one request at a time. */
interface Bearer extends Owner {
  player: Player;
  instance: Instance;
  /** Whether a change is on its way to the database. */
  changesItems?: boolean;
}

/** What players do with their items. */
export function createInventory(store: ItemStore) {
  /** Clients wait for the answer, so another request in the meantime is ignored. */
  function change(bearer: Bearer, task: () => Promise<Carried>) {
    if (bearer.changesItems) return;
    bearer.changesItems = true;
    const { player } = bearer;
    void task()
      .catch((error: unknown) => {
        console.error(`Cannot change the items of character ${bearer.character}`, error);
        return player.items;
      })
      .then((items) => {
        bearer.changesItems = false;
        // A copy, so that a request that changed nothing gets an answer too.
        carry(player, [...items]);
        // Whatever is in the backpack is no longer on the ground.
        const carried = new Set(items.map((item) => item?.id));
        if (player.drops.some(({ itemId }) => carried.has(itemId)))
          player.drops = player.drops.filter(({ itemId }) => !carried.has(itemId));
      });
  }

  return {
    pickUp: (bearer: Bearer, id: number) =>
      change(bearer, async () => {
        const drop = reachableDrop(bearer.player, id);
        return drop ? store.add(bearer, drop.itemId, drop.item) : bearer.player.items;
      }),

    move: (bearer: Bearer, from: number, to: number) =>
      change(bearer, () => store.move(bearer, bearer.player.class, from, to)),

    /** The item leaves the database before it lies on the ground, so there are never two. */
    drop: (bearer: Bearer, position: number) =>
      change(bearer, async () => {
        const { carried, removed } = await store.remove(bearer, position);
        if (removed) {
          const { player, instance } = bearer;
          // Next to the player, who would cover it.
          instance.drop(player, { x: player.x + 0.8, y: player.y }, removed.item, removed.id);
        }
        return carried;
      }),
  };
}
