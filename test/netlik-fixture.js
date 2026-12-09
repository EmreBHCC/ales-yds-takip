/* Paket E (netlik ve bağlar) kapıları N1-N6, NB1-NB8 için ORTAK sabit örnek veri ve yardımcılar. Hem node:test (require) hem .mjs (import) kullanır.
   Bağımlılık yok. Kod yazan ajanlar bu dosyayı DEĞİŞTİRMEZ ("kapı yanlış" ise IMPLEMENTATION.md `### Açık noktalar`'a yazılır; test yazarı düzeltir).
   İçerik: (1) mantık kapıları için `fn()` ve örnek veri, (2) Chrome kapıları için örnek durum/banka üreteçleri, (3) sayfa içi yardımcı betikler (ARAC), (4) söz kapısı yamaları ve sayı eşleşmesi,
   (5) ilk-ekran ölçümü, (6) hedefler-e.json dondurma denetimi (gates.mjs E0 ve NB6 kullanır). */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const bf = require('./bugun-fixture.js');
const sf = require('./soru-fixture.js');
const hf = require('./havuz-fixture.js');

const KOK = path.join(__dirname, '..');
const BUGUN = bf.BUGUN; // 2026-12-08

/* ---------------------------------------------------------------- (1) mantık yardımcıları */
const mantik = () => require('../logic.js');
/* Logic.<ad> yoksa anlaşılır FAIL ("... is not a function: Paket E mantığı henüz yazılmadı"). */
function fn(ad) {
  const L = mantik();
  if (typeof L[ad] !== 'function') assert.fail('Logic.' + ad + ' is not a function: Paket E mantığı (N1-N5) henüz yazılmadı');
  return L[ad];
}
const kopya = (o) => JSON.parse(JSON.stringify(o));
/* Sayı karşılaştırması: yuvarlama payı (1 ondalık) kadar tolerans. */
const yakin = (a, b, tol) => typeof a === 'number' && typeof b === 'number' && isFinite(a) && Math.abs(a - b) <= (tol === undefined ? 0.051 : tol);

/* ---------------------------------------------------------------- (2a) Chrome kapıları için örnek veri */
const KONULAR_BANKA = ['Tenses', 'Relative clauses', 'Active / passive', 'Prepositions'];
/* 3 sınav × 80 soru, hepsi onaylı (test/soru-fixture.js). konulu=true: soru no'ya göre dört konu döner ((no-1)%4); false: hiç konu yok.
   Dönüş: window.__soru.depo ile tohumlanacak { sinavlar, sorular, paragraflar, sayfalar }. */
function bankaDolu(o) {
  o = o || {};
  const konulu = o.konulu !== false, turlar = o.turlar || ['yds', 'yds', 'yds'], t0 = 1760000000000;
  const sinavlar = [], sorular = [];
  for (let i = 1; i <= 3; i++) {
    const sid = 'S' + i;
    const g = sf.sentetikSoruNesneleri(80, { sinav: sid, konu: konulu ? (no) => KONULAR_BANKA[(no - 1) % 4] : '' });
    sinavlar.push({ id: sid, ad: 'Sentetik sinav ' + i, tur: turlar[i - 1], imza: 'netlik-' + i + ':0:0', kaynak: 'pdf', sayfaSayisi: 8, beklenen: 80, eklendi: t0 + i, guncel: t0 + i, rapor: null });
    g.sorular.forEach((s) => sorular.push(s));
  }
  return { sinavlar, sorular, paragraflar: [], sayfalar: [] };
}
const soruCevabi = (no) => sf.cevapHarfi(no); // sentetikSoruNesneleri'nin cevap anahtarı

/* NB3/NB7 hata örneği: 9 kayıt; 6 elle, 3 `sbh-` (soru bankası). Açık: Tenses 3 (+1 çözülmüş), Relative clauses 2, Prepositions 1, Yaş problemleri 1, boş konu 1 = 8 açık.
   Beklenen konu sırası (açık azalan, eşitte konu adı): Tenses, Relative clauses, Konu belirtilmemiş, Prepositions, Yaş problemleri.
   `sbh-S9:3` bankada olmayan (silinmiş) soruyu gösterir: kaçış yolu kenar durumu. */
