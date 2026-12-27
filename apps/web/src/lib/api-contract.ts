import type { Desk, Me, MyTicket, PublicConfig, PublicShop, Shop } from '@baari/queue';

export type ShopInput = Omit<Shop, 'code'>;

export interface Watcher<T> {
  onData: (data: T) => void;
  onConnection: (isOnline: boolean) => void;
}
type Stop = () => void;

/** Everything the pages can ask for. The real server and the online demo both offer exactly this. */
export interface Api {
  me(): Promise<Me>;
  sendCode(email: string): Promise<void>;
  verify(email: string, code: string): Promise<Me>;
  signOut(): Promise<void>;

  createShop(shop: ShopInput): Promise<Me>;
  updateShop(shop: ShopInput): Promise<Me>;
  staff(): Promise<string[]>;
  addStaff(email: string): Promise<void>;
  removeStaff(email: string): Promise<void>;

  watchDesk(watcher: Watcher<Desk>): Stop;
  openDay(): Promise<void>;
  closeDay(): Promise<void>;
  next(seen: number | null, outcome: 'done' | 'missed'): Promise<void>;
  bringBack(number: number): Promise<void>;
  pause(note: string): Promise<void>;
  resume(): Promise<void>;
  addPerson(name: string): Promise<{ number: number }>;

  config(): Promise<PublicConfig>;
  shop(code: string): Promise<PublicShop>;
  watchShop(code: string, watcher: Watcher<PublicShop>): Stop;
  join(code: string, name: string): Promise<{ secret: string }>;
  ticket(secret: string): Promise<MyTicket>;
  leave(secret: string): Promise<void>;
  savePush(secret: string, subscription: PushSubscriptionJSON): Promise<void>;
  saveEmail(secret: string, email: string): Promise<void>;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
