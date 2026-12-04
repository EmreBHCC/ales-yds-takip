/* KAPI Q12: resmî sınav PDF düzeni (gerçek YDS 2021/1 dosyasıyla bulunan kusurların regresyonu).
   Çalıştır: node --test test/gate-q12-resmi-bicim.test.js
   Kural: resmî ÖSYM düzenindeki sentetik bir sınav (her sayfada üst bilgi + sayfa numarası + "Go on to the next page.", "N-M: For these questions…" grup başlıkları,
          numarası tek başına duran boşluk doldurma paragrafı, 17 satırlık diyalog sorusu, "C)III" şıklı alakasız cümle sorusu, sınav sonu işareti ve sonda cevap anahtarı sayfası)
          eksiksiz çıkar: her soru 5 şıklı, hiçbir şıkka üst/alt bilgi, grup başlığı ya da cevap anahtarı karışmaz; yalnız gerçekten ortak parçası olan gruplar paragraf olur;
          paragrafa bağlı boş gövde "kisa" sayılmaz; cevap anahtarı sayfası bulunur ve (soru akışında) boş cevaplara yazılır, kullanıcının yazdığı cevaba dokunulmaz;
          tek soruluk metin katmanı sayfası ve numarası tek başına duran sayfa OCR'a düşmez.
   İHLALDE: gerçek PDF'te 80 sorudan 14'ü eksik, 25'inin son şıkkına "Go on to the next page. 2021-YDS/1/ENGLISH" ya da sonraki grup başlığı yapışması (sessiz bozulma).
   Sentetik veri: bu dosya içinde döngüyle üretilir; gerçek sınav içeriği YOKTUR (Q8 kapısı bu dosyayı da tarar: 10'dan fazla soru bloğu gömülü değil, hepsi üretilir). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Soru = require('../soru.js');
const SoruDepo = require('../soru-depo.js');
const Akis = require('../soru-akis.js');
const fx = require('./soru-fixture.js');

const NL = '\n';
const UST = 'SENTETIK-SINAV/1/DENEME';
const N = 26;
const sik = (no, hf) => hf + ') sentetik secenek ' + no + hf;
const sikSatirlari = (no) => [sik(no, 'A') + '   ' + sik(no, 'B'), sik(no, 'C') + '   ' + sik(no, 'D'), sik(no, 'E')];
const uzun = (no, k) => Array.from({ length: k }, (_, i) => 'sentetik diyalog satiri ' + no + '-' + i).join(NL);
const HARF = ['A', 'B', 'C', 'D', 'E'];
const cevapHarfi = (no) => HARF[(no * 3 + 1) % 5];

/* Sayfa içerikleri (sayfa numarası = sayfa no − 2: kapak ve boş sayfa numarasız). Alt bilgi: "<numara> Go on to the next page." değil ayrı satırlar. */
function sayfalar() {
  const s = [];
  s.push({ no: 1, metin: 'SENTETIK KAPAK SAYFASI' + NL + 'Bu bir deneme kapağıdır.' });
  s.push({ no: 2, metin: '' });
  const govde = [];
  // Sayfa 3: grup başlığı iki satır, 1-3 sıradan sorular (sütun ortasında sayfa numarası gibi)
  govde.push([UST, '1-3: For these questions, choose the best word or', 'expression to fill the space.']
    .concat([1, 2, 3].flatMap(no => [no + '. sentetik cumle ' + no + ' ---- sentetik bosluk.'].concat(sikSatirlari(no)))));
  // Sayfa 4: boşluk doldurma paragrafı, numara tek başına satır
  govde.push([UST, '4-8: For these questions, choose the best', 'word or expression to fill the spaces in the', 'passage.', 'Sentetik paragraf birinci satir (4)---- ikinci (5)---- ucuncu (6)----.', 'Sentetik paragraf dorduncu (7)---- besinci (8)----.']
    .concat([4, 5, 6, 7, 8].flatMap(no => [no + '.'].concat(sikSatirlari(no)))));
  // Sayfa 5: iki soru, cümle tamamlama (grup başlığı önceki sorunun şıkkına yapışmamalı)
  govde.push([UST, '9-10: For these questions, choose the best', 'option to complete the given sentence.']
    .concat([9, 10].flatMap(no => [no + '. sentetik cumle ' + no + ' ----.'].concat(sikSatirlari(no)))));
  // Sayfa 6: ortak parça ("according to the passage"), sonra sorular
  govde.push([UST, '11-13: Answer these questions according to the', 'passage below.', 'Sentetik okuma parcasi birinci satir.', 'Sentetik okuma parcasi ikinci satir.']
    .concat([11, 12, 13].flatMap(no => [no + '. According to the passage, sentetik soru ' + no + '?'].concat(sikSatirlari(no)))));
  // Sayfa 7: tek soruluk uzun şıklı sayfa + diyalog: A şıkkı numaradan 17 satır sonra
  govde.push([UST, '14-15: For these questions, choose the best option to complete the dialogue.', '14. Ayse:', uzun(14, 16)].concat(sikSatirlari(14))
    .concat(['15. Mehmet:', uzun(15, 16)]).concat(sikSatirlari(15)));
  // Sayfa 8: alakasız cümle, romen şıklar "C)III"
  govde.push([UST, '16-17: For these questions, choose the irrelevant', 'sentence in the passage.', '16. (I) sentetik bir. (II) sentetik iki. (III) sentetik uc.', 'A) I B) II C)III D) IV E) V',
    '17. (I) sentetik dort. (II) sentetik bes. (III) sentetik alti.', 'A) I B) II C)III D) IV E) V']);
  // Sayfa 9: tek soru ve sınav sonu
  govde.push([UST, '18. sentetik tek soru ---- 18.'].concat(sikSatirlari(18)).concat(['END OF THE TEST.', 'CHECK YOUR ANSWERS.']));
  // Boş sayfa ve sonra anahtar
  const dolgu = [19, 20, 21, 22, 23, 24, 25, 26].map(no => [UST, no + '. sentetik cumle ' + no + ' ----.'].concat(sikSatirlari(no)));
  // Sayfa numarası ve "Go on" alt bilgisi: her içerik sayfasına eklenir
  let sf = 3;
  govde.concat(dolgu).forEach((satirlar, i) => {
    const gelen = satirlar.slice();
    // sayfa numarası sütun ortasında (iki sütunlu okuma sırasında araya girer)
    gelen.splice(Math.min(3, gelen.length), 0, String(sf - 2));
    gelen.push('Go on to the next page.');
    s.push({ no: sf, metin: gelen.join(NL) }); sf++;
  });
  const anahtar = ['SENTETIK CEVAP ANAHTARI'];
  for (let no = 1; no <= N; no++) anahtar.push(no + '. ' + cevapHarfi(no));
  s.push({ no: sf, metin: anahtar.join(NL) });
  return s;
}
const calistir = (ek) => Soru.ayristir(sayfalar(), Object.assign({ sinav: 'S1', beklenen: N }, ek || {}));
const noyla = (r, no) => r.sorular.filter(x => x.no === no);

