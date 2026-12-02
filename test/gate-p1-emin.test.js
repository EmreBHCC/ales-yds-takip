/* KAPI P1: "Emin değilim" (IMPLEMENTATION.md "PARÇA 2 SÖZLEŞMESİ", F3).
   Çalıştır: node --test test/gate-p1-emin.test.js

   Sözleşme: kartEmin(kart,bg): kutu DEĞİŞMEZ, son=bg, sonraki=bg+1, guncel güncellenir; bosluCevapla(...,'emin',...) yalnız kart için;
   hata için uygulandi:false; sayaca bir cevap olarak girer; kayıt üretir; tek yazım; çift dokunuş çift kayıt yok.
   VARSAYIM: kartEmin saftır (girdi kartı değiştirmez), diğer alanları (id, en, tr, ornek, kutu...) aynen korur.
   VARSAYIM: 'emin' kaydı sonuc:'emin', tur:'kart', ref: kart id; XP değişmez (kutu aynı kaldığı için mevcut kuralla fark 0).
   VARSAYIM: emin cevaplanan kart bg'de kuyruktan düşer, bg+1'de yeniden kuyrukta olur. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Logic = require('../logic.js');

const BG = '2026-12-02';
const YARIN = '2026-12-03';
const SIMDI = 1796200000000;
function fn(ad) {
  if (typeof Logic[ad] !== 'function') assert.fail('Logic.' + ad + ' yok: Parça 2 (Emin değilim) henüz yazılmadı');
  return Logic[ad];
}
const kart = (id, ek) => Object.assign({ id: id, en: 'en-' + id, tr: 'tr-' + id, ornek: 'ornek ' + id, kutu: 2, sonraki: '2026-11-30', son: '2026-11-25', guncel: 5 }, ek || {});
const hata = (id) => ({ id: id, tarih: '2026-11-20', sinav: 'yds', konu: 'k', neden: 'Bilgi eksiği', not: '', cozuldu: false });
function durumKur(ek) {
  return Object.assign({ v: 1, ayar: { tarihler: [] }, calisma: [], deneme: [], hata: [], kelime: [], konu: {}, alesSonuc: [], soruKayit: [], silinen: {}, guncel: 1 }, ek || {});
}
function sahteDepo(durum) {
  let ham = JSON.stringify(durum);
  const d = { yazimlar: [], oku() { return JSON.parse(ham); }, yaz(y) { d.yazimlar.push(JSON.parse(JSON.stringify(y))); ham = JSON.stringify(y); } };
  return d;
}
const kartOge = (k) => ({ tur: 'kart', id: k.id, kart: k });

test('P1: Logic.kartEmin var', () => { fn('kartEmin'); });

test('P1: kartEmin: kutu değişmez, son=bg, sonraki=bg+1, guncel güncellenir, diğer alanlar korunur', () => {
  [0, 1, 3, 5].forEach((kutu) => {
    const k = kart('k1', { kutu: kutu });
    const y = fn('kartEmin')(k, BG);
    assert.equal(y.kutu, kutu, 'kutu ' + kutu + ' değişmemeli');
    assert.equal(y.son, BG);
    assert.equal(y.sonraki, YARIN);
    assert.equal(typeof y.guncel, 'number');
    assert.ok(y.guncel > k.guncel, 'guncel ileri gitmeli');
    ['id', 'en', 'tr', 'ornek'].forEach(a => assert.equal(y[a], k[a], a + ' korunmalı'));
  });
});

test('P1: kartEmin saf: girdi kartı değişmez, yeni nesne döner', () => {
  const k = kart('k1');
  const once = JSON.stringify(k);
  const y = fn('kartEmin')(k, BG);
  assert.equal(JSON.stringify(k), once);
  assert.notEqual(y, k);
});

test('P1: kartEmin ay/yıl sınırında doğru yarın (bg+1)', () => {
  assert.equal(fn('kartEmin')(kart('k1'), '2026-12-31').sonraki, '2027-01-01');
  assert.equal(fn('kartEmin')(kart('k1'), '2027-02-28').sonraki, '2027-03-01');
});

test('P1: bosluCevapla emin: tek yazım, kayıt + kart aynı yazımda, kutu aynı', () => {
  const k = kart('k1', { kutu: 2 });
  const depo = sahteDepo(durumKur({ kelime: [k, kart('k2')] }));
  const s = fn('bosluCevapla')(depo, kartOge(k), 'emin', BG, SIMDI);
  assert.equal(s.uygulandi, true);
  assert.equal(depo.yazimlar.length, 1, 'yaz tam bir kez');
  const y = depo.yazimlar[0];
  assert.equal(y.bosluk.length, 1);
  const r = y.bosluk[0];
  assert.equal(r.sonuc, 'emin');
  assert.equal(r.tur, 'kart');
  assert.equal(r.ref, 'k1');
  assert.equal(r.tarih, BG);
  assert.equal(typeof r.id, 'string'); assert.ok(r.id.length > 0);
  const k1 = y.kelime.find(x => x.id === 'k1');
  assert.equal(k1.kutu, 2, 'kutu değişmemeli (aynı yazımda)');
  assert.equal(k1.son, BG);
  assert.equal(k1.sonraki, YARIN);
  assert.deepEqual(y.kelime.find(x => x.id === 'k2'), depo.oku().kelime[1], 'diğer kart aynen');
  assert.deepEqual(s.kayit, r);
});

test('P1: yeniden yükleme sonrası emin kaydı ve kart durumu duruyor', () => {
  const k = kart('k1', { kutu: 4 });
  const depo = sahteDepo(durumKur({ kelime: [k] }));
  fn('bosluCevapla')(depo, kartOge(k), 'emin', BG, SIMDI);
  const yuklu = depo.oku();
  assert.equal(yuklu.bosluk.length, 1);
  assert.equal(yuklu.bosluk[0].sonuc, 'emin');
  assert.equal(yuklu.kelime[0].kutu, 4);
  assert.equal(yuklu.kelime[0].sonraki, YARIN);
});

test('P1: emin yalnız kart içindir: hata için uygulandi:false, yaz çağrılmaz', () => {
  const h = hata('h1');
  const depo = sahteDepo(durumKur({ hata: [h] }));
  const s = fn('bosluCevapla')(depo, { tur: 'hata', id: 'h1', hata: h }, 'emin', BG, SIMDI);
  assert.equal(s.uygulandi, false);
  assert.equal(depo.yazimlar.length, 0);
  assert.equal(depo.oku().hata[0].cozuldu, false, 'hata çözülmüş olmamalı');
});

test('P1: sayaca bir cevap olarak girer; seriye taban sayısında sayılır', () => {
  const ks = [1, 2, 3].map(i => kart('k' + i, { sonraki: '2026-11-0' + i }));
  const depo = sahteDepo(durumKur({ kelime: ks }));
  ks.forEach((k, i) => fn('bosluCevapla')(depo, kartOge(k), 'emin', BG, SIMDI + i));
  const y = depo.oku();
  assert.equal(fn('bosluSayac')(y, BG), 3);
  assert.equal(depo.yazimlar.length, 3);
  assert.equal(Logic.seri([], BG, y.bosluk, 3), 1, '3 emin cevabı o günü seriye sayar');
  assert.equal(fn('bosluDurumu')(y, BG).tabanTamam, true);
});

test('P1: çift dokunuş: aynı öğeye ikinci emin çağrısı uygulandi:false, çift kayıt yok', () => {
  const k = kart('k1');
  const depo = sahteDepo(durumKur({ kelime: [k] }));
  const oge = kartOge(k);
  assert.equal(fn('bosluCevapla')(depo, oge, 'emin', BG, SIMDI).uygulandi, true);
  assert.equal(fn('bosluCevapla')(depo, oge, 'emin', BG, SIMDI + 1).uygulandi, false);
  assert.equal(fn('bosluCevapla')(depo, oge, 'bildi', BG, SIMDI + 2).uygulandi, false, 'emin sonrası bildi de uygulanmaz (kart artık vadesinde değil)');
  assert.equal(depo.yazimlar.length, 1);
  assert.equal(depo.oku().bosluk.length, 1);
  assert.equal(depo.oku().kelime[0].kutu, 2);
});

test('P1: XP değişmez (kutu aynı; bosluk kaydı tek başına XP vermez)', () => {
  const k = kart('k1', { kutu: 3 });
  const depo = sahteDepo(durumKur({ kelime: [k] }));
  const once = Logic.xpHesapla(depo.oku());
  fn('bosluCevapla')(depo, kartOge(k), 'emin', BG, SIMDI);
  assert.equal(Logic.xpHesapla(depo.oku()), once);
});

test('P1: emin cevaplanan kart bugün kuyruktan düşer, yarın yeniden gelir', () => {
  const k = kart('k1');
  const depo = sahteDepo(durumKur({ kelime: [k] }));
  assert.equal(fn('bosluKuyruk')(depo.oku(), BG).oge.id, 'k1');
  fn('bosluCevapla')(depo, kartOge(k), 'emin', BG, SIMDI);
  assert.equal(fn('bosluKuyruk')(depo.oku(), BG).durum, 'bitti', 'bugün kuyrukta kalmamalı');
  const yarin = fn('bosluKuyruk')(depo.oku(), YARIN);
  assert.equal(yarin.durum, 'kart', 'yarın yeniden gelmeli');
  assert.equal(yarin.oge.id, 'k1');
});

test('P1: emin sonrası yazılan durumdaki kart bilinmeyen-ekstra sayılmaz (kutu>0 ise)', () => {
  const k = kart('k1', { kutu: 2 });
  const depo = sahteDepo(durumKur({ kelime: [k] }));
  fn('bosluCevapla')(depo, kartOge(k), 'emin', BG, SIMDI);
  assert.deepEqual(fn('bosluKuyruk')(depo.oku(), BG).ekstra, []);
});
