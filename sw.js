// Çevrimdışı katman: çekirdek dosyalar kurulumda önbelleğe alınır, istekler önbellekten servis edilir.
// Önbellekte olmayan istekte respondWith çağrılmaz, tarayıcı kendi başına ağa gider.
//
// SURUM ve ICERIK satırlarını elle düzenleme: node test/surum-guncelle.mjs günceller.
// ICERIK, aşağıdaki CEKIRDEK dosyalarının özetidir (tarif: test/gate-b3-cevrimdisi.mjs başı).
// Dosya değişip bu ikisi güncellenmezse B3 kapısı düşer: eski önbellekteki bayat uygulama gösterilmesin.
// Güncelleme bir açılış gecikir: yeni sürüm arka planda kurulur, sonraki açılışta görünür.
// ICERIK: 19ea57fd34fb08ed2672604f3d127e85f9abc49521c7e7cece2ec8051dc55f9c
var SURUM = 'v-19ea57fd34';
var ONEK = 'ales-yds-takip-';
var ADI = ONEK + SURUM;

// Çevrimdışı açılış için gereken her dosya. index.html yüklediği her yerel dosyayı burada bulundurmalı.
var CEKIRDEK = [
  './',
  'style.css',
  'app.js',
  'logic.js',
  'pomodoro.js',
  'okuma-mantik.js',
  'okuma.js',
  'okuma.css',
  'soru.js',
  'soru-depo.js',
  'soru-akis.js',
  'soru-ice.js',
  'soru-pdfjs.js',
  'soru-ekran.js',
  'soru-coz.js',
  'soru-pdf.js',
  'soru.css',
  'soru-coz.css',
  'soru-pdf.css',
  'sync.js',
  'firebase-config.js',
  'manifest.webmanifest',
  'icons/simge.svg',
  'fonts/pixelify-latin-ext.woff2',
  'fonts/pixelify-latin.woff2'
];

var KOK = new URL('./', self.registration.scope);
var VENDOR_KOK = new URL('vendor/', KOK).href;
var BILINEN = {};
CEKIRDEK.forEach(function (yol) { BILINEN[new URL(yol, KOK).href] = true; });
// Köke gelen gezinme (./ ve ./#bosluk) ile açık index.html isteği aynı kopyadan servis edilir.
BILINEN[new URL('index.html', KOK).href] = new URL('./', KOK).href;

self.addEventListener('install', function (olay) {
  olay.waitUntil(
    caches.open(ADI).then(function (onbellek) {
      // cache:'reload' HTTP önbelleğinin bayat kopyasını almaz.
      return onbellek.addAll(CEKIRDEK.map(function (yol) { return new Request(yol, { cache: 'reload' }); }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (olay) {
  olay.waitUntil(
    caches.keys().then(function (adlar) {
      return Promise.all(adlar.filter(function (ad) {
        return ad.indexOf(ONEK) === 0 && ad !== ADI;
      }).map(function (ad) { return caches.delete(ad); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (olay) {
  var istek = olay.request;
  if (istek.method !== 'GET') return;
  var adres = new URL(istek.url);
  if (adres.origin !== self.location.origin) return;
  adres.search = '';
  adres.hash = '';
  var anahtar = BILINEN[adres.href];
  if (!anahtar) {
    // vendor/ (pdf.js, OCR): kurulumda değil İLK KULLANIMDA önbelleğe alınır; sonra çevrimdışı çalışır.
    // Önbellek ADI'na bağlıdır: sürüm değişince eski vendor kopyası da silinir.
    if (adres.href.indexOf(VENDOR_KOK) === 0) {
      olay.respondWith(
        caches.open(ADI).then(function (onbellek) {
          return onbellek.match(adres.href).then(function (yanit) {
            if (yanit) return yanit;
            return onbellek.add(new Request(adres.href)).then(function () { return onbellek.match(adres.href); });
          });
        })
      );
    }
    return; // çekirdekte ve vendor/ altında yok: tarayıcı ağa gitsin
  }
  if (anahtar === true) anahtar = adres.href;
  olay.respondWith(
    caches.open(ADI).then(function (onbellek) { return onbellek.match(anahtar); })
      .then(function (yanit) { return yanit || Response.error(); })
  );
});
