/* KAPI A5: paylaşılan listede kişisel alan yok (sözleşme 1.4 ve 2.2). Çalıştır: node --test test/as2/a5-liste-gizlilik.test.js
   Ölçülen: (istemci) Logic.listeGovdesi(durum, grupIdleri?): iptal gruplar dışarıda, yalnız {id,t,o} anahtarları (fixture gruplara kutu/sonraki/son ve başka anahtarlar KASITLI eklendi),
   o yalnız geçerli havuz öğeleri, grupIdleri süzer, girdi değişmez, sonuç JSON'unda kutu/sonraki/son anahtarı hiçbir derinlikte yok.
   (sunucu) liste.php POST: gövdenin HERHANGİ bir yerinde (öğe üstü, iç içe nesne, dizi içinde) kutu/sonraki/son anahtarı → 422 {"hata":"kisisel_alan"}; başka fazla anahtar → 422 {"hata":"govde"};
   değer olarak "kutu" geçen metin (anahtar değil) reddedilmez; kabul edilen listede kişisel alan hiç saklanmaz ve GET'te dönmez.
   NEDEN: istemci süzmesi tek başına yetmez (başka istemci/elle istek), sunucu da reddetmeli; ama sadece anahtar adı reddedilmeli, değer değil (yanlış alarm = geçerli kelime reddi). */
'use strict';
const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const Y = import('./yardimci.mjs');

let sp = null;
const S = () => (sp || (sp = Y.then((y) => y.sunucuBaslat())));
after(async () => { if (sp) { try { await (await sp).kapat(); } catch (e) { /* kapalı */ } } });

const anahtarlariTopla = (x, kume) => { kume = kume || new Set(); if (Array.isArray(x)) x.forEach((e) => anahtarlariTopla(e, kume)); else if (x && typeof x === 'object') Object.keys(x).forEach((k) => { kume.add(k); anahtarlariTopla(x[k], kume); }); return kume; };

