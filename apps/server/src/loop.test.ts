import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { startLoop } from './loop.js';

/** Moves the clock without letting timers run, like synchronous work does. */
let block: (ms: number) => void;

beforeEach(() => {
  vi.useFakeTimers();
  const now = performance.now.bind(performance);
  let blocked = 0;
  block = (ms) => void (blocked += ms);
  vi.spyOn(performance, 'now').mockImplementation(() => now() + blocked);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

test('ticks 20 times per second until stopped', () => {
  const tick = vi.fn();
  const stop = startLoop(tick);
  vi.advanceTimersByTime(10_000);
  expect(tick).toHaveBeenCalledTimes(200);
  stop();
  vi.advanceTimersByTime(1000);
  expect(tick).toHaveBeenCalledTimes(200);
});

test('catches up after a slow tick', () => {
  const tick = vi.fn().mockImplementationOnce(() => block(120));
  const stop = startLoop(tick);
  vi.advanceTimersByTime(1000 - 120);
  expect(tick).toHaveBeenCalledTimes(20);
  stop();
});

test('drops the lost time after a long stall', () => {
  const tick = vi.fn().mockImplementationOnce(() => block(60_000));
  const stop = startLoop(tick);
  vi.advanceTimersByTime(1000);
  expect(tick.mock.calls.length).toBeLessThan(25);
  stop();
});
