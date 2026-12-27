export type TicketState = 'waiting' | 'serving' | 'done' | 'missed' | 'left';
export type QueueStatus = 'open' | 'paused' | 'closed';

export interface Ticket {
  number: number;
  name: string;
  state: TicketState;
  /** Decides the order. It equals the number until a missed person is brought back. */
  position: number;
  /** All times are milliseconds since 1970, so the server and the browser agree. */
  joinedAt: number;
  calledAt: number | null;
  endedAt: number | null;
}

export interface Queue {
  status: QueueStatus;
  /** Shown to everyone during a break, for example "Back at 2:30". */
  note: string | null;
  /** The shop's own guess, used until there are enough real visits to measure. */
  minutesEach: number;
  tickets: Ticket[];
}

/** The action is not possible. The message is written for the person using the app. */
export class QueueError extends Error {}

export const waitingInOrder = (queue: Queue): Ticket[] =>
  queue.tickets.filter((t) => t.state === 'waiting').sort((a, b) => a.position - b.position);

export const nowServing = (queue: Queue): Ticket | null =>
  queue.tickets.find((t) => t.state === 'serving') ?? null;

function change(queue: Queue, number: number, changes: Partial<Ticket>): Queue {
  return {
    ...queue,
    tickets: queue.tickets.map((t) => (t.number === number ? { ...t, ...changes } : t)),
  };
}

function find(queue: Queue, number: number): Ticket {
  const ticket = queue.tickets.find((t) => t.number === number);
  if (!ticket) throw new QueueError(`There is no token ${number} today.`);
  return ticket;
}

export function join(queue: Queue, name: string, now: number): { queue: Queue; ticket: Ticket } {
  if (queue.status === 'closed') throw new QueueError('The queue is closed.');
  const number = Math.max(0, ...queue.tickets.map((t) => t.number)) + 1;
  const ticket: Ticket = {
    number,
    name,
    state: 'waiting',
    position: number,
    joinedAt: now,
    calledAt: null,
    endedAt: null,
  };
  return { queue: { ...queue, tickets: [...queue.tickets, ticket] }, ticket };
}

/**
 * Ends the current visit and calls the next person.
 *
 * `seen` is the number that was on the staff member's screen. If two people press the button
 * at once, or one person presses it twice, the second press is refused instead of skipping someone.
 */
export function callNext(
  queue: Queue,
  seen: number | null,
  outcome: 'done' | 'missed',
  now: number,
): Queue {
  if (queue.status !== 'open') throw new QueueError('Continue the queue before you call anyone.');
  const current = nowServing(queue);
  if ((current?.number ?? null) !== seen) {
    throw new QueueError('The queue already moved. Check the number and try again.');
  }
  const next = waitingInOrder(queue)[0];
  if (!current && !next) throw new QueueError('Nobody is waiting.');

  let result = queue;
  if (current) result = change(result, current.number, { state: outcome, endedAt: now });
  if (next) result = change(result, next.number, { state: 'serving', calledAt: now });
  return result;
}

/** Puts a missed or wrongly finished person at the front, so they are called next. */
export function bringBack(queue: Queue, number: number): Queue {
  const ticket = find(queue, number);
  if (ticket.state !== 'missed' && ticket.state !== 'done') {
    throw new QueueError(`Token ${number} is already in the queue or has left.`);
  }
  const first = waitingInOrder(queue)[0]?.position ?? ticket.position;
  return change(queue, number, {
    state: 'waiting',
    position: Math.min(first, ticket.position) - 1,
    calledAt: null,
    endedAt: null,
  });
}

export function leave(queue: Queue, number: number, now: number): Queue {
  if (find(queue, number).state !== 'waiting') {
    throw new QueueError('This token is no longer waiting.');
  }
  return change(queue, number, { state: 'left', endedAt: now });
}

export function pause(queue: Queue, note: string | null): Queue {
  if (queue.status !== 'open') throw new QueueError('The queue is not open.');
  return { ...queue, status: 'paused', note };
}

export function resume(queue: Queue): Queue {
  if (queue.status !== 'paused') throw new QueueError('The queue is not on a break.');
  return { ...queue, status: 'open', note: null };
}

/** Closing also ends every ticket, so nobody is left waiting for a queue that stopped. */
export function close(queue: Queue, now: number): Queue {
  return {
    ...queue,
    status: 'closed',
    note: null,
    tickets: queue.tickets.map((t) => {
      if (t.state === 'waiting') return { ...t, state: 'left', endedAt: now };
      if (t.state === 'serving') return { ...t, state: 'done', endedAt: now };
      return t;
    }),
  };
}
