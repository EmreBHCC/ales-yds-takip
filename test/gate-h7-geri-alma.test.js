/* KAPI H7: geri alma güvenliği (Çekirdek döngü: "Geri alma güvenliği", HK4).
   Çalıştır: node --test test/gate-h7-geri-alma.test.js

   Ölçülen: havuzGeriAl yalnız en son (iptal olmayan) yüklemenin HÂLÂ havuzda bekleyen öğelerini siler (silinen = sayı), grubu
   iptal:true + boş `o` ile iskelet olarak bırakır; alınmış kartlara, `silinen` haritasına ve başka gruplara dokunmaz. havuzBosalt tüm
   grupları iptal iskeletine çevirir, kartlara dokunmaz. Çalışılmış (kutu > 0) kart hiçbir yoldan silinmez/değişmez. Aynı ms'de iki
   yükleme benzersiz kimlik alır ve ayrı geri alınır. İptal edilen grubun öğeleri sonraki alma ile geri gelmez.
   İHLALDE: çalışılmış kart kaybolur, başka yüklemenin ya da alınmış kelimenin kartı silinir, geri alma öğeleri başka gruptan da siler,
            iptal edilen öğeler sonraki gün yeniden kart olur.
   Sentetik veri: test/havuz-fixture.js.

   VARSAYIM: "en son grup" = havuz dizisindeki (t, id) sırasının sonundaki iptal OLMAYAN grup. Tükenmiş (o boş) ama iptal edilmemiş son grup
             "son yükleme" sayılır: geri al onu iptal eder (silinen 0) ve eski gruplara geçmez (sözleşme: "son yükleme = son grup").
   VARSAYIM: iptal edilecek bir şey yoksa dönen durum girdiyle derin eşittir (aynı nesne olması şart değil).
   VARSAYIM: aynı ms'de ikinci yüklemede ikinci grubun t'si birinciden büyüktür (+1) ve id = t.toString(36). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./havuz-fixture.js');

const SABIT = { KOTA: 10 };
const BG = '2026-12-10';
const SIMDI = Date.UTC(2026, 11, 10, 9, 0, 0);
const iskelet = (d) => d.havuz.map(g => [g.id, g.t, g.o.length, !!g.iptal]);
const bekleyen = (d) => d.havuz.reduce((n, g) => n + g.o.length, 0);

/* 3 yükleme (30 + 20 + 15), 10 kart alınmış; ilk alınan kart çalışılmış (kutu 3), ayrıca eski kutu 2 kart */
function kur() {
  const yukle = fx.fn('havuzYukle'), al = fx.fn('havuzAl');
  let d = fx.durumBos({ kelime: fx.kartlar(2, { kutu: 2, sonraki: '2099-01-01', son: '2026-12-01' }, 'e') });
  d = yukle(d, fx.metin(0, 30), SIMDI).durum;
  d = yukle(d, fx.metin(100, 20), SIMDI + 1000).durum;
  d = yukle(d, fx.metin(200, 15), SIMDI + 2000).durum;
  d = al(d, BG, SIMDI + 3000).durum;
  const k0 = d.kelime[2];
  d.kelime[2] = Object.assign({}, k0, { kutu: 3, son: BG, sonraki: '2026-12-26' }); // çalışılmış: Boşluk/Leitner'de ilerlemiş
  return d;
}
const calisilmis = (d) => d.kelime.filter(k => k.kutu > 0);

test('H7: HAVUZ_SABIT.KOTA sabit yazılı değerle aynı (10)', () => {
  const S = fx.mantik().HAVUZ_SABIT;
  assert.ok(S && typeof S === 'object', 'Logic.HAVUZ_SABIT is not an object: henüz yazılmadı');
  assert.equal(S.KOTA, SABIT.KOTA);
});

test('H7: kurulum: 3 grup, 10 kart alınmış (eski grup 20 bekler), çalışılmış kart var', () => {
  const d = kur();
  assert.equal(d.havuz.length, 3);
  assert.deepEqual(d.havuz.map(g => g.o.length), [20, 20, 15]);
  assert.equal(d.kelime.length, 12);
  assert.equal(calisilmis(d).length, 3);
});

