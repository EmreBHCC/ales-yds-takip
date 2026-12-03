/* SENTETIK: Soru bankasi kapilari (Q1-Q10) icin ORTAK sentetik uretec. Gercek ALES/YDS icerigi YOKTUR ve olamaz.
   Hicbir sabit soru metni gomulu degil: her soru, sik, paragraf ve cevap anahtari donguyle URETILIR (80 soru uretir, saklamaz).
   Q8 kapisi bu dosyayi da tarar (>= 10 soru blogu gomulu olamaz; bu dosyada 0 vardir).
   Saf, DOM'suz, bagimlilik yok (yalniz havuz-fixture.js durum iskeleti icin). CommonJS. node test/soru-fixture.js = ic tutarlilik denetimi. */
'use strict';
const assert = require('node:assert/strict');
const hf = require('./havuz-fixture.js');

const HARFLER = ['A', 'B', 'C', 'D', 'E'];
const norm = (s) => String(s).replace(/\s+/g, ' ').trim();
const govde = (no) => 'Sentetik soru ' + no + ': sentetik govde cumlesi ' + no + ' icin programla uretildi.';
const sikMetni = (no, harf) => 'sentetik seçenek ' + no + ' ' + harf;
const cevapHarfi = (no) => HARFLER[(no * 7 + 3) % 5];
const sentetikCevapAnahtari = (n) => { const a = []; for (let i = 1; i <= n; i++) a.push(cevapHarfi(i)); return a; };

/* harfler dizisi (null = bos) -> metin. bicim: tire nokta parantez iki-nokta bosluk satir virgul duz duz-bosluk kucuk */
function cevapMetni(harfler, bicim) {
  const h = harfler.map(x => x === null || x === undefined ? 'X' : x);
  const numarali = (ayrac, birlestir) => h.map((x, i) => (i + 1) + ayrac + x).join(birlestir);
  switch (bicim || 'tire') {
    case 'tire': return numarali('-', ' ');
    case 'nokta': return numarali('.', ' ');
    case 'parantez': return numarali(') ', ' ');
    case 'iki-nokta': return numarali(':', ' ');
    case 'bosluk': return numarali(' ', ' ');
    case 'satir': return numarali('-', '\n');
    case 'virgul': return numarali('-', ', ');
    case 'duz': return h.join('');
    case 'duz-bosluk': return h.join(' ');
    case 'kucuk': return h.join('').toLowerCase();
    default: throw new Error('bilinmeyen bicim ' + bicim);
  }
}

/* ---- metin uretimi ---- */
const sikSatiri = (harf, metin, bicim) => (bicim === '(A)' ? '(' + harf + ') ' : bicim === 'A.' ? harf + '. ' : harf + ') ') + metin;
const paragrafBasligi = (a, b, bicim) => {
  switch (bicim || 'en') {
    case 'en': return 'Questions ' + a + '-' + b + ' are based on the following passage.';
    case 'en-tek': return 'Question ' + a + '-' + b + ' is based on the following passage.';
    case 'en-dash': return 'Questions ' + a + '–' + b + ' are based on the following passage.';
    case 'tr': return a + '-' + b + '. soruları aşağıdaki parçaya göre cevaplayınız.';
    case 'tr-paragraf': return a + '-' + b + '. soruları aşağıdaki paragrafa göre cevaplayınız.';
    default: throw new Error('bilinmeyen baslik ' + bicim);
  }
};
const paragrafCumleleri = (a, b) => { const c = []; for (let k = 1; k <= 4; k++) c.push('The synthetic passage ' + a + '-' + b + ' sentence ' + k + ' describes an imaginary river and a made up village.'); return c; };

/* tek soru blogu (satir dizisi) */
function soruBlogu(no, o) {
  o = o || {};
  const bicim = o.sikBicim || 'A)';
  const gv = o.govde || govde(no);
  const satirlar = [no + '. ' + gv];
  (o.govdeSatirlari || []).forEach(s => satirlar.push(s));
  const harfler = o.harfler || HARFLER;
  if (o.tekSatir) satirlar.push(harfler.map(h => sikSatiri(h, sikMetni(no, h), bicim)).join('   '));
  else harfler.forEach(h => {
    satirlar.push(sikSatiri(h, sikMetni(no, h), bicim));
    if (h === 'E' && o.eDevam) satirlar.push('devam sentetik seçenek ' + no + ' E');
  });
  return satirlar;
}

