/* KAPI Q8: depo temiz ve kütüphane bütünlüğü (Pazarlık edilemez 1, 2 ve 5: gerçek içerik yok, kütüphane yalnız vendor/ altında hazır dosya + SHA-256 + lisans, ağ yok).
   Çalıştır: node --test test/gate-q8-depo-vendor.test.js
   Kural: (a) vendor/ HARİÇ izlenen (git ls-files) ve izlenmeyen-ama-silinmeyen metin dosyalarında "numaralı satır + sonraki 14 satırda A şıkkı" kalıbıyla ≥ 10 soru bloğu yok;
              ≥ 10 blok içeren dosya "SENTETIK" damgalı olmalı ve ≤ 30 blok taşımalı; test/soru-fixture.js 0 gömülü soru taşır (80 soruyu üretir, saklamaz).
          (b) vendor/SHA256SUMS satırları "<sha256>  <yol>" (yol vendor/'a göre), vendor altındaki TÜM dosyalarla (SHA256SUMS hariç) birebir eşleşir, her dosya listelidir ve özet tutar.
          (c) her vendor/<ad>-<sürüm>/ dizininde lisans dosyası (LICENSE*, COPYING*, NOTICE*); vendor/README.md her dizinin adını, sürümünü ve kaynağını anar.
          (d) vendor/ toplamı ≤ test/hedefler.json VENDOR_UST_BAYT (= Logic.SORU_SABIT.VENDOR_UST_BAYT); SORU_SABIT hedefler.json ile aynı adlar/değerler.
          (e) vendor/vendor.js require edilebilir; içindeki her yol gerçekten vardır ve SHA256SUMS'ta listelidir.
          (f) soru.js, soru-depo.js, soru-akis.js, soru-ice.js, soru-ekran.js: fetch(, XMLHttpRequest, WebSocket, sendBeacon, http(s):// ve CDN alan adı yok (import()/new Worker serbest);
              index.html bu betikleri logic.js'ten sonra, app.js'ten önce yükler; sw.js bu betikleri CEKIRDEK'e alır, vendor/ yolunu çalışma-zamanı önbelleğinde anar (kurulumda değil).
   İHLALDE: gerçek soru içeriği/uzun liste repoya sızar, kütüphane dosyası sessizce değişir ya da lisanssız eklenir, vendor tavanı aşılır, yeni kod ağa/CDN'e çıkar, SW yeni dosyaları bilmez.
   Dosya/dizin yoksa test FAIL olur (SKIP yok). reports/ çıktıları için ≤ 30 sınırı aranmaz (yalnız damga).
   VARSAYIM: vendor/ kök dosyaları yalnız vendor.js, SHA256SUMS, README.md, .gitattributes ve LICENSE/NOTICE/COPYING*; kütüphaneler vendor/<ad>-<sürüm>/ biçiminde, sürüm rakamla başlar.
   VARSAYIM: README'nin "kaynağı anması" = dizin adının geçtiği satır çevresinde (±4 satır) bir adres (http(s)://, github, npm) bulunması.
   VARSAYIM: vendor.js'te `diller` dışındaki her metin değer site köküne göre bir yoldur; dilDizin dizin, `diller` her biri için dilDizin altında <dil>.traineddata* vardır. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const Logic = require('../logic.js');
const fx = require('./soru-fixture.js');

const KOK = path.resolve(__dirname, '..');
const VENDOR = path.join(KOK, 'vendor');
const HEDEF = JSON.parse(fs.readFileSync(path.join(__dirname, 'hedefler.json'), 'utf8'));
const posix = (p) => p.split(path.sep).join('/');

/* ---------- (a) gerçek içerik taraması ---------- */
function git(args) { return cp.execFileSync('git', args, { cwd: KOK, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\0').filter(Boolean); }
function dosyalar() {
  const hepsi = git(['ls-files', '-z']).concat(git(['ls-files', '-z', '--others', '--exclude-standard']));
  return Array.from(new Set(hepsi)).filter(f => !f.startsWith('vendor/') && fs.existsSync(path.join(KOK, f)) && fs.statSync(path.join(KOK, f)).isFile());
}
function metinOku(f) { const b = fs.readFileSync(path.join(KOK, f)); return b.subarray(0, 8000).includes(0) ? null : b.toString('utf8'); }

test('Q8 tarayıcının kendi kendini sınaması: sentetik 12 blok = 12, 9 blok = 9, düz numaralı liste/şıksız metin = 0 (üç şık biçimi de sayılır)', () => {
  const blok = (n, b) => fx.soruBlogu(n, { sikBicim: b }).join('\n');
  const yaz = (adet, b) => Array.from({ length: adet }, (_, i) => blok(i + 1, b)).join('\n');
  ['A)', '(A)', 'A.'].forEach(b => { assert.equal(fx.blokSay(yaz(12, b)), 12, b); assert.equal(fx.blokSay(yaz(9, b)), 9, b); });
  assert.equal(fx.blokSay(Array.from({ length: 30 }, (_, i) => (i + 1) + '. sentetik madde metni').join('\n')), 0);
  assert.equal(fx.blokSay('1. soru gövdesi\n' + 'dolgu\n'.repeat(20) + 'A) şık'), 0, '14 satırdan uzak şık blok sayılmaz');
});

test('Q8 vendor/ HARİÇ hiçbir izlenen dosyada ≥ 10 soru bloğuna benzeyen gerçek içerik yok; ≥ 10 blok ancak SENTETIK damgalı ve ≤ 30', () => {
  const sorunlar = [];
  for (const f of dosyalar()) {
    const m = metinOku(f); if (m === null) continue;
    const n = fx.blokSay(m); if (n < 10) continue;
    const raporlar = f.startsWith('reports/'), damga = raporlar ? /sentetik/i.test(m) : m.slice(0, 2000).includes('SENTETIK');
    if (!damga) sorunlar.push(f + ': ' + n + ' soru bloğu, SENTETIK damgası yok');
    else if (!raporlar && n > 30) sorunlar.push(f + ': ' + n + ' gömülü soru bloğu (sentetik de olsa ≤ 30)');
  }
  assert.deepEqual(sorunlar, [], 'satır metni bilerek yazılmaz (içerik sızdırmamak için)');
});

test('Q8 fixture: test/soru-fixture.js SENTETIK damgalı ve 0 gömülü soru bloğu; 80 soruyu üretir ama saklamaz; iç tutarlılık denetimi geçer', () => {
  const m = fs.readFileSync(path.join(__dirname, 'soru-fixture.js'), 'utf8');
  assert.ok(m.slice(0, 2000).includes('SENTETIK')); assert.ok(fx.blokSay(m) <= 30); assert.equal(fx.blokSay(m), 0);
  assert.equal(fx.sentetikSayfalar({ soru: 80 }).dogru.length, 80); assert.equal(fx.icTutarlilik(), true);
  assert.ok(fs.statSync(path.join(__dirname, 'soru-fixture.js')).size < 30000);
});

/* ---------- (d) sabitler ---------- */
test('Q8 Logic.SORU_SABIT dondurulmuş ve hedefler.json\'daki her sayısal hedefle aynı adla aynı değerde; vendor tavanı 20.000.000', () => {
  const S = Logic.SORU_SABIT; assert.ok(S && Object.isFrozen(S), 'SORU_SABIT yok ya da dondurulmamış');
  const adlar = Object.keys(HEDEF).filter(k => !k.startsWith('_')); assert.ok(adlar.length >= 8);
  adlar.forEach(k => assert.equal(S[k], HEDEF[k], k + ' hedefler.json ile uyuşmuyor'));
  assert.equal(S.VENDOR_UST_BAYT, 20000000); assert.equal(S.ANA_DURUM_UST_BAYT, 800000); assert.equal(S.SAYFA_RESIM_UST_BAYT, 150000); assert.equal(S.DOKUNMA_PX, 48);
  assert.equal(S.OCR_DPI, 200); assert.equal(S.OTO_SONRAKI_MS, 3000); assert.equal(S.PAKET_TUR, 'ales-yds-soru-paketi'); assert.equal(S.PAKET_SURUM, 1);
  assert.equal(S.DB_AD, 'ales-yds-soru'); assert.equal(S.DB_SURUM, 1); assert.equal(S.CIHAZ_ANAHTAR, 'ales-yds-takip:cihaz');
});

/* ---------- (b) (c) (d) vendor ---------- */
function vendorDosyalari() {
  const out = [];
  (function yuru(d) { fs.readdirSync(d, { withFileTypes: true }).forEach(e => { const p = path.join(d, e.name); if (e.isDirectory()) yuru(p); else if (e.isFile()) out.push(posix(path.relative(VENDOR, p))); }); })(VENDOR);
  return out.sort();
}
function sumsOku() {
  const m = fs.readFileSync(path.join(VENDOR, 'SHA256SUMS'), 'utf8'), liste = [];
  m.split(/\r?\n/).forEach((s, i) => { if (!s.trim()) return; const k = s.match(/^([0-9a-f]{64})  (\S.*)$/); assert.ok(k, 'SHA256SUMS ' + (i + 1) + '. satır "<sha256>  <yol>" biçiminde değil'); liste.push({ hash: k[1], yol: k[2] }); });
  return liste;
}
const sha = (yol) => crypto.createHash('sha256').update(fs.readFileSync(path.join(VENDOR, yol))).digest('hex');
const kutuphaneler = () => fs.readdirSync(VENDOR, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name);

test('Q8 vendor/ var; SHA256SUMS her dosya için "<sha256>  <yol>" satırı taşır; liste = diskteki dosyalar (SHA256SUMS hariç), tekrar yok, özetler tutar', () => {
  assert.ok(fs.existsSync(VENDOR) && fs.statSync(VENDOR).isDirectory(), 'vendor/ yok'); assert.ok(fs.existsSync(path.join(VENDOR, 'SHA256SUMS')), 'vendor/SHA256SUMS yok');
  const disk = vendorDosyalari().filter(f => f !== 'SHA256SUMS'), liste = sumsOku(), yollar = liste.map(l => l.yol).sort();
  assert.ok(disk.length >= 4, 'vendor boş görünüyor'); assert.equal(new Set(yollar).size, yollar.length, 'SHA256SUMS\'ta tekrar eden yol');
  assert.deepEqual(yollar.filter(y => !disk.includes(y)), [], 'listede olup diskte olmayan'); assert.deepEqual(disk.filter(y => !yollar.includes(y)), [], 'diskte olup listede olmayan (denetimsiz dosya)');
  liste.forEach(l => { assert.ok(!l.yol.startsWith('vendor/') && !l.yol.startsWith('./') && !l.yol.includes('\\'), 'yol vendor/\'a göre ve / ayraçlı olmalı: ' + l.yol); assert.equal(sha(l.yol), l.hash, 'özet tutmuyor (dosya değişmiş): ' + l.yol); });
});

test('Q8 vendor kök düzeni: yalnız vendor.js, SHA256SUMS, README.md, lisans dosyaları ve vendor/<ad>-<sürüm>/ dizinleri; her kütüphane dizininde lisans dosyası var', () => {
  const kok = fs.readdirSync(VENDOR, { withFileTypes: true }), libler = kutuphaneler();
  kok.filter(e => e.isFile()).forEach(e => assert.ok(['vendor.js', 'SHA256SUMS', 'README.md', '.gitattributes'].includes(e.name) || /^(LICENSE|LICENCE|COPYING|NOTICE)/i.test(e.name), 'vendor kökünde beklenmeyen dosya: ' + e.name));
  assert.ok(libler.length >= 2, 'en az pdf.js ve tesseract.js (+core/dil verisi) dizinleri beklenir: ' + libler);
  libler.forEach(d => {
    assert.match(d, /^.+-\d+(\.\d+)*.*$/, 'dizin adı <ad>-<sürüm> biçiminde olmalı: ' + d);
    const var_ = vendorDosyalari().filter(f => f.startsWith(d + '/')).some(f => /^(LICENSE|LICENCE|COPYING|NOTICE)/i.test(path.basename(f)));
    assert.ok(var_, d + ': lisans dosyası (LICENSE*, COPYING*, NOTICE*) yok');
  });
});

test('Q8 vendor/README.md her kütüphane dizininin adını, sürümünü ve kaynağını (adres) anar', () => {
  const readme = fs.readFileSync(path.join(VENDOR, 'README.md'), 'utf8'), satirlar = readme.split(/\r?\n/);
  kutuphaneler().forEach(d => {
    const m = d.match(/^(.+?)-(\d+(?:\.\d+)+.*)$/); assert.ok(m, d); const surum = m[2];
    const i = satirlar.findIndex(s => s.includes(d)); assert.ok(i >= 0, 'README ' + d + ' dizinini anmıyor');
    assert.ok(readme.includes(surum), 'README ' + d + ' sürümünü (' + surum + ') anmıyor');
    const cevre = satirlar.slice(Math.max(0, i - 4), i + 5).join('\n'); assert.ok(/https?:\/\/|github\.com|npmjs|\bnpm\b/i.test(cevre), 'README ' + d + ' kaynağını (adres) anmıyor');
  });
});

test('Q8 vendor/ toplamı ≤ hedefler.json VENDOR_UST_BAYT (20.000.000)', () => {
  const toplam = vendorDosyalari().reduce((a, f) => a + fs.statSync(path.join(VENDOR, f)).size, 0);
  assert.equal(HEDEF.VENDOR_UST_BAYT, 20000000); assert.ok(toplam > 0, 'vendor boş'); assert.ok(toplam <= HEDEF.VENDOR_UST_BAYT, 'vendor ' + toplam + ' bayt > ' + HEDEF.VENDOR_UST_BAYT);
});

/* ---------- (e) vendor.js ---------- */
function yollariTopla(o, yol, cikti) {
  Object.keys(o || {}).forEach(k => { const v = o[k], p = yol + '.' + k; if (k === 'diller') return; if (typeof v === 'string') cikti.push([p, v]); else if (Array.isArray(v)) v.forEach((x, i) => typeof x === 'string' && cikti.push([p + '[' + i + ']', x])); else if (v && typeof v === 'object') yollariTopla(v, p, cikti); });
  return cikti;
}
test('Q8 vendor/vendor.js require edilebilir, sözleşme anahtarlarını taşır ve içindeki her yol gerçekten vardır (site köküne göre, SHA256SUMS\'ta listeli)', () => {
  const V = require(path.join(VENDOR, 'vendor.js'));
  assert.ok(V && V.pdfjs && V.tesseract && V.surumler && typeof V.surumler === 'object');
  ['modul', 'worker'].forEach(k => assert.equal(typeof V.pdfjs[k], 'string', 'pdfjs.' + k)); ['betik', 'worker', 'core', 'dilDizin'].forEach(k => assert.ok(V.tesseract[k], 'tesseract.' + k));
  assert.ok(Array.isArray(V.tesseract.diller) && V.tesseract.diller.includes('eng'), 'diller en az eng');
  const yollar = yollariTopla({ pdfjs: V.pdfjs, tesseract: V.tesseract }, '', []), listeli = new Set(sumsOku().map(l => l.yol));
  assert.ok(yollar.length >= 5);
  yollar.forEach(([ad, v]) => {
    const g = v.replace(/^\.\//, ''); assert.ok(!/^([a-z]+:)?\/\//i.test(g) && !g.startsWith('/'), ad + ': göreli yol olmalı: ' + v);
    const tam = path.join(KOK, g); assert.ok(fs.existsSync(tam), ad + ': yol yok: ' + v);
    if (fs.statSync(tam).isFile() && g.startsWith('vendor/')) assert.ok(listeli.has(g.slice('vendor/'.length)), ad + ': SHA256SUMS\'ta yok: ' + v);
  });
  const dil = path.join(KOK, V.tesseract.dilDizin.replace(/^\.\//, '')); assert.ok(fs.statSync(dil).isDirectory(), 'dilDizin dizin değil');
  V.tesseract.diller.forEach(d => assert.ok(fs.readdirSync(dil).some(f => f.startsWith(d + '.traineddata')), 'dil verisi yok: ' + d));
});

/* ---------- (f) yeni uygulama dosyaları ---------- */
const UYGULAMA = ['soru.js', 'soru-depo.js', 'soru-akis.js', 'soru-ice.js', 'soru-ekran.js'];
const YASAK = [
  ['fetch(', /\bfetch\s*\(/], ['XMLHttpRequest', /XMLHttpRequest/], ['WebSocket', /\bWebSocket\b/], ['sendBeacon', /sendBeacon/], ['http(s)://', /https?:\/\//],
  ['CDN alan adı', /jsdelivr|unpkg|cdnjs|googleapis|gstatic|cloudflare|bootstrapcdn|jquery\.com|\/\/cdn\./i]
];
test('Q8 yeni uygulama dosyaları var ve ağ kodu / CDN alan adı içermez (fetch(, XMLHttpRequest, WebSocket, sendBeacon, http(s)://, jsdelivr/unpkg/cdnjs/googleapis/gstatic/cloudflare); import() ve new Worker serbest', () => {
  const bulgu = [];
  UYGULAMA.forEach(f => {
    const yol = path.join(KOK, f); assert.ok(fs.existsSync(yol), f + ' yok');
    fs.readFileSync(yol, 'utf8').split(/\r?\n/).forEach((s, i) => { const temiz = s.split('http://www.w3.org/2000/svg').join(''); YASAK.forEach(([ad, re]) => { if (re.test(temiz)) bulgu.push(f + ':' + (i + 1) + ' [' + ad + '] ' + s.trim().slice(0, 100)); }); });
  });
  assert.deepEqual(bulgu, []);
});

test('Q8 yasak desen taraması kendini sınar: bilinen ihlal satırları yakalanır, svg ad alanı ve import()/new Worker yakalanmaz', () => {
  const yakala = (s) => YASAK.filter(([, re]) => re.test(s.split('http://www.w3.org/2000/svg').join(''))).map(x => x[0]);
  assert.ok(yakala('const r = await fetch(url)').includes('fetch(')); assert.ok(yakala('new XMLHttpRequest()').length); assert.ok(yakala("navigator.sendBeacon('/x')").length);
  assert.ok(yakala('import("https://cdn.jsdelivr.net/npm/x")').length >= 2); assert.ok(yakala("src = '//unpkg.com/x'").length);
  assert.equal(yakala("const ns = 'http://www.w3.org/2000/svg'").length, 0); assert.equal(yakala("const m = await import('./vendor/pdfjs-1/pdf.mjs'); new Worker(w)").length, 0);
});

test('Q8 index.html yeni betikleri logic.js\'ten sonra, app.js\'ten önce yükler; sw.js hepsini CEKIRDEK\'e alır, vendor/ yolunu çalışma-zamanı önbelleği için anar ama kurulum listesine koymaz', () => {
  const html = fs.readFileSync(path.join(KOK, 'index.html'), 'utf8'), sw = fs.readFileSync(path.join(KOK, 'sw.js'), 'utf8');
  const sira = (f) => html.search(new RegExp('<script[^>]*\\bsrc=["\']\\.?/?' + f.replace('.', '\\.') + '["\']'));
  const logic = sira('logic.js'), app = sira('app.js'); assert.ok(logic >= 0 && app > logic);
  UYGULAMA.forEach(f => { const i = sira(f); assert.ok(i > logic && i < app, 'index.html ' + f + ' betiğini logic.js\'ten sonra, app.js\'ten önce yüklemeli (bulunan konum ' + i + ')'); });
  const cekirdek = (sw.match(/CEKIRDEK\s*=\s*\[([\s\S]*?)\]/) || [])[1]; assert.ok(cekirdek, 'sw.js CEKIRDEK listesi okunamadı');
  UYGULAMA.forEach(f => assert.ok(cekirdek.includes("'" + f + "'") || cekirdek.includes('"' + f + '"'), 'sw.js CEKIRDEK ' + f + ' dosyasını içermiyor'));
  assert.ok(!/vendor\//.test(cekirdek), 'vendor/ dosyaları kurulumda değil ilk kullanımda önbelleğe alınmalı (CEKIRDEK\'te olmamalı)');
  assert.ok(/vendor\//.test(sw), 'sw.js vendor/ yolunu (çalışma-zamanı önbelleği) anmıyor');
});
