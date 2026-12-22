import { TICKS_PER_SECOND } from '@damn/shared';

const TICK_MS = 1000 / TICKS_PER_SECOND;
/** After a longer stall the lost time is dropped, so the server does not choke on catching up. */
const MAX_LAG_MS = 5 * TICK_MS;

/** Calls `tick` 20 times per second without drifting. Returns a function that stops it. */
export function startLoop(tick: () => void) {
  let next = performance.now() + TICK_MS;
  let timer: NodeJS.Timeout;
  const run = () => {
    const now = performance.now();
    if (now - next > MAX_LAG_MS) next = now;
    for (; next <= now; next += TICK_MS) tick();
    timer = setTimeout(run, next - performance.now());
  };
  timer = setTimeout(run, TICK_MS);
  return () => clearTimeout(timer);
}
