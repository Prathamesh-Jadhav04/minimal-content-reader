const shellName = 'minimal-reader-shell-v0.0.16';
const briefName = 'minimal-reader-brief-v1';
const assets = ['/manifest.json','/icon-192.png','/icon-512.png','/icon-maskable.png'];
const briefPath = '/api/brief';

async function getBrief(request) {
  const cache = await caches.open(briefName);
  let response;
  try {
    response = await fetch(request,{cache:'no-store'});
    if (response.ok && !response.redirected && response.headers.get('content-type')?.includes('application/json')) {
      const edition = await response.clone().json();
      const time = Date.parse(edition.updated);
      if (Number.isFinite(time) && Array.isArray(edition.stories) && edition.stories.length) {
        const old = await cache.match(briefPath);
        if (!old || Date.parse((await old.json()).updated) <= time) await cache.put(briefPath,response.clone());
        else return cache.match(briefPath);
        return response;
      }
    }
    if (response.redirected || [401,403].includes(response.status)) return response;
  } catch { /* Network loss or incomplete feed. */ }
  return await cache.match(briefPath) || response || Response.error();
}
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(shellName);
    const page = await fetch('/',{cache:'reload'});
    if (!page.ok || page.redirected || !(await page.clone().text()).includes('<meta name="application-name" content="Minimal Content Reader">')) throw Error('Reader unavailable');
    await cache.addAll(assets);
    await cache.put('/',page);
    await getBrief(new Request(new URL(briefPath,self.location.origin)));
  })());
});
self.addEventListener('message', event => {
  if (event.data === 'ACTIVATE_UPDATE') event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate',event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('minimal-reader-shell-') && name !== shellName) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname === briefPath) event.respondWith(getBrief(request));
  else if (request.mode === 'navigate' && ['/','/index.html'].includes(url.pathname)) {
    event.respondWith(fetch(request).catch(async () => (await (await caches.open(shellName)).match('/')) || Response.error()));
  } else if (assets.includes(url.pathname)) {
    event.respondWith(caches.open(shellName).then(async cache => await cache.match(url.pathname) || fetch(request)));
  }
});
