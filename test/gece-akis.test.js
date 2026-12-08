/* Gece incelemesi: soru-akis.js ve soru.js kayıt mantığı. */
const test = require('node:test');
const assert = require('node:assert/strict');
const SoruDepo = require('../soru-depo.js');
const Akis = require('../soru-akis.js');
const Soru = require('../soru.js');
const fx = require('./soru-fixture.js');

test('aynı test için cevaplar başka günde yeniden yüklenince çalışma kaydının günü kaymaz (üzerine yazılır, ilk günün sayımı silinmez)', async () => {
  const ctx0 = await fx.sahteCtx(SoruDepo, { bugun: '2026-12-10' });
  const [sid] = await fx.bankaKur(Akis, ctx0, { soru: 10, onayli: true });
  const t = await Akis.testHazirla(ctx0, { sayi: 5, filtre: {}, tohum: 3, kip: 'pdf' });
  assert.ok(!t.hata);
  await Akis.testCevapYukle(ctx0, t.id, 'ABCDE');
  const ilk = ctx0.durum().soruKayit.find((k) => k.id === 'sb-' + t.id);
  assert.equal(ilk.tarih, '2026-12-10');
  // beş gün sonra düzeltilmiş cevaplar
  const ctx1 = Object.assign({}, ctx0, { bugun: () => '2026-12-15' });
  const r = await Akis.testCevapYukle(ctx1, t.id, 'ABCDA');
  assert.equal(r.guncellendi, true);
  const l = ctx0.durum().soruKayit.filter((k) => k.id === 'sb-' + t.id);
  assert.equal(l.length, 1, 'çift sayım yok');
  assert.equal(l[0].tarih, '2026-12-10', 'ilk çözüm günü korunmalı');
  assert.ok(sid);
});

test('Soru.kayitUret: test kaydı üzerine yazılırken ilk tarih korunur', () => {
  let d = { soruKayit: [] };
  d = Soru.kayitUret(d, { tur: 'test', tarih: '2026-12-10', alan: 'yds', konu: '', soru: 5, testId: 'T-1234' }, 10);
  d = Soru.kayitUret(d, { tur: 'test', tarih: '2026-12-15', alan: 'yds', konu: '', soru: 4, testId: 'T-1234' }, 20);
  assert.equal(d.soruKayit.length, 1);
  assert.equal(d.soruKayit[0].soru, 4);
  assert.equal(d.soruKayit[0].tarih, '2026-12-10');
});

test('aynı imzayla yeniden açılan sınavda düzeltilen tür ve beklenen soru sayısı yok sayılmaz', async () => {
  const ctx = await fx.sahteCtx(SoruDepo, {});
  const a = await Akis.sinavAc(ctx, { ad: 'Deneme', tur: 'yds', imza: 'd.pdf:1:1|Deneme', kaynak: 'pdf', sayfaSayisi: 10, beklenen: 80 });
  const b = await Akis.sinavAc(ctx, { ad: 'Deneme', tur: 'ales-sayisal', imza: 'd.pdf:1:1|Deneme', kaynak: 'pdf', sayfaSayisi: 10, beklenen: 50 });
  assert.equal(a, b, 'aynı sınav sürdürülür');
  const s = await ctx.depo.al('sinavlar', a);
  assert.equal(s.tur, 'ales-sayisal');
  assert.equal(s.beklenen, 50);
});
