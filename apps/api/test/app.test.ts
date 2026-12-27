import type { AddressInfo } from 'node:net';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Desk, MyTicket, PublicShop } from '@baari/queue';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readEnv } from '../dist/config/env.js';
import { Mailer } from '../dist/notify/mailer.js';
import { Push } from '../dist/notify/push.js';
import { createServer } from '../dist/server.js';

const DATABASE_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!DATABASE_URL)('the API with a real database', () => {
  let app: NestExpressApplication;
  let url: string;
  let db: pg.Client;
  const emails: { to: string; subject: string }[] = [];
  const pushes: string[] = [];
  let isPushWanted = true;

  // Each request comes from its own address, so the limits apply only where a test wants them.
  let visitors = 0;
  const newAddress = () => `10.0.${Math.floor(++visitors / 250)}.${visitors % 250}`;

  async function call(
    path: string,
    method = 'GET',
    body?: unknown,
    cookie = '',
    address = newAddress(),
  ) {
    const response = await fetch(`${url}/api${path}`, {
      method,
      headers: { 'content-type': 'application/json', cookie, 'x-forwarded-for': address },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null, response };
  }

  const lastCode = (email: string) =>
    emails.findLast((mail) => mail.to === email)!.subject.slice(0, 6);

  async function signIn(email: string): Promise<string> {
    await db.query('DELETE FROM login_codes WHERE email = $1', [email]);
    await call('/auth/code', 'POST', { email });
    const { response } = await call('/auth/verify', 'POST', { email, code: lastCode(email) });
    return response.headers.get('set-cookie')!.split(';')[0]!;
  }

  /** A new shop with an open queue for each test, so the tests cannot disturb each other. */
  async function openShop(name: string, alertAhead = 1) {
    const cookie = await signIn(`${name}@example.com`);
    const shop = { name, minutesEach: 10, alertAhead };
    const { body } = await call('/shop', 'POST', shop, cookie);
    await call('/desk/open', 'POST', {}, cookie);
    return { cookie, code: body.shop.code as string };
  }

  const joinQueue = async (code: string, name = 'Sara') =>
    (await call(`/shops/${code}/join`, 'POST', { name })).body.secret as string;
  const ticketOf = async (secret: string) => (await call(`/tickets/${secret}`)).body as MyTicket;
  const deskOf = async (cookie: string) =>
    (await call('/desk', 'GET', undefined, cookie)).body as Desk;
  const next = (cookie: string, seen: number | null, outcome = 'done') =>
    call('/desk/next', 'POST', { seen, outcome }, cookie);
  const settle = () => new Promise((done) => setTimeout(done, 150));

  beforeAll(async () => {
    db = new pg.Client({ connectionString: DATABASE_URL });
    await db.connect();
    // This wipes the database, so refuse anything that does not look like a test database.
    const { rows } = await db.query<{ name: string }>('SELECT current_database() AS name');
    if (!rows[0]!.name.includes('test')) throw new Error('TEST_DATABASE_URL must contain "test".');
    await db.query('DROP SCHEMA public CASCADE');
    await db.query('CREATE SCHEMA public');

    const env = readEnv({ DATABASE_URL, APP_SECRET: 't'.repeat(32), TRUST_PROXY: '1' });
    app = await createServer(env, { logger: false });
    app.get(Mailer).send = async (to, subject) => void emails.push({ to, subject });
    app.get(Push).send = async (_, alert) => {
      pushes.push(alert.title);
      return isPushWanted;
    };
    await app.listen(0, '127.0.0.1');
    url = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    await app?.close();
    await db?.end();
  });

  describe('signing in', () => {
    it('works with the emailed code, and only once', async () => {
      const email = 'owner@example.com';
      expect((await call('/auth/code', 'POST', { email })).status).toBe(204);
      const login = { email, code: lastCode(email) };
      const { status, response } = await call('/auth/verify', 'POST', login);
      expect(status).toBe(200);
      const cookie = response.headers.get('set-cookie')!;
      expect(cookie).toMatch(/HttpOnly/);
      expect(cookie).toMatch(/SameSite=Lax/);
      expect((await call('/auth/me', 'GET', undefined, cookie.split(';')[0])).body.email).toBe(
        email,
      );
      expect((await call('/auth/verify', 'POST', login)).status).toBe(400);
    });

    it('locks a code after five wrong guesses, even if they come together', async () => {
      const email = 'target@example.com';
      await call('/auth/code', 'POST', { email });
      const code = lastCode(email);
      const wrong = code === '000000' ? '111111' : '000000';
      await Promise.all(
        Array.from({ length: 5 }, () => call('/auth/verify', 'POST', { email, code: wrong })),
      );
      expect((await call('/auth/verify', 'POST', { email, code })).status).toBe(400);
    });

    it('does not send a second code within a minute', async () => {
      const email = 'again@example.com';
      await call('/auth/code', 'POST', { email });
      expect((await call('/auth/code', 'POST', { email })).status).toBe(429);
    });

    it('limits how many codes one address can ask for', async () => {
      const ask = (i: number) =>
        call('/auth/code', 'POST', { email: `spam${i}@example.com` }, '', '10.9.9.9');
      const results = [];
      for (let i = 0; i < 11; i += 1) results.push((await ask(i)).status);
      expect(results).toEqual([...Array.from({ length: 10 }, () => 204), 429]);
    });

    it('stores no readable code or session', async () => {
      const email = 'hidden@example.com';
      await call('/auth/code', 'POST', { email });
      const { rows } = await db.query('SELECT * FROM login_codes WHERE email = $1', [email]);
      expect(JSON.stringify(rows)).not.toContain(lastCode(email));
    });

    it('ends the session when signing out', async () => {
      const cookie = await signIn('leaver@example.com');
      await call('/auth/sign-out', 'POST', {}, cookie);
      expect((await call('/auth/me', 'GET', undefined, cookie)).status).toBe(401);
      expect((await call('/desk')).status).toBe(401);
    });
  });

  describe('the queue', () => {
    it('gives 40 people who join together 40 different numbers', async () => {
      const { code, cookie } = await openShop('rush');
      await Promise.all(Array.from({ length: 40 }, (_, i) => joinQueue(code, `P${i}`)));
      const numbers = (await deskOf(cookie)).queue!.tickets.map((t) => t.number);
      expect(numbers).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
    });

    it('moves one step when the button is pressed ten times', async () => {
      const { code, cookie } = await openShop('double');
      for (const name of ['A', 'B', 'C']) await joinQueue(code, name);
      await next(cookie, null);
      const results = await Promise.all(Array.from({ length: 10 }, () => next(cookie, 1)));
      expect(results.filter((r) => r.status === 204)).toHaveLength(1);
      expect(results.filter((r) => r.status === 409)).toHaveLength(9);
      expect((await call(`/shops/${code}`)).body.board).toMatchObject({ now: 2, waiting: [3] });
    });

    it('brings a missed person back to the front', async () => {
      const { code, cookie } = await openShop('missed');
      for (const name of ['A', 'B', 'C']) await joinQueue(code, name);
      await next(cookie, null);
      await next(cookie, 1, 'missed');
      expect((await call('/desk/back', 'POST', { number: 1 }, cookie)).status).toBe(204);
      expect((await call(`/shops/${code}`)).body.board.waiting).toEqual([1, 3]);
    });

    it('lets a visitor leave, once', async () => {
      const { code } = await openShop('leave');
      const secret = await joinQueue(code);
      expect((await call(`/tickets/${secret}/leave`, 'POST')).status).toBe(204);
      expect((await ticketOf(secret)).state).toBe('left');
      expect((await call(`/tickets/${secret}/leave`, 'POST')).status).toBe(409);
    });

    it('shows a break to everyone', async () => {
      const { code, cookie } = await openShop('break');
      await joinQueue(code);
      await call('/desk/pause', 'POST', { note: 'Back at 2:30' }, cookie);
      expect((await call(`/shops/${code}`)).body.board).toMatchObject({
        status: 'paused',
        note: 'Back at 2:30',
      });
      expect((await next(cookie, null)).status).toBe(409);
      await call('/desk/resume', 'POST', {}, cookie);
      expect((await next(cookie, null)).status).toBe(204);
    });

    it('deletes names and addresses when it closes, and starts again at 1', async () => {
      const { code, cookie } = await openShop('close');
      const secret = await joinQueue(code, 'Private Person');
      await call(`/tickets/${secret}/email`, 'PUT', { email: 'private@example.com' });
      expect((await call('/desk/close', 'POST', {}, cookie)).status).toBe(204);
      expect(await ticketOf(secret)).toMatchObject({ name: '', state: 'left', hasEmail: false });
      expect((await call(`/shops/${code}/join`, 'POST', { name: 'Late' })).status).toBe(404);
      await call('/desk/open', 'POST', {}, cookie);
      expect((await ticketOf(await joinQueue(code))).number).toBe(1);
    });
  });

  describe('privacy and permissions', () => {
    it('never shows names on the public board', async () => {
      const { code } = await openShop('names');
      await joinQueue(code, 'Secret Name');
      expect(JSON.stringify((await call(`/shops/${code}`)).body)).not.toContain('Secret Name');
    });

    it('keeps two shops apart', async () => {
      const first = await openShop('first');
      const second = await openShop('second');
      await joinQueue(first.code);
      await next(second.cookie, null);
      expect((await call(`/shops/${first.code}`)).body.board).toMatchObject({ now: null });
    });

    it('lets staff run the desk but not change the shop, and signs removed staff out', async () => {
      const { cookie, code } = await openShop('team');
      await call('/shop/staff', 'POST', { email: 'helper@example.com' }, cookie);
      const helper = await signIn('helper@example.com');
      await joinQueue(code);
      expect((await next(helper, null)).status).toBe(204);
      const shop = { name: 'Mine now', minutesEach: 5, alertAhead: 1 };
      expect((await call('/shop', 'PATCH', shop, helper)).status).toBe(403);
      await call('/shop/staff/helper@example.com', 'DELETE', undefined, cookie);
      expect((await call('/desk', 'GET', undefined, helper)).status).toBe(401);
    });

    it('does not let an owner take staff from another shop', async () => {
      const { cookie } = await openShop('thief');
      await openShop('victim');
      const body = { email: 'victim@example.com' };
      expect((await call('/shop/staff', 'POST', body, cookie)).status).toBe(409);
    });
  });

  describe('alerts', () => {
    const subscription = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
      keys: { p256dh: 'a', auth: 'b' },
    };

    it('sends "close" once and "your turn" once', async () => {
      const { code, cookie } = await openShop('alerts', 1);
      for (const name of ['A', 'B', 'C']) await joinQueue(code, name);
      const secret = await joinQueue(code, 'D');
      await call(`/tickets/${secret}/push`, 'PUT', subscription);
      await settle();
      expect(pushes).toEqual([]);
      const steps: string[][] = [];
      for (const seen of [null, 1, 2, 3]) {
        await next(cookie, seen);
        await settle();
        steps.push([...pushes]);
      }
      expect(steps).toEqual([
        [],
        ['Your turn is close'],
        ['Your turn is close'],
        ['Your turn is close', "It's your turn"],
      ]);
    });

    it('forgets a browser that no longer wants alerts', async () => {
      const { code } = await openShop('gone', 1);
      const secret = await joinQueue(code);
      isPushWanted = false;
      await call(`/tickets/${secret}/push`, 'PUT', subscription);
      await settle();
      isPushWanted = true;
      expect((await ticketOf(secret)).hasPush).toBe(false);
    });
  });

  describe('live updates', () => {
    it('sends the board at once and after every change', async () => {
      const { code } = await openShop('live');
      const stop = new AbortController();
      const response = await fetch(`${url}/api/shops/${code}/live`, { signal: stop.signal });
      expect(response.headers.get('content-type')).toContain('text/event-stream');
      const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
      let text = '';
      const boards = () =>
        [...text.matchAll(/^data: (\{.*\})$/gm)].map(
          (m) => (JSON.parse(m[1]!) as PublicShop).board,
        );
      const until = async (count: number) => {
        while (boards().length < count) text += (await reader.read()).value;
      };
      await until(1);
      await joinQueue(code);
      await until(2);
      expect(boards().map((b) => b!.waiting)).toEqual([[], [1]]);
      stop.abort();
    });
  });
});
