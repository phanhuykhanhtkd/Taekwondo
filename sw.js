/* CLB Taekwondo – lưu giao diện app trên máy để mở tức thì (kể cả khi mất mạng).
   Dữ liệu học phí KHÔNG đi qua đây: app gọi thẳng máy chủ Google (script.google.com), không lưu ở bộ nhớ này.
   Phiên bản: 1.9.1-6cb993d7 (đổi phiên bản là máy tự tải giao diện mới) */
var VER = '1.9.1-6cb993d7', CACHE = 'kp-app-' + VER, FONTS = 'kp-fonts';
var SHELL = ['./index.html', './tra-cuu.html', './manifest.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).catch(function () {}).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE && k !== FONTS; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function shellKey(url) {
  /* index.html?k=… và tra-cuu.html?t=… dùng chung một bản lưu */
  var u = new URL(url);
  var file = u.pathname.split('/').pop();
  if (!file) file = 'index.html';
  return new URL('./' + file, self.registration.scope).href;
}
/* Mã bản dựng ghi trong trang (<meta name="kp-build">). Chỉ báo "Đã có bản cập nhật" khi mã này đổi:
   không dựa vào ETag vì GitHub Pages phát trang từ nhiều máy chủ, ETag có thể khác nhau dù nội dung y hệt. */
function buildOf(text) { var m = /<meta name="kp-build" content="([^"]+)"/.exec(text || ''); return m ? m[1] : ''; }
/* Chỉ báo cho cửa sổ đang mở đúng trang vừa đổi: app của thư ký và trang tra cứu của phụ huynh là hai trang riêng */
function notifyUpdate(key) {
  return self.clients.matchAll({ type: 'window' }).then(function (list) { list.forEach(function (c) { if (shellKey(c.url) === key) c.postMessage({ type: 'kp-update' }); }); });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  /* Phông chữ Google: lấy bản đã lưu trước, chưa có thì tải và lưu */
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.open(FONTS).then(function (c) {
      return c.match(req).then(function (hit) {
        return hit || fetch(req).then(function (res) { if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone()); return res; });
      });
    }));
    return;
  }
  if (url.origin !== self.location.origin) return;
  var isPage = req.mode === 'navigate' || /\.(html)$/.test(url.pathname) || /\/$/.test(url.pathname);
  var key = isPage ? shellKey(req.url) : req.url;
  /* Hiện bản đã lưu ngay, đồng thời tải bản mới ở nền; trang chính đổi thì báo "Đã có bản cập nhật" */
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(key).then(function (hit) {
      var oldText = isPage && hit ? hit.clone().text().catch(function () { return ''; }) : null;
      var net = fetch(req, { cache: 'no-cache' }).then(function (res) {
        if (res && res.ok && res.type === 'basic') {
          var keep = c.put(key, res.clone());
          if (oldText) {
            return Promise.all([oldText, res.clone().text(), keep]).then(function (t) {
              var a = buildOf(t[0]), b = buildOf(t[1]);
              if (a && b && a !== b) return notifyUpdate(key).then(function () { return res; });
              return res;
            }, function () { return res; });
          }
        }
        return res;
      }).catch(function () { return null; });
      if (hit) { e.waitUntil(net); return hit; }
      return net.then(function (res) {
        return res || new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
          '<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#7d0a0e;color:#fff;font:16px system-ui,Arial;text-align:center;padding:24px">' +
          '<div><b style="font-size:18px">CLB VÕ THUẬT TAEKWONDO</b><p>Không có mạng. Anh/chị kiểm tra kết nối rồi mở lại.</p></div>',
          { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      });
    });
  }));
});
