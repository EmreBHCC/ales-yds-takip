/* KAPI K2: göreli gecikme sırası (goal-prompt-ab "A3", bölüm 9 K2).
   Çalıştır: node --test test/gate-k2-sira.test.js

   SÖZLEŞME: Logic.bosluKuyruk(durum, bg, ertelenen) — vadesi gelmiş (sonraki <= bg) kartlar
     oran = gecikme / max(1, KUTU_GUN[kutu])   (gecikme = bg - sonraki, gün)
   değerine göre BÜYÜKTEN KÜÇÜĞE sıralanır; eşitte `sonraki` artan, sonra `id` artan (düz metin karşılaştırması).
   Kartlar hatalardan önce gelir (hatalar: tarih artan, id: DEĞİŞMEDİ); ertelenen kuralı aynen: ertelenen kendi grubunun sonuna, verilen sırayla.
   Oranlar tam (kesirli) karşılaştırılır: 1/3 ile 2/6 eşittir.
   Bozuk kutu (eksik, NaN, negatif, >5, sayı değil) istisna fırlatmaz; payda 1 alınır, kart yine kuyruktadır ve geçerli kartların göreli sırası bozulmaz. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Logic = require('../logic.js');

const BG = '2026-12-02';
const gun = (n) => Logic.gunEkle(BG, n);
const GUN = [0, 1, 3, 7, 16, 35]; // sözleşme: Leitner günleri (bağımsız kopya)
function kuyruk(...a) {
  if (typeof Logic.bosluKuyruk !== 'function') assert.fail('Logic.bosluKuyruk yok');
  return Logic.bosluKuyruk.apply(Logic, a);
}
/* gecikme g gün, kutu k */
const kart = (id, kutu, gecikme, ek) => Object.assign({ id: id, en: 'en-' + id, tr: 'tr-' + id, ornek: '', kutu: kutu, sonraki: gun(-gecikme) }, ek || {});
const hata = (id, tarih, ek) => Object.assign({ id: id, tarih: tarih, sinav: 'yds', konu: 'k-' + id, neden: 'Bilgi eksiği', not: '', cozuldu: false }, ek || {});
const durumKur = (kelime, hatalar) => ({ kelime: kelime, hata: hatalar || [], bosluk: [] });
const idler = (k) => k.sira.map(o => o.id);

/* Bağımsız karşılaştırıcı (tam kesir): oran büyük önce; eşitte sonraki artan; sonra id. */
function referansSira(kartlar, bg) {
  const gec = (k) => Logic.gunFarki(k.sonraki, bg);
  const payda = (k) => Math.max(1, GUN[k.kutu] || 0);
  return kartlar.filter(k => k.sonraki <= bg).sort((a, b) => {
    const sol = gec(a) * payda(b), sag = gec(b) * payda(a); // gec_a/payda_a ? gec_b/payda_b
    if (sol !== sag) return sag - sol;
    if (a.sonraki !== b.sonraki) return a.sonraki < b.sonraki ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  }).map(k => k.id);
}

test('K2: Logic.bosluKuyruk var', () => { assert.equal(typeof Logic.bosluKuyruk, 'function'); });

test('K2: kutu 1\'de 1 gün geciken (oran 1,0) kutu 4\'te 2 gün gecikenden (0,125) önce; eski "sonraki artan" bunu ters yapardı', () => {
  const a = kart('a-kutu4-2gun', 4, 2), b = kart('b-kutu1-1gun', 1, 1);
  assert.ok(a.sonraki < b.sonraki, 'önkoşul: a daha eski tarihli (eski kural a\'yı önce koyardı)');
  assert.deepEqual(idler(kuyruk(durumKur([a, b]), BG)), ['b-kutu1-1gun', 'a-kutu4-2gun']);
  assert.deepEqual(idler(kuyruk(durumKur([b, a]), BG)), ['b-kutu1-1gun', 'a-kutu4-2gun'], 'girdi sırasından bağımsız');
});

test('K2: kutu 0 için payda 1 (KUTU_GUN[0]=0 → max(1,0)); kutu 1 ile aynı paydada', () => {
  // kutu 0, 3 gün gecikme → 3,0; kutu 1, 2 gün → 2,0; kutu 2, 5 gün → 5/3 = 1,67
  const d = durumKur([kart('c1', 1, 2), kart('c0', 0, 3), kart('c2', 2, 5)]);
  assert.deepEqual(idler(kuyruk(d, BG)), ['c0', 'c1', 'c2']);
  // payda 0'a bölme yok: kutu 0 ve gecikme 0 (vadesi bugün) çökmez
  assert.doesNotThrow(() => kuyruk(durumKur([kart('z', 0, 0)]), BG));
  assert.deepEqual(idler(kuyruk(durumKur([kart('z', 0, 0)]), BG)), ['z']);
});

