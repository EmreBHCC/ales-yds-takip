/* Ek alma: "N kelime daha al" düğmesinin mantığı (havuzAl 4. parametre ek = true).
   Çalıştır: node --test test/ek-alma.test.js
   Ölçülen: otomatik alma kotayı aşmaz (H3 korunur); ek alma bugüne bir kota daha ekler, kez kez basılabilir; duraklat ve eşik engeller;
   ertesi gün kota yine tek kotadır (telafi yok); havuz boşsa alınan 0; girdi durumu bozulmaz. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./havuz-fixture.js');

const BG = '2026-12-10', SIMDI = Date.UTC(2026, 11, 10, 9, 0, 0), BG2 = '2026-12-11';
const kur = (ek) => fx.durumBos(Object.assign({ havuz: [fx.havuzGrubu(1000, 0, 100)], kelime: [] }, ek || {}));
const bugunKart = (d, bg) => d.kelime.filter(k => k.giris === bg);

test('ek alma: kota dolduktan sonra bir kota daha alır; otomatik alma hâlâ 0', () => {
  const al = fx.fn('havuzAl');
  const a = al(kur(), BG, SIMDI);
  assert.equal(a.alinan, 10);
  assert.equal(al(a.durum, BG, SIMDI).alinan, 0, 'otomatik alma kotayı aşmamalı');
  const e = al(a.durum, BG, SIMDI, true);
  assert.equal(e.alinan, 10);
  assert.equal(e.neden, 'alindi');
  assert.equal(bugunKart(e.durum, BG).length, 20);
  assert.equal(fx.fn('havuzSayisi')(e.durum), 80);
  assert.equal(al(e.durum, BG, SIMDI).alinan, 0, 'ek sonrası otomatik alma yine 0 (açılışta 30 olmamalı)');
  const e2 = al(e.durum, BG, SIMDI, true);
  assert.equal(e2.alinan, 10);
  assert.equal(bugunKart(e2.durum, BG).length, 30);
});

test('ek alma: yinelenmeyen kart, havuz sırası korunur, girdi bozulmaz', () => {
  const al = fx.fn('havuzAl');
  const a = al(kur(), BG, SIMDI), once = fx.kopya(a.durum);
  const e = al(a.durum, BG, SIMDI, true);
  assert.deepEqual(a.durum, once, 'girdi durum değişmemeli');
  const idler = e.durum.kelime.map(k => k.id);
  assert.equal(new Set(idler).size, idler.length, 'kart kimlikleri benzersiz');
  assert.ok(e.durum.kelime.slice(10).every(k => k.kutu === 0 && k.sonraki === BG && k.giris === BG));
});

test('ek alma: ertesi gün kota yine tek kota (telafi yok)', () => {
  const al = fx.fn('havuzAl');
  const e = al(al(kur(), BG, SIMDI).durum, BG, SIMDI, true).durum; // bugün 20
  const y = al(e, BG2, SIMDI + 864e5);
  assert.equal(y.alinan, 10);
  assert.equal(bugunKart(y.durum, BG2).length, 10);
});

test('ek alma: duraklat (kota 0) ve eşik engeller', () => {
  const al = fx.fn('havuzAl');
  const dur = kur({ ayar: { havuz: { kota: 0, esik: 40 } } });
  assert.equal(al(dur, BG, SIMDI, true).alinan, 0);
  assert.equal(al(dur, BG, SIMDI, true).neden, 'duraklat');
  const yigin = kur({ kelime: fx.kartlar(45, { sonraki: '2020-01-01' }) });
  const r = al(yigin, BG, SIMDI, true);
  assert.equal(r.alinan, 0);
  assert.equal(r.neden, 'esik');
  assert.equal(r.durum, yigin, 'alınmazsa aynı nesne');
});

test('ek alma: havuz boşsa alınan 0; havuz 4 kelimeyse 4 alır', () => {
  const al = fx.fn('havuzAl');
  assert.equal(al(kur({ havuz: [] }), BG, SIMDI, true).alinan, 0);
  const az = al(al(kur({ havuz: [fx.havuzGrubu(1000, 0, 14)] }), BG, SIMDI).durum, BG, SIMDI, true);
  assert.equal(az.alinan, 4);
  assert.equal(fx.fn('havuzSayisi')(az.durum), 0);
});
