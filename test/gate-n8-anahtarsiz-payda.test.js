/* KAPI N8: cevap anahtarı olmayan sorular Deneme kaydının `soru` değerinden ve YDS kart puanının paydasından düşer (U9; sözleşme U9-sozlesme.md).
   Çalıştır: node --test test/gate-n8-anahtarsiz-payda.test.js
   Kural: anahtarsız soru kullanıcının hatası değil, anahtarın eksikliğidir; bu yüzden aynı test için kart puanı (Soru.puanla) ile Deneme kaydı (Logic.testtenDeneme) aynı soru sayısı üzerinden hesaplanır.
   Sabit API: Logic.testDenemeSorusu(sonuc, soruSayisi) = round(soruSayisi) - round(sonuc.anahtarsiz) (anahtarsiz yok/negatif/sayı değilse 0); sonuç <= 0 ya da girdi geçersizse null; saf, istisna atmaz.
              Logic.testtenDeneme: soru = testDenemeSorusu(...), null ise null (sahte kayıt yok); başka alan, id, not metni aynı kalır. Boş sorular `soru`da KALIR (cevapsız != anahtarsız).
              Soru.puanla: `soru` yine test boyu (dogru+yanlis+bos+anahtarsiz === soru); YDS puan = Logic.ydsPuan(dogru, soru - anahtarsiz), anahtarlı soru 0 ise null; ALES net aynı.
   Kalp (madde 5): aynı test için YDS'te Logic.denemeDeger(testtenDeneme(...)) === puanla(...).puan, her anahtarsız/boş/yanlış karışımında. Tutarlılık tek başına iki tarafı da eski hâliyle geçirir
   (ikisi de anahtarsızı paydaya katar); bu yüzden her tohumda bağımsız bir kalan-soru kestirimi de aranır.
   İHLALDE: 15'i anahtarsız 20 soruluk testte 5 doğru %25 puan ve soru 20 sayılır (beklenen: %100, soru 5); kart ile Deneme sekmesi ayrışır; ALES kaydı anahtarsız soruları taşır.
   Chrome yüzü: test/gate-nb13-anahtarsiz-ekran.mjs. Eski testler: N1 3. test ve Q3 anahtarsız testi anahtarsız-payda yönünde güncellendi (K0 izni). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const NF = require('./netlik-fixture.js');
const Logic = require('../logic.js');
const Soru = require('../soru.js');

const HARF = ['A', 'B', 'C', 'D', 'E'];
function mulberry32(a) { return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const kimlikler = (n) => Array.from({ length: n }, (_, i) => 'S1:' + (i + 1));

/* Rastgele karışım: n soru; her biri anahtarlı/anahtarsız, cevaplı/boş, doğru/yanlış. Beklenen sayılar ÜRETİMDEN sayılır (Soru.puanla'dan değil). */
function karisim(tohum) {
  const r = mulberry32(tohum * 7919 + 13), n = 1 + Math.floor(r() * 80);
  const pAnahtarsiz = [0, 0.1, 0.5, 0.9, 1][tohum % 5], pBos = [0.2, 0, 0.5, 0.1][tohum % 4];
  const sorular = kimlikler(n), anahtar = {}, cevap = {};
  const say = { dogru: 0, yanlis: 0, bos: 0, anahtarsiz: 0 };
  sorular.forEach((id) => {
    const a = r() < pAnahtarsiz ? null : HARF[Math.floor(r() * 5)];
    anahtar[id] = a;
    if (r() < pBos) { cevap[id] = null; say.bos++; return; }
    if (a === null) { cevap[id] = HARF[Math.floor(r() * 5)]; say.anahtarsiz++; return; }
    if (r() < 0.5) { cevap[id] = a; say.dogru++; } else { cevap[id] = HARF[(HARF.indexOf(a) + 1 + Math.floor(r() * 4)) % 5]; say.yanlis++; }
  });
  return { n, sorular, anahtar, cevap, say };
}
const turOf = (tohum) => (tohum % 3 === 0 ? 'ales-sayisal' : tohum % 3 === 1 ? 'yds' : 'ales-sozel');

