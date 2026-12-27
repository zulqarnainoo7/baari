import { type Api, ApiError, type Watcher } from './api-contract';

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      ...(body !== undefined && {
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    });
  } catch {
    throw new ApiError('No connection. Check your internet and try again.', 0);
  }
  if (response.status === 204) return undefined as T;
  const data = (await response.json().catch(() => null)) as { message?: string } | null;
  if (response.ok) return data as T;
  const message = data?.message ?? 'The server is not answering. Try again in a minute.';
  throw new ApiError(message, response.status);
}

const RETRY_MS = 3000;
/** The server sends something every 25 seconds. A longer silence means the connection is dead. */
const SILENCE_MS = 60_000;

/**
 * Keeps a live connection. Browsers reconnect by themselves after a short break, but not after
 * an error page or when a phone was asleep, so those two cases are handled here.
 */
function watch<T>(path: string, { onData, onConnection }: Watcher<T>): () => void {
  let source: EventSource;
  let lastSign = Date.now();
  let retry: ReturnType<typeof setTimeout> | undefined;

  function connect() {
    clearTimeout(retry);
    source?.close();
    lastSign = Date.now();
    source = new EventSource(`/api${path}`);
    source.addEventListener('change', (event) => {
      lastSign = Date.now();
      onConnection(true);
      onData(JSON.parse((event as MessageEvent<string>).data) as T);
    });
    source.addEventListener('ping', () => {
      lastSign = Date.now();
      onConnection(true);
    });
    source.onerror = () => {
      onConnection(false);
      if (source.readyState === EventSource.CLOSED) retry = setTimeout(connect, RETRY_MS);
    };
  }

  function checkSilence() {
    if (document.visibilityState === 'visible' && Date.now() - lastSign > SILENCE_MS) {
      onConnection(false);
      connect();
    }
  }

  connect();
  const timer = setInterval(checkSilence, 10_000);
  document.addEventListener('visibilitychange', checkSilence);
  window.addEventListener('online', connect);
  return () => {
    clearInterval(timer);
    clearTimeout(retry);
    document.removeEventListener('visibilitychange', checkSilence);
    window.removeEventListener('online', connect);
    source.close();
  };
}

export const httpApi: Api = {
  me: () => request('/auth/me'),
  sendCode: (email) => request('/auth/code', 'POST', { email }),
  verify: (email, code) => request('/auth/verify', 'POST', { email, code }),
  signOut: () => request('/auth/sign-out', 'POST'),

  createShop: (shop) => request('/shop', 'POST', shop),
  updateShop: (shop) => request('/shop', 'PATCH', shop),
  staff: () => request('/shop/staff'),
  addStaff: (email) => request('/shop/staff', 'POST', { email }),
  removeStaff: (email) => request(`/shop/staff/${encodeURIComponent(email)}`, 'DELETE'),

  watchDesk: (watcher) => watch('/desk/live', watcher),
  openDay: () => request('/desk/open', 'POST'),
  closeDay: () => request('/desk/close', 'POST'),
  next: (seen, outcome) => request('/desk/next', 'POST', { seen, outcome }),
  bringBack: (number) => request('/desk/back', 'POST', { number }),
  pause: (note) => request('/desk/pause', 'POST', { note }),
  resume: () => request('/desk/resume', 'POST'),
  addPerson: (name) => request('/desk/add', 'POST', { name }),

  config: () => request('/config'),
  shop: (code) => request(`/shops/${encodeURIComponent(code)}`),
  watchShop: (code, watcher) => watch(`/shops/${encodeURIComponent(code)}/live`, watcher),
  join: (code, name) => request(`/shops/${encodeURIComponent(code)}/join`, 'POST', { name }),
  ticket: (secret) => request(`/tickets/${encodeURIComponent(secret)}`),
  leave: (secret) => request(`/tickets/${encodeURIComponent(secret)}/leave`, 'POST'),
  savePush: (secret, subscription) =>
    request(`/tickets/${encodeURIComponent(secret)}/push`, 'PUT', subscription),
  saveEmail: (secret, email) =>
    request(`/tickets/${encodeURIComponent(secret)}/email`, 'PUT', { email }),
};
