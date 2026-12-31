/* Keeps Yamb Café working offline and quick to open: the game opens from the copy on the phone, and a new version is
   fetched in the background (the game reloads itself on the home screen once it is in). */
const CACHE = 'jamb-v15.23';
/* The game itself (code and the page): kept per version, replaced as a whole when a new version installs. */
const CODE = [
  './', 'index.html', 'engine.js?v=1523', 'ai.js?v=1523', 'i18n.js?v=1523', 'audio.js?v=1523', 'music.js?v=1523', 'fx.js?v=1523', 'scan.js?v=1523',
  'vendor/supabase.js?v=1523', 'cloud.js?v=1523', 'app.js?v=1523', 'manifest.webmanifest'
];
/* Pictures, fonts and sounds: they keep their names from version to version, so they stay on the phone across updates
   and an update only brings what is new (batch E, 13 Dec). A changed picture gets a new name, as before. */
const STATIC_CACHE = 'jamb-static-3';
const STATIC = [
  'icons/v12/icon-192.png', 'icons/v12/apple-touch-icon.png', 'icons/v12/favicon-64.png', 'art/shop/phone-768.webp', 'art/shop/wide-1376.webp',
  'art/table-teal.webp', 'art/tray.webp', 'art/saucer.webp', 'art/daily-800.webp', 'fonts/caveat-latin-ext.woff2', 'fonts/caveat-latin.woff2',
  'fonts/courier-prime-latin-400.woff2', 'fonts/courier-prime-latin-700.woff2', 'fonts/courier-prime-latin-ext-400.woff2',
  'fonts/courier-prime-latin-ext-700.woff2', 'fonts/fraunces-latin-ext.woff2', 'fonts/fraunces-latin.woff2', 'fonts/instrument-sans-latin-ext.woff2',
  'fonts/instrument-sans-latin.woff2', 'art/cast/ema.webp', 'art/cast/nono.webp', 'art/cast/mira.webp', 'art/cast/joza.webp',
  'art/cast/profesor.webp', 'art/dice/1.webp', 'art/dice/2.webp', 'art/dice/3.webp', 'art/dice/4.webp', 'art/dice/5.webp', 'art/dice/6.webp',
  'art/cup/1.webp', 'art/cup/2.webp', 'art/cup/3.webp', 'art/cup/4.webp', 'art/cup/5.webp', 'art/cup/6.webp', 'art/cup/spin.webp', 'art/cup2/1.webp', 'art/cup2/2.webp', 'art/cup2/3.webp', 'art/cup2/4.webp', 'art/cup2/5.webp', 'art/cup2/6.webp',
  'art/marble.webp', 'art/pad.webp', 'art/mat.webp', 'art/saucer2.webp', 'art/cup2/spin.webp', 'art/shelf.webp', 'art/logo-cup.webp', 'art/ic-cap.webp', 'art/ic-menu.webp', 'art/ic-grinder.webp', 'art/shop/phone-768-eve.webp', 'art/shop/phone-768-win.webp', 'art/shop/wide-1376-eve.webp', 'art/shop/wide-1376-win.webp', 'art/shop/phone-768-wineve.webp', 'art/shop/wide-1376-wineve.webp', 'art/book-ema.webp', 'art/book-soon.webp', 'art/story-ema.webp',
  'art/page/newspaper2.webp', 'art/page/bill2.webp', 'art/page/stampcard.webp', 'art/page/stamp.webp', 'art/page/cork.webp', 'art/page/print.webp',
  'art/page/tape.webp', 'art/page/bell.webp', 'art/guest.svg', 'art/page/board.webp', 'art/page/chair.webp', 'audio/sfx/spin-end.mp3', 'audio/sfx/clink.mp3',
  'audio/sfx/saucer.mp3', 'audio/sfx/write.mp3', 'audio/sfx/tap.mp3', 'audio/sfx/page.mp3', 'audio/sfx/bell.mp3', 'audio/sfx/stir.mp3',
  'audio/sfx/dishes.mp3', 'audio/sfx/cheer-short.mp3', 'audio/sfx/drop.mp3', 'audio/sfx/tick.mp3', 'audio/sfx/tock.mp3', 'audio/sfx/spin-loop.mp3', 'audio/sfx/woodtap.mp3', 'audio/sfx/cross.mp3', 'audio/sfx/applause.mp3', 'audio/sfx/chair.mp3',
  'art/cast/leo.webp', 'art/cast/nika.webp', 'art/cast/boris.webp', 'art/cast/vesna.webp', 'art/cast/viktor.webp',
  'art/book-gigant.webp', 'art/story-gigant.webp', 'audio/sfx/schoolbell.mp3', 'audio/sfx/rip.mp3'
];
const CDN = ['cdn.jsdelivr.net'];

