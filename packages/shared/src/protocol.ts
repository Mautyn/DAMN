/** Bump on every change after which an old client no longer understands the server. */
export const PROTOCOL_VERSION = 1;

/** Handshake messages. The binary gameplay protocol arrives in M1. */
export type ClientMessage = { t: 'hello'; v: number };
export type ServerMessage = { t: 'online'; count: number } | { t: 'outdated' };

/** Returns null for anything that is not a valid message. */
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
