/* KAPI H4: eşik ve telafi yok (Çekirdek döngü: ESİK, "Telafi yok").
   Çalıştır: node --test test/gate-h4-esik-telafi-yok.test.js

   Ölçülen: bekleyen (= vadesi gelmiş ve BUGÜN alınmamış kart) = ESİK (40) iken kota kadar alınır; ESİK+1 (41) iken 0 alınır, neden 'esik',
   durum aynı nesne; bugün alınmış kartlar bekleyene sayılmaz. Kota 0 = duraklat (neden 'duraklat', eşikten önce gelir). Telafi yok:
   iki gün açılmayıp üçüncü gün açılınca alma KOTA kadardır (10), KOTA x 3 değil; günlük açma ve kapanma örüntüleri toplamı bunu ölçer.
   İHLALDE: ara verince yığılma olur (ikinci açılışta 30 kart), ya da eşik üstünde yeni kart gelir, ya da bugünün kartları bekleyene
            sayılıp alma yanlışlıkla kesilir.
   Sentetik veri: test/havuz-fixture.js.

   VARSAYIM: bekleyen sayımı yalnız `kelime` kartlarındandır (hata maddeleri sayılmaz): sözleşmedeki tanım `sonraki <= bg` ve `giris !== bg`.
   VARSAYIM: eşik karşılaştırması katı büyüktür (`bekleyen > esik` → alma yok); eşitlik alır.
   VARSAYIM: neden önceliği duraklat > esik > dolu > bos (sözleşmedeki sıra). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./havuz-fixture.js');

const SABIT = { KOTA: 10, ESIK: 40, ESIK_MIN: 1, ESIK_MAX: 500 };
const BG = '2026-12-10';
const SIMDI = Date.UTC(2026, 11, 10, 9, 0, 0);
const gun = (n) => fx.mantik().gunEkle(BG, n);
const ayar = (kota, esik) => Object.assign({}, fx.durumBos().ayar, { havuz: { kota: kota, esik: esik } });
/* n bekleyen (vadesi gelmiş, giris yok) kart + isteğe bağlı bugün alınmış kartlar + 100'lük havuz */
const kur = (n, bugunAlinan, ek) => fx.durumBos(Object.assign({
  havuz: [fx.havuzGrubu(1000, 0, 100)],
  kelime: fx.kartlar(n).concat(fx.kartlar(bugunAlinan || 0, { giris: BG, sonraki: BG }, 'b'))
}, ek || {}));

test('H4: HAVUZ_SABIT sabit yazılı değerlerle aynı (ESİK 40, 1..500, KOTA 10)', () => {
  const S = fx.mantik().HAVUZ_SABIT;
  assert.ok(S && typeof S === 'object', 'Logic.HAVUZ_SABIT is not an object: henüz yazılmadı');
  assert.equal(S.ESIK, SABIT.ESIK); assert.equal(S.ESIK_MIN, SABIT.ESIK_MIN); assert.equal(S.ESIK_MAX, SABIT.ESIK_MAX); assert.equal(S.KOTA, SABIT.KOTA);
});

test('H4: bekleyen = ESİK (40) iken kota kadar alınır; 41 iken 0 ve neden esik, aynı nesne', () => {
  const al = fx.fn('havuzAl');
  const e40 = al(kur(40), BG, SIMDI);
  assert.equal(e40.alinan, 10); assert.equal(e40.neden, 'alindi');
  const d41 = kur(41);
  const e41 = al(d41, BG, SIMDI);
  assert.equal(e41.alinan, 0); assert.equal(e41.neden, 'esik');
  assert.equal(e41.durum, d41, 'alınmadıysa durum aynı nesne');
  assert.equal(fx.fn('havuzSayisi')(e41.durum), 100);
  assert.equal(al(kur(0), BG, SIMDI).alinan, 10, 'bekleyen 0');
  assert.equal(al(kur(39), BG, SIMDI).alinan, 10, 'bekleyen 39');
});

test('H4: bugün alınmış kartlar bekleyene sayılmaz', () => {
  const al = fx.fn('havuzAl');
  // 40 bekleyen + 5 bugün alınmış (sonraki bugün, giris bugün): bekleyen hâlâ 40 → kalan hak 5 alınır
  const a = al(kur(40, 5), BG, SIMDI);
  assert.equal(a.alinan, 5); assert.equal(a.neden, 'alindi');
  assert.equal(a.durum.kelime.filter(k => k.giris === BG).length, 10);
  // 41 bekleyen + 5 bugün alınmış → eşik aşıldı → 0
  const b = al(kur(41, 5), BG, SIMDI);
  assert.equal(b.alinan, 0); assert.equal(b.neden, 'esik');
  // kota dolu, bekleyen eşikte: neden 'dolu'
  assert.equal(al(kur(40, 10), BG, SIMDI).neden, 'dolu');
  // alma sonrası bugünün 10 kartı bekleyeni artırmaz: ikinci çağrı yine dolu (esik değil)
  const c = al(kur(40), BG, SIMDI);
  assert.equal(al(c.durum, BG, SIMDI).neden, 'dolu');
  assert.equal(fx.fn('havuzKota')(c.durum, BG).bekleyen, 40);
});

test('H4: vadesi gelmemiş kartlar bekleyen değildir; sonraki = bugün olan (giris yok) bekleyendir', () => {
  const al = fx.fn('havuzAl'), kota = fx.fn('havuzKota');
  const ileri = kur(0, 0, { kelime: fx.kartlar(200, { sonraki: gun(1) }) });
  assert.equal(kota(ileri, BG).bekleyen, 0);
  assert.equal(al(ileri, BG, SIMDI).alinan, 10);
  const bugunVade = kur(0, 0, { kelime: fx.kartlar(41, { sonraki: BG }) }); // Toplu ekle kartı gibi: giris yok, sonraki bugün
  assert.equal(kota(bugunVade, BG).bekleyen, 41);
  assert.equal(al(bugunVade, BG, SIMDI).neden, 'esik');
});

