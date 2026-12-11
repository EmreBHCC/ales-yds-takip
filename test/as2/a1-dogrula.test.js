/* KAPI A1: kimlik doğrulama (sözleşme 1.2). Çalıştır: node --test test/as2/a1-dogrula.test.js
   Ölçülen (gerçek PHP 7.0.33 `php -S`, sahte RSA anahtar çifti, SQLite): eksik/bozuk/süresi dolmuş/gelecek iat/yanlış aud/yanlış iss/bozuk imza/kid yok-bilinmeyen/başlık alg
   saldırıları (alg=none, HS256 ile açık anahtarı gizli diye imzalama, RS384) → 401 {"hata":"kimlik"} + WWW-Authenticate: Bearer; geçerli belirteç → 200; 30 sn saat sapması payı
   iki yönde (içinde 200, dışında 401); reddedilen istek kullanıcı satırı AÇMAZ, geçerli ilk istek açar (davetli=0), e-posta güncellenir; hata yanıtı tarayıcıya okunabilir (CORS);
   yapılandırma yoksa 500 {"hata":"yapilandirma"} ve ayrıntı sızmaz; belirteç günlüğe yazılmaz; PHP'den ölümcül hata günlenmez.
   NEDEN: kimlik kapısı tek savunma hattı; "ilk 401 yeşil" yetmez, her sahte türün ayrı reddedildiği ve geçerlinin geçtiği (pozitif kontrol) görülmeli. */
'use strict';
const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const Y = import('./yardimci.mjs');

let sp = null, sp2 = null;
const S = () => (sp || (sp = Y.then((y) => y.sunucuBaslat())));
after(async () => { for (const p of [sp, sp2]) if (p) { try { await (await p).kapat(); } catch (e) { /* kapalı */ } } });

const kimlik401 = (r, ad) => {
  assert.equal(r.durum, 401, ad + ': 401 bekleniyordu, geldi ' + r.durum + ' ' + r.metin.slice(0, 120));
  assert.deepEqual(r.json, { hata: 'kimlik' }, ad + ': gövde {"hata":"kimlik"} olmalı');
  assert.match(String(r.basliklar['www-authenticate'] || ''), /^Bearer/i, ad + ': WWW-Authenticate: Bearer olmalı');
};

