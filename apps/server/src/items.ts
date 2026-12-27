import {
  ALL_POSITIONS,
  canDrink,
  carriableOf,
  chestPages,
  ELIXIR_STATS,
  equipmentOf,
  fits,
  isEquipped,
  isStored,
  ITEM_KINDS,
  Location,
  POSITIONS,
  powerOf,
  STORAGE_PAGE_SLOTS,
  weaponOf,
  type Carriable,
  type ClassId,
  type Elixirs,
  type HeldItem,
  type Stats,
} from '@damn/shared';
import { heal } from './combat.js';
import type { Db } from './db/migrate.js';
import { reachableDrop } from './loot.js';
import { unlocksOf } from './shop.js';
import type { Instance, Player } from './world.js';

/** One copy of an item or an elixir. */
export interface CarriedItem {
  id: string;
  /** Unknown to this version when null, for example after a rollback. It only takes its place. */
  item: Carriable | null;
}
/** By position: what a character carries and then the chest of its account, see `ITEM_KINDS`. */
export type Carried = readonly (CarriedItem | null)[];
export const NOTHING: Carried = Array.from({ length: ALL_POSITIONS }, () => null);

interface Owner {
  accountId: number;
  character: number;
}

/** Where the database keeps each position, and the first position of each of its places. */
const FIRST = { equipped: 0, backpack: ITEM_KINDS.length, storage: POSITIONS };
function placeOf(position: number, { character }: Owner) {
  const place = isStored(position) ? 'storage' : isEquipped(position) ? 'equipped' : 'backpack';
  return { place, slot: position - FIRST[place], character: isStored(position) ? null : character };
}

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
       WHERE account_id = $1 AND (character_id = $2 OR character_id IS NULL)`,
      [accountId, character],
    );
    const carried = [...NOTHING];
    type Row = { id: string; definition: string; place: keyof typeof FIRST; slot: number };
    for (const row of rows as Row[]) {
      const position = FIRST[row.place] + row.slot;
      carried[position] = { id: row.id, item: carriableOf(row.definition) ?? null };
    }
    return carried;
  }

  async function readElixirs({ character }: Owner): Promise<Elixirs> {
    const { rows } = await db.query('SELECT stat, count FROM elixirs WHERE character_id = $1', [
      character,
    ]);
    return Object.fromEntries(
      (rows as { stat: keyof Stats; count: number }[]).map(({ stat, count }) => [stat, count]),
    );
  }

  return {
    load: (owner: Owner) => inOrder(owner, () => read(owner)),

    /** How many elixirs the character has drunk. */
    loadElixirs: (owner: Owner) => inOrder(owner, () => readElixirs(owner)),

    /**
     * Leaves out of a reward what has already been picked up. The game may have ended before it
     * could note that in the progress, and nobody may get an item twice.
     */
    unclaimed: (owner: Owner, reward: readonly HeldItem[]) =>
      inOrder(owner, async () => {
        if (reward.length === 0) return reward;
        // The history also knows those that are gone by now. The demo does not keep it.
        const { rows } = await db.query(
          `SELECT item_id AS id FROM item_log WHERE item_id = ANY($1::uuid[])
           UNION SELECT id FROM items WHERE id = ANY($1::uuid[])`,
          [reward.map(({ id }) => id)],
        );
        const claimed = new Set((rows as { id: string }[]).map(({ id }) => id));
        return reward.filter(({ id }) => !claimed.has(id));
      }),

    /** Puts an item in the backpack, unless it is full. Doing it again changes nothing. */
    add: (owner: Owner, id: string, item: Carriable) =>
      inOrder(owner, async () => {
        const carried = await read(owner);
        const free = carried.findIndex(
          (taken, position) => !taken && !isEquipped(position) && !isStored(position),
        );
        if (free < 0) return carried;
        const { place, slot } = placeOf(free, owner);
        await db.query(
          `INSERT INTO items (id, definition, account_id, character_id, place, slot)
           VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (id) DO NOTHING`,
          [id, item.id, owner.accountId, owner.character, place, slot],
        );
        return read(owner);
      }),

    /**
     * Puts a new item in a position that the character carries and returns what was there, which
     * leaves the database. One statement does both, so neither item is ever lost or doubled.
     */
    replace: (owner: Owner, classId: ClassId, position: number, id: string, item: Carriable) =>
      inOrder(owner, async () => {
        const carried = await read(owner);
        const replaced = carried[position];
        const isRefused =
          isStored(position) ||
          !fits(item, position, classId) ||
          // It only keeps its place, see `CarriedItem`.
          (replaced && !replaced.item) ||
          // Already picked up.
          carried.some((other) => other?.id === id);
        if (isRefused) return { carried, removed: null };
        const { place, slot } = placeOf(position, owner);
        await db.query(
          `WITH replaced AS (
             DELETE FROM items WHERE account_id = $3 AND character_id = $4 AND id = $7
           )
           INSERT INTO items (id, definition, account_id, character_id, place, slot)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [id, item.id, owner.accountId, owner.character, place, slot, replaced?.id ?? null],
        );
        const removed = replaced?.item ? { id: replaced.id, item: replaced.item } : null;
        return { carried: await read(owner), removed };
      }),

    /** Moves an item, and whatever is in its new position back to the old one. */
    move: (owner: Owner, classId: ClassId, from: number, to: number) =>
      inOrder(owner, async () => {
        const carried = await read(owner);
        const moved = carried[from];
        const swapped = carried[to];
        if (!moved?.item || from === to || !fits(moved.item, to, classId)) return carried;
        if (swapped && !(swapped.item && fits(swapped.item, from, classId))) return carried;
        const [before, after] = [placeOf(from, owner), placeOf(to, owner)];
        await db.query(
          `UPDATE items SET
             place = CASE WHEN id = $3 THEN $5 ELSE $8 END,
             slot = CASE WHEN id = $3 THEN $6::smallint ELSE $9::smallint END,
             character_id = CASE WHEN id = $3 THEN $7::integer ELSE $10::integer END
           WHERE account_id = $1 AND (character_id = $2 OR character_id IS NULL) AND id IN ($3, $4)`,
          [
            owner.accountId,
            owner.character,
            moved.id,
            swapped?.id ?? moved.id,
            after.place,
            after.slot,
            after.character,
            before.place,
            before.slot,
            before.character,
          ],
        );
        return read(owner);
      }),

    /** Deletes an item that the character carries and returns it with what is left. */
    remove: (owner: Owner, position: number) =>
      inOrder(owner, async () => {
        const carried = await read(owner);
        const removed = carried[position];
        if (!removed?.item || isStored(position)) return { carried, removed: null };
        await db.query(
          'DELETE FROM items WHERE account_id = $1 AND character_id = $2 AND id = $3',
          [owner.accountId, owner.character, removed.id],
        );
        return { carried: await read(owner), removed: { id: removed.id, item: removed.item } };
      }),

    /**
     * Turns an elixir in the backpack into a permanent point, unless the character has reached the
     * limit of its class. One statement does both, so an elixir is never lost or counted twice.
     */
    drink: (owner: Owner, classId: ClassId, position: number) =>
      inOrder(owner, async () => {
        const [carried, elixirs] = [await read(owner), await readElixirs(owner)];
        const drunk = carried[position];
        if (drunk?.item?.kind !== 'elixir' || isStored(position)) return { carried, elixirs };
        const { stat } = drunk.item;
        if (!canDrink(classId, elixirs, stat)) return { carried, elixirs };
        await db.query(
          `WITH drunk AS (
             DELETE FROM items WHERE account_id = $1 AND character_id = $2 AND id = $3
             RETURNING character_id
           )
           INSERT INTO elixirs (character_id, stat, count) SELECT character_id, $4, 1 FROM drunk
           ON CONFLICT (character_id, stat) DO UPDATE SET count = elixirs.count + 1`,
          [owner.accountId, owner.character, drunk.id, stat],
        );
        return { carried: await read(owner), elixirs: await readElixirs(owner) };
      }),

    /** Makes these the elixirs that the character has drunk, for an admin. */
    setElixirs: (owner: Owner, elixirs: Elixirs) =>
      inOrder(owner, async () => {
        await db.query(
          `WITH wanted AS (
             SELECT key AS stat, value::smallint AS count FROM json_each_text($2::json)
           ), gone AS (
             DELETE FROM elixirs WHERE character_id = $1 AND stat NOT IN (SELECT stat FROM wanted)
           )
           INSERT INTO elixirs (character_id, stat, count)
           SELECT $1::integer, stat, count FROM wanted
           ON CONFLICT (character_id, stat) DO UPDATE SET count = excluded.count`,
          [owner.character, JSON.stringify(elixirs)],
        );
        return readElixirs(owner);
      }),

    /** Resolves once every change so far is in the database. */
    async idle() {
      await Promise.all(last.values());
    },
  };
}

