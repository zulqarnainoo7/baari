import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NestApplicationOptions } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import express, { type NextFunction, type Request, type Response } from 'express';
import { AppModule } from './app.module.js';
import { sameSiteOnly } from './common/same-site.js';
import type { Env } from './config/env.js';

const WEBSITE = fileURLToPath(new URL('../../web/dist/', import.meta.url));

const SECURITY_HEADERS = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; '),
  // A ticket address is private, so it must not be passed on to other websites.
  'Referrer-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
};

export async function createServer(env: Env, options: NestApplicationOptions = {}) {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.with(env), {
    abortOnError: false,
    // Live connections stay open for hours. Without this, the server could never stop.
    forceCloseConnections: true,
    ...options,
  });
  app.set('trust proxy', env.TRUST_PROXY);
  app.disable('x-powered-by');
  app.use((_: Request, response: Response, next: NextFunction) => {
    response.set(SECURITY_HEADERS);
    next();
  });
  app.use(sameSiteOnly(env.PUBLIC_URL));
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  // After "npm run build", one server delivers both the website and the API.
  if (existsSync(join(WEBSITE, 'index.html'))) serveWebsite(app);
  return app;
}

function serveWebsite(app: NestExpressApplication): void {
  app.use('/assets', express.static(join(WEBSITE, 'assets'), { immutable: true, maxAge: '1y' }));
  app.use(express.static(WEBSITE, { index: false }));
  app.use((request: Request, response: Response, next: NextFunction) => {
    const isPage = request.method === 'GET' && request.accepts('html');
    if (!isPage || request.path.startsWith('/api/')) return next();
    response.sendFile(join(WEBSITE, 'index.html'));
  });
}
