import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { emailField } from '../auth/auth.controller.js';
import { CurrentMember, SignedIn } from '../auth/auth.guard.js';
import { AuthService, type Member } from '../auth/auth.service.js';
import { newShopCode } from '../common/secrets.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { DatabaseService } from '../database/database.service.js';

const shopSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(80),
  minutesEach: z.number().int().min(1).max(240),
  alertAhead: z.number().int().min(1).max(20),
});
type ShopInput = z.infer<typeof shopSchema>;
const staffSchema = z.object({ email: emailField });

@Controller('shop')
@UseGuards(SignedIn)
export class ShopsController {
  constructor(
    private readonly database: DatabaseService,
    private readonly auth: AuthService,
  ) {}

  @Post()
  async create(
    @CurrentMember() member: Member,
    @Body(new ZodPipe(shopSchema)) { name, minutesEach, alertAhead }: ShopInput,
  ) {
    await this.database.transaction(async (client) => {
      const { rows } = await client.query<{ shop_id: string | null }>(
        'SELECT shop_id FROM members WHERE id = $1 FOR UPDATE',
        [member.id],
      );
      if (rows[0]?.shop_id) throw new ConflictException('You already have a shop.');
      const shop = await client.query<{ id: string }>(
        `INSERT INTO shops (code, name, minutes_each, alert_ahead)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [newShopCode(), name, minutesEach, alertAhead],
      );
      await client.query(`UPDATE members SET shop_id = $2, role = 'owner' WHERE id = $1`, [
        member.id,
        shop.rows[0]!.id,
      ]);
      member.shopId = shop.rows[0]!.id;
    });
    return this.auth.describe(member);
  }

  @Patch()
  async update(
    @CurrentMember() member: Member,
    @Body(new ZodPipe(shopSchema)) { name, minutesEach, alertAhead }: ShopInput,
  ) {
    await this.database.query(
      `WITH saved AS (
         UPDATE shops SET name = $2, minutes_each = $3, alert_ahead = $4 WHERE id = $1 RETURNING id
       ) SELECT pg_notify('queue_changed', id::text) FROM saved`,
      [ownerShop(member), name, minutesEach, alertAhead],
    );
    return this.auth.describe(member);
  }

  @Get('staff')
  async staff(@CurrentMember() member: Member) {
    const rows = await this.database.query<{ email: string }>(
      `SELECT email FROM members WHERE shop_id = $1 AND role = 'staff' ORDER BY email`,
      [ownerShop(member)],
    );
    return rows.map((row) => row.email);
  }

  /** The person signs in with a code sent to this email. There is no password to share. */
  @Post('staff')
  @HttpCode(204)
  async addStaff(
    @CurrentMember() member: Member,
    @Body(new ZodPipe(staffSchema)) { email }: z.infer<typeof staffSchema>,
  ) {
    const added = await this.database.query(
      `INSERT INTO members (email, shop_id, role) VALUES ($1, $2, 'staff')
       ON CONFLICT (email) DO UPDATE SET shop_id = excluded.shop_id, role = 'staff'
         WHERE members.shop_id IS NULL
       RETURNING id`,
      [email, ownerShop(member)],
    );
    if (added.length === 0) throw new ConflictException('This email already belongs to a shop.');
  }

  @Delete('staff/:email')
  @HttpCode(204)
  async removeStaff(@CurrentMember() member: Member, @Param('email') email: string) {
    // Deleting the member also deletes their sessions, so they are signed out at once.
    const removed = await this.database.query(
      `DELETE FROM members WHERE email = $1 AND shop_id = $2 AND role = 'staff' RETURNING id`,
      [email.toLowerCase(), ownerShop(member)],
    );
    if (removed.length === 0) throw new BadRequestException('This person is not on your staff.');
  }
}

function ownerShop(member: Member): string {
  if (!member.shopId || member.role !== 'owner') {
    throw new ForbiddenException('Only the owner can change this.');
  }
  return member.shopId;
}