test('H4: eşik ayarı kullanılır (esik 5, 1, 500) ve kota ayarıyla birlikte çalışır', () => {
  const al = fx.fn('havuzAl');
  assert.equal(al(kur(5, 0, { ayar: ayar(10, 5) }), BG, SIMDI).alinan, 10, 'esik 5, bekleyen 5');
  assert.equal(al(kur(6, 0, { ayar: ayar(10, 5) }), BG, SIMDI).alinan, 0, 'esik 5, bekleyen 6');
  assert.equal(al(kur(1, 0, { ayar: ayar(10, 1) }), BG, SIMDI).alinan, 10, 'esik 1, bekleyen 1');
  assert.equal(al(kur(2, 0, { ayar: ayar(10, 1) }), BG, SIMDI).alinan, 0, 'esik 1, bekleyen 2');
  assert.equal(al(kur(500, 0, { ayar: ayar(10, 500) }), BG, SIMDI).alinan, 10, 'esik 500, bekleyen 500');
  assert.equal(al(kur(501, 0, { ayar: ayar(10, 500) }), BG, SIMDI).alinan, 0, 'esik 500, bekleyen 501');
  assert.equal(al(kur(40, 0, { ayar: ayar(3, 40) }), BG, SIMDI).alinan, 3, 'kota 3');
});

test('H4: kota 0 = duraklat: alma yok, neden duraklat (eşikten önce gelir), aynı nesne', () => {
  const al = fx.fn('havuzAl'), kota = fx.fn('havuzKota');
  [kur(0, 0, { ayar: ayar(0, 40) }), kur(100, 0, { ayar: ayar(0, 40) })].forEach((d) => {
    const r = al(d, BG, SIMDI);
    assert.equal(r.alinan, 0); assert.equal(r.neden, 'duraklat'); assert.equal(r.durum, d);
    assert.equal(kota(d, BG).neden, 'duraklat');
  });
});

test('H4: havuzKota nedenleri: alinabilir, esik, dolu, bos, duraklat', () => {
  const kota = fx.fn('havuzKota');
  assert.equal(kota(kur(0), BG).neden, 'alinabilir');
  assert.equal(kota(kur(41), BG).neden, 'esik');
  assert.equal(kota(kur(0, 10), BG).neden, 'dolu');
  assert.equal(kota(kur(0, 0, { havuz: [] }), BG).neden, 'bos');
  assert.equal(kota(kur(0, 0, { ayar: ayar(0, 40) }), BG).neden, 'duraklat');
  const k = kota(kur(41, 3), BG);
  assert.equal(k.bekleyen, 41); assert.equal(k.kullanilan, 3); assert.equal(k.esik, 40); assert.equal(k.kota, 10);
});

test('H4: telafi yok: iki gün boş, üçüncü gün KOTA kadar (10), 30 değil', () => {
  const al = fx.fn('havuzAl');
  const gun1 = al(kur(0), gun(0), SIMDI);                     // gün 1: 10 alındı
  assert.equal(gun1.alinan, 10);
  // gün 2 ve gün 3 hiç açılmadı; gün 4:
  const gun4 = al(gun1.durum, gun(3), SIMDI + 3 * fx.GUN_MS);
  assert.equal(gun4.alinan, 10, 'üç günlük ara: yalnız KOTA');
  assert.equal(gun4.durum.kelime.length, 20, 'toplam kart 20 (40 değil)');
  assert.equal(gun4.durum.kelime.filter(k => k.giris === gun(3)).length, 10);
  assert.equal(al(gun4.durum, gun(3), SIMDI + 3 * fx.GUN_MS).alinan, 0, 'gün 4 ikinci çağrı');
  // çok uzun ara (30 gün) de aynı
  const gun34 = al(gun4.durum, gun(33), SIMDI + 33 * fx.GUN_MS);
  assert.equal(gun34.alinan, 10, '30 günlük ara: yine KOTA');
  assert.equal(gun34.durum.kelime.length, 30);
});

test('H4: her gün açılsa da (hiç çalışılmasa) düzenleyici: 10,20,30,40,50 kart, sonra eşik durdurur', () => {
  const al = fx.fn('havuzAl');
  let d = kur(0); const toplam = [], nedenler = [];
  for (let k = 0; k < 10; k++) {
    const r = al(d, gun(k), SIMDI + k * fx.GUN_MS);
    d = r.durum; toplam.push(d.kelime.length); nedenler.push(r.neden);
  }
  assert.deepEqual(toplam, [10, 20, 30, 40, 50, 50, 50, 50, 50, 50]);
  assert.deepEqual(nedenler, ['alindi', 'alindi', 'alindi', 'alindi', 'alindi', 'esik', 'esik', 'esik', 'esik', 'esik']);
});

test('H4: bir gün atlamak toplamı değiştirmez (alınan günlerin toplamı = gün sayısı x KOTA, telafi yok)', () => {
  const al = fx.fn('havuzAl');
  // açık günler: 0, 1, 4, 5 (2 ve 3 atlandı); her açık gün 10 → 40 kart, ikinci gün sonra eşik çalışmaz çünkü bekleyen ≤ 40
  let d = kur(0), alinan = [];
  [0, 1, 4, 5].forEach((k) => { const r = al(d, gun(k), SIMDI + k * fx.GUN_MS); d = r.durum; alinan.push(r.alinan); });
  assert.deepEqual(alinan, [10, 10, 10, 10]);
  assert.equal(d.kelime.length, 40);
});