test('H7: son yüklemeyi geri al: yalnız o grubun bekleyenleri silinir; kartlar ve başka gruplar aynen', () => {
  const geri = fx.fn('havuzGeriAl');
  const d = kur(), once = fx.kopya(d);
  const r = geri(d, SIMDI + 9000);
  assert.deepEqual(d, once, 'girdi değişmemeli');
  assert.equal(typeof r.silinen, 'number');
  assert.equal(r.silinen, 15, 'son grup 15 bekleyen');
  assert.equal(r.durum.havuz.length, 3, 'grup iskeleti kalır');
  assert.equal(r.durum.havuz[2].iptal, true);
  assert.deepEqual(r.durum.havuz[2].o, []);
  assert.deepEqual(r.durum.havuz[2].id, d.havuz[2].id); assert.equal(r.durum.havuz[2].t, d.havuz[2].t);
  assert.deepEqual(r.durum.havuz[0], d.havuz[0], 'eski grup aynen');
  assert.deepEqual(r.durum.havuz[1], d.havuz[1], 'ikinci grup aynen');
  assert.deepEqual(r.durum.kelime, d.kelime, 'kart dizisi aynen (alınmış ve çalışılmış kartlara dokunulmaz)');
  assert.deepEqual(r.durum.silinen, d.silinen, 'mezar taşı üretilmez');
});

test('H7: art arda geri alma: 15, 20, 20 sonra 0; kartlar hiç değişmez', () => {
  const geri = fx.fn('havuzGeriAl');
  let d = kur(); const kartlar = fx.kopya(d.kelime), silinenler = [];
  for (let i = 0; i < 4; i++) {
    const r = geri(d, SIMDI + 9000 + i);
    silinenler.push(r.silinen);
    assert.deepEqual(r.durum.kelime, kartlar, i + '. geri almada kartlar aynen');
    assert.equal(calisilmis(r.durum).length, 3, 'çalışılmış kart kaybolmadı');
    d = r.durum;
  }
  assert.deepEqual(silinenler, [15, 20, 20, 0]);
  assert.equal(bekleyen(d), 0);
  assert.deepEqual(d.havuz.map(g => !!g.iptal), [true, true, true]);
  const son = geri(d, SIMDI + 99999);
  assert.equal(son.silinen, 0);
  assert.deepEqual(son.durum, d, 'yapacak bir şey kalmadı: değişiklik yok');
});

test('H7: geri alınan grubun öğeleri sonraki alma ile kart olmaz', () => {
  const geri = fx.fn('havuzGeriAl'), al = fx.fn('havuzAl');
  const d = geri(kur(), SIMDI + 9000).durum;                         // g3 (200..214) iptal
  const gun2 = al(d, fx.mantik().gunEkle(BG, 1), SIMDI + fx.GUN_MS);
  assert.equal(gun2.alinan, 10, 'alma g1/g2 kalanından sürer');
  const alinan = gun2.durum.kelime.slice(12).map(k => k.en);
  assert.deepEqual(alinan, Array.from({ length: 10 }, (_, i) => fx.en(10 + i)));
  alinan.concat(fx.havuzEnleri(gun2.durum)).forEach(e => assert.ok(!Array.from({ length: 15 }, (_, i) => fx.en(200 + i)).includes(e), 'iptal edilen grubun öğesi: ' + e));
});

test('H7: iptal grubun kelimesi sonradan yeniden yüklenebilir (kartta değilse yinelenen değildir)', () => {
  const geri = fx.fn('havuzGeriAl'), yukle = fx.fn('havuzYukle');
  const d = geri(kur(), SIMDI + 9000).durum;
  const s = yukle(d, fx.metin(200, 3), SIMDI + 10000);
  assert.equal(s.rapor.eklendi, 3);
  assert.equal(s.durum.havuz.length, 4);
});

