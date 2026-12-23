// 서비스 워커: 앱 파일을 저장해 두어 인터넷이 없어도 열리게 한다.
// 파일을 고친 뒤 배포할 때는 CACHE 이름의 숫자를 올려야 새 버전이 반영된다.
const CACHE = 'moyeo-v3';
const FILES = ['./', 'index.html', 'config.js', 'css/style.css', 'js/utils.js', 'js/cat.js', 'js/store.js', 'js/pages.js', 'js/project.js', 'js/app.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
));
// 인터넷이 되면 항상 새 파일, 안 되면 저장해 둔 파일. Supabase 요청은 건드리지 않는다.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request)));
});
