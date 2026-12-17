// No external imports or private configuration in the service worker.
self.addEventListener('push', event => {
  let info;
  try { info = event.data?.json()?.notification; } catch { return; }
  if (!info || typeof info.title !== 'string') return;
  event.waitUntil(self.registration.showNotification(info.title.slice(0,100),{
    body: typeof info.body === 'string' ? info.body.slice(0,300):'',
    tag:'nigeriapulse-notification',
  }));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil(self.clients.openWindow(new URL('/',self.location.origin).href));
});
