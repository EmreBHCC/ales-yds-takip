/* KAPI P2: dört şıklı anlam seçme (IMPLEMENTATION.md "PARÇA 2 SÖZLEŞMESİ", F1) ve bosluAyar kip doğrulaması.
   Çalıştır: node --test test/gate-p2-anlam-siklari.test.js

   Sözleşme: kartKipi(durum, kart, kip, rnd) → null ya da {kip:'anlam', soru, secenekler:[4], dogru:0..3}.
   anlam şartı: destede (kart dahil) tr metni birbirinden farklı ≥4 kart. rnd: 0≤x<1 işlevi; aynı rnd aynı sonuç.
   VARSAYIM: anlam'da soru metni kartın en'ini içerir; doğru şık = kartın tr'si; yanlışlar destedeki BAŞKA kartların tr'leridir ve
             doğru tr'den ve birbirinden farklıdır.
   VARSAYIM: rnd gerçekten kullanılır: farklı tohumlarla doğru şıkkın konumu en az iki değer alır.
   VARSAYIM: kip 'klasik', bilinmeyen kip ya da eksik kip için kartKipi null döner; kart/durum eksikse istisna yok (null).
   VARSAYIM: bosluAyar'da kip eksik (undefined) → 'klasik' ve uyarı YOK (A4'teki {taban,hedef} girdisi uyarısız kalmalı);
             geçersiz kip ('foo', 5, 'ANLAM', {}) → 'klasik' + boş olmayan uyarı; geçerli taban/hedef bu durumda korunur. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Logic = require('../logic.js');

function fn(ad) {
  if (typeof Logic[ad] !== 'function') assert.fail('Logic.' + ad + ' yok: Parça 2 (anlam şıkları) henüz yazılmadı');
  return Logic[ad];
}
/* Belirleyici sözde-rastgele üreteç (LCG); her çağrıda aynı tohumla aynı dizi. */
function tohumlu(t) { let x = t >>> 0; return function () { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; }; }
const kart = (i, ek) => Object.assign({ id: 'k' + i, en: 'word' + i, tr: 'karşılık' + i, ornek: '', kutu: 0, sonraki: '2026-11-01' }, ek || {});
const deste = (n, ek) => { const a = []; for (let i = 1; i <= n; i++) a.push(kart(i, ek && ek(i))); return a; };
const durumKur = (kelime) => ({ v: 1, kelime: kelime, hata: [], bosluk: [], ayar: { tarihler: [] }, calisma: [], deneme: [], konu: {} });

test('P2: Logic.kartKipi var', () => { fn('kartKipi'); });

test('P2: anlam: 4 benzersiz şık, doğru index kartın tr\'sini gösterir, yanlışlar başka kartların tr\'si', () => {
  const kartlar = deste(8);
  const d = durumKur(kartlar);
  const tumTr = new Set(kartlar.map(k => k.tr));
  for (let tohum = 1; tohum <= 25; tohum++) {
    const k = kartlar[tohum % kartlar.length];
    const s = fn('kartKipi')(d, k, 'anlam', tohumlu(tohum));
    assert.ok(s && typeof s === 'object', 'anlam kipi üretilmeli');
    assert.equal(s.kip, 'anlam');
    assert.equal(typeof s.soru, 'string');
    assert.ok(s.soru.includes(k.en), 'soru kartın en\'ini içermeli: ' + s.soru);
    assert.ok(Array.isArray(s.secenekler) && s.secenekler.length === 4, '4 şık olmalı');
    assert.equal(new Set(s.secenekler).size, 4, 'şıklar benzersiz');
    assert.ok(Number.isInteger(s.dogru) && s.dogru >= 0 && s.dogru <= 3, 'dogru 0..3 tamsayı');
    assert.equal(s.secenekler[s.dogru], k.tr, 'doğru şık kartın tr\'si');
    s.secenekler.forEach((x, i) => { assert.equal(typeof x, 'string'); assert.ok(tumTr.has(x), 'şık destede olan bir tr olmalı: ' + x); if (i !== s.dogru) assert.notEqual(x, k.tr); });
  }
});

test('P2: tam 4 farklı tr olan destede de çalışır; hepsi şık olur', () => {
  const kartlar = deste(4);
  const s = fn('kartKipi')(durumKur(kartlar), kartlar[0], 'anlam', tohumlu(7));
  assert.ok(s);
  assert.deepEqual(s.secenekler.slice().sort(), kartlar.map(k => k.tr).sort());
});

test('P2: 4\'ten az FARKLI tr varsa null (3 kart; 5 kart ama 3 farklı tr)', () => {
  const uc = deste(3);
  assert.equal(fn('kartKipi')(durumKur(uc), uc[0], 'anlam', tohumlu(1)), null, '3 kart');
  const tekrar = deste(5, (i) => ({ tr: 'ortak' + (i % 3) }));
  assert.equal(new Set(tekrar.map(k => k.tr)).size, 3);
  assert.equal(fn('kartKipi')(durumKur(tekrar), tekrar[0], 'anlam', tohumlu(1)), null, '5 kart, 3 farklı tr');
  assert.equal(fn('kartKipi')(durumKur([]), kart(1), 'anlam', tohumlu(1)), null, 'boş deste');
});

