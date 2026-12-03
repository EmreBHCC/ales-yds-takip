/* KAPI Q10: kaçış yolu (Soru bankası; Pazarlık edilemez 3: soru taslak | onaylı, kullanıcı kilitlenmez).
   Çalıştır: node --test test/gate-q10-kacis.test.js
   Kural: taslak soru çözülebilir (Soru modu + test); eksik numara, şık ≠ 5, düşük OCR güveni, paket çakışması, cevap anahtarı sayı uyuşmazlığı hiçbir akışı KİLİTLEMEZ:
          uyarı döner ve işlem sürer ("yine de devam et": onayla / tumunuOnayla uyarılı soruyu da onaylar); sert hata yok; hiçbir akış istisna fırlatmaz (geçersiz kimlik/girdi
          { hata } ya da boş sonuç döner); kapı kendi kendinin de sınavı: yukarıdaki her kısıt için "devam eden akış" gözlenir (yalnız uyarı metni değil).
   İHLALDE: şık eksik/düşük güvenli ya da taslak soru çözülemez/teste giremez, anahtar sayı uyuşmazlığı anahtarı toptan reddeder, paket çakışması yarım uygulanır ya da istisna fırlatır,
            geçersiz girdi uygulamayı çökertir.
   Sentetik veri: test/soru-fixture.js. Modül yoksa require hatası = FAIL.
   VARSAYIM: anahtarUygula, cevapAyristir'e sayi (sınavın soru sayısı) verir ve 'sayi-uyusmuyor' uyarısını döndürür; uyarilar elemanları { tur, metin }.
   VARSAYIM: geçersiz kimlik/girdiyle çağrılan akışlar reddedilmez (promise çözülür); dönüş değeri { hata } ya da boş olabilir, içeriği sınanmaz. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Soru = require('../soru.js');
const SoruDepo = require('../soru-depo.js');
const Akis = require('../soru-akis.js');
const fx = require('./soru-fixture.js');

const BUGUN = '2026-12-10';
const noOf = (id) => +String(id).slice(String(id).lastIndexOf(':') + 1);
const simdi = async (ctx) => { const k = await Akis.tekliSimdiki(ctx); return k ? fx.soruId(k.soru) : null; };
const turler = (r) => (r.uyarilar || []).map(u => u.tur);
const ctxAl = () => fx.sahteCtx(SoruDepo, { bugun: BUGUN });
/* kendi sayfalarıyla sınav kurar (bankaKur'un kapsamadığı ayrıştırma seçenekleri için); onay vermez */
async function sinavKur(ctx, secenek, imza) {
  const f = fx.sentetikSayfalar(secenek), id = await Akis.sinavAc(ctx, { ad: 'Sentetik kaçış sınavı', tur: 'yds', imza: imza || 'sentetik-kacis:1:1', kaynak: 'pdf', sayfaSayisi: f.sayfalar.length, beklenen: secenek.soru || 80 });
  for (const s of f.sayfalar) await Akis.sayfaKaydet(ctx, id, { id: id + ':' + s.no, sinav: id, no: s.no, yontem: 'metin', metin: s.metin, guven: s.guven === undefined ? 1 : s.guven });
  const rapor = await Akis.sorulariCikar(ctx, id); return { id, rapor, f };
}

test('Q10 taslak soru çözülebilir: hepsi taslak bankada Soru modu soruyu verir, cevap yazılır (anahtarsız → dogru null, hata yok), kuyruk ilerler', async () => {
  const ctx = await ctxAl(); await fx.bankaKur(Akis, ctx, { soru: 12, onayli: false, anahtar: false });
  await Akis.tekliKur(ctx, { tohum: 3 }); const ilk = await simdi(ctx); assert.ok(ilk, 'taslak soru kuyruğa girmedi');
  const k = await Akis.tekliSimdiki(ctx); assert.ok(k.soru); const r = await Akis.tekliCevapla(ctx, ilk, 'B', 4);
  assert.ok(!r.hata); assert.equal(r.dogru, null, 'anahtarı olmayan soru doğru/yanlış sayılmaz'); assert.notEqual(await simdi(ctx), ilk); assert.equal(await Akis.tekliSayac(ctx), 1);
  assert.equal((await ctx.depoHam.al('sorular', ilk)).durum, 'taslak', 'çözmek soruyu onaylamaz');
});

