import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Stops one address from sending too many requests.
 * It counts in memory, so with several servers each one would count separately.
 */
export class Limiter {
  private readonly hits = new Map<string, { count: number; resetsAt: number }>();

  constructor(
    private readonly max: number,
    private readonly minutes: number,
  ) {}

  check(key: string, now = Date.now()): void {
    if (this.hits.size > 5000) this.forgetOld(now);
    const entry = this.hits.get(key);
    if (!entry || entry.resetsAt <= now) {
      this.hits.set(key, { count: 1, resetsAt: now + this.minutes * 60_000 });
      return;
    }
    entry.count += 1;
    if (entry.count > this.max) {
      throw new HttpException(
        'Too many tries. Wait a few minutes and try again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private forgetOld(now: number): void {
    for (const [key, entry] of this.hits) if (entry.resetsAt <= now) this.hits.delete(key);
  }
}
