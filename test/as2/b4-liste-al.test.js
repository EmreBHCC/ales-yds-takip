/* KAPI B4: davetli kullanıcı bir listeyi alır (Logic.listeyiHavuzaEkle + gerçek sunucu). Çalıştır: node --test test/as2/b4-liste-al.test.js
   Ölçülen: listeyiHavuzaEkle(durum, govde, simdi) → {durum, eklenen, atlanan}: zaten bir kartta ya da havuzda olan kelime (havuzAnahtar = kırpılmış+küçük harf) eklenmez ve sayılır (atlanan);
   kalanlar TEK yeni gruba girer (id = t.toString(36), t = simdi; mevcut bir grubun t'si >= simdi ise max+1'e kayar); guncel yükselir; girdi değişmez;
   ikinci kez aynı liste eklenirse eklenen=0 (idempotent); sonuç durumDogrula'dan geçer. Uçtan uca: sahip listeyi yayınlar (listeGovdesi), davetli listeyi sunucudan alır ve havuza ekler,
   davetsiz üçüncü kişi listeyi alamaz (403).
   NEDEN: "listeyi al" tekrarlandığında çift kelime ve çift grup yaratmamalı; kişisel ilerlemeyi (kutu) bozmamalı. */
'use strict';
const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const Y = import('./yardimci.mjs');

let sp = null;
const S = () => (sp || (sp = Y.then((y) => y.sunucuBaslat())));
after(async () => { if (sp) { try { await (await sp).kapat(); } catch (e) { /* kapalı */ } } });
const kart = (en, tr, guncel) => ({ id: 'h-' + en, en, tr, ornek: '', kutu: 2, sonraki: '2026-12-20', giris: '2026-12-01', guncel });
const govde = (...ciftler) => [{ id: 'kaynak-1', t: 1700000000000, o: ciftler.map(([a, b]) => a + '\t' + b) }];
const havuzOgeleri = (d) => [].concat(...(d.havuz || []).filter((g) => !g.iptal).map((g) => g.o));

