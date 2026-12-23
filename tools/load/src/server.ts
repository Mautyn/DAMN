import { createHash, randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { CLASSES, isDungeon, Kind, Location, MAX_LEVEL, type Vector } from '@damn/shared';
import { createApp } from '../../../apps/server/src/app.js';
import { playerStats } from '../../../apps/server/src/combat.js';
import { openDatabase } from '../../../apps/server/src/db/open.js';
import { createOutlands, OUTLANDS_SIZE } from '../../../apps/server/src/outlands.js';
import type { Instance, Player } from '../../../apps/server/src/world.js';
import { usualItems } from '../../sim/src/fight.js';
import type { Command, Options, Ready, Report } from './messages.js';

/**
 * The real server in a process of its own, where the parent process asks for the times of its
 * ticks. It also prepares the accounts and carries the bots to where they are to fight, because
 * walking there would take them many minutes.
 */

/** In the town, away from its wells and from each other. One for each dungeon. */
const DOORS: [Location, Vector][] = [
  [Location.crypt, { x: 27.5, y: 29.5 }],
  [Location.nest, { x: 33.5, y: 33 }],
  [Location.bottom, { x: 39.5, y: 29.5 }],
];
/** Fights take place at least this far from the starting point: in the two hardest zones. */
const FAR = 300;

const [options] = process.argv.slice(2).map((text) => JSON.parse(text) as Options);
if (!options) throw new Error('Missing options');

const db = await openDatabase();
let durations: number[] = [];
let intervals: number[] = [];
let flying: number[] = [];
let lastTick = 0;
const delay = monitorEventLoopDelay({ resolution: 5 });

const app = createApp({
  db,
  staticDir: fileURLToPath(new URL('../../../apps/client/dist', import.meta.url)),
  version: 'load',
  onTick(ms) {
    const now = performance.now();
    durations.push(ms);
    if (lastTick) intervals.push(now - lastTick);
    lastTick = now;
    flying.push(
      Math.max(0, ...[...app.world.instances].map(({ projectiles }) => projectiles.size)),
    );
    for (const instance of app.world.instances) prepare(instance);
  },
});

/** Whoever gets farther from the middle of the crowd is brought back to it, in tiles. */
const CROWD = 15;

/** The places where there is somebody to fight. */
const CENTRE = OUTLANDS_SIZE / 2;
const homes = createOutlands().monsters.filter(
  ({ x, y }) => Math.hypot(x - CENTRE, y - CENTRE) >= FAR,
);
const anyHome = () => homes[Math.floor(Math.random() * homes.length)] as Vector;
const crowd = anyHome();
/** How far from the middle of the crowd nobody dies, in tiles. */
const ENDLESS = 25;
const known = new WeakSet<Instance>();
const carried = new WeakMap<Player, Instance>();

/** Prepares a new place and carries players to where they are to fight. */
function prepare(instance: Instance) {
  const { location } = instance;
  if (location === Location.town && !known.has(instance))
    for (const [to, at] of DOORS) instance.open(to, at, Infinity);
  known.add(instance);
  if (location === Location.town || location === Location.vault) return;
  if (location === Location.outlands && options?.together)
    for (const target of [...instance.players, ...instance.monsters])
      if (Math.hypot(target.x - crowd.x, target.y - crowd.y) < ENDLESS)
        target.hp = target.kind === Kind.player ? playerStats(target).hp : target.maxHp;
  for (const player of instance.players) {
    const isLost =
      location === Location.outlands &&
      options?.together &&
      Math.hypot(player.x - crowd.x, player.y - crowd.y) > CROWD;
    if (carried.get(player) === instance && !isLost) continue;
    carried.set(player, instance);
    const boss = [...instance.monsters].find(({ home }) => home.isBoss);
    const spot = isDungeon(location) ? boss : options?.together ? crowd : anyHome();
    if (spot) Object.assign(player, { x: spot.x, y: spot.y });
  }
}

/** Accounts with a character of the highest level and the usual items, logged in. */
async function addPlayers(count: number) {
  const players: Ready['players'] = [];
  for (let i = 0; i < count; i++) {
    const classId = (CLASSES[i % CLASSES.length] ?? CLASSES[0]).id;
    const one = async (sql: string, params: unknown[]) =>
      ((await db.query(sql, params)).rows as { id: number }[])[0]?.id;
    const account = await one(
      `INSERT INTO accounts (email, nickname, password_hash)
       VALUES (gen_random_uuid(), gen_random_uuid(), 'x') RETURNING id`,
      [],
    );
    const character = await one(
      `INSERT INTO characters (account_id, slot, class, name, level)
       VALUES ($1, 1, $2, $3, $4) RETURNING id`,
      [account, classId, `Bot${i}`, MAX_LEVEL],
    );
    if (!character) throw new Error('No character');
    for (const [slot, item] of usualItems(classId, MAX_LEVEL).entries())
      if (item)
        await db.query(
          `INSERT INTO items (definition, account_id, character_id, place, slot)
           VALUES ($1, $2, $3, 'equipped', $4)`,
          [item.id, account, character, slot],
        );
    const token = randomBytes(32).toString('base64url');
    await db.query(
      `INSERT INTO sessions (token_hash, account_id, expires_at)
       VALUES ($1, $2, now() + interval '1 day')`,
      [createHash('sha256').update(token).digest(), account],
    );
    players.push({ character, cookie: `__Host-session=${token}` });
  }
  return players;
}

function report(): Report {
  const places = [...app.world.instances].map(({ location, players, monsters }) => ({
    location,
    players: players.size,
    monsters: monsters.size,
  }));
  const { rss } = process.memoryUsage();
  const blocked = delay.max / 1e6;
  const cpu = process.cpuUsage();
  return { durations, intervals, projectiles: flying, blocked, places, rss, cpu };
}

process.on('message', (command: Command) => {
  if (command === 'measure') {
    durations = [];
    intervals = [];
    flying = [];
    delay.reset();
  }
  if (command === 'report') process.send?.(report());
  if (command === 'stop')
    void app
      .close()
      .then(() => db.close())
      .then(() => process.exit(0));
});

const players = await addPlayers(options.players);
await new Promise<void>((done) => app.server.listen(options.port ?? 0, done));
delay.enable();
const { port } = app.server.address() as AddressInfo;
process.send?.({ port, players } satisfies Ready);
