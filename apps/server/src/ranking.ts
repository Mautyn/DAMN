import type { IncomingMessage } from 'node:http';
import { RANKING_SIZE, type RankingEntry } from '@damn/shared';
import type { Session } from './accounts.js';
import type { Db } from './db/migrate.js';
import { apiHandler, Refusal } from './http.js';

/**
 * The ranking board, read from the database. It is as old as the last save of those playing, so at
 * most half a minute behind.
 */
export function createRanking(
  db: Db,
  authenticate: (req: IncomingMessage) => Promise<Session | null>,
) {
  async function read(req: IncomingMessage) {
    const session = await authenticate(req);
    if (!session) throw new Refusal(401, 'Log in first.');
    // Equal points go to the older character.
    const { rows } = await db.query(
      `WITH ranked AS (
         SELECT id, account_id, name, class, level, points,
           row_number() OVER (ORDER BY points DESC, id)::int AS rank
         FROM characters
       )
       SELECT rank, id, name, class, level, points, account_id = $1 AS own
       FROM ranked WHERE rank <= $2 OR account_id = $1 ORDER BY rank`,
      [session.accountId, RANKING_SIZE],
    );
    const entries = rows as (RankingEntry & { own: boolean })[];
    const strip = ({ rank, id, name, class: classId, level, points }: RankingEntry) => ({
      rank,
      id,
      name,
      class: classId,
      level,
      points,
    });
    return {
      status: 200,
      body: {
        top: entries.filter(({ rank, points }) => rank <= RANKING_SIZE && points > 0).map(strip),
        own: entries.filter(({ own }) => own).map(strip),
      },
    };
  }

  return { handle: apiHandler({ 'GET /api/ranking': read }) };
}
