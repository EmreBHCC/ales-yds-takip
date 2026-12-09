// Kapı koşucusu: tüm kapıları sırayla koşar, reports/gates.json ve reports/gates.md üretir.
// Kullanım:
//   node test/gates.mjs                      tüm kapılar
//   node test/gates.mjs --sadece A1,B2       yalnız bu kodlar (geliştirme için)
// Çıkış kodu: en az bir FAIL varsa 1, yoksa 0.
//
// Kelime havuzu kapıları (dal kelime-havuzu): H1-H9 mantık/depo (node --test), H10 regresyon, HB1-HB4 gerçek Chrome (.mjs).
// H10 SEÇİMİ (iki seçenek vardı): (a) A6'nın komutlarını (birim testler + ui-smoke) H10'da yeniden koşmak, (b) H10'u "eski 16 kapının (A1-A8, B1-B4, P1-P4)
//   hepsi PASS" olarak koşucuda türetmek. (b) SEÇİLDİ. Neden: (a) yalnız A6'yı tekrarlar ve A1-A5, A7-A8, B1-B4, P1-P4'ün (Boşluk modu ve Parça 2 davranışı)
//   bozulup bozulmadığını söylemez; kelime havuzu app.js/logic.js/sync.js'e dokunduğundan regresyon riski o kapılarda; tekrar koşmak ise süreyi iki katlar ve iki
//   kopya kapı çelişebilir. Türetme A6'yı (birim testler ≥29 + ui-smoke 40/40) zaten içerir. H10 ayrı komut koşmaz; `--sadece H10` eski 16 kapıyı da koşar
//   (yalnız bu kod seçildiğinde, ve yalnız bir kez); KESİLDİ ilan edilmiş eski kapı H10'u FAIL yapar (kesilmiş kapı yeşil sayılmaz).
// Soru bankası kapıları (dal soru-bankasi): Q1-Q10 mantık/depo (node --test, TAP; dosyalar test/gate-q*.test.js), Q11 regresyon, QB1-QB7 gerçek Chrome (.mjs, CDP).
//   Q11 = eski 30 kapının hepsi PASS (H10 gibi türetilir: önce eski kapılar koşar; H10 sonucu da eski 16 kapıdan hesaplanır) + `node --test test/logic.test.js test/v2.test.js test/rpg.test.js`
//   + `node test/ui-smoke.mjs` (40 kontrol) + HEDEF DONDURMA DENETİMİ: test/hedefler.json git'te izlenir ve temizdir; son değişiklik commit'i, reports/gates.ham/ altındaki ilk Q*/QB*
//   kanıt dosyasının ilk eklendiği commit'ten ESKİDİR (kanıt henüz commit'lenmemişse şimdiki koşudan önce gelmesi yeter); değilse FAIL. `--sadece Q11` eski 30 kapıyı da koşar.
//   QB kapıları ağır (OCR, 2.400 soruluk banka): zamanAsimiMs uzatıldı. Koşucuda bu kapı kodları eklendi; eski kapı kodları ve sayıları aynıdır.
// Arayüz A+B (dal arayuz-ab): K1-K5 mantık (node --test), KB1-KB4 gerçek Chrome (CDP), KB5 çevrimdışı (B3/HB4/QB6 + sw.js sürümü), K0 eski 49 kapı + birim testler + ui-smoke + hedefler-ab dondurma.
//   --sadece K0 ve --sadece KB5 dayandıkları eski kapıları da koşar. Yeni kapı kodları eklendi; eski kodlar ve sayıları aynıdır.
// Netlik ve bağlar (dal netlik-baglar, Paket E): N1-N6 mantık (node --test; dosyalar test/gate-n*.test.js), NB1-NB7 gerçek Chrome (CDP, her kapı kendi sunucu ve tarayıcısını açıp kapatır), NB8 çevrimdışı (sw.js sürümü + B3, HB4, QB6),
//   E0 eski 60 kapı (H9, Q11 hariç) PASS + birim testler + ui-smoke 40/40 + hedefler-e dondurma. Sözleşme: goal-prompt-e bölüm 9-10; IMPLEMENTATION.md "Netlik ve bağlar (Paket E)".
//   --sadece E0 ve --sadece NB8 dayandıkları kapıları da koşar. Yeni kapı kodları eklendi; eski kodlar ve sayıları aynıdır, K0 DEĞİŞMEDİ.
// Durumlar: PASS | FAIL | KESİLDİ. SKIP yoktur: koşamayan kapı FAIL'dir (zaman aşımı, dosya yok, çökme).
// KESİLDİ yalnız reports/kesilenler.json içinde {"B3": "gerekçe"} biçiminde ilan edilmiş kod için; o kapı koşulmaz,
//   raporda ayrı sütunda gerekçesiyle görünür ve FAIL sayılmaz. Varsayılan: boş. Tanınmayan kod ilan edilirse FAIL.
// Zaman aşımı: kapı (komut) başına 120 sn. Ham çıktı reports/gates.ham/<kod>.txt (kanıt), son satırlar rapora girer.
// Kişi adı sızıntısı olmasın diye ham çıktıda ad (parçalarla kurulan desen) [ad] olarak maskelenir.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAPOR = path.join(KOK, 'reports');
const HAM = path.join(RAPOR, 'gates.ham');
const ZAMAN_ASIMI_MS = 120000; // kapı başına varsayılan; ağır kapılar KAPILAR'da zamanAsimiMs ile uzatır
const MASKE = new RegExp(['emir', 'han'].join(''), 'gi');
const TAP = ['--test', '--test-reporter=tap'];

