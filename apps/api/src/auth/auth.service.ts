import { BadRequestException, HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { Me, Role } from '@baari/queue';
import { hash, hashLoginCode, isSame, newLoginCode, newSecret } from '../common/secrets.js';
import { ENV, type Env } from '../config/env.js';
import { DatabaseService } from '../database/database.service.js';
import { Mailer } from '../notify/mailer.js';

export const SESSION_DAYS = 30;
const MAX_ATTEMPTS = 5;

export interface Member {
  id: string;
  email: string;
  role: Role;
  shopId: string | null;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly database: DatabaseService,
    private readonly mailer: Mailer,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async sendCode(email: string): Promise<void> {
    const code = newLoginCode();
    const saved = await this.database.query(
      `INSERT INTO login_codes (email, code_hash, expires_at)
       VALUES ($1, $2, now() + interval '10 minutes')
       ON CONFLICT (email) DO UPDATE
         SET code_hash = excluded.code_hash, expires_at = excluded.expires_at,
             attempts = 0, sent_at = now()
       WHERE login_codes.sent_at < now() - interval '1 minute'
       RETURNING email`,
      [email, hashLoginCode(this.env.APP_SECRET, email, code)],
    );
    if (saved.length === 0) {
      throw new HttpException(
        'A code was just sent. Wait one minute before you ask for another.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    try {
      await this.mailer.send(
        email,
        `${code} is your Baari code`,
        `Your sign-in code is ${code}\n\nIt works for 10 minutes. If you did not ask for it, ignore this email.`,
      );
    } catch {
      // Let the person try again at once, because no code arrived.
      await this.database.query('DELETE FROM login_codes WHERE email = $1', [email]);
      throw new HttpException(
        'The email could not be sent. Check the address, or the SMTP settings of this server.',
        HttpStatus.BAD_GATEWAY,
      );
    }
  }

  /** Returns a new session token when the code is right. */
  async signIn(email: string, code: string): Promise<string> {
    // Counting first means that many guesses sent at the same moment are all counted.
    const [entry] = await this.database.query<{ codeHash: string }>(
      `UPDATE login_codes SET attempts = attempts + 1
        WHERE email = $1 AND expires_at > now() AND attempts < $2
        RETURNING code_hash AS "codeHash"`,
      [email, MAX_ATTEMPTS],
    );
    if (!entry) throw new BadRequestException('This code has expired. Ask for a new one.');
    if (!isSame(entry.codeHash, hashLoginCode(this.env.APP_SECRET, email, code))) {
      throw new BadRequestException('This code is not right. Check the email and try again.');
    }

    const token = newSecret();
    await this.database.transaction(async (client) => {
      const used = await client.query(
        'DELETE FROM login_codes WHERE email = $1 AND code_hash = $2',
        [email, entry.codeHash],
      );
      if (!used.rowCount) throw new BadRequestException('This code was already used.');
      await client.query('DELETE FROM sessions WHERE expires_at < now()');
      await client.query('INSERT INTO members (email) VALUES ($1) ON CONFLICT DO NOTHING', [email]);
      await client.query(
        `INSERT INTO sessions (token_hash, member_id, expires_at)
         SELECT $1, id, now() + make_interval(days => $3) FROM members WHERE email = $2`,
        [hash(token), email, SESSION_DAYS],
      );
    });
    return token;
  }

  async findMember(token: string): Promise<Member | null> {
    const [member] = await this.database.query<Member>(
      `SELECT m.id, m.email, m.role, m.shop_id AS "shopId"
         FROM sessions s JOIN members m ON m.id = s.member_id
        WHERE s.token_hash = $1 AND s.expires_at > now()`,
      [hash(token)],
    );
    return member ?? null;
  }

  async signOut(token: string): Promise<void> {
    await this.database.query('DELETE FROM sessions WHERE token_hash = $1', [hash(token)]);
  }

  async describe(member: Member): Promise<Me> {
    const [shop] = await this.database.query<NonNullable<Me['shop']>>(
      `SELECT code, name, minutes_each AS "minutesEach", alert_ahead AS "alertAhead"
         FROM shops WHERE id = $1`,
      [member.shopId],
    );
    return { email: member.email, role: member.role, shop: shop ?? null };
  }
}
