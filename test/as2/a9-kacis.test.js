/* KAPI A9: sınır/yetki reddinden sonra kaçış yolu (sözleşme 2.1). Çalıştır: node --test test/as2/a9-kacis.test.js
   Ölçülen (gerçek sync.js node:vm + gerçek php -S): sunucu 403/413/429 verdikten sonra (1) api.ata çağrılmadı, (2) yerel durum bayt bayt aynı, (3) kullanıcı kilitli değil:
   neden ortadan kalkınca (durum küçülür / dakika geçer / davet açılır) AYNI cihaz örneği yeniden tamam olur ve veri yerinde.
   413: yerel durum 3 MiB'ı aşınca ağa PUT hiç gitmez (sunucu günlüğünde de yok), durum küçülünce toparlanır.
   429: dakikalık yazma kotası dışarıdan doldurulur; cihaz hata + 429 metnini gösterir, veriye dokunmaz; kota penceresi geçince toparlanır.
   403: davetli olmayan hesapta Sync.liste.listele() {ok:false,durum:403} döner, eşitleme şeridi (kod) bozulmaz; davet açılınca çalışır.
   NEDEN: "reddedildi" ile "kullanıcı verisi kayboldu / kilitlendi" ayrı şeyler; yerel veri tek gerçek kopya olabilir. */
'use strict';
const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const Y = import('./yardimci.mjs');

let sp = null;
const S = () => (sp || (sp = Y.then((y) => y.sunucuBaslat())));
after(async () => { if (sp) { try { await (await sp).kapat(); } catch (e) { /* kapalı */ } } });

async function cihaz(s, uid, durum) {
  const y = await Y;
  return y.cihazKur({ fetch: s.fetchUret(), uid, belirtec: () => s.belirtec(uid), taban: s.taban, durum, zamanlayici: 'kayit' });
}
const sisir = (fx, hedef) => { const d = fx.durumBos({ calisma: [{ id: 'c1', tarih: '2026-10-01', sinav: 'yds', konu: 'Tenses', dk: 25, not: '' }] }); d.calisma[0].not = 'a'.repeat(hedef - fx.bayt(d)); return d; };
const yerelKart = (en) => ({ id: 'h-' + en, en, tr: 'karşılık', ornek: '', kutu: 0, sonraki: '2026-12-11', giris: '2026-12-11', guncel: 5 });

