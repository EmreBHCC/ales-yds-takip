/* KAPI Q2: paragraf bağı (Soru bankası; ölçülen (1): hiçbir okunmuş soru kendi paragrafından kopmaz).
   Çalıştır: node --test test/gate-q2-paragraf.test.js
   Kural: "Questions 11-15 are based on the following passage" (ve Türkçe "11-15. soruları ... parça/paragraf" başlığı) altındaki 5 soru tek paragrafa bağlanır;
          aralık dışındaki numara paragrafı bitirir; eksik soru bağı bozmaz; karışık çekilişte (`cekilis`) ve `testHazirla` çıktısında paragraf soruları
          bitişik, numara sırasıyla ve paragraflı gelir (paragraf grubu ayrılmaz, `sayi` sınırı da bölmez); tekliSimdiki paragrafı birlikte döner.
   İHLALDE: soru paragrafından kopar (paragraf: null), grup karışır/bölünür, paragraf metni şık ya da soru gövdesine sızar, sayfa sınırında paragraf kaybolur.
   Sentetik veri: test/soru-fixture.js. Modül yoksa require hatası = FAIL.
   VARSAYIM: paragraf kimliği sinavId+':p'+a+'-'+b (veri modeli), soru.paragraf bu kimliği taşır. tekliSimdiki() soru ve paragraf NESNE (şef kararı).
   VARSAYIM: paragraf başlık satırı bir önceki sorunun E şıkkına sızmaz (başlık satırı blok bitirir). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Soru = require('../soru.js');
const SoruDepo = require('../soru-depo.js');
const Akis = require('../soru-akis.js');
const fx = require('./soru-fixture.js');

const PAR = [[11, 15], [31, 35], [51, 55]];
const ayristir = (f) => Soru.ayristir(f.sayfalar.map(p => ({ no: p.no, metin: p.metin })), { sinav: 'S1', beklenen: 80 });
const noyla = (r, no) => r.sorular.filter(s => s.no === no)[0];

test('Q2: "Questions 11-15 are based on..." altındaki 5 soru tek paragrafa bağlanır; paragraf metni/aralığı/başlığı doğru', () => {
  const f = fx.sentetikSayfalar({ soru: 80, paragraflar: PAR }), r = ayristir(f);
  assert.equal(r.paragraflar.length, 3); assert.deepEqual(r.ham, [], "paragraf başlığı/cümleleri ham'a düşmemeli");
  PAR.forEach(([a, b]) => {
    const p = r.paragraflar.find(x => x.aralik[0] === a && x.aralik[1] === b);
    assert.ok(p, 'paragraf ' + a + '-' + b + ' yok'); assert.equal(p.id, 'S1:p' + a + '-' + b);
    assert.ok(/\d+\s*[-–]\s*\d+/.test(p.baslik) && p.baslik.includes(a + '-' + b));
    assert.ok(p.metin.includes('passage ' + a + '-' + b + ' sentence 1') && p.metin.includes('sentence 4'), 'paragraf metni eksik');
    assert.ok(!/Sentetik soru|sentetik seçenek/.test(p.metin), 'soru metni paragrafa sızdı');
    for (let n = a; n <= b; n++) assert.equal(noyla(r, n).paragraf, p.id, 'soru ' + n + ' paragrafından koptu');
  });
});

test('Q2: aralık dışı sorular paragrafsız (16, 30, 36); paragraf başlığı/cümleleri önceki sorunun E şıkkına ve sonraki gövdeye sızmaz', () => {
  const r = ayristir(fx.sentetikSayfalar({ soru: 80, paragraflar: PAR }));
  [10, 16, 30, 36, 56, 80].forEach(n => assert.equal(noyla(r, n).paragraf, null, 'soru ' + n));
  assert.equal(r.sorular.filter(s => s.paragraf).length, 15);
  assert.ok(!/Questions 11|passage 11/.test(fx.norm(noyla(r, 10).sik.E)), 'başlık E şıkkına sızdı');
  assert.ok(!/passage/.test(noyla(r, 11).metin));
});

test('Q2: Türkçe başlık varyantları (parça / paragraf), "Question 6-7 is based", en dash → bağ kurulur', () => {
  const f = fx.sentetikSayfalar({ soru: 30, paragraflar: [[5, 7, 'tr'], [12, 14, 'tr-paragraf'], [20, 21, 'en-tek'], [25, 26, 'en-dash']] }), r = Soru.ayristir(f.sayfalar.map(p => ({ no: p.no, metin: p.metin })), { sinav: 'S1', beklenen: 30 });
  assert.equal(r.paragraflar.length, 4);
  [[5, 7], [12, 14], [20, 21], [25, 26]].forEach(([a, b]) => { for (let n = a; n <= b; n++) assert.equal(noyla(r, n).paragraf, 'S1:p' + a + '-' + b, a + '-' + b + ' soru ' + n); });
  assert.equal(r.sorular.filter(s => s.paragraf).length, 3 + 3 + 2 + 2);
});

test('Q2: grubun bir sorusu eksikse kalanlar yine bağlı (rapor eksik 13); paragraf sayfa sınırında bölünse de bağ korunur', () => {
  const r = ayristir(fx.sentetikSayfalar({ soru: 80, paragraflar: PAR, eksik: [13], sayfaBasinaSoru: 3 }));
  assert.deepEqual(r.rapor.eksik, [13]);
  [11, 12, 14, 15].forEach(n => assert.equal(noyla(r, n).paragraf, 'S1:p11-15', 'soru ' + n));
  assert.equal(r.paragraflar.length, 3);
});

test('Q2 cekilis: paragraf grupları her tohumda bitişik ve numara sırasıyla; hiçbir grup bölünmez, karışmaz', () => {
  const { sorular } = fx.sentetikSoruNesneleri(60, { paragraflar: PAR });
  for (let tohum = 1; tohum <= 25; tohum++) {
    const sira = Soru.cekilis(sorular, { tohum }).sira;
    assert.equal(sira.length, 60); assert.equal(new Set(sira).size, 60);
    PAR.forEach(([a, b]) => {
      const idx = []; for (let n = a; n <= b; n++) idx.push(sira.indexOf('S1:' + n));
      assert.deepEqual(idx, [idx[0], idx[0] + 1, idx[0] + 2, idx[0] + 3, idx[0] + 4], 'tohum ' + tohum + ' grup ' + a + '-' + b + ' bitişik/sıralı değil: ' + idx);
    });
  }
});

test('Q2 cekilis: süzgeç grubu kısmen eler (yalnız onaylılar) → kalan üyeler yine bitişik; sayi sınırı grubu bölmez (ilk birim hep girer)', () => {
  const o = fx.sentetikSoruNesneleri(60, { paragraflar: PAR, durum: (n) => (n === 12 || n === 13 || n === 14) ? 'taslak' : 'onayli' });
  const sira = Soru.cekilis(o.sorular, { tohum: 9, taslaksiz: true }).sira, i = sira.indexOf('S1:11');
  assert.deepEqual(sira.slice(i, i + 2), ['S1:11', 'S1:15']); assert.ok(!sira.includes('S1:13'));
  const hepsiPar = fx.sentetikSoruNesneleri(30, { paragraflar: [[1, 5], [6, 10], [11, 15], [16, 20], [21, 25], [26, 30]] }).sorular;
  for (let tohum = 1; tohum <= 12; tohum++) {
    const s = Soru.cekilis(hepsiPar, { tohum, sayi: 3 }).sira;
    assert.equal(s.length, 5, 'ilk birim (5\'lik grup) sayi=3 olsa da bütün girer'); const no = s.map(x => +x.split(':')[1]);
    assert.deepEqual(no, [no[0], no[0] + 1, no[0] + 2, no[0] + 3, no[0] + 4]); assert.equal((no[0] - 1) % 5, 0, 'grup bölünmüş');
    assert.equal(Soru.cekilis(hepsiPar, { tohum, sayi: 12 }).sira.length, 10, '12 sınırı: 2 tam grup (3. grup sığmaz, parçalanmaz)');
  }
});

/* ---- depo/akış katmanı: ayrıştırılmış sınavdan test ve tekli ---- */
async function banka() {
  const ctx = await fx.sahteCtx(SoruDepo);
  const [id] = await fx.bankaKur(Akis, ctx, { soru: 80, paragraflar: PAR, onayli: true });
  return { ctx, id };
}
const noOf = (s) => { const id = String(fx.soruId(s)); return +id.slice(id.lastIndexOf(':') + 1); };

