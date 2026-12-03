/* KAPI Q7: soru paketi (Soru bankası; SK6: cihazlar arası taşıma elle, JSON dosyası).
   Çalıştır: node --test test/gate-q7-paket.test.js
   Kural: paketDisa → paketIce gidiş-dönüşü kayıpsızdır (sınavlar, sorular, paragraflar, denemeler, testler birebir); aynı paketi iki kez içe aktarmak çift kayıt yapmaz;
          onaylı soru taslakla ezilmez (ikisi de onaylıysa/ikisi de taslaksa `guncel` büyük olan kalır); denemelerde cevaplar (soru, t) ile birleşir;
          bozuk paket (bozuk JSON, yanlış tur, surum 2, dizisi olmayan alan) { hata } döner, depo ve ana durumda HİÇBİR şey değişmez (yazım çağrısı bile yok) ve istisna fırlatmaz;
          sayfa görüntüsü varsayılan pakete girmez, `resim: true` ile (dataURL olarak) girer.
   İHLALDE: çift soru, onaylı soru kaybı, bozuk paket yarım uygulanır / uygulamayı kilitler, sayfa görüntüleri istemeden pakete (ve paylaşılan dosyaya) sızar.
   Sentetik veri: test/soru-fixture.js. Modül yoksa require hatası = FAIL.
   VARSAYIM: gidiş-dönüş karşılaştırması anahtar sırasından bağımsız (deepEqual) ve yalnız sinavlar/sorular/paragraflar/denemeler/testler depolarında yapılır (sayfalar ayrı sınanır, meta kapsam dışı).
   VARSAYIM: `rapor` içeriğinin tipi (sayı mı nesne mi) sözleşmede açık değil: yalnız nesne olduğu ve uyarilar dizisi sınanır. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Logic = require('../logic.js');
const Soru = require('../soru.js');
const SoruDepo = require('../soru-depo.js');
const Akis = require('../soru-akis.js');
const fx = require('./soru-fixture.js');

const BUGUN = '2026-12-10', DEPOLAR = ['sinavlar', 'sorular', 'paragraflar', 'denemeler', 'testler'];
const dokum = async (ctx) => JSON.parse(await fx.depoDokum(ctx.depoHam, DEPOLAR));
const sirali = (dizi) => dizi.slice().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
const soruNo = (id) => +String(id).slice(String(id).lastIndexOf(':') + 1);

/* A cihazı: onaylı sınav (paragraflı, anahtarlı), taslak sınav, 6 tekli cevap, 1 cevabı yüklenmiş test, sayfa görüntüleri (dataURL) */
async function kaynak() {
  const ctx = await fx.sahteCtx(SoruDepo, { bugun: BUGUN });
  const [s1] = await fx.bankaKur(Akis, ctx, { soru: 30, onayli: true, paragraflar: [[11, 15]], resim: true, imzaOnek: 'a' });
  const [s2] = await fx.bankaKur(Akis, ctx, { soru: 20, onayli: false, resim: true, imzaOnek: 'b' });
  await Akis.tekliKur(ctx, { tohum: 3 });
  for (let i = 0; i < 6; i++) { const k = await Akis.tekliSimdiki(ctx); await Akis.tekliCevapla(ctx, fx.soruId(k.soru), 'B', 3); }
  const t = await Akis.testHazirla(ctx, { sayi: 10, filtre: { sinav: s1 }, tohum: 9, kip: 'pdf' });
  await Akis.testCevapYukle(ctx, t.id, fx.cevapMetni(t.sorular.map(id => fx.cevapHarfi(soruNo(id))), 'tire'));
  return { ctx, s1, s2, t };
}
const bosCtx = () => fx.sahteCtx(SoruDepo, { bugun: BUGUN });

test('Q7 gidiş-dönüş kayıpsız: A cihazının paketi boş B cihazına aktarılınca sınav/soru/paragraf/deneme/test birebir aynı; bankaOzet aynı', async () => {
  const { ctx: A } = await kaynak(), paket = JSON.parse(JSON.stringify(await Akis.paketDisa(A, {}))), B = await bosCtx();
  assert.equal(paket.tur, 'ales-yds-soru-paketi'); assert.equal(paket.surum, 1); assert.ok(paket.tarih);
  const r = await Akis.paketIce(B, JSON.stringify(paket));
  assert.ok(!r.hata, 'hata: ' + r.hata); assert.ok(r.rapor && typeof r.rapor === 'object'); assert.ok(Array.isArray(r.uyarilar)); ['eklendi', 'atlandi', 'korunan', 'uyarilar'].forEach(k => assert.ok(k in r.rapor, 'rapor.' + k + ' yok'));
  assert.deepEqual(await dokum(B), await dokum(A)); assert.deepEqual(await Akis.bankaOzet(B), await Akis.bankaOzet(A));
  const ozet = await Akis.bankaOzet(B); assert.equal(ozet.sinav, 2); assert.equal(ozet.soru, 50); assert.equal(ozet.onayli, 30); assert.equal(ozet.taslak, 20); assert.equal(ozet.paragraf, 1); assert.equal(ozet.test, 1); assert.ok(ozet.deneme >= 2);
});

