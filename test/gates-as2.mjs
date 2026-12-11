// Aşama 2 kapı koşucusu: reports/gates-as2.json, reports/gates-as2.md, ham çıktı reports/gates-as2.ham/<kod>.txt
// Kullanım:
//   node test/gates-as2.mjs                      tüm kapılar
//   node test/gates-as2.mjs --sadece A1,B2       yalnız bu kodlar (geliştirme için)
// Çıkış kodu: en az bir FAIL varsa 1, yoksa 0. Durumlar yalnız PASS | FAIL: SKIP yoktur, koşamayan kapı (api/ yok, işlev yok, süreç çöktü, zaman aşımı) FAIL'dir.
// Kapılar (ayrıntı her test dosyasının başlık yorumunda; test/as2/ altında):
//   A1 dogrula (JWT RS256 doğrulaması, gerçek PHP)   A2 uid (kimlik yalnız belirteçten)   A3 sinirlar (3 MiB, 30 yazma/dk, 409)   A4 davet (liste yalnız davetli)
//   A5 liste-gizlilik (kutu/sonraki/son yok)   A6 paket (seçmeli paylaşım paketi)   A7 php70 (yasak sözdizimi + php -l)   A8 sir (repoda parola/anahtar/e-posta yok)
//   A9 kacis (ret sonrası veri yerinde, kilit yok)   B1 esitleme (iki cihaz)   B2 serit (tam hata metinleri)   B3 kullanici-cumlesi   B4 liste-al
//   C1 yetki-kaniti (>= 12 girişim + sunucu günlüğüyle çapraz sayım)   C2 gizli (repo dışı gizli sınav: yalnız "GIZLI: g/t" sayıları okunur)   D1 hedef dondurma (hedefler-as2.json kanıttan önce commit'li)
// Kişi adı sızıntısı olmasın diye ham çıktıda ad (parçalarla kurulan desen) [ad] olarak maskelenir.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAPOR = path.join(KOK, 'reports');
const HAM = path.join(RAPOR, 'gates-as2.ham');
const GIZLI_KOS = path.resolve(KOK, '..', 'ales-yds-takip-gizli', 'kos.mjs'); // REPO DIŞI; repoya girmez
const ZAMAN_ASIMI_MS = 120000;
const MASKE = new RegExp(['emir', 'han'].join(''), 'gi');
const TAP = ['--test', '--test-reporter=tap'];
const HEDEF_DOSYA = 'test/hedefler-as2.json';
const HEDEF_SABIT = { boyut_ust_bayt: 3145728, yazma_dk_ust: 30, gizli_vaka_alt: 10, mevcut_kapi_taban_pass: 58 };

