/* Soru bankası: test PDF'si (#soru-pdf), cevap yükle paneli (#sb-cevap), paket paneli (#sb-paket).
   Sözleşme: IMPLEMENTATION.md "Soru bankası" → Arayüz ve "Sözleşme açıklamaları". ES5 stili, DOM yalnız ui.h ile; ağ yok.
   - Test PDF'si: en yeni kip === 'pdf' testi. Soru numarası = testteki SIRA (1..N). Yazdırma kuralları soru-pdf.css'te.
   - Cevap yükleme: SoruAkis.testCevapYukle (aynı test ikinci kez yüklenince üzerine yazar: "güncellendi").
   - Paket: SoruAkis.paketDisa / paketIce; dışa aktarma Blob + a[download], parça parça (arayüz donmasın). */
(function (root) {
  'use strict';
  var E = root.SoruEkran;
  if (!E) return;
  var HARFLER = ['A', 'B', 'C', 'D', 'E'];

  function virgul(x) { return String(Math.round(x * 100) / 100).replace('.', ','); }
  function sonraki(fn) { setTimeout(fn, 0); }
  function akisVar() { return root.SoruAkis && root.SoruAkis.testler; }

  /* ---------------------------------------------------------------- Test PDF'si */
  function pdfIcerik(ui, test, sorular, paragraflar) {
    var h = ui.h, n = test.sorular.length;
    var tarih = test.tarih ? ui.tarihTR(test.tarih) : '';
    var kok = document.createDocumentFragment();
    kok.appendChild(h('header', { 'class': 'pdf-baslik' },
      h('h1', { 'class': 'pdf-test-ad' }, test.ad),
      h('p', { 'class': 'pdf-meta' }, (tarih ? tarih + ' · ' : '') + n + ' soru · ' + test.id)));
    var govde = h('div', { 'class': 'pdf-govde' });
    var grup = null, grupId = null;
    test.sorular.forEach(function (sid, i) {
      var s = sorular[i], no = i + 1;
      var par = s && s.paragraf && paragraflar[s.paragraf] ? paragraflar[s.paragraf] : null;
      var soruEl = h('div', { 'class': 'pdf-soru', 'data-no': String(no) },
        h('p', { 'class': 'pdf-soru-metin' }, h('span', { 'class': 'pdf-no' }, no + '.'), ' ' + (s ? s.metin : '(Bu soru bankada bulunamadı)')));
      if (s) HARFLER.forEach(function (hf) {
        if (s.sik && typeof s.sik[hf] === 'string' && s.sik[hf] !== '') soruEl.appendChild(h('div', { 'class': 'pdf-sik' }, hf + ') ' + s.sik[hf]));
      });
      if (par) {
        if (grupId !== par.id) {
          grup = h('section', { 'class': 'pdf-grup', 'data-paragraf': par.id });
          var pe = h('div', { 'class': 'pdf-paragraf' });
          if (par.baslik) pe.appendChild(h('p', { 'class': 'pdf-par-baslik' }, par.baslik));
          pe.appendChild(h('p', { 'class': 'pdf-par-metin' }, par.metin || ''));
          grup.appendChild(pe); govde.appendChild(grup); grupId = par.id;
        }
        grup.appendChild(soruEl);
      } else { grup = null; grupId = null; govde.appendChild(soruEl); }
    });
    kok.appendChild(govde);

    var optik = h('section', { 'class': 'pdf-optik' },
      h('h2', {}, 'Optik cevap formu'),
      h('p', { 'class': 'pdf-meta' }, test.ad + ' · ' + test.id + ' · Cevapladığın şıkkın dairesini doldur; bilmediğini boş bırak.'));
    var izg = h('div', { 'class': 'pdf-optik-izgara' });
    for (var k = 1; k <= n; k++) {
      var sat = h('div', { 'class': 'pdf-optik-satir' }, h('span', { 'class': 'pdf-optik-no' }, String(k)));
      HARFLER.forEach(function (hf) { sat.appendChild(h('span', { 'class': 'pdf-daire' }, hf)); });
      izg.appendChild(sat);
    }
    optik.appendChild(izg); kok.appendChild(optik);

    if (test.anahtarDahil) {
      var an = h('section', { 'class': 'pdf-anahtar' },
        h('h2', {}, 'Cevap anahtarı'),
        h('p', { 'class': 'pdf-meta' }, test.ad + ' · ' + test.id));
      var al = h('div', { 'class': 'pdf-anahtar-liste' });
      test.sorular.forEach(function (sid, i) {
        var s = sorular[i];
        al.appendChild(h('div', { 'class': 'pdf-anahtar-satir' }, h('span', { 'class': 'pdf-anahtar-no' }, String(i + 1)), h('span', { 'class': 'pdf-anahtar-harf' }, s && s.cevap ? s.cevap : '–')));
      });
      an.appendChild(al); kok.appendChild(an);
    }
    return kok;
  }

  E.rotaEkle('soru-pdf', function (ui) {
    var h = ui.h;
    var sayfa = h('div', { id: 'pdf-sayfa' }, h('p', { 'class': 'pdf-yukleniyor', role: 'status' }, 'Test hazırlanıyor…'));
    var yazdir = h('button', { type: 'button', id: 'pdf-yazdir', 'class': 'ana', disabled: true, onclick: function () { root.print(); } }, 'Yazdır / PDF’e kaydet');
    var kok = h('div', { id: 'soru-pdf' },
      h('div', { 'class': 'pdf-arac' }, h('a', { href: '#soru?ac=test', id: 'pdf-geri', 'class': 'dugme' }, '← Soru çöz'), yazdir),
      h('p', { 'class': 'pdf-not' }, 'A4, iki sütun. Yazdırma penceresinde hedef olarak "PDF olarak kaydet" seçersen dosya olur; soruları ve şıkları sayfa arasında bölünmez.'),
      sayfa);
    function bos(metin) {
      sayfa.textContent = '';
      sayfa.appendChild(h('p', { 'class': 'pdf-bos' }, metin + ' '));
      sayfa.lastChild.appendChild(h('a', { href: '#soru' }, 'Soru çöz sekmesine git'));
    }
    ui.hazir.then(function (ctx) {
      if (!ctx || !akisVar()) { bos('Soru bankası açılamadı.'); return; }
      return root.SoruAkis.testler(ctx).then(function (tl) {
        var test = null;
        for (var i = 0; i < tl.length; i++) if (tl[i].kip === 'pdf') { test = tl[i]; break; }
        if (!test) { bos('Önce Soru çöz sekmesinden test hazırla.'); return; }
        var sorular = [], paragraflar = {};
        return test.sorular.reduce(function (p, sid, i) {
          return p.then(function () { return ctx.depo.al('sorular', sid); }).then(function (s) {
            sorular[i] = s || null;
            if (s && s.paragraf && !paragraflar[s.paragraf]) return ctx.depo.al('paragraflar', s.paragraf).then(function (pr) { if (pr) paragraflar[s.paragraf] = pr; });
          });
        }, Promise.resolve()).then(function () {
          sayfa.textContent = '';
          sayfa.appendChild(pdfIcerik(ui, test, sorular, paragraflar));
          yazdir.disabled = false;
        });
      });
    }).catch(function (e) { bos('Test açılamadı: ' + (e && e.message || e) + '.'); });
    return kok;
  });

  /* ---------------------------------------------------------------- Cevap yükle */
  E.panelEkle('cevap', 50, function (ui) {
    var h = ui.h;
    var kok = h('div', { id: 'sb-cevap', 'class': 'sbp' }, h('h4', {}, 'Kâğıttaki cevaplarımı gir'));
    ui.hazir.then(function (ctx) {
      if (!ctx || !akisVar()) return;
      return root.SoruAkis.testler(ctx).then(function (tl) { return cevapKur(ui, ctx, kok, tl); });
    }).catch(function (e) { kok.appendChild(h('p', { 'class': 'hata-metni', role: 'alert' }, 'Cevap paneli açılamadı: ' + (e && e.message || e))); });
    return kok;
  });

  function cevapKur(ui, ctx, kok, tl) {
    var h = ui.h, Soru = root.Soru;
    var etiket = function (t) { return t.id + ' · ' + t.ad + ' · ' + t.sorular.length + ' soru' + (t.tarih ? ' · ' + ui.tarihTR(t.tarih) : '') + (t.cevap ? ' · cevap yüklendi' : ''); };
    var sec = h('select', { id: 'sbc-test' });
    if (!tl.length) {
      sec.appendChild(h('option', { value: '' }, 'Henüz test yok'));
      sec.disabled = true;
    } else tl.forEach(function (t) { sec.appendChild(h('option', { value: t.id }, etiket(t))); });
    var metin = h('textarea', { id: 'sbc-metin', rows: '3', placeholder: '1-A 2-C 3-X  ya da  ACEBD  (boş: X ya da -)', 'aria-label': 'Cevaplar', spellcheck: 'false', autocapitalize: 'characters' });
    var izgara = h('div', { id: 'sbc-izgara', role: 'group', 'aria-label': 'Optik cevap ızgarası' });
    var uygula = h('button', { type: 'button', id: 'sbc-uygula', 'class': 'ana' }, 'Cevapları yükle');
    var sonuc = h('p', { id: 'sbc-sonuc', role: 'status', 'class': 'sbc-sonuc' });
    var uyari = h('ul', { id: 'sbc-uyari', 'class': 'sbc-uyari' });
    var simdiki = null, secim = {};
    if (!tl.length) { metin.disabled = true; uygula.disabled = true; }

    function metneYaz() {
      var n = simdiki ? simdiki.sorular.length : 0, p = [];
      for (var i = 1; i <= n; i++) p.push(i + '-' + (secim[i] || 'X'));
      metin.value = Object.keys(secim).length ? p.join(' ') : '';
    }
    function izgaraBoya() {
      var b = izgara.querySelectorAll('.sbc-sik');
      for (var i = 0; i < b.length; i++) b[i].setAttribute('aria-pressed', secim[b[i].getAttribute('data-no')] === b[i].getAttribute('data-harf') ? 'true' : 'false');
    }
    function izgaraKur() {
      izgara.textContent = '';
      var n = simdiki ? simdiki.sorular.length : 0;
      var frag = document.createDocumentFragment();
      for (var i = 1; i <= n; i++) {
        var sat = h('div', { 'class': 'sbc-satir' }, h('span', { 'class': 'sbc-no' }, String(i)));
        HARFLER.forEach(function (hf) {
          sat.appendChild(h('button', { type: 'button', 'class': 'sbc-sik', 'data-no': String(i), 'data-harf': hf, 'aria-pressed': 'false', 'aria-label': 'Soru ' + i + ' şık ' + hf }, hf));
        });
        frag.appendChild(sat);
      }
      izgara.appendChild(frag);
      izgaraBoya();
    }
    izgara.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('.sbc-sik') : null;
      if (!b) return;
      var no = b.getAttribute('data-no'), hf = b.getAttribute('data-harf');
      if (secim[no] === hf) delete secim[no]; else secim[no] = hf;
      izgaraBoya(); metneYaz();
    });
    metin.addEventListener('input', function () {
      secim = {};
      if (!simdiki || !Soru) return;
      var r = Soru.cevapAyristir(metin.value, { sayi: simdiki.sorular.length });
      r.cevaplar.forEach(function (c) { if (c.harf && c.no >= 1 && c.no <= simdiki.sorular.length) secim[c.no] = c.harf; });
      izgaraBoya();
    });
    function testSec() {
      sonuc.textContent = ''; sonuc.className = 'sbc-sonuc'; uyari.textContent = '';
      var id = sec.value; secim = {}; metin.value = '';
      if (!id) { simdiki = null; izgaraKur(); return Promise.resolve(); }
      return ctx.depo.al('testler', id).then(function (t) {
        simdiki = t || null;
        if (t && t.cevap && typeof t.cevap === 'object') {
          t.sorular.forEach(function (sid, i) { if (t.cevap[sid]) secim[i + 1] = t.cevap[sid]; });
          metneYaz();
        }
        izgaraKur();
      });
    }
    sec.addEventListener('change', testSec);
    sec.addEventListener('input', testSec);

    uygula.addEventListener('click', function () {
      if (!simdiki) return;
      var girdi = metin.value.trim();
      uyari.textContent = '';
      if (!girdi) { sonuc.className = 'sbc-sonuc hata-metni'; sonuc.textContent = 'Önce cevapları yaz ya da ızgarada işaretle.'; return; }
      uygula.disabled = true; sonuc.className = 'sbc-sonuc'; sonuc.textContent = 'Yükleniyor…';
      var testId = simdiki.id;
      root.SoruAkis.testCevapYukle(ctx, testId, girdi).then(function (r) {
        uygula.disabled = false;
        if (!r || r.hata) { sonuc.className = 'sbc-sonuc hata-metni'; sonuc.textContent = 'Yüklenemedi: ' + (r && r.hata || 'bilinmeyen hata') + '.'; return; }
        var s = r.sonuc || {};
        var m = s.dogru + ' doğru, ' + s.yanlis + ' yanlış, ' + s.bos + ' boş';
        if (typeof s.puan === 'number') m += ' · YDS puanı ' + virgul(s.puan);
        else if (typeof s.net === 'number') m += ' · ALES neti ' + virgul(s.net);
        if (r.guncellendi) m += ' · güncellendi';
        sonuc.className = 'sbc-sonuc'; sonuc.textContent = m;
        var u = (r.uyarilar || []).map(function (x) { return x.metin; });
        if (s.anahtarsiz) u.push(s.anahtarsiz + ' sorunun anahtarı yok; doğru ya da yanlış sayılmadı.');
        u.slice(0, 5).forEach(function (x) { uyari.appendChild(h('li', {}, x)); });
        if (u.length > 5) uyari.appendChild(h('li', {}, '… ve ' + (u.length - 5) + ' uyarı daha'));
        for (var i = 0; i < sec.options.length; i++) {
          if (sec.options[i].value === testId) { sec.options[i].textContent = etiket(Object.assign({}, simdiki, { cevap: true })); }
        }
      }, function (e) { uygula.disabled = false; sonuc.className = 'sbc-sonuc hata-metni'; sonuc.textContent = 'Yüklenemedi: ' + (e && e.message || e) + '.'; });
    });

    // Panel, ilk test okunup ızgara kurulduktan sonra doldurulur (kimlikler tam hazır görünür).
    return testSec().then(function () {
      kok.appendChild(h('p', { 'class': 'sbc-not' }, 'Kâğıtta çözdüğün testin cevaplarını yaz ya da ızgarada işaretle. Aynı testi tekrar yüklersen sonuç güncellenir, ikinci kez sayılmaz.'));
      kok.appendChild(h('label', { 'for': 'sbc-test' }, 'Test'));
      kok.appendChild(sec);
      kok.appendChild(h('label', { 'for': 'sbc-metin' }, 'Cevaplar'));
      kok.appendChild(metin);
      kok.appendChild(h('div', { 'class': 'sbc-izgara-kap' }, izgara));
      kok.appendChild(h('div', { 'class': 'satir' }, uygula));
      kok.appendChild(sonuc); kok.appendChild(uyari);
    });
  }

  /* ---------------------------------------------------------------- Paket */
  var secilenDosya = null, sonPaketSonuc = '';

  /* Paketi JSON parçalarına bölüp Blob'a toplar; her ~25 ms'de arayüze nefes verir (sayfa görüntülü paketler onlarca MB olabilir). */
  function paketBlob(p) {
    return new Promise(function (coz, red) {
      var keys = Object.keys(p), ki = 0, ji = 0, parts = ['{'], yazildi = false;
      function dilim() {
        try {
          var t0 = Date.now();
          while (ki < keys.length) {
            var k = keys[ki], v = p[k];
            if (Array.isArray(v)) {
              if (ji === 0) { parts.push((yazildi ? ',' : '') + JSON.stringify(k) + ':['); yazildi = true; }
              while (ji < v.length) {
                var s = JSON.stringify(v[ji]);
                parts.push((ji ? ',' : '') + (s === undefined ? 'null' : s)); ji++;
                if (Date.now() - t0 > 25) { sonraki(dilim); return; }
              }
              parts.push(']');
            } else {
              var d = JSON.stringify(v);
              if (d !== undefined) { parts.push((yazildi ? ',' : '') + JSON.stringify(k) + ':' + d); yazildi = true; }
            }
            ki++; ji = 0;
          }
          parts.push('}');
          coz(new Blob(parts, { type: 'application/json' }));
        } catch (e) { red(e); }
      }
      dilim();
    });
  }
  function dosyaIndir(ui, blob, ad) {
    var url = URL.createObjectURL(blob);
    var a = ui.h('a', { href: url, download: ad });
    a.style.display = 'none';
    document.body.appendChild(a); a.click();
    setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); URL.revokeObjectURL(url); }, 30000);
  }
  function mb(bayt) { return virgul(bayt / 1048576); }

  E.panelEkle('paket', 60, function (ui) {
    var h = ui.h;
    var resim = h('input', { type: 'checkbox', id: 'sb-paket-resim' });
    var disa = h('button', { type: 'button', id: 'sb-paket-disa', 'class': 'ana' }, 'Yedek al');
    var dosya = h('input', { type: 'file', id: 'sb-paket-dosya', accept: '.json,application/json', hidden: true });
    var sec = h('button', { type: 'button', id: 'sb-paket-sec' }, 'Dosya seç');
    var ad = h('span', { id: 'sb-paket-ad', 'class': 'sbp-ad' }, secilenDosya ? secilenDosya.name : 'Dosya seçilmedi');
    var ice = h('button', { type: 'button', id: 'sb-paket-ice' }, 'Yedekten yükle');
    var sonuc = h('p', { id: 'sb-paket-sonuc', role: 'status', 'class': 'sbp-sonuc' }, sonPaketSonuc);
    sonPaketSonuc = '';
    function mesgul(m) { disa.disabled = ice.disabled = m; }
    function yaz(metin, hata) { sonuc.className = 'sbp-sonuc' + (hata ? ' hata-metni' : ''); sonuc.textContent = metin; }

    sec.addEventListener('click', function () { dosya.click(); });
    dosya.addEventListener('change', function () {
      if (dosya.files && dosya.files[0]) { secilenDosya = dosya.files[0]; ad.textContent = secilenDosya.name; }
    });

    disa.addEventListener('click', function () {
      mesgul(true); yaz('Paket hazırlanıyor…');
      ui.hazir.then(function (ctx) {
        if (!ctx) throw new Error('Soru bankası açılamadı');
        return root.SoruAkis.paketDisa(ctx, { resim: resim.checked }).then(function (p) {
          if (!p || p.hata) throw new Error(p && p.hata || 'paket üretilemedi');
          if (root.__soru) root.__soru.sonPaket = p;
          var dosyaAdi = 'soru-paketi-' + ui.bugun() + '.json';
          return paketBlob(p).then(function (blob) {
            dosyaIndir(ui, blob, dosyaAdi);
            var say = function (k) { return Array.isArray(p[k]) ? p[k].length : 0; };
            yaz('Paket hazır: ' + say('sorular') + ' soru, ' + say('paragraflar') + ' paragraf, ' + say('sinavlar') + ' sınav, ' + say('testler') + ' test, ' + say('denemeler') + ' deneme · ' + mb(blob.size) + ' MB · ' + dosyaAdi + (p.sayfalar && p.sayfalar.length ? ' (sayfa görüntüleri dahil)' : ' (sayfa görüntüsü yok)'));
          });
        });
      }).then(function () { mesgul(false); }, function (e) { mesgul(false); yaz('Dışa aktarılamadı: ' + (e && e.message || e) + '.', true); });
    });

    ice.addEventListener('click', function () {
      var f = (dosya.files && dosya.files[0]) || secilenDosya;
      if (!f) { yaz('Önce bir paket dosyası seç.', true); return; }
      mesgul(true); yaz('Paket okunuyor…');
      var oku = typeof f.text === 'function' ? f.text() : new Promise(function (coz, red) { var r = new FileReader(); r.onload = function () { coz(r.result); }; r.onerror = function () { red(r.error); }; r.readAsText(f); });
      Promise.all([ui.hazir, oku]).then(function (a) {
        var ctx = a[0];
        if (!ctx) throw new Error('Soru bankası açılamadı');
        yaz('İçe aktarılıyor…');
        return root.SoruAkis.paketIce(ctx, a[1]);
      }).then(function (r) {
        mesgul(false);
        if (!r || r.hata) { yaz('Paket içe aktarılamadı: ' + (r && r.hata || 'bilinmeyen hata') + '. Hiçbir şey değişmedi.', true); return; }
        var rp = r.rapor || {};
        var m = 'İçe aktarıldı: ' + (rp.eklendi || 0) + ' yeni kayıt, ' + (rp.atlandi || 0) + ' zaten vardı';
        if (rp.korunan) m += ', ' + rp.korunan + ' kayıtta mevcut sürüm korundu';
        m += '.';
        var u = r.uyarilar || [];
        if (u.length) m += ' Uyarı: ' + u.slice(0, 3).join('; ') + (u.length > 3 ? ' (+' + (u.length - 3) + ')' : '');
        yaz(m);
        // Özet ve liste panelleri yeni kayıtları görsün diye ekran yenilenir; sonuç metni yeni panelde korunur.
        if (rp.eklendi) { sonPaketSonuc = m; ui.yenile(); }
      }, function (e) { mesgul(false); yaz('Paket içe aktarılamadı: ' + (e && e.message || e) + '. Hiçbir şey değişmedi.', true); });
    });

    return h('div', { id: 'sb-paket', 'class': 'sbp' },
      h('h4', {}, 'Soru paketi'),
      h('p', { 'class': 'sbc-not' }, 'Soruları, onay durumlarını, cevapları ve testleri tek dosyaya al; başka cihazda yükle (iş yeri telefonu gibi). Dosya yalnız sende kalır.'),
      h('label', { 'class': 'sbp-onay', 'for': 'sb-paket-resim' }, resim, ' Sayfa görüntüleri de dahil (dosya büyür)'),
      h('div', { 'class': 'satir' }, disa),
      h('div', { 'class': 'satir sbp-ice' }, dosya, sec, ad, ice),
      sonuc);
  });
})(typeof window !== 'undefined' ? window : this);
