/* KAPI H2: havuz kart değildir (Pazarlık edilemez 2).
   Çalıştır: node --test test/gate-h2-havuz-kart-degil.test.js

   Ölçülen: 6.850 satır yüklenince (alma ÖNCESİ) durum.kelime uzunluğu, bosluKuyruk().kalan ve sırası, Bugün planındaki "kelime kartları"
   maddesi, bugunTekrar, XP, seviye ve rozet bayrakları değişmez (kelime-50 rozeti 49 kartla kapalı kalır). Sonra kota yoluyla (alma)
   yalnız KOTA (10) kart girer: Boşluk sırası en çok KOTA artar.
   İHLALDE: yükleme sonrası Boşluk kuyruğu ~6.850 çıkar, "kelime-50" rozeti açılır, Bugün "6850+ kart bekliyor" der.
   Sentetik veri: test/havuz-fixture.js.

   VARSAYIM: Bugün planı = Logic.gunlukPlan(durum, bg) içindeki anahtar === 'kelime' maddesi.
   VARSAYIM: alma sırasında başka vadesi gelmiş kart sayısı 10 (≤ ESİK 40): alma serbest, bosluKuyruk.kalan tam KOTA kadar artar. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fx = require('./havuz-fixture.js');

const SABIT = { KOTA: 10, ESIK: 40 };
const BG = '2026-12-10';
const SIMDI = Date.UTC(2026, 11, 10, 9, 0, 0);
const KONU_TOPLAM = 38;

/* 49 kart (10'u bugün vadeli, 39'u ileri tarihli), 2 açık hata, bir çalışma kaydı */
function kur() {
  const kelime = fx.kartlar(10).concat(fx.kartlar(39, { sonraki: '2099-01-01' }, 'g'));
  const hata = [1, 2].map(i => ({ id: 'h' + i, tarih: '2026-11-0' + i, sinav: 'yds', konu: 'Tenses', neden: 'Bilgi eksiği', not: '', cozuldu: false }));
  return fx.durumBos({ kelime, hata, calisma: fx.calismaKayitlari(1) });
}
function olc(d, L) {
  const plan = L.gunlukPlan(d, BG).find(m => m.anahtar === 'kelime') || null;
  const o = L.oyuncu(d, KONU_TOPLAM);
  const k = L.bosluKuyruk(d, BG);
  return {
    kelimeUzunluk: d.kelime.length, kalan: k.kalan, sira: k.sira.map(x => x.tur + ':' + x.id), plan: plan,
    tekrar: L.bugunTekrar(d.kelime, BG).length, xp: o.xp, seviye: o.seviye, rozetler: o.rozetler.map(r => r.id + ':' + r.acik)
  };
}

test('H2: HAVUZ_SABIT.KOTA sabit yazılı değerle aynı (10)', () => {
  const L = fx.mantik();
  assert.ok(L.HAVUZ_SABIT && typeof L.HAVUZ_SABIT === 'object', 'Logic.HAVUZ_SABIT is not an object: henüz yazılmadı');
  assert.equal(L.HAVUZ_SABIT.KOTA, SABIT.KOTA);
});

test('H2: 6.850 satır yüklenir; kelime, Boşluk kuyruğu, Bugün planı, XP, rozet ölçümleri aynı', () => {
  const yukle = fx.fn('havuzYukle');
  const L = fx.mantik();
  const d = kur();
  const once = olc(d, L);
  assert.equal(once.kelimeUzunluk, 49, 'kurulum: 49 kart');
  assert.equal(once.rozetler.includes('kelime-50:true'), false, 'kurulum: kelime-50 kapalı');
  const s = yukle(d, fx.metin(0, 6850), SIMDI);
  assert.equal(s.rapor.eklendi, 6850, 'tüm sentetik kelimeler benzersiz');
  assert.equal(fx.fn('havuzSayisi')(s.durum), 6850);
  const sonra = olc(s.durum, L);
  assert.deepEqual(sonra, once, 'yükleme kart/kuyruk/plan/XP/rozet ölçümlerini değiştirmemeli');
  assert.ok(sonra.kalan < 100, 'Boşluk sırası havuzdan etkilenmedi: ' + sonra.kalan);
  assert.equal(s.durum.kelime.length, 49);
  assert.deepEqual(s.durum.kelime, d.kelime, 'kart dizisi aynen');
  assert.deepEqual(s.durum.hata, d.hata);
  assert.deepEqual(s.durum.bosluk, d.bosluk);
  assert.deepEqual(Object.keys(s.durum).sort(), Object.keys(d).sort(), 'yükleme yeni üst düzey anahtar eklemez');
  assert.equal(L.durumDogrula(JSON.parse(JSON.stringify(s.durum))).v, 1, 'durum geçerli kalır, v 1');
});

test('H2: havuz kelimesi hiçbir kuyruk/plan çıktısında geçmez', () => {
  const L = fx.mantik();
  const s = fx.fn('havuzYukle')(kur(), fx.metin(0, 6850), SIMDI);
  const kuyruk = L.bosluKuyruk(s.durum, BG);
  const metin = JSON.stringify([kuyruk.sira.map(x => x.id), L.gunlukPlan(s.durum, BG), kuyruk.ekstra.map(x => x.id)]);
  [0, 1, 100, 3000, 6849].forEach(i => assert.ok(!metin.includes(fx.en(i)), 'havuz kelimesi çıktıda: ' + fx.en(i)));
});

test('H2: alma yalnız KOTA kart ekler; Boşluk sırası en çok KOTA artar; kart olmayan öğe kartlaşmaz', () => {
  const L = fx.mantik();
  const al = fx.fn('havuzAl');
  const s = fx.fn('havuzYukle')(kur(), fx.metin(0, 6850), SIMDI);
  const once = olc(s.durum, L);
  const a = al(s.durum, BG, SIMDI);
  assert.equal(a.alinan, SABIT.KOTA);
  assert.equal(a.durum.kelime.length, 49 + SABIT.KOTA);
  const sonra = olc(a.durum, L);
  assert.equal(sonra.kalan, once.kalan + SABIT.KOTA, 'Boşluk sırası tam KOTA artar');
  assert.ok(sonra.kalan - once.kalan <= SABIT.KOTA);
  assert.equal(sonra.xp, once.xp, 'yeni kartlar kutu 0: XP aynı');
  assert.equal(fx.fn('havuzSayisi')(a.durum), 6850 - SABIT.KOTA);
});

test('H2: üç ardışık büyük yükleme (3 x 6.850 kelimelik üretim) Boşluk sırasını ve kelime sayısını etkilemez', () => {
  const yukle = fx.fn('havuzYukle'), L = fx.mantik();
  let d = kur(); const once = olc(d, L);
  for (let k = 0; k < 3; k++) d = yukle(d, fx.metin(k * 6850, 6850), SIMDI + k * 1000).durum; // en() 0..32767 benzersiz: 20.550 kelime sığar
  assert.deepEqual(olc(d, L), once);
  assert.equal(fx.fn('havuzSayisi')(d), 3 * 6850);
});
