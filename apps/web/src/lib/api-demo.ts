import {
  bringBack,
  callNext,
  close,
  type Desk,
  join,
  leave,
  type Me,
  pause,
  type PublicShop,
  type Queue,
  QueueError,
  resume,
  type Shop,
  toBoard,
} from '@baari/queue';
import { type Api, ApiError, type Watcher } from './api-contract';
import { sampleQueue } from './sample-queue';

/**
 * The online demo has no server. The same queue rules run in the browser instead, and the
 * browser's storage takes the place of the database. Tabs in one browser update each other.
 */
interface State {
  shop: Shop;
  queue: Queue | null;
  openedAt: number;
  secrets: Record<string, number>;
  staff: string[];
}

const KEY = 'baari-demo';
const fresh = (): State => ({
  shop: { code: 'DEMO22', name: 'Dr. Ahmed Clinic', minutesEach: 10, alertAhead: 3 },
  queue: sampleQueue(Date.now()),
  openedAt: Date.now() - 60 * 60_000,
  secrets: {},
  staff: ['reception@example.com'],
});

const listeners = new Set<() => void>();
window.addEventListener('storage', (event) => {
  if (event.key === KEY) listeners.forEach((tell) => tell());
});

function read(): State {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as State | null;
    // Start again after a few hours, so nobody finds a queue from last week.
    if (saved && Date.now() - saved.openedAt < 6 * 60 * 60_000) return saved;
  } catch {
    // Broken data is replaced below.
  }
  const state = fresh();
  localStorage.setItem(KEY, JSON.stringify(state));
  return state;
}

function change(work: (state: State) => State): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(work(read())));
  } catch (error) {
    throw error instanceof QueueError ? new ApiError(error.message, 409) : error;
  }
  listeners.forEach((tell) => tell());
}

async function changeQueue(work: (queue: Queue) => Queue): Promise<void> {
  change((state) => {
    if (!state.queue) throw new ApiError('The queue is closed.', 404);
    const queue = work(state.queue);
    return { ...state, queue: queue.status === 'closed' ? null : queue };
  });
}

function watch<T>(load: () => T, { onData, onConnection }: Watcher<T>): () => void {
  const tell = () => onData(load());
  listeners.add(tell);
  queueMicrotask(() => {
    onConnection(true);
    tell();
  });
  return () => listeners.delete(tell);
}

const me = (): Me => ({ email: 'demo@example.com', role: 'owner', shop: read().shop });
const desk = (): Desk => {
  const { shop, queue, openedAt } = read();
  return { shop, queue: queue && { ...queue, minutesEach: shop.minutesEach }, openedAt };
};
const publicShop = (): PublicShop => {
  const { queue } = desk();
  return { name: read().shop.name, board: queue && toBoard(queue) };
};

function numberOf(secret: string): number {
  const number = read().secrets[secret];
  if (!number) throw new ApiError('This token does not exist.', 404);
  return number;
}

export const demoApi: Api = {
  me: async () => me(),
  sendCode: async () => {},
  verify: async () => me(),
  signOut: async () => {},

  createShop: async () => me(),
  updateShop: async (shop) => {
    change((state) => ({ ...state, shop: { ...state.shop, ...shop } }));
    return me();
  },
  staff: async () => read().staff,
  addStaff: async (email) => change((s) => ({ ...s, staff: [...new Set([...s.staff, email])] })),
  removeStaff: async (email) =>
    change((s) => ({ ...s, staff: s.staff.filter((other) => other !== email) })),

  watchDesk: (watcher) => watch(desk, watcher),
  openDay: async () =>
    change((state) => ({
      ...state,
      openedAt: Date.now(),
      secrets: {},
      queue: { status: 'open', note: null, minutesEach: state.shop.minutesEach, tickets: [] },
    })),
  closeDay: () => changeQueue((queue) => close(queue, Date.now())),
  next: (seen, outcome) => changeQueue((queue) => callNext(queue, seen, outcome, Date.now())),
  bringBack: (number) => changeQueue((queue) => bringBack(queue, number)),
  pause: (note) => changeQueue((queue) => pause(queue, note || null)),
  resume: () => changeQueue(resume),
  addPerson: async (name) => {
    let number = 0;
    await changeQueue((queue) => {
      const joined = join(queue, name, Date.now());
      number = joined.ticket.number;
      return joined.queue;
    });
    return { number };
  },

  config: async () => ({ pushKey: null, canEmail: false }),
  shop: async () => publicShop(),
  watchShop: (_, watcher) => watch(publicShop, watcher),
  join: async (_, name) => {
    const { number } = await demoApi.addPerson(name);
    const secret = crypto.randomUUID();
    change((state) => ({ ...state, secrets: { ...state.secrets, [secret]: number } }));
    return { secret };
  },
  ticket: async (secret) => {
    const number = numberOf(secret);
    const { shop, queue } = read();
    const ticket = queue?.tickets.find((t) => t.number === number);
    return {
      shopCode: shop.code,
      shopName: shop.name,
      alertAhead: shop.alertAhead,
      number,
      name: ticket?.name ?? '',
      state: ticket?.state ?? 'left',
      hasPush: false,
      hasEmail: false,
    };
  },
  leave: (secret) => changeQueue((queue) => leave(queue, numberOf(secret), Date.now())),
  savePush: async () => {},
  saveEmail: async () => {},
};
