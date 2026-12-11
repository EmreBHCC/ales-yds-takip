// Düzeltme 12-11 (DZ) kapıları için ortak yardımcılar. Uygulama koduna DOKUNMAZ; chrome-yardimci.mjs'i yalnız kullanır.
// Eşikler test/hedefler-dz.json'dan okunur (kapılar sabit yazmaz).
import fs from 'node:fs';
import path from 'node:path';
import { KOK, ANAHTAR, tohumDurum, sunucuBaslat, tarayiciBaslat, sleep } from './chrome-yardimci.mjs';

export const HEDEF = JSON.parse(fs.readFileSync(path.join(KOK, 'test', 'hedefler-dz.json'), 'utf8'));
export const RAPOR_KOK = path.join(KOK, 'reports');
export { ANAHTAR };

/* window.confirm her zaman "tamam" döner (gerçek onay penceresi CDP'de takılır; app.js onayla() çağrı anında window.confirm'e bakar). */
export const ONAY_JS = `window.__onaylar=0;window.confirm=function(){window.__onaylar++;return true;};`;

/* setTimeout/setInterval izleme sarmalayıcısı: sayfa yüklenmeden ÖNCE kurulur (Page.addScriptToEvaluateOnNewDocument).
   window.__zm.aktif() → bekleyen/çalışan zamanlayıcılar [{tur, gecikme, dosya}]; dosya = çağrı yığınında ilk uygulama dosyası.
   setTimeout tek atımlıktır: çalışınca ya da clearTimeout ile düşer; setInterval clearInterval'e kadar sürer. */
export const ZAMANCI_IZLE_JS = `(function(){
  if (window.__zm) return;
  var kayit = new Map(), sayac = 0;
  var oST = window.setTimeout, oSI = window.setInterval, oCT = window.clearTimeout, oCI = window.clearInterval;
  function dosya() {
    var s = (new Error().stack || '').split('\\n');
    for (var i = 0; i < s.length; i++) {
      var m = s[i].match(/\\/([\\w.-]+\\.js)(?::\\d+)?/);
      if (m && m[1] !== 'gate-dz') return m[1];
    }
    return '?';
  }
  window.setTimeout = function (f, ms) {
    var a = [].slice.call(arguments, 2), d = dosya(), kimlik;
    var sar = function () { kayit.delete(kimlik); if (typeof f === 'function') return f.apply(this, a); };
    kimlik = oST.call(window, sar, ms);
    kayit.set(kimlik, { tur: 'timeout', gecikme: +ms || 0, dosya: d, t: Date.now() });
    return kimlik;
  };
  window.setInterval = function (f, ms) {
    var a = [].slice.call(arguments, 2), d = dosya();
    var kimlik = oSI.apply(window, [f, ms].concat(a));
    kayit.set(kimlik, { tur: 'interval', gecikme: +ms || 0, dosya: d, t: Date.now() });
    return kimlik;
  };
  window.clearTimeout = function (k) { kayit.delete(k); return oCT.call(window, k); };
  window.clearInterval = function (k) { kayit.delete(k); return oCI.call(window, k); };
  window.__zm = { aktif: function () { return Array.from(kayit.values()); }, say: function () { return kayit.size; } };
})();`;

/* Sayfaya bu belgeler yüklenmeden önce eklenir. */
export async function oncedenKur(s, { zamanci = false, onay = true } = {}) {
  if (onay) await s.gonder('Page.addScriptToEvaluateOnNewDocument', { source: ONAY_JS });
  if (zamanci) await s.gonder('Page.addScriptToEvaluateOnNewDocument', { source: ZAMANCI_IZLE_JS });
}

