/* KAPI P3: cümleli boşluk doldurma (IMPLEMENTATION.md "PARÇA 2 SÖZLEŞMESİ", F2).
   Çalıştır: node --test test/gate-p3-cumle-bosluk.test.js

   Sözleşme: cumleBosalt(ornek, en) → boşaltılmış cümle ya da null. Büyük/küçük harf ve sözcük sonu ek farkına toleranslı
   (enhance → enhanced, enhances içindeki gövde boşaltılır; sözcüğün TAMAMI '_____' olur); bulunamazsa null.
   kartKipi(...,'cumle'): şart = ornek'i olan ve ornek içinde kartın en'i bulunan ≥4 kart; 4 şık (doğru en + ornek'i olan 3 başka kartın en'i).
   VARSAYIM: boşluk işareti tam olarak 5 alt çizgidir ('_____').
   VARSAYIM: cumleBosalt yalnız ilk (ya da tüm) geçişi boşaltabilir; testler tek geçişli cümlelerle sınanır.
   VARSAYIM: ek toleransı yalnız sözcük SONUNA eklenen ekler (d, ed, s, es, ing hariç tutulmaz ama sınanmaz) için sınanır: d/ed/s/es.
   VARSAYIM: 'cumle' soru metni = boşaltılmış cümle ('_____' içerir, doğru en'i sözcük olarak içermez). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Logic = require('../logic.js');

function fn(ad) {
  if (typeof Logic[ad] !== 'function') assert.fail('Logic.' + ad + ' yok: Parça 2 (cümleli boşluk) henüz yazılmadı');
  return Logic[ad];
}
function tohumlu(t) { let x = t >>> 0; return function () { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; }; }
const BOS = '_____';

test('P3: Logic.cumleBosalt ve kartKipi var', () => { fn('cumleBosalt'); fn('kartKipi'); });

test('P3: cumleBosalt: temel durum', () => {
  assert.equal(fn('cumleBosalt')('I will enhance my skills.', 'enhance'), 'I will ' + BOS + ' my skills.');
  assert.equal(fn('cumleBosalt')('They rely on luck', 'rely'), 'They ' + BOS + ' on luck');
});

test('P3: cumleBosalt: ek toleransı (enhanced, enhances → sözcüğün tamamı boşalır)', () => {
  assert.equal(fn('cumleBosalt')('She enhanced the design.', 'enhance'), 'She ' + BOS + ' the design.');
  assert.equal(fn('cumleBosalt')('It enhances the view.', 'enhance'), 'It ' + BOS + ' the view.');
  assert.equal(fn('cumleBosalt')('They enhance it.', 'enhance'), 'They ' + BOS + ' it.');
  assert.equal(fn('cumleBosalt')('The boxes were ordered.', 'box'), 'The ' + BOS + ' were ordered.', 'sözcük sonu -es: boxes');
});

test('P3: cumleBosalt: büyük/küçük harf toleransı (her iki yönde)', () => {
  assert.equal(fn('cumleBosalt')('Enhance your skills.', 'enhance'), BOS + ' your skills.');
  assert.equal(fn('cumleBosalt')('Please ENHANCE it.', 'enhance'), 'Please ' + BOS + ' it.');
  assert.equal(fn('cumleBosalt')('Try to enhance it.', 'Enhance'), 'Try to ' + BOS + ' it.');
});

test('P3: cumleBosalt: noktalama korunur', () => {
  assert.equal(fn('cumleBosalt')('Try to enhance, then rest.', 'enhance'), 'Try to ' + BOS + ', then rest.');
  assert.equal(fn('cumleBosalt')('(enhance) it', 'enhance'), '(' + BOS + ') it');
});

test('P3: cumleBosalt: sonuçta kelime kalmaz, geri kalan metin aynıdır', () => {
  const s = fn('cumleBosalt')('We want to enhance quality every day.', 'enhance');
  assert.ok(s.includes(BOS));
  assert.ok(!/enhance/i.test(s));
  assert.equal(s.replace(BOS, 'enhance'), 'We want to enhance quality every day.');
});

test('P3: cumleBosalt: bulunamazsa null; eksik/boş girdide null ve istisna yok', () => {
  assert.equal(fn('cumleBosalt')('Nothing to see here.', 'enhance'), null);
  assert.equal(fn('cumleBosalt')('A completely different sentence.', 'rely'), null);
  [['', 'x'], [undefined, 'x'], [null, 'x'], ['text', ''], ['text', undefined], [undefined, undefined], [null, null]].forEach(([o, e]) => {
    let s;
    assert.doesNotThrow(() => { s = fn('cumleBosalt')(o, e); });
    assert.equal(s, null, JSON.stringify([o, e]));
  });
});

/* ---- kartKipi cumle ---- */
const KELIMELER = [['enhance', 'geliştirmek', 'They want to enhance the system.'], ['rely', 'güvenmek', 'You can rely on me.'], ['assess', 'değerlendirmek', 'We assess risks daily.'],
  ['cope', 'başa çıkmak', 'She had to cope with stress.'], ['strive', 'çabalamak', 'Always strive for more.'], ['boost', 'artırmak', 'Sleep will boost memory.']];
