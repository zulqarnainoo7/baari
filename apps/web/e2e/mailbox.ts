import { SMTPServer } from 'smtp-server';
import { MAIL_PORT } from '../playwright.config';

/** A small email server for the tests. It receives real emails and keeps them in memory. */
export function openMailbox() {
  const mails: { to: string; text: string }[] = [];
  const server = new SMTPServer({
    disabledCommands: ['AUTH', 'STARTTLS'],
    onData(stream, session, done) {
      let text = '';
      stream.on('data', (chunk) => (text += String(chunk)));
      stream.on('end', () => {
        for (const { address } of session.envelope.rcptTo) mails.push({ to: address, text });
        done();
      });
    },
  });
  return {
    start: () => new Promise<void>((ready) => server.listen(MAIL_PORT, '127.0.0.1', ready)),
    stop: () => new Promise<void>((done) => server.close(() => done())),
    codeFor: (email: string) =>
      /code is (\d{6})/.exec(mails.findLast((mail) => mail.to === email)?.text ?? '')?.[1] ?? null,
    textsFor: (email: string) => mails.filter((mail) => mail.to === email).map((mail) => mail.text),
  };
}
