/* KAPI H1: yinelenen denetimi (IMPLEMENTATION.md "Kelime havuzu" SÖZLEŞME: havuzYukle, havuzAnahtar).
   Çalıştır: node --test test/gate-h1-yinelenen.test.js

   Ölçülen: 250 satırlık yükleme: 3'ü mevcut kartla, 2'si havuzla çakışıyor, 1 kelime kendi içinde iki kez geçiyor, 2 satır geçersiz
   → rapor eklendi 242 (= 250 - 3 - 2 - 1 - 2), yinelenen 6, geçersiz 2. Büyük/küçük harf duyarsız. Aynı metni ikinci kez yüklemek 0 ekler.
   İHLALDE: aynı kelimeden ikinci kart/havuz öğesi oluşur (havuzda ya da havuz+kart olarak çift kelime), rapor sayıları tutmaz,
            ikinci yükleme yeni grup açar.
   Sentetik veri: test/havuz-fixture.js (gerçek sözcük yok).

   VARSAYIM: kapıdaki "244 eklendi" örneği (goal) aritmetik olarak 250-3-2-1-2 = 242'ye eşittir; 244+4+2 ayrı bir örnektir. Burada 242 sınanır.
   VARSAYIM: "kendi içinde iki kez" = aynı kelime iki satırda; ilk satır eklenir, ikincisi yinelenen sayılır (1 yinelenen).
   VARSAYIM: ikinci yüklemede kendi içindeki yinelenen de, ilk geçişi artık havuzda olduğundan yinelenen sayılır: 248 yinelenen, 2 geçersiz.
   VARSAYIM: havuzYukle'ye giren durumda `havuz` dizisi vardır (durumBos). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./havuz-fixture.js');

const SABIT = { KOTA: 10, ESIK: 40 };
const SIMDI = Date.UTC(2026, 11, 10, 9, 0, 0);

/* 250 satırlık yükleme ve beklenen durum */
function kur() {
  const kart = (i, enMetin) => ({ id: 'kk' + i, en: enMetin, tr: 'eski karşılık', ornek: '', kutu: 0, sonraki: '2099-01-01' });
  const durum = fx.durumBos({
    kelime: [kart(10, fx.en(10)), kart(11, fx.en(11).replace(/^./, 'X')), kart(12, fx.en(12))],
    havuz: [{ id: (1000).toString(36), t: 1000, o: [fx.oge(20), fx.oge(21)] }]
  });
  const satirlar = fx.satirlar(0, 250);
  satirlar[10] = fx.en(10).toUpperCase() + ' - yeni karşılık';           // karta çakışır (büyük harf)
  satirlar[11] = fx.en(11).toLowerCase() + ' - yeni karşılık';           // karta çakışır (kart "X..." ile başlar)
  satirlar[12] = '  ' + fx.en(12) + '   -   yeni karşılık  ';            // karta çakışır (boşluklu)
  satirlar[20] = fx.en(20).replace(/^./, 'X') + ' - yeni karşılık';      // havuza çakışır
  satirlar[21] = fx.en(21).toUpperCase() + ' - yeni karşılık';           // havuza çakışır
  satirlar[31] = fx.en(30).toUpperCase() + ' - başka karşılık';          // satır 30 ile aynı kelime (kendi içinde)
  satirlar[40] = 'ayraçsızsatır';                                        // geçersiz: ayraç yok
  satirlar[41] = 'a'.repeat(81) + ' - karşılık';                         // geçersiz: en 81 karakter
  const metin = satirlar.slice(0, 5).join('\n') + '\n\n' + satirlar.slice(5, 100).join('\r\n') + '\n   \n' + satirlar.slice(100).join('\n') + '\n';
  return { durum, metin };
}

test('H1: HAVUZ_SABIT sabit yazılı değerlerle aynı (KOTA 10, ESİK 40)', () => {
  const L = fx.mantik();
  assert.ok(L.HAVUZ_SABIT && typeof L.HAVUZ_SABIT === 'object', 'Logic.HAVUZ_SABIT is not an object: henüz yazılmadı');
  assert.equal(L.HAVUZ_SABIT.KOTA, SABIT.KOTA);
  assert.equal(L.HAVUZ_SABIT.ESIK, SABIT.ESIK);
});

test('H1: havuzAnahtar: kırp + küçük harf; bozuk girdide boş metin', () => {
  const a = fx.fn('havuzAnahtar');
  assert.equal(a('  Rely On '), 'rely on');
  assert.equal(a('ABC'), 'abc');
  [undefined, null, 5, {}, []].forEach(g => assert.equal(a(g), '', 'girdi=' + JSON.stringify(g)));
});

test('H1: 250 satır → 242 eklendi, 6 yinelenen, 2 geçersiz; sayılar tutar', () => {
  const yukle = fx.fn('havuzYukle');
  const { durum, metin } = kur();
  const once = fx.kopya(durum);
  const s = yukle(durum, metin, SIMDI);
  assert.deepEqual(durum, once, 'girdi durum değişmemeli');
  assert.notEqual(s.durum, durum, 'yeni nesne dönmeli');
  const r = s.rapor;
  assert.equal(r.satir, 250, 'satır (boş satırlar sayılmaz)');
  assert.equal(r.eklendi, 242);
  assert.equal(r.yinelenen, 6);
  assert.equal(r.gecersiz, 2);
  assert.equal(r.satir, r.eklendi + r.yinelenen + r.gecersiz);
  assert.equal(typeof r.grup, 'string');
});