function hataNB3() {
  const H = (id, tarih, sinav, konu, neden, ek) => Object.assign({ id, tarih, sinav, konu, neden, not: 'not ' + id, cozuldu: false }, ek || {});
  return [
    H('h1', '2026-12-01', 'yds', 'Tenses', 'Bilgi eksiği'),
    H('h2', '2026-12-03', 'yds', ' tenses ', 'Bilgi eksiği'),
    H('h3', '2026-12-05', 'yds', 'Tenses', 'Dikkat hatası'),
    H('h4', '2026-12-02', 'yds', 'Tenses', 'Süre yetmedi', { cozuldu: true, cozulduTarih: '2026-12-04' }),
    H('h5', '2026-12-04', 'ales', 'Yaş problemleri', 'Dikkat hatası'),
    H('h6', '2026-11-30', 'ales', '', 'Soruyu yanlış okudum'),
    H('sbh-S1:6', '2026-12-06', 'yds', 'Relative clauses', 'Bilgi eksiği', { not: 'Sentetik sinav 1 #6' }),
    H('sbh-S1:10', '2026-12-07', 'yds', 'Relative clauses', 'Bilgi eksiği', { not: 'Sentetik sinav 1 #10' }),
    H('sbh-S9:3', '2026-12-07', 'yds', 'Prepositions', 'Bilgi eksiği', { not: 'Eski sinav #3' })
  ];
}
const NB3_SIRA = ['Tenses', 'Relative clauses', 'Konu belirtilmemiş', 'Prepositions', 'Yaş problemleri'];
const NB3_ACIK = { 'Tenses': 3, 'Relative clauses': 2, 'Konu belirtilmemiş': 1, 'Prepositions': 1, 'Yaş problemleri': 1 };
const NB3_TOPLAM_ACIK = 8;
/* Konular ekranı (KONULAR listesindeki adlarla tam eşleşenler) için beklenen rozet: konu adı → açık hata */
const NB7_ROZET = { 'Tenses': 3, 'Relative clauses': 2, 'Prepositions': 1, 'Yaş problemleri': 1 };

/* tohumDurum biçiminde (chrome-yardimci.tohumDurum ile aynı iskelet; çağıran ek alan verir). */
function durumIskelet(ek) {
  return Object.assign({
    v: 1,
    ayar: { ydsHedef: 80, alesHedefNet: 40, alesHedefPuan: 70, haftalikSaat: 5, tema: 'oto', hareket: 'oto', sonYedek: null, tarihler: [] },
    calisma: [], deneme: [], hata: [], kelime: [], konu: {}, alesSonuc: [], soruKayit: [], bosluk: [], silinen: {}, guncel: 1
  }, ek || {});
}
/* son deneme tarihi: BUGUN - gun (yds 80 soru, 56 doğru); NB2 `#deneme-adim` durumları için. gun=null: hiç deneme yok. */
function denemeDurumu(gun) {
  const d = durumIskelet();
  if (gun !== null && gun !== undefined) d.deneme.push({ id: 'd1', tarih: bf.gunEkle(BUGUN, -gun), sinav: 'yds', soru: 80, dogru: 56, not: '' });
  return d;
}

/* ---------------------------------------------------------------- (3) sayfa içi yardımcı betikler (s.calistir ön eki) */
/* gor: kapalı <details> içeriği ve hidden öğeler görünmez sayılır (KB3 yöntemi). ust: belge koordinatında üst kenar. */
const ARAC = `
const norm=(t)=>String(t===undefined||t===null?'':t).replace(/\\s+/g,' ').trim();
const gor=(e)=>{ if(!e||!e.getClientRects().length||getComputedStyle(e).visibility==='hidden') return false; for(let p=e;p;p=p.parentElement){ if(p.hidden) return false; if(p.tagName==='DETAILS'&&!p.open){ const sm=p.querySelector(':scope > summary'); if(!(sm&&sm.contains(e))) return false; } } return typeof e.checkVisibility!=='function'||e.checkVisibility(); };
const ust=(e)=>Math.round(e.getBoundingClientRect().top+window.scrollY);
const tikSec='button, a[href], summary, [role=button]';
const tiklar=(kok)=>qa(tikSec,kok||document).filter(gor);
const dugme=(kok,metin)=>tiklar(kok).find(e=>norm(e.textContent)===metin)||null;
const bulDugme=(kok,re)=>tiklar(kok).find(e=>re.test(norm(e.textContent)))||null;
const satirDe=(e,metin,es)=>{ let son=e; for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){ const n=tiklar(p).filter(x=>norm(x.textContent)===metin).length; if(n>1) break; son=p; if(es&&tiklar(p).some(x=>norm(x.textContent)===es)) break; } return son; };
const kayitSatirlari=()=>{ const ana=q('#ana'); if(!ana) return []; return tiklar(ana).filter(e=>norm(e.textContent)==='Çözüldü yap').map(b=>{ let son=b; for(let p=b.parentElement;p&&p!==ana;p=p.parentElement){ const n=tiklar(p).filter(x=>norm(x.textContent)==='Çözüldü yap').length; if(n>1) break; son=p; if(tiklar(p).some(x=>norm(x.textContent)==='Sil')) break; } return son; }); };
`;
/* Etiket metniyle form denetimi bulur (ui-smoke yöntemi): label.control ya da kardeş. kok: seçici. */
const ALAN_BUL_JS = `
const alanBul=(kok,etiket)=>{ const k=typeof kok==='string'?q(kok):kok; const l=qa('label',k||document).find(x=>norm(x.textContent)===etiket); if(!l) return null; return l.control||l.nextElementSibling||q('input,select,textarea',l.parentElement); };
`;