test('Q12: resmî düzen: tüm sorular bulunur, hepsi 5 şıklı, rapor temiz', () => {
  const r = calistir();
  assert.equal(r.rapor.ozet, N + '/' + N + ' soru bulundu', r.rapor.ozet);
  r.sorular.forEach(x => assert.equal(x.sikSayisi, 5, x.no + '. soru 5 şıklı olmalı'));
  assert.deepEqual(r.rapor.eksik, []); assert.deepEqual(r.rapor.sikEksik, []);
});

test('Q12: şıklara üst bilgi, alt bilgi, sayfa numarası, grup başlığı, sınav sonu ya da cevap anahtarı yapışmaz', () => {
  const r = calistir(), kirli = /SENTETIK-SINAV|Go on to|END OF|CHECK YOUR|For these questions|Answer these|CEVAP ANAHTARI|\s\d{1,2}$/;
  r.sorular.forEach(x => Object.keys(x.sik).forEach(h => assert.ok(!kirli.test(x.sik[h]) || /secenek \d+[A-E]$/.test(x.sik[h]), x.no + h + ' şıkkı kirli: ' + x.sik[h])));
  assert.equal(noyla(r, 26)[0].sik.E, 'sentetik secenek 26E', 'son soru: anahtar sayfası şıka karışmadı');
  assert.equal(noyla(r, 3)[0].sik.E, 'sentetik secenek 3E', 'grup başlığı önceki sorunun şıkkına karışmadı (4-8 başlığı)');
});

test('Q12: numarası tek başına duran paragraf sorusu ve 17 satır sonra gelen şık soru olarak tanınır; boş gövde "kisa" sayılmaz', () => {
  const r = calistir();
  [4, 5, 6, 7, 8].forEach(no => { const x = noyla(r, no)[0]; assert.ok(x, no + ' bulunmalı'); assert.equal(x.metin, ''); assert.ok(!x.uyarilar.includes('kisa'), no + ': paragrafa bağlı boş gövde kusur değil'); assert.equal(x.paragraf, 'S1:p4-8'); });
  assert.ok(noyla(r, 14)[0] && noyla(r, 14)[0].sikSayisi === 5, '14. soru (A şıkkı 17 satır sonra)');
  assert.ok(noyla(r, 15)[0] && noyla(r, 15)[0].sikSayisi === 5);
  assert.deepEqual(r.rapor.kisa, []);
});

