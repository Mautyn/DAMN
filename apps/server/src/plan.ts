import type { IncomingMessage } from 'node:http';
import {
  checkProposal,
  PLAN_STATUSES,
  REACTIONS,
  type Plan,
  type PlanCard,
  type PlanStatus,
  type Reaction,
} from '@damn/shared';
import type { Session } from './accounts.js';
import type { Db } from './db/migrate.js';
import { apiHandler, readJson, Refusal } from './http.js';
import { Limiter } from './limiter.js';
import { PLAN_TASKS } from './planTasks.js';

const HOUR = 60 * 60_000;
/** Older ones are not listed. */
const LISTED_PROPOSALS = 500;

interface ProposalRow {
  id: number;
  account_id: number;
  status: PlanStatus;
  title: string;
  description: string;
  nickname: string;
}

/** The ID of a proposal's card is "p" and its number, which no task in planTasks.ts has. */
const proposalNumber = (card: unknown) => {
  const digits = typeof card === 'string' ? /^p(\d{1,9})$/.exec(card)?.[1] : undefined;
  return digits === undefined ? null : Number(digits);
};
const noCard = () => new Refusal(404, 'This card is gone. Refresh the page.');

/**
 * The board at /plan. The team's tasks come from planTasks.ts, and what players suggest from the
 * database. Anyone can read it, players suggest and react, and admins move the proposals.
 */
export function createPlan(
  db: Db,
  authenticate: (req: IncomingMessage) => Promise<Session | null>,
) {
  const proposals = new Limiter(10, HOUR);
  const reactions = new Limiter(300, HOUR);

  async function read(req: IncomingMessage) {
    const session = await authenticate(req);
    const accountId = session?.accountId ?? null;
    const listed = await db.query(
      `SELECT p.id, p.account_id, p.status, p.title, p.description, a.nickname
       FROM proposals p JOIN accounts a ON a.id = p.account_id ORDER BY p.id DESC LIMIT $1`,
      [LISTED_PROPOSALS],
    );
    const counted = await db.query(
      `SELECT card, reaction, count(*)::int AS count,
         coalesce(bool_or(account_id = $1::int), false) AS own
       FROM plan_reactions GROUP BY card, reaction`,
      [accountId],
    );

    const cards = new Map<string, PlanCard>();
    const add = (card: Omit<PlanCard, 'reactions' | 'reaction'>) =>
      cards.set(card.id, { ...card, reactions: { like: 0, dislike: 0, love: 0 }, reaction: null });
    for (const task of PLAN_TASKS) add({ ...task, isProposal: false, isOwn: false });
    for (const row of listed.rows as ProposalRow[])
      add({
        id: `p${row.id}`,
        status: row.status,
        title: row.title,
        text: row.description,
        by: row.nickname,
        isProposal: true,
        isOwn: row.account_id === accountId,
      });
    for (const { card: id, reaction, count, own } of counted.rows as {
      card: string;
      reaction: Reaction;
      count: number;
      own: boolean;
    }[]) {
      const card = cards.get(id);
      if (!card) continue;
      card.reactions[reaction] = count;
      if (own) card.reaction = reaction;
    }

    const body: Plan = { role: session?.role ?? 'guest', cards: [...cards.values()] };
    return { status: 200, body };
  }

  async function logIn(req: IncomingMessage) {
    const session = await authenticate(req);
    if (!session) throw new Refusal(401, 'Log in first.');
    return session;
  }

  async function propose(req: IncomingMessage) {
    const { accountId } = await logIn(req);
    const body = await readJson(req);
    // PostgreSQL cannot store the character with the code 0.
    const text = (value: unknown) =>
      typeof value === 'string' ? value.replaceAll('\0', '').trim() : '';
    const title = text(body.title).replace(/\s+/g, ' ');
    const description = text(body.text);
    const problem = checkProposal(title, description);
    if (problem) throw new Refusal(400, problem);
    if (!proposals.take(String(accountId)))
      throw new Refusal(429, 'Too many proposals. Try again later.');
    const { rows } = await db.query(
      'INSERT INTO proposals (account_id, title, description) VALUES ($1, $2, $3) RETURNING id',
      [accountId, title, description],
    );
    return { status: 201, body: { id: `p${(rows as [{ id: number }])[0].id}` } };
  }

  /** Sets the only reaction of an account to a card, or takes it back with null. */
  async function react(req: IncomingMessage) {
    const { accountId } = await logIn(req);
    const { card, reaction } = await readJson(req);
    if (reaction !== null && !REACTIONS.includes(reaction as Reaction))
      throw new Refusal(400, 'Unknown reaction');
    if (!reactions.take(String(accountId)))
      throw new Refusal(429, 'Too many reactions. Try again later.');
    if (reaction === null) {
      await db.query('DELETE FROM plan_reactions WHERE account_id = $1 AND card = $2', [
        accountId,
        String(card),
      ]);
      return { status: 204 };
    }
    if (!PLAN_TASKS.some(({ id }) => id === card)) {
      const { rows } = await db.query('SELECT 1 FROM proposals WHERE id = $1', [
        proposalNumber(card),
      ]);
      if (rows.length === 0) throw noCard();
    }
    await db.query(
      `INSERT INTO plan_reactions (account_id, card, reaction) VALUES ($1, $2, $3)
       ON CONFLICT (account_id, card) DO UPDATE SET reaction = excluded.reaction`,
      [accountId, card, reaction],
    );
    return { status: 204 };
  }

  async function move(req: IncomingMessage) {
    const { role } = await logIn(req);
    if (role !== 'admin') throw new Refusal(403, 'Only an admin can move cards.');
    const { card, status } = await readJson(req);
    if (!PLAN_STATUSES.includes(status as PlanStatus)) throw new Refusal(400, 'Unknown column');
    const { rows } = await db.query('UPDATE proposals SET status = $2 WHERE id = $1 RETURNING id', [
      proposalNumber(card),
      status,
    ]);
    if (rows.length === 0) throw noCard();
    return { status: 204 };
  }

  /** Authors can take a proposal back until it is accepted, and admins can delete any. */
  async function remove(req: IncomingMessage) {
    const { accountId, role } = await logIn(req);
    const { card } = await readJson(req);
    const { rows } = await db.query(
      `DELETE FROM proposals
       WHERE id = $1 AND ($2 OR (account_id = $3 AND status = 'proposed')) RETURNING id`,
      [proposalNumber(card), role === 'admin', accountId],
    );
    if (rows.length === 0) throw noCard();
    await db.query('DELETE FROM plan_reactions WHERE card = $1', [card]);
    return { status: 204 };
  }

  return {
    handle: apiHandler({
      'GET /api/plan': read,
      'POST /api/plan': propose,
      'POST /api/plan/react': react,
      'POST /api/plan/move': move,
      'POST /api/plan/delete': remove,
    }),
  };
}
