/* KAPI Q6: test ve cevap yükleme (Soru bankası; ölçülen (3): cevap yükleme aynı testi iki kez saymaz).
   Çalıştır: node --test test/gate-q6-test-cevap.test.js
   Kural: testHazirla kimliği ('T-NNNN') ve soru sırası kalıcıdır (depo kapat-aç sonrası aynı); aynı testin cevabı iki kez yüklenince `soruKayit` toplamı ikinci kez ARTMAZ
          ('sb-'+testId kaydı üzerine yazılır), `guncellendi: true` döner; yanlış girişi düzeltmek mümkündür (üzerine yazar, sonuç ve kayıt yeni değeri yansıtır);
          hataEkle varsayılan çağrılmadıkça durum.hata değişmez, çağrılınca yalnız yanlışlar eklenir (boş/doğru değil) ve ikinci çağrı çift kayıt yapmaz;
          pdf/ekran-sinav/ekran-ogrenme/kart testleri AYNI sonuç yolunu (testCevapYukle) kullanır: aynı cevap aynı sonucu ve aynı tek kaydı verir.
   İHLALDE: aynı test iki kez sayılır (soruKayit şişer), düzeltme eski cevabı bırakır, hata defteri kendiliğinden dolar ya da çift kayıt olur, kart kipi ayrı/yinelenen kayıt yazar.
   Sentetik veri: test/soru-fixture.js. Modül yoksa require hatası = FAIL.
   VARSAYIM: metin girdisinde numara = testteki sıra (1..N). `sonuc` puanla çıktısının alanlarını (dogru, yanlis, bos, puan/net) taşır.
   VARSAYIM: kayıt kimlikleri sözleşmeden: 'sb-'+testId (soru = cevaplanan, boş olmayan sayısı, kaynak 'sb'), hata 'sbh-'+soruId. testler(ctx) en yeni üstte (ctx.simdi artar). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Logic = require('../logic.js');
const Soru = require('../soru.js');
const SoruDepo = require('../soru-depo.js');
const Akis = require('../soru-akis.js');
const fx = require('./soru-fixture.js');

const BUGUN = '2026-12-10';
const toplam = (d) => d.soruKayit.reduce((a, k) => a + (k.soru || 0), 0);
const noOf = (id) => +String(id).slice(String(id).lastIndexOf(':') + 1);
async function kur(n) {
  const ctx = await fx.sahteCtx(SoruDepo, { bugun: BUGUN });
  const [sinav] = await fx.bankaKur(Akis, ctx, { soru: n || 40, onayli: true });
  return { ctx, sinav };
}
/* test sırasına göre cevap dizisi: ilk d doğru, sonra y yanlış, sonra boş */
function cevapDizisi(test_, d, y) {
  return test_.sorular.map((id, i) => i < d ? fx.cevapHarfi(noOf(id)) : i < d + y ? (fx.cevapHarfi(noOf(id)) === 'A' ? 'B' : 'A') : null);
}
const metinOf = (dizi) => fx.cevapMetni(dizi, 'tire');
const kayitlar = (ctx, t) => ctx.durum().soruKayit.filter(k => k.id === 'sb-' + t.id);

test('Q6 testHazirla: kimlik T-NNNN, sıra kalıcı (depoda aynı), tohum/kip/anahtarDahil/sureDk kayıtlı; farklı tohum farklı kimlik ve genelde farklı sıra', async () => {
  const { ctx } = await kur(40);
  const t = await Akis.testHazirla(ctx, { ad: 'Sentetik deneme', sayi: 15, filtre: {}, tohum: 21, kip: 'pdf', anahtarDahil: true, sureDk: 0 });
  assert.ok(!t.hata); assert.match(t.id, /^T-(?:[a-z0-9]{1,8}-)?\d{4,}$/); assert.equal(t.sorular.length, 15); assert.equal(new Set(t.sorular).size, 15);
  const kayit = await ctx.depoHam.al('testler', t.id);
  assert.deepEqual(kayit.sorular, t.sorular); assert.equal(kayit.tohum, 21); assert.equal(kayit.kip, 'pdf'); assert.equal(kayit.anahtarDahil, true); assert.equal(kayit.ad, 'Sentetik deneme'); assert.equal(kayit.bitti, false);
  const t2 = await Akis.testHazirla(ctx, { sayi: 15, filtre: {}, tohum: 22, kip: 'pdf' });
  assert.notEqual(t2.id, t.id); assert.notDeepEqual(t2.sorular, t.sorular);
  const ayni = await Akis.testHazirla(ctx, { sayi: 15, filtre: {}, tohum: 21, kip: 'pdf' });
  assert.deepEqual(ayni.sorular, t.sorular, 'aynı tohum + aynı havuz aynı sıra'); assert.notEqual(ayni.id, t.id, 'iki test aynı kimliği paylaşmamalı');
});