test('Q10 taslak soru testte de çözülür: varsayılan süzgeçte taslaklar gelir, testCevapYukle çalışır (anahtarsız soru anahtarsiz sayılır, kilit yok); taslaksiz süzgeci hepsi taslaksa { hata } döner ama istisna değil ve süzgeçsiz akış sürer', async () => {
  const ctx = await ctxAl(); await fx.bankaKur(Akis, ctx, { soru: 10, onayli: false, anahtar: false });
  const t = await Akis.testHazirla(ctx, { sayi: 10, filtre: {}, tohum: 1, kip: 'pdf' }); assert.ok(!t.hata); assert.equal(t.sorular.length, 10);
  const r = await Akis.testCevapYukle(ctx, t.id, fx.cevapMetni(['A', 'B', 'C', 'D', 'E', 'A', 'B', 'C', 'D', 'E'], 'tire'));
  assert.ok(!r.hata); assert.equal(r.sonuc.anahtarsiz, 10); assert.equal(r.sonuc.dogru, 0); assert.equal(r.sonuc.yanlis, 0, 'anahtarsız cevap yanlış sayılıp kullanıcıyı cezalandırmamalı');
  let h; try { h = await Akis.testHazirla(ctx, { sayi: 10, filtre: { taslaksiz: true }, tohum: 1, kip: 'pdf' }); } catch (e) { assert.fail('istisna: ' + e.message); }
  assert.ok(h.hata, 'onaylı soru yokken taslaksiz süzgeç boş havuz demektir'); assert.ok(!(await Akis.testHazirla(ctx, { sayi: 5, filtre: {}, tohum: 2, kip: 'kart' })).hata, 'hatadan sonra akış sürmeli');
});

test('Q10 eksik numara kilitlemez: rapor eksik numarayı söyler, sorulariCikar hata dönmez, kalan sorular çözülebilir ve onaylanabilir', async () => {
  const ctx = await ctxAl(), { id, rapor } = await sinavKur(ctx, { soru: 30, eksik: [7, 8, 20] });
  assert.ok(!rapor.hata); assert.deepEqual(rapor.eksik, [7, 8, 20]); assert.equal(rapor.bulunan, 27);
  assert.equal((await Akis.bankaOzet(ctx)).soru, 27); assert.equal(await Akis.tumunuOnayla(ctx, id), 27, 'eksik numaralı sınav da onaylanabilir (kaçış yolu)');
  await Akis.tekliKur(ctx, { tohum: 1 }); const r = await Akis.tekliCevapla(ctx, await simdi(ctx), 'A', 1); assert.ok(!r.hata);
  assert.ok(!(await Akis.testHazirla(ctx, { sayi: 27, filtre: {}, tohum: 2, kip: 'pdf' })).hata);
});

