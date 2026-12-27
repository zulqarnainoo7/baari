import {
  Body,
  Controller,
  Get,
  HttpCode,
  Ip,
  NotFoundException,
  Param,
  Post,
  Put,
  Sse,
} from '@nestjs/common';
import {
  join,
  leave,
  type MyTicket,
  type PublicConfig,
  type PublicShop,
  type Ticket,
  toBoard,
} from '@baari/queue';
import { z } from 'zod';
import { emailField } from '../auth/auth.controller.js';
import { Limiter } from '../common/limiter.js';
import { hash, newSecret } from '../common/secrets.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { DatabaseService } from '../database/database.service.js';
import { LiveService } from '../live/live.service.js';
import { AlertsService } from '../notify/alerts.service.js';
import { Mailer } from '../notify/mailer.js';
import { Push, type Subscription, subscriptionSchema } from '../notify/push.js';
import { QueueStore } from '../shops/queue.store.js';
import { insertTicket } from './insert-ticket.js';

export const nameField = z.string().trim().min(1, 'Enter a first name.').max(40);
const joinSchema = z.object({ name: nameField });
const emailSchema = z.object({ email: emailField });

interface ShopRow {
  id: string;
  name: string;
}

/** Everything a visitor can do without an account. */
@Controller()
export class PatientsController {
  // Generous, because everyone in a waiting room may share one Wi-Fi address.
  private readonly joinLimit = new Limiter(60, 10);
  private readonly emailLimit = new Limiter(20, 60);

  constructor(
    private readonly database: DatabaseService,
    private readonly store: QueueStore,
    private readonly live: LiveService,
    private readonly alerts: AlertsService,
    private readonly push: Push,
    private readonly mailer: Mailer,
  ) {}

  @Get('config')
  config(): PublicConfig {
    return { pushKey: this.push.publicKey, canEmail: this.mailer.isReal };
  }

  @Get('shops/:code')
  async shop(@Param('code') code: string): Promise<PublicShop> {
    return this.describe(await this.findShop(code));
  }

  @Sse('shops/:code/live')
  async watch(@Param('code') code: string) {
    const shop = await this.findShop(code);
    return this.live.watch(shop.id, () => this.describe(shop));
  }

  @Post('shops/:code/join')
  @HttpCode(200)
  async join(
    @Param('code') code: string,
    @Body(new ZodPipe(joinSchema)) body: { name: string },
    @Ip() ip: string,
  ) {
    this.joinLimit.check(ip);
    const shop = await this.findShop(code);
    const secret = newSecret();
    let ticket: Ticket | undefined;
    await this.store.change(
      shop.id,
      (queue) => {
        const joined = join(queue, body.name, Date.now());
        ticket = joined.ticket;
        return joined.queue;
      },
      (client, day) => insertTicket(client, day.id, ticket!, hash(secret)),
    );
    return { secret };
  }

  @Get('tickets/:secret')
  async ticket(@Param('secret') secret: string): Promise<MyTicket> {
    const { shopId: _, ...ticket } = await this.findTicket(secret);
    return ticket;
  }

  @Post('tickets/:secret/leave')
  @HttpCode(204)
  async leave(@Param('secret') secret: string) {
    const { shopId, number } = await this.findTicket(secret);
    await this.store.change(shopId, (queue) => leave(queue, number, Date.now()));
  }

  @Put('tickets/:secret/push')
  @HttpCode(204)
  async savePush(
    @Param('secret') secret: string,
    @Body(new ZodPipe(subscriptionSchema)) subscription: Subscription,
  ) {
    await this.saveContact(secret, 'push', JSON.stringify(subscription));
  }

  @Put('tickets/:secret/email')
  @HttpCode(204)
  async saveEmail(
    @Param('secret') secret: string,
    @Body(new ZodPipe(emailSchema)) body: { email: string },
    @Ip() ip: string,
  ) {
    this.emailLimit.check(ip);
    await this.saveContact(secret, 'email', body.email);
  }

  private async saveContact(secret: string, column: 'push' | 'email', value: string) {
    const { shopId } = await this.findTicket(secret);
    await this.database.query(
      `UPDATE tickets SET ${column} = $2
        WHERE secret_hash = $1 AND state IN ('waiting', 'serving')`,
      [hash(secret), value],
    );
    // Their turn may already be close.
    void this.alerts.sendDue(shopId);
  }

  private async findShop(code: string): Promise<ShopRow> {
    const [shop] = await this.database.query<ShopRow>(
      'SELECT id, name FROM shops WHERE code = $1',
      [code.toUpperCase()],
    );
    if (!shop) throw new NotFoundException('There is no shop with this code.');
    return shop;
  }

  private async describe(shop: ShopRow): Promise<PublicShop> {
    const day = await this.store.current(shop.id);
    return { name: shop.name, board: day ? toBoard(day.queue) : null };
  }

  private async findTicket(secret: string): Promise<MyTicket & { shopId: string }> {
    const [ticket] = await this.database.query<MyTicket & { shopId: string }>(
      `SELECT s.id AS "shopId", s.code AS "shopCode", s.name AS "shopName",
              s.alert_ahead AS "alertAhead", t.number, t.name, t.state,
              t.push IS NOT NULL AS "hasPush", t.email IS NOT NULL AS "hasEmail"
         FROM tickets t JOIN days d ON d.id = t.day_id JOIN shops s ON s.id = d.shop_id
        WHERE t.secret_hash = $1`,
      [hash(secret)],
    );
    if (!ticket) throw new NotFoundException('This token does not exist.');
    return ticket;
  }
}
