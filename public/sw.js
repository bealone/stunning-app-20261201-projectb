// عامل الخدمة — يستقبل الإشعارات حتى لو الموقع مقفول أو الشاشة مقفولة
// ويشغّل صوت رنين عالي متكرر لحد ما المستخدم يدوس على الإشعار

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// استقبال إشعار من السيرفر
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: "بيرجو", body: event.data ? event.data.text() : "" };
  }

  const title = data.title || "بيرجو";
  const body = data.body || "عندك إشعار جديد";
  const url = data.url || "/portal";
  const tag = data.tag || "birgo-alert";

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/og-preview.png",
      badge: "/og-preview.png",
      tag,
      renotify: true,
      requireInteraction: true,
      vibrate: [500, 200, 500, 200, 500, 200, 500],
      silent: false,
      data: { url },
      actions: [{ action: "open", title: "فتح" }],
    }),
  );
});

// الضغط على الإشعار — يفتح الطلب أو المحادثة
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/portal";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) {
            client.navigate(target);
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(target);
        }
      }),
  );
});
