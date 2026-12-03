// Soru bankası kapıları ve vitrinleri için SENTETİK içerik ve PDF üreteci. Gerçek ALES/YDS içeriğine, gerçek PDF'e dokunmaz; her şey programla üretilir
// ("Sentetik soru 17: ...", "sentetik seçenek ...", sahte İngilizce paragraf cümleleri). Çıktı dosyaları os.tmpdir() altına yazılır, repoya yazılmaz.
//
// Dışa aktarımlar:
//   sentetikDeneme(sec)        → { html, dogru:[{no,metin,sik:{A..E},paragraf:'11-15'|null}], paragraflar:[{aralik,baslik,metin}], soruSayisi }
//   metinPdfUret(sayfa, d)     → Chrome Page.printToPDF ile METİN KATMANLI PDF: { dosya, dizin, sayfaSayisi, sayfaSorulari, sayfaMetinleri, sil() }
//   taramaPdfUret(sayfa, d, {sayfalar})  → aynı sayfaların ~200 dpi ekran görüntüsünden yalnız <img> içeren, METİN KATMANSIZ PDF (aynı dönüş biçimi)
//   sifreliPdfUret(dosya)      → qpdf/pikepdf varsa AES şifreli kopya { dosya, arac, sil() }, yoksa null
//   pdfHamOzet(dosya)          → { font, resim, sayfa } (ham bayt taraması: /Font, /Subtype /Image, /Type /Page)
//   pdfGeriOku(sayfa, bayt, sunucuUrl) → vendor pdf.js ile Chrome içinde geri okuma: { sayfalar:[{genislik,yukseklik,ogeler,resim}] }
//   sayfaSatirlari(ogeler, genislik), soruBloklari(satirlar)  → okuma sırası ve soru blokları (QB4 / vitrin 5)
//   bankaKayitlari(d, sec), bankaBuyuk(n, sec), cevapHarfi(no)  → window.__soru.depo ile tohumlamak için kayıtlar
//   puanlar: { sikEslesmeOrani(cikan, dogru), kelimeDogrulugu(cikanMetin, dogruMetin) }
//
// Üretim sayfası: sayfa argümanı ayrı (uygulamayı göstermeyen) bir sekme olmalıdır; bu modül onu 793×1117 görünüm alanına getirip file:// belgesine götürür.
// Yerleşim: her sayfa 793×1117 CSS px (A4'ün içinde kalır), iki sütun × 340 px; birimler (soru, paragraf+ilk soru) ölçülerek sütunlara paylaştırılır, hiçbiri bölünmez.
// Ayrıştırıcıyı şaşırtacak üst/alt bilgi yoktur (sayfa başlığı, sayfa numarası): her sayfa yalnız sorulardan oluşur.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const SAYFA_G = 793, SAYFA_Y = 1117;

/* ---------------- sentetik içerik ---------------- */
const KELIME = ['amber', 'harbor', 'lantern', 'garden', 'window', 'river', 'marble', 'meadow', 'compass', 'blanket', 'orchard', 'violin', 'anchor', 'candle', 'thunder',
  'pebble', 'ribbon', 'lighthouse', 'canyon', 'feather', 'saddle', 'puzzle', 'engine', 'glacier', 'harvest', 'island', 'jungle', 'kettle', 'ladder', 'mirror',
  'needle', 'oyster', 'pillow', 'quarry', 'rocket', 'summit', 'tunnel', 'umbrella', 'valley', 'wagon', 'yonder', 'zephyr', 'bridge', 'castle', 'desert', 'ember',
  'forest', 'gadget', 'hammer', 'insect', 'jacket', 'kernel', 'lizard', 'magnet', 'noodle', 'planet', 'quiver', 'rabbit', 'statue', 'timber', 'velvet', 'whistle'];
