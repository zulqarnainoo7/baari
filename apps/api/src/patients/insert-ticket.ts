import type { Ticket } from '@baari/queue';
import type pg from 'pg';

export async function insertTicket(
  client: pg.PoolClient,
  dayId: string,
  ticket: Ticket,
  secretHash: string,
): Promise<void> {
  await client.query(
    `INSERT INTO tickets (day_id, secret_hash, number, name, position, joined_at)
     VALUES ($1, $2, $3, $4, $5, to_timestamp($6::float8 / 1000))`,
    [dayId, secretHash, ticket.number, ticket.name, ticket.position, ticket.joinedAt],
  );
}
