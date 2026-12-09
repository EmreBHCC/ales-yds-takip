/* KAPI N1: testten deneme (Logic.testtenDeneme, Logic.denemeyeEkle). goal-prompt-e bölüm 9 N1; IMPLEMENTATION.md "Netlik ve bağlar (Paket E)".
   Çalıştır: node --test test/gate-n1-test-deneme.test.js
   Sabit API: Logic.testtenDeneme(sonuc, tur, tarih, testId, soruSayisi) -> { id:'sb-<testId>', sinav, soru, dogru, yanlis, tarih, not } (başka alan YOK; şema değişmez);
              Logic.denemeyeEkle(durum, kayit) -> YENİ durum (girdi değişmez); aynı id ikinci kez eklenmez.
   `sonuc` = Soru.puanla çıktısı biçimi: { dogru, yanlis, bos, puan, net, anahtarsiz } (soru-akis.js testCevapYukle; puan YDS'te, net ALES'te doludur).
   VARSAYIM (açık nokta): `not` kısa bir metindir (en çok 200 karakter; Deneme formunun not alanı sınırı); içeriği serbest.
   İHLALDE: aynı test iki kez eklenir, Deneme grafiğinde aynı test iki nokta olur; ALES'te yanlış kaybolur ya da YDS'e yanlış yazılır; soru sayısı boş soruları unutur. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const NF = require('./netlik-fixture.js');

const YDS_SONUC = { dogru: 14, yanlis: 4, bos: 2, puan: 70, net: null, anahtarsiz: 0 };
const ALES_SONUC = { dogru: 12, yanlis: 5, bos: 3, puan: null, net: 10.75, anahtarsiz: 0 };
const ANAHTARLAR = ['dogru', 'id', 'not', 'sinav', 'soru', 'tarih', 'yanlis'];

test('N1: YDS testi -> sinav yds, yanlis 0, soru = testteki soru sayısı, id sb-<testId>, dogrula geçer', () => {
  const f = NF.fn('testtenDeneme'), L = NF.mantik();
  const d = f(NF.kopya(YDS_SONUC), 'yds', '2026-12-08', 'T-4821', 20);
  assert.ok(d && typeof d === 'object', 'kayıt nesnesi dönmeli');
  assert.deepEqual(Object.keys(d).sort(), ANAHTARLAR, 'kayıt tam olarak { id, sinav, soru, dogru, yanlis, tarih, not }');
  assert.equal(d.id, 'sb-T-4821');
  assert.equal(d.sinav, 'yds');
  assert.equal(d.soru, 20);
  assert.equal(d.dogru, 14);
  assert.equal(d.yanlis, 0, 'YDS kaydında yanlış 0 (yanlış doğruyu götürmez; Deneme şeması)');
  assert.equal(d.tarih, '2026-12-08');
  assert.equal(typeof d.not, 'string');
  assert.ok(d.not.length <= 200, 'not 200 karakteri aşmamalı (Deneme formu not alanı)');
  assert.deepEqual(L.dogrula(d), [], 'Logic.dogrula geçer');
});

test('N1: ALES testleri -> ales-sayisal / ales-sozel, yanlış sonuçtaki yanlış, dogrula geçer', () => {
  const f = NF.fn('testtenDeneme'), L = NF.mantik();
  const a = f(NF.kopya(ALES_SONUC), 'ales-sayisal', '2026-12-08', 'T-1007', 20);
  assert.equal(a.sinav, 'ales-sayisal');
  assert.equal(a.yanlis, 5);
  assert.equal(a.dogru, 12);
  assert.equal(a.soru, 20);
  assert.equal(a.id, 'sb-T-1007');
  assert.deepEqual(L.dogrula(a), []);
  const b = f(NF.kopya(ALES_SONUC), 'ales-sozel', '2026-12-09', 'T-1008', 20);
  assert.equal(b.sinav, 'ales-sozel');
  assert.equal(b.yanlis, 5);
  assert.deepEqual(L.dogrula(b), []);
  assert.deepEqual(Object.keys(b).sort(), ANAHTARLAR);
});

test('N1: soru = testteki soru sayısı (boş dahil; anahtarsız düşer, U9), sonuç toplamından türetilmez', () => {
  const f = NF.fn('testtenDeneme');
  // 12 + 5 + 3 = 20 ama test 25 soruluk (5 soruda cevap anahtarı yok): U9 kararı (Emre, 2026-12-09) anahtarsız soru kullanıcının hatası değil, paydadan düşer: soru 20
  // (eski beklenti 25 idi; kasıtlı davranış değişikliği, gerekçe: IMPLEMENTATION.md "Güncellenen eski testler"). Boşlar yine dahildir (aşağıda 80 soruda 40 boş -> 80).
  const d = f({ dogru: 12, yanlis: 5, bos: 3, puan: null, net: 10.75, anahtarsiz: 5 }, 'ales-sayisal', '2026-12-08', 'T-2000', 25);
  assert.equal(d.soru, 20);
  const y = f({ dogru: 30, yanlis: 10, bos: 40, puan: 37.5, net: null, anahtarsiz: 0 }, 'yds', '2026-12-08', 'T-2001', 80);
  assert.equal(y.soru, 80, 'boşlar dahil 80');
  assert.equal(y.dogru, 30);
  assert.equal(y.yanlis, 0);
});

test('N1: girdiyi değiştirmez, her çağrı yeni nesne verir; sahte kayıt uydurmaz (bozuk girdi istisna atmaz)', () => {
  const f = NF.fn('testtenDeneme');
  const sonuc = NF.kopya(YDS_SONUC), once = JSON.stringify(sonuc);
  const d1 = f(sonuc, 'yds', '2026-12-08', 'T-1', 20), d2 = f(sonuc, 'yds', '2026-12-08', 'T-1', 20);
  assert.equal(JSON.stringify(sonuc), once, 'sonuc değişmemeli');
  assert.notEqual(d1, d2, 'her çağrı yeni nesne');
  assert.deepEqual(d1, d2, 'aynı girdi aynı kayıt');
  assert.doesNotThrow(() => f(null, 'yds', '2026-12-08', 'T-1', 20));
  assert.doesNotThrow(() => f(undefined, undefined, undefined, undefined, undefined));
  assert.doesNotThrow(() => f({}, 'bilinmeyen-tur', '2026-12-08', 'T-1', 20));
});

test('N1: denemeyeEkle -> yeni durum, kayıt eklenir, girdi durum değişmez, diğer alanlar aynı', () => {
  const t = NF.fn('testtenDeneme'), e = NF.fn('denemeyeEkle');
  const durum = NF.hf.durumBos({ deneme: [{ id: 'd-eski', tarih: '2026-12-01', sinav: 'yds', soru: 80, dogru: 50, not: '' }], hata: [{ id: 'h1', konu: 'x', sinav: 'yds', tarih: '2026-12-01', neden: 'Bilgi eksiği', not: '', cozuldu: false }] });
  const once = JSON.stringify(durum);
  const kayit = t(NF.kopya(YDS_SONUC), 'yds', '2026-12-08', 'T-4821', 20);
  const yeni = e(durum, kayit);
  assert.equal(JSON.stringify(durum), once, 'girdi durum değişmemeli (yeni durum döner)');
  assert.notEqual(yeni, durum);
  assert.equal(yeni.deneme.length, 2);
  const eklenen = yeni.deneme.find((x) => x.id === 'sb-T-4821');
  assert.ok(eklenen, 'sb-T-4821 eklenmeli');
  const yalin = Object.assign({}, eklenen); delete yalin.guncel; // senkron damgası serbest
  assert.deepEqual(yalin, kayit);
  assert.deepEqual(yeni.deneme.find((x) => x.id === 'd-eski'), durum.deneme[0]);
  const gerisi = (x) => { const c = NF.kopya(x); delete c.deneme; delete c.guncel; return c; };
  assert.deepEqual(gerisi(yeni), gerisi(durum), 'deneme ve guncel dışında hiçbir alan değişmez (hata, kelime, ayar ...)');
});

test('N1: aynı id ikinci kez eklenmez (durum aynı döner) ve Deneme grafiğinde aynı test tek nokta', () => {
  const t = NF.fn('testtenDeneme'), e = NF.fn('denemeyeEkle'), L = NF.mantik();
  const kayit = t(NF.kopya(YDS_SONUC), 'yds', '2026-12-08', 'T-4821', 20);
  const bir = e(NF.hf.durumBos(), kayit);
  const iki = e(bir, kayit);
  assert.deepEqual(iki, bir, 'ikinci ekleme durumu değiştirmez');
  assert.equal(iki.deneme.filter((x) => x.id === 'sb-T-4821').length, 1);
  const uc = e(iki, Object.assign({}, kayit)); // kopya nesne, aynı id
  assert.equal(uc.deneme.length, 1);
  const grafikNoktasi = uc.deneme.filter((x) => x.sinav === 'yds').map((x) => L.denemeDeger(x));
  assert.equal(grafikNoktasi.length, 1, 'aynı test grafikte iki nokta olmamalı');
  // başka test = başka kayıt
  const baska = e(uc, t(NF.kopya(YDS_SONUC), 'yds', '2026-12-09', 'T-4822', 20));
  assert.equal(baska.deneme.length, 2);
  // elle girilmiş bir kayıt aynı id taşıyorsa (olası eski yedek) yine çift kayıt oluşmaz
  const elle = NF.hf.durumBos({ deneme: [{ id: 'sb-T-4821', tarih: '2026-12-08', sinav: 'yds', soru: 20, dogru: 14, yanlis: 0, not: 'elle' }] });
  assert.equal(e(elle, kayit).deneme.length, 1);
});

test('N1: denemeyeEkle bozuk girdide istisna atmaz', () => {
  const e = NF.fn('denemeyeEkle');
  assert.doesNotThrow(() => e(NF.hf.durumBos(), null));
  assert.doesNotThrow(() => e(NF.hf.durumBos(), {}));
  assert.doesNotThrow(() => e(NF.hf.durumBos({ deneme: undefined }), { id: 'sb-x', tarih: '2026-12-08', sinav: 'yds', soru: 20, dogru: 1, yanlis: 0, not: '' }));
  assert.doesNotThrow(() => e(null, { id: 'sb-x' }));
});
