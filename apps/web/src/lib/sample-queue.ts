import { callNext, join, type Queue } from '@baari/queue';

const NAMES = [
  ...['Hina', 'Bilal', 'Ayesha', 'Usman', 'Maryam', 'Kashif', 'Nida', 'Faisal', 'Rabia'],
  ...['Imran', 'Zara', 'Sara', 'Tariq', 'Amna', 'Hamza', 'Iqra'],
];

/** A busy morning with invented names: token 5 is with the doctor and the rest are waiting. */
export function sampleQueue(now: number): Queue {
  const minute = 60_000;
  let queue: Queue = { status: 'open', note: null, minutesEach: 10, tickets: [] };
  for (const [i, name] of NAMES.entries()) {
    queue = join(queue, name, now - (60 - i) * minute).queue;
  }
  queue = callNext(queue, null, 'done', now - 40 * minute);
  for (const [seen, minutesAgo] of [30, 21, 12, 3].entries()) {
    queue = callNext(queue, seen + 1, 'done', now - minutesAgo * minute);
  }
  return queue;
}
