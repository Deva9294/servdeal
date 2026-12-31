/* ServDeal Firebase Cloud Messaging service worker. Keep this file at the site root. */
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyDNNAV9qshrFXPQUdxkvsATkSMTf1u4P1I',
  authDomain: 'servdeal-production-a5083.firebaseapp.com',
  projectId: 'servdeal-production-a5083',
  storageBucket: 'servdeal-production-a5083.firebasestorage.app',
  messagingSenderId: '462485242766',
  appId: '1:462485242766:web:f8dc1f5ad56b3e857d9adf',
});

const messaging = firebase.messaging();
messaging.onBackgroundMessage((payload) => {
  const data = payload.data || {};
  const title = data.title || payload.notification?.title || 'ServDeal';
  const options = {
    body: data.body || payload.notification?.body || 'You have a new update.',
    icon: '/servdeal-logo.jpg?v=20261231-2',
    badge: '/servdeal-logo.jpg?v=20261231-2',
    image: data.image || undefined,
    tag: data.notificationId || 'servdeal-update',
    data: { link: data.link || '/' },
  };
  self.registration.showNotification(title, options);
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const link = event.notification.data?.link || '/';
  event.waitUntil((async () => {
    const target = new URL(link, self.location.origin).href;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(self.location.origin) && 'focus' in client) {
        await client.navigate(target);
        return client.focus();
      }
    }
    return self.clients.openWindow(target);
  })());
});
