import { Injectable, NotFoundException } from '@nestjs/common';
import { type Queue, type QueueStatus, type Ticket } from '@baari/queue';
import type pg from 'pg';
import { DatabaseService } from '../database/database.service.js';
import { AlertsService } from '../notify/alerts.service.js';

export interface Day {
  id: string;
  openedAt: number;
  queue: Queue;
}

const ms = (column: string) => `(extract(epoch FROM ${column}) * 1000)::float8`;

const TICKET_COLUMNS = `number, name, state, position, ${ms('joined_at')} AS "joinedAt",
  ${ms('called_at')} AS "calledAt", ${ms('ended_at')} AS "endedAt"`;

/** Loads a queue, lets the pure rules change it, and saves the difference. */
@Injectable()
export class QueueStore {
  constructor(
    private readonly database: DatabaseService,
    private readonly alerts: AlertsService,
  ) {}

  /** The queue that is running now, or null when the shop is closed. */
  async current(shopId: string): Promise<Day | null> {
    return this.database.transaction((client) => this.load(client, shopId, false));
  }

  async open(shopId: string): Promise<void> {
    await this.database.transaction(async (client) => {
      await client.query(
        `INSERT INTO days (shop_id) VALUES ($1)
         ON CONFLICT (shop_id) WHERE status <> 'closed' DO NOTHING`,
        [shopId],
      );
      await this.announce(client, shopId);
    });
  }

  /**
   * `work` gets the newest queue and returns the changed one. The row lock makes everyone else
   * wait until this change is saved, so two people never get the same number.
   */
  async change(
    shopId: string,
    work: (queue: Queue) => Queue,
    alsoSave?: (client: pg.PoolClient, day: Day) => Promise<void>,
  ): Promise<void> {
    await this.database.transaction(async (client) => {
      const day = await this.load(client, shopId, true);
      if (!day) throw new NotFoundException('The queue is closed.');
      const queue = work(day.queue);
      await this.save(client, day, queue);
      await alsoSave?.(client, { ...day, queue });
      await this.announce(client, shopId);
    });
    // Not awaited: a slow email server must not slow down the receptionist.
    void this.alerts.sendDue(shopId);
  }

  private async load(client: pg.PoolClient, shopId: string, lock: boolean): Promise<Day | null> {
    const days = await client.query<{
      id: string;
      openedAt: number;
      status: QueueStatus;
      note: string | null;
      minutesEach: number;
    }>(
      `SELECT d.id, ${ms('d.opened_at')} AS "openedAt", d.status, d.note,
              s.minutes_each AS "minutesEach"
         FROM days d JOIN shops s ON s.id = d.shop_id
        WHERE d.shop_id = $1 AND d.status <> 'closed'
        FOR ${lock ? 'UPDATE' : 'SHARE'} OF d`,
      [shopId],
    );
    const day = days.rows[0];
    if (!day) return null;
    const tickets = await client.query<Ticket>(
      `SELECT ${TICKET_COLUMNS} FROM tickets WHERE day_id = $1 ORDER BY number`,
      [day.id],
    );
    const { id, openedAt, status, note, minutesEach } = day;
    return { id, openedAt, queue: { status, note, minutesEach, tickets: tickets.rows } };
  }

  private async save(client: pg.PoolClient, day: Day, queue: Queue): Promise<void> {
    const isClosed = queue.status === 'closed';
    if (queue.status !== day.queue.status || queue.note !== day.queue.note) {
      await client.query(
        `UPDATE days SET status = $2, note = $3, closed_at = CASE WHEN $4 THEN now() END
          WHERE id = $1`,
        [day.id, queue.status, queue.note, isClosed],
      );
    }
    const before = new Map(day.queue.tickets.map((ticket) => [ticket.number, ticket]));
    const changed = queue.tickets
      .filter((ticket) => before.has(ticket.number) && before.get(ticket.number) !== ticket)
      // The person being served must be ended before the next one starts.
      .sort((a, b) => Number(a.state === 'serving') - Number(b.state === 'serving'));

    for (const ticket of changed) {
      await client.query(
        `UPDATE tickets
            SET state = $3, position = $4, called_at = to_timestamp($5::float8 / 1000),
                ended_at = to_timestamp($6::float8 / 1000),
                alerted_now = alerted_now AND $3 <> 'waiting'
          WHERE day_id = $1 AND number = $2`,
        [day.id, ticket.number, ticket.state, ticket.position, ticket.calledAt, ticket.endedAt],
      );
    }
    if (isClosed) {
      // Yesterday's names and addresses are of no use to anyone, so they are not kept.
      await client.query(
        `UPDATE tickets SET name = '', push = NULL, email = NULL WHERE day_id = $1`,
        [day.id],
      );
    }
  }

  /** Sent by PostgreSQL only when the transaction succeeds. */
  private async announce(client: pg.PoolClient, shopId: string): Promise<void> {
    await client.query(`SELECT pg_notify('queue_changed', $1)`, [shopId]);
  }
}
