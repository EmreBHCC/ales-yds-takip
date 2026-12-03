/* KAPI H9: depo temiz: gerçek kelime listesi repoda yok, fixture küçük, yeni kodda ağ yok (Pazarlık edilemez 1 ve 5).
   Çalıştır: node --test test/gate-h9-depo-temiz.test.js

   Ölçülen:
   1) İzlenen dosyalar (git ls-files; çalışma ağacında silinmiş olanlar atlanır) + izlenmeyen ama silinmeyen dosyalar (git ls-files --others
      --exclude-standard): hiçbir metin dosyasında ≥100 satır "kelime - karşılık" biçimli içerik yok.
   2) Veri dosyaları (.txt .tsv .csv .list .lst .dat; reports/ hariç, çünkü o klasör kapı/vitrin çıktısıdır) ve adında fixture/fikstur geçen
      veri dosyaları ≤30 satır. test/ altındaki herhangi bir dosyada >30 "kelime - karşılık" biçimli satır yok (sabit liste gömülmüş olmasın;
      sentetik veri test/havuz-fixture.js üretecindendir).
   3) Yeni kodda (temel: main 4781974; çalışma ağacı + izlenmeyen dosyalar dahil) fetch(, XMLHttpRequest, WebSocket, sendBeacon, EventSource,
      importScripts(, dinamik import(, http(s):// ve .com/.org/.edu/.gov alan adı, protokolsüz //alan src/href yok. Hariç: test/, reports/, *.md, .git.
      sync.js ve firebase-config.js bu taramadan MUAF DEĞİL ama sync.js için yalnız temele göre EKLENEN satırlar taranır (A5 sync.js'i hiç taramaz;
      burada tamamlanır: it() boyut koruması dışında sync.js'e ağ kodu eklenmemeli). firebase-config.js eklenen satırlarda taranır.
   A5/A8 ile çakışma: A5 temel ca3e8dd'ye göre fetch/XHR/WebSocket/sendBeacon/http(s):// tarar ve sync.js'i dışarıda bırakır; A8 ikili/kişi adı.
      Burada eklenenler: sync.js diff taraması, EventSource/importScripts/import()/alan adı/protokolsüz URL, kelime listesi taraması, fixture boyutu.
   Bulduğu satırı yazar (dosya:satır: [desen] metin). Kelime listesi bulgusunda dosya ve sayı yazılır, satır metni YAZILMAZ (listeyi raporlara sızdırmamak için).
   İHLALDE: 6.850 satırlık liste (ya da ≥100 satırı) repoya girer; fixture dosyası 30 satırı aşar; havuz koduna fetch/XHR/WebSocket eklenir;
            sync.js'e it() koruması dışında ağ çağrısı eklenir.

   VARSAYIM: "kelime - karşılık biçimli satır" = baştaki/sondaki tırnak, virgül, köşeli parantez atıldıktan sonra: İngilizce kısım harfle başlar
             ve yalnız harf/boşluk/kesme/tire içerir (en çok 4 sözcük, ≤40 karakter), ardından ayraç (" - ", " – ", " — ", "=", ";", sekme ya da
             yazılı \t), ardından en çok 120 karakterlik, en az bir harf içeren ve ( ) { } [ ] < > = + * $ ` ; : / \ | içermeyen karşılık gelir; İngilizce kısım
             kod anahtar sözcüğü (var, const, return ...) içermez. Markdown madde işaretli satırlar (başı "-"/"*") eşleşmez. Bu sezgisel desen kodu
             eler ama gerçek bir listeyi (ayraçlı "en - tr" satırları) yakalar; başka biçimli (ör. JSON nesne dizisi) liste için yakalama garantisi YOK.
   VARSAYIM: "fixture dosyası" = veri uzantılı dosya; JS fixture'ın kendisi (test/havuz-fixture.js) kod olduğundan satır sayısı sınırına değil
             kelime-biçimli satır sayımına (≤30) tabidir.
   VARSAYIM: alan adı deseni .com/.org/.edu/.gov ile sınırlıdır; ".net" bilerek yok (kodda `x.net` ALES net alanı var, yanlış alarm verir). Bu yüzden example.net gibi bir adres
             http(s):// olmadan yazılırsa kaçar; http(s):// ile yazılan her adres yakalanır.
   VARSAYIM: ikili dosyalar (NUL içeren) taranmaz; ≥2 MB metin dosyaları da kelime listesi taramasına dahildir (bellekte okunur).
   VARSAYIM: temel commit 4781974 (dal kelime-havuzu'nun ayrıldığı main) yoksa kapı FAIL olur (istisna). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');

const KOK = path.resolve(__dirname, '..');
const TEMEL = '4781974';
const LISTE_ESIK = 100, FIXTURE_UST = 30;
const VERI_UZANTI = ['.txt', '.tsv', '.csv', '.list', '.lst', '.dat'];
// vendor/: üçüncü taraf hazır kütüphane dosyaları (Soru bankası, 12-03 Emre onayı); bütünlüğü Q8 (SHA256SUMS, lisans) denetler.
const HARIC_ON_EK = ['test/', 'reports/', '.git/', 'vendor/'];
const SVG_SERBEST = 'http://www.w3.org/2000/svg';
const AG_DESENLERI = [
  { ad: 'fetch(', re: /\bfetch\s*\(/ },
  { ad: 'XMLHttpRequest', re: /XMLHttpRequest/ },
  { ad: 'WebSocket', re: /\bWebSocket\b/ },
  { ad: 'sendBeacon', re: /sendBeacon/ },
  { ad: 'EventSource', re: /\bEventSource\b/ },
  { ad: 'importScripts(', re: /\bimportScripts\s*\(/ },
  { ad: 'import(', re: /(^|[^\w.])import\s*\(/ },
  { ad: 'http(s)://', re: /https?:\/\// },
  { ad: 'alan adı', re: /\b[a-z0-9-]+\.(com|org|edu|gov)\b/i },
  { ad: 'protokolsüz URL', re: /(?:src|href|action)\s*=\s*["']\/\/[a-z]/i }
];

function git(args, izinli) {
  const r = cp.spawnSync('git', ['-c', 'core.quotepath=false'].concat(args), { cwd: KOK, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0 && (izinli || []).indexOf(r.status) < 0) throw new Error('git ' + args.join(' ') + ' başarısız: ' + (r.stderr || '').trim());
  return r.stdout;
}
const satirlar = (c) => c.split(/\r?\n/).filter(Boolean);
const posix = (p) => p.replace(/\\/g, '/');

/* ---- kelime-biçimli satır ---- */
const EN_KISIM = /^[A-Za-z][A-Za-z' -]{0,39}$/;
const KOD_ANAHTAR = /(^|\s)(var|let|const|return|if|else|for|while|function|case|new|typeof|await|async|import|export|class|throw|assert|test)(\s|$)/;
const AYRAC = /\s[-–—]\s|\s*=\s*|\s*;\s*|\t|\\t/;
function kelimeSatiriMi(ham) {
  let s = ham.replace(/^[\s'"`\[\{(]+/, '').replace(/[\s'"`,\]\})]+$/, '');
  if (!s || /^[-*#>]/.test(s)) return false;
  const m = s.match(new RegExp('^(.+?)(' + AYRAC.source + ')(.+)$'));
  if (!m) return false;
  const en = m[1].trim(), tr = m[3].trim();
  if (!EN_KISIM.test(en) || en.split(/\s+/).length > 4 || en.length < 2) return false;
  if (KOD_ANAHTAR.test(en)) return false;                    // "return a - b" gibi kod ifadeleri
  if (/[(){}\[\]<>=+*$`;:\/\\|]/.test(tr)) return false;     // karşılık kısmında kod noktalaması yok
  return tr.length >= 2 && tr.length <= 120 && /\p{L}/u.test(tr);
}
const kelimeSatirSayisi = (metin) => metin.split(/\r?\n/).reduce((n, s) => n + (kelimeSatiriMi(s) ? 1 : 0), 0);

/* ---- dosya listesi ---- */
function dosyalar() {
  const izlenen = satirlar(git(['ls-files']));
  const yeni = satirlar(git(['ls-files', '--others', '--exclude-standard']));
  const hepsi = Array.from(new Set(izlenen.concat(yeni).map(posix))).filter(f => !f.startsWith('.git/'));
  return hepsi.filter(f => fs.existsSync(path.join(KOK, f)) && fs.statSync(path.join(KOK, f)).isFile());
}
function metinOku(f) {
  const buf = fs.readFileSync(path.join(KOK, f));
  if (buf.indexOf(0) >= 0) return null;
  return buf.toString('utf8');
}
function listeTara(f, metin) {
  const n = kelimeSatirSayisi(metin), toplamSatir = metin.split(/\r?\n/).length;
  const ihlal = [];
  if (n >= LISTE_ESIK) ihlal.push(f + ': ' + n + ' kelime-karşılık biçimli satır (sınır ' + (LISTE_ESIK - 1) + '): kelime listesi repoda');
  const veri = VERI_UZANTI.indexOf(path.extname(f).toLowerCase()) >= 0 && !f.startsWith('reports/');
  const fikstur = /fixture|fikstur/i.test(path.basename(f)) && /\.(txt|tsv|csv|json|list|lst|dat)$/i.test(f);
  if ((veri || fikstur) && toplamSatir > FIXTURE_UST) ihlal.push(f + ': veri/fixture dosyası ' + toplamSatir + ' satır (sınır ' + FIXTURE_UST + ')');
  if (f.startsWith('test/') && n > FIXTURE_UST) ihlal.push(f + ': test dosyasında ' + n + ' kelime-karşılık biçimli satır (sınır ' + FIXTURE_UST + '): sabit liste, üreteç kullanılmalı');
  return ihlal;
}

/* ---- ağ deseni taraması (eklenen satırlar) ---- */
function haricMi(yol) {
  const p = posix(yol);
  return HARIC_ON_EK.some(e => p.indexOf(e) === 0) || /\.md$/i.test(p);
}
function satirTara(satir) {
  const temiz = satir.split(SVG_SERBEST).join('');
  if (/addEventListener\(\s*['"]fetch['"]/.test(temiz)) return AG_DESENLERI.filter(d => d.ad !== 'fetch(' && d.re.test(temiz)).map(d => d.ad);
  return AG_DESENLERI.filter(d => d.re.test(temiz)).map(d => d.ad);
}
function diffEklenenler(diff) {
  const cikti = []; let dosya = null, no = 0;
  diff.split(/\r?\n/).forEach((s) => {
    if (s.indexOf('+++ ') === 0) { const m = s.match(/^\+\+\+ b\/(.+)$/); dosya = m ? m[1] : null; return; }
    if (s.indexOf('--- ') === 0 || s.indexOf('diff --git') === 0) return;
    const h = s.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/);
    if (h) { no = +h[1]; return; }
    if (dosya && s[0] === '+') { cikti.push({ dosya: posix(dosya), satir: no, metin: s.slice(1) }); no++; }
  });
  return cikti;
}
/* temele göre eklenen satırlar + izlenmeyen dosyaların tamamı; test/ reports/ *.md hariç */
function eklenenKod() {
  git(['cat-file', '-t', TEMEL]); // temel yoksa istisna → FAIL
  const eklenen = diffEklenenler(git(['diff', TEMEL, '-U0', '--no-color', '--no-ext-diff', '--no-renames']));
  satirlar(git(['ls-files', '--others', '--exclude-standard'])).forEach((f) => {
    const m = metinOku(posix(f)); if (m === null) return;
    m.split(/\r?\n/).forEach((s, i) => eklenen.push({ dosya: posix(f), satir: i + 1, metin: s }));
  });
  return eklenen.filter(x => !haricMi(x.dosya));
}
function agBulgulari(eklenen) {
  const b = [];
  eklenen.forEach(x => satirTara(x.metin).forEach(d => b.push(x.dosya + ':' + x.satir + ': [' + d + '] ' + x.metin.trim().slice(0, 160))));
  return b;
}

/* ---- iç kontroller: tarayıcılar kendi kapısını doğrular ---- */
test('H9 iç kontrol: kelime-karşılık satırı tanıma', () => {
  ['alpha - beta', 'rely on - güvenmek', 'enhance = geliştirmek', 'boost;artırmak', 'abc\tdef', '  "xbalo - öğe yüklü",', "'word\\tkarşılık'", 'two words – karşılık'].forEach(s => assert.equal(kelimeSatiriMi(s), true, s));
  ['', '- madde - başka', '* madde - başka', '# başlık - x', 'const a = 5;', 'Bu bir cümle, tire - var ama başı çok uzun bir cümle olduğu için eşleşmemeli gerçekten', 'x - 123', 'bir iki üç dört beş - altı'].forEach(s => assert.equal(kelimeSatiriMi(s), false, s));
});
test('H9 iç kontrol: eşik sayımı (99 geçer, 100 yakalanır; fixture 31 satır yakalanır)', () => {
  const metin = (n) => Array.from({ length: n }, (_, i) => 'w' + String.fromCharCode(97 + (i % 26)) + ' - karşılık ' + i).join('\n');
  assert.deepEqual(listeTara('a.js', metin(99)), []);
  assert.equal(listeTara('a.js', metin(100)).length, 1);
  assert.equal(listeTara('veri.txt', metin(31)).length, 1, 'veri dosyası 31 satır');
  assert.deepEqual(listeTara('veri.txt', metin(30)), []);
  assert.equal(listeTara('test/a.js', metin(31)).length, 1, 'test dosyasında 31 liste satırı');
  assert.deepEqual(listeTara('reports/x.txt', metin(40)), [], 'reports/ veri-uzantı kuralından muaf (ama ≥100 kuralı geçerli)');
  assert.equal(listeTara('reports/x.txt', metin(100)).length, 1);
  assert.deepEqual(listeTara('a.md', '- x - y\n- z - w'), []);
});
test('H9 iç kontrol: ağ desenleri', () => {
  const bul = (s) => satirTara(s).sort();
  assert.deepEqual(bul('fetch(u)'), ['fetch(']);
  assert.deepEqual(bul('new XMLHttpRequest()'), ['XMLHttpRequest']);
  assert.deepEqual(bul('new WebSocket(x)'), ['WebSocket']);
  assert.deepEqual(bul('navigator.sendBeacon(a)'), ['sendBeacon']);
  assert.deepEqual(bul('new EventSource(x)'), ['EventSource']);
  assert.deepEqual(bul('importScripts("a.js")'), ['importScripts(']);
  assert.deepEqual(bul('const m = await import("./x.js")'), ['import(']);
  assert.deepEqual(bul('var u = "https://ornek.test/api"'), ['http(s)://']);
  assert.deepEqual(bul('var u = "ornek.com/api"'), ['alan adı']);
  assert.deepEqual(bul('<script src="//cdn.x/a.js">'), ['protokolsüz URL']);
  assert.deepEqual(bul("self.addEventListener('fetch', function (e) {})"), []);
  assert.deepEqual(bul('<svg xmlns="http://www.w3.org/2000/svg">'), []);
  assert.deepEqual(bul('k.tr = "x"; app.js; style.css; refetch(); prefetchX'), []);
  assert.deepEqual(bul('a += x.net - mx; o.net = 1; alesNet.net'), [], '.net alan adı sayılmaz: kodda net alanı var (Boşluk/ALES netleri)');
});
test('H9 iç kontrol: diff ayrıştırma + hariç tutma (sync.js hariç DEĞİL)', () => {
  const diff = ['diff --git a/sync.js b/sync.js', '--- a/sync.js', '+++ b/sync.js', '@@ -85,0 +86,2 @@', '+ok', '+fetch(u)', 'diff --git a/test/x.js b/test/x.js', '--- a/test/x.js', '+++ b/test/x.js', '@@ -0,0 +1 @@', '+fetch(a)', 'diff --git a/NOT.md b/NOT.md', '--- a/NOT.md', '+++ b/NOT.md', '@@ -0,0 +1 @@', '+https://x.test'].join('\n');
  const e = diffEklenenler(diff).filter(x => !haricMi(x.dosya));
  assert.deepEqual(agBulgulari(e), ['sync.js:87: [fetch(] fetch(u)']);
});

/* ---- asıl kapı ---- */
test('H9: izlenen ve izlenmeyen (silinmemiş) dosyalarda ≥100 satırlık kelime listesi yok; fixture/test dosyaları küçük', () => {
  const f = dosyalar();
  assert.ok(f.length > 10, 'dosya listesi boş görünüyor: ' + f.length);
  const ihlal = []; let tarandi = 0, ikili = 0;
  f.forEach((d) => { const m = metinOku(d); if (m === null) { ikili++; return; } tarandi++; listeTara(d, m).forEach(x => ihlal.push(x)); });
  if (ihlal.length) assert.fail('Depoda kelime listesi / büyük fixture bulundu (' + ihlal.length + '):\n  ' + ihlal.join('\n  ') + '\ntaranan metin dosyası: ' + tarandi + ' (ikili atlanan: ' + ikili + ')');
});

test('H9: temele (4781974) göre eklenen kodda (sync.js dahil) ağ/API/dış alan adı yok', () => {
  const b = agBulgulari(eklenenKod());
  if (b.length) assert.fail('Yasak desen bulundu (' + b.length + '):\n  ' + b.join('\n  '));
});

test('H9: sync.js değişikliği yalnız it() boyut korumasıdır: temele göre eklenen satırlar ağ kodu içermez ve ayarla(hata) iletisi 1 MiB söyler', () => {
  const diff = git(['diff', TEMEL, '-U0', '--no-color', '--no-ext-diff', '--no-renames', '--', 'sync.js']);
  const ek = diffEklenenler(diff);
  const kotu = agBulgulari(ek);
  assert.deepEqual(kotu, [], 'sync.js\'e eklenen ağ kodu');
  // pozitif iz: kod yazıldıktan sonra sync.js boyut korumasını içermeli (kod yokken bu iddia da FAIL: koruma henüz yok)
  const kaynak = fs.readFileSync(path.join(KOK, 'sync.js'), 'utf8');
  assert.ok(/durumBoyutu/.test(kaynak) && /1\s*MiB/.test(kaynak), 'sync.js it() boyut koruması yok (Logic.durumBoyutu / "1 MiB" iletisi bulunamadı)');
});
