/* KAPI A5: yeni kodda ağ/API yok (IMPLEMENTATION.md, Pazarlık edilemez 2).
   Çalıştır: node --test test/gate-a5-ag-yok.test.js

   Taranan: temel commit ca3e8dd'ye göre EKLENEN satırlar (`git diff ca3e8dd -U0`, çalışma ağacı dahil)
            + izlenmeyen/yeni dosyaların TAMAMI (`git ls-files --others --exclude-standard`).
   Hariç:   sync.js, firebase-config.js, test/, reports/, *.md, .git.
   Yasak:   fetch( çağrısı, XMLHttpRequest, WebSocket, sendBeacon, http(s):// (yalnız w3.org svg ad alanı serbest).
   VARSAYIM: ikili dosyalar (NUL baytı içeren) taranmaz. addEventListener('fetch', ...) çağrı değildir, serbest.
   Taramacı bir fonksiyondur ve kendi kendini bilinen ihlal örnekleriyle doğrular (aşağıdaki iç kontroller). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');

const KOK = path.resolve(__dirname, '..');
const TEMEL = 'ca3e8dd';
const HARIC_DOSYA = ['sync.js', 'firebase-config.js'];
// vendor/: üçüncü taraf hazır kütüphane dosyaları (Soru bankası, 12-03 Emre onayı); bütünlüğü Q8 (SHA256SUMS, lisans), uygulama kodunun ağ yasağı Q8'de ayrıca taranır.
const HARIC_ON_EK = ['test/', 'reports/', '.git/', 'vendor/', 'api/']; // api/: Aşama 2 sunucu kodu (PHP, tarayıcı dışı); istemci ağ yasağı sync.js dışında sürer
const SVG_SERBEST = 'http://www.w3.org/2000/svg';
const DESENLER = [
  { ad: 'fetch(', re: /\bfetch\s*\(/ },
  { ad: 'XMLHttpRequest', re: /XMLHttpRequest/ },
  { ad: 'WebSocket', re: /\bWebSocket\b/ },
  { ad: 'sendBeacon', re: /sendBeacon/ },
  { ad: 'http(s)://', re: /https?:\/\// }
];

function haricMi(yol) {
  const p = yol.replace(/\\/g, '/');
  if (HARIC_DOSYA.indexOf(p) >= 0) return true;
  if (HARIC_ON_EK.some(e => p.indexOf(e) === 0)) return true;
  if (/\.md$/i.test(p)) return true;
  if (p === '.git' || p.indexOf('.git/') === 0) return true;
  return false;
}

/* Tek satırı tarar; ihlal desenlerinin adlarını döner. */
function satirTara(satir) {
  const temiz = satir.split(SVG_SERBEST).join('');
  return DESENLER.filter(d => d.re.test(temiz)).map(d => d.ad);
}
/* dosya adı + metin → [{dosya, satir, metin, desen}] */
function metinTara(dosya, metin) {
  const bulgu = [];
  metin.split(/\r?\n/).forEach((s, i) => { satirTara(s).forEach(d => bulgu.push({ dosya: dosya, satir: i + 1, metin: s.trim().slice(0, 160), desen: d })); });
  return bulgu;
}
/* `git diff -U0` çıktısından eklenen satırlar: [{dosya, satir, metin}] (hariç tutulanlar elenir) */
function diffEklenenler(diff) {
  const cikti = []; let dosya = null, no = 0;
  diff.split(/\r?\n/).forEach((s) => {
    if (s.indexOf('+++ ') === 0) { const m = s.match(/^\+\+\+ b\/(.+)$/); dosya = m ? m[1] : null; return; }
    if (s.indexOf('--- ') === 0 || s.indexOf('diff --git') === 0) return;
    const h = s.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/);
    if (h) { no = +h[1]; return; }
    if (dosya && s[0] === '+') { cikti.push({ dosya: dosya, satir: no, metin: s.slice(1) }); no++; }
  });
  return cikti.filter(x => !haricMi(x.dosya));
}
function git(args) {
  const r = cp.spawnSync('git', ['-c', 'core.quotepath=false'].concat(args), { cwd: KOK, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error('git ' + args.join(' ') + ' başarısız: ' + (r.stderr || '').trim());
  return r.stdout;
}
function taramaYap() {
  const bulgu = [];
  git(['cat-file', '-t', TEMEL]); // temel commit yoksa istisna → kapı FAIL
  diffEklenenler(git(['diff', TEMEL, '-U0', '--no-color', '--no-ext-diff', '--no-renames'])).forEach((x) => {
    satirTara(x.metin).forEach(d => bulgu.push({ dosya: x.dosya, satir: x.satir, metin: x.metin.trim().slice(0, 160), desen: d }));
  });
  const yeni = git(['ls-files', '--others', '--exclude-standard']).split(/\r?\n/).filter(Boolean);
  let taranan = 0, ikili = 0;
  yeni.forEach((f) => {
    if (haricMi(f)) return;
    const buf = fs.readFileSync(path.join(KOK, f));
    if (buf.indexOf(0) >= 0) { ikili++; return; }
    taranan++;
    metinTara(f, buf.toString('utf8')).forEach(b => bulgu.push(b));
  });
  return { bulgu: bulgu, yeniDosya: yeni.filter(f => !haricMi(f)).length, taranan: taranan, ikili: ikili };
}

/* ---- İç kontroller: tarayıcı kendi kapısını doğrular ---- */
test('A5 iç kontrol: bilinen ihlal metinleri yakalanır', () => {
  assert.deepEqual(satirTara('const r = fetch("x")').sort(), ['fetch(']);
  assert.deepEqual(satirTara('await fetch (u)'), ['fetch(']);
  assert.deepEqual(satirTara('window.fetch(u)'), ['fetch(']);
  assert.deepEqual(satirTara('var x = new XMLHttpRequest();'), ['XMLHttpRequest']);
  assert.deepEqual(satirTara('new WebSocket("w")'), ['WebSocket']);
  assert.deepEqual(satirTara('navigator.sendBeacon(a, b)'), ['sendBeacon']);
  assert.deepEqual(satirTara('var u = "https://ornek.test/api";'), ['http(s)://']);
  assert.deepEqual(satirTara('var u = "http://ornek.test";'), ['http(s)://']);
  assert.deepEqual(satirTara('<svg xmlns="http://www.w3.org/2000/svg"> fetch(x)').sort(), ['fetch(']);
  const b = metinTara('ornek.js', 'a\nb\nfetch(u)\nc');
  assert.deepEqual(b.map(x => [x.dosya, x.satir, x.desen]), [['ornek.js', 3, 'fetch(']], 'dosya:satır doğru raporlanmalı');
});

test('A5 iç kontrol: serbest olanlar yakalanmaz', () => {
  assert.deepEqual(satirTara("self.addEventListener('fetch', function (e) {})"), [], "addEventListener('fetch') serbest");
  assert.deepEqual(satirTara('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8">'), [], 'w3.org svg ad alanı serbest');
  assert.deepEqual(satirTara('refetch = 1; prefetchX'), [], 'sözcük sınırı');
  assert.deepEqual(satirTara('// ağ yok'), []);
});

test('A5 iç kontrol: diff ayrıştırıcı satır numaralarını ve hariç tutmayı doğru işler', () => {
  const diff = [
    'diff --git a/app.js b/app.js', '--- a/app.js', '+++ b/app.js', '@@ -10,0 +11,2 @@', '+ilk', '+fetch(u)',
    '@@ -30 +33 @@', '-eski', '+yeni',
    'diff --git a/sync.js b/sync.js', '--- a/sync.js', '+++ b/sync.js', '@@ -1 +1 @@', '+fetch(a)',
    'diff --git a/test/x.js b/test/x.js', '--- a/test/x.js', '+++ b/test/x.js', '@@ -0,0 +1 @@', '+fetch(a)',
    'diff --git a/README.md b/README.md', '--- a/README.md', '+++ b/README.md', '@@ -0,0 +1 @@', '+https://x.test'
  ].join('\n');
  const e = diffEklenenler(diff);
  assert.deepEqual(e.map(x => [x.dosya, x.satir, x.metin]), [['app.js', 11, 'ilk'], ['app.js', 12, 'fetch(u)'], ['app.js', 33, 'yeni']]);
});

test('A5 iç kontrol: hariç tutma kuralları', () => {
  ['sync.js', 'firebase-config.js', 'test/a.js', 'reports/x.txt', 'IMPLEMENTATION.md', 'a/b.md', '.git/config'].forEach(p => assert.equal(haricMi(p), true, p));
  ['app.js', 'logic.js', 'sw.js', 'index.html', 'style.css', 'manifest.webmanifest', 'bosluk.js', 'fonts/x.woff2'].forEach(p => assert.equal(haricMi(p), false, p));
});

/* ---- Asıl kapı ---- */
test('A5: eklenen satırlarda ve yeni dosyalarda ağ/API deseni yok', () => {
  const t = taramaYap();
  const ozet = 'taranan yeni dosya: ' + t.taranan + ' (ikili atlanan: ' + t.ikili + ')';
  if (t.bulgu.length) {
    const satirlar = t.bulgu.map(b => '  ' + b.dosya + ':' + b.satir + ': [' + b.desen + '] ' + b.metin);
    assert.fail('Yasak desen bulundu (' + t.bulgu.length + '):\n' + satirlar.join('\n') + '\n' + ozet);
  }
});
