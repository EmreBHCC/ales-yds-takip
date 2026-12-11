/* Soru bankası: saf mantık. DOM yok, depo yok, yan etki yok. Tarayıcıda window.Soru, Node'da module.exports.
   Sözleşme: IMPLEMENTATION.md "Soru bankası" (veri modeli, `soru.js` bölümü, "Sözleşme açıklamaları"). */
(function (root) {
  'use strict';

  var Logic = (typeof module !== 'undefined' && module.exports) ? require('./logic.js') : root.Logic;
  var S = Logic.SORU_SABIT;
  var HARFLER = S.SIK_HARFLERI;

  function dizi(x) { return Array.isArray(x) ? x : []; }
  function nesneMi(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function sayiMi(x) { return typeof x === 'number' && isFinite(x); }
  function kopyala(o) { return JSON.parse(JSON.stringify(o)); }
  function sirala(a) { return a.slice().sort(function (x, y) { return x - y; }); }
  function tekil(a) { var g = {}; return a.filter(function (x) { if (g[x]) return false; g[x] = true; return true; }); }

  /* ---------- Rastgele (mulberry32) ---------- */
  function rastgele(tohum) {
    var a = (typeof tohum === 'number' && isFinite(tohum) ? tohum : 0) | 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- Sayfa metni (pdf.js öğelerinden) ---------- */
  function ogeHazirla(o) {
    var h = sayiMi(o.h) && o.h > 0 ? o.h : 10;
    return { str: o.str, x: o.x, y: o.y, h: h, w: sayiMi(o.w) && o.w >= 0 ? o.w : o.str.length * h * 0.5 };
  }
  function satirlaraKur(ogeler) {
    var sirali = ogeler.slice().sort(function (a, b) { return (b.y - a.y) || (a.x - b.x); });
    var satirlar = [], cur = null;
    sirali.forEach(function (o) {
      if (cur && Math.abs(cur.y - o.y) <= cur.h * 0.5) cur.ogeler.push(o);
      else { cur = { y: o.y, h: o.h, ogeler: [o] }; satirlar.push(cur); }
    });
    return satirlar.map(function (s) {
      var parcalar = s.ogeler.slice().sort(function (a, b) { return a.x - b.x; });
      var metin = '', son = null;
      parcalar.forEach(function (o) {
        if (son) {
          var bosluk = o.x - (son.x + son.w);
          var ayirici = bosluk > s.h * 0.2 && !/\s$/.test(metin) && !/^\s/.test(o.str);
          if (ayirici) metin += ' ';
        }
        metin += o.str; son = o;
      });
      return metin.replace(/\s+$/, '').replace(/^\s+/, '');
    });
  }
  function sayfaMetni(ogeler, secenek) {
    var liste = dizi(ogeler).filter(function (o) { return o && typeof o.str === 'string' && o.str.trim() !== '' && sayiMi(o.x) && sayiMi(o.y); }).map(ogeHazirla);
    if (!liste.length) return { metin: '', sutun: 1 };
    var genislik = secenek && sayiMi(secenek.genislik) && secenek.genislik > 0 ? secenek.genislik : liste.reduce(function (a, o) { return Math.max(a, o.x + o.w); }, 0);
    var orta = genislik / 2, sol = [], sag = [];
    liste.forEach(function (o) { (o.x >= orta ? sag : sol).push(o); });
    var ikiSutun = false;
    if (sag.length && sol.length && sag.length >= liste.length * 0.2 && sol.length >= liste.length * 0.2) {
      var sagBas = sag.reduce(function (a, o) { return Math.min(a, o.x); }, Infinity);
      /* Belirgin orta boşluk şart: kelime kelime gelen tek sütunlu sayfada sol öğeler sağ öğelerin hemen yanında biter. */
      var bosluk = genislik * 0.02;
      var kesen = sol.filter(function (o) { return o.x + o.w > sagBas - bosluk; }).length;
      ikiSutun = kesen <= liste.length * 0.1;
      if (ikiSutun) {
        /* Aynı satırda hem sol hem sağ öğe varsa aradaki boşluk sütun boşluğu kadar olmalı; kelime aralığı kadarsa sayfa tek sütundur. */
        var satirGrup = [], gr = null;
        liste.slice().sort(function (a, b) { return b.y - a.y; }).forEach(function (o) {
          if (gr && Math.abs(gr.y - o.y) <= gr.h * 0.5) gr.o.push(o); else { gr = { y: o.y, h: o.h, o: [o] }; satirGrup.push(gr); }
        });
        var ortak = 0, dar = 0;
        satirGrup.forEach(function (g) {
          var l = g.o.filter(function (o) { return o.x < orta; }), r = g.o.filter(function (o) { return o.x >= orta; });
          if (!l.length || !r.length) return;
          ortak++;
          var bos = Math.min.apply(null, r.map(function (o) { return o.x; })) - Math.max.apply(null, l.map(function (o) { return o.x + o.w; }));
          if (bos < bosluk) dar++;
        });
        if (ortak >= 3 && dar > ortak * 0.5) ikiSutun = false;
      }
    }
    var satirlar = ikiSutun ? satirlaraKur(sol).concat(satirlaraKur(sag)) : satirlaraKur(liste);
    return { metin: satirlar.join('\n'), sutun: ikiSutun ? 2 : 1 };
  }
  function sayfaYontemi(metin) {
    var m = typeof metin === 'string' ? metin : '';
    if (m.replace(/\s/g, '').length < S.METIN_KATMANI_MIN) return 'ocr';
    var n = 0, tek = 0, sik = 0;
    m.split(/\r?\n/).forEach(function (s) {
      if (/^\s*\d{1,3}\s*[.)]\s/.test(s)) n++;
      else if (/^\s*\d{1,3}\s*[.)]\s*$/.test(s)) tek++;   // paragraf sorusunda numara tek başına satırdır ("17.")
      if (/^\s*[A-E]\s*\)\s/.test(s)) sik++;
    });
    /* Tek soruluk sayfa (uzun şıklı çeviri, son soru) ve numarası tek başına duran paragraf sayfası da metin katmanıdır:
       OCR'a düşerse filigranlı resmî PDF'te metin bozulur. Şık satırı kanıtı olmadan tek numara yetmez. */
    return (n + tek >= 2 || (n + tek >= 1 && sik >= 1)) ? 'metin' : 'ocr';
  }

  /* ---------- Soru ayrıştırıcı ---------- */
  /* Şıktan sonra boşluk ya da satır sonu gelir; "C)III" gibi romen rakamlı şıkta (hangisi alakasız cümle) boşluk yoktur, romen rakamı da kabul. */
  var SIK_SON = '(?=\\s|$|[IVX]{1,4}(?:\\s|$))';
  var SIK_RE = {};
  HARFLER.forEach(function (h) { SIK_RE[h] = new RegExp('(^|\\s)(\\(' + h + '\\)|' + h + '\\)|' + h + '\\.)' + SIK_SON); });
  var SIK_BASTA = {};
  HARFLER.forEach(function (h) { SIK_BASTA[h] = new RegExp('^\\s*(\\(' + h + '\\)|' + h + '\\)|' + h + '\\.)' + SIK_SON); });
  /* Numara satırı: "17. metin" ya da paragraf sorusunda tek başına "17." (şıklar altında). */
  var SORU_BASI = /^\s*(\d{1,3})\s*[.)](?:\s+(\S.*))?$/;
  var SORU_PENCERE = 30;   // numaradan sonra ilk şık en çok bu kadar satır içinde gelir (uzun diyalog sorusu 17 satır sürer)
  /* "17-21: For these questions, ..." grup başlığı (iki satıra yayılabilir). */
  var GRUP_BASLIK = /^\s*(\d{1,3})\s*[-–]\s*(\d{1,3})\s*:\s*(.*)$/;
  var ORTAK_PARCA = /(according to the passage|spaces? in the passage|the following passage)/i;
  var SINAV_SONU = /^\s*(END OF THE TEST|CHECK YOUR ANSWERS|TEST[İI] B[İI]T[İI]RD[İI]N[İI]Z|CEVAPLARINIZI KONTROL ED[İI]N[İI]Z)\.?\s*$/i;
  var ANAHTAR_SATIR = /^\s*(\d{1,3})\s*[.):\-]?\s+([A-Ea-e])\s*$/;
  var BASLIK_EN = /questions?\s+(\d+)\s*[-–]\s*(\d+)\s+(?:are|is)\s+based\s+on/i;
  var BASLIK_TR = /(\d+)\s*[-–]\s*(\d+)\.?\s*sorular[ıi]/i;

  function baslikBul(satir) {
    var m = BASLIK_EN.exec(satir);
    if (!m) { m = BASLIK_TR.exec(satir); if (m && !/par[çc]a|paragraf/i.test(satir)) m = null; }
    if (!m) return null;
    var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
    if (!(a >= 1 && b >= a && b <= S.SORU_NO_UST)) return null;
    return { a: a, b: b };
  }

  /* Soru gövdesi ve şıklar: satirlar[0] numaradan sonraki kalan metin. */
  function blokCoz(satirlar) {
    var gov = [], sik = {}, sikAsamasi = false, cur = null, beklenen = 0, siraDisi = false, numaraliEk = false;
    function ekle(t) { t = t.trim(); if (t && cur) sik[cur] = sik[cur] ? sik[cur] + ' ' + t : t; }
    function sikSatiri(satir, basladi) {
      var rest = satir;
      while (beklenen < HARFLER.length) {
        var h = HARFLER[beklenen], m = SIK_RE[h].exec(rest);
        if (!m) break;
        var oncesi = rest.slice(0, m.index).trim();
        if (!basladi && oncesi !== '') break;
        if (oncesi) ekle(oncesi);
        cur = h; sik[cur] = ''; beklenen++; basladi = true;
        rest = rest.slice(m.index + m[0].length);
      }
      ekle(rest);
    }
    satirlar.forEach(function (satir) {
      if (!sikAsamasi) {
        var m = SIK_RE.A.exec(satir), kabul = false, bas = 0;
        if (m) {
          bas = m.index;
          kabul = satir.slice(0, bas).trim() === '' || SIK_RE.B.test(satir.slice(bas + m[0].length));
        }
        if (kabul) {
          var once = satir.slice(0, bas).trim();
          if (once) gov.push(once);
          sikAsamasi = true;
          sikSatiri(satir.slice(bas), true);
        } else gov.push(satir);
      } else {
        for (var k = beklenen + 1; k < HARFLER.length; k++) if (SIK_BASTA[HARFLER[k]].test(satir)) siraDisi = true;
        var nm = SORU_BASI.exec(satir);
        if (nm && +nm[1] >= 1 && +nm[1] <= S.SORU_NO_UST) numaraliEk = true;
        sikSatiri(satir, false);
      }
    });
    Object.keys(sik).forEach(function (h) { sik[h] = sik[h].replace(/\s+/g, ' ').trim(); });
    return { govde: gov.join(' ').replace(/\s+/g, ' ').trim(), sik: sik, siraDisi: siraDisi, numaraliEk: numaraliEk };
  }

  function ayristir(sayfalar, secenek) {
    secenek = nesneMi(secenek) ? secenek : {};
    var sinav = typeof secenek.sinav === 'string' && secenek.sinav ? secenek.sinav : 'S1';
    var satirlar = [], anahtar = {}, anahtarSayisi = 0;
    dizi(sayfalar).forEach(function (p) {
      if (!p || typeof p !== 'object') return;
      var guven = sayiMi(p.guven) ? p.guven : 1;
      var metin = typeof p.metin === 'string' ? p.metin : '';
      var sayfaSatirlari = [];
      metin.split(/\r?\n/).forEach(function (t) {
        t = t.replace(/\s+/g, ' ').trim();
        if (t) sayfaSatirlari.push({ s: t, sayfa: p.no, guven: guven });
      });
      /* Cevap anahtarı sayfası ("1. C", "2. E", ...): en az 10 satır; son sorunun şıkkına karışmasın diye soru akışından çıkarılır. */
      var anahtarSatirlari = sayfaSatirlari.filter(function (l) { return ANAHTAR_SATIR.test(l.s); });
      if (anahtarSatirlari.length >= 10) {
        anahtarSatirlari.forEach(function (l) {
          var m = ANAHTAR_SATIR.exec(l.s), no = parseInt(m[1], 10);
          if (no >= 1 && no <= S.SORU_NO_UST && !anahtar[no]) { anahtar[no] = m[2].toUpperCase(); anahtarSayisi++; }
        });
        /* Kesici sayfanın BAŞINA konur: anahtar başlığı ("CEVAP ANAHTARI" gibi) önceki sorunun şıkkına yapışmasın. */
        sayfaSatirlari = [{ s: '', kes: true, sayfa: p.no, guven: guven }].concat(sayfaSatirlari.filter(function (l) { return !ANAHTAR_SATIR.test(l.s); }));
      }
      sayfaSatirlari.forEach(function (l) { satirlar.push(l); });
    });

    /* Sayfa üst/alt bilgisi: çoğu sayfada aynen tekrarlanan kısa satır ("2021-YDS/1/ENGLISH", "Go on to the next page.") ve sayfa numarası.
       Ayıklanmazsa sayfanın son sorusunun son şıkkına yapışır. Soru/şık/grup başlığı kalıbındaki satır hiçbir zaman gürültü sayılmaz. */
    (function gurultuAyikla() {
      var sayfaKumesi = {}, tekrar = {}, adaylar = {}, farklar = {};
      var sayfaSira = {}, sayfaToplam = {};
      satirlar.forEach(function (l) { if (!l.kes) { sayfaKumesi[l.sayfa] = true; sayfaToplam[l.sayfa] = (sayfaToplam[l.sayfa] || 0) + 1; l.sira = sayfaSira[l.sayfa] = (sayfaSira[l.sayfa] || 0) + 1; } });
      /* Üst/alt bilgi yalnız sayfanın ilk/son 2 satırındadır; gövdede tekrarlanan satır ("Which of the following is NOT true?") gürültü değildir. */
      var kenarMi = function (l) { return l.sira <= 2 || l.sira > sayfaToplam[l.sayfa] - 2; };
      var sayfaAdedi = Object.keys(sayfaKumesi).length;
      if (sayfaAdedi < 6) return;
      var anahtarYap = function (s) { return s.toLowerCase().replace(/^\d{1,3}\s+(?=\D)/, '').replace(/\s+\d{1,3}$/, ''); };
      var korunur = function (s) { return SORU_BASI.test(s) || GRUP_BASLIK.test(s) || HARFLER.some(function (h) { return SIK_BASTA[h].test(s); }); };
      satirlar.forEach(function (l) {
        if (l.kes) return;
        var k = anahtarYap(l.s); if (kenarMi(l)) (tekrar[k] = tekrar[k] || {})[l.sayfa] = true;
        if (/^\d{1,3}$/.test(l.s)) { (adaylar[l.sayfa] = adaylar[l.sayfa] || []).push(parseInt(l.s, 10)); }
      });
      var esik = Math.max(4, Math.ceil(sayfaAdedi * 0.3));
      Object.keys(adaylar).forEach(function (sf) { adaylar[sf].forEach(function (v) { var f = v - parseInt(sf, 10); farklar[f] = (farklar[f] || 0) + 1; }); });
      var enIyi = null, enCok = 0;
      Object.keys(farklar).forEach(function (f) { if (farklar[f] > enCok) { enCok = farklar[f]; enIyi = parseInt(f, 10); } });
      var numaraVar = enCok >= esik;   // sayfa numarası dizisi (değer − sayfa sırası sabit) bulunduysa o satırlar atılır
      satirlar = satirlar.filter(function (l) {
        if (l.kes) return true;
        if (numaraVar && /^\d{1,3}$/.test(l.s) && parseInt(l.s, 10) - l.sayfa === enIyi) return false;
        if (kenarMi(l) && l.s.length <= 80 && !korunur(l.s) && Object.keys(tekrar[anahtarYap(l.s)] || {}).length >= esik) return false;
        return true;
      });
    })();
    /* Sınav sonu işaretleri: soruyu keser, kendisi şıka karışmaz. */
    satirlar = satirlar.map(function (l) { return SINAV_SONU.test(l.s) ? { s: '', kes: true, sayfa: l.sayfa, guven: l.guven } : l; });

    function soruBasiMi(i) {
      var m = SORU_BASI.exec(satirlar[i].s);
      if (!m) return null;
      var no = parseInt(m[1], 10);
      if (no < 1 || no > S.SORU_NO_UST) return null;
      for (var j = i + 1; j <= i + SORU_PENCERE && j < satirlar.length; j++) {
        var t = satirlar[j];
        if (t.kes || GRUP_BASLIK.test(t.s)) return null;
        if (SIK_RE.A.test(t.s)) return { no: no, kalan: m[2] || '' };
        var nm = SORU_BASI.exec(t.s);   // sıradaki sorunun numarası şıksız göründüyse bu numara soru başı değildir
        if (nm && parseInt(nm[1], 10) === no + 1) return null;
      }
      return null;
    }

    var bloklar = [], paragraflar = [], ham = [], cur = null, par = null, parTopla = false;
    var sonHam = -2, oncekiSayfa = {}, sayfaIcSoru = false, sonSayfa = null, sayiNo = {}, parId = {};

    for (var i = 0; i < satirlar.length; i++) {
      var L = satirlar[i];
      if (i === 0 || L.sayfa !== sonSayfa) { sayfaIcSoru = false; sonSayfa = L.sayfa; }
      if (L.kes) { cur = null; parTopla = false; continue; }
      var bas = baslikBul(L.s);
      var grup = bas ? null : GRUP_BASLIK.exec(L.s);
      if (grup && parseInt(grup[1], 10) >= 1 && parseInt(grup[2], 10) > parseInt(grup[1], 10) && parseInt(grup[2], 10) <= S.SORU_NO_UST) {
        /* "17-21: For these questions, ..." başlığı bir soru grubunu açar; önceki sorunun son şıkkına yapışmaz. Başlık iki-üç satıra yayılabilir.
           Ortak parça içeren gruplarda ("according to the passage", "spaces in the passage") parça metni sonraki satırlardan toplanır. */
        var ga = parseInt(grup[1], 10), gb = parseInt(grup[2], 10), gmetin = grup[3] || '', gj = i + 1;
        while (gj < satirlar.length && gj <= i + 3 && !/[.?!]\s*$/.test(gmetin) && !satirlar[gj].kes && !soruBasiMi(gj)) { gmetin += ' ' + satirlar[gj].s; gj++; }
        cur = null; par = null; parTopla = false;
        if (ORTAK_PARCA.test(gmetin)) {
          var gid = sinav + ':p' + ga + '-' + gb;
          if (parId[gid]) { var gek = parId[gid]; parId[gid]++; gid += String.fromCharCode(96 + gek); } else parId[gid] = 2;
          par = { a: ga, b: gb, metinler: [], obj: { id: gid, sinav: sinav, aralik: [ga, gb], baslik: ga + '-' + gb + ': ' + gmetin.trim(), metin: '', sayfa: L.sayfa } };
          paragraflar.push(par); parTopla = true;
        }
        i = gj - 1;
        continue;
      }
      if (bas) {
        cur = null;
        var pid = sinav + ':p' + bas.a + '-' + bas.b;
        if (parId[pid]) { var ek = parId[pid]; parId[pid]++; pid += String.fromCharCode(96 + ek); } else parId[pid] = 2;
        par = { a: bas.a, b: bas.b, metinler: [], obj: { id: pid, sinav: sinav, aralik: [bas.a, bas.b], baslik: L.s, metin: '', sayfa: L.sayfa } };
        paragraflar.push(par); parTopla = true;
        continue;
      }
      var sb = soruBasiMi(i);
      if (sb) {
        if (par && (sb.no < par.a || sb.no > par.b)) par = null;
        parTopla = false;
        var onceki = bloklar.length ? bloklar[bloklar.length - 1].no : 0;
        cur = { no: sb.no, satirlar: sb.kalan ? [sb.kalan] : [], sayfa: L.sayfa, guven: L.guven, paragraf: par ? par.obj.id : null, sicrama: !!bloklar.length && sb.no - onceki > 1 && sayfaIcSoru };
        bloklar.push(cur); sayfaIcSoru = true;
        continue;
      }
      if (parTopla && par) par.metinler.push(L.s);
      else if (cur) { cur.satirlar.push(L.s); sayfaIcSoru = true; }
      else {
        if (sonHam === i - 1 && ham.length && ham[ham.length - 1].sayfa === L.sayfa) ham[ham.length - 1].metin += '\n' + L.s;
        else ham.push({ sayfa: L.sayfa, metin: L.s });
        sonHam = i;
      }
    }
    paragraflar.forEach(function (p) { p.obj.metin = p.metinler.join(' '); });

    var sorular = [], bulunanNo = [], ciftNo = [], sikEksik = [], kisa = [], dusuk = [], sicrama = [], ayristirilamayan = 0;
    bloklar.forEach(function (b) {
      var c = blokCoz(b.satirlar), k = sayiNo[b.no] || 0, uyarilar = [];
      sayiNo[b.no] = k + 1;
      var id = sinav + ':' + b.no + (k === 0 ? '' : (k < 26 ? String.fromCharCode(97 + k) : '_' + k));
      var sikSayisi = Object.keys(c.sik).length;
      if (sikSayisi !== HARFLER.length) { uyarilar.push('sik-sayisi'); sikEksik.push(b.no); }
      /* Boşluk doldurma paragrafında soru gövdesi yoktur (numara tek başına, bağlam paragrafta): paragrafa bağlı boş gövde kusur değildir. */
      if (c.govde.length < S.KISA_MIN && !(c.govde === '' && b.paragraf)) { uyarilar.push('kisa'); kisa.push(b.no); }
      if (b.guven < S.GUVEN_ESIK) { uyarilar.push('guven-dusuk'); dusuk.push(b.no); }
      if (b.sicrama) { uyarilar.push('numara-sicramasi'); sicrama.push(b.no); }
      if (k > 0) uyarilar.push('kopya-numara');
      if (sikSayisi === 0 || c.siraDisi || c.numaraliEk) { uyarilar.push('ayristirilamadi'); ayristirilamayan++; }
      bulunanNo.push(b.no); if (k > 0) ciftNo.push(b.no);
      sorular.push({ id: id, sinav: sinav, no: b.no, metin: c.govde, sik: c.sik, sikSayisi: sikSayisi, paragraf: b.paragraf, sayfa: b.sayfa, guven: b.guven, uyarilar: uyarilar, durum: 'taslak', cevap: null, konu: '' });
    });

    var farkli = sirala(tekil(bulunanNo));
    var beklenen = sayiMi(secenek.beklenen) && secenek.beklenen > 0 ? Math.floor(secenek.beklenen) : (farkli.length ? farkli[farkli.length - 1] : 0);
    var bulundu = {}; farkli.forEach(function (n) { bulundu[n] = true; });
    var eksik = []; for (var n = 1; n <= beklenen; n++) if (!bulundu[n]) eksik.push(n);
    var rapor = {
      bulunan: farkli.length, blok: bloklar.length, beklenen: beklenen, eksik: eksik,
      cift: sirala(tekil(ciftNo)), sikEksik: sirala(tekil(sikEksik)), kisa: sirala(tekil(kisa)), dusukGuven: sirala(tekil(dusuk)),
      sicrama: sirala(tekil(sicrama)), ayristirilamayan: ayristirilamayan, ozet: ''
    };
    var ozet = rapor.bulunan + '/' + beklenen + ' soru bulundu';
    if (rapor.eksik.length) ozet += ', eksik: ' + rapor.eksik.join(', ');
    if (rapor.cift.length) ozet += ', çift numara: ' + rapor.cift.join(', ');
    if (rapor.sikEksik.length) ozet += ', şık sayısı 5 olmayan: ' + rapor.sikEksik.join(', ');
    if (rapor.kisa.length) ozet += ', çok kısa: ' + rapor.kisa.join(', ');
    if (rapor.dusukGuven.length) ozet += ', düşük güven: ' + rapor.dusukGuven.join(', ');
    rapor.ozet = ozet;
    return { sorular: sorular, paragraflar: paragraflar.map(function (p) { return p.obj; }), ham: ham, rapor: rapor, anahtar: anahtar, anahtarSayisi: anahtarSayisi };
  }

  function supheliMi(soru) { return !!soru && Array.isArray(soru.uyarilar) && soru.uyarilar.length > 0 && soru.durum !== 'onayli'; }
  function supheliler(sorular) {
    return dizi(sorular).filter(supheliMi).sort(function (a, b) { return ((a.no || 0) - (b.no || 0)) || (String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0); });
  }

  /* ---------- Cevap ayrıştırıcı ---------- */
  function harfDegeri(v) { // 'A'..'E' -> harf; boş işareti -> null; geçersiz -> undefined
    if (v === '_' || v === '-') return null;
    if (/^[A-Ea-e]$/.test(v)) return v.toUpperCase();
    if (/^[Xx]$/.test(v)) return null;
    return undefined;
  }
  function cevapAyristir(metin, secenek) {
    secenek = nesneMi(secenek) ? secenek : {};
    var m = typeof metin === 'string' ? metin : '';
    var cevaplar = [], uyarilar = [], index = {}, bozukSayac = 0;
    function bozuk(parca) { if (bozukSayac++ < 20) uyarilar.push({ tur: 'bozuk', metin: 'Okunamadı: "' + String(parca).slice(0, 30) + '"' }); }
    function koy(no, harf) {
      if (index[no] !== undefined) { cevaplar[index[no]].harf = harf; uyarilar.push({ tur: 'tekrar', metin: no + '. soru birden çok kez yazılmış; sonuncusu geçerli' }); }
      else { index[no] = cevaplar.length; cevaplar.push({ no: no, harf: harf }); }
    }
    var bicim;
    if (/\d/.test(m)) {
      bicim = 'numarali';
      var re = /(\d+)\s*[-.):]?\s*([A-Za-z]+|[_-])?/g, son = 0, e;
      var ayirici = function (t) { if (t.replace(/[\s,;.:()\-]/g, '') !== '') bozuk(t.trim()); };
      while ((e = re.exec(m))) {
        if (e[0] === '') { re.lastIndex++; continue; }
        ayirici(m.slice(son, e.index));
        son = e.index + e[0].length;
        var no = parseInt(e[1], 10), harf = e[2] === undefined ? undefined : harfDegeri(e[2]);
        if (!(no >= 1 && no <= 1000) || harf === undefined) bozuk(e[0]);
        else koy(no, harf);
      }
      ayirici(m.slice(son));
    } else {
      bicim = 'duz';
      var sira = 0;
      for (var i = 0; i < m.length; i++) {
        var ch = m.charAt(i);
        if (/[\s,;]/.test(ch)) continue;
        sira++;
        var h = harfDegeri(ch);
        if (h === undefined) bozuk(ch); else koy(sira, h);
      }
    }
    if (bozukSayac > 20) uyarilar.push({ tur: 'bozuk', metin: 'Toplam ' + bozukSayac + ' okunamayan parça var' });
    if (sayiMi(secenek.sayi) && secenek.sayi > 0 && cevaplar.length !== secenek.sayi) {
      uyarilar.push({ tur: 'sayi-uyusmuyor', metin: cevaplar.length + ' cevap bulundu, ' + secenek.sayi + ' bekleniyordu; yine de uygulanır' });
    }
    return { cevaplar: cevaplar, uyarilar: uyarilar, bicim: bicim };
  }

  /* ---------- Puan ---------- */
  function puanla(girdi) {
    girdi = nesneMi(girdi) ? girdi : {};
    var sorular = dizi(girdi.sorular), cevap = nesneMi(girdi.cevap) ? girdi.cevap : {}, anahtar = nesneMi(girdi.anahtar) ? girdi.anahtar : {};
    var dogru = 0, yanlis = 0, bos = 0, anahtarsiz = 0;
    sorular.forEach(function (id) {
      var c = cevap[id], a = anahtar[id];
      if (c === null || c === undefined || c === '') bos++;
      else if (a === null || a === undefined || a === '') anahtarsiz++;
      else if (String(c).toUpperCase() === String(a).toUpperCase()) dogru++;
      else yanlis++;
    });
    var yds = girdi.tur === 'yds';
    return {
      dogru: dogru, yanlis: yanlis, bos: bos, anahtarsiz: anahtarsiz, soru: sorular.length,
      puan: yds ? (sorular.length - anahtarsiz > 0 ? Logic.ydsPuan(dogru, Logic.testDenemeSorusu({ anahtarsiz: anahtarsiz }, sorular.length)) : null) : null, net: yds ? null : Logic.alesNet(dogru, yanlis)
    };
  }

  /* ---------- Çözüm durumu, çekiliş, tekli kuyruk ---------- */
  function cozumDurumu(denemeler) {
    var harita = {};
    dizi(denemeler).forEach(function (d) {
      dizi(d && d.cevaplar).forEach(function (c) {
        if (!c || typeof c.secim !== 'string' || c.secim === '' || typeof c.soru !== 'string') return;
        var t = sayiMi(c.t) ? c.t : 0, k = harita[c.soru];
        if (!k) k = harita[c.soru] = { n: 0, son: 'cevapsiz', t: -Infinity };
        k.n++;
        if (t >= k.t) { k.t = t; k.son = c.dogru === true ? 'dogru' : c.dogru === false ? 'yanlis' : 'cevapsiz'; }
      });
    });
    return harita;
  }
  function siraAnahtari(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  function cekilis(sorular, secenek) {
    secenek = nesneMi(secenek) ? secenek : {};
    var cozum = nesneMi(secenek.cozum) ? secenek.cozum : {};
    var tohum = sayiMi(secenek.tohum) ? secenek.tohum : 1;
    var dolu = function (x) { return x !== undefined && x !== null && x !== ''; };
    var havuz = dizi(sorular).filter(function (s) {
      if (!s || typeof s !== 'object' || typeof s.id !== 'string') return false;
      if (dolu(secenek.sinav) && s.sinav !== secenek.sinav) return false;
      if (dolu(secenek.konu) && s.konu !== secenek.konu) return false;
      if (secenek.cozulmemis === true && cozum[s.id]) return false;
      if (secenek.yanlis === true && !(cozum[s.id] && cozum[s.id].son === 'yanlis')) return false;
      if (secenek.taslaksiz === true && s.durum !== 'onayli') return false;
      return true;
    });
    var gruplar = {}, birimler = [];
    havuz.forEach(function (s) {
      if (s.paragraf) {
        var g = gruplar[s.paragraf];
        if (!g) { g = gruplar[s.paragraf] = { anahtar: s.paragraf, uyeler: [] }; birimler.push(g); }
        g.uyeler.push(s);
      } else birimler.push({ anahtar: s.id, uyeler: [s] });
    });
    birimler.forEach(function (b) {
      b.uyeler.sort(function (x, y) { return ((x.no || 0) - (y.no || 0)) || siraAnahtari(x.id, y.id); });
    });
    birimler.sort(function (x, y) { return siraAnahtari(x.anahtar, y.anahtar); });
    var rnd = rastgele(tohum);
    for (var i = birimler.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1)), t = birimler[i]; birimler[i] = birimler[j]; birimler[j] = t;
    }
    var sinir = sayiMi(secenek.sayi) && secenek.sayi > 0 ? Math.floor(secenek.sayi) : 0, sira = [];
    birimler.forEach(function (b) {
      if (sinir && sira.length && sira.length + b.uyeler.length > sinir) return;
      b.uyeler.forEach(function (s) { sira.push(s.id); });
    });
    return { sira: sira, tohum: tohum, toplam: havuz.length };
  }
  function tekliKur(sorular, secenek) {
    var o = Object.assign({ cozulmemis: true }, nesneMi(secenek) ? secenek : {});
    delete o.sayi;
    var r = cekilis(sorular, o);
    return { tohum: r.tohum, sira: r.sira, konum: 0 };
  }
  function kuyrukHazir(k) { return nesneMi(k) && Array.isArray(k.sira) ? k : { tohum: 0, sira: [], konum: 0 }; }
  function tekliSimdiki(k) { k = kuyrukHazir(k); var id = k.sira[k.konum || 0]; return id === undefined ? null : id; }
  function tekliIlerle(k) {
    k = kuyrukHazir(k);
    return Object.assign({}, k, { sira: k.sira.slice(), konum: Math.min((k.konum || 0) + 1, k.sira.length) });
  }
  function tekliSonra(k) {
    k = kuyrukHazir(k);
    var konum = k.konum || 0, sira = k.sira.slice();
    if (konum < sira.length) sira.push(sira.splice(konum, 1)[0]);
    return Object.assign({}, k, { sira: sira, konum: konum });
  }
  function tekliAyrildim(k) { return kuyrukHazir(k); }

  /* ---------- Ana duruma düşen kayıtlar ---------- */
  function konuAnahtar(konu) {
    var s = String(konu === undefined || konu === null ? '' : konu).toLocaleLowerCase('tr').replace(/[^a-z0-9çğıöşüâîû]+/g, '-').slice(0, 24);
    return s === '' || s === '-' ? 'x' : s;
  }
  function kayitUret(durum, bilgi, simdi) {
    durum = nesneMi(durum) ? durum : {}; bilgi = nesneMi(bilgi) ? bilgi : {};
    var yeni = Object.assign({}, durum), liste = dizi(durum.soruKayit).slice();
    yeni.guncel = Math.max(sayiMi(simdi) ? simdi : 0, (sayiMi(durum.guncel) ? durum.guncel : 0) + 1);
    var soru = sayiMi(bilgi.soru) ? bilgi.soru : 0, sn = sayiMi(bilgi.sn) ? bilgi.sn : 0;
    var id, kayit, i;
    if (bilgi.tur === 'test') {
      id = 'sb-' + bilgi.testId;
      kayit = { id: id, tarih: bilgi.tarih, sinav: bilgi.alan, konu: bilgi.konu || '', soru: soru, guncel: yeni.guncel, kaynak: 'sb' };
      if (sn > 0) kayit.sn = sn;
    } else {
      id = 'sb-' + bilgi.tarih + '-' + bilgi.alan + '-' + konuAnahtar(bilgi.konu) + '-' + bilgi.cihaz;
      kayit = { id: id, tarih: bilgi.tarih, sinav: bilgi.alan, konu: bilgi.konu || '', soru: soru, sn: sn, guncel: yeni.guncel, kaynak: 'sb' };
    }
    for (i = 0; i < liste.length; i++) if (liste[i] && liste[i].id === id) break;
    if (i < liste.length) {
      if (bilgi.tur !== 'test') { kayit.soru = (liste[i].soru || 0) + soru; kayit.sn = (liste[i].sn || 0) + sn; }
      else if (liste[i].tarih) kayit.tarih = liste[i].tarih;   // cevaplar sonradan düzeltilince çalışma günü kaymaz
      liste[i] = kayit;
    } else liste.push(kayit);
    yeni.soruKayit = liste;
    return yeni;
  }
  function hataKaydi(soru, sinavAd, tarih, alan) {
    soru = soru || {};
    return {
      id: 'sbh-' + soru.id, tarih: tarih, sinav: alan === 'ales' ? 'ales' : 'yds', konu: soru.konu || 'Soru bankası',
      neden: 'Bilgi eksiği', not: sinavAd + ' #' + soru.no, cozuldu: false
    };
  }
  /* cihaz verilirse kimlik T-<cihaz>-NNNN: iki cihaz aynı kimliği üretemez (sb-<testId> deneme kimliği senkronda çakışıp bir denemeyi yutmasın, B2).
     Cihaz verilmezse eski T-NNNN biçimi; eski kayıtlı T-NNNN testler olduğu gibi çalışır. */
  function testKimligi(tohum, varOlanlar, cihaz) {
    var var_ = {}; dizi(varOlanlar).forEach(function (x) { var_[x] = true; });
    var on = 'T-' + (cihaz ? String(cihaz).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) + '-' : '');
    if (on === 'T--') on = 'T-';
    var n = Math.floor(rastgele(tohum)() * 9000) + 1000;
    for (var k = 0; k < 9000; k++) {
      var id = on + n;
      if (!var_[id]) return id;
      n = n >= 9999 ? 1000 : n + 1;
    }
    for (n = 10000; ; n++) if (!var_[on + n]) return on + n;
  }

  /* ---------- Paket ---------- */
  var PAKET_DIZILER = ['sinavlar', 'sorular', 'paragraflar', 'denemeler', 'testler'];
  var DEPO_DIZILER = PAKET_DIZILER.concat(['sayfalar']);
  function paketDogrula(nesne) {
    if (!nesneMi(nesne)) return { ok: false, hata: 'Paket bir nesne değil' };
    if (nesne.tur !== S.PAKET_TUR) return { ok: false, hata: 'Bu bir soru paketi değil (tur uyuşmuyor)' };
    if (nesne.surum !== S.PAKET_SURUM) return { ok: false, hata: 'Desteklenmeyen paket sürümü: ' + nesne.surum };
    for (var i = 0; i < PAKET_DIZILER.length; i++) if (!Array.isArray(nesne[PAKET_DIZILER[i]])) return { ok: false, hata: 'Paketteki "' + PAKET_DIZILER[i] + '" alanı bir liste değil' };
    if (nesne.sayfalar !== undefined && !Array.isArray(nesne.sayfalar)) return { ok: false, hata: 'Paketteki "sayfalar" alanı bir liste değil' };
    return { ok: true };
  }
  function paketUret(veri, secenek) {
    veri = nesneMi(veri) ? veri : {}; secenek = nesneMi(secenek) ? secenek : {};
    var p = { tur: S.PAKET_TUR, surum: S.PAKET_SURUM, tarih: secenek.tarih || new Date().toISOString() };
    PAKET_DIZILER.forEach(function (a) { p[a] = dizi(veri[a]).map(kopyala); });
    if (secenek.resim) p.sayfalar = dizi(veri.sayfalar).map(kopyala);
    return p;
  }
  /* Paylaşım paketi: yalnız soru içeriği. Denemeler ve testler HİÇ girmez; taslak sorular girmez; her soru ve sınav kaydı izin listesiyle kopyalanır
     (kişisel not, yıldız, özel alan sızmasın). secim = { sinavlar:[id]|undefined, konular:[ad]|undefined, resim:bool }: undefined = süzgeç yok. */
  var PAYLASIM_SORU = ['id', 'sinav', 'no', 'metin', 'sik', 'sikSayisi', 'paragraf', 'sayfa', 'guven', 'uyarilar', 'durum', 'cevap', 'konu', 'guncel'];
  var PAYLASIM_SINAV = ['id', 'ad', 'tur', 'beklenen', 'dil', 'guncel'];
  function izinliKopya(x, anahtarlar) {
    var o = {};
    anahtarlar.forEach(function (k) { if (Object.prototype.hasOwnProperty.call(x, k) && x[k] !== undefined) o[k] = kopyala(x[k]); });
    return o;
  }
  function paylasimPaketiUret(veri, secim) {
    veri = nesneMi(veri) ? veri : {}; secim = nesneMi(secim) ? secim : {};
    var sinavSec = Array.isArray(secim.sinavlar) ? secim.sinavlar : null, konuSec = Array.isArray(secim.konular) ? secim.konular : null;
    var sorular = dizi(veri.sorular).filter(function (q) {
      return nesneMi(q) && typeof q.id === 'string' && q.durum !== 'taslak' &&
        (!sinavSec || sinavSec.indexOf(q.sinav) >= 0) && (!konuSec || konuSec.indexOf(q.konu) >= 0);
    });
    var sorulu = {}, parId = {};
    sorular.forEach(function (q) { sorulu[q.sinav] = true; if (typeof q.paragraf === 'string') parId[q.paragraf] = true; });
    var sinavlar = dizi(veri.sinavlar).filter(function (s) {
      return nesneMi(s) && typeof s.id === 'string' && (!sinavSec || sinavSec.indexOf(s.id) >= 0) && (!konuSec || sorulu[s.id]);
    });
    var sinavVar = {}; sinavlar.forEach(function (s) { sinavVar[s.id] = true; });
    var p = paketUret({}, {});
    p.sinavlar = sinavlar.map(function (s) { return izinliKopya(s, PAYLASIM_SINAV); });
    p.sorular = sorular.map(function (q) { return izinliKopya(q, PAYLASIM_SORU); });
    p.paragraflar = dizi(veri.paragraflar).filter(function (g) { return nesneMi(g) && parId[g.id] === true; }).map(kopyala);
    p.denemeler = []; p.testler = [];
    if (secim.resim === true) p.sayfalar = dizi(veri.sayfalar).filter(function (g) { return nesneMi(g) && sinavVar[g.sinav] === true; }).map(kopyala);
    return p;
  }
  function kayitEsit(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function zaman(x) { return x && sayiMi(x.guncel) ? x.guncel : 0; }
  function denemeBirlestir(mevcut, gelen) {
    var anahtar = {}, cevaplar = dizi(mevcut.cevaplar).slice(), eklenen = 0;
    cevaplar.forEach(function (c) { anahtar[(c && c.soru) + '|' + (c && c.t)] = true; });
    dizi(gelen.cevaplar).forEach(function (c) {
      var k = (c && c.soru) + '|' + (c && c.t);
      if (!anahtar[k]) { anahtar[k] = true; cevaplar.push(c); eklenen++; }
    });
    if (!eklenen && zaman(gelen) <= zaman(mevcut)) return mevcut;
    return Object.assign({}, mevcut, { cevaplar: cevaplar, guncel: Math.max(zaman(mevcut), zaman(gelen)) });
  }
  function paketBirlestir(mevcut, paket) {
    mevcut = nesneMi(mevcut) ? mevcut : {}; paket = nesneMi(paket) ? paket : {};
    var yeni = {}, rapor = { eklendi: 0, atlandi: 0, korunan: 0, uyarilar: [] };
    DEPO_DIZILER.forEach(function (ad) {
      var liste = dizi(mevcut[ad]).slice(), indeks = {};
      liste.forEach(function (x, i) { if (x && typeof x.id === 'string') indeks[x.id] = i; });
      dizi(paket[ad]).forEach(function (gelen) {
        if (!nesneMi(gelen) || typeof gelen.id !== 'string') { rapor.atlandi++; rapor.uyarilar.push(ad + ': kimliksiz kayıt atlandı'); return; }
        var i = indeks[gelen.id];
        if (i === undefined) { indeks[gelen.id] = liste.length; liste.push(gelen); rapor.eklendi++; return; }
        var var_ = liste[i];
        if (kayitEsit(var_, gelen)) { rapor.atlandi++; return; }
        var secilen = var_;
        if (ad === 'sorular') {
          if (var_.durum === 'onayli' && gelen.durum !== 'onayli') secilen = var_;
          else if (gelen.durum === 'onayli' && var_.durum !== 'onayli') secilen = gelen;
          else secilen = zaman(gelen) > zaman(var_) ? gelen : var_;
        } else if (ad === 'denemeler') secilen = denemeBirlestir(var_, gelen);
        else if (ad === 'sayfalar') secilen = (!var_.resim && gelen.resim) ? gelen : var_;
        else secilen = zaman(gelen) > zaman(var_) ? gelen : var_;
        if (secilen !== var_) { liste[i] = secilen; rapor.eklendi++; } else rapor.korunan++;
        if (ad !== 'denemeler' && ad !== 'sayfalar') rapor.uyarilar.push(ad + ' ' + gelen.id + ': aynı kimlikli farklı içerik, ' + (secilen === var_ ? 'mevcut korundu' : 'paketteki alındı'));
      });
      yeni[ad] = liste;
    });
    return { yeni: yeni, rapor: rapor };
  }

  var api = {
    rastgele: rastgele, sayfaMetni: sayfaMetni, sayfaYontemi: sayfaYontemi, ayristir: ayristir, supheliMi: supheliMi, supheliler: supheliler,
    cevapAyristir: cevapAyristir, puanla: puanla, cozumDurumu: cozumDurumu, cekilis: cekilis,
    tekliKur: tekliKur, tekliSimdiki: tekliSimdiki, tekliIlerle: tekliIlerle, tekliSonra: tekliSonra, tekliAyrildim: tekliAyrildim,
    konuAnahtar: konuAnahtar, kayitUret: kayitUret, hataKaydi: hataKaydi, testKimligi: testKimligi,
    PAKET_ADLARI: PAKET_DIZILER, paketDogrula: paketDogrula, paketUret: paketUret, paylasimPaketiUret: paylasimPaketiUret, paketBirlestir: paketBirlestir
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Soru = api;
})(typeof window !== 'undefined' ? window : this);
