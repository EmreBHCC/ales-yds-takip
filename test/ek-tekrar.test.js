/* Boşluk "bildiklerimi / bilemediklerimi tekrar et" ayrı listeler.
   Çalıştır: node --test test/ek-tekrar.test.js
   Ölçülen: bosluKuyruk.ekstraBildi yalnız sıra bitince, bugün cevaplanıp bilinen (son=bugün, kutu>0, son cevap emin değil) kartları verir;
   ekstra (bilemediklerim) değişmez; bilinen kartı tekrar "Biliyordum" aynı gün ikinci terfi vermez, "Bilmiyordum" kutuyu sıfırlar. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./havuz-fixture.js');

const BG = '2026-12-10', SIMDI = Date.UTC(2026, 11, 10, 9, 0, 0);
const depoKur = (d) => { let s = d; return { oku: () => s, yaz: (y) => { s = y; } }; };
const kart = (id, ek) => Object.assign({ id, en: id, tr: id + ' tr', ornek: '', kutu: 0, sonraki: '2099-01-01', son: BG }, ek || {});
const durum = (kelime, bosluk) => fx.durumBos({ kelime, bosluk: bosluk || [] });
const L = () => fx.mantik();
const ogeBildi = (k, d) => L().bosluKuyruk(d, BG).ekstraBildi.find(o => o.id === k);

test('ekstraBildi: yalnız bugün cevaplanıp bilinenler; bilemediklerim ayrı kalır', () => {
  const d = durum([kart('b1', { kutu: 1 }), kart('b2', { kutu: 3 }), kart('u1', { kutu: 0 }), kart('eski', { kutu: 2, son: '2026-12-09' })]);
  const k = L().bosluKuyruk(d, BG);
  assert.equal(k.durum, 'bitti');
  assert.deepEqual(k.ekstraBildi.map(o => o.id), ['b1', 'b2']);
  assert.deepEqual(k.ekstra.map(o => o.id), ['u1']);
  k.ekstraBildi.forEach(o => { assert.equal(o.ekstra, true); assert.equal(o.ekstraTur, 'bildi'); assert.equal(o.tur, 'kart'); });
});

test('ekstraBildi: sıra bitmemişse boş; bugünkü son cevabı "emin" olan sayılmaz', () => {
  const bekleyen = durum([kart('v', { sonraki: '2020-01-01', son: undefined }), kart('b1', { kutu: 1 })]);
  assert.deepEqual(L().bosluKuyruk(bekleyen, BG).ekstraBildi, []);
  const emin = durum([kart('e1', { kutu: 2 })], [{ id: 'b-1-k-e1', tarih: BG, t: 1, tur: 'kart', ref: 'e1', sonuc: 'emin', guncel: 1 }]);
  assert.deepEqual(L().bosluKuyruk(emin, BG).ekstraBildi, []);
});

test('bilinen kartı tekrar "Biliyordum": kutu aynı kalır, kayıt yazılır; ikinci dokunuş uygulanmaz', () => {
  const depo = depoKur(durum([kart('b1', { kutu: 2, sonraki: '2026-12-12' })]));
  const oge = ogeBildi('b1', depo.oku());
  const r = L().bosluCevapla(depo, oge, 'bildi', BG, SIMDI);
  assert.equal(r.uygulandi, true);
  assert.equal(depo.oku().kelime[0].kutu, 2, 'ikinci terfi yok');
  assert.equal(depo.oku().kelime[0].sonraki, '2026-12-12', 'vade değişmez');
  assert.equal(depo.oku().bosluk.length, 1);
  assert.equal(L().bosluCevapla(depo, oge, 'bildi', BG, SIMDI + 1).uygulandi, false, 'çift dokunuş koruması');
  assert.equal(depo.oku().bosluk.length, 1);
});

test('bilinen kartı tekrar "Bilmiyordum": kutu 0, bilemediklerim listesine geçer', () => {
  const depo = depoKur(durum([kart('b1', { kutu: 2, sonraki: '2026-12-12' })]));
  assert.equal(L().bosluCevapla(depo, ogeBildi('b1', depo.oku()), 'bilemedi', BG, SIMDI).uygulandi, true);
  assert.equal(depo.oku().kelime[0].kutu, 0);
  const k = L().bosluKuyruk(depo.oku(), BG);
  assert.deepEqual(k.ekstra.map(o => o.id), ['b1']);
  assert.deepEqual(k.ekstraBildi, []);
});

test('bilemediklerim tekrarında "Biliyordum" hâlâ terfi verir (eski davranış korunur)', () => {
  const depo = depoKur(durum([kart('u1', { kutu: 0 })]));
  const oge = L().bosluKuyruk(depo.oku(), BG).ekstra[0];
  assert.equal(L().bosluCevapla(depo, oge, 'bildi', BG, SIMDI).uygulandi, true);
  assert.equal(depo.oku().kelime[0].kutu, 1);
});

test('bildiEkstra geçersizleşirse (kutu 0) uygulanmaz', () => {
  const depo = depoKur(durum([kart('b1', { kutu: 2 })]));
  const oge = ogeBildi('b1', depo.oku());
  const d2 = depo.oku(); d2.kelime[0].kutu = 0; depo.yaz(d2);
  assert.equal(L().bosluCevapla(depo, oge, 'bildi', BG, SIMDI).uygulandi, false);
});