/* ---------------------------------------------------------------- testDenemeSorusu */
test('N8 testDenemeSorusu: anahtarsız sorular düşer, boş sorular kalır', () => {
  const f = NF.fn('testDenemeSorusu');
  assert.equal(f({ dogru: 12, yanlis: 5, bos: 3, anahtarsiz: 5 }, 25), 20, '25 soruluk testte 5 anahtarsız -> 20');
  assert.equal(f({ dogru: 5, yanlis: 0, bos: 0, anahtarsiz: 15 }, 20), 5, '15 anahtarsız 20 soruluk test -> 5');
  assert.equal(f({ dogru: 30, yanlis: 10, bos: 40, anahtarsiz: 0 }, 80), 80, 'boşlar düşmez (cevapsız != anahtarsız)');
  assert.equal(f({ dogru: 30, yanlis: 10, bos: 30, anahtarsiz: 10 }, 80), 70, 'boş kalır, yalnız anahtarsız düşer');
  assert.equal(f({ dogru: 0, yanlis: 0, bos: 19, anahtarsiz: 0 }, 19), 19, 'hepsi boş ama anahtarlı: payda tam');
});

test('N8 testDenemeSorusu: hepsi anahtarsız (ya da kalan <= 0) -> null; sahte 0 değeri dönmez', () => {
  const f = NF.fn('testDenemeSorusu');
  assert.equal(f({ dogru: 0, yanlis: 0, bos: 0, anahtarsiz: 20 }, 20), null);
  assert.equal(f({ anahtarsiz: 25 }, 20), null, 'anahtarsız toplamdan fazlaysa da null');
  assert.equal(f({ anahtarsiz: 1 }, 1), null);
});

test('N8 testDenemeSorusu: anahtarsiz alanı yok/negatif/sayı değil -> 0 sayılır; yuvarlama round(soru) - round(anahtarsiz)', () => {
  const f = NF.fn('testDenemeSorusu');
  assert.equal(f({}, 20), 20);
  assert.equal(f({ dogru: 3 }, 20), 20);
  assert.equal(f({ anahtarsiz: -3 }, 20), 20);
  assert.equal(f({ anahtarsiz: NaN }, 20), 20);
  assert.equal(f({ anahtarsiz: null }, 20), 20);
  assert.equal(f({ anahtarsiz: 'x' }, 20), 20);
  assert.equal(f({ anahtarsiz: 2.4 }, 10.6), 9, 'round(10.6) - round(2.4) = 11 - 2');
  assert.equal(f({ anahtarsiz: 0 }, 19.4), 19);
});

test('N8 testDenemeSorusu: geçersiz soru sayısı -> null; tamsayı döner; girdiyi değiştirmez; istisna atmaz', () => {
  const f = NF.fn('testDenemeSorusu');
  [0, -5, NaN, undefined, null].forEach((g) => assert.equal(f({ anahtarsiz: 0 }, g), null, 'soruSayisi ' + String(g)));
  const sonuc = Object.freeze({ dogru: 5, yanlis: 2, bos: 1, anahtarsiz: 4, puan: 62.5, net: null });
  const once = JSON.stringify(sonuc);
  let v;
  assert.doesNotThrow(() => { v = f(sonuc, 12); });
  assert.equal(v, 8); assert.ok(Number.isInteger(v));
  assert.equal(JSON.stringify(sonuc), once, 'girdi değişmedi');
  assert.equal(f(sonuc, 12), v, 'saf: aynı girdi aynı çıktı');
  [null, undefined, 5, 'x', [], () => 1].forEach((g) => {
    assert.doesNotThrow(() => f(g, 20), 'sonuc ' + String(g));
    const d = f(g, 20); assert.ok(d === null || d === 20, 'sonuc ' + String(g) + ' -> ' + d);
  });
  assert.doesNotThrow(() => f());
});