test('H1: yeni grup sonda; öğeler en\\ttr; ikinci geçiş ve çakışanlar girmez; kartlar değişmez', () => {
  const { durum, metin } = kur();
  const s = fx.fn('havuzYukle')(durum, metin, SIMDI);
  const h = s.durum.havuz;
  assert.equal(h.length, 2, 'eski grup + yeni grup');
  assert.deepEqual(h[0], durum.havuz[0], 'eski grup aynen');
  const g = h[1];
  assert.equal(g.t, SIMDI);
  assert.equal(g.id, SIMDI.toString(36));
  assert.equal(s.rapor.grup, g.id);
  assert.equal(g.o.length, 242);
  g.o.forEach(x => assert.match(x, /^[^\t]+\t[^\t]+$/, 'öğe tek sekmeli en\\ttr: ' + x));
  const anahtarlar = fx.havuzEnleri(s.durum).map(fx.anahtar);
  assert.equal(new Set(anahtarlar).size, anahtarlar.length, 'havuzda aynı kelime iki kez yok');
  const kartAnahtar = s.durum.kelime.map(k => fx.anahtar(k.en));
  kartAnahtar.forEach(a => assert.ok(!anahtarlar.includes(a), 'hem kartta hem havuzda: ' + a));
  assert.deepEqual(s.durum.kelime, durum.kelime, 'durum.kelime değişmez');
  assert.ok(g.o.includes(fx.oge(30)), 'kendi içinde tekrar eden kelimenin İLK satırı kalır');
  assert.ok(!g.o.some(x => x.includes('başka karşılık')), 'ikinci geçiş eklenmez');
  assert.ok(!g.o.some(x => x.includes('yeni karşılık')), 'çakışan satırlar eklenmez');
  assert.equal(fx.fn('havuzSayisi')(s.durum), 2 + 242);
  assert.ok(s.durum.guncel >= SIMDI, 'guncel = max(guncel, simdi)');
});

test('H1: aynı metni ikinci kez yüklemek 0 ekler: durum aynı nesne, grup yok', () => {
  const yukle = fx.fn('havuzYukle');
  const { durum, metin } = kur();
  const a = yukle(durum, metin, SIMDI);
  const b = yukle(a.durum, metin, SIMDI + 5000);
  assert.equal(b.rapor.eklendi, 0);
  assert.equal(b.rapor.yinelenen, 248);
  assert.equal(b.rapor.gecersiz, 2);
  assert.equal(b.rapor.satir, 250);
  assert.equal(b.rapor.grup, null);
  assert.equal(b.durum, a.durum, 'eklendi 0 iken durum değişmez (aynı nesne)');
  assert.equal(b.durum.havuz.length, 2, 'boş grup açılmaz');
});

test('H1: yalnız geçersiz / boş metin → eklendi 0, grup yok, durum aynı nesne', () => {
  const yukle = fx.fn('havuzYukle');
  const d = fx.durumBos();
  ['', '\n\n  \n', 'tek kelime\nbaşka'].forEach((m) => {
    const s = yukle(d, m, SIMDI);
    assert.equal(s.rapor.eklendi, 0, JSON.stringify(m));
    assert.equal(s.rapor.grup, null);
    assert.equal(s.durum, d);
  });
  assert.equal(yukle(d, 'tek kelime\nbaşka', SIMDI).rapor.gecersiz, 2);
  assert.equal(yukle(d, '\n \n', SIMDI).rapor.satir, 0);
});

test('H1: uzunluk sınırları: en ≤ 80, tr ≤ 120 geçerli; 81 / 121 geçersiz', () => {
  const yukle = fx.fn('havuzYukle');
  const gecerli = 'a'.repeat(80) + ' - ' + 'ç'.repeat(120);
  const enUzun = 'a'.repeat(81) + ' - karşılık', trUzun = 'abc - ' + 'ç'.repeat(121);
  const s = yukle(fx.durumBos(), [gecerli, enUzun, trUzun].join('\n'), SIMDI);
  assert.deepEqual([s.rapor.satir, s.rapor.eklendi, s.rapor.yinelenen, s.rapor.gecersiz], [3, 1, 0, 2]);
});

test('H1: öğe biçimi: tr içindeki sekme boşluğa çevrilir; sekme ilk ayraçtır; mevcut ayraçlar (-, =, ;) çalışır', () => {
  const yukle = fx.fn('havuzYukle');
  const s = yukle(fx.durumBos(), ['alpha\tbeta\tgamma', 'delta = epsilon', 'zeta; eta', 'theta - iota - kappa'].join('\n'), SIMDI);
  assert.equal(s.rapor.eklendi, 4);
  assert.deepEqual(s.durum.havuz[0].o, ['alpha\tbeta gamma', 'delta\tepsilon', 'zeta\teta', 'theta\tiota - kappa']);
});

test('H1: bir sonraki yüklemede önceki yüklemenin kelimeleri yinelenen sayılır (gruplar arası)', () => {
  const yukle = fx.fn('havuzYukle');
  const a = yukle(fx.durumBos(), fx.metin(0, 30), SIMDI);
  const b = yukle(a.durum, fx.metin(20, 30), SIMDI + 1000); // 20..29 çakışır, 30..49 yeni
  assert.deepEqual([b.rapor.satir, b.rapor.eklendi, b.rapor.yinelenen, b.rapor.gecersiz], [30, 20, 10, 0]);
  assert.equal(b.durum.havuz.length, 2);
  assert.equal(b.durum.havuz[0].o.length, 30, 'eski grup değişmez');
});
