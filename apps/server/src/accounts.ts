import { createHash, randomBytes } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { isIPv6 } from 'node:net';
import {
  checkNewAccount,
  checkPassword,
  isEmail,
  type AccountInfo,
  type Credentials,
  type Role,
} from '@damn/shared';
import type { Db } from './db/migrate.js';
import { apiHandler, readJson, Refusal, type Reply } from './http.js';
import { Limiter } from './limiter.js';
import type { Mailer } from './mailer.js';
import { hashPassword, verifyPassword } from './password.js';

// Browsers accept a __Host- cookie only when it is Secure and belongs to exactly this host.
const COOKIE = '__Host-session';
const COOKIE_ATTRIBUTES = 'Path=/; HttpOnly; Secure; SameSite=Strict';
const CLEARED_COOKIE = `${COOKIE}=; Max-Age=0; ${COOKIE_ATTRIBUTES}`;
const SESSION_DAYS = 30;
const MINUTE = 60_000;

/** The links sent by email. The page reads them from the part of the address after "#". */
const LINKS = {
  confirm: { hours: 72, subject: 'Confirm your email address' },
  reset: { hours: 1, subject: 'Set a new password' },
} as const;
type Purpose = keyof typeof LINKS;

/** A logged-in browser. */
export interface Session {
  id: string;
  accountId: number;
  role: Role;
}

export interface AccountEvents {
  /** A session has ended, by logging out or for safety. */
  onSessionEnd(session: string): void;
  /** A character was deleted together with its account. */
  onCharacterDelete(character: number): void;
}

interface Account extends Credentials {
  id: number;
}

const tooMany = () => new Refusal(429, 'Too many attempts. Try again later.');
const newToken = () => randomBytes(32).toString('base64url');
const hashToken = (token: string) => createHash('sha256').update(token).digest();

/**
 * Registration, login, sessions and what players can change about their account. A session is
 * identified outside of this module by the hash of its token in hex.
 */