/* ---------------------------------------------------------------- testtenDeneme */
test('N8 testtenDeneme: soru değeri anahtarsızları düşer (YDS ve ALES), boş kalır, başka alan ve id aynı', () => {
  const f = NF.fn('testtenDeneme'), L = NF.mantik();
  const y = f({ dogru: 12, yanlis: 5, bos: 3, puan: 80, net: null, anahtarsiz: 5 }, 'yds', '2026-12-08', 'T-2000', 25);
  assert.equal(y.soru, 20, '25 soru - 5 anahtarsız');
  assert.equal(y.dogru, 12); assert.equal(y.yanlis, 0); assert.equal(y.sinav, 'yds'); assert.equal(y.id, 'sb-T-2000'); assert.equal(y.tarih, '2026-12-08');
  assert.deepEqual(Object.keys(y).sort(), ['dogru', 'id', 'not', 'sinav', 'soru', 'tarih', 'yanlis'], 'şema değişmez, yeni alan yok');
  assert.deepEqual(L.dogrula(y), []);
  const a = f({ dogru: 12, yanlis: 5, bos: 3, puan: null, net: 10.75, anahtarsiz: 5 }, 'ales-sayisal', '2026-12-08', 'T-2001', 25);
  assert.equal(a.soru, 20); assert.equal(a.yanlis, 5); assert.equal(a.dogru, 12); assert.deepEqual(L.dogrula(a), []);
  const b = f({ dogru: 30, yanlis: 10, bos: 30, puan: 50, net: null, anahtarsiz: 10 }, 'yds', '2026-12-08', 'T-2002', 80);
  assert.equal(b.soru, 70, '30 boş soruda kalır; yalnız 10 anahtarsız düşer');
  const c = f({ dogru: 30, yanlis: 10, bos: 40, puan: 37.5, net: null, anahtarsiz: 0 }, 'yds', '2026-12-08', 'T-2003', 80);
  assert.equal(c.soru, 80, 'anahtarsız yoksa boşlar dahil 80');
});

test('N8 testtenDeneme: not metni anahtarsız bilgisini taşımaya devam eder (aynı kalır)', () => {
  const f = NF.fn('testtenDeneme');
  const d = f({ dogru: 5, yanlis: 0, bos: 0, puan: 100, net: null, anahtarsiz: 15 }, 'yds', '2026-12-08', 'T-2010', 20);
  assert.equal(d.soru, 5, 'özellik: 20 - 15');
  assert.match(d.not, /15 soruda anahtar yok/);
  assert.ok(d.not.length <= 200);
});

test('N8 testtenDeneme: hepsi anahtarsız -> null (sahte kayıt uydurulmaz); girdi değişmez; istisna atmaz', () => {
  const f = NF.fn('testtenDeneme');
  const sonuc = { dogru: 0, yanlis: 0, bos: 0, puan: null, net: 0, anahtarsiz: 20 }, once = JSON.stringify(sonuc);
  assert.equal(f(sonuc, 'yds', '2026-12-08', 'T-2020', 20), null);
  assert.equal(f(NF.kopya(sonuc), 'ales-sozel', '2026-12-08', 'T-2021', 20), null);
  assert.equal(JSON.stringify(sonuc), once);
  assert.doesNotThrow(() => f(null, 'yds', '2026-12-08', 'T-1', 20));
  assert.doesNotThrow(() => f({ anahtarsiz: 99 }, 'yds', '2026-12-08', 'T-1', 20));
  assert.equal(f({ dogru: 0, yanlis: 0, bos: 0, puan: null, net: 0, anahtarsiz: 20 }, 'yds', '2026-12-08', 'T-2022', 20), null);
});

/* ---------------------------------------------------------------- Soru.puanla */
test('N8 puanla YDS: soru test boyu kalır, toplam kuralı korunur, puan paydası anahtarlı sorular', () => {
  const g = { tur: 'yds', sorular: kimlikler(80), anahtar: {}, cevap: {} };
  g.sorular.forEach((id, i) => { g.anahtar[id] = HARF[i % 5]; g.cevap[id] = null; });
  g.sorular.slice(0, 40).forEach((id) => { g.cevap[id] = g.anahtar[id]; });                         // 40 doğru
  g.sorular.slice(40, 50).forEach((id) => { g.cevap[id] = g.anahtar[id] === 'A' ? 'B' : 'A'; });  // 10 yanlış
  g.sorular.slice(60, 70).forEach((id) => { g.anahtar[id] = null; g.cevap[id] = 'C'; });          // 10 anahtarsız (cevaplı)
  const r = Soru.puanla(g);
  assert.equal(r.soru, 80, 'soru yine test boyu');
  assert.equal(r.anahtarsiz, 10);
  assert.equal(r.dogru + r.yanlis + r.bos + r.anahtarsiz, r.soru, 'Q3 toplam kuralı');
  assert.equal(r.puan, Logic.ydsPuan(40, 80 - 10), 'puan = ydsPuan(doğru, soru - anahtarsız)');
  assert.equal(r.net, null);
});