/* İlk ekran ölçümü: belge koordinatında ilk 844 px içinde görünür [data-adim] ve görünür .ana (düğme). 390×844 ve 360×640'ta aynı 844 sınırı kullanılır. */
const ILK_EKRAN_JS = ARAC + `
const SINIR=844;
const adim=qa('[data-adim]').filter(e=>gor(e)&&ust(e)<SINIR);
const ana=qa('.ana').filter(e=>gor(e)&&ust(e)<SINIR);
return {adim:adim.length, ana:ana.length, anaMetin:ana.map(e=>norm(e.textContent).slice(0,40)), adimMetin:adim.map(e=>norm(e.textContent).slice(0,60)), tasma:[document.documentElement.scrollWidth, document.body.scrollWidth, window.innerWidth]};`;
const YUKSEKLIK_JS = `return Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);`;

/* ---------------------------------------------------------------- (4) söz kapısı: Logic çıktısı yamaları ve sayı eşleşmesi */
/* Yama: Logic.<ad> sarılır; sayısal alanlara sabit bir kayma eklenir (denemeSonuc/hataOzet +100, denemeOnerisi +40). Ekran sayıyı GERÇEKTEN fonksiyondan alıyorsa kaymış sayıyı gösterir;
   kendi hesabını yapıyorsa göstermez. Son çağrının özgün ve yamalı çıktısı window.__yama[ad] altında tutulur; çağrı sayısı sayilir. */