test('K2: eşit oranda `sonraki` artan (daha eski tarih önce); oran eşitliği tam kesirdir (kutu 3: 7/7, kutu 4: 16/16, kutu 5: 35/35)', () => {
  const k3 = kart('m3', 3, 7), k4 = kart('m4', 4, 16), k5 = kart('m5', 5, 35); // üçünün oranı da 1
  assert.deepEqual(idler(kuyruk(durumKur([k3, k4, k5]), BG)), ['m5', 'm4', 'm3'], 'eşit oran: sonraki artan (m5 en eski)');
  // farklı paydalarla eşit oran: kutu 2 (3 gün) 3 gün → 1; kutu 1 (1 gün) 1 gün → 1
  const e1 = kart('e1', 2, 3), e2 = kart('e2', 1, 1);
  assert.deepEqual(idler(kuyruk(durumKur([e2, e1]), BG)), ['e1', 'e2'], 'oran 1 = 1: sonraki artan (e1 3 gün gecikmiş)');
  // oran 2: kutu 3 (7) 14 gün, kutu 2 (3) 6 gün, kutu 1 (1) 2 gün
  const f3 = kart('f3', 3, 14), f2 = kart('f2', 2, 6), f1 = kart('f1', 1, 2);
  assert.deepEqual(idler(kuyruk(durumKur([f1, f2, f3]), BG)), ['f3', 'f2', 'f1']);
});

test('K2: tam eşitlikte (aynı oran, aynı sonraki) id artan, düz metin karşılaştırması', () => {
  const d = durumKur([kart('b', 2, 3), kart('a', 2, 3), kart('c', 2, 3), kart('B', 2, 3)]);
  assert.deepEqual(idler(kuyruk(d, BG)), ['B', 'a', 'b', 'c'], 'düz metin: büyük harf küçükten önce');
});

test('K2: vadesi bugün olan (gecikme 0, oran 0) vadesi gelmiş en sona; gelecekteki kart kuyrukta yok', () => {
  const d = durumKur([kart('bugun', 3, 0), kart('eski', 5, 1), kart('gelecek', 1, -1)]);
  assert.deepEqual(idler(kuyruk(d, BG)), ['eski', 'bugun']);
});

test('K2: kartlar hatalardan önce gelir (hata çok eski olsa da); hata sırası tarih artan, id (DEĞİŞMEDİ)', () => {
  const d = durumKur([kart('k1', 4, 1)], [hata('y2', '2020-01-01'), hata('y1', '2020-01-01'), hata('eski', '2019-01-01'), hata('cozuldu', '2018-01-01', { cozuldu: true })]);
  const k = kuyruk(d, BG);
  assert.deepEqual(idler(k), ['k1', 'eski', 'y1', 'y2']);
  assert.deepEqual(k.sira.map(o => o.tur), ['kart', 'hata', 'hata', 'hata']);
  assert.equal(k.durum, 'kart'); assert.equal(k.oge.id, 'k1'); assert.equal(k.kalan, 4);
});

test('K2: ertelenen kuralı aynen: en gecikmiş oranlı kart ertelenirse kart grubunun sonuna gider; verilen sıra korunur; hata grubu ayrı', () => {
  const d = durumKur([kart('x1', 1, 9), kart('x2', 1, 5), kart('x3', 1, 2)], [hata('h1', '2026-11-01'), hata('h2', '2026-11-02')]);
  assert.deepEqual(idler(kuyruk(d, BG)), ['x1', 'x2', 'x3', 'h1', 'h2']);
  assert.deepEqual(idler(kuyruk(d, BG, ['x1'])), ['x2', 'x3', 'x1', 'h1', 'h2']);
  assert.deepEqual(idler(kuyruk(d, BG, ['x3', 'x1'])), ['x2', 'x3', 'x1', 'h1', 'h2'], 'verilen sıra: x3 sonra x1');
  assert.deepEqual(idler(kuyruk(d, BG, ['h1'])), ['x1', 'x2', 'x3', 'h2', 'h1']);
  assert.deepEqual(idler(kuyruk(d, BG, ['yok', 'x2', 'x2'])), ['x1', 'x3', 'x2', 'h1', 'h2'], 'tanınmayan yok sayılır, yineleme tek sayılır');
  const k = kuyruk(d, BG, ['x1']);
  assert.equal(k.oge.id, 'x2'); assert.equal(k.kalan, 5, 'ertelenen de kalana dahil');
});