test('Q10 şık sayısı ≠ 5 kilitlemez: uyarılı soru bankada kalır, çözülür, tek tek ve toplu onaylanır (uyarıya rağmen), onaylanınca şüpheli listesinden çıkar', async () => {
  const ctx = await ctxAl(), { id, rapor } = await sinavKur(ctx, { soru: 20, sikEksik: [5], sikEksikHarf: 'C', sayfaBasinaSoru: 10 });
  assert.ok(!rapor.hata); assert.deepEqual(rapor.sikEksik, [5]);
  const sorular = (await ctx.depoHam.hepsi('sorular')).filter(s => s.sinav === id), s5 = sorular.find(s => s.no === 5); assert.ok(s5); assert.notEqual(s5.sikSayisi, 5); assert.ok(s5.uyarilar.includes('sik-sayisi'));
  assert.ok(Soru.supheliMi(s5)); assert.deepEqual(Soru.supheliler(sorular).map(s => s.no), [5]);
  await Akis.soruGuncelle(ctx, s5.id, { sik: { A: 'a', B: 'b', C: 'c', D: 'd', E: 'e' } });
  const duz = await ctx.depoHam.al('sorular', s5.id); assert.equal(duz.durum, 'taslak', 'soruGuncelle durumu değiştirmez'); assert.ok(!(await Akis.onayla(ctx, s5.id)).hata);
  const onayli = await ctx.depoHam.al('sorular', s5.id); assert.equal(onayli.durum, 'onayli'); assert.ok(!Soru.supheliMi(onayli), 'onaylı soru şüpheli değil (uyarı kalsa da)');
  assert.equal(await Akis.tumunuOnayla(ctx, id), 19, 'o çağrıda yeni onaylanan: kalan 19 soru (uyarılı olanlar dahil)'); assert.equal(await Akis.tumunuOnayla(ctx, id), 0, 'hepsi zaten onaylı → 0'); assert.ok((await ctx.depoHam.hepsi('sorular')).filter(s => s.sinav === id).every(s => s.durum === 'onayli'), 'tumunuOnayla uyarılı soruyu atladı');
  await Akis.tekliKur(ctx, { tohum: 4 }); for (let i = 0; i < 3; i++) assert.ok(!(await Akis.tekliCevapla(ctx, await simdi(ctx), 'A', 2)).hata);
});

test('Q10 şık eksik soru Soru modunda çözülür: 4 şıklı soruya cevap verilir (hata yok), soru kuyruktan düşer, sayaç artar', async () => {
  const ctx = await ctxAl(), { id } = await sinavKur(ctx, { soru: 6, sikEksik: [1, 2, 3, 4, 5, 6] });
  await Akis.tekliKur(ctx, { tohum: 1 }); const gorulen = [];
  for (let i = 0; i < 6; i++) { const s = await simdi(ctx); assert.ok(s, i + '. soru yok'); gorulen.push(s); assert.ok(!(await Akis.tekliCevapla(ctx, s, 'A', 1)).hata); }
  assert.equal(new Set(gorulen).size, 6); assert.equal(await Akis.tekliSayac(ctx), 6); assert.equal(await simdi(ctx), null); assert.ok(id);
});

test('Q10 düşük OCR güveni kilitlemez: rapor düşük güvenli soruları sayar, soru bankada ve çözülebilir, hepsi onaylanabilir', async () => {
  const ctx = await ctxAl(), { id, rapor } = await sinavKur(ctx, { soru: 20, sayfaBasinaSoru: 5, guven: 0.3 });
  assert.ok(!rapor.hata); assert.equal(rapor.dusukGuven.length, 20); assert.ok(/düşük güven/.test(rapor.ozet));
  const sorular = (await ctx.depoHam.hepsi('sorular')).filter(s => s.sinav === id); assert.equal(sorular.length, 20); sorular.forEach(s => assert.ok(s.uyarilar.includes('guven-dusuk') && Soru.supheliMi(s)));
  await Akis.tekliKur(ctx, { tohum: 2 }); assert.ok(!(await Akis.tekliCevapla(ctx, await simdi(ctx), 'C', 1)).hata);
  assert.equal(await Akis.tumunuOnayla(ctx, id), 20); assert.deepEqual(Soru.supheliler((await ctx.depoHam.hepsi('sorular')).filter(s => s.sinav === id)), []);
});

