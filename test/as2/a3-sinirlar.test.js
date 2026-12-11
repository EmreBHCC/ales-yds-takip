/* KAPI A3: sınırlar (sözleşme 1.3). Çalıştır: node --test test/as2/a3-sinirlar.test.js
   Ölçülen (gerçek php -S, test_zaman sabit): `govde` metni TAM 3145728 bayt → 200; +1 bayt → 413 {"hata":"buyuk"}; aynı dakikada 30. yazma 200, 31. yazma 429 {"hata":"hiz"} + Retry-After;
   reddedilen yazma (400/413/409) da sayılır; hız sınırı diğer kontrollerden ÖNCE (31. istek geçersiz gövdeli bile olsa 429); okuma (GET) sayılmaz; liste POST/DELETE aynı sayaca girer;
   yeni dakikada yeniden izin; eski beklenen_surum → 409 {"hata":"surum","surum":N,"govde":<güncel metin>}; geçersiz/JSON olmayan govde → 400 {"hata":"govde"}.
   Sınırlar test/hedefler-as2.json'dan okunur (donmuş hedefler; testte sabit yazılmaz).
   NEDEN ±1 bayt: sınır hatası (>= yerine >) yalnız tam sınırda görünür. */
'use strict';
const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const Y = import('./yardimci.mjs');

let sp = null;
const S = () => (sp || (sp = Y.then((y) => y.sunucuBaslat())));
after(async () => { if (sp) { try { await (await sp).kapat(); } catch (e) { /* kapalı */ } } });
const kucuk = (n) => JSON.stringify({ v: 1, n });