test('Q2 akış: sorulariCikar depoya paragrafları ve bağları yazar; paragraflar deposu 3 kayıt', async () => {
  const { ctx, id } = await banka();
  const ps = await ctx.depo.hepsi('paragraflar'); assert.equal(ps.length, 3);
  const sorular = (await ctx.depo.hepsi('sorular')).filter(s => s.sinav === id);
  assert.equal(sorular.length, 80); assert.equal(sorular.filter(s => s.paragraf).length, 15);
  sorular.filter(s => s.paragraf).forEach(s => assert.ok(ps.some(p => p.id === s.paragraf), 'soru ' + s.id + ' var olmayan paragrafa bağlı'));
});

test('Q2 testHazirla: paragraflı sorular her tohumda bitişik, numara sırasıyla; sayi sınırı grubu bölmez; kalıcı sıra aynı', async () => {
  const { ctx } = await banka();
  for (const sayi of [80, 20, 7]) for (let tohum = 1; tohum <= 6; tohum++) {
    const t = await Akis.testHazirla(ctx, { sayi, filtre: {}, tohum, kip: 'pdf' });
    assert.ok(!t.hata, 'testHazirla hata: ' + t.hata); const nolar = t.sorular.map(noOf);
    assert.equal(new Set(nolar).size, nolar.length, 'tekrar eden soru');
    PAR.forEach(([a, b]) => {
      const var_ = nolar.filter(n => n >= a && n <= b);
      if (!var_.length) return;
      assert.equal(var_.length, b - a + 1, 'sayi=' + sayi + ' tohum=' + tohum + ': grup ' + a + '-' + b + ' bölündü: ' + var_);
      const i = nolar.indexOf(a); assert.deepEqual(nolar.slice(i, i + 5), [a, a + 1, a + 2, a + 3, a + 4]);
    });
    const kayit = await ctx.depo.al('testler', t.id); assert.deepEqual(kayit.sorular, t.sorular);
  }
});

