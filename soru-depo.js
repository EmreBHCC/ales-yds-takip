/* Soru bankası deposu: IndexedDB + bellek arka ucu. Tarayıcıda window.SoruDepo, Node'da module.exports.
   Bellek arka ucu: aynı `ad` aynı yedek depoyu paylaşır (kapat-aç ile veri durur). IndexedDB yoksa ya da açılamazsa bellek arka ucuna düşülür.
   Depo adları: sinavlar sayfalar sorular paragraflar denemeler testler meta (hepsi keyPath 'id'). */
(function (root) {
  'use strict';

  var Logic = (typeof module !== 'undefined' && module.exports) ? require('./logic.js') : root.Logic;
  var S = Logic.SORU_SABIT;
  var DEPOLAR = ['sinavlar', 'sayfalar', 'sorular', 'paragraflar', 'denemeler', 'testler', 'meta'];

  function klon(x) {
    if (typeof structuredClone === 'function') return structuredClone(x);
    return JSON.parse(JSON.stringify(x));
  }
  function depoAdiDogrula(ad) {
    if (DEPOLAR.indexOf(ad) < 0) throw new Error('Bilinmeyen depo: ' + ad);
  }
  function kimlikDogrula(nesne) {
    if (!nesne || typeof nesne !== 'object' || (typeof nesne.id !== 'string' && typeof nesne.id !== 'number')) throw new Error('Kayıt kimliği (id) yok');
  }

  /* ---------- Bellek arka ucu ---------- */
  var BELLEKLER = {}; // ad -> { depo adı -> Map }
  function bellekAl(ad) {
    if (!BELLEKLER[ad]) { BELLEKLER[ad] = {}; DEPOLAR.forEach(function (d) { BELLEKLER[ad][d] = new Map(); }); }
    return BELLEKLER[ad];
  }
  function bellekDepo(ad) {
    var m = bellekAl(ad);
    function harita(depo) { depoAdiDogrula(depo); return m[depo]; }
    var d = {
      bellek: true,
      al: function (depo, id) { var v = harita(depo).get(id); return Promise.resolve(v === undefined ? null : klon(v)); },
      koy: function (depo, nesne) { try { kimlikDogrula(nesne); harita(depo).set(nesne.id, klon(nesne)); return Promise.resolve(nesne); } catch (e) { return Promise.reject(e); } },
      topluKoy: function (depo, nesneler) {
        try {
          var h = harita(depo), liste = nesneler || [];
          liste.forEach(kimlikDogrula);
          liste.forEach(function (n) { h.set(n.id, klon(n)); });
          return Promise.resolve(liste.length);
        } catch (e) { return Promise.reject(e); }
      },
      sil: function (depo, id) { try { harita(depo)['delete'](id); return Promise.resolve(); } catch (e) { return Promise.reject(e); } },
      topluSil: function (depo, idler) { try { var h = harita(depo); (idler || []).forEach(function (i) { h['delete'](i); }); return Promise.resolve((idler || []).length); } catch (e) { return Promise.reject(e); } },
      hepsi: function (depo) { try { var o = []; harita(depo).forEach(function (v) { o.push(klon(v)); }); return Promise.resolve(o); } catch (e) { return Promise.reject(e); } },
      ara: function (depo, alan, deger) {
        try { var o = []; harita(depo).forEach(function (v) { if (v && v[alan] === deger) o.push(klon(v)); }); return Promise.resolve(o); } catch (e) { return Promise.reject(e); }
      },
      say: function (depo) { try { return Promise.resolve(harita(depo).size); } catch (e) { return Promise.reject(e); } },
      temizle: function (depo) { try { harita(depo).clear(); return Promise.resolve(); } catch (e) { return Promise.reject(e); } },
      kapat: function () { return Promise.resolve(); }
    };
    return d;
  }

  /* ---------- IndexedDB arka ucu ---------- */
  function istek(r) {
    return new Promise(function (coz, red) { r.onsuccess = function () { coz(r.result); }; r.onerror = function () { red(r.error || new Error('IndexedDB isteği başarısız')); }; });
  }
  function islem(db, depolar, mod, is) {
    return new Promise(function (coz, red) {
      var tx, sonuc;
      try { tx = db.transaction(depolar, mod); } catch (e) { red(e); return; }
      tx.oncomplete = function () { coz(sonuc); };
      tx.onerror = function () { red(tx.error || new Error('IndexedDB işlemi başarısız')); };
      tx.onabort = function () { red(tx.error || new Error('IndexedDB işlemi iptal edildi')); };
      try { sonuc = is(tx); } catch (e) { try { tx.abort(); } catch (x) { /* yok */ } red(e); }
    });
  }
  function idbAc(ad) {
    return new Promise(function (coz, red) {
      var r;
      try { r = indexedDB.open(ad, S.DB_SURUM); } catch (e) { red(e); return; }
      r.onupgradeneeded = function () {
        var db = r.result;
        DEPOLAR.forEach(function (d) { if (!db.objectStoreNames.contains(d)) db.createObjectStore(d, { keyPath: 'id' }); });
      };
      r.onsuccess = function () { coz(r.result); };
      r.onerror = function () { red(r.error || new Error('IndexedDB açılamadı')); };
      r.onblocked = function () { red(new Error('IndexedDB başka sekme tarafından engellendi')); };
    });
  }
  function idbDepo(db) {
    function hepsiOku(depo) { return tekOku(depo, function (st) { return st.getAll(); }).then(function (v) { return v || []; }); }
    function tekOku(depo, is) {
      depoAdiDogrula(depo);
      return islem(db, [depo], 'readonly', function (tx) { var p = is(tx.objectStore(depo)); var s = { v: undefined }; p.onsuccess = function () { s.v = p.result; }; return s; }).then(function (s) { return s.v; });
    }
    return {
      bellek: false,
      al: function (depo, id) { return tekOku(depo, function (st) { return st.get(id); }).then(function (v) { return v === undefined ? null : v; }); },
      koy: function (depo, nesne) {
        try { depoAdiDogrula(depo); kimlikDogrula(nesne); } catch (e) { return Promise.reject(e); }
        return islem(db, [depo], 'readwrite', function (tx) { tx.objectStore(depo).put(nesne); }).then(function () { return nesne; });
      },
      topluKoy: function (depo, nesneler) {
        var liste = nesneler || [];
        try { depoAdiDogrula(depo); liste.forEach(kimlikDogrula); } catch (e) { return Promise.reject(e); }
        return islem(db, [depo], 'readwrite', function (tx) { var st = tx.objectStore(depo); liste.forEach(function (n) { st.put(n); }); }).then(function () { return liste.length; });
      },
      sil: function (depo, id) { try { depoAdiDogrula(depo); } catch (e) { return Promise.reject(e); } return islem(db, [depo], 'readwrite', function (tx) { tx.objectStore(depo)['delete'](id); }).then(function () {}); },
      topluSil: function (depo, idler) {
        var liste = idler || [];
        try { depoAdiDogrula(depo); } catch (e) { return Promise.reject(e); }
        return islem(db, [depo], 'readwrite', function (tx) { var st = tx.objectStore(depo); liste.forEach(function (i) { st['delete'](i); }); }).then(function () { return liste.length; });
      },
      hepsi: hepsiOku,
      ara: function (depo, alan, deger) { return hepsiOku(depo).then(function (l) { return l.filter(function (v) { return v && v[alan] === deger; }); }); },
      say: function (depo) { return tekOku(depo, function (st) { return st.count(); }); },
      temizle: function (depo) { try { depoAdiDogrula(depo); } catch (e) { return Promise.reject(e); } return islem(db, [depo], 'readwrite', function (tx) { tx.objectStore(depo).clear(); }).then(function () {}); },
      kapat: function () { try { db.close(); } catch (e) { /* yok */ } return Promise.resolve(); }
    };
  }

  /* ---------- Genel ---------- */
  function ac(secenek) {
    secenek = secenek && typeof secenek === 'object' ? secenek : {};
    var ad = typeof secenek.ad === 'string' && secenek.ad ? secenek.ad : S.DB_AD;
    if (secenek.bellek === true || typeof indexedDB === 'undefined' || !indexedDB) return Promise.resolve(bellekDepo(ad));
    return idbAc(ad).then(idbDepo, function () { return bellekDepo(ad); });
  }
  function kalicilik() {
    try {
      if (typeof navigator === 'undefined' || !navigator.storage || typeof navigator.storage.persist !== 'function') return Promise.resolve(false);
      return Promise.resolve(navigator.storage.persist()).then(function (v) { return v === true; }, function () { return false; });
    } catch (e) { return Promise.resolve(false); }
  }
  function sil(ad) {
    ad = typeof ad === 'string' && ad ? ad : S.DB_AD;
    delete BELLEKLER[ad];
    if (typeof indexedDB === 'undefined' || !indexedDB) return Promise.resolve();
    return new Promise(function (coz) {
      try { var r = indexedDB.deleteDatabase(ad); r.onsuccess = r.onerror = r.onblocked = function () { coz(); }; } catch (e) { coz(); }
    });
  }

  var api = { DEPOLAR: DEPOLAR, ac: ac, kalicilik: kalicilik, sil: sil };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SoruDepo = api;
})(typeof window !== 'undefined' ? window : this);