const SIFAT = ['quiet', 'bright', 'heavy', 'distant', 'gentle', 'rapid', 'narrow', 'ancient', 'hollow', 'steady', 'pale', 'curious'];
const GRUPLAR = [[11, 15], [36, 40], [61, 65]];
const HARFLER = ['A', 'B', 'C', 'D', 'E'];
const lcg = (tohum) => { let x = tohum >>> 0; return () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; }; };
const sec = (r, dizi) => dizi[Math.floor(r() * dizi.length)];

export const cevapHarfi = (no) => HARFLER[(no * 3 + 1) % 5];

function govde(n, turkce) {
  const r = lcg(n * 7919 + 11); const w = () => sec(r, KELIME);
  return `Sentetik soru ${n}: Which word best completes the sentence about the ${w()} ${w()} near the ${w()} ${w()}? The ${w()} ${w()} stayed ${sec(r, SIFAT)} after the ${w()} ${turkce && n % 9 === 0 ? 'çözüm' : w()} ended.`;
}
function sik(n, harf, turkce) {
  const r = lcg(n * 104729 + harf.charCodeAt(0)); const w = () => sec(r, KELIME);
  return `${turkce ? 'sentetik seçenek' : 'sentetik secenek'} ${n}${harf} ${w()} ${w()}`;
}
function paragrafMetni(g, turkce) {
  const r = lcg(g[0] * 15485863 + 3); const w = () => sec(r, KELIME); const c = [];
  for (let i = 0; i < 6; i++) c.push(`The ${w()} ${w()} was ${sec(r, SIFAT)} when the ${w()} ${w()} arrived at the ${w()}${turkce && i === 3 ? ' near the şehir' : ''}.`);
  return c.join(' ');
}

