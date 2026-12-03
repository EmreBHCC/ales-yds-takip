/* KAPI Q9: ana durum korunur (Soru bankası; Pazarlık edilemez 4: banka ana senkron belgesine girmez, ana durum `v` 1; SK2, SK3; Kelime havuzu H8 sınırı 800.000 bayt hâlâ geçer).
   Çalıştır: node --test test/gate-q9-ana-durum.test.js
   Kural: 30 × 80 = 2.400 sorulu bankayı soru-akis ile kurmak JSON.stringify(durum)'u DEĞİŞTİRMEZ (banka IndexedDB'dedir); 200 tekli cevap aynı gün aynı konuda en çok 1 yeni
          `soruKayit` kaydı ekler ('sb-'+tarih+'-'+alan+'-'+konuAnahtar+'-'+cihaz; her cevap soru'yu 1, sn'yi süre kadar artırır); test sonucu test başına tek 'sb-<testId>' kaydıdır;
          Logic.durumBoyutu(Kelime havuzu hedef durumu + bu kayıtlar) ≤ 800.000; durum v 1 kalır; eski durum, yedek ve 'sb-' kayıtlı durum Logic.durumDogrula'dan geçer.
   İHLALDE: banka/soru metni ana durumun içine girer (senkron belgesi 1 MiB sınırına yaklaşır), soru başına kayıt (200 cevap ≈ 30 KB) 800.000'i aşırır, durumDogrula yeni kayıtları reddeder / v değişir.
   Sentetik veri: test/soru-fixture.js + test/havuz-fixture.js (Kelime havuzu hedef durumu H8 ile aynı bileşimde: 6.850 havuz + 800 kart + 1.500 Boşluk + 500 çalışma = ~796 KB).
   Modül yoksa require hatası = FAIL.
   VARSAYIM: tekli cevaplarda alan = sınav türünden ('yds' → 'yds'); sentetik sınav 'yds', konu '' (→ 'x'), cihaz 'ab12', bugün 2026-12-10. konuAnahtar yalnız ASCII konularla sınanır.
   VARSAYIM: tekli cevap yalnız soruKayit'ı (ve durum.guncel'i) değiştirir; diğer anahtarlar aynı JSON kalır. Büyük bankada kurulum 25 sn altında biter (performans da sözleşmenin parçası). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Logic = require('../logic.js');
const Soru = require('../soru.js');
const SoruDepo = require('../soru-depo.js');
const Akis = require('../soru-akis.js');
const fx = require('./soru-fixture.js');
const hf = fx.hf;

const BUGUN = '2026-12-10', UST = 800000;
const ORNEK = 'This is a user typed example sentence of moderate length 0000.';
function hedefDurum() {
  const kartlar = []; for (let i = 0; i < 800; i++) { const e = hf.en(10000 + i); kartlar.push({ id: 'h-' + hf.anahtar(e), en: e, tr: hf.tr(i), ornek: i % 2 ? ORNEK : '', kutu: 1 + (i % 5), giris: '2026-12-01', son: '2026-12-09', sonraki: '2026-12-20', guncel: 1760000000000 + i }); }
  const d = hf.durumBos({ havuz: hf.havuzGruplari(6850, 29, 1760000000000, 0), kelime: kartlar }), bos = [];
  for (let i = 0; i < 1500; i++) { const k = kartlar[i % kartlar.length]; bos.push({ id: 'b-' + (1700000000000 + i) + '-k-' + k.id, tarih: '2026-11-' + String(1 + (i % 28)).padStart(2, '0'), t: 1700000000000 + i, tur: 'kart', ref: k.id, sonuc: 'bildi', guncel: 1700000000000 + i }); }
  d.bosluk = bos; d.calisma = hf.calismaKayitlari(500); return d;
}
const toplam = (d) => d.soruKayit.reduce((a, k) => a + (k.soru || 0), 0);
const sbKayit = (d) => d.soruKayit.filter(k => String(k.id).startsWith('sb-'));
const bayt = (d) => Logic.durumBoyutu(d);
const diger = (d) => { const k = JSON.parse(JSON.stringify(d)); delete k.soruKayit; delete k.guncel; return JSON.stringify(k); };
const simdi = async (ctx) => fx.soruId((await Akis.tekliSimdiki(ctx)).soru);

/* tek sefer kurulan büyük banka (testler sırayla koşar; ilk kullanan kurar) */
let buyuk = null;
const buyukBanka = () => buyuk || (buyuk = (async () => {
  const ctx = await fx.sahteCtx(SoruDepo, { bugun: BUGUN, durum: hedefDurum() }), once = JSON.stringify(ctx.durum());
  const t0 = Date.now(), ids = await fx.bankaKur(Akis, ctx, { sinavSayisi: 30, soru: 80, onayli: false });
  return { ctx, once, ids, ms: Date.now() - t0 };
})());

