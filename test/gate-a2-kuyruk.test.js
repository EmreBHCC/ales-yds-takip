/* KAPI A2: kuyruk (IMPLEMENTATION.md "bosluKuyruk").
   Çalıştır: node --test test/gate-a2-kuyruk.test.js

   VARSAYIM: ekstra yalnız 'bitti' durumunda sınanır; bitti dışında yalnız "istisna yok" aranır.
   VARSAYIM: ekstra öğeleri de {tur:'kart', id, kart} biçimindedir; sırası sınanmaz (küme olarak).
   VARSAYIM: bitti ise ekstra bir dizidir (boşsa []). Bitti'de sira=[] ve kalan=0.
   VARSAYIM: id/tarih eşitliği düz metin karşılaştırmasıyla (< >) kırılır.
   VARSAYIM: ertelenen listesindeki tanınmayan kimlikler yok sayılır. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Logic = require('../logic.js');

const BG = '2026-12-02';
function kuyruk(...a) {
  if (typeof Logic.bosluKuyruk !== 'function') assert.fail('Logic.bosluKuyruk yok: Boşluk modu mantığı henüz yazılmadı');
  return Logic.bosluKuyruk.apply(Logic, a);
}
const kart = (id, sonraki, ek) => Object.assign({ id: id, en: 'en-' + id, tr: 'tr-' + id, ornek: '', kutu: 1, sonraki: sonraki }, ek || {});
const hata = (id, tarih, ek) => Object.assign({ id: id, tarih: tarih, sinav: 'yds', konu: 'k-' + id, neden: 'Bilgi eksiği', not: '', cozuldu: false }, ek || {});
const durumKur = (kelime, hatalar, bosluk) => ({ kelime: kelime, hata: hatalar, bosluk: bosluk || [] });
const idler = (k) => k.sira.map(o => o.id);

test('A2: Logic.bosluKuyruk var', () => { assert.equal(typeof Logic.bosluKuyruk, 'function', 'Logic.bosluKuyruk yok'); });

test('A2: sıra: vadesi gelmiş kartlar (sonraki artan, eşitte id) önce, sonra çözülmemiş hatalar (tarih artan, eşitte id)', () => {
  const d = durumKur(
    [kart('c', '2026-11-20'), kart('a', '2026-11-25'), kart('b', '2026-11-20'), kart('gelecek', '2026-12-03'), kart('bugun', BG)],
    [hata('y2', '2026-11-10'), hata('y1', '2026-11-10'), hata('eski', '2026-10-01'), hata('cozulmus', '2026-09-01', { cozuldu: true })]
  );
  const k = kuyruk(d, BG);
  // kartlar: 11-20 (b, c), 11-25 (a), bugün (bugun); hatalar: eski, y1, y2 (çözülmüş yok, gelecek kart yok)
  assert.deepEqual(idler(k), ['b', 'c', 'a', 'bugun', 'eski', 'y1', 'y2']);
  assert.deepEqual(k.sira.map(o => o.tur), ['kart', 'kart', 'kart', 'kart', 'hata', 'hata', 'hata']);
  assert.equal(k.kalan, 7);
  assert.equal(k.oge, k.sira[0]);
  assert.equal(k.durum, 'kart');
});

test('A2: öğe biçimi: {tur,id,kart} / {tur,id,hata}, kayıt nesnesi aynen', () => {
  const kk = kart('k1', '2026-11-01'), hh = hata('h1', '2026-11-01');
  const k = kuyruk(durumKur([kk], [hh]), BG);
  assert.deepEqual(k.sira[0], { tur: 'kart', id: 'k1', kart: kk });
  assert.deepEqual(k.sira[1], { tur: 'hata', id: 'h1', hata: hh });
});

test('A2: kartlar hatalardan önce gelir (hata daha eski olsa bile); kart yoksa durum hata', () => {
  const k1 = kuyruk(durumKur([kart('k1', '2026-12-01')], [hata('h1', '2020-01-01')]), BG);
  assert.deepEqual(idler(k1), ['k1', 'h1']);
  const k2 = kuyruk(durumKur([kart('k1', '2026-12-09')], [hata('h1', '2020-01-01')]), BG);
  assert.equal(k2.durum, 'hata');
  assert.equal(k2.oge.id, 'h1');
  assert.equal(k2.kalan, 1);
});

test('A2: ertelenen kendi grubunun sonuna, verilen sırayla; gruplar karışmaz', () => {
  const d = durumKur(
    [kart('c1', '2026-11-01'), kart('c2', '2026-11-02'), kart('c3', '2026-11-03')],
    [hata('h1', '2026-11-01'), hata('h2', '2026-11-02')]
  );
  assert.deepEqual(idler(kuyruk(d, BG, ['c1'])), ['c2', 'c3', 'c1', 'h1', 'h2']);
  assert.deepEqual(idler(kuyruk(d, BG, ['c3', 'c1'])), ['c2', 'c3', 'c1', 'h1', 'h2'], 'verilen sıra: c3 sonra c1');
  assert.deepEqual(idler(kuyruk(d, BG, ['h1'])), ['c1', 'c2', 'c3', 'h2', 'h1']);
  assert.deepEqual(idler(kuyruk(d, BG, ['h1', 'c2'])), ['c1', 'c3', 'c2', 'h2', 'h1'], 'kart ertelenen kart grubunda, hata hata grubunda');
  const k = kuyruk(d, BG, ['c1']);
  assert.equal(k.oge.id, 'c2');
  assert.equal(k.kalan, 5, 'ertelenen de kalana dahil');
});

test('A2: tüm kartlar ertelenmişse sıra ertelenen sırasıdır; tek öğe ertelenince yine kendisi gelir', () => {
  const d = durumKur([kart('a', '2026-11-01'), kart('b', '2026-11-02')], []);
  assert.deepEqual(idler(kuyruk(d, BG, ['b', 'a'])), ['b', 'a']);
  const tek = kuyruk(durumKur([], [hata('h1', '2026-11-01')]), BG, ['h1']);
  assert.equal(tek.durum, 'hata');
  assert.equal(tek.oge.id, 'h1');
});

test('A2: tanınmayan ertelenen kimlikleri, undefined/null/boş ertelenen: sırayı bozmaz, istisna yok', () => {
  const d = durumKur([kart('a', '2026-11-01'), kart('b', '2026-11-02')], [hata('h1', '2026-11-01')]);
  const temel = idler(kuyruk(d, BG));
  assert.deepEqual(temel, ['a', 'b', 'h1']);
  assert.deepEqual(idler(kuyruk(d, BG, undefined)), temel);
  assert.deepEqual(idler(kuyruk(d, BG, null)), temel);
  assert.deepEqual(idler(kuyruk(d, BG, [])), temel);
  assert.deepEqual(idler(kuyruk(d, BG, ['yok', 'baska'])), temel);
});

test('A2: ikisi de yoksa durum bitti, oge null, kalan 0, istisna yok', () => {
  const k = kuyruk(durumKur([kart('k1', '2026-12-09')], [hata('h1', '2026-11-01', { cozuldu: true })]), BG);
  assert.equal(k.durum, 'bitti');
  assert.equal(k.oge, null);
  assert.deepEqual(k.sira, []);
  assert.equal(k.kalan, 0);
  assert.ok(Array.isArray(k.ekstra));
});

test('A2: boş/eksik alanlarla istisna yok, bitti döner', () => {
  [{}, { kelime: [] }, { hata: [] }, { bosluk: [] }, { kelime: undefined, hata: undefined, bosluk: undefined }, { kelime: [], hata: [], bosluk: [] }]
    .forEach((d) => {
      let k;
      assert.doesNotThrow(() => { k = kuyruk(d, BG); }, 'durum: ' + JSON.stringify(d));
      assert.equal(k.durum, 'bitti', JSON.stringify(d));
      assert.equal(k.oge, null);
      assert.equal(k.kalan, 0);
      assert.ok(Array.isArray(k.ekstra));
      assert.deepEqual(k.ekstra, []);
    });
  // yalnız bir alan eksikken diğeri çalışır
  assert.equal(kuyruk({ kelime: [kart('a', '2026-11-01')] }, BG).oge.id, 'a');
  assert.equal(kuyruk({ hata: [hata('h', '2026-11-01')] }, BG).oge.id, 'h');
});

test('A2: ekstra: bitti iken bugün cevaplanıp bilinmeyenler (son===bg ve kutu===0); diğerleri değil', () => {
  const d = durumKur([
    kart('bilemedi1', '2026-12-03', { son: BG, kutu: 0 }),
    kart('bilemedi2', '2026-12-03', { son: BG, kutu: 0 }),
    kart('bildi', '2026-12-03', { son: BG, kutu: 1 }),
    kart('dunku', '2026-12-03', { son: '2026-12-01', kutu: 0 }),
    kart('hic', '2026-12-09', { kutu: 0 })
  ], []);
  const k = kuyruk(d, BG);
  assert.equal(k.durum, 'bitti');
  assert.deepEqual(k.ekstra.map(o => o.id).sort(), ['bilemedi1', 'bilemedi2']);
  k.ekstra.forEach(o => { assert.equal(o.tur, 'kart'); assert.equal(typeof o.kart, 'object'); assert.equal(o.kart.id, o.id); });
});

test('A2: ekstra yokken boş dizi; ekstra bekleyen iş varken istisna çıkarmaz', () => {
  const k = kuyruk(durumKur([kart('a', '2026-12-09', { son: '2026-12-01', kutu: 0 })], []), BG);
  assert.equal(k.durum, 'bitti');
  assert.deepEqual(k.ekstra, []);
  assert.doesNotThrow(() => kuyruk(durumKur([kart('a', '2026-11-01', { son: BG, kutu: 0 })], []), BG));
});

test('A2: girdi değişmez, aynı girdi aynı çıktı (sabit sıra)', () => {
  const d = durumKur([kart('b', '2026-11-02'), kart('a', '2026-11-02')], [hata('h2', '2026-11-05'), hata('h1', '2026-11-05')]);
  const once = JSON.stringify(d);
  const e = ['a'];
  const k1 = kuyruk(d, BG, e), k2 = kuyruk(d, BG, e);
  assert.equal(JSON.stringify(d), once, 'durum değişmemeli');
  assert.deepEqual(e, ['a'], 'ertelenen değişmemeli');
  assert.deepEqual(k1, k2);
  assert.deepEqual(idler(k1), ['b', 'a', 'h1', 'h2']);
});

test('A2: cevaplanan kart vadeden çıkar ve kuyruktan düşer (K4: kuyruk durumsuz)', () => {
  const k1 = kart('k1', '2026-11-01', { kutu: 0 }), k2 = kart('k2', '2026-11-02', { kutu: 0 });
  const once = kuyruk(durumKur([k1, k2], []), BG);
  assert.equal(once.oge.id, 'k1');
  ['bildi', 'bilemedi'].forEach(s => {
    const sonra = kuyruk(durumKur([Logic.kartCevapla(k1, s === 'bildi', BG), k2], []), BG);
    assert.equal(sonra.oge.id, 'k2', s + ' sonrası k1 tekrar gelmemeli');
    assert.equal(sonra.kalan, 1);
  });
});
