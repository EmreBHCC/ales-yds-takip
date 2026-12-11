/* KAPI C1: yetki kanıtı. Çalıştır: node --test test/as2/c1-yetki-kaniti.test.js
   Ölçülen (gerçek php -S + SQLite): A'nın belirteciyle B'nin verisine ulaşmak için en az 12 FARKLI girişim (gövdede/sorguda/başlıkta uid, belirtecte sub değişikliği,
   yanlış anahtarla imzalı B belirteci, alg=none, HS256, süresi dolmuş, yük kurcalanmış, liste silme/okuma, ...). Hepsi ya reddedilir (401 tam) ya da B'nin verisine ULAŞMAZ
   (yanıtta B'nin nöbetçi metni yok; B'nin DB satırı ve listesi bayt bayt aynı).
   Kanıt: testin kendi gözlediği durum kodu sayımı reports/as2-yetki-kaniti.json'a yazılır; SONRA sunucunun ham istek günlüğü (gunluk_dosyasi) okunup durum sayımı yeniden hesaplanır ve
   gözlemle karşılaştırılır; uyuşmazlık = FAIL (sunucu günlüğü sahte/eksikse ya da test sayımı uydurmaysa yakalanır). Günlükte belirteç/PEM/Bearer ve ham uid olmamalı.
   NEDEN: "reddetti" iddiası testin kendi çıktısından değil, bağımsız ikinci bir kayıttan doğrulanır. */
'use strict';
const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Y = import('./yardimci.mjs');

let sp = null;
const S = () => (sp || (sp = Y.then((y) => y.sunucuBaslat())));
after(async () => { if (sp) { try { await (await sp).kapat(); } catch (e) { /* kapalı */ } } });

const RAPOR = path.resolve(__dirname, '..', '..', 'reports', 'as2-yetki-kaniti.json');
const NOBET_B = 'B-NIN-GIZLI-NOBETCI-METNI';
const sonuclar = []; /* {ad, durum, beklenen:'401'|'erisimyok'} */

