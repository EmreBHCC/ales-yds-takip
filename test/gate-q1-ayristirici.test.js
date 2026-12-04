/* KAPI Q1: ayrıştırıcı sürekliliği (Soru bankası; Pazarlık edilemez 3, ölçülen (1): hiçbir soru sessizce kaybolmaz).
   Çalıştır: node --test test/gate-q1-ayristirici.test.js
   Kural: 80 sorudan 2'si eksik, 1'i çift numaralı, 1'inin 4 şıkkı varsa rapor "bulunan 78, eksik [23,61], cift [40], sikEksik [14]" der ve ozet metni
          sözleşmedeki biçimdedir; hiçbir blok atılmaz (tanınmayan metin `ham`'a, şıksız blok `ayristirilamadi` uyarısıyla korunur); (A) / A) / A. ve tek
          satırda çoklu şık tanınır; sütun/sayfa sınırı soruyu bölmez; sayfaMetni iki sütunu doğru sırayla kurar; sayfaYontemi eşiği 199/200 karakter + numara kalıbı.
   İHLALDE: eksik soru raporda görünmez, bir blok sessizce düşer, cümle içi sayı (250., "15 öge") yeni soru olur, şık biçimi tanınmaz,
            iki sütunlu sayfada satırlar iç içe geçer, 199 karakterlik sayfa "metin" sayılır.
   Sentetik veri: test/soru-fixture.js (gerçek içerik yok). Modül yoksa require hatası = FAIL (SKIP yok).
   VARSAYIM: soru kimliği sinavId+':'+no (sinav 'S1'); çift numaranın ikincisi 'S1:40b'. Soru gövdesi çok satırlıysa parçaların hepsi `metin`de geçer (boşluk normalize).
   Şef kararı (Sözleşme açıklamaları): rapor.sicrama = atlanandan sonraki sorunun numarası; şıksız numaralı satır önceki bloğun devamıdır (önceki yoksa ham). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Logic = require('../logic.js');
const Soru = require('../soru.js');
const fx = require('./soru-fixture.js');

const ayristir = (f, ek) => Soru.ayristir(f.sayfalar.map(p => ({ no: p.no, metin: p.metin, guven: p.guven })), Object.assign({ sinav: 'S1', beklenen: 80 }, ek || {}));
const noyla = (r, no) => r.sorular.filter(s => s.no === no);
const ASIL = { soru: 80, eksik: [23, 61], cift: [40], sikEksik: [14], sayfaBasinaSoru: 8 };

test('Q1: SORU_SABIT dondurulmuş ve ayrıştırıcının dayandığı değerler sabit yazılı değerle aynı', () => {
  const S = Logic.SORU_SABIT;
  assert.ok(S && Object.isFrozen(S), 'Logic.SORU_SABIT yok ya da dondurulmamış');
  assert.deepEqual(S.SIK_HARFLERI, ['A', 'B', 'C', 'D', 'E']);
  assert.equal(S.SORU_NO_UST, 200); assert.equal(S.KISA_MIN, 12); assert.equal(S.GUVEN_ESIK, 0.7); assert.equal(S.METIN_KATMANI_MIN, 200);
});

test('Q1: 80 sorudan 2 eksik, 1 çift, 1 şık eksik → rapor bulunan 78, eksik [23,61], cift [40], sikEksik [14]', () => {
  const r = ayristir(fx.sentetikSayfalar(ASIL));
  assert.equal(r.rapor.bulunan, 78); assert.equal(r.rapor.blok, 79); assert.equal(r.rapor.beklenen, 80);
  assert.deepEqual(r.rapor.eksik, [23, 61]); assert.deepEqual(r.rapor.cift, [40]); assert.deepEqual(r.rapor.sikEksik, [14]);
  assert.deepEqual(r.rapor.kisa, []); assert.deepEqual(r.rapor.dusukGuven, []); assert.equal(r.rapor.ayristirilamayan, 0);
});

test('Q1: ozet metni sözleşmedeki biçimde ("78/80 soru bulundu, eksik: 23, 61, çift numara: 40, şık sayısı 5 olmayan: 14")', () => {
  assert.equal(ayristir(fx.sentetikSayfalar(ASIL)).rapor.ozet, '78/80 soru bulundu, eksik: 23, 61, çift numara: 40, şık sayısı 5 olmayan: 14');
  assert.equal(ayristir(fx.sentetikSayfalar({ soru: 80 })).rapor.ozet, '80/80 soru bulundu', 'hatasız metinde ek parça olmamalı');
});

test('Q1: hiçbir soru sessizce düşmez: eksik olmayan her numara bulunur, gövde ve 5 şık metni doğru, taslak/cevapsız/konusuz', () => {
  const f = fx.sentetikSayfalar(ASIL), r = ayristir(f);
  assert.equal(r.sorular.length, 79);
  f.dogru.filter(d => !d.kopya).forEach(d => {
    const s = noyla(r, d.no)[0];
    assert.ok(s, 'soru ' + d.no + ' sessizce düştü');
    assert.ok(fx.norm(s.metin).includes(fx.norm(d.metin)), 'soru ' + d.no + ' gövdesi bozuk: ' + s.metin);
    assert.equal(s.sikSayisi, d.sikSayisi); assert.equal(s.sayfa, d.sayfa);
    Object.keys(d.sik).forEach(h => assert.ok(fx.norm(s.sik[h]).includes(d.sik[h]), 'soru ' + d.no + ' şık ' + h));
    assert.equal(s.durum, 'taslak'); assert.equal(s.cevap, null); assert.equal(s.konu, ''); assert.equal(s.guven, 1);
  });
  assert.equal(noyla(r, 23).length + noyla(r, 61).length, 0, 'eksik numara uydurulmamalı');
});

test('Q1: çift numara ikinci kez de korunur (kimlik ...40b, kopya-numara uyarısı); özgün 40 yerinde kalır', () => {
  const f = fx.sentetikSayfalar(ASIL), r = ayristir(f), iki = noyla(r, 40);
  assert.equal(iki.length, 2);
  const ilk = iki.find(s => s.id === 'S1:40'), ikinci = iki.find(s => s.id === 'S1:40b');
  assert.ok(ilk && ikinci, 'kimlikler S1:40 ve S1:40b olmalı: ' + iki.map(s => s.id));
  assert.ok(ikinci.uyarilar.includes('kopya-numara'));
  assert.ok(fx.norm(ilk.metin).includes('sentetik govde cumlesi 40 icin') && fx.norm(ikinci.metin).includes('kopya blok'));
});

test('Q1: 4 şıklı soru sikSayisi 4 + "sik-sayisi" uyarısı; ortadan harf eksikse de sessiz 5 sayılmaz ve soru korunur', () => {
  const s14 = noyla(ayristir(fx.sentetikSayfalar(ASIL)), 14)[0];
  assert.equal(s14.sikSayisi, 4); assert.ok(s14.uyarilar.includes('sik-sayisi')); assert.equal(s14.sik.E, undefined, 'bulunmayan harf anahtarı olmamalı');
  const c = noyla(ayristir(fx.sentetikSayfalar({ soru: 20, sikEksik: [7], sikEksikHarf: 'C' })), 7)[0];
  assert.ok(c, 'C şıkkı eksik soru düştü'); assert.notEqual(c.sikSayisi, 5); assert.ok(c.uyarilar.includes('sik-sayisi'));
  const normal = noyla(ayristir(fx.sentetikSayfalar(ASIL)), 15)[0];
  assert.deepEqual(normal.uyarilar, [], 'düzgün soruda uyarı olmamalı');
});

test('Q1: numara sıçraması uyarısı atlanan sonrası soruda; sayfa başındaki sıçrama uyarı üretmez', () => {
  const r = ayristir(fx.sentetikSayfalar(ASIL));
  assert.ok(noyla(r, 24)[0].uyarilar.includes('numara-sicramasi')); assert.ok(noyla(r, 62)[0].uyarilar.includes('numara-sicramasi'));
  assert.equal(r.sorular.filter(s => s.uyarilar.includes('numara-sicramasi')).length, 2);
  assert.deepEqual(r.rapor.sicrama, [24, 62], 'sicrama = atlanandan SONRAKİ sorunun numarası');
  const basta = ayristir(fx.sentetikSayfalar({ soru: 40, eksik: [21], sayfaBasinaSoru: 10 }), { beklenen: 40 });
  assert.deepEqual(basta.rapor.eksik, [21], 'eksik yine raporlanır');
  assert.equal(basta.sorular.filter(s => s.uyarilar.includes('numara-sicramasi')).length, 0, 'yeni sayfa başında sıçrama uyarısı yok');
});

for (const bicim of ['(A)', 'A)', 'A.']) for (const tek of [false, true]) {
  test('Q1: şık biçimi ' + bicim + (tek ? ' tek satırda çoklu şık' : ' satır başına bir şık') + ' → 30/30 soru, 5 şık, uyarı yok', () => {
    const f = fx.sentetikSayfalar({ soru: 30, sikBicim: bicim, tekSatir: tek, eDevam: tek ? [] : [9] }), r = ayristir(f, { beklenen: 30 });
    assert.equal(r.rapor.ozet, '30/30 soru bulundu'); assert.equal(r.sorular.length, 30);
    f.dogru.forEach(d => { const s = noyla(r, d.no)[0]; assert.equal(s.sikSayisi, 5, bicim + ' soru ' + d.no); assert.deepEqual(s.uyarilar, []); Object.keys(d.sik).forEach(h => assert.ok(fx.norm(s.sik[h]).includes(d.sik[h]), d.no + h)); });
  });
}

test('Q1: çok satırlı şık (E şıkkı alt satıra taşar) ve çok satırlı gövde birleşir, sonraki soruya sızmaz', () => {
  const f = fx.sentetikSayfalar({ soru: 12, eDevam: [3], govde2: [3, 4] }), r = ayristir(f, { beklenen: 12 });
  assert.ok(fx.norm(noyla(r, 3)[0].sik.E).includes('devam sentetik seçenek 3 E'));
  assert.ok(fx.norm(noyla(r, 3)[0].metin).includes('ikinci parca') && fx.norm(noyla(r, 4)[0].metin).includes('ikinci parca'));
  assert.ok(!fx.norm(noyla(r, 3)[0].sik.E).includes('Sentetik soru 4'), 'E şıkkı sonraki soruyu yutmamalı');
});

test('Q1: sayfa sınırı soruyu bölmez: gövde bir sayfada, şıklar sonrakinde → tek soru, 5 şık, sayfa = başladığı sayfa, ham boş', () => {
  const f = fx.sentetikSayfalar({ soru: 20, sayfaBasinaSoru: 5, sayfaBol: [5, 10] }), r = ayristir(f, { beklenen: 20 });
  assert.equal(r.sorular.length, 20); assert.equal(r.rapor.ozet, '20/20 soru bulundu');
  [5, 10].forEach(n => { const s = noyla(r, n)[0]; assert.equal(s.sikSayisi, 5); assert.equal(s.sayfa, n / 5); assert.deepEqual(s.uyarilar, []); });
  assert.deepEqual(r.ham, [], 'sayfa başındaki şıklar ham\'a düşmemeli');
});

test('Q1: cümle içi sayılar soru başı sayılmaz (250. > SORU_NO_UST, "15 öge" noktasız); blok sayısı değişmez, metin gövdede kalır', () => {
  const f = fx.sentetikSayfalar({ soru: 20, tuzak: [4, 11] }), r = ayristir(f, { beklenen: 20 });
  assert.equal(r.sorular.length, 20); assert.equal(r.rapor.ozet, '20/20 soru bulundu');
  [4, 11].forEach(n => assert.ok(fx.norm(noyla(r, n)[0].metin).includes('sentetik tuzak satiri ' + n) && fx.norm(noyla(r, n)[0].metin).includes('15 sentetik ogeden ' + n)));
  assert.equal(r.sorular.some(s => s.no === 250 || s.no === 15 && s.id !== 'S1:15'), false);
});

test('Q1: tanınmayan metin kaybolmaz: soru öncesi başlık ve kapak sayfası ham\'a; şıksız numaralı satır önceki bloğun devamı olur', () => {
  const f = fx.sentetikSayfalar({ soru: 10, sayfaBasinaSoru: 5, onSatir: { 1: ['SENTETIK KAPAK satiri alfa', 'sentetik yonerge satiri beta'] }, sonSatirlar: ['11. sentetik siksiz son blok gama'] });
  const r = ayristir(f, { beklenen: 10 }), hamMetin = fx.norm(JSON.stringify(r.ham));
  assert.ok(hamMetin.includes('SENTETIK KAPAK satiri alfa') && hamMetin.includes('sentetik yonerge satiri beta'), 'başlık ham\'a girmeli');
  assert.ok(Array.isArray(r.ham) && r.ham.every(h => typeof h.sayfa === 'number' && typeof h.metin === 'string'), 'ham öğeleri { sayfa, metin }');
  assert.equal(r.sorular.length, 10, 'şıksız numaralı satır ayrı soru olmaz'); assert.ok(!noyla(r, 11).length);
  assert.ok(fx.norm(JSON.stringify(noyla(r, 10)[0])).includes('sentetik siksiz son blok gama'), 'önceki bloğun devamı olmalı');
  const kapak = Soru.ayristir([{ no: 1, metin: 'Sentetik kapak sayfasi\nsadece sentetik baslik' }, { no: 2, metin: '1. Sentetik tek soru gövdesi uzun\nA) bir\nB) iki\nC) üç\nD) dört\nE) beş' }], { sinav: 'S1' });
  assert.equal(kapak.ham.length >= 1 && kapak.ham[0].sayfa, 1); assert.equal(kapak.sorular.length, 1);
});

test('Q1: önceki blok yokken şıksız numaralı satır ham\'a girer (kaybolmaz, soru olmaz); yalnız A bulunan tutarsız blok ayristirilamadi + sik-sayisi uyarısıyla korunur', () => {
  const r = Soru.ayristir([{ no: 1, metin: '1. Sentetik şıksız soru gövdesi tek başına\nsentetik devam satırı' }], { sinav: 'S1', beklenen: 1 });
  assert.equal(r.sorular.length, 0); assert.ok(fx.norm(JSON.stringify(r.ham)).includes('Sentetik şıksız soru gövdesi tek başına') && fx.norm(JSON.stringify(r.ham)).includes('sentetik devam satırı'));
  const a = Soru.ayristir([{ no: 1, metin: '1. Sentetik yalnız A şıklı soru gövdesi\nA) sentetik bir\nC) sentetik üç\nD) sentetik dört' }], { sinav: 'S1', beklenen: 1 }), s = a.sorular[0];
  assert.equal(a.sorular.length, 1); assert.ok(s.uyarilar.includes('ayristirilamadi') && s.uyarilar.includes('sik-sayisi')); assert.equal(s.durum, 'taslak'); assert.equal(a.rapor.ayristirilamayan, 1);
  assert.ok(fx.norm(JSON.stringify(s)).includes('sentetik üç') && fx.norm(JSON.stringify(s)).includes('sentetik dört'), 'metin kaybolmamalı');
});

test('Q1: A şıkkı soru başından en çok 30 satır sonra olmalı: 30. satırda soru başı, 31. satırda değil (gerçek YDS diyalog sorusunda 17 satır) (metin yine kaybolmaz)', () => {
  const NL = String.fromCharCode(10);
  const uret = (dolgu) => '1. Sentetik uzak şıklı soru gövdesi' + NL + Array.from({ length: dolgu }, (_, i) => 'sentetik dolgu satiri ' + i).join(NL) + NL + ['A) sentetik bir', 'B) sentetik iki', 'C) sentetik üç', 'D) sentetik dört', 'E) sentetik beş'].join(NL);
  const tam = Soru.ayristir([{ no: 1, metin: uret(29) }], { sinav: 'S1', beklenen: 1 }), uzak = Soru.ayristir([{ no: 1, metin: uret(30) }], { sinav: 'S1', beklenen: 1 });
  assert.equal(tam.sorular.length, 1, 'A tam 30. satırda: soru başı sayılmalı'); assert.equal(tam.sorular[0].sikSayisi, 5);
  assert.equal(uzak.sorular.length, 0, 'A 31. satırda: soru başı sayılmamalı'); assert.ok(fx.norm(JSON.stringify(uzak.ham)).includes('Sentetik uzak şıklı soru gövdesi'), "metin ham'da korunmalı");
});

test('Q1: kısa gövde (11 karakter) "kisa" uyarısı, 12 karakter uyarısız; ozet "çok kısa: …" der', () => {
  const blok = (no, g) => fx.soruBlogu(no, { govde: g }).join('\n');
  const r = Soru.ayristir([{ no: 1, metin: blok(1, 'abcdefghijk') + '\n' + blok(2, 'abcdefghijkl') + '\n' + blok(3, 'sentetik yeterince uzun govde') }], { sinav: 'S1', beklenen: 3 });
  assert.ok(noyla(r, 1)[0].uyarilar.includes('kisa')); assert.ok(!noyla(r, 2)[0].uyarilar.includes('kisa')); assert.deepEqual(r.rapor.kisa, [1]);
  assert.equal(r.rapor.ozet, '3/3 soru bulundu, çok kısa: 1');
});

test('Q1: OCR güveni 0,7 altı "guven-dusuk", tam 0,7 değil; sayfanın tüm soruları raporlanır; ozet "düşük güven: …"; guven alanı sayfanınki', () => {
  const f = fx.sentetikSayfalar({ soru: 12, sayfaBasinaSoru: 4, guven: { 1: 0.95, 2: 0.69, 3: 0.7 } }), r = ayristir(f, { beklenen: 12 });
  assert.deepEqual(r.rapor.dusukGuven, [5, 6, 7, 8]);
  assert.equal(r.rapor.ozet, '12/12 soru bulundu, düşük güven: 5, 6, 7, 8');
  assert.ok(noyla(r, 5)[0].uyarilar.includes('guven-dusuk')); assert.equal(noyla(r, 5)[0].guven, 0.69);
  assert.deepEqual(noyla(r, 9)[0].uyarilar, [], 'tam 0,7 düşük sayılmaz'); assert.equal(noyla(r, 1)[0].guven, 0.95);
});

test('Q1: beklenen verilmezse bulunan en büyük numara; sondaki eksikler yalnız beklenen verilince görünür', () => {
  const f = fx.sentetikSayfalar({ soru: 80, eksik: [23, 79, 80] });
  const bekleyensiz = Soru.ayristir(f.sayfalar.map(p => ({ no: p.no, metin: p.metin })), { sinav: 'S1' });
  assert.equal(bekleyensiz.rapor.beklenen, 78); assert.deepEqual(bekleyensiz.rapor.eksik, [23]);
  assert.deepEqual(ayristir(f).rapor.eksik, [23, 79, 80]);
});

test('Q1: boş / anlamsız girdi istisna fırlatmaz ve düzgün biçimli rapor döner', () => {
  [[], [{ no: 1, metin: '' }], [{ no: 1, metin: '   \n\n' }, { no: 2, metin: 'yalnız düz sentetik cümle' }]].forEach(g => {
    const r = Soru.ayristir(g, { sinav: 'S1', beklenen: 5 });
    assert.deepEqual(r.sorular, []); assert.ok(Array.isArray(r.paragraflar) && Array.isArray(r.ham)); assert.equal(r.rapor.bulunan, 0); assert.deepEqual(r.rapor.eksik, [1, 2, 3, 4, 5]);
  });
});

/* ---- sayfaMetni ---- */
const satirlarOf = (m) => m.split(/\r?\n/).map(fx.norm).filter(Boolean);
test('Q1 sayfaMetni: iki sütunlu sayfada önce sol sütun yukarıdan aşağı, sonra sağ sütun (öğeler karışık sırada gelse de); sutun 2', () => {
  const satirlar = []; for (let i = 1; i <= 20; i++) satirlar.push('sentetik satir numarasi ' + i + ' icin ornek metin');
  const ogeler = fx.sentetikOgeler({ satirlar, sutun: 2, tohum: 3 });
  assert.ok(ogeler.some(o => o.x > 300) && ogeler.some(o => o.x < 150));
  const r = Soru.sayfaMetni(ogeler, { genislik: 600 });
  assert.equal(r.sutun, 2); assert.deepEqual(satirlarOf(r.metin), satirlar);
});

