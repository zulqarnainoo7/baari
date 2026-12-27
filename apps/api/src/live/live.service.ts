import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import pg from 'pg';
import {
  catchError,
  EMPTY,
  filter,
  from,
  map,
  merge,
  Observable,
  of,
  Subject,
  switchMap,
  interval,
} from 'rxjs';
import { ENV, type Env } from '../config/env.js';

export interface LiveMessage {
  type: 'change' | 'ping';
  data: unknown;
}

const RETRY_MS = 2000;
const PING_MS = 25_000;

/**
 * Tells browsers that a queue changed.
 *
 * PostgreSQL passes the news on (LISTEN and NOTIFY), so it also works with several copies of
 * this server: whichever copy made the change, every copy hears about it.
 */
@Injectable()
export class LiveService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly log = new Logger('Live');
  private readonly changed = new Subject<string>();
  private readonly all = Symbol('all');
  private readonly reconnected = new Subject<symbol>();
  private client: pg.Client | null = null;
  private isStopping = false;

  constructor(@Inject(ENV) private readonly env: Env) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.listen();
  }

  async onApplicationShutdown(): Promise<void> {
    this.isStopping = true;
    this.changed.complete();
    this.reconnected.complete();
    await this.client?.end();
  }

  /** Sends the newest state now, and again after every change of this shop. */
  watch(shopId: string, load: () => Promise<unknown>): Observable<LiveMessage> {
    const changes = merge(
      of(null),
      this.changed.pipe(filter((id) => id === shopId)),
      // Something may have changed while we were not listening.
      this.reconnected,
    ).pipe(
      switchMap(() =>
        from(load()).pipe(
          catchError((error: unknown) => {
            this.log.warn(`An update could not be loaded: ${String(error)}`);
            return EMPTY;
          }),
        ),
      ),
      map((data): LiveMessage => ({ type: 'change', data: data as object })),
    );
    // Without regular traffic, many networks close a quiet connection.
    const pings = interval(PING_MS).pipe(map((): LiveMessage => ({ type: 'ping', data: '' })));
    return merge(changes, pings);
  }

  private async listen(): Promise<void> {
    const client = new pg.Client({ connectionString: this.env.DATABASE_URL });
    client.on('notification', (message) => this.changed.next(message.payload ?? ''));
    client.on('error', (error) => this.log.warn(error.message));
    client.on('end', () => {
      if (!this.isStopping) setTimeout(() => void this.retry(), RETRY_MS);
    });
    await client.connect();
    await client.query('LISTEN queue_changed');
    this.client = client;
  }

  private async retry(): Promise<void> {
    if (this.isStopping) return;
    try {
      await this.listen();
      this.reconnected.next(this.all);
    } catch {
      setTimeout(() => void this.retry(), RETRY_MS);
    }
  }
}