/* pdf.js metin ogeleri: { str, x, y, w, h }; y buyuk = yukarida. sutun 2: ilk yarisi sol, kalani sag sutun. Ogeler karistirilir. */
function sentetikOgeler(o) {
  const satirlar = o.satirlar, sutun = o.sutun || 1, H = 8, CH = 3.5, AR = 12;
  const rnd = prng(o.tohum || 5), ogeler = [];
  const sol = sutun === 2 ? satirlar.slice(0, Math.ceil(satirlar.length / 2)) : satirlar;
  const sag = sutun === 2 ? satirlar.slice(Math.ceil(satirlar.length / 2)) : [];
  const koy = (liste, x0) => liste.forEach((s, i) => {
    const y = 800 - AR * i, w = s.split(' ');
    if (w.length < 4) { ogeler.push({ str: s, x: x0, y: y, w: s.length * CH, h: H }); return; }
    const a = w.slice(0, Math.floor(w.length / 2)).join(' '), b = w.slice(Math.floor(w.length / 2)).join(' ');
    ogeler.push({ str: a, x: x0, y: y, w: a.length * CH, h: H });
    ogeler.push({ str: b, x: x0 + a.length * CH + 10, y: y, w: b.length * CH, h: H });
  });
  koy(sol, 40); koy(sag, 330);
  return o.karistir === false ? ogeler : ogeler.map(x => ({ x: x, k: rnd() })).sort((p, q) => p.k - q.k).map(p => p.x);
}
function prng(tohum) { let a = tohum | 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---- ana uretec ----
   secenek: { soru:80, eksik:[], cift:[], sikEksik:[], sikEksikHarf:'E', paragraflar:[[a,b,bicim?]], sutunSirasi:bool, sayfaBasinaSoru:10,
              sikBicim:'(A)'|'A)'|'A.', tekSatir:bool, sayfaBol:[no], tuzak:[no], eDevam:[no], govde2:[no], onSatir:{no:[satir]}, sonSatirlar:[satir],
              guven: sayi | {sayfaNo: sayi} }
   -> { sayfalar:[{no, metin, guven?, ogeler?}], dogru:[{no, metin, sik, sikSayisi, sayfa, paragraf:[a,b]|null, kopya}], paragraflar:[{aralik, baslik, cumleler}], satirlar:[ [..] sayfa basina ] } */
function sentetikSayfalar(o) {
  o = o || {};
  const N = o.soru === undefined ? 80 : o.soru, per = o.sayfaBasinaSoru || 10;
  const set = (a) => new Set(a || []);
  const eksik = set(o.eksik), cift = set(o.cift), sikEksik = set(o.sikEksik), bol = set(o.sayfaBol), tuzak = set(o.tuzak), eDevam = set(o.eDevam), govde2 = set(o.govde2);
  const parBasi = {}; (o.paragraflar || []).forEach(p => { parBasi[p[0]] = p; });
  const sayfalar = [], dogru = [], paragraflar = [];
  const sayfa = (i) => { while (sayfalar.length <= i) sayfalar.push([]); return sayfalar[i]; };
  let sayac = 0, bekleyen = [], aktifPar = null;
  const paragrafOf = (no) => (aktifPar && no >= aktifPar[0] && no <= aktifPar[1]) ? [aktifPar[0], aktifPar[1]] : null;
  const yaz = (no, satirlar, kayit) => {
    const idx = Math.floor(sayac++ / per), pg = sayfa(idx);
    const tum = bekleyen.concat(satirlar); bekleyen = [];
    if (kayit && bol.has(no) && !kayit.kopya && satirlar.length > 3) {
      const kes = tum.length - (satirlar.length - 2);
      tum.slice(0, kes).forEach(s => pg.push(s)); sayfa(idx + 1).unshift.apply(sayfa(idx + 1), tum.slice(kes));
    } else tum.forEach(s => pg.push(s));
    if (kayit) { kayit.sayfa = idx + 1; dogru.push(kayit); }
  };
  for (let no = 1; no <= N; no++) {
    if (parBasi[no]) {
      const p = parBasi[no]; aktifPar = [p[0], p[1]];
      const baslik = paragrafBasligi(p[0], p[1], p[2]), cumleler = paragrafCumleleri(p[0], p[1]);
      paragraflar.push({ aralik: [p[0], p[1]], baslik: baslik, cumleler: cumleler });
      bekleyen = bekleyen.concat([baslik], cumleler);
    }
    if (aktifPar && no > aktifPar[1]) aktifPar = null;
    if (o.onSatir && o.onSatir[no]) bekleyen = bekleyen.concat(o.onSatir[no]);
    if (eksik.has(no)) continue;
    const harfler = sikEksik.has(no) ? HARFLER.filter(h => h !== (o.sikEksikHarf || 'E')) : HARFLER;
    const ekSatir = [];
    if (govde2.has(no)) ekSatir.push('sentetik govde devam satiri ' + no + ' ikinci parca');
    if (tuzak.has(no)) { ekSatir.push('250. sentetik tuzak satiri ' + no + ' soru basi degildir'); ekSatir.push('15 sentetik ogeden ' + no + ' tanesi secildi'); }
    const sik = {}; harfler.forEach(h => { sik[h] = sikMetni(no, h) + (h === 'E' && eDevam.has(no) ? ' devam sentetik seçenek ' + no + ' E' : ''); });
    const kayit = { no: no, metin: [govde(no)].concat(ekSatir).join(' '), govdeParcalari: [govde(no)].concat(ekSatir), sik: sik, sikSayisi: harfler.length, paragraf: paragrafOf(no), kopya: false };
    yaz(no, soruBlogu(no, { sikBicim: o.sikBicim, tekSatir: o.tekSatir, govdeSatirlari: ekSatir, harfler: harfler, eDevam: eDevam.has(no) }), kayit);
    if (cift.has(no)) {
      const g = 'Sentetik soru ' + no + ': kopya blok sentetik govde cumlesi ' + no + '.';
      const sik2 = {}; HARFLER.forEach(h => { sik2[h] = 'sentetik kopya seçenek ' + no + ' ' + h; });
      const satirlar = [no + '. ' + g]; HARFLER.forEach(h => satirlar.push(sikSatiri(h, sik2[h], o.sikBicim)));
      yaz(no, satirlar, { no: no, metin: g, govdeParcalari: [g], sik: sik2, sikSayisi: 5, paragraf: paragrafOf(no), kopya: true });
    }
  }
  if (bekleyen.length) sayfa(Math.max(0, Math.floor((sayac - 1) / per))).push.apply(sayfa(Math.max(0, Math.floor((sayac - 1) / per))), bekleyen);
  if (o.sonSatirlar) o.sonSatirlar.forEach(s => sayfa(sayfalar.length - 1).push(s));
  const guvenOf = (no) => o.guven === undefined ? undefined : typeof o.guven === 'object' ? o.guven[no] : o.guven;
  return {
    satirlar: sayfalar, dogru: dogru, paragraflar: paragraflar,
    sayfalar: sayfalar.map((s, i) => {
      const p = { no: i + 1, metin: s.join('\n') };
      if (guvenOf(i + 1) !== undefined) p.guven = guvenOf(i + 1);
      if (o.sutunSirasi) p.ogeler = sentetikOgeler({ satirlar: s, sutun: 2, tohum: i + 1 });
      return p;
    })
  };
}

/* ---- soru-bankasi nesneleri (ayristirici disi testler icin) ---- */
function sentetikSoruNesneleri(n, o) {
  o = o || {};
  const sinav = o.sinav || 'S1', sorular = [], paragraflar = [];
  const pOf = {}; (o.paragraflar || []).forEach(p => { const id = sinav + ':p' + p[0] + '-' + p[1]; paragraflar.push({ id: id, sinav: sinav, aralik: [p[0], p[1]], baslik: 'Questions ' + p[0] + '-' + p[1], metin: 'The synthetic passage ' + p[0] + '.', sayfa: 1 }); for (let k = p[0]; k <= p[1]; k++) pOf[k] = id; });
  const ver = (x, no) => typeof x === 'function' ? x(no) : x;
  for (let no = 1; no <= n; no++) {
    const sik = {}; HARFLER.forEach(h => { sik[h] = sikMetni(no, h); });
    sorular.push({
      id: sinav + ':' + no, sinav: sinav, no: no, metin: govde(no), sik: sik, sikSayisi: 5, paragraf: pOf[no] || null, sayfa: Math.ceil(no / 10), guven: 1,
      uyarilar: [], durum: ver(o.durum === undefined ? 'onayli' : o.durum, no), cevap: o.cevap === false ? null : cevapHarfi(no), konu: ver(o.konu === undefined ? '' : o.konu, no), guncel: o.guncel || 1000 + no
    });
  }
  return { sorular: sorular, paragraflar: paragraflar };
}

/* ---- sahte ctx + bellek depo (soru-akis icin) ---- */
let ctxSayac = 0;
function sayacliDepo(depo, kayit) {
  return new Proxy(depo, {
    get(t, k) {
      if (k === 'koy' || k === 'sil' || k === 'temizle') return (...a) => { kayit.push({ islem: k, depo: a[0] }); return t[k](...a); };
      const v = t[k]; return typeof v === 'function' ? v.bind(t) : v;
    }
  });
}
const durumBos = (ek) => hf.durumBos(ek);
/* SoruDepo modulu verilir (fixture hicbir uygulama modulunu require etmez). o: { ad, bugun, durum, cihaz } */
async function sahteCtx(SoruDepo, o) {
  o = o || {};
  const ad = o.ad || ('sentetik-q-' + (++ctxSayac) + '-' + Date.now());
  const depoHam = await SoruDepo.ac({ bellek: true, ad: ad });
  const yazimlar = { durum: 0, depo: [] };
  let d = o.durum || durumBos(), t = 1760000000000;
  const ctx = {
    ad: ad, depoHam: depoHam, depo: sayacliDepo(depoHam, yazimlar.depo), yazimlar: yazimlar,
    durum: () => d, durumDegistir: (fn) => { d = fn(d); yazimlar.durum++; },
    simdi: () => (t += 1000), bugun: () => o.bugun || '2026-12-10', cihaz: o.cihaz || 'ab12'
  };
  return ctx;
}
const DEPO_ADLARI = ['sinavlar', 'sayfalar', 'sorular', 'paragraflar', 'denemeler', 'testler', 'meta'];
/* depo icerigi (id'ye gore sirali) JSON metni: once/sonra karsilastirmasi icin */
async function depoDokum(depo, adlar) {
  const cikti = {};
  for (const a of (adlar || DEPO_ADLARI)) cikti[a] = (await depo.hepsi(a)).slice().sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
  return JSON.stringify(cikti);
}
/* sayfalari ayristirma hattindan gecirip bankaya yazar: [sinavId]. Akis modulu verilir. */
async function bankaKur(Akis, ctx, o) {
  o = o || {};
  const adet = o.sinavSayisi || 1, N = o.soru || 80, ids = [];
  for (let i = 1; i <= adet; i++) {
    const f = sentetikSayfalar({ soru: N, sayfaBasinaSoru: o.sayfaBasinaSoru || 10, paragraflar: o.paragraflar, eksik: o.eksik });
    const id = await Akis.sinavAc(ctx, { ad: (o.ad || 'Sentetik sinav') + ' ' + i, tur: o.tur || 'yds', imza: 'sentetik-' + (o.imzaOnek || 'x') + '-' + i + ':1000:' + i, kaynak: 'pdf', sayfaSayisi: f.sayfalar.length, beklenen: N });
    for (const s of f.sayfalar) await Akis.sayfaKaydet(ctx, id, { id: id + ':' + s.no, sinav: id, no: s.no, yontem: 'metin', metin: s.metin, guven: 1, resim: o.resim ? 'data:image/jpeg;base64,AAAAUNIQ' + s.no : undefined });
    await Akis.sorulariCikar(ctx, id);
    if (o.anahtar !== false) await Akis.anahtarUygula(ctx, id, cevapMetni(sentetikCevapAnahtari(N), 'tire'));
    if (o.onayli !== false) await Akis.tumunuOnayla(ctx, id);
    ids.push(id);
  }
  return ids;
}
const soruId = (x) => (x && typeof x === 'object') ? x.id : x;

/* ---- yardimcilar ---- */
const kopya = (o) => JSON.parse(JSON.stringify(o));
const permute = (dizi, tohum) => { const r = prng(tohum), a = dizi.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const x = a[i]; a[i] = a[j]; a[j] = x; } return a; };
/* "soru blogu" benzeri kalip sayaci: numarali satir + sonraki 14 satirda A sikki. Q8 taramasi ve ic denetim kullanir. */
function blokSay(metin) {
  const l = String(metin).split(/\r?\n/); let n = 0;
  for (let i = 0; i < l.length; i++) {
    if (/^\s*\d{1,3}\s*[.)]\s+\S/.test(l[i]) && l.slice(i + 1, i + 15).some(x => /(^|\s)(\(A\)|A\)|A\.)\s/.test(x))) n++;
  }
  return n;
}

