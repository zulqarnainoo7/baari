import { Inject, Injectable, Logger } from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';
import { DatabaseService } from '../database/database.service.js';
import { Mailer } from './mailer.js';
import { type Alert, Push, type Subscription } from './push.js';

interface Due {
  id: string;
  number: number;
  push: Subscription | null;
  email: string | null;
  shopName: string;
  shopCode: string;
  isNow: boolean;
}

@Injectable()
export class AlertsService {
  private readonly log = new Logger('Alerts');

  constructor(
    private readonly database: DatabaseService,
    private readonly push: Push,
    private readonly mailer: Mailer,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Runs after every change. It must never fail the action that caused it. */
  async sendDue(shopId: string): Promise<void> {
    try {
      const due = await this.claimDue(shopId);
      await Promise.all(due.map((ticket) => this.tell(ticket)));
    } catch (error) {
      this.log.error(`Alerts were not sent: ${String(error)}`);
    }
  }

  /**
   * Marks the tickets first and sends second. Two servers doing this at the same moment
   * cannot both claim a ticket, so nobody is alerted twice.
   */
  private claimDue(shopId: string): Promise<Due[]> {
    return this.database.query<Due>(
      `WITH line AS (
         SELECT t.id, t.state, s.alert_ahead, s.name AS shop_name, s.code AS shop_code,
                row_number() OVER (PARTITION BY t.state ORDER BY t.position) - 1 AS ahead
           FROM tickets t
           JOIN days d ON d.id = t.day_id AND d.status = 'open'
           JOIN shops s ON s.id = d.shop_id
          WHERE s.id = $1 AND t.state IN ('waiting', 'serving')
       )
       UPDATE tickets t
          SET alerted_soon = true, alerted_now = t.alerted_now OR line.state = 'serving'
         FROM line
        WHERE line.id = t.id
          AND (t.push IS NOT NULL OR t.email IS NOT NULL)
          AND ((line.state = 'serving' AND NOT t.alerted_now)
            OR (line.state = 'waiting' AND NOT t.alerted_soon AND line.ahead <= line.alert_ahead))
       RETURNING t.id, t.number, t.push, t.email, line.shop_name AS "shopName",
                 line.shop_code AS "shopCode", line.state = 'serving' AS "isNow"`,
      [shopId],
    );
  }

  private async tell(ticket: Due): Promise<void> {
    const alert: Alert = {
      title: ticket.isNow ? "It's your turn" : 'Your turn is close',
      body: ticket.isNow
        ? `Token ${ticket.number}: please go in now. ${ticket.shopName}`
        : `Token ${ticket.number}: please come back to ${ticket.shopName} now.`,
      // The private ticket address is not known here, because only its hash is stored.
      url: `${this.env.PUBLIC_URL}/q/${ticket.shopCode}`,
    };
    if (ticket.push) {
      try {
        const isWanted = await this.push.send(ticket.push, alert);
        if (!isWanted) {
          await this.database.query('UPDATE tickets SET push = NULL WHERE id = $1', [ticket.id]);
        }
      } catch (error) {
        this.log.warn(`Push failed for token ${ticket.number}: ${String(error)}`);
      }
    }
    if (ticket.email) {
      try {
        await this.mailer.send(ticket.email, alert.title, `${alert.body}\n\n${alert.url}`);
      } catch (error) {
        this.log.warn(`Email failed for token ${ticket.number}: ${String(error)}`);
      }
    }
  }
}
