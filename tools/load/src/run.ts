import { fork } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { Location } from '@damn/shared';
import { Bot, type Role } from './bot.js';
import type { Command, Options, Ready, Report } from './messages.js';

/** Where each group of bots goes. Whoever is left stays in the town. */
export interface Crew {
  outlands: number;
  /** In each of the three dungeons. */
  dungeon: number;
  town: number;
}

export interface Result extends Report {
  /** Of the server, during the measurement. */
  cpuShare: number;
  seconds: number;
  bots: { bytes: number; snapshots: number; deaths: number };
  /** Why bots were disconnected. */
  failures: string[];
}

/** How long the last one walks through the town. */
const ARRIVAL_MS = 5000;
/** In front of the Great Well. */
export const GREAT_WELL = { x: 32.5, y: 25.4 };

function rolesOf({ outlands, dungeon, town }: Crew): Role[] {
  const many = (count: number, goal: Role['goal'], x: number, y: number) =>
    Array.from({ length: count }, (): Role => ({ goal, door: { x, y } }));
  return [
    ...many(outlands, Location.outlands, GREAT_WELL.x, GREAT_WELL.y),
    // See `DOORS` in server.ts.
    ...many(dungeon, Location.crypt, 27.5, 29.5),
    ...many(dungeon, Location.nest, 33.5, 33),
    ...many(dungeon, Location.bottom, 39.5, 29.5),
    ...many(town, null, 33.5, 30),
  ];
}

/** Starts the server in its own process, as in production, with accounts for everyone. */
export async function startServer(options: Options) {
  const child = fork(
    fileURLToPath(new URL('./server.ts', import.meta.url)),
    [JSON.stringify(options)],
    // The tests run without it.
    { execArgv: ['--import', 'tsx'] },
  );
  const answer = async <T>() => {
    const [message] = await Promise.race([
      once(child, 'message'),
      once(child, 'exit').then(([code]) => {
        throw new Error(`The server ended with ${code}`);
      }),
    ]);
    return message as T;
  };
  const tell = (command: Command) => void child.send(command);
  const ready = await answer<Ready>();
  return {
    ...ready,
    measure: () => tell('measure'),
    report: () => (tell('report'), answer<Report>()),
    async stop() {
      tell('stop');
      await once(child, 'exit');
    },
  };
}

type RunningServer = Awaited<ReturnType<typeof startServer>>;

/** Lets the bots in one after another, like people, and waits until they are where they fight. */
export async function sendBots({ port, players }: RunningServer, crew: Crew) {
  const bots: Bot[] = [];
  for (const [i, role] of rolesOf(crew).entries()) {
    const player = players[i];
    if (!player) throw new Error('Too few accounts');
    bots.push(new Bot(`ws://localhost:${port}/ws`, player.cookie, player.character, role));
    await sleep(20);
  }
  await sleep(ARRIVAL_MS);
  return bots;
}

/** Plays for this many seconds and measures. */
export async function run(options: Omit<Options, 'players'>, crew: Crew, seconds: number) {
  const count = crew.outlands + 3 * crew.dungeon + crew.town;
  const server = await startServer({ ...options, players: count });
  const bots = await sendBots(server, crew);
  const sum = (of: (bot: Bot) => number) => bots.reduce((total, bot) => total + of(bot), 0);
  const totals = () => ({
    bytes: sum(({ received }) => received.bytes),
    snapshots: sum(({ received }) => received.snapshots),
    deaths: sum(({ deaths }) => deaths),
  });

  const before = { cpu: (await server.report()).cpu, bots: totals() };
  server.measure();
  await sleep(seconds * 1000);
  const report = await server.report();
  const after = totals();
  const failures = bots.flatMap(({ failure }) => failure ?? []);
  for (const bot of bots) bot.close();
  await server.stop();

  const cpu = report.cpu.user + report.cpu.system - before.cpu.user - before.cpu.system;
  const result: Result = {
    ...report,
    seconds,
    cpuShare: cpu / 1e6 / seconds,
    bots: {
      bytes: after.bytes - before.bots.bytes,
      snapshots: after.snapshots - before.bots.snapshots,
      deaths: after.deaths - before.bots.deaths,
    },
    failures,
  };
  return result;
}
