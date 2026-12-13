/* دفتر أوبا — service worker
   الغرض: فتح أسرع من أيقونة الشاشة الرئيسية، والأيقونات والملفات الثابتة محفوظة.
   قاعدة أساسية: ملف index.html لا يُقدَّم من الكاش أبدًا وهو فيه نت.
   كل فتح بيجيب آخر نسخة من الشبكة (no-store) وبيحفظ نسخة احتياطية للطوارئ بس.
   غيّر VERSION لو عايز الكاش القديم يتمسح كله. */
var VERSION = 'opa-v1';
var STATIC_CACHE = 'opa-static-' + VERSION;
var HTML_CACHE = 'opa-html-' + VERSION;
var SHELL_URL = new URL('index.html', self.registration.scope).href;
var ASSETS = [
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'icon-512-mask.png',
  'apple-touch-icon.png',
  'favicon-32.png',
  'N_dark.png',
  'N_light.png',
  'L_dark.png',
  'L_light.png'
];

var OFFLINE_HTML = '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
  '<title>دفتر أوبا</title><style>html,body{height:100%;margin:0;background:#070b14;color:#eef2fb;' +
  'font-family:-apple-system,"SF Arabic",Cairo,system-ui,sans-serif;display:grid;place-items:center;text-align:center}' +
  'div{padding:24px}p{color:#97a3bd;font-size:15px;margin:8px 0 0}</style></head><body><div>' +
  '<h1 style="font-size:20px;margin:0">مفيش نت</h1>' +
  '<p>افتح الدفتر تاني لما النت يرجع.</p></div></body></html>';

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(
    caches.open(STATIC_CACHE).then(function (c) {
      return Promise.all(ASSETS.map(function (a) {
        return c.add(new Request(new URL(a, self.registration.scope).href, { cache: 'reload' })).catch(function () {});
      }));
    })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k !== STATIC_CACHE && k !== HTML_CACHE) return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return; /* Supabase / CDN / خطوط: زي ما هي */

  /* صفحة الدفتر: الشبكة الأول دائمًا، والكاش للطوارئ فقط */
  if (req.mode === 'navigate' || url.pathname === new URL(SHELL_URL).pathname) {
    e.respondWith(
      fetch(req, { cache: 'no-store' }).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(HTML_CACHE).then(function (c) { return c.put(SHELL_URL, copy); }).catch(function () {});
        }
        return res;
      }).catch(function () {
        return caches.match(SHELL_URL).then(function (hit) {
          if (hit) return hit;
          return new Response(OFFLINE_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
        });
      })
    );
    return;
  }

  /* أيقونات وملفات ثابتة: من الكاش فورًا، والتحديث في الخلفية */
  if (/\.(png|jpg|jpeg|svg|webp|ico|webmanifest)$/i.test(url.pathname)) {
    e.respondWith(
      caches.open(STATIC_CACHE).then(function (c) {
        return c.match(req).then(function (hit) {
          var net = fetch(req).then(function (res) {
            if (res && res.ok) c.put(req, res.clone()).catch(function () {});
            return res;
          }).catch(function () { return null; });
          return hit || net.then(function (res) { return res || new Response('', { status: 504 }); });
        });
      })
    );
  }
});