describe('A9 kacis', () => {
  it('413 (yerel durum 3 MiB üstü): PUT hiç gitmez, veri yerinde; küçülünce toparlanır', async () => {
    const s = await S(), y = await Y, fx = y.fixture();
    const buyuk = sisir(fx, y.BOYUT_UST() + 5000);
    const c = await cihaz(s, 'kacis-413', buyuk);
    const once = JSON.stringify(c.durum()), putOnce = s.gunluk().filter((x) => x.yontem === 'PUT').length;
    await c.S.simdi();
    assert.equal(c.S.durum().kod, 'hata'); assert.equal(c.S.durum().ileti, 'Veri 3 MiB sınırını aştı: eşitleme durdu, veri bu cihazda duruyor');
    assert.equal(s.gunluk().filter((x) => x.yontem === 'PUT').length, putOnce, 'sunucuya PUT hiç ulaşmamalı');
    assert.equal(c.kayit.ata.length, 0, 'api.ata çağrılmamalı'); assert.equal(JSON.stringify(c.durum()), once, 'yerel durum değişmemeli');
    /* kaçış: kullanıcı veriyi küçültür (örn. pano notunu siler) */
    const kucuk = sisir(fx, 20000); c.durumAta(kucuk);
    await c.S.simdi();
    assert.equal(c.S.durum().kod, 'tamam', 'durum küçülünce eşitleme toparlanmalı: ' + c.S.durum().ileti);
    const uzak = JSON.parse((await s.durumOku(s.belirtec('kacis-413'))).json.govde);
    assert.equal(uzak.calisma[0].not.length, kucuk.calisma[0].not.length, 'küçük durum sunucuya yazıldı');
  });
  it('429 (dakikalık kota dolu): hata metni, api.ata yok, veri aynı; pencere geçince toparlanır', async () => {
    const s = await S(), y = await Y, fx = y.fixture();
    const c = await cihaz(s, 'kacis-429', fx.durumBos());
    /* kullanıcı bu cihazda yeni bir kelime ekledi (gönderilecek bir şey olsun: değişiklik yoksa tur yazmadan tamamlanır) */
    c.durumAta(fx.durumBos({ kelime: [yerelKart('yerel')], guncel: 5 }));
    const once = JSON.stringify(c.durum());
    /* kotayı DIŞARIDAN doldur: başka istemci aynı hesapla dakikada sınırı tüketti */
    const t = s.belirtec('kacis-429');
    for (let i = 0; i < y.YAZMA_UST(); i++) await s.durumYaz(t, 999999, '{"x":1}'); /* sürüm uyuşmaz: 409/429 fark etmez, hepsi sayılır */
    await c.S.simdi();
    assert.equal(c.S.durum().kod, 'hata'); assert.equal(c.S.durum().ileti, 'Çok sık eşitleme: biraz sonra yeniden denenecek');
    assert.equal(c.kayit.ata.length, 0, '429 sonrası api.ata çağrılmamalı'); assert.equal(JSON.stringify(c.durum()), once, 'yerel durum değişmemeli');
    s.zamanAyarla(s.zaman() + 61);
    await c.S.simdi();
    assert.equal(c.S.durum().kod, 'tamam', 'yeni dakikada toparlanmalı: ' + c.S.durum().ileti);
    const uzak = JSON.parse((await s.durumOku(s.belirtec('kacis-429'))).json.govde);
    assert.deepEqual(uzak.kelime.map((k) => k.en), ['yerel'], 'yerel veri sunucuya ulaştı, kaybolmadı');
  });
  it('403 (davetsiz liste): ok:false/durum 403 döner, eşitleme şeridi bozulmaz, davet açılınca çalışır', async () => {
    const s = await S(), y = await Y, fx = y.fixture();
    const c = await cihaz(s, 'kacis-403', fx.durumBos({ kelime: [yerelKart('uc')], guncel: 5 }));
    await c.S.simdi();
    assert.equal(c.S.durum().kod, 'tamam');
    const once = JSON.stringify(c.durum());
    assert.ok(c.S.liste && typeof c.S.liste.listele === 'function', 'Sync.liste.listele yok');
    const r = await c.S.liste.listele();
    assert.equal(r.ok, false); assert.equal(r.durum, 403);
    assert.equal(c.S.durum().kod, 'tamam', 'liste 403 ile eşitleme şeridi hataya düşmemeli (ayrı özellik)');
    assert.equal(JSON.stringify(c.durum()), once); assert.equal(c.kayit.ata.length, 0);
    await c.S.simdi();
    assert.equal(c.S.durum().kod, 'tamam', 'eşitleme davetten bağımsız çalışmaya devam eder');
    s.davetliAc('kacis-403');
    const r2 = await c.S.liste.listele();
    assert.equal(r2.ok, true); assert.equal(r2.durum, 200); assert.equal(JSON.stringify(r2.veri), JSON.stringify({ listeler: [] })); /* vm içinden geldiği için gerçek karşılaştırma metinle */
  });
  it('sunucu reddi sonrası aynı kullanıcı başka istekle kilitlenmez: 403/413/429 günlüğü sonrası geçerli GET 200', async () => {
    const s = await S(), t = s.belirtec('kacis-429');
    s.zamanAyarla(s.zaman() + 120);
    assert.equal((await s.durumOku(t)).durum, 200, 'okuma kotaya takılmaz ve kilit yok');
    assert.equal((await s.durumOku(s.belirtec('kacis-413'))).durum, 200);
  });
});
