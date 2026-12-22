import { createServer, type Server } from 'node:net';

/** Where the server of the tests sends its emails. See playwright.config.ts. */
export const SMTP_PORT = 3105;

/** A mail server that keeps the emails it gets. It knows just enough SMTP for that. */
export async function openMailbox() {
  const mails: string[] = [];
  const server: Server = createServer((socket) => {
    let text = '';
    let isMail = false;
    socket.setEncoding('utf8').on('error', () => undefined);
    socket.write('220 ready\r\n');
    socket.on('data', (chunk: string) => {
      text += chunk;
      for (;;) {
        const end = isMail ? '\r\n.\r\n' : '\r\n';
        const at = text.indexOf(end);
        if (at < 0) return;
        const part = text.slice(0, at);
        text = text.slice(at + end.length);
        if (isMail) mails.push(part);
        const isData = !isMail && part.toUpperCase() === 'DATA';
        isMail = isData;
        socket.write(isData ? '354 go on\r\n' : '250 ok\r\n');
      }
    });
  });
  await new Promise<void>((done) => server.listen(SMTP_PORT, done));

  return {
    /** The address in the newest email to someone that leads to "#purpose=". */
    link(to: string, purpose: 'confirm' | 'reset'): string | undefined {
      const mail = mails.findLast((m) => m.includes(`To: ${to}`) && m.includes(`#${purpose}=`));
      // Long lines are sent in parts, and "=" as its code.
      const plain = mail?.replace(/=\r\n/g, '').replace(/=3D/g, '=');
      return new RegExp(`http\\S+#${purpose}=[\\w-]+`).exec(plain ?? '')?.[0];
    },
    close: () => new Promise((done) => server.close(done)),
  };
}