test('Q6 test kalıcılığı: depo kapatılıp aynı adla açılınca kimlik, sıra, testler() listesi aynı (en yeni üstte)', async () => {
  const { ctx } = await kur(30);
  const a = await Akis.testHazirla(ctx, { sayi: 10, filtre: {}, tohum: 1, kip: 'pdf' }), b = await Akis.testHazirla(ctx, { sayi: 10, filtre: {}, tohum: 2, kip: 'kart' });
  await ctx.depoHam.kapat();
  const yeni = await fx.sahteCtx(SoruDepo, { ad: ctx.ad, bugun: BUGUN, durum: ctx.durum() });
  assert.deepEqual((await yeni.depoHam.al('testler', a.id)).sorular, a.sorular); assert.deepEqual((await yeni.depoHam.al('testler', b.id)).sorular, b.sorular);
  const liste = await Akis.testler(yeni); assert.deepEqual(liste.map(t => t.id), [b.id, a.id], 'en yeni üstte');
});

test('Q6 boş havuz: testHazirla { hata } döner, istisna yok, depoya test yazmaz; süzgeçli test yalnız süzgeçten geçenleri alır', async () => {
  const { ctx } = await kur(20);
  const once = await ctx.depoHam.say('testler'); let r;
  try { r = await Akis.testHazirla(ctx, { sayi: 5, filtre: { konu: 'Olmayan konu' }, tohum: 1, kip: 'pdf' }); } catch (e) { assert.fail('istisna: ' + e.message); }
  assert.ok(r.hata, 'boş havuzda hata alanı beklenir'); assert.equal(await ctx.depoHam.say('testler'), once);
  const [s2] = await fx.bankaKur(Akis, ctx, { soru: 20, onayli: true, imzaOnek: 'ikinci' });
  const t = await Akis.testHazirla(ctx, { sayi: 50, filtre: { sinav: s2 }, tohum: 4, kip: 'pdf' });
  assert.equal(t.sorular.length, 20); assert.ok(t.sorular.every(id => id.startsWith(s2 + ':')));
});

test('Q6 aynı testin cevabını iki kez yüklemek soruKayit toplamını İKİ KEZ artırmaz: tek sb-<testId> kaydı, üzerine yazılır, guncellendi true', async () => {
  const { ctx } = await kur(40), t = await Akis.testHazirla(ctx, { sayi: 20, filtre: {}, tohum: 3, kip: 'pdf' }), dizi = cevapDizisi(t, 12, 5);
  const bas = toplam(ctx.durum()), birinci = await Akis.testCevapYukle(ctx, t.id, metinOf(dizi));
  assert.ok(!birinci.hata); assert.equal(birinci.guncellendi, false); assert.equal(birinci.sonuc.dogru, 12); assert.equal(birinci.sonuc.yanlis, 5); assert.equal(birinci.sonuc.bos, 3);
  assert.equal(birinci.sonuc.puan, Logic.ydsPuan(12, 20)); assert.equal(kayitlar(ctx, t).length, 1);
  const k1 = kayitlar(ctx, t)[0]; assert.equal(k1.soru, 17, 'cevaplanan (boş olmayan) soru sayısı'); assert.equal(k1.kaynak, 'sb'); assert.equal(toplam(ctx.durum()), bas + 17);
  const ikinci = await Akis.testCevapYukle(ctx, t.id, metinOf(dizi));
  assert.equal(ikinci.guncellendi, true); assert.equal(kayitlar(ctx, t).length, 1, 'çift kayıt'); assert.equal(toplam(ctx.durum()), bas + 17, 'iki kez sayıldı');
  assert.deepEqual(ikinci.sonuc.dogru, 12);
  for (let i = 0; i < 3; i++) await Akis.testCevapYukle(ctx, t.id, metinOf(dizi)); assert.equal(toplam(ctx.durum()), bas + 17, 'tekrarlar da sayı artırmaz');
  assert.equal(ctx.durum().soruKayit.filter(k => k.id.startsWith('sb-')).length, 1);
});

