// Shows an alert when the server sends one, even if the page is closed.
self.addEventListener('push', (event) => {
  const { title, body, url } = event.data.json();
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: 'icon-192.png',
      tag: 'baari-turn',
      renotify: true,
      requireInteraction: true,
      vibrate: [300, 100, 300],
      data: { url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const pages = await self.clients.matchAll({ type: 'window' });
      // Go back to the open ticket instead of opening the same page again.
      const open = pages.find((page) => /\/(t|q)\//.test(new URL(page.url).pathname));
      if (open) return open.focus();
      return self.clients.openWindow(event.notification.data.url);
    })(),
  );
});
