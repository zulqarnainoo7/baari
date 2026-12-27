import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { loadEnv } from './config/env.js';
import { createServer } from './server.js';

async function start(): Promise<void> {
  const env = loadEnv();
  const app = await createServer(env);
  // In development only this computer can connect. A hosting service needs to reach the app.
  await app.listen(env.PORT, env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1');
  new Logger('Baari').log(`Ready. Open ${env.PUBLIC_URL}`);
}

start().catch((error: unknown) => {
  const { message, code } = error as Error & { code?: string };
  const hints: Record<string, string> = {
    ECONNREFUSED: 'PostgreSQL is not running, or DATABASE_URL in .env is wrong.',
    '28P01': 'The PostgreSQL password in DATABASE_URL is wrong.',
    '3D000': 'The database does not exist yet. Run: npm run setup',
    EADDRINUSE: 'Another program already uses this port. Stop it, or change PORT in .env.',
  };
  console.error(`\nBaari could not start.\n${hints[code ?? ''] ?? message}\n`);
  process.exit(1);
});