test('Q2 tekliSimdiki: paragraflı soruda paragraf döner, paragrafsızda null; kuyrukta paragraf grubu bitişik', async () => {
  const { ctx, id: sinavId } = await banka();
  await Akis.tekliKur(ctx, { tohum: 4 });
  const gorulen = [];
  for (let i = 0; i < 80; i++) {
    const k = await Akis.tekliSimdiki(ctx); assert.ok(k, i + '. soru yok');
    assert.equal(typeof k.soru, 'object'); assert.equal(typeof k.soru.id, 'string'); assert.ok(k.paragraf === null || (typeof k.paragraf === 'object' && typeof k.paragraf.id === 'string' && Array.isArray(k.paragraf.aralik)), 'paragraf nesne ya da null olmalı');
    const no = noOf(k.soru), pid = k.paragraf ? k.paragraf.id : null;
    const beklenen = PAR.find(([a, b]) => no >= a && no <= b);
    assert.equal(pid, beklenen ? sinavId + ':p' + beklenen[0] + '-' + beklenen[1] : null, 'soru ' + no + ' paragraf bağı');
    gorulen.push(no); await Akis.tekliCevapla(ctx, fx.soruId(k.soru), 'A', 3);
  }
  PAR.forEach(([a]) => { const i = gorulen.indexOf(a); assert.deepEqual(gorulen.slice(i, i + 5), [a, a + 1, a + 2, a + 3, a + 4], 'tekli kuyrukta grup bölündü'); });
  assert.equal(new Set(gorulen).size, 80);
});
