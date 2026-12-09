/* Önizleme: kurulan paketler tarayıcının önbelleğinde (Cache API) durur; bu işçi onları
   ./onizleme/<paket>/... adresinden sunar. Hiçbir şey sunucuya gitmez. */
const KASA = "dogem-onizleme";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || !u.pathname.includes("/onizleme/")) return;
  e.respondWith((async () => {
    const k = await caches.open(KASA);
    const r = await k.match(u.origin + u.pathname, { ignoreSearch: true });
    return r || new Response("Önizleme bulunamadı. Kitabı yeniden kurun.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  })());
});