const YAMA_KAYMA = { denemeSonuc: 100, hataOzet: 100, denemeOnerisi: 40 };
const YAMA_JS = {
  denemeSonuc: `(function(){ const L=window.Logic, o=L.denemeSonuc; window.__yama=window.__yama||{}; if(typeof o!=='function') return false;
    L.denemeSonuc=function(){ const r=o.apply(this,arguments); const y=window.__yama.denemeSonuc=window.__yama.denemeSonuc||{sayi:0}; y.sayi++; if(!r||typeof r!=='object') return r;
      const p=Object.assign({},r); ['deger','fark','son3Ort','hedefFark'].forEach(k=>{ if(typeof p[k]==='number') p[k]=Math.round((p[k]+100)*100)/100; }); y.orijinal=r; y.yamali=p; return p; }; return true; })()`,
  denemeOnerisi: `(function(){ const L=window.Logic, o=L.denemeOnerisi; window.__yama=window.__yama||{}; if(typeof o!=='function') return false;
    L.denemeOnerisi=function(){ const r=o.apply(this,arguments); const y=window.__yama.denemeOnerisi=window.__yama.denemeOnerisi||{sayi:0}; y.sayi++; if(!r||typeof r!=='object') return r;
      const p=Object.assign({},r); ['gun','kalan'].forEach(k=>{ if(typeof p[k]==='number') p[k]=p[k]+40; }); y.orijinal=r; y.yamali=p; return p; }; return true; })()`,
  hataOzet: `(function(){ const L=window.Logic, o=L.hataOzet; window.__yama=window.__yama||{}; if(typeof o!=='function') return false;
    L.hataOzet=function(){ const r=o.apply(this,arguments); const y=window.__yama.hataOzet=window.__yama.hataOzet||{sayi:0}; y.sayi++; if(!Array.isArray(r)) return r;
      const p=r.map(x=>x&&typeof x==='object'&&typeof x.acik==='number'?Object.assign({},x,{acik:x.acik+100}):x); y.orijinal=r; y.yamali=p; return p; }; return true; })()`,
  testtenDeneme: `(function(){ const L=window.Logic, o=L.testtenDeneme; window.__yama=window.__yama||{}; if(typeof o!=='function') return false;
    L.testtenDeneme=function(){ const r=o.apply(this,arguments); const y=window.__yama.testtenDeneme=window.__yama.testtenDeneme||{sayi:0}; y.sayi++; if(!r||typeof r!=='object') return r;
      const p=Object.assign({},r,{not:'KAPI-IZI-NB1'}); y.orijinal=r; y.yamali=p; return p; }; return true; })()`,
  /* U9 (NB13): Logic.testDenemeSorusu çıktısına +7 eklenir (null kalır). Ekran K'yı GERÇEKTEN bu fonksiyondan alıyorsa yamalı değeri gösterir. */
  testDenemeSorusu: `(function(){ const L=window.Logic, o=L.testDenemeSorusu; window.__yama=window.__yama||{}; if(typeof o!=='function') return false;
    L.testDenemeSorusu=function(){ const r=o.apply(this,arguments); const y=window.__yama.testDenemeSorusu=window.__yama.testDenemeSorusu||{sayi:0}; y.sayi++; if(typeof r!=='number') return r;
      const p=r+7; y.orijinal=r; y.yamali=p; return p; }; return true; })()`
};
/* Metindeki sayısal belirteçler (ondalık virgül = nokta); dönüş: sayı dizisi. */
function sayilar(metin) {
  return (String(metin === undefined || metin === null ? '' : metin).match(/-?\d+(?:[.,]\d+)?/g) || []).map((x) => parseFloat(x.replace(',', '.')));
}
/* Beklenen sayının metinde geçip geçmediği (işaret önemsiz: "+5" ile "5" aynı sayı; fark için "-5" da "5" sayılır). */
function sayiVar(metin, x, tol) {
  if (typeof x !== 'number' || !isFinite(x)) return false;
  return sayilar(metin).some((t) => yakin(Math.abs(t), Math.abs(x), tol));
}
/* Söz kapısı eşleşmesi: beklenen sayıların HEPSİ metinde geçmeli. Dönüş: { ok, eksik:[sayı] }. null/undefined beklenenler atlanır. */
function sozEslesme(metin, beklenen) {
  const eksik = beklenen.filter((x) => typeof x === 'number' && isFinite(x)).filter((x) => !sayiVar(metin, x));
  return { ok: eksik.length === 0, eksik };
}

/* ---------------------------------------------------------------- (5) test çözme akışı (Chrome; Y = { tikla, alanDoldur, detayAc } chrome-yardimci.mjs'ten verilir) */
/* #soru'dan (dolu banka) `sayi` soruluk ekran-sinav testi başlatır ve çözer: ilk `dogru` doğru, sonra `yanlis` yanlış, kalanı boş; #st-bitir ile bitirir.
   Dönüş: { testId, sorular, dogruIds, yanlisIds, bosIds, sinav }. kart ile başlamaz: `#sb-test-baslat` (Soru çöz formu). Ürün koduna bayrak yok; yalnız gerçek dokunuş. */
