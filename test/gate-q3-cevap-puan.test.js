/* KAPI Q3: cevap ayrıştırıcı ve puan (Soru bankası; ölçülen (1): hiçbir okunmuş cevap Emre bilmeden "doğru" sayılmaz).
   Çalıştır: node --test test/gate-q3-cevap-puan.test.js
   Kural: cevapAyristir "1-A 2-C", "1.A 2.C", "1) A", "1:A", "1 A" (satır, boşluk, virgül ayraçlı), "ACEBD", "A C E B D", küçük harf, boş = X/x/-/_ biçimlerini
          okur; bozuk parça UYARI olur (tur 'bozuk') ama bütün girişi reddetmez; tekrar eden numarada sonuncusu geçerli + 'tekrar' uyarısı; sayi ile bulunan
          uyuşmazsa 'sayi-uyusmuyor' uyarısı ve yine uygulanır; hiçbir giriş istisna fırlatmaz. puanla YDS'de Logic.ydsPuan (80 soruda doğru × 1,25),
          ALES'te Logic.alesNet (doğru − yanlış/4); anahtarsız (cevap var, anahtar null) soru doğru/yanlışa girmez.
   İHLALDE: bozuk parça bütün girişi reddeder (kilit), boş cevap bir harf sayılır, puan Logic'ten farklı çıkar, anahtarsız soru yanlış sayılıp puan düşürür.
   Modül yoksa require hatası = FAIL.
   VARSAYIM: bozuk numaralı parçada ("2-Z") o numara için harfli cevap üretilmez; kaydın hiç olmaması ya da harf: null olması serbest değil yalnız harf'in dolu olmaması sınanır.
   VARSAYIM: puanla'da cevap ve anahtar büyük harf ('A'..'E') ya da null verilir. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Logic = require('../logic.js');
const Soru = require('../soru.js');
const fx = require('./soru-fixture.js');

const H = (r) => r.cevaplar.map(c => c.harf);
const uyariTurleri = (r) => r.uyarilar.map(u => u.tur);
const BES = ['A', 'C', 'E', 'B', 'D'];

test('Q3 numaralı biçimler (-, ., ), :, boşluk; boşluk/virgül/satır ayraçlı) aynı sonucu verir ve bicim "numarali"', () => {
  ['tire', 'nokta', 'parantez', 'iki-nokta', 'bosluk', 'satir', 'virgul'].forEach(b => {
    const r = Soru.cevapAyristir(fx.cevapMetni(BES, b), {});
    assert.deepEqual(r.cevaplar, BES.map((h, i) => ({ no: i + 1, harf: h })), 'biçim ' + b); assert.equal(r.bicim, 'numarali', b); assert.deepEqual(r.uyarilar, [], b);
  });
  assert.deepEqual(H(Soru.cevapAyristir('1-A 2-C 3-E', {})), ['A', 'C', 'E']);
});

test('Q3 düz biçimler: "ACEBD", "A C E B D", küçük harf; numarasız giriş 1\'den sıralanır, bicim "duz"', () => {
  ['duz', 'duz-bosluk', 'kucuk'].forEach(b => {
    const r = Soru.cevapAyristir(fx.cevapMetni(BES, b), {});
    assert.deepEqual(r.cevaplar, BES.map((h, i) => ({ no: i + 1, harf: h })), b); assert.equal(r.bicim, 'duz', b);
  });
  assert.deepEqual(H(Soru.cevapAyristir('1-a 2-c 3-e', {})), ['A', 'C', 'E'], 'numaralı küçük harf');
  assert.equal(Soru.cevapAyristir('aceb d', {}).cevaplar.length, 5);
});

test('Q3 boş cevap: X, x, -, _ hem düz hem numaralı biçimde null harf olur (bir harf sayılmaz, uyarı değil)', () => {
  assert.deepEqual(H(Soru.cevapAyristir('AXCx_-', {})), ['A', null, 'C', null, null, null]);
  assert.deepEqual(H(Soru.cevapAyristir('A X C - E', {})), ['A', null, 'C', null, 'E']);
  const r = Soru.cevapAyristir('1-A 2-X 3-C 4-x 5-_ 6-- 7-E', {});
  assert.deepEqual(r.cevaplar.map(c => [c.no, c.harf]), [[1, 'A'], [2, null], [3, 'C'], [4, null], [5, null], [6, null], [7, 'E']]); assert.deepEqual(r.uyarilar, []);
});

test('Q3 bozuk parça UYARI olur, giriş reddedilmez: geçerli parçalar uygulanır, bozuk numara harf kazanmaz', () => {
  const r = Soru.cevapAyristir('1-A 2-Z 3-C 4-B', {});
  assert.ok(uyariTurleri(r).includes('bozuk')); assert.equal(r.cevaplar.find(c => c.no === 1).harf, 'A'); assert.equal(r.cevaplar.find(c => c.no === 3).harf, 'C'); assert.equal(r.cevaplar.find(c => c.no === 4).harf, 'B');
  assert.ok(!r.cevaplar.some(c => c.harf === 'Z') && !r.cevaplar.some(c => c.no === 2 && c.harf), 'Z bir cevap olmamalı');
  r.uyarilar.forEach(u => assert.ok(typeof u.tur === 'string' && typeof u.metin === 'string' && u.metin.length > 0));
  const d = Soru.cevapAyristir('ACEBF', {});
  assert.deepEqual(d.cevaplar.slice(0, 4).map(c => c.harf), ['A', 'C', 'E', 'B']); assert.ok(uyariTurleri(d).includes('bozuk'));
  const satir = Soru.cevapAyristir('1-A\nsaçma satır\n3-C', {});
  assert.ok(uyariTurleri(satir).includes('bozuk')); assert.equal(satir.cevaplar.length >= 2, true);
});

test('Q3 tekrar eden numara: sonuncusu geçerli + "tekrar" uyarısı, numara başına tek kayıt', () => {
  const r = Soru.cevapAyristir('1-A 2-B 1-C', {});
  assert.deepEqual(r.cevaplar.filter(c => c.no === 1), [{ no: 1, harf: 'C' }]); assert.equal(r.cevaplar.length, 2); assert.ok(uyariTurleri(r).includes('tekrar'));
});

test('Q3 sayı uyuşmazlığı: uyarı + yine uygulanır; uyuşunca ya da sayi yokken uyarı yok', () => {
  const az = Soru.cevapAyristir('1-A 2-B 3-C', { sayi: 5 });
  assert.ok(uyariTurleri(az).includes('sayi-uyusmuyor')); assert.equal(az.cevaplar.length, 3);
  const fazla = Soru.cevapAyristir(fx.cevapMetni(fx.sentetikCevapAnahtari(7), 'tire'), { sayi: 5 });
  assert.ok(uyariTurleri(fazla).includes('sayi-uyusmuyor')); assert.equal(fazla.cevaplar.length, 7);
  assert.ok(!uyariTurleri(Soru.cevapAyristir('1-A 2-B 3-C', { sayi: 3 })).includes('sayi-uyusmuyor'));
  assert.ok(!uyariTurleri(Soru.cevapAyristir('1-A 2-B 3-C', {})).includes('sayi-uyusmuyor'));
  assert.ok(!uyariTurleri(Soru.cevapAyristir('1-A 2-B 3-C')).includes('sayi-uyusmuyor'), 'secenek verilmeden de çalışır');
});

test('Q3 80 soruluk gerçekçi anahtar (5 numaralı biçim + düz) birebir okunur', () => {
  const a = fx.sentetikCevapAnahtari(80);
  ['tire', 'nokta', 'satir', 'duz', 'duz-bosluk'].forEach(b => { const r = Soru.cevapAyristir(fx.cevapMetni(a, b), { sayi: 80 }); assert.deepEqual(H(r), a, b); assert.deepEqual(r.uyarilar, [], b); });
});

test('Q3 hiçbir giriş istisna fırlatmaz; boş/anlamsız metin → cevaplar [] ve düzgün biçim', () => {
  ['', '   ', '\n\n', null, undefined, 12, {}, [], '\u0000\u0001', 'zzzzzz', '1-', '-', '999-A', '1-A 1-A 1-A', '-1-A', '(((', 'A'.repeat(5000), '1-A '.repeat(2000), '😀 1-A'].forEach(g => {
    let r; assert.doesNotThrow(() => { r = Soru.cevapAyristir(g, { sayi: 80 }); }, 'giriş: ' + String(g).slice(0, 20));
    assert.ok(Array.isArray(r.cevaplar) && Array.isArray(r.uyarilar) && typeof r.bicim === 'string');
  });
  assert.deepEqual(Soru.cevapAyristir('', {}).cevaplar, []); assert.deepEqual(Soru.cevapAyristir('   ', {}).cevaplar, []);
});

/* ---- puanla ---- */
const kimlikler = (n) => Array.from({ length: n }, (_, i) => 'S1:' + (i + 1));
function puanGirdi(tur, n, dogru, yanlis) {
  const sorular = kimlikler(n), anahtar = {}, cevap = {};
  sorular.forEach((id, i) => { anahtar[id] = fx.cevapHarfi(i + 1); cevap[id] = null; });
  sorular.forEach((id, i) => { if (i < dogru) cevap[id] = anahtar[id]; else if (i < dogru + yanlis) cevap[id] = anahtar[id] === 'A' ? 'B' : 'A'; });
  return { tur, sorular, cevap, anahtar };
}
test('Q3 puanla YDS 80 soru: puan = Logic.ydsPuan = doğru × 1,25 (her doğru sayısı için), net null; yanlış puanı düşürmez', () => {
  for (let d = 0; d <= 80; d += 1) {
    const r = Soru.puanla(puanGirdi('yds', 80, d, Math.min(80 - d, 11)));
    assert.equal(r.dogru, d); assert.equal(r.puan, Logic.ydsPuan(d, 80)); assert.ok(Math.abs(r.puan - d * 1.25) <= 0.05 + 1e-9, d + ' doğru → ' + r.puan + ' (Logic 0,1 yuvarlar, 1,25 oranından en çok 0,05 sapar)'); assert.equal(r.net, null); assert.equal(r.soru, 80);
  }
  const r = Soru.puanla(puanGirdi('yds', 80, 60, 15)); assert.deepEqual([r.dogru, r.yanlis, r.bos, r.anahtarsiz, r.puan], [60, 15, 5, 0, 75]);
});

