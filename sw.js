/* ==================== Service Worker 模板 ====================
 * build.mjs 会把 6afa7aad 替换成产物内容的短 hash 后写入 dist/pwa/sw.js。
 *
 * 策略：
 *   · 导航请求（HTML）→ 当前完整版本的本机首页优先
 *   · 同源静态资源   → cache-first
 *   · 跨域请求一律不拦截（行情/分红/搜索/OCR 必须实时，缓存它们只会给出过期数据）
 * 注意：SW 缓存的是**应用外壳**，与 IndexedDB 里的持仓数据无关，不会影响记录。
 */
const VERSION = '6afa7aad';
const PREFIX = 'ziyou:' + self.registration.scope + ':';
const CACHE = PREFIX + VERSION;
const SNAPSHOTS = JSON.parse('[{"url":"./pool-015e586e23fc8d74.js","integrity":"sha256-AV5YbiP8jXTdykzHNQuJSiPqYY3F4SX1DZTNatjtJiY="},{"url":"./holder-f930c332acdeda69.js","integrity":"sha256-+TDDMqze2mlxqv+pX6WVn7V/BF9NHNYB7ihGRgmijWc="}]');
const SHELL = ['./manifest.webmanifest', './icon-192.png', './icon-512.png',
  './icon-maskable-512.png', './apple-touch-icon.png'];

async function olderCaches() {
  const keys = await caches.keys();
  const current = keys.indexOf(CACHE);
  return current < 0 ? [] : keys.slice(0, current).filter(key => key.startsWith(PREFIX));
}

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const resources = [{url:'./index.html', integrity:'sha256-ysSy1O5+zGmycMpINW8sgbjpWU39hWQc6BxuuFcBCU8='}, ...SNAPSHOTS];
    await Promise.all(resources.map(async asset => {
      const res = await fetch(new URL(asset.url, self.registration.scope),
        {cache:'reload', integrity:asset.integrity});
      if (!res.ok) throw new Error('Missing ' + asset.url);
      await cache.put(asset.url, res);
    }));
    await Promise.allSettled(SHELL.map(url => cache.add(url)));
    // 现有标签页可以继续使用，但下次导航应直接进入已校验的新版本。
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const old = await olderCaches();
    // 保留上一版本的快照，供还留在旧页面的标签页离线使用。
    await Promise.all(old.slice(0, -1).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (_) { return; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (!url.href.startsWith(self.registration.scope)) return;

  if (req.mode === 'navigate' && (url.pathname === new URL('./', self.registration.scope).pathname ||
      url.pathname === new URL('./index.html', self.registration.scope).pathname)) {
    e.respondWith(caches.open(CACHE).then(async cache =>
      (await cache.match('./index.html')) || fetch(req)));
    return;
  }
  const relativePath = url.href.slice(self.registration.scope.length).split(/[?#]/, 1)[0];
  const isSnapshot = /^(pool|holder)-[a-f0-9]{16}\.js$/.test(relativePath);
  if (!isSnapshot && !SHELL.some(u => new URL(u, self.registration.scope).pathname === url.pathname)) return;

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req);
    if (hit) return hit;
    if (isSnapshot) {
      const old = await olderCaches();
      const previous = old.length ? await caches.match(req, { cacheName: old[old.length - 1] }) : null;
      if (previous) return previous;
    }
    const res = await fetch(req);
    if (res && res.ok && res.type === 'basic') await cache.put(req, res.clone());
    return res;
  })());
});
