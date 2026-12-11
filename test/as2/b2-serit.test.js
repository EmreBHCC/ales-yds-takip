/* KAPI B2: şerit durumları (sözleşme 2.1 tablosu). Çalıştır: node --test test/as2/b2-serit.test.js
   Ölçülen (gerçek sync.js node:vm içinde, sahte window.fetch, gerçek Logic; ağ yok): 401/403/413/429/5xx/çevrimdışı (fetch reddi) → Sync.durum() TAM kod ve TAM ileti metni
   (GET aşamasında da PUT aşamasında da); beklemede ve 429'da window.setTimeout ile yeniden deneme planlanır (30000 ms; 429'da Retry-After varsa o);
   hiçbir hata durumunda api.ata çağrılmaz ve yerel durum bayt bayt aynı kalır; 409'da yeniden birleştir-yaz en çok 3 deneme (aşılırsa kod hata) ve ikinci denemede başarı → tamam, birleşik durum PUT edilir;
   yerel durum 3 MiB'ı aşarsa PUT hiç atılmaz (kod hata, 413 metni), altındaysa atılır; her istekte Authorization: Bearer <getIdToken> ve doğru uç nokta (<ALES_API_TABAN>durum.php);
   Sync.simdi() her durumda çözülür (asla reddetmez); Sync.degisti() 1500 ms ile planlar; HAVUZ_SABIT.SENKRON_UST_BAYT 3145728.
   NEDEN tam metin: şerit metni kullanıcıya görünen sözleşmedir (Emre onaylı); yaklaşık eşleşme yanlış-yeşil üretir. */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const Y = import('./yardimci.mjs');

const TABAN = 'http://sahte.test/api/';
const METIN = {
  401: 'Yeniden giriş yap', 403: 'Bu özellik davetli hesaplar için', 413: 'Veri 3 MiB sınırını aştı: eşitleme durdu, veri bu cihazda duruyor',
  429: 'Çok sık eşitleme: biraz sonra yeniden denenecek', bekleme: 'Eşitleme beklemede'
};
const baslik = (h, ad) => { if (!h) return undefined; if (typeof h.get === 'function') return h.get(ad); const k = Object.keys(h).find((x) => x.toLowerCase() === ad.toLowerCase()); return k ? h[k] : undefined; };

/* plan(yontem, sira) → { durum, json, basliklar } | 'red' */
function sahteFetch(plan) {
  const cagrilar = [];
  const f = async (url, init) => {
    const yontem = (init && init.method) || 'GET';
    cagrilar.push({ yontem, url: String(url), govde: init && init.body, yetki: baslik(init && init.headers, 'Authorization') });
    const p = plan(yontem, cagrilar.filter((c) => c.yontem === yontem).length, cagrilar);
    if (p === 'red') throw new TypeError('Failed to fetch');
    return new Response(p.durum === 204 ? null : JSON.stringify(p.json === undefined ? {} : p.json), { status: p.durum, headers: Object.assign({ 'content-type': 'application/json' }, p.basliklar || {}) });
  };
  return { f, cagrilar };
}
async function kur(plan, durum) {
  const y = await Y, fx = y.fixture();
  /* oturum açılışında istemci kendiliğinden tur başlatabilir: o sırada ağ "kapalı" (reddedilir), böylece ne PUT ne api.ata olur; sonra düzenek temizlenir */
  let sessiz = true;
  const sf = sahteFetch((yontem, sira, hepsi) => (sessiz ? 'red' : plan(yontem, sira, hepsi)));
  const baslangic = durum || fx.durumBos({ kelime: [{ id: 'h-yerel', en: 'yerel', tr: 'karşılık', ornek: '', kutu: 0, sonraki: '2026-12-11', giris: '2026-12-11', guncel: 5 }], guncel: 5 });
  const c = await y.cihazKur({ fetch: sf.f, taban: TABAN, uid: 'serit-1', belirtec: () => 'sahte.belirtec.imza', durum: baslangic, zamanlayici: 'kayit' });
  sessiz = false; sf.cagrilar.length = 0; c.sifirla();
  return Object.assign(c, { sf, baslangic: JSON.stringify(c.durum()) });
}
const BOS_UZAK = { durum: 200, json: { surum: 0, govde: null } };
const kontrolDegisimsiz = (c, ad) => { assert.equal(c.kayit.ata.length, 0, ad + ': api.ata çağrılmamalı'); assert.equal(JSON.stringify(c.durum()), c.baslangic, ad + ': yerel durum aynı kalmalı'); };