test('Q10 tüm uyarılar birden (eksik + çift + şık eksik + düşük güven + kısa gövde): ayrıştırıcı ve akış normal döner, hiçbir soru düşmez, ozet hepsini söyler', async () => {
  const ctx = await ctxAl(), f = fx.sentetikSayfalar({ soru: 40, eksik: [9], cift: [20], sikEksik: [30], sayfaBasinaSoru: 10, guven: { 2: 0.2 } });
  const r = Soru.ayristir(f.sayfalar.map(p => ({ no: p.no, metin: p.metin, guven: p.guven })), { sinav: 'S1', beklenen: 40 });
  assert.equal(r.sorular.length, 40); assert.deepEqual(r.rapor.eksik, [9]); assert.deepEqual(r.rapor.cift, [20]); assert.deepEqual(r.rapor.sikEksik, [30]); assert.ok(r.rapor.dusukGuven.length > 0);
  assert.ok(/eksik: 9/.test(r.rapor.ozet) && /çift numara: 20/.test(r.rapor.ozet) && /şık sayısı 5 olmayan: 30/.test(r.rapor.ozet) && /düşük güven/.test(r.rapor.ozet), r.rapor.ozet);
  const { id, rapor } = await sinavKur(ctx, { soru: 40, eksik: [9], cift: [20], sikEksik: [30], guven: { 2: 0.2 } }); assert.ok(!rapor.hata);
  assert.equal(await Akis.tumunuOnayla(ctx, id), 40, 'çift numaralı kopya dahil hepsi onaylanabilir');
  assert.equal(Soru.supheliler([{ no: 2, uyarilar: ['x'], durum: 'taslak' }, { no: 1, uyarilar: ['x'], durum: 'taslak' }, { no: 3, uyarilar: ['x'], durum: 'onayli' }, { no: 4, uyarilar: [], durum: 'taslak' }]).map(s => s.no).join(), '1,2', 'supheliler numaraya göre sıralı, onaylı ve uyarısız hariç');
});

test('Q10 anahtar sayı uyuşmazlığı kilitlemez: 80 soruya 3 harf → uyarı + 3 cevap uygulanır, kalanı cevap: null; fazla harf ve bozuk parça da toptan reddetmez', async () => {
  const ctx = await ctxAl(), [id] = await fx.bankaKur(Akis, ctx, { soru: 80, onayli: true, anahtar: false });
  const kisa = await Akis.anahtarUygula(ctx, id, 'ACE'); assert.ok(!kisa.hata); assert.equal(kisa.uygulanan, 3); assert.ok(turler(kisa).includes('sayi-uyusmuyor'), 'uyarı beklenir: ' + JSON.stringify(kisa.uyarilar));
  const sorular = (await ctx.depoHam.hepsi('sorular')).filter(s => s.sinav === id), cevap = (no) => sorular.find(s => s.no === no).cevap;
  assert.deepEqual([cevap(1), cevap(2), cevap(3), cevap(4), cevap(80)], ['A', 'C', 'E', null, null]);
  const fazla = await Akis.anahtarUygula(ctx, id, fx.cevapMetni(fx.sentetikCevapAnahtari(100), 'tire')); assert.ok(!fazla.hata); assert.ok(turler(fazla).includes('sayi-uyusmuyor')); assert.ok(fazla.uygulanan >= 80);
  const sonra = (await ctx.depoHam.hepsi('sorular')).filter(s => s.sinav === id); sonra.forEach(s => assert.equal(s.cevap, fx.cevapHarfi(s.no), 'soru ' + s.no));
  const bozuk = await Akis.anahtarUygula(ctx, id, '1-B 2-Z 3-D'); assert.ok(!bozuk.hata); assert.ok(turler(bozuk).includes('bozuk')); assert.equal((await ctx.depoHam.al('sorular', id + ':1')).cevap, 'B', 'geçerli parçalar uygulanmalı');
});

test('Q10 test cevabı sayı uyuşmazlığı (az, fazla, bozuk) kilitlemez: uyarı döner, sonuç hesaplanır, kayıt yazılır', async () => {
  const ctx = await ctxAl(); await fx.bankaKur(Akis, ctx, { soru: 20, onayli: true }); const t = await Akis.testHazirla(ctx, { sayi: 20, filtre: {}, tohum: 7, kip: 'pdf' });
  const az = await Akis.testCevapYukle(ctx, t.id, '1-A 2-B 3-C 4-D 5-E'); assert.ok(!az.hata); assert.ok(turler(az).includes('sayi-uyusmuyor')); assert.equal(az.sonuc.bos, 15);
  const fazla = await Akis.testCevapYukle(ctx, t.id, fx.cevapMetni(fx.sentetikCevapAnahtari(30), 'tire')); assert.ok(!fazla.hata); assert.ok(turler(fazla).includes('sayi-uyusmuyor'));
  const bozuk = await Akis.testCevapYukle(ctx, t.id, '1-A saçma 3-C'); assert.ok(!bozuk.hata); assert.ok(turler(bozuk).includes('bozuk'));
  assert.equal(ctx.durum().soruKayit.filter(k => k.id === 'sb-' + t.id).length, 1);
});

