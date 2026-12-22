import { PROTOCOL_VERSION, type ClientMessage, type ServerMessage } from '@damn/shared';

export type ConnectionState =
  { kind: 'connecting' } | { kind: 'online'; count: number } | { kind: 'outdated' };

const MAX_RETRY_MS = 15_000;

/** Utrzymuje połączenie z serwerem i ponawia je po zerwaniu. */
export function connect(onState: (state: ConnectionState) => void) {
  let attempt = 0;

  const open = () => {
    let outdated = false;
    const ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/ws`);
    ws.onopen = () => {
      const hello: ClientMessage = { t: 'hello', v: PROTOCOL_VERSION };
      ws.send(JSON.stringify(hello));
    };
    ws.onmessage = (event: MessageEvent<string>) => {
      const message = JSON.parse(event.data) as ServerMessage;
      if (message.t === 'online') {
        attempt = 0;
        onState({ kind: 'online', count: message.count });
      } else {
        outdated = true;
        onState({ kind: 'outdated' });
      }
    };
    ws.onclose = () => {
      if (outdated) return;
      onState({ kind: 'connecting' });
      // Losowość rozkłada w czasie powrót wszystkich graczy po restarcie serwera.
      const delay = Math.min(MAX_RETRY_MS, 500 * 2 ** attempt++) * (0.5 + Math.random() / 2);
      setTimeout(open, delay);
    };
  };
  open();
}