test('Q9 Kelime havuzu hedef durumu (v 1) tek başına ≤ 800.000 bayt ve durumDogrula\'dan geçer — sınırın üzerine kurduğumuz zemin', () => {
  const d = hedefDurum(); assert.equal(d.v, 1); assert.ok(bayt(d) <= UST, 'zemin zaten ' + bayt(d)); assert.ok(bayt(d) > UST - 20000, 'zemin sınıra yakın olmalı ki şişme ölçülsün: ' + bayt(d));
  assert.ok(Logic.durumDogrula(d)); assert.equal(Logic.durumDogrula(d).v, 1); assert.equal(Logic.SORU_SABIT.ANA_DURUM_UST_BAYT, UST);
});

test('Q9 30 × 80 = 2.400 sorulu bankayı soru-akis ile kurmak JSON.stringify(durum)\'u DEĞİŞTİRMEZ; banka depoda, ana durumda soru/sınav izi yok', { timeout: 25000 }, async () => {
  const { ctx, once, ids } = await buyukBanka();
  assert.equal(ids.length, 30); assert.equal(JSON.stringify(ctx.durum()), once, 'banka kurulumu ana durumu değiştirdi');
  const ozet = await Akis.bankaOzet(ctx); assert.equal(ozet.sinav, 30); assert.equal(ozet.soru, 2400); assert.equal(ozet.taslak, 2400); assert.equal(ctx.depoHam.bellek, true);
  assert.equal((await ctx.depoHam.hepsi('sorular')).length, 2400); assert.equal(ctx.durum().v, 1); assert.ok(!once.includes('Sentetik soru'), 'soru metni ana durumda');
  assert.ok(bayt(ctx.durum()) <= UST);
});

test('Q9 200 tekli cevap aynı gün aynı konuda EN ÇOK 1 yeni soruKayit kaydı ekler (gün+alan+konu+cihaz toplamı); soru 200, sn 1000; kimlik ve alanlar sözleşmedeki gibi', { timeout: 25000 }, async () => {
  const { ctx } = await buyukBanka(), once = JSON.stringify(ctx.durum()), kayit0 = ctx.durum().soruKayit.length, t0 = toplam(ctx.durum());
  await Akis.tekliKur(ctx, { tohum: 11 });
  for (let i = 0; i < 200; i++) { const r = await Akis.tekliCevapla(ctx, await simdi(ctx), 'ABCDE'[i % 5], 5); assert.ok(r && !r.hata, i + '. cevap hata: ' + (r && r.hata)); }
  const d = ctx.durum(); assert.ok(d.soruKayit.length - kayit0 <= 1, 'yeni kayıt sayısı ' + (d.soruKayit.length - kayit0));
  assert.equal(toplam(d) - t0, 200); assert.equal(sbKayit(d).length, 1);
  const k = sbKayit(d)[0]; assert.equal(k.id, 'sb-' + BUGUN + '-yds-x-ab12'); assert.equal(k.tarih, BUGUN); assert.equal(k.sinav, 'yds'); assert.equal(k.konu, ''); assert.equal(k.kaynak, 'sb'); assert.equal(k.soru, 200); assert.equal(k.sn, 1000); assert.equal(typeof k.guncel, 'number');
  assert.equal(diger(d), diger(JSON.parse(once)), 'soruKayit dışında ana durum değişti'); assert.equal(d.v, 1);
  assert.ok(bayt(d) - bayt(JSON.parse(once)) < 400, 'büyüme tek kayıt kadar olmalı: ' + (bayt(d) - bayt(JSON.parse(once)))); assert.ok(!JSON.stringify(d).includes('Sentetik'), 'soru/sınav metni ana duruma sızdı');
  assert.equal(await Akis.tekliSayac(ctx), 200);
});