test('Q7 nesne olarak da içe aktarılır (metin ile aynı sonuç); içe aktarma ana durumu değiştirmez ve A cihazına kendi paketini geri aktarmak hiçbir şeyi değiştirmez', async () => {
  const { ctx: A } = await kaynak(), paket = await Akis.paketDisa(A, {}), once = await dokum(A), durum = JSON.stringify(A.durum());
  const B = await bosCtx(), bDurum = JSON.stringify(B.durum()); assert.ok(!(await Akis.paketIce(B, paket)).hata);
  assert.deepEqual(await dokum(B), once); assert.equal(JSON.stringify(B.durum()), bDurum, 'paket ana durumu değiştirmemeli');
  const r = await Akis.paketIce(A, JSON.stringify(paket)); assert.ok(!r.hata); assert.deepEqual(await dokum(A), once, 'kendi paketini içe aktarmak çift kayıt/değişiklik yaptı'); assert.equal(JSON.stringify(A.durum()), durum);
});

test('Q7 aynı paketi iki (üç) kez içe aktarmak çift soru yapmaz: depo içeriği ilk aktarımdakiyle birebir aynı, kayıt sayıları sabit', async () => {
  const { ctx: A } = await kaynak(), paket = JSON.stringify(await Akis.paketDisa(A, {})), B = await bosCtx();
  await Akis.paketIce(B, paket); const bir = await dokum(B), sayilar = {}; for (const d of DEPOLAR) sayilar[d] = await B.depoHam.say(d);
  const iki = await Akis.paketIce(B, paket), uc = await Akis.paketIce(B, paket);
  assert.ok(!iki.hata && !uc.hata); assert.deepEqual(await dokum(B), bir);
  for (const d of DEPOLAR) assert.equal(await B.depoHam.say(d), sayilar[d], d + ' sayısı değişti');
  const sorular = await B.depoHam.hepsi('sorular'); assert.equal(new Set(sorular.map(s => s.id)).size, sorular.length); assert.equal(sorular.length, 50);
});

test('Q7 onaylı soru taslakla ezilmez: B\'de onaylı soru, paketteki aynı soru daha YENİ taslak → onaylı, cevap ve metin B\'nin kalır', async () => {
  const { ctx: A, s1 } = await kaynak(), B = await bosCtx(); await Akis.paketIce(B, await Akis.paketDisa(A, {}));
  const hedef = (await B.depoHam.hepsi('sorular')).find(s => s.sinav === s1 && s.no === 4);
  await Akis.soruGuncelle(B, hedef.id, { cevap: 'C', metin: 'Sentetik B cihazında elle düzeltilmiş gövde metni' }); await Akis.onayla(B, hedef.id);
  const benim = await B.depoHam.al('sorular', hedef.id); assert.equal(benim.durum, 'onayli');
  const paket = JSON.parse(JSON.stringify(await Akis.paketDisa(A, {}))), p = paket.sorular.find(s => s.id === hedef.id);
  Object.assign(p, { durum: 'taslak', cevap: 'E', metin: 'Sentetik pakette taslak gövde', guncel: benim.guncel + 99999999 });
  assert.ok(!(await Akis.paketIce(B, paket)).hata);
  const sonra = await B.depoHam.al('sorular', hedef.id);
  assert.equal(sonra.durum, 'onayli', 'onaylı soru taslağa döndü'); assert.equal(sonra.cevap, 'C'); assert.equal(sonra.metin, benim.metin); assert.equal((await B.depoHam.hepsi('sorular')).length, 50);
});

