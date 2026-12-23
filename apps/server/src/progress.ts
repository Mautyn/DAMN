import { gainXp, type ClassId, type Progress } from '@damn/shared';
import type { Db } from './db/migrate.js';

const MAX_ID = 2 ** 31 - 1;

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
      const { deaths, bosses, lastPlace, quests } = next;
      try {
        await db.query(
          `UPDATE characters SET level = $2, xp = $3, points = $4, luck = $5,
             health_potions = $6, mana_potions = $7, deaths = $8, bosses = $9::integer[],
             last_place = $10, quests = $11::jsonb WHERE id = $1`,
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
           deaths, bosses, last_place AS "lastPlace", quests
         FROM characters WHERE id = $1 AND account_id = $2`,
        [character, accountId],
      );
      const [row] = rows as ({ name: string; class: ClassId } & Progress)[];
      if (!row) return null;
      const { name, class: classId, ...progress } = row;
      // Levels may have become cheaper since the XP was saved.
      gainXp(progress, 0);
      return { name, class: classId, progress };
    },
  };
}

export type ProgressStore = ReturnType<typeof createProgressStore>;