test('Q6 yanlış girişi düzeltmek mümkün: ikinci yükleme eski cevapları ezer; sonuç, test kaydı, deneme kaydı ve soruKayit yeni değeri yansıtır (kayıt hâlâ tek)', async () => {
  const { ctx } = await kur(40), t = await Akis.testHazirla(ctx, { sayi: 20, filtre: {}, tohum: 8, kip: 'ekran-sinav' });
  await Akis.testCevapYukle(ctx, t.id, metinOf(cevapDizisi(t, 5, 15)));
  const duzgun = cevapDizisi(t, 18, 2), r = await Akis.testCevapYukle(ctx, t.id, metinOf(duzgun));
  assert.equal(r.guncellendi, true); assert.deepEqual([r.sonuc.dogru, r.sonuc.yanlis, r.sonuc.bos], [18, 2, 0]);
  assert.equal(kayitlar(ctx, t).length, 1); assert.equal(kayitlar(ctx, t)[0].soru, 20);
  const kayit = await ctx.depoHam.al('testler', t.id); t.sorular.forEach((id, i) => assert.equal(kayit.cevap[id], duzgun[i], 'test kaydındaki cevap eski kaldı: ' + id));
  const den = await ctx.depoHam.al('denemeler', 'd-' + t.id); assert.ok(['test', 'kart'].includes(den.kip)); assert.equal(den.test, t.id); assert.equal(den.cevaplar.length, 20);
  assert.deepEqual(den.cevaplar.map(c => c.secim), duzgun, 'deneme kaydı eski cevapları taşımamalı'); assert.equal(den.cevaplar.filter(c => c.dogru === true).length, 18);
  assert.equal(r.sonuc.puan, Logic.ydsPuan(18, 20));
  const kismi = cevapDizisi(t, 4, 0); const r3 = await Akis.testCevapYukle(ctx, t.id, metinOf(kismi));
  assert.equal(kayitlar(ctx, t)[0].soru, 4, 'daha az cevap girilince kayıt küçülür (üzerine yazma, toplama değil)'); assert.equal(r3.sonuc.bos, 16);
});

test('Q6 cevap girdisi nesne: anahtar soru kimliği ya da testteki sıra numarası (ikisi de metinle aynı sonuç, tek kayıt); uyuşmazlık uyarı döner, kilit yok', async () => {
  const { ctx } = await kur(30), t = await Akis.testHazirla(ctx, { sayi: 10, filtre: {}, tohum: 5, kip: 'pdf' }), dizi = cevapDizisi(t, 6, 2);
  const kimlikli = {}, sirali = {}; t.sorular.forEach((id, i) => { kimlikli[id] = dizi[i]; sirali[i + 1] = dizi[i]; });
  const a = await Akis.testCevapYukle(ctx, t.id, kimlikli), b = await Akis.testCevapYukle(ctx, t.id, sirali), c = await Akis.testCevapYukle(ctx, t.id, metinOf(dizi));
  [a, b, c].forEach(r => { assert.ok(!r.hata); assert.deepEqual([r.sonuc.dogru, r.sonuc.yanlis, r.sonuc.bos, r.sonuc.anahtarsiz, r.sonuc.soru], [6, 2, 2, 0, 10]); assert.equal(r.sonuc.puan, Logic.ydsPuan(6, 10)); });
  assert.equal(a.guncellendi, false); assert.equal(b.guncellendi, true); assert.equal(c.guncellendi, true); assert.equal(kayitlar(ctx, t).length, 1); assert.equal(kayitlar(ctx, t)[0].soru, 8);
  const kisa = await Akis.testCevapYukle(ctx, t.id, '1-' + dizi[0] + ' 2-' + dizi[1] + ' 3-' + dizi[2]);
  assert.ok(!kisa.hata && Array.isArray(kisa.uyarilar) && kisa.uyarilar.some(u => u.tur === 'sayi-uyusmuyor'), 'sayı uyuşmazlığı uyarısı beklenir, kilit değil');
  assert.equal(kisa.sonuc.bos, 7); assert.equal(kayitlar(ctx, t).length, 1);
  const kotu = await Akis.testCevapYukle(ctx, t.id, '1-A 2-Z 3-B'); assert.ok(!kotu.hata); assert.ok(kotu.uyarilar.some(u => u.tur === 'bozuk'));
});

