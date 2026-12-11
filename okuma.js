/* Hızlı okuma ekranı (Okuma sekmesi). Mantık okuma-mantik.js'te; burası yalnız çizim ve zamanlayıcı.
   app.js `OkumaEkran.ekran(ctx)` çağırır. ctx: { h, durum(), kaydet(), yenile(), sil(dizi, id), id(), bugun(), onayla(m) }.
   Metin üretilmez: kaynak Emre'nin eklediği metinler ve (EN) kelime kartı örnek cümleleridir. Metin yalnız bu tarayıcıda/eşitlenen veride kalır. */
(function (root) {
  'use strict';
  var O = root.OkumaMantik;
  var DIL_ANAHTAR = 'ales-yds-takip:okuma-dil', MOD_ANAHTAR = 'ales-yds-takip:okuma-mod', KILAVUZ_ANAHTAR = 'ales-yds-takip:okuma-kilavuz', LISTE_ANAHTAR = 'ales-yds-takip:okuma-kelime-liste';
  var DIL_AD = { en: 'İngilizce', tr: 'Türkçe' };
  var MOD_AD = { kelime: 'Kelime', cerceve: 'Çerçeve', paragraf: 'Paragraf' };
  var MOD_ACIKLAMA = {
    kelime: 'Kelimeler tek tek, sabit yerde akar. Hızı sen seçersin.',
    cerceve: 'Cümlenin başı ve sonu aynı anda görünür, ortası “…”. Sonra tamamı açılır; anladın mı, işaretle.',
    paragraf: 'Paragrafı oku. Hız kılavuzu açıksa kelimeler seçtiğin hızda işaretlenir; kapalıysa süreni ölçeriz.'
  };
  var CERCEVE_CUMLE = 6, PARAGRAF_KELIME = 250, KELIME_ORNEK = 5, LISTE_KELIME = 40;

  var zamanci = null;      // tek aktif zamanlayıcı (setTimeout kimliği)
  var sonSonuc = '';       // son kayıt iletisi; ekran yenilense de görünür
  var sonKaynak = {};      // dil+mod başına son seçilen kaynak (aynı metin üst üste gelmesin)
  var oturum = null;       // süren oturum (bellekte; sayfa yenilenirse düşer, kayıt yazılmaz)

  function oku(k, v) { try { var x = localStorage.getItem(k); return x === null ? v : x; } catch (e) { return v; } }
  function yaz(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
  function durdur() { if (zamanci !== null) { clearTimeout(zamanci); zamanci = null; } }
  /* Zamanlayıcı kurmanın TEK yolu: kurmadan önce eskisini temizler; böylece çift tetik (çift dokunuş, Devam'a çift basış) iki zincir yapıp hızı katlayamaz. */
  function kur(fn, ms) { durdur(); zamanci = setTimeout(function () { zamanci = null; fn(); }, ms); }

  function rastgele(dizi, hariç) {
    var aday = dizi.filter(function (x) { return x.id !== hariç; });
    if (!aday.length) aday = dizi;
    return aday[Math.floor(Math.random() * aday.length)];
  }

  /* Havuzdan okunacak metni kurar: { kaynakId, kelimeler, cumleler, ad }. Kelime kartı örnekleri tek örnek cümledir: birkaçı art arda birleştirilir. */
  function metinSec(durum, dil, mod) {
    if (mod === 'kelime' && dil === 'en' && oku(LISTE_ANAHTAR, '0') === '1') {
      var liste = O.kelimeListesi(durum).slice(), secilen = [];
      while (secilen.length < LISTE_KELIME && liste.length) secilen.push(liste.splice(Math.floor(Math.random() * liste.length), 1)[0]);
      if (secilen.length) return { kaynakId: 'kelime-listesi', ad: 'kelime listesi', metin: secilen.join(' ') };
    }
    var havuz = O.havuz(durum, dil);
    if (!havuz.length) return null;
    var anahtar = dil + mod, hariç = sonKaynak[anahtar];
    var metinler = havuz.filter(function (x) { return x.kaynak === 'metin'; });
    var secili = rastgele(metinler.length ? metinler : havuz, hariç), metin;
    if (secili.kaynak === 'kelime') {
      var ornekler = havuz.filter(function (x) { return x.kaynak === 'kelime'; }), secilenler = [];
      var kopya = ornekler.slice();
      while (secilenler.length < KELIME_ORNEK && kopya.length) secilenler.push(kopya.splice(Math.floor(Math.random() * kopya.length), 1)[0]);
      metin = secilenler.map(function (x) { return /[.!?…]["”’')\]]*$/.test(x.metin.trim()) ? x.metin.trim() : x.metin.trim() + '.'; }).join(' ');
      sonKaynak[anahtar] = secili.id;
      return { kaynakId: secili.id, ad: 'kelime kartı örnekleri', metin: metin };
    }
    sonKaynak[anahtar] = secili.id;
    return { kaynakId: secili.id, ad: secili.ad, metin: secili.metin };
  }

  function ekran(ctx) {
    var h = ctx.h, durum = ctx.durum(), L = root.Logic;
    durdur(); oturum = null;
    var dil = oku(DIL_ANAHTAR, 'en'); if (O.DILLER.indexOf(dil) < 0) dil = 'en';
    var mod = oku(MOD_ANAHTAR, 'kelime'); if (O.MODLAR.indexOf(mod) < 0) mod = 'kelime';
    var kok = h('div', { id: 'okuma' });
    kok.appendChild(h('h2', { 'class': 'ok-baslik' }, 'Hızlı okuma'));

    function sec(anahtar, deger) { yaz(anahtar, deger); sonSonuc = ''; ctx.yenile(); }
    var dilSecici = h('div', { 'class': 'ok-grup', role: 'group', 'aria-label': 'Okuma dili' }, O.DILLER.map(function (d) {
      return h('button', { id: 'ok-dil-' + d, type: 'button', 'class': 'ok-sec', 'aria-pressed': d === dil ? 'true' : 'false', onclick: function () { sec(DIL_ANAHTAR, d); } }, DIL_AD[d]);
    }));
    var modSecici = h('div', { 'class': 'ok-grup', role: 'group', 'aria-label': 'Okuma kipi' }, O.MODLAR.map(function (m) {
      return h('button', { id: 'ok-mod-' + m, type: 'button', 'class': 'ok-sec', 'aria-pressed': m === mod ? 'true' : 'false', onclick: function () { sec(MOD_ANAHTAR, m); } }, MOD_AD[m]);
    }));

    var listeVar = mod === 'kelime' && dil === 'en' && O.kelimeListesi(durum).length > 0;
    var listeKutu = listeVar ? h('label', { 'class': 'ok-kil' },
      h('input', { id: 'ok-liste', type: 'checkbox', checked: oku(LISTE_ANAHTAR, '0') === '1', onchange: function (e) { yaz(LISTE_ANAHTAR, e.target.checked ? '1' : '0'); ctx.yenile(); } }),
      ' Kelime listemden oku (kartlar + yüklenen liste, ' + LISTE_KELIME + ' rastgele kelime)') : null;

    var hiz = O.hizAyar(durum.ayar.okuma && durum.ayar.okuma[dil]);
    var oz = O.ozet(durum.okuma, dil), oner = O.hizOner(durum.okuma, dil, mod, hiz);
    function hizYaz(n) {
      var d = ctx.durum(); d.ayar.okuma = Object.assign({ en: 250, tr: 250 }, d.ayar.okuma); d.ayar.okuma[dil] = O.hizAyar(n); ctx.kaydet(); ctx.yenile();
    }
    var hizGirdi = h('input', { id: 'ok-hiz', type: 'number', min: String(O.HIZ.min), max: String(O.HIZ.max), step: String(O.HIZ.adim), inputmode: 'numeric', value: String(hiz), 'aria-label': 'Okuma hızı, kelime/dk' });
    hizGirdi.addEventListener('change', function () {
      var n = +hizGirdi.value; hizYaz(Math.round(n / O.HIZ.adim) * O.HIZ.adim >= O.HIZ.min ? Math.round(n / O.HIZ.adim) * O.HIZ.adim : n);
    });
    var hizBlok = h('div', { 'class': 'ok-hizblok', role: 'group', 'aria-label': 'Okuma hızı' },
      h('button', { id: 'ok-hiz-cok', type: 'button', 'aria-label': 'Hızlandır', onclick: function () { hizYaz(Math.min(O.HIZ.max, hiz + O.HIZ.adim)); } }, '+'),
      hizGirdi,
      h('button', { id: 'ok-hiz-az', type: 'button', 'aria-label': 'Yavaşlat', onclick: function () { hizYaz(Math.max(O.HIZ.min, hiz - O.HIZ.adim)); } }, '−'));
    var hizSatir = h('div', { 'class': 'ok-hiz' },
      h('span', { 'class': 'soluk' }, 'kelime/dk'),
      oner !== hiz ? h('button', { id: 'ok-oner', type: 'button', 'class': 'kucuk', onclick: function () { hizYaz(oner); } }, 'Öneri: ' + oner) : null);
    var ozetSatir = h('p', { id: 'ok-ozet', 'class': 'soluk', style: 'margin:.5rem 0 0' },
      oz.oturum ? DIL_AD[dil] + ': ' + oz.oturum + ' oturum · son 5 ort. ' + oz.sonOrtalama + ' · anlayarak en iyi ' + (oz.enIyi || '—') : DIL_AD[dil] + ': henüz oturum yok.');

    var havuz = O.havuz(durum, dil);
    /* Sıra: 1) beyaz okuma alanı, 2) dil | kip | hız tek şeritte, 3) kalanlar. */
    var alan = h('div', { id: 'ok-alan', 'class': 'kart ok-alan' });
    kok.appendChild(alan);
    if (sonSonuc) kok.appendChild(h('div', { id: 'ok-sonuc', 'class': 'kart ok-sonuc', role: 'status' }, sonSonuc));
    kok.appendChild(h('div', { 'class': 'kart ok-serit' }, dilSecici, modSecici, hizBlok));
    kok.appendChild(h('div', { 'class': 'kart' }, h('p', { 'class': 'soluk', style: 'margin:0' }, MOD_ACIKLAMA[mod]), listeKutu, hizSatir, ozetSatir));

    function kaydet(g) {
      var r = O.oturumKaydi(Object.assign({ dil: dil, mod: mod, hiz: hiz }, g), ctx.bugun(), Date.now(), ctx.id());
      if (!r) return false;
      var d = ctx.durum(); d.okuma.push(r); ctx.kaydet();
      sonSonuc = MOD_AD[mod] + ' · ' + r.hiz + ' kelime/dk · ' + (r.anlama === 'evet' ? 'anladım' : 'anlamadım') + ' · kaydedildi.';
      ctx.yenile();
      return true;
    }
    function anlamaSor(alanEl, g, baslik) {
      alanEl.textContent = '';
      alanEl.appendChild(h('p', { 'class': 'ok-soru' }, baslik || 'Metni anladın mı?'));
      alanEl.appendChild(h('div', { 'class': 'satir', style: 'justify-content:center' },
        h('button', { id: 'ok-anladim', 'class': 'ana', type: 'button', onclick: function () { kaydet(Object.assign({}, g, { anlama: 'evet' })); } }, 'Anladım'),
        h('button', { id: 'ok-anlamadim', type: 'button', onclick: function () { kaydet(Object.assign({}, g, { anlama: 'hayir' })); } }, 'Anlamadım')));
    }

    function bosAlan() {
      alan.appendChild(h('p', { id: 'ok-bos' }, 'Okunacak ' + DIL_AD[dil] + ' metin yok. ', h('b', {}, 'Metin ekle'), ' (aşağıdan yapıştır)' + (dil === 'en' ? ' ya da örnek cümleli kelime kartı ekle.' : '.')));
    }

    /* ---- Kelime (RSVP) ---- */
    function kelimeModu() {
      var secim = null, k = [], i = 0, aktif = 0, sonBas = 0, duruyor = false;
      var goster = h('div', { id: 'ok-kelime', 'class': 'ok-kelime', 'aria-live': 'off' }, '·');
      var ilerleme = h('div', { 'class': 'cubuk' }, h('i', { id: 'ok-dolgu', style: 'width:0%' }));
      var basla = h('button', { id: 'ok-basla', 'class': 'ana', type: 'button' }, 'Başla');
      var dur = h('button', { id: 'ok-dur', type: 'button', hidden: true }, 'Duraklat');
      function adim() {
        if (!goster.isConnected) return;
        if (i >= k.length) { aktif += Date.now() - sonBas; bitti(); return; }
        goster.textContent = k[i]; ilerleme.firstChild.style.width = Math.round(i / k.length * 100) + '%'; i++;
        kur(adim, O.gecikme(hiz));
      }
      function bitti() {
        var sn = Math.max(1, Math.round(aktif / 1000));
        alan.querySelector('#ok-kontrol') && (alan.querySelector('#ok-kontrol').hidden = true);
        anlamaSor(alan, { kelime: k.length, sn: sn });
      }
      basla.addEventListener('click', function () {
        if (!secim) {
          secim = metinSec(ctx.durum(), dil, mod); if (!secim) return;
          k = O.kelimeAyir(secim.metin); i = 0; aktif = 0;
        }
        durdur(); duruyor = false; sonBas = Date.now(); basla.hidden = true; dur.hidden = false; dur.textContent = 'Duraklat'; adim();
      });
      dur.addEventListener('click', function () {
        if (!duruyor) { durdur(); aktif += Date.now() - sonBas; duruyor = true; dur.textContent = 'Devam'; }
        else { durdur(); duruyor = false; sonBas = Date.now(); dur.textContent = 'Duraklat'; adim(); }
      });
      alan.appendChild(goster); alan.appendChild(ilerleme);
      alan.appendChild(h('div', { id: 'ok-kontrol', 'class': 'satir', style: 'justify-content:center;margin-top:.75rem' }, basla, dur));
    }

    /* ---- Çerçeve ---- */
    function cerceveModu() {
      var secim = null, c = [], i = 0, anladi = 0, aktif = 0, toplamKelime = 0;
      var kutu = h('div', { id: 'ok-cerceve', 'class': 'ok-cerceve', 'aria-live': 'off' });
      var sayac = h('p', { id: 'ok-sayac', 'class': 'soluk', style: 'text-align:center;margin:0 0 .5rem' });
      var basla = h('button', { id: 'ok-basla', 'class': 'ana', type: 'button' }, 'Başla');
      function ciz(cr, acik) {
        kutu.textContent = '';
        if (cr.tam) { kutu.appendChild(h('span', { 'class': 'ok-bas' }, cr.bas)); return; }
        kutu.appendChild(h('span', { 'class': 'ok-bas' }, cr.bas));
        kutu.appendChild(h('span', { 'class': 'ok-orta' + (acik ? ' acik' : '') }, acik ? ' ' + cr.orta + ' ' : ' … '));
        kutu.appendChild(h('span', { 'class': 'ok-bas' }, cr.son));
      }
      function sonraki() {
        if (!kutu.isConnected) return;
        if (i >= c.length) {
          var sn = Math.max(1, Math.round(aktif / 1000));
          // Çerçevede anlama cümle cümle işaretlendi: ayrıca sorulmaz, doğrudan kaydedilir.
          kaydet({ kelime: toplamKelime, sn: sn, anlama: anladi * 2 >= c.length ? 'evet' : 'hayir' });
          return;
        }
        var cr = c[i]; sayac.textContent = (i + 1) + ' / ' + c.length;
        ciz(cr, false);
        var sure = Math.max(600, O.cerceveSuresi(cr, hiz)); aktif += sure;
        var kontrol = alan.querySelector('#ok-kontrol'); kontrol.textContent = '';
        kur(function () {
          if (!kutu.isConnected) return;
          ciz(cr, true);
          kontrol.appendChild(h('button', { id: 'ok-anladim', 'class': 'ana', type: 'button', onclick: function () { anladi++; i++; sonraki(); } }, 'Anladım'));
          kontrol.appendChild(h('button', { id: 'ok-anlamadim', type: 'button', onclick: function () { i++; sonraki(); } }, 'Anlamadım'));
        }, sure);
      }
      basla.addEventListener('click', function () {
        durdur(); secim = metinSec(ctx.durum(), dil, mod); if (!secim) return;
        c = O.cumleAyir(secim.metin).slice(0, CERCEVE_CUMLE).map(O.cerceve); i = 0; anladi = 0; aktif = 0;
        toplamKelime = c.reduce(function (t, x) { return t + x.toplam; }, 0);
        if (!c.length) return;
        sonraki();
      });
      alan.appendChild(sayac); alan.appendChild(kutu);
      alan.appendChild(h('div', { id: 'ok-kontrol', 'class': 'satir', style: 'justify-content:center;margin-top:.75rem' }, basla));
    }

    /* ---- Paragraf ---- */
    function paragrafModu() {
      var kilavuz = oku(KILAVUZ_ANAHTAR, '1') === '1';
      var kutu = h('div', { id: 'ok-paragraf', 'class': 'ok-paragraf' }, 'Başla’ya dokununca paragraf burada açılır.');
      var kil = h('input', { id: 'ok-kilavuz', type: 'checkbox', checked: kilavuz });
      kil.addEventListener('change', function () { yaz(KILAVUZ_ANAHTAR, kil.checked ? '1' : '0'); kilavuz = kil.checked; });
      var basla = h('button', { id: 'ok-basla', 'class': 'ana', type: 'button' }, 'Başla');
      var kontrol = h('div', { id: 'ok-kontrol', 'class': 'satir', style: 'justify-content:center;margin-top:.75rem' }, basla);
      basla.addEventListener('click', function () {
        durdur(); var secim = metinSec(ctx.durum(), dil, mod); if (!secim) return;
        var cumleler = O.cumleAyir(secim.metin), secilen = [], sayim = 0;
        for (var j = 0; j < cumleler.length && sayim < PARAGRAF_KELIME; j++) { secilen.push(cumleler[j]); sayim += O.kelimeAyir(cumleler[j]).length; }
        var kelimeler = O.kelimeAyir(secilen.join(' ')); if (!kelimeler.length) return;
        kutu.textContent = '';
        var span = kelimeler.map(function (w, n) { var e = h('span', { 'class': 'ok-w' }, w); kutu.appendChild(e); kutu.appendChild(document.createTextNode(' ')); return e; });
        kontrol.textContent = '';
        var bas = Date.now(), konum = 0;
        function bitir() {
          durdur();
          var ms = Date.now() - bas, sn = Math.max(1, Math.round(ms / 1000));
          var olc = Math.min(O.HIZ.max, Math.max(O.HIZ.min, O.wpm(kelimeler.length, ms)));
          var g = { kelime: kelimeler.length, sn: sn, hiz: kilavuz ? hiz : olc };
          anlamaSor(kontrol, g, (kilavuz ? '' : 'Hızın ' + olc + ' kelime/dk. ') + 'Metni anladın mı?');
        }
        if (kilavuz) {
          (function adim() {
            if (!kutu.isConnected) return;
            if (konum > 0) span[konum - 1].classList.remove('simdi');
            if (konum >= span.length) { bitir(); return; }
            span[konum].classList.add('simdi', 'gecti'); konum++;
            kur(adim, O.gecikme(hiz));
          })();
          kontrol.appendChild(h('button', { id: 'ok-bitti', type: 'button', onclick: bitir }, 'Okudum'));
        } else {
          kontrol.appendChild(h('button', { id: 'ok-bitti', 'class': 'ana', type: 'button', onclick: bitir }, 'Okudum'));
        }
      });
      alan.appendChild(kutu);
      alan.appendChild(h('label', { 'class': 'ok-kil' }, kil, ' Hız kılavuzu (kelimeleri seçtiğim hızda işaretle)'));
      alan.appendChild(kontrol);
    }

    if (!havuz.length && !(listeVar && oku(LISTE_ANAHTAR, '0') === '1')) bosAlan();
    else if (mod === 'kelime') kelimeModu();
    else if (mod === 'cerceve') cerceveModu();
    else paragrafModu();

    /* ---- Metin ekle ---- */
    var metinler = (durum.okumaMetin || []).filter(function (m) { return m.dil === dil; });
    var adGirdi = h('input', { id: 'ok-metin-ad', type: 'text', maxlength: String(O.METIN_SINIR.adCok), placeholder: 'ad (isteğe bağlı)' });
    var metinGirdi = h('textarea', { id: 'ok-metin', rows: '6', placeholder: DIL_AD[dil] + ' metni yapıştır' });
    var hataEl = h('p', { id: 'ok-metin-hata', 'class': 'hata-metni', role: 'alert' });
    function metinEkle() {
      var r = O.metinKaydi({ dil: dil, ad: adGirdi.value, metin: metinGirdi.value }, ctx.bugun(), Date.now(), ctx.id());
      if (r.hata) { hataEl.textContent = r.hata; metinGirdi.focus(); return; }
      var d = ctx.durum(); d.okumaMetin.push(r); ctx.kaydet(); sonSonuc = 'Metin eklendi: ' + r.ad; ctx.yenile();
    }
    kok.appendChild(h('details', { id: 'ok-metinler', 'class': 'kart katli', open: !havuz.length },
      h('summary', {}, 'Metin ekle · ' + DIL_AD[dil] + ' (' + metinler.length + ')'),
      h('div', { 'class': 'form', style: 'margin-top:.5rem' }, h('div', {}, h('label', {}, 'Ad'), adGirdi), h('div', {}, h('label', {}, 'Metin'), metinGirdi),
        h('div', {}, h('button', { id: 'ok-metin-ekle', 'class': 'ana', type: 'button', onclick: metinEkle }, 'Ekle'))), hataEl,
      metinler.length ? h('ul', { 'class': 'ok-liste' }, metinler.map(function (m) {
        return h('li', {}, h('span', {}, m.ad + ' · ' + O.kelimeAyir(m.metin).length + ' kelime'),
          h('button', { 'class': 'kucuk tehlike', type: 'button', 'aria-label': 'Metni sil: ' + m.ad, onclick: function () {
            if (!ctx.onayla('Bu metin silinsin mi?')) return; ctx.sil('okumaMetin', m.id); ctx.kaydet(); ctx.yenile();
          } }, 'Sil'));
      })) : null));

    /* ---- Geçmiş ---- */
    var gecmis = (durum.okuma || []).filter(function (r) { return r.dil === dil; }).sort(function (a, b) { return (b.t || 0) - (a.t || 0); }).slice(0, 8);
    kok.appendChild(h('details', { id: 'ok-gecmis', 'class': 'kart katli' }, h('summary', {}, 'Geçmiş · ' + DIL_AD[dil] + ' (' + gecmis.length + ')'),
      gecmis.length ? h('ul', { 'class': 'ok-liste' }, gecmis.map(function (r) {
        return h('li', {}, h('span', {}, r.tarih + ' · ' + MOD_AD[r.mod] + ' · ' + r.hiz + ' kelime/dk · ' + (r.anlama === 'evet' ? 'anladım' : 'anlamadım')),
          h('button', { 'class': 'kucuk tehlike', type: 'button', 'aria-label': 'Oturumu sil', onclick: function () {
            if (!ctx.onayla('Bu okuma oturumu silinsin mi?')) return; ctx.sil('okuma', r.id); ctx.kaydet(); ctx.yenile();
          } }, 'Sil'));
      })) : h('div', { 'class': 'bos' }, 'Henüz oturum yok.')));
    return kok;
  }

  root.OkumaEkran = { ekran: ekran, durdur: durdur };
})(typeof window !== 'undefined' ? window : this);
