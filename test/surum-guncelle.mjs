// Bayatlık özeti: sw.js'deki çekirdek dosya listesinin sha256 özetini hesaplar.
//   node test/surum-guncelle.mjs            sw.js'deki ICERIK ve SURUM satırlarını günceller (yalnız değişmişse yazar).
//   node test/surum-guncelle.mjs --kontrol  yalnız denetler; güncelse 0, bayatsa 1 (dosya yazmaz).
// Tarif test/gate-b3-cevrimdisi.mjs başındaki SABİT TARİF ile aynıdır:
//   çekirdek yollar sw.js dizgi sabitlerinden (yorumlar atılır, sw.js hariç), './' = index.html, sıralı;
//   her yol için sha256'ya yol, '\n', içerik (metin uzantılarında CRLF→LF), '\n' verilir.
// SURUM = 'v-' + özetin ilk 10 karakteri: içerik değişince sürüm de değişir.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const METIN_UZANTI = ['.html', '.js', '.mjs', '.css', '.svg', '.webmanifest', '.json'];
const YOL_RE = /^(\.\/|\/)?[\w\-./]+\.(html|js|mjs|css|svg|webmanifest|json|woff2?|ttf|png|ico)$/i;

function kokBul() {
  const betikKok = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  for (const aday of [betikKok, process.cwd()]) {
    if (fs.existsSync(path.join(aday, 'sw.js'))) return aday;
  }
  return null;
}

function cekirdekYollar(sw) {
  const temiz = sw.replace(/\/\*[\s\S]*?\*\//g, '').split(/\r?\n/).filter(s => !/^\s*\/\//.test(s)).join('\n');
  const yollar = new Set();
  const re = /(['"])([^'"\n]*)\1/g;
  let m;
  while ((m = re.exec(temiz))) {
    const v = m[2];
    if (v === './') { yollar.add('index.html'); continue; }
    if (/^https?:/i.test(v)) continue;
    if (YOL_RE.test(v)) yollar.add(v.replace(/^(\.\/|\/)+/, ''));
  }
  yollar.delete('sw.js');
  return [...yollar].sort();
}

function ozet(yollar, kok) {
  const h = crypto.createHash('sha256');
  for (const yol of yollar) {
    let b = fs.readFileSync(path.join(kok, yol));
    if (METIN_UZANTI.includes(path.extname(yol).toLowerCase())) b = Buffer.from(b.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
    h.update(yol, 'utf8'); h.update('\n'); h.update(b); h.update('\n');
  }
  return h.digest('hex');
}

const kontrolModu = process.argv.includes('--kontrol');
const kok = kokBul();
if (!kok) { console.error('sw.js bulunamadı (betiğin üst dizini ya da cwd).'); process.exit(2); }
const swYol = path.join(kok, 'sw.js');
const sw = fs.readFileSync(swYol, 'utf8');
const yollar = cekirdekYollar(sw);
const yok = yollar.filter(y => !fs.existsSync(path.join(kok, y)));
if (yok.length) { console.error('sw.js listesindeki dosyalar diskte yok: ' + yok.join(', ')); process.exit(2); }

const hesap = ozet(yollar, kok);
const surum = 'v-' + hesap.slice(0, 10);
const icerikRe = /(\/\/\s*ICERIK:\s*)([0-9a-f]{64})/i;
const surumRe = /(var\s+SURUM\s*=\s*)(['"])([^'"]*)\2/;
const iM = sw.match(icerikRe), sM = sw.match(surumRe);
if (!iM) { console.error('sw.js içinde `// ICERIK: <sha256>` satırı yok.'); process.exit(2); }
if (!sM) { console.error("sw.js içinde `var SURUM = '...'` satırı yok."); process.exit(2); }

const guncel = iM[2].toLowerCase() === hesap && sM[3] === surum;

if (kontrolModu) {
  if (guncel) { console.log('güncel: ' + surum + ' (' + yollar.length + ' dosya)'); process.exit(0); }
  console.error('BAYAT: çekirdek dosyalar değişti ama sw.js ICERIK/SURUM güncellenmedi.');
  console.error('  sw.js: ' + iM[2].toLowerCase().slice(0, 12) + ' / ' + sM[3] + '  hesaplanan: ' + hesap.slice(0, 12) + ' / ' + surum);
  console.error('  Düzelt: node test/surum-guncelle.mjs');
  process.exit(1);
}

if (guncel) { console.log('zaten güncel: ' + surum + ' (' + yollar.length + ' dosya)'); process.exit(0); }
const yeni = sw.replace(icerikRe, (_, a) => a + hesap).replace(surumRe, (_, a, q) => a + q + surum + q);
fs.writeFileSync(swYol, yeni);
console.log('güncellendi: ' + sM[3] + ' -> ' + surum + ' (' + yollar.length + ' dosya)');
