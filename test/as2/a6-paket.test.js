/* KAPI A6: seçmeli paylaşım paketi (sözleşme 2.3). Çalıştır: node --test test/as2/a6-paket.test.js
   Ölçülen: Soru.paylasimPaketiUret(veri, secim) — DOLU bir bankadan (denemeler, testler, taslak sorular, kişisel not alanları, sayfa resimleri) üretilen pakette:
   denemeler=[] ve testler=[] her zaman; taslak soru yok; her soru yalnız izin listesindeki alanlarla (kişisel not/yıldız/özel alan yok) ve sınav kaydı yalnız id,ad,tur,beklenen,dil,guncel;
   sınav/konu seçimi uygulanır; sayfalar yalnız resim=true ve yalnız seçilen sınavlar; girdi değişmez; tur/surum paketUret ile aynı; paketDogrula ok; JSON gidiş-dönüş ok;
   paketBirlestir(boş banka, paket) hatasız ve kayıpsız (uyarı yok, atlanan yok); paketteki hiçbir yerde nöbetçi (sentinel) kişisel metin yok.
   NEDEN dolu banka: boş bankadan üretilen paket zaten boştur; "denemeler boş" ancak dolu girdide bir şey ifade eder. Nöbetçi metin: izin listesi dışında bir alan sızarsa JSON taramasında yakalanır. */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const Y = import('./yardimci.mjs');

const NOBET = 'KISISEL-NOBETCI-METIN';
const IZIN_SORU = ['id', 'sinav', 'no', 'metin', 'sik', 'sikSayisi', 'paragraf', 'sayfa', 'guven', 'uyarilar', 'durum', 'cevap', 'konu', 'guncel'];
const IZIN_SINAV = ['id', 'ad', 'tur', 'beklenen', 'dil', 'guncel'];

async function dolu() {
  const y = await Y, sf = y.soruFixture();
  const a = sf.sentetikSoruNesneleri(12, { sinav: 'S1', paragraflar: [[3, 5]], konu: (no) => (no % 2 ? 'Tenses' : 'Vocabulary'), durum: (no) => (no % 5 === 0 ? 'taslak' : 'onayli') });
  const b = sf.sentetikSoruNesneleri(8, { sinav: 'S2', konu: 'Tenses' });
  const sorular = a.sorular.concat(b.sorular).map((s, i) => Object.assign({}, s, { kisiselNot: NOBET + '-' + i, yildiz: true, ozelAlan: { ic: NOBET } }));
  const calisma = [{ soru: 'S1:1', secim: 'A', dogru: true, sn: 5, t: 1700000000001, not: NOBET }];
  return {
    sinavlar: [{ id: 'S1', ad: 'Sentetik bir', tur: 'yds', beklenen: 80, dil: 'en', guncel: 5, kisiselNot: NOBET, ozel: 1 }, { id: 'S2', ad: 'Sentetik iki', tur: 'ales', guncel: 6, yerelAlan: NOBET }],
    sorular, paragraflar: a.paragraflar,
    denemeler: [{ id: 'd1', kip: 'tekli', tarih: '2026-12-01', test: null, cevaplar: calisma, guncel: 9 }, { id: 'd2', kip: 'test', tarih: '2026-12-02', test: 'T-1', cevaplar: calisma, guncel: 10 }],
    testler: [{ id: 'T-1', ad: 'Test ' + NOBET, sorular: ['S1:1', 'S2:1'], guncel: 11 }],
    sayfalar: [{ id: 'S1:1', sinav: 'S1', no: 1, yontem: 'metin', metin: 'm', guven: 1, resim: 'data:image/jpeg;base64,AAAA' }, { id: 'S2:1', sinav: 'S2', no: 1, yontem: 'metin', metin: 'm2', guven: 1, resim: 'data:image/jpeg;base64,BBBB' }]
  };
}
const idler = (a) => (a || []).map((x) => x.id).sort();