/* sec: { soruSayisi = 80, turkce = true }. 80'den farklı sayıda soruda paragraf grupları yine 11-15, 36-40, 61-65 (sığanlar). */
export function sentetikDeneme(sec_ = {}) {
  const { soruSayisi = 80, turkce = true } = sec_;
  const gruplar = GRUPLAR.filter(g => g[1] <= soruSayisi);
  const paragraflar = gruplar.map(g => ({ aralik: g.slice(), baslik: `Questions ${g[0]}-${g[1]} are based on the following passage.`, metin: paragrafMetni(g, turkce) }));
  const dogru = [];
  for (let n = 1; n <= soruSayisi; n++) {
    const g = gruplar.find(x => n >= x[0] && n <= x[1]);
    const s = {}; HARFLER.forEach(h => { s[h] = sik(n, h, turkce); });
    dogru.push({ no: n, metin: govde(n, turkce), sik: s, paragraf: g ? g[0] + '-' + g[1] : null });
  }
  const soruHtml = (d) => `<div class="soru" data-no="${d.no}"><p class="g">${d.no}. ${d.metin}</p>${HARFLER.map(h => `<div class="s">${h}) ${d.sik[h]}</div>`).join('')}</div>`;
  const birimler = dogru.map(d => {
    const p = paragraflar.find(x => x.aralik[0] === d.no);
    return `<div class="birim">${p ? `<div class="par"><p class="bas">${p.baslik}</p><p class="metin">${p.metin}</p></div>` : ''}${soruHtml(d)}</div>`;
  }).join('\n');
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Sentetik deneme</title><style>
@page{size:A4;margin:0}
*{box-sizing:border-box}
html,body{margin:0;background:#fff;color:#000}
body{font:13px/1.35 Arial,Helvetica,sans-serif}
#birimler{position:absolute;left:0;top:0;width:340px}
.sayfa{width:${SAYFA_G}px;height:${SAYFA_Y}px;padding:46px 40px 0;overflow:hidden;break-after:page;page-break-after:always}
.sayfa:last-child{break-after:auto;page-break-after:auto}
.sutunlar{display:flex;gap:33px}
.sutun{width:340px}
.sutun .birim{margin-bottom:10px}
p{margin:0}
.g{margin-bottom:3px}
.par{margin-bottom:8px;border:1px solid #000;padding:5px}
.bas{font-weight:bold;margin-bottom:3px}
</style></head><body><div id="birimler">${birimler}</div><div id="sayfalar"></div><script>(${sayfala.toString()})();</script></body></html>`;
  return { html, dogru, paragraflar, soruSayisi };
}

/* Sayfa içinde çalışır (html'e gömülür): birimleri ölçer, 340 px'lik iki sütunlu sayfalara paylaştırır. */
function sayfala() {
  var H = 1025, GAP = 10;
  var kaynak = document.getElementById('birimler');
  var birimler = [].slice.call(kaynak.children);
  var olc = birimler.map(function (b) { return b.getBoundingClientRect().height + GAP; });
  var kok = document.getElementById('sayfalar'); var sutunlar = null, s = 0, y = 0;
  function yeni() {
    var sayfa = document.createElement('div'); sayfa.className = 'sayfa';
    var w = document.createElement('div'); w.className = 'sutunlar';
    sutunlar = [0, 1].map(function () { var c = document.createElement('div'); c.className = 'sutun'; w.appendChild(c); return c; });
    sayfa.appendChild(w); kok.appendChild(sayfa); s = 0; y = 0;
  }
  yeni();
  birimler.forEach(function (b, i) {
    if (y + olc[i] > H && y > 0) { if (s === 0) { s = 1; y = 0; } else yeni(); }
    sutunlar[s].appendChild(b); y += olc[i];
  });
  kaynak.parentNode.removeChild(kaynak);
  document.documentElement.setAttribute('data-hazir', '1');
}

/* ---------------- Chrome ile PDF üretimi ---------------- */
function geciciDizin() { return fs.mkdtempSync(path.join(os.tmpdir(), 'soru-pdf-')); }
const dosyaUrl = (f) => 'file:///' + f.replace(/\\/g, '/');
const silici = (dizin) => () => { try { fs.rmSync(dizin, { recursive: true, force: true }); } catch { } };

async function belgeYukle(sayfa, deneme, dizin) {
  const f = path.join(dizin, 'deneme.html'); fs.writeFileSync(f, deneme.html, 'utf8');
  await sayfa.boyut(SAYFA_G, SAYFA_Y, false);
  await sayfa.git(dosyaUrl(f));
  await sayfa.bekle(`document.documentElement.getAttribute('data-hazir')==='1'`, { ms: 20000, ad: 'sentetik belge sayfalandı' });
  return sayfa.calistir(`const ss=[...document.querySelectorAll('.sayfa')];
    return {sayfaSayisi:ss.length, sayfaSorulari:ss.map(s=>[...s.querySelectorAll('.soru[data-no]')].map(e=>+e.dataset.no)), sayfaMetinleri:ss.map(s=>s.innerText)};`);
}
async function yazdir(sayfa, dosya) {
  const r = await sayfa.gonder('Page.printToPDF', { preferCSSPageSize: true, printBackground: true });
  if (r.error || !r.result || !r.result.data) throw new Error('Page.printToPDF: ' + (r.error ? r.error.message : 'veri yok'));
  fs.writeFileSync(dosya, Buffer.from(r.result.data, 'base64'));
}

export async function metinPdfUret(sayfa, deneme) {
  const dizin = geciciDizin();
  const bilgi = await belgeYukle(sayfa, deneme, dizin);
  const dosya = path.join(dizin, 'sentetik-deneme-metin.pdf');
  await yazdir(sayfa, dosya);
  return Object.assign({ dosya, dizin, sil: silici(dizin) }, bilgi);
}

/* sec: { sayfalar: ilk kaç sayfa (varsayılan hepsi), dpi: 200 }. Dönen sayfaSorulari/sayfaMetinleri yalnız alınan sayfaları kapsar (doğru cevap OCR için). */
export async function taramaPdfUret(sayfa, deneme, sec_ = {}) {
  const dpi = sec_.dpi || 200;
  const dizin = geciciDizin();
  const bilgi = await belgeYukle(sayfa, deneme, dizin);
  const n = Math.min(bilgi.sayfaSayisi, sec_.sayfalar || bilgi.sayfaSayisi);
  const resimler = [];
  for (let i = 0; i < n; i++) {
    const r = await sayfa.gonder('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: i * SAYFA_Y, width: SAYFA_G, height: SAYFA_Y, scale: dpi / 96 } });
    if (r.error || !r.result) throw new Error('Page.captureScreenshot: ' + (r.error ? r.error.message : 'veri yok'));
    resimler.push(r.result.data);
  }
  const imgHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>@page{size:A4;margin:0}html,body{margin:0;background:#fff}
.p{width:${SAYFA_G}px;height:${SAYFA_Y}px;overflow:hidden;break-after:page}.p:last-child{break-after:auto}img{display:block;width:${SAYFA_G}px;height:${SAYFA_Y}px}</style></head><body>` +
    resimler.map(b => `<div class="p"><img src="data:image/png;base64,${b}"></div>`).join('') + `</body></html>`;
  const f = path.join(dizin, 'tarama.html'); fs.writeFileSync(f, imgHtml, 'utf8');
  await sayfa.git(dosyaUrl(f));
  await sayfa.bekle(`[...document.images].length===${n} && [...document.images].every(i=>i.complete&&i.naturalWidth>0)`, { ms: 30000, ad: 'tarama görüntüleri yüklendi' });
  const dosya = path.join(dizin, 'sentetik-deneme-tarama.pdf');
  await yazdir(sayfa, dosya);
  return { dosya, dizin, sayfaSayisi: n, sayfaSorulari: bilgi.sayfaSorulari.slice(0, n), sayfaMetinleri: bilgi.sayfaMetinleri.slice(0, n), dpi, sil: silici(dizin) };
}

/* Yalnız sistemde qpdf ya da pikepdf VARSA (kurulmaz). Kullanıcı parolası boş (açılır), AES-256 ile şifreli: pdf.js'in AES çözümü sınanır. Yoksa null. */
export function sifreliPdfUret(kaynak) {
  const dizin = geciciDizin(); const cikis = path.join(dizin, 'sentetik-deneme-sifreli.pdf');
  const q = spawnSync('qpdf', ['--version'], { encoding: 'utf8' });
  if (!q.error && q.status === 0) {
    const s = spawnSync('qpdf', ['--encrypt', '', 'sahip-parolasi', '256', '--', kaynak, cikis], { encoding: 'utf8' });
    if ((s.status === 0 || s.status === 3) && fs.existsSync(cikis)) return { dosya: cikis, arac: 'qpdf', dizin, sil: silici(dizin) };
  }
  for (const py of ['python', 'python3', 'py']) {
    const k = spawnSync(py, ['-c', 'import pikepdf'], { encoding: 'utf8' });
    if (k.error || k.status !== 0) continue;
    const s = spawnSync(py, ['-c', "import pikepdf,sys\np=pikepdf.open(sys.argv[1])\np.save(sys.argv[2], encryption=pikepdf.Encryption(user='', owner='sahip-parolasi', R=6))", kaynak, cikis], { encoding: 'utf8' });
    if (s.status === 0 && fs.existsSync(cikis)) return { dosya: cikis, arac: 'pikepdf', dizin, sil: silici(dizin) };
  }
  silici(dizin)();
  return null;
}

/* Ham bayt taraması: metin katmanı (yazı tipi) ve gömülü resim var mı. (Chrome/Skia nesne akışı kullanmaz; yine de sonuç bilgi amaçlıdır.) */
export function pdfHamOzet(dosya) {
  const s = fs.readFileSync(dosya).toString('latin1');
  return { font: /\/Type\s*\/Font\b/.test(s), resim: /\/Subtype\s*\/Image\b/.test(s), sayfa: (s.match(/\/Type\s*\/Page\b(?!s)/g) || []).length, bayt: s.length };
}
/* Ayrı kopya: aynı içerik, farklı ad (imza = ad:boyut:sonDegisiklik farklı olsun; yeni sınav sayılsın). */
export function dosyaKopyala(dosya, yeniAd) {
  const hedef = path.join(path.dirname(dosya), yeniAd); fs.copyFileSync(dosya, hedef); return hedef;
}

/* ---------------- vendor pdf.js ile geri okuma (Chrome içinde) ---------------- */
/* sayfa: uygulamayla AYNI kökenli bir sekme olmalı (yoksa buraya götürülür). bayt: Buffer. Dönüş: { sayfalar:[{ genislik, yukseklik, ogeler:[{str,x,y,w,h}], resim }] }.
   vendor/vendor.js içindeki SORU_VENDOR.pdfjs.modul / worker yolları (site köküne göre) kullanılır; dosya yoksa hata fırlatır (kapı FAIL yazar). */
export async function pdfGeriOku(sayfa, bayt, sunucuUrl) {
  if (!String(await sayfa.calistir(`return location.href`)).startsWith(sunucuUrl)) await sayfa.git(sunucuUrl + 'manifest.webmanifest');
  const b64 = Buffer.from(bayt).toString('base64');
  return sayfa.calistir(`
    const bin=atob(${JSON.stringify(b64)}); const u8=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u8[i]=bin.charCodeAt(i);
    if(!window.SORU_VENDOR){ await new Promise((coz,red)=>{ const s=document.createElement('script'); s.src='/vendor/vendor.js'; s.onload=coz; s.onerror=()=>red(new Error('vendor/vendor.js yüklenemedi')); document.head.appendChild(s); }); }
    const V=window.SORU_VENDOR; if(!V||!V.pdfjs||!V.pdfjs.modul||!V.pdfjs.worker) throw new Error('SORU_VENDOR.pdfjs.modul/worker yok');
    const yol=(p)=>'/'+String(p).replace(/^\\.?\\/+/,'');
    const pdfjs=await import(yol(V.pdfjs.modul));
    pdfjs.GlobalWorkerOptions.workerSrc=yol(V.pdfjs.worker);
    const gorev=pdfjs.getDocument({data:u8,isEvalSupported:false}); const doc=await gorev.promise;
    const OPS=pdfjs.OPS||{}; const resimOps=['paintImageXObject','paintInlineImageXObject','paintImageMaskXObject','paintJpegXObject','paintImageXObjectRepeat','paintImageMaskXObjectRepeat','paintImageMaskXObjectGroup','paintSolidColorImageMask'].map(a=>OPS[a]).filter(x=>typeof x==='number');
    const sayfalar=[];
    for(let i=1;i<=doc.numPages;i++){
      const p=await doc.getPage(i); const vp=p.getViewport({scale:1}); const tc=await p.getTextContent();
      const ogeler=tc.items.filter(it=>typeof it.str==='string').map(it=>({str:it.str,x:it.transform[4],y:it.transform[5],w:it.width,h:it.height||Math.abs(it.transform[3])}));
      const ol=await p.getOperatorList(); const resim=ol.fnArray.some(f=>resimOps.includes(f));
      sayfalar.push({genislik:vp.width,yukseklik:vp.height,ogeler,resim});
    }
    try { if (typeof doc.destroy === 'function') await doc.destroy(); else if (gorev && typeof gorev.destroy === 'function') await gorev.destroy(); } catch (e) {}
    return {sayfalar};`);
}

/* pdf.js metin öğeleri → okuma sırasındaki satırlar. Öğe başlangıç x'i sayfa ortasının solundaysa 0. sütun, değilse 1.; sütun içinde yukarıdan aşağı.
   Dönüş: [{ col, y, x, metin }] (önce 0. sütun, sonra 1. sütun). */
export function sayfaSatirlari(ogeler, genislik) {
  const kovalar = [[], []];
  ogeler.filter(o => o.str && o.str.trim()).forEach(o => kovalar[o.x < genislik / 2 ? 0 : 1].push(o));
  const sonuc = [];
  kovalar.forEach((liste, col) => {
    const sat = [];
    liste.slice().sort((a, b) => b.y - a.y || a.x - b.x).forEach(o => {
      const s = sat.find(z => Math.abs(z.y - o.y) <= Math.max(2, (o.h || 10) * 0.5));
      if (s) s.ogeler.push(o); else sat.push({ y: o.y, ogeler: [o] });
    });
    sat.forEach(s => {
      s.ogeler.sort((a, b) => a.x - b.x);
      let m = '', son = null;
      s.ogeler.forEach(o => { m += (son !== null && o.x - son > 1 ? ' ' : '') + o.str; son = o.x + o.w; });
      sonuc.push({ col, y: s.y, x: s.ogeler[0].x, metin: m.replace(/\s+/g, ' ').trim() });
    });
  });
  return sonuc;
}
/* Sütun sırasındaki satırlardan soru blokları: { bloklar:[{no, satirlar, harfler}], yetim:[numarasız şık satırları] }.
   Bir sütunun başında numarasız şık satırı = önceki sütun/sayfadan bölünmüş soru (yetim). */
export function soruBloklari(satirlar) {
  const bloklar = [], yetim = []; let cur = null, sonCol = -1;
  for (const s of satirlar) {
    if (s.col !== sonCol) { cur = null; sonCol = s.col; }
    const m = /^(\d{1,3})\s*[.)]\s+\S/.exec(s.metin);
    const k = /^\(?([A-E])[.)]\s/.exec(s.metin);
    if (m && !k) { cur = { no: +m[1], satirlar: [s.metin], harfler: [] }; bloklar.push(cur); continue; }
    if (!cur) { if (k) yetim.push(s.metin); continue; }
    cur.satirlar.push(s.metin); if (k) cur.harfler.push(k[1]);
  }
  return { bloklar, yetim };
}