async function testCoz(s, Y, url, o) {
  o = o || {};
  const sayi = o.sayi || 20, dogru = o.dogru === undefined ? 14 : o.dogru, yanlis = o.yanlis === undefined ? 4 : o.yanlis;
  await s.git(url + 'index.html#soru?ac=test'); // Paket F: test formu artık Süreli test bölümünde (#soru?ac=test)
  await s.bekle(`window.__soru && window.__soru.ctx && q('#sbf-kip') && q('#sb-test-baslat')`, { ms: 10000, ad: 'Soru çöz formu (#sbf-kip, #sb-test-baslat) ve banka kancası' });
  await s.calistir(`await window.__soru.hazir; return true;`);
  // yeni karar ekranında "Test çöz" kartı (#sc-test) formu açar; eski ekranda kart yok, form hep görünür
  if (await s.calistir(`const k=q('#sc-test'); return !!k && !gorunur(q('#sb-test-baslat'));`)) { await Y.tikla(s, '#sc-test'); await new Promise((r) => setTimeout(r, 250)); }
  if (o.sinavId) {
    await s.bekle(`q('#sbf-sinav option[value=${JSON.stringify(o.sinavId)}]')`, { ms: 8000, ad: '#sbf-sinav seçenekleri' });
    await Y.alanDoldur(s, '#sbf-sinav', o.sinavId);
  }
  await Y.alanDoldur(s, '#sbf-sayi', sayi); await Y.alanDoldur(s, '#sbf-kip', 'ekran-sinav'); await Y.alanDoldur(s, '#sbf-sure', 0);
  if (o.tohum !== undefined) await Y.alanDoldur(s, '#sbf-tohum', o.tohum);
  await Y.detayAc(s, '#sb-test-baslat');
  await Y.tikla(s, '#sb-test-baslat');
  await s.bekle(`q('#st-liste') && qa('.st-soru').length===${sayi}`, { ms: 10000, ad: 'ekran testi (#st-liste, ' + sayi + ' soru)' });
  const plan = await s.calistir(`const d=window.__soru.depo; const o=await d.al('meta','oturum'); const t=await d.al('testler',o.testId); const L=['A','B','C','D','E'];
    const liste=[]; for(const id of t.sorular){ const x=await d.al('sorular',id); liste.push({id, cevap:x.cevap}); }
    return {testId:o.testId, sorular:liste};`);
  const dogruIds = [], yanlisIds = [], bosIds = [];
  for (let i = 0; i < plan.sorular.length; i++) {
    const x = plan.sorular[i], L = ['A', 'B', 'C', 'D', 'E'];
    if (i < dogru) { dogruIds.push(x.id); await Y.tikla(s, `.st-sik[data-soru=${JSON.stringify(x.id)}][data-harf="${x.cevap}"]`); }
    else if (i < dogru + yanlis) { yanlisIds.push(x.id); const h = L[(L.indexOf(x.cevap) + 1) % 5]; await Y.tikla(s, `.st-sik[data-soru=${JSON.stringify(x.id)}][data-harf="${h}"]`); }
    else bosIds.push(x.id);
  }
  await Y.tikla(s, '#st-bitir');
  await s.bekle(`q('#st-sonuc') && gorunur(q('#st-sonuc'))`, { ms: 10000, ad: '#st-sonuc' });
  return { testId: plan.testId, sorular: plan.sorular.map((x) => x.id), dogruIds, yanlisIds, bosIds };
}

/* ---------------------------------------------------------------- (6) hedefler-e.json dondurma denetimi */
/* Sözleşmedeki tavanlar: gates.mjs E0 ve NB6 aynı sabitleri bu dosyadan kullanır (tek kaynak). `taban` alanı ölçülen tabandır (denetimde yalnız var olması ve 4 sayı olması aranır). */
const HEDEF_E = { SORU_BOS_UST_PX: 1700, SORU_DOLU_UST_PX: 2000, DENEME_UST_PX: 2200, HATA_UST_PX: 2200, DOKUNMA_PX: 48, KONTRAST_MIN: 4.5, TASMA_PX: 0 };
const TABAN_ANAHTAR = ['SORU_BOS_PX', 'SORU_DOLU_PX', 'DENEME_PX', 'HATA_PX'];
const DAL_TABANI = 'b236af1'; // netlik-baglar'ın ayrıldığı main HEAD'i
const URUN_DOSYALARI = ['logic.js', 'app.js', 'style.css', 'soru-*.js', 'sw.js'];
const git = (a) => spawnSync('git', a, { cwd: KOK, encoding: 'utf8' });
function hedefOku() { return JSON.parse(fs.readFileSync(path.join(KOK, 'test', 'hedefler-e.json'), 'utf8')); }
/* Denetim: (1) dosya git'te izlenir ve temizdir, (2) içerik sözleşmedeki tavanlarla aynı (+ ölçülen taban 4 sayı), (3) son değişiklik commit'i bu daldaki İLK ürün-kodu commit'inden
   (logic.js/app.js/style.css/soru-*.js/sw.js'e dokunan, b236af1'den sonraki ilk commit) ve ilk E ham kanıtından (reports/gates.ham/N*.txt, E0.txt) ESKİ (soyağacında önce, aynı değil). */