test('N8 puanla YDS: 20 soruluk test, 15 anahtarsız + 5 doğru -> puan 100; hepsi anahtarsız -> puan null', () => {
  const g = { tur: 'yds', sorular: kimlikler(20), anahtar: {}, cevap: {} };
  g.sorular.forEach((id, i) => { g.anahtar[id] = i < 5 ? 'A' : null; g.cevap[id] = i < 5 ? 'A' : 'B'; });
  const r = Soru.puanla(g);
  assert.deepEqual([r.dogru, r.yanlis, r.bos, r.anahtarsiz, r.soru, r.puan], [5, 0, 0, 15, 20, 100]);
  const h = { tur: 'yds', sorular: kimlikler(20), anahtar: {}, cevap: {} };
  h.sorular.forEach((id) => { h.anahtar[id] = null; h.cevap[id] = 'B'; });
  const rh = Soru.puanla(h);
  assert.deepEqual([rh.dogru, rh.yanlis, rh.anahtarsiz, rh.soru], [0, 0, 20, 20]);
  assert.equal(rh.puan, null, 'anahtarlı soru yok: sahte "0 puan" yok');
});

test('N8 puanla ALES: net değişmez (doğru - yanlış/4), puan null, soru test boyu', () => {
  const g = { tur: 'ales-sayisal', sorular: kimlikler(25), anahtar: {}, cevap: {} };
  g.sorular.forEach((id, i) => { g.anahtar[id] = i < 20 ? 'A' : null; g.cevap[id] = i < 12 ? 'A' : i < 17 ? 'B' : i < 20 ? null : 'C'; });
  const r = Soru.puanla(g);
  assert.deepEqual([r.dogru, r.yanlis, r.bos, r.anahtarsiz, r.soru], [12, 5, 3, 5, 25]);
  assert.equal(r.net, Logic.alesNet(12, 5)); assert.equal(r.puan, null);
});

/* ---------------------------------------------------------------- anahtarsızsız test: bugünkü davranış (yeşil kalır) */
test('N8 (d) anahtarsızsız test: kayıt ve puan bugünküyle aynı (soru = test boyu, boşlar dahil)', () => {
  const f = NF.fn('testtenDeneme');
  const g = { tur: 'yds', sorular: kimlikler(20), anahtar: {}, cevap: {} };
  g.sorular.forEach((id, i) => { g.anahtar[id] = HARF[i % 5]; g.cevap[id] = i < 14 ? g.anahtar[id] : i < 18 ? (g.anahtar[id] === 'A' ? 'B' : 'A') : null; });
  const r = Soru.puanla(g);
  assert.deepEqual([r.dogru, r.yanlis, r.bos, r.anahtarsiz, r.soru, r.puan], [14, 4, 2, 0, 20, 70]);
  const d = f(r, 'yds', '2026-12-08', 'T-4821', 20);
  assert.deepEqual(d, { id: 'sb-T-4821', sinav: 'yds', soru: 20, dogru: 14, yanlis: 0, tarih: '2026-12-08', not: 'Soru bankası testi, 2 boş' });
  assert.equal(Logic.denemeDeger(d), r.puan);
});