/* Tohum durumu: Okuma metinleri + (istenirse) geçmiş. ZAMAN, tarihler sabit (testin bugününden bağımsız). */
export const METIN_UZUN = 'The quick brown fox jumps over the lazy dog today and keeps running through the green field. A second sentence follows here quite nicely indeed because reading fast needs steady practice. '
  + 'Reading fast needs steady practice and clear focus every single day of the week, so keep going without stopping. Another sentence arrives to make the paragraph longer than a few lines on a phone. '
  + 'The fourth sentence is here as well and it talks about quiet mornings, warm tea and a small notebook on the desk. Finally the fifth sentence closes the passage with a calm and tidy ending that is easy to follow. '
  + 'Extra words keep coming so that the guided paragraph has more than three hundred words to walk through in total. '.repeat(6);

export function okumaTohum({ okuma = [], metinSayisi = 1, calisma = 0, soruKayit = 0, hata = 0, deneme = 0, alesSonuc = 0, tema = 'acik', ayarOkuma = null } = {}) {
  const d = tohumDurum();
  d.ayar.tema = tema;
  d.okuma = okuma;
  d.okumaMetin = [];
  for (let i = 1; i <= metinSayisi; i++) d.okumaMetin.push({ id: 'm' + i, dil: 'en', ad: 'Deneme ' + i, metin: METIN_UZUN, tarih: '2026-12-11', guncel: i });
  for (let i = 1; i <= calisma; i++) d.calisma.push({ id: 'c' + i, tarih: '2026-11-' + String(1 + (i % 28)).padStart(2, '0'), sinav: 'yds', konu: 'Konu ' + i, dk: 20 + i, not: '' });
  for (let i = 1; i <= soruKayit; i++) d.soruKayit.push({ id: 'sq' + i, tarih: '2026-11-' + String(1 + (i % 28)).padStart(2, '0'), sinav: 'yds', konu: 'Soru konu ' + i, soru: 10, guncel: i });
  for (let i = 1; i <= hata; i++) d.hata.push({ id: 'h' + i, tarih: '2026-11-' + String(1 + (i % 28)).padStart(2, '0'), sinav: 'yds', konu: 'Hata konu ' + i, neden: 'Bilgi eksiği', not: 'not ' + i, cozuldu: false });
  for (let i = 1; i <= deneme; i++) d.deneme.push({ id: 'dn' + i, tarih: '2026-10-' + String(1 + (i % 28)).padStart(2, '0'), sinav: 'yds', dogru: 40 + i, yanlis: 0, soru: 80, not: '', guncel: i });
  for (let i = 1; i <= alesSonuc; i++) d.alesSonuc.push({ id: 'as' + i, tur: 'sayisal', tarih: '2026-09-' + String(1 + (i % 28)).padStart(2, '0'), net: 20 + i, puan: 60 + i, guncel: i });
  if (ayarOkuma) d.ayar.okuma = ayarOkuma;
  return d;
}
/* i. okuma oturumu (en/kelime), t artan. */
export function okumaKayit(i, ek = {}) {
  return Object.assign({ id: 'o' + i, tarih: '2026-12-0' + (1 + (i % 9)), t: 1760000000000 + i * 1000, dil: 'en', mod: 'kelime', hiz: 250, kelime: 40, sn: 10, anlama: 'evet', guncel: 1760000000000 + i * 1000 }, ek);
}

/* Kaydırma durumu. */
export const KAYDIRMA_JS = `const dg=document.documentElement; return {y:Math.round(window.scrollY), maks:Math.max(0,dg.scrollHeight-window.innerHeight), yuk:dg.scrollHeight};`;

/* Metnin rengi için ata zincirinden etkin (opak) arka plan: yarı saydam katmanlar üst üste bindirilir. Dönüş: {r,g,b} */
export const RENK_YARDIM_JS = `
const ayir=(c)=>{const m=c.match(/rgba?\\(([^)]+)\\)/); if(!m){return null;} const p=m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return {r:p[0],g:p[1],b:p[2],a:p.length>3?p[3]:1};};
const lum=(c)=>{const f=(v)=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);};return 0.2126*f(c.r)+0.7152*f(c.g)+0.0722*f(c.b);};
const oran=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);};
const etkinBg=(e)=>{const kat=[]; for(let n=e;n;n=n.parentElement){const c=ayir(getComputedStyle(n).backgroundColor); if(c&&c.a>0){kat.push(c); if(c.a>=1)break;}}
  let r=255,g=255,b=255; for(let i=kat.length-1;i>=0;i--){const c=kat[i]; r=c.r*c.a+r*(1-c.a); g=c.g*c.a+g*(1-c.a); b=c.b*c.a+b*(1-c.a);} return {r,g,b};};
`;

