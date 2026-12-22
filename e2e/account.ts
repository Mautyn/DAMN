import { randomBytes } from 'node:crypto';
import { expect, type BrowserContext } from '@playwright/test';

export function newAccount() {
  const id = randomBytes(6).toString('hex');
  return { email: `${id}@example.com`, nickname: `e2e-${id}`, password: 'correct horse' };
}

/** Registers a new account, which logs every page of the context in. */
export async function signIn(context: BrowserContext, account = newAccount()) {
  const response = await context.request.post('/api/register', {
    data: account,
    // Each account comes from its own address, because registrations per address are limited.
    headers: { 'x-forwarded-for': randomBytes(4).join('.') },
  });
  expect(response.status()).toBe(204);
}

/** `signIn` with a first character, ready to be played. */
export async function signInToPlay(context: BrowserContext) {
  await signIn(context);
  const response = await context.request.post('/api/characters', {
    data: { slot: 1, class: 'welldigger', name: 'Hero' },
  });
  expect(response.status()).toBe(201);
}
