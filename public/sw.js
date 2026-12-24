/*
 * TiiBnTick — service worker (fichiers statiques et page de repli).
 *
 * Gère uniquement ce qui n'est PAS personnel : scripts et feuilles de style de l'application, images et logos, et une
 * page de repli quand on ouvre l'application sans réseau. Aucune réponse de l'API (/api/**) ni aucune page rendue pour
 * une personne ne passe par ce cache : les données d'une personne restent dans l'application, isolées par personne et
 * purgées à la déconnexion.
 */
const VERSION = "v1";
const STATIC = `tnt-static-${VERSION}`;
const PAGES = `tnt-pages-${VERSION}`;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(PAGES).then((c) => c.add(new Request("/offline.html", { cache: "reload" }))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keep = new Set([STATIC, PAGES]);
    for (const name of await caches.keys()) if (name.startsWith("tnt-") && !keep.has(name)) await caches.delete(name);
    await self.clients.claim();
  })());
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;

  if (path.startsWith("/api/")) return; // jamais de cache sur l'API
  if (path.startsWith("/brand/") || path.startsWith("/images/") || path.startsWith("/icons/") || path.startsWith("/_next/static/")) {
    return void event.respondWith(cacheFirst(request, STATIC).catch(() => new Response("", { status: 504 })));
  }
  // Ouverture de l'application sans réseau : page de repli (l'application reprendra dès que le réseau revient).
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(async () => (await caches.match("/offline.html")) || new Response("Hors ligne", { status: 503 })));
  }
});

// Déconnexion : rien de personnel n'est gardé ici ; on vide quand même le cache statique si l'application le demande.
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "purge") event.waitUntil(caches.delete(STATIC));
});
