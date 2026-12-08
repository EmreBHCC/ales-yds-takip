/* Gece T2: sinavAc kimlik yeniden kullanımı ve tekliKur kuyruk mantığı. */
const test = require('node:test');
const assert = require('node:assert/strict');
const SoruDepo = require('../soru-depo.js');
const Akis = require('../soru-akis.js');
const fx = require('./soru-fixture.js');

test('sinavAc: silinen sınavın kimliği, denemeler/testlerde izi kalmışsa yeniden verilmez', async () => {
  const ctx = await fx.sahteCtx(SoruDepo, {});
  const p = 'S-' + String(ctx.cihaz || 'x') + '-';
  await ctx.depo.koy('denemeler', { id: 'D-1', cevaplar: [{ soru: p + '7' }] });
  await ctx.depo.koy('testler', { id: 'T-1', sorular: [p + '9'] });
  const id = await Akis.sinavAc(ctx, { ad: 'Yeni', imza: 'yeni:1' });
  assert.equal(id, p + '10');
});

test('tekliKur: boş bankada kurulan boş kuyruk kurulu sayılmaz', async () => {
  const ctx = await fx.sahteCtx(SoruDepo, {});
  const bos = await Akis.tekliKur(ctx, { tohum: 1 });
  assert.equal(bos.sira.length, 0);
  await fx.bankaKur(Akis, ctx, { soru: 10, onayli: true });
  const m = await Akis.tekliKur(ctx, {});
  assert.ok(m.sira.length > 0);
});

test('tekliKur: kuyruktan sonra içe aktarılan sınavın soruları sona eklenir, mevcut sıra bozulmaz', async () => {
  const ctx = await fx.sahteCtx(SoruDepo, {});
  await fx.bankaKur(Akis, ctx, { soru: 10, onayli: true, imzaOnek: 'a' });
  const m1 = await Akis.tekliKur(ctx, { tohum: 5 });
  const once = m1.sira.slice();
  await fx.bankaKur(Akis, ctx, { soru: 10, onayli: true, imzaOnek: 'b' });
  const m2 = await Akis.tekliKur(ctx, {});
  assert.deepEqual(m2.sira.slice(0, once.length), once);
  assert.ok(m2.sira.length > once.length);
  assert.equal(new Set(m2.sira).size, m2.sira.length);
  const m3 = await Akis.tekliKur(ctx, {});
  assert.deepEqual(m3.sira, m2.sira);
});
