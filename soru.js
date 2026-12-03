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
      var kesen = sol.filter(function (o) { return o.x + o.w > sagBas; }).length;
      ikiSutun = kesen <= liste.length * 0.1;
    }
    var satirlar = ikiSutun ? satirlaraKur(sol).concat(satirlaraKur(sag)) : satirlaraKur(liste);
    return { metin: satirlar.join('\n'), sutun: ikiSutun ? 2 : 1 };
  }
  function sayfaYontemi(metin) {
    var m = typeof metin === 'string' ? metin : '';
    if (m.replace(/\s/g, '').length < S.METIN_KATMANI_MIN) return 'ocr';
    var n = 0;
    m.split(/\r?\n/).forEach(function (s) { if (/^\s*\d{1,3}\s*[.)]\s/.test(s)) n++; });
    return n >= 2 ? 'metin' : 'ocr';
  }

  /* ---------- Soru ayrıştırıcı ---------- */
  var SIK_RE = {};
  HARFLER.forEach(function (h) { SIK_RE[h] = new RegExp('(^|\\s)(\\(' + h + '\\)|' + h + '\\)|' + h + '\\.)(?=\\s|$)'); });
  var SIK_BASTA = {};
  HARFLER.forEach(function (h) { SIK_BASTA[h] = new RegExp('^\\s*(\\(' + h + '\\)|' + h + '\\)|' + h + '\\.)(?=\\s|$)'); });
  var SORU_BASI = /^\s*(\d{1,3})\s*[.)]\s+(\S.*)$/;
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
    var satirlar = [];
    dizi(sayfalar).forEach(function (p) {
      if (!p || typeof p !== 'object') return;
      var guven = sayiMi(p.guven) ? p.guven : 1;
      var metin = typeof p.metin === 'string' ? p.metin : '';
      metin.split(/\r?\n/).forEach(function (t) {
        t = t.replace(/\s+/g, ' ').trim();
        if (t) satirlar.push({ s: t, sayfa: p.no, guven: guven });
      });
    });

    function soruBasiMi(i) {
      var m = SORU_BASI.exec(satirlar[i].s);
      if (!m) return null;
      var no = parseInt(m[1], 10);
      if (no < 1 || no > S.SORU_NO_UST) return null;
      for (var j = i + 1; j <= i + 14 && j < satirlar.length; j++) if (SIK_RE.A.test(satirlar[j].s)) return { no: no, kalan: m[2] };
      return null;
    }

    var bloklar = [], paragraflar = [], ham = [], cur = null, par = null, parTopla = false;
    var sonHam = -2, oncekiSayfa = {}, sayfaIcSoru = false, sonSayfa = null, sayiNo = {}, parId = {};

    for (var i = 0; i < satirlar.length; i++) {
      var L = satirlar[i];
      if (i === 0 || L.sayfa !== sonSayfa) { sayfaIcSoru = false; sonSayfa = L.sayfa; }
      var bas = baslikBul(L.s);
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
        cur = { no: sb.no, satirlar: [sb.kalan], sayfa: L.sayfa, guven: L.guven, paragraf: par ? par.obj.id : null, sicrama: !!bloklar.length && sb.no - onceki > 1 && sayfaIcSoru };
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
      if (c.govde.length < S.KISA_MIN) { uyarilar.push('kisa'); kisa.push(b.no); }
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
    return { sorular: sorular, paragraflar: paragraflar.map(function (p) { return p.obj; }), ham: ham, rapor: rapor };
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
      puan: yds ? Logic.ydsPuan(dogru, sorular.length) : null, net: yds ? null : Logic.alesNet(dogru, yanlis)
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
    var s = String(konu === undefined || konu === null ? '' : konu).replace(/İ/g, 'i').toLowerCase().replace(/[^a-z0-9çğıöşüâîû]+/g, '-').slice(0, 24);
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
  function testKimligi(tohum, varOlanlar) {
    var var_ = {}; dizi(varOlanlar).forEach(function (x) { var_[x] = true; });
    var n = Math.floor(rastgele(tohum)() * 9000) + 1000;
    for (var k = 0; k < 9000; k++) {
      var id = 'T-' + n;
      if (!var_[id]) return id;
      n = n >= 9999 ? 1000 : n + 1;
    }
    for (n = 10000; ; n++) if (!var_['T-' + n]) return 'T-' + n;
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
    PAKET_ADLARI: PAKET_DIZILER, paketDogrula: paketDogrula, paketUret: paketUret, paketBirlestir: paketBirlestir
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Soru = api;
})(typeof window !== 'undefined' ? window : this);