describe('A1 dogrula', () => {
  it('eksik ve bozuk Authorization başlıkları 401', async () => {
    const s = await S();
    const durumlar = {
      'başlık yok': undefined, 'Basic şeması': 'Basic dXNlcjpwYXNz', 'Bearer belirteçsiz': 'Bearer', 'Bearer boşluk': 'Bearer ', 'tek parça': 'Bearer abc',
      'iki parça': 'Bearer a.b', 'dört parça': 'Bearer a.b.c.d', 'base64 değil': 'Bearer !!!.@@@.###', 'boş parçalar': 'Bearer ..', 'şemasız': s.belirtec('u-a1')
    };
    for (const [ad, yetki] of Object.entries(durumlar)) kimlik401(await s.istek('GET', 'durum.php', { yetki }), ad);
  });
  it('sahte/bozuk belirteç türlerinin her biri 401', async () => {
    const s = await S(), y = await Y, z = s.zaman();
    const gecerli = s.belirtec('u-a1');
    const p = gecerli.split('.');
    const imzaBozuk = p[0] + '.' + p[1] + '.' + p[2].slice(0, 20) + (p[2][20] === 'A' ? 'B' : 'A') + p[2].slice(21);
    const yukDegisik = p[0] + '.' + y.b64uMetin(Object.assign(y.jwtParcala(gecerli).yuk, { sub: 'baska-kisi' })) + '.' + p[2];
    const baska = y.anahtarUret(s.anahtar.kid);
    const bosYuk = s.yuk('u-a1');
    const vakalar = {
      'süresi dolmuş (exp 31 sn önce)': s.belirtec('u-a1', { exp: z - 31 }),
      'süresi dolmuş (1 saat önce)': s.belirtec('u-a1', { exp: z - 3600 }),
      'exp yok': s.belirtec('u-a1', { exp: undefined }),
      'iat 31 sn ileride': s.belirtec('u-a1', { iat: z + 31 }),
      'yanlış aud': s.belirtec('u-a1', { aud: 'baska-proje' }),
      'aud dizi': s.belirtec('u-a1', { aud: [s.proje] }),
      'yanlış iss': s.belirtec('u-a1', { iss: 'https://securetoken.google.com/baska-proje' }),
      'iss sonunda /': s.belirtec('u-a1', { iss: 'https://securetoken.google.com/' + s.proje + '/' }),
      'iss http': s.belirtec('u-a1', { iss: 'http://securetoken.google.com/' + s.proje }),
      'sub boş': s.belirtec('u-a1', { sub: '' }),
      'sub yok': s.belirtec('u-a1', { sub: undefined }),
      'bozuk imza': imzaBozuk,
      'yük değiştirilmiş, imza eski': yukDegisik,
      'başka anahtarla imzalı (aynı kid)': s.belirtec('u-a1', {}, { anahtar: baska }),
      'bilinmeyen kid': s.belirtec('u-a1', {}, { baslik: { kid: 'yok-boyle-kid' } }),
      'kid yok': s.belirtec('u-a1', {}, { baslik: { kid: undefined } }),
      'başlıkta alg RS384': s.belirtec('u-a1', {}, { baslik: { alg: 'RS384' } }),
      'alg=none': y.jwtImzasiz({ alg: 'none', typ: 'JWT', kid: s.anahtar.kid }, bosYuk),
      'alg=none, sahte imza parçası': y.jwtImzasiz({ alg: 'none', typ: 'JWT', kid: s.anahtar.kid }, bosYuk) + 'AAAA',
      'alg=HS256, açık anahtar gizli diye': y.jwtHmac({ alg: 'HS256', typ: 'JWT', kid: s.anahtar.kid }, bosYuk, s.anahtar.acikPem)
    };
    for (const [ad, belirtec] of Object.entries(vakalar)) kimlik401(await s.istek('GET', 'durum.php', { belirtec }), ad);
    kimlik401(await s.istek('PUT', 'durum.php', { belirtec: vakalar['bozuk imza'], json: { beklenen_surum: 0, govde: '{}' } }), 'PUT durum bozuk imza');
    kimlik401(await s.istek('GET', 'liste.php', { belirtec: vakalar['bozuk imza'] }), 'GET liste bozuk imza (403 değil 401)');
    kimlik401(await s.istek('POST', 'liste.php', { yetki: undefined, json: { ad: 'x', govde: [] } }), 'POST liste kimliksiz');
  });
  it('reddedilen istekler kullanıcı satırı açmaz', async () => {
    const s = await S();
    assert.equal(s.satirlar('SELECT COUNT(*) AS c FROM kullanici')[0].c, 0, 'tüm istekler reddedildi: kullanici tablosu boş olmalı');
    assert.equal(s.satirlar('SELECT COUNT(*) AS c FROM durum')[0].c, 0);
  });
  it('geçerli belirteç 200 {"surum":0,"govde":null}; 30 sn saat sapması payı iki yönde', async () => {
    const s = await S(), z = s.zaman();
    const r = await s.durumOku(s.belirtec('u-a1'));
    assert.equal(r.durum, 200);
    assert.deepEqual(r.json, { surum: 0, govde: null });
    for (const [ad, ek] of [['exp 10 sn önce (pay içinde)', { exp: z - 10 }], ['iat 10 sn ileride (pay içinde)', { iat: z + 10 }], ['e-posta talebi yok', { email: undefined }]]) {
      const x = await s.durumOku(s.belirtec('u-a1', ek));
      assert.equal(x.durum, 200, ad + ': 200 bekleniyordu, geldi ' + x.durum + ' ' + x.metin.slice(0, 100));
    }
  });
  it('ilk doğrulanmış istek kullanıcı satırı açar (davetli=0), sonraki istekte e-posta güncellenir', async () => {
    const s = await S();
    const uid = 'u-a1-satir';
    assert.equal(s.satirlar('SELECT COUNT(*) AS c FROM kullanici WHERE uid = ?', [uid])[0].c, 0);
    assert.equal((await s.durumOku(s.belirtec(uid, { email: 'ilk@ornek.invalid' }))).durum, 200);
    let k = s.satirlar('SELECT * FROM kullanici WHERE uid = ?', [uid]);
    assert.equal(k.length, 1); assert.equal(k[0].eposta, 'ilk@ornek.invalid'); assert.equal(Number(k[0].davetli), 0);
    assert.equal((await s.durumOku(s.belirtec(uid, { email: 'yeni@ornek.invalid' }))).durum, 200);
    k = s.satirlar('SELECT * FROM kullanici WHERE uid = ?', [uid]);
    assert.equal(k.length, 1, 'ikinci istek ikinci satır açmamalı'); assert.equal(k[0].eposta, 'yeni@ornek.invalid');
  });
  it('yanıt biçimi: JSON + charset; CORS yalnız izinli origin (hata yanıtlarında da)', async () => {
    const s = await S();
    const IZIN = 'https://ales-yds.bbclub.space';
    const ok = await s.istek('GET', 'durum.php', { belirtec: s.belirtec('u-a1'), basliklar: { Origin: IZIN } });
    assert.match(String(ok.basliklar['content-type']), /^application\/json;\s*charset=utf-8$/i);
    assert.equal(ok.basliklar['access-control-allow-origin'], IZIN);
    assert.match(String(ok.basliklar['vary'] || ''), /origin/i, 'Vary: Origin');
    const red = await s.istek('GET', 'durum.php', { basliklar: { Origin: IZIN } });
    assert.equal(red.durum, 401);
    assert.equal(red.basliklar['access-control-allow-origin'], IZIN, '401 yanıtı da tarayıcıya okunabilir olmalı (yoksa istemci "çevrimdışı" sanar)');
    const yabanci = await s.istek('GET', 'durum.php', { belirtec: s.belirtec('u-a1'), basliklar: { Origin: 'https://kotu.example' } });
    assert.notEqual(yabanci.basliklar['access-control-allow-origin'], 'https://kotu.example', 'yabancı origin yansıtılmamalı');
    assert.notEqual(yabanci.basliklar['access-control-allow-origin'], '*', 'asla *');
    const yok = await s.istek('GET', 'durum.php', { belirtec: s.belirtec('u-a1') });
    assert.notEqual(yok.basliklar['access-control-allow-origin'], '*');
    const on = await s.istek('OPTIONS', 'durum.php', { basliklar: { Origin: IZIN, 'Access-Control-Request-Method': 'PUT', 'Access-Control-Request-Headers': 'authorization,content-type' } });
    assert.equal(on.durum, 204);
    assert.equal(on.basliklar['access-control-allow-origin'], IZIN);
    assert.match(String(on.basliklar['access-control-allow-headers']), /authorization/i);
    assert.match(String(on.basliklar['access-control-allow-headers']), /content-type/i);
  });
  it('yapılandırma yoksa 500 {"hata":"yapilandirma"}; ayrıntı (yol, SQL) sızmaz', async () => {
    const y = await Y;
    sp2 = y.sunucuBaslat({ yapilandirmaYok: true });
    const s2 = await sp2;
    const r = await s2.istek('GET', 'durum.php', { belirtec: 'a.b.c' });
    assert.equal(r.durum, 500);
    assert.deepEqual(r.json, { hata: 'yapilandirma' });
    assert.ok(!/yok-boyle|ALES_CONFIG|\.json|[A-Z]:[\\/]|sqlite|PDO|Stack trace/i.test(r.metin), 'hata gövdesi ayrıntı sızdırıyor: ' + r.metin.slice(0, 200));
  });
  it('belirteç günlüğe yazılmaz; PHP ölümcül hata günlemedi', async () => {
    const s = await S();
    const t = s.belirtec('u-a1-gunluk');
    await s.durumOku(t);
    const ham = s.gunlukHam();
    assert.ok(ham.length > 0, 'gunluk_dosyasi verildi: istek günlüğü yazılmalı');
    assert.ok(!ham.includes(t) && !ham.includes(t.split('.')[2]) && !/Bearer/i.test(ham), 'belirteç günlükte');
    assert.ok(!/Fatal error|Parse error/i.test(s.phpHatalari()), 'PHP ölümcül hata: ' + s.phpHatalari().slice(0, 300));
  });
});
