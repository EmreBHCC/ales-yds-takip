/* Soru bankası: içe aktarma hattı (pdf.js + yerel OCR). Tarayıcıda window.SoruIce.
   Sözleşme: IMPLEMENTATION.md "Soru bankası" → "İçe aktarma hattı (soru-ice.js)".
   - dosyaAc(File[])  → { kaynak, sayfaSayisi, imza, ad, sayfaResmi(no, genislik) } ya da { hata }
   - sayfaIsle(no, secenek) → { yontem, metin, guven, resim (Blob), genislik, yukseklik }
   - cikar(ctx, girdi) → { sinavId, rapor, islenen, atlanan } | { iptal: true, ... } | { hata }
   - iptal(): devam eden OCR durur (Worker sonlandırılır), biten sayfalar zaten kayıtlıdır.
   Kararlar:
   - Her PDF sayfası için önce metin katmanı okunur (getTextContent → Soru.sayfaMetni → Soru.sayfaYontemi; eşik SORU_SABIT.METIN_KATMANI_MIN
     Soru.sayfaYontemi içinde uygulanır). Yetmezse sayfa OCR_DPI'de çizilir ve tesseract Worker'ında okunur.
   - İki sütun (OCR): sayfa önce küçük bir gri kopyada taranır; ortada belirgin boş bir dikey şerit varsa sayfa iki yarıya bölünür ve yarılar
     sırayla (sol, sağ) okunur. Şerit yoksa tek parça okunur. (Tesseract'ın kendi sayfa bölümlemesi sütun sırasını garanti etmez.)
   - Saklanan sayfa görüntüsü JPEG; genişlik/kalite basamaklı düşürülerek SAYFA_RESIM_UST_BAYT altında kalır.
   - Ağ çağrısı yok: pdf.js modül etiketiyle (soru-pdfjs.js), tesseract betik etiketiyle ve kendi Worker'ıyla yerel vendor/ dosyalarından yüklenir. */
