/* Network only: never store authenticated pages, requests or care data. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", event => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(fetch(event.request).catch(() => new Response(`<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><title>CarePilot · Sin conexión</title><body style="margin:0;padding:48px 24px;background:#f7f8f2;color:#214b43;font:18px system-ui"><h1>Volvemos a conectar 🌿</h1><p>Tu círculo necesita internet para mostrar un plan actualizado.</p><button style="padding:16px;border:0;border-radius:16px;background:#1d6559;color:white;font:inherit" onclick="location.reload()">Reintentar</button></body></html>`, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } })));
});