test('Q3 puanla ALES: net = Logic.alesNet = doğru − yanlış/4 (sayısal ve sözel), puan null', () => {
  [['ales-sayisal', 30, 12], ['ales-sozel', 40, 7], ['ales-sayisal', 0, 50], ['ales-sozel', 50, 0], ['ales-sayisal', 13, 3]].forEach(([tur, d, y]) => {
    const r = Soru.puanla(puanGirdi(tur, 50, d, y));
    assert.equal(r.net, Logic.alesNet(d, y)); assert.equal(r.net, d - y / 4); assert.equal(r.puan, null); assert.deepEqual([r.dogru, r.yanlis, r.bos], [d, y, 50 - d - y]);
  });
});

test('Q3 puanla: anahtarsız soru (cevap var, anahtar null) doğru/yanlışa girmez, ayrı sayılır; YDS puan paydası soru sayısı eksi anahtarsız (U9); boş = cevap null', () => {
  const g = puanGirdi('yds', 80, 40, 10);
  g.sorular.slice(60, 70).forEach(id => { g.anahtar[id] = null; g.cevap[id] = 'C'; });
  g.sorular.slice(70).forEach(id => { g.anahtar[id] = null; g.cevap[id] = null; });
  const r = Soru.puanla(g);
  assert.equal(r.anahtarsiz, 10); assert.equal(r.dogru, 40); assert.equal(r.yanlis, 10); assert.equal(r.bos, 20, '50..59 boş + 70..79 boş (anahtar yok ama cevap da yok)');
  assert.equal(r.dogru + r.yanlis + r.bos + r.anahtarsiz, r.soru); assert.equal(r.puan, Logic.ydsPuan(40, 80 - 10), 'U9: anahtarsız 10 soru paydadan düşer (eski beklenti ydsPuan(40, 80)); soru alanı yine 80');
  const a = puanGirdi('ales-sayisal', 20, 0, 0); a.sorular.forEach(id => { a.anahtar[id] = null; a.cevap[id] = 'B'; });
  const ra = Soru.puanla(a); assert.deepEqual([ra.dogru, ra.yanlis, ra.anahtarsiz, ra.net], [0, 0, 20, 0], 'anahtarsız ALES yanlış sayılıp net düşürmemeli');
});

