import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

/** 144 random bits: long enough that guessing one is not possible. */
export const newSecret = () => randomBytes(18).toString('base64url');

export const hash = (value: string) => createHash('sha256').update(value).digest('hex');

export const newLoginCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0');

/**
 * There are only a million possible codes, so a plain hash could be reversed in a second.
 * The app secret, which is not in the database, prevents that.
 */
export const hashLoginCode = (secret: string, email: string, code: string) =>
  createHmac('sha256', secret).update(`${email}:${code}`).digest('hex');

export const isSame = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Letters and digits that are easy to read aloud. No 0/O or 1/I/L. */
const READABLE = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newShopCode = () =>
  Array.from({ length: 6 }, () => READABLE[randomInt(READABLE.length)]).join('');
