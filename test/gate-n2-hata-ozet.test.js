/* KAPI N2: hata özeti (Logic.hataOzet). goal-prompt-e bölüm 9 N2.
   Çalıştır: node --test test/gate-n2-hata-ozet.test.js
   Sabit API: Logic.hataOzet(hatalar) -> [{ konu, alan, acik, toplam, nedenler, son }] (konu×alan bazlı; açık sayısı azalan, eşitte konu adı).
   Kurallar (sözleşme + kararlar): çözülen kayıt `acik`'a girmez ama `toplam`'a girer; boş/yalnız boşluk konu "Konu belirtilmemiş"; aynı konu ALES ve YDS ayrı satır;
   konu eşleşmesi TAM METİN, kırpılmış, büyük/küçük harf duyarsız ("Tenses", " tenses ", "TENSES" aynı satır); bozuk/eksik kayıt atlanır, istisna atmaz; ozet.length <= hata sayısı; girdi değişmez.
   VARSAYIM (açık nokta): `alan` = hata kaydının `sinav` alanı ('ales' | 'yds'); `son` = o satırdaki kayıtların en yeni `tarih` metni (tüm kayıtlar, çözülenler dahil);
   `nedenler` = neden → adet. Biçim serbest: { neden: adet } nesnesi, [{ neden, sayi }] ya da [[neden, adet]]; toplam adet `acik` (yalnız açıklar) ya da `toplam` (tümü) olabilir.
   İHLALDE: UI "açık hata sayısı"nı yanlış söyler, konu satırları karışır, bozuk bir kayıt ekranı çökertir. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const NF = require('./netlik-fixture.js');

const H = (id, tarih, sinav, konu, neden, cozuldu) => ({ id, tarih, sinav, konu, neden, not: '', cozuldu: !!cozuldu });
const VERI = [
  H('h1', '2026-12-01', 'yds', 'Tenses', 'Bilgi eksiği'),
  H('h2', '2026-12-03', 'yds', ' tenses ', 'Bilgi eksiği'),
  H('h3', '2026-12-05', 'yds', 'TENSES', 'Dikkat hatası'),
  H('h4', '2026-12-02', 'yds', 'Tenses', 'Süre yetmedi', true),
  H('h5', '2026-12-04', 'yds', 'Relative clauses', 'Bilgi eksiği'),
  H('h6', '2026-12-06', 'yds', 'Relative clauses', 'Kelime bilmiyordum'),
  H('h7', '2026-12-07', 'ales', 'Tenses', 'Dikkat hatası'),
  H('h8', '2026-11-30', 'ales', '', 'Dikkat hatası'),
  H('h9', '2026-11-29', 'ales', '   ', 'Süre yetmedi')
];
const norm = (s) => String(s).trim().toLowerCase();
const satir = (ozet, konu, alan) => ozet.find((x) => norm(x.konu) === norm(konu) && x.alan === alan);
/* nedenler -> { neden: adet } */
function nedenHaritasi(n) {
  const m = {};
  if (Array.isArray(n)) n.forEach((x) => { if (Array.isArray(x)) m[x[0]] = x[1]; else if (x && typeof x === 'object') m[x.neden || x.ad || x.metin] = x.sayi !== undefined ? x.sayi : x.adet; });
  else if (n && typeof n === 'object') Object.assign(m, n);
  return m;
}
const toplamAdet = (m) => Object.keys(m).reduce((a, k) => a + m[k], 0);

test('N2: konu×alan satırları, açık/toplam sayıları, sıra (açık azalan, eşitte konu adı)', () => {
  const f = NF.fn('hataOzet');
  const oz = f(NF.kopya(VERI));
  assert.ok(Array.isArray(oz));
  assert.equal(oz.length, 4, 'yds Tenses, yds Relative clauses, ales Tenses, ales boş konu = 4 satır');
  oz.forEach((x) => assert.deepEqual(Object.keys(x).sort(), ['acik', 'alan', 'konu', 'nedenler', 'son', 'toplam'], 'her satırın alanları tam bu altısı'));
  const ty = satir(oz, 'Tenses', 'yds'), rc = satir(oz, 'Relative clauses', 'yds'), ta = satir(oz, 'Tenses', 'ales'), bos = oz.find((x) => x.konu === 'Konu belirtilmemiş');
  assert.ok(ty && rc && ta && bos, 'dört satırın hepsi bulunmalı: ' + JSON.stringify(oz.map((x) => [x.konu, x.alan])));
  assert.equal(ty.acik, 3); assert.equal(ty.toplam, 4, 'çözülen kayıt acik\'a girmez ama toplam\'a girer');
  assert.equal(rc.acik, 2); assert.equal(rc.toplam, 2);
  assert.equal(ta.acik, 1); assert.equal(ta.toplam, 1); assert.equal(ta.alan, 'ales');
  assert.equal(bos.acik, 2); assert.equal(bos.toplam, 2); assert.equal(bos.alan, 'ales');
  assert.equal(bos.konu, 'Konu belirtilmemiş', 'boş ve yalnız boşluk konu aynı satırda "Konu belirtilmemiş"');
  // sıra: açık azalan; eşitte (2: Konu belirtilmemiş, Relative clauses) konu adı
  assert.deepEqual(oz.map((x) => x.acik), [3, 2, 2, 1]);
  assert.equal(oz[0], ty); assert.equal(oz[3], ta);
  assert.deepEqual([oz[1].konu, oz[2].konu], ['Konu belirtilmemiş', 'Relative clauses'], 'eşit açık sayısında konu adına göre');
});