function hedefDondurmaDenetimi() {
  const dosya = 'test/hedefler-e.json', satir = [];
  if (git(['ls-files', '--error-unmatch', dosya]).status !== 0) return { gecti: false, neden: dosya + " git'te izlenmiyor", satir };
  const kirli = git(['status', '--porcelain', '--', dosya]).stdout.trim();
  if (kirli) return { gecti: false, neden: dosya + " commit'lenmemiş değişiklik taşıyor (" + kirli + '): hedefler kanıt koşusundan önce dondurulmalı', satir };
  let icerik;
  try { icerik = hedefOku(); } catch (e) { return { gecti: false, neden: dosya + ' okunamadı: ' + e.message, satir }; }
  const anahtarlar = Object.keys(HEDEF_E);
  const sapma = anahtarlar.filter((k) => icerik[k] !== HEDEF_E[k]).concat(Object.keys(icerik).filter((k) => !anahtarlar.includes(k) && k !== 'taban' && k !== 'olcum'));
  if (sapma.length) return { gecti: false, neden: dosya + ' sözleşmedeki değerlerden sapıyor: ' + sapma.join(', '), satir };
  const tb = icerik.taban;
  if (!tb || typeof tb !== 'object' || !TABAN_ANAHTAR.every((k) => typeof tb[k] === 'number' && tb[k] > 0)) return { gecti: false, neden: dosya + ' ölçülen taban (taban.' + TABAN_ANAHTAR.join(', taban.') + ') yok', satir };
  const hedefCommit = git(['log', '-1', '--format=%H', '--', dosya]).stdout.trim();
  if (!hedefCommit) return { gecti: false, neden: dosya + ' için commit bulunamadı', satir };
  satir.push('hedefler-e.json son değişiklik commit: ' + hedefCommit.slice(0, 10));
  const ata = (a, b) => git(['merge-base', '--is-ancestor', a, b]).status === 0; // a, b'nin atası (a == b dahil)
  const ilkUrun = git(['log', '--reverse', '--format=%H', DAL_TABANI + '..HEAD', '--'].concat(URUN_DOSYALARI.map((p) => ':(glob)' + p))).stdout.trim().split(/\r?\n/).filter(Boolean)[0];
  if (ilkUrun) {
    satir.push('ilk ürün-kodu commit (' + DAL_TABANI + '..HEAD): ' + ilkUrun.slice(0, 10));
    if (hedefCommit === ilkUrun || !ata(hedefCommit, ilkUrun)) return { gecti: false, neden: 'hedefler-e.json son değişiklik commit\'i (' + hedefCommit.slice(0, 7) + ") ilk ürün-kodu commit'inden (" + ilkUrun.slice(0, 7) + ') ESKİ değil: hedefler ürün kodundan sonra değişmiş', satir };
  } else satir.push("bu dalda henüz ürün-kodu commit'i yok");
  const ilkler = git(['log', '--diff-filter=A', '--format=%H', '--', ':(glob)reports/gates.ham/N*.txt', ':(glob)reports/gates.ham/E0.txt']).stdout.trim().split(/\r?\n/).filter(Boolean);
  if (ilkler.length) {
    const ilkKanit = ilkler[ilkler.length - 1];
    satir.push('ilk N*/E0 kanıt commit: ' + ilkKanit.slice(0, 10));
    if (hedefCommit === ilkKanit || !ata(hedefCommit, ilkKanit)) return { gecti: false, neden: 'hedefler-e.json son değişiklik commit\'i (' + hedefCommit.slice(0, 7) + ") ilk kanıt commit'inden (" + ilkKanit.slice(0, 7) + ') ESKİ değil: hedefler kanıttan sonra değişmiş', satir };
  } else satir.push("commit'li N*/E0 ham kanıt henüz yok: şimdiki koşu ilk kanıttır");
  return { gecti: true, neden: 'hedefler-e.json (' + hedefCommit.slice(0, 7) + ') ürün kodundan ve kanıttan önce, temiz', satir };
}

module.exports = {
  KOK, BUGUN, mantik, fn, kopya, yakin, KONULAR_BANKA, bankaDolu, soruCevabi, hataNB3, NB3_SIRA, NB3_ACIK, NB3_TOPLAM_ACIK, NB7_ROZET, durumIskelet, denemeDurumu,
  ARAC, ALAN_BUL_JS, ILK_EKRAN_JS, YUKSEKLIK_JS, YAMA_KAYMA, YAMA_JS, sayilar, sayiVar, sozEslesme, testCoz,
  HEDEF_E, TABAN_ANAHTAR, DAL_TABANI, URUN_DOSYALARI, hedefOku, hedefDondurmaDenetimi, bf, sf, hf
};