const nodeTest = (dosya) => [process.execPath, [...TAP, dosya]];
function tapOzet(cikti) {
  const p = cikti.match(/^# pass (\d+)/m), f = cikti.match(/^# fail (\d+)/m);
  return { pass: p ? +p[1] : -1, fail: f ? +f[1] : -1 };
}
function dogrulaTest(r) {
  const t = tapOzet(r[0].cikti);
  if (r[0].zamanAsimi) return { gecti: false, neden: 'zaman aşımı' };
  if (r[0].kod !== 0) return { gecti: false, neden: `çıkış kodu ${r[0].kod}` + (t.fail > 0 ? `, ${t.fail} başarısız test` : '') };
  if (t.fail !== 0 || t.pass < 1) return { gecti: false, neden: `pass=${t.pass} fail=${t.fail}` };
  return { gecti: true, neden: `${t.pass} test geçti` };
}
const gitCalistir = (a) => spawnSync('git', a, { cwd: KOK, encoding: 'utf8' });

/* C1: testler geçse bile rapor dosyası bağımsız olarak denetlenir (test atlanmış/boş geçmiş olamaz). */
function dogrulaC1(r, sonuclar, basMs) {
  const t = dogrulaTest(r);
  if (!t.gecti) return t;
  const yol = path.join(RAPOR, 'as2-yetki-kaniti.json');
  if (!fs.existsSync(yol)) return { gecti: false, neden: 'reports/as2-yetki-kaniti.json yok' };
  if (fs.statSync(yol).mtimeMs < basMs - 2000) return { gecti: false, neden: 'reports/as2-yetki-kaniti.json bu koşudan önce yazılmış (bayat kanıt)' };
  let j; try { j = JSON.parse(fs.readFileSync(yol, 'utf8')); } catch (e) { return { gecti: false, neden: 'rapor JSON değil: ' + e.message }; }
  if (!(j.deneme_sayisi >= 12)) return { gecti: false, neden: 'deneme_sayisi >= 12 değil: ' + j.deneme_sayisi };
  if (!j.gozlenen || !j.gunlukten || JSON.stringify(Object.keys(j.gozlenen).sort().map((k) => [k, j.gozlenen[k]])) !== JSON.stringify(Object.keys(j.gunlukten).sort().map((k) => [k, j.gunlukten[k]]))) return { gecti: false, neden: 'gözlenen sayım ile sunucu günlüğünden hesaplanan sayım uyuşmuyor' };
  if (j.eslesme !== true) return { gecti: false, neden: 'eslesme true değil' };
  const toplam = Object.values(j.gunlukten).reduce((a, b) => a + b, 0);
  if (toplam !== j.toplam_istek) return { gecti: false, neden: `günlük toplamı ${toplam} ≠ toplam_istek ${j.toplam_istek}` };
  return { gecti: true, neden: `${t.neden}; ${j.deneme_sayisi} girişim, ${toplam} istek günlükle eşleşti` };
}

/* C2: gizli koşucu stdout'u TAM OLARAK tek satır "GIZLI: g/t" olmalı; t >= gizli_vaka_alt ve g == t. */
function dogrulaC2(r) {
  if (r[0].zamanAsimi) return { gecti: false, neden: 'zaman aşımı' };
  const satirlar = r[0].cikti.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const gizli = satirlar.filter((s) => /^GIZLI:\s*\d+\/\d+$/.test(s));
  if (gizli.length !== 1) return { gecti: false, neden: gizli.length ? 'birden çok GIZLI satırı' : 'GIZLI: g/t satırı yok (gizli sınav koşmadı ya da kayıp): ' + (satirlar.slice(-1)[0] || 'çıktı yok').slice(0, 120) };
  const m = gizli[0].match(/(\d+)\/(\d+)/), g = +m[1], t = +m[2];
  const alt = JSON.parse(fs.readFileSync(path.join(KOK, HEDEF_DOSYA), 'utf8')).gizli_vaka_alt;
  if (t < alt) return { gecti: false, neden: `vaka sayısı ${t} < alt sınır ${alt}` };
  if (g !== t) return { gecti: false, neden: `gizli sınav ${g}/${t}` };
  if (satirlar.length !== 1) return { gecti: false, neden: 'gizli koşucu GIZLI satırından başka çıktı bastı (ayrıntı sızıntısı)' };
  return { gecti: true, neden: `gizli sınav ${g}/${t}` };
}

/* D1: hedefler-as2.json izlenir, temizdir, sabitlerle aynıdır; son değişiklik commit'i, reports/gates-as2.ham/*.txt'nin ilk eklendiği commit'ten ESKİDİR
   (kanıt henüz commit'li değilse şimdiki koşudan önce gelmesi yeter); değilse FAIL. */
function dogrulaD1() {
  const dosya = HEDEF_DOSYA;
  if (gitCalistir(['ls-files', '--error-unmatch', dosya]).status !== 0) return { gecti: false, neden: dosya + " git'te izlenmiyor" };
  const kirli = gitCalistir(['status', '--porcelain', '--', dosya]).stdout.trim();
  if (kirli) return { gecti: false, neden: dosya + " commit'lenmemiş değişiklik taşıyor (" + kirli + ')' };
  let h; try { h = JSON.parse(fs.readFileSync(path.join(KOK, dosya), 'utf8')); } catch (e) { return { gecti: false, neden: dosya + ' okunamadı: ' + e.message }; }
  for (const [k, v] of Object.entries(HEDEF_SABIT)) if (h[k] !== v) return { gecti: false, neden: `${dosya}: ${k}=${h[k]} (dondurulmuş değer ${v})` };
  const hedefCommit = gitCalistir(['log', '-1', '--format=%H', '--', dosya]).stdout.trim();
  if (!hedefCommit) return { gecti: false, neden: dosya + ' için commit bulunamadı' };
  const ilkler = gitCalistir(['log', '--diff-filter=A', '--format=%H', '--', ':(glob)reports/gates-as2.ham/*.txt']).stdout.trim().split(/\r?\n/).filter(Boolean);
  if (!ilkler.length) return { gecti: true, neden: `hedefler-as2.json temiz, commit'li (${hedefCommit.slice(0, 7)}), değerler dondurulmuş; commit'li kanıt henüz yok` };
  const ilkKanit = ilkler[ilkler.length - 1];
  if (hedefCommit === ilkKanit) return { gecti: false, neden: `hedefler son değişikliği ilk kanıtla aynı commit'te (${ilkKanit.slice(0, 7)})` };
  if (gitCalistir(['merge-base', '--is-ancestor', hedefCommit, ilkKanit]).status !== 0) return { gecti: false, neden: `hedefler son değişiklik commit'i (${hedefCommit.slice(0, 7)}) ilk kanıttan (${ilkKanit.slice(0, 7)}) ESKİ değil: hedefler kanıttan sonra değişmiş` };
  return { gecti: true, neden: `hedefler (${hedefCommit.slice(0, 7)}) ilk kanıttan (${ilkKanit.slice(0, 7)}) önce, temiz, değerler dondurulmuş` };
}

const t = (dosya) => [nodeTest(path.posix.join('test', 'as2', dosya))];
const KAPILAR = [
  { kod: 'A1', ad: 'dogrula: JWT RS256 (eksik/bozuk/süresi dolmuş/yanlış aud-iss/imza, alg=none, HS256 → 401; geçerli → 200), gerçek PHP', komutlar: t('a1-dogrula.test.js'), dogrula: dogrulaTest },
  { kod: 'A2', ad: 'uid: kimlik yalnız doğrulanmış belirteçten; gövde/sorgu/başlıktaki uid yok sayılır, A, B\'nin satırını okuyamaz/yazamaz', komutlar: t('a2-uid.test.js'), dogrula: dogrulaTest },
  { kod: 'A3', ad: 'sinirlar: 3145728 bayt 200, +1 bayt 413; dakikada 30 yazma 200, 31. 429; eski beklenen_surum 409 + güncel belge', komutlar: t('a3-sinirlar.test.js'), dogrula: dogrulaTest },
  { kod: 'A4', ad: 'davet: davetli=0 → liste.php 403, davetli=1 → 200/201; liste yaşam döngüsü, doğrulama, 1 MiB sınırı', komutlar: t('a4-davet.test.js'), dogrula: dogrulaTest },
  { kod: 'A5', ad: 'liste-gizlilik: Logic.listeGovdesi kutu/sonraki/son atar; sunucu doğrudan POST\'ta (iç içe de) 422', komutlar: t('a5-liste-gizlilik.test.js'), dogrula: dogrulaTest },
  { kod: 'A6', ad: 'paket: Soru.paylasimPaketiUret dolu bankadan denemeler/testler boş, taslak yok, izin listesi dışı alan yok; paketDogrula ok, paketBirlestir hatasız', komutlar: t('a6-paket.test.js'), dogrula: dogrulaTest },
  { kod: 'A7', ad: 'php70: api/ yasak sözdizimi taraması + php -l; tarayıcı kendi öz sınavından geçer; api/ yoksa FAIL', komutlar: t('a7-php70.test.js'), dogrula: dogrulaTest },
  { kod: 'A8', ad: 'sir: repoda parola/özel anahtar/e-posta/hosting kullanıcı/veritabanı adı yok (öz sınavlı tarama)', komutlar: t('a8-sir.test.js'), dogrula: dogrulaTest },
  { kod: 'A9', ad: 'kacis: 403/413/429 sonrası api.ata çağrılmaz, yerel durum aynı, kullanıcı kilitlenmez (toparlanır)', komutlar: t('a9-kacis.test.js'), dogrula: dogrulaTest },
  { kod: 'B1', ad: 'esitleme: iki cihaz (ayrı sync.js), aynı hesap, farklı kayıtlar, gerçek 409 sonrası ikisi de birleşik durumu görür', komutlar: t('b1-esitleme.test.js'), dogrula: dogrulaTest },
  { kod: 'B2', ad: 'serit: 401/403/413/429/5xx/çevrimdışı tam metin ve kod, yerel veri korunur, 409 en çok 3 deneme', komutlar: t('b2-serit.test.js'), dogrula: dogrulaTest },
  { kod: 'B3', ad: 'kullanici-cumlesi: "Telefonda kelime ekledim, bilgisayarda giriş yapınca orada da görünüyor."', komutlar: t('b3-kullanici-cumlesi.test.js'), dogrula: dogrulaTest },
  { kod: 'B4', ad: 'liste-al: Logic.listeyiHavuzaEkle (kartta/havuzda olan atlanır, tek yeni grup, ikinci alış 0) + davetli uçtan uca', komutlar: t('b4-liste-al.test.js'), dogrula: dogrulaTest },
  { kod: 'C1', ad: 'yetki-kaniti: >= 12 girişim reddedilir, rapor sunucu istek günlüğüyle çapraz sayımda eşleşir', komutlar: t('c1-yetki-kaniti.test.js'), dogrula: dogrulaC1 },
  { kod: 'C2', ad: 'gizli: repo dışı gizli sınav (yalnız GIZLI: g/t sayıları), vaka sayısı >= alt sınır ve hepsi geçer', komutlar: [[process.execPath, [GIZLI_KOS]]], dogrula: dogrulaC2 },
  { kod: 'D1', ad: 'hedef dondurma: hedefler-as2.json izlenir, temiz, değerler dondurulmuş, kanıttan önce commit\'li', komutlar: [], dogrula: dogrulaD1, yerel: true }
];

function agacOldur(pid) {
  try {
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore' });
    else process.kill(-pid, 'SIGKILL');
  } catch { }
}
function kos([komut, args], zamanAsimiMs) {
  return new Promise((coz) => {
    const bas = Date.now();
    let cikti = '', zamanAsimi = false;
    const c = spawn(komut, args, { cwd: KOK, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, detached: process.platform !== 'win32' });
    const topla = (b) => { cikti += b.toString('utf8'); };
    c.stdout.on('data', topla); c.stderr.on('data', topla);
    const zaman = setTimeout(() => { zamanAsimi = true; agacOldur(c.pid); }, zamanAsimiMs || ZAMAN_ASIMI_MS);
    c.on('error', (e) => { cikti += '\nçalıştırılamadı: ' + e.message; });
    c.on('close', (kod) => { clearTimeout(zaman); coz({ kod: kod === null ? -1 : kod, cikti: cikti.replace(MASKE, '[ad]'), zamanAsimi, sureMs: Date.now() - bas }); });
  });
}
function onemliSatirlar(cikti) {
  const s = cikti.split(/\r?\n/);
  const onemli = s.filter((x) => /^\s*not ok|^FAIL|^İSTİSNA|^\s+error:|^\s+message:|AssertionError|SONUÇ:/.test(x)).slice(0, 14);
  const son = s.filter((x) => x.trim()).slice(-6);
  return Array.from(new Set(onemli.concat(['...'], son))).map((x) => x.slice(0, 220));
}
const gitBilgi = (a) => { const r = spawnSync('git', a, { cwd: KOK, encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : '?'; };

// ---- bağımsız değişkenler ----
const arg = process.argv.slice(2);
let sadece = null;
for (let i = 0; i < arg.length; i++) {
  if (arg[i] === '--sadece' && arg[i + 1]) sadece = arg[++i];
  else if (arg[i].startsWith('--sadece=')) sadece = arg[i].slice(9);
}
const secilen = sadece ? sadece.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean) : null;
const bilinen = KAPILAR.map((k) => k.kod);
if (secilen) {
  const yanlis = secilen.filter((k) => !bilinen.includes(k));
  if (yanlis.length) { console.error('Tanınmayan kapı kodu: ' + yanlis.join(', ') + ' (bilinen: ' + bilinen.join(', ') + ')'); process.exit(2); }
}

fs.mkdirSync(HAM, { recursive: true });
const sonuclar = [];
for (const k of KAPILAR) {
  if (secilen && !secilen.includes(k.kod)) continue;
  const kanit = path.posix.join('reports', 'gates-as2.ham', k.kod + '.txt');
  const bas = Date.now();
  const r = [];
  for (const kmd of k.komutlar) {
    const x = await kos(kmd, k.zamanAsimiMs); r.push(x);
    if (x.zamanAsimi || x.kod === -1) break;
  }
  while (r.length < k.komutlar.length) r.push({ kod: -1, cikti: '(koşulmadı)', zamanAsimi: false, sureMs: 0 });
  const ham = k.yerel ? '(yerel denetim: git ve dosya okuma)' : r.map((x, i) => `$ ${path.basename(k.komutlar[i][0])} ${k.komutlar[i][1].map((a) => (a === GIZLI_KOS ? '<gizli sınav koşucusu>' : a)).join(' ')}\n${x.cikti}\n[çıkış ${x.kod}${x.zamanAsimi ? ', ZAMAN AŞIMI' : ''}, ${(x.sureMs / 1000).toFixed(1)} sn]`).join('\n\n');
  fs.writeFileSync(path.join(KOK, kanit), ham, 'utf8');
  let v;
  try { v = k.dogrula(r, sonuclar, bas); } catch (e) { v = { gecti: false, neden: 'doğrulama istisnası: ' + e.message }; }
  if (k.yerel) fs.appendFileSync(path.join(KOK, kanit), '\n' + (v.gecti ? 'PASS: ' : 'FAIL: ') + v.neden + '\n', 'utf8');
  const sureSn = Math.round((Date.now() - bas) / 100) / 10;
  sonuclar.push({ kod: k.kod, ad: k.ad, durum: v.gecti ? 'PASS' : 'FAIL', sureSn, kanit, neden: v.neden, son: v.gecti || k.yerel ? [] : onemliSatirlar(r.map((x) => x.cikti).join('\n')) });
  console.log(`${k.kod} ${v.gecti ? 'PASS' : 'FAIL'} (${sureSn} sn): ${v.neden}`);
}

// ---- rapor ----
const say = (d) => sonuclar.filter((x) => x.durum === d).length;
const ozet = { pass: say('PASS'), fail: say('FAIL'), toplam: sonuclar.length };
const meta = { tarih: new Date().toISOString(), commit: gitBilgi(['rev-parse', '--short', 'HEAD']), dal: gitBilgi(['branch', '--show-current']), kismi: !!secilen };
fs.mkdirSync(RAPOR, { recursive: true });
fs.writeFileSync(path.join(RAPOR, 'gates-as2.json'), JSON.stringify({ ...meta, ozet, kapilar: sonuclar.map(({ son, ...x }) => ({ ...x, sonSatirlar: son })) }, null, 2) + '\n', 'utf8');
const hucre = (m) => String(m === null || m === undefined ? '' : m).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const md = [
  '# Aşama 2 kapı raporu',
  '',
  `Tarih: ${meta.tarih} · commit: ${meta.commit} · dal: ${meta.dal}${meta.kismi ? ' · KISMİ koşu (--sadece ' + secilen.join(',') + ')' : ''}`,
  '',
  `Özet: ${ozet.pass} PASS, ${ozet.fail} FAIL (${ozet.toplam} kapı)`,
  '',
  '| Kod | Kapı | Durum | Süre (sn) | Kanıt | Neden |',
  '| --- | --- | --- | --- | --- | --- |',
  ...sonuclar.map((x) => `| ${x.kod} | ${hucre(x.ad)} | ${x.durum} | ${x.sureSn} | ${hucre(x.kanit)} | ${hucre(x.neden)} |`),
  ''
];
const basarisizlar = sonuclar.filter((x) => x.durum === 'FAIL' && x.son.length);
if (basarisizlar.length) {
  md.push('## FAIL ayrıntıları (ham çıktının önemli ve son satırları)', '');
  basarisizlar.forEach((x) => { md.push(`### ${x.kod} ${x.ad}`, '', '```', ...x.son, '```', ''); });
}
fs.writeFileSync(path.join(RAPOR, 'gates-as2.md'), md.join('\n'), 'utf8');
console.log(`\nÖzet: ${ozet.pass} PASS, ${ozet.fail} FAIL → reports/gates-as2.md, reports/gates-as2.json`);
process.exit(ozet.fail > 0 ? 1 : 0);
