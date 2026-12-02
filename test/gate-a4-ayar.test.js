/* KAPI A4: Logic.bosluAyar ve BOSLUK_SABIT (IMPLEMENTATION.md "Dondurulan sabitler").
   Çalıştır: node --test test/gate-a4-ayar.test.js

   Sabit değerler BU DOSYADA elle yazılıdır; koddan türetilmez, kapı yeşile dönsün diye değiştirilmez.
   VARSAYIM: null ve boşluk-metin ('   ') "boş" sayılır (geçersiz). 'Infinity' geçersizdir (>50).
   VARSAYIM: iki değerden biri geçersizse İKİSİ de varsayılana döner (sözleşme: "ikisi de varsayılana").
   VARSAYIM: Parça 2 ile eklenen kip alanı bu dosyada sınanmaz (P2'de); burada yalnız taban/hedef/uyarilar. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Logic = require('../logic.js');

const SABIT = { TABAN: 3, HEDEF: 10, AYAR_MIN: 1, AYAR_MAX: 50, DOKUNMA_PX: 48 };

function ayar(ham) {
  if (typeof Logic.bosluAyar !== 'function') assert.fail('Logic.bosluAyar yok: Boşluk modu mantığı henüz yazılmadı');
  return Logic.bosluAyar(ham);
}
function varsayilanMi(s, ad) {
  assert.equal(s.taban, 3, ad + ': taban 3 olmalı');
  assert.equal(s.hedef, 10, ad + ': hedef 10 olmalı');
  assert.ok(Array.isArray(s.uyarilar) && s.uyarilar.length > 0, ad + ': boş olmayan uyarı olmalı');
  s.uyarilar.forEach(u => { assert.equal(typeof u, 'string'); assert.ok(u.trim().length > 0, ad + ': uyarı metni boş olmamalı'); });
}

test('A4: BOSLUK_SABIT değerleri sabit yazılı değerlerle aynı (3, 10, 1, 50, 48)', () => {
  assert.ok(Logic.BOSLUK_SABIT && typeof Logic.BOSLUK_SABIT === 'object', 'Logic.BOSLUK_SABIT yok');
  assert.equal(Logic.BOSLUK_SABIT.TABAN, SABIT.TABAN);
  assert.equal(Logic.BOSLUK_SABIT.HEDEF, SABIT.HEDEF);
  assert.equal(Logic.BOSLUK_SABIT.AYAR_MIN, SABIT.AYAR_MIN);
  assert.equal(Logic.BOSLUK_SABIT.AYAR_MAX, SABIT.AYAR_MAX);
  assert.equal(Logic.BOSLUK_SABIT.DOKUNMA_PX, SABIT.DOKUNMA_PX);
});

test('A4: geçerli değerler olduğu gibi, uyarısız', () => {
  [[3, 10], ['5', '12'], [1, 50], ['1', '50'], [7, 7], [1, 1], [50, 50], [2, 3], ['3', 10], [10, '10']].forEach(([t, h]) => {
    const s = ayar({ taban: t, hedef: h });
    assert.equal(s.taban, Number(t), JSON.stringify([t, h]));
    assert.equal(s.hedef, Number(h), JSON.stringify([t, h]));
    assert.equal(typeof s.taban, 'number');
    assert.equal(typeof s.hedef, 'number');
    assert.deepEqual(s.uyarilar, [], JSON.stringify([t, h]) + ' için uyarı olmamalı');
  });
});

test('A4: geçersiz taban → 3/10 + uyarı (boş, undefined, null, NaN, 0, negatif, 51, ondalık, metin, sonsuz)', () => {
  ['', '   ', undefined, null, NaN, 0, '0', -1, '-5', 51, '51', 2.5, '2.5', 'abc', Infinity, 1000].forEach((g) => {
    varsayilanMi(ayar({ taban: g, hedef: 10 }), 'taban=' + String(g));
  });
});

test('A4: geçersiz hedef → 3/10 + uyarı', () => {
  ['', '   ', undefined, null, NaN, 0, '0', -1, '-5', 51, '51', 2.5, '2.5', 'abc', Infinity, 1000].forEach((g) => {
    varsayilanMi(ayar({ taban: 3, hedef: g }), 'hedef=' + String(g));
  });
});

test('A4: geçerli biri geçersiz diğerini varsayılana indirir (ikisi birlikte)', () => {
  varsayilanMi(ayar({ taban: 7, hedef: 'abc' }), 'taban 7 geçerli, hedef abc');
  varsayilanMi(ayar({ taban: 'abc', hedef: 20 }), 'taban abc, hedef 20 geçerli');
  varsayilanMi(ayar({ taban: 0, hedef: 0 }), 'ikisi 0');
});

test('A4: taban > hedef → 3/10 + uyarı; taban = hedef geçerli', () => {
  varsayilanMi(ayar({ taban: 11, hedef: 10 }), '11>10');
  varsayilanMi(ayar({ taban: '8', hedef: '4' }), '8>4');
  varsayilanMi(ayar({ taban: 50, hedef: 49 }), '50>49');
  assert.deepEqual(ayar({ taban: 4, hedef: 4 }).uyarilar, []);
});

test('A4: ham tümüyle eksik (undefined, null, {}, [], metin, sayı): istisna yok, varsayılan + uyarı', () => {
  [undefined, null, {}, [], 'x', 5, true, { taban: undefined, hedef: undefined }].forEach((g) => {
    let s;
    assert.doesNotThrow(() => { s = ayar(g); }, 'ham=' + JSON.stringify(g));
    varsayilanMi(s, 'ham=' + JSON.stringify(g));
  });
  assert.doesNotThrow(() => Logic.bosluAyar());
});

test('A4: girdi nesnesi değişmez', () => {
  const g = { taban: '5', hedef: '12' };
  ayar(g);
  assert.deepEqual(g, { taban: '5', hedef: '12' });
  const b = { taban: 'x', hedef: 'y' };
  ayar(b);
  assert.deepEqual(b, { taban: 'x', hedef: 'y' });
});
