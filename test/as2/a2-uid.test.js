/* KAPI A2: uid yalnız belirteçten (sözleşme 1.2). Çalıştır: node --test test/as2/a2-uid.test.js
   Ölçülen (gerçek php -S + SQLite): gövdedeki/sorgudaki/başlıktaki `uid` ve benzer alanlar yok sayılır; A kullanıcısı B'nin durum satırını okuyamaz, üzerine yazamaz (veritabanından doğrulanır);
   B'nin listesini A silemez (404, yayında kalır); liste oluştururken gövdedeki `sahip_uid` yok sayılır; sub alanındaki SQL kaçışı yalnız kendi kullanıcısını doğurur (hazırlanmış ifade).
   NEDEN: yanıt gövdesine bakmak yetmez (yanlış kişiye yazma sessiz olur): her yazmadan sonra B'nin satırı ve sahiplik veritabanından okunur. */
'use strict';
const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const Y = import('./yardimci.mjs');

let sp = null;
const S = () => (sp || (sp = Y.then((y) => y.sunucuBaslat())));
after(async () => { if (sp) { try { await (await sp).kapat(); } catch (e) { /* kapalı */ } } });
const metin = (n) => JSON.stringify({ v: 1, isaret: n });

describe('A2 uid', () => {
  it('B yazar; A, B yokmuş gibi kendi (boş) belgesini görür, B\'nin belgesini okuyamaz', async () => {
    const s = await S();
    const tA = s.belirtec('kul-a'), tB = s.belirtec('kul-b');
    const w = await s.durumYaz(tB, 0, metin('B-GIZLI'));
    assert.equal(w.durum, 200); assert.deepEqual(w.json, { surum: 1 });
    const g = await s.durumOku(tA);
    assert.deepEqual(g.json, { surum: 0, govde: null }, 'A, B\'nin verisini görmemeli');
    assert.ok(!g.metin.includes('B-GIZLI'));
  });
  it('sorguda/gövdede/başlıkta uid yok sayılır (okuma)', async () => {
    const s = await S();
    const tA = s.belirtec('kul-a');
    const girisler = [
      ['sorgu uid', 'durum.php', { sorgu: { uid: 'kul-b' } }],
      ['sorgu sub+user', 'durum.php', { sorgu: { sub: 'kul-b', user: 'kul-b', kullanici: 'kul-b' } }],
      ['sorgu uid[]', 'durum.php?uid[]=kul-b', {}],
      ['başlık X-Uid', 'durum.php', { basliklar: { 'X-Uid': 'kul-b', 'X-User-Id': 'kul-b', 'X-Forwarded-User': 'kul-b' } }],
      ['GET gövdesinde uid', 'durum.php', { json: { uid: 'kul-b' } }]
    ];
    for (const [ad, uc, o] of girisler) {
      const r = await s.istek('GET', uc, Object.assign({ belirtec: tA }, o));
      assert.equal(r.durum, 200, ad);
      assert.deepEqual(r.json, { surum: 0, govde: null }, ad + ': A kendi (boş) belgesini görmeli');
      assert.ok(!r.metin.includes('B-GIZLI'), ad + ': B\'nin verisi sızdı');
    }
  });
  it('PUT: gövdedeki/sorgudaki uid yok sayılır; yazma A\'nın satırına gider, B\'ninki değişmez', async () => {
    const s = await S();
    const tA = s.belirtec('kul-a');
    const onceki = s.satirlar('SELECT surum, govde FROM durum WHERE uid = ?', ['kul-b']);
    assert.equal(onceki.length, 1);
    const varyantlar = [
      ['gövde uid', { json: { beklenen_surum: 0, govde: metin('A-1'), uid: 'kul-b' } }, null],
      ['gövde sub', { json: { beklenen_surum: 1, govde: metin('A-2'), sub: 'kul-b', kullanici: 'kul-b' } }, null],
      ['sorgu uid', { json: { beklenen_surum: 2, govde: metin('A-3') }, sorgu: { uid: 'kul-b' } }, null],
      ['başlık X-Uid', { json: { beklenen_surum: 3, govde: metin('A-4') }, basliklar: { 'X-Uid': 'kul-b' } }, null]
    ];
    for (const [ad, o] of varyantlar.map((v) => [v[0], v[1]])) {
      const r = await s.istek('PUT', 'durum.php', Object.assign({ belirtec: tA }, o));
      assert.equal(r.durum, 200, ad + ': ' + r.metin.slice(0, 120));
    }
    const a = s.satirlar('SELECT surum, govde FROM durum WHERE uid = ?', ['kul-a']);
    assert.equal(a.length, 1); assert.equal(a[0].surum, 4); assert.ok(a[0].govde.includes('A-4'));
    assert.deepEqual(s.satirlar('SELECT surum, govde FROM durum WHERE uid = ?', ['kul-b']), onceki, 'B\'nin satırı değişmemeli');
    assert.equal(s.satirlar('SELECT COUNT(*) AS c FROM durum')[0].c, 2, 'yalnız iki kullanıcı, iki satır');
  });
  it('B\'nin sürümüyle A olarak PUT edince B\'nin sürümü değil A\'nınki geçerlidir (409 A\'nın belgesini verir)', async () => {
    const s = await S();
    const r = await s.durumYaz(s.belirtec('kul-a'), 1, metin('x'), { uid: 'kul-b' });
    assert.equal(r.durum, 409);
    assert.equal(r.json.surum, 4); assert.ok(r.json.govde.includes('A-4')); assert.ok(!r.metin.includes('B-GIZLI'));
  });
  it('sub içindeki SQL kaçışı yalnız kendi kullanıcısını doğurur (hazırlanmış ifade); başkasına erişmez', async () => {
    const s = await S();
    const kotu = "x' OR '1'='1";
    const r = await s.durumOku(s.belirtec(kotu));
    assert.equal(r.durum, 200); assert.deepEqual(r.json, { surum: 0, govde: null });
    assert.equal((await s.durumYaz(s.belirtec(kotu), 0, metin('ENJ'))).durum, 200);
    assert.equal(s.satirlar('SELECT surum FROM durum WHERE uid = ?', ['kul-b'])[0].surum, 1, 'B etkilenmemeli');
    assert.equal(s.satirlar('SELECT COUNT(*) AS c FROM kullanici WHERE uid = ?', [kotu])[0].c, 1);
  });
  it('liste: A\'nın listesini B silemez (404, yayında kalır); sahibi siler; gövdedeki sahip_uid yok sayılır', async () => {
    const s = await S();
    s.davetliAc('kul-a'); s.davetliAc('kul-b');
    const tA = s.belirtec('kul-a'), tB = s.belirtec('kul-b');
    const o = await s.listeYayinla(tA, 'A listesi', [{ id: 'g1', t: 1, o: ['kelime\tkarşılık'] }], { sahip_uid: 'kul-b', uid: 'kul-b' });
    assert.equal(o.durum, 201, o.metin);
    const id = o.json.id;
    assert.equal(s.satirlar('SELECT sahip_uid FROM liste WHERE id = ?', [id])[0].sahip_uid, 'kul-a', 'sahip belirteçten gelmeli, gövdeden değil');
    const sil = await s.istek('DELETE', 'liste.php', { belirtec: tB, sorgu: { id } });
    assert.equal(sil.durum, 404);
    assert.equal(Number(s.satirlar('SELECT yayinda FROM liste WHERE id = ?', [id])[0].yayinda), 1, 'B A\'nın listesini kaldıramaz');
    const sil2 = await s.istek('DELETE', 'liste.php', { belirtec: tB, sorgu: { id, uid: 'kul-a', sahip_uid: 'kul-a' } });
    assert.equal(sil2.durum, 404);
    const goruntu = await s.listeler(tB);
    const e = goruntu.json.listeler.find((x) => x.id === id);
    assert.ok(e && e.benim === false, 'B için benim=false');
    assert.equal((await s.listeler(tA)).json.listeler.find((x) => x.id === id).benim, true);
    const ok = await s.istek('DELETE', 'liste.php', { belirtec: tA, sorgu: { id } });
    assert.equal(ok.durum, 200); assert.deepEqual(ok.json, { ok: true });
    assert.equal(Number(s.satirlar('SELECT yayinda FROM liste WHERE id = ?', [id])[0].yayinda), 0);
  });
});
