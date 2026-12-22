import type { IncomingMessage, ServerResponse } from 'node:http';

type Handle = (path: string, req: IncomingMessage, res: ServerResponse) => Promise<void>;

/** Calls a request handler of the server directly and returns what it answers. */
export function callApi(handle: Handle, path: string, init: RequestInit = {}): Promise<Response> {
  return new Promise((resolve, reject) => {
    const body = new TextEncoder().encode(String(init.body ?? ''));
    const req = {
      method: init.method ?? 'GET',
      headers: Object.fromEntries(new Headers(init.headers)),
      async *[Symbol.asyncIterator]() {
        yield body;
      },
    };
    let head: ResponseInit = {};
    const res = {
      writeHead: (status: number, headers: Record<string, string>) => (head = { status, headers }),
      end: (text?: string) => resolve(new Response(text ?? null, head)),
    };
    handle(path, req as unknown as IncomingMessage, res as unknown as ServerResponse).catch(reject);
  });
}
