// B kapıları ve vitrinler için ortak yardımcılar: yerel http sunucusu, headless Chrome + CDP, kontrol sayacı.
// Bağımlılık yok; Node 22. ui-smoke.mjs bunu KULLANMAZ (o A6'nın parçası, ayrı kalır).
// Kullanım: import { sunucuBaslat, tarayiciBaslat, kontrolYarat, ... } from './chrome-yardimci.mjs';
import { spawn, spawnSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

export const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
export const ANAHTAR = 'ales-yds-takip:v1';
export const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const TIPLER = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json',
  '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
  '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8'
};

/* Yerel statik sunucu. swSurum verilirse sw.js'deki `var SURUM = '...'` satırı o değerle servis edilir
   (dosya diskte değişmez). istekler: [{yol, t}] (sw.js dahil hepsi). */
export async function sunucuBaslat(secenek = {}) {
  const durum = { swSurum: secenek.swSurum || null, istekler: [] };
  const sunucu = http.createServer((req, res) => {
    const yol = decodeURIComponent(req.url.split('?')[0]);
    durum.istekler.push({ yol, t: Date.now() });
    const p = yol.replace(/^\/+/, '') || 'index.html';
    const f = path.join(KOK, p);
    if (!f.startsWith(KOK) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    let govde = fs.readFileSync(f);
    if (durum.swSurum && p === 'sw.js') {
      govde = Buffer.from(govde.toString('utf8').replace(/var\s+SURUM\s*=\s*(['"])[^'"]*\1/, "var SURUM = '" + durum.swSurum + "'"));
    }
    res.writeHead(200, { 'content-type': TIPLER[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(govde);
  });
  await new Promise(r => sunucu.listen(0, '127.0.0.1', r));
  const port = sunucu.address().port;
  return {
    url: `http://127.0.0.1:${port}/`, port, istekler: durum.istekler,
    swSurumYap(s) { durum.swSurum = s; },
    istekSifirla() { durum.istekler.length = 0; },
    kapat() { try { sunucu.closeAllConnections(); } catch { } sunucu.close(); }
  };
}

/* ---- Sayfa içinde her calistir() çağrısına eklenen yardımcılar ---- */
export const SAYFA_YARDIMCI = `
const q=(s,k=document)=>k.querySelector(s);
const qa=(s,k=document)=>[...k.querySelectorAll(s)];
const gorunur=(e)=>!!e&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden';
const durum=()=>JSON.parse(localStorage.getItem('${ANAHTAR}')||'null');
const bg=()=>Logic.bugun();
`;

/* Ekran kökündeki (#bosluk-ekran, #bosluk-sayac, #bosluk-cik) etkileşimli öğelerin en küçük boyutu.
   Dönüş: {sayi, kucukler:[{sec,w,h}]} */
export const DOKUNMA_TARA_JS = `
const SEC='button, a, input, select, textarea, [role=button]';
const kokler=['#bosluk-ekran','#bosluk-sayac','#bosluk-cik'].map(s=>q(s)).filter(Boolean);
const set=new Set();
kokler.forEach(k=>{ if(k.matches(SEC)) set.add(k); qa(SEC,k).forEach(e=>set.add(e)); });
const liste=[...set].filter(e=>gorunur(e) && !(e.tagName==='INPUT' && e.type==='hidden'));
const kucukler=[];
liste.forEach(e=>{ const b=e.getBoundingClientRect(); if(b.width<47.99||b.height<47.99) kucukler.push({sec:(e.id?'#'+e.id:e.tagName.toLowerCase()+(e.className?'.'+String(e.className).trim().split(/\\s+/)[0]:'')), w:Math.round(b.width*10)/10, h:Math.round(b.height*10)/10}); });
return {sayi:liste.length, kucukler};
`;

/* WCAG kontrast taraması: kök seçicilerdeki görünür metin düğümü olan öğeler.
   Metin rengi yarı saydamsa (ve ata opacity'si) arka plana katlanır; arka plan atalar boyunca katlanır.
   Arka plan görseli/gradyan yok sayılır. Dönüş: {sayi, dusukler:[{sec,metin,oran}], enDusuk} */
export const KONTRAST_TARA_JS = `
const tuval=document.createElement('canvas'); tuval.width=tuval.height=1; const cx=tuval.getContext('2d',{willReadFrequently:true});
const rgba=(s)=>{ cx.clearRect(0,0,1,1); cx.fillStyle='#000'; cx.fillStyle=s; cx.fillRect(0,0,1,1); const d=cx.getImageData(0,0,1,1).data; return {r:d[0],g:d[1],b:d[2],a:d[3]/255}; };
const ustune=(on,alt)=>({r:on.r*on.a+alt.r*(1-on.a),g:on.g*on.a+alt.g*(1-on.a),b:on.b*on.a+alt.b*(1-on.a),a:1});
const lum=(c)=>{ const f=(v)=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);}; return 0.2126*f(c.r)+0.7152*f(c.g)+0.0722*f(c.b); };
const koyuTuval=matchMedia('(prefers-color-scheme: dark)').matches && /dark/.test(getComputedStyle(document.documentElement).colorScheme||'');
const tuvalRenk=koyuTuval?{r:18,g:18,b:18,a:1}:{r:255,g:255,b:255,a:1};
const arkaPlan=(el)=>{ const katman=[]; for(let e=el;e;e=e.parentElement){ const c=rgba(getComputedStyle(e).backgroundColor); if(c.a>0) katman.push(c); if(c.a>=1) break; } let sonuc=tuvalRenk; for(let i=katman.length-1;i>=0;i--) sonuc=ustune(katman[i],sonuc); return sonuc; };
const kokler=['#bosluk-ekran','#bosluk-sayac','#bosluk-cik'].map(s=>q(s)).filter(Boolean);
const set=new Set(); kokler.forEach(k=>{ set.add(k); qa('*',k).forEach(e=>set.add(e)); });
const dusukler=[]; let sayi=0, enDusuk=99;
[...set].forEach(e=>{
  if(!gorunur(e)) return;
  const metinVar=[...e.childNodes].some(n=>n.nodeType===3 && n.textContent.trim().length>0);
  if(!metinVar) return;
  const cs=getComputedStyle(e); let op=1; for(let a=e;a;a=a.parentElement) op*=parseFloat(getComputedStyle(a).opacity);
  const on=rgba(cs.color); on.a=on.a*op;
  const zemin=arkaPlan(e); const renk=ustune(on,zemin);
  const l1=lum(renk), l2=lum(zemin); const oran=(Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05);
  sayi++; if(oran<enDusuk) enDusuk=oran;
  if(oran<4.5) dusukler.push({sec:(e.id?'#'+e.id:e.tagName.toLowerCase()+(e.className?'.'+String(e.className).trim().split(/\\s+/)[0]:'')),metin:e.textContent.trim().slice(0,30),oran:Math.round(oran*100)/100});
});
return {sayi,dusukler,enDusuk:Math.round(enDusuk*100)/100};
`;

/* ---- Kontrol sayacı: her satır "ok  " / "FAIL"; bitir() çıkış kodu ---- */
class DurSinyali extends Error { }
export function kontrolYarat(baslik) {
  let toplam = 0, basarisiz = 0;
  const K = {
    ok(ad, kosul, ek) {
      toplam++;
      if (!kosul) { basarisiz++; console.log('FAIL', ad, ek !== undefined ? JSON.stringify(ek) : ''); }
      else console.log('ok  ', ad);
      return !!kosul;
    },
    /* FAIL yaz ve akışı kes (sonraki adımlar bu adıma bağlı). */
    dur(ad, ek) { toplam++; basarisiz++; console.log('FAIL', ad, ek !== undefined ? (typeof ek === 'string' ? ek : JSON.stringify(ek)) : ''); throw new DurSinyali(ad); },
    not(metin) { console.log('not ', metin); },
    get basarisiz() { return basarisiz; },
    get toplam() { return toplam; },
    /* Akışı sarmalar: istisna = FAIL satırı. Çıkış kodu burada belirlenir. */
    async calistir(govde, temizle) {
      if (baslik) console.log('# ' + baslik);
      try { await govde(); }
      catch (e) {
        if (!(e instanceof DurSinyali)) { toplam++; basarisiz++; console.log('FAIL', 'beklenmeyen: ' + (e && e.message ? e.message : e)); }
      } finally {
        try { if (temizle) await temizle(); } catch { }
      }
      console.log(`\n${toplam - basarisiz}/${toplam} geçti`);
      console.log(basarisiz ? 'SONUÇ: FAIL' : 'SONUÇ: PASS');
      process.exit(basarisiz ? 1 : 0);
    }
  };
  return K;
}

/* ---- Headless Chrome ---- */
export async function tarayiciBaslat() {
  const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'takip-gate-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profil}`, '--no-first-run',
    '--no-default-browser-check', '--disable-gpu', '--disable-extensions', 'about:blank'], { stdio: 'ignore' });
  chrome.on('error', () => { });
  let port = 0;
  for (let i = 0; i < 120 && !port; i++) {
    try {
      const d = fs.readFileSync(path.join(profil, 'DevToolsActivePort'), 'utf8').split(/\r?\n/)[0];
      if (d) port = +d;
    } catch { }
    if (!port) await sleep(250);
  }
  if (!port) { try { chrome.kill(); } catch { } throw new Error('Chrome başlatılamadı (DevToolsActivePort yok): ' + CHROME); }
  const taban = `http://127.0.0.1:${port}`;
  const sayfalar = [];

  async function liste() { return (await fetch(`${taban}/json/list`)).json(); }

  async function sayfaAc(sec = {}) {
    const { genislik = 390, yukseklik = 844, mobil = true, tema = null, azalt = false } = sec;
    // Başlangıçtaki about:blank sekmesi "çapa" olarak açık kalır (son sekme kapanınca tarayıcı çıkmasın); her sayfa yeni sekmedir.
    let hedef = null;
    for (let i = 0; i < 20 && !hedef; i++) {
      try { hedef = await (await fetch(`${taban}/json/new?about:blank`, { method: 'PUT' })).json(); } catch { await sleep(250); }
    }
    if (!hedef || !hedef.webSocketDebuggerUrl) throw new Error('yeni sekme açılamadı');
    const ws = new WebSocket(hedef.webSocketDebuggerUrl);
    await new Promise((r, h) => { ws.addEventListener('open', r); ws.addEventListener('error', () => h(new Error('CDP bağlantısı açılamadı'))); });
    let n = 0; const bekleyen = new Map(); const olayBekleyen = []; const hatalar = [];
    ws.addEventListener('message', (e) => {
      const m = JSON.parse(e.data);
      if (m.id && bekleyen.has(m.id)) { bekleyen.get(m.id)(m); bekleyen.delete(m.id); return; }
      if (m.method === 'Runtime.exceptionThrown') hatalar.push('istisna: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') hatalar.push('console.error: ' + m.params.args.map(a => a.value || a.description).join(' '));
      for (let i = olayBekleyen.length - 1; i >= 0; i--) if (olayBekleyen[i].yontem === m.method) { olayBekleyen[i].coz(m.params); olayBekleyen.splice(i, 1); }
    });
    const gonder = (method, params = {}) => new Promise((coz) => { const id = ++n; bekleyen.set(id, coz); ws.send(JSON.stringify({ id, method, params })); });
    const olayBekle = (yontem, ms = 15000) => new Promise((coz, red) => {
      const o = { yontem, coz }; olayBekleyen.push(o);
      setTimeout(() => { const i = olayBekleyen.indexOf(o); if (i >= 0) { olayBekleyen.splice(i, 1); red(new Error('olay beklenirken zaman aşımı: ' + yontem)); } }, ms);
    });

    const S = {
      id: hedef.id, hatalar, dokunus: 0, gonder,
      async calistir(ifade) {
        const r = await gonder('Runtime.evaluate', { expression: `(async()=>{${SAYFA_YARDIMCI}${ifade}})()`, awaitPromise: true, returnByValue: true });
        if (r.error) throw new Error('CDP: ' + r.error.message);
        if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text || 'evaluate hatası');
        return r.result.result.value;
      },
      async git(url) {
        const yuk = olayBekle('Page.loadEventFired', 20000).catch(() => null);
        const r = await gonder('Page.navigate', { url });
        if (r.result && r.result.errorText) throw new Error('gidilemedi: ' + r.result.errorText + ' (' + url + ')');
        if (r.result && r.result.loaderId) await yuk; // aynı belge içi (yalnız # değişen) gezinmede yük olayı yok
        await sleep(100);
      },
      async yenile() { const yuk = olayBekle('Page.loadEventFired', 20000).catch(() => null); await gonder('Page.reload'); await yuk; await sleep(100); },
      async bekle(kosul, { ms = 8000, ad } = {}) {
        const son = Date.now() + ms; let sonHata = null;
        while (Date.now() < son) {
          try { if (await S.calistir(`return !!(${kosul})`)) return true; } catch (e) { sonHata = e; }
          await sleep(60);
        }
        throw new Error('zaman aşımı: ' + (ad || kosul) + (sonHata ? ' (' + sonHata.message.split('\n')[0] + ')' : ''));
      },
      async _merkez(secici) {
        await gonder('Page.bringToFront'); // ikinci sekme açıldıysa bu sekme gizli olabilir (rAF çalışmaz)
        const r = await S.calistir(`const e=q(${JSON.stringify(secici)}); if(!e) return {yok:true}; e.scrollIntoView({block:'center'}); await new Promise(r=>{ const z=setTimeout(r,150); requestAnimationFrame(()=>requestAnimationFrame(()=>{clearTimeout(z);r();})); }); const b=e.getBoundingClientRect(); const x=b.left+b.width/2, y=b.top+b.height/2; const t=document.elementFromPoint(x,y); return {x,y,w:b.width,h:b.height,kapali:!(t===e||e.contains(t)), neyle: t?(t.id?'#'+t.id:t.tagName):null};`);
        if (r.yok) throw new Error('dokunulacak öğe yok: ' + secici);
        if (r.kapali) throw new Error('öğe başka bir öğenin altında kalıyor (' + secici + ' ← ' + r.neyle + ')');
        return r;
      },
      /* Gerçek fare/dokunma girdisi: görünür, üstü açık bir öğeye tek dokunuş. Sayaç artar. */
      async dokun(secici) {
        const m = await S._merkez(secici);
        await gonder('Input.dispatchMouseEvent', { type: 'mousePressed', x: m.x, y: m.y, button: 'left', clickCount: 1 });
        await gonder('Input.dispatchMouseEvent', { type: 'mouseReleased', x: m.x, y: m.y, button: 'left', clickCount: 1 });
        S.dokunus++;
        await sleep(60);
      },
      /* Hızlı çift dokunuş: iki tam tıklama beklemeden art arda gönderilir. */
      async dokunCift(secici) {
        const m = await S._merkez(secici);
        const p = (type, c) => gonder('Input.dispatchMouseEvent', { type, x: m.x, y: m.y, button: 'left', clickCount: c });
        await Promise.all([p('mousePressed', 1), p('mouseReleased', 1), p('mousePressed', 2), p('mouseReleased', 2)]);
        S.dokunus += 2;
        await sleep(120);
      },
      async boyut(g, y, m = true) { await gonder('Emulation.setDeviceMetricsOverride', { width: g, height: y, deviceScaleFactor: 1, mobile: m }); },
      async medya({ tema = 'light', azalt = false } = {}) {
        await gonder('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: tema }, { name: 'prefers-reduced-motion', value: azalt ? 'reduce' : 'no-preference' }] });
      },
      async cevrimdisi(kapali) {
        await gonder('Network.emulateNetworkConditions', { offline: !!kapali, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
      },
      async kapat() {
        try { ws.close(); } catch { }
        try { await fetch(`${taban}/json/close/${hedef.id}`); } catch { }
        const i = sayfalar.indexOf(S); if (i >= 0) sayfalar.splice(i, 1);
      }
    };
    await gonder('Runtime.enable'); await gonder('Page.enable'); await gonder('Network.enable');
    await S.boyut(genislik, yukseklik, mobil);
    await S.medya({ tema: tema || 'light', azalt });
    sayfalar.push(S);
    return S;
  }

  /* Sekmeyi kapatıp aynı profilde yeni sekme açar (uygulama "kapanıp yeniden açılır"). */
  async function yenidenAc(eski, sec = {}) {
    const yeni = await sayfaAc(sec); // önce yeni, sonra eski kapanır: tarayıcı hiç sekmesiz kalmasın
    await eski.kapat();
    return yeni;
  }

  async function kapat() {
    for (const s of [...sayfalar]) await s.kapat();
    try {
      if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' });
      else chrome.kill();
    } catch { }
    await sleep(300);
    try { fs.rmSync(profil, { recursive: true, force: true }); } catch { }
  }
  return { port, profil, sayfaAc, yenidenAc, kapat };
}

/* ---- Tohum durumu ---- */
export function tohumDurum({ kartlar = [], hatalar = [], bosluk = undefined, ayarBosluk = undefined } = {}) {
  const d = {
    v: 1,
    ayar: { ydsHedef: 80, alesHedefNet: 40, alesHedefPuan: 70, haftalikSaat: 5, tema: 'oto', hareket: 'oto', sonYedek: null, tarihler: [] },
    calisma: [], deneme: [], hata: hatalar, kelime: kartlar, konu: {}, alesSonuc: [], soruKayit: [], silinen: {}, guncel: 0
  };
  if (bosluk !== undefined) d.bosluk = bosluk;
  if (ayarBosluk !== undefined) d.ayar.bosluk = ayarBosluk;
  return d;
}
/* i. kart: vadesi çoktan gelmiş; sonraki tarihi artan (kuyruk sırası k1, k2, ... olur). */
export function tohumKart(i, ek = {}) {
  return Object.assign({ id: 'k' + i, en: 'alpha' + i, tr: 'beta' + i, ornek: '', kutu: 0, sonraki: '2020-01-0' + i }, ek);
}
export function tohumHata(i, ek = {}) {
  return Object.assign({ id: 'h' + i, tarih: '2020-02-0' + i, sinav: 'yds', konu: 'Passive voice ' + i, neden: 'Bilgi eksiği', not: 'not ' + i, cozuldu: false }, ek);
}

/* Durumu localStorage'a yazar (uygulama kökünde), sonra boş sayfaya geçer; çağıran istediği adrese gider. */
export async function durumYukle(sayfa, url, durum, ekAnahtarlar = {}) {
  await sayfa.git(url + 'index.html');
  await sayfa.calistir(`localStorage.clear(); localStorage.setItem('${ANAHTAR}', ${JSON.stringify(JSON.stringify(durum))}); const ek=${JSON.stringify(ekAnahtarlar)}; Object.keys(ek).forEach(k=>localStorage.setItem(k, ek[k])); return true;`);
  await sayfa.git('about:blank');
}

/* ---- Kelime havuzu kapıları için EKLENEN yardımcılar (yukarıdakiler değişmedi) ---- */
/* #havuz bölümü için dokunma ve kontrast taraması: mevcut taramaların kök seçici listesi değiştirilerek türetilir. */
const BOSLUK_KOKLERI = "['#bosluk-ekran','#bosluk-sayac','#bosluk-cik']";
if (!DOKUNMA_TARA_JS.includes(BOSLUK_KOKLERI) || !KONTRAST_TARA_JS.includes(BOSLUK_KOKLERI)) throw new Error('chrome-yardimci: tarama kök listesi değişmiş; HAVUZ_* türetimi bozuldu');
export const HAVUZ_DOKUNMA_TARA_JS = DOKUNMA_TARA_JS.replace(BOSLUK_KOKLERI, "['#havuz']");
export const HAVUZ_KONTRAST_TARA_JS = KONTRAST_TARA_JS.replace(BOSLUK_KOKLERI, "['#havuz']");

/* Kelime ekranı ilk çizim süresi: #havuz-durum ilk kez metin aldığında performance.now() (gezinme başlangıcından ms) window.__ilkCizim'e yazılır.
   Yeni belgeye CDP ile enjekte edilir; ürün koduna bayrak gerekmez. Dönüş: betik kimliği. */
export const ILK_CIZIM_JS = `(function(){window.__ilkCizim=null;function bak(){var e=document.querySelector('#havuz-durum');if(e&&e.textContent.trim()&&window.__ilkCizim===null)window.__ilkCizim=performance.now();}new MutationObserver(bak).observe(document,{childList:true,subtree:true,characterData:true});})();`;
export async function ilkCizimKur(sayfa) {
  const r = await sayfa.gonder('Page.addScriptToEvaluateOnNewDocument', { source: ILK_CIZIM_JS });
  return r.result.identifier;
}
/* Boşluk/aralık sıkıştırılmış tek satır metin */
export const normMetin = (m) => String(m || '').replace(/\s+/g, ' ').trim();

/* ======================================================================================================
   Soru bankası kapıları için EKLENEN yardımcılar (yukarıdakiler değişmedi). Sözleşme: IMPLEMENTATION.md "Soru bankası".
   ====================================================================================================== */

/* Dondurulan sayısal hedefler (test/hedefler.json); kapılar sabit yazmaz, buradan okur. */
export function hedefOku() { return JSON.parse(fs.readFileSync(path.join(KOK, 'test', 'hedefler.json'), 'utf8')); }

/* Verilen kök seçicilerinde dokunma ve kontrast taraması (mevcut taramaların kök listesi değiştirilerek türetilir). */
export function soruTaramaJs(kokler) {
  const yeni = '[' + kokler.map(k => JSON.stringify(k)).join(',') + ']';
  return { dokunma: DOKUNMA_TARA_JS.replace(BOSLUK_KOKLERI, yeni), kontrast: KONTRAST_TARA_JS.replace(BOSLUK_KOKLERI, yeni) };
}

/* Ana iş parçacığı uzun görevleri (PerformanceObserver 'longtask', buffered). Sayfa yüklenmeden ÖNCE kurulur; ürün koduna bayrak yok.
   window.__uzunGorevler = [{ baslangic, sure }] (ms, performance.now zamanı). */
export const UZUN_GOREV_JS = `(function(){window.__uzunGorevler=[];try{new PerformanceObserver(function(l){l.getEntries().forEach(function(e){window.__uzunGorevler.push({baslangic:e.startTime,sure:e.duration});});}).observe({type:'longtask',buffered:true});}catch(e){window.__uzunGorevOlcumYok=true;}})();`;
export async function uzunGorevKur(sayfa) {
  const r = await sayfa.gonder('Page.addScriptToEvaluateOnNewDocument', { source: UZUN_GOREV_JS });
  return r.result.identifier;
}

/* ILK_CIZIM_JS'in genel hali: `secici` öğesi ilk kez metin alınca performance.now() window[degisken]'e yazılır. */
export async function ilkCizimKurGenel(sayfa, secici, degisken, desen = null) {
  const ek = desen ? `&&new RegExp(${JSON.stringify(desen)}).test(e.textContent)` : '';
  const kaynak = `(function(){window[${JSON.stringify(degisken)}]=null;function bak(){var e=document.querySelector(${JSON.stringify(secici)});if(e&&e.textContent.trim()${ek}&&window[${JSON.stringify(degisken)}]===null)window[${JSON.stringify(degisken)}]=performance.now();}new MutationObserver(bak).observe(document,{childList:true,subtree:true,characterData:true});})();`;
  const r = await sayfa.gonder('Page.addScriptToEvaluateOnNewDocument', { source: kaynak });
  return r.result.identifier;
}

/* Dokunma; öğe başka öğenin altındaysa ya da dokunulamıyorsa JS click (gizli/boyutsuz onay kutusu gibi). Dönüş: 'dokun' | 'js'. */
export async function tikla(sayfa, secici) {
  try { await sayfa.dokun(secici); return 'dokun'; }
  catch (e) {
    const r = await sayfa.calistir(`const e=q(${JSON.stringify(secici)}); if(!e) return false; e.click(); return true;`);
    if (!r) throw new Error('tıklanacak öğe yok: ' + secici);
    await sleep(60); return 'js';
  }
}
/* Girdi/select/textarea değerini yazar; input ve change olayları gönderilir. */
export async function alanDoldur(sayfa, secici, deger) {
  const r = await sayfa.calistir(`const e=q(${JSON.stringify(secici)}); if(!e) return false; if(e.type==='checkbox'){ e.checked=!!${JSON.stringify(deger)}; } else { e.value=${JSON.stringify(String(deger))}; } e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true})); return true;`);
  if (!r) throw new Error('alan yok: ' + secici);
}
/* window.__soru kancası ve hazir sözü */
export async function soruHazirBekle(sayfa, ms = 10000) {
  await sayfa.bekle(`window.__soru && window.__soru.depo && window.__soru.hazir`, { ms, ad: 'window.__soru kancası' });
  await sayfa.calistir(`await window.__soru.hazir; return true;`);
}
/* Depo deposunun tüm kayıtları (Blob alanları bayt sayısına çevrilir; JSON-güvenli). */
export async function depoOku(sayfa, depoAd) {
  return sayfa.calistir(`const l=await window.__soru.depo.hepsi(${JSON.stringify(depoAd)}); return l.map(o=>{const c=Object.assign({},o); if(c.resim&&typeof c.resim!=='string') c.resim={bayt:c.resim.size||0}; return c;});`);
}
/* Tüm depoları boşaltır. */
export async function bankaTemizle(sayfa) {
  await sayfa.calistir(`await window.__soru.hazir; const d=window.__soru.depo; for(const a of ['sinavlar','sayfalar','sorular','paragraflar','denemeler','testler','meta']) await d.temizle(a); return true;`);
}
/* Kayıtları (sinavlar, sayfalar, sorular, paragraflar, denemeler, testler, meta) window.__soru.depo ile yazar.
   sayfalar kaydında `resimBayt` varsa o boyutta rastgele baytlı Blob'a çevrilir. */
export async function bankaTohumla(sayfa, kayitlar) {
  const SIRA = ['sinavlar', 'paragraflar', 'sorular', 'sayfalar', 'denemeler', 'testler', 'meta'];
  for (const ad of SIRA) {
    const liste = kayitlar[ad] || [];
    for (let i = 0; i < liste.length; i += 300) {
      const dilim = liste.slice(i, i + 300);
      await sayfa.calistir(`await window.__soru.hazir; const d=window.__soru.depo; const L=${JSON.stringify(dilim)};
        for(const o of L){ if(o.resimBayt){ const b=new Uint8Array(o.resimBayt); for(let j=0;j<b.length;j+=1024) b[j]=(j*31+o.no)&255; o.resim=new Blob([b],{type:'image/jpeg'}); delete o.resimBayt; } await d.koy(${JSON.stringify(ad)}, o); }
        return true;`);
    }
  }
}

/* Ağ dinleyici: aynı hedefe ikinci bir CDP bağlantısı açar; sayfa ve (otomatik eklenen) Worker'ların Network.requestWillBeSent kayıtlarını toplar.
   Dönüş: { istekler: [{url, tur, oturum}], disindakiler(kok), kapat() }. data:/blob:/about: sayılmaz. */
export async function agDinleyici(tarayici, sayfa) {
  const liste = await (await fetch(`http://127.0.0.1:${tarayici.port}/json/list`)).json();
  const h = liste.find(x => x.id === sayfa.id);
  if (!h || !h.webSocketDebuggerUrl) throw new Error('ağ dinleyici: hedef bulunamadı');
  const ws = new WebSocket(h.webSocketDebuggerUrl);
  await new Promise((r, x) => { ws.addEventListener('open', r); ws.addEventListener('error', () => x(new Error('ağ dinleyici bağlanamadı'))); });
  let n = 0; const bek = new Map(); const istekler = [];
  const gonder = (method, params = {}, sessionId) => new Promise((coz) => { const id = ++n; bek.set(id, coz); ws.send(JSON.stringify(Object.assign({ id, method, params }, sessionId ? { sessionId } : {}))); });
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && bek.has(m.id)) { bek.get(m.id)(m); bek.delete(m.id); return; }
    if (m.method === 'Network.requestWillBeSent') istekler.push({ url: m.params.request.url, tur: m.params.type || '', oturum: m.sessionId || 'sayfa' });
    if (m.method === 'Target.attachedToTarget') {
      const sid = m.params.sessionId;
      gonder('Network.enable', {}, sid).then(() => gonder('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, sid)).then(() => gonder('Runtime.runIfWaitingForDebugger', {}, sid));
    }
  });
  await gonder('Network.enable');
  await gonder('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
  return {
    istekler,
    sifirla() { istekler.length = 0; },
    disindakiler(kok) { return istekler.filter(r => !/^(data|blob|about|chrome|devtools):/.test(r.url) && !r.url.startsWith(kok)).map(r => r.url); },
    workerIstekleri() { return istekler.filter(r => r.oturum !== 'sayfa'); },
    kapat() { try { ws.close(); } catch { } }
  };
}

/* Soru çöz sekmesinde PDF/resim içe aktarma (IMPLEMENTATION.md "İçe aktarma"). secenek: { ad, tur, beklenen, ilk, son, ms }.
   Dönüş: #sb-rapor metni. Kapı dışında hata fırlatırsa çağıran FAIL yazar. */
export async function soruIceAktar(sayfa, dosyaYollari, secenek = {}, dosyaSec) {
  const { ad = 'Sentetik deneme', tur = 'yds', beklenen = 80, ilk = null, son = null, ms = 180000 } = secenek;
  await sayfa.bekle(`q('#sb-dosya')`, { ms: 8000, ad: '#sb-dosya (Soru bankası bölümü)' });
  await dosyaSec(sayfa, '#sb-dosya', dosyaYollari);
  await sayfa.bekle(`qa('.sb-kucuk').length>0`, { ms: 60000, ad: 'sayfa seçici küçük resimleri (.sb-kucuk)' });
  await alanDoldur(sayfa, '#sb-ad', ad); await alanDoldur(sayfa, '#sb-tur', tur); await alanDoldur(sayfa, '#sb-beklenen', beklenen);
  if (ilk !== null) await alanDoldur(sayfa, '#sb-ilk', ilk);
  if (son !== null) await alanDoldur(sayfa, '#sb-son', son);
  // Önceki içe aktarmadan kalan rapor metni bu çalıştırmanın sonucu sayılmasın: #sb-rapor'a dokunan her DOM değişimi sayılır.
  await sayfa.calistir(`window.__raporSay=0; if(window.__raporGozlem) window.__raporGozlem.disconnect();
    window.__raporGozlem=new MutationObserver(function(l){ l.forEach(function(m){ const t=m.target.nodeType===3?m.target.parentElement:m.target;
      if(t&&t.closest&&t.closest('#sb-rapor')){window.__raporSay++;return;}
      m.addedNodes.forEach(function(n){ if(n.nodeType===1&&(n.id==='sb-rapor'||n.querySelector('#sb-rapor'))) window.__raporSay++; }); }); });
    window.__raporGozlem.observe(document,{childList:true,subtree:true,characterData:true}); return true;`);
  await tikla(sayfa, '#sb-basla');
  await sayfa.bekle(`window.__raporSay>0 && q('#sb-rapor') && q('#sb-rapor').textContent.trim().length>0`, { ms, ad: '#sb-rapor (süreklilik raporu)' });
  return normMetin(await sayfa.calistir(`return q('#sb-rapor').textContent`));
}

/* ======================================================================================================
   Paket E (netlik ve bağlar) için EKLENEN yardımcı (yukarıdakiler değişmedi). Sözleşme: IMPLEMENTATION.md "Netlik ve bağlar (Paket E)".
   ====================================================================================================== */

/* detayAc(sayfa, secici): `secici` öğesi kapalı bir <details> içindeyse (öğe özetin kendisi değilse) o details'leri DIŞTAN İÇE, özetine gerçek dokunuşla açar
   (dokunulamazsa open=true). Öğe zaten görünürse ya da hiç kapalı details yoksa HİÇBİR ŞEY yapmaz. Dönüş: açılan details sayısı. */
export async function detayAc(sayfa, secici) {
  const kapaliSay = `const e=q(${JSON.stringify(secici)}); if(!e) return null; const kapali=[]; for(let p=e.parentElement;p;p=p.parentElement){ if(p.tagName==='DETAILS'&&!p.open){ const sm=p.querySelector(':scope > summary'); if(sm&&sm.contains(e)) continue; kapali.push(p); } } return kapali;`;
  let acilan = 0;
  for (let tur = 0; tur < 8; tur++) {
    // en dıştaki kapalı details'in özetini işaretle
    const isaret = await sayfa.calistir(`${kapaliSay.replace('return kapali;', '')} if(!kapali.length) return 0; const d=kapali[kapali.length-1]; const sm=d.querySelector(':scope > summary'); if(!sm){ d.open=true; return 2; } sm.setAttribute('data-kapi-ozet','1'); return 1;`);
    if (!isaret) break;
    if (isaret === 1) {
      try { await sayfa.dokun('[data-kapi-ozet]'); } catch { await sayfa.calistir(`const sm=q('[data-kapi-ozet]'); if(sm&&sm.parentElement) sm.parentElement.open=true; return true;`); }
      await sayfa.calistir(`const sm=q('[data-kapi-ozet]'); if(sm){ sm.removeAttribute('data-kapi-ozet'); if(sm.parentElement&&!sm.parentElement.open) sm.parentElement.open=true; } return true;`);
    }
    acilan++;
    await sleep(120);
  }
  return acilan;
}