/* Her kapı: kod, ad, komutlar (sırayla), dogrula(sonuclar) → {gecti, neden} */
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
function dogrulaB(r) {
  if (r[0].zamanAsimi) return { gecti: false, neden: 'zaman aşımı' };
  const okSay = (r[0].cikti.match(/^ok\s/gm) || []).length, failSay = (r[0].cikti.match(/^FAIL\s/gm) || []).length;
  if (r[0].kod !== 0) return { gecti: false, neden: `çıkış kodu ${r[0].kod}, ${failSay} FAIL satırı` };
  if (!/SONUÇ: PASS/.test(r[0].cikti) || failSay > 0) return { gecti: false, neden: 'SONUÇ: PASS yok ya da FAIL satırı var' };
  return { gecti: true, neden: `${okSay} kontrol ok` };
}
/* Soru bankası öncesi 30 kapı (Q11'in regresyon tabanı): A1-A8, B1-B4, P1-P4, H1-H9, H10, HB1-HB4. Bu liste sabittir: yeni kapı eklemek onu değiştirmez. */
const ESKI_30 = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'B1', 'B2', 'B3', 'B4', 'P1', 'P2', 'P3', 'P4', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7', 'H8', 'H9', 'H10', 'HB1', 'HB2', 'HB3', 'HB4'];
const ESKI_16 = ESKI_30.slice(0, 16); // H10'un türetildiği eski 16 kapı (KAPILAR'daki H10.turetilen ile aynı)
const gitCalistir = (a) => spawnSync('git', a, { cwd: KOK, encoding: 'utf8' });
/* Hedef dondurma denetimi: test/hedefler.json izlenir ve temizdir; son değişiklik commit'i ilk Q ve QB ham kanıtının ilk commit'inden ESKİdir (kanıt commit'li değilse şimdiki koşudan önce). */
function hedefDondurmaDenetimi() {
  const dosya = 'test/hedefler.json', satir = [];
  if (gitCalistir(['ls-files', '--error-unmatch', dosya]).status !== 0) return { gecti: false, neden: dosya + " git'te izlenmiyor", satir };
  const kirli = gitCalistir(['status', '--porcelain', '--', dosya]).stdout.trim();
  if (kirli) return { gecti: false, neden: dosya + " commit'lenmemiş değişiklik taşıyor (" + kirli + '): hedefler kanıt koşusundan önce dondurulmalı', satir };
  const hedefCommit = gitCalistir(['log', '-1', '--format=%H', '--', dosya]).stdout.trim();
  if (!hedefCommit) return { gecti: false, neden: dosya + ' için commit bulunamadı', satir };
  satir.push('hedefler.json son değişiklik commit: ' + hedefCommit.slice(0, 10));
  const ilkler = gitCalistir(['log', '--diff-filter=A', '--format=%H', '--', ':(glob)reports/gates.ham/Q*.txt']).stdout.trim().split(/\r?\n/).filter(Boolean);
  if (!ilkler.length) { satir.push('commit\'li Q*/QB* ham kanıt henüz yok: şimdiki koşu ilk kanıttır; hedefler ondan önce commit\'li ve temiz'); return { gecti: true, neden: 'hedefler.json temiz ve commit\'li (' + hedefCommit.slice(0, 7) + '); commit\'li kanıt yok', satir }; }
  const ilkKanit = ilkler[ilkler.length - 1];
  satir.push('ilk Q*/QB* kanıt commit: ' + ilkKanit.slice(0, 10));
  if (hedefCommit === ilkKanit) return { gecti: false, neden: 'hedefler.json son değişikliği ilk kanıtla aynı commit\'te (' + ilkKanit.slice(0, 7) + '): hedefler kanıttan ÖNCE commit\'lenmeli', satir };
  const ata = gitCalistir(['merge-base', '--is-ancestor', hedefCommit, ilkKanit]).status === 0;
  if (!ata) return { gecti: false, neden: 'hedefler.json son değişiklik commit\'i (' + hedefCommit.slice(0, 7) + ') ilk kanıt commit\'inden (' + ilkKanit.slice(0, 7) + ') ESKİ değil: hedefler kanıttan sonra değişmiş', satir };
  return { gecti: true, neden: 'hedefler.json (' + hedefCommit.slice(0, 7) + ') ilk kanıttan (' + ilkKanit.slice(0, 7) + ') önce, temiz', satir };
}
/* Q11: eski 30 kapı (H10 eski 16'dan türetilir) + birim testler + ui-smoke + hedef dondurma. sonuclar: şimdiye kadar koşan kapılar. */
function dogrulaQ11(r, sonuclar) {
  if (r[0].zamanAsimi || r[1].zamanAsimi) return { gecti: false, neden: 'zaman aşımı' };
  const durumu = (kod) => { const x = sonuclar.find(y => y.kod === kod); return x ? x.durum : 'koşulmadı'; };
  const eksik = ESKI_30.filter(kod => kod !== 'H10').filter(kod => durumu(kod) !== 'PASS').map(kod => kod + ' ' + durumu(kod));
  const h10Eksik = ESKI_16.filter(kod => durumu(kod) !== 'PASS');
  if (h10Eksik.length || eksik.length) return { gecti: false, neden: 'PASS olmayan eski kapı: ' + (eksik.length ? eksik.join(', ') : 'H10 (eski 16: ' + h10Eksik.join(', ') + ')') };
  const t = tapOzet(r[0].cikti);
  if (r[0].kod !== 0 || t.fail !== 0 || t.pass < 29) return { gecti: false, neden: `birim testler: çıkış ${r[0].kod}, pass=${t.pass} fail=${t.fail} (beklenen ≥29, 0)` };
  const okSay = (r[1].cikti.match(/^ok\s/gm) || []).length;
  const failSay = (r[1].cikti.match(/^(FAIL|İSTİSNA)/gm) || []).length;
  const toplam = r[1].cikti.match(/^(\d+)\/(\d+) geçti/m);
  if (r[1].kod !== 0 || failSay > 0 || okSay !== 40 || !toplam || +toplam[1] !== 40 || +toplam[2] !== 40) return { gecti: false, neden: `ui-smoke: çıkış ${r[1].kod}, ok ${okSay}, ${failSay} FAIL/İSTİSNA, özet ${toplam ? toplam[0] : 'yok'} (beklenen 40/40)` };
  const h = hedefDondurmaDenetimi();
  const ham = 'HEDEF DONDURMA DENETİMİ: ' + (h.gecti ? 'PASS' : 'FAIL') + ' — ' + h.neden + '\n' + h.satir.join('\n');
  if (!h.gecti) return { gecti: false, neden: 'hedef dondurma: ' + h.neden, ham };
  return { gecti: true, neden: `30 eski kapı PASS + ${t.pass} birim test + ui-smoke 40/40 + hedef dondurma (${h.neden})`, ham };
}
/* ---- Arayüz A+B (dal arayuz-ab): K0-K5 mantık/regresyon (node --test), KB1-KB5 gerçek Chrome. Sözleşme: goal-prompt-ab bölüm 9; IMPLEMENTATION.md "Arayüz A+B".
   Eski kodlar ve sayıları aynıdır; aşağıdakiler EKLENDİ. ESKI_49 sabittir (eski 49 kapı: ESKI_30 + Q1-Q12 + QB1-QB7): kapı silinmez, sayı azalmaz. */
