/* KAPI Q5: yarıda ayrılma ve kalıcılık (Soru bankası; ölçülen (2): "Ayrıldım" hiçbir sayaçta iz bırakmaz; Pazarlık edilemez 6: ceza değil).
   Çalıştır: node --test test/gate-q5-ayrildim.test.js
   Kural: tekliAyrildim HİÇBİR depo ya da durum yazımı yapmaz: durum JSON'u ve depo içeriği önce/sonra birebir aynı, soruKayit toplamı, Logic.xpHesapla ve Logic.seri aynı,
          baştaki soru başta kalır; tekliCevapla `await` bitince (kapatmadan, aynı ad'la yeniden açılan bellek depoda bile) görünür; "sekme kapat-aç" (depoyu kapat, aynı
          adla aç) kuyruk konumunu ve cevapları korur; tekliSonra kayıt yazmaz (yalnız kuyruk, meta deposu).
   İHLALDE: ayrılan soru sayılır (soruKayit/XP/seri artar), ayrılma sessizce bir şey yazar, cevap yeniden açılışta kaybolur, "sonra" cevap kaydı üretir.
   Bellek depo: SoruDepo.ac({ bellek: true, ad }); sahte ctx: test/soru-fixture.js sahteCtx (yazım sayaçlı). Modül yoksa require hatası = FAIL.
   Şef kararı: geçersiz seçim (null/boş/sayı/çok harf dahil) → { hata }, yazım yok.
   VARSAYIM: tekliSimdiki().soru nesne ya da kimlik olabilir (fx.soruId ikisini de çözer). soruKayit toplamı = kayıtların `soru` alanı toplamı. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Logic = require('../logic.js');
const SoruDepo = require('../soru-depo.js');
const Akis = require('../soru-akis.js');
const fx = require('./soru-fixture.js');

const BUGUN = '2026-12-10';
const toplam = (d) => d.soruKayit.reduce((a, k) => a + (k.soru || 0), 0);
const sayaclar = (ctx) => ({ durum: JSON.stringify(ctx.durum()), xp: Logic.xpHesapla(ctx.durum()), seri: Logic.seri(ctx.durum().calisma, BUGUN, ctx.durum().bosluk), soruKayit: toplam(ctx.durum()) });
async function kur(ek) {
  const ctx = await fx.sahteCtx(SoruDepo, Object.assign({ bugun: BUGUN }, ek || {}));
  await fx.bankaKur(Akis, ctx, { soru: 30, onayli: false });
  await Akis.tekliKur(ctx, { tohum: 7 });
  return ctx;
}
const simdi = async (ctx) => { const k = await Akis.tekliSimdiki(ctx); assert.equal(typeof k.soru, 'object', 'tekliSimdiki().soru nesne (şef kararı)'); return k.soru.id; };

test('Q5 tekliAyrildim: depo içeriği, durum JSON\'u, soruKayit toplamı, XP ve seri önce/sonra aynı; hiçbir yazım çağrısı yok; baştaki soru başta', async () => {
  const ctx = await kur(), once = { depo: await fx.depoDokum(ctx.depoHam), s: sayaclar(ctx), ilk: await simdi(ctx) };
  const depoYazim = ctx.yazimlar.depo.length, durumYazim = ctx.yazimlar.durum;
  const r = await Akis.tekliAyrildim(ctx);
  assert.ok(r && !r.hata, 'tekliAyrildim hata döndü'); assert.equal(fx.soruId(r.soru), once.ilk);
  assert.equal(ctx.yazimlar.depo.length, depoYazim, 'depo yazımı yapıldı: ' + JSON.stringify(ctx.yazimlar.depo.slice(depoYazim)));
  assert.equal(ctx.yazimlar.durum, durumYazim, 'durum yazımı yapıldı');
  assert.equal(await fx.depoDokum(ctx.depoHam), once.depo, 'depo içeriği değişti');
  assert.deepEqual(sayaclar(ctx), once.s); assert.equal(await simdi(ctx), once.ilk);
});

test('Q5 tekliAyrildim cevaplardan sonra da iz bırakmaz: 3 cevap + 5 kez Ayrıldım → soruKayit/XP/seri/sayaç yalnız cevapları yansıtır', async () => {
  const ctx = await kur();
  for (let i = 0; i < 3; i++) await Akis.tekliCevapla(ctx, await simdi(ctx), 'A', 4);
  const once = { s: sayaclar(ctx), depo: await fx.depoDokum(ctx.depoHam), sayac: await Akis.tekliSayac(ctx), ilk: await simdi(ctx) };
  assert.equal(once.s.soruKayit, 3); assert.equal(once.sayac, 3);
  for (let i = 0; i < 5; i++) await Akis.tekliAyrildim(ctx);
  assert.deepEqual(sayaclar(ctx), once.s); assert.equal(await fx.depoDokum(ctx.depoHam), once.depo); assert.equal(await Akis.tekliSayac(ctx), 3); assert.equal(await simdi(ctx), once.ilk);
  const k = await Akis.tekliSimdiki(ctx); assert.equal(k.konum, 3);
});

test('Q5 Ayrıldım ceza değil: sonra gelen cevap normal sayılır, ayrılan soru ilerlemede kaybolmaz (çözülmeden sonra gelir)', async () => {
  const ctx = await kur(), ayrilan = await simdi(ctx);
  await Akis.tekliAyrildim(ctx); const r = await Akis.tekliCevapla(ctx, ayrilan, 'B', 6);
  assert.ok(r && !r.hata); assert.equal(await Akis.tekliSayac(ctx), 1); assert.equal(toplam(ctx.durum()), 1);
  const gun = ctx.durum().soruKayit.filter(k => k.kaynak === 'sb'); assert.equal(gun.length, 1); assert.equal(gun[0].soru, 1); assert.equal(gun[0].sn, 6);
});

test('Q5 tekliCevapla: await biter bitmez cevap aynı ad\'la yeniden açılan bellek depoda görünür (kapatılmadan), denemeler + meta aynı', async () => {
  const ctx = await kur(), id = await simdi(ctx), meta0 = await ctx.depoHam.al('meta', 'tekli');
  await Akis.tekliCevapla(ctx, id, 'C', 9);
  const ikinci = await SoruDepo.ac({ bellek: true, ad: ctx.ad });
  const den = await ikinci.al('denemeler', 'tekli-' + BUGUN);
  assert.ok(den, 'denemeler/tekli-' + BUGUN + ' yok'); assert.equal(den.kip, 'tekli'); assert.equal(den.cevaplar.length, 1);
  assert.equal(den.cevaplar[0].soru, id); assert.equal(den.cevaplar[0].secim, 'C'); assert.equal(den.cevaplar[0].sn, 9); assert.equal(typeof den.cevaplar[0].t, 'number');
  const meta = await ikinci.al('meta', 'tekli'); assert.equal(meta.konum, meta0.konum + 1); assert.deepEqual(meta.sira, meta0.sira);
});

test('Q5 sekme kapat-aç: depo kapatılıp aynı adla açılınca kuyruk konumu, baştaki soru ve cevaplar aynı; devam eden cevap sayacı korunur', async () => {
  const ctx = await kur(), cevaplanan = [];
  for (let i = 0; i < 4; i++) { const id = await simdi(ctx); cevaplanan.push(id); await Akis.tekliCevapla(ctx, id, 'ABCDE'[i], 2 + i); }
  const bekleyen = await simdi(ctx), meta0 = await ctx.depoHam.al('meta', 'tekli'), den0 = await ctx.depoHam.al('denemeler', 'tekli-' + BUGUN);
  await ctx.depoHam.kapat();
  const yeni = await fx.sahteCtx(SoruDepo, { ad: ctx.ad, bugun: BUGUN, durum: ctx.durum() });
  assert.deepEqual(await yeni.depoHam.al('meta', 'tekli'), meta0); assert.deepEqual(await yeni.depoHam.al('denemeler', 'tekli-' + BUGUN), den0);
  assert.equal(await simdi(yeni), bekleyen, 'kaldığı soru'); assert.equal((await Akis.tekliSimdiki(yeni)).konum, 4); assert.equal(await Akis.tekliSayac(yeni), 4);
  await Akis.tekliKur(yeni, {}); assert.equal(await simdi(yeni), bekleyen, 'tekliKur mevcut kuyruğu ezmemeli (yeniden: false)');
  assert.deepEqual((await yeni.depoHam.al('denemeler', 'tekli-' + BUGUN)).cevaplar.map(c => c.soru), cevaplanan);
  const sonraki = await Akis.tekliCevapla(yeni, bekleyen, 'E', 3); assert.ok(!sonraki.hata); assert.equal(await Akis.tekliSayac(yeni), 5);
});

test('Q5 tekliSonra: kayıt yazmaz (durum, denemeler, sorular aynı; yalnız meta kuyruğu değişir), soru sona gider, konum aynı, soru kaybolmaz', async () => {
  const ctx = await kur(), once = { s: sayaclar(ctx), den: await fx.depoDokum(ctx.depoHam, ['denemeler', 'sorular', 'sinavlar', 'testler', 'paragraflar']), meta: await ctx.depoHam.al('meta', 'tekli'), ilk: await simdi(ctx) };
  const yazim = ctx.yazimlar.depo.length, durumYazim = ctx.yazimlar.durum;
  await Akis.tekliSonra(ctx);
  assert.equal(ctx.yazimlar.durum, durumYazim, 'tekliSonra durum yazdı');
  const yazilan = ctx.yazimlar.depo.slice(yazim).map(y => y.depo); assert.ok(yazilan.every(d => d === 'meta'), 'meta dışına yazıldı: ' + yazilan);
  assert.deepEqual(sayaclar(ctx), once.s); assert.equal(await fx.depoDokum(ctx.depoHam, ['denemeler', 'sorular', 'sinavlar', 'testler', 'paragraflar']), once.den);
  const meta = await ctx.depoHam.al('meta', 'tekli');
  assert.equal(meta.konum, once.meta.konum); assert.equal(meta.sira.length, once.meta.sira.length); assert.deepEqual(meta.sira.slice().sort(), once.meta.sira.slice().sort());
  assert.equal(meta.sira[meta.sira.length - 1], once.ilk); assert.notEqual(await simdi(ctx), once.ilk); assert.equal(await Akis.tekliSayac(ctx), 0);
});

test('Q5 geçersiz seçim (null, boş metin, sayı, birden çok harf, A..E dışı) tekliCevapla → { hata } ve HİÇBİR yazım (durum, depo, sayaç); soru başta kalır', async () => {
  const ctx = await kur(), id = await simdi(ctx), once = { d: await fx.depoDokum(ctx.depoHam), s: sayaclar(ctx) }, yazim = ctx.yazimlar.depo.length, dyazim = ctx.yazimlar.durum;
  for (const gecersiz of [null, undefined, '', 7, 'AB', 'Z', 'F', 'a ', {}]) {
    let r; try { r = await Akis.tekliCevapla(ctx, id, gecersiz, 3); } catch (e) { assert.fail('istisna fırlattı: ' + e.message); }
    assert.ok(r && r.hata, 'hata dönmeli: ' + JSON.stringify(gecersiz));
  }
  assert.equal(ctx.yazimlar.depo.length, yazim); assert.equal(ctx.yazimlar.durum, dyazim);
  assert.equal(await fx.depoDokum(ctx.depoHam), once.d); assert.deepEqual(sayaclar(ctx), once.s); assert.equal(await simdi(ctx), id); assert.equal(await Akis.tekliSayac(ctx), 0);
});