test('Q7 Soru.paketBirlestir: onaylı/taslak/guncel kuralı, kimlik tekilliği, girdiyi değiştirmemek, yeni kayıt ekleme', () => {
  const S = (id, durum, cevap, g) => ({ id, sinav: 'S1', no: soruNo(id), metin: 'm-' + cevap, sik: {}, sikSayisi: 5, paragraf: null, sayfa: 1, guven: 1, uyarilar: [], durum, cevap, konu: '', guncel: g });
  const bos = { sinavlar: [], sorular: [], paragraflar: [], denemeler: [], testler: [], sayfalar: [] };
  const mevcut = Object.assign({}, bos, { sorular: [S('S1:1', 'onayli', 'C', 100), S('S1:2', 'onayli', 'C', 900), S('S1:3', 'taslak', 'C', 100), S('S1:4', 'taslak', 'C', 900), S('S1:5', 'taslak', 'C', 100)] });
  const paket = { tur: 'ales-yds-soru-paketi', surum: 1, tarih: 'x', sinavlar: [], paragraflar: [], denemeler: [], testler: [], sorular: [S('S1:1', 'taslak', 'A', 500), S('S1:2', 'onayli', 'A', 500), S('S1:3', 'taslak', 'A', 500), S('S1:4', 'taslak', 'A', 500), S('S1:5', 'onayli', 'A', 50), S('S1:6', 'taslak', 'A', 1)] };
  const s1 = JSON.stringify(mevcut), s2 = JSON.stringify(paket), { yeni, rapor } = Soru.paketBirlestir(mevcut, paket);
  assert.equal(JSON.stringify(mevcut), s1, 'mevcut değişti'); assert.equal(JSON.stringify(paket), s2, 'paket değişti');
  const k = (id) => yeni.sorular.find(s => s.id === id);
  assert.equal(yeni.sorular.length, 6); assert.equal(new Set(yeni.sorular.map(s => s.id)).size, 6);
  assert.deepEqual([k('S1:1').durum, k('S1:1').cevap], ['onayli', 'C'], 'onaylı taslakla ezildi');
  assert.equal(k('S1:2').cevap, 'C', 'ikisi onaylı: guncel büyük (mevcut 900) kalmalı');
  assert.equal(k('S1:3').cevap, 'A', 'ikisi taslak: paket daha yeni');
  assert.equal(k('S1:4').cevap, 'C', 'ikisi taslak: mevcut daha yeni');
  assert.equal(k('S1:6').cevap, 'A'); assert.ok(rapor && typeof rapor === 'object' && Array.isArray(rapor.uyarilar));
  const ikinci = Soru.paketBirlestir(yeni, paket); assert.deepEqual(ikinci.yeni.sorular.map(s => s.id).sort(), yeni.sorular.map(s => s.id).sort()); ['sinavlar', 'sorular', 'paragraflar', 'denemeler', 'testler'].forEach(a => assert.deepEqual(sirali(ikinci.yeni[a]), sirali(yeni[a]), 'ikinci birleştirme farklı sonuç verdi (idempotent değil): ' + a));
});

test('Q7 Soru.paketBirlestir: denemelerde cevaplar (soru, t) ile birleşir, deneme kimliği tek; sınav/paragraf/test kimlikleri çift olmaz', () => {
  const c = (soru, t, secim) => ({ soru, secim: secim || 'A', dogru: null, sn: 1, t });
  const bos = { sinavlar: [], sorular: [], paragraflar: [], denemeler: [], testler: [], sayfalar: [] };
  const mevcut = Object.assign({}, bos, { denemeler: [{ id: 'tekli-2026-12-10', kip: 'tekli', tarih: BUGUN, test: null, cevaplar: [c('a', 1), c('b', 2)], guncel: 10 }, { id: 'tekli-2026-12-09', kip: 'tekli', tarih: '2026-12-09', test: null, cevaplar: [c('z', 9)], guncel: 9 }], sinavlar: [{ id: 'X1', ad: 'a', guncel: 1 }], testler: [{ id: 'T-1111', ad: 't', guncel: 1 }], paragraflar: [{ id: 'X1:p1-2', sinav: 'X1', aralik: [1, 2], baslik: 'b', metin: 'm', sayfa: 1 }] });
  const paket = { tur: 'ales-yds-soru-paketi', surum: 1, tarih: 'x', sorular: [], sinavlar: [{ id: 'X1', ad: 'a', guncel: 1 }, { id: 'X2', ad: 'b', guncel: 1 }], paragraflar: [{ id: 'X1:p1-2', sinav: 'X1', aralik: [1, 2], baslik: 'b', metin: 'm', sayfa: 1 }], testler: [{ id: 'T-1111', ad: 't', guncel: 1 }, { id: 'T-2222', ad: 'u', guncel: 1 }], denemeler: [{ id: 'tekli-2026-12-10', kip: 'tekli', tarih: BUGUN, test: null, cevaplar: [c('b', 2), c('c', 3, 'B')], guncel: 20 }, { id: 'd-T-2222', kip: 'test', tarih: BUGUN, test: 'T-2222', cevaplar: [c('q', 5)], guncel: 5 }] };
  const { yeni } = Soru.paketBirlestir(mevcut, paket), gun = yeni.denemeler.filter(d => d.id === 'tekli-2026-12-10');
  assert.equal(gun.length, 1); assert.deepEqual(gun[0].cevaplar.map(x => x.soru + x.t).sort(), ['a1', 'b2', 'c3']);
  assert.deepEqual(yeni.denemeler.map(d => d.id).sort(), ['d-T-2222', 'tekli-2026-12-09', 'tekli-2026-12-10']);
  assert.deepEqual(yeni.sinavlar.map(x => x.id).sort(), ['X1', 'X2']); assert.deepEqual(yeni.testler.map(x => x.id).sort(), ['T-1111', 'T-2222']); assert.equal(yeni.paragraflar.length, 1);
});