/* ---- ic tutarlilik (fixture kendini sinar) ---- */
function icTutarlilik() {
  const f = sentetikSayfalar({ soru: 80, eksik: [23, 61], cift: [40], sikEksik: [14], paragraflar: [[11, 15], [31, 35], [51, 55]], sutunSirasi: true, sayfaBasinaSoru: 8 });
  const tum = f.sayfalar.map(p => p.metin).join('\n');
  assert.equal(f.dogru.length, 79, '80 - 2 eksik + 1 cift = 79 blok');
  assert.equal(blokSay(tum), 79, 'metindeki blok sayisi');
  assert.equal(new Set(f.dogru.map(d => d.no)).size, 78);
  assert.ok(!f.dogru.some(d => d.no === 23 || d.no === 61));
  assert.equal(f.dogru.filter(d => d.no === 40).length, 2);
  assert.equal(f.dogru.find(d => d.no === 14).sikSayisi, 4);
  assert.equal(f.paragraflar.length, 3);
  assert.equal(f.dogru.filter(d => d.paragraf).length, 15);
  assert.equal(f.sayfalar.length, 10, '79 blok / 8 = 10 sayfa');
  assert.ok(f.sayfalar.every(p => p.ogeler.length > 0));
  ['(A)', 'A)', 'A.'].forEach(b => { [false, true].forEach(t => { const g = sentetikSayfalar({ soru: 30, sikBicim: b, tekSatir: t }); assert.equal(blokSay(g.sayfalar.map(p => p.metin).join('\n')), 30, b + ' tekSatir=' + t); }); });
  const bol = sentetikSayfalar({ soru: 20, sayfaBasinaSoru: 5, sayfaBol: [5] });
  assert.equal(bol.dogru.find(d => d.no === 5).sayfa, 1);
  assert.ok(/^B\) /.test(bol.sayfalar[1].metin.split('\n')[0]), 'bolunen sorunun siklari sonraki sayfanin basinda');
  assert.equal(sentetikCevapAnahtari(80).length, 80);
  assert.equal(cevapMetni(['A', null, 'C'], 'tire'), '1-A 2-X 3-C');
  assert.equal(sentetikSoruNesneleri(12).sorular.length, 12);
  return true;
}

module.exports = {
  HARFLER, norm, govde, sikMetni, cevapHarfi, sentetikCevapAnahtari, cevapMetni, sikSatiri, paragrafBasligi, paragrafCumleleri, soruBlogu, sentetikOgeler, prng,
  sentetikSayfalar, sentetikSoruNesneleri, sahteCtx, depoDokum, DEPO_ADLARI, bankaKur, soruId, kopya, permute, blokSay, durumBos, icTutarlilik, hf
};
if (require.main === module) { icTutarlilik(); console.log('soru-fixture: ic tutarlilik TAMAM'); }
