/* KAPI B3: kullanıcı cümlesi. Çalıştır: node --test test/as2/b3-kullanici-cumlesi.test.js
   Emre'nin kabul cümlesi: "Telefonda kelime ekledim, bilgisayarda giriş yapınca orada da görünüyor."
   Ölçülen (gerçek php -S + iki gerçek sync.js örneği): telefon cihazı kelime ekler ve eşitler; bilgisayar cihazı (başlangıçta o kelime YOK) AYNI hesapla giriş yapar (auth dinleyicisi tetiklenir,
   kendiliğinden tur) ve elle bir şey yapmadan kelime yerelinde görünür. Ters yönde ve ikinci kelimede de geçer. Giriş yapan cihaz, kendi eski kaydını silmez. */
'use strict';
const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const Y = import('./yardimci.mjs');

let sp = null;
const S = () => (sp || (sp = Y.then((y) => y.sunucuBaslat())));
after(async () => { if (sp) { try { await (await sp).kapat(); } catch (e) { /* kapalı */ } } });
const kart = (en, guncel) => ({ id: 'h-' + en, en, tr: 'karşılık ' + en, ornek: '', kutu: 0, sonraki: '2026-12-11', giris: '2026-12-11', guncel });

describe('B3 kullanici-cumlesi', () => {
  it('Telefonda kelime ekledim, bilgisayarda giriş yapınca orada da görünüyor.', async () => {
    const s = await S(), y = await Y, fx = y.fixture(), uid = 'cumle-1';
    const belirtec = () => s.belirtec(uid);
    const telefon = await y.cihazKur({ fetch: s.fetchUret(), uid, belirtec, taban: s.taban, zamanlayici: 'kayit', durum: fx.durumBos() });
    /* telefonda kelime ekle */
    telefon.durumAta(fx.durumBos({ kelime: [kart('ephemeral', 20)], guncel: 20 }));
    telefon.S.degisti();
    await telefon.S.simdi();
    assert.equal(telefon.S.durum().kod, 'tamam', 'telefon eşitlendi: ' + telefon.S.durum().ileti);
    /* bilgisayar: giriş yapmadan (auth yok) boş; giriş yapınca kelime görünür. cihazKur giriş akışını kendisi yürütür */
    const bilgisayar = await y.cihazKur({ fetch: s.fetchUret(), uid, belirtec, taban: s.taban, zamanlayici: 'kayit', durum: fx.durumBos({ kelime: [kart('local', 5)], guncel: 5 }), giris: false });
    assert.ok(!bilgisayar.durum().kelime.some((k) => k.en === 'ephemeral'), 'düzenek: giriş öncesi kelime yok');
    await bilgisayar.giris();
    assert.deepEqual(bilgisayar.durum().kelime.map((k) => k.en).sort(), ['ephemeral', 'local'], 'giriş sonrası telefondaki kelime görünür, bilgisayarın kendi kaydı da korunur');
    assert.equal(bilgisayar.S.durum().kod, 'tamam');
    /* ters yön */
    bilgisayar.durumAta(fx.durumBos({ kelime: bilgisayar.durum().kelime.concat([kart('sonradan', 30)]), guncel: 30 }));
    await bilgisayar.S.simdi();
    await telefon.S.simdi();
    assert.ok(telefon.durum().kelime.some((k) => k.en === 'sonradan'), 'bilgisayarda eklenen de telefona geçer');
  });
});