test('Q7 Soru.paketUret + paketBirlestir gidiş-dönüş: kayıpsız; paketUret tur/surum/tarih taşır; sayfalar varsayılan pakette yok, resim:true ile dataURL olarak var', () => {
  const o = fx.sentetikSoruNesneleri(12, { paragraflar: [[3, 4]] });
  const veri = { sinavlar: [{ id: 'S1', ad: 'Sentetik', tur: 'yds', guncel: 5 }], sorular: o.sorular, paragraflar: o.paragraflar, denemeler: [{ id: 'd-T-1', kip: 'test', tarih: BUGUN, test: 'T-1', cevaplar: [{ soru: 'S1:1', secim: 'A', dogru: true, sn: 2, t: 7 }], guncel: 7 }], testler: [{ id: 'T-1', ad: 't', sorular: ['S1:1'], guncel: 7 }], sayfalar: [{ id: 'S1:1', sinav: 'S1', no: 1, yontem: 'metin', metin: 'm', guven: 1, resim: 'data:image/jpeg;base64,AAAAUNIQ' }] };
  const snap = JSON.stringify(veri), varsayilan = Soru.paketUret(veri, {}), resimli = Soru.paketUret(veri, { resim: true });
  assert.equal(JSON.stringify(veri), snap, 'paketUret girdiyi değiştirdi');
  assert.equal(varsayilan.tur, 'ales-yds-soru-paketi'); assert.equal(varsayilan.surum, 1); assert.ok(varsayilan.tarih);
  assert.ok(!varsayilan.sayfalar || varsayilan.sayfalar.length === 0); assert.ok(!JSON.stringify(varsayilan).includes('AAAAUNIQ'), 'sayfa görüntüsü varsayılan pakete girdi');
  assert.equal(resimli.sayfalar.length, 1); assert.ok(String(resimli.sayfalar[0].resim).startsWith('data:'));
  assert.equal(Soru.paketDogrula(JSON.parse(JSON.stringify(varsayilan))).ok, true); assert.equal(Soru.paketDogrula(resimli).ok, true);
  const bos = { sinavlar: [], sorular: [], paragraflar: [], denemeler: [], testler: [], sayfalar: [] }, { yeni } = Soru.paketBirlestir(bos, JSON.parse(JSON.stringify(varsayilan)));
  ['sinavlar', 'sorular', 'paragraflar', 'denemeler', 'testler'].forEach(a => assert.deepEqual(sirali(yeni[a]), sirali(veri[a]), a + ' kayıpsız değil'));
});

test('Q7 sayfa görüntüsü: varsayılan paketDisa sayfa görüntüsü içermez; resim:true ile her sayfa dataURL olarak girer ve aktarımdan sonra sayfalar deposunda durur', async () => {
  const { ctx: A } = await kaynak(), varsayilan = await Akis.paketDisa(A, {}), metin = JSON.stringify(varsayilan);
  assert.ok(!varsayilan.sayfalar || varsayilan.sayfalar.length === 0, 'sayfalar varsayılan pakette'); assert.ok(!metin.includes('AAAAUNIQ'), 'görüntü verisi sızdı');
  const resimli = await Akis.paketDisa(A, { resim: true }), n = (await A.depoHam.hepsi('sayfalar')).length;
  assert.ok(n >= 3); assert.equal(resimli.sayfalar.length, n); assert.ok(resimli.sayfalar.every(s => typeof s.resim === 'string' && s.resim.startsWith('data:')));
  const B = await bosCtx(); assert.ok(!(await Akis.paketIce(B, JSON.parse(JSON.stringify(resimli)))).hata);
  assert.equal((await B.depoHam.hepsi('sayfalar')).length, n); assert.equal((await Akis.paketIce(B, metin)).hata, undefined);
  const C = await bosCtx(); await Akis.paketIce(C, metin); assert.equal((await C.depoHam.hepsi('sayfalar')).length, 0, 'görüntüsüz paket sayfa üretmemeli');
});