test('Q9 Logic.durumBoyutu ≤ 800.000: Kelime havuzu hedef durumu + tekli kayıtlar + test sonuç kaydı; durum v 1 ve durumDogrula\'dan kayıpsız geçer (soruKayit korunur)', { timeout: 25000 }, async () => {
  const { ctx } = await buyukBanka(), onceSb = sbKayit(ctx.durum()).length, t = await Akis.testHazirla(ctx, { sayi: 80, filtre: {}, tohum: 4, kip: 'pdf' });
  assert.ok(!t.hata); await Akis.testCevapYukle(ctx, t.id, fx.cevapMetni(t.sorular.map(id => fx.cevapHarfi(+id.slice(id.lastIndexOf(':') + 1))), 'tire')); await Akis.testCevapYukle(ctx, t.id, '1-A');
  const d = ctx.durum(); assert.equal(sbKayit(d).filter(k => k.id === 'sb-' + t.id).length, 1); assert.equal(sbKayit(d).length, onceSb + 1, 'yalnız bir test kaydı eklenmeli (iki yükleme, tek kayıt)');
  assert.ok(bayt(d) <= UST, 'durumBoyutu ' + bayt(d) + ' > ' + UST); assert.equal(d.v, 1);
  const gecen = Logic.durumDogrula(JSON.parse(JSON.stringify(d))); assert.ok(gecen, 'durumDogrula soruKayit\'lı durumu reddetti'); assert.deepEqual(gecen.soruKayit, d.soruKayit); assert.equal(gecen.v, 1);
});

test('Q9 konu başına tek kayıt: iki konuda 80 cevap → tam 2 yeni kayıt (…-yds-tenses-ab12, …-yds-vocabulary-ab12); uzun konu adı 24 karaktere kısalır; ikinci cihaz ayrı kayıt, toplamlar birleşir', async () => {
  const ctx = await fx.sahteCtx(SoruDepo, { bugun: BUGUN, durum: hedefDurum() }), [id] = await fx.bankaKur(Akis, ctx, { soru: 80, onayli: true });
  assert.equal(await Akis.aralikAta(ctx, id, '1-40', 'Tenses'), 40); assert.equal(await Akis.aralikAta(ctx, id, '41-80', 'Reading Comprehension Passages'), 40);
  const kayit0 = ctx.durum().soruKayit.length; await Akis.tekliKur(ctx, { tohum: 2 });
  for (let i = 0; i < 80; i++) await Akis.tekliCevapla(ctx, await simdi(ctx), 'A', 3);
  const d = ctx.durum(), idler = sbKayit(d).map(k => k.id).sort();
  assert.equal(d.soruKayit.length - kayit0, 2); assert.deepEqual(idler, ['sb-' + BUGUN + '-yds-reading-comprehension-pa-ab12', 'sb-' + BUGUN + '-yds-tenses-ab12']);
  sbKayit(d).forEach(k => { assert.equal(k.soru, 40); assert.equal(k.sn, 120); }); assert.equal(sbKayit(d).find(k => k.id.includes('tenses')).konu, 'Tenses');
  assert.ok(bayt(d) <= UST);
  const ikinci = await fx.sahteCtx(SoruDepo, { ad: ctx.ad, bugun: BUGUN, durum: d, cihaz: 'cd34' });
  await fx.bankaKur(Akis, ikinci, { soru: 20, onayli: true, imzaOnek: 'cihaz2' }); await Akis.tekliKur(ikinci, { yeniden: true, tohum: 5 }); for (let i = 0; i < 3; i++) await Akis.tekliCevapla(ikinci, await simdi(ikinci), 'B', 2);
  const d2 = ikinci.durum(), cd = sbKayit(d2).filter(k => k.id.endsWith('-cd34'));
  assert.equal(sbKayit(d2).length, cd.length + 2, 'ab12 kayıtları korunmalı (ezilmemeli)'); assert.equal(cd.reduce((a, k) => a + k.soru, 0), 3); assert.equal(sbKayit(d2).reduce((a, k) => a + k.soru, 0), 83);
});