test('Q10 paket çakışması kilitlemez: aynı kimlikli farklı içerikli paket uyarıyla uygulanır (hata yok, istisna yok), çift kayıt olmaz, sonrasında akış sürer', async () => {
  const A = await ctxAl(), B = await ctxAl(); await fx.bankaKur(Akis, A, { soru: 15, onayli: true, imzaOnek: 'ortak' }); await Akis.paketIce(B, await Akis.paketDisa(A, {}));
  const paket = JSON.parse(JSON.stringify(await Akis.paketDisa(A, {})));
  paket.sorular.forEach(s => { s.metin = 'Sentetik çakışan metin ' + s.no; s.cevap = 'E'; s.guncel += 5000; }); paket.sinavlar.forEach(s => { s.ad = 'Çakışan ad'; s.guncel += 5000; });
  const once = (await B.depoHam.hepsi('sorular')).length; let r; try { r = await Akis.paketIce(B, paket); } catch (e) { assert.fail('istisna: ' + e.message); }
  assert.ok(!r.hata, 'çakışma sert hata olmamalı: ' + r.hata); assert.ok(Array.isArray(r.uyarilar) && r.rapor);
  assert.equal((await B.depoHam.hepsi('sorular')).length, once, 'çakışmada çift kayıt'); assert.equal((await B.depoHam.hepsi('sinavlar')).length, 1);
  await Akis.tekliKur(B, { tohum: 1 }); assert.ok(!(await Akis.tekliCevapla(B, await simdi(B), 'A', 1)).hata);
});

