import type { Board } from './estimate.js';
import type { Queue, TicketState } from './queue.js';

/** The shapes that travel between the API and the website. Both sides import them from here. */

export interface Shop {
  code: string;
  name: string;
  minutesEach: number;
  alertAhead: number;
}

export type Role = 'owner' | 'staff';

export interface Me {
  email: string;
  role: Role;
  shop: Shop | null;
}

export interface Desk {
  shop: Shop;
  queue: Queue | null;
  openedAt: number | null;
}

export interface PublicShop {
  name: string;
  board: Board | null;
}

export interface MyTicket {
  shopCode: string;
  shopName: string;
  alertAhead: number;
  number: number;
  name: string;
  state: TicketState;
  hasPush: boolean;
  hasEmail: boolean;
}

export interface PublicConfig {
  /** Null when the owner of the server did not set up push keys. */
  pushKey: string | null;
  canEmail: boolean;
}
