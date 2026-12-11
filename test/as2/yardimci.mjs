// Aşama 2 ortak test yardımcısı (kapılar A1-C2 ve repo dışı gizli koşucu bunu kullanır).
// Bağımlılık yok: yalnız node:* ve taşınabilir PHP 7.0. Sentetik veri; anahtarlar çalışma anında node:crypto ile üretilir
// (diske sabit PEM yazılmaz; geçici dizine yalnız açık anahtar yazılır ve bitince silinir).
// Sunucu kodu (api/) bu dosyada YOK: yoksa sunucuBaslat() "api/ yok" diye atar (FAIL nedeni = özellik yok).
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const BURASI = path.dirname(fileURLToPath(import.meta.url));
/* ALES_KOK: yalnız yardımcının kendi doğrulaması için (kaynak ağacı başka yere işaret eder); varsayılan = bu repo. */
export const KOK = process.env.ALES_KOK ? path.resolve(process.env.ALES_KOK) : path.resolve(BURASI, '..', '..');
export const TEST_KOK = path.resolve(BURASI, '..', '..');
export const API_DIZIN = path.join(KOK, 'api');
export const PHP_EXE = process.env.ALES_PHP || 'C:/Users/emre_/Documents/Tools/php-7.0/php.exe';
const gerek = createRequire(import.meta.url);

export const hedefler = () => JSON.parse(fs.readFileSync(path.join(TEST_KOK, 'test', 'hedefler-as2.json'), 'utf8'));
export const BOYUT_UST = () => hedefler().boyut_ust_bayt;
export const YAZMA_UST = () => hedefler().yazma_dk_ust;
export const GIZLI_ALT = () => hedefler().gizli_vaka_alt;

export const kopya = (o) => JSON.parse(JSON.stringify(o));
export const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
export const sha12 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 12);
const b64u = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const b64uMetin = (o) => b64u(typeof o === 'string' ? o : JSON.stringify(o));

/* ------------------------------------------------------------------ kaynak modülleri (yoksa anlaşılır hata) */
export function mantik() { return gerek(path.join(KOK, 'logic.js')); }
export function soruModulu() { return gerek(path.join(KOK, 'soru.js')); }
export function mantikFonksiyonu(ad) {
  const L = mantik();
  if (typeof L[ad] !== 'function') throw new Error('Logic.' + ad + ' is not a function: özellik henüz yazılmadı');
  return L[ad];
}
export function soruFonksiyonu(ad) {
  const S = soruModulu();
  if (typeof S[ad] !== 'function') throw new Error('Soru.' + ad + ' is not a function: özellik henüz yazılmadı');
  return S[ad];
}
export const fixture = () => gerek(path.join(TEST_KOK, 'test', 'havuz-fixture.js'));
export const soruFixture = () => gerek(path.join(TEST_KOK, 'test', 'soru-fixture.js'));

/* ------------------------------------------------------------------ PHP */
export const phpDizin = () => path.dirname(PHP_EXE);
export function phpCalistir(args, secenek) {
  secenek = secenek || {};
  return spawnSync(PHP_EXE, ['-c', phpDizin()].concat(args), { encoding: 'utf8', input: secenek.girdi, cwd: secenek.cwd || os.tmpdir(), windowsHide: true, timeout: 30000, maxBuffer: 64 * 1024 * 1024 });
}
export function phpLint(dosya) {
  const r = phpCalistir(['-l', dosya]);
  return { ok: r.status === 0, cikti: ((r.stdout || '') + (r.stderr || '')).trim() };
}
export function phpVarMi() { return fs.existsSync(PHP_EXE); }

/* ------------------------------------------------------------------ anahtarlar ve JWT */
export function anahtarUret(kid) {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  return { kid: kid || 'kid-' + crypto.randomBytes(4).toString('hex'), ozel: privateKey, acikPem: publicKey.export({ type: 'spki', format: 'pem' }).toString() };
}
/* baslik/yuk: nesne ya da (ham metin parçası için) metin. anahtar: {ozel}. alg RS256 dışındaysa imza yöntemi `imza` ile verilir. */
export function jwtImzala(baslik, yuk, anahtar) {
  const p = b64uMetin(baslik) + '.' + b64uMetin(yuk);
  const imza = crypto.sign('sha256', Buffer.from(p), anahtar.ozel);
  return p + '.' + b64u(imza);
}
export function jwtHmac(baslik, yuk, gizli) {
  const p = b64uMetin(baslik) + '.' + b64uMetin(yuk);
  return p + '.' + b64u(crypto.createHmac('sha256', gizli).update(p).digest());
}
export const jwtImzasiz = (baslik, yuk) => b64uMetin(baslik) + '.' + b64uMetin(yuk) + '.';
export function jwtParcala(t) { const p = t.split('.'); return { baslik: JSON.parse(Buffer.from(p[0], 'base64url')), yuk: JSON.parse(Buffer.from(p[1], 'base64url')), imza: p[2] }; }

