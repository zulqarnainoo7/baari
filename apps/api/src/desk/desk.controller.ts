import { Body, Controller, Get, HttpCode, Post, Sse, UseGuards } from '@nestjs/common';
import {
  bringBack,
  callNext,
  close,
  type Desk,
  join,
  pause,
  resume,
  type Shop,
  type Ticket,
} from '@baari/queue';
import { z } from 'zod';
import { CurrentShop, SignedIn } from '../auth/auth.guard.js';
import { hash, newSecret } from '../common/secrets.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { DatabaseService } from '../database/database.service.js';
import { LiveService } from '../live/live.service.js';
import { insertTicket } from '../patients/insert-ticket.js';
import { nameField } from '../patients/patients.controller.js';
import { QueueStore } from '../shops/queue.store.js';

const nextSchema = z.object({
  seen: z.number().int().nullable(),
  outcome: z.enum(['done', 'missed']),
});
const pauseSchema = z.object({ note: z.string().trim().max(100) });
const numberSchema = z.object({ number: z.number().int() });
const nameSchema = z.object({ name: nameField });

/** Everything the person at the reception can do. */
@Controller('desk')
@UseGuards(SignedIn)
export class DeskController {
  constructor(
    private readonly store: QueueStore,
    private readonly live: LiveService,
    private readonly database: DatabaseService,
  ) {}

  @Get()
  async show(@CurrentShop() shopId: string): Promise<Desk> {
    const [shop] = await this.database.query<Shop>(
      `SELECT code, name, minutes_each AS "minutesEach", alert_ahead AS "alertAhead"
         FROM shops WHERE id = $1`,
      [shopId],
    );
    const day = await this.store.current(shopId);
    return { shop: shop!, queue: day?.queue ?? null, openedAt: day?.openedAt ?? null };
  }

  @Sse('live')
  watch(@CurrentShop() shopId: string) {
    return this.live.watch(shopId, () => this.show(shopId));
  }

  @Post('open')
  @HttpCode(204)
  open(@CurrentShop() shopId: string) {
    return this.store.open(shopId);
  }

  @Post('next')
  @HttpCode(204)
  next(
    @CurrentShop() shopId: string,
    @Body(new ZodPipe(nextSchema)) { seen, outcome }: z.infer<typeof nextSchema>,
  ) {
    return this.store.change(shopId, (queue) => callNext(queue, seen, outcome, Date.now()));
  }

  @Post('back')
  @HttpCode(204)
  back(@CurrentShop() shopId: string, @Body(new ZodPipe(numberSchema)) body: { number: number }) {
    return this.store.change(shopId, (queue) => bringBack(queue, body.number));
  }

  @Post('pause')
  @HttpCode(204)
  pause(@CurrentShop() shopId: string, @Body(new ZodPipe(pauseSchema)) body: { note: string }) {
    return this.store.change(shopId, (queue) => pause(queue, body.note || null));
  }

  @Post('resume')
  @HttpCode(204)
  resume(@CurrentShop() shopId: string) {
    return this.store.change(shopId, resume);
  }

  @Post('close')
  @HttpCode(204)
  close(@CurrentShop() shopId: string) {
    return this.store.change(shopId, (queue) => close(queue, Date.now()));
  }

  /** For people without a phone. The receptionist writes the number on paper. */
  @Post('add')
  @HttpCode(200)
  async add(@CurrentShop() shopId: string, @Body(new ZodPipe(nameSchema)) body: { name: string }) {
    let ticket: Ticket | undefined;
    await this.store.change(
      shopId,
      (queue) => {
        const joined = join(queue, body.name, Date.now());
        ticket = joined.ticket;
        return joined.queue;
      },
      (client, day) => insertTicket(client, day.id, ticket!, hash(newSecret())),
    );
    return { number: ticket!.number };
  }
}