test('K2: boş / eksik / bozuk girdide istisna yok; boşsa bitti', () => {
  [{}, { kelime: [] }, { hata: [] }, { bosluk: [] }, { kelime: undefined, hata: undefined, bosluk: undefined }, { kelime: null, hata: null }, undefined, null].forEach((d) => {
    let k;
    assert.doesNotThrow(() => { k = kuyruk(d, BG); }, JSON.stringify(d));
    assert.equal(k.durum, 'bitti'); assert.equal(k.oge, null); assert.equal(k.kalan, 0); assert.deepEqual(k.ekstra, []);
  });
  assert.doesNotThrow(() => kuyruk(durumKur([null, undefined, kart('a', 1, 3)]), BG));
  assert.deepEqual(idler(kuyruk(durumKur([null, undefined, kart('a', 1, 3)]), BG)), ['a']);
});

test('K2: bozuk kutu (eksik, NaN, negatif, >5, metin) istisna atmaz, kart kuyrukta kalır, geçerli kartların göreli sırası bozulmaz', () => {
  const gecerli = [kart('g1', 1, 4), kart('g2', 3, 21), kart('g3', 0, 2), kart('g4', 5, 70), kart('g5', 2, 9)];
  const bozuk = [
    kart('b1', undefined, 6), kart('b2', NaN, 3), kart('b3', -2, 5), kart('b4', 9, 12), kart('b5', 'x', 1), kart('b6', null, 2)
  ];
  const d = durumKur(gecerli.concat(bozuk));
  let k;
  assert.doesNotThrow(() => { k = kuyruk(d, BG); });
  assert.deepEqual(idler(k).slice().sort(), gecerli.concat(bozuk).map(x => x.id).sort(), 'her vadesi gelmiş kart tam bir kez');
  const yalnizGecerli = idler(k).filter(id => id[0] === 'g');
  assert.deepEqual(yalnizGecerli, referansSira(gecerli, BG), 'geçerli kartların sırası referansla aynı');
});

test('K2: girdi değişmez; aynı girdi aynı çıktı', () => {
  const d = durumKur([kart('b', 2, 4), kart('a', 4, 9), kart('c', 0, 1)], [hata('h2', '2026-11-05'), hata('h1', '2026-11-05')]);
  const once = JSON.stringify(d), e = ['a'];
  const k1 = kuyruk(d, BG, e), k2 = kuyruk(d, BG, e);
  assert.equal(JSON.stringify(d), once); assert.deepEqual(e, ['a']);
  assert.deepEqual(k1, k2);
});

test('K2: rastgele (sabit tohumlu) 300 durum: sıra bağımsız tam-kesir referansıyla birebir aynı', () => {
  let tohum = 12345;
  const rnd = () => { tohum = (tohum * 1103515245 + 12345) % 2147483648; return tohum / 2147483648; };
  for (let t = 0; t < 300; t++) {
    const n = 1 + Math.floor(rnd() * 14), kartlar = [];
    for (let i = 0; i < n; i++) {
      const kutu = Math.floor(rnd() * 6), g = Math.floor(rnd() * 40) - 4; // g < 0: gelecekte
      kartlar.push(kart('id' + String(Math.floor(rnd() * 99)).padStart(2, '0') + '-' + i, kutu, g));
    }
    // kimlik eşitliği ihtimali için bazı kimlikleri aynı sonraki ile çakıştır
    const d = durumKur(kartlar);
    assert.deepEqual(idler(kuyruk(d, BG)), referansSira(kartlar, BG), 'tohum durumu #' + t + ': ' + JSON.stringify(kartlar.map(k => [k.id, k.kutu, k.sonraki])));
  }
});

test('K2: cevaplanan kart vadeden çıkar ve sıradan düşer; kuyruk durumsuz kalır', () => {
  const k1 = kart('k1', 1, 5), k2 = kart('k2', 1, 3);
  assert.equal(kuyruk(durumKur([k1, k2]), BG).oge.id, 'k1');
  const sonra = kuyruk(durumKur([Logic.kartCevapla(k1, true, BG), k2]), BG);
  assert.equal(sonra.oge.id, 'k2'); assert.equal(sonra.kalan, 1);
});
