/* KAPI N4: deneme önerisi (Logic.denemeOnerisi, Logic.DENEME_ARALIK_GUN). goal-prompt-e bölüm 9 N4.
   Çalıştır: node --test test/gate-n4-oneri.test.js
   Sabit API: Logic.denemeOnerisi(denemeler, bg) -> { durum:'ilk'|'bekle'|'zamani-geldi', sonTarih, gun, kalan }.
   Kurallar: deneme yok -> 'ilk'; son deneme (HERHANGİ bir sınavın en yeni tarihi) bg'den < 7 gün önce -> 'bekle', kalan = 7 - gun; >= 7 -> 'zamani-geldi';
   gun = bg - sonTarih (takvim günü); gelecek tarihli kayıt istisna atmaz; girdi değişmez (saf). Sabit `DENEME_ARALIK_GUN = 7` TEK yerde (logic.js) ve Logic'ten dışa açık.
   VARSAYIM (açık nokta): 'ilk' için sonTarih/gun/kalan null ya da yok; 'zamani-geldi' için kalan <= 0 (0 beklenir).
   İHLALDE: UI "sıradaki ~M gün sonra" ve "N gün oldu" metinlerini yanlış söyler; 7 sayısı birden çok yere dağılır (eşik değişince ekran ile mantık ayrışır). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const NF = require('./netlik-fixture.js');

const BG = '2026-12-08';
const D = (id, tarih, sinav) => ({ id, tarih, sinav: sinav || 'yds', soru: 80, dogru: 50, not: '' });
const onerisi = (liste, bg) => NF.fn('denemeOnerisi')(liste, bg === undefined ? BG : bg);

test('N4: DENEME_ARALIK_GUN = 7, Logic üzerinden dışa açık', () => {
  assert.equal(NF.mantik().DENEME_ARALIK_GUN, 7);
});

test('N4: deneme yok -> ilk', () => {
  const r = onerisi([]);
  assert.equal(r.durum, 'ilk');
  assert.ok(!r.sonTarih, 'sonTarih yok');
  assert.ok(r.gun === null || r.gun === undefined, 'gun yok');
  assert.doesNotThrow(() => onerisi(null)); assert.doesNotThrow(() => onerisi(undefined));
  assert.equal(onerisi(null).durum, 'ilk');
});

test('N4: son deneme < 7 gün -> bekle (kalan = 7 - gun); sınır 6 / 7', () => {
  [[0, 7], [1, 6], [3, 4], [6, 1]].forEach(([gun, kalan]) => {
    const tarih = NF.bf.gunEkle(BG, -gun);
    const r = onerisi([D('d1', tarih)]);
    assert.equal(r.durum, 'bekle', gun + ' gün önce -> bekle');
    assert.equal(r.sonTarih, tarih);
    assert.equal(r.gun, gun);
    assert.equal(r.kalan, kalan);
    assert.equal(r.kalan, 7 - r.gun);
  });
});

test('N4: son deneme >= 7 gün -> zamani-geldi', () => {
  [7, 8, 18, 100].forEach((gun) => {
    const tarih = NF.bf.gunEkle(BG, -gun);
    const r = onerisi([D('d1', tarih)]);
    assert.equal(r.durum, 'zamani-geldi', gun + ' gün önce');
    assert.equal(r.sonTarih, tarih);
    assert.equal(r.gun, gun);
    assert.ok(r.kalan <= 0, 'kalan <= 0: ' + r.kalan);
  });
});

test('N4: son deneme herhangi bir sınavın en yenisi; dizi sırası önemsiz; çöp kayıt atlanır', () => {
  const liste = [D('a', '2026-11-01', 'yds'), D('b', '2026-12-05', 'ales-sayisal'), D('c', '2026-11-20', 'yds'), D('d', '2026-12-02', 'ales-sozel')];
  const r = onerisi(liste);
  assert.equal(r.sonTarih, '2026-12-05'); assert.equal(r.gun, 3); assert.equal(r.kalan, 4); assert.equal(r.durum, 'bekle');
  assert.deepEqual(onerisi(liste.slice().reverse()), r);
  const kirli = liste.concat([null, 42, 'x', {}, { tarih: 'bozuk' }, { tarih: 5 }, { id: 'e' }]);
  assert.doesNotThrow(() => onerisi(kirli));
  assert.deepEqual(onerisi(kirli), r, 'çöp kayıtlar sonucu değiştirmez');
});

test('N4: ay/yıl/artık yıl sınırlarında takvim günü doğru', () => {
  const r1 = onerisi([D('a', '2028-02-27')], '2028-03-02'); // 2028 artık yıl: 28, 29 Şubat, 1, 2 Mart
  assert.equal(r1.gun, NF.bf.gunFarki('2028-02-27', '2028-03-02')); assert.equal(r1.gun, 4); assert.equal(r1.durum, 'bekle'); assert.equal(r1.kalan, 3);
  const r2 = onerisi([D('a', '2026-12-28')], '2027-01-04');
  assert.equal(r2.gun, 7); assert.equal(r2.durum, 'zamani-geldi');
  const r3 = onerisi([D('a', '2026-12-30')], '2027-01-04');
  assert.equal(r3.gun, 5); assert.equal(r3.durum, 'bekle'); assert.equal(r3.kalan, 2);
});

test('N4: gelecek tarihli kayıt istisna atmaz', () => {
  const r = onerisi([D('a', '2026-12-20')]);
  assert.ok(r && ['ilk', 'bekle', 'zamani-geldi'].includes(r.durum), 'geçerli bir durum dönmeli: ' + JSON.stringify(r));
  assert.ok(typeof r.gun === 'number' && isFinite(r.gun) || r.gun === null || r.gun === undefined);
  assert.doesNotThrow(() => onerisi([D('a', '2026-12-20'), D('b', '2026-12-01')]));
  assert.doesNotThrow(() => onerisi([D('a', '2099-01-01')]));
  assert.doesNotThrow(() => onerisi([D('a', '2026-12-01')], 'bozuk-tarih'));
  assert.doesNotThrow(() => onerisi([D('a', '2026-12-01')], undefined));
});

test('N4: saf: girdiyi değiştirmez, kayıt üretmez', () => {
  const liste = [D('a', '2026-12-05'), D('b', '2026-11-01')], once = JSON.stringify(liste);
  const r = NF.fn('denemeOnerisi')(liste, BG);
  assert.equal(JSON.stringify(liste), once);
  assert.ok(r && r !== liste);
  assert.deepEqual(Object.keys(r).sort(), ['durum', 'gun', 'kalan', 'sonTarih'], 'sabit sözleşme: durum, sonTarih, gun, kalan');
  const durum = NF.hf.durumBos({ deneme: liste.slice() }), d1 = JSON.stringify(durum);
  NF.fn('denemeOnerisi')(durum.deneme, BG);
  assert.equal(JSON.stringify(durum), d1);
});

/* ---- kaynak: eşik TEK yerde ---- */
const oku = (a) => fs.readFileSync(path.join(NF.KOK, a), 'utf8');
function govdeBul(kaynak, desen) {
  const m = desen.exec(kaynak);
  if (!m) return null;
  let i = kaynak.indexOf('{', m.index), d = 0, j = i;
  for (; j < kaynak.length; j++) { if (kaynak[j] === '{') d++; else if (kaynak[j] === '}') { d--; if (d === 0) break; } }
  return kaynak.slice(i, j + 1);
}
test('N4: DENEME_ARALIK_GUN logic.js\'te TEK yerde tanımlı; denemeOnerisi gövdesi sabiti kullanır, çıplak 7 yok', () => {
  const logic = oku('logic.js');
  const tanim = logic.match(/DENEME_ARALIK_GUN\s*[:=]\s*7\b/g) || [];
  assert.equal(tanim.length, 1, 'logic.js\'te "DENEME_ARALIK_GUN = 7" tam bir kez (şimdi ' + tanim.length + ')');
  ['app.js', 'soru-ekran.js', 'soru-coz.js', 'soru-akis.js', 'soru.js', 'sync.js'].forEach((f) => {
    assert.ok(!/DENEME_ARALIK_GUN\s*[:=][^=]/.test(oku(f)), f + ' sabiti yeniden tanımlamamalı (Logic.DENEME_ARALIK_GUN okunur)');
  });
  const govde = govdeBul(logic, /(function\s+denemeOnerisi\s*\(|denemeOnerisi\s*[:=]\s*function\s*\()/);
  assert.ok(govde, 'logic.js\'te denemeOnerisi işlevi yok (özellik henüz yazılmadı)');
  assert.ok(/DENEME_ARALIK_GUN/.test(govde), 'denemeOnerisi gövdesi DENEME_ARALIK_GUN\'ü kullanmalı');
  const govdeYorumsuz = govde.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/'[^'\n]*'|"[^"\n]*"/g, '""');
  assert.ok(!/(^|[^\w.])7([^\w.]|$)/.test(govdeYorumsuz), 'denemeOnerisi gövdesinde çıplak 7 olmamalı (eşik tek yerde)');
});