/* ---- Kapı kabuğu ----
   Her kapı dosyası kod başına tek makine satırı basar: "DZ-SONUC <kod> PASS|FAIL: <neden>". Koşucu (gates-dz.mjs) yalnız bunu okur.
   Govde içinde rapor(kod, gecti, neden) çağrılmayan kod FAIL sayılır (kapı çökerse ya da atlanırsa sessiz yeşil olmasın). */
export async function kapiKos(kodlar, govde) {
  const sunucu = await sunucuBaslat();
  let tarayici = null; const sonuc = {};
  const rapor = (kod, gecti, neden) => { sonuc[kod] = !!gecti; console.log(`DZ-SONUC ${kod} ${gecti ? 'PASS' : 'FAIL'}: ${String(neden).replace(/\s+/g, ' ')}`); };
  try {
    tarayici = await tarayiciBaslat();
    await govde({ sunucu, tarayici, rapor });
  } catch (e) {
    for (const k of kodlar) if (!(k in sonuc)) rapor(k, false, 'kapı çöktü, ölçüm yapılamadı: ' + (e && e.message ? e.message.split('\n')[0] : e));
  } finally {
    try { if (tarayici) await tarayici.kapat(); } catch { }
    try { sunucu.kapat(); } catch { }
  }
  for (const k of kodlar) if (!(k in sonuc)) rapor(k, false, 'kapı bu kodu raporlamadan bitti');
  process.exit(kodlar.every((k) => sonuc[k]) ? 0 : 1);
}

/* Sayfayı açar: önceden-kurulum + durum + ilk adres. */
export async function sayfaHazirla(tarayici, sunucu, durum, { genislik = 390, yukseklik = 844, hash = '', zamanci = false, ek = { 'ales-yds-takip:okuma-dil': 'en' } } = {}) {
  const { durumYukle } = await import('./chrome-yardimci.mjs');
  const s = await tarayici.sayfaAc({ genislik, yukseklik });
  await oncedenKur(s, { zamanci });
  await sinaKur(s);
  await durumYukle(s, sunucu.url, durum, ek);
  await s.git(sunucu.url + 'index.html' + hash);
  return s;
}

/* DZ_SINA=sizinti: kapıyı SINAMAK için sayfaya sızıntı enjekte eder (clearTimeout/clearInterval etkisiz). Uygulama koduna dokunmaz; yalnız
   "kapı bu hatayı yakalar mı" denemesidir. Normal koşuda kapalı. */
export const SIZINTI_JS = `(function(){window.clearTimeout=function(){};window.clearInterval=function(){};})();`;
export async function sinaKur(s) {
  if (process.env.DZ_SINA === 'sizinti') await s.gonder('Page.addScriptToEvaluateOnNewDocument', { source: SIZINTI_JS });
}

/* Gerçek fare tıklaması (öğeyi ortaya kaydırır, üstü açık mı bakar), tıklamadan HEMEN önceki kaydırmayı döndürür. */
export async function tiklaOlc(s, secici) {
  const m = await s._merkez(secici);
  await sleep(120);
  const once = await s.calistir(KAYDIRMA_JS);
  await s.gonder('Input.dispatchMouseEvent', { type: 'mousePressed', x: m.x, y: m.y, button: 'left', clickCount: 1 });
  await s.gonder('Input.dispatchMouseEvent', { type: 'mouseReleased', x: m.x, y: m.y, button: 'left', clickCount: 1 });
  s.dokunus++;
  return once;
}
