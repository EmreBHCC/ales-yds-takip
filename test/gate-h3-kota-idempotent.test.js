/* KAPI H3: kota ve idempotentlik (Pazarlık edilemez 3).
   Çalıştır: node --test test/gate-h3-kota-idempotent.test.js

   Ölçülen: aynı gün (bg) için havuzAl 1 kez de 5 kez de çağrılsa kart sayısı KOTA'yı (10) geçmez, sonuç aynı; ikinci çağrı alinan 0 ve
   girdiyle AYNI nesneyi döner. Kota kullanımı kartların `giris` tarihinden türer (başka cihazda alınmış kartlar sayılır); durumda
   yeni bir sayaç anahtarı yoktur (üst düzey, ayar ve grup anahtarları yalnız beklenen kadar; kartta yalnız `giris` ve `guncel` bulunur).
   İHLALDE: ikinci çağrı ek kart üretir (20, 50 kart), kota ayrı sayaçta tutulur ve ayrışır, alma girdi durumunu bozar.
   Sentetik veri: test/havuz-fixture.js.

   VARSAYIM: havuzAl'ın dönen `kullanilan`/`bekleyen` alanı alma ÖNCESİ mi SONRASI mı olduğu sözleşmede belirsiz: yalnız alma yapılmayan
             çağrılarda (değer iki durumda da aynı) sınanır. havuzKota salt okunur özettir; alma öncesi/sonrası durumda net sınanır.
   VARSAYIM: "alinan" = kart olarak eklenen sayı; kelime sırası H5'te, eşik/telafi H4'te. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./havuz-fixture.js');

const SABIT = { KOTA: 10, KOTA_MIN: 0, KOTA_MAX: 50, ESIK: 40 };
const BG = '2026-12-10';
const SIMDI = Date.UTC(2026, 11, 10, 9, 0, 0);

/* 100 öğelik tek gruplu havuz + 1 eski kart (anahtar karşılaştırması için kart biçimi) */
const kur = (ek) => fx.durumBos(Object.assign({ havuz: [fx.havuzGrubu(1000, 0, 100)], kelime: fx.kartlar(1, { sonraki: '2099-01-01' }) }, ek || {}));
const bugunKart = (d) => d.kelime.filter(k => k.giris === BG);
function tumAnahtarlar(o, kume) {
  if (Array.isArray(o)) o.forEach(x => tumAnahtarlar(x, kume));
  else if (o && typeof o === 'object') Object.keys(o).forEach(k => { kume.add(k); tumAnahtarlar(o[k], kume); });
  return kume;
}

test('H3: HAVUZ_SABIT sabit yazılı değerlerle aynı (KOTA 10, 0..50, ESİK 40)', () => {
  const S = fx.mantik().HAVUZ_SABIT;
  assert.ok(S && typeof S === 'object', 'Logic.HAVUZ_SABIT is not an object: henüz yazılmadı');
  assert.equal(S.KOTA, SABIT.KOTA); assert.equal(S.KOTA_MIN, SABIT.KOTA_MIN); assert.equal(S.KOTA_MAX, SABIT.KOTA_MAX); assert.equal(S.ESIK, SABIT.ESIK);
});

test('H3: ilk çağrı KOTA kart alır; kartlar giris = bugün; havuzdan düşer', () => {
  const al = fx.fn('havuzAl');
  const d = kur(), once = fx.kopya(d);
  const a = al(d, BG, SIMDI);
  assert.deepEqual(d, once, 'girdi durum değişmemeli');
  assert.equal(a.alinan, 10);
  assert.equal(a.neden, 'alindi');
  assert.equal(bugunKart(a.durum).length, 10);
  assert.equal(a.durum.kelime.length, 11);
  assert.equal(fx.fn('havuzSayisi')(a.durum), 90);
  assert.ok(a.durum.guncel >= SIMDI);
});

test('H3: aynı gün 1 kez de 5 kez de çağrılsa kart sayısı KOTA; ikinci çağrı alinan 0 ve aynı nesne', () => {
  const al = fx.fn('havuzAl');
  let d = kur(); const ilk = al(d, BG, SIMDI); d = ilk.durum;
  for (let i = 0; i < 4; i++) {
    const r = al(d, BG, SIMDI + (i + 1) * 3600000); // gün içinde farklı saatler
    assert.equal(r.alinan, 0, (i + 2) + '. çağrı');
    assert.equal(r.neden, 'dolu');
    assert.equal(r.durum, d, 'alinan 0 iken durum girdiyle aynı nesne');
    assert.equal(r.kullanilan, 10, 'dolu: kullanilan KOTA');
    assert.equal(r.bekleyen, 0);
    d = r.durum;
  }
  assert.equal(bugunKart(d).length, 10);
  assert.equal(fx.fn('havuzSayisi')(d), 90);
  assert.deepEqual(d, ilk.durum, 'beş çağrı sonunda durum tek çağrıyla aynı');
});

test('H3: aynı girdiden aynı sonuç (belirleyici): iki cihaz aynı durumdan aynı kartları alır', () => {
  const al = fx.fn('havuzAl');
  const d = kur();
  const a = al(d, BG, SIMDI), b = al(fx.kopya(d), BG, SIMDI);
  assert.deepEqual(a, b);
});

