import { randomBytes } from 'node:crypto';
import { parentPort, workerData } from 'node:worker_threads';
import { argon2id, argon2Verify } from 'hash-wasm';

const { password, hash } = workerData as { password: string; hash?: string };

// The parameters follow the OWASP recommendation. They are stored in the hash, so raising them
// later does not break existing passwords.
const result = hash
  ? await argon2Verify({ password, hash })
  : await argon2id({
      password,
      salt: randomBytes(16),
      memorySize: 19 * 1024,
      iterations: 2,
      parallelism: 1,
      hashLength: 32,
      outputType: 'encoded',
    });
parentPort?.postMessage(result);
