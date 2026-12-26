/* =============================================================
   Loup Garou — garde le site sur le téléphone pour jouer sans Internet.
   En ligne, la version du serveur passe toujours en premier ; la copie
   ne sert que si le réseau manque ou tarde trop.
   ============================================================= */
"use strict";
const CACHE = "loup-garou-v3";
const FILES = ["./", "index.html", "manifest.webmanifest", "css/fonts.css", "css/style.css",
  "js/config.js", "js/i18n.js", "js/texts.js", "js/lang/es.js", "js/lang/pt.js", "js/lang/it.js", "js/lang/de.js", "js/story.js", "js/roles.js", "js/engine.js",
  "js/audio.js", "js/net.js", "js/session.js", "js/qr.js", "js/extra.js", "js/local.js", "js/print.js", "js/app.js",
  "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png",
  ...[400, 500, 600, 700].map((w) => `fonts/space-grotesk-latin-${w}-normal.woff2`)];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  // ne touche qu'aux copies de ce jeu : d'autres sites partagent la même adresse
  e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((k) => k.startsWith("loup-garou-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  const key = e.request.mode === "navigate" ? "index.html" : u.pathname; // jamais le code d'une partie dans la copie
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const net = fetch(e.request).then((r) => { if (r.ok && r.type === "basic") c.put(key, r.clone()); return r; });
    net.catch(() => {});
    const late = new Promise((ok) => setTimeout(ok, 4000));
    const r = await Promise.race([net.catch(() => null), late]);
    return r || (await c.match(key)) || net;
  })());
});