test('Q12: romen rakamlı şıklar ("C)III") bütün 5 şıkkı verir', () => {
  const r = calistir();
  [16, 17].forEach(no => assert.deepEqual(noyla(r, no)[0].sik, { A: 'I', B: 'II', C: 'III', D: 'IV', E: 'V' }));
});

test('Q12: yalnız ortak parçası olan gruplar paragraf olur (4-8 ve 11-13); cümle tamamlama, diyalog, alakasız cümle grupları olmaz', () => {
  const r = calistir();
  assert.deepEqual(r.paragraflar.map(p => p.aralik), [[4, 8], [11, 13]]);
  assert.ok(r.paragraflar[0].metin.includes('Sentetik paragraf birinci') && !r.paragraflar[0].metin.includes('passage.'), 'başlık satırları paragraf metnine girmez');
  assert.ok(r.paragraflar[1].metin.includes('okuma parcasi ikinci'));
  [11, 12, 13].forEach(no => assert.equal(noyla(r, no)[0].paragraf, 'S1:p11-13'));
  [1, 2, 3, 9, 10, 14, 16, 18].forEach(no => assert.equal(noyla(r, no)[0].paragraf, null, no + ' ortak parçaya bağlanmamalı'));
});

test('Q12: sayfaların sonundaki cevap anahtarı bulunur ve sorulara karışmaz; anahtar yoksa alan boş', () => {
  const r = calistir();
  assert.equal(r.anahtarSayisi, N);
  for (let no = 1; no <= N; no++) assert.equal(r.anahtar[no], cevapHarfi(no));
  const sayf = sayfalar(); sayf.pop();
  const r2 = Soru.ayristir(sayf, { sinav: 'S1', beklenen: N });
  assert.equal(r2.anahtarSayisi, 0); assert.deepEqual(r2.anahtar, {});
});

test('Q12: sayfaYontemi: tek soru + şık satırı ya da numarası tek başına satır → metin; şıksız tek numara hâlâ ocr', () => {
  const dolgu = 'sentetik uzun satir '.repeat(8);
  assert.equal(Soru.sayfaYontemi('14. ' + dolgu + NL + dolgu + NL + 'A) bir B) iki C) uc' + NL + dolgu), 'metin');
  assert.equal(Soru.sayfaYontemi('17.' + NL + 'A) bir B) iki' + NL + '18.' + NL + dolgu + dolgu), 'metin');
  assert.equal(Soru.sayfaYontemi('14. ' + dolgu + NL + dolgu + NL + dolgu), 'ocr');
});

test('Q12 akış: sorulariCikar anahtardan boş cevapları doldurur, rapora yazar; kullanıcının cevabına ve onaylı soruya dokunmaz', async () => {
  const ctx = await fx.sahteCtx(SoruDepo);
  const f = sayfalar();
  const id = await Akis.sinavAc(ctx, { ad: 'Sentetik resmi', tur: 'yds', imza: 'sentetik-q12:1:1', kaynak: 'pdf', sayfaSayisi: f.length, beklenen: N });
  for (const s of f) await Akis.sayfaKaydet(ctx, id, { id: id + ':' + s.no, sinav: id, no: s.no, yontem: 'metin', metin: s.metin, guven: 1 });
  const rapor = await Akis.sorulariCikar(ctx, id);
  assert.ok(!rapor.hata, rapor.hata);
  assert.equal(rapor.anahtar, N); assert.equal(rapor.anahtarUygulanan, N);
  assert.ok(/cevap anahtarı sayfası var: 26 cevap okundu, 26 soruya yazıldı/.test(rapor.ozet), rapor.ozet);
  let sorular = await ctx.depo.ara('sorular', 'sinav', id);
  assert.equal(sorular.length, N);
  sorular.forEach(x => assert.equal(x.cevap, cevapHarfi(x.no), x.no));
  // kullanıcı 5. soruyu elle düzeltir, 6'yı onaylar; yeniden çıkarma ikisine dokunmaz
  const s5 = sorular.find(x => x.no === 5), s6 = sorular.find(x => x.no === 6);
  s5.cevap = s5.cevap === 'A' ? 'B' : 'A'; s6.durum = 'onayli'; s6.cevap = s6.cevap === 'A' ? 'B' : 'A';
  await ctx.depo.koy('sorular', s5); await ctx.depo.koy('sorular', s6);
  const k5 = s5.cevap, k6 = s6.cevap;
  await Akis.sorulariCikar(ctx, id);
  sorular = await ctx.depo.ara('sorular', 'sinav', id);
  assert.equal(sorular.find(x => x.no === 5).cevap, k5, 'kullanıcının cevabı korunur');
  assert.equal(sorular.find(x => x.no === 6).cevap, k6, 'onaylı soruya dokunulmaz');
});
