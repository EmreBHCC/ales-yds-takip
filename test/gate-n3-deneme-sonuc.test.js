/* KAPI N3: deneme sonucu (Logic.denemeSonuc). goal-prompt-e bölüm 9 N3.
   Çalıştır: node --test test/gate-n3-deneme-sonuc.test.js
   Sabit API: Logic.denemeSonuc(denemeler, d, ayar) -> { deger, birim, onceki, fark, son3Ort, hedefFark } | null.
   `denemeler` = durum.deneme (d de içinde), `d` = sonucu gösterilecek kayıt, `ayar` = durum.ayar (ydsHedef, alesHedefNet).
   Kurallar: deger = Logic.denemeDeger(d); birim 'puan' (yds) | 'net' (ales); onceki = AYNI sınavın tarihçe olarak bir öncekisi (tarih, aynı gün için id sırası; dizideki sıra önemsiz);
   tek deneme -> onceki null, fark null; fark = deger - onceki değeri; son3Ort = aynı sınavın d dahil en çok son 3 denemesinin ortalaması; hedefFark = hedef - deger (hedef: yds ydsHedef,
   ales-sayisal alesHedefNet; ales-sozel için hedef yok -> null); geçersiz `sinav` anahtarı istisna atmaz, null döner (UI-Arastirma "Sağlamlık" bulgusu).
   VARSAYIMLAR (açık noktalar, IMPLEMENTATION.md): (1) `onceki` ya sayı (önceki denemenin değeri) ya da önceki KAYIT nesnesi olabilir; kapı ikisini de kabul eder (değer Logic.denemeDeger ile alınır);
   (2) d'den SONRA gelen kayıtlar `onceki`/`son3Ort`'a girmez; (3) hedefFark işareti: hedef - deger (hedefi aşınca negatif ya da 0 kabul); (4) sayılar en çok bir ondalığa yuvarlanabilir (±0.051 payı).
   İHLALDE: sonuç kartı yanlış fark/ortalama söyler; bozuk bir sınav anahtarı Deneme ekranını çökertir. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const NF = require('./netlik-fixture.js');

const D = (id, tarih, sinav, dogru, yanlis, soru) => Object.assign({ id, tarih, sinav, soru: soru || (sinav === 'yds' ? 80 : 50), dogru, not: '' }, sinav === 'yds' ? {} : { yanlis });
const A1 = D('a1', '2026-11-01', 'yds', 48), A2 = D('a2', '2026-11-10', 'yds', 56), A3 = D('a3', '2026-11-20', 'ales-sayisal', 30, 8),
  A4 = D('a4', '2026-11-25', 'yds', 60), A5 = D('a5', '2026-12-01', 'yds', 64), A6 = D('a6', '2026-12-05', 'ales-sayisal', 36, 4), A7 = D('a7', '2026-12-06', 'ales-sozel', 30, 4);
const AYAR = { ydsHedef: 80, alesHedefNet: 40, alesHedefPuan: 70 };
// değerler: yds 60, 70, 75, 80; ales-sayisal 28, 35; ales-sozel 29. Dizi sırası KASITLI karışık (tarih sırası değil).
const LISTE = () => NF.kopya([A5, A1, A6, A3, A7, A4, A2]);

function oncekiDeger(o) {
  if (o === null || o === undefined) return null;
  if (typeof o === 'number') return o;
  if (typeof o === 'object') return NF.mantik().denemeDeger(o);
  return NaN;
}
const sonuc = (d, liste, ayar) => NF.fn('denemeSonuc')(liste || LISTE(), d, ayar === undefined ? AYAR : ayar);

test('N3: YDS sonucu: deger, birim puan, onceki (tarihçe), fark, son3Ort (aynı sınavın son 3\'ü), hedefFark', () => {
  const r = sonuc(NF.kopya(A5));
  assert.ok(r && typeof r === 'object');
  ['deger', 'birim', 'onceki', 'fark', 'son3Ort', 'hedefFark'].forEach((k) => assert.ok(k in r, k + ' alanı olmalı'));
  assert.ok(NF.yakin(r.deger, 80), 'deger ' + r.deger);
  assert.equal(r.birim, 'puan');
  assert.ok(NF.yakin(oncekiDeger(r.onceki), 75), 'onceki a4 (75): ' + JSON.stringify(r.onceki));
  assert.ok(NF.yakin(r.fark, 5), 'fark +5: ' + r.fark);
  assert.ok(NF.yakin(r.son3Ort, 75), 'son 3 yds (70, 75, 80) ortalaması 75: ' + r.son3Ort);
  assert.ok(typeof r.hedefFark === 'number' && r.hedefFark <= 0.051, 'hedef 80, deger 80: kalan 0 (ya da aşıldı, negatif): ' + r.hedefFark);
});

test('N3: onceki aynı sınavın ÖNCEKİ kaydıdır (başka sınav girmez), dizi sırası önemsiz', () => {
  const a2 = sonuc(NF.kopya(A2));
  assert.ok(NF.yakin(a2.deger, 70));
  assert.ok(NF.yakin(oncekiDeger(a2.onceki), 60), 'a2\'nin öncekisi a1 (60), araya giren ales kaydı değil: ' + JSON.stringify(a2.onceki));
  assert.ok(NF.yakin(a2.fark, 10));
  assert.ok(NF.yakin(a2.son3Ort, 65), '(60+70)/2: ' + a2.son3Ort);
  assert.ok(NF.yakin(a2.hedefFark, 10), 'hedef 80 - 70 = 10 kalan: ' + a2.hedefFark);
  const a4 = sonuc(NF.kopya(A4));
  assert.ok(NF.yakin(oncekiDeger(a4.onceki), 70));
  assert.ok(NF.yakin(a4.fark, 5));
  assert.ok(NF.yakin(a4.son3Ort, (60 + 70 + 75) / 3), 'üç denemenin ortalaması 68,33: ' + a4.son3Ort);
  assert.ok(NF.yakin(a4.hedefFark, 5));
  const ters = sonuc(NF.kopya(A5), LISTE().reverse());
  assert.deepEqual(ters, sonuc(NF.kopya(A5)), 'dizi sırası sonucu değiştirmez');
});

test('N3: tek deneme -> onceki null, fark null; son3Ort kendisi; hedefFark hedef - deger', () => {
  const a1 = sonuc(NF.kopya(A1));
  assert.equal(a1.onceki, null);
  assert.equal(a1.fark, null);
  assert.ok(NF.yakin(a1.deger, 60));
  assert.ok(NF.yakin(a1.son3Ort, 60));
  assert.ok(NF.yakin(a1.hedefFark, 20), 'hedef 80 - 60: ' + a1.hedefFark);
  const a3 = sonuc(NF.kopya(A3));
  assert.equal(a3.onceki, null, 'ales-sayisal tarihçesinde a3 ilk');
  assert.equal(a3.fark, null);
  assert.equal(a3.birim, 'net');
  assert.ok(NF.yakin(a3.deger, 28));
  assert.ok(NF.yakin(a3.son3Ort, 28));
  assert.ok(NF.yakin(a3.hedefFark, 12), 'alesHedefNet 40 - 28: ' + a3.hedefFark);
});

test('N3: ALES sayısal fark/ortalama/hedef; ALES sözel hedefsiz (hedefFark null)', () => {
  const a6 = sonuc(NF.kopya(A6));
  assert.equal(a6.birim, 'net');
  assert.ok(NF.yakin(a6.deger, 35));
  assert.ok(NF.yakin(oncekiDeger(a6.onceki), 28));
  assert.ok(NF.yakin(a6.fark, 7));
  assert.ok(NF.yakin(a6.son3Ort, 31.5));
  assert.ok(NF.yakin(a6.hedefFark, 5));
  const a7 = sonuc(NF.kopya(A7));
  assert.equal(a7.birim, 'net');
  assert.ok(NF.yakin(a7.deger, 29));
  assert.equal(a7.onceki, null, 'ales-sözel kendi tarihçesi: tek kayıt');
  assert.equal(a7.fark, null);
  assert.equal(a7.hedefFark, null, 'ALES-sözel için hedef yok');
  assert.equal(sonuc(NF.kopya(A7), LISTE(), {}).hedefFark, null);
  assert.equal(sonuc(NF.kopya(A5), LISTE(), { ydsHedef: undefined }).hedefFark, null, 'hedef tanımlı değilse null');
});

test('N3: aynı gün iki deneme: önceki id sırasıyla belirlenir; sonradan gelen kayıt öncekiye girmez', () => {
  const b1 = D('b1', '2026-12-07', 'yds', 48), b2 = D('b2', '2026-12-07', 'yds', 64);
  const liste = LISTE().concat([NF.kopya(b2), NF.kopya(b1)]); // b2 dizide b1'den önce
  const r2 = sonuc(NF.kopya(b2), liste);
  assert.ok(NF.yakin(oncekiDeger(r2.onceki), 60), 'b2\'nin öncekisi aynı günkü b1 (60): ' + JSON.stringify(r2.onceki));
  assert.ok(NF.yakin(r2.fark, 20));
  const r1 = sonuc(NF.kopya(b1), liste);
  assert.ok(NF.yakin(oncekiDeger(r1.onceki), 80), 'b1\'in öncekisi 1 Aralık\'taki a5 (80), aynı günkü b2 değil: ' + JSON.stringify(r1.onceki));
  assert.ok(NF.yakin(r1.fark, -20));
  assert.ok(NF.yakin(r1.son3Ort, (75 + 80 + 60) / 3), 'b1 dahil son üç (a4, a5, b1): ' + r1.son3Ort);
});

test('N3: geçersiz sinav anahtarı istisna atmaz, null döner; bozuk kayıtlar atlanır', () => {
  const f = NF.fn('denemeSonuc');
  const bozuk = { id: 'z1', tarih: '2026-12-02', sinav: 'foo', soru: 10, dogru: 5 };
  assert.doesNotThrow(() => assert.equal(f(LISTE().concat([bozuk]), bozuk, AYAR), null));
  assert.doesNotThrow(() => assert.equal(f(LISTE(), { id: 'z2', tarih: '2026-12-02', soru: 10, dogru: 5 }, AYAR), null), 'sinav alanı yok');
  assert.doesNotThrow(() => assert.equal(f(LISTE(), { id: 'z3', tarih: '2026-12-02', sinav: '__proto__', soru: 10, dogru: 5 }, AYAR), null));
  assert.doesNotThrow(() => assert.equal(f(LISTE(), null, AYAR), null));
  assert.doesNotThrow(() => assert.equal(f(LISTE(), undefined, AYAR), null));
  // listedeki bozuk kayıtlar geçerli sonucu bozmaz
  const kirli = LISTE().concat([bozuk, null, 42, 'x', {}, { id: 'q', sinav: 'yds' }]);
  const temiz = f(LISTE(), NF.kopya(A5), AYAR), kirliSonuc = f(kirli, NF.kopya(A5), AYAR);
  assert.doesNotThrow(() => f(kirli, NF.kopya(A5), AYAR));
  assert.ok(NF.yakin(kirliSonuc.deger, temiz.deger) && NF.yakin(kirliSonuc.fark, temiz.fark) && NF.yakin(kirliSonuc.son3Ort, temiz.son3Ort));
  // dizi olmayan denemeler / eksik ayar
  assert.doesNotThrow(() => f(null, NF.kopya(A5), AYAR));
  assert.doesNotThrow(() => f(undefined, NF.kopya(A5), undefined));
  assert.doesNotThrow(() => f('abc', NF.kopya(A5), null));
});

test('N3: girdileri değiştirmez', () => {
  const f = NF.fn('denemeSonuc');
  const liste = LISTE(), d = NF.kopya(A5), ayar = NF.kopya(AYAR), o1 = JSON.stringify(liste), o2 = JSON.stringify(d), o3 = JSON.stringify(ayar);
  f(liste, d, ayar);
  assert.equal(JSON.stringify(liste), o1); assert.equal(JSON.stringify(d), o2); assert.equal(JSON.stringify(ayar), o3);
});