describe('B4 liste-al', () => {
  it('kartta ya da havuzda olan atlanır, kalanlar tek yeni grupta; sayılar doğru', async () => {
    const y = await Y, fx = y.fixture(), L = y.mantik(), ekle = y.mantikFonksiyonu('listeyiHavuzaEkle');
    const durum = fx.durumBos({ kelime: [kart('apple', 'elma', 50)], havuz: [{ id: 'eski', t: 1000, o: ['Banana\tmuz'] }], guncel: 50 });
    const once = JSON.stringify(durum);
    const r = ekle(durum, govde(['apple', 'elma'], ['BANANA ', 'muz'], ['cherry', 'kiraz'], ['date', 'hurma']), 5000);
    assert.equal(JSON.stringify(durum), once, 'girdi değişmemeli');
    assert.equal(r.eklenen, 2); assert.equal(r.atlanan, 2);
    const yeni = r.durum.havuz.filter((g) => g.id !== 'eski');
    assert.equal(yeni.length, 1, 'kalanlar tek yeni grup');
    assert.equal(yeni[0].t, 5000); assert.equal(yeni[0].id, (5000).toString(36));
    assert.deepEqual(yeni[0].o, ['cherry\tkiraz', 'date\thurma']);
    assert.ok(r.durum.guncel >= 5000 || r.durum.guncel > 50, 'guncel yükselmeli: ' + r.durum.guncel);
    assert.deepEqual(r.durum.kelime, durum.kelime, 'mevcut kartlar (kutu/sonraki dahil) aynen korunur');
    assert.deepEqual(r.durum.havuz.find((g) => g.id === 'eski'), durum.havuz[0], 'mevcut grup aynen korunur');
    assert.ok(L.durumDogrula(r.durum), 'sonuç geçerli durum olmalı (durumDogrula null döndü)');
  });
  it('ikinci ekleme: eklenen=0; yeni grup açılmaz', async () => {
    const y = await Y, fx = y.fixture(), ekle = y.mantikFonksiyonu('listeyiHavuzaEkle');
    const g = govde(['cherry', 'kiraz'], ['date', 'hurma']);
    const bir = ekle(fx.durumBos(), g, 7000);
    assert.equal(bir.eklenen, 2); assert.equal(bir.atlanan, 0);
    const iki = ekle(bir.durum, g, 8000);
    assert.equal(iki.eklenen, 0); assert.equal(iki.atlanan, 2);
    assert.equal(iki.durum.havuz.length, bir.durum.havuz.length, 'ikinci ekleme grup eklemez');
    assert.deepEqual(havuzOgeleri(iki.durum), havuzOgeleri(bir.durum));
  });
  it('grup kimliği/zaman kuralı: mevcut grubun t\'si >= simdi ise max+1; aynı t iki kez çakışmaz', async () => {
    const y = await Y, fx = y.fixture(), ekle = y.mantikFonksiyonu('listeyiHavuzaEkle');
    const durum = fx.durumBos({ havuz: [{ id: (9000).toString(36), t: 9000, o: ['x\ty'] }] });
    const r = ekle(durum, govde(['yeniler', 'yeni']), 5000);
    const yeni = r.durum.havuz.find((g) => g.o.includes('yeniler\tyeni'));
    assert.equal(yeni.t, 9001); assert.equal(yeni.id, (9001).toString(36));
    assert.equal(new Set(r.durum.havuz.map((g) => g.id)).size, r.durum.havuz.length, 'grup kimlikleri benzersiz');
  });
  it('tamamı zaten var: eklenen=0, hiçbir şey değişmez; boş liste hatasız', async () => {
    const y = await Y, fx = y.fixture(), ekle = y.mantikFonksiyonu('listeyiHavuzaEkle');
    const durum = fx.durumBos({ kelime: [kart('apple', 'elma', 50)], guncel: 50 });
    const r = ekle(durum, govde(['apple', 'elma']), 5000);
    assert.equal(r.eklenen, 0); assert.equal(r.atlanan, 1);
    assert.deepEqual(r.durum.havuz || [], durum.havuz || []);
    const bos = ekle(durum, [], 5000);
    assert.equal(bos.eklenen, 0);
  });
  it('uçtan uca: sahip yayınlar, davetli listeyi sunucudan alır ve havuza ekler; ikinci alış 0; davetsiz 403', async () => {
    const s = await S(), y = await Y, fx = y.fixture();
    s.davetliAc('liste-sahip'); s.davetliAc('liste-alici');
    const sahipDurum = fx.durumBos({ havuz: [Object.assign(fx.havuzGrubu(5000, 0, 5), { kutu: 4, sonraki: '2027-01-01' })] });
    const yayin = await s.listeYayinla(s.belirtec('liste-sahip'), 'Sahibin listesi', y.mantikFonksiyonu('listeGovdesi')(sahipDurum));
    assert.equal(yayin.durum, 201, yayin.metin);
    const tA = s.belirtec('liste-alici');
    const l = (await s.listeler(tA)).json.listeler;
    assert.equal(l.length, 1); assert.equal(l[0].benim, false);
    const tek = await s.istek('GET', 'liste.php', { belirtec: tA, sorgu: { id: l[0].id } });
    assert.equal(tek.durum, 200);
    const mevcut = fx.durumBos({ kelime: [kart(sahipDurum.havuz[0].o[0].split('\t')[0], 'zaten var', 10)], guncel: 10 });
    const ekle = y.mantikFonksiyonu('listeyiHavuzaEkle');
    const r1 = ekle(mevcut, tek.json.govde, 9000);
    assert.equal(r1.eklenen, 4); assert.equal(r1.atlanan, 1, 'alıcıda zaten kart olan kelime atlanır');
    const r2 = ekle(r1.durum, tek.json.govde, 9500);
    assert.equal(r2.eklenen, 0, 'ikinci alış hiçbir şey eklemez');
    r1.durum.havuz.forEach((g) => assert.ok(!('kutu' in g) && !('sonraki' in g) && !('son' in g), 'sahibin kişisel alanları alıcıya geçmez'));
    const davetsiz = await s.istek('GET', 'liste.php', { belirtec: s.belirtec('liste-davetsiz'), sorgu: { id: l[0].id } });
    assert.equal(davetsiz.durum, 403); assert.ok(!davetsiz.metin.includes('kaynak'), 'davetsize içerik sızmaz');
  });
});