describe('B2 serit', () => {
  it('pozitif kontrol: GET boş → PUT beklenen_surum 0 + govde metni → tamam; istek biçimi (uç nokta, Bearer)', async () => {
    const c = await kur((yontem) => (yontem === 'GET' ? BOS_UZAK : { durum: 200, json: { surum: 1 } }));
    const r = c.S.simdi();
    assert.ok(r && typeof r.then === 'function', 'Sync.simdi() Promise dönmeli');
    await r;
    const d = c.S.durum();
    assert.equal(d.kod, 'tamam'); assert.ok(d.zaman, 'zaman dolu'); assert.deepEqual(Object.keys(d).sort(), ['eposta', 'ileti', 'kod', 'zaman']);
    assert.equal(d.eposta, 'serit-1@ornek.invalid');
    const g = c.sf.cagrilar.find((x) => x.yontem === 'GET'), p = c.sf.cagrilar.find((x) => x.yontem === 'PUT');
    assert.ok(g && p, 'GET ve PUT atılmalı');
    assert.equal(g.url, TABAN + 'durum.php'); assert.equal(p.url, TABAN + 'durum.php');
    c.sf.cagrilar.forEach((x) => assert.equal(x.yetki, 'Bearer sahte.belirtec.imza', 'her istekte Authorization: Bearer <getIdToken>'));
    const gov = JSON.parse(p.govde);
    assert.equal(gov.beklenen_surum, 0); assert.equal(typeof gov.govde, 'string');
    assert.equal(JSON.parse(gov.govde).kelime[0].en, 'yerel', 'govde yerel durumun JSON metni');
  });
  it('GET aşamasında 401/403: hata + tam metin, yeniden deneme planlanmaz, yerel veri aynı', async () => {
    for (const kod of [401, 403]) {
      const c = await kur(() => ({ durum: kod, json: { hata: 'x' } }));
      await c.S.simdi();
      assert.equal(c.S.durum().kod, 'hata', kod + ' kod'); assert.equal(c.S.durum().ileti, METIN[kod], kod + ' ileti');
      assert.equal(c.sf.cagrilar.filter((x) => x.yontem === 'PUT').length, 0, kod + ': PUT atılmaz');
      kontrolDegisimsiz(c, String(kod));
    }
  });
  it('PUT aşamasında 401/403/413/429: tam metin, yerel veri aynı, PUT tek kez', async () => {
    for (const kod of [401, 403, 413, 429]) {
      const c = await kur((yontem) => (yontem === 'GET' ? BOS_UZAK : { durum: kod, json: { hata: 'x' } }));
      await c.S.simdi();
      const d = c.S.durum();
      assert.equal(d.kod, 'hata', 'PUT ' + kod + ' kod'); assert.equal(d.ileti, METIN[kod], 'PUT ' + kod + ' ileti');
      assert.equal(c.sf.cagrilar.filter((x) => x.yontem === 'PUT').length, 1, 'PUT ' + kod + ': tek deneme (hata yeniden denenmez ya da döngüye girmez)');
      kontrolDegisimsiz(c, 'PUT ' + kod);
    }
  });
  it('GET aşamasında 413/429: aynı tam metinler', async () => {
    for (const kod of [413, 429]) {
      const c = await kur(() => ({ durum: kod, json: {} }));
      await c.S.simdi();
      assert.equal(c.S.durum().kod, 'hata'); assert.equal(c.S.durum().ileti, METIN[kod]);
      kontrolDegisimsiz(c, 'GET ' + kod);
    }
  });
  it('5xx ve çevrimdışı (fetch reddi): kod beklemede + "Eşitleme beklemede"; 30000 ms yeniden deneme planlanır; yerel veri aynı', async () => {
    const vakalar = [['GET 500', () => ({ durum: 500, json: { hata: 'x' } })], ['GET 503', () => ({ durum: 503, json: {} })], ['GET çevrimdışı', () => 'red'],
      ['PUT 500', (y) => (y === 'GET' ? BOS_UZAK : { durum: 500, json: {} })], ['PUT 502', (y) => (y === 'GET' ? BOS_UZAK : { durum: 502, json: {} })], ['PUT çevrimdışı', (y) => (y === 'GET' ? BOS_UZAK : 'red')]];
    for (const [ad, plan] of vakalar) {
      const c = await kur(plan);
      await c.S.simdi();
      assert.equal(c.S.durum().kod, 'beklemede', ad + ' kod'); assert.equal(c.S.durum().ileti, METIN.bekleme, ad + ' ileti');
      assert.ok(c.kayit.zamanlayicilar.some((z) => z.ms === 30000), ad + ': window.setTimeout ile 30000 ms planlanmalı: ' + JSON.stringify(c.kayit.zamanlayicilar));
      kontrolDegisimsiz(c, ad);
    }
  });
  it('429: Retry-After varsa o kadar (sn → ms) sonra, yoksa 30000 ms sonra yeniden dene', async () => {
    const c1 = await kur((y) => (y === 'GET' ? BOS_UZAK : { durum: 429, json: { hata: 'hiz' }, basliklar: { 'Retry-After': '7' } }));
    await c1.S.simdi();
    assert.ok(c1.kayit.zamanlayicilar.some((z) => z.ms === 7000), 'Retry-After: 7 → 7000 ms: ' + JSON.stringify(c1.kayit.zamanlayicilar));
    const c2 = await kur((y) => (y === 'GET' ? BOS_UZAK : { durum: 429, json: { hata: 'hiz' } }));
    await c2.S.simdi();
    assert.ok(c2.kayit.zamanlayicilar.some((z) => z.ms === 30000), 'Retry-After yoksa 30000 ms: ' + JSON.stringify(c2.kayit.zamanlayicilar));
  });
  it('401/403/413 yeniden deneme zamanlayıcısı kurmaz kendi kendine döngü yapmaz (hata durumu kalıcı, kullanıcı eylemi bekler)', async () => {
    for (const kod of [401, 403, 413]) {
      const c = await kur((y) => (y === 'GET' ? BOS_UZAK : { durum: kod, json: {} }));
      await c.S.simdi();
      assert.equal(c.sf.cagrilar.length, 2, kod + ': GET + PUT dışında istek yok');
    }
  });
  it('409: güncel belgeyle yeniden birleştir-yaz; ikinci PUT yeni sürümle; sonuç tamam; birleşik durum yerele ve sunucuya gider', async () => {
    const y = await Y, fx = y.fixture();
    const uzak = fx.durumBos({ kelime: [{ id: 'h-uzak', en: 'uzak', tr: 'karşılık', ornek: '', kutu: 0, sonraki: '2026-12-11', giris: '2026-12-11', guncel: 9 }], guncel: 9 });
    const c = await kur((yontem, sira) => {
      if (yontem === 'GET') return BOS_UZAK;
      return sira === 1 ? { durum: 409, json: { hata: 'surum', surum: 1, govde: JSON.stringify(uzak) } } : { durum: 200, json: { surum: 2 } };
    });
    await c.S.simdi();
    assert.equal(c.S.durum().kod, 'tamam', 'ileti: ' + c.S.durum().ileti);
    const putlar = c.sf.cagrilar.filter((x) => x.yontem === 'PUT');
    assert.equal(putlar.length, 2);
    assert.equal(JSON.parse(putlar[0].govde).beklenen_surum, 0); assert.equal(JSON.parse(putlar[1].govde).beklenen_surum, 1, 'ikinci PUT 409 yanıtındaki sürümle');
    const gonderilen = JSON.parse(JSON.parse(putlar[1].govde).govde);
    assert.deepEqual(gonderilen.kelime.map((k) => k.en).sort(), ['uzak', 'yerel'], 'uzak ve yerel birleşik gönderilmeli');
    assert.deepEqual(c.durum().kelime.map((k) => k.en).sort(), ['uzak', 'yerel'], 'yerel durum da birleşiğe güncellendi (api.ata)');
    assert.ok(c.kayit.ata.length >= 1);
  });
  it('409 sürekli: en çok 3 PUT denemesi, sonra kod hata (sonsuz döngü yok, yerel veri korunur)', async () => {
    const y = await Y, fx = y.fixture();
    const c = await kur((yontem, sira) => {
      if (yontem === 'GET') return BOS_UZAK;
      return { durum: 409, json: { hata: 'surum', surum: sira, govde: JSON.stringify(fx.durumBos({ guncel: 100 + sira })) } };
    });
    await c.S.simdi();
    const put = c.sf.cagrilar.filter((x) => x.yontem === 'PUT').length;
    assert.ok(put >= 2 && put <= 3, 'PUT denemesi 2-3 olmalı (en çok 3), geldi ' + put);
    assert.equal(c.S.durum().kod, 'hata', '3 denemede çözülmezse hata');
    assert.ok(c.durum().kelime.some((k) => k.en === 'yerel'), 'yerel veri silinmedi');
  });
  it('yerel durum 3 MiB üstü: PUT HİÇ atılmaz, hata + 413 metni; sınırın altı atılır', async () => {
    const y = await Y, fx = y.fixture(), L = y.mantik(), UST = y.BOYUT_UST();
    assert.equal(L.HAVUZ_SABIT.SENKRON_UST_BAYT, 3145728, 'HAVUZ_SABIT.SENKRON_UST_BAYT 3 MiB olmalı');
    const sisir = (hedef) => { const d = fx.durumBos({ calisma: [{ id: 'c1', tarih: '2026-10-01', sinav: 'yds', konu: 'Tenses', dk: 25, not: '' }] }); d.calisma[0].not = 'a'.repeat(hedef - fx.bayt(d)); return d; };
    const buyuk = sisir(UST + 2000);
    const c = await kur((yontem) => (yontem === 'GET' ? BOS_UZAK : { durum: 200, json: { surum: 1 } }), buyuk);
    await c.S.simdi();
    assert.equal(c.sf.cagrilar.filter((x) => x.yontem === 'PUT').length, 0, 'sınır aşıldı: PUT atılmamalı');
    assert.equal(c.S.durum().kod, 'hata'); assert.equal(c.S.durum().ileti, METIN[413]);
    kontrolDegisimsiz(c, 'büyük durum');
    const kucuk = sisir(UST - 2000);
    const c2 = await kur((yontem) => (yontem === 'GET' ? BOS_UZAK : { durum: 200, json: { surum: 1 } }), kucuk);
    await c2.S.simdi();
    assert.equal(c2.sf.cagrilar.filter((x) => x.yontem === 'PUT').length, 1, 'sınırın altı yazılır (pozitif kontrol)');
    assert.equal(c2.S.durum().kod, 'tamam');
  });
  it('hata sonrası toparlanma: sunucu düzelince aynı örnek yeniden tamam olur (kalıcı kilit yok)', async () => {
    let bozuk = true;
    const c = await kur((yontem) => (bozuk ? { durum: 429, json: {} } : (yontem === 'GET' ? BOS_UZAK : { durum: 200, json: { surum: 1 } })));
    await c.S.simdi(); assert.equal(c.S.durum().kod, 'hata');
    bozuk = false;
    await c.S.simdi(); assert.equal(c.S.durum().kod, 'tamam', 'durum hatadan çıkabilmeli');
    assert.equal(c.S.durum().ileti, '', 'başarıda eski hata iletisi temizlenir');
  });
  it('Sync.simdi() hep çözülür: beklenmedik bozuk yanıt gövdesinde bile reddetmez; Sync.degisti() 1500 ms planlar', async () => {
    const c = await kur(() => ({ durum: 200, json: { surum: 'x', govde: 12345 } }));
    await assert.doesNotReject(c.S.simdi());
    const d = await kur(() => BOS_UZAK);
    d.sifirla(); d.S.degisti();
    assert.ok(d.kayit.zamanlayicilar.some((z) => z.ms === 1500), 'degisti() 1500 ms gecikmeyle planlanmalı: ' + JSON.stringify(d.kayit.zamanlayicilar));
  });
});
