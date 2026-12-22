import { createHash, randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { isIPv6 } from 'node:net';
import { checkNewAccount, isEmail } from '@damn/shared';
import type { Db } from './db/migrate.js';
import { Limiter } from './limiter.js';
import { hashPassword, verifyPassword } from './password.js';

// Browsers accept a __Host- cookie only when it is Secure and belongs to exactly this host.
const COOKIE = '__Host-session';
const COOKIE_ATTRIBUTES = 'Path=/; HttpOnly; Secure; SameSite=Strict';
const SESSION_DAYS = 30;
const MAX_BODY_BYTES = 4096;
const MINUTE = 60_000;

/** An error whose message is shown to the player. */
class Refusal extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const tooMany = () => new Refusal(429, 'Too many attempts. Try again later.');
const hashToken = (token: string) => createHash('sha256').update(token).digest();

/**
 * Registration, login and sessions. A session is identified outside of this module by the hash of
 * its token in hex. `onLogout` learns which one has ended.
 */
export function createAccounts(db: Db, onLogout: (session: string) => void) {
  const attempts = new Limiter(30, 15 * MINUTE);
  const attemptsPerAccount = new Limiter(100, 60 * MINUTE);
  const registrations = new Limiter(10, 60 * MINUTE);
  /** Compared with when an account does not exist, so that the response takes just as long. */
  let decoy: Promise<string> | undefined;

  async function register(req: IncomingMessage) {
    const ip = clientAddress(req);
    if (!attempts.take(ip)) throw tooMany();
    const account = await readCredentials(req);
    const problem = checkNewAccount(account);
    if (problem) throw new Refusal(400, problem);
    const { email, nickname, password } = account;

    const refuseTaken = async () => {
      const { rows } = await db.query(
        `SELECT lower(email) = lower($1) AS email FROM accounts
         WHERE lower(email) = lower($1) OR lower(nickname) = lower($2)`,
        [email, nickname],
      );
      if (rows.length === 0) return;
      const emailTaken = (rows as { email: boolean }[]).some((row) => row.email);
      throw new Refusal(409, `This ${emailTaken ? 'email address' : 'nickname'} is already taken.`);
    };
    await refuseTaken();
    if (!registrations.take(ip)) throw tooMany();

    const { rows } = await db.query(
      `INSERT INTO accounts (email, nickname, password_hash) VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING RETURNING id`,
      [email, nickname, await hashPassword(password)],
    );
    const [created] = rows as { id: number }[];
    if (!created) {
      // Someone else took the name while the password was being hashed.
      await refuseTaken();
      throw new Refusal(409, 'Could not create the account. Try again.');
    }
    return startSession(created.id);
  }

  async function login(req: IncomingMessage) {
    if (!attempts.take(clientAddress(req))) throw tooMany();
    const { email, password } = await readCredentials(req);
    if (!attemptsPerAccount.take(email.toLowerCase())) throw tooMany();

    const { rows } = isEmail(email)
      ? await db.query('SELECT id, password_hash FROM accounts WHERE lower(email) = lower($1)', [
          email,
        ])
      : { rows: [] };
    const [account] = rows as { id: number; password_hash: string }[];
    decoy ??= hashPassword(randomBytes(16).toString('hex'));
    // hash-wasm rejects an empty password instead of comparing it.
    const correct = await verifyPassword(password || ' ', account?.password_hash ?? (await decoy));
    if (!account || !correct) throw new Refusal(401, 'Wrong email or password.');
    return startSession(account.id);
  }

  async function startSession(accountId: number) {
    const token = randomBytes(32).toString('base64url');
    await db.query('DELETE FROM sessions WHERE expires_at < now()', []);
    await db.query(
      `INSERT INTO sessions (token_hash, account_id, expires_at)
       VALUES ($1, $2, now() + make_interval(days => $3))`,
      [hashToken(token), accountId, SESSION_DAYS],
    );
    return `${COOKIE}=${token}; Max-Age=${SESSION_DAYS * 24 * 60 * 60}; ${COOKIE_ATTRIBUTES}`;
  }

  async function logout(req: IncomingMessage) {
    const token = readToken(req);
    if (token) {
      const hash = hashToken(token);
      await db.query('DELETE FROM sessions WHERE token_hash = $1', [hash]);
      onLogout(hash.toString('hex'));
    }
    return `${COOKIE}=; Max-Age=0; ${COOKIE_ATTRIBUTES}`;
  }

  /** Each returns the cookie to set. */
  const routes = new Map([
    ['/api/register', register],
    ['/api/login', login],
    ['/api/logout', logout],
  ]);

  return {
    /** Returns the valid session of a request, or null. */
    async authenticate(req: IncomingMessage): Promise<string | null> {
      const token = readToken(req);
      if (!token) return null;
      const hash = hashToken(token);
      const { rows } = await db.query(
        'SELECT 1 FROM sessions WHERE token_hash = $1 AND expires_at > now()',
        [hash],
      );
      return rows.length ? hash.toString('hex') : null;
    },

    async handle(path: string, req: IncomingMessage, res: ServerResponse): Promise<void> {
      const reply = (status: number, error: string) =>
        res
          .writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
          .end(JSON.stringify({ error }));
      try {
        const route = routes.get(path);
        if (!route) throw new Refusal(404, 'Not found');
        if (req.method !== 'POST') throw new Refusal(405, 'Use POST');
        const cookie = await route(req);
        res.writeHead(204, { 'set-cookie': cookie, 'cache-control': 'no-store' }).end();
      } catch (error) {
        if (error instanceof Refusal) return void reply(error.status, error.message);
        if (req.destroyed && !req.complete) return;
        console.error(`${path} failed`, error);
        reply(500, 'Something went wrong. Try again later.');
      }
    },
  };
}

function readToken(req: IncomingMessage): string | undefined {
  const prefix = `${COOKIE}=`;
  const cookies = (req.headers.cookie ?? '').split('; ');
  return cookies.find((cookie) => cookie.startsWith(prefix))?.slice(prefix.length);
}

async function readCredentials(req: IncomingMessage) {
  // Another site cannot send this type without asking first, which we never allow.
  if (req.headers['content-type'] !== 'application/json') throw new Refusal(415, 'Send JSON');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new Refusal(413, 'Too much data');
    chunks.push(chunk);
  }
  let body: Record<string, unknown> | null;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString()) as typeof body;
  } catch {
    throw new Refusal(400, 'Invalid JSON');
  }
  const text = (name: string) => {
    const value = body?.[name];
    return typeof value === 'string' ? value : '';
  };
  return {
    email: text('email').trim(),
    nickname: text('nickname').trim(),
    password: text('password'),
  };
}

/** The address that limits are counted for. */
export function clientAddress(req: Pick<IncomingMessage, 'headers' | 'socket'>): string {
  // In production only Caddy can reach the server, and the last address is the one it saw.
  const forwarded = String(req.headers['x-forwarded-for'] ?? '');
  const ip = forwarded.split(',').at(-1)?.trim() || (req.socket.remoteAddress ?? '');
  if (!isIPv6(ip) || ip.includes('.')) return ip;
  // One household gets a whole IPv6 /64, so its addresses count together.
  const [head = '', tail] = ip.split('::');
  const groups = head ? head.split(':') : [];
  const last = tail ? tail.split(':') : [];
  if (tail !== undefined)
    groups.push(...Array<string>(8 - groups.length - last.length).fill('0'), ...last);
  return groups.slice(0, 4).join(':');
}
