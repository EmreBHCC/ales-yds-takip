// Düzeltme 12-11 (DZ) kapı koşucusu: reports/gates-dz.json, reports/gates-dz.md, ham çıktı reports/gates-dz.ham/<kod>.txt
// Kullanım:
//   node test/gates-dz.mjs                          tüm kapılar (R1 dahil: tam `node test/gates.mjs` koşar, YAVAŞ)
//   node test/gates-dz.mjs --sadece D1a,D3          yalnız bu kodlar (R1'siz hızlı koşu: --sadece D1a,D1b,D1c,D1d,D2a,D2b,D2c,D3,D4a,D4b,D5,K2)
// Çıkış kodu: en az bir FAIL varsa 1, yoksa 0. Durumlar yalnız PASS | FAIL: SKIP yoktur; koşamayan/çöken/zaman aşan kapı FAIL'dir.
// Kapılar (ayrıntı her dosyanın başlık yorumunda):
//   D1a Okuma geçmişi Sil kaydırmayı korur   D1b Okuma metin listesi Sil   D1c Çalışma/Soru/Hata/Deneme listelerinde Sil   D1d sekme değişimi başa gider
//   D2a Kelime Başla hız/zamanlayıcı   D2b Çerçeve+Paragraf   D2c Çalışma Serbest+Pomodoro ve soru kronometresi sayaçları
//   D3 Okuma yazı rengi test sorusu rengi ya da koyu, kontrast >= eşik   D4a hizOner saf fonksiyon   D4b Öneri etiketi hız oynarken sabit   D5 alttaki bar yok
//   K2 kapı dosyaları + hedefler-dz.json, uygulama kodunu değiştiren ilk daldaki commit'ten ÖNCE commit'li   R1 tam gates.mjs FAIL kümesi hedefler-dz.json taban_fail'in alt kümesi
// Eşikler test/hedefler-dz.json'dan okunur.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAPOR = path.join(KOK, 'reports');
const HAM = path.join(RAPOR, 'gates-dz.ham');
const HEDEF_DOSYA = 'test/hedefler-dz.json';
const HEDEF = JSON.parse(fs.readFileSync(path.join(KOK, HEDEF_DOSYA), 'utf8'));
const ZAMAN_ASIMI_MS = 300000;
const R1_ZAMAN_ASIMI_MS = 1800000;
const KOD_DOSYALARI = ['app.js', 'okuma*.js', 'style.css', 'okuma.css', 'index.html'];