/* ---------------------------------------------------------------- tutarlılık özelliği (kalp) */
function tutarlilikKos(turSecici, tohumlar) {
  const f = NF.fn('testtenDeneme');
  let anahtarsizli = 0, anahtarsizsiz = 0, bos = 0;
  for (let tohum = 1; tohum <= tohumlar; tohum++) {
    const m = karisim(tohum), tur = turSecici(tohum), ad = 'tohum ' + tohum + ' ' + tur + ' n=' + m.n + ' ' + JSON.stringify(m.say);
    const sonuc = Soru.puanla({ tur, sorular: m.sorular, cevap: m.cevap, anahtar: m.anahtar });
    // puanla: sayılar üretimle aynı, soru test boyu, toplam kuralı
    assert.deepEqual([sonuc.dogru, sonuc.yanlis, sonuc.bos, sonuc.anahtarsiz, sonuc.soru], [m.say.dogru, m.say.yanlis, m.say.bos, m.say.anahtarsiz, m.n], ad);
    assert.equal(sonuc.dogru + sonuc.yanlis + sonuc.bos + sonuc.anahtarsiz, sonuc.soru, ad);
    const kalan = m.n - m.say.anahtarsiz;   // bağımsız kestirim: payda = test boyu - anahtarsız (boşlar kalır)
    const kayit = f(NF.kopya(sonuc), tur, '2026-12-08', 'T-' + tohum, m.n);
    if (m.say.anahtarsiz) anahtarsizli++; else anahtarsizsiz++;
    if (m.say.bos) bos++;
    if (tur === 'yds') {
      const beklenen = kalan > 0 ? Logic.ydsPuan(m.say.dogru, kalan) : null;
      assert.equal(sonuc.puan, beklenen, 'kart puanı anahtarlı sorular üzerinden: ' + ad);
      if (kalan > 0) {
        assert.ok(kayit, 'kayıt oluşmalı: ' + ad);
        assert.equal(kayit.soru, kalan, 'kayıt soru = kalan: ' + ad);
        assert.equal(Logic.denemeDeger(kayit), beklenen, 'Deneme değeri aynı: ' + ad);
        assert.equal(Logic.denemeDeger(kayit), sonuc.puan, 'KALP: Deneme sekmesi = kart puanı: ' + ad);
        assert.equal(kayit.soru, Logic.testDenemeSorusu(sonuc, m.n), 'kayıt soru = Logic.testDenemeSorusu: ' + ad);
        assert.deepEqual(Logic.dogrula(kayit), [], 'dogrula: ' + ad);
      } else {
        assert.equal(kayit, null, 'anahtarlı soru yok: kayıt yok, kart puanı null: ' + ad);
      }
    } else {
      assert.equal(sonuc.net, Logic.alesNet(m.say.dogru, m.say.yanlis), ad);
      assert.equal(sonuc.puan, null, ad);
      if (kalan > 0) {
        assert.ok(kayit, 'ALES kaydı oluşmalı: ' + ad);
        assert.equal(kayit.soru, kalan, 'ALES kayıt soru = kalan: ' + ad);
        assert.equal(kayit.yanlis, m.say.yanlis, ad); assert.equal(kayit.dogru, m.say.dogru, ad);
        assert.equal(Logic.denemeDeger(kayit), sonuc.net, 'KALP: ALES Deneme değeri = kart neti: ' + ad);
        assert.deepEqual(Logic.dogrula(kayit), [], 'dogrula: ' + ad);
      } else assert.equal(kayit, null, ad);
    }
  }
  return { anahtarsizli, anahtarsizsiz, bos };
}

test('N8 tutarlılık özelliği YDS: 250 tohumlu rastgele karışımda Deneme değeri = kart puanı = ydsPuan(doğru, soru - anahtarsız)', () => {
  const k = tutarlilikKos(() => 'yds', 250);
  assert.ok(k.anahtarsizli >= 100 && k.anahtarsizsiz >= 20 && k.bos >= 100, 'karışım gerçekten çeşitli: ' + JSON.stringify(k));
});

test('N8 tutarlılık özelliği ALES: 250 tohumlu karışımda Deneme değeri = kart neti, kayıt soru = soru - anahtarsız (sayısal ve sözel)', () => {
  const k = tutarlilikKos((t) => (t % 2 ? 'ales-sayisal' : 'ales-sozel'), 250);
  assert.ok(k.anahtarsizli >= 100 && k.anahtarsizsiz >= 20 && k.bos >= 100, 'karışım gerçekten çeşitli: ' + JSON.stringify(k));
});

test('N8 tutarlılık: tohum seçimi her üç türü (yds, ales-sayisal, ales-sozel) 200+ karışımda dener', () => {
  const k = tutarlilikKos(turOf, 240);
  assert.ok(k.anahtarsizli > 0);
});
