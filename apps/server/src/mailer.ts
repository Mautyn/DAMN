import { createTransport } from 'nodemailer';

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

export interface Mailer {
  /**
   * The address of the game, for links. It comes from the configuration, because whoever sends a
   * request can put any other address in its headers.
   */
  site: string;
  send(mail: Mail): Promise<unknown>;
}

/**
 * Sends emails through the SMTP server in SMTP_URL, which any mail service offers. Returns null
 * when there is none.
 */
export function createMailer(env: NodeJS.ProcessEnv = process.env): Mailer | null {
  const { SMTP_URL: url, MAIL_FROM: from, PUBLIC_URL: site } = env;
  if (!url) return null;
  if (!from || !site) throw new Error('SMTP_URL needs MAIL_FROM and PUBLIC_URL');
  const transport = createTransport(url, { from: { name: 'Well, Damn', address: from } });
  return { site: site.replace(/\/$/, ''), send: (mail) => transport.sendMail(mail) };
}