test('H3: kota kullanımı `giris` tarihinden türer (başka cihazın kartları sayılır)', () => {
  const al = fx.fn('havuzAl');
  const dun = '2026-12-09';
  // 4 kart bugün alınmış → 6 hak
  let d = kur({ kelime: fx.kartlar(4, { giris: BG, sonraki: BG }, 'b') });
  let a = al(d, BG, SIMDI);
  assert.equal(a.alinan, 6); assert.equal(bugunKart(a.durum).length, 10);
  // 10 kart bugün alınmış → hak yok
  d = kur({ kelime: fx.kartlar(10, { giris: BG, sonraki: BG }, 'b') });
  a = al(d, BG, SIMDI);
  assert.equal(a.alinan, 0); assert.equal(a.neden, 'dolu'); assert.equal(a.durum, d);
  // dün alınmışlar bugünün kotasına sayılmaz
  d = kur({ kelime: fx.kartlar(10, { giris: dun, sonraki: dun }, 'b') });
  a = al(d, BG, SIMDI);
  assert.equal(a.alinan, 10, 'dünkü giris bugünün kotasını yemez');
  // giris taşımayan (Toplu ekle) kartlar kotaya sayılmaz
  d = kur({ kelime: fx.kartlar(10, { sonraki: BG }, 'b') });
  a = al(d, BG, SIMDI);
  assert.equal(a.alinan, 10, 'Toplu ekle kartları (giris yok) kotayı yemez');
});

test('H3: ayrı sayaç yok: yeni anahtarlar yalnız havuz/giris/guncel; kart biçimi sözleşmedeki gibi', () => {
  const al = fx.fn('havuzAl');
  const d = kur();
  const a = al(d, BG, SIMDI);
  const once = tumAnahtarlar(d, new Set()), sonra = tumAnahtarlar(a.durum, new Set());
  const yeni = [...sonra].filter(k => !once.has(k)).sort();
  assert.deepEqual(yeni, ['giris'], "yeni anahtar adı yalnız 'giris' (guncel üst düzeyde zaten var; kart biçimi aşağıda tam sınanır)");
  assert.deepEqual(Object.keys(a.durum).sort(), Object.keys(d).sort(), 'üst düzey anahtar eklenmez');
  assert.deepEqual(Object.keys(a.durum.ayar).sort(), Object.keys(d.ayar).sort(), 'ayar anahtarı eklenmez');
  a.durum.havuz.forEach(g => Object.keys(g).forEach(k => assert.ok(['id', 't', 'o', 'iptal'].includes(k), 'grup anahtarı: ' + k)));
  bugunKart(a.durum).forEach((k, i) => {
    assert.deepEqual(Object.keys(k).sort(), ['en', 'giris', 'guncel', 'id', 'kutu', 'ornek', 'sonraki', 'tr']);
    assert.deepEqual(k, { id: 'h-' + fx.anahtar(fx.en(i)), en: fx.en(i), tr: fx.tr(i), ornek: '', kutu: 0, sonraki: BG, giris: BG, guncel: SIMDI });
  });
});

test('H3: kota ayarı kullanılır; kota sonradan artarsa aynı gün yalnız farkı alır (kayıttan türer)', () => {
  const al = fx.fn('havuzAl');
  const ayar = (kota) => Object.assign({}, fx.durumBos().ayar, { havuz: { kota: kota, esik: 40 } });
  assert.equal(al(kur({ ayar: ayar(3) }), BG, SIMDI).alinan, 3);
  assert.equal(al(kur({ ayar: ayar(50) }), BG, SIMDI).alinan, 50);
  const a = al(kur(), BG, SIMDI);                                   // KOTA 10 alındı
  const b = al(Object.assign({}, a.durum, { ayar: ayar(12) }), BG, SIMDI);
  assert.equal(b.alinan, 2, 'kota 12 → bugün toplam 12');
  assert.equal(bugunKart(b.durum).length, 12);
  const c = al(Object.assign({}, a.durum, { ayar: ayar(4) }), BG, SIMDI); // kota düşürüldü: eksi alma yok, kart silinmez
  assert.equal(c.alinan, 0);
  assert.equal(c.durum.kelime.length, a.durum.kelime.length);
});

test('H3: havuz boş → neden bos, alma yok, aynı nesne; havuz kotadan küçükse hepsi alınır', () => {
  const al = fx.fn('havuzAl');
  const bos = kur({ havuz: [] });
  const r = al(bos, BG, SIMDI);
  assert.equal(r.alinan, 0); assert.equal(r.neden, 'bos'); assert.equal(r.durum, bos);
  const az = kur({ havuz: [fx.havuzGrubu(1000, 0, 4)] });
  const s = al(az, BG, SIMDI);
  assert.equal(s.alinan, 4); assert.equal(s.neden, 'alindi'); assert.equal(fx.fn('havuzSayisi')(s.durum), 0);
  assert.equal(al(s.durum, BG, SIMDI).neden, 'bos');
});

test('H3: havuzKota salt okunur özet: alma öncesi alinabilir, sonrası dolu', () => {
  const kota = fx.fn('havuzKota'), al = fx.fn('havuzAl');
  const d = kur(), once = fx.kopya(d);
  assert.deepEqual(kota(d, BG), { kullanilan: 0, kota: 10, esik: 40, bekleyen: 0, havuz: 100, neden: 'alinabilir' });
  assert.deepEqual(d, once, 'havuzKota durumu değiştirmez');
  const a = al(d, BG, SIMDI);
  assert.deepEqual(kota(a.durum, BG), { kullanilan: 10, kota: 10, esik: 40, bekleyen: 0, havuz: 90, neden: 'dolu' });
  assert.equal(kota(kur({ havuz: [] }), BG).neden, 'bos');
});