const gitCalistir = (a) => spawnSync('git', a, { cwd: KOK, encoding: 'utf8' });
function agacOldur(pid) { try { if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore' }); else process.kill(-pid, 'SIGKILL'); } catch { } }
function kos([komut, args], zamanAsimiMs) {
  return new Promise((coz) => {
    const bas = Date.now(); let cikti = '', zamanAsimi = false;
    const c = spawn(komut, args, { cwd: KOK, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, detached: process.platform !== 'win32' });
    const topla = (b) => { cikti += b.toString('utf8'); };
    c.stdout.on('data', topla); c.stderr.on('data', topla);
    const zaman = setTimeout(() => { zamanAsimi = true; agacOldur(c.pid); }, zamanAsimiMs || ZAMAN_ASIMI_MS);
    c.on('error', (e) => { cikti += '\nçalıştırılamadı: ' + e.message; });
    c.on('close', (kod) => { clearTimeout(zaman); coz({ kod: kod === null ? -1 : kod, cikti, zamanAsimi, sureMs: Date.now() - bas }); });
  });
}

/* Tarayıcı kapı dosyaları: her kod için "DZ-SONUC DZ-<kod> PASS|FAIL: neden" satırı. */
function dogrulaSonucSatiri(kod) {
  return (r) => {
    const x = r[0];
    const m = x.cikti.split(/\r?\n/).map((s) => s.match(/^DZ-SONUC (\S+) (PASS|FAIL): (.*)$/)).filter(Boolean).find((q) => q[1] === 'DZ-' + kod);
    if (x.zamanAsimi) return { gecti: false, neden: 'zaman aşımı (' + ZAMAN_ASIMI_MS / 1000 + ' sn)' };
    if (!m) return { gecti: false, neden: 'kapı sonuç satırı basmadı (çöktü?): ' + (x.cikti.split(/\r?\n/).filter((s) => s.trim()).slice(-1)[0] || 'çıktı yok').slice(0, 200) };
    return { gecti: m[2] === 'PASS', neden: m[3] };
  };
}

/* D4a: node:test TAP; ilk başarısız testin adı ve hata iletisi neden olur. */
function dogrulaD4a(r) {
  const x = r[0];
  if (x.zamanAsimi) return { gecti: false, neden: 'zaman aşımı' };
  const p = x.cikti.match(/^# pass (\d+)/m), f = x.cikti.match(/^# fail (\d+)/m);
  const pass = p ? +p[1] : -1, fail = f ? +f[1] : -1;
  if (fail === 0 && pass >= 4 && x.kod === 0) return { gecti: true, neden: `${pass} test geçti` };
  const hatalar = []; const sat = x.cikti.split(/\r?\n/);
  for (let i = 0; i < sat.length; i++) {
    const ad = sat[i].match(/^not ok \d+ - (.*)$/);
    if (!ad) continue;
    let ileti = '';
    for (let j = i + 1; j < Math.min(i + 30, sat.length); j++) {
      const mm = sat[j].match(/^\s+error: (.*)$/);
      if (mm) { ileti = /^[|>][-+]?$/.test(mm[1].trim()) ? (sat[j + 1] || '').trim() : mm[1].replace(/^'|'$/g, ''); break; }
      if (/^(not )?ok /.test(sat[j])) break;
    }
    hatalar.push(ad[1].split(' ')[0] + ' => ' + (ileti || 'başarısız'));
  }
  if (!hatalar.length) return { gecti: false, neden: `pass=${pass} fail=${fail}, çıkış ${x.kod}` };
  return { gecti: false, neden: hatalar.join(' | ') };
}

/* K2: kapı dosyaları ve hedefler-dz.json izlenir, temizdir; son değişiklik commit'leri, hedefler dosyasının eklendiği commit'ten sonra DAL'da uygulama kodunu
   değiştiren İLK commit'in KESİN atasıdır. Kod commit'i henüz yoksa sıralama kanıtlanamaz: FAIL ("henüz kanıtlanamaz"). Bu yüzden K2, kapılar commit'li olsa da kod
   değişene dek kırmızıdır; yeşil olması için kod commit'i ardından gelmelidir. */
function dogrulaK2() {
  const izlenen = gitCalistir(['ls-files', '--', ':(glob)test/gate-dz-*', 'test/gates-dz.mjs', HEDEF_DOSYA]).stdout.split(/\r?\n/).filter(Boolean);
  const diskte = fs.readdirSync(path.join(KOK, 'test')).filter((d) => /^gate-dz-/.test(d)).map((d) => 'test/' + d).concat(['test/gates-dz.mjs']);
  const izlenmeyen = diskte.filter((d) => !izlenen.includes(d));
  if (izlenmeyen.length) return { gecti: false, neden: `kapı dosyaları commit'lenmemiş (git'te izlenmiyor): ${izlenmeyen.join(', ')}` };
  if (!izlenen.includes(HEDEF_DOSYA)) return { gecti: false, neden: HEDEF_DOSYA + " git'te izlenmiyor" };
  const kirli = gitCalistir(['status', '--porcelain', '--', ...izlenen]).stdout.trim();
  if (kirli) return { gecti: false, neden: `kapı dosyaları commit'lenmemiş değişiklik taşıyor: ${kirli.split(/\r?\n/).map((s) => s.trim()).join('; ').slice(0, 200)}` };
  const taban = gitCalistir(['log', '--diff-filter=A', '--format=%H', '--', HEDEF_DOSYA]).stdout.trim().split(/\r?\n/).filter(Boolean).pop();
  if (!taban) return { gecti: false, neden: HEDEF_DOSYA + ' için ekleme commit\'i bulunamadı' };
  const sonDeg = (yol) => gitCalistir(['log', '-1', '--format=%H', '--', ...yol]).stdout.trim();
  const kapiSon = sonDeg([':(glob)test/gate-dz-*', 'test/gates-dz.mjs', HEDEF_DOSYA]);
  const kodCommitleri = gitCalistir(['log', '--reverse', '--format=%H', `${taban}..HEAD`, '--', ...KOD_DOSYALARI.map((k) => `:(glob)${k}`)]).stdout.trim().split(/\r?\n/).filter(Boolean);
  if (!kodCommitleri.length) return { gecti: false, neden: `uygulama kodunu (${KOD_DOSYALARI.join(', ')}) değiştiren commit henüz yok: kapıların önce commit'lendiği sıralaması kanıtlanamaz (kapı son commit'i ${kapiSon.slice(0, 7)})` };
  const ilkKod = kodCommitleri[0];
  if (kapiSon === ilkKod) return { gecti: false, neden: `kapı son commit'i ile ilk kod commit'i aynı (${ilkKod.slice(0, 7)})` };
  if (gitCalistir(['merge-base', '--is-ancestor', kapiSon, ilkKod]).status !== 0) return { gecti: false, neden: `kapı/hedef son değişiklik commit'i (${kapiSon.slice(0, 7)}) ilk kod commit'inden (${ilkKod.slice(0, 7)}) ESKİ değil: kapılar kod değişikliğinden sonra değişmiş` };
  return { gecti: true, neden: `kapı/hedef son commit'i ${kapiSon.slice(0, 7)} ilk kod commit'inden ${ilkKod.slice(0, 7)} önce, temiz` };
}

/* R1: tam `node test/gates.mjs` (bu koşucu çalıştırır), FAIL kümesi taban_fail'in alt kümesi, SKIP/kesildi yok. */
function dogrulaR1(r) {
  const x = r[0];
  if (x.zamanAsimi) return { gecti: false, neden: 'gates.mjs zaman aşımı' };
  const yol = path.join(RAPOR, 'gates.json');
  if (!fs.existsSync(yol)) return { gecti: false, neden: 'reports/gates.json yok' };
  let j; try { j = JSON.parse(fs.readFileSync(path.join(RAPOR, 'gates.json'), 'utf8')); } catch (e) { return { gecti: false, neden: 'reports/gates.json okunamadı: ' + e.message }; }
  if (j.kismi) return { gecti: false, neden: 'reports/gates.json kısmi koşu (--sadece); tam koşu gerekir' };
  const basarisiz = (j.kapilar || []).filter((k) => k.durum !== 'PASS').map((k) => k.kod);
  const yeni = basarisiz.filter((k) => !HEDEF.taban_fail.includes(k));
  if (yeni.length) return { gecti: false, neden: `taban_fail dışında kırmızı: ${yeni.join(', ')} (taban: ${HEDEF.taban_fail.join(', ')})` };
  return { gecti: true, neden: `FAIL kümesi {${basarisiz.join(', ')}} taban_fail'in alt kümesi (${(j.kapilar || []).length} kapı)` };
}

const node = (dosya) => [process.execPath, [dosya]];
const D = (kod, ad, dosya, kod2) => ({ kod, ad, dosya, komutlar: [node(dosya)], dogrula: dogrulaSonucSatiri(kod2 || kod) });
const KAPILAR = [
  D('D1a', 'Okuma geçmişinde Sil: scrollY korunur, açık bölüm kapanmaz', 'test/gate-dz-d1-sil-kaydirma.mjs'),
  D('D1b', 'Okuma "Metin ekle" listesinde Sil: scrollY korunur', 'test/gate-dz-d1-sil-kaydirma.mjs'),
  D('D1c', 'Çalışma/Soru/Hata/Deneme listelerinde Sil: scrollY korunur', 'test/gate-dz-d1-sil-kaydirma.mjs'),
  D('D1d', 'Sekme değişimi sayfayı başa götürür', 'test/gate-dz-d1-sil-kaydirma.mjs'),
  D('D2a', 'Kelime: 3 Başla/yenile sonrası hız ±%10, etkin zamanlayıcı <= 1', 'test/gate-dz-d2-basla-hiz.mjs'),
  D('D2b', 'Çerçeve + Paragraf: 3 Başla/yenile sonrası hız ve zamanlayıcı', 'test/gate-dz-d2-basla-hiz.mjs'),
  D('D2c', 'Çalışma Serbest/Pomodoro ve soru kronometresi: 3 yenileme sonrası sayaç 10±1 sn', 'test/gate-dz-d2-basla-hiz.mjs'),
  D('D3', 'Okuma yazı rengi: test sorusu rengi ya da koyu, kontrast >= 7:1, açık+koyu tema', 'test/gate-dz-d3-renk.mjs'),
  { kod: 'D4a', ad: 'hizOner saf: öneri şimdiki hıza bağlı değil (anlamadım@300 → 275)', komutlar: [[process.execPath, ['--test', '--test-reporter=tap', 'test/gate-dz-d4-oner.test.js']]], dogrula: dogrulaD4a },
  D('D4b', 'Öneri etiketi hız −/+ oynarken sabit', 'test/gate-dz-d4-oner-ui.mjs'),
  D('D5', 'Alttaki bar yok: alt 120 px içinde sabit eleman yok, footer.alt içerikte', 'test/gate-dz-d5-alt-bar.mjs'),
  { kod: 'K2', ad: 'kapı dosyaları + hedefler-dz.json, uygulama kodu değişmeden önce commit\'li', komutlar: [], dogrula: dogrulaK2, yerel: true },
  { kod: 'R1', ad: 'tam gates.mjs FAIL kümesi taban_fail\'in alt kümesi (YAVAŞ)', komutlar: [node('test/gates.mjs')], dogrula: dogrulaR1, zamanAsimiMs: R1_ZAMAN_ASIMI_MS, yavas: true }
];

const arg = process.argv.slice(2);
let sadece = null;
for (let i = 0; i < arg.length; i++) {
  if (arg[i] === '--sadece' && arg[i + 1]) sadece = arg[++i];
  else if (arg[i].startsWith('--sadece=')) sadece = arg[i].slice(9);
}
const bilinen = KAPILAR.map((k) => k.kod);
const eslestir = (x) => bilinen.find((b) => b.toUpperCase() === x.trim().toUpperCase());
const secilen = sadece ? sadece.split(',').map((x) => eslestir(x) || x.trim()).filter(Boolean) : null;
if (secilen) {
  const yanlis = secilen.filter((k) => !bilinen.includes(k));
  if (yanlis.length) { console.error('Tanınmayan kapı kodu: ' + yanlis.join(', ') + ' (bilinen: ' + bilinen.join(', ') + ')'); process.exit(2); }
}

fs.mkdirSync(HAM, { recursive: true });
const sonuclar = []; const onbellek = new Map(); // aynı dosyayı paylaşan kodlar tek koşu
for (const k of KAPILAR) {
  if (secilen && !secilen.includes(k.kod)) continue;
  const kanit = path.posix.join('reports', 'gates-dz.ham', k.kod + '.txt');
  const bas = Date.now();
  let r = [];
  for (const kmd of k.komutlar) {
    const anahtar = kmd[0] + ' ' + kmd[1].join(' ');
    let x = onbellek.get(anahtar);
    if (!x) { x = await kos(kmd, k.zamanAsimiMs); if (!k.yavas) onbellek.set(anahtar, x); }
    r.push(x);
    if (x.zamanAsimi || x.kod === -1) break;
  }
  while (r.length < k.komutlar.length) r.push({ kod: -1, cikti: '(koşulmadı)', zamanAsimi: false, sureMs: 0 });
  const ham = k.yerel ? '(yerel denetim: git ve dosya okuma)' : r.map((x, i) => `$ ${path.basename(k.komutlar[i][0])} ${k.komutlar[i][1].join(' ')}\n${x.cikti}\n[çıkış ${x.kod}${x.zamanAsimi ? ', ZAMAN AŞIMI' : ''}, ${(x.sureMs / 1000).toFixed(1)} sn]`).join('\n\n');
  let v;
  try { v = k.dogrula(r); } catch (e) { v = { gecti: false, neden: 'doğrulama istisnası: ' + e.message }; }
  fs.writeFileSync(path.join(KOK, kanit), ham + (k.yerel ? '\n' + (v.gecti ? 'PASS: ' : 'FAIL: ') + v.neden + '\n' : ''), 'utf8');
  const sureSn = Math.round((Date.now() - bas) / 100) / 10;
  sonuclar.push({ kod: k.kod, ad: k.ad, durum: v.gecti ? 'PASS' : 'FAIL', sureSn, kanit, neden: v.neden });
  console.log(`${k.kod} ${v.gecti ? 'PASS' : 'FAIL'} (${sureSn} sn): ${v.neden}`);
}

const say = (d) => sonuclar.filter((x) => x.durum === d).length;
const ozet = { pass: say('PASS'), fail: say('FAIL'), toplam: sonuclar.length };
const gitBilgi = (a) => { const r = gitCalistir(a); return r.status === 0 ? r.stdout.trim() : '?'; };
const meta = { tarih: new Date().toISOString(), commit: gitBilgi(['rev-parse', '--short', 'HEAD']), dal: gitBilgi(['branch', '--show-current']), kismi: !!secilen };
fs.writeFileSync(path.join(RAPOR, 'gates-dz.json'), JSON.stringify({ ...meta, ozet, kapilar: sonuclar }, null, 2) + '\n', 'utf8');
const hucre = (m) => String(m === null || m === undefined ? '' : m).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
fs.writeFileSync(path.join(RAPOR, 'gates-dz.md'), [
  '# Düzeltme 12-11 kapı raporu', '',
  `Tarih: ${meta.tarih} · commit: ${meta.commit} · dal: ${meta.dal}${meta.kismi ? ' · KISMİ koşu (--sadece ' + secilen.join(',') + ')' : ''}`, '',
  `Özet: ${ozet.pass} PASS, ${ozet.fail} FAIL (${ozet.toplam} kapı)`, '',
  '| Kod | Kapı | Durum | Süre (sn) | Kanıt | Neden |', '| --- | --- | --- | --- | --- | --- |',
  ...sonuclar.map((x) => `| ${x.kod} | ${hucre(x.ad)} | ${x.durum} | ${x.sureSn} | ${hucre(x.kanit)} | ${hucre(x.neden)} |`), ''
].join('\n'), 'utf8');
console.log(`\nÖzet: ${ozet.pass} PASS, ${ozet.fail} FAIL → reports/gates-dz.md, reports/gates-dz.json`);
process.exit(ozet.fail > 0 ? 1 : 0);
