/* KAPI A8: depo temiz: ikili/paket dosyası ve çözümlenmiş uygulama kaynağı yok; bir kişi adı hiçbir dosyada geçmiyor.
   Çalıştır: node --test test/gate-a8-depo-temiz.test.js

   Kişi adı bu dosyada PARÇALARLA birleştirilir; hiçbir yerde tek parça yazılmaz (kapı kendi kendine takılmasın,
   rapor çıktılarına da sızmasın: ihlalde yalnız dosya:satır yazılır, satır metni YAZILMAZ).
   Taranan: git ls-files (izlenen) + git ls-files --others --exclude-standard (izlenmeyen/yeni) + çalışma ağacı yürüyüşü
   (.git ve node_modules hariç). Ayrıca izlenenler için `git grep -i`.
   VARSAYIM: çözümlenmiş kaynak = yol bileşeninde apktool/jadx/smali/decompil geçmesi ya da apktool.yml. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');

const KOK = path.resolve(__dirname, '..');
const AD = ['emir', 'han'].join('');
const YASAK_UZANTI = ['.apk', '.dex', '.so', '.smali', '.jar', '.aab', '.xapk'];
const COZUMLENMIS = /(apktool|jadx|smali|decompil)/i;

function git(args, izinliKod) {
  const r = cp.spawnSync('git', ['-c', 'core.quotepath=false'].concat(args), { cwd: KOK, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0 && (izinliKod || []).indexOf(r.status) < 0) throw new Error('git ' + args[0] + ' başarısız (' + r.status + '): ' + (r.stderr || '').trim());
  return r;
}
function liste(args) { return git(args).stdout.split(/\r?\n/).filter(Boolean); }
function yuru(dizin, onek, cikti) {
  fs.readdirSync(dizin, { withFileTypes: true }).forEach((e) => {
    if (e.name === '.git' || e.name === 'node_modules') return;
    const g = onek ? onek + '/' + e.name : e.name;
    cikti.push(g);
    if (e.isDirectory()) yuru(path.join(dizin, e.name), g, cikti);
  });
  return cikti;
}
const izlenen = () => liste(['ls-files']);
const izlenmeyen = () => liste(['ls-files', '--others', '--exclude-standard']);
const calismaAgaci = () => yuru(KOK, '', []);

test('A8: izlenen dosyalarda .apk/.dex/.so/.smali/.jar yok', () => {
  const kotu = izlenen().filter(f => YASAK_UZANTI.indexOf(path.extname(f).toLowerCase()) >= 0);
  assert.deepEqual(kotu, [], 'yasak uzantılı izlenen dosya');
});

test('A8: çalışma ağacında (izlenmeyenler dahil) ikili paket dosyası yok', () => {
  const kotu = calismaAgaci().filter(f => YASAK_UZANTI.indexOf(path.extname(f).toLowerCase()) >= 0);
  assert.deepEqual(kotu, [], 'yasak uzantılı dosya çalışma ağacında');
});

test('A8: çözümlenmiş uygulama kaynağı (apktool/jadx/smali) klasör ya da dosya adı yok', () => {
  const kotu = calismaAgaci().concat(izlenen()).filter(f => f.split('/').some(p => COZUMLENMIS.test(p) || p === 'apktool.yml'));
  assert.deepEqual(Array.from(new Set(kotu)), [], 'çözümlenmiş kaynak izi');
});

test('A8: izlenen dosyalarda kişi adı geçmiyor (git grep -i)', () => {
  const r = git(['grep', '-i', '-n', '-I', '--no-color', '-e', AD], [1]);
  assert.equal(r.status, 1, 'git grep sonuç vermemeli');
  const konumlar = (r.stdout || '').split(/\r?\n/).filter(Boolean).map(s => s.split(':').slice(0, 2).join(':'));
  assert.deepEqual(konumlar, [], 'kişi adı geçen konumlar (dosya:satır)');
});

test('A8: izlenmeyen/yeni dosyalarda ve yol adlarında kişi adı geçmiyor', () => {
  const re = new RegExp(AD, 'i');
  const konum = [];
  izlenmeyen().forEach((f) => {
    if (re.test(f)) konum.push(f + ' (yol adı)');
    const tam = path.join(KOK, f);
    let buf;
    try { buf = fs.readFileSync(tam); } catch (e) { return; }
    if (buf.indexOf(0) >= 0) return;
    buf.toString('utf8').split(/\r?\n/).forEach((s, i) => { if (re.test(s)) konum.push(f + ':' + (i + 1)); });
  });
  izlenen().forEach((f) => { if (re.test(f)) konum.push(f + ' (yol adı)'); });
  assert.deepEqual(konum, [], 'kişi adı geçen konumlar (satır metni yazılmaz)');
});