export function createAccounts(
  db: Db,
  mailer: Mailer | null,
  { onSessionEnd, onCharacterDelete }: AccountEvents,
) {
  const attempts = new Limiter(30, 15 * MINUTE);
  const attemptsPerAccount = new Limiter(100, 60 * MINUTE);
  const registrations = new Limiter(10, 60 * MINUTE);
  /** Whoever borrows a logged-in browser must not find out the password by trying. */
  const confirmations = new Limiter(10, 15 * MINUTE);
  /** Keeps anyone from filling a mailbox, whoever it belongs to. */
  const mailsPerAddress = new Limiter(5, 60 * MINUTE);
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

    const passwordHash = await hashPassword(password);
    const { rows } = await db.query(
      `INSERT INTO accounts (email, nickname, password_hash) VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING RETURNING id`,
      [email, nickname, passwordHash],
    );
    const [created] = rows as { id: number }[];
    if (!created) {
      // Someone else took the name while the password was being hashed.
      await refuseTaken();
      throw new Refusal(409, 'Could not create the account. Try again.');
    }
    if (mailsPerAddress.take(email.toLowerCase()))
      inBackground(sendLink('confirm', { id: created.id, email, nickname }));
    return startSession(created.id, passwordHash);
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
    return startSession(account.id, account.password_hash);
  }

  /** `passwordHash` is what the player has just proved to know. It may have changed since. */
  async function startSession(accountId: number, passwordHash: string) {
    const token = newToken();
    await db.query('DELETE FROM sessions WHERE expires_at < now()', []);
    const { rows } = await db.query(
      `INSERT INTO sessions (token_hash, account_id, expires_at)
       SELECT $1, id, now() + make_interval(days => $3)
       FROM accounts WHERE id = $2 AND password_hash = $4
       RETURNING account_id`,
      [hashToken(token), accountId, SESSION_DAYS, passwordHash],
    );
    if (rows.length === 0) throw new Refusal(401, 'Wrong email or password.');
    return `${COOKIE}=${token}; Max-Age=${SESSION_DAYS * 24 * 60 * 60}; ${COOKIE_ATTRIBUTES}`;
  }

  async function logout(req: IncomingMessage) {
    const token = readToken(req);
    if (token) {
      const hash = hashToken(token);
      await db.query('DELETE FROM sessions WHERE token_hash = $1', [hash]);
      onSessionEnd(hash.toString('hex'));
    }
    return CLEARED_COOKIE;
  }

  /** For emails, because how long they take or whether they fail must not show in the response. */
  function inBackground(work: Promise<unknown>) {
    work.catch((error: unknown) => console.error('Cannot send an email', error));
  }

  async function sendLink(
    purpose: Purpose,
    { id, email, nickname }: Pick<Account, 'id' | 'email' | 'nickname'>,
  ) {
    if (!mailer) return;
    const { hours, subject } = LINKS[purpose];
    const token = newToken();
    await db.query('DELETE FROM account_tokens WHERE expires_at < now()', []);
    await db.query(
      `INSERT INTO account_tokens (token_hash, account_id, purpose, email, expires_at)
       VALUES ($1, $2, $3, $4, now() + make_interval(hours => $5))`,
      [hashToken(token), id, purpose, email, hours],
    );
    await mailer.send({
      to: email,
      subject,
      text: `Hello ${nickname},

${purpose === 'confirm' ? 'confirm that this is your address:' : 'choose a new password here:'}
${mailer.site}/#${purpose}=${token}

The link works for ${hours === 1 ? 'an hour' : `${hours} hours`}. If you did not ask for it, ignore this email.
`,
    });
  }

  /** Tells the owner of an account about a change that a thief could have made. */
  async function warn(email: string, change: string, advice: string) {
    await mailer?.send({
      to: email,
      subject: 'Your account has changed',
      text: `${change}\n\nIf it was not you, ${advice}\n`,
    });
  }

  function requireMailer() {
    if (!mailer) throw new Refusal(503, 'This server cannot send emails yet.');
  }

  /** Sends a link for setting a new password. The answer is the same when nobody has the address. */
  async function forgot(req: IncomingMessage): Promise<Reply> {
    if (!attempts.take(clientAddress(req))) throw tooMany();
    const { email } = await readCredentials(req);
    if (!isEmail(email)) throw new Refusal(400, 'Enter a valid email address.');
    requireMailer();
    if (!mailsPerAddress.take(email.toLowerCase())) throw tooMany();
    const send = async () => {
      const { rows } = await db.query(
        'SELECT id, email, nickname FROM accounts WHERE lower(email) = lower($1)',
        [email],
      );
      const [account] = rows as Account[];
      if (account) await sendLink('reset', account);
    };
    inBackground(send());
    return { status: 204 };
  }

  /** Sets a new password with a link from an email, and logs in. */
  async function reset(req: IncomingMessage) {
    if (!attempts.take(clientAddress(req))) throw tooMany();
    const { token, password } = await readCredentials(req);
    const hash = hashToken(token);
    const expired = () => new Refusal(400, 'This link no longer works. Ask for a new one.');
    const { rows } = await db.query(
      `SELECT id, accounts.email, nickname
       FROM account_tokens JOIN accounts ON id = account_id AND accounts.email = account_tokens.email
       WHERE token_hash = $1 AND purpose = 'reset' AND expires_at > now()`,
      [hash],
    );
    const [account] = rows as Account[];
    if (!account) throw expired();
    const problem = checkPassword({ ...account, password });
    if (problem) throw new Refusal(400, problem);

    const passwordHash = await hashPassword(password);
    // One statement, so the link works once and no session of a thief survives.
    const result = await db.query(
      `WITH used AS (
         DELETE FROM account_tokens
         WHERE token_hash = $1 AND purpose = 'reset' AND expires_at > now()
         RETURNING account_id, email
       ), changed AS (
         UPDATE accounts
         SET password_hash = $2, email_confirmed_at = coalesce(email_confirmed_at, now())
         FROM used WHERE id = account_id AND accounts.email = used.email
         RETURNING id
       ), others AS (
         DELETE FROM account_tokens USING changed
         WHERE account_id = id AND purpose = 'reset' AND token_hash <> $1
       ), ended AS (
         DELETE FROM sessions USING changed WHERE account_id = id
         RETURNING encode(token_hash, 'hex') AS session
       )
       SELECT id, ARRAY(SELECT session FROM ended) AS ended FROM changed`,
      [hash, passwordHash],
    );
    const [changed] = result.rows as { id: number; ended: string[] }[];
    if (!changed) throw expired();
    changed.ended.forEach(onSessionEnd);
    return startSession(changed.id, passwordHash);
  }

  /** Confirms an address with a link from an email. Works in any browser. */
  async function confirm(req: IncomingMessage): Promise<Reply> {
    if (!attempts.take(clientAddress(req))) throw tooMany();
    const { token } = await readCredentials(req);
    // The link keeps working until it expires, because some mail programs open links by themselves.
    const { rows } = await db.query(
      `UPDATE accounts SET email_confirmed_at = coalesce(email_confirmed_at, now())
       FROM account_tokens
       WHERE token_hash = $1 AND purpose = 'confirm' AND expires_at > now()
         AND id = account_id AND accounts.email = account_tokens.email
       RETURNING id`,
      [hashToken(token)],
    );
    if (rows.length === 0)
      throw new Refusal(400, 'This link no longer works. Ask for a new one in your account.');
    return { status: 204 };
  }

  async function requireSession(req: IncomingMessage) {
    const session = await authenticate(req);
    if (!session) throw new Refusal(401, 'Log in first.');
    return session;
  }

  /** The account of a player who has entered the current password once more. */
  async function requirePassword(accountId: number, password: string) {
    if (!confirmations.take(String(accountId))) throw tooMany();
    const { rows } = await db.query(
      `SELECT id, email, nickname, password_hash AS hash, email_confirmed_at IS NOT NULL AS confirmed
       FROM accounts WHERE id = $1`,
      [accountId],
    );
    const [account] = rows as (Account & { hash: string; confirmed: boolean })[];
    // Not 401, which would mean that the player is not logged in.
    if (!account || !(await verifyPassword(password || ' ', account.hash)))
      throw new Refusal(403, 'This is not your current password.');
    return account;
  }

  async function info(req: IncomingMessage): Promise<Reply> {
    const { accountId } = await requireSession(req);
    const { rows } = await db.query(
      `SELECT email, email_confirmed_at IS NOT NULL AS "emailConfirmed", nickname, role,
         (SELECT count(*)::int - 1 FROM sessions
          WHERE account_id = accounts.id AND expires_at > now()) AS "otherSessions"
       FROM accounts WHERE id = $1`,
      [accountId],
    );
    const [account] = rows as Omit<AccountInfo, 'canSendEmail'>[];
    if (!account) throw new Refusal(401, 'Log in first.');
    return { status: 200, body: { ...account, canSendEmail: !!mailer } satisfies AccountInfo };
  }

  /** Changes the password and logs all other browsers out. */
  async function changePassword(req: IncomingMessage): Promise<Reply> {
    const { id: session, accountId } = await requireSession(req);
    const { password, newPassword } = await readCredentials(req);
    const account = await requirePassword(accountId, password);
    const problem = checkPassword({ ...account, password: newPassword });
    if (problem) throw new Refusal(400, problem);

    const { rows } = await db.query(
      `WITH changed AS (
         UPDATE accounts SET password_hash = $2 WHERE id = $1 AND password_hash = $3 RETURNING id
       ), links AS (
         DELETE FROM account_tokens USING changed WHERE account_id = id AND purpose = 'reset'
       ), ended AS (
         DELETE FROM sessions USING changed WHERE account_id = id AND token_hash <> $4
         RETURNING encode(token_hash, 'hex') AS session
       )
       SELECT ARRAY(SELECT session FROM ended) AS ended FROM changed`,
      [accountId, await hashPassword(newPassword), account.hash, Buffer.from(session, 'hex')],
    );
    const [changed] = rows as { ended: string[] }[];
    if (!changed) throw new Refusal(409, 'The password has just been changed elsewhere.');
    changed.ended.forEach(onSessionEnd);
    if (account.confirmed)
      inBackground(
        warn(
          account.email,
          `The password of ${account.nickname} was changed.`,
          `set a new one with "Forgot password?" at ${mailer?.site}/`,
        ),
      );
    return { status: 204 };
  }

  async function changeEmail(req: IncomingMessage): Promise<Reply> {
    const { accountId } = await requireSession(req);
    const { email, password } = await readCredentials(req);
    if (!isEmail(email)) throw new Refusal(400, 'Enter a valid email address.');
    const account = await requirePassword(accountId, password);
    if (email === account.email) throw new Refusal(400, 'This is already your address.');

    const { rows } = await db.query(
      `UPDATE accounts SET email = $2, email_confirmed_at = NULL
       WHERE id = $1 AND NOT EXISTS (
         SELECT 1 FROM accounts WHERE lower(email) = lower($2) AND id <> $1
       ) RETURNING id`,
      [accountId, email],
    );
    if (rows.length === 0) throw new Refusal(409, 'This email address is already taken.');
    if (mailsPerAddress.take(email.toLowerCase()))
      inBackground(sendLink('confirm', { ...account, email }));
    if (account.confirmed)
      inBackground(
        warn(
          account.email,
          `The email address of ${account.nickname} was changed to ${email}.`,
          // The new address gets the links now, so nothing better can be done from here.
          'someone knows your password. Change it everywhere else you use it.',
        ),
      );
    return { status: 204 };
  }

  /** Sends the link for confirming the address once more. */
  async function resend(req: IncomingMessage): Promise<Reply> {
    const { accountId } = await requireSession(req);
    requireMailer();
    const { rows } = await db.query(
      `SELECT id, email, nickname FROM accounts WHERE id = $1 AND email_confirmed_at IS NULL`,
      [accountId],
    );
    const [account] = rows as Account[];
    if (!account) return { status: 204 };
    if (!mailsPerAddress.take(account.email.toLowerCase())) throw tooMany();
    inBackground(sendLink('confirm', account));
    return { status: 204 };
  }

  async function logoutOthers(req: IncomingMessage): Promise<Reply> {
    const { id, accountId } = await requireSession(req);
    const { rows } = await db.query(
      `DELETE FROM sessions WHERE account_id = $1 AND token_hash <> $2
       RETURNING encode(token_hash, 'hex') AS session`,
      [accountId, Buffer.from(id, 'hex')],
    );
    for (const { session } of rows as { session: string }[]) onSessionEnd(session);
    return { status: 204 };
  }

  /** Deletes an account with everything that belongs to it. */
  async function remove(req: IncomingMessage) {
    const { accountId } = await requireSession(req);
    const { password } = await readCredentials(req);
    await requirePassword(accountId, password);
    const { rows } = await db.query(
      `WITH deleted AS (DELETE FROM accounts WHERE id = $1)
       SELECT ARRAY(SELECT encode(token_hash, 'hex') FROM sessions WHERE account_id = $1) AS sessions,
         ARRAY(SELECT id FROM characters WHERE account_id = $1) AS characters`,
      [accountId],
    );
    const [{ sessions, characters }] = rows as [{ sessions: string[]; characters: number[] }];
    sessions.forEach(onSessionEnd);
    characters.forEach(onCharacterDelete);
    return CLEARED_COOKIE;
  }

  const cookie = async (value: Promise<string>): Promise<Reply> => ({
    status: 204,
    headers: { 'set-cookie': await value },
  });
  const handle = apiHandler({
    'POST /api/register': (req) => cookie(register(req)),
    'POST /api/login': (req) => cookie(login(req)),
    'POST /api/logout': (req) => cookie(logout(req)),
    'POST /api/forgot': forgot,
    'POST /api/reset': (req) => cookie(reset(req)),
    'POST /api/confirm': confirm,
    'GET /api/account': info,
    'POST /api/account/password': changePassword,
    'POST /api/account/email': changeEmail,
    'POST /api/account/confirm': resend,
    'POST /api/account/logout-others': logoutOthers,
    'POST /api/account/delete': (req) => cookie(remove(req)),
  });

  /** Returns the valid session of a request, or null. */
  async function authenticate(req: IncomingMessage): Promise<Session | null> {
    const token = readToken(req);
    if (!token) return null;
    const hash = hashToken(token);
    const { rows } = await db.query(
      `SELECT account_id, role FROM sessions JOIN accounts ON id = account_id
       WHERE token_hash = $1 AND expires_at > now()`,
      [hash],
    );
    const [session] = rows as { account_id: number; role: Role }[];
    return session
      ? { id: hash.toString('hex'), accountId: session.account_id, role: session.role }
      : null;
  }

  return { authenticate, handle };
}

function readToken(req: IncomingMessage): string | undefined {
  const prefix = `${COOKIE}=`;
  const cookies = (req.headers.cookie ?? '').split('; ');
  return cookies.find((cookie) => cookie.startsWith(prefix))?.slice(prefix.length);
}

async function readCredentials(req: IncomingMessage) {
  const body = await readJson(req);
  const text = (name: string) => {
    const value = body[name];
    return typeof value === 'string' ? value : '';
  };
  return {
    email: text('email').trim(),
    nickname: text('nickname').trim(),
    password: text('password'),
    newPassword: text('newPassword'),
    token: text('token'),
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