const kart = (i, ek) => Object.assign({ id: 'k' + i, en: KELIMELER[i - 1][0], tr: KELIMELER[i - 1][1], ornek: KELIMELER[i - 1][2], kutu: 0, sonraki: '2026-11-01' }, ek || {});
const kartlar = (n, ek) => { const a = []; for (let i = 1; i <= n; i++) a.push(kart(i, ek && ek(i))); return a; };
const durumKur = (k) => ({ v: 1, kelime: k, hata: [], bosluk: [], ayar: { tarihler: [] }, calisma: [], deneme: [], konu: {} });

test('P3: cumle: soru boşaltılmış cümle, 4 benzersiz en şıkkı, doğru index doğru en', () => {
  const ks = kartlar(6);
  const enler = new Set(ks.map(k => k.en));
  for (let t = 1; t <= 20; t++) {
    const k = ks[t % ks.length];
    const s = fn('kartKipi')(durumKur(ks), k, 'cumle', tohumlu(t));
    assert.ok(s, 'cümle kipi üretilmeli');
    assert.equal(s.kip, 'cumle');
    assert.equal(typeof s.soru, 'string');
    assert.ok(s.soru.includes(BOS), 'soru boşluk içermeli: ' + s.soru);
    assert.ok(!new RegExp('\\b' + k.en + '\\b', 'i').test(s.soru), 'doğru kelime soruda açık kalmamalı');
    assert.equal(s.soru, fn('cumleBosalt')(k.ornek, k.en), 'soru = cumleBosalt çıktısı');
    assert.equal(s.secenekler.length, 4);
    assert.equal(new Set(s.secenekler).size, 4, 'şıklar benzersiz');
    assert.equal(s.secenekler[s.dogru], k.en);
    s.secenekler.forEach(x => assert.ok(enler.has(x), 'şık destedeki bir en olmalı: ' + x));
  }
});

test('P3: cumle: yanlış şıklar ornek\'i olan kartlardan gelir (ornek\'siz kart şık olmaz)', () => {
  const ks = kartlar(6);
  ks[4].ornek = ''; ks[5].ornek = ''; // strive, boost ornek'siz → şık olamaz
  for (let t = 1; t <= 20; t++) {
    const s = fn('kartKipi')(durumKur(ks), ks[0], 'cumle', tohumlu(t));
    assert.ok(s);
    s.secenekler.forEach(x => assert.ok(['enhance', 'rely', 'assess', 'cope'].includes(x), 'ornek\'siz kartın en\'i şık olmamalı: ' + x));
  }
});