describe('A6 paket', () => {
  it('tüm banka: denemeler/testler boş, taslak yok, izin listesi dışı alan yok, nöbetçi sızmaz, girdi değişmez', async () => {
    const y = await Y, Soru = y.soruModulu(), uret = y.soruFonksiyonu('paylasimPaketiUret');
    const veri = await dolu(), once = JSON.stringify(veri);
    assert.ok(veri.denemeler.length > 0 && veri.testler.length > 0 && veri.sorular.some((s) => s.durum === 'taslak'), 'düzenek: girdi gerçekten dolu olmalı');
    const p = uret(veri, {});
    assert.equal(JSON.stringify(veri), once, 'girdi değişmemeli');
    assert.deepEqual(p.denemeler, []); assert.deepEqual(p.testler, []);
    assert.equal(p.tur, Soru.paketUret({}, {}).tur); assert.equal(p.surum, Soru.paketUret({}, {}).surum);
    assert.ok(p.sorular.length === veri.sorular.filter((s) => s.durum !== 'taslak').length && p.sorular.length > 0, 'yalnız taslak olmayan sorular');
    assert.ok(p.sorular.every((s) => s.durum !== 'taslak'));
    p.sorular.forEach((s) => assert.deepEqual(Object.keys(s).filter((k) => !IZIN_SORU.includes(k)), [], 'izin listesi dışı soru alanı: ' + s.id));
    p.sinavlar.forEach((s) => assert.deepEqual(Object.keys(s).filter((k) => !IZIN_SINAV.includes(k)), [], 'izin listesi dışı sınav alanı: ' + s.id));
    assert.deepEqual(idler(p.sinavlar), ['S1', 'S2']);
    assert.ok(!JSON.stringify(p).includes(NOBET), 'kişisel nöbetçi metin pakete sızdı');
    assert.ok(p.sayfalar === undefined || (Array.isArray(p.sayfalar) && p.sayfalar.length === 0), 'resim=false: sayfalar yok');
    const koruyan = veri.sorular.find((s) => s.id === 'S1:1'), cikti = p.sorular.find((s) => s.id === 'S1:1');
    IZIN_SORU.forEach((k) => assert.deepEqual(cikti[k], koruyan[k], 'izinli alan aynen korunur: ' + k));
  });
  it('sınav ve konu seçimi', async () => {
    const y = await Y, uret = y.soruFonksiyonu('paylasimPaketiUret'), veri = await dolu();
    const s1 = uret(veri, { sinavlar: ['S1'] });
    assert.ok(s1.sorular.length > 0 && s1.sorular.every((s) => s.sinav === 'S1' && s.durum !== 'taslak'));
    assert.deepEqual(idler(s1.sinavlar), ['S1'], 'yalnız seçilen sınav kaydı');
    const tenses = uret(veri, { konular: ['Tenses'] });
    assert.ok(tenses.sorular.length > 0 && tenses.sorular.every((s) => s.konu === 'Tenses' && s.durum !== 'taslak'));
    assert.ok(tenses.sorular.some((s) => s.sinav === 'S2') && tenses.sorular.some((s) => s.sinav === 'S1'), 'konu seçimi sınavlar arası');
    const ikisi = uret(veri, { sinavlar: ['S2'], konular: ['Tenses'] });
    assert.ok(ikisi.sorular.length === 8 && ikisi.sorular.every((s) => s.sinav === 'S2'), 'iki süzgeç birlikte (VE)');
    assert.deepEqual(uret(veri, { sinavlar: ['yok-boyle'] }).sorular, [], 'olmayan sınav = soru yok');
    [s1, tenses, ikisi].forEach((p) => { assert.deepEqual(p.denemeler, []); assert.deepEqual(p.testler, []); assert.ok(!JSON.stringify(p).includes(NOBET)); });
  });
  it('sayfa resimleri yalnız resim=true ve yalnız seçilen sınavlar için', async () => {
    const y = await Y, uret = y.soruFonksiyonu('paylasimPaketiUret'), veri = await dolu();
    const kapali = uret(veri, { resim: false });
    assert.ok(kapali.sayfalar === undefined || kapali.sayfalar.length === 0);
    const acik = uret(veri, { resim: true });
    assert.deepEqual(idler(acik.sayfalar), ['S1:1', 'S2:1']);
    const tek = uret(veri, { resim: true, sinavlar: ['S2'] });
    assert.deepEqual(idler(tek.sayfalar), ['S2:1'], 'yalnız seçilen sınavın sayfaları');
    assert.deepEqual(tek.denemeler, []); assert.deepEqual(tek.testler, []);
  });
  it('geri içe aktarma: JSON gidiş-dönüş, paketDogrula ok, paketBirlestir(boş banka) hatasız ve kayıpsız', async () => {
    const y = await Y, Soru = y.soruModulu(), uret = y.soruFonksiyonu('paylasimPaketiUret'), veri = await dolu();
    for (const secim of [{}, { sinavlar: ['S1'] }, { konular: ['Tenses'], resim: true }]) {
      const p = JSON.parse(JSON.stringify(uret(veri, secim)));
      const d = Soru.paketDogrula(p);
      assert.equal(d.ok, true, 'paketDogrula: ' + d.hata);
      const bos = { sinavlar: [], sorular: [], paragraflar: [], denemeler: [], testler: [], sayfalar: [] };
      const r = Soru.paketBirlestir(bos, p);
      assert.deepEqual(idler(r.yeni.sorular), idler(p.sorular), 'tüm sorular bankaya girdi');
      assert.deepEqual(idler(r.yeni.sinavlar), idler(p.sinavlar));
      assert.equal(r.rapor.atlandi, 0, 'atlanan kayıt yok'); assert.deepEqual(r.rapor.uyarilar, [], 'uyarı yok');
      assert.deepEqual(r.yeni.denemeler, []); assert.deepEqual(r.yeni.testler, []);
      const ikinci = Soru.paketBirlestir(r.yeni, p);
      assert.deepEqual(idler(ikinci.yeni.sorular), idler(r.yeni.sorular), 'ikinci içe aktarma çift kayıt yapmaz');
    }
  });
  it('kullanıcının kendi denemeleri/testleri olan bankaya içe aktarım onları silmez', async () => {
    const y = await Y, Soru = y.soruModulu(), uret = y.soruFonksiyonu('paylasimPaketiUret'), veri = await dolu();
    const alici = { sinavlar: [], sorular: [], paragraflar: [], denemeler: [{ id: 'kendi', kip: 'tekli', tarih: '2026-12-03', test: null, cevaplar: [], guncel: 1 }], testler: [{ id: 'T-9', ad: 'kendi test', sorular: [], guncel: 1 }], sayfalar: [] };
    const r = Soru.paketBirlestir(alici, JSON.parse(JSON.stringify(uret(veri, {}))));
    assert.deepEqual(idler(r.yeni.denemeler), ['kendi']); assert.deepEqual(idler(r.yeni.testler), ['T-9']);
  });
});