test('Q1 sayfaMetni: tek sütunda yukarıdan aşağı; aynı satır = dikey fark ≤ h*0,5 (soldan sağa birleşir), daha büyük fark yeni satır', () => {
  const ogeler = [
    { str: 'beta', x: 120, y: 700, w: 20, h: 10 }, { str: 'alfa', x: 50, y: 703, w: 20, h: 10 },
    { str: 'gama', x: 50, y: 688, w: 20, h: 10 }, { str: 'delta', x: 50, y: 760, w: 20, h: 10 }
  ];
  const r = Soru.sayfaMetni(ogeler, { genislik: 600 });
  assert.equal(r.sutun, 1); assert.deepEqual(satirlarOf(r.metin), ['delta', 'alfa beta', 'gama']);
});

test('Q1 sayfaMetni: sağ öbek öğelerin %20\'sinden azsa iki sütun sayılmaz (sutun 1); boş girdi çökmez', () => {
  const ogeler = []; for (let i = 0; i < 19; i++) ogeler.push({ str: 'sol' + i, x: 40, y: 800 - 12 * i, w: 20, h: 8 });
  ogeler.push({ str: 'sag', x: 330, y: 800, w: 20, h: 8 });
  assert.equal(Soru.sayfaMetni(ogeler, { genislik: 600 }).sutun, 1);
  assert.equal(Soru.sayfaMetni([], { genislik: 600 }).metin.trim(), '');
});

