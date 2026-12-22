import { chromium, type Page } from '@playwright/test';

/** Measures the game in a real browser. */

/** What was measured during play. Times in milliseconds. */
export interface Frames {
  /** The work of the page for each frame, without the graphics card. */
  work: number[];
  /** From one frame to the next. */
  intervals: number[];
  /** The work of each timer, which in the demo is the server. */
  timers: number[];
  /** How many times each frame asked the graphics card to draw something. */
  draws: number[];
  /** The part of the time in which the page was running scripts, 0 to 1. */
  busy: number;
  /** In bytes. */
  heap: number;
}

/** What the timers in the page collect. */
type Samples = Omit<Frames, 'busy' | 'heap'>;

/** Runs in the page before anything else and times whatever the page asks the browser to call. */
function instrument() {
  const samples: Samples = { work: [], intervals: [], timers: [], draws: [] };
  let draws = 0;
  let last = 0;
  const { requestAnimationFrame: nextFrame, setTimeout: later, setInterval: often } = window;
  let frame = 0;
  // Several parts of the page may ask for the same frame, and their work counts together.
  window.requestAnimationFrame = (run) =>
    nextFrame((time) => {
      if (time !== frame) {
        if (last) samples.intervals.push(time - last);
        last = frame = time;
        samples.work.push(0);
        samples.draws.push(0);
      }
      const started = performance.now();
      draws = 0;
      run(time);
      const at = samples.work.length - 1;
      samples.work[at] = (samples.work[at] ?? 0) + performance.now() - started;
      samples.draws[at] = (samples.draws[at] ?? 0) + draws;
    });
  const timed = (run: TimerHandler) => () => {
    const started = performance.now();
    if (typeof run === 'function') run();
    samples.timers.push(performance.now() - started);
  };
  Object.assign(window, {
    setTimeout: (run: TimerHandler, ms?: number) => later(timed(run), ms),
    setInterval: (run: TimerHandler, ms?: number) => often(timed(run), ms),
    samples,
  });
  const { drawElements, drawElementsInstanced } = WebGL2RenderingContext.prototype;
  Object.assign(WebGL2RenderingContext.prototype, {
    drawElements(this: WebGL2RenderingContext, ...args: Parameters<typeof drawElements>) {
      draws++;
      drawElements.apply(this, args);
    },
    drawElementsInstanced(
      this: WebGL2RenderingContext,
      ...args: Parameters<typeof drawElementsInstanced>
    ) {
      draws++;
      drawElementsInstanced.apply(this, args);
    },
  });
}

/** Opens a browser that shows the projectiles of other players. */
export async function openBrowser() {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  // The build tool that runs this file leaves calls of this helper in the function above.
  await page.addInitScript('globalThis.__name = (value) => value');
  await page.addInitScript(instrument);
  await page.addInitScript(() =>
    localStorage.setItem('damn.settings', JSON.stringify({ projectiles: true })),
  );
  const devtools = await context.newCDPSession(page);
  await devtools.send('Performance.enable');
  const metrics = async () => {
    const list = (await devtools.send('Performance.getMetrics')).metrics;
    return new Map(list.map(({ name, value }) => [name, value]));
  };

  return {
    page,
    context,
    /**
     * Plays for a while and measures. `slowdown` is how many times slower than this machine the
     * processor pretends to be, because players may have weaker ones.
     */
    async measure(
      seconds: number,
      slowdown: number,
      play: (page: Page) => Promise<void>,
    ): Promise<Frames> {
      await devtools.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
      const reset = () => {
        const { samples } = window as unknown as { samples: Samples };
        for (const list of Object.values(samples)) list.length = 0;
      };
      await page.evaluate(reset);
      const before = await metrics();
      const end = performance.now() + seconds * 1000;
      while (performance.now() < end) await play(page);
      const after = await metrics();
      const samples = await page.evaluate(
        () => (window as unknown as { samples: Samples }).samples,
      );
      await devtools.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      const passed = (name: string) => (after.get(name) ?? 0) - (before.get(name) ?? 0);
      return {
        ...samples,
        busy: passed('ScriptDuration') / passed('Timestamp'),
        heap: after.get('JSHeapUsedSize') ?? 0,
      };
    },
    close: () => browser.close(),
  };
}
