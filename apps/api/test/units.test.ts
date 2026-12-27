import { describe, expect, it, vi } from 'vitest';
import { Limiter } from '../dist/common/limiter.js';
import { sameSiteOnly } from '../dist/common/same-site.js';
import { readEnv } from '../dist/config/env.js';
import { subscriptionSchema } from '../dist/notify/push.js';

const base = {
  DATABASE_URL: 'postgresql://postgres:secret@localhost:5432/baari',
  APP_SECRET: 'x'.repeat(32),
};

describe('settings', () => {
  it('needs only a database and a secret on a laptop', () => {
    expect(readEnv(base)).toMatchObject({ PORT: 4100, SMTP_URL: '' });
  });

  it('needs email and https on a server', () => {
    expect(() => readEnv({ ...base, NODE_ENV: 'production' })).toThrow(/SMTP_URL[\s\S]*https/);
  });

  it('refuses a short secret', () => {
    expect(() => readEnv({ ...base, APP_SECRET: 'short' })).toThrow('APP_SECRET');
  });
});

describe('Limiter', () => {
  it('counts each address separately and forgets after a while', () => {
    const limiter = new Limiter(2, 10);
    limiter.check('a', 0);
    limiter.check('a', 0);
    expect(() => limiter.check('a', 0)).toThrow('Too many');
    expect(() => limiter.check('b', 0)).not.toThrow();
    expect(() => limiter.check('a', 10 * 60_000)).not.toThrow();
  });
});

describe('sameSiteOnly', () => {
  const isAllowed = (method: string, origin?: string) => {
    const next = vi.fn();
    const response = { status: () => response, json: () => response };
    sameSiteOnly('https://baari.example')(
      { method, headers: { origin } } as never,
      response as never,
      next,
    );
    return next.mock.calls.length === 1;
  };

  it('refuses changes from another website', () => {
    expect(isAllowed('POST', 'https://baari.example')).toBe(true);
    expect(isAllowed('POST')).toBe(true);
    expect(isAllowed('GET', 'https://evil.example')).toBe(true);
    expect(isAllowed('POST', 'https://evil.example')).toBe(false);
    expect(isAllowed('DELETE', 'null')).toBe(false);
  });
});

describe('push addresses', () => {
  const isValid = (endpoint: string) =>
    subscriptionSchema.safeParse({ endpoint, keys: { p256dh: 'a', auth: 'b' } }).success;

  it('accepts real push services only', () => {
    expect(isValid('https://fcm.googleapis.com/fcm/send/abc')).toBe(true);
    expect(isValid('https://web.push.apple.com/abc')).toBe(true);
    expect(isValid('http://fcm.googleapis.com/abc')).toBe(false);
    expect(isValid('https://169.254.169.254/latest')).toBe(false);
    expect(isValid('https://fcm.googleapis.com.evil.example/abc')).toBe(false);
    expect(isValid('https://evilfcm.googleapis.com/abc')).toBe(false);
  });
});
