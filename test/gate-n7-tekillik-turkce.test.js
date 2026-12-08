/* KAPI N7 (Paket E, 2. tur, denetim bulguları B2 ve B8): test kimliği cihazlar arası tekil; Türkçe büyük/küçük harf konu eşleşmesi.
   Çalıştır: node --test test/gate-n7-tekillik-turkce.test.js
   B2 (KRİTİK): iki ayrı cihaz (ctx.cihaz farklı, ayrı depo) AYNI anda ve aynı tohumla test başlatınca kimlikler çakışmamalı; ikisi de Deneme olarak kaydedilince
        Logic.durumBirlestir sonrası İKİ deneme kalmalı. Bugün: testKimligi yalnız tohuma ve yerel depoya bakar (T-1000..T-9999), iki cihaz aynı T-NNNN'i alır ve `sb-T-NNNN`
        denemeleri birleşimde tek kayıt olur (biri kaybolur). Kapı kimlik BİÇİMİ dayatmaz (cihaz öneki, uzun rastgele, hangisi olursa); yalnız tekilliği ve eski T-NNNN kayıtlarla geriye uyumu sınar.
   B8: Logic.hataOzet ve Soru.konuAnahtar Türkçe harfleri doğru katlar: "İşlem yeteneği" = "işlem yeteneği" = "İŞLEM YETENEĞİ"; "Sözel mantık" = "SÖZEL MANTIK" (I/ı, İ/i).
        Bugün: toLowerCase() "İ"yi "i̇" (birleşik nokta) yapar ve "I"yı "i" yapar ("MANTIK" != "mantık"), satırlar bölünür, Konular rozeti eşleşmez.
   VARSAYIM: iki cihaz = fx.sahteCtx'in cihaz alanı farklı iki ctx (ayrı bellek deposu, aynı başlangıç saati, aynı tohum); gerçek ürün de ctx.cihaz'ı cihazId()'den alır (soru-ekran.js). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Logic = require('../logic.js');
const Soru = require('../soru.js');
const SoruDepo = require('../soru-depo.js');
const Akis = require('../soru-akis.js');
const fx = require('./soru-fixture.js');

const BUGUN = '2026-12-08';
async function cihaz(ad) {
  const ctx = await fx.sahteCtx(SoruDepo, { bugun: BUGUN, cihaz: ad });
  await fx.bankaKur(Akis, ctx, { soru: 40, onayli: true });
  return ctx;
}
const durumIskelet = (g) => Object.assign(fx.durumBos(), { guncel: g || 1, silinen: {} });
const sonucOf = (t, dogru, yanlis) => ({ dogru, yanlis, bos: t.sorular.length - dogru - yanlis, puan: null, net: null, anahtarsiz: 0 });

test('N7/B2: iki cihaz aynı tohumla test başlatınca kimlikler çakışmaz (25 test, her ikisinde de)', async () => {
  const A = await cihaz('aaaa'), B = await cihaz('bbbb');
  const idA = [], idB = [];
  for (let k = 1; k <= 25; k++) {
    const a = await Akis.testHazirla(A, { sayi: 8, filtre: {}, tohum: 1000 + k, kip: 'pdf' });
    const b = await Akis.testHazirla(B, { sayi: 8, filtre: {}, tohum: 1000 + k, kip: 'pdf' });
    assert.ok(!a.hata && !b.hata, 'test kurulamadı');
    idA.push(a.id); idB.push(b.id);
  }
  const ortak = idA.filter((x) => idB.includes(x));
  assert.deepEqual(ortak, [], 'iki cihazda aynı kimlikli test: ' + ortak.slice(0, 5).join(', ') + ' (' + ortak.length + ' çakışma)');
  assert.equal(new Set(idA).size, 25, 'bir cihazın kendi kimlikleri tekil olmalı');
});

test('N7/B2: tohum verilmeden (ctx.simdi) aynı anda başlatılan iki cihaz testi de farklı kimlik alır', async () => {
  const A = await cihaz('c0a1'), B = await cihaz('d0b2');
  const a = await Akis.testHazirla(A, { sayi: 8, filtre: {}, kip: 'pdf' });
  const b = await Akis.testHazirla(B, { sayi: 8, filtre: {}, kip: 'pdf' });
  assert.notEqual(a.id, b.id, 'aynı saniyede iki cihazda başlayan test aynı kimlik: ' + a.id);
});

test('N7/B2: iki cihazın testi Deneme olarak kaydedilip birleşince İKİ deneme kalır (biri kaybolmaz)', async () => {
  const A = await cihaz('aaaa'), B = await cihaz('bbbb');
  const a = await Akis.testHazirla(A, { sayi: 8, filtre: {}, tohum: 7, kip: 'pdf' });
  const b = await Akis.testHazirla(B, { sayi: 8, filtre: {}, tohum: 7, kip: 'pdf' });
  const kA = Logic.testtenDeneme(sonucOf(a, 6, 2), 'yds', '2026-12-08', a.id, a.sorular.length);
  const kB = Logic.testtenDeneme(sonucOf(b, 3, 5), 'yds', '2026-12-08', b.id, b.sorular.length);
  assert.ok(kA && kB, 'deneme kaydı üretilemedi');
  const dA = Logic.denemeyeEkle(durumIskelet(10), kA), dB = Logic.denemeyeEkle(durumIskelet(10), kB);
  const m1 = Logic.durumBirlestir(JSON.parse(JSON.stringify(dA)), JSON.parse(JSON.stringify(dB)));
  const m2 = Logic.durumBirlestir(JSON.parse(JSON.stringify(dB)), JSON.parse(JSON.stringify(dA)));
  assert.equal(m1.deneme.length, 2, 'A ile B birleşince iki ayrı testin iki denemesi kalmalı (şimdi ' + m1.deneme.length + ', kimlikler ' + a.id + ' / ' + b.id + ')');
  assert.equal(m2.deneme.length, 2, 'birleşim sırası sonucu değiştirmemeli');
  assert.deepEqual(m1.deneme.map((x) => x.dogru).sort(), [3, 6]);
});

test('N7/B2: geriye uyum: eski biçimli T-NNNN kayıtlı test hâlâ açılır, cevap yüklenir, hata eklenir, denemeye kaydedilir', async () => {
  const ctx = await cihaz('aaaa');
  const t = await Akis.testHazirla(ctx, { sayi: 8, filtre: {}, tohum: 3, kip: 'pdf' });
  const eski = Object.assign({}, t, { id: 'T-1234', ad: 'Test T-1234' });
  await ctx.depoHam.koy('testler', eski);
  assert.ok((await Akis.testler(ctx)).some((x) => x.id === 'T-1234'), 'eski kimlikli test listede');
  const cevap = {}; eski.sorular.forEach((id, i) => { const s = i < 6 ? fx.cevapHarfi(+id.slice(id.lastIndexOf(':') + 1)) : (fx.cevapHarfi(+id.slice(id.lastIndexOf(':') + 1)) === 'A' ? 'B' : 'A'); cevap[id] = s; });
  const r = await Akis.testCevapYukle(ctx, 'T-1234', cevap);
  assert.ok(!r.hata, 'eski kimlikli testin cevabı yüklenemedi: ' + r.hata);
  assert.equal(r.sonuc.dogru, 6); assert.equal(r.sonuc.yanlis, 2);
  const h = await Akis.hataEkle(ctx, 'T-1234');
  assert.equal(h.eklenen, 2);
  const kayit = Logic.testtenDeneme(r.sonuc, 'yds', BUGUN, 'T-1234', eski.sorular.length);
  assert.equal(kayit.id, 'sb-T-1234');
  assert.deepEqual(Logic.dogrula(kayit), []);
  assert.equal(Logic.denemeyeEkle(durumIskelet(), kayit).deneme.length, 1);
});

test('N7/B2: yeni üretilen kimlikle de tam akış çalışır (cevap yükle, deneme kaydı geçerli)', async () => {
  const ctx = await cihaz('zz09');
  const t = await Akis.testHazirla(ctx, { sayi: 8, filtre: {}, tohum: 5, kip: 'pdf' });
  assert.ok(typeof t.id === 'string' && t.id.length >= 3 && !/\s/.test(t.id), 'kimlik boşluksuz bir metin olmalı: ' + t.id);
  const cevap = {}; t.sorular.forEach((id) => { cevap[id] = fx.cevapHarfi(+id.slice(id.lastIndexOf(':') + 1)); });
  const r = await Akis.testCevapYukle(ctx, t.id, cevap);
  assert.ok(!r.hata); assert.equal(r.sonuc.dogru, 8);
  const kayit = Logic.testtenDeneme(r.sonuc, 'yds', BUGUN, t.id, t.sorular.length);
  assert.equal(kayit.id, 'sb-' + t.id);
  assert.deepEqual(Logic.dogrula(kayit), []);
  assert.equal(Logic.denemeyeEkle(Logic.denemeyeEkle(durumIskelet(), kayit), kayit).deneme.length, 1, 'aynı test iki kez eklenmez');
});

/* ---------------- B8: Türkçe harf katlama ---------------- */
const H = (id, konu) => ({ id, tarih: '2026-12-01', sinav: 'ales', konu, neden: 'Bilgi eksiği', not: '', cozuldu: false });
test('N7/B8: hataOzet "İşlem yeteneği" / "işlem yeteneği" / "İŞLEM YETENEĞİ" aynı satır; "Sözel mantık" / "SÖZEL MANTIK" aynı satır', () => {
  const oz = Logic.hataOzet([H('a', 'İşlem yeteneği'), H('b', 'işlem yeteneği'), H('c', 'İŞLEM YETENEĞİ'), H('d', 'Sözel mantık'), H('e', 'SÖZEL MANTIK')]);
  assert.equal(oz.length, 2, 'iki konu satırı beklenir: ' + JSON.stringify(oz.map((x) => [x.konu, x.acik])));
  assert.deepEqual(oz.map((x) => x.acik), [3, 2]);
  assert.equal(oz.reduce((t, x) => t + x.toplam, 0), 5);
});
test('N7/B8: Soru.konuAnahtar Türkçe harf varyantlarında aynı anahtarı verir', () => {
  const k = (s) => Soru.konuAnahtar(s);
  assert.equal(k('İşlem yeteneği'), k('işlem yeteneği')); assert.equal(k('İşlem yeteneği'), k('İŞLEM YETENEĞİ'));
  assert.equal(k('Sözel mantık'), k('SÖZEL MANTIK')); assert.equal(k('Sözel mantık'), k('sözel mantık'));
  assert.equal(k('Işık hızı'), k('ışık hızı'), 'I/ı çifti');
  assert.notEqual(k('Tenses'), k('Modals'));
});
