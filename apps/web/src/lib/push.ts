export type PushSupport = 'ready' | 'blocked' | 'needs-install' | 'none';

export function pushSupport(): PushSupport {
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) {
    return Notification.permission === 'denied' ? 'blocked' : 'ready';
  }
  // An iPhone allows alerts only after the page is added to the home screen.
  const isApple = /iPhone|iPad/.test(navigator.userAgent);
  return isApple ? 'needs-install' : 'none';
}

/** Asks for permission. Returns null when the person says no. */
export async function subscribe(publicKey: string): Promise<PushSubscriptionJSON | null> {
  if ((await Notification.requestPermission()) !== 'granted') return null;
  await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
  const { pushManager } = await navigator.serviceWorker.ready;
  const existing = await pushManager.getSubscription();
  // An old subscription may belong to a different server key.
  if (existing) await existing.unsubscribe();
  const subscription = await pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: publicKey,
  });
  const { endpoint, keys } = subscription.toJSON();
  return { endpoint, keys };
}
