import type { IncomingMessage, ServerResponse } from 'node:http';

const MAX_BODY_BYTES = 4096;

/** An error whose message is shown to the player. */
export class Refusal extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface Reply {
  status: number;
  headers?: Record<string, string>;
  body?: unknown;
}

type Route = (req: IncomingMessage) => Promise<Reply>;

/** Answers JSON requests. The keys of `routes` look like "POST /api/login". */
export function apiHandler(routes: Record<string, Route>) {
  const table = new Map(Object.entries(routes));

  return async (path: string, req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const send = ({ status, headers, body }: Reply) => {
      res.writeHead(status, {
        ...(body !== undefined && { 'content-type': 'application/json' }),
        'cache-control': 'no-store',
        ...headers,
      });
      res.end(body === undefined ? undefined : JSON.stringify(body));
    };
    try {
      const route = table.get(`${req.method} ${path}`);
      if (!route) {
        const methods = [...table.keys()]
          .filter((key) => key.endsWith(` ${path}`))
          .map((key) => key.split(' ')[0]);
        if (methods.length === 0) throw new Refusal(404, 'Not found');
        throw new Refusal(405, `Use ${methods.join(' or ')}`);
      }
      send(await route(req));
    } catch (error) {
      if (error instanceof Refusal)
        return send({ status: error.status, body: { error: error.message } });
      if (req.destroyed && !req.complete) return;
      console.error(`${path} failed`, error);
      send({ status: 500, body: { error: 'Something went wrong. Try again later.' } });
    }
  };
}

/** The fields of a JSON request body. Anything but an object has none. */
export async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  // Another site cannot send this type without asking first, which we never allow.
  if (req.headers['content-type'] !== 'application/json') throw new Refusal(415, 'Send JSON');
  // No Buffer, because the demo runs this in a browser.
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for await (const chunk of req as AsyncIterable<Uint8Array>) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new Refusal(413, 'Too much data');
    text += decoder.decode(chunk, { stream: true });
  }
  try {
    const body: unknown = JSON.parse(text + decoder.decode());
    return (body ?? {}) as Record<string, unknown>;
  } catch {
    throw new Refusal(400, 'Invalid JSON');
  }
}
