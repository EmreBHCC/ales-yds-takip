/* KAPI A4: davet kapısı ve liste uç noktası (sözleşme 1.4). Çalıştır: node --test test/as2/a4-davet.test.js
   Ölçülen (gerçek php -S + SQLite): davetli=0 → liste.php her yöntemde (GET, GET?id, POST, DELETE, hatta PUT) 403 {"hata":"davetli_degil"} (kimlik yoksa 401, 403 değil);
   davetli=1 → 200/201: liste özeti {id, ad, sahip_eposta, kelime_sayisi, benim}, tek liste {id, ad, govde}, olmayan id 404, sahibi DELETE 200 {"ok":true} ve liste artık görünmez,
   ikinci DELETE 404; bayrak anında etkili (kapatınca yeniden 403, her istekte okunur); doğrulama (ad 1-120 karakter, öğe şeması) 422; 1 MiB üstü 413; yazma sonrası durum.php etkilenmez.
   NEDEN: 403 ile 401'in sırası ve "bayrak önbelleğe alınmaz" en sık atlanan iki ayrıntı; ad uzunluğu karakterle (bayt değil) sayılır: Türkçe karakterli 120 karakter geçmeli. */
'use strict';
const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const Y = import('./yardimci.mjs');

let sp = null;
const S = () => (sp || (sp = Y.then((y) => y.sunucuBaslat())));
after(async () => { if (sp) { try { await (await sp).kapat(); } catch (e) { /* kapalı */ } } });
const OGE = (i) => ({ id: 'g' + i, t: 1700000000000 + i, o: ['kelime' + i + '\tkarşılık ' + i, 'ikinci' + i + '\tkarşılık iki ' + i] });
const davetsiz403 = (r, ad) => { assert.equal(r.durum, 403, ad + ': 403 bekleniyordu, geldi ' + r.durum + ' ' + r.metin.slice(0, 100)); assert.deepEqual(r.json, { hata: 'davetli_degil' }, ad); };