test('N2: aynı konu ALES ve YDS ayrı satır; konu eşleşmesi kırpılmış ve büyük/küçük harf duyarsız', () => {
  const f = NF.fn('hataOzet');
  const oz = f(NF.kopya(VERI));
  const tenses = oz.filter((x) => norm(x.konu) === 'tenses');
  assert.equal(tenses.length, 2, '"Tenses" yds ve ales için iki ayrı satır (' + tenses.length + ')');
  assert.deepEqual(tenses.map((x) => x.alan).sort(), ['ales', 'yds']);
  assert.equal(satir(oz, 'tenses', 'yds').acik, 3, '"Tenses", " tenses ", "TENSES" aynı satırda toplanır');
});

test('N2: son = satırdaki en yeni tarih; nedenler dağılımı kayıtlarla tutarlı', () => {
  const f = NF.fn('hataOzet');
  const oz = f(NF.kopya(VERI));
  assert.equal(satir(oz, 'Tenses', 'yds').son, '2026-12-05');
  assert.equal(satir(oz, 'Relative clauses', 'yds').son, '2026-12-06');
  assert.equal(satir(oz, 'Tenses', 'ales').son, '2026-12-07');
  assert.equal(oz.find((x) => x.konu === 'Konu belirtilmemiş').son, '2026-11-30');
  const ty = nedenHaritasi(satir(oz, 'Tenses', 'yds').nedenler);
  assert.equal(ty['Bilgi eksiği'], 2, 'Tenses (yds) açık: Bilgi eksiği 2');
  assert.equal(ty['Dikkat hatası'], 1);
  assert.ok([3, 4].includes(toplamAdet(ty)), 'nedenler toplamı acik (3) ya da toplam (4): ' + JSON.stringify(ty));
  if (toplamAdet(ty) === 4) assert.equal(ty['Süre yetmedi'], 1, 'çözülenler dahilse Süre yetmedi 1');
  else assert.ok(!ty['Süre yetmedi'], 'yalnız açıklar sayılıyorsa çözülen nedeni yok');
  const rc = nedenHaritasi(satir(oz, 'Relative clauses', 'yds').nedenler);
  assert.deepEqual(rc, { 'Bilgi eksiği': 1, 'Kelime bilmiyordum': 1 });
});

test('N2: bozuk/eksik kayıt atlanır, istisna atmaz; ozet.length <= hata sayısı; toplamlar korunur', () => {
  const f = NF.fn('hataOzet');
  const temiz = f(NF.kopya(VERI));
  const kirli = NF.kopya(VERI).concat([null, 42, 'x', undefined, [], {}, true]);
  const oz = f(kirli);
  assert.deepEqual(oz, temiz, 'çöp kayıtlar sonucu değiştirmez');
  assert.ok(oz.length <= kirli.length);
  assert.equal(oz.reduce((a, x) => a + x.toplam, 0), VERI.length, 'toplamların toplamı geçerli kayıt sayısı');
  assert.equal(oz.reduce((a, x) => a + x.acik, 0), VERI.filter((x) => !x.cozuldu).length);
  [null, undefined, 'abc', 5, {}].forEach((g) => assert.doesNotThrow(() => { const r = f(g); assert.ok(Array.isArray(r)); assert.equal(r.length, 0); }, 'dizi olmayan girdi: ' + JSON.stringify(g)));
  assert.deepEqual(f([]), []);
  // eksik alanlı kayıtlar istisna atmaz
  assert.doesNotThrow(() => f([{ id: 'x' }, { id: 'y', konu: 'Tenses' }, { id: 'z', sinav: 'yds' }, { sinav: 'yds', konu: 5, cozuldu: 'evet' }]));
  assert.ok(f([{ id: 'x' }, { id: 'y', konu: 'Tenses' }, { id: 'z', sinav: 'yds' }]).length <= 3);
});

test('N2: girdiyi değiştirmez ve rastgele veride toplamlar tutarlı', () => {
  const f = NF.fn('hataOzet');
  const girdi = NF.kopya(VERI), once = JSON.stringify(girdi);
  f(girdi);
  assert.equal(JSON.stringify(girdi), once, 'girdi dizi/kayıtlar değişmemeli');
  // 300 kayıt, sabit tohumlu üretim
  const r = NF.sf.prng(77), konular = ['Tenses', 'Modals', 'Relative clauses', 'Yaş problemleri', ''], hatalar = [];
  for (let i = 0; i < 300; i++) hatalar.push(H('r' + i, '2026-11-' + String(1 + Math.floor(r() * 28)).padStart(2, '0'), r() < 0.5 ? 'yds' : 'ales', konular[Math.floor(r() * konular.length)], 'Bilgi eksiği', r() < 0.3));
  const oz = f(hatalar);
  assert.equal(oz.reduce((a, x) => a + x.toplam, 0), 300);
  assert.equal(oz.reduce((a, x) => a + x.acik, 0), hatalar.filter((x) => !x.cozuldu).length);
  assert.ok(oz.length <= 10, 'en çok 5 konu × 2 alan = 10 satır');
  for (let i = 1; i < oz.length; i++) assert.ok(oz[i - 1].acik >= oz[i].acik, 'açık sayısı azalan');
  oz.forEach((x) => assert.ok(x.acik <= x.toplam && x.acik >= 0));
});