test('P3: cumle: şart sağlanmazsa null (hedef kartın ornek\'i yok; <4 uygun kart; ornek kelimeyi içermiyor)', () => {
  const ks = kartlar(6);
  const ornekYok = ks.map(k => Object.assign({}, k)); ornekYok[0].ornek = '';
  assert.equal(fn('kartKipi')(durumKur(ornekYok), ornekYok[0], 'cumle', tohumlu(1)), null, 'hedef kartın ornek\'i yok');
  const uc = kartlar(3);
  assert.equal(fn('kartKipi')(durumKur(uc), uc[0], 'cumle', tohumlu(1)), null, '3 kart');
  const dortAmaBiri = kartlar(4); dortAmaBiri[3].ornek = 'This sentence lacks the target word.';
  assert.equal(fn('kartKipi')(durumKur(dortAmaBiri), dortAmaBiri[0], 'cumle', tohumlu(1)), null, '4 kart ama biri kelimeyi içermiyor → 3 uygun');
  const sadeceIkiOrnek = kartlar(6, (i) => (i > 2 ? { ornek: '' } : {}));
  assert.equal(fn('kartKipi')(durumKur(sadeceIkiOrnek), sadeceIkiOrnek[0], 'cumle', tohumlu(1)), null, 'yalnız 2 kartın ornek\'i var');
});

test('P3: cumle: ek almış örnek cümleli kart da uygun sayılır (enhanced)', () => {
  const ks = kartlar(5);
  ks[0].ornek = 'They enhanced the system.';
  const s = fn('kartKipi')(durumKur(ks), ks[0], 'cumle', tohumlu(5));
  assert.ok(s);
  assert.equal(s.soru, 'They ' + BOS + ' the system.');
  assert.equal(s.secenekler[s.dogru], 'enhance');
});

test('P3: cumle: rnd belirleyici (aynı rnd aynı sonuç); uç rnd değerleri istisnasız', () => {
  const ks = kartlar(6);
  const d = durumKur(ks);
  assert.deepEqual(fn('kartKipi')(d, ks[1], 'cumle', tohumlu(9)), fn('kartKipi')(d, ks[1], 'cumle', tohumlu(9)));
  [() => 0, () => 0.9999999].forEach((r) => {
    let s; assert.doesNotThrow(() => { s = fn('kartKipi')(d, ks[1], 'cumle', r); });
    assert.equal(new Set(s.secenekler).size, 4);
    assert.equal(s.secenekler[s.dogru], 'rely');
  });
  const konum = new Set(); for (let t = 1; t <= 40; t++) konum.add(fn('kartKipi')(d, ks[1], 'cumle', tohumlu(t)).dogru);
  assert.ok(konum.size >= 2, 'doğru şıkkın konumu değişmeli');
});

test('P3: cumle: aynı en\'e sahip kartlarla şıklar tekrar etmez (ya benzersiz 4 ya null)', () => {
  const ks = kartlar(6);
  ks[2].en = 'rely'; ks[2].ornek = 'Do not rely on others.'; // k2 ve k3 aynı en
  for (let t = 1; t <= 15; t++) {
    const s = fn('kartKipi')(durumKur(ks), ks[0], 'cumle', tohumlu(t));
    if (s !== null) assert.equal(new Set(s.secenekler).size, 4);
  }
  const hepsiAyni = kartlar(4, () => ({ en: 'rely', ornek: 'You rely on it.' }));
  const s = fn('kartKipi')(durumKur(hepsiAyni), hepsiAyni[0], 'cumle', tohumlu(1));
  assert.ok(s === null || new Set(s.secenekler).size === 4, 'tek benzersiz en varsa 4 benzersiz şık olamaz: null beklenir');
});

test('P3: cumle: klasik/anlam istenince cumle üretilmez; cumle istenince anlam alanı karışmaz', () => {
  const ks = kartlar(6);
  const s = fn('kartKipi')(durumKur(ks), ks[0], 'cumle', tohumlu(2));
  assert.equal(s.kip, 'cumle');
  assert.equal(fn('kartKipi')(durumKur(ks), ks[0], 'klasik', tohumlu(2)), null);
});
