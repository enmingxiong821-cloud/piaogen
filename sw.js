/* 票根 R3 Service Worker：网络优先，失败回缓存；不缓存跨域请求，不缓存带查询参数的 API。 */
const CACHE = 'piaogen-r3-v14';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon.svg',
  './styles.css', './pages.css', './companion-upgrade.css', './layout-polish.css',
  './companion-window.css', './interaction-system.css', './case-workbench.css', './preferences.css',
  './app.js', './data.js', './pages.js', './tools.js', './finance.js', './demo-state.js',
  './api-client.js', './memory.js', './viewer.js', './behavior.js', './interaction-system.js',
  './case-workbench.js', './case-checks.js', './companion-window.js', './avatar-editor.js',
  './preferences.js', './alipay-bridge.js', './channel-data.js',
  './fusion.css', './ecosystem.css', './ecosystem.js', './rules.js', './realdata.js', './ingest.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;          // 跨域一律走网络，不落缓存
  if (url.pathname.endsWith('/chat/completions')) return;
  // 模型文件按缓存优先：每次发布换 CACHE 名，旧模型自然失效；重复访问不必再拉 3MB。
  if (url.pathname.includes('/model/')) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok && res.type === 'basic') caches.open(CACHE).then(c => c.put(req, res.clone()));
      return res;
    })));
    return;
  }
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req).then(hit => hit || caches.match('./index.html')))
  );
});
