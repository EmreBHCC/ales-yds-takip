/* Soru bankası: arayüz iskeleti (şef yazdı; paneller ve rotalar ayrı dosyalarda kayıt olur).
   Sözleşme: IMPLEMENTATION.md "Soru bankası" → Arayüz.
   - app.js `SoruEkran.kur(ui)` çağırır; `ui` = { h, ekle, durum(), durumDegistir(fn), kaydet, yenile, bugun, onayla, KONULAR, tarihTR, id, cihaz }.
   - `SoruEkran.panelEkle(ad, sira, fn)`: Soru çöz sekmesindeki `#soru-banka` bölümüne panel ekler; `fn(ui)` bir element döner.
     Depo açılmadan önce `ui.ctx` null'dur: depoya erişen kod `ui.hazir.then(function (ctx) { ... })` kullanır.
   - `SoruEkran.rotaEkle(ad, fn)`: tam ekran rota (`soru-modu`, `soru-test`, `soru-kart`, `soru-pdf`); `fn(ui)` bir element döner.
   Panel sıraları: 10 özet/liste, 20 içe aktar, 30 doğrulama, 40 çöz formu, 50 cevap yükle, 60 paket. */
(function (root) {
  'use strict';
  var paneller = [], rotalar = {}, ui = null;
  var api = {
    ui: null, hazir: null,
    panelEkle: function (ad, sira, fn) { paneller.push({ ad: ad, sira: sira, fn: fn }); },
    rotaEkle: function (ad, fn) { rotalar[ad] = fn; },
    rotaVar: function (ad) { return !!rotalar[ad]; },
    kur: function (u) {
      ui = u; api.ui = u; u.ctx = null;
      var depoVar = root.SoruDepo && root.SoruAkis;
      api.hazir = u.hazir = !depoVar ? Promise.resolve(null) : root.SoruDepo.ac({}).then(function (depo) {
        var ctx = {
          depo: depo, durum: u.durum, durumDegistir: u.durumDegistir,
          simdi: function () { return Date.now(); }, bugun: u.bugun, cihaz: u.cihaz
        };
        u.ctx = ctx;
        root.__soru.depo = depo; root.__soru.ctx = ctx;
        return root.SoruAkis.bankaOzet(ctx).then(function () { return ctx; });
      }).catch(function (e) { u.hataMetni = String(e && e.message || e); return null; });
      // Test kancası: hazir, depo açılıp bankaya ilk bakıldığında çözülür.
      root.__soru = { depo: null, ctx: null, akis: root.SoruAkis, ice: root.SoruIce, hazir: api.hazir };
      return api.hazir;
    },
    banka: function () {
      var h = ui.h;
      var kok = h('section', { id: 'soru-banka', 'class': 'kart' }, h('h3', {}, 'Soru bankası'));
      paneller.slice().sort(function (a, b) { return a.sira - b.sira; }).forEach(function (p) {
        try { var el = p.fn(ui); if (el) kok.appendChild(el); }
        catch (e) { kok.appendChild(h('p', { 'class': 'hata-metni', role: 'alert' }, 'Bölüm açılamadı (' + p.ad + '): ' + (e && e.message || e))); }
      });
      return kok;
    },
    rotaCiz: function (ad) {
      var h = ui.h, fn = rotalar[ad];
      if (!fn) return h('div', { id: 'soru-rota' }, h('p', {}, 'Bu ekran henüz hazır değil.'), h('a', { href: '#soru' }, 'Soru çöz'));
      try { return fn(ui); }
      catch (e) { return h('div', { id: 'soru-rota' }, h('p', { 'class': 'hata-metni', role: 'alert' }, 'Ekran açılamadı: ' + (e && e.message || e)), h('a', { href: '#soru' }, 'Soru çöz')); }
    }
  };
  root.SoruEkran = api;
})(typeof window !== 'undefined' ? window : this);