/* ---------------- banka kayıtları (window.__soru.depo.koy ile tohumlama) ---------------- */
/* sec: { sinavNo, ad, tur, onayli, sayfaSayisi, resimBayt, zaman }. Kimlikler sözleşmeye göre: sinavId+':'+no, sinavId+':p'+a+'-'+b, sinavId+':'+sayfaNo. */
export function bankaKayitlari(deneme, sec_ = {}) {
  const { sinavNo = 1, ad = 'Sentetik deneme ' + sinavNo, tur = 'yds', onayli = true, sayfaSayisi = 5, resimBayt = 0, zaman = 1760000000000 } = sec_;
  const sid = 'S' + sinavNo; const sonNo = deneme.dogru.length;
  const sayfaNo = (no) => Math.min(sayfaSayisi, 1 + Math.floor((no - 1) * sayfaSayisi / sonNo));
  const sinav = { id: sid, ad, tur, imza: 'sentetik-' + sinavNo + ':0:0', kaynak: 'pdf', sayfaSayisi, beklenen: sonNo, eklendi: zaman, guncel: zaman, rapor: null };
  const sorular = deneme.dogru.map(d => ({ id: sid + ':' + d.no, sinav: sid, no: d.no, metin: d.metin, sik: Object.assign({}, d.sik), sikSayisi: 5,
    paragraf: d.paragraf ? sid + ':p' + d.paragraf : null, sayfa: sayfaNo(d.no), guven: 1, uyarilar: [], durum: onayli ? 'onayli' : 'taslak', cevap: cevapHarfi(d.no), konu: '', guncel: zaman }));
  const paragraflar = deneme.paragraflar.map(p => ({ id: sid + ':p' + p.aralik[0] + '-' + p.aralik[1], sinav: sid, aralik: p.aralik.slice(), baslik: p.baslik, metin: p.metin, sayfa: sayfaNo(p.aralik[0]) }));
  const sayfalar = [];
  for (let no = 1; no <= sayfaSayisi; no++) {
    const k = { id: sid + ':' + no, sinav: sid, no, yontem: 'metin', metin: '', guven: 1, genislik: 300, yukseklik: 420 };
    if (resimBayt) k.resimBayt = resimBayt;
    sayfalar.push(k);
  }
  return { sinavlar: [sinav], sorular, paragraflar, sayfalar };
}
/* n sınav × 80 soru (+ sınav başına 20 küçültülmüş sayfa görüntüsü): 30 → 2.400 soru + 600 görüntü. */
export function bankaBuyuk(n = 30, sec_ = {}) {
  const d = sentetikDeneme({ turkce: true });
  const toplam = { sinavlar: [], sorular: [], paragraflar: [], sayfalar: [] };
  for (let i = 1; i <= n; i++) {
    const k = bankaKayitlari(d, Object.assign({ sinavNo: i, sayfaSayisi: 20, resimBayt: 30000, onayli: i % 3 !== 0 }, sec_, { sinavNo: i }));
    for (const a of Object.keys(toplam)) toplam[a].push(...k[a]);
  }
  return toplam;
}