/* ------------------------------------------------------------------ HTTP (node:http; keep-alive yok: php -S tek iş parçacıklı) */
export function httpIstek(url, o) {
  o = o || {};
  return new Promise((coz, red) => {
    const u = new URL(url);
    const govde = o.govde === undefined || o.govde === null ? null : Buffer.from(o.govde);
    const basliklar = Object.assign({ Connection: 'close' }, o.basliklar || {});
    if (govde && !Object.keys(basliklar).some((k) => k.toLowerCase() === 'content-length')) basliklar['Content-Length'] = govde.length;
    const r = http.request({ host: u.hostname, port: u.port, path: u.pathname + u.search, method: o.yontem || 'GET', headers: basliklar, agent: false }, (yanit) => {
      const parcalar = [];
      yanit.on('data', (c) => parcalar.push(c));
      yanit.on('end', () => {
        const metin = Buffer.concat(parcalar).toString('utf8');
        let json = null; try { json = JSON.parse(metin); } catch (e) { /* JSON değil */ }
        coz({ durum: yanit.statusCode, basliklar: yanit.headers, metin, json });
      });
      yanit.on('error', red);
    });
    r.on('error', red);
    r.setTimeout(60000, () => r.destroy(new Error('istek zaman aşımı')));
    if (govde) r.write(govde);
    r.end();
  });
}

/* ------------------------------------------------------------------ SQLite şema çevirisi (sözleşme 1.6) */
export function sqliteSemasi(sql) {
  let s = String(sql);
  s = s.replace(/\bINT\s+NOT\s+NULL\s+AUTO_INCREMENT\b/gi, 'INTEGER PRIMARY KEY AUTOINCREMENT');
  s = s.replace(/\bAUTO_INCREMENT\b/gi, 'AUTOINCREMENT');
  /* otomatik artan sütun zaten birincil anahtar: ayrı PRIMARY KEY (sütun) satırı atılır */
  const otomatik = [];
  s.replace(/^\s*[`"]?(\w+)[`"]?\s+INTEGER PRIMARY KEY AUTOINCREMENT/gim, (m, ad) => { otomatik.push(ad); return m; });
  otomatik.forEach((ad) => { s = s.replace(new RegExp('^\\s*PRIMARY\\s+KEY\\s*\\(\\s*[`"]?' + ad + '[`"]?\\s*\\)\\s*,?\\s*$', 'gim'), ''); });
  s = s.replace(/\)\s*ENGINE\s*=[^;]*;/gi, ');');
  s = s.replace(/\bTINYINT\s*\(\s*1\s*\)/gi, 'INTEGER').replace(/\bINT\b/gi, 'INTEGER');
  s = s.replace(/\b(?:VARCHAR\s*\(\s*\d+\s*\)|MEDIUMTEXT|DATETIME)\b/gi, 'TEXT');
  s = s.replace(/,(\s*\n?\s*)\)/g, '$1)'); // kaldırılan satırın bıraktığı sondaki virgül
  return s;
}

/* ------------------------------------------------------------------ sunucu */
const acikSunucular = new Set();
process.on('exit', () => { acikSunucular.forEach((s) => { try { s._cocuk.kill(); } catch (e) { /* zaten kapalı */ } }); });

function bosPort() {
  return new Promise((coz, red) => {
    const x = net.createServer();
    x.on('error', red);
    x.listen(0, '127.0.0.1', () => { const p = x.address().port; x.close(() => coz(p)); });
  });
}

