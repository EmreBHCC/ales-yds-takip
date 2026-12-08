/* Gece T3: gerçek kullanım verisinde görülen mantık hataları. */
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');

test('alesHedefNet: yüksek puanlı sonuçlarda 0/40 net uçları 100\'e kırpılıp eğimi bozmaz', () => {
  // Tek sonuç: (net 30, puan 95); tahmin doğrusu bu noktadan geçer (eğim 0.8): bu puan için gereken net 30.
  const s = [{ tur: 'sayisal', net: 30, puan: 95 }];
  assert.equal(L.alesHedefNet(s, 'sayisal', 95), 30);
  assert.equal(L.alesHedefNet(s, 'sayisal', 99), 35); // 4 puan = 5 net
});

test('takvimiBirlestir: kullanıcının sildiği varsayılan sınav yeniden eklenmez', () => {
  const sil = { 'takvim:ALES/2': 1000 };
  const t = L.takvimiBirlestir([], sil);
  assert.ok(!t.some(x => x.ad === 'ALES/2'));
  assert.equal(t.length, L.TAKVIM_2027.length - 1);
  // silinen yoksa eskisi gibi hepsi
  assert.equal(L.takvimiBirlestir([]).length, L.TAKVIM_2027.length);
});

test('durumBirlestir: silinen varsayılan sınav birleştirmede geri gelmez', () => {
  const tum = L.takvimiBirlestir([]);
  const kalan = tum.filter(x => x.ad !== 'YDS/2');
  const mk = (tarihler, guncel, silinen) => ({ v: 1, ayar: { tarihler }, calisma: [], deneme: [], hata: [], kelime: [], konu: {}, alesSonuc: [], soruKayit: [], bosluk: [], havuz: [], silinen, guncel });
  const a = mk(kalan, 200, { 'takvim:YDS/2': 150 });
  const b = mk(tum, 100, {});
  const m = L.durumBirlestir(a, b);
  assert.ok(!m.ayar.tarihler.some(x => x.ad === 'YDS/2'));
});

test('araMesaji: yalnız Boşluk ile çalışılan günler "ara var" sayılmaz', () => {
  const calisma = [{ id: 'c1', tarih: '2026-11-01', dk: 30 }];
  const bosluk = [];
  for (let g = 8; g <= 13; g++) for (let i = 0; i < 3; i++) bosluk.push({ id: 'b' + g + i, tarih: '2026-11-' + String(g).padStart(2, '0') });
  assert.equal(L.araMesaji(calisma, '2026-11-14', bosluk, 3), null);
  // taban altı (2 cevap) gün sayılmaz: ara sürer
  const az = [{ id: 'x1', tarih: '2026-11-13' }, { id: 'x2', tarih: '2026-11-13' }];
  assert.equal(L.araMesaji(calisma, '2026-11-14', az, 3).gun, 13);
  // eski çağrı biçimi değişmez
  assert.equal(L.araMesaji(calisma, '2026-11-14').gun, 13);
});
