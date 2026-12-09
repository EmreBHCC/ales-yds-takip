/* Soru bankasi: Soru modu (#soru-modu), ekran testi (#soru-test), kart kipi (#soru-kart) ve Soru cöz sekmesindeki Cöz formu (#sb-coz).
   Sözlesme: IMPLEMENTATION.md "Soru bankasi" -> Arayüz. Bankaya ve ana duruma YALNIZ SoruAkis üzerinden yazar (durum'a dogrudan yazmaz).
   Oturum (ekranda süren test/kart) meta/oturum kaydinda kalicidir: { id:'oturum', testId, kip, cevap:{soruId:harf}, isaret:{soruId:'bildim'|'bilemedim'},
   konum, gorunum:'liste'|'optik', sikGoster, goster, gecenMs, sureAsildi, bas }. Bildirim, ses, titresim, konfeti, animasyon yok. */
(function (root) {
  'use strict';
  var E = root.SoruEkran;
  if (!E) return;
  var Logic = root.Logic, S = Logic.SORU_SABIT, HARFLER = S.SIK_HARFLERI;

  /* ---------- ortak yardimcilar ---------- */
  function akis() { return root.SoruAkis; }
  function virgul(n) { return String(Math.round(n * 100) / 100).replace('.', ','); }
  function puanSatiri(sonuc) {
    if (sonuc.puan !== null && sonuc.puan !== undefined) return 'YDS puanı ' + virgul(sonuc.puan);
    if (sonuc.net !== null && sonuc.net !== undefined) return 'ALES neti ' + virgul(sonuc.net);
    return '';
  }
  function sikHarfleri(soru) {
    var l = HARFLER.filter(function (x) { return soru.sik && soru.sik[x] !== undefined && soru.sik[x] !== null; });
    return l.length ? l : HARFLER.slice();
  }
  function tohumSayisi(metin) {
    var m = String(metin || '').trim();
    if (!m) return undefined;
    if (/^-?\d+$/.test(m)) return parseInt(m, 10);
    var x = 2166136261;
    for (var i = 0; i < m.length; i++) { x ^= m.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; }
    return x;
  }
  function hataEkrani(h, kok, metin) {
    kok.textContent = '';
    kok.appendChild(h('p', { 'class': 'sc-bos', role: 'alert' }, metin));
    kok.appendChild(h('a', { 'class': 'dugme', href: '#soru' }, 'Soru çöz'));
  }
  function sayfaResmiUrl(rec) {
    if (!rec || !rec.resim) return null;
    if (typeof rec.resim === 'string') return { url: rec.resim, serbest: false };
    try { return { url: URL.createObjectURL(rec.resim), serbest: true }; } catch (e) { return null; }
  }

  /* ---------- oturum (meta/oturum) ---------- */
  function oturumYukle(ctx) {
    return ctx.depo.al('meta', 'oturum').then(function (o) {
      if (!o || !o.testId) return null;
      return ctx.depo.al('testler', o.testId).then(function (t) {
        if (!t) return null;
        return Promise.all(t.sorular.map(function (id) { return ctx.depo.al('sorular', id); })).then(function (sl) {
          var sorular = sl.filter(Boolean), gorulen = {}, pl = [];
          sorular.forEach(function (s) { if (s.paragraf && !gorulen[s.paragraf]) { gorulen[s.paragraf] = 1; pl.push(s.paragraf); } });
          return Promise.all(pl.map(function (id) { return ctx.depo.al('paragraflar', id); })).then(function (ps) {
            var par = {}; ps.forEach(function (p) { if (p) par[p.id] = p; });
            o.cevap = o.cevap || {}; o.isaret = o.isaret || {};
            return { o: o, t: t, sorular: sorular, par: par };
          });
        });
      });
    });
  }
  function oturumKaydet(ctx, o) { return ctx.depo.koy('meta', Object.assign({}, o)); }

  /* ---------- sonuc blogu (test ve kart ayni) ---------- */
  function sonucCiz(ui, ctx, V, kartMi) {
    try { root.scrollTo(0, 0); } catch (e) { }
    var h = ui.h, t = V.t, sonuc = t.sonuc || {}, cevap = t.cevap || {}, soruMap = {};
    V.sorular.forEach(function (s) { soruMap[s.id] = s; });
    var kutu = h('div', { 'class': 'sc-sonuc-kok' });
    var K = root.Logic.testDenemeSorusu(sonuc, sonuc.soru); // puan ve deneme kaydı paydası: tek kaynak, ekran kendi çıkarmasını yapmaz (U9)
    kutu.appendChild(h('div', { id: 'st-sonuc', 'class': 'sc-sonuc', role: 'status' },
      h('h2', {}, 'Sonuç'),
      h('p', { 'class': 'sc-sayilar' },
        h('span', { id: 'st-dogru' }, (sonuc.dogru || 0) + ' doğru'), ' · ',
        h('span', { id: 'st-yanlis' }, (sonuc.yanlis || 0) + ' yanlış'), ' · ',
        h('span', { id: 'st-bos' }, (sonuc.bos || 0) + ' boş')),
      h('p', { id: 'st-soru-sayisi', 'class': 'sc-soluk' }, (sonuc.soru || 0) + ' soruluk test'),
      K === null ? null : h('p', { id: 'st-puan', 'class': 'sc-puan' }, puanSatiri(sonuc)),
      sonuc.anahtarsiz ? h('p', { id: 'st-anahtarsiz', 'class': 'sc-soluk' }, sonuc.anahtarsiz + ' soruda cevap anahtarı yok, doğru/yanlışa sayılmadı;' +
        (K === null ? ' testte anahtarlı soru kalmadı.' : ' puan ve deneme kaydı ' + K + ' soru üzerinden hesaplanır.')) : null,
      kartMi ? h('p', { 'class': 'sc-soluk' }, 'Kart kipinde “Bildim” doğru, “Bilemedim” boş sayıldı.') : null));
    var hataSonuc = h('p', { id: 'st-hata-sonuc', 'class': 'sc-soluk', role: 'status' }, '');
    var islem = h('div', { 'class': 'sc-islem sc-islem-yan' });
    var denemeId = 'sb-' + t.id, L = root.Logic;
    var denemeMesaj = h('p', { id: 'st-deneme-sonuc', 'class': 'sc-soluk', role: 'status' }, '');
    var denemeGor = h('a', { id: 'st-deneme-gor', 'class': 'dugme', href: '#deneme?son=' + encodeURIComponent(denemeId), hidden: true }, 'Denemelerde gör');
    var hataGor = h('a', { id: 'st-hata-gor', 'class': 'dugme', href: '#hata', hidden: true }, 'Hata defterinde gör');
    function kayitliMi() { return (ui.durum().deneme || []).some(function (x) { return x.id === denemeId; }); }
    if (kayitliMi()) denemeGor.hidden = false;
    // test türü sınavın türünden (S1 ales-sayisal, S2 yds ...); sonuçtan bağımsız hesaplanır, kayıt Logic.testtenDeneme çıktısıdır
    var turSozu = (V.sorular[0] ? ctx.depo.al('sinavlar', V.sorular[0].sinav) : Promise.resolve(null)).then(function (sv) { return sv && sv.tur ? sv.tur : 'yds'; }, function () { return 'yds'; });
    var isleniyor = false;
    if (K === null) islem.appendChild(h('p', { id: 'st-deneme-yok', 'class': 'sc-soluk' }, 'Bu testte cevap anahtarı olan soru yok; deneme olarak kaydedilemez.'));
    else islem.appendChild(h('button', { id: 'st-deneme-ekle', 'class': 'ana', type: 'button', onclick: function () {
      if (kayitliMi()) { denemeMesaj.textContent = 'Zaten kayıtlı.'; denemeGor.hidden = false; return; }
      if (isleniyor) return;
      isleniyor = true;
      turSozu.then(function (tur) {
        var gun = /^\d{4}-\d{2}-\d{2}$/.test(String(t.tarih || '')) && t.tarih <= ctx.bugun() ? t.tarih : ctx.bugun(); // testin çözüldüğü gün (B7)
        var kayit = L.testtenDeneme(sonuc, tur, gun, t.id, t.sorular.length);
        if (!kayit) { denemeMesaj.textContent = 'Deneme kaydı oluşturulamadı; sonuç yine de burada duruyor.'; return; }
        ctx.durumDegistir(function (d) { return L.denemeyeEkle(d, kayit); });
        denemeMesaj.textContent = kayitliMi() ? 'Deneme olarak kaydedildi.' : 'Deneme kaydedilemedi.';
        denemeGor.hidden = !kayitliMi();
      }).then(function () { isleniyor = false; }, function () { isleniyor = false; denemeMesaj.textContent = 'Deneme kaydedilemedi.'; });
    } }, 'Deneme olarak kaydet'));
    islem.appendChild(denemeGor);
    if ((sonuc.yanlis || 0) > 0) {
      var hataIsleniyor = false; // hızlı çift dokunuş kilidi (B1)
      islem.appendChild(h('button', { id: 'st-hata-ekle', type: 'button', onclick: function () {
        if (hataIsleniyor) return;
        hataIsleniyor = true;
        akis().hataEkle(ctx, t.id).then(function (r) {
          hataIsleniyor = false;
          if (!r || r.hata) { hataSonuc.textContent = 'Eklenemedi.'; return; }
          hataSonuc.textContent = r.eklenen ? r.eklenen + ' hata, hata defterine eklendi.' : 'Bunlar zaten hata defterinde.';
          hataGor.hidden = false;
        }, function () { hataIsleniyor = false; hataSonuc.textContent = 'Eklenemedi.'; });
      } }, 'Yanlışları hata defterine ekle (' + sonuc.yanlis + ')'));
      islem.appendChild(hataGor);
    }
    islem.appendChild(h('a', { id: 'st-yeni', 'class': 'dugme', href: '#soru?ac=test' }, 'Yeni test'));
    islem.appendChild(h('a', { id: 'st-cik', 'class': 'dugme', href: '#bugun' }, 'Çık'));
    kutu.appendChild(islem); kutu.appendChild(denemeMesaj); kutu.appendChild(hataSonuc);
    // inceleme: salt okunur, her sorunun secimi ve (varsa) dogru cevabi
    var liste = h('div', { id: 'st-inceleme', 'class': 'sc-liste' });
    t.sorular.forEach(function (id, i) {
      var s = soruMap[id]; if (!s) return;
      var c = cevap[id] || null, blok = h('section', { 'class': 'st-soru st-oku', 'data-id': id });
      if (s.paragraf && V.par[s.paragraf] && (i === 0 || (soruMap[t.sorular[i - 1]] || {}).paragraf !== s.paragraf)) {
        blok.appendChild(h('div', { 'class': 'st-paragraf' }, V.par[s.paragraf].baslik ? h('p', { 'class': 'sc-soluk' }, V.par[s.paragraf].baslik) : null, h('p', {}, V.par[s.paragraf].metin)));
      }
      blok.appendChild(h('p', { 'class': 'st-metin' }, h('span', { 'class': 'st-no' }, (i + 1) + '. '), s.metin));
      var sikler = h('div', { 'class': 'sc-sikler' });
      sikHarfleri(s).forEach(function (hf) {
        var sinif = 'sc-sik sc-sik-oku';
        if (c === hf) sinif += ' secili';
        if (s.cevap) { if (hf === s.cevap) sinif += ' dogru'; else if (c === hf) sinif += ' yanlis'; }
        sikler.appendChild(h('div', { 'class': sinif }, h('span', { 'class': 'sc-harf' }, hf), h('span', { 'class': 'sc-sik-metin' }, (s.sik && s.sik[hf]) || '')));
      });
      blok.appendChild(sikler);
      blok.appendChild(h('p', { 'class': 'sc-soluk' }, !c ? 'Boş.' : !s.cevap ? 'Cevap anahtarı yok.' : c === s.cevap ? 'Doğru.' : 'Doğru cevap: ' + s.cevap + '.'));
      liste.appendChild(blok);
    });
    kutu.appendChild(liste);
    return kutu;
  }

  /* bitir: testCevapYukle yolu (test ve kart ayni) -> oturum bitti */
  function bitirYolu(ctx, V, harita) {
    return akis().testCevapYukle(ctx, V.t.id, harita).then(function (r) {
      if (!r || r.hata) return r || { hata: 'Sonuç kaydedilemedi' };
      V.o.bitti = true;
      return oturumKaydet(ctx, V.o).then(function () { return r; });
    });
  }

  /* =====================================================================================
     Soru modu (#soru-modu)
     ===================================================================================== */
  E.rotaEkle('soru-modu', function (ui) {
    var h = ui.h, kok = h('div', { id: 'sm-ekran', 'class': 'sc-ekran' });
    var ctx = null, k = null, sayac = 0, geri = null, ayrildi = false, bosNot = '', zaman = null, baslangic = Date.now();
    var cevapliyor = false, ilerliyor = false, sayfaAcik = false, sayfaUrl = null;
    var tekId = (ui.parametre && ui.parametre().soru) || null; // #soru-modu?soru=<id>: tek soruyla açılır (hata defterinden "Soruyu tekrar çöz")

    function canli() { return document.body.contains(kok); }
    function durdur() { if (zaman) { clearTimeout(zaman); zaman = null; } }
    function urlBirak() { if (sayfaUrl && sayfaUrl.serbest) { try { URL.revokeObjectURL(sayfaUrl.url); } catch (e) { } } sayfaUrl = null; }
    function cikis() { return h('a', { id: 'sm-cik', 'class': 'dugme', href: tekId ? '#hata' : '#bugun' }, 'Çık'); }
    function tekYok() {
      kok.textContent = '';
      kok.appendChild(h('div', { 'class': 'sc-ust' }, sayacEl(), cikis()));
      kok.appendChild(h('div', { 'class': 'sc-govde' },
        h('p', { id: 'sm-bos', 'class': 'sc-bos', role: 'status' }, 'Bu soru bu cihazın bankasında bulunamadı: bu cihazda soru bankası yok ya da soru silinmiş olabilir.'),
        h('p', { 'class': 'sc-soluk' }, 'Hata kaydın duruyor; soru bankası olan cihazda ya da başka sorulardan çözebilirsin.'),
        h('a', { 'class': 'dugme', href: '#hata' }, 'Hata defteri'),
        h('a', { 'class': 'dugme', href: '#soru-modu' }, 'Soru modu')));
    }
    function sayacEl() { return h('p', { id: 'sm-sayac', 'class': 'sc-sayac' }, 'bugün ' + sayac + ' soru'); }

    function yukle() {
      durdur(); urlBirak(); sayfaAcik = false; geri = null; ilerliyor = false;
      if (tekId) {
        return ctx.depo.al('sorular', tekId).then(function (soru) {
          if (!canli()) return;
          if (!soru) { tekYok(); return; }
          return Promise.all([soru.paragraf ? ctx.depo.al('paragraflar', soru.paragraf) : null, akis().tekliSayac(ctx)]).then(function (r) {
            k = { soru: soru, paragraf: r[0] || null, konum: 0, kalan: 1 }; sayac = r[1]; baslangic = Date.now();
            if (canli()) ciz();
          });
        });
      }
      return akis().tekliSimdiki(ctx).then(function (x) {
        k = x; return akis().tekliSayac(ctx);
      }).then(function (n) {
        sayac = n; baslangic = Date.now();
        if (!canli()) return;
        if (k) return ciz();
        return ctx.depo.say('sorular').then(function (say) { if (!bosNot || bosNot === 'yok') bosNot = say ? '' : 'yok'; if (canli()) bos(); });
      });
    }
    function ileri() {
      if (ilerliyor || !canli()) return;
      ilerliyor = true; durdur();
      yukle();
    }
    function bos() {
      kok.textContent = '';
      kok.appendChild(h('div', { 'class': 'sc-ust' }, sayacEl(), cikis()));
      var govde = h('div', { 'class': 'sc-govde' });
      if (bosNot === 'yok') {
        govde.appendChild(h('p', { id: 'sm-bos', 'class': 'sc-bos' }, 'Bankada soru yok.'));
        govde.appendChild(h('p', { 'class': 'sc-soluk' }, 'Soru çöz sekmesinden bir deneme PDF’i ekleyebilirsin.'));
        govde.appendChild(h('a', { 'class': 'dugme', href: '#soru' }, 'Soru çöz'));
      } else {
        govde.appendChild(h('p', { id: 'sm-bos', 'class': 'sc-bos' }, bosNot === 'bitti' ? 'Çözülmemiş soru kalmadı.' : bosNot === 'hata' ? 'Yeni sıra kurulamadı.' : 'Sıra bitti. Seni bekleyen soru yok.'));
        govde.appendChild(h('p', { 'class': 'sc-soluk' }, 'Yeni sıra, çözülmemiş sorulardan karışık kurulur.'));
        govde.appendChild(h('button', { id: 'sm-yeniden', 'class': 'ana', type: 'button', onclick: function () {
          akis().tekliKur(ctx, { yeniden: true }).then(function (m) {
            if (m && m.hata) { bosNot = 'hata'; bos(); return; }
            if (!m || !m.sira || !m.sira.length) { bosNot = 'bitti'; bos(); return; }
            bosNot = ''; yukle();
          });
        } }, 'Yeni sıra kur'));
      }
      kok.appendChild(govde);
    }
    function ayril() {
      durdur();
      akis().tekliAyrildim(ctx).then(function () { // hiçbir yazim yapmaz
        if (!canli()) return;
        ayrildi = true; geri = null; ciz();
      });
    }
    function ayrildiCiz() {
      kok.textContent = '';
      kok.appendChild(h('div', { 'class': 'sc-ust' }, sayacEl(), cikis()));
      kok.appendChild(h('div', { 'class': 'sc-govde' },
        h('p', { id: 'sm-ayrildi', 'class': 'sc-bos' }, 'Soru seni bekliyor.'),
        h('p', { 'class': 'sc-soluk' }, 'Hiçbir şey kaydedilmedi; soru sırada aynı yerde duruyor.'),
        h('button', { id: 'sm-don', 'class': 'ana', type: 'button', onclick: function () { ayrildi = false; yukle(); } }, 'Döndüm')));
    }
    function sec(harf) {
      if (cevapliyor || geri) return;
      cevapliyor = true; durdur();
      var sn = Math.min(900, Math.max(0, Math.round((Date.now() - baslangic) / 1000)));
      var soru = k.soru;
      akis().tekliCevapla(ctx, soru.id, harf, sn).then(function (r) {
        cevapliyor = false;
        if (!canli()) return;
        if (!r || r.hata) { var e = document.getElementById('sm-hata'); if (e) e.textContent = 'Cevap kaydedilemedi, tekrar dene.'; return; }
        geri = { secilen: harf, dogru: r.dogru, dogruHarf: r.dogruHarf };
        return akis().tekliSayac(ctx).then(function (n) {
          sayac = n; if (!canli()) return;
          ciz();
          if (!sayfaAcik && !tekId) zaman = setTimeout(ileri, S.OTO_SONRAKI_MS);
        });
      });
    }
    function ciz() {
      if (ayrildi) { ayrildiCiz(); return; }
      var soru = k.soru, par = k.paragraf, taslak = soru.durum !== 'onayli';
      kok.textContent = '';
      kok.appendChild(h('div', { 'class': 'sc-ust' }, sayacEl(), h('button', { id: 'sm-ayrildim', type: 'button', onclick: ayril }, 'Ayrıldım')));
      var govde = h('div', { 'class': 'sc-govde' });
      govde.appendChild(h('p', { id: 'sm-etiket', 'class': 'sc-etiket', hidden: !taslak }, taslak ? 'taslak' : ''));
      govde.appendChild(h('div', { id: 'sm-paragraf', 'class': 'sc-paragraf', hidden: !par }, par ? [par.baslik ? h('p', { 'class': 'sc-soluk' }, par.baslik) : null, h('p', {}, par.metin)] : null));
      govde.appendChild(h('p', { id: 'sm-soru', 'class': 'sc-soru' }, soru.metin));
      var sikler = h('div', { id: 'sm-sikler', 'class': 'sc-sikler', role: 'group', 'aria-label': 'Şıklar' });
      sikHarfleri(soru).forEach(function (hf) {
        var sinif = 'sc-sik sm-sik';
        if (geri) {
          if (soru.cevap) { if (hf === soru.cevap) sinif += ' dogru'; else if (hf === geri.secilen) sinif += ' yanlis'; }
          else if (hf === geri.secilen) sinif += ' secili';
        }
        sikler.appendChild(h('button', { type: 'button', 'class': sinif, 'data-harf': hf, 'aria-disabled': geri ? 'true' : false, onclick: function () { sec(hf); } },
          h('span', { 'class': 'sc-harf' }, hf), h('span', { 'class': 'sc-sik-metin' }, (soru.sik && soru.sik[hf]) || '')));
      });
      govde.appendChild(sikler);
      govde.appendChild(h('p', { id: 'sm-hata', 'class': 'hata-metni', role: 'alert' }, ''));
      if (geri) {
        if (!soru.cevap) govde.appendChild(h('p', { id: 'sm-notu', 'class': 'sc-not' }, 'cevap yok'));
        else govde.appendChild(h('p', { id: 'sm-geri', 'class': 'sc-not', role: 'status' }, geri.dogru ? 'Doğru.' : 'Doğru cevap: ' + soru.cevap + '.'));
      }
      // kaynak sayfa (kesme sirasi 5)
      var alan = h('div', { id: 'sm-sayfa-alan', 'class': 'sc-sayfa-alan', hidden: !sayfaAcik });
      var dugme = h('button', { id: 'sm-sayfa', type: 'button', 'aria-expanded': sayfaAcik ? 'true' : 'false', onclick: function () {
        sayfaAcik = !sayfaAcik; dugme.setAttribute('aria-expanded', sayfaAcik ? 'true' : 'false');
        dugme.textContent = sayfaAcik ? 'Sayfayı gizle' : 'Sayfayı göster';
        alan.hidden = !sayfaAcik; alan.textContent = '';
        if (!sayfaAcik) { urlBirak(); return; }
        durdur(); // sayfaya bakarken otomatik gecis olmaz
        ctx.depo.al('sayfalar', soru.sinav + ':' + soru.sayfa).then(function (rec) {
          if (!sayfaAcik || !canli()) return;
          urlBirak(); sayfaUrl = sayfaResmiUrl(rec);
          alan.appendChild(sayfaUrl ? h('img', { id: 'sm-sayfa-resim', src: sayfaUrl.url, alt: 'Sorunun kaynak sayfası' }) : h('p', { 'class': 'sc-soluk' }, 'Bu sayfanın görüntüsü kayıtlı değil.'));
        });
      } }, sayfaAcik ? 'Sayfayı gizle' : 'Sayfayı göster');
      govde.appendChild(dugme); govde.appendChild(alan);
      kok.appendChild(govde);
      var islem = h('div', { 'class': 'sc-islem' });
      if (geri && tekId) islem.appendChild(h('a', { id: 'sm-hataya-don', 'class': 'dugme ana', href: '#hata' }, 'Hata defterine dön'));
      else if (geri) islem.appendChild(h('button', { id: 'sm-sonraki', 'class': 'ana', type: 'button', onclick: ileri }, 'Sonraki'));
      else if (!tekId) islem.appendChild(h('button', { id: 'sm-sonra', type: 'button', onclick: function () {
        durdur(); akis().tekliSonra(ctx).then(function () { if (canli()) yukle(); });
      } }, 'Sonra'));
      islem.appendChild(cikis());
      kok.appendChild(islem);
    }

    kok.appendChild(h('p', { 'class': 'sc-soluk' }, 'Soru hazırlanıyor…'));
    ui.hazir.then(function (c) {
      ctx = c;
      if (!c) { hataEkrani(h, kok, 'Soru bankası açılamadı' + (ui.hataMetni ? ': ' + ui.hataMetni : '.')); return; }
      if (tekId) return yukle();
      return akis().tekliKur(c).then(function (m) {
        if (m && m.hata) { hataEkrani(h, kok, 'Soru sırası kurulamadı.'); return; }
        return yukle();
      });
    });
    return kok;
  });

  /* =====================================================================================
     Ekran testi (#soru-test)
     ===================================================================================== */
  E.rotaEkle('soru-test', function (ui) {
    var h = ui.h, kok = h('div', { id: 'st-ekran', 'class': 'sc-ekran' });
    var ctx = null, V = null, sureZaman = null, acilis = 0, bitiyor = false;

    function canli() { return document.body.contains(kok); }
    function sureDurdur() { if (sureZaman) { clearInterval(sureZaman); sureZaman = null; } }

    function sonucGoster() {
      sureDurdur(); kok.textContent = '';
      kok.appendChild(sonucCiz(ui, ctx, V, false));
    }

    function cozumCiz() {
      var o = V.o, t = V.t, sinav = t.kip === 'ekran-sinav', ogren = t.kip === 'ekran-ogrenme', soruMap = {};
      V.sorular.forEach(function (s) { soruMap[s.id] = s; });
      var n = t.sorular.length, sureliMi = sinav && t.sureDk > 0;
      sureDurdur(); kok.textContent = '';
      acilis = Date.now();

      var ilerleme = h('span', { id: 'st-ilerleme' });
      var sureEl = h('span', { id: 'st-sure', role: 'timer', hidden: !sureliMi });
      kok.appendChild(h('div', { 'class': 'sc-ust' },
        h('div', { 'class': 'sc-ust-sol' }, h('p', { id: 'st-baslik', 'class': 'sc-baslik' }, t.ad), h('p', { 'class': 'sc-soluk sc-sat' }, ilerleme, ' ', sureEl)),
        h('a', { id: 'st-cik', 'class': 'dugme', href: '#bugun' }, 'Çık')));
      var doldu = h('div', { id: 'st-sure-doldu', 'class': 'sc-uyari', role: 'status', hidden: true },
        h('p', {}, 'Süre doldu. İstersen şimdi bitir, istersen devam et.'),
        h('div', { 'class': 'sc-islem sc-islem-yan' },
          h('button', { id: 'st-sure-bitir', 'class': 'ana', type: 'button', onclick: function () { bitir(); } }, 'Bitir'),
          h('button', { id: 'st-sure-devam', type: 'button', onclick: function () { o.sureAsildi = true; doldu.hidden = true; sureEl.textContent = 'süre doldu'; sureDurdur(); persist(); } }, 'Devam et')));
      kok.appendChild(doldu);
      var gorunumDugme = h('button', { id: 'st-gorunum', type: 'button', onclick: function () {
        o.gorunum = o.gorunum === 'optik' ? 'liste' : 'optik'; oturumKaydet(ctx, o); govdeCiz();
      } }, '');
      kok.appendChild(h('div', { 'class': 'sc-islem' }, gorunumDugme));
      var govde = h('div', { id: 'st-govde' });
      kok.appendChild(govde);
      kok.appendChild(h('div', { 'class': 'sc-islem' }, h('button', { id: 'st-bitir', 'class': 'ana', type: 'button', onclick: function () { bitir(); } }, 'Bitir')));
      kok.appendChild(h('p', { id: 'st-hata', 'class': 'hata-metni', role: 'alert' }, ''));

      function persist() { o.gecenMs = (o.gecenMs || 0) + (Date.now() - acilis); acilis = Date.now(); return oturumKaydet(ctx, o); }
      function sinifEki(soruId, hf) {
        var c = o.cevap[soruId], s = soruMap[soruId], ek = '';
        if (c === hf) ek += ' secili';
        if (ogren && c && s && s.cevap) { if (hf === s.cevap) ek += ' dogru'; else if (hf === c) ek += ' yanlis'; }
        return ek;
      }
      function ilerlemeYaz() {
        var say = 0; t.sorular.forEach(function (id) { if (o.cevap[id]) say++; });
        ilerleme.textContent = say + '/' + n + ' cevaplandı';
      }
      function tazele(soruId) {
        var l = kok.querySelectorAll('[data-soru="' + soruId + '"]');
        for (var i = 0; i < l.length; i++) {
          var e = l[i];
          if (e.classList.contains('st-not')) {
            var s = soruMap[soruId], c = o.cevap[soruId], m = '';
            if (ogren && c) m = !s || !s.cevap ? 'Bu soruda cevap anahtarı yok.' : c === s.cevap ? 'Doğru.' : 'Doğru cevap: ' + s.cevap + '.';
            e.textContent = m; e.hidden = !m;
          } else {
            var hf = e.getAttribute('data-harf');
            e.className = e.getAttribute('data-taban') + sinifEki(soruId, hf);
            e.setAttribute('aria-pressed', o.cevap[soruId] === hf ? 'true' : 'false');
          }
        }
        ilerlemeYaz();
      }
      function cevapVer(soruId, hf) {
        if (ogren && o.cevap[soruId]) return; // öğrenmede ilk seçim kilitlenir
        if (o.cevap[soruId] === hf) delete o.cevap[soruId]; else o.cevap[soruId] = hf;
        tazele(soruId); persist();
      }
      function sikDugmesi(s, hf) {
        return h('button', { type: 'button', 'class': 'sc-sik st-sik' + sinifEki(s.id, hf), 'data-taban': 'sc-sik st-sik', 'data-soru': s.id, 'data-harf': hf, 'aria-pressed': o.cevap[s.id] === hf ? 'true' : 'false',
          onclick: function () { cevapVer(s.id, hf); } },
          h('span', { 'class': 'sc-harf' }, hf), h('span', { 'class': 'sc-sik-metin' }, (s.sik && s.sik[hf]) || ''));
      }
      function soruBlok(i) {
        var s = t.sorular[i] && soruMap[t.sorular[i]]; if (!s) return h('p', {}, '');
        var blok = h('section', { 'class': 'st-soru', 'data-id': s.id });
        var onceki = i > 0 ? soruMap[t.sorular[i - 1]] : null;
        if (s.paragraf && V.par[s.paragraf] && (i === 0 || o.gorunum === 'optik' || !onceki || onceki.paragraf !== s.paragraf)) {
          blok.appendChild(h('div', { 'class': 'st-paragraf' }, V.par[s.paragraf].baslik ? h('p', { 'class': 'sc-soluk' }, V.par[s.paragraf].baslik) : null, h('p', {}, V.par[s.paragraf].metin)));
        }
        blok.appendChild(h('p', { 'class': 'st-metin' }, h('span', { 'class': 'st-no' }, (i + 1) + '. '), s.metin));
        var sikler = h('div', { 'class': 'sc-sikler', role: 'group', 'aria-label': (i + 1) + '. soru şıkları' });
        sikHarfleri(s).forEach(function (hf) { sikler.appendChild(sikDugmesi(s, hf)); });
        blok.appendChild(sikler);
        blok.appendChild(h('p', { 'class': 'sc-not st-not', 'data-soru': s.id, hidden: true }, ''));
        return blok;
      }
      function govdeCiz() {
        govde.textContent = '';
        gorunumDugme.textContent = o.gorunum === 'optik' ? 'Listeye dön' : 'Optik form';
        gorunumDugme.setAttribute('aria-pressed', o.gorunum === 'optik' ? 'true' : 'false');
        if (o.gorunum === 'optik') {
          var tek = h('div', { id: 'st-tek' });
          var optik = h('div', { id: 'st-optik', 'class': 'st-optik', role: 'group', 'aria-label': 'Optik cevap formu' });
          var konum = Math.min(Math.max(o.konum || 0, 0), n - 1);
          var git = function (j) { o.konum = Math.min(Math.max(j, 0), n - 1); oturumKaydet(ctx, o); govdeCiz(); };
          tek.appendChild(soruBlok(konum));
          tek.appendChild(h('div', { 'class': 'sc-islem sc-islem-yan' },
            h('button', { id: 'st-onceki', type: 'button', onclick: function () { git(konum - 1); } }, 'Önceki'),
            h('button', { id: 'st-sonraki', type: 'button', onclick: function () { git(konum + 1); } }, 'Sonraki')));
          t.sorular.forEach(function (id, i) {
            var satir = h('div', { 'class': 'st-optik-satir' + (i === konum ? ' aktif' : '') });
            satir.appendChild(h('button', { type: 'button', 'class': 'st-optik-no', 'aria-label': (i + 1) + '. soruya git', 'aria-current': i === konum ? 'true' : false, onclick: function () { git(i); } }, String(i + 1)));
            HARFLER.forEach(function (hf) {
              satir.appendChild(h('button', { type: 'button', 'class': 'st-optik-sik' + sinifEki(id, hf), 'data-taban': 'st-optik-sik', 'data-soru': id, 'data-harf': hf, 'aria-label': (i + 1) + '. soru ' + hf, 'aria-pressed': o.cevap[id] === hf ? 'true' : 'false',
                onclick: function () { cevapVer(id, hf); if (i !== konum) git(i); } }, hf));
            });
            optik.appendChild(satir);
          });
          govde.appendChild(tek); govde.appendChild(optik);
        } else {
          var liste = h('div', { id: 'st-liste', 'class': 'sc-liste' });
          for (var i = 0; i < n; i++) liste.appendChild(soruBlok(i));
          govde.appendChild(liste);
        }
        t.sorular.forEach(function (id) { if (o.cevap[id]) tazele(id); });
        ilerlemeYaz();
      }
      function bitir() {
        if (bitiyor) return; bitiyor = true; sureDurdur();
        var harita = {};
        t.sorular.forEach(function (id) { harita[id] = o.cevap[id] || null; });
        persist().then(function () { return bitirYolu(ctx, V, harita); }).then(function (r) {
          bitiyor = false;
          if (!canli()) return;
          if (!r || r.hata) { document.getElementById('st-hata').textContent = 'Sonuç kaydedilemedi, tekrar dene.'; return; }
          return oturumYukle(ctx).then(function (v2) { if (v2 && canli()) { V = v2; sonucGoster(); } });
        });
      }
      function sureTik() {
        if (!canli()) { sureDurdur(); return; }
        var gecen = (o.gecenMs || 0) + (Date.now() - acilis), kalan = t.sureDk * 60000 - gecen;
        if (kalan <= 0) {
          sureEl.textContent = 'süre doldu';
          if (!o.sureAsildi) doldu.hidden = false;
          sureDurdur(); persist(); return;
        }
        var sn = Math.ceil(kalan / 1000), dk = Math.floor(sn / 60), r = sn % 60;
        sureEl.textContent = 'kalan ' + dk + ':' + (r < 10 ? '0' : '') + r;
        if (sn % 15 === 0) persist();
      }
      govdeCiz();
      if (sureliMi) {
        if (o.sureAsildi) sureEl.textContent = 'süre doldu';
        else { sureTik(); if (!o.sureAsildi && t.sureDk * 60000 - (o.gecenMs || 0) - (Date.now() - acilis) > 0) sureZaman = setInterval(sureTik, 1000); }
      }
      var kapanis = function () { if (!canli()) { root.removeEventListener('pagehide', kapanis); return; } persist(); };
      root.addEventListener('pagehide', kapanis);
    }

    kok.appendChild(h('p', { 'class': 'sc-soluk' }, 'Test hazırlanıyor…'));
    ui.hazir.then(function (c) {
      ctx = c;
      if (!c) { hataEkrani(h, kok, 'Soru bankası açılamadı.'); return; }
      return oturumYukle(c).then(function (v) {
        if (!v || !v.t) { hataEkrani(h, kok, 'Açık test yok. Soru çöz sekmesinden yeni bir test başlat.'); return; }
        if (v.o.kip === 'kart' || v.t.kip === 'kart') { location.hash = '#soru-kart'; return; }
        V = v;
        if (v.t.bitti && v.t.sonuc) sonucGoster(); else cozumCiz();
      });
    });
    return kok;
  });

  /* =====================================================================================
     Kart kipi (#soru-kart)
     ===================================================================================== */
  E.rotaEkle('soru-kart', function (ui) {
    var h = ui.h, kok = h('div', { id: 'sk-ekran', 'class': 'sc-ekran' });
    var ctx = null, V = null, bitiyor = false;
    function canli() { return document.body.contains(kok); }

    function sonucGoster() { kok.textContent = ''; kok.appendChild(sonucCiz(ui, ctx, V, true)); }

    function bitir() {
      if (bitiyor) return; bitiyor = true;
      var harita = {}, soruMap = {};
      V.sorular.forEach(function (s) { soruMap[s.id] = s; });
      V.t.sorular.forEach(function (id) {
        var s = soruMap[id];
        harita[id] = V.o.isaret[id] === 'bildim' && s && s.cevap ? s.cevap : null; // Bildim = doğru, Bilemedim/işaretsiz = boş
      });
      bitirYolu(ctx, V, harita).then(function (r) {
        bitiyor = false;
        if (!canli()) return;
        if (!r || r.hata) { var e = document.getElementById('sk-hata'); if (e) e.textContent = 'Sonuç kaydedilemedi, tekrar dene.'; return; }
        return oturumYukle(ctx).then(function (v2) { if (v2 && canli()) { V = v2; sonucGoster(); } });
      });
    }

    function ciz() {
      var o = V.o, t = V.t, n = t.sorular.length, konum = o.konum || 0;
      if (konum >= n) { bitir(); return; }
      var soru = V.sorular.filter(function (s) { return s.id === t.sorular[konum]; })[0];
      if (!soru) { o.konum = konum + 1; oturumKaydet(ctx, o); ciz(); return; }
      var par = soru.paragraf ? V.par[soru.paragraf] : null, goster = !!o.goster;
      kok.textContent = '';
      kok.appendChild(h('div', { 'class': 'sc-ust' },
        h('div', { 'class': 'sc-ust-sol' }, h('p', { id: 'st-baslik', 'class': 'sc-baslik' }, t.ad), h('p', { id: 'sk-ilerleme', 'class': 'sc-soluk sc-sat' }, (konum + 1) + '/' + n)),
        h('a', { id: 'sk-cik', 'class': 'dugme', href: '#bugun' }, 'Çık')));
      var govde = h('div', { 'class': 'sc-govde' });
      if (par) govde.appendChild(h('div', { id: 'sk-paragraf', 'class': 'sc-paragraf' }, par.baslik ? h('p', { 'class': 'sc-soluk' }, par.baslik) : null, h('p', {}, par.metin)));
      govde.appendChild(h('p', { id: 'sk-soru', 'class': 'sc-soru' }, soru.metin));
      var sikler = h('div', { id: 'sk-sikler', 'class': 'sc-sikler', hidden: !o.sikGoster });
      var sikOnay = h('input', { type: 'checkbox', id: 'sk-sik-goster', checked: !!o.sikGoster, onchange: function () { o.sikGoster = this.checked; oturumKaydet(ctx, o); sikler.hidden = !o.sikGoster; } });
      govde.appendChild(h('label', { 'class': 'sc-onay', 'for': 'sk-sik-goster' }, sikOnay, h('span', {}, 'Şıkları göster')));
      sikHarfleri(soru).forEach(function (hf) {
        var sinif = 'sc-sik sc-sik-oku';
        if (goster && soru.cevap && hf === soru.cevap) sinif += ' dogru';
        sikler.appendChild(h('div', { 'class': sinif }, h('span', { 'class': 'sc-harf' }, hf), h('span', { 'class': 'sc-sik-metin' }, (soru.sik && soru.sik[hf]) || '')));
      });
      govde.appendChild(sikler);
      if (goster) {
        var metin = soru.cevap ? 'Cevap: ' + soru.cevap + (soru.sik && soru.sik[soru.cevap] ? ' · ' + soru.sik[soru.cevap] : '') : 'Bu soruda cevap anahtarı yok.';
        govde.appendChild(h('p', { id: 'sk-cevap', 'class': 'sc-not', role: 'status' }, metin));
      }
      govde.appendChild(h('p', { id: 'sk-hata', 'class': 'hata-metni', role: 'alert' }, ''));
      kok.appendChild(govde);
      var islem = h('div', { 'class': 'sc-islem' });
      function isaretle(deger) {
        o.isaret[soru.id] = deger; o.konum = konum + 1; o.goster = false;
        oturumKaydet(ctx, o).then(function () { if (canli()) ciz(); });
      }
      if (!goster) {
        islem.appendChild(h('button', { id: 'sk-goster', 'class': 'ana', type: 'button', onclick: function () { o.goster = true; oturumKaydet(ctx, o); ciz(); } }, 'Cevabı göster'));
      } else {
        islem.appendChild(h('div', { 'class': 'sc-islem-yan' },
          h('button', { id: 'sk-bilemedim', type: 'button', onclick: function () { isaretle('bilemedim'); } }, 'Bilemedim'),
          h('button', { id: 'sk-bildim', 'class': 'ana', type: 'button', onclick: function () { isaretle('bildim'); } }, 'Bildim')));
      }
      islem.appendChild(h('button', { id: 'sk-bitir', type: 'button', onclick: bitir }, 'Bitir'));
      kok.appendChild(islem);
    }

    kok.appendChild(h('p', { 'class': 'sc-soluk' }, 'Kartlar hazırlanıyor…'));
    ui.hazir.then(function (c) {
      ctx = c;
      if (!c) { hataEkrani(h, kok, 'Soru bankası açılamadı.'); return; }
      return oturumYukle(c).then(function (v) {
        if (!v || !v.t) { hataEkrani(h, kok, 'Açık kart oturumu yok. Soru çöz sekmesinden yeni bir tane başlat.'); return; }
        if (v.t.kip !== 'kart' && v.o.kip !== 'kart') { location.hash = '#soru-test'; return; }
        V = v;
        if (v.t.bitti && v.t.sonuc) sonucGoster(); else ciz();
      });
    });
    return kok;
  });

  /* =====================================================================================
     Cöz formu paneli (#sb-coz; Soru cöz sekmesi, sira 40)
     ===================================================================================== */
  E.panelEkle('coz', 40, function (ui) {
    var h = ui.h;
    function alan(etiket, id, girdi) { return h('div', { 'class': 'sc-alan' }, h('label', { 'for': id }, etiket), girdi); }
    function onay(id, etiket, deger) {
      return h('label', { 'class': 'sc-onay', 'for': id }, h('input', { type: 'checkbox', id: id, checked: !!deger }), h('span', {}, etiket));
    }
    var sinavSec = h('select', { id: 'sbf-sinav' }, h('option', { value: '' }, 'Tüm sınavlar'));
    var konuSec = h('select', { id: 'sbf-konu' }, h('option', { value: '' }, 'Tüm konular'));
    var sayiG = h('input', { type: 'number', id: 'sbf-sayi', min: '1', step: '1', inputmode: 'numeric', value: '20' });
    var tohumG = h('input', { type: 'text', id: 'sbf-tohum', inputmode: 'numeric', placeholder: 'boşsa her seferinde farklı', autocomplete: 'off' });
    var kipSec = h('select', { id: 'sbf-kip' },
      h('option', { value: 'ekran-sinav' }, 'Sınav gibi (cevaplar sonda)'),
      h('option', { value: 'ekran-ogrenme' }, 'Öğrenme (anında geri bildirim)'),
      h('option', { value: 'kart' }, 'Kart kart'));
    var sureG = h('input', { type: 'number', id: 'sbf-sure', min: '0', step: '1', inputmode: 'numeric', value: '0' });
    var ileti = h('p', { id: 'sbf-ileti', 'class': 'hata-metni', role: 'alert' }, '');
    var devam = h('a', { id: 'sb-oturum-devam', 'class': 'dugme', href: '#soru-test', hidden: true }, 'Açık testi sürdür');
    var calisiyor = false;
    /* #soru?konu=<konu> (Hata defterinden): konu önceden seçilir; bankada yoksa uyarı + normal akış (tüm sorulardan) */
    var istenenKonu = String((ui.parametre && ui.parametre().konu) || '').trim(), konuUygulandi = !istenenKonu;
    var konuYok = h('p', { id: 'sb-konu-yok', 'class': 'sc-uyari', role: 'status', hidden: true }, 'Bu konuda soru yok; tüm sorulardan çözebilirsin.');

    var yanlisNot = h('p', { id: 'sb-yanlis-not', 'class': 'sc-uyari', role: 'status', hidden: true }, 'Bu hatalar sorunun konusu olmadan kaydedildi; “Yalnız yanlış yaptıklarım” seçili, yanlışlarından çözebilirsin.');

    function doldur(sec, ilk, liste) {
      var secili = sec.value; sec.textContent = '';
      sec.appendChild(h('option', { value: '' }, ilk));
      liste.forEach(function (x) { sec.appendChild(h('option', { value: x[0] }, x[1])); });
      if (secili) sec.value = secili;
    }
    function secenekleriYukle() {
      ui.hazir.then(function (ctx) {
        if (!ctx) return;
        ctx.depo.hepsi('sinavlar').then(function (l) {
          l.sort(function (a, b) { return a.ad < b.ad ? -1 : a.ad > b.ad ? 1 : 0; });
          doldur(sinavSec, 'Tüm sınavlar', l.map(function (s) { return [s.id, s.ad]; }));
        });
        ctx.depo.hepsi('sorular').then(function (l) {
          var m = {}; l.forEach(function (s) { if (s.konu) m[s.konu] = 1; });
          doldur(konuSec, 'Tüm konular', Object.keys(m).sort().map(function (x) { return [x, x]; }));
          if (!konuUygulandi) {
            konuUygulandi = true;
            var bul = Object.keys(m).filter(function (x) { return x.trim().toLocaleLowerCase('tr') === istenenKonu.trim().toLocaleLowerCase('tr'); })[0];
            /* Bankadan gelen hata kayıtlarının konusu, soruda konu yoksa 'Soru bankası'dır (Soru.hataKaydi): bankada böyle bir konu hiç olmaz.
               O sözde konuda (ve konusu bankada bulunmayan ama sbh- hata kaydı olan konuda) çıkmaz sokak yerine yanlışlarından çözdür (B5). */
            var anahtar = istenenKonu.trim().toLocaleLowerCase('tr');
            var hataVar = anahtar === 'soru bankası' || (ui.durum().hata || []).some(function (x) {
              return x && String(x.id).indexOf('sbh-') === 0 && String(x.konu || '').trim().toLocaleLowerCase('tr') === anahtar;
            });
            if (bul) konuSec.value = bul;
            else if (hataVar) { var yc = document.getElementById('sbf-yanlis'); if (yc) yc.checked = true; daha.open = true; yanlisNot.hidden = false; }
            else konuYok.hidden = false;
            var tb = document.getElementById('sb-test-baslat'); /* "Testi başlat" ekranda kalsın (kat açıldıysa form uzar) */
            if (tb && tb.scrollIntoView) setTimeout(function () { try { tb.scrollIntoView({ block: 'center' }); } catch (e) { } }, 0);
          }
        });
        ctx.depo.al('meta', 'oturum').then(function (o) {
          if (!o || !o.testId) return;
          return ctx.depo.al('testler', o.testId).then(function (t) {
            if (!t || t.bitti) return;
            devam.hidden = false; devam.href = t.kip === 'kart' ? '#soru-kart' : '#soru-test';
            devam.textContent = 'Açık testi sürdür: ' + t.id;
          });
        });
      });
    }
    sinavSec.addEventListener('focus', secenekleriYukle);
    konuSec.addEventListener('focus', secenekleriYukle);
    secenekleriYukle();

    function istek() {
      var sayi = parseInt(sayiG.value, 10);
      if (!(sayi >= 1)) { ileti.textContent = 'Soru sayısı 1 ya da daha büyük olmalı.'; return null; }
      var f = {};
      if (sinavSec.value) f.sinav = sinavSec.value;
      if (konuSec.value) f.konu = konuSec.value;
      if (document.getElementById('sbf-cozulmemis').checked) f.cozulmemis = true;
      if (document.getElementById('sbf-yanlis').checked) f.yanlis = true;
      if (document.getElementById('sbf-taslaksiz').checked) f.taslaksiz = true;
      var sure = parseInt(sureG.value, 10);
      return { sayi: sayi, filtre: f, tohum: tohumSayisi(tohumG.value), sure: sure > 0 ? sure : 0 };
    }
    function baslat(pdf) {
      if (calisiyor) return;
      ileti.textContent = '';
      var ist = istek(); if (!ist) return;
      calisiyor = true;
      ui.hazir.then(function (ctx) {
        if (!ctx) { ileti.textContent = 'Soru bankası açılamadı.'; return; }
        var kip = pdf ? 'pdf' : kipSec.value;
        var o = { sayi: ist.sayi, filtre: ist.filtre, kip: kip };
        if (ist.tohum !== undefined) o.tohum = ist.tohum;
        if (pdf) o.anahtarDahil = !!document.getElementById('sbf-anahtar-dahil').checked;
        else if (kip === 'ekran-sinav') o.sureDk = ist.sure;
        return akis().testHazirla(ctx, o).then(function (t) {
          if (!t || t.hata) { ileti.textContent = (t && t.hata) || 'Test hazırlanamadı.'; return; }
          if (pdf) { location.hash = '#soru-pdf'; return; }
          return ctx.depo.koy('meta', { id: 'oturum', testId: t.id, kip: t.kip, cevap: {}, isaret: {}, konum: 0, gorunum: 'liste', sikGoster: false, goster: false, gecenMs: 0, sureAsildi: false, bas: Date.now() })
            .then(function () { location.hash = t.kip === 'kart' ? '#soru-kart' : '#soru-test'; });
        });
      }).then(function () { calisiyor = false; }, function () { calisiyor = false; ileti.textContent = 'Test hazırlanamadı.'; });
    }
    var kipNot = h('p', { 'class': 'soluk', style: 'margin:.25rem 0 0' }, 'Sınav gibi: cevaplar test bitince görünür. Öğrenme: her sorudan sonra doğrusu görünür. Kart kart: soruları kart gibi tek tek çevirirsin.');
    var daha = h('details', { id: 'sd-daha', 'class': 'sd-alt' }, h('summary', {}, 'Daha fazla seçenek'),
      onay('sbf-cozulmemis', 'Yalnız çözülmemişler', false),
      onay('sbf-yanlis', 'Yalnız yanlış yaptıklarım', false),
      onay('sbf-taslaksiz', 'Yalnız taslak olmayanlar', false),
      h('div', { 'class': 'sc-alan' }, h('label', { 'for': 'sbf-kip' }, 'Kip'), kipSec, kipNot),
      alan('Aynı soruları tekrar getirmek için kod', 'sbf-tohum', tohumG));
    function kipDegisti() { var sinav = kipSec.value === 'ekran-sinav'; sureG.disabled = !sinav; }
    kipSec.addEventListener('change', kipDegisti); kipDegisti();

    return h('div', { id: 'sb-coz', 'class': 'sc-coz' },
      devam,
      alan('Sınav / deneme', 'sbf-sinav', sinavSec),
      konuYok, yanlisNot,
      alan('Konu', 'sbf-konu', konuSec),
      h('div', { 'class': 'sc-iki' }, alan('Soru sayısı', 'sbf-sayi', sayiG), alan('Süre (dk, 0 = süresiz)', 'sbf-sure', sureG)),
      /* Sık kullanılmayanlar tek katta (bölüm başına en çok bir kat): süzgeç kutuları, tekrar kodu, kip. Kimlikler aynı; ?konu=Soru bankası "yanlış"ı işaretlerse kat açık gelir. */
      daha,
      ileti,
      h('div', { 'class': 'sc-islem' },
        h('button', { id: 'sb-test-baslat', 'class': 'ana', type: 'button', onclick: function () { baslat(false); } }, 'Testi başlat')),
      h('div', { 'class': 'sc-pdf' },
        onay('sbf-anahtar-dahil', 'PDF’e cevap anahtarı sayfası ekle', false),
        h('button', { id: 'sb-pdf-hazirla', type: 'button', onclick: function () { baslat(true); } }, 'Test PDF’si hazırla')));
  });
})(typeof window !== 'undefined' ? window : this);