/* ---------------- puanlar ---------------- */
const boslukNorm = (m) => String(m === undefined || m === null ? '' : m).replace(/\s+/g, ' ').trim();
/* cikan: uygulamanın soru kayıtları [{no, sik:{A..E}}] (aynı numara birden çoksa ilki); dogru: sentetikDeneme().dogru. Oran: 80×5 şıkta boşluk-normalize tam eşleşen. */
export function sikEslesmeOrani(cikan, dogru) {
  const harita = new Map();
  (cikan || []).forEach(s => { if (!harita.has(s.no)) harita.set(s.no, s); });
  let eslesen = 0, toplam = 0;
  dogru.forEach(d => HARFLER.forEach(h => { toplam++; const c = harita.get(d.no); if (c && c.sik && boslukNorm(c.sik[h]) === boslukNorm(d.sik[h])) eslesen++; }));
  return toplam ? eslesen / toplam : 0;
}
const jetonlar = (m) => (String(m || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || []);
/* Küçük harf alfanümerik jetonlarda çoklu-küme kesişimi / doğru jeton sayısı. */
export function kelimeDogrulugu(cikanMetin, dogruMetin) {
  const d = jetonlar(dogruMetin); if (!d.length) return 0;
  const sayac = new Map(); jetonlar(cikanMetin).forEach(j => sayac.set(j, (sayac.get(j) || 0) + 1));
  let ortak = 0; d.forEach(j => { const k = sayac.get(j) || 0; if (k > 0) { ortak++; sayac.set(j, k - 1); } });
  return ortak / d.length;
}
export const puanlar = { sikEslesmeOrani, kelimeDogrulugu };

/* ---------------- ham kontrol (elle): node test/soru-pdf-uret.mjs --kontrol ---------------- */
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && process.argv.includes('--kontrol')) {
  const { tarayiciBaslat } = await import('./chrome-yardimci.mjs');
  const t = await tarayiciBaslat();
  try {
    const s = await t.sayfaAc({ genislik: SAYFA_G, yukseklik: SAYFA_Y, mobil: false });
    const d = sentetikDeneme();
    const m = await metinPdfUret(s, d);
    console.log('metin katmanlı:', JSON.stringify(pdfHamOzet(m.dosya)), 'sayfa:', m.sayfaSayisi, 'ilk sayfa soruları:', m.sayfaSorulari[0].join(','));
    const x = await taramaPdfUret(s, sentetikDeneme({ turkce: false }), { sayfalar: 2 });
    console.log('taranmış:', JSON.stringify(pdfHamOzet(x.dosya)), 'sayfa:', x.sayfaSayisi, 'sorular:', x.sayfaSorulari.map(a => a.length).join('+'));
    const f = sifreliPdfUret(m.dosya); console.log('şifreli:', f ? f.arac : 'null (qpdf/pikepdf yok)');
    m.sil(); x.sil(); if (f) f.sil();
  } finally { await t.kapat(); }
}
