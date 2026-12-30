// Local notifications only. Never cache requests or put customer details on the lock screen.
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const tab = tabs.find(client => client.url === event.notification.data?.source);
    if (tab) return tab.focus();
    return self.clients.openWindow("/shop");
  })());
});
