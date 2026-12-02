// KAPI B3: çevrimdışı + sürüm anahtarı + bayatlık özeti (IMPLEMENTATION.md "PWA / çevrimdışı").
// Çalıştır: node test/gate-b3-cevrimdisi.mjs
//
// SABİT TARİF (bayatlık özeti; test/surum-guncelle.mjs ve sw.js'deki `// ICERIK: <sha256>` AYNEN bunu üretmelidir):
//   1. Çekirdek dosyalar = sw.js içindeki dizgi sabitlerinden (yorumlar atıldıktan sonra) dosya yolu biçimindekiler:
//      /^(\.\/|\/)?[\w\-./]+\.(html|js|mjs|css|svg|webmanifest|json|woff2?|ttf|png|ico)$/i  ile './' (kök = index.html).
//      Yol normalleştirilir: baştaki './' ya da '/' atılır; './' → 'index.html'. sw.js KENDİSİ hariç. Yinelenenler tekilleştirilir.
//   2. Yollar düz sıralanır (JS varsayılan karşılaştırma, yani UTF-16 kod birimi sırası).
//   3. h = sha256(); her yol için sırayla: h.update(yol, 'utf8'); h.update('\n'); h.update(içerik); h.update('\n').
//      içerik: .html .js .mjs .css .svg .webmanifest .json dosyalarında CRLF→LF çevrilmiş metnin UTF-8 baytları
//      (git autocrlf farkı özeti bozmasın); diğer uzantılarda ham baytlar.
//   4. Özet = h.digest('hex') (küçük harf, 64 karakter).
//   Kapı: sw.js'deki ICERIK değeri == bu tarifle hesaplanan; `node test/surum-guncelle.mjs --kontrol` güncelken 0, bir çekirdek
//   dosya değiştirilmiş bir KOPYADA 0 dışı çıkar.
//
// VARSAYIM: çekirdek dosya listesi sw.js'deki dizgi sabitlerinden çıkarılır (listenin biçimi sözleşmede yok).
// VARSAYIM: yeni SW etkinleşmesi için gerekirse sekme about:blank'a alınır (bekleyen SW istemci kalmayınca etkinleşir) ve uygulama yeniden açılır.
// VARSAYIM: çevrimdışı denetimi iki katman: CDP Network.emulateNetworkConditions(offline) + sunucuya /sw.js dışında istek gelmemesi.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { sunucuBaslat, tarayiciBaslat, kontrolYarat, tohumDurum, tohumKart, durumYukle, sleep, KOK } from './chrome-yardimci.mjs';

const K = kontrolYarat('B3 çevrimdışı: SW, sürüm anahtarı, bayatlık özeti');
const ON_EK = 'ales-yds-takip-';
let sunucu = null, tarayici = null;
const gecici = [];