test('Q10 sert hata yok: geçersiz kimlik/girdiyle çağrılan HİÇBİR akış istisna fırlatmaz (boş ve dolu bankada); sonra normal akış sürer (kilit yok)', async () => {
  const bos = await ctxAl(), dolu = await ctxAl(); const [id] = await fx.bankaKur(Akis, dolu, { soru: 10, onayli: false });
  const cagrilar = (c, gecerli) => [
    ['sinavBul', () => Akis.sinavBul(c, null)], ['sinavBul2', () => Akis.sinavBul(c, 'yok:0:0')], ['sinavAc boş', () => Akis.sinavAc(c, {})], ['sinavAc null', () => Akis.sinavAc(c, null)],
    ['sayfaKaydet yok', () => Akis.sayfaKaydet(c, 'yok', { no: 1, metin: 'x' })], ['sayfaKaydet null', () => Akis.sayfaKaydet(c, gecerli, null)], ['bitenSayfalar', () => Akis.bitenSayfalar(c, 'yok')],
    ['sorulariCikar', () => Akis.sorulariCikar(c, 'yok')], ['soruGuncelle yok', () => Akis.soruGuncelle(c, 'yok:1', { metin: 'x' })], ['soruGuncelle null', () => Akis.soruGuncelle(c, gecerli + ':1', null)],
    ['soruGuncelle sik', () => Akis.soruGuncelle(c, gecerli + ':1', { sik: 'x', cevap: 'Z', konu: 5 })], ['onayla', () => Akis.onayla(c, 'yok:1')], ['tumunuOnayla', () => Akis.tumunuOnayla(c, 'yok')],
    ['anahtarUygula', () => Akis.anahtarUygula(c, 'yok', '1-A')], ['anahtarUygula null', () => Akis.anahtarUygula(c, gecerli, null)], ['aralikAta yok', () => Akis.aralikAta(c, 'yok', '1-5', 'x')],
    ['aralikAta bozuk', () => Akis.aralikAta(c, gecerli, 'zz', 'x')], ['aralikAta ters', () => Akis.aralikAta(c, gecerli, '9-2', 'x')], ['sinavSil', () => Akis.sinavSil(c, 'yok')],
    ['tekliSimdiki kurulmadan', () => Akis.tekliSimdiki(c)], ['tekliAyrildim kurulmadan', () => Akis.tekliAyrildim(c)], ['tekliSonra kurulmadan', () => Akis.tekliSonra(c)], ['tekliSayac', () => Akis.tekliSayac(c)],
    ['tekliCevapla yok', () => Akis.tekliCevapla(c, 'yok:1', 'A', 1)], ['tekliCevapla null', () => Akis.tekliCevapla(c, null, null, null)], ['tekliKur null', () => Akis.tekliKur(c, null)],
    ['testHazirla boş', () => Akis.testHazirla(c, {})], ['testHazirla null', () => Akis.testHazirla(c, null)], ['testHazirla kip', () => Akis.testHazirla(c, { sayi: -5, filtre: { konu: 7 }, kip: 'zzz' })],
    ['testCevapYukle yok', () => Akis.testCevapYukle(c, 'T-0000', '1-A')], ['testCevapYukle null', () => Akis.testCevapYukle(c, null, null)], ['hataEkle yok', () => Akis.hataEkle(c, 'T-0000')],
    ['testler', () => Akis.testler(c)], ['bankaOzet', () => Akis.bankaOzet(c)], ['paketDisa', () => Akis.paketDisa(c)], ['paketIce boş', () => Akis.paketIce(c, '')], ['paketIce nesne', () => Akis.paketIce(c, { tur: 1 })]
  ];
  for (const [c, gecerli] of [[bos, 'yok'], [dolu, id]]) for (const [ad, f] of cagrilar(c, gecerli)) { try { await f(); } catch (e) { assert.fail(ad + ': istisna fırlattı → ' + e.message); } }
  const sonra = await Akis.bankaOzet(dolu); assert.equal(sonra.soru, 10, 'geçersiz çağrılar mevcut soruları bozmamalı');
  await Akis.tekliKur(dolu, { tohum: 1 }); assert.ok(!(await Akis.tekliCevapla(dolu, await simdi(dolu), 'A', 1)).hata, 'geçersiz çağrılardan sonra akış sürmeli');
  assert.ok(!(await Akis.testHazirla(dolu, { sayi: 5, filtre: {}, tohum: 1, kip: 'pdf' })).hata);
});

test('Q10 ayrıştırıcı ve saf yardımcılar sert hata vermez: anlamsız metin, dev sayılar, yalnız şık satırları, kafa karıştırıcı başlıklar → istisna yok, düzgün biçimli rapor', () => {
  const girdiler = ['', '\n\n\n', 'A) a\nB) b\nC) c\nD) d\nE) e', '999. sentetik\nA) a', '0. sentetik\nA) a', '1. s\n'.repeat(500), 'Questions 5-3 are based on the following passage\n3. sentetik soru metni uzun\nA) a\nB) b',
    'Questions 99999-100000 are based on the following passage', '1) ' + 'x'.repeat(100000), '\u0000￿‮ 7. sentetik\nA) \u0000', '12. sentetik soru metni uzun\nA)\nB)\nC)\nD)\nE)'];
  girdiler.forEach((m, i) => { let r; assert.doesNotThrow(() => { r = Soru.ayristir([{ no: 1, metin: m }, { no: 2, metin: m }], { sinav: 'S1', beklenen: 10 }); }, i + '. girdi');
    assert.ok(Array.isArray(r.sorular) && Array.isArray(r.paragraflar) && Array.isArray(r.ham) && r.rapor && typeof r.rapor.ozet === 'string', i + '. girdi: biçim'); });
  assert.doesNotThrow(() => Soru.supheliler([])); assert.doesNotThrow(() => Soru.cevapAyristir(undefined)); assert.doesNotThrow(() => Soru.cekilis([], {}));
});
