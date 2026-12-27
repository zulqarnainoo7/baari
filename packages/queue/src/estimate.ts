import { nowServing, waitingInOrder, type Queue, type QueueStatus } from './queue.js';

const MINUTE = 60_000;
const VISITS_TO_LOOK_AT = 10;
const VISITS_NEEDED = 3;

/** What everyone may see. It has numbers only, never names. */
export interface Board {
  status: QueueStatus;
  note: string | null;
  now: number | null;
  calledAt: number | null;
  waiting: number[];
  minutesEach: number;
}

export interface Place {
  isNow: boolean;
  /** People who are called before this one. Null when the ticket is not waiting. */
  ahead: number | null;
  /** Null during a break, because nobody knows when it ends. */
  minutes: number | null;
}

/**
 * How long one visit usually takes today.
 *
 * The median is used, not the average: one visit of two hours would make an average useless.
 */
export function typicalMinutes(queue: Queue): number {
  const visits = queue.tickets
    .filter((t) => t.state === 'done' && t.calledAt !== null && t.endedAt !== null)
    .sort((a, b) => b.endedAt! - a.endedAt!)
    .slice(0, VISITS_TO_LOOK_AT)
    .map((t) => (t.endedAt! - t.calledAt!) / MINUTE)
    .sort((a, b) => a - b);
  if (visits.length < VISITS_NEEDED) return queue.minutesEach;
  const middle = Math.floor(visits.length / 2);
  const median =
    visits.length % 2 === 1 ? visits[middle]! : (visits[middle - 1]! + visits[middle]!) / 2;
  return Math.max(1, Math.round(median));
}

export function toBoard(queue: Queue): Board {
  const current = nowServing(queue);
  return {
    status: queue.status,
    note: queue.note,
    now: current?.number ?? null,
    calledAt: current?.calledAt ?? null,
    waiting: waitingInOrder(queue).map((t) => t.number),
    minutesEach: typicalMinutes(queue),
  };
}

/** Each phone works out its own place, so the server sends the same message to everyone. */
export function findPlace(board: Board, number: number, now: number): Place {
  if (board.now === number) return { isNow: true, ahead: null, minutes: null };
  const index = board.waiting.indexOf(number);
  if (index === -1) return { isNow: false, ahead: null, minutes: null };
  if (board.status !== 'open') return { isNow: false, ahead: index, minutes: null };

  const elapsed = board.calledAt === null ? 0 : (now - board.calledAt) / MINUTE;
  const restOfCurrent = board.now === null ? 0 : Math.max(0, board.minutesEach - elapsed);
  return { isNow: false, ahead: index, minutes: index * board.minutesEach + restOfCurrent };
}

/** "About 25 minutes" is honest. "23 minutes" would promise something nobody can know. */
export function describeWait(minutes: number): string {
  if (minutes < 5) return 'Less than 5 minutes';
  const rounded = Math.round(minutes / 5) * 5;
  if (rounded < 60) return `About ${rounded} minutes`;
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  const hourText = hours === 1 ? '1 hour' : `${hours} hours`;
  return rest === 0 ? `About ${hourText}` : `About ${hourText} ${rest} minutes`;
}
