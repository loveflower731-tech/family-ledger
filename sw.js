// 網路優先、失敗時用快取：有網路永遠拿最新版，沒網路也能打開
const CACHE = 'family-ledger-v13';
self.addEventListener('install', (e) => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (/firestore|googleapis\.com\/(identitytoolkit|securetoken)|firebaseinstallations/.test(url.href)) return;
  // 自己的檔案每次都向伺服器確認，不吃瀏覽器的 10 分鐘快取，更新才會馬上看到
  const own = url.origin === self.location.origin;
  const get = own ? fetch(req.url, { cache: 'no-cache' }).then((r) => (r.redirected ? fetch(req) : r)) : fetch(req);
  e.respondWith(get.then((res) => {
    if (res && (res.ok || res.type === 'opaque')) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req)));
});