/* secenek: { zaman, gunluk (varsayılan true), yapilandirmaYok (ALES_CONFIG var olmayan dosyaya), ek (yapılandırmaya eklenen/ezilen anahtarlar), proje } */
export async function sunucuBaslat(secenek) {
  secenek = secenek || {};
  if (!phpVarMi()) throw new Error('PHP bulunamadı: ' + PHP_EXE);
  if (!fs.existsSync(API_DIZIN) || !fs.statSync(API_DIZIN).isDirectory()) throw new Error('api/ dizini yok: sunucu kodu henüz yazılmadı (' + API_DIZIN + ')');
  const sema = path.join(API_DIZIN, 'sema.sql');
  if (!fs.existsSync(sema)) throw new Error('api/sema.sql yok: sunucu şeması henüz yazılmadı');
  const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'ales-as2-'));
  const proje = secenek.proje || 'test-proje';
  const anahtar = anahtarUret();
  const yollar = { dizin: gecici, cfg: path.join(gecici, 'yapilandirma.json'), anahtarlar: path.join(gecici, 'anahtarlar.json'), db: path.join(gecici, 'veri.sqlite').replace(/\\/g, '/'), gunluk: path.join(gecici, 'istekler.log'), phpHata: path.join(gecici, 'php-hata.log'), sqlBetik: path.join(gecici, 'sql.php') };
  fs.writeFileSync(yollar.anahtarlar, JSON.stringify({ [anahtar.kid]: anahtar.acikPem }));
  const zaman0 = secenek.zaman || 1800000000;
  const cfg = Object.assign({
    db_dsn: 'sqlite:' + yollar.db, db_kullanici: '', db_parola: '', proje_kimligi: proje,
    izinli_origin: 'https://ales-yds.bbclub.space', anahtar_dosyasi: yollar.anahtarlar.replace(/\\/g, '/'), anahtar_onbellek_dizini: gecici.replace(/\\/g, '/'), test_zaman: zaman0
  }, secenek.gunluk === false ? {} : { gunluk_dosyasi: yollar.gunluk.replace(/\\/g, '/') }, secenek.ek || {});
  fs.writeFileSync(yollar.cfg, JSON.stringify(cfg));
  fs.writeFileSync(yollar.sqlBetik, '<?php\n$g = json_decode(stream_get_contents(STDIN), true);\n$p = new PDO("sqlite:" . $g["db"]);\n$p->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);\nif (isset($g["betik"])) { $p->exec($g["betik"]); echo json_encode(array("ok" => true)); exit; }\n$s = $p->prepare($g["sql"]);\n$s->execute($g["p"]);\n$r = $s->columnCount() ? $s->fetchAll(PDO::FETCH_ASSOC) : array();\necho json_encode(array("satirlar" => $r, "etkilenen" => $s->rowCount()));\n');
  const sunucu = {
    proje, anahtar, yollar, cfg, taban: null, sayac: {}, toplam: 0, _cocuk: null,
    zaman() { return JSON.parse(fs.readFileSync(yollar.cfg, 'utf8')).test_zaman; },
    yapilandirmaDegistir(f) { const c = JSON.parse(fs.readFileSync(yollar.cfg, 'utf8')); f(c); fs.writeFileSync(yollar.cfg, JSON.stringify(c)); },
    zamanAyarla(t) { sunucu.yapilandirmaDegistir((c) => { c.test_zaman = t; }); },
    sql(sorgu, p) {
      const r = phpCalistir([yollar.sqlBetik], { girdi: JSON.stringify({ db: yollar.db, sql: sorgu, p: p || [] }) });
      let j; try { j = JSON.parse(r.stdout); } catch (e) { throw new Error('sql yardımcısı çöktü: ' + (r.stdout + r.stderr).slice(0, 300)); }
      /* PDO sayıları metin döndürebilir (sürücüye göre): yalnız bilinen tam sayı sütunları sayıya çevrilir; metin sütunlarına (govde, uid, ad) dokunulmaz */
      const SAYI = ['c', 'n', 'davetli', 'surum', 'sayi', 'dakika', 'id', 'yayinda'];
      (j.satirlar || []).forEach((x) => SAYI.forEach((k) => { if (typeof x[k] === 'string' && /^-?\d+$/.test(x[k])) x[k] = Number(x[k]); }));
      return j;
    },
    satirlar(sorgu, p) { return sunucu.sql(sorgu, p).satirlar; },
    /* yük: varsayılan geçerli talepler; ek içindeki undefined değer talebi siler */
    yuk(uid, ek) {
      const z = sunucu.zaman(), y = { iss: 'https://securetoken.google.com/' + proje, aud: proje, sub: uid, iat: z - 5, exp: z + 3600, auth_time: z - 5, email: uid + '@ornek.invalid' };
      Object.keys(ek || {}).forEach((k) => { if (ek[k] === undefined) delete y[k]; else y[k] = ek[k]; });
      return y;
    },
    /* secenek2: { baslik (ezer), anahtar (başka anahtarla imzala), baslikYok } */
    belirtec(uid, ek, secenek2) {
      secenek2 = secenek2 || {};
      const baslik = Object.assign({ alg: 'RS256', typ: 'JWT', kid: anahtar.kid }, secenek2.baslik || {});
      Object.keys(baslik).forEach((k) => { if (baslik[k] === undefined) delete baslik[k]; });
      return jwtImzala(baslik, sunucu.yuk(uid, ek), secenek2.anahtar || anahtar);
    },
    /* yontem, uc ('durum.php'), o: { belirtec, yetki (ham başlık değeri), govde (metin), json (nesne), sorgu (nesne), basliklar } */
    async istek(yontem, uc, o) {
      o = o || {};
      let url = sunucu.taban + uc;
      if (o.sorgu) url += (url.includes('?') ? '&' : '?') + new URLSearchParams(o.sorgu).toString();
      const basliklar = Object.assign({}, o.basliklar || {});
      if (o.belirtec) basliklar.Authorization = 'Bearer ' + o.belirtec;
      if (o.yetki !== undefined) basliklar.Authorization = o.yetki;
      let govde = o.govde;
      if (o.json !== undefined) { govde = JSON.stringify(o.json); }
      if (govde !== undefined && !Object.keys(basliklar).some((k) => k.toLowerCase() === 'content-type')) basliklar['Content-Type'] = 'application/json';
      const r = await sunucu._http(url, { yontem, basliklar, govde });
      return r;
    },
    async _http(url, o) {
      const r = await httpIstek(url, o);
      sunucu.toplam++; sunucu.sayac[r.durum] = (sunucu.sayac[r.durum] || 0) + 1;
      return r;
    },
    durumOku(belirtec) { return sunucu.istek('GET', 'durum.php', { belirtec }); },
    durumYaz(belirtec, beklenen, govdeMetni, ek) { return sunucu.istek('PUT', 'durum.php', { belirtec, json: Object.assign({ beklenen_surum: beklenen, govde: govdeMetni }, ek || {}) }); },
    listeler(belirtec) { return sunucu.istek('GET', 'liste.php', { belirtec }); },
    listeYayinla(belirtec, ad, govde, ek) { return sunucu.istek('POST', 'liste.php', { belirtec, json: Object.assign({ ad, govde }, ek || {}) }); },
    davetliAc(uid, deger) {
      const v = deger === undefined ? 1 : deger;
      const g = sunucu.sql('UPDATE kullanici SET davetli = ? WHERE uid = ?', [v, uid]);
      if (!g.etkilenen) sunucu.sql('INSERT INTO kullanici (uid, eposta, davetli, olusturuldu) VALUES (?, ?, ?, ?)', [uid, uid + '@ornek.invalid', v, '2026-12-11 00:00:00']);
    },
    gunluk() {
      if (!fs.existsSync(yollar.gunluk)) return [];
      return fs.readFileSync(yollar.gunluk, 'utf8').split(/\r?\n/).filter(Boolean).map((s) => { try { return JSON.parse(s); } catch (e) { return { bozuk: s }; } });
    },
    gunlukHam() { return fs.existsSync(yollar.gunluk) ? fs.readFileSync(yollar.gunluk, 'utf8') : ''; },
    phpHatalari() { return fs.existsSync(yollar.phpHata) ? fs.readFileSync(yollar.phpHata, 'utf8') : ''; },
    fetchUret() { return fetchUret(sunucu); },
    async kapat() {
      acikSunucular.delete(sunucu);
      if (sunucu._cocuk) { try { sunucu._cocuk.kill(); } catch (e) { /* kapalı */ } await bekle(150); }
      try { fs.rmSync(gecici, { recursive: true, force: true }); } catch (e) { /* Windows kilidi: geçici dizin kalabilir */ }
    }
  };
  /* şema */
  const sqliteSql = sqliteSemasi(fs.readFileSync(sema, 'utf8'));
  const sr = phpCalistir([yollar.sqlBetik], { girdi: JSON.stringify({ db: yollar.db, betik: sqliteSql }) });
  if (!/"ok":true/.test(sr.stdout || '')) { await sunucu.kapat(); throw new Error('api/sema.sql SQLite çevirisiyle kurulamadı: ' + ((sr.stdout || '') + (sr.stderr || '')).slice(0, 400)); }
  /* php -S */
  const port = await bosPort();
  sunucu.taban = 'http://127.0.0.1:' + port + '/';
  const env = Object.assign({}, process.env, { ALES_CONFIG: secenek.yapilandirmaYok ? path.join(gecici, 'yok-boyle-dosya.json') : yollar.cfg });
  const cocuk = spawn(PHP_EXE, ['-c', phpDizin(), '-d', 'display_errors=0', '-d', 'log_errors=1', '-d', 'error_log=' + yollar.phpHata.replace(/\\/g, '/'), '-S', '127.0.0.1:' + port, '-t', API_DIZIN], { cwd: gecici, env, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  let stderr = '', kapandi = false;
  cocuk.stderr.on('data', (b) => { stderr += b.toString('utf8'); });
  cocuk.on('exit', () => { kapandi = true; });
  sunucu._cocuk = cocuk; acikSunucular.add(sunucu);
  for (let i = 0; i < 100; i++) {
    if (kapandi) { await sunucu.kapat(); throw new Error('php sunucusu başlamadı: ' + stderr.slice(0, 400)); }
    try { await sunucu._http(sunucu.taban + 'durum.php', { yontem: 'GET' }); break; } catch (e) { await bekle(100); }
    if (i === 99) { await sunucu.kapat(); throw new Error('php sunucusu 10 sn içinde yanıt vermedi'); }
  }
  return sunucu;
}

/* hazırlık yoklaması da sunucu.sayac'a işlenir (günlükte de bir satırdır): günlük ve sayaç aynı kümeyi ölçer */
export function gunlukDurumSayilari(satirlar) { const s = {}; satirlar.forEach((x) => { s[x.durum] = (s[x.durum] || 0) + 1; }); return s; }

/* ------------------------------------------------------------------ vm içindeki sync.js için fetch (gerçek sunucuya) */
export function fetchUret(sunucu, kanca) {
  return async function (url, init) {
    init = init || {};
    let basliklar = {};
    const h = init.headers;
    if (h && typeof h.forEach === 'function' && typeof h.get === 'function') h.forEach((v, k) => { basliklar[k] = v; });
    else if (h) basliklar = Object.assign({}, h);
    if (kanca) await kanca({ url: String(url), yontem: init.method || 'GET', basliklar, govde: init.body });
    const r = await sunucu._http(String(url), { yontem: init.method || 'GET', basliklar, govde: init.body });
    const bos = [101, 204, 205, 304].includes(r.durum);
    const hb = {}; Object.keys(r.basliklar).forEach((k) => { hb[k] = Array.isArray(r.basliklar[k]) ? r.basliklar[k].join(', ') : String(r.basliklar[k]); });
    return new Response(bos ? null : r.metin, { status: r.durum, headers: hb });
  };
}

/* ------------------------------------------------------------------ sahte cihaz: gerçek sync.js (node:vm), gerçek Logic */
/* secenek: { fetch, uid, eposta, belirtec (() => metin), taban, durum (başlangıç durumu), zamanlayici: 'gercek' | 'kayit' (kayit: kurulan zamanlayıcılar ATEŞLENMEZ, ms listelenir) } */
export async function cihazKur(secenek) {
  const L = mantik();
  const fx = fixture();
  const kayit = { ata: [], durumDegisti: 0, zamanlayicilar: [], fetchler: [] };
  /* başlangıç durumu uygulamanın kendi normalleştirmesinden geçer (durumBirlestir varsayılan sınav tarihlerini doldurur); aksi halde ilk turun "yerel değişti" saptaması sahte alarm verir */
  let simdiki = secenek.durum ? kopya(secenek.durum) : fx.durumBos();
  const normal = (d) => { let r = kopya(d); const n = L.durumDogrula(r); if (n) r = n; const m = L.durumBirlestir(r, r); return m || r; };
  simdiki = normal(simdiki);
  let authCb = null;
  const kullanici = { uid: secenek.uid, email: secenek.eposta || (secenek.uid + '@ornek.invalid'), getIdToken: async () => secenek.belirtec() };
  const auth = { currentUser: null, onAuthStateChanged(cb) { authCb = cb; return function () { }; }, signInWithPopup() { return Promise.resolve({ user: kullanici }); }, signInWithRedirect() { return Promise.resolve(); }, signOut() { auth.currentUser = null; if (authCb) authCb(null); return Promise.resolve(); } };
  const firebase = { apps: [], initializeApp() { firebase.apps.push({}); return {}; }, auth: Object.assign(function () { return auth; }, { GoogleAuthProvider: function () { } }) };
  const depo = { getItem(k) { return k === 'ales-yds-takip:sync' ? '1' : null; }, setItem() { }, removeItem() { } };
  const docu = { head: { appendChild(s) { Promise.resolve().then(() => { if (s.onload) s.onload(); }); } }, createElement() { return {}; }, getElementById() { return null; } };
  let uctaki = 0, sonHareket = Date.now();
  const sarmalFetch = async (url, init) => {
    kayit.fetchler.push({ url: String(url), yontem: (init && init.method) || 'GET', govde: init && init.body, basliklar: init && init.headers });
    uctaki++; sonHareket = Date.now();
    try { return await secenek.fetch(url, init); } finally { uctaki--; sonHareket = Date.now(); }
  };
  const zaman = (f, ms) => {
    kayit.zamanlayicilar.push({ ms });
    if (secenek.zamanlayici === 'kayit') return kayit.zamanlayicilar.length;
    const t = setTimeout(f, ms); if (t && t.unref) t.unref(); return t;
  };
  const win = { Logic: L, FIREBASE_CONFIG: { apiKey: 'sahte', projectId: 'sahte' }, firebase, ALES_API_TABAN: secenek.taban, fetch: sarmalFetch, setTimeout: zaman, clearTimeout: (t) => { if (typeof t === 'object') clearTimeout(t); }, localStorage: depo, document: docu };
  win.window = win;
  const baglam = require_vm().createContext({ window: win, document: docu, localStorage: depo, setTimeout: zaman, clearTimeout: win.clearTimeout, fetch: sarmalFetch, console, URL, URLSearchParams, Response, Headers: globalThis.Headers, TextEncoder, TextDecoder, AbortController });
  const kaynak = fs.readFileSync(path.join(KOK, 'sync.js'), 'utf8');
  require_vm().runInContext(kaynak, baglam, { filename: 'sync.js' });
  const S = win.Sync;
  if (!S || typeof S.simdi !== 'function') throw new Error('window.Sync.simdi yok: sync.js yeniden yazılmadı');
  const api = {
    al: () => simdiki, tamamla: (x) => x, ata(d) { kayit.ata.push(kopya(d)); simdiki = d; }, durumDegisti() { kayit.durumDegisti++; }
  };
  S.baslat(api);
  /* sessizlik: uçta istek yok ve son hareketten beri 80 ms geçti (oturum açılışında kendiliğinden tur başlayabilir) */
  const sessizlik = async () => { for (let i = 0; i < 400; i++) { await bekle(20); if (uctaki === 0 && Date.now() - sonHareket >= 80) return; } };
  const cihaz = { S, kayit, durum: () => simdiki, durumAta(d) { simdiki = normal(d); }, kullanici, auth, sessizlik, sifirla() { kayit.fetchler.length = 0; kayit.zamanlayicilar.length = 0; kayit.ata.length = 0; },
    async giris() {
      for (let i = 0; i < 100 && !authCb; i++) await bekle(10);
      if (!authCb) throw new Error('sync.js oturum dinleyicisi (onAuthStateChanged) kaydetmedi: Firebase auth ile giriş akışı yok');
      auth.currentUser = kullanici; authCb(kullanici);
      await sessizlik();
      return cihaz;
    } };
  if (secenek.giris !== false) { await cihaz.giris(); cihaz.sifirla(); }
  return cihaz;
}
let _vm = null;
function require_vm() { return _vm || (_vm = gerek('node:vm')); }

/* ------------------------------------------------------------------ PHP 7.0 tarayıcısı (A7) */
/* PHP kaynağında yorum ve metin içeriğini boşluğa çevirir (satır sayısı korunur); PHP dışı (HTML) kısım da boşalır. */
export function phpTemizle(kod) {
  let o = '', i = 0; const n = kod.length;
  const bos = (s) => s.replace(/[^\n]/g, ' ');
  let php = false;
  while (i < n) {
    if (!php) {
      const a = kod.indexOf('<?php', i), b = kod.indexOf('<?=', i);
      let k = -1, uz = 0;
      if (a >= 0 && (b < 0 || a < b)) { k = a; uz = 5; } else if (b >= 0) { k = b; uz = 3; }
      if (k < 0) { o += bos(kod.slice(i)); break; }
      o += bos(kod.slice(i, k)) + kod.slice(k, k + uz); i = k + uz; php = true; continue;
    }
    const c = kod[i], c2 = kod.substr(i, 2);
    if (c2 === '?>') { o += '?>'; i += 2; php = false; continue; }
    if (c2 === '//' || c === '#') {
      let k = i; while (k < n && kod[k] !== '\n' && kod.substr(k, 2) !== '?>') k++;
      o += bos(kod.slice(i, k)); i = k; continue;
    }
    if (c2 === '/*') { let k = kod.indexOf('*/', i + 2); k = k < 0 ? n : k + 2; o += bos(kod.slice(i, k)); i = k; continue; }
    if (c === "'" || c === '"') {
      let k = i + 1;
      while (k < n && kod[k] !== c) { if (kod[k] === '\\') k++; k++; }
      o += c + bos(kod.slice(i + 1, k)) + (k < n ? c : ''); i = k + 1; continue;
    }
    const h = /^<<<\s*(['"]?)([A-Za-z_]\w*)\1\r?\n/.exec(kod.slice(i, i + 80));
    if (h) {
      const bitis = new RegExp('\\n\\s*' + h[2] + '\\b'); const rest = kod.slice(i + h[0].length);
      const m = bitis.exec(rest); const k = m ? i + h[0].length + m.index + m[0].length : n;
      o += bos(kod.slice(i, k)); i = k; continue;
    }
    o += c; i++;
  }
  return o;
}
const ONCE = '(?<!(?:->|::|[\\w$\\\\]|function\\s+))';
export const PHP70_KURALLAR = [
  ['??= (7.4)', /\?\?=/],
  ['?-> (8.0)', /\?->/],
  ['match (8.0)', new RegExp(ONCE + 'match\\s*\\(')],
  ['fn( (7.4)', new RegExp(ONCE + 'fn\\s*\\(')],
  ['str_contains/starts_with/ends_with (8.0)', new RegExp(ONCE + 'str_(?:contains|starts_with|ends_with)\\s*\\(')],
  ['?tip parametre (7.1)', /[(,]\s*\?\s*[\\A-Za-z_]/],
  ['?tip dönüş (7.1)', /\)\s*:\s*\?\s*[\\A-Za-z_]/],
  [': void (7.1)', /\)\s*:\s*void\b/],
  [': object (7.2)', /\)\s*:\s*object\b|[(,]\s*object\s+\$/],
  ['tipli sınıf özelliği (7.4)', /(?:^|[;{}\s])(?:public|protected|private|var)\s+(?:static\s+)?(?!function\b|static\b|const\b|abstract\b|final\b)\??[\\A-Za-z_][\w\\|]*\s+\$/m],
  ['iterable (7.1)', /\biterable\b/],
  ['sınıf sabiti görünürlüğü (7.1)', /\b(?:public|protected|private)\s+const\b/],
  ['list() içinde anahtar (7.1)', /\blist\s*\([^()]*=>/],
  ['[...] anahtarlı çözme (7.1)', /\[[^\[\]]*=>[^\[\]]*\]\s*=(?![=>])/],
  ['catch (A | B) (7.1)', /\bcatch\s*\([^)]*\|/],
  ['7.3+ işlevleri', new RegExp(ONCE + '(?:array_key_first|array_key_last|is_countable|get_debug_type|array_is_list)\\s*\\(')],
  ['JSON_THROW_ON_ERROR (7.3)', /\bJSON_THROW_ON_ERROR\b/],
  ['sayı ayracı 1_000 (7.4)', /\b\d+_\d+\b/],
  ['enum (8.1)', /^\s*enum\s+\w+/m]
];
export function php70Tara(dosyaYolu) {
  const temiz = phpTemizle(fs.readFileSync(dosyaYolu, 'utf8'));
  const bulgu = [];
  PHP70_KURALLAR.forEach(([ad, re]) => {
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
    let m;
    while ((m = g.exec(temiz))) { bulgu.push({ dosya: dosyaYolu, satir: temiz.slice(0, m.index).split('\n').length, kural: ad }); if (m[0] === '') g.lastIndex++; }
  });
  return bulgu;
}
export function phpDosyalari(dizin) {
  const liste = [];
  const gez = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const y = path.join(d, e.name);
    if (e.isDirectory()) gez(y); else if (/\.(php|inc|phtml)$/i.test(e.name)) liste.push(y);
  });
  if (fs.existsSync(dizin)) gez(dizin);
  return liste;
}

/* ------------------------------------------------------------------ sır tarayıcısı (A8) */
const YER_TUTUCU = /^(?:ornek|örnek|example|sahte|changeme|degistir|değiştir|xxx+|\*+|\.{2,}|…|<.*>?|\$.*|%.*|\{.*|\[.*|ad|adi|veritabani)$/i;
const POSTA_YER_YEREL = /^(?:senin-adresin|sahte|ornek|örnek|kullanici|user|test|you|name|your-email|adres)$/i;
const POSTA_YER_ALAN = /(?:^|\.)(?:example\.(?:com|org|net)|[\w-]+\.test|[\w-]+\.invalid|[\w-]+\.example|localhost|users\.noreply\.github\.com|noreply\.github\.com|system\.gserviceaccount\.com)$/i;
const SIR_ATLA_DIZIN = new Set(['.git', 'vendor', 'node_modules']);
const SIR_ATLA_UZANTI = /\.(?:png|jpe?g|gif|ico|webp|woff2?|ttf|otf|eot|pdf|zip|gz|wasm|mp3|mp4|traineddata|bin|sqlite)$/i;
export const SIR_KURALLARI = [
  ['parola', /[\w-]*(?:parola|password|passwd|sifre|şifre|secret)[\w-]*["']?\s*(?:=>|[:=])\s*["']([^"'\s]{4,})["']/i, (m) => !YER_TUTUCU.test(m[1])],
  ['ozel-anahtar', /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/, () => true],
  ['ozel-anahtar-json', /"private_key"\s*:\s*"-----/, () => true],
  ['eposta', /[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)/, (m) => { const yerel = m[0].slice(0, m[0].lastIndexOf('@')); return !(POSTA_YER_YEREL.test(yerel) || POSTA_YER_ALAN.test(m[1])); }],
  ['hosting-url-kimlik', /\b(?:ftps?|sftp|ssh|mysql|mariadb|postgres):\/\/[^\s\/@:'"]+(?::[^\s\/@'"]*)?@/i, () => true],
  ['hosting-ssh', /\bssh\s+[\w.-]+@[\w.-]+/i, () => true],
  ['hosting-ev-dizini', /\/home\/([a-z][\w-]*)\//, (m) => !YER_TUTUCU.test(m[1]) && !/^(?:kullanici|user|you|username)$/i.test(m[1])],
  ['hosting-kullanici', /(?:db|ftp|ssh|hosting|plesk|sunucu)[_-]?(?:user|username|kullanici|kullanıcı)[\w-]*["']?\s*(?:=>|[:=])\s*["']([^"'\s]{2,})["']/i, (m) => !YER_TUTUCU.test(m[1])],
  ['veritabani-adi-dsn', /\bdbname\s*=\s*([A-Za-z0-9_\-]{2,})/i, (m) => !YER_TUTUCU.test(m[1])],
  ['veritabani-adi', /\b(?:db_name|DB_NAME|db_ad|veritabani_adi)["']?\s*(?:=>|[:=])\s*["']([^"'\s]{2,})["']/, (m) => !YER_TUTUCU.test(m[1])]
];
/* Bulgu = { dosya (kökten göreli), satir, kural }; eşleşen metin ASLA döndürülmez/yazılmaz. */
export function sirTara(kok, secenek) {
  secenek = secenek || {};
  const bulgu = []; let dosyaSayisi = 0;
  const gez = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const y = path.join(d, e.name);
    if (e.isDirectory()) { if (!SIR_ATLA_DIZIN.has(e.name)) gez(y); return; }
    if (SIR_ATLA_UZANTI.test(e.name)) return;
    let ic; try { ic = fs.readFileSync(y, 'utf8'); } catch (x) { return; }
    dosyaSayisi++;
    ic.split(/\r?\n/).forEach((satir, i) => {
      if (satir.length > 20000) satir = satir.slice(0, 20000);
      SIR_KURALLARI.forEach(([ad, re, gecerli]) => { const m = re.exec(satir); if (m && gecerli(m)) bulgu.push({ dosya: path.relative(kok, y).replace(/\\/g, '/'), satir: i + 1, kural: ad }); });
    });
  });
  gez(kok);
  return { bulgu, dosyaSayisi };
}

/* ------------------------------------------------------------------ ortak veri kurucular */
export function durumMetniBayt(n) { // geçerli JSON metni, tam n UTF-8 bayt: {"a":"xxx"}
  if (n < 8) throw new Error('çok küçük');
  return '{"a":"' + 'x'.repeat(n - 8) + '"}';
}
export const kisaDurum = (isaret) => JSON.stringify({ v: 1, isaret });
export function listeOgesi(i, ek) { return Object.assign({ id: 'g' + i, t: 1700000000000 + i, o: ['kelime' + i + '\tkarşılık ' + i, 'kelime' + i + 'b\tkarşılık b ' + i] }, ek || {}); }
export function benzersizUid(onek) { return (onek || 'u') + '-' + crypto.randomBytes(5).toString('hex'); }