(function (root) {
  'use strict';

  var Soru = root.Soru, S = (root.Logic && root.Logic.SORU_SABIT) || {};
  var UST = S.SAYFA_RESIM_UST_BAYT || 150000, DPI = S.OCR_DPI || 200;
  var api = root.SoruIce = {
    ocrSayac: 0,          // OCR'lanan sayfa sayısı (test kancası)
    ocrSureleri: {},      // sayfa no → ms (yalnız tanıma süresi; Worker açılışı hariç)
    ocrHazirlikMs: 0      // son Worker açılış süresi
  };

  function noop() { }
  function bekle(ms) { return new Promise(function (c) { setTimeout(c, ms || 0); }); }
  function mutlak(yol) { return new URL(yol, location.href).href; }
  function dizi(x) { return Array.prototype.slice.call(x || []); }
  function betikYukle(yol) {
    return new Promise(function (coz, red) {
      var s = document.createElement('script');
      s.src = yol; s.async = true;
      s.onload = function () { coz(); };
      s.onerror = function () { red(new Error('Yüklenemedi: ' + yol)); };
      document.head.appendChild(s);
    });
  }
  function modulYukle(yol) {
    return new Promise(function (coz, red) {
      var s = document.createElement('script');
      s.type = 'module'; s.src = yol;
      s.onload = function () { coz(); };
      s.onerror = function () { red(new Error('Yüklenemedi: ' + yol)); };
      document.head.appendChild(s);
    });
  }
  function tuvalYap(g, y) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(g)); c.height = Math.max(1, Math.round(y)); return c; }
  function blobYap(tuval, tur, kalite) { return new Promise(function (coz) { tuval.toBlob(function (b) { coz(b || null); }, tur, kalite); }); }

  /* ---------- iptal ---------- */
  var iptal = { istendi: false, soz: null, tetik: null };
  function iptalHatasi() { var e = new Error('İptal edildi'); e.iptal = true; return e; }
  function iptalKur() {
    iptal.istendi = false;
    iptal.soz = new Promise(function (c, r) { iptal.tetik = r; });
    iptal.soz.catch(noop);
  }
  function iptalKontrol() { if (iptal.istendi) throw iptalHatasi(); }
  function yarisIptal(p) { p.catch(noop); return Promise.race([p, iptal.soz]); }
  iptalKur();

  /* ---------- vendor ---------- */
  var vendorSoz = null, pdfSoz = null, tessSoz = null;
  function vendorHazir() {
    if (root.SORU_VENDOR) return Promise.resolve(root.SORU_VENDOR);
    if (!vendorSoz) {
      vendorSoz = betikYukle('vendor/vendor.js').then(function () {
        if (!root.SORU_VENDOR) throw new Error('vendor.js yüklenemedi');
        return root.SORU_VENDOR;
      });
      vendorSoz.catch(function () { vendorSoz = null; });
    }
    return vendorSoz;
  }
  function pdfjsYukle() {
    if (!pdfSoz) {
      pdfSoz = vendorHazir().then(function (V) {
        return modulYukle('soru-pdfjs.js').then(function () {
          var m = root.__soruPdfjs;
          if (!m) throw new Error('pdf.js yüklenemedi');
          m.GlobalWorkerOptions.workerSrc = mutlak(V.pdfjs.worker);
          return m;
        });
      });
      pdfSoz.catch(function () { pdfSoz = null; });
    }
    return pdfSoz;
  }
  function tesseractYukle() {
    if (!tessSoz) {
      tessSoz = vendorHazir().then(function (V) {
        if (root.Tesseract) return root.Tesseract;
        return betikYukle(V.tesseract.betik).then(function () {
          if (!root.Tesseract) throw new Error('tesseract.js yüklenemedi');
          return root.Tesseract;
        });
      });
      tessSoz.catch(function () { tessSoz = null; });
    }
    return tessSoz;
  }

  /* ---------- OCR Worker ---------- */
  var isci = null, isciDil = '', anlikIlerleme = null;
  async function isciKapat() {
    var w = isci; isci = null; isciDil = '';
    if (w) { try { await w.terminate(); } catch (e) { } }
  }
  async function isciAl(dil) {
    if (isci && isciDil === dil) return isci;
    await isciKapat();
    var V = await vendorHazir(), T = await tesseractYukle(), t0 = performance.now();
    var w = await T.createWorker(dil, 1, {
      workerPath: mutlak(V.tesseract.worker), corePath: mutlak(V.tesseract.core), langPath: mutlak(V.tesseract.dilDizin),
      workerBlobURL: false, gzip: false, cacheMethod: 'none',
      logger: function (m) { if (anlikIlerleme && m && m.status === 'recognizing text' && typeof m.progress === 'number') anlikIlerleme(m.progress); }
    });
    if (iptal.istendi) { try { await w.terminate(); } catch (e) { } throw iptalHatasi(); }
    await w.setParameters({ tessedit_pageseg_mode: T.PSM ? T.PSM.AUTO : '3', preserve_interword_spaces: '1', user_defined_dpi: String(DPI) });
    isci = w; isciDil = dil; api.ocrHazirlikMs = Math.round(performance.now() - t0);
    return w;
  }

  /* İki sütun: küçük gri kopyada ortadaki boş dikey şeridi ara. Dönüş: [[x0, x1], ...] (tuval pikseli). */
  function sutunAraliklari(tuval) {
    var G = tuval.width, Y = tuval.height, tam = [[0, G]];
    try {
      var kw = 320, kh = Math.max(8, Math.round(kw * Y / G));
      var k = tuvalYap(kw, kh), cx = k.getContext('2d', { willReadFrequently: true });
      cx.fillStyle = '#fff'; cx.fillRect(0, 0, kw, kh); cx.drawImage(tuval, 0, 0, kw, kh);
      var d = cx.getImageData(0, 0, kw, kh).data, gri = new Uint8Array(kw * kh), hist = new Array(256), i, j;
      for (i = 0; i < 256; i++) hist[i] = 0;
      for (i = 0, j = 0; i < d.length; i += 4, j++) { var g = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; gri[j] = g; hist[g]++; }
      var yari = kw * kh / 2, top = 0, zemin = 255;
      for (i = 0; i < 256; i++) { top += hist[i]; if (top >= yari) { zemin = i; break; } }
      var esik = zemin - 40, y0 = Math.round(kh * 0.04), y1 = Math.round(kh * 0.97), satir = y1 - y0;
      var sut = new Array(kw), toplam = 0;
      for (var x = 0; x < kw; x++) {
        var n = 0;
        for (var y = y0; y < y1; y++) if (gri[y * kw + x] < esik) n++;
        sut[x] = n; toplam += n;
      }
      if (toplam < kw * 4) return tam;
      var lo = Math.round(kw * 0.36), hi = Math.round(kw * 0.64), izin = satir * 0.012;
      var en = null, bas = -1;
      for (x = lo; x <= hi + 1; x++) {
        var bos = x <= hi && sut[x] <= izin;
        if (bos && bas < 0) bas = x;
        if (!bos && bas >= 0) { if (!en || x - bas > en[1] - en[0]) en = [bas, x]; bas = -1; }
      }
      if (!en || en[1] - en[0] < Math.max(4, Math.round(kw * 0.016))) return tam;
      var orta = (en[0] + en[1]) / 2, sol = 0, sag = 0;
      for (x = 0; x < kw; x++) { if (x < orta) sol += sut[x]; else sag += sut[x]; }
      if (sol < toplam * 0.18 || sag < toplam * 0.18) return tam;
      var xs = Math.round(orta * G / kw);
      return [[0, xs], [xs, G]];
    } catch (e) { return tam; }
  }

  /* Tuvali OCR'la. secenek: { dil, sutun: 'auto'|'yok', ilerleme(0..1) }. Dönüş: { metin, guven (0..1), sutun: 1|2 } */
  async function ocrTuval(tuval, secenek) {
    var w = await yarisIptal(isciAl(secenek.dil || 'eng'));
    var parcalar = secenek.sutun === 'yok' ? [[0, tuval.width]] : sutunAraliklari(tuval);
    var metinler = [], agirlik = 0, guvenT = 0;
    for (var i = 0; i < parcalar.length; i++) {
      iptalKontrol();
      var p = parcalar[i], gen = p[1] - p[0], kaynak = tuval;
      if (parcalar.length > 1) {
        kaynak = tuvalYap(gen, tuval.height);
        kaynak.getContext('2d').drawImage(tuval, p[0], 0, gen, tuval.height, 0, 0, gen, tuval.height);
      }
      var blob = await yarisIptal(blobYap(kaynak, 'image/png'));
      if (!blob) throw new Error('Sayfa görüntüsü kodlanamadı');
      (function (i, n) { anlikIlerleme = function (o) { if (secenek.ilerleme) secenek.ilerleme((i + o) / n); }; })(i, parcalar.length);
      var r = await yarisIptal(w.recognize(blob, {}, { text: true }));
      anlikIlerleme = null;
      var veri = (r && r.data) || {}, m = String(veri.text || '').replace(/\f/g, '').replace(/\s+$/, '');
      metinler.push(m);
      var a = Math.max(1, m.length); agirlik += a; guvenT += a * (typeof veri.confidence === 'number' ? veri.confidence / 100 : 0);
      if (kaynak !== tuval) { kaynak.width = kaynak.height = 0; }
    }
    return { metin: metinler.filter(function (m) { return m; }).join('\n'), guven: Math.max(0, Math.min(1, guvenT / agirlik)), sutun: parcalar.length };
  }

  /* ---------- sayfa görüntüsü ---------- */
  async function sikistir(tuval) {
    var G = [1100, 900, 760, 640, 520, 400], Q = [0.7, 0.55, 0.42], son = null;
    for (var gi = 0; gi < G.length; gi++) {
      var g = Math.min(G[gi], tuval.width), y = Math.max(1, Math.round(g * tuval.height / tuval.width));
      var k = tuvalYap(g, y), cx = k.getContext('2d');
      cx.fillStyle = '#fff'; cx.fillRect(0, 0, g, y); cx.imageSmoothingQuality = 'high'; cx.drawImage(tuval, 0, 0, g, y);
      for (var qi = 0; qi < Q.length; qi++) {
        var b = await blobYap(k, 'image/jpeg', Q[qi]);
        if (b && b.type === 'image/jpeg') { son = { blob: b, genislik: g, yukseklik: y }; if (b.size <= UST) return son; }
      }
      k.width = k.height = 0;
      await bekle(0);
    }
    return son && son.blob.size <= UST ? son : null;
  }

  /* ---------- kaynak ---------- */
  var kaynak = null, urller = [];
  function urlYap(blob) { var u = URL.createObjectURL(blob); urller.push(u); return u; }
  function urlleriBirak() { urller.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { } }); urller = []; }
  function pdfMi(f) { return f.type === 'application/pdf' || /\.pdf$/i.test(f.name || ''); }
  function resimMi(f) { return /^image\//.test(f.type || '') || /\.(jpe?g|png|webp|bmp|gif|avif)$/i.test(f.name || ''); }
  function dosyaAdi(ad) { return String(ad || '').replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/[_]+/g, ' ').trim(); }

  api.kapat = async function () {
    var k = kaynak; kaynak = null; urlleriBirak();
    if (k && k.pdf) { try { await k.pdf.destroy(); } catch (e) { } }
  };

  /* Okuma kilidi (modül düzeyi: panel yeniden çizilse de bilinir). Okuma sürerken yeni dosya REDDEDİLİR: iki dosyanın sayfaları tek sınavda karışmasın. */
  var okuyor = false, okumaDinleyen = [];
  function okumaHaber() { okumaDinleyen = okumaDinleyen.filter(function (f) { try { return f(okuyor) !== false; } catch (e) { return false; } }); }
  api.okuyor = function () { return okuyor; };
  api.okumaDinle = function (fn) { okumaDinleyen.push(fn); };

  api.dosyaAc = async function (dosyalar) {
    if (okuyor) return { hata: 'Okuma sürüyor; bitince ya da Durdur\'a basınca yeni dosya seç.' };
    try {
      var liste = dizi(dosyalar);
      if (!liste.length) return { hata: 'Dosya seçilmedi.' };
      await api.kapat();
      var pdfler = liste.filter(pdfMi), resimler = liste.filter(function (f) { return !pdfMi(f) && resimMi(f); });
      if (pdfler.length && (pdfler.length > 1 || resimler.length)) return { hata: 'Tek bir PDF seç ya da yalnız resimler seç; ikisini karıştırma.' };
      if (pdfler.length) {
        var f = pdfler[0], pdfjs = await pdfjsYukle();
        var veri = new Uint8Array(await f.arrayBuffer());
        var gorev = pdfjs.getDocument({ data: veri, isEvalSupported: false, verbosity: 0 });
        var pdf;
        try { pdf = await gorev.promise; }
        catch (e) {
          if (e && e.name === 'PasswordException') return { hata: 'Bu PDF parola istiyor; parolasız bir kopya gerekir.' };
          return { hata: 'PDF açılamadı: ' + (e && e.message || e) };
        }
        kaynak = { tur: 'pdf', pdf: pdf, sayfaSayisi: pdf.numPages, imza: f.name + ':' + f.size + ':' + f.lastModified };
        return { kaynak: 'pdf', sayfaSayisi: pdf.numPages, imza: kaynak.imza, ad: dosyaAdi(f.name), sayfaResmi: api.sayfaResmi };
      }
      if (!resimler.length) return { hata: 'Desteklenen dosya yok: PDF ya da resim (JPEG, PNG, WebP) seç.' };
      resimler.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'tr', { numeric: true }); });
      kaynak = {
        tur: 'resim', dosyalar: resimler, sayfaSayisi: resimler.length,
        imza: resimler.map(function (f) { return f.name + ':' + f.size + ':' + f.lastModified; }).join('|')
      };
      return { kaynak: 'resim', sayfaSayisi: resimler.length, imza: kaynak.imza, ad: dosyaAdi(resimler[0].name), sayfaResmi: api.sayfaResmi };
    } catch (e) { return { hata: 'Dosya açılamadı: ' + (e && e.message || e) }; }
  };

  /* Sayfa seçici küçük resmi (blob adresi). İşlem sürerken ya da kaynak değişince null döner. */
  var islemde = false;
  api.sayfaResmi = async function (no, genislik) {
    var k = kaynak;
    try {
      if (!k || islemde || no < 1 || no > k.sayfaSayisi) return null;
      var tuval, g = genislik || 120;
      if (k.tur === 'pdf') {
        var s = await k.pdf.getPage(no), v1 = s.getViewport({ scale: 1 });
        tuval = await pdfCiz(s, g / v1.width, true); s.cleanup();
      } else {
        var bmp = await createImageBitmap(k.dosyalar[no - 1]);
        tuval = tuvalYap(g, g * bmp.height / bmp.width);
        var cx = tuval.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, tuval.width, tuval.height); cx.drawImage(bmp, 0, 0, tuval.width, tuval.height); bmp.close();
      }
      var b = await blobYap(tuval, 'image/jpeg', 0.6); tuval.width = tuval.height = 0;
      if (k !== kaynak || islemde || !b) return null;
      return urlYap(b);
    } catch (e) { return null; }
  };

  /* PDF sayfasını verilen ölçekte çizer (bellek için üst alan sınırı). */
  async function pdfCiz(sayfa, olcek, sessiz) {
    var v = sayfa.getViewport({ scale: olcek }), alan = v.width * v.height, UST_ALAN = 14e6;
    if (alan > UST_ALAN) { olcek *= Math.sqrt(UST_ALAN / alan); v = sayfa.getViewport({ scale: olcek }); }
    var tuval = tuvalYap(Math.ceil(v.width), Math.ceil(v.height)), cx = tuval.getContext('2d');
    cx.fillStyle = '#fff'; cx.fillRect(0, 0, tuval.width, tuval.height);
    var gorev = sayfa.render({ canvasContext: cx, canvas: tuval, viewport: v });
    await (sessiz ? gorev.promise : yarisIptal(gorev.promise));
    return tuval;
  }

  /* ---------- sayfa işleme ---------- */
  async function pdfSayfa(no, sec) {
    var sayfa = await kaynak.pdf.getPage(no), tuval = null;
    try {
      var gorunum = sayfa.getViewport({ scale: 1 }), x0 = sayfa.view[0], y0 = sayfa.view[1];
      var ic = await sayfa.getTextContent();
      var ogeler = ic.items.filter(function (o) { return typeof o.str === 'string' && o.transform; }).map(function (o) {
        return { str: o.str, x: o.transform[4] - x0, y: o.transform[5] - y0, w: o.width || 0, h: o.height || Math.abs(o.transform[3]) || 0 };
      });
      var m = Soru.sayfaMetni(ogeler, { genislik: gorunum.width });
      var yontem = sec.zorlaOcr ? 'ocr' : Soru.sayfaYontemi(m.metin);
      if (sec.yontem) sec.yontem(yontem);
      iptalKontrol();
      if (yontem === 'metin') {
        tuval = await pdfCiz(sayfa, 1100 / gorunum.width);
        var r1 = await sikistir(tuval);
        return { yontem: 'metin', metin: m.metin, guven: 1, resim: r1 && r1.blob, genislik: r1 ? r1.genislik : 0, yukseklik: r1 ? r1.yukseklik : 0 };
      }
      tuval = await pdfCiz(sayfa, DPI / 72);
      iptalKontrol();
      return await ocrVeResim(no, tuval, sec);
    } finally {
      if (tuval) tuval.width = tuval.height = 0;
      try { sayfa.cleanup(); } catch (e) { }
    }
  }
  async function resimSayfa(no, sec) {
    var bmp = await createImageBitmap(kaynak.dosyalar[no - 1]), tuval = null;
    try {
      var olcek = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
      tuval = tuvalYap(bmp.width * olcek, bmp.height * olcek);
      var cx = tuval.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, tuval.width, tuval.height);
      cx.imageSmoothingQuality = 'high'; cx.drawImage(bmp, 0, 0, tuval.width, tuval.height);
    } finally { bmp.close(); }
    if (sec.yontem) sec.yontem('ocr');
    try { return await ocrVeResim(no, tuval, sec); } finally { tuval.width = tuval.height = 0; }
  }
  async function ocrVeResim(no, tuval, sec) {
    var t0 = performance.now();
    var o = await ocrTuval(tuval, { dil: sec.dil || 'eng', sutun: sec.sutun || 'auto', ilerleme: sec.ocrIlerleme });
    api.ocrSureleri[no] = Math.round(performance.now() - t0);
    api.ocrSayac++;
    var r = await sikistir(tuval);
    return { yontem: 'ocr', metin: o.metin, guven: o.guven, resim: r && r.blob, genislik: r ? r.genislik : 0, yukseklik: r ? r.yukseklik : 0, sutun: o.sutun };
  }

  /* secenek: { dil: 'eng'|'tur'|'eng+tur', zorlaOcr, sutun, yontem(y), ocrIlerleme(0..1) } */
  api.sayfaIsle = async function (no, secenek) {
    if (!kaynak) throw new Error('Önce dosya aç');
    if (!(no >= 1 && no <= kaynak.sayfaSayisi)) throw new Error('Sayfa yok: ' + no);
    islemde = true;
    try {
      iptalKontrol();
      return kaynak.tur === 'pdf' ? await pdfSayfa(no, secenek || {}) : await resimSayfa(no, secenek || {});
    } finally { islemde = false; }
  };

  api.iptal = function () {
    if (iptal.istendi) return;
    iptal.istendi = true;
    try { iptal.tetik(iptalHatasi()); } catch (e) { }
    isciKapat();
  };

  /* Sınav kimliği = dosya imzası + sınav adı: aynı dosya aynı adla yeniden seçilince kaldığı yerden sürer,
     aynı dosya başka adla ayrı bir sınav olur. */
  api.sinavImzasi = function (ad) { return (kaynak ? kaynak.imza : '') + '|' + String(ad || '').replace(/\s+/g, ' ').trim(); };

  /* Tüm hat: sınavı aç/sürdür, seçili sayfaları işle (biten atlanır), her sayfayı hemen kaydet, sonda soruları çıkar.
     girdi: { ad, tur, beklenen, sayfalar: [no], dil, zorlaOcr, sutun, ilerleme(n, N, durum, oran) }
       durum: 'atla' | 'baslangic' | 'metin' | 'ocr' (oran 0..1: sayfa içi) */
  api.cikar = async function (ctx, girdi) {
    var akis = root.SoruAkis, sinavId = null, islenen = 0, atlanan = 0;
    okuyor = true; okumaHaber();
    try {
      if (!kaynak) return { hata: 'Önce bir dosya seç.' };
      if (!akis) return { hata: 'Soru akışı yüklenmedi.' };
      var nolar = dizi(girdi.sayfalar).filter(function (n) { return n >= 1 && n <= kaynak.sayfaSayisi; });
      if (!nolar.length) nolar = Array.apply(null, Array(kaynak.sayfaSayisi)).map(function (_, i) { return i + 1; });
      iptalKur();
      var tur = girdi.tur || 'yds';
      sinavId = await akis.sinavAc(ctx, { ad: girdi.ad, tur: tur, imza: api.sinavImzasi(girdi.ad), kaynak: kaynak.tur, sayfaSayisi: kaynak.sayfaSayisi, beklenen: girdi.beklenen });
      if (sinavId && sinavId.hata) return sinavId;
      var biten = await akis.bitenSayfalar(ctx, sinavId), N = nolar.length;
      var dil = girdi.dil || (/^ales/.test(tur) ? 'tur' : 'eng');
      var ilerleme = girdi.ilerleme || noop;
      for (var i = 0; i < N; i++) {
        var no = nolar[i];
        if (iptal.istendi) return { iptal: true, sinavId: sinavId, islenen: islenen, atlanan: atlanan };
        if (biten.indexOf(no) >= 0) { atlanan++; ilerleme(i + 1, N, 'atla', 1); continue; }
        ilerleme(i + 1, N, 'baslangic', 0);
        var s;
        try {
          s = await api.sayfaIsle(no, {
            dil: dil, zorlaOcr: !!girdi.zorlaOcr, sutun: girdi.sutun,
            yontem: function (y) { ilerleme(i + 1, N, y, 0); },
            ocrIlerleme: function (o) { ilerleme(i + 1, N, 'ocr', o); }
          });
        } catch (e) {
          if (e && e.iptal) return { iptal: true, sinavId: sinavId, islenen: islenen, atlanan: atlanan };
          return { hata: 'Sayfa ' + no + ' okunamadı: ' + (e && e.message || e), sinavId: sinavId, islenen: islenen };
        }
        s.no = no;
        var k = await akis.sayfaKaydet(ctx, sinavId, s);
        if (k && k.hata) return { hata: 'Sayfa ' + no + ' kaydedilemedi: ' + k.hata, sinavId: sinavId, islenen: islenen };
        islenen++;
        ilerleme(i + 1, N, s.yontem, 1);
        await bekle(0);
      }
      if (iptal.istendi) return { iptal: true, sinavId: sinavId, islenen: islenen, atlanan: atlanan };
      var rapor = await akis.sorulariCikar(ctx, sinavId);
      if (rapor && rapor.hata) return { hata: rapor.hata, sinavId: sinavId, islenen: islenen };
      return { sinavId: sinavId, rapor: rapor, islenen: islenen, atlanan: atlanan };
    } catch (e) {
      return { hata: String(e && e.message || e), sinavId: sinavId, islenen: islenen };
    } finally { await isciKapat(); okuyor = false; okumaHaber(); }
  };
})(typeof window !== 'undefined' ? window : this);