test('P2: tr tekrarı olsa da 4+ farklı tr varsa şıklar yine benzersiz', () => {
  const kartlar = deste(6, (i) => ({ tr: 'tr' + (i <= 2 ? 1 : i) })); // k1,k2 aynı tr; farklı tr sayısı 5
  assert.equal(new Set(kartlar.map(k => k.tr)).size, 5);
  for (let t = 1; t <= 15; t++) {
    const s = fn('kartKipi')(durumKur(kartlar), kartlar[0], 'anlam', tohumlu(t));
    assert.ok(s);
    assert.equal(new Set(s.secenekler).size, 4, 'benzersiz şıklar');
    assert.equal(s.secenekler[s.dogru], 'tr1');
  }
});

test('P2: rnd belirleyici: aynı rnd aynı sonucu verir; farklı tohum doğru şıkkın konumunu değiştirir', () => {
  const kartlar = deste(8);
  const d = durumKur(kartlar);
  const a = fn('kartKipi')(d, kartlar[2], 'anlam', tohumlu(42));
  const b = fn('kartKipi')(d, kartlar[2], 'anlam', tohumlu(42));
  assert.deepEqual(a, b, 'aynı rnd aynı sonuç');
  const konumlar = new Set();
  for (let t = 1; t <= 40; t++) konumlar.add(fn('kartKipi')(d, kartlar[2], 'anlam', tohumlu(t)).dogru);
  assert.ok(konumlar.size >= 2, 'doğru şıkkın konumu sabit kalmamalı (rnd kullanılmalı); görülen: ' + [...konumlar]);
});

test('P2: uç rnd değerleri (0 ve 0.9999999) geçerli sonuç verir, istisna yok', () => {
  const kartlar = deste(6);
  [() => 0, () => 0.9999999, () => 0.5].forEach((r) => {
    let s;
    assert.doesNotThrow(() => { s = fn('kartKipi')(durumKur(kartlar), kartlar[1], 'anlam', r); });
    assert.ok(s);
    assert.equal(new Set(s.secenekler).size, 4);
    assert.equal(s.secenekler[s.dogru], kartlar[1].tr);
  });
});

test('P2: rnd verilmezse (Math.random) yine geçerli sonuç', () => {
  const kartlar = deste(6);
  const s = fn('kartKipi')(durumKur(kartlar), kartlar[0], 'anlam');
  assert.ok(s);
  assert.equal(s.secenekler[s.dogru], kartlar[0].tr);
});

test('P2: klasik, bilinmeyen ve eksik kip → null', () => {
  const kartlar = deste(8);
  const d = durumKur(kartlar);
  ['klasik', 'foo', '', undefined, null, 'ANLAM'].forEach(k => assert.equal(fn('kartKipi')(d, kartlar[0], k, tohumlu(1)), null, 'kip=' + String(k)));
});

test('P2: kartKipi girdiyi değiştirmez ve eksik girdide istisna atmaz', () => {
  const kartlar = deste(6);
  const d = durumKur(kartlar);
  const once = JSON.stringify(d);
  fn('kartKipi')(d, kartlar[0], 'anlam', tohumlu(3));
  assert.equal(JSON.stringify(d), once);
  assert.doesNotThrow(() => fn('kartKipi')({}, kartlar[0], 'anlam', tohumlu(1)));
  assert.doesNotThrow(() => fn('kartKipi')(undefined, undefined, 'anlam', tohumlu(1)));
  assert.doesNotThrow(() => fn('kartKipi')(d, undefined, 'anlam', tohumlu(1)));
});

test('P2: bosluAyar kip: geçerli değerler olduğu gibi, uyarısız', () => {
  ['klasik', 'anlam', 'cumle'].forEach((k) => {
    const s = fn('bosluAyar')({ taban: 3, hedef: 10, kip: k });
    assert.equal(s.kip, k);
    assert.deepEqual(s.uyarilar, []);
    assert.equal(s.taban, 3); assert.equal(s.hedef, 10);
  });
});

test('P2: bosluAyar kip eksikse klasik, uyarı yok', () => {
  const s = fn('bosluAyar')({ taban: 5, hedef: 12 });
  assert.equal(s.kip, 'klasik');
  assert.deepEqual(s.uyarilar, []);
  assert.equal(fn('bosluAyar')(undefined).kip, 'klasik');
});

test('P2: bosluAyar geçersiz kip → klasik + uyarı (taban/hedef korunur), istisna yok', () => {
  ['foo', 'ANLAM', 5, {}, [], true].forEach((g) => {
    let s;
    assert.doesNotThrow(() => { s = fn('bosluAyar')({ taban: 5, hedef: 12, kip: g }); });
    assert.equal(s.kip, 'klasik', 'kip=' + JSON.stringify(g));
    assert.ok(Array.isArray(s.uyarilar) && s.uyarilar.length > 0 && s.uyarilar.every(u => typeof u === 'string' && u.trim().length > 0), 'uyarı olmalı: ' + JSON.stringify(g));
    assert.equal(s.taban, 5); assert.equal(s.hedef, 12);
  });
});
