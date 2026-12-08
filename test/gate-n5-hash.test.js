/* KAPI N5: rota çözücü (Logic.hashCoz) ve app.js'in onu kullanması. goal-prompt-e bölüm 9 N5, E6.
   Çalıştır: node --test test/gate-n5-hash.test.js
   Sabit API: Logic.hashCoz(hash) -> { rota, sekme, parametre }; hash `location.hash` biçiminde ("#hata?konu=Passive%20voice"). `?` öncesi rota/sekme, sonrası parametre.
   Kurallar: rota = `?` öncesi ad (# olmadan); sekme = rota SEKMELER'den biri ise o, değilse 'bugun' (bugünkü aktifSekme davranışı: tam eşleşme, büyük/küçük harf duyarlı);
   parametre = çözülmüş { ad: değer } NESNESİ (her zaman nesne; ?'siz hash'te boş); bozuk %-kodlama (ör. %E0%A4%A) istisna atmaz;
   #bosluk, #soru-modu, #soru-test, #soru-kart, #soru-pdf rotaları (sekme değil) bugünkü gibi: rota adı korunur, sekme 'bugun'. manifest start_url ("./#bosluk") davranışı aynı.
   VARSAYIMLAR (açık nokta): boş hash ve bilinmeyen ad için `rota` '' ya da 'bugun' / bilinmeyen adın kendisi ya da 'bugun' olabilir (kapı yalnız sekme 'bugun' arar);
   bozuk kodlamada ilgili parametre atlanabilir ya da ham değeri taşıyabilir (kapı yalnız istisna atmamayı ve nesne dönmeyi arar).
   İHLALDE: parametreli bağlantı (Hata→Soru çöz, Konular→Hata) sekmeyi bulamaz; bozuk bir adres uygulamayı açılışta çökertir; Boşluk/Soru modu rotaları bozulur. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const NF = require('./netlik-fixture.js');

const coz = (h) => NF.fn('hashCoz')(h);
const SEKMELER = ['bugun', 'calis', 'soru', 'deneme', 'hata', 'kelime', 'konu', 'ayar'];

test('N5: #hata?konu=Passive%20voice -> sekme hata, parametre { konu: "Passive voice" }', () => {
  const r = coz('#hata?konu=Passive%20voice');
  assert.equal(r.rota, 'hata'); assert.equal(r.sekme, 'hata');
  assert.deepEqual(r.parametre, { konu: 'Passive voice' });
  assert.deepEqual(Object.keys(r).sort(), ['parametre', 'rota', 'sekme'], 'sabit sözleşme: rota, sekme, parametre');
});

test('N5: #soru-modu?soru=S1:4 -> rota soru-modu (sekme değil: bugun), parametre { soru: "S1:4" }; %3A kodlu da aynı', () => {
  [['#soru-modu?soru=S1:4'], ['#soru-modu?soru=S1%3A4']].forEach(([h]) => {
    const r = coz(h);
    assert.equal(r.rota, 'soru-modu'); assert.equal(r.sekme, 'bugun'); assert.deepEqual(r.parametre, { soru: 'S1:4' });
  });
});

test('N5: sekmelerin hepsi: parametresiz ve parametreli', () => {
  SEKMELER.forEach((s) => {
    const r = coz('#' + s);
    assert.equal(r.rota, s); assert.equal(r.sekme, s, '#' + s); assert.deepEqual(r.parametre, {});
    const p = coz('#' + s + '?a=1');
    assert.equal(p.sekme, s); assert.deepEqual(p.parametre, { a: '1' });
  });
});

test('N5: Boşluk ve Soru bankası rotaları bugünkü davranış: rota korunur, sekme bugun', () => {
  ['bosluk', 'soru-modu', 'soru-test', 'soru-kart', 'soru-pdf'].forEach((a) => {
    const r = coz('#' + a);
    assert.equal(r.rota, a); assert.equal(r.sekme, 'bugun', '#' + a + ' sekmesi bugun'); assert.deepEqual(r.parametre, {});
  });
  assert.equal(coz('#bosluk?x=1').rota, 'bosluk', 'parametre rotayı bozmaz');
  assert.deepEqual(coz('#soru-pdf?x=1').parametre, { x: '1' });
});

test('N5: boş hash, yalnız #, undefined/null, bilinmeyen ad, büyük harf -> sekme bugun', () => {
  ['', '#', undefined, null, '#bilinmeyen', '#HATA', '#Hata', '#hata/x', '#soru-modul'].forEach((h) => {
    let r; assert.doesNotThrow(() => { r = coz(h); }, String(h));
    assert.equal(r.sekme, 'bugun', JSON.stringify(h) + ' -> bugun (bugünkü aktifSekme davranışı: tam eşleşme)');
    assert.ok(r.parametre && typeof r.parametre === 'object' && !Array.isArray(r.parametre));
    assert.equal(typeof r.rota, 'string');
  });
  assert.equal(coz('').rota === '' || coz('').rota === 'bugun', true);
  assert.equal(coz('#bilinmeyen?konu=x').sekme, 'bugun');
});

test('N5: çözülmüş değerler (Türkçe karakter, &, =, boş değer, çoklu parametre, boş parametre listesi)', () => {
  assert.deepEqual(coz('#soru?konu=%C4%B0leri%20seviye').parametre, { konu: 'İleri seviye' });
  assert.deepEqual(coz('#soru?konu=Y%C3%BCzde%2C%20k%C3%A2r-zarar').parametre, { konu: 'Yüzde, kâr-zarar' });
  assert.deepEqual(coz('#soru?konu=A&x=1&y=%26').parametre, { konu: 'A', x: '1', y: '&' });
  assert.deepEqual(coz('#hata?konu=A%26B%3DC').parametre, { konu: 'A&B=C' });
  assert.deepEqual(coz('#hata?konu=').parametre, { konu: '' });
  assert.deepEqual(coz('#hata?konu').parametre, { konu: '' });
  assert.deepEqual(coz('#hata?').parametre, {});
  assert.deepEqual(coz('#hata?&&').parametre, {});
  assert.equal(coz('#hata?').sekme, 'hata');
  assert.deepEqual(coz('#hata?konu=Çeviri (İng-Tür / Tür-İng)').parametre, { konu: 'Çeviri (İng-Tür / Tür-İng)' }, 'kodlanmamış Türkçe ve parantez/eğik çizgi olduğu gibi');
});

test('N5: bozuk kodlama istisna atmaz', () => {
  ['#hata?konu=%E0%A4%A', '#hata?konu=%', '#hata?konu=%zz', '#%E0%A4%A', '#hata?%E0%A4%A=1', '#soru-modu?soru=%E0%A4%A'].forEach((h) => {
    let r; assert.doesNotThrow(() => { r = coz(h); }, h);
    assert.ok(r && typeof r.parametre === 'object' && r.parametre !== null, h + ' parametre nesnesi');
    if (r.parametre.konu !== undefined) assert.equal(typeof r.parametre.konu, 'string');
  });
  assert.equal(coz('#hata?konu=%E0%A4%A').sekme, 'hata', 'bozuk parametre sekmeyi etkilemez');
  assert.equal(coz('#%E0%A4%A').sekme, 'bugun');
  assert.equal(coz('#soru-modu?soru=%E0%A4%A').rota, 'soru-modu');
});

test('N5: __proto__ / constructor parametre adları prototipi bozmaz; her çağrı yeni nesne', () => {
  let r; assert.doesNotThrow(() => { r = coz('#hata?__proto__=x&constructor=y&toString=z'); });
  assert.equal(({}).x, undefined); assert.equal(Object.prototype.x, undefined);
  assert.equal(typeof ({}).toString, 'function', 'Object.prototype bozulmadı');
  assert.ok(r.parametre && typeof r.parametre === 'object');
  assert.notEqual(coz('#hata?a=1').parametre, coz('#hata?a=1').parametre);
  const a = coz('#hata?a=1'); a.parametre.zehir = 1;
  assert.deepEqual(coz('#hata?a=1').parametre, { a: '1' }, 'önceki çağrının nesnesi paylaşılmaz');
});

test('N5: manifest start_url (./#bosluk) hâlâ Boşluk rotası', () => {
  const m = JSON.parse(fs.readFileSync(path.join(NF.KOK, 'manifest.webmanifest'), 'utf8'));
  const hash = m.start_url.slice(m.start_url.indexOf('#'));
  const r = coz(hash);
  assert.equal(r.rota, 'bosluk'); assert.equal(r.sekme, 'bugun');
});

/* ---- kaynak: app.js bu çözücüyü kullanır (E6) ---- */
const APP = fs.readFileSync(path.join(NF.KOK, 'app.js'), 'utf8');
function govde(ad) {
  const i = APP.search(new RegExp('function\\s+' + ad + '\\s*\\('));
  if (i < 0) return null;
  let b = APP.indexOf('{', i), d = 0, j = b;
  for (; j < APP.length; j++) { if (APP[j] === '{') d++; else if (APP[j] === '}') { d--; if (d === 0) break; } }
  return APP.slice(b, j + 1);
}
test('N5: aktifSekme, bosluRota, soruRota Logic.hashCoz kullanır (location.hash\'i kendisi ayrıştırmaz)', () => {
  ['aktifSekme', 'bosluRota', 'soruRota'].forEach((ad) => {
    const g = govde(ad);
    assert.ok(g, 'app.js\'te ' + ad + ' yok');
    assert.ok(/hashCoz/.test(g), ad + ' hashCoz kullanmıyor (özellik henüz yazılmadı ya da kendi ayrıştırması var)');
  });
  assert.ok(!/\.replace\(\s*['"]#['"]/.test(govde('aktifSekme') || ''), 'aktifSekme eski `.replace("#","")` ayrıştırmasını bırakmalı');
  assert.ok(!/location\.hash\s*===/.test(govde('bosluRota') || ''), 'bosluRota eski tam eşleşme (`location.hash === "#bosluk"`) kontrolünü bırakmalı');
  assert.ok(!/\.exec\(\s*location\.hash/.test(govde('soruRota') || ''), 'soruRota eski tam eşleşme regex\'ini bırakmalı');
});