test('Q1 sayfaMetni → ayristir: iki sütunlu sayfa soruları iç içe geçirmez (1-4 sol, 5-8 sağ; her şık kendi sorusunda)', () => {
  const f = fx.sentetikSayfalar({ soru: 8, sayfaBasinaSoru: 8, sutunSirasi: true }), p = f.sayfalar[0];
  const m = Soru.sayfaMetni(p.ogeler, { genislik: 600 });
  assert.equal(m.sutun, 2); assert.deepEqual(satirlarOf(m.metin), satirlarOf(p.metin));
  const r = Soru.ayristir([{ no: 1, metin: m.metin }], { sinav: 'S1', beklenen: 8 });
  assert.equal(r.rapor.ozet, '8/8 soru bulundu');
  f.dogru.forEach(d => assert.ok(fx.norm(noyla(r, d.no)[0].sik.E).includes(d.sik.E), 'şık karıştı: soru ' + d.no));
});

/* ---- sayfaYontemi ---- */
function sayfaMetniN(n, numarali) {
  const satirlar = []; let kalan = n;
  for (let i = 1; i <= numarali; i++) { const on = i + '. '; satirlar.push(on + 'x'.repeat(10)); kalan -= String(i).length + 1 + 10; }
  while (kalan > 0) { const k = Math.min(kalan, 30); satirlar.push('y '.repeat(0) + 'y'.repeat(k)); kalan -= k; }
  const m = satirlar.join('\n'); assert.equal(m.replace(/\s/g, '').length, n, 'fixture hatası'); return m;
}
test('Q1 sayfaYontemi: boşluksuz 200 karakter ve ≥ 2 numaralı satır → "metin"; 199 → "ocr" (eşik tam sınırda)', () => {
  assert.equal(Soru.sayfaYontemi(sayfaMetniN(200, 2)), 'metin');
  assert.equal(Soru.sayfaYontemi(sayfaMetniN(199, 2)), 'ocr');
  assert.equal(Soru.sayfaYontemi(sayfaMetniN(199, 2).split('').join(' ').replace(/ \n /g, '\n')), 'ocr', 'boşluklar sayılmaz');
});
test('Q1 sayfaYontemi: yeterli karakter ama numaralı satır < 2 ya da kalıp tutmuyorsa "ocr"', () => {
  assert.equal(Soru.sayfaYontemi(sayfaMetniN(400, 1)), 'ocr'); assert.equal(Soru.sayfaYontemi(sayfaMetniN(400, 0)), 'ocr');
  assert.equal(Soru.sayfaYontemi('1.x ' + 'a'.repeat(300) + '\n2.y ' + 'b'.repeat(300)), 'ocr', 'numaradan sonra boşluk şart');
  assert.equal(Soru.sayfaYontemi('1234. ' + 'a'.repeat(300) + '\n5678. ' + 'b'.repeat(300)), 'ocr', '4 haneli numara kalıp değil');
  assert.equal(Soru.sayfaYontemi('metin 1. ' + 'a'.repeat(300) + ' ve 2. ' + 'b'.repeat(300)), 'ocr', 'satır başında değil');
  assert.equal(Soru.sayfaYontemi('1. ' + 'a'.repeat(150) + '\n  2) ' + 'b'.repeat(150)), 'metin', '"N)" ve girintili satır da kalıp');
  assert.equal(Soru.sayfaYontemi(''), 'ocr');
});