test('Q9 Soru.kayitUret (saf): 200 gün çağrısı tek kayıt; alan/konu/cihaz/tarih ayrı kayıt; test kaydı üzerine yazılır; girdi değişmez; v 1; Kelime havuzu hedef durumu 800.000\'i aşmaz', () => {
  const d0 = hedefDurum(), snap = JSON.stringify(d0), bilgi = (ek) => Object.assign({ tur: 'gun', tarih: BUGUN, alan: 'yds', konu: '', soru: 1, sn: 5, cihaz: 'ab12' }, ek || {});
  let d = d0; for (let i = 0; i < 200; i++) d = Soru.kayitUret(d, bilgi(), 1760000000000 + i);
  assert.equal(JSON.stringify(d0), snap, 'girdi durum değişti'); assert.equal(d.soruKayit.length, 1); assert.deepEqual([d.soruKayit[0].soru, d.soruKayit[0].sn, d.soruKayit[0].id], [200, 1000, 'sb-' + BUGUN + '-yds-x-ab12']);
  assert.equal(d.v, 1); assert.ok(bayt(d) <= UST, 'boyut ' + bayt(d)); assert.ok(d.guncel > d0.guncel); assert.ok(Logic.durumDogrula(d));
  let e = d; [bilgi({ alan: 'ales' }), bilgi({ konu: 'Tenses' }), bilgi({ cihaz: 'cd34' }), bilgi({ tarih: '2026-12-11' })].forEach(b => { e = Soru.kayitUret(e, b, 1760000009999); });
  assert.equal(e.soruKayit.length, 5, 'alan/konu/cihaz/tarih ayrı kayıt'); assert.equal(new Set(e.soruKayit.map(k => k.id)).size, 5);
  let t = Soru.kayitUret(e, { tur: 'test', tarih: BUGUN, alan: 'yds', konu: '', soru: 30, sn: 0, cihaz: 'ab12', testId: 'T-4321' }, 1760000010000); t = Soru.kayitUret(t, { tur: 'test', tarih: BUGUN, alan: 'yds', konu: '', soru: 12, sn: 0, cihaz: 'ab12', testId: 'T-4321' }, 1760000011000);
  assert.equal(t.soruKayit.length, 6); assert.equal(t.soruKayit.find(k => k.id === 'sb-T-4321').soru, 12, 'test kaydı toplanmadı, ezildi');
});

test('Q9 eski durum ve yedek durumDogrula\'dan geçer: soruKayit/havuz/bosluk alanı olmayan eski v1, hedef durumun yedeği (JSON gidiş-dönüş), v ≠ 1 reddedilir', () => {
  const eski = { v: 1, ayar: { ydsHedef: 80, tarihler: [] }, calisma: [], deneme: [], hata: [], kelime: [], konu: {} };
  const g = Logic.durumDogrula(eski); assert.ok(g, 'eski durum reddedildi'); assert.equal(g.v, 1); assert.deepEqual(eski, { v: 1, ayar: { ydsHedef: 80, tarihler: [] }, calisma: [], deneme: [], hata: [], kelime: [], konu: {} }, 'girdi değişti');
  const yedek = JSON.parse(JSON.stringify(hedefDurum())), gy = Logic.durumDogrula(yedek); assert.ok(gy); assert.equal(gy.v, 1); assert.equal(gy.kelime.length, 800); assert.equal(gy.bosluk.length, 1500);
  assert.equal(Logic.durumDogrula(Object.assign({}, yedek, { v: 2 })), null); assert.equal(Logic.durumDogrula(null), null);
});

test('Q9 "sb-" kayıtlı durum (tekli toplamı + test kaydı) durumDogrula\'dan geçer ve kayıtlar aynen korunur; XP/seri kayıtlardan etkilenmez', () => {
  let d = hedefDurum(); const xp0 = Logic.xpHesapla(d), seri0 = Logic.seri(d.calisma, BUGUN, d.bosluk);
  d = Soru.kayitUret(d, { tur: 'gun', tarih: BUGUN, alan: 'ales', konu: 'Tenses', soru: 4, sn: 40, cihaz: 'ab12' }, 1760000000000);
  d = Soru.kayitUret(d, { tur: 'test', tarih: BUGUN, alan: 'yds', konu: '', soru: 20, sn: 0, cihaz: 'ab12', testId: 'T-5555' }, 1760000001000);
  const g = Logic.durumDogrula(JSON.parse(JSON.stringify(d))); assert.ok(g, 'sb- kayıtlı durum reddedildi'); assert.deepEqual(g.soruKayit.filter(k => k.id.startsWith('sb-')), d.soruKayit.filter(k => k.id.startsWith('sb-')));
  assert.equal(g.soruKayit.length, 2); assert.equal(g.v, 1); assert.ok(bayt(d) <= UST);
  assert.equal(Logic.xpHesapla(d), xp0, 'banka kaydı XP değiştirmemeli (Ayrıldım/çalışma sayaçlarından bağımsız)'); assert.equal(Logic.seri(d.calisma, BUGUN, d.bosluk), seri0);
});
