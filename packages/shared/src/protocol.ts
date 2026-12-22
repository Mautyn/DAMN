/** Podnoś przy każdej zmianie, po której stary klient przestaje rozumieć serwer. */
export const PROTOCOL_VERSION = 1;

/** Wiadomości powitalne. Binarny protokół rozgrywki powstaje w M1. */
export type ClientMessage = { t: 'hello'; v: number };
export type ServerMessage = { t: 'online'; count: number } | { t: 'outdated' };

/** Zwraca null dla wszystkiego, co nie jest poprawną wiadomością. */
export function parseClientMessage(raw: string): ClientMessage | null {
  try {
    const m: unknown = JSON.parse(raw);
    if (typeof m !== 'object' || m === null) return null;
    if (!('t' in m) || m.t !== 'hello') return null;
    if (!('v' in m) || typeof m.v !== 'number') return null;
    return { t: 'hello', v: m.v };
  } catch {
    return null;
  }
}
