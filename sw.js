// sw.js - Service Worker for Web Push
self.addEventListener('push', function(event) {
  if (event.data) {
    const data = event.data.json();
    
    const options = {
      body: data.body,
      icon: data.icon || 'https://ui-avatars.com/api/?name=User&background=2AABEE&color=fff',
      badge: 'https://ui-avatars.com/api/?name=U&background=2AABEE&color=fff',
      vibrate: [200, 100, 200],
      data: {
        dateOfArrival: Date.now(),
        primaryKey: '1'
      }
    };
    
    // Notification show karo
    event.waitUntil(
      self.registration.showNotification(data.title, options)
    );
  }
});

// Notification pe click karne par website open ho
self.addEventListener('notificationclick', function(event) {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window' }).then(windowClients => {
      // Agar tab already open hai to focus karo
      for (let i = 0; i < windowClients.length; i++) {
        let client = windowClients[i];
        if (client.url === '/' && 'focus' in client) {
          return client.focus();
        }
      }
      // Nahi to naya tab open karo
      if (clients.openWindow) {
        return clients.openWindow('/chat');
      }
    })
  );
});
