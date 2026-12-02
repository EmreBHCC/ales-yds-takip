/* KAPI H5: sıra ve alanlar (Çekirdek döngü: "Havuz sırası içe aktarma sırasıdır").
   Çalıştır: node --test test/gate-h5-sira.test.js

   Ölçülen: dosyaSirala ad sırasına dizer (büyük/küçük harf duyarsız, sayılar doğal: A2 < A10, A01 < a2, A01 < B01);
   çoklu dosya = ad sırasıyla birleşik metin → tek grup, öğeler dosya sırasında; alma havuzun başından (grup sırası, grup içi sıra) yapılır;
   alınan kart {id 'h-'+anahtar, en, tr, ornek '', kutu 0, sonraki bugün, giris bugün, guncel simdi} taşır; öğe karta dönünce havuzdan düşer,
   tükenen grup boş `o` ile kalır (silinmez, iptal değil); tutarsızlıkta (kelime zaten kartta) kart üretilmez ve havuzdan düşer;
   alınan kartlar normal Leitner/Boşluk akışına girer (bosluKuyruk, kartCevapla, bosluCevapla).
   İHLALDE: sıra bozulur (B01 A01'den önce gelir, son kelime ilk alınır), kelime hem havuzda hem kartta kalır, alınan kart Leitner'e girmez.
   Sentetik veri: test/havuz-fixture.js.

   VARSAYIM: doğal sıralama: ardışık rakamlar sayı olarak karşılaştırılır (a2 < A10); eşit sayılarda ('A01' ve 'A1') sırası sınanmaz.
   VARSAYIM: dosyaSirala çıktısındaki her öğe yalnız {ad, metin} alanlarını taşır (sözleşme: [{ad, metin}]).
   VARSAYIM: tutarsızlık testinde havuz öğesi sayısı hak'tan küçüktür; kota ayarı bu yüzden tutarsız öğenin hak yiyip yemediğini sınamaz.
   VARSAYIM: bosluKuyruk sırası (sonraki, id) olduğundan kuyruk içeriği küme olarak sınanır. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./havuz-fixture.js');

const SABIT = { KOTA: 10, ESIK: 40 };
const BG = '2026-12-10';
const SIMDI = Date.UTC(2026, 11, 10, 9, 0, 0);
const gun = (n) => fx.mantik().gunEkle(BG, n);
const enler = (kartlar) => kartlar.map(k => k.en);
const aralik = (bas, n) => { const a = []; for (let i = bas; i < bas + n; i++) a.push(fx.en(i)); return a; };
function sahteDepo(durum) {
  let ham = JSON.stringify(durum);
  const d = { yazim: 0, oku() { return JSON.parse(ham); }, yaz(y) { d.yazim++; ham = JSON.stringify(y); }, son() { return JSON.parse(ham); } };
  return d;
}

test('H5: HAVUZ_SABIT.KOTA sabit yazılı değerle aynı (10)', () => {
  const S = fx.mantik().HAVUZ_SABIT;
  assert.ok(S && typeof S === 'object', 'Logic.HAVUZ_SABIT is not an object: henüz yazılmadı');
  assert.equal(S.KOTA, SABIT.KOTA);
});

test('H5: dosyaSirala: ad sırası (büyük/küçük harf duyarsız, doğal sayı); yeni dizi; girdi değişmez', () => {
  const sirala = fx.fn('dosyaSirala');
  const girdi = ['B01.txt', 'A10.txt', 'a2.txt', 'A01.txt', 'A9.txt'].map((ad, i) => ({ ad: ad, metin: 'm' + i }));
  const once = fx.kopya(girdi);
  const s = sirala(girdi);
  assert.deepEqual(girdi, once, 'girdi dizisi değişmemeli');
  assert.notEqual(s, girdi, 'yeni dizi dönmeli');
  assert.deepEqual(s.map(f => f.ad), ['A01.txt', 'a2.txt', 'A9.txt', 'A10.txt', 'B01.txt']);
  assert.deepEqual(s[0], { ad: 'A01.txt', metin: 'm3' }, 'öğe {ad, metin}');
  assert.deepEqual(sirala([]), []);
  assert.deepEqual(sirala([{ ad: 'B01.txt', metin: 'b' }, { ad: 'A01.txt', metin: 'a' }]).map(f => f.metin), ['a', 'b'], 'B01, A01 ters verilse de A01 önce');
});

test('H5: dosyaSirala: 29 parça rastgele karışık verilse de A01..C09 sırasına gelir', () => {
  const dosyalar = fx.parcaDosyalari(6850, 29);
  const karisik = dosyalar.slice().sort((a, b) => ((a.bas * 7919) % 31) - ((b.bas * 7919) % 31) || b.bas - a.bas).map(f => ({ ad: f.ad, metin: f.metin }));
  assert.notDeepEqual(karisik.map(f => f.ad), dosyalar.map(f => f.ad), 'kurulum: sıra gerçekten karışık');
  const s = fx.fn('dosyaSirala')(karisik);
  assert.deepEqual(s.map(f => f.ad), dosyalar.map(f => f.ad));
  assert.equal(s[0].ad, 'A01.txt'); assert.equal(s[10].ad, 'B01.txt'); assert.equal(s[28].ad, 'C09.txt');
});

test('H5: çoklu dosya: ad sırasıyla birleşik tek grup; havuz sırası = dosya sırası', () => {
  const sirala = fx.fn('dosyaSirala'), yukle = fx.fn('havuzYukle');
  const B = { ad: 'B01.txt', metin: fx.metin(100, 5) }, A = { ad: 'A01.txt', metin: fx.metin(0, 5) + '\n' }; // seçim sırası ters
  const birlesik = sirala([B, A]).map(f => f.metin).join('\n');
  const s = yukle(fx.durumBos(), birlesik, SIMDI);
  assert.equal(s.rapor.eklendi, 10);
  assert.equal(s.durum.havuz.length, 1, 'tek yükleme = tek grup');
  assert.deepEqual(fx.havuzEnleri(s.durum), aralik(0, 5).concat(aralik(100, 5)));
});

test('H5: kartlar havuza girdikleri sırayla alınır (kota 10, ertesi gün sonraki 10); alanlar doğru', () => {
  const al = fx.fn('havuzAl'), yukle = fx.fn('havuzYukle');
  const d0 = yukle(fx.durumBos(), fx.metin(0, 35), SIMDI).durum;
  const g1 = al(d0, gun(0), SIMDI);
  assert.deepEqual(enler(g1.durum.kelime), aralik(0, 10), 'ilk 10 kelime, havuz sırasıyla');
  g1.durum.kelime.forEach((k, i) => assert.deepEqual(k, { id: 'h-' + fx.anahtar(fx.en(i)), en: fx.en(i), tr: fx.tr(i), ornek: '', kutu: 0, sonraki: gun(0), giris: gun(0), guncel: SIMDI }));
  assert.deepEqual(fx.havuzEnleri(g1.durum), aralik(10, 25), 'kalan havuz baştan kesilmiş, sırası aynı');
  const g2 = al(g1.durum, gun(1), SIMDI + fx.GUN_MS);
  assert.deepEqual(enler(g2.durum.kelime), aralik(0, 20), 'ertesi gün sıradaki 10');
  assert.deepEqual(g2.durum.kelime.slice(10).map(k => k.giris), Array(10).fill(gun(1)));
  assert.deepEqual(g2.durum.kelime.slice(0, 10).map(k => k.giris), Array(10).fill(gun(0)), 'önceki kartlar dokunulmaz');
});

test('H5: kart kimliği belirli: en büyük/küçük harf korunur, id = h-<anahtar>', () => {
  const d = fx.durumBos({ havuz: [{ id: (1000).toString(36), t: 1000, o: ['Rely On\tbağlı olmak', 'ALPHA\tbirinci'] }] });
  const a = fx.fn('havuzAl')(d, BG, SIMDI);
  assert.deepEqual(a.durum.kelime.map(k => [k.id, k.en, k.tr]), [['h-rely on', 'Rely On', 'bağlı olmak'], ['h-alpha', 'ALPHA', 'birinci']]);
});

test('H5: çok yüklemeli havuz: önce eski grup, sonra yeni; tükenen grup boş kalır (silinmez, iptal değil)', () => {
  const yukle = fx.fn('havuzYukle'), al = fx.fn('havuzAl');
  let d = yukle(fx.durumBos(), fx.metin(0, 6), SIMDI).durum;
  d = yukle(d, fx.metin(100, 20), SIMDI + 1000).durum;
  assert.equal(d.havuz.length, 2);
  const a = al(d, BG, SIMDI + 2000);
  assert.deepEqual(enler(a.durum.kelime), aralik(0, 6).concat(aralik(100, 4)), '6 eski + 4 yeni');
  assert.equal(a.durum.havuz.length, 2, 'tükenen grup silinmez');
  assert.deepEqual(a.durum.havuz[0].o, []);
  assert.ok(!a.durum.havuz[0].iptal, 'tükenen grup iptal değildir');
  assert.deepEqual(a.durum.havuz[1].o.map(x => x.split('\t')[0]), aralik(104, 16));
  assert.equal(a.durum.havuz[0].id, d.havuz[0].id); assert.equal(a.durum.havuz[1].id, d.havuz[1].id);
});

test('H5: yükleme içinde yinelenen/geçersiz satırlar atlanınca kalanların sırası korunur', () => {
  const yukle = fx.fn('havuzYukle');
  const satirlar = fx.satirlar(0, 8); satirlar[3] = 'ayraçsız'; satirlar[5] = fx.satir(1);
  const s = yukle(fx.durumBos(), satirlar.join('\n'), SIMDI);
  assert.deepEqual(fx.havuzEnleri(s.durum), [0, 1, 2, 4, 6, 7].map(fx.en));
});

test('H5: öğe kartlaşınca havuzdan düşer: kelime hem havuzda hem kartta kalmaz', () => {
  const yukle = fx.fn('havuzYukle'), al = fx.fn('havuzAl');
  const a = al(yukle(fx.durumBos({ kelime: fx.kartlar(3, { sonraki: '2099-01-01' }) }), fx.metin(0, 40), SIMDI).durum, BG, SIMDI);
  const havuz = fx.havuzEnleri(a.durum).map(fx.anahtar), kart = a.durum.kelime.map(k => fx.anahtar(k.en));
  assert.equal(a.alinan, 10);
  kart.forEach(k => assert.ok(!havuz.includes(k), 'hem kartta hem havuzda: ' + k));
  assert.equal(havuz.length, 30);
  assert.equal(a.durum.kelime.length, 13);
});

test('H5: tutarsızlık: kelime zaten kartın en anahtarında: havuzdan sessizce düşer, kart üretilmez, alinan\'a sayılmaz', () => {
  const al = fx.fn('havuzAl');
  const eski = { id: 'eski-kart', en: fx.en(5).toUpperCase(), tr: 'eski', ornek: '', kutu: 2, sonraki: '2099-01-01' };
  const d = fx.durumBos({ kelime: [eski], havuz: [{ id: (1000).toString(36), t: 1000, o: [fx.oge(5), fx.oge(6), fx.oge(7)] }] });
  const a = al(d, BG, SIMDI);
  assert.equal(a.alinan, 2, 'yalnız gerçekten kart olan 2 kelime');
  assert.equal(a.durum.kelime.length, 3);
  assert.deepEqual(a.durum.kelime[0], eski, 'mevcut kart dokunulmaz');
  assert.equal(a.durum.kelime.filter(k => fx.anahtar(k.en) === fx.anahtar(fx.en(5))).length, 1, 'aynı kelimeden tek kart');
  assert.deepEqual(fx.havuzEnleri(a.durum), [], 'çakışan öğe de havuzdan düştü');
});

test('H5: alınan kart normal Leitner ve Boşluk akışına girer', () => {
  const L = fx.mantik();
  const a = fx.fn('havuzAl')(fx.durumBos({ havuz: [fx.havuzGrubu(1000, 0, 30)] }), BG, SIMDI);
  const kuyruk = L.bosluKuyruk(a.durum, BG);
  assert.equal(kuyruk.kalan, 10, 'Boşluk sırası tam KOTA');
  assert.deepEqual(kuyruk.sira.map(x => x.tur), Array(10).fill('kart'));
  assert.deepEqual(kuyruk.sira.map(x => x.id).sort(), aralik(0, 10).map(e => 'h-' + e).sort());
  assert.equal(L.bugunTekrar(a.durum.kelime, BG).length, 10, 'Bugün tekrar listesi');
  // Leitner: bildi → kutu 1, sonraki yarın
  const k = a.durum.kelime[0], ileri = L.kartCevapla(k, true, BG);
  assert.equal(ileri.kutu, 1); assert.equal(ileri.sonraki, gun(1));
  // Boşluk cevabı (tek yazım) çalışır
  const depo = sahteDepo(a.durum);
  const r = L.bosluCevapla(depo, kuyruk.sira[0], 'bildi', BG, SIMDI + 5000);
  assert.equal(r.uygulandi, true); assert.equal(depo.yazim, 1);
  const kart = depo.son().kelime.find(x => x.id === kuyruk.sira[0].id);
  assert.equal(kart.kutu, 1); assert.equal(kart.giris, BG, 'giris korunur');
  assert.equal(L.bosluKuyruk(depo.son(), BG).kalan, 9);
});