export type Inventory = ReturnType<typeof createInventory>;
export type ItemStore = ReturnType<typeof createItemStore>;

/** Gives a player these items. The list is always replaced, which tells the game to send it. */
export function carry(player: Player, items: Carried) {
  player.items = items;
  player.equipment = equipmentOf(items.map((carried) => carried?.item));
  player.weapon = weaponOf(player.class, player.equipment);
  player.item.tier = powerOf(player.equipment.classItem);
}

/** A character in the game, whose items change one request at a time. */
export interface Bearer extends Owner {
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
        const { reward } = player.progress;
        if (reward.some(({ id }) => carried.has(id))) {
          player.progress.reward = reward.filter(({ id }) => !carried.has(id));
          player.mustSave = true;
        }
      });
  }

  return {
    pickUp: (bearer: Bearer, id: number) =>
      change(bearer, async () => {
        const drop = reachableDrop(bearer.player, id);
        // Potions are picked up by walking over them.
        if (!drop || drop.item.kind === 'potion') return bearer.player.items;
        return store.add(bearer, drop.itemId, drop.item);
      }),

    /** What was in the position takes the place of the item on the ground, so in the same bag. */
    swap: (bearer: Bearer, id: number, position: number) =>
      change(bearer, async () => {
        const { player, instance } = bearer;
        const drop = reachableDrop(player, id);
        if (!drop || drop.item.kind === 'potion') return player.items;
        const { carried, removed } = await store.replace(
          bearer,
          player.class,
          position,
          drop.itemId,
          drop.item,
        );
        if (removed) {
          // First, so that a full ground has room for the other one.
          player.drops = player.drops.filter(({ itemId }) => itemId !== drop.itemId);
          // The player may have gone through a well in the meantime.
          const at = bearer.instance === instance ? drop : { x: player.x + 0.8, y: player.y };
          bearer.instance.drop(player, at, removed.item, removed.id);
        }
        return carried;
      }),

    /** The chest can only be used in the vault. */
    move: (bearer: Bearer, from: number, to: number) =>
      change(bearer, async () => {
        const away = bearer.instance.location !== Location.vault;
        if (away && (isStored(from) || isStored(to))) return bearer.player.items;
        // Whatever lies on a page that is not theirs any more can still be taken.
        const open = POSITIONS + chestPages(unlocksOf(bearer.player)) * STORAGE_PAGE_SLOTS;
        if (to >= open) return bearer.player.items;
        return store.move(bearer, bearer.player.class, from, to);
      }),

    /** The new stats count from the next tick. */
    drink: (bearer: Bearer, position: number) =>
      change(bearer, async () => {
        const { player } = bearer;
        const before = player.elixirs;
        const { carried, elixirs } = await store.drink(bearer, player.class, position);
        // The same object as long as nothing changed, which tells the game not to send it.
        if (ELIXIR_STATS.some((stat) => elixirs[stat] !== before[stat])) player.elixirs = elixirs;
        return carried;
      }),

    /** Puts a new item in the backpack, unless it is full. */
    give: (bearer: Bearer, item: Carriable) =>
      change(bearer, () => store.add(bearer, crypto.randomUUID(), item)),

    /** Changes how many elixirs the player has drunk, and heals up to the new stats. */
    setElixirs: (bearer: Bearer, elixirs: Elixirs) =>
      change(bearer, async () => {
        const { player } = bearer;
        player.elixirs = await store.setElixirs(bearer, elixirs);
        if (!player.isDead) heal(player);
        return player.items;
      }),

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