const ESKI_49 = ESKI_30.concat(['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'Q8', 'Q9', 'Q10', 'Q11', 'Q12', 'QB1', 'QB2', 'QB3', 'QB4', 'QB5', 'QB6', 'QB7']);
/* K0'ın doğrudan denetlediği eski kapılar: H9 ve Q11 bilinen FAIL'dir (araclar/deneme-kelime.mjs:102, Emre'nin kararı bekliyor; bu işe dokunulmaz);
   H10 türetilmiştir ve eski 16 kapıdan (hepsi bu listede) zaten kapsanır. Geri kalan 46 kapı PASS olmalıdır. */
const K0_BILINEN_FAIL = ['H9', 'Q11'];
const K0_KONTROL = ESKI_49.filter(kod => !K0_BILINEN_FAIL.includes(kod) && kod !== 'H10');
const HEDEF_AB = { BUGUN_YUKSEKLIK_UST_PX: 2000, DOKUNMA_PX: 48, KONTRAST_MIN: 4.5, DINLENME_HAKKI_HAFTALIK: 1, TASMA_PX: 0 };
/* test/hedefler-ab.json: izlenir, temiz, içeriği sözleşmedeki beş değerle AYNI; son değişiklik commit'i, reports/gates.ham/ altındaki ilk K* ve KB* kanıtının
   ilk commit'inden ESKİ (kanıt henüz commit'li değilse şimdiki koşudan önce gelmesi yeter). Q11'deki hedefler.json denetimiyle aynı düzen. */
function hedefDondurmaDenetimiAb() {
  const dosya = 'test/hedefler-ab.json', satir = [];
  if (gitCalistir(['ls-files', '--error-unmatch', dosya]).status !== 0) return { gecti: false, neden: dosya + " git'te izlenmiyor", satir };
  const kirli = gitCalistir(['status', '--porcelain', '--', dosya]).stdout.trim();
  if (kirli) return { gecti: false, neden: dosya + " commit'lenmemiş değişiklik taşıyor (" + kirli + '): hedefler kanıt koşusundan önce dondurulmalı', satir };
  let icerik;
  try { icerik = JSON.parse(fs.readFileSync(path.join(KOK, dosya), 'utf8')); } catch (e) { return { gecti: false, neden: dosya + ' okunamadı: ' + e.message, satir }; }
  const anahtarlar = Object.keys(HEDEF_AB);
  const sapma = anahtarlar.filter(k => icerik[k] !== HEDEF_AB[k]).concat(Object.keys(icerik).filter(k => !anahtarlar.includes(k)));
  if (sapma.length) return { gecti: false, neden: dosya + ' sözleşmedeki değerlerden sapıyor: ' + sapma.join(', '), satir };
  const hedefCommit = gitCalistir(['log', '-1', '--format=%H', '--', dosya]).stdout.trim();
  if (!hedefCommit) return { gecti: false, neden: dosya + ' için commit bulunamadı', satir };
  satir.push('hedefler-ab.json son değişiklik commit: ' + hedefCommit.slice(0, 10));
  const ilkler = gitCalistir(['log', '--diff-filter=A', '--format=%H', '--', ':(glob)reports/gates.ham/K*.txt']).stdout.trim().split(/\r?\n/).filter(Boolean);
  if (!ilkler.length) { satir.push("commit'li K*/KB* ham kanıt henüz yok: şimdiki koşu ilk kanıttır; hedefler ondan önce commit'li ve temiz"); return { gecti: true, neden: "hedefler-ab.json temiz ve commit'li (" + hedefCommit.slice(0, 7) + "); commit'li kanıt yok", satir }; }
  const ilkKanit = ilkler[ilkler.length - 1];
  satir.push('ilk K*/KB* kanıt commit: ' + ilkKanit.slice(0, 10));
  if (hedefCommit === ilkKanit) return { gecti: false, neden: "hedefler-ab.json son değişikliği ilk kanıtla aynı commit'te (" + ilkKanit.slice(0, 7) + "): hedefler kanıttan ÖNCE commit'lenmeli", satir };
  const ata = gitCalistir(['merge-base', '--is-ancestor', hedefCommit, ilkKanit]).status === 0;
  if (!ata) return { gecti: false, neden: "hedefler-ab.json son değişiklik commit'i (" + hedefCommit.slice(0, 7) + ") ilk kanıt commit'inden (" + ilkKanit.slice(0, 7) + ') ESKİ değil: hedefler kanıttan sonra değişmiş', satir };
  return { gecti: true, neden: 'hedefler-ab.json (' + hedefCommit.slice(0, 7) + ') ilk kanıttan (' + ilkKanit.slice(0, 7) + ') önce, temiz', satir };
}
/* K0: eski 49 kapı kodu hâlâ tanımlı ve (H9, Q11 hariç) PASS + birim testler ≥29 (izinli güncellemelerle) + ui-smoke 40/40 + hedefler-ab dondurma denetimi. */
function dogrulaK0(r, sonuclar) {
  if (r[0].zamanAsimi || r[1].zamanAsimi) return { gecti: false, neden: 'zaman aşımı' };
  const kayip = ESKI_49.filter(kod => !KAPILAR.some(k => k.kod === kod));
  if (kayip.length || ESKI_49.length !== 49) return { gecti: false, neden: 'eski kapı koşucudan silinmiş: ' + (kayip.join(', ') || 'sayı ' + ESKI_49.length) };
  const durumu = (kod) => { const x = sonuclar.find(y => y.kod === kod); return x ? x.durum : 'koşulmadı'; };
  const eksik = K0_KONTROL.filter(kod => durumu(kod) !== 'PASS').map(kod => kod + ' ' + durumu(kod));
  if (eksik.length) return { gecti: false, neden: 'PASS olmayan eski kapı (' + eksik.length + '): ' + eksik.join(', ') };
  const t = tapOzet(r[0].cikti);
  if (r[0].kod !== 0 || t.fail !== 0 || t.pass < 29) return { gecti: false, neden: `birim testler: çıkış ${r[0].kod}, pass=${t.pass} fail=${t.fail} (beklenen ≥29, 0)` };
  const okSay = (r[1].cikti.match(/^ok\s/gm) || []).length;
  const failSay = (r[1].cikti.match(/^(FAIL|İSTİSNA)/gm) || []).length;
  const toplam = r[1].cikti.match(/^(\d+)\/(\d+) geçti/m);
  if (r[1].kod !== 0 || failSay > 0 || okSay !== 40 || !toplam || +toplam[1] !== 40 || +toplam[2] !== 40) return { gecti: false, neden: `ui-smoke: çıkış ${r[1].kod}, ok ${okSay}, ${failSay} FAIL/İSTİSNA, özet ${toplam ? toplam[0] : 'yok'} (beklenen 40/40)` };
  const h = hedefDondurmaDenetimiAb();
  const ham = 'HEDEF DONDURMA DENETİMİ (hedefler-ab): ' + (h.gecti ? 'PASS' : 'FAIL') + ' — ' + h.neden + '\n' + h.satir.join('\n');
  if (!h.gecti) return { gecti: false, neden: 'hedef dondurma: ' + h.neden, ham };
  return { gecti: true, neden: `${K0_KONTROL.length} eski kapı PASS (H9, Q11 bilinen FAIL hariç) + ${t.pass} birim test + ui-smoke 40/40 + hedef dondurma (${h.neden})`, ham };
}
/* KB5: çevrimdışı. Yeni dosya eklenmediyse sw.js sürümü `node test/surum-guncelle.mjs` ile güncellenir; burada (a) sw.js bayat değil (--kontrol çıkış 0),
   (b) mevcut bayatlık/çevrimdışı kapıları B3, HB4, QB6 PASS. Kendi dosyası yok: mevcutları koşar/türetir. */
function dogrulaKB5(r, sonuclar) {
  if (r[0].zamanAsimi) return { gecti: false, neden: 'zaman aşımı' };
  if (r[0].kod !== 0) return { gecti: false, neden: 'sw.js sürümü bayat (node test/surum-guncelle.mjs çalıştırılmalı): ' + r[0].cikti.trim().split(/\r?\n/).pop() };
  const durumu = (kod) => { const x = sonuclar.find(y => y.kod === kod); return x ? x.durum : 'koşulmadı'; };
  const eksik = ['B3', 'HB4', 'QB6'].filter(kod => durumu(kod) !== 'PASS').map(kod => kod + ' ' + durumu(kod));
  if (eksik.length) return { gecti: false, neden: 'PASS olmayan çevrimdışı kapı: ' + eksik.join(', ') };
  return { gecti: true, neden: 'sw.js sürümü güncel + B3, HB4, QB6 PASS' };
}
/* ---- Netlik ve bağlar (dal netlik-baglar, Paket E): N1-N6, NB1-NB8, E0. ESKI_60 sabittir (ESKI_49 + K0-K5 + KB1-KB5): kapı silinmez, sayı azalmaz. */
const ESKI_60 = ESKI_49.concat(['K0', 'K1', 'K2', 'K3', 'K4', 'K5', 'KB1', 'KB2', 'KB3', 'KB4', 'KB5']);
const E0_KONTROL = ESKI_60.filter(kod => !K0_BILINEN_FAIL.includes(kod) && kod !== 'H10'); // H9, Q11 bilinen FAIL; H10 türetilmiş (eski 16 kapıdan zaten kapsanır)
const NF = createRequire(import.meta.url)('./netlik-fixture.js');
/* test/hedefler-e.json denetimi netlik-fixture.js'te (NB6 ile ORTAK): git'te izlenir ve temiz, değerler sözleşmeyle aynı, son değişiklik commit'i bu daldaki İLK ürün-kodu commit'inden ve ilk N, NB ve E0 kanıtından ESKİ. */
function dogrulaE0(r, sonuclar) {
  if (r[0].zamanAsimi || r[1].zamanAsimi) return { gecti: false, neden: 'zaman aşımı' };
  const kayip = ESKI_60.filter(kod => !KAPILAR.some(k => k.kod === kod));
  if (kayip.length || ESKI_60.length !== 60) return { gecti: false, neden: 'eski kapı koşucudan silinmiş: ' + (kayip.join(', ') || 'sayı ' + ESKI_60.length) };
  const durumu = (kod) => { const x = sonuclar.find(y => y.kod === kod); return x ? x.durum : 'koşulmadı'; };
  const eksik = E0_KONTROL.filter(kod => durumu(kod) !== 'PASS').map(kod => kod + ' ' + durumu(kod));
  if (eksik.length) return { gecti: false, neden: 'PASS olmayan eski kapı (' + eksik.length + '): ' + eksik.join(', ') };
  const t = tapOzet(r[0].cikti);
  if (r[0].kod !== 0 || t.fail !== 0 || t.pass < 29) return { gecti: false, neden: `birim testler: çıkış ${r[0].kod}, pass=${t.pass} fail=${t.fail} (beklenen ≥29, 0)` };
  const okSay = (r[1].cikti.match(/^ok\s/gm) || []).length;
  const failSay = (r[1].cikti.match(/^(FAIL|İSTİSNA)/gm) || []).length;
  const toplam = r[1].cikti.match(/^(\d+)\/(\d+) geçti/m);
  if (r[1].kod !== 0 || failSay > 0 || okSay !== 40 || !toplam || +toplam[1] !== 40 || +toplam[2] !== 40) return { gecti: false, neden: `ui-smoke: çıkış ${r[1].kod}, ok ${okSay}, ${failSay} FAIL/İSTİSNA, özet ${toplam ? toplam[0] : 'yok'} (beklenen 40/40)` };
  const h = NF.hedefDondurmaDenetimi();
  const ham = 'HEDEF DONDURMA DENETİMİ (hedefler-e): ' + (h.gecti ? 'PASS' : 'FAIL') + ' — ' + h.neden + '\n' + h.satir.join('\n');
  if (!h.gecti) return { gecti: false, neden: 'hedef dondurma: ' + h.neden, ham };
  return { gecti: true, neden: `${E0_KONTROL.length} eski kapı PASS (H9, Q11 bilinen FAIL hariç) + ${t.pass} birim test + ui-smoke 40/40 + hedef dondurma (${h.neden})`, ham };
}
function dogrulaNB8(r, sonuclar) {
  const v = dogrulaKB5(r, sonuclar);
  return v.gecti ? { gecti: true, neden: 'netlik: sw.js sürümü güncel + B3, HB4, QB6 PASS' } : v;
}
const KAPILAR = [
  { kod: 'A1', ad: 'anlık kayıt', komutlar: [nodeTest('test/gate-a1-anlik-kayit.test.js')], dogrula: dogrulaTest },
  { kod: 'A2', ad: 'kuyruk', komutlar: [nodeTest('test/gate-a2-kuyruk.test.js')], dogrula: dogrulaTest },
  { kod: 'A3', ad: 'sayaç / XP / seri / senkron', komutlar: [nodeTest('test/gate-a3-sayac.test.js')], dogrula: dogrulaTest },
  { kod: 'A4', ad: 'ayar doğrulama', komutlar: [nodeTest('test/gate-a4-ayar.test.js')], dogrula: dogrulaTest },
  { kod: 'A5', ad: 'ağ yok (kaynak taraması)', komutlar: [nodeTest('test/gate-a5-ag-yok.test.js')], dogrula: dogrulaTest },
  { kod: 'A6', ad: 'mevcut testler (29 birim + 40 Chrome kontrolü)',
    komutlar: [[process.execPath, [...TAP, 'test/logic.test.js', 'test/v2.test.js', 'test/rpg.test.js']], [process.execPath, ['test/ui-smoke.mjs']]],
    dogrula(r) {
      if (r[0].zamanAsimi || r[1].zamanAsimi) return { gecti: false, neden: 'zaman aşımı' };
      const t = tapOzet(r[0].cikti);
      if (r[0].kod !== 0 || t.fail !== 0 || t.pass < 29) return { gecti: false, neden: `birim testler: çıkış ${r[0].kod}, pass=${t.pass} fail=${t.fail} (beklenen ≥29, 0)` };
      const okSay = (r[1].cikti.match(/^ok\s/gm) || []).length;
      const failSay = (r[1].cikti.match(/^(FAIL|İSTİSNA)/gm) || []).length;
      const toplam = r[1].cikti.match(/^(\d+)\/(\d+) geçti/m);
      if (r[1].kod !== 0 || failSay > 0) return { gecti: false, neden: `ui-smoke: çıkış ${r[1].kod}, ${failSay} FAIL/İSTİSNA` };
      if (okSay !== 40 || !toplam || +toplam[1] !== 40 || +toplam[2] !== 40) return { gecti: false, neden: `ui-smoke ok sayısı ${okSay}, özet ${toplam ? toplam[0] : 'yok'} (beklenen 40 ok, 40/40 geçti)` };
      return { gecti: true, neden: `${t.pass} birim test + 40/40 Chrome kontrolü` };
    } },
  { kod: 'A7', ad: 'bulgu belgesi (vault)', komutlar: [nodeTest('test/gate-a7-bulgu.test.js')], dogrula: dogrulaTest },
  { kod: 'A8', ad: 'depo temiz', komutlar: [nodeTest('test/gate-a8-depo-temiz.test.js')], dogrula: dogrulaTest },
  { kod: 'B1', ad: "Emre'nin cümlesi (gerçek Chrome)", komutlar: [[process.execPath, ['test/gate-b1-cumle.mjs']]], dogrula: dogrulaB },
  { kod: 'B2', ad: 'görünüm (taşma, 48 px, hareketsiz, kontrast)', komutlar: [[process.execPath, ['test/gate-b2-gorunum.mjs']]], dogrula: dogrulaB },
  { kod: 'B3', ad: 'çevrimdışı + sürüm + bayatlık', komutlar: [[process.execPath, ['test/gate-b3-cevrimdisi.mjs']]], dogrula: dogrulaB },
  { kod: 'B4', ad: 'yarı kesinti', komutlar: [[process.execPath, ['test/gate-b4-yari-kesinti.mjs']]], dogrula: dogrulaB },
  { kod: 'P1', ad: 'Parça 2: emin değilim', komutlar: [nodeTest('test/gate-p1-emin.test.js')], dogrula: dogrulaTest },
  { kod: 'P2', ad: 'Parça 2: anlam şıkları + kip ayarı', komutlar: [nodeTest('test/gate-p2-anlam-siklari.test.js')], dogrula: dogrulaTest },
  { kod: 'P3', ad: 'Parça 2: cümleli boşluk', komutlar: [nodeTest('test/gate-p3-cumle-bosluk.test.js')], dogrula: dogrulaTest },
  { kod: 'P4', ad: 'Parça 2: arayüz (gerçek Chrome)', komutlar: [[process.execPath, ['test/gate-p4-ui.mjs']]], dogrula: dogrulaB },
  // ---- Kelime havuzu ----
  { kod: 'H1', ad: 'havuz: yinelenen denetimi', komutlar: [nodeTest('test/gate-h1-yinelenen.test.js')], dogrula: dogrulaTest },
  { kod: 'H2', ad: 'havuz: kart değildir (Boşluk/XP/rozet dışı)', komutlar: [nodeTest('test/gate-h2-havuz-kart-degil.test.js')], dogrula: dogrulaTest },
  { kod: 'H3', ad: 'havuz: kota ve idempotentlik', komutlar: [nodeTest('test/gate-h3-kota-idempotent.test.js')], dogrula: dogrulaTest },
  { kod: 'H4', ad: 'havuz: eşik ve telafi yok', komutlar: [nodeTest('test/gate-h4-esik-telafi-yok.test.js')], dogrula: dogrulaTest },
  { kod: 'H5', ad: 'havuz: alma sırası', komutlar: [nodeTest('test/gate-h5-sira.test.js')], dogrula: dogrulaTest },
  { kod: 'H6', ad: 'havuz: ayar doğrulama', komutlar: [nodeTest('test/gate-h6-ayar.test.js')], dogrula: dogrulaTest },
  { kod: 'H7', ad: 'havuz: geri alma güvenliği', komutlar: [nodeTest('test/gate-h7-geri-alma.test.js')], dogrula: dogrulaTest },
  { kod: 'H8', ad: 'havuz: senkron (boyut, birleştirme, 1 MiB koruması)', komutlar: [nodeTest('test/gate-h8-senkron.test.js')], dogrula: dogrulaTest },
  { kod: 'H9', ad: 'havuz: depo temiz (kelime listesi yok, ağ yok)', komutlar: [nodeTest('test/gate-h9-depo-temiz.test.js')], dogrula: dogrulaTest },
  { kod: 'H10', ad: 'regresyon: eski 16 kapının hepsi PASS (A6: birim testler + ui-smoke dahil)', turetilen: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'B1', 'B2', 'B3', 'B4', 'P1', 'P2', 'P3', 'P4'], komutlar: [], dogrula: null },
  { kod: 'HB1', ad: "havuz: Emre'nin cümlesi (gerçek Chrome)", komutlar: [[process.execPath, ['test/gate-hb1-cumle.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 180000 },
  { kod: 'HB2', ad: 'havuz: yapıştırma = çoklu dosya (ad sırası)', komutlar: [[process.execPath, ['test/gate-hb2-iki-yol.mjs']]], dogrula: dogrulaB },
  { kod: 'HB3', ad: 'havuz: görünüm (taşma, 48 px, hareketsiz, kontrast, ilk çizim ≤1000 ms, DOM temiz)', komutlar: [[process.execPath, ['test/gate-hb3-gorunum.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'HB4', ad: 'havuz: çevrimdışı + sürüm anahtarı', komutlar: [[process.execPath, ['test/gate-hb4-cevrimdisi.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 180000 },
  // ---- Soru bankası ----
  { kod: 'Q1', ad: 'soru: ayrıştırıcı sürekliliği', komutlar: [nodeTest('test/gate-q1-ayristirici.test.js')], dogrula: dogrulaTest },
  { kod: 'Q2', ad: 'soru: paragraf bağı', komutlar: [nodeTest('test/gate-q2-paragraf.test.js')], dogrula: dogrulaTest },
  { kod: 'Q3', ad: 'soru: cevap ayrıştırıcı ve puan', komutlar: [nodeTest('test/gate-q3-cevap-puan.test.js')], dogrula: dogrulaTest },
  { kod: 'Q4', ad: 'soru: karışık çekiliş', komutlar: [nodeTest('test/gate-q4-karisik.test.js')], dogrula: dogrulaTest },
  { kod: 'Q5', ad: 'soru: Ayrıldım ve kalıcılık', komutlar: [nodeTest('test/gate-q5-ayrildim.test.js')], dogrula: dogrulaTest },
  { kod: 'Q6', ad: 'soru: test ve cevap yükleme (idempotent)', komutlar: [nodeTest('test/gate-q6-test-cevap.test.js')], dogrula: dogrulaTest },
  { kod: 'Q7', ad: 'soru: soru paketi', komutlar: [nodeTest('test/gate-q7-paket.test.js')], dogrula: dogrulaTest },
  { kod: 'Q8', ad: 'soru: depo temiz + kütüphane bütünlüğü', komutlar: [nodeTest('test/gate-q8-depo-vendor.test.js')], dogrula: dogrulaTest },
  { kod: 'Q9', ad: 'soru: ana durum korunur', komutlar: [nodeTest('test/gate-q9-ana-durum.test.js')], dogrula: dogrulaTest },
  { kod: 'Q10', ad: 'soru: kaçış yolu (kilit yok)', komutlar: [nodeTest('test/gate-q10-kacis.test.js')], dogrula: dogrulaTest },
  { kod: 'Q12', ad: 'soru: resmî sınav PDF düzeni (üst/alt bilgi, grup başlığı, tek başına numara, romen şık, cevap anahtarı)', komutlar: [nodeTest('test/gate-q12-resmi-bicim.test.js')], dogrula: dogrulaTest },
  { kod: 'Q11', ad: 'regresyon: eski 30 kapı PASS + birim testler + ui-smoke 40/40 + hedef dondurma denetimi', regresyon: ESKI_30,
    komutlar: [[process.execPath, [...TAP, 'test/logic.test.js', 'test/v2.test.js', 'test/rpg.test.js']], [process.execPath, ['test/ui-smoke.mjs']]], dogrula: dogrulaQ11 },
  { kod: 'QB1', ad: 'soru: metin katmanlı PDF içe aktarma (gerçek Chrome)', komutlar: [[process.execPath, ['test/gate-qb1-metin-pdf.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'QB2', ad: 'soru: OCR (doğruluk, uzun görev, iptal, devam)', komutlar: [[process.execPath, ['test/gate-qb2-ocr.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 900000 },
  { kod: 'QB3', ad: "soru: Emre'nin cümlesi (gerçek Chrome)", komutlar: [[process.execPath, ['test/gate-qb3-cumle.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'QB4', ad: 'soru: test PDF çıktısı (printToPDF → pdf.js)', komutlar: [[process.execPath, ['test/gate-qb4-pdf-cikti.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'QB5', ad: 'soru: görünüm (taşma, 48 px, hareketsiz, kontrast, 2.400 soruda ilk çizim)', komutlar: [[process.execPath, ['test/gate-qb5-gorunum.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 900000 },
  { kod: 'QB6', ad: 'soru: çevrimdışı + ağ izleme + vendor önbelleği', komutlar: [[process.execPath, ['test/gate-qb6-cevrimdisi.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 900000 },
  { kod: 'QB7', ad: 'soru: iki profil, paket taşıma', komutlar: [[process.execPath, ['test/gate-qb7-paket-tasima.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  // ---- Arayüz A+B ----
  { kod: 'K1', ad: 'arayüz: ipucu gerçeği söyler (söz kapısı)', komutlar: [nodeTest('test/gate-k1-ipucu.test.js')], dogrula: dogrulaTest },
  { kod: 'K2', ad: 'arayüz: göreli gecikme sırası', komutlar: [nodeTest('test/gate-k2-sira.test.js')], dogrula: dogrulaTest },
  { kod: 'K3', ad: 'arayüz: esnek seri (seriDetay, Logic.seri uyumu, şema değişmez)', komutlar: [nodeTest('test/gate-k3-seri.test.js')], dogrula: dogrulaTest },
  { kod: 'K4', ad: 'arayüz: seri rozetleri esnek seri, XP/seviye aynı', komutlar: [nodeTest('test/gate-k4-rozet-xp.test.js')], dogrula: dogrulaTest },
  { kod: 'K5', ad: 'arayüz: kaçış yolu ve ceza yokluğu (kaynak taraması)', komutlar: [nodeTest('test/gate-k5-ceza-yok.test.js')], dogrula: dogrulaTest },
  { kod: 'KB1', ad: 'arayüz: klavye akışı (gerçek tuş olayları)', komutlar: [[process.execPath, ['test/gate-kb1-klavye.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'KB2', ad: 'arayüz: Boşluk görünümü (ipucu, 48 px, taşma, kontrast)', komutlar: [[process.execPath, ['test/gate-kb2-gorunum.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'KB3', ad: 'arayüz: Bugün (yükseklik, <details>, tam kart + tek satır sınav)', komutlar: [[process.execPath, ['test/gate-kb3-bugun.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'KB4', ad: 'arayüz: seri vitrini (dinlenme günün, Toplam N gün)', komutlar: [[process.execPath, ['test/gate-kb4-seri.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'KB5', ad: 'arayüz: çevrimdışı (sw.js sürümü güncel + B3, HB4, QB6)', gerektiren: ['B3', 'HB4', 'QB6'], komutlar: [[process.execPath, ['test/surum-guncelle.mjs', '--kontrol']]], dogrula: dogrulaKB5 },
  { kod: 'K0', ad: 'regresyon: eski 49 kapı (H9, Q11 hariç) PASS + birim testler + ui-smoke 40/40 + hedefler-ab dondurma', gerektiren: K0_KONTROL,
    komutlar: [[process.execPath, [...TAP, 'test/logic.test.js', 'test/v2.test.js', 'test/rpg.test.js']], [process.execPath, ['test/ui-smoke.mjs']]], dogrula: dogrulaK0 },
  { kod: 'N1', ad: 'netlik: testten deneme (testtenDeneme, denemeyeEkle; aynı test iki kez eklenmez)', komutlar: [nodeTest('test/gate-n1-test-deneme.test.js')], dogrula: dogrulaTest },
  { kod: 'N2', ad: 'netlik: hata özeti (hataOzet: konu×alan, açık sayısı, sıra, bozuk kayıt)', komutlar: [nodeTest('test/gate-n2-hata-ozet.test.js')], dogrula: dogrulaTest },
  { kod: 'N3', ad: 'netlik: deneme sonucu (denemeSonuc: değer, önceki, fark, son 3, hedefe kalan)', komutlar: [nodeTest('test/gate-n3-deneme-sonuc.test.js')], dogrula: dogrulaTest },
  { kod: 'N4', ad: 'netlik: deneme önerisi (denemeOnerisi, DENEME_ARALIK_GUN tek yerde)', komutlar: [nodeTest('test/gate-n4-oneri.test.js')], dogrula: dogrulaTest },
  { kod: 'N5', ad: 'netlik: rota çözücü (hashCoz, app.js onu kullanır)', komutlar: [nodeTest('test/gate-n5-hash.test.js')], dogrula: dogrulaTest },
  { kod: 'N6', ad: 'netlik: ceza yokluğu, saflık, kaçış yolları (kaynak taraması)', komutlar: [nodeTest('test/gate-n6-ceza-yok.test.js')], dogrula: dogrulaTest },
  { kod: 'NB1', ad: 'netlik: testten sonuç akışı (tek deneme kaydı, tekrar yok, hata ekle, bağlar)', komutlar: [[process.execPath, ['test/gate-nb1-test-akis.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'NB2', ad: 'netlik: Deneme ekranı (sıradaki adım, sonuç kartı, hataya bağ, söz kapısı)', komutlar: [[process.execPath, ['test/gate-nb2-deneme-akis.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'NB3', ad: 'netlik: Hata defteri (Şimdi kartı, konu satırları, konudan çöz, tekrar çöz, süzgeç)', komutlar: [[process.execPath, ['test/gate-nb3-hata-akis.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'NB4', ad: 'netlik: Soru çöz karar ekranı (üç kart, katlı bölümler, 48 px, kontrast)', komutlar: [[process.execPath, ['test/gate-nb4-soru-ekran.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'NB5', ad: 'netlik: Deneme ve Hata ilk ekranı, bozuk kayıt, ui-smoke 40/40', komutlar: [[process.execPath, ['test/gate-nb5-deneme-hata-ekran.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'NB6', ad: 'netlik: belge yüksekliği tavanları (hedefler-e) + dondurma', komutlar: [[process.execPath, ['test/gate-nb6-yukseklik.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'NB7', ad: 'netlik: rota ve bağlar (Konular rozeti, parametreli adresler, geri)', komutlar: [[process.execPath, ['test/gate-nb7-rota.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'NB8', ad: 'netlik: çevrimdışı (sw.js sürümü güncel + B3, HB4, QB6)', gerektiren: ['B3', 'HB4', 'QB6'], komutlar: [[process.execPath, ['test/surum-guncelle.mjs', '--kontrol']]], dogrula: dogrulaNB8 },
  { kod: 'E0', ad: 'regresyon: eski 60 kapı (H9, Q11 hariç) PASS + birim testler + ui-smoke 40/40 + hedefler-e dondurma', gerektiren: E0_KONTROL,
    komutlar: [[process.execPath, [...TAP, 'test/logic.test.js', 'test/v2.test.js', 'test/rpg.test.js']], [process.execPath, ['test/ui-smoke.mjs']]], dogrula: dogrulaE0 },
  /* 2. tur (denetim bulguları B1-B10): önce kapı, sonra kod; E0'ın ESKI_60 listesine GİRMEZ. */
  { kod: 'N7', ad: 'netlik 2. tur: test kimliği cihazlar arası tekil (B2), Türkçe harf konu eşleşmesi (B8)', komutlar: [nodeTest('test/gate-n7-tekillik-turkce.test.js')], dogrula: dogrulaTest },
  { kod: 'NB9', ad: 'netlik 2. tur: hata ekle çift dokunuş (B1), deneme tarihi testin günü (B7)', komutlar: [[process.execPath, ['test/gate-nb9-hata-cift-tarih.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'NB10', ad: 'netlik 2. tur: açık <details> yeniden çizimde kapanmaz (B3), #sd-kagit hedef boyutu ve kontrast (B10)', komutlar: [[process.execPath, ['test/gate-nb10-detay-acik.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'NB11', ad: 'netlik 2. tur: tek .ana düğmesi konuyu/niyeti taşır (B4), konusuz bankada çıkmaz yok (B5)', komutlar: [[process.execPath, ['test/gate-nb11-ana-dugme.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'NB12', ad: 'netlik 2. tur: rozet-süzgeç tutarlılığı (B6), Türkçe harf ekranda (B8), sb- denemede hataya bağ yok (B9)', komutlar: [[process.execPath, ['test/gate-nb12-tutarlilik.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  /* U9 (Paket E ek işi, anahtarsız sorular paydadan düşer): önce kapı, sonra kod; E0'ın ESKI_60 listesine GİRMEZ. Güncellenen eski testler: N1 3. test, Q3 anahtarsız testi. */
  { kod: 'N8', ad: 'U9: anahtarsız sorular Deneme soru değerinden ve YDS kart puanı paydasından düşer (testDenemeSorusu, testtenDeneme, puanla, tutarlılık)', komutlar: [nodeTest('test/gate-n8-anahtarsiz-payda.test.js')], dogrula: dogrulaTest },
  { kod: 'NB13', ad: 'U9: sonuç kartı ve Deneme kaydı anahtarsızı paydadan düşer, aynı sayıyı söyler (söz kapısı, hepsi anahtarsız, anahtarsızsız test)', komutlar: [[process.execPath, ['test/gate-nb13-anahtarsiz-ekran.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  /* Paket F (dal sade-soru-coz, Soru çöz sadeleştirme): SD1-SD8 önce kapı, sonra kod; sayı ve görünürlük ölçer. E0'ın ESKI_60 listesine GİRMEZ. Sözleşme: vault 300-Projects/ales-yds-takip/Soru-Coz-Sadelestirme.md */
  { kod: 'SD1', ad: 'sade: Soru çöz açılışı dolu bankada tam 3 kart, 1 ana, kapalı çubuk 0, kart dışı <= 2', komutlar: [[process.execPath, ['test/gate-sd1-acilis-kalabalik.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'SD2', ad: 'sade: açılışta ve bölüm ekranlarında görünür etiketler tekil (kart ile çubuk aynı işi iki kez söylemez)', komutlar: [[process.execPath, ['test/gate-sd2-yinelenen-etiket.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'SD3', ad: 'sade: açılışta bakım jargonu yok (doğrulama, dışa/içe, paket, OCR, taslak; boş ve dolu)', komutlar: [[process.execPath, ['test/gate-sd3-jargon.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'SD4', ad: 'sade: boş bankada tek birincil düğme, en çok 1 kart, kapalı çubuk 0, soluk satır', komutlar: [[process.execPath, ['test/gate-sd4-bos-banka.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'SD5', ad: 'sade: tek bölüm modu (kart → doğru bölüm, diğer kökler görünmez, ← Soru çöz, geri tuşu)', komutlar: [[process.execPath, ['test/gate-sd5-tek-bolum.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'SD6', ad: 'sade: derin bağlantılar (?konu=, ?ac=, kronometre sürerken #soru, Süresiz ekle onayı, bilinmeyen ac)', komutlar: [[process.execPath, ['test/gate-sd6-derin-baglar.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'SD7', ad: 'sade: açılış tek ekran (<= 844 px, kaydırma yok; dolu ve boş)', komutlar: [[process.execPath, ['test/gate-sd7-tek-ekran.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'SD8', ad: 'sade: görüntü kanıtı (açılış boş/dolu + dört bölüm reports/sd-*.png yazılır, boş değil)', komutlar: [[process.execPath, ['test/gate-sd8-goruntu.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'SD9', ad: 'sade 2. tur: dil kalanı (bölüm ekranlarında jargon yok, Kontrol:, Doğru cevapları gir, Yedek al/Yedekten yükle, Kâğıttaki cevaplarımı gir, Basılı test bağlantısı)', komutlar: [[process.execPath, ['test/gate-sd9-dil-kalani.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'SD10', ad: 'sade 2. tur: Süreli test sade (en çok 4 görünür alan, gerisi tek kat, Tohum düz dil, Testi başlat ekranda, ?konu=Soru bankası kat açık)', komutlar: [[process.execPath, ['test/gate-sd10-sureli-test-sade.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'SD11', ad: 'sade 2. tur: Soru bankam sade (özet+liste üstte, alanlar dosya seçilince, OCR yok, sıfır parça yok)', komutlar: [[process.execPath, ['test/gate-sd11-soru-bankam-sade.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'SD12', ad: 'sade 2. tur: kronometre durmuş/süren düğmeler ayrı (gerçek render), #sd-geri ilk dokunuşta açılış', komutlar: [[process.execPath, ['test/gate-sd12-kronometre.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'SD13', ad: 'sade 2. tur: açılır başlık işareti, Yeni test ve PDF geri bağı ?ac=test, boş bankada "Test için önce soru ekle"', komutlar: [[process.execPath, ['test/gate-sd13-acilir-baslik-donus.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'SD14', ad: 'sade 4. tur: çift dokunuş fazladan kayıt düşürmez (Çözüldü sonraki/bitir, Süresiz ekle), süren kronometrede başlat süreyi sıfırlamaz', komutlar: [[process.execPath, ['test/gate-sd14-cift-dokunus.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 },
  { kod: 'SD15', ad: 'sade 4. tur: OCR sürerken PDF ya da resim seç kilitli, panel yeniden açılınca Okuma sürüyor, tek sınavda tek dosya, Durdur kilidi kaldırır', komutlar: [[process.execPath, ['test/gate-sd15-okuma-kilidi.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 600000 },
  { kod: 'SD16', ad: 'sade 4. tur: küçük doğruluklar (Yukarıdaki düğmeyle, Basılı test bağlantısı #sb-cevap, açılır işareti alt-metin, yedek iletileri, rapor metni, README)', komutlar: [[process.execPath, ['test/gate-sd16-kucuk-dogruluk.mjs']]], dogrula: dogrulaB, zamanAsimiMs: 300000 }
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
  const onemli = s.filter(x => /^\s*not ok|^FAIL|^İSTİSNA|^\s+error:|^\s+message:|AssertionError|SONUÇ:/.test(x)).slice(0, 14);
  const son = s.filter(x => x.trim()).slice(-6);
  return Array.from(new Set(onemli.concat(['...'], son))).map(x => x.slice(0, 220));
}
const gitBilgi = (a) => { const r = spawnSync('git', a, { cwd: KOK, encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : '?'; };

// ---- bağımsız değişkenler ----
const arg = process.argv.slice(2);
let sadece = null;
for (let i = 0; i < arg.length; i++) {
  if (arg[i] === '--sadece' && arg[i + 1]) sadece = arg[++i];
  else if (arg[i].startsWith('--sadece=')) sadece = arg[i].slice(9);
}
const secilen = sadece ? sadece.split(',').map(x => x.trim().toUpperCase()).filter(Boolean) : null;
const bilinen = KAPILAR.map(k => k.kod);
if (secilen) {
  const yanlis = secilen.filter(k => !bilinen.includes(k));
  if (yanlis.length) { console.error('Tanınmayan kapı kodu: ' + yanlis.join(', ') + ' (bilinen: ' + bilinen.join(', ') + ')'); process.exit(2); }
}
let kesilenler = {};
const kesilenYol = path.join(RAPOR, 'kesilenler.json');
if (fs.existsSync(kesilenYol)) {
  try { kesilenler = JSON.parse(fs.readFileSync(kesilenYol, 'utf8')) || {}; } catch (e) { console.error('reports/kesilenler.json okunamadı: ' + e.message); process.exit(2); }
}
const tanimsizKesilen = Object.keys(kesilenler).filter(k => !bilinen.includes(k));

fs.mkdirSync(HAM, { recursive: true });
const sonuclar = [];
const h10 = KAPILAR.find(k => k.turetilen);
const q11 = KAPILAR.find(k => k.regresyon);
const gerekenler = new Set(secilen && h10 && secilen.includes(h10.kod) ? h10.turetilen : []); // H10 seçildiyse eski 16 kapı da koşar
if (secilen && q11 && secilen.includes(q11.kod)) q11.regresyon.filter(kod => kod !== 'H10').forEach(kod => gerekenler.add(kod)); // Q11 seçildiyse eski 30 kapı da koşar
KAPILAR.filter(k => k.gerektiren && secilen && secilen.includes(k.kod)).forEach(k => k.gerektiren.forEach(kod => gerekenler.add(kod))); // KB5/K0/NB8/E0 seçildiyse dayandığı kapılar da koşar
for (const k of KAPILAR) {
  if (k.turetilen) continue; // türetilen kapı (H10) döngü sonunda sonuçlardan hesaplanır
  if (secilen && !secilen.includes(k.kod) && !gerekenler.has(k.kod)) continue;
  const kanit = path.posix.join('reports', 'gates.ham', k.kod + '.txt');
  if (Object.prototype.hasOwnProperty.call(kesilenler, k.kod)) {
    const gerekce = String(kesilenler[k.kod] || '').trim();
    if (!gerekce) { sonuclar.push({ kod: k.kod, ad: k.ad, durum: 'FAIL', sureSn: 0, kanit: null, neden: 'KESİLDİ ilanı gerekçesiz', son: [] }); console.log(`${k.kod} FAIL (KESİLDİ ilanı gerekçesiz)`); continue; }
    sonuclar.push({ kod: k.kod, ad: k.ad, durum: 'KESİLDİ', sureSn: 0, kanit: null, neden: gerekce, gerekce, son: [] });
    console.log(`${k.kod} KESİLDİ: ${gerekce}`);
    continue;
  }
  const bas = Date.now();
  const r = [];
  for (const kmd of k.komutlar) {
    const x = await kos(kmd, k.zamanAsimiMs); r.push(x);
    if (x.zamanAsimi || x.kod === -1) break;
  }
  while (r.length < k.komutlar.length) r.push({ kod: -1, cikti: '(koşulmadı)', zamanAsimi: false, sureMs: 0 });
  const ham = r.map((x, i) => `$ ${path.basename(k.komutlar[i][0])} ${k.komutlar[i][1].join(' ')}\n${x.cikti}\n[çıkış ${x.kod}${x.zamanAsimi ? ', ZAMAN AŞIMI' : ''}, ${(x.sureMs / 1000).toFixed(1)} sn]`).join('\n\n');
  fs.writeFileSync(path.join(KOK, kanit), ham, 'utf8');
  let v;
  try { v = k.dogrula(r, sonuclar); } catch (e) { v = { gecti: false, neden: 'doğrulama istisnası: ' + e.message }; }
  if (v.ham) fs.appendFileSync(path.join(KOK, kanit), '\n\n' + v.ham + '\n', 'utf8');
  const sureSn = Math.round((Date.now() - bas) / 100) / 10;
  sonuclar.push({ kod: k.kod, ad: k.ad, durum: v.gecti ? 'PASS' : 'FAIL', sureSn, kanit, neden: v.neden, son: v.gecti ? [] : onemliSatirlar(r.map(x => x.cikti).join('\n')) });
  console.log(`${k.kod} ${v.gecti ? 'PASS' : 'FAIL'} (${sureSn} sn): ${v.neden}`);
}
if (h10 && (!secilen || secilen.includes(h10.kod))) {
  const eksik = h10.turetilen.filter(kod => { const x = sonuclar.find(y => y.kod === kod); return !x || x.durum !== 'PASS'; });
  const ayrinti = eksik.map(kod => { const x = sonuclar.find(y => y.kod === kod); return kod + (x ? ' ' + x.durum : ' koşulmadı'); });
  const v = eksik.length === 0 ? { gecti: true, neden: h10.turetilen.length + ' eski kapının hepsi PASS' } : { gecti: false, neden: 'PASS olmayan eski kapı: ' + ayrinti.join(', ') };
  sonuclar.push({ kod: h10.kod, ad: h10.ad, durum: v.gecti ? 'PASS' : 'FAIL', sureSn: 0, kanit: null, neden: v.neden, son: [] });
  console.log(`${h10.kod} ${v.gecti ? 'PASS' : 'FAIL'} (türetilmiş): ${v.neden}`);
}
sonuclar.sort((a, b) => KAPILAR.findIndex(k => k.kod === a.kod) - KAPILAR.findIndex(k => k.kod === b.kod));
for (const t of tanimsizKesilen) { sonuclar.push({ kod: 'KESİLENLER', ad: 'reports/kesilenler.json', durum: 'FAIL', sureSn: 0, kanit: null, neden: 'tanınmayan kapı kodu ilan edilmiş: ' + t, son: [] }); console.log('KESİLENLER FAIL: tanınmayan kod ' + t); }

// ---- rapor ----
const say = (d) => sonuclar.filter(x => x.durum === d).length;
const ozet = { pass: say('PASS'), fail: say('FAIL'), kesildi: say('KESİLDİ'), toplam: sonuclar.length };
const meta = { tarih: new Date().toISOString(), commit: gitBilgi(['rev-parse', '--short', 'HEAD']), dal: gitBilgi(['branch', '--show-current']), kismi: !!secilen };
fs.mkdirSync(RAPOR, { recursive: true });
fs.writeFileSync(path.join(RAPOR, 'gates.json'), JSON.stringify({ ...meta, ozet, kapilar: sonuclar.map(({ son, ...x }) => ({ ...x, sonSatirlar: son })) }, null, 2) + '\n', 'utf8');
const hucre = (m) => String(m === null || m === undefined ? '' : m).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const md = [
  '# Kapı raporu',
  '',
  `Tarih: ${meta.tarih} · commit: ${meta.commit} · dal: ${meta.dal}${meta.kismi ? ' · KISMİ koşu (--sadece ' + secilen.join(',') + ')' : ''}`,
  '',
  `Özet: ${ozet.pass} PASS, ${ozet.fail} FAIL, ${ozet.kesildi} KESİLDİ (${ozet.toplam} kapı)`,
  '',
  '| Kod | Kapı | Durum | Süre (sn) | Kanıt | Neden | KESİLDİ gerekçesi |',
  '| --- | --- | --- | --- | --- | --- | --- |',
  ...sonuclar.map(x => `| ${x.kod} | ${hucre(x.ad)} | ${x.durum} | ${x.sureSn} | ${hucre(x.kanit)} | ${hucre(x.durum === 'KESİLDİ' ? '' : x.neden)} | ${hucre(x.gerekce || '')} |`),
  ''
];
const basarisizlar = sonuclar.filter(x => x.durum === 'FAIL' && x.son.length);
if (basarisizlar.length) {
  md.push('## FAIL ayrıntıları (ham çıktının önemli ve son satırları)', '');
  basarisizlar.forEach(x => { md.push(`### ${x.kod} ${x.ad}`, '', '```', ...x.son, '```', ''); });
}
fs.writeFileSync(path.join(RAPOR, 'gates.md'), md.join('\n'), 'utf8');
console.log(`\nÖzet: ${ozet.pass} PASS, ${ozet.fail} FAIL, ${ozet.kesildi} KESİLDİ → reports/gates.md, reports/gates.json`);
process.exit(ozet.fail > 0 ? 1 : 0);
