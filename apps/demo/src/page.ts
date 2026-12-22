const LOCK_TIMEOUT_MS = 3000;

/** Resolves to false when another tab has the page open. Two of them would overwrite each other's saves. */
export function lock(name: string): Promise<boolean> {
  return new Promise((resolve) => {
    // A page that has just been refreshed may still hold the lock for a moment.
    const signal = AbortSignal.timeout(LOCK_TIMEOUT_MS);
    navigator.locks
      .request(name, { signal }, () => {
        resolve(true);
        // Held until the tab is closed.
        return new Promise(() => undefined);
      })
      .catch(() => resolve(false));
  });
}

/** Sends the API requests of the page to the server that runs in it. */
export function replaceFetch(call: (path: string, init?: RequestInit) => Promise<Response>) {
  const realFetch = window.fetch.bind(window);
  window.fetch = (input, init) =>
    typeof input === 'string' && input.startsWith('/api/')
      ? call(input, init)
      : realFetch(input, init);
}
