import { describe, expect, it } from 'vitest';
import {
  bringBack,
  callNext,
  close,
  describeWait,
  findPlace,
  join,
  leave,
  nowServing,
  pause,
  resume,
  toBoard,
  typicalMinutes,
  type Queue,
} from '../src/index.js';

const MINUTE = 60_000;
const empty: Queue = { status: 'open', note: null, minutesEach: 10, tickets: [] };

function queueOf(count: number): Queue {
  let queue = empty;
  for (let i = 0; i < count; i += 1) queue = join(queue, `Person ${i + 1}`, 0).queue;
  return queue;
}

describe('joining and calling', () => {
  it('gives numbers in order and never reuses one', () => {
    const left = leave(queueOf(3), 3, 1);
    expect(join(left, 'Late', 2).ticket.number).toBe(4);
  });

  it('calls people in order and ends the visit before', () => {
    let queue = callNext(queueOf(2), null, 'done', 0);
    expect(nowServing(queue)?.number).toBe(1);
    queue = callNext(queue, 1, 'done', MINUTE);
    expect(nowServing(queue)?.number).toBe(2);
    expect(queue.tickets[0]).toMatchObject({ state: 'done', endedAt: MINUTE });
  });

  it('refuses a second press of the same button', () => {
    const queue = callNext(queueOf(3), null, 'done', 0);
    const moved = callNext(queue, 1, 'done', 1);
    expect(() => callNext(moved, 1, 'done', 2)).toThrow('already moved');
  });

  it('finishes the last person and then says nobody is waiting', () => {
    let queue = callNext(queueOf(1), null, 'done', 0);
    queue = callNext(queue, 1, 'done', 1);
    expect(nowServing(queue)).toBeNull();
    expect(() => callNext(queue, null, 'done', 2)).toThrow('Nobody is waiting');
  });

  it('skips someone who left', () => {
    let queue = leave(queueOf(3), 2, 0);
    queue = callNext(queue, null, 'done', 0);
    expect(nowServing(callNext(queue, 1, 'done', 1))?.number).toBe(3);
  });

  it('puts a missed person at the front when they come back', () => {
    let queue = callNext(queueOf(4), null, 'done', 0);
    queue = callNext(queue, 1, 'missed', 1);
    queue = bringBack(queue, 1);
    expect(toBoard(queue)).toMatchObject({ now: 2, waiting: [1, 3, 4] });
    expect(() => bringBack(queue, 1)).toThrow();
  });

  it('puts two returned people in front of everyone, latest first', () => {
    let queue = callNext(queueOf(4), null, 'done', 0);
    queue = callNext(queue, 1, 'missed', 1);
    queue = callNext(queue, 2, 'missed', 2);
    expect(toBoard(bringBack(bringBack(queue, 1), 2)).waiting).toEqual([2, 1, 4]);
  });
});

describe('breaks and closing', () => {
  it('shows the note, allows joining, and blocks calling', () => {
    const queue = pause(queueOf(1), 'Back at 2:30');
    expect(toBoard(queue).note).toBe('Back at 2:30');
    expect(join(queue, 'New', 0).ticket.number).toBe(2);
    expect(() => callNext(queue, null, 'done', 0)).toThrow('Continue');
    expect(resume(queue)).toMatchObject({ status: 'open', note: null });
  });

  it('ends every ticket and refuses new people', () => {
    const queue = close(callNext(queueOf(3), null, 'done', 0), 5);
    expect(queue.tickets.map((t) => t.state)).toEqual(['done', 'left', 'left']);
    expect(() => join(queue, 'Late', 6)).toThrow('closed');
  });
});

describe('waiting time', () => {
  const visits = (...minutes: number[]): Queue => ({
    ...empty,
    tickets: minutes.map((length, i) => ({
      number: i + 1,
      name: '',
      state: 'done',
      position: i + 1,
      joinedAt: 0,
      calledAt: i * 1000,
      endedAt: i * 1000 + length * MINUTE,
    })),
  });

  it('uses the guess first, then real visits', () => {
    expect(typicalMinutes(visits(4, 4))).toBe(10);
    expect(typicalMinutes(visits(4, 6, 5))).toBe(5);
  });

  it('is not confused by one very long visit', () => {
    expect(typicalMinutes(visits(5, 5, 120, 5))).toBe(5);
  });

  it('counts the rest of the current visit', () => {
    const board = toBoard(callNext(queueOf(4), null, 'done', 0));
    expect(findPlace(board, 2, 4 * MINUTE)).toEqual({ isNow: false, ahead: 0, minutes: 6 });
    expect(findPlace(board, 4, 4 * MINUTE).minutes).toBe(26);
    expect(findPlace(board, 2, 60 * MINUTE).minutes).toBe(0);
    expect(findPlace(board, 1, 0).isNow).toBe(true);
    expect(findPlace(board, 99, 0).ahead).toBeNull();
  });

  it('makes no guess during a break', () => {
    expect(findPlace(toBoard(pause(queueOf(3), null)), 2, 0)).toMatchObject({
      ahead: 1,
      minutes: null,
    });
  });

  it('never sounds more exact than it is', () => {
    expect(describeWait(3)).toBe('Less than 5 minutes');
    expect(describeWait(23)).toBe('About 25 minutes');
    expect(describeWait(58)).toBe('About 1 hour');
    expect(describeWait(132)).toBe('About 2 hours 10 minutes');
  });

  it('does not put names on the public board', () => {
    expect(JSON.stringify(toBoard(queueOf(2)))).not.toContain('Person');
  });
});
