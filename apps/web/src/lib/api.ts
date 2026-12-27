import type { Api } from './api-contract';

export { ApiError } from './api-contract';
export type { ShopInput, Watcher } from './api-contract';

export const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Try again.';

export const IS_DEMO = import.meta.env.MODE === 'demo';

// Only the chosen one ends up in the finished website.
export const api: Api = IS_DEMO
  ? (await import('./api-demo')).demoApi
  : (await import('./api-http')).httpApi;