describe('A4 davet', () => {
  it('davetli=0: liste.php her yöntemde 403 davetli_degil', async () => {
    const s = await S(), t = s.belirtec('davet-yok');
    davetsiz403(await s.istek('GET', 'liste.php', { belirtec: t }), 'GET');
    davetsiz403(await s.istek('GET', 'liste.php', { belirtec: t, sorgu: { id: 1 } }), 'GET ?id');
    davetsiz403(await s.listeYayinla(t, 'ad', [OGE(1)]), 'POST');
    davetsiz403(await s.istek('DELETE', 'liste.php', { belirtec: t, sorgu: { id: 1 } }), 'DELETE');
    davetsiz403(await s.istek('PUT', 'liste.php', { belirtec: t, json: {} }), 'PUT (405 değil 403: kimlikten sonra davet denetimi)');
    assert.equal(s.satirlar('SELECT COUNT(*) AS c FROM liste')[0].c, 0, '403 sonrası liste oluşmamalı');
    assert.equal(Number(s.satirlar('SELECT davetli FROM kullanici WHERE uid = ?', ['davet-yok'])[0].davetli), 0);
  });
  it('kimlik yoksa 401 (403 değil)', async () => {
    const s = await S();
    assert.equal((await s.istek('GET', 'liste.php')).durum, 401);
    assert.equal((await s.istek('POST', 'liste.php', { json: { ad: 'x', govde: [] } })).durum, 401);
  });
  it('davetli=1: boş liste, yayınlama, özet alanları, tek liste, yanıt biçimi', async () => {
    const s = await S();
    s.davetliAc('davet-a'); 
    const t = s.belirtec('davet-a', { email: 'sahip@ornek.invalid' });
    const bos = await s.listeler(t);
    assert.equal(bos.durum, 200); assert.deepEqual(bos.json, { listeler: [] });
    const p = await s.listeYayinla(t, 'Birinci liste', [OGE(1), OGE(2)]);
    assert.equal(p.durum, 201, p.metin); assert.ok(Number.isInteger(p.json.id) && p.json.id > 0); assert.deepEqual(Object.keys(p.json), ['id']);
    const l = await s.listeler(t);
    assert.equal(l.durum, 200);
    assert.deepEqual(l.json.listeler, [{ id: p.json.id, ad: 'Birinci liste', sahip_eposta: 'sahip@ornek.invalid', kelime_sayisi: 4, benim: true }]);
    const tek = await s.istek('GET', 'liste.php', { belirtec: t, sorgu: { id: p.json.id } });
    assert.equal(tek.durum, 200);
    assert.deepEqual(tek.json, { id: p.json.id, ad: 'Birinci liste', govde: [OGE(1), OGE(2)] });
    assert.match(String(tek.basliklar['content-type']), /application\/json;\s*charset=utf-8/i);
    assert.equal((await s.istek('GET', 'liste.php', { belirtec: t, sorgu: { id: 999999 } })).durum, 404, 'olmayan id 404');
  });
  it('bayrak her istekte okunur: kapatınca 403, açınca 200; durum.php davetten bağımsız', async () => {
    const s = await S(), t = s.belirtec('davet-a');
    s.davetliAc('davet-a', 0);
    davetsiz403(await s.listeler(t), 'bayrak 0');
    assert.equal((await s.durumOku(t)).durum, 200, 'durum.php davetsiz de çalışır');
    s.davetliAc('davet-a', 1);
    assert.equal((await s.listeler(t)).durum, 200, 'bayrak 1 anında etkili');
  });
  it('başka davetli listeyi görür (benim=false) ama silemez; sahibi siler: kaybolur, ikinci silme 404', async () => {
    const s = await S();
    s.davetliAc('davet-b');
    const tA = s.belirtec('davet-a'), tB = s.belirtec('davet-b');
    const id = (await s.listeler(tA)).json.listeler[0].id;
    const b = (await s.listeler(tB)).json.listeler;
    assert.equal(b.length, 1); assert.equal(b[0].benim, false); assert.equal(b[0].kelime_sayisi, 4);
    assert.equal((await s.istek('GET', 'liste.php', { belirtec: tB, sorgu: { id } })).durum, 200, 'davetli başkasının yayınlanmış listesini alabilir');
    assert.equal((await s.istek('DELETE', 'liste.php', { belirtec: tB, sorgu: { id } })).durum, 404);
    const sil = await s.istek('DELETE', 'liste.php', { belirtec: tA, sorgu: { id } });
    assert.equal(sil.durum, 200); assert.deepEqual(sil.json, { ok: true });
    assert.deepEqual((await s.listeler(tB)).json, { listeler: [] }, 'kaldırılan liste yeni kişiler için görünmez');
    assert.equal((await s.istek('GET', 'liste.php', { belirtec: tB, sorgu: { id } })).durum, 404);
    assert.equal((await s.istek('DELETE', 'liste.php', { belirtec: tA, sorgu: { id } })).durum, 404, 'ikinci silme 404');
    assert.equal((await s.istek('DELETE', 'liste.php', { belirtec: tA })).durum, 404, 'id yok → 404');
  });
  it('doğrulama: ad 1-120 KARAKTER; öğe şeması; 422', async () => {
    const s = await S(), t = s.belirtec('davet-a');
    assert.equal((await s.listeYayinla(t, 'ç'.repeat(120), [OGE(1)])).durum, 201, '120 karakter (240 bayt) geçmeli');
    assert.equal((await s.listeYayinla(t, 'a', [OGE(1)])).durum, 201, '1 karakter geçmeli');
    for (const ad of ['', 'ç'.repeat(121), 'a'.repeat(121), 5, null]) {
      const r = await s.listeYayinla(t, ad, [OGE(1)]);
      assert.equal(r.durum, 422, 'ad ' + JSON.stringify(ad).slice(0, 20) + ' → 422'); assert.deepEqual(r.json, { hata: 'govde' });
    }
    const kotuGovde = {
      'dizi değil': { id: 'g', t: 1, o: [] }, 'metin': 'abc', 'öğe nesne değil': ['x'], 'id yok': [{ t: 1, o: [] }], 'id sayı': [{ id: 5, t: 1, o: [] }], 't metin': [{ id: 'g', t: '1', o: [] }],
      'o yok': [{ id: 'g', t: 1 }], 'o dizi değil': [{ id: 'g', t: 1, o: 'a\tb' }], 'o içinde sayı': [{ id: 'g', t: 1, o: [5] }], 'fazla anahtar': [{ id: 'g', t: 1, o: [], ek: 1 }]
    };
    for (const [ad, g] of Object.entries(kotuGovde)) {
      const r = await s.listeYayinla(t, 'x', g);
      assert.equal(r.durum, 422, ad + ' → 422'); assert.deepEqual(r.json, { hata: 'govde' }, ad);
    }
    assert.equal((await s.listeYayinla(t, 'x', undefined)).durum, 422, 'govde yok');
  });
  it('boyut: 1 MiB üstü serileşmiş govde 413; altı 201', async () => {
    const s = await S(), t = s.belirtec('davet-a');
    const buyukOge = (kb) => ({ id: 'g', t: 1, o: ['k\t' + 'v'.repeat(kb * 1024)] });
    const ok = await s.listeYayinla(t, 'orta', [buyukOge(900)]);
    assert.equal(ok.durum, 201, '~900 KiB kabul: ' + ok.metin.slice(0, 100));
    const buyuk = await s.listeYayinla(t, 'buyuk', [buyukOge(1200)]);
    assert.equal(buyuk.durum, 413, '~1.2 MiB reddedilmeli: ' + buyuk.metin.slice(0, 100)); assert.deepEqual(buyuk.json, { hata: 'buyuk' });
  });
  it('liste yazmaları durum belgesine dokunmaz', async () => {
    const s = await S();
    assert.deepEqual((await s.durumOku(s.belirtec('davet-a'))).json, { surum: 0, govde: null });
  });
  it('yöntem: durum.php POST/DELETE 405; liste.php PATCH 405 (davetli)', async () => {
    const s = await S(), t = s.belirtec('davet-a');
    assert.equal((await s.istek('POST', 'durum.php', { belirtec: t, json: {} })).durum, 405);
    assert.equal((await s.istek('DELETE', 'durum.php', { belirtec: t })).durum, 405);
    assert.equal((await s.istek('PATCH', 'liste.php', { belirtec: t, json: {} })).durum, 405);
  });
});
