/* KAPI H6: ayar doğrulama ve HAVUZ_SABIT (IMPLEMENTATION.md "Dondurulan sabitler", havuzAyar, HK5).
   Çalıştır: node --test test/gate-h6-ayar.test.js

   Ölçülen: KOTA için boş, negatif, 51, "abc"; ESİK için 0, 501, boş (ve ondalık, NaN, null, undefined) → o alan varsayılana (10 / 40) döner ve
   uyarı üretir; geçerli kardeş alan korunur (alanlar bağımsız); KOTA 0 geçerlidir ve alma duraksar; bozuk KAYITLI ayar alma yolunda
   kullanıcıyı kilitlemez (alan varsayılanla çalışır). HAVUZ_SABIT dondurulmuştur ve değerleri bu dosyadaki sabit yazılı değerlerle aynıdır.
   İHLALDE: geçersiz değer sessizce kabul edilir ya da NaN/negatif kota alma kodunu bozar; geçerli kota geçersiz eşik yüzünden kaybolur;
            ayar bozukken uygulama kota ve eşiği anlamsız değerlerle kullanır (alma durur/kilitlenir).
   Sentetik veri: test/havuz-fixture.js.

   VARSAYIM: geçerli = tam sayı ya da tam sayı metni, aralıkta (KOTA 0..50, ESİK 1..500). Ondalık ('2.5', 2.5), Infinity, NaN, null, undefined, '' geçersiz.
   VARSAYIM: tek alan geçersizse tam 1 uyarı; iki alan da geçersizse (ikisi de tanımlı) 2 uyarı; `ham` nesne değilse ya da iki alan da yoksa tam 1 uyarı.
   VARSAYIM: uyarı metni boş olmayan dizgedir (içeriği sınanmaz). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./havuz-fixture.js');

const SABIT = { KOTA: 10, KOTA_MIN: 0, KOTA_MAX: 50, ESIK: 40, ESIK_MIN: 1, ESIK_MAX: 500, SENKRON_UST_BAYT: 3145728, DOKUNMA_PX: 48, ILK_CIZIM_MS: 1000 };
const BG = '2026-12-10';
const SIMDI = Date.UTC(2026, 11, 10, 9, 0, 0);

function uyariTam(s, adet, ad) {
  assert.ok(Array.isArray(s.uyarilar), ad + ': uyarilar dizi olmalı');
  assert.equal(s.uyarilar.length, adet, ad + ': uyarı sayısı');
  s.uyarilar.forEach(u => { assert.equal(typeof u, 'string'); assert.ok(u.trim().length > 0, ad + ': uyarı metni boş olmamalı'); });
}

test('H6: HAVUZ_SABIT dondurulmuş ve değerleri sabit yazılı değerlerle aynı', () => {
  const S = fx.mantik().HAVUZ_SABIT;
  assert.ok(S && typeof S === 'object', 'Logic.HAVUZ_SABIT is not an object: henüz yazılmadı');
  assert.equal(Object.isFrozen(S), true, 'Object.freeze edilmiş olmalı');
  Object.keys(SABIT).forEach(k => assert.equal(S[k], SABIT[k], 'HAVUZ_SABIT.' + k));
  let degisti = false;
  try { S.KOTA = 99; degisti = S.KOTA === 99; } catch (e) { degisti = false; }
  assert.equal(degisti, false, 'dondurulmuş sabit değiştirilememeli');
});

test('H6: geçerli değerler olduğu gibi, uyarısız (kota 0 dahil)', () => {
  const ayar = fx.fn('havuzAyar');
  [[10, 40], ['5', '12'], [0, 1], ['0', '500'], [50, 500], [1, 1], [25, '250'], ['10', 40]].forEach(([k, e]) => {
    const s = ayar({ kota: k, esik: e });
    assert.equal(s.kota, Number(k), JSON.stringify([k, e]));
    assert.equal(s.esik, Number(e), JSON.stringify([k, e]));
    assert.equal(typeof s.kota, 'number'); assert.equal(typeof s.esik, 'number');
    assert.deepEqual(s.uyarilar, [], JSON.stringify([k, e]) + ' için uyarı olmamalı');
  });
});

test('H6: geçersiz KOTA → 10 + uyarı; geçerli ESİK korunur', () => {
  const ayar = fx.fn('havuzAyar');
  ['', '   ', undefined, null, NaN, -1, '-5', 51, '51', 2.5, '2.5', 'abc', Infinity, 1000].forEach((g) => {
    const s = ayar({ kota: g, esik: 25 });
    assert.equal(s.kota, 10, 'kota=' + String(g));
    assert.equal(s.esik, 25, 'kota=' + String(g) + ': geçerli eşik korunmalı');
    uyariTam(s, 1, 'kota=' + String(g));
  });
});

test('H6: geçersiz ESİK → 40 + uyarı; geçerli KOTA korunur', () => {
  const ayar = fx.fn('havuzAyar');
  ['', '   ', undefined, null, NaN, 0, '0', -1, 501, '501', 2.5, '2.5', 'abc', Infinity, 100000].forEach((g) => {
    const s = ayar({ kota: 7, esik: g });
    assert.equal(s.esik, 40, 'esik=' + String(g));
    assert.equal(s.kota, 7, 'esik=' + String(g) + ': geçerli kota korunmalı');
    uyariTam(s, 1, 'esik=' + String(g));
  });
  const s0 = ayar({ kota: 0, esik: 'abc' });
  assert.equal(s0.kota, 0, 'kota 0 (duraklat) geçersiz eşik yüzünden kaybolmaz');
  assert.equal(s0.esik, 40);
});

test('H6: iki alan da geçersiz → 10 / 40 ve iki uyarı', () => {
  const s = fx.fn('havuzAyar')({ kota: 'abc', esik: 'xyz' });
  assert.equal(s.kota, 10); assert.equal(s.esik, 40); uyariTam(s, 2, 'ikisi geçersiz');
  const t = fx.fn('havuzAyar')({ kota: -3, esik: 0 });
  assert.equal(t.kota, 10); assert.equal(t.esik, 40); uyariTam(t, 2, 'kota -3, esik 0');
});

test('H6: ham tümüyle eksik (undefined, null, {}, [], metin, sayı): istisna yok, 10 / 40 + tek uyarı', () => {
  const ayar = fx.fn('havuzAyar');
  [undefined, null, {}, [], 'x', 5, true, { kota: undefined, esik: undefined }].forEach((g) => {
    let s;
    assert.doesNotThrow(() => { s = ayar(g); }, 'ham=' + JSON.stringify(g));
    assert.equal(s.kota, 10); assert.equal(s.esik, 40); uyariTam(s, 1, 'ham=' + JSON.stringify(g));
  });
  assert.doesNotThrow(() => fx.mantik().havuzAyar());
});

test('H6: girdi nesnesi değişmez', () => {
  const ayar = fx.fn('havuzAyar');
  const a = { kota: '5', esik: '12' }, b = { kota: 'x', esik: 'y' };
  ayar(a); ayar(b);
  assert.deepEqual(a, { kota: '5', esik: '12' });
  assert.deepEqual(b, { kota: 'x', esik: 'y' });
});

test('H6: kota 0 geçerlidir ve alma duraksar (neden duraklat, kart yok, aynı nesne)', () => {
  const d = fx.durumBos({ havuz: [fx.havuzGrubu(1000, 0, 50)], ayar: Object.assign({}, fx.durumBos().ayar, { havuz: { kota: 0, esik: 40 } }) });
  const r = fx.fn('havuzAl')(d, BG, SIMDI);
  assert.equal(r.alinan, 0); assert.equal(r.neden, 'duraklat'); assert.equal(r.durum, d);
  assert.equal(fx.fn('havuzKota')(d, BG).kota, 0);
});

test('H6: bozuk kayıtlı ayar kullanıcıyı kilitlemez: alma alan başına varsayılanla sürer', () => {
  const al = fx.fn('havuzAl');
  const kur = (havuzAyari, bekleyen) => fx.durumBos({
    havuz: [fx.havuzGrubu(1000, 0, 50)], kelime: fx.kartlar(bekleyen || 0),
    ayar: Object.assign({}, fx.durumBos().ayar, havuzAyari === undefined ? {} : { havuz: havuzAyari })
  });
  assert.equal(al(kur(undefined), BG, SIMDI).alinan, 10, 'ayar.havuz yok → 10/40');
  assert.equal(al(kur('garip'), BG, SIMDI).alinan, 10, 'ayar.havuz nesne değil → 10/40');
  assert.equal(al(kur({ kota: 'abc', esik: 40 }), BG, SIMDI).alinan, 10, 'kota bozuk → 10');
  assert.equal(al(kur({ kota: -5, esik: 500 }, 300), BG, SIMDI).alinan, 10, 'kota -5 → 10, esik 500 korunur (300 bekleyen eşik altı)');
  assert.equal(al(kur({ kota: 'abc', esik: 7 }, 3), BG, SIMDI).alinan, 10, 'kota bozuk, esik 7 geçerli: 3 bekleyen alır');
  assert.equal(al(kur({ kota: 'abc', esik: 7 }, 8), BG, SIMDI).neden, 'esik', 'bozuk kotaya rağmen geçerli esik 7 uygulanır');
  assert.equal(al(kur({ kota: 4, esik: 'abc' }, 41), BG, SIMDI).neden, 'esik', 'esik bozuk → 40; 41 bekleyen alma yok');
  assert.equal(al(kur({ kota: 4, esik: 'abc' }, 40), BG, SIMDI).alinan, 4, 'geçerli kota 4 korunur');
});