self.addEventListener('install', e => {
  e.waitUntil(Promise.all([
    caches.open(CACHE).then(c => c.addAll(CODE)),
    /* only what this phone doesn't have yet */
    caches.open(STATIC_CACHE).then(c => Promise.all(STATIC.map(u => c.match(u).then(hit => hit || c.add(u).catch(() => {})))))
  ]).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== STATIC_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const fresh = (req, key, cacheName) => fetch(req).then(res => {
  if (res && res.ok) { const copy = res.clone(); caches.open(cacheName).then(c => c.put(key, copy)); }
  return res;
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    /* music streams in pieces (range requests) and is too big to keep: straight to the network */
    if (req.headers.has('range') || url.pathname.startsWith('/audio/music/')) return;
    const shell = req.mode === 'navigate' && (url.pathname === '/' || url.pathname.endsWith('/index.html'));
    if (shell) {
      /* Opening the game (the home-screen icon, a plain visit): straight from the phone, no waiting for the network.
         The newest version installs in the background and the game reloads itself on the home screen.
         A link with something in it (a game code, a duel, a friend) asks the network first, so that phone joins on the
         newest version; with no network it opens from the phone. */
      if (url.search) {
        e.respondWith(fetch(req).catch(() => caches.match('./', { cacheName: CACHE }).then(hit => hit || caches.match('./'))));
      } else {
        e.respondWith(caches.match('./', { cacheName: CACHE }).then(hit => hit || fetch(req).catch(() => caches.match('./'))));
      }
      return;
    }
    if (req.mode === 'navigate') {
      /* other pages on the site (privacy, rules, numbers): the network first, so they are never stale */
      e.respondWith(fresh(req, req, CACHE).catch(() => caches.match(req, { ignoreSearch: true })));
      return;
    }
    /* the game's code: this version's copy (the address carries the version) */
    if (url.search.includes('v=') || url.pathname.endsWith('.webmanifest')) {
      e.respondWith(caches.match(req, { cacheName: CACHE }).then(hit => hit || fresh(req, req, CACHE)));
      return;
    }
    /* pictures, fonts and sounds: from the phone at once, checked in the background */
    e.respondWith(caches.open(STATIC_CACHE).then(c => c.match(req, { ignoreSearch: true }).then(hit => {
      const net = fresh(req, req, STATIC_CACHE).catch(() => hit);
      if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
      return net.then(r => r || caches.match(req, { ignoreSearch: true }));
    })));
    return;
  }

  if (CDN.includes(url.hostname)) {
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        if (res && (res.ok || res.type === 'opaque')) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      }))
    );
  }
});

/* Notifications: a Daily Yamb reminder, a duel result or a player joining a waiting game, sent by the Edge Function push (server/functions/push).
   A tap brings the game to the front (or opens it) on the right page. */
self.addEventListener('push', e => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch (x) { m = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(m.title || 'Yamb Café', {
    body: m.body || '', icon: 'icons/v12/icon-192.png', badge: 'icons/v12/badge-96.png',
    tag: m.tag || 'yamb', renotify: m.tag === 'duel' || /^corr-/.test(m.tag || ''), data: { url: m.url || '/' }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/', self.location.origin);
  const d = url.searchParams.get('d'), game = url.searchParams.get('game'), c = url.searchParams.get('c');
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const w = list.find(x => new URL(x.url).origin === self.location.origin);
    if (w) { if (d || game) w.postMessage({ yamb: 'open', d, game, c }); return w.focus(); }
    return self.clients.openWindow(url.href);
  }));
});