/* ---- bozuk paket ---- */
function gecerli() { const o = fx.sentetikSoruNesneleri(4); return { tur: 'ales-yds-soru-paketi', surum: 1, tarih: '2026-12-10', sinavlar: [{ id: 'S1', ad: 'Sentetik', tur: 'yds', guncel: 1 }], sorular: o.sorular, paragraflar: [], denemeler: [], testler: [] }; }
const BOZUKLAR = (() => {
  const g = gecerli, ek = (o) => Object.assign(g(), o), L = [];
  L.push(['bozuk JSON', '{"tur": "ales-yds-soru-paketi", "surum": 1, ']); L.push(['boş metin', '']); L.push(['düz metin', 'bu bir paket değil']); L.push(['null', 'null']); L.push(['dizi', '[]']); L.push(['sayı', '5']);
  L.push(['null nesne', null]); L.push(['undefined', undefined]); L.push(['boş nesne', {}]);
  L.push(['yanlış tur', ek({ tur: 'baska-paket' })]); L.push(['tur yok', (() => { const x = g(); delete x.tur; return x; })()]);
  L.push(['surum 2', ek({ surum: 2 })]); L.push(['surum 0', ek({ surum: 0 })]); L.push(['surum yok', (() => { const x = g(); delete x.surum; return x; })()]);
  ['sinavlar', 'sorular', 'paragraflar', 'denemeler', 'testler'].forEach(a => { L.push([a + ' dizi değil (metin)', ek({ [a]: 'x' })]); L.push([a + ' dizi değil (nesne)', ek({ [a]: {} })]); L.push([a + ' null', ek({ [a]: null })]); });
  return L;
})();

test('Q7 Soru.paketDogrula: geçerli paket ok:true; her bozuk biçim ok:false ve metin hata döner, istisna yok', () => {
  assert.equal(Soru.paketDogrula(gecerli()).ok, true);
  BOZUKLAR.filter(([, v]) => typeof v !== 'string').forEach(([ad, v]) => { let r; assert.doesNotThrow(() => { r = Soru.paketDogrula(v); }, ad); assert.equal(r.ok, false, ad + ' geçerli sayıldı'); assert.ok(typeof r.hata === 'string' && r.hata.length > 0, ad + ': hata metni yok'); });
});

test('Q7 bozuk paket { hata } döner; depo içeriği, ana durum ve yazım çağrıları AYNI (hiçbir şey değişmez), istisna yok — bozuk JSON, yanlış tur, surum 2, dizisi olmayan alanlar', async () => {
  const { ctx } = await kaynak(), once = await fx.depoDokum(ctx.depoHam), durum = JSON.stringify(ctx.durum()), yazim = ctx.yazimlar.depo.length, dyazim = ctx.yazimlar.durum;
  for (const [ad, girdi] of BOZUKLAR) {
    let r; try { r = await Akis.paketIce(ctx, girdi); } catch (e) { assert.fail(ad + ': istisna fırlattı: ' + e.message); }
    assert.ok(r && typeof r.hata === 'string' && r.hata.length > 0, ad + ': hata alanı yok → ' + JSON.stringify(r));
    assert.equal(await fx.depoDokum(ctx.depoHam), once, ad + ': depo değişti'); assert.equal(ctx.yazimlar.depo.length, yazim, ad + ': depo yazımı yapıldı'); assert.equal(ctx.yazimlar.durum, dyazim, ad + ': durum yazımı yapıldı'); assert.equal(JSON.stringify(ctx.durum()), durum);
  }
  const sonra = await Akis.paketIce(ctx, JSON.stringify(gecerli())); assert.ok(!sonra.hata, 'bozuk denemelerden sonra geçerli paket çalışmalı (kilit yok)');
});

test('Q7 yarım bozuk paket (bir soru kaydı bozuk) uygulamayı kilitlemez: istisna yok; ya reddedilir ya da bozuk kayıt dışında uygulanır, depo tutarlı kalır', async () => {
  const ctx = await bosCtx(), p = gecerli(); p.sorular.push(null, 'x', 5, { no: 'y' });
  let r; try { r = await Akis.paketIce(ctx, JSON.stringify(p)); } catch (e) { assert.fail('istisna: ' + e.message); }
  assert.ok(r); const sorular = await ctx.depoHam.hepsi('sorular');
  assert.ok(sorular.every(s => s && typeof s.id === 'string'), 'depoya kimliksiz/bozuk kayıt girdi'); assert.ok(r.hata ? sorular.length === 0 : sorular.length >= 4);
});
