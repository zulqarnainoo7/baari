import { Inject, Injectable } from '@nestjs/common';
import webpush from 'web-push';
import { z } from 'zod';
import { ENV, type Env } from '../config/env.js';

/**
 * A browser tells us which address to send its alerts to. Without this list, someone could
 * send any address and make our server call machines inside its own network.
 */
const PUSH_SERVICES =
  /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;

function isPushService(value: string): boolean {
  const url = new URL(value);
  return url.protocol === 'https:' && url.port === '' && PUSH_SERVICES.test(url.hostname);
}

export const subscriptionSchema = z.object({
  endpoint: z.url().max(1000).refine(isPushService, 'This is not a known push service.'),
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
});
export type Subscription = z.infer<typeof subscriptionSchema>;

export interface Alert {
  title: string;
  body: string;
  url: string;
}

@Injectable()
export class Push {
  readonly publicKey: string | null;

  constructor(@Inject(ENV) env: Env) {
    this.publicKey = env.VAPID_PRIVATE_KEY && env.VAPID_PUBLIC_KEY ? env.VAPID_PUBLIC_KEY : null;
    if (this.publicKey) {
      // Push services want a way to reach the sender. Apple refuses a localhost address.
      const contact = env.PUBLIC_URL.startsWith('https://')
        ? env.PUBLIC_URL
        : 'mailto:baari@example.com';
      webpush.setVapidDetails(contact, this.publicKey, env.VAPID_PRIVATE_KEY);
    }
  }

  /** Returns false when the browser no longer wants alerts. */
  async send(subscription: Subscription, alert: Alert): Promise<boolean> {
    try {
      await webpush.sendNotification(subscription, JSON.stringify(alert), {
        TTL: 600,
        urgency: 'high',
        timeout: 10_000,
      });
      return true;
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) return false;
      throw error;
    }
  }
}