test('H7: havuzu boşalt: tüm gruplar iptal iskeleti, kartlara dokunulmaz; silinen = bekleyen toplamı', () => {
  const bosalt = fx.fn('havuzBosalt');
  const d = kur(), once = fx.kopya(d);
  const r = bosalt(d, SIMDI + 9000);
  assert.deepEqual(d, once, 'girdi değişmemeli');
  assert.equal(r.silinen, 55);
  assert.deepEqual(r.durum.havuz.map(g => [g.id, g.t, g.o.length, g.iptal]), d.havuz.map(g => [g.id, g.t, 0, true]));
  assert.deepEqual(r.durum.kelime, d.kelime);
  assert.deepEqual(r.durum.silinen, d.silinen);
  assert.equal(calisilmis(r.durum).length, 3);
  const ikinci = bosalt(r.durum, SIMDI + 9500);
  assert.equal(ikinci.silinen, 0); assert.deepEqual(ikinci.durum, r.durum);
  assert.equal(fx.fn('havuzSayisi')(r.durum), 0);
});

test('H7: aynı ms\'de iki yükleme benzersiz kimlik alır; geri al yalnız sonuncuyu siler', () => {
  const yukle = fx.fn('havuzYukle'), geri = fx.fn('havuzGeriAl');
  let d = yukle(fx.durumBos(), fx.metin(0, 12), SIMDI).durum;
  d = yukle(d, fx.metin(50, 7), SIMDI).durum;              // aynı ms
  assert.equal(d.havuz.length, 2);
  assert.notEqual(d.havuz[0].id, d.havuz[1].id, 'kimlikler benzersiz');
  assert.ok(d.havuz[1].t > d.havuz[0].t, 't artırılır: (t, id) sırası içe aktarma sırasıdır');
  d.havuz.forEach(g => assert.equal(g.id, g.t.toString(36), 'id = t.toString(36)'));
  const r = geri(d, SIMDI + 5000);
  assert.equal(r.silinen, 7);
  assert.deepEqual(r.durum.havuz[0], d.havuz[0]);
  assert.equal(r.durum.havuz[1].iptal, true);
});

test('H7: son grup tükenmişse (o boş, iptal değil) geri al onu iptal eder, eski gruba geçmez', () => {
  const geri = fx.fn('havuzGeriAl');
  const d = fx.durumBos({ havuz: [fx.havuzGrubu(1000, 0, 5), { id: (2000).toString(36), t: 2000, o: [] }], kelime: fx.kartlar(3, { sonraki: '2099-01-01', kutu: 1 }) });
  const r = geri(d, SIMDI);
  assert.equal(r.silinen, 0);
  assert.equal(r.durum.havuz[1].iptal, true);
  assert.deepEqual(r.durum.havuz[0], d.havuz[0], 'önceki yükleme dokunulmaz');
  assert.deepEqual(r.durum.kelime, d.kelime);
});

test('H7: havuz yokken / boşken geri al ve boşalt zararsız', () => {
  const geri = fx.fn('havuzGeriAl'), bosalt = fx.fn('havuzBosalt');
  const d = fx.durumBos({ kelime: fx.kartlar(2, { kutu: 4, sonraki: '2099-01-01' }) });
  const g = geri(d, SIMDI), b = bosalt(d, SIMDI);
  assert.equal(g.silinen, 0); assert.equal(b.silinen, 0);
  assert.deepEqual(g.durum, d); assert.deepEqual(b.durum, d);
});

test('H7: yükleme çalışılmış kartın kelimesini havuza almaz ve karta dokunmaz (hiçbir yoldan silme/değişme yok)', () => {
  const yukle = fx.fn('havuzYukle');
  const d = kur();
  const calisan = d.kelime.filter(k => k.kutu > 0);
  const metin = calisan.map(k => k.en + ' - başka karşılık').join('\n');
  const s = yukle(d, metin, SIMDI + 7000);
  assert.equal(s.rapor.eklendi, 0); assert.equal(s.rapor.yinelenen, calisan.length);
  assert.deepEqual(s.durum.kelime, d.kelime);
  assert.equal(iskelet(s.durum).length, 3);
});