test('Q3 puanla: boş girdi çökmez (0 soru); anahtarda olmayan kimlik ve eksik cevap anahtarı yok sayılmaz', () => {
  let r; assert.doesNotThrow(() => { r = Soru.puanla({ tur: 'yds', sorular: [], cevap: {}, anahtar: {} }); });
  assert.equal(r.soru, 0); assert.equal(r.dogru, 0);
  const t = Soru.puanla({ tur: 'yds', sorular: ['a', 'b', 'c'], cevap: { a: 'A', b: 'B' }, anahtar: { a: 'A', b: 'C', c: 'E' } });
  assert.deepEqual([t.dogru, t.yanlis, t.bos, t.soru], [1, 1, 1, 3]);
});

test('Q3 uçtan uca: cevapAyristir çıktısı puanla ile birleşince YDS puanı beklenenle aynı (yanlış + boş + doğru karışık)', () => {
  const anahtar = fx.sentetikCevapAnahtari(80), giris = anahtar.slice();
  for (let i = 0; i < 80; i += 4) giris[i] = giris[i] === 'A' ? 'B' : 'A';
  for (let i = 1; i < 80; i += 8) giris[i] = null;
  const ay = Soru.cevapAyristir(fx.cevapMetni(giris, 'tire'), { sayi: 80 });
  const sorular = kimlikler(80), cevap = {}, key = {}; sorular.forEach((id, i) => { key[id] = anahtar[i]; cevap[id] = (ay.cevaplar.find(c => c.no === i + 1) || { harf: null }).harf; });
  const r = Soru.puanla({ tur: 'yds', sorular, cevap, anahtar: key });
  const dogru = giris.filter((h, i) => h === anahtar[i]).length, bos = giris.filter(h => h === null).length;
  assert.deepEqual([r.dogru, r.bos, r.yanlis], [dogru, bos, 80 - dogru - bos]); assert.equal(r.puan, Logic.ydsPuan(dogru, 80));
});