test('Q6 hataEkle varsayılan çağrılmadıkça durum.hata değişmez; çağrılınca YALNIZ yanlışlar eklenir; ikinci çağrı çift kayıt yapmaz', async () => {
  const { ctx, sinav } = await kur(30), t = await Akis.testHazirla(ctx, { sayi: 12, filtre: {}, tohum: 6, kip: 'pdf' }), dizi = cevapDizisi(t, 7, 3);
  const hata0 = JSON.stringify(ctx.durum().hata);
  await Akis.testCevapYukle(ctx, t.id, metinOf(dizi)); await Akis.testCevapYukle(ctx, t.id, metinOf(dizi));
  assert.equal(JSON.stringify(ctx.durum().hata), hata0, 'cevap yükleme hata defterine dokunmamalı (kendiliğinden eklemez)');
  const yanlisIdler = t.sorular.filter((id, i) => i >= 7 && i < 10), r = await Akis.hataEkle(ctx, t.id);
  assert.ok(!r.hata); assert.equal(r.eklenen, 3); assert.equal(ctx.durum().hata.length, 3);
  assert.deepEqual(ctx.durum().hata.map(h => h.id).sort(), yanlisIdler.map(id => 'sbh-' + id).sort());
  ctx.durum().hata.forEach(h => { assert.equal(h.cozuldu, false); assert.equal(h.tarih, BUGUN); assert.equal(h.neden, 'Bilgi eksiği'); });
  const once = JSON.stringify(ctx.durum().hata); await Akis.hataEkle(ctx, t.id); await Akis.hataEkle(ctx, t.id);
  assert.equal(JSON.stringify(ctx.durum().hata), once, 'ikinci çağrı çift kayıt yaptı'); assert.equal(new Set(ctx.durum().hata.map(h => h.id)).size, 3);
  assert.ok(ctx.durum().hata.every(h => /^.+ #\d+$/.test(h.not)), 'not "sınav adı #no" biçiminde');
});

test('Q6 hataEkle: hiç yanlış yoksa (hepsi doğru/boş) eklenen 0; cevabı yüklenmemiş testte hata değil kilit değil', async () => {
  const { ctx } = await kur(20), t = await Akis.testHazirla(ctx, { sayi: 8, filtre: {}, tohum: 2, kip: 'pdf' });
  await Akis.testCevapYukle(ctx, t.id, metinOf(cevapDizisi(t, 5, 0)));
  assert.equal((await Akis.hataEkle(ctx, t.id)).eklenen, 0); assert.equal(ctx.durum().hata.length, 0);
  const bos = await Akis.testHazirla(ctx, { sayi: 8, filtre: {}, tohum: 3, kip: 'pdf' }); let r;
  try { r = await Akis.hataEkle(ctx, bos.id); } catch (e) { assert.fail('istisna: ' + e.message); } assert.equal(ctx.durum().hata.length, 0); assert.ok(r);
});

test('Q6 kart/ekran-sınav/ekran-öğrenme/pdf kipleri AYNI sonuç yolunu kullanır: aynı cevap aynı sonuç, kip başına tek sb- kaydı, ikinci yükleme guncellendi', async () => {
  const { ctx } = await kur(40), sonuclar = {};
  for (const kip of ['pdf', 'ekran-sinav', 'ekran-ogrenme', 'kart']) {
    const t = await Akis.testHazirla(ctx, { sayi: 10, filtre: {}, tohum: 33, kip: kip }), dizi = cevapDizisi(t, 6, 3);
    const r = await Akis.testCevapYukle(ctx, t.id, metinOf(dizi)); sonuclar[kip] = [r.sonuc.dogru, r.sonuc.yanlis, r.sonuc.bos, r.sonuc.puan];
    assert.equal(r.guncellendi, false, kip); assert.equal(kayitlar(ctx, t).length, 1, kip); assert.equal(kayitlar(ctx, t)[0].soru, 9, kip); assert.equal(kayitlar(ctx, t)[0].kaynak, 'sb', kip);
    assert.equal((await Akis.testCevapYukle(ctx, t.id, metinOf(dizi))).guncellendi, true, kip); assert.equal(kayitlar(ctx, t).length, 1, kip);
    assert.equal((await ctx.depoHam.al('denemeler', 'd-' + t.id)).test, t.id, 'deneme kaydı d-<testId>: ' + kip);
  }
  assert.deepEqual(sonuclar['kart'], sonuclar['pdf']); assert.deepEqual(sonuclar['ekran-sinav'], sonuclar['pdf']); assert.deepEqual(sonuclar['ekran-ogrenme'], sonuclar['pdf']);
  assert.equal(ctx.durum().soruKayit.filter(k => k.id.startsWith('sb-T-')).length, 4);
});

/* ---- saf yardımcılar (Soru.*) ---- */
test('Q6 Soru.testKimligi: T-NNNN (1000..9999), aynı tohum aynı kimlik, varOlanlar çakışmasında artırır, tüm kimlikler doluysa istisna fırlatmaz', () => {
  const a = Soru.testKimligi(5, []); assert.match(a, /^T-\d{4}$/); assert.equal(Soru.testKimligi(5, []), a);
  for (let t = 0; t < 200; t++) { const n = +Soru.testKimligi(t * 977, []).slice(2); assert.ok(n >= 1000 && n <= 9999, 'aralık: ' + n); }
  const b = Soru.testKimligi(5, [a]); assert.notEqual(b, a); assert.match(b, /^T-\d{4}$/);
  const dolu = []; for (let n = 1000; n <= 9999; n++) dolu.push('T-' + n);
  let c; assert.doesNotThrow(() => { c = Soru.testKimligi(5, dolu); }); assert.equal(typeof c, 'string');
});

test('Q6 Soru.hataKaydi: kimlik belirli (sbh-<soruId>), sözleşmedeki alanlar; konu yoksa "Soru bankası"; Soru.kayitUret test kaydı kurar/ezer, girdiyi değiştirmez', () => {
  const s = { id: 'S1:17', no: 17, konu: '' }, h = Soru.hataKaydi(s, 'Sentetik sinav 1', BUGUN);
  assert.deepEqual(h, { id: 'sbh-S1:17', tarih: BUGUN, sinav: h.sinav, konu: 'Soru bankası', neden: 'Bilgi eksiği', not: 'Sentetik sinav 1 #17', cozuldu: false }); assert.ok(['ales', 'yds'].includes(h.sinav));
  assert.equal(Soru.hataKaydi(Object.assign({}, s, { konu: 'Tenses' }), 'X', BUGUN).konu, 'Tenses'); assert.deepEqual(Soru.hataKaydi(s, 'Sentetik sinav 1', BUGUN), h);
  const d0 = fx.durumBos(), snap = JSON.stringify(d0), bilgi = (n) => ({ tur: 'test', tarih: BUGUN, alan: 'yds', konu: '', soru: n, sn: 0, cihaz: 'ab12', testId: 'T-1234' });
  const d1 = Soru.kayitUret(d0, bilgi(10), 1000), d2 = Soru.kayitUret(d1, bilgi(7), 2000);
  assert.equal(JSON.stringify(d0), snap, 'girdi durum değişti'); assert.equal(d1.v, 1);
  assert.equal(d1.soruKayit.length, 1); assert.equal(d2.soruKayit.length, 1, 'üzerine yazılmalı'); assert.equal(d2.soruKayit[0].id, 'sb-T-1234'); assert.equal(d2.soruKayit[0].soru, 7); assert.equal(d2.soruKayit[0].kaynak, 'sb');
  assert.ok(d2.guncel > d0.guncel);
});