const METIN_UZANTI = ['.html', '.js', '.mjs', '.css', '.svg', '.webmanifest', '.json'];
function cekirdekYollar(sw) {
  const temiz = sw.replace(/\/\*[\s\S]*?\*\//g, '').split(/\r?\n/).filter(s => !/^\s*\/\//.test(s)).join('\n');
  const yollar = new Set();
  const re = /(['"])([^'"\n]*)\1/g; let m;
  while ((m = re.exec(temiz))) {
    const v = m[2];
    if (v === './') { yollar.add('index.html'); continue; }
    if (/^https?:/i.test(v)) continue;
    if (/^(\.\/|\/)?[\w\-./]+\.(html|js|mjs|css|svg|webmanifest|json|woff2?|ttf|png|ico)$/i.test(v)) yollar.add(v.replace(/^(\.\/|\/)+/, ''));
  }
  yollar.delete('sw.js');
  return [...yollar].sort();
}
function ozet(yollar, kok) {
  const h = crypto.createHash('sha256');
  for (const yol of [...yollar].sort()) {
    let b = fs.readFileSync(path.join(kok, yol));
    if (METIN_UZANTI.includes(path.extname(yol).toLowerCase())) b = Buffer.from(b.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
    h.update(yol, 'utf8'); h.update('\n'); h.update(b); h.update('\n');
  }
  return h.digest('hex');
}
function kopyala(yollar, hedefKok) {
  for (const y of yollar.concat(['sw.js', 'test/surum-guncelle.mjs'])) {
    const hedef = path.join(hedefKok, y);
    fs.mkdirSync(path.dirname(hedef), { recursive: true });
    fs.copyFileSync(path.join(KOK, y), hedef);
  }
}
const kontrolKos = (kok) => spawnSync(process.execPath, [path.join(kok, 'test', 'surum-guncelle.mjs'), '--kontrol'], { cwd: kok, encoding: 'utf8', timeout: 30000 });

await K.calistir(async () => {
  // ---- 1) Dosyalar var mı ----
  const sw = path.join(KOK, 'sw.js');
  const vS = fs.existsSync(sw), vM = fs.existsSync(path.join(KOK, 'manifest.webmanifest')), vG = fs.existsSync(path.join(KOK, 'test', 'surum-guncelle.mjs'));
  K.ok('sw.js var', vS); K.ok('manifest.webmanifest var', vM); K.ok('test/surum-guncelle.mjs var', vG);
  if (!(vS && vM && vG)) K.dur('PWA dosyaları eksik: Boşluk modu çevrimdışı katmanı henüz yok', { sw: vS, manifest: vM, surumGuncelle: vG });

  const swKaynak = fs.readFileSync(sw, 'utf8');
  const surumEslesme = swKaynak.match(/var\s+SURUM\s*=\s*(['"])([^'"]*)\1/);
  K.ok("sw.js'de `var SURUM = '...'` satırı var", !!surumEslesme);
  if (!surumEslesme) K.dur('SURUM okunamadı');
  const SURUM0 = surumEslesme[2];
  K.ok('SURUM boş değil', SURUM0.length > 0);
  K.ok("sw.js'de fetch( çağrısı yok", !/\bfetch\s*\(/.test(swKaynak));

  // ---- 2) Bayatlık özeti ----
  const yollar = cekirdekYollar(swKaynak);
  K.ok('sw.js çekirdek listesi boş değil ve index.html, app.js, logic.js, style.css, manifest.webmanifest içerir',
    ['index.html', 'app.js', 'logic.js', 'style.css', 'manifest.webmanifest'].every(y => yollar.includes(y)), yollar);
  const yok = yollar.filter(y => !fs.existsSync(path.join(KOK, y)));
  K.ok('listelenen çekirdek dosyaların hepsi diskte var', yok.length === 0, yok);
  const indexHtml = fs.readFileSync(path.join(KOK, 'index.html'), 'utf8');
  const yerel = [...indexHtml.matchAll(/(?:src|href)=["']([^"':#?]+\.(?:js|css|webmanifest|svg|json))["']/g)].map(x => x[1].replace(/^\.\//, ''));
  const eksikler = yerel.filter(y => !yollar.includes(y));
  K.ok('index.html\'in yüklediği yerel dosyaların hepsi önbellek çekirdeğinde (çevrimdışı açılsın)', eksikler.length === 0, eksikler);
  const icerik = swKaynak.match(/\/\/\s*ICERIK:\s*([0-9a-f]{64})/i);
  K.ok("sw.js'de `// ICERIK: <sha256>` satırı var", !!icerik);
  let hesap = null;
  if (yok.length === 0) { hesap = ozet(yollar, KOK); }
  K.ok("ICERIK, sabit tarifle bağımsız hesaplanan özetle eşleşir (bayat değil)", !!icerik && hesap === icerik[1].toLowerCase(), { sw: icerik && icerik[1], hesaplanan: hesap });
  const kontrol = kontrolKos(KOK);
  K.ok('node test/surum-guncelle.mjs --kontrol güncelken çıkış 0', kontrol.status === 0, { cikis: kontrol.status, son: ((kontrol.stdout || '') + (kontrol.stderr || '')).trim().split('\n').slice(-3) });

  // --kontrol gerçekten bayatlığı yakalıyor mu: kopyada bir çekirdek dosyayı değiştir
  if (yok.length === 0) {
    const t1 = fs.mkdtempSync(path.join(os.tmpdir(), 'bayat-')); gecici.push(t1);
    kopyala(yollar, t1);
    const poz = kontrolKos(t1);
    K.ok('kopyada (değişmemiş) --kontrol çıkış 0 [pozitif kontrol]', poz.status === 0, { cikis: poz.status, son: ((poz.stdout || '') + (poz.stderr || '')).trim().split('\n').slice(-3) });
    if (poz.status === 0) {
      const hedefDosya = yollar.find(y => y === 'app.js') || yollar.find(y => y.endsWith('.js'));
      fs.appendFileSync(path.join(t1, hedefDosya), '\n// bayatlik-denemesi\n');
      const neg = kontrolKos(t1);
      K.ok('çekirdek dosya değişince --kontrol 0 dışı çıkar (bayatlık yakalanır)', neg.status !== 0, { cikis: neg.status });
    }
  }

  // ---- 3) Tarayıcı: SW, çevrimdışı ----
  sunucu = await sunucuBaslat();
  tarayici = await tarayiciBaslat();
  const s = await tarayici.sayfaAc({ genislik: 390, yukseklik: 844 });
  const kartlar = [1, 2, 3].map(i => tohumKart(i));
  await durumYukle(s, sunucu.url, tohumDurum({ kartlar }));
  await s.git(sunucu.url + 'index.html#bosluk');

  const hazir = await s.calistir(`if(!('serviceWorker' in navigator)) return 'destek-yok'; return await Promise.race([navigator.serviceWorker.ready.then(()=>'hazir'), new Promise(r=>setTimeout(()=>r('zaman-asimi'),10000))]);`);
  K.ok('service worker etkinleşir (navigator.serviceWorker.ready)', hazir === 'hazir', hazir);
  if (hazir !== 'hazir') K.dur('SW etkin değil: app.js navigator.serviceWorker.register(\'sw.js\') çağırmıyor olabilir');
  let kontrolde = await s.calistir(`return !!navigator.serviceWorker.controller`);
  if (!kontrolde) { await s.yenile(); await sleep(400); kontrolde = await s.calistir(`return !!navigator.serviceWorker.controller`); }
  K.ok('sayfa SW kontrolü altında (gerekirse bir yenilemeyle)', kontrolde === true);

  const onbellekler = async () => s.calistir(`return (await caches.keys()).filter(k=>k.startsWith('${ON_EK}')).sort()`);
  const ilk = await onbellekler();
  K.ok(`önbellek adı ${ON_EK}<SURUM> ve yalnız bir tane`, ilk.length === 1 && ilk[0] === ON_EK + SURUM0, ilk);
  const icindekiler = await s.calistir(`const k=(await caches.keys()).find(k=>k.startsWith('${ON_EK}')); const c=await caches.open(k); return (await c.keys()).map(r=>new URL(r.url).pathname);`);
  const eksikOnbellek = yollar.filter(y => !icindekiler.some(u => y === 'index.html' ? (u === '/' || u === '/index.html') : u.endsWith('/' + y)));
  K.ok('çekirdek dosyaların hepsi önbellekte', eksikOnbellek.length === 0, eksikOnbellek);

  // Çevrimdışı aç, Boşluk'ta bir madde göster, cevapla
  await s.cevrimdisi(true);
  sunucu.istekSifirla();
  const onceKayit = await s.calistir(`return (durum().bosluk||[]).length`);
  await s.git('about:blank');
  let acildi = true, acilisHata = null;
  try { await s.git(sunucu.url + 'index.html#bosluk'); } catch (e) { acildi = false; acilisHata = e.message; }
  K.ok('çevrimdışı açılış: sayfa yüklenir', acildi, acilisHata);
  if (!acildi) K.dur('çevrimdışı açılamadı', acilisHata);
  try { await s.bekle(`q('#bosluk-ekran') && q('#bosluk-ekran').getAttribute('data-oge-tur')==='kart'`, { ms: 6000, ad: 'çevrimdışı Boşluk maddesi' }); }
  catch (e) { K.dur('çevrimdışı #bosluk bir kart maddesi gösterir', e.message); }
  K.ok('çevrimdışı #bosluk bir madde gösterir', await s.calistir(`return !!(q('#bosluk-on')||{}).textContent`));
  await s.dokun('#bosluk-goster');
  await s.bekle(`gorunur(q('#bosluk-bildi'))`, { ad: 'cevap düğmeleri' });
  await s.dokun('#bosluk-bildi');
  const sonraKayit = await s.calistir(`return (durum().bosluk||[]).length`);
  K.ok('çevrimdışı cevap kaydedildi (durum.bosluk +1)', sonraKayit === onceKayit + 1, [onceKayit, sonraKayit]);
  const agIstekleri = sunucu.istekler.filter(r => r.yol !== '/sw.js').map(r => r.yol);
  K.ok('çevrimdışıyken sunucuya (sw.js dışında) istek gitmedi: her şey önbellekten', agIstekleri.length === 0, agIstekleri);
  await s.cevrimdisi(false);

  // ---- 4) Sürüm anahtarı: yeni SURUM → yeni önbellek, eskisi silinir ----
  const YENI = 'kapi-' + Date.now();
  sunucu.swSurumYap(YENI);
  await s.git(sunucu.url + 'index.html#bugun');
  await s.calistir(`const r=await navigator.serviceWorker.getRegistration(); if(r) await r.update(); return true;`);
  let yeniVar = false;
  for (let i = 0; i < 40 && !yeniVar; i++) { yeniVar = (await onbellekler()).includes(ON_EK + YENI); if (!yeniVar) await sleep(250); }
  K.ok('yeni sürüm yüklenince yeni önbellek oluşur', yeniVar, await onbellekler());
  let yalnizYeni = false, son = [];
  for (let tur = 0; tur < 2 && !yalnizYeni; tur++) {
    for (let i = 0; i < 20 && !yalnizYeni; i++) { son = await onbellekler(); yalnizYeni = son.length === 1 && son[0] === ON_EK + YENI; if (!yalnizYeni) await sleep(250); }
    if (!yalnizYeni) { await s.git('about:blank'); await sleep(1500); await s.git(sunucu.url + 'index.html#bugun'); } // bekleyen SW, istemci kalmayınca etkinleşir
  }
  K.ok(`yeni SW etkinleşince ${ON_EK} ile başlayan yalnız yeni sürümün önbelleği kalır, eskisi silinir`, yalnizYeni, { beklenen: [ON_EK + YENI], bulunan: son });
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => {
  if (tarayici) await tarayici.kapat();
  if (sunucu) sunucu.kapat();
  for (const g of gecici) { try { fs.rmSync(g, { recursive: true, force: true }); } catch { } }
});
