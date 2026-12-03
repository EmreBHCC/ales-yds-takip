/* KAPI Q4: karışık çekiliş (Soru bankası; Soru modu ve test için sıra).
   Çalıştır: node --test test/gate-q4-karisik.test.js
   Kural: aynı tohum aynı sırayı verir ve girdi sırasından bağımsızdır; süzgeçler (sinav, konu, cozulmemis, yanlis, taslaksiz) tek tek ve VE ile birlikte doğru çalışır;
          havuz bitmeden aynı soru tekrar gelmez; boş havuz çökmez ({ sira: [], toplam: 0 }); `sayi` sınırı uygulanır ama paragraf grubu atomiktir (ilk birim hep girer);
          tekliKur/tekliSimdiki/tekliIlerle/tekliSonra/tekliAyrildim girdiyi DEĞİŞTİRMEZ; rastgele(tohum) mulberry32'dir; cozumDurumu son cevabı bulur.
   İHLALDE: soru tekrarlanır, süzgeç dışı soru gelir, sıra girdi sırasına bağlı olur (aynı tohum iki cihazda farklı), boş havuz istisna fırlatır, grup bölünür.
   Modül yoksa require hatası = FAIL.
   Şef kararı: toplam = süzgeçten geçen havuzun soru sayısı (sayi sınırından ÖNCE); sira.length ≤ toplam.
   VARSAYIM: `konu` süzgeci soru.konu === konu (tam eşitlik); `cozulmemis` süzgeci cozum'de kaydı olan her soruyu (dogru/yanlis/cevapsiz) eler. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Soru = require('../soru.js');
const fx = require('./soru-fixture.js');

const konuFn = (n) => n % 3 === 0 ? 'Tenses' : n % 3 === 1 ? 'Vocabulary' : '';
const durumFn = (n) => n % 4 === 0 ? 'taslak' : 'onayli';
const HAVUZ = fx.sentetikSoruNesneleri(60, { konu: konuFn, durum: durumFn, paragraflar: [[11, 15], [41, 45]] }).sorular;
HAVUZ.forEach((s, i) => { if (i >= 30) s.sinav = 'S2', s.id = 'S2:' + s.no; });
const id = (l) => l.map(s => s.id);
const idler = (f) => id(HAVUZ.filter(f)).sort();
const COZUM = {};
HAVUZ.forEach(s => { if (s.no % 5 === 0) COZUM[s.id] = { n: 1, son: 'dogru', t: 10 }; else if (s.no % 7 === 0) COZUM[s.id] = { n: 2, son: 'yanlis', t: 20 }; else if (s.no === 9) COZUM[s.id] = { n: 1, son: 'cevapsiz', t: 5 }; });
const cek = (secenek, havuz) => Soru.cekilis(havuz || HAVUZ, Object.assign({ tohum: 42, cozum: COZUM }, secenek));
const kume = (r) => r.sira.slice().sort();

test('Q4 rastgele(tohum): mulberry32 (bilinen değerler), aynı tohum aynı dizi, [0,1), farklı tohum farklı dizi', () => {
  const ref = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const r1 = Soru.rastgele(12345), r2 = Soru.rastgele(12345), r3 = ref(12345), r4 = Soru.rastgele(54321);
  const a = [], b = [], c = [], d = [];
  for (let i = 0; i < 20; i++) { a.push(r1()); b.push(r2()); c.push(r3()); d.push(r4()); }
  assert.deepEqual(a, b); assert.deepEqual(a, c, 'mulberry32 ile aynı olmalı'); assert.notDeepEqual(a, d); assert.ok(a.every(x => x >= 0 && x < 1));
});

test('Q4 aynı tohum aynı sıra; girdi sırasından bağımsız (ters, karışık); farklı tohum farklı sıra; sıra kümesi = havuz, tekrar yok', () => {
  const taban = cek({}).sira;
  assert.deepEqual(cek({}).sira, taban); assert.equal(taban.length, 60); assert.equal(new Set(taban).size, 60); assert.deepEqual(taban.slice().sort(), id(HAVUZ).sort());
  assert.deepEqual(cek({}, HAVUZ.slice().reverse()).sira, taban, 'ters girdi');
  [1, 2, 3].forEach(t => assert.deepEqual(cek({}, fx.permute(HAVUZ, t)).sira, taban, 'karışık girdi ' + t));
  assert.notDeepEqual(cek({ tohum: 43 }).sira, taban); assert.notDeepEqual(cek({ tohum: 7 }).sira, taban);
  assert.notDeepEqual(taban, id(HAVUZ), 'gerçekten karışmış olmalı');
  const r = cek({}); assert.equal(r.tohum, 42); assert.equal(r.toplam, r.sira.length);
});

test('Q4 süzgeç tek tek: sinav, konu, cozulmemis, yanlis, taslaksiz; hepsi doğru kümeyi verir', () => {
  assert.deepEqual(kume(cek({ sinav: 'S2' })), idler(s => s.sinav === 'S2'));
  assert.deepEqual(kume(cek({ konu: 'Tenses' })), idler(s => s.konu === 'Tenses'));
  assert.deepEqual(kume(cek({ cozulmemis: true })), idler(s => !COZUM[s.id]));
  assert.deepEqual(kume(cek({ yanlis: true })), idler(s => COZUM[s.id] && COZUM[s.id].son === 'yanlis'));
  assert.deepEqual(kume(cek({ taslaksiz: true })), idler(s => s.durum === 'onayli'));
  assert.deepEqual(kume(cek({ cozulmemis: false })), id(HAVUZ).sort(), 'false süzgeç değildir');
});

test('Q4 süzgeçler birlikte VE ile birleşir (filtre dışı soru gelmez); çözüm haritası yokken yanlis süzgeci boş, cozulmemis hepsi', () => {
  assert.deepEqual(kume(cek({ sinav: 'S1', konu: 'Vocabulary', cozulmemis: true, taslaksiz: true })), idler(s => s.sinav === 'S1' && s.konu === 'Vocabulary' && !COZUM[s.id] && s.durum === 'onayli'));
  assert.deepEqual(kume(cek({ konu: 'Tenses', yanlis: true, taslaksiz: true })), idler(s => s.konu === 'Tenses' && COZUM[s.id] && COZUM[s.id].son === 'yanlis' && s.durum === 'onayli'));
  assert.deepEqual(kume(cek({ cozulmemis: true, yanlis: true })), [], 'çözülmemiş ∧ yanlış kümesi boş');
  assert.equal(Soru.cekilis(HAVUZ, { tohum: 1, yanlis: true }).sira.length, 0);
  assert.equal(Soru.cekilis(HAVUZ, { tohum: 1, cozulmemis: true }).sira.length, 60);
});

test('Q4 boş havuz çökmez: boş girdi, süzgeç hepsini eler, olmayan konu → { sira: [], toplam: 0 }', () => {
  [Soru.cekilis([], { tohum: 1 }), cek({ konu: 'Yok' }), cek({ sinav: 'S9' }), cek({ yanlis: true, cozulmemis: true })].forEach(r => { assert.deepEqual(r.sira, []); assert.equal(r.toplam, 0); });
  assert.doesNotThrow(() => Soru.cekilis([], {})); assert.doesNotThrow(() => Soru.cekilis(HAVUZ, { tohum: 1, sayi: 0 }));
});

test('Q4 sayi sınırı: tekli sorularda tam sayi kadar; sınır havuzdan büyükse hepsi; tekrar yok; aynı tohum aynı kırpma', () => {
  const tekli = fx.sentetikSoruNesneleri(40).sorular;
  [1, 5, 17, 40, 100].forEach(n => { const rr = Soru.cekilis(tekli, { tohum: 3, sayi: n }), s = rr.sira; assert.equal(rr.toplam, 40, 'toplam sayi sınırından önceki havuz'); assert.ok(s.length <= rr.toplam); assert.equal(s.length, Math.min(n, 40)); assert.equal(new Set(s).size, s.length); });
  assert.deepEqual(Soru.cekilis(tekli, { tohum: 3, sayi: 10 }).sira, Soru.cekilis(fx.permute(tekli, 8), { tohum: 3, sayi: 10 }).sira);
});

test('Q4 sayi sınırı paragraf grubunu bölmez: grup ya tam girer ya hiç girmez; sınırdan büyük ilk grup bütün girer', () => {
  const { sorular } = fx.sentetikSoruNesneleri(50, { paragraflar: [[1, 5], [11, 15], [21, 25], [31, 35]] });
  for (let tohum = 1; tohum <= 30; tohum++) for (const sayi of [3, 7, 12, 20]) {
    const s = Soru.cekilis(sorular, { tohum, sayi }).sira, nolar = s.map(x => +x.split(':')[1]);
    [[1, 5], [11, 15], [21, 25], [31, 35]].forEach(([a, b]) => {
      const var_ = nolar.filter(n => n >= a && n <= b); if (!var_.length) return;
      assert.equal(var_.length, 5, 'tohum ' + tohum + ' sayi ' + sayi + ': ' + a + '-' + b + ' bölündü');
      const i = nolar.indexOf(a); assert.deepEqual(nolar.slice(i, i + 5), [a, a + 1, a + 2, a + 3, a + 4]);
    });
    assert.ok(s.length <= Math.max(sayi, 5), 'sınır aşıldı: ' + s.length); assert.equal(new Set(s).size, s.length);
  }
  const yalnizGrup = fx.sentetikSoruNesneleri(10, { paragraflar: [[1, 5], [6, 10]] }).sorular;
  assert.equal(Soru.cekilis(yalnizGrup, { tohum: 2, sayi: 3 }).sira.length, 5, 'ilk birim her zaman girer');
});

test('Q4 çözülmemiş/yanlış süzgeci kuyruk yürürken havuz bitmeden tekrar yok: tekliKur sırasını sonuna kadar yürümek her soruyu bir kez verir', () => {
  const tekli = fx.sentetikSoruNesneleri(40).sorular;
  let k = Soru.tekliKur(tekli, { tohum: 5 }); const gorulen = [];
  while (Soru.tekliSimdiki(k)) { gorulen.push(Soru.tekliSimdiki(k)); k = Soru.tekliIlerle(k); }
  assert.equal(gorulen.length, 40); assert.equal(new Set(gorulen).size, 40); assert.equal(Soru.tekliSimdiki(k), null);
  const kk = Soru.tekliKur(tekli, { tohum: 5 }); let s = kk; const g2 = [];
  for (let i = 0; i < 40; i++) { g2.push(Soru.tekliSimdiki(s)); s = Soru.tekliIlerle(s); }
  assert.deepEqual(g2, gorulen);
});

test('Q4 tekliKur: varsayılan süzgeç çözülmemiş (cozum verilen sorular gelmez), konum 0, tohum kayıtlı; cozum yoksa hepsi', () => {
  const k = Soru.tekliKur(HAVUZ, { tohum: 11, cozum: COZUM });
  assert.deepEqual(Object.keys(k).sort(), ['konum', 'sira', 'tohum']); assert.equal(k.konum, 0); assert.equal(k.tohum, 11);
  assert.deepEqual(k.sira.slice().sort(), idler(s => !COZUM[s.id])); assert.equal(Soru.tekliSimdiki(k), k.sira[0]);
  assert.equal(Soru.tekliKur(HAVUZ, { tohum: 11 }).sira.length, 60);
  assert.deepEqual(Soru.tekliKur(HAVUZ, { tohum: 11, cozum: COZUM }).sira, Soru.tekliKur(fx.permute(HAVUZ, 4), { tohum: 11, cozum: COZUM }).sira);
});

test('Q4 tekliIlerle / tekliSonra / tekliAyrildim girdiyi değiştirmez; konum/sıra beklenen gibi; boş kuyrukta çökmez', () => {
  const k = Soru.tekliKur(fx.sentetikSoruNesneleri(6).sorular, { tohum: 2 }), once = JSON.stringify(k), ilk = k.sira[0];
  const ileri = Soru.tekliIlerle(k); assert.equal(JSON.stringify(k), once); assert.equal(ileri.konum, 1); assert.deepEqual(ileri.sira, k.sira); assert.equal(Soru.tekliSimdiki(ileri), k.sira[1]); assert.notEqual(ileri, k);
  const sonra = Soru.tekliSonra(k); assert.equal(JSON.stringify(k), once); assert.equal(sonra.konum, 0);
  assert.deepEqual(sonra.sira, k.sira.slice(1).concat([ilk])); assert.equal(Soru.tekliSimdiki(sonra), k.sira[1]);
  const ayr = Soru.tekliAyrildim(k); assert.equal(JSON.stringify(k), once); assert.deepEqual(ayr, k); assert.equal(Soru.tekliSimdiki(ayr), ilk, 'baştaki soru başta kalır');
  const ortada = Soru.tekliIlerle(Soru.tekliIlerle(k)), snap = JSON.stringify(ortada), s2 = Soru.tekliSonra(ortada);
  assert.equal(JSON.stringify(ortada), snap); assert.equal(s2.konum, 2); assert.equal(s2.sira.length, 6); assert.equal(s2.sira[5], ortada.sira[2]); assert.deepEqual(s2.sira.slice().sort(), k.sira.slice().sort());
  const bos = Soru.tekliKur([], { tohum: 1 });
  [Soru.tekliSimdiki, Soru.tekliIlerle, Soru.tekliSonra, Soru.tekliAyrildim].forEach(f => assert.doesNotThrow(() => f(bos)));
  assert.equal(Soru.tekliSimdiki(bos), null);
});

test('Q4 ayrıldım defalarca basılsa da kuyruk aynıdır; ilerlemeyle araya girse de ayrılan soru başta kalır', () => {
  let k = Soru.tekliKur(fx.sentetikSoruNesneleri(9).sorular, { tohum: 6 });
  const ilk = Soru.tekliSimdiki(k); for (let i = 0; i < 10; i++) k = Soru.tekliAyrildim(k);
  assert.equal(Soru.tekliSimdiki(k), ilk); assert.equal(k.konum, 0);
});

test('Q4 cozumDurumu: yalnız seçimi dolu cevaplar; son = en büyük t; n = cevap sayısı; dogru:null → cevapsiz; boş seçim sayılmaz', () => {
  const den = [
    { cevaplar: [{ soru: 'a', secim: 'A', dogru: false, t: 10 }, { soru: 'b', secim: null, dogru: null, t: 11 }, { soru: 'c', secim: 'B', dogru: null, t: 12 }] },
    { cevaplar: [{ soru: 'a', secim: 'C', dogru: true, t: 30 }, { soru: 'd', secim: 'D', dogru: false, t: 5 }, { soru: 'd', secim: 'E', dogru: false, t: 4 }] }
  ];
  const c = Soru.cozumDurumu(den);
  assert.deepEqual(Object.keys(c).sort(), ['a', 'c', 'd']); assert.equal(c.b, undefined);
  assert.deepEqual(c.a, { n: 2, son: 'dogru', t: 30 }); assert.deepEqual(c.c, { n: 1, son: 'cevapsiz', t: 12 }); assert.deepEqual(c.d, { n: 2, son: 'yanlis', t: 5 });
  const ters = Soru.cozumDurumu(den.slice().reverse()); assert.deepEqual(ters.a, c.a, 'deneme sırası sonucu değiştirmemeli (t belirler)');
  assert.deepEqual(Soru.cozumDurumu([]), {});
});

test('Q4 toplam süzgeçli havuzun boyutudur (sayi sınırından ÖNCE): süzgeç + sayi birlikte', () => {
  const r = cek({ konu: 'Tenses', sayi: 3 }), havuz = idler(s => s.konu === 'Tenses');
  assert.equal(r.toplam, havuz.length); assert.ok(r.sira.length < r.toplam);
});

test('Q4 karıştırma gerçekten karıştırır: 60 birimde 40 tohum → farklı sıralar; çıktı ne girdi ne id sırası; ilk/son birim en az 10 farklı değer; konum dağılımı düzgün; aynı tohum aynı sıra', () => {
  const tekli = fx.sentetikSoruNesneleri(60).sorular, girdiSirasi = id(tekli), idSirali = girdiSirasi.slice().sort();
  const sirlar = [], ilkler = new Set(), sonlar = new Set();
  for (let t = 1; t <= 40; t++) {
    const s = Soru.cekilis(tekli, { tohum: t }).sira; sirlar.push(s.join()); ilkler.add(s[0]); sonlar.add(s[59]);
    assert.notEqual(s.join(), girdiSirasi.join(), 'tohum ' + t + ' girdi sırasını verdi'); assert.notEqual(s.join(), idSirali.join(), 'tohum ' + t + ' id sırasını verdi');
    assert.equal(Soru.cekilis(tekli, { tohum: t }).sira.join(), s.join());
  }
  assert.equal(new Set(sirlar).size, 40, 'farklı tohumlar aynı sırayı verdi'); assert.ok(ilkler.size >= 10, 'ilk sıradaki birim çeşitliliği: ' + ilkler.size); assert.ok(sonlar.size >= 10, 'son sıradaki birim çeşitliliği: ' + sonlar.size);
  const ortalamaYer = (hedef) => { let top = 0; for (let t = 1; t <= 40; t++) top += Soru.cekilis(tekli, { tohum: t }).sira.indexOf(hedef); return top / 40; };
  [girdiSirasi[0], girdiSirasi[59], idSirali[0], idSirali[59]].forEach(h => { const o = ortalamaYer(h); assert.ok(o > 15 && o < 45, h + ' ortalama konumu ' + o + ' (düzgün karışmada ~29.5)'); });
  const gruplu = fx.sentetikSoruNesneleri(60, { paragraflar: [[1, 5], [6, 10]] }).sorular, bs = new Set();
  for (let t = 1; t <= 40; t++) bs.add(Soru.cekilis(gruplu, { tohum: t }).sira.join()); assert.ok(bs.size >= 38, 'paragraflı havuzda da karışmalı: ' + bs.size);
});

test('Q4 karıştırma tüm permütasyonlara ulaşır: 5 birimde 3000 tohum → 120 farklı sıra (Fisher-Yates son adımı eksik/önyargılı olmamalı)', () => {
  const kucuk = fx.sentetikSoruNesneleri(5).sorular, gor = new Set(), say = {};
  for (let t = 1; t <= 3000; t++) { const k = Soru.cekilis(kucuk, { tohum: t }).sira.join(); gor.add(k); say[k] = (say[k] || 0) + 1; }
  assert.equal(gor.size, 120, 'ulaşılan permütasyon: ' + gor.size); const en = Math.max.apply(null, Object.values(say)); assert.ok(en < 70, 'önyargılı dağılım, en sık sıra ' + en + ' kez (beklenen ~25)');
});