describe('A3 sinirlar', () => {
  it('hedefler-as2.json değerleri beklenen (3145728 bayt, 30 yazma/dk)', async () => {
    const y = await Y;
    assert.equal(y.BOYUT_UST(), 3145728); assert.equal(y.YAZMA_UST(), 30);
  });
  it('tam sınır: 3145728 baytlık govde 200', async () => {
    const s = await S(), y = await Y;
    const m = y.durumMetniBayt(y.BOYUT_UST());
    assert.equal(Buffer.byteLength(m, 'utf8'), 3145728);
    const r = await s.durumYaz(s.belirtec('sinir-1'), 0, m);
    assert.equal(r.durum, 200, 'tam sınır kabul edilmeli: ' + r.metin.slice(0, 100)); assert.deepEqual(r.json, { surum: 1 });
    const g = await s.durumOku(s.belirtec('sinir-1'));
    assert.equal(g.json.govde.length, 3145728, 'yazılan metin bozulmadan dönmeli');
  });
  it('sınırın 1 bayt üstü: 413 {"hata":"buyuk"}; kayıt değişmez', async () => {
    const s = await S(), y = await Y;
    const r = await s.durumYaz(s.belirtec('sinir-2'), 0, y.durumMetniBayt(y.BOYUT_UST() + 1));
    assert.equal(r.durum, 413, 'beklenen 413, geldi ' + r.durum + ' ' + r.metin.slice(0, 100)); assert.deepEqual(r.json, { hata: 'buyuk' });
    assert.equal(s.satirlar('SELECT COUNT(*) AS c FROM durum WHERE uid = ?', ['sinir-2'])[0].c, 0, '413 sonrası satır oluşmamalı');
  });
  it('çok büyük istek gövdesi (sınır + 8192 üstü) 413', async () => {
    const s = await S(), y = await Y;
    const r = await s.durumYaz(s.belirtec('sinir-3'), 0, y.durumMetniBayt(y.BOYUT_UST() + 20000));
    assert.equal(r.durum, 413); assert.deepEqual(r.json, { hata: 'buyuk' });
  });
  it('30. yazma 200, 31. yazma 429 + Retry-After; 32. de 429; GET sayılmaz; yeni dakikada yeniden izin', async () => {
    const s = await S(), y = await Y, t = s.belirtec('hiz-1');
    let surum = 0;
    for (let i = 1; i <= y.YAZMA_UST(); i++) {
      const r = await s.durumYaz(t, surum, kucuk(i));
      assert.equal(r.durum, 200, i + '. yazma 200 olmalı: ' + r.metin.slice(0, 100)); surum = r.json.surum;
    }
    const otuzbir = await s.durumYaz(t, surum, kucuk(31));
    assert.equal(otuzbir.durum, 429, '31. yazma'); assert.deepEqual(otuzbir.json, { hata: 'hiz' });
    assert.ok(Number(otuzbir.basliklar['retry-after']) > 0, 'Retry-After sayı olmalı: ' + otuzbir.basliklar['retry-after']);
    assert.equal((await s.durumYaz(t, surum, kucuk(32))).durum, 429, 'reddedilen yazma da sayılır; 32. de 429');
    assert.equal((await s.durumOku(t)).durum, 200, 'okuma hız sınırına takılmaz');
    s.zamanAyarla(s.zaman() + 60);
    const yeni = await s.durumYaz(t, surum, kucuk(33));
    assert.equal(yeni.durum, 200, 'yeni dakikada yazma yeniden serbest: ' + yeni.metin.slice(0, 100));
    s.zamanAyarla(s.zaman() - 60 + 3600);
  });
  it('hız sınırı diğer kontrollerden ÖNCE: 30 istek sonrası geçersiz gövdeli 31. istek 400 değil 429; kimliksiz istek sayaç yemez', async () => {
    const s = await S(), y = await Y, t = s.belirtec('hiz-2');
    for (let i = 0; i < 100; i++) assert.equal((await s.istek('PUT', 'durum.php', { json: { beklenen_surum: 0, govde: '{}' } })).durum, 401); // 401'ler sayılmaz
    for (let i = 1; i <= y.YAZMA_UST(); i++) { const r = await s.durumYaz(t, 0, 'JSON-DEĞİL'); assert.equal(r.durum, 400, i + '. istek geçersiz gövde: 400 (ve sayılır)'); assert.deepEqual(r.json, { hata: 'govde' }); }
    const r = await s.durumYaz(t, 0, 'JSON-DEĞİL');
    assert.equal(r.durum, 429, 'reddedilen (400) yazmalar da sayıldı: 31. istek 429');
  });
  it('yeni dakika penceresi ve sayaç temizliği: yazma_sayaci eski dakikaları tutmaz', async () => {
    const s = await S(), t = s.belirtec('hiz-3');
    assert.equal((await s.durumYaz(t, 0, kucuk(1))).durum, 200); /* eski dakikada bir satır oluşur */
    const eskiDakika = Math.floor(s.zaman() / 60);
    assert.ok(s.satirlar('SELECT dakika FROM yazma_sayaci WHERE uid = ?', ['hiz-3']).some((x) => Number(x.dakika) === eskiDakika), 'yazma_sayaci kullanılmalı: dakika = floor(şimdi/60)');
    s.zamanAyarla(s.zaman() + 7200);
    const t2 = s.belirtec('hiz-3'); /* belirteç yeni saate göre */
    assert.equal((await s.durumYaz(t2, 1, kucuk(2))).durum, 200);
    assert.equal((await s.durumYaz(t2, 2, kucuk(3))).durum, 200);
    const satirlar = s.satirlar('SELECT dakika, sayi FROM yazma_sayaci WHERE uid = ?', ['hiz-3']);
    assert.ok(satirlar.every((x) => Number(x.dakika) > eskiDakika), 'bu kullanıcının eski dakikaları her yazmada silinmeli: ' + JSON.stringify(satirlar));
    assert.equal(satirlar.length, 1); assert.equal(Number(satirlar[0].sayi), 2, 'yeni pencerede sayı 1\'den başlar (2 yazma = 2)');
  });
  it('eski beklenen_surum 409 + güncel belge; ileri sürüm de 409; doğru sürüm 200', async () => {
    const s = await S(), t = s.belirtec('surum-1');
    const a = await s.durumYaz(t, 0, kucuk('bir')); assert.deepEqual(a.json, { surum: 1 });
    const b = await s.durumYaz(t, 1, kucuk('iki')); assert.deepEqual(b.json, { surum: 2 });
    const eski = await s.durumYaz(t, 1, kucuk('uc'));
    assert.equal(eski.durum, 409);
    assert.deepEqual(eski.json, { hata: 'surum', surum: 2, govde: kucuk('iki') }, '409 güncel {surum, govde} taşımalı');
    const ileri = await s.durumYaz(t, 9, kucuk('dort'));
    assert.equal(ileri.durum, 409); assert.equal(ileri.json.surum, 2);
    const sifir = await s.durumYaz(t, 0, kucuk('bes'));
    assert.equal(sifir.durum, 409, 'kayıt varken beklenen_surum 0 çakışmadır');
    assert.deepEqual((await s.durumOku(t)).json, { surum: 2, govde: kucuk('iki') }, '409 sonrası kayıt değişmedi');
  });
  it('govde geçersiz: metin değil / JSON olmayan metin → 400 {"hata":"govde"}; geçerli JSON metni (dizi, sayı) kabul', async () => {
    const s = await S();
    let n = 0;
    for (const kotu of [{ sayi: 5 }, { nesne: { a: 1 } }, { dizi: [1] }, null, 'metin {', '{"a":', '']) {
      const t = s.belirtec('govde-' + (n++));
      const r = await s.istek('PUT', 'durum.php', { belirtec: t, json: { beklenen_surum: 0, govde: kotu } });
      assert.equal(r.durum, 400, JSON.stringify(kotu) + ' → 400'); assert.deepEqual(r.json, { hata: 'govde' });
    }
    let k = 0;
    for (const iyi of ['[1,2]', '123', '"x"', '{"v":1}']) {
      const r = await s.durumYaz(s.belirtec('govde-iyi-' + (k++)), 0, iyi);
      assert.equal(r.durum, 200, iyi + ' geçerli JSON metni: ' + r.metin.slice(0, 100));
    }
  });
  it('liste POST/DELETE aynı yazma sayacına girer (davetli kullanıcı, 15 PUT + 14 POST + 1 DELETE = 30, sonraki 429)', async () => {
    const s = await S(), t = s.belirtec('hiz-liste');
    s.davetliAc('hiz-liste');
    let surum = 0, id = null;
    for (let i = 0; i < 15; i++) { const r = await s.durumYaz(t, surum, kucuk(i)); assert.equal(r.durum, 200); surum = r.json.surum; }
    for (let i = 0; i < 14; i++) { const r = await s.listeYayinla(t, 'l' + i, [{ id: 'g', t: 1, o: ['a\tb'] }]); assert.equal(r.durum, 201, r.metin); id = r.json.id; }
    const sil = await s.istek('DELETE', 'liste.php', { belirtec: t, sorgu: { id } });
    assert.equal(sil.durum, 200, '30. yazma (DELETE) geçmeli: ' + sil.metin);
    assert.equal((await s.durumYaz(t, surum, kucuk('x'))).durum, 429, 'liste yazmaları da sayıldı');
    assert.equal((await s.listeYayinla(t, 'son', [])).durum, 429);
  });
});