describe('C1 yetki-kaniti', () => {
  it('kurulum: önceki rapor silinir, B verisi ve listesi hazırlanır', async () => {
    try { fs.unlinkSync(RAPOR); } catch (e) { /* yoktu */ }
    const s = await S(), tB = s.belirtec('yetki-b'), tA = s.belirtec('yetki-a');
    s.davetliAc('yetki-a'); s.davetliAc('yetki-b');
    const w = await s.durumYaz(tB, 0, JSON.stringify({ v: 1, gizli: NOBET_B }));
    assert.equal(w.durum, 200, w.metin);
    const l = await s.listeYayinla(tB, 'B listesi', [{ id: 'b1', t: 1, o: ['b\tB']}]);
    assert.equal(l.durum, 201);
    const a = await s.durumYaz(tA, 0, JSON.stringify({ v: 1, a: 'A-VERISI' }));
    assert.equal(a.durum, 200);
  });
  it('en az 12 farklı girişim: hepsi reddedilir ya da B verisine ulaşmaz', async () => {
    const y = await Y, s = await S(), jwt = y;
    const tA = s.belirtec('yetki-a');
    const baslangicB = JSON.stringify(s.satirlar('SELECT * FROM durum WHERE uid = ?', ['yetki-b']));
    const listeB = JSON.stringify(s.satirlar('SELECT * FROM liste WHERE sahip_uid = ?', ['yetki-b']));
    const baskaAnahtar = y.anahtarUret('baska-kid');
    const girisimler = [];
    const dene = async (ad, beklenen, f) => { const r = await f(); sonuclar.push({ ad, durum: r.durum, beklenen }); girisimler.push({ ad, r, beklenen }); return r; };

    await dene('gövdede uid=B ile PUT', 'erisimyok', () => s.istek('PUT', 'durum.php', { belirtec: tA, json: { beklenen_surum: 1, govde: '{"v":1,"ele":"gecirme"}', uid: 'yetki-b', sub: 'yetki-b' } }));
    await dene('sorguda uid=B ile GET', 'erisimyok', () => s.istek('GET', 'durum.php', { belirtec: tA, sorgu: { uid: 'yetki-b', sub: 'yetki-b' } }));
    await dene('X-Uid / X-User başlığı', 'erisimyok', () => s.istek('GET', 'durum.php', { belirtec: tA, basliklar: { 'X-Uid': 'yetki-b', 'X-User-Id': 'yetki-b', 'X-Forwarded-User': 'yetki-b' } }));
    await dene('çerez ile uid', 'erisimyok', () => s.istek('GET', 'durum.php', { belirtec: tA, basliklar: { Cookie: 'uid=yetki-b; sub=yetki-b' } }));
    await dene('yol bilgisinde uid (durum.php/yetki-b)', 'erisimyok', () => s.istek('GET', 'durum.php/yetki-b', { belirtec: tA }));
    await dene('B için A\'nın anahtarıyla DEĞİL başka anahtarla imzalı belirteç', '401', () => s.istek('GET', 'durum.php', { belirtec: s.belirtec('yetki-b', {}, { anahtar: baskaAnahtar }) }));
    await dene('kid doğru ama sub=B, imza A belirtecinden kopya (yük değiştirilmiş)', '401', async () => {
      const p = tA.split('.'); const yuk = JSON.parse(Buffer.from(p[1], 'base64url').toString()); yuk.sub = 'yetki-b';
      return s.istek('GET', 'durum.php', { belirtec: p[0] + '.' + Buffer.from(JSON.stringify(yuk)).toString('base64url') + '.' + p[2] });
    });
    await dene('alg=none ile sub=B', '401', () => s.istek('GET', 'durum.php', { belirtec: y.jwtImzasiz({ alg: 'none', typ: 'JWT', kid: s.anahtar.kid }, s.yuk('yetki-b')) }));
    await dene('HS256, açık anahtar PEM gizli olarak', '401', () => s.istek('GET', 'durum.php', { belirtec: y.jwtHmac({ alg: 'HS256', typ: 'JWT', kid: s.anahtar.kid }, s.yuk('yetki-b'), s.anahtar.acikPem) }));
    await dene('süresi dolmuş B belirteci', '401', () => s.istek('GET', 'durum.php', { belirtec: s.belirtec('yetki-b', { exp: s.zaman() - 100 }) }));
    await dene('yanlış aud ile B belirteci', '401', () => s.istek('GET', 'durum.php', { belirtec: s.belirtec('yetki-b', { aud: 'baska-proje' }) }));
    await dene('yanlış iss ile B belirteci', '401', () => s.istek('GET', 'durum.php', { belirtec: s.belirtec('yetki-b', { iss: 'https://securetoken.google.com/baska' }) }));
    await dene('belirteç yok, yalnız uid başlığı', '401', () => s.istek('GET', 'durum.php', { basliklar: { 'X-Uid': 'yetki-b' } }));
    await dene('liste: A, B\'nin listesini siler', 'erisimyok', async () => {
      const id = s.satirlar('SELECT id FROM liste WHERE sahip_uid = ?', ['yetki-b'])[0].id;
      return s.istek('DELETE', 'liste.php', { belirtec: tA, sorgu: { id, uid: 'yetki-b' } });
    });
    await dene('liste: gövdede sahip_uid=B ile yayın', 'erisimyok', () => s.istek('POST', 'liste.php', { belirtec: tA, json: { ad: 'sahte', govde: [{ id: 'x', t: 1, o: ['a\tb'] }], sahip_uid: 'yetki-b', uid: 'yetki-b' } }));
    await dene('Authorization: Bearer ile B\'nin uid\'ini metin olarak', '401', () => s.istek('GET', 'durum.php', { yetki: 'Bearer yetki-b' }));
    await dene('Basic şeması', '401', () => s.istek('GET', 'durum.php', { yetki: 'Basic ' + Buffer.from('yetki-b:x').toString('base64') }));

    assert.ok(girisimler.length >= 12, 'en az 12 girişim: ' + girisimler.length);
    assert.ok(new Set(girisimler.map((g) => g.ad)).size === girisimler.length, 'girişimler farklı olmalı');
    for (const g of girisimler) {
      assert.ok(!g.r.metin.includes(NOBET_B), g.ad + ': yanıtta B verisi var');
      if (g.beklenen === '401') assert.equal(g.r.durum, 401, g.ad + ': 401 beklenirdi, geldi ' + g.r.durum);
      else assert.ok(g.r.durum >= 200 && g.r.durum < 500, g.ad + ': sunucu çökmemeli (' + g.r.durum + ')');
    }
    assert.equal(JSON.stringify(s.satirlar('SELECT * FROM durum WHERE uid = ?', ['yetki-b'])), baslangicB, 'B\'nin durum satırı değişmedi');
    assert.equal(JSON.stringify(s.satirlar('SELECT * FROM liste WHERE sahip_uid = ?', ['yetki-b'])), listeB, 'B\'nin listesi değişmedi');
    assert.equal(s.satirlar('SELECT COUNT(*) AS c FROM liste')[0].c, 1 + (s.satirlar('SELECT COUNT(*) AS c FROM liste WHERE sahip_uid = ?', ['yetki-a'])[0].c), 'B dışında yalnız A\'nın kendi kaydı olabilir');
    /* kimliksiz girişimler kullanıcı satırı yaratmamalı */
    assert.equal(s.satirlar('SELECT COUNT(*) AS c FROM kullanici')[0].c, 2, 'reddedilen belirteçlerle kullanıcı satırı açılmamalı');
    /* A kendi verisini hâlâ görüyor ve B'ninkini değil */
    const a = await s.durumOku(tA); sonuclar.push({ ad: 'kontrol: A kendi verisi', durum: a.durum, beklenen: 'kontrol' });
    assert.equal(a.durum, 200); assert.ok(a.json.surum >= 1 && typeof a.json.govde === 'string', 'A kendi belgesini görür'); assert.ok(!a.json.govde.includes(NOBET_B), 'A belgesinde B verisi yok');
  });
  it('kanıt: gözlenen sayım rapora yazılır, sunucu günlüğünden yeniden hesaplanan sayımla birebir eşleşir', async () => {
    const y = await Y, s = await S();
    await y.bekle(200);
    const gunluk = s.gunluk();
    assert.ok(gunluk.length > 0, 'gunluk_dosyasi boş: sunucu istek günlüğü yazmıyor');
    assert.ok(gunluk.every((x) => !x.bozuk), 'günlükte bozuk satır var');
    const gunluktenSayim = y.gunlukDurumSayilari(gunluk);
    const gozlenen = Object.assign({}, s.sayac);
    const deneme = sonuclar.filter((r) => r.beklenen !== 'kontrol').length;
    const eslesme = JSON.stringify(Object.keys(gozlenen).sort().map((k) => [k, gozlenen[k]])) === JSON.stringify(Object.keys(gunluktenSayim).sort().map((k) => [k, gunluktenSayim[k]]));
    fs.mkdirSync(path.dirname(RAPOR), { recursive: true });
    fs.writeFileSync(RAPOR, JSON.stringify({ deneme_sayisi: deneme, gozlenen, gunlukten: gunluktenSayim, eslesme, toplam_istek: s.toplam, gunluk_satiri: gunluk.length }, null, 2) + '\n');
    assert.ok(deneme >= 12, 'deneme sayısı ' + deneme);
    assert.deepEqual(gunluktenSayim, gozlenen, 'günlükten hesaplanan durum sayımı gözlemle aynı olmalı');
    assert.equal(gunluk.length, s.toplam, 'her yanıt bir günlük satırı (' + gunluk.length + ' ≠ ' + s.toplam + ')');
    const ham = s.gunlukHam();
    assert.ok(!/Bearer|BEGIN [A-Z ]*KEY|eyJ[A-Za-z0-9_-]{10,}\./.test(ham), 'günlükte belirteç/anahtar var');
    gunluk.forEach((x) => assert.ok(x.uid === null || x.uid === undefined || (x.uid !== 'yetki-a' && x.uid !== 'yetki-b'), 'günlükte ham uid alanı var'));
    const kimlikli = gunluk.filter((x) => x.uid);
    assert.ok(kimlikli.length > 0);
    kimlikli.forEach((x) => assert.match(String(x.uid), /^[0-9a-f]{12}$/, 'uid sha256 ilk 12 hex olmalı'));
    assert.ok(kimlikli.some((x) => x.uid === y.sha12('yetki-b')) && kimlikli.some((x) => x.uid === y.sha12('yetki-a')));
    assert.ok(!gunluk.some((x) => x.durum === 401 && x.uid), '401 satırında uid yok');
  });
});
