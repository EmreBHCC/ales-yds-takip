/* Soru bankası: arayüz iskeleti (şef yazdı; paneller ve rotalar ayrı dosyalarda kayıt olur).
   Sözleşme: IMPLEMENTATION.md "Soru bankası" → Arayüz.
   - app.js `SoruEkran.kur(ui)` çağırır; `ui` = { h, ekle, durum(), durumDegistir(fn), kaydet, yenile, bugun, onayla, KONULAR, tarihTR, id, cihaz }.
   - `SoruEkran.panelEkle(ad, sira, fn)`: Soru çöz sekmesindeki `#soru-banka` bölümüne panel ekler; `fn(ui)` bir element döner.
     Depo açılmadan önce `ui.ctx` null'dur: depoya erişen kod `ui.hazir.then(function (ctx) { ... })` kullanır.
   - `SoruEkran.rotaEkle(ad, fn)`: tam ekran rota (`soru-modu`, `soru-test`, `soru-kart`, `soru-pdf`); `fn(ui)` bir element döner.
   Panel sıraları: 10 özet/liste, 20 içe aktar, 30 doğrulama (bu dosya), 40 çöz formu, 50 cevap yükle, 60 paket (başka dosyalar). */
(function (root) {
  'use strict';
  var paneller = [], rotalar = {}, ui = null, dinleyiciler = [];
  var api = {
    ui: null, hazir: null,
    panelEkle: function (ad, sira, fn) { paneller.push({ ad: ad, sira: sira, fn: fn }); },
    rotaEkle: function (ad, fn) { rotalar[ad] = fn; },
    /* Paket E: tek paneli ayrı kurar (Soru çöz ekranı bölümleri kendi <details>'ine yerleştirir). Panel yoksa null. */
    panel: function (ad) {
      var h = ui.h, p = paneller.filter(function (x) { return x.ad === ad; })[0];
      if (!p) return null;
      try { return p.fn(ui); }
      catch (e) { return h('p', { 'class': 'hata-metni', role: 'alert' }, 'Bölüm açılamadı (' + ad + '): ' + (e && e.message || e)); }
    },
    /* Banka özeti her yenilendiğinde fn({soru, sinav, onayli, taslak, hata}) çağrılır; fn false dönerse düşer (ekran kapanmış). */
    dinle: function (fn) { dinleyiciler.push(fn); },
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

  /* =====================================================================================================
     Bankanın özet/liste, içe aktar ve doğrulama panelleri.
     Ortak ilke: çıkarılan hiçbir soru Emre onaylamadan "doğru" sayılmaz; ama hiçbir şey kilitlenmez (uyarı + yine de devam).
     ===================================================================================================== */
  var HARFLER = ['A', 'B', 'C', 'D', 'E'];
  var bus = { ozetYenile: function () { return Promise.resolve(); }, dogrulamaAc: function () { return Promise.resolve(); } };
  api.dogrulamaAc = function (sinavId, secenek) { return bus.dogrulamaAc(sinavId, secenek); };
  api.ozetYenile = function () { return bus.ozetYenile(); };
  function dinleyicilereHaber(o) { dinleyiciler = dinleyiciler.filter(function (f) { try { return f(o) !== false; } catch (e) { return false; } }); }

  function bosluklar(s) { return String(s === undefined || s === null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function kaydir(el) { try { el.scrollIntoView({ block: 'start' }); } catch (e) { /* eski tarayıcı */ } }
  function turEtiketi(t) { return t === 'yds' ? 'YDS' : t === 'ales-sozel' ? 'ALES sözel' : 'ALES sayısal'; }
  function beklenenVarsayilan(t) { return t === 'yds' ? 80 : 50; }
  var UYARI_METNI = {
    'sik-sayisi': 'şık sayısı 5 değil', 'kisa': 'çok kısa', 'guven-dusuk': 'OCR güveni düşük', 'numara-sicramasi': 'numara atlamış',
    'kopya-numara': 'aynı numara iki kez', 'ayristirilamadi': 'ayrıştırılamadı'
  };

  /* ---------- Panel 10: özet ve sınav listesi ---------- */
  api.panelEkle('özet', 10, function (ui) {
    var h = ui.h;
    var ozet = h('p', { id: 'sb-ozet', 'class': 'sb-ozet', role: 'status' });
    var kal = h('p', { id: 'sb-kalicilik', 'class': 'sb-uyari', hidden: true });
    var liste = h('div', { id: 'sb-liste', 'class': 'sb-liste' });
    var kok = h('div', { 'class': 'sb-panel' }, ozet, kal, liste);

    function sinavSatiri(s, say) {
      var yarim = s.sayfaSayisi > 0 && say.sayfa < s.sayfaSayisi && say.soru === 0;
      var silDugme = h('button', { type: 'button', 'class': 'sb-sil' }, 'Sil'), zaman = null;
      silDugme.addEventListener('click', function () {
        if (!silDugme.dataset.emin) {
          silDugme.dataset.emin = '1'; silDugme.textContent = 'Silmek için bir kez daha dokun';
          zaman = setTimeout(function () { delete silDugme.dataset.emin; silDugme.textContent = 'Sil'; }, 5000);
          return;
        }
        clearTimeout(zaman); silDugme.disabled = true;
        ui.hazir.then(function (ctx) { return root.SoruAkis.sinavSil(ctx, s.id); }).then(function () {
          var dog = document.getElementById('sb-dogrulama');
          if (dog && dog.dataset.sinav === s.id) dog.hidden = true;
          return yenile();
        });
      });
      return h('div', { 'class': 'sb-sinav', 'data-id': s.id },
        h('div', { 'class': 'sb-sinav-bilgi' },
          h('strong', {}, s.ad), ' ', h('span', { 'class': 'rozet ' + (s.tur === 'yds' ? 'yds' : 'ales') }, turEtiketi(s.tur)),
          h('div', { 'class': 'soluk' }, say.soru + ' soru' + (say.taslak ? ' · ' + say.taslak + ' taslak' : '') + (yarim ? ' · yarım kaldı (' + say.sayfa + '/' + s.sayfaSayisi + ' sayfa okundu): aynı dosyayı yeniden seçersen sürer' : ''))),
        h('div', { 'class': 'sb-islem' },
          h('button', { type: 'button', 'class': 'sb-dogrula', onclick: function () { bus.dogrulamaAc(s.id); } }, 'Kontrol et ve onayla'),
          h('button', { type: 'button', 'class': 'sb-anahtar-ac', onclick: function () { bus.dogrulamaAc(s.id, { anahtar: true }); } }, 'Doğru cevapları gir (anahtar)'),
          silDugme));
    }

    function yenile() {
      return ui.hazir.then(function (ctx) {
        if (!ctx) { ozet.textContent = 'Soru bankası açılamadı' + (ui.hataMetni ? ': ' + ui.hataMetni : '.'); dinleyicilereHaber({ soru: 0, sinav: 0, onayli: 0, taslak: 0, hata: true }); return; }
        return Promise.all([ctx.depo.hepsi('sinavlar'), ctx.depo.hepsi('sorular'), ctx.depo.hepsi('sayfalar'), ctx.depo.say('denemeler')]).then(function (r) {
          var sinavlar = r[0], sorular = r[1], sayfalar = r[2], deneme = r[3], onayli = 0, sayim = {};
          sorular.forEach(function (q) {
            var c = sayim[q.sinav] || (sayim[q.sinav] = { soru: 0, taslak: 0, sayfa: 0 });
            c.soru++; if (q.durum === 'onayli') onayli++; else c.taslak++;
          });
          sayfalar.forEach(function (p) { var c = sayim[p.sinav] || (sayim[p.sinav] = { soru: 0, taslak: 0, sayfa: 0 }); c.sayfa++; });
          dinleyicilereHaber({ soru: sorular.length, sinav: sinavlar.length, onayli: onayli, taslak: sorular.length - onayli, hata: false });
          var tas = sorular.length - onayli; // sıfır parçalar atılır: "240 soru · hepsi onaylı"
          ozet.textContent = sorular.length + ' soru' + (onayli && !tas ? ' · hepsi onaylı' : (onayli ? ' · ' + onayli + ' onaylı' : '') + (tas ? ' · ' + tas + ' taslak' : '')) + (deneme ? ' · ' + deneme + ' deneme' : '');
          liste.textContent = '';
          if (!sinavlar.length) { liste.appendChild(h('p', { 'class': 'soluk' }, 'Henüz sınav yok. Yukarıdaki düğmeyle bir PDF ya da resim ekle.')); return; }
          sinavlar.slice().sort(function (a, b) { return (b.eklendi || 0) - (a.eklendi || 0); }).forEach(function (s) {
            liste.appendChild(sinavSatiri(s, sayim[s.id] || { soru: 0, taslak: 0, sayfa: 0 }));
          });
        });
      }).catch(function (e) { ozet.textContent = 'Banka okunamadı: ' + (e && e.message || e); });
    }
    bus.ozetYenile = yenile;
    yenile();

    ui.hazir.then(function (ctx) {
      if (!ctx) return;
      var goster = function (m) { kal.textContent = m; kal.hidden = false; };
      if (ctx.depo.bellek) { goster('Bu tarayıcıda kalıcı depo açılamadı: sorular yalnız bu sekme açıkken durur. Yedek almayı unutma (Yedekle ve taşı).'); return; }
      if (root.SoruDepo && root.SoruDepo.kalicilik) {
        root.SoruDepo.kalicilik().then(function (ok) {
          if (!ok) goster('Tarayıcı depoyu kalıcı yapmadı: yer daralırsa tarayıcı soruları silebilir. Önemli bankanın ara sıra yedeğini al (Yedekle ve taşı).');
        });
      }
    });
    return kok;
  });

  /* ---------- Panel 20: içe aktar ---------- */
  api.panelEkle('içe-aktar', 20, function (ui) {
    var h = ui.h, SoruIce = root.SoruIce;
    var D = { kaynak: null, calisiyor: false, jeton: 0 };

    var dosya = h('input', { type: 'file', id: 'sb-dosya', accept: '.pdf,application/pdf,image/*', multiple: true, hidden: true });
    var sec = h('button', { type: 'button', id: 'sb-dosya-sec', 'class': 'ana' }, 'PDF ya da resim seç');
    var okumaSatiri = h('p', { id: 'sb-okuma-suruyor', 'class': 'soluk', role: 'status', hidden: true }, 'Okuma sürüyor. Bitince ya da Durdur\'a basınca yeni dosya seçebilirsin.');
    var bilgi = h('p', { id: 'sb-dosya-bilgi', 'class': 'soluk' }, 'Dosya cihazından çıkmaz. Sayfalar cihazında okunur; taranmış sayfalar dakikalar sürebilir.');
    var ad = h('input', { type: 'text', id: 'sb-ad', autocomplete: 'off', placeholder: 'örn. YDS 2023 Sonbahar' });
    var tur = h('select', { id: 'sb-tur' }, h('option', { value: 'yds' }, 'YDS'), h('option', { value: 'ales-sayisal' }, 'ALES sayısal'), h('option', { value: 'ales-sozel' }, 'ALES sözel'));
    var beklenen = h('input', { type: 'number', id: 'sb-beklenen', min: 1, max: 200, inputmode: 'numeric', value: '80' });
    var dil = h('select', { id: 'sb-dil' }, h('option', { value: 'eng' }, 'İngilizce'), h('option', { value: 'tur' }, 'Türkçe'), h('option', { value: 'eng+tur' }, 'İkisi (yavaş)'));
    var zorla = h('input', { type: 'checkbox', id: 'sb-ocr-zorla' });
    var ilk = h('input', { type: 'number', id: 'sb-ilk', min: 1, inputmode: 'numeric' });
    var son = h('input', { type: 'number', id: 'sb-son', min: 1, inputmode: 'numeric' });
    var sayfalar = h('div', { id: 'sb-sayfalar', 'class': 'sb-sayfalar' });
    var basla = h('button', { type: 'button', id: 'sb-basla', 'class': 'ana', disabled: true }, 'Soruları çıkar');
    var iptal = h('button', { type: 'button', id: 'sb-iptal', hidden: true }, 'Durdur');
    var ilMetin = h('span', { 'class': 'sb-ilerleme-metin' });
    var bar = h('i', {});
    var ilerleme = h('div', { id: 'sb-ilerleme', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0, 'aria-label': 'İçe aktarma ilerlemesi', hidden: true },
      ilMetin, h('div', { 'class': 'cubuk' }, bar));
    var rapor = h('p', { id: 'sb-rapor', role: 'status', 'class': 'sb-rapor' });
    var not = h('p', { id: 'sb-rapor-not', 'class': 'soluk' });
    var hata = h('p', { id: 'sb-hata', 'class': 'hata-metni', role: 'alert', hidden: true });
    var secici = h('div', { id: 'sb-secici', hidden: true },
      h('h4', {}, 'Hangi sayfalar?'),
      h('div', { 'class': 'sb-form' }, h('div', {}, h('label', { 'for': 'sb-ilk' }, 'İlk sayfa'), ilk), h('div', {}, h('label', { 'for': 'sb-son' }, 'Son sayfa'), son)),
      sayfalar);
    var baslaSatir = h('div', { 'class': 'sb-satir', hidden: true }, basla, iptal); // dosya seçilene kadar gizli (ayarla birlikte açılır)
    var ayar = h('div', { id: 'sb-ayar', hidden: true },
      h('div', { 'class': 'sb-form' },
        h('div', { 'class': 'sb-genis' }, h('label', { 'for': 'sb-ad' }, 'Sınav adı'), ad),
        h('div', {}, h('label', { 'for': 'sb-tur' }, 'Tür'), tur),
        h('div', {}, h('label', { 'for': 'sb-beklenen' }, 'Beklenen soru sayısı'), beklenen),
        h('div', {}, h('label', { 'for': 'sb-dil' }, 'Taranmış sayfanın dili'), dil)),
      h('label', { 'class': 'sb-onay-satiri', 'for': 'sb-ocr-zorla' }, zorla, h('span', {}, 'Metni resimden yeniden oku (yazı bozuk çıkıyorsa)')));
    var kok = h('div', { 'class': 'sb-panel' },
      h('h4', {}, 'Soru ekle'), dosya, h('div', { 'class': 'sb-satir' }, sec), okumaSatiri, bilgi,
      ayar, // dosya seçilene kadar gizli: sınav adı, tür, beklenen sayı, dil
      secici,
      baslaSatir, ilerleme, hata, rapor, not);

    var beklenenOtomatik = true;
    beklenen.addEventListener('input', function () { beklenenOtomatik = false; });
    tur.addEventListener('change', function () {
      if (beklenenOtomatik) beklenen.value = String(beklenenVarsayilan(tur.value));
      dil.value = tur.value === 'yds' ? 'eng' : 'tur';
    });
    var adOtomatik = true;
    ad.addEventListener('input', function () { adOtomatik = false; });

    function kutular() { return Array.prototype.slice.call(sayfalar.querySelectorAll('.sb-sayfa-sec')); }
    function secilenler() { return kutular().filter(function (c) { return c.checked; }).map(function (c) { return +c.dataset.no; }); }
    function bastaDurum() { basla.disabled = !D.kaynak || D.calisiyor || secilenler().length === 0; }
    function hataGoster(m) { hata.textContent = m || ''; hata.hidden = !m; }
    function aralikUygula() {
      var n = D.kaynak ? D.kaynak.sayfaSayisi : 0; if (!n) return;
      var a = parseInt(ilk.value, 10), b = parseInt(son.value, 10);
      if (isNaN(a)) a = 1; if (isNaN(b)) b = n;
      a = Math.min(n, Math.max(1, a)); b = Math.min(n, Math.max(1, b));
      if (a > b) { var t = a; a = b; b = t; }
      kutular().forEach(function (c) { var no = +c.dataset.no; c.checked = no >= a && no <= b; });
      bastaDurum();
    }
    ilk.addEventListener('input', aralikUygula); ilk.addEventListener('change', aralikUygula);
    son.addEventListener('input', aralikUygula); son.addEventListener('change', aralikUygula);
    function kutudan() {
      var s = secilenler();
      ilk.value = s.length ? s[0] : ''; son.value = s.length ? s[s.length - 1] : '';
      bastaDurum();
    }

    function kucukleriKur(r) {
      sayfalar.textContent = '';
      var jeton = ++D.jeton, imgler = [];
      for (var no = 1; no <= r.sayfaSayisi; no++) {
        var img = h('img', { alt: '', 'class': 'sb-kucuk-resim', width: 80, height: 107 });
        var kutu = h('input', { type: 'checkbox', 'class': 'sb-sayfa-sec', 'data-no': no, checked: true, 'aria-label': 'Sayfa ' + no });
        kutu.addEventListener('change', kutudan);
        sayfalar.appendChild(h('label', { 'class': 'sb-kucuk', 'data-no': no }, img, h('span', { 'class': 'sb-kucuk-alt' }, kutu, h('span', {}, String(no)))));
        imgler.push(img);
      }
      ilk.value = 1; son.value = r.sayfaSayisi; ilk.max = son.max = r.sayfaSayisi;
      // Küçük resimler arka planda sırayla gelir; işlem başlayınca durur (kaynak sayfa işlemeye ayrılır).
      var i = 0;
      (function siradaki() {
        if (jeton !== D.jeton || D.calisiyor || i >= imgler.length) return;
        var k = i++;
        SoruIce.sayfaResmi(k + 1, 160).then(function (u) { if (u && jeton === D.jeton) imgler[k].src = u; }).then(function () { setTimeout(siradaki, 0); });
      })();
    }

    sec.addEventListener('click', function () { dosya.click(); });
    dosya.addEventListener('change', function () {
      var dosyalar = Array.prototype.slice.call(dosya.files || []);
      if (!dosyalar.length) return;
      if (SoruIce && SoruIce.okuyor && SoruIce.okuyor()) { dosya.value = ''; return; } // okuma sürerken yeni dosya kabul edilmez
      ayar.hidden = false; baslaSatir.hidden = false; // dosya seçildi: sınav adı, tür, beklenen sayı, dil açılır
      dosya.value = '';
      hataGoster(''); rapor.textContent = ''; not.textContent = ''; ilerleme.hidden = true;
      bilgi.textContent = 'Dosya okunuyor…';
      D.kaynak = null; secici.hidden = true; sayfalar.textContent = ''; bastaDurum();
      if (!SoruIce || !SoruIce.dosyaAc) { hataGoster('İçe aktarma modülü yüklenmedi.'); return; }
      SoruIce.dosyaAc(dosyalar).then(function (r) {
        if (r.hata) { bilgi.textContent = ''; hataGoster(r.hata); return; }
        D.kaynak = r;
        bilgi.textContent = (r.kaynak === 'pdf' ? 'PDF' : 'Resim') + ': ' + r.sayfaSayisi + ' sayfa. Sayfa seçici aşağıda; varsayılan hepsi.';
        if (adOtomatik || !ad.value) { ad.value = r.ad || ''; adOtomatik = true; }
        secici.hidden = false; kucukleriKur(r); bastaDurum();
        // Bu dosya daha önce okunmuşsa adı öner: aynı ad = kaldığı yerden sürer.
        ui.hazir.then(function (ctx) { return ctx ? ctx.depo.hepsi('sinavlar') : []; }).then(function (l) {
          var onek = r.imza + '|', bul = l.filter(function (s) { return String(s.imza).indexOf(onek) === 0; }).sort(function (a, b) { return (b.eklendi || 0) - (a.eklendi || 0); })[0];
          if (!bul || D.kaynak !== r) return;
          if (adOtomatik) ad.value = bul.ad;
          bilgi.textContent += ' Bu dosya daha önce "' + bul.ad + '" adıyla okunmuş; aynı adla başlatırsan okunan sayfalar atlanır.';
        });
      });
    });

    var sonYuzde = -1, sonMetin = '';
    function ilerlemeYaz(n, N, durum, oran) {
      var y = durum === 'ocr' ? 'OCR' : durum === 'metin' ? 'metin' : durum === 'atla' ? 'atlandı' : '…';
      var metin = 'Sayfa ' + n + '/' + N + ' · ' + y;
      var yuzde = Math.min(100, Math.round(((n - 1) + (oran || 0)) / N * 100));
      if (metin !== sonMetin) { ilMetin.textContent = metin; ilerleme.setAttribute('aria-valuetext', metin); sonMetin = metin; }
      if (yuzde !== sonYuzde) { bar.style.width = yuzde + '%'; ilerleme.setAttribute('aria-valuenow', String(yuzde)); sonYuzde = yuzde; }
    }

    basla.addEventListener('click', function () {
      if (D.calisiyor || !D.kaynak) return;
      var nolar = secilenler();
      if (!nolar.length) { hataGoster('En az bir sayfa seç.'); return; }
      D.calisiyor = true; D.jeton++; bastaDurum();
      hataGoster(''); rapor.textContent = ''; not.textContent = '';
      sonYuzde = -1; sonMetin = '';
      ilerleme.hidden = false; iptal.hidden = false; iptal.disabled = false;
      ilerlemeYaz(1, nolar.length, 'baslangic', 0);
      ui.hazir.then(function (ctx) {
        if (!ctx) return { hata: 'Soru bankası açılamadı.' };
        return SoruIce.cikar(ctx, {
          ad: bosluklar(ad.value) || 'Adsız sınav', tur: tur.value, beklenen: parseInt(beklenen.value, 10) || 0,
          sayfalar: nolar, dil: dil.value, zorlaOcr: zorla.checked, ilerleme: ilerlemeYaz
        });
      }).then(function (s) {
        D.calisiyor = false; iptal.hidden = true; bastaDurum();
        bus.ozetYenile();
        if (s.hata) { ilerleme.hidden = true; hataGoster(s.hata + (s.islenen ? ' Okunan ' + s.islenen + ' sayfa kayıtlı; aynı dosyayı yeniden seçersen kaldığı yerden sürer.' : '')); return; }
        if (s.iptal) {
          ilMetin.textContent = 'Durduruldu. Okunan sayfalar kayıtlı; aynı dosyayı yeniden seçersen kaldığı yerden sürer.';
          return;
        }
        ilerleme.hidden = true;
        rapor.textContent = s.rapor.ozet;
        not.textContent = (s.atlanan ? s.atlanan + ' sayfa daha önce okunmuştu, atlandı. ' : '') + 'Çıkan sorular taslaktır: Soru bankam\'da "Kontrol et ve onayla"ya bas, kaynak sayfayla karşılaştırıp onayla.';
        bus.dogrulamaAc(s.sinavId);
      }).catch(function (e) {
        D.calisiyor = false; iptal.hidden = true; ilerleme.hidden = true; bastaDurum();
        hataGoster('Beklenmeyen hata: ' + (e && e.message || e));
      });
    });
    /* Okuma kilidi: sürerken dosya seçilemez (iki dosya tek sınavda karışmasın); panel yeniden çizilirse de modül düzeyi bayraktan kurulur. */
    function okumaKilidi(k) {
      sec.disabled = !!k; dosya.disabled = !!k; okumaSatiri.hidden = !k;
      if (k) { baslaSatir.hidden = false; basla.hidden = true; iptal.hidden = false; }
      else { basla.hidden = false; if (!D.calisiyor) iptal.hidden = true; }
    }
    if (SoruIce && SoruIce.okuyor) {
      okumaKilidi(SoruIce.okuyor());
      SoruIce.okumaDinle(function (k) { if (!document.body.contains(kok)) return false; okumaKilidi(k); return true; });
    }
    iptal.addEventListener('click', function () {
      iptal.disabled = true; ilMetin.textContent = 'Durduruluyor…';
      if (SoruIce && SoruIce.iptal) SoruIce.iptal();
    });
    return kok;
  });

  /* ---------- Panel 30: doğrulama ---------- */
  api.panelEkle('doğrulama', 30, function (ui) {
    var h = ui.h, akis = root.SoruAkis, Soru = root.Soru;
    var V = { ctx: null, sinavId: null, sinav: null, sorular: [], sayfalar: {}, paragraflar: {}, urller: {}, suz: true, limit: 100, konuSablonu: null };

    var baslik = h('h4', { id: 'sb-dogrulama-baslik' }, 'Kontrol');
    var kapat = h('button', { type: 'button', id: 'sb-dogrulama-kapat' }, 'Kapat');
    var ozet = h('p', { id: 'sb-dogrulama-ozet', 'class': 'soluk' });
    var eksik = h('p', { id: 'sb-eksik' });
    var supheli = h('input', { type: 'checkbox', id: 'sb-supheli', checked: true });
    var sayi = h('p', { id: 'sb-dogrulama-sayi', 'class': 'soluk', role: 'status' });
    var tumunu = h('button', { type: 'button', id: 'sb-tumunu-onayla', 'class': 'ana' }, 'Tümünü onayla');
    var tumUyari = h('p', { id: 'sb-onay-uyari', 'class': 'sb-uyari', hidden: true });
    var tumSonuc = h('p', { id: 'sb-onay-sonuc', 'class': 'soluk', role: 'status' });
    var aralik = h('input', { type: 'text', id: 'sb-aralik', placeholder: '1-10', inputmode: 'text', autocomplete: 'off' });
    var aralikKonu = h('select', { id: 'sb-aralik-konu' });
    var aralikUygula = h('button', { type: 'button', id: 'sb-aralik-uygula' }, 'Konuyu ata');
    var aralikSonuc = h('p', { id: 'sb-aralik-sonuc', 'class': 'soluk', role: 'status' });
    var anahtar = h('textarea', { id: 'sb-anahtar', rows: 3, placeholder: '1-A 2-C 3-B ... ya da ACBDE...' });
    var anahtarUygula = h('button', { type: 'button', id: 'sb-anahtar-uygula' }, 'Anahtarı uygula');
    var anahtarSonuc = h('p', { id: 'sb-anahtar-sonuc', role: 'status', 'class': 'soluk' });
    var liste = h('div', { id: 'sb-dogrulama-liste', 'class': 'sd-liste' });
    var anahtarBlok = h('div', { 'class': 'sb-blok', id: 'sb-anahtar-blok' }, h('h5', {}, 'Resmî cevap anahtarı'),
      h('label', { 'for': 'sb-anahtar' }, 'Anahtarı yapıştır (OSYM yayımlayınca)'), anahtar, h('div', { 'class': 'sb-satir' }, anahtarUygula), anahtarSonuc);
    var toplu = h('details', { 'class': 'sb-toplu', open: true }, h('summary', {}, 'Toplu işlemler'),
      h('div', { 'class': 'sb-blok' }, h('h5', {}, 'Konu ata (soru aralığına)'),
        h('div', { 'class': 'sb-form' }, h('div', {}, h('label', { 'for': 'sb-aralik' }, 'Soru aralığı'), aralik), h('div', {}, h('label', { 'for': 'sb-aralik-konu' }, 'Konu'), aralikKonu)),
        h('div', { 'class': 'sb-satir' }, aralikUygula), aralikSonuc),
      anahtarBlok);
    var kok = h('div', { id: 'sb-dogrulama', 'class': 'sb-panel sb-dogrulama', hidden: true },
      h('div', { 'class': 'sb-baslik-satiri' }, baslik, kapat), ozet, eksik,
      h('label', { 'class': 'sb-onay-satiri', 'for': 'sb-supheli' }, supheli, h('span', {}, 'Yalnız şüphelileri göster')),
      sayi,
      h('div', { 'class': 'sb-satir' }, tumunu), tumUyari, tumSonuc,
      toplu, liste);

    /* Konu seçici şablonu (mevcut KONULAR listesi) */
    function konuSecici(sinif, etiket) {
      if (!V.konuSablonu) {
        var s = h('select', {}, h('option', { value: '' }, 'Konu yok'));
        (ui.KONULAR || []).forEach(function (g) {
          var og = h('optgroup', { label: g.grup });
          g.konular.forEach(function (k) { og.appendChild(h('option', { value: k }, k)); });
          s.appendChild(og);
        });
        V.konuSablonu = s;
      }
      var c = V.konuSablonu.cloneNode(true); c.className = sinif; if (etiket) c.setAttribute('aria-label', etiket);
      return c;
    }
    (function () { var s = konuSecici('', ''); Array.prototype.slice.call(s.childNodes).forEach(function (n) { aralikKonu.appendChild(n); }); })();

    function urlAl(no) {
      if (V.urller[no]) return V.urller[no];
      var p = V.sayfalar[no], r = p && p.resim;
      if (!r) return '';
      V.urller[no] = typeof r === 'string' ? r : URL.createObjectURL(r);
      return V.urller[no];
    }
    function urlleriBirak() {
      Object.keys(V.urller).forEach(function (no) { var p = V.sayfalar[no]; if (p && typeof p.resim !== 'string') { try { URL.revokeObjectURL(V.urller[no]); } catch (e) { } } });
      V.urller = {};
    }

    function supheliMi(q) { return Soru ? Soru.supheliMi(q) : (q.uyarilar && q.uyarilar.length > 0 && q.durum !== 'onayli'); }
    function etiketMetni(q) {
      if (q.durum === 'onayli') return 'onaylı';
      return (q.uyarilar || []).indexOf('ayristirilamadi') >= 0 ? 'ayrıştırılamadı' : 'taslak';
    }

    function karti(q, gosterilenPar) {
      var sayfa = V.sayfalar[q.sayfa], uyar = q.uyarilar || [], sup = supheliMi(q), ocr = sayfa && sayfa.yontem === 'ocr';
      var etiket = h('span', { 'class': 'sd-etiket' + (q.durum === 'onayli' ? ' onayli' : ''), }, etiketMetni(q));
      var metin = h('textarea', { 'class': 'sd-metin', rows: 4, 'aria-label': 'Soru ' + q.no + ' metni' });
      metin.value = q.metin || '';
      var sikler = HARFLER.map(function (hf) {
        var g = h('input', { type: 'text', 'class': 'sd-sik', 'data-harf': hf, autocomplete: 'off', 'aria-label': 'Şık ' + hf });
        g.value = (q.sik && q.sik[hf]) || '';
        return g;
      });
      var cevap = h('select', { 'class': 'sd-cevap', 'aria-label': 'Doğru cevap' }, h('option', { value: '' }, 'Cevap yok'), HARFLER.map(function (hf) { return h('option', { value: hf }, hf); }));
      cevap.value = q.cevap || '';
      var konu = konuSecici('sd-konu', 'Konu');
      if (q.konu && !Array.prototype.some.call(konu.options, function (o) { return o.value === q.konu; })) konu.appendChild(h('option', { value: q.konu }, q.konu));
      konu.value = q.konu || '';
      var onay = h('button', { type: 'button', 'class': 'sd-onayla ana' }, 'Onayla');
      onay.hidden = q.durum === 'onayli';
      var durumMetni = h('span', { 'class': 'sd-durum soluk', role: 'status' });

      /* kaynak sayfa */
      var img = h('img', { 'class': 'sd-sayfa', alt: 'Soru ' + q.no + ' kaynak sayfası (sayfa ' + q.sayfa + ')', decoding: 'async', loading: 'lazy' });
      var buyut = h('button', { type: 'button', 'class': 'sd-buyut' }, 'Büyüt');
      var kutu = h('div', { 'class': 'sd-kaynak-kutu' }, img);
      buyut.addEventListener('click', function () { var b = kutu.classList.toggle('sd-buyuk'); buyut.textContent = b ? 'Küçült' : 'Büyüt'; });
      var kaynak = h('details', { 'class': 'sd-kaynak' },
        h('summary', {}, 'Kaynak sayfa ' + q.sayfa + (ocr ? ' · resimden okundu (güven %' + Math.round((sayfa.guven || 0) * 100) + ')' : '')),
        sayfa && sayfa.resim ? h('div', {}, buyut, kutu) : h('p', { 'class': 'soluk' }, 'Bu sayfanın görüntüsü kayıtlı değil.'));
      function resimYukle() { if (!img.getAttribute('src')) { var u = urlAl(q.sayfa); if (u) img.src = u; } }
      kaynak.addEventListener('toggle', function () { if (kaynak.open) resimYukle(); });
      if (sup && sayfa && sayfa.resim) { kaynak.open = true; resimYukle(); }

      var par = null;
      if (q.paragraf && V.paragraflar[q.paragraf]) {
        var p = V.paragraflar[q.paragraf];
        /* Paragraf, listede o paragrafa ait İLK görünen kartta çizilir (şüpheli süzgecinde aralığın ilk sorusu listede olmayabilir). */
        if (p.aralik && !gosterilenPar[q.paragraf]) {
          gosterilenPar[q.paragraf] = true;
          par = h('details', { 'class': 'sd-paragraf' }, h('summary', {}, 'Paragraf ' + p.aralik[0] + '–' + p.aralik[1]), h('p', {}, p.baslik ? p.baslik + ' ' : '', p.metin));
        }
      }

      var kart = h('div', { 'class': 'sd-soru' + (sup ? ' supheli' : ''), 'data-id': q.id, 'data-no': q.no },
        h('div', { 'class': 'sd-ust' }, h('strong', {}, 'Soru ' + q.no), h('span', { 'class': 'soluk' }, 's. ' + q.sayfa), etiket),
        uyar.length ? h('div', { 'class': 'sd-uyarilar' }, uyar.map(function (u) { return h('span', { 'class': 'sd-uyari' }, UYARI_METNI[u] || u); })) : null,
        par, kaynak,
        h('label', {}, 'Soru metni', metin),
        h('div', { 'class': 'sd-sikler' }, sikler.map(function (g, i) { return h('div', { 'class': 'sd-sik-satiri' }, h('span', { 'class': 'sd-harf', 'aria-hidden': 'true' }, HARFLER[i]), g); })),
        h('div', { 'class': 'sb-form' }, h('div', {}, h('label', {}, 'Doğru cevap', cevap)), h('div', {}, h('label', {}, 'Konu', konu))),
        h('div', { 'class': 'sb-satir' }, onay, durumMetni));

      function degisiklik() {
        var yama = {}, say = 0, sik = {}, sikDegisti = false;
        if (bosluklar(metin.value) !== bosluklar(q.metin)) { yama.metin = metin.value; say++; }
        sikler.forEach(function (g) { var hf = g.dataset.harf; sik[hf] = g.value; if (bosluklar(g.value) !== bosluklar(q.sik && q.sik[hf])) sikDegisti = true; });
        if (sikDegisti) { yama.sik = sik; say++; }
        if ((cevap.value || null) !== (q.cevap || null)) { yama.cevap = cevap.value || null; say++; }
        if (konu.value !== (q.konu || '')) { yama.konu = konu.value; say++; }
        return say ? yama : null;
      }
      function kaydet() {
        var yama = degisiklik();
        if (!yama) return Promise.resolve(true);
        return akis.soruGuncelle(V.ctx, q.id, yama).then(function (r) {
          if (!r || r.hata) { durumMetni.textContent = 'Kaydedilemedi: ' + (r && r.hata || 'bilinmeyen hata'); return false; }
          q.metin = r.metin; q.sik = r.sik; q.sikSayisi = r.sikSayisi; q.cevap = r.cevap; q.konu = r.konu; q.elle = true;
          durumMetni.textContent = 'Kaydedildi'; return true;
        });
      }
      [metin, cevap, konu].concat(sikler).forEach(function (el) { el.addEventListener('change', kaydet); });
      onay.addEventListener('click', function () {
        onay.disabled = true;
        kaydet().then(function (ok) {
          if (!ok) { onay.disabled = false; return; }
          return akis.onayla(V.ctx, q.id).then(function (r) {
            if (!r || r.hata) { durumMetni.textContent = 'Onaylanamadı: ' + (r && r.hata || ''); onay.disabled = false; return; }
            q.durum = 'onayli';
            etiket.textContent = 'onaylı'; etiket.classList.add('onayli'); kart.classList.remove('supheli'); onay.hidden = true; onay.disabled = false;
            durumMetni.textContent = '';
            bus.ozetYenile(); sayilariYaz();
          });
        });
      });
      return kart;
    }

    function siraliListe() {
      var tum = V.sorular.slice().sort(function (a, b) { return a.no - b.no || (a.id < b.id ? -1 : 1); });
      var sup = tum.filter(supheliMi);
      var gorunen;
      if (V.suz && sup.length) gorunen = sup;
      else gorunen = sup.concat(tum.filter(function (q) { return !supheliMi(q); }));
      return { tum: tum, sup: sup, gorunen: gorunen };
    }
    function sayilariYaz() {
      var s = siraliListe(), taslak = s.tum.filter(function (q) { return q.durum !== 'onayli'; }).length;
      sayi.textContent = s.tum.length + ' soru · ' + s.sup.length + ' şüpheli · ' + taslak + ' taslak' +
        (V.suz && !s.sup.length ? ' · şüpheli soru yok, tümü gösteriliyor' : '');
      tumunu.textContent = taslak ? 'Tümünü onayla (' + taslak + ')' : 'Hepsi onaylı';
      tumunu.disabled = taslak === 0;
      tumUyari.hidden = !s.sup.length || !taslak;
      if (s.sup.length) tumUyari.textContent = s.sup.length + ' soru şüpheli (uyarılı). Onaylamak serbest ama önce gözden geçirmeni öneririm; yanlış okunmuş soru çalışmanı bozar.';
    }
    function listeCiz() {
      var s = siraliListe(), n = Math.min(V.limit, s.gorunen.length);
      liste.textContent = '';
      var parca = document.createDocumentFragment();
      var gosterilenPar = {};
      for (var i = 0; i < n; i++) parca.appendChild(karti(s.gorunen[i], gosterilenPar));
      liste.appendChild(parca);
      if (s.gorunen.length > n) {
        liste.appendChild(h('button', { type: 'button', 'class': 'sd-devam', onclick: function () { V.limit += 100; listeCiz(); } }, 'Daha fazla göster (' + (s.gorunen.length - n) + ')'));
      }
      if (!s.gorunen.length) liste.appendChild(h('p', { 'class': 'soluk' }, 'Bu sınavda soru yok.'));
      sayilariYaz();
    }
    function ustYaz() {
      var r = V.sinav && V.sinav.rapor;
      baslik.textContent = 'Kontrol: ' + (V.sinav ? V.sinav.ad : '');
      ozet.textContent = r && r.ozet ? r.ozet : '';
      var e = r && r.eksik || [];
      eksik.textContent = e.length ? 'Eksik numaralar: ' + e.slice(0, 40).join(', ') + (e.length > 40 ? ' … (+' + (e.length - 40) + ')' : '') : 'Eksik numara yok.';
      eksik.className = e.length ? 'sb-eksik var' : 'sb-eksik';
    }
    function yukle() {
      var d = V.ctx.depo, id = V.sinavId;
      return Promise.all([d.al('sinavlar', id), d.ara('sorular', 'sinav', id), d.ara('sayfalar', 'sinav', id), d.ara('paragraflar', 'sinav', id)]).then(function (r) {
        V.sinav = r[0]; V.sorular = r[1]; V.sayfalar = {}; V.paragraflar = {};
        r[2].forEach(function (p) { V.sayfalar[p.no] = p; }); r[3].forEach(function (p) { V.paragraflar[p.id] = p; });
      });
    }
    function yenidenCiz() { return yukle().then(function () { ustYaz(); listeCiz(); }); }

    bus.dogrulamaAc = function (sinavId, secenek) {
      return ui.hazir.then(function (ctx) {
        if (!ctx) return;
        V.ctx = ctx; V.sinavId = sinavId; V.suz = true; V.limit = 100; supheli.checked = true;
        urlleriBirak(); kok.dataset.sinav = sinavId;
        anahtarSonuc.textContent = ''; aralikSonuc.textContent = ''; tumSonuc.textContent = '';
        return yukle().then(function () {
          if (!V.sinav) { kok.hidden = true; return; }
          ustYaz(); listeCiz(); kok.hidden = false;
          for (var d = kok.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) d.open = true; // katlı bölümde kendiliğinden açılır
          if (secenek && secenek.anahtar) { toplu.open = true; kaydir(anahtarBlok); anahtar.focus({ preventScroll: true }); }
          else kaydir(kok);
        });
      });
    };

    supheli.addEventListener('change', function () { V.suz = supheli.checked; V.limit = 100; listeCiz(); });
    kapat.addEventListener('click', function () { kok.hidden = true; urlleriBirak(); liste.textContent = ''; bus.ozetYenile(); });
    tumunu.addEventListener('click', function () {
      if (!V.ctx || !V.sinavId) return;
      tumunu.disabled = true;
      akis.tumunuOnayla(V.ctx, V.sinavId).then(function (n) {
        tumSonuc.textContent = n + ' soru onaylandı.';
        bus.ozetYenile(); return yenidenCiz();
      });
    });
    aralikUygula.addEventListener('click', function () {
      if (!V.ctx || !V.sinavId) return;
      var a = bosluklar(aralik.value);
      if (!/^\d+(\s*[-–]\s*\d+)?$/.test(a)) { aralikSonuc.textContent = 'Aralığı "1-10" gibi yaz.'; return; }
      akis.aralikAta(V.ctx, V.sinavId, a, aralikKonu.value).then(function (n) {
        aralikSonuc.textContent = n ? n + ' soruya ' + (aralikKonu.value ? '"' + aralikKonu.value + '"' : 'konusuz') + ' atandı.' : 'Bu aralıkta soru bulunamadı.';
        if (n) return yenidenCiz();
      });
    });
    anahtarUygula.addEventListener('click', function () {
      if (!V.ctx || !V.sinavId) return;
      if (!bosluklar(anahtar.value)) { anahtarSonuc.textContent = 'Önce anahtarı yapıştır.'; return; }
      akis.anahtarUygula(V.ctx, V.sinavId, anahtar.value).then(function (r) {
        if (r.hata) { anahtarSonuc.textContent = 'Uygulanamadı: ' + r.hata; return; }
        var u = r.uyarilar || [];
        anahtarSonuc.textContent = r.uygulanan + ' cevap uygulandı.' + (u.length ? ' ' + u.length + ' uyarı: ' + u.slice(0, 5).map(function (x) { return x.metin || x.tur; }).join('; ') + (u.length > 5 ? ' …' : '') : '');
        return yenidenCiz();
      });
    });
    return kok;
  });
})(typeof window !== 'undefined' ? window : this);
