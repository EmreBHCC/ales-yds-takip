/* KAPI B1: iki cihaz, aynı hesap, farklı kayıtlar → birleşik durum (sözleşme 2.1). Çalıştır: node --test test/as2/b1-esitleme.test.js
   Ölçülen (iki ayrı sync.js örneği node:vm içinde, GERÇEK php -S sunucusuna gerçek HTTP ile): cihaz A kendi kelimesini, cihaz B başka kelimesini ekler;
   B'nin ilk PUT'u, A araya girip yazdıktan SONRA gider (kanca ile zorlanır) → sunucu 409 verir → B yeniden birleştirir ve yazar → sonuçta sunucu belgesinde iki kelime de var,
   A yeniden eşitleyince o da ikisini görür. 409 gerçekten yaşandı (günlükte 409, B'nin PUT sayısı >= 2). Üçüncü kayıt tipleri (çalışma kaydı) da birleşir.
   NEDEN: tek cihazla eşitleme demek "yedek"tir; çok cihaz çakışması ancak gerçek sürüm yarışında sınanır. Sunucuda yalnız ağ+sürüm yarışı gerçek, birleştirme mantığı Logic.durumBirlestir'dir. */
'use strict';
const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const Y = import('./yardimci.mjs');

let sp = null;
const S = () => (sp || (sp = Y.then((y) => y.sunucuBaslat())));
after(async () => { if (sp) { try { await (await sp).kapat(); } catch (e) { /* kapalı */ } } });
const kart = (en, guncel) => ({ id: 'h-' + en, en, tr: 'karşılık ' + en, ornek: '', kutu: 0, sonraki: '2026-12-11', giris: '2026-12-11', guncel });

describe('B1 esitleme', () => {
  it('iki cihaz, farklı kayıtlar, sürüm çakışması: 409 sonrası ikisi de birleşik durumu görür', async () => {
    const s = await S(), y = await Y, fx = y.fixture(), uid = 'esit-1';
    const belirtec = () => s.belirtec(uid);
    const cA = await y.cihazKur({ fetch: s.fetchUret(), uid, belirtec, taban: s.taban, zamanlayici: 'kayit', durum: fx.durumBos({ kelime: [kart('alfa', 10)], calisma: [{ id: 'ca', tarih: '2026-12-01', sinav: 'yds', konu: 'Tenses', dk: 20, not: '', guncel: 10 }], guncel: 10 }) });
    let tetik = true, bPutlar = 0;
    const kanca = async (i) => {
      if (i.yontem === 'PUT') bPutlar++;
      if (i.yontem === 'PUT' && tetik) { tetik = false; await cA.S.simdi(); } /* A, B'nin PUT'undan hemen önce yazar → B bayat sürümle gelir */
    };
    const cB = await y.cihazKur({ fetch: y.fetchUret(s, kanca), uid, belirtec, taban: s.taban, zamanlayici: 'kayit', durum: fx.durumBos({ kelime: [kart('beta', 11)], calisma: [{ id: 'cb', tarih: '2026-12-02', sinav: 'ales', konu: 'Sayılar', dk: 30, not: '', guncel: 11 }], guncel: 11 }) });
    /* cihazKur yoklaması sırasında kendiliğinden tur olmuş olabilir: temiz başlangıç için sunucuyu sıfırla */
    s.sql('DELETE FROM durum WHERE uid = ?', [uid]);
    tetik = true; bPutlar = 0; cA.durumAta(fx.durumBos({ kelime: [kart('alfa', 10)], calisma: [{ id: 'ca', tarih: '2026-12-01', sinav: 'yds', konu: 'Tenses', dk: 20, not: '', guncel: 10 }], guncel: 10 }));
    cB.durumAta(fx.durumBos({ kelime: [kart('beta', 11)], calisma: [{ id: 'cb', tarih: '2026-12-02', sinav: 'ales', konu: 'Sayılar', dk: 30, not: '', guncel: 11 }], guncel: 11 }));
    const once409 = s.gunluk().filter((x) => x.durum === 409).length;
    await cB.S.simdi();
    assert.equal(cB.S.durum().kod, 'tamam', 'B: ' + cB.S.durum().ileti);
    assert.ok(s.gunluk().filter((x) => x.durum === 409).length > once409, 'gerçek bir 409 yaşanmalı (yarış zorlandı)');
    assert.ok(bPutlar >= 2, 'B en az iki PUT atmalı (409 + yeniden): ' + bPutlar);
    const sunucuDurum = JSON.parse((await s.durumOku(belirtec())).json.govde);
    assert.deepEqual(sunucuDurum.kelime.map((k) => k.en).sort(), ['alfa', 'beta'], 'sunucuda iki kelime de var');
    assert.deepEqual(sunucuDurum.calisma.map((k) => k.id).sort(), ['ca', 'cb'], 'çalışma kayıtları da birleşti');
    assert.deepEqual(cB.durum().kelime.map((k) => k.en).sort(), ['alfa', 'beta'], 'B yerelinde ikisi de var');
    await cA.S.simdi();
    assert.equal(cA.S.durum().kod, 'tamam');
    assert.deepEqual(cA.durum().kelime.map((k) => k.en).sort(), ['alfa', 'beta'], 'A yeniden eşitleyince B\'nin kelimesini görür');
    assert.deepEqual(cA.durum().calisma.map((k) => k.id).sort(), ['ca', 'cb']);
    const surum = (await s.durumOku(belirtec())).json.surum;
    await cA.S.simdi(); await cB.S.simdi();
    assert.equal((await s.durumOku(belirtec())).json.surum, surum, 'değişiklik yokken yeni sürüm üretilmez (gereksiz yazma yok)');
  });
  it('başka hesabın cihazı bu belgeyi görmez: iki hesap birbirine karışmaz', async () => {
    const s = await S(), y = await Y, fx = y.fixture();
    const c = await y.cihazKur({ fetch: s.fetchUret(), uid: 'esit-2', belirtec: () => s.belirtec('esit-2'), taban: s.taban, zamanlayici: 'kayit', durum: fx.durumBos({ kelime: [kart('gama', 12)], guncel: 12 }) });
    await c.S.simdi();
    assert.equal(c.S.durum().kod, 'tamam');
    assert.ok(!c.durum().kelime.some((k) => k.en === 'alfa' || k.en === 'beta'), 'başka hesabın kelimeleri bu cihaza gelmemeli');
    const satir = s.satirlar('SELECT uid FROM durum ORDER BY uid').map((r) => r.uid);
    assert.deepEqual(satir, ['esit-1', 'esit-2']);
  });
});
