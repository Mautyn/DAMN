import { once } from 'node:events';
import { Worker } from 'node:worker_threads';

// The same extension as this file: .ts in development, .js in the production bundle.
const WORKER = new URL(
  import.meta.url.endsWith('.ts') ? './passwordWorker.ts' : './passwordWorker.js',
  import.meta.url,
);

let queue: Promise<unknown> = Promise.resolve();

/**
 * Hashing is slow on purpose, so it runs in its own thread to keep the game loop going. One at a
 * time, so that a wave of logins cannot take all the processor cores and memory.
 */
function run(workerData: { password: string; hash?: string }): Promise<unknown> {
  const result = queue.then(async () => {
    const [message] = (await once(new Worker(WORKER, { workerData }), 'message')) as [unknown];
    return message;
  });
  queue = result.catch(() => {});
  return result;
}

export const hashPassword = (password: string) => run({ password }) as Promise<string>;
export const verifyPassword = (password: string, hash: string) =>
  run({ password, hash }) as Promise<boolean>;
