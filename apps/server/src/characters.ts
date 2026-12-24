import type { IncomingMessage } from 'node:http';
import {
  CHARACTER_SLOTS,
  checkCharacterName,
  isClassId,
  startingItems,
  type Character,
} from '@damn/shared';
import type { Session } from './accounts.js';
import type { Db } from './db/migrate.js';
import { apiHandler, readJson, Refusal } from './http.js';
import { Limiter } from './limiter.js';

const MAX_ID = 2 ** 31 - 1;

/**
 * The character slots of an account. The database allows one character per slot and only three
 * slots. `onDelete` learns which character is gone.
 */
export function createCharacters(
  db: Db,
  authenticate: (req: IncomingMessage) => Promise<Session | null>,
  onDelete: (character: number) => void,
) {
  /** Stops an account from filling the database by creating and deleting over and over. */
  const creations = new Limiter(30, 60 * 60_000);

  async function account(req: IncomingMessage) {
    const session = await authenticate(req);
    if (!session) throw new Refusal(401, 'Log in first.');
    return session.accountId;
  }

  async function list(req: IncomingMessage) {
    const { rows } = await db.query(
      `SELECT id, slot, class, name, level, xp, points, luck, deaths, bosses, newcomer,
         last_place AS "lastPlace",
         (SELECT coalesce(json_agg(json_build_object('position', i.slot, 'item', definition)
                                   ORDER BY i.slot), '[]')
          FROM items i
          WHERE i.account_id = c.account_id AND character_id = c.id AND place = 'equipped'
         ) AS equipped
       FROM characters c WHERE account_id = $1 ORDER BY slot`,
      [await account(req)],
    );
    return { status: 200, body: { characters: rows as Character[] } };
  }

  async function create(req: IncomingMessage) {
    const accountId = await account(req);
    const { slot, class: classId, name } = await readJson(req);
    if (typeof slot !== 'number' || !Number.isInteger(slot) || slot < 1 || slot > CHARACTER_SLOTS)
      throw new Refusal(400, `There are ${CHARACTER_SLOTS} character slots.`);
    if (!isClassId(classId)) throw new Refusal(400, 'Choose a class.');
    const trimmed = typeof name === 'string' ? name.trim() : '';
    const problem = checkCharacterName(trimmed);
    if (problem) throw new Refusal(400, problem);
    if (!creations.take(String(accountId)))
      throw new Refusal(429, 'Too many new characters. Try again later.');

    const { rows } = await db.query(
      `WITH created AS (
         INSERT INTO characters (account_id, slot, class, name, newcomer)
         SELECT id, $2, $3, $4, newcomer FROM accounts WHERE id = $1
         ON CONFLICT DO NOTHING RETURNING id, account_id
       ), started AS (
         UPDATE accounts SET newcomer = false WHERE id IN (SELECT account_id FROM created)
       ), equipped AS (
         INSERT INTO items (definition, account_id, character_id, place, slot)
         SELECT definition, account_id, id, 'equipped', position - 1
         FROM created, unnest($5::text[]) WITH ORDINALITY AS starting (definition, position)
       )
       SELECT id FROM created`,
      [accountId, slot, classId, trimmed, startingItems(classId).map(({ id }) => id)],
    );
    const [created] = rows as { id: number }[];
    if (!created) throw new Refusal(409, 'This slot is already taken.');
    return { status: 201, body: { id: created.id } };
  }

  async function remove(req: IncomingMessage) {
    const accountId = await account(req);
    const { id, name } = await readJson(req);
    const { rows } = isId(id)
      ? await db.query('SELECT name FROM characters WHERE id = $1 AND account_id = $2', [
          id,
          accountId,
        ])
      : { rows: [] };
    const [character] = rows as { name: string }[];
    if (!character) throw new Refusal(404, 'There is no such character.');
    // Deletion cannot be undone, so it has to be confirmed.
    if (name !== character.name) throw new Refusal(400, 'The name does not match.');
    // Its coins and what it has bought belong to the account and stay there.
    await db.query(
      `WITH deleted AS (
         DELETE FROM characters WHERE id = $1 AND account_id = $2 RETURNING coins, unlocks
       )
       UPDATE accounts SET coins = accounts.coins + deleted.coins,
         unlocks = accounts.unlocks || deleted.unlocks
       FROM deleted WHERE id = $2`,
      [id, accountId],
    );
    onDelete(id as number);
    return { status: 204 };
  }

  return {
    handle: apiHandler({
      'GET /api/characters': list,
      'POST /api/characters': create,
      'POST /api/characters/delete': remove,
    }),
  };
}

const isId = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= MAX_ID;
