// Keeps a copy of the app on the phone so it opens with no signal.
// The build puts in the real name of main.js.
// Every release: change VERSION here and app-version in index.html to the same new value.
const VERSION = '1.14.0';
const FILES = [
  './',
  'main.js',
  'counties.json',
  'courthouses.json',
  'presidential.json',
  'towns.json',
  'trips.json',
  'manifest.webmanifest',
  'icon-180.png',
  'icon-192.png',
  'icon-512.png',
];
const FONTS = 'fonts';

self.addEventListener('install', e =>
  e.waitUntil(
    (async () => {
      // The version in the address and 'reload' skip every cache on the way, so old
      // and new files are never mixed.
      const got = await Promise.all(
        FILES.map(async f => {
          const r = await fetch(`${f}?v=${VERSION}`, {cache: 'reload'});
          if (!r.ok) throw new Error(f);
          return [f, r];
        }),
      );
      if (!(await got[0][1].clone().text()).includes(`name="app-version" content="${VERSION}"`))
        throw new Error('the new page is not there yet');
      const c = await caches.open(VERSION);
      await Promise.all(got.map(([f, r]) => c.put(f, r)));
      // if anything above failed, the copy already on the phone stays in use
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener('activate', e =>
  e.waitUntil(
    caches
      .keys()
      .then(ks =>
        Promise.all(ks.filter(k => k !== VERSION && k !== FONTS).map(k => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  ),
);

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com')
    return e.respondWith(font(e.request));
  if (u.origin !== location.origin || u.searchParams.has('v')) return;
  e.respondWith(
    caches
      .open(VERSION)
      .then(c => c.match(e.request.mode === 'navigate' ? './' : e.request, {ignoreSearch: true}))
      .then(r => r || fetch(e.request)),
  );
});
async function font(q) {
  const c = await caches.open(FONTS);
  const old = await c.match(q);
  if (old) return old;
  const r = await fetch(q);
  if (r.ok) c.put(q, r.clone());
  return r;
}
