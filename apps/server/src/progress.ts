import {
  carriableOf,
  DYES,
  gainXp,
  type ClassId,
  type Dye,
  type HeldItem,
  type Progress,
} from '@damn/shared';
import type { Db } from './db/migrate.js';
import type { Player } from './world.js';

const MAX_ID = 2 ** 31 - 1;

/** A reward in the database, with the definitions of its items. */
type StoredReward = { id: string; item: string }[];

const storeReward = (reward: readonly HeldItem[]): StoredReward =>
  reward.map(({ id, item }) => ({ id, item: item.id }));

/** Leaves out what this version does not know, for example after a rollback. */
const restoreReward = (reward: StoredReward): HeldItem[] =>
  reward.flatMap(({ id, item: definition }) => {
    const item = carriableOf(definition);
    return item ? [{ id, item }] : [];
  });

/** What a player has from the other characters of the account. */
type Shared = Pick<Player, 'otherCoins' | 'otherUnlocks'>;

/**
 * Loads and saves the progress of characters. Saves of one character never overtake each other,
 * and one that fails is kept in memory until a later one succeeds.
 */
export function createProgressStore(db: Db) {
  /** The newest progress of each character that the database does not have yet. */
  const unsaved = new Map<number, Progress>();
  const running = new Map<number, Promise<void>>();

  async function write(character: number) {
    for (let next; (next = unsaved.get(character));) {
      const { level, xp, points, luck, healthPotions, manaPotions } = next;
      const { deaths, bosses, lastPlace, quests, coins, nemesis, unlocks, dye, reward } = next;
      try {
        await db.query(
          `UPDATE characters SET level = $2, xp = $3, points = $4, luck = $5,
             health_potions = $6, mana_potions = $7, deaths = $8, bosses = $9::integer[],
             last_place = $10, quests = $11::jsonb, coins = $12, nemesis = $13::jsonb,
             unlocks = $14::text[], dye = $15, reward = $16::jsonb WHERE id = $1`,
          [
            character,
            level,
            xp,
            points,
            luck,
            healthPotions,
            manaPotions,
            deaths,
            bosses,
            lastPlace,
            JSON.stringify(quests),
            coins,
            nemesis && JSON.stringify(nemesis),
            unlocks,
            dye,
            JSON.stringify(storeReward(reward)),
          ],
        );
      } catch (error) {
        console.error(`Cannot save character ${character}, will try again`, error);
        return;
      }
      // Something newer may have arrived in the meantime.
      if (unsaved.get(character) === next) unsaved.delete(character);
    }
  }

  function flush(character: number) {
    let promise = running.get(character);
    if (!promise) {
      promise = write(character).finally(() => running.delete(character));
      running.set(character, promise);
    }
    return promise;
  }

  return {
    /** Saves the progress as it is now. Never fails, see `retry`. */
    save(character: number, progress: Progress): Promise<void> {
      unsaved.set(character, { ...progress });
      return flush(character);
    },

    /** Tries again to save whatever could not be saved. */
    async retry() {
      await Promise.all([...unsaved.keys()].map(flush));
    },

    /** Returns null when the account has no such character. */
    async load(
      accountId: number,
      character: number,
    ): Promise<{ name: string; class: ClassId; progress: Progress } | null> {
      if (character < 1 || character > MAX_ID) return null;
      await flush(character);
      // Playing on from the older state in the database would lose the newer one.
      if (unsaved.has(character)) throw new Error('The last progress is not saved yet');
      const { rows } = await db.query(
        `SELECT name, class, level, xp, points, luck,
           health_potions AS "healthPotions", mana_potions AS "manaPotions",
           deaths, bosses, last_place AS "lastPlace", quests, coins, nemesis, unlocks, dye, newcomer,
           reward
         FROM characters WHERE id = $1 AND account_id = $2`,
        [character, accountId],
      );
      const [row] = rows as ({ name: string; class: ClassId; reward: StoredReward } & Omit<
        Progress,
        'reward'
      >)[];
      if (!row) return null;
      const { name, class: classId, reward, ...rest } = row;
      const progress: Progress = { ...rest, reward: restoreReward(reward) };
      // Levels may have become cheaper since the XP was saved.
      gainXp(progress, 0);
      // One that this version does not know, for example after a rollback.
      if (!DYES.includes(progress.dye as Dye)) progress.dye = null;
      return { name, class: classId, progress };
    },

    /**
     * The coins and purchases of an account without those of this character, which are in its
     * progress.
     */
    async loadShared(accountId: number, character: number): Promise<Shared> {
      const others = 'FROM characters WHERE account_id = $1 AND id <> $2';
      const { rows } = await db.query(
        `SELECT (coins + (SELECT coalesce(sum(coins), 0) ${others}))::integer AS "otherCoins",
           unlocks || ARRAY(SELECT unnest(unlocks) ${others}) AS "otherUnlocks"
         FROM accounts WHERE id = $1`,
        [accountId, character],
      );
      return (rows as Shared[])[0] ?? { otherCoins: 0, otherUnlocks: [] };
    },
  };
}

export type ProgressStore = ReturnType<typeof createProgressStore>;