describe('A5 liste-gizlilik', () => {
  it('Logic.listeGovdesi: yalnız {id,t,o}; kutu/sonraki/son ve fazla anahtar atılır; iptal grup yok; geçersiz öğe yok', async () => {
    const y = await Y, fx = y.fixture(), listeGovdesi = y.mantikFonksiyonu('listeGovdesi');
    const g1 = Object.assign(fx.havuzGrubu(5000, 0, 4), { kutu: 3, sonraki: '2026-12-20', son: '2026-12-10', ilerleme: { a: 1 }, ad: 'özel ad' });
    const g2 = Object.assign(fx.havuzGrubu(6000, 10, 3), { kutu: { ic: 1 }, not: 'kişisel' });
    const g3 = { id: 'iptalli', t: 7000, o: [], iptal: true, kutu: 1 };
    const g4 = Object.assign(fx.havuzGrubu(8000, 20, 2), { sonraki: 'x' });
    g4.o = g4.o.concat(['sekmesiz oge', 42, null, '\tkarşılıksız']);
    const durum = fx.durumBos({ havuz: [g1, g2, g3, g4], kelime: fx.kartlar(2) });
    const once = JSON.stringify(durum);
    const r = listeGovdesi(durum);
    assert.equal(JSON.stringify(durum), once, 'girdi değişmemeli');
    assert.ok(Array.isArray(r)); assert.deepEqual(r.map((g) => g.id), [g1.id, g2.id, g4.id], 'iptal grup dışarıda, sıra korunur');
    r.forEach((g) => assert.deepEqual(Object.keys(g).sort(), ['id', 'o', 't'], 'yalnız id,t,o: ' + Object.keys(g)));
    assert.deepEqual(r[0].o, g1.o); assert.deepEqual(r[2].o, g4.o.slice(0, 2), 'geçersiz öğeler süzülür');
    const tum = anahtarlariTopla(r);
    ['kutu', 'sonraki', 'son', 'ilerleme', 'not', 'ad', 'iptal'].forEach((k) => assert.ok(!tum.has(k), k + ' sızdı'));
    assert.ok(!/"(kutu|sonraki|son)"\s*:/.test(JSON.stringify(r)));
    const secili = listeGovdesi(durum, [g2.id]);
    assert.deepEqual(secili.map((g) => g.id), [g2.id], 'grupIdleri yalnız onları seçer');
    assert.deepEqual(listeGovdesi(durum, []), [], 'boş seçim = boş liste');
    assert.deepEqual(listeGovdesi(fx.durumBos()), [], 'havuzsuz durum = boş liste');
    assert.deepEqual(listeGovdesi(durum, ['iptalli']), [], 'iptal grup seçilse de verilmez');
  });
  it('Logic.listeGovdesi çıktısı sunucuda kabul edilir (istemci-sunucu şeması aynı)', async () => {
    const s = await S(), y = await Y, fx = y.fixture();
    const durum = fx.durumBos({ havuz: [Object.assign(fx.havuzGrubu(5000, 0, 6), { kutu: 2, sonraki: 'x', son: 'y' })] });
    const govde = y.mantikFonksiyonu('listeGovdesi')(durum);
    s.davetliAc('gizl-a');
    const r = await s.listeYayinla(s.belirtec('gizl-a'), 'sızıntısız', govde);
    assert.equal(r.durum, 201, r.metin);
    const tek = await s.istek('GET', 'liste.php', { belirtec: s.belirtec('gizl-a'), sorgu: { id: r.json.id } });
    assert.deepEqual(tek.json.govde, govde);
  });
  it('sunucu: kutu/sonraki/son anahtarı her derinlikte 422 kisisel_alan', async () => {
    const s = await S(), t = s.belirtec('gizl-a');
    const temel = () => ({ id: 'g', t: 1, o: ['a\tb'] });
    const vakalar = {
      'öğe üstünde kutu': [Object.assign(temel(), { kutu: 1 })],
      'öğe üstünde sonraki': [Object.assign(temel(), { sonraki: '2026-12-20' })],
      'öğe üstünde son': [Object.assign(temel(), { son: '2026-12-01' })],
      'iç içe nesnede kutu': [Object.assign(temel(), { ek: { derin: { kutu: 1 } } })],
      'iç içe dizide sonraki': [Object.assign(temel(), { ek: [{ x: [{ sonraki: 'a' }] }] })],
      'ikinci öğede': [temel(), Object.assign(temel(), { son: 1 })],
      'o içinde nesne': [{ id: 'g', t: 1, o: [{ kutu: 1 }] }]
    };
    for (const [ad, g] of Object.entries(vakalar)) {
      const r = await s.listeYayinla(t, 'x', g);
      assert.equal(r.durum, 422, ad + ' → 422 (geldi ' + r.durum + ')');
      assert.deepEqual(r.json, { hata: 'kisisel_alan' }, ad);
    }
    assert.equal(s.satirlar('SELECT COUNT(*) AS c FROM liste')[0].c, 1, 'yalnız önceki geçerli liste kaydı var: reddedilenler yazılmadı');
  });
  it('sunucu: başka fazla anahtar 422 govde; DEĞER olarak kutu/son geçen metin reddedilmez ve saklanır', async () => {
    const s = await S(), t = s.belirtec('gizl-a');
    const fazla = await s.listeYayinla(t, 'x', [{ id: 'g', t: 1, o: ['a\tb'], baska: 1 }]);
    assert.equal(fazla.durum, 422); assert.deepEqual(fazla.json, { hata: 'govde' });
    const deger = await s.listeYayinla(t, 'kutu sonraki son', [{ id: 'kutu', t: 1, o: ['kutu\tson', 'sonraki\tkutu sonraki son'] }]);
    assert.equal(deger.durum, 201, 'anahtar değil değer: kabul edilmeli (' + deger.metin.slice(0, 100) + ')');
    const tek = await s.istek('GET', 'liste.php', { belirtec: t, sorgu: { id: deger.json.id } });
    assert.deepEqual(tek.json, { id: deger.json.id, ad: 'kutu sonraki son', govde: [{ id: 'kutu', t: 1, o: ['kutu\tson', 'sonraki\tkutu sonraki son'] }] });
  });
  it('saklanan ve dönen listede kişisel alan anahtarı yok', async () => {
    const s = await S(), t = s.belirtec('gizl-a');
    const hepsi = s.satirlar('SELECT govde FROM liste');
    assert.ok(hepsi.length >= 2);
    hepsi.forEach((x) => { const k = anahtarlariTopla(JSON.parse(x.govde)); ['kutu', 'sonraki', 'son'].forEach((a) => assert.ok(!k.has(a), 'veritabanında ' + a)); });
    const ozet = await s.listeler(t);
    ozet.json.listeler.forEach((l) => assert.deepEqual(Object.keys(l).sort(), ['ad', 'benim', 'id', 'kelime_sayisi', 'sahip_eposta']));
  });
});
