import { Location } from '@damn/shared';
import { measureCrowd, measureDemo } from './browser.js';
import { HEADER, ms, percentile, spread } from './numbers.js';
import { run, type Crew, type Result } from './run.js';

/**
 * Prints how the game copes with a full world. `pnpm load` tests the server and fails when it is
 * too slow, `pnpm load browser` measures the client and the demo.
 */

/** 95% of the ticks have to be shorter than this many milliseconds. */
const GOAL = 50;
/** Long enough to include one save of everyone. */
const SECONDS = 32;

/** 100 players, 60 of them in one copy of the Outlands, which is as many as it takes. */
const CREW: Crew = { outlands: 60, dungeon: 8, town: 16 };

const NAMES = Object.fromEntries(Object.entries(Location).map(([name, id]) => [id, name]));

function describe(name: string, result: Result) {
  const { durations, intervals, projectiles, places, rss, cpuShare, blocked, seconds } = result;
  const { bots, failures } = result;
  const players = places.reduce((sum, place) => sum + place.players, 0);
  const perSecond = (value: number) => (value / players / seconds).toFixed(1);
  const crowds = places.map((at) => `${NAMES[at.location]} ${at.players} (${at.monsters})`);
  return `
## ${name}

${HEADER}
| Work of one tick | ${spread(durations)} |
| From tick to tick | ${spread(intervals)} |

- Ticks: ${durations.length} in ${seconds} s. The longest pause of the process: ${ms(blocked)}.
- The server used ${Math.round(100 * cpuShare)}% of one core and ${Math.round(rss / 2 ** 20)} MB.
- Each player received ${perSecond(bots.bytes / 1024)} KB and ${perSecond(bots.snapshots)} snapshots per second.
- Projectiles in the air in one place: ${percentile(projectiles, 0.5)} usually, ${percentile(projectiles, 1)} at most.
- Returns to town: ${bots.deaths}. Players (and monsters) at the end: ${crowds.join(', ')}.
${failures.length ? `- **Disconnected:** ${failures.join(', ')}\n` : ''}`;
}

async function testServer() {
  let passed = true;
  for (const [name, together] of [
    ['60 players all over the Outlands', false],
    ['60 players in one endless fight', true],
  ] as const) {
    const result = await run({ together }, CREW, SECONDS);
    console.log(describe(name, result));
    passed &&= percentile(result.durations, 0.95) <= GOAL && result.failures.length === 0;
  }
  return passed;
}

if (process.argv[2] === 'browser') {
  await measureCrowd();
  await measureDemo();
} else if (!(await testServer())) {
  console.error('The server is too slow or lost players.');
  process.exitCode = 1;
}
