// KAPI HB4: çevrimdışı. Service worker etkinken CDP ağı kapatılınca dosya yükleme ve kota alma çalışır, yenilemede durum durur;
// sürüm anahtarı değişince eski önbellek silinir (gate-b3 ile aynı desen). Gerçek headless Chrome, 390×844.
// Çalıştır: node test/gate-hb4-cevrimdisi.mjs
//
// Çıktı biçimi gate-b3 gibi ("ok  "/"FAIL", sonda "SONUÇ: PASS|FAIL").
// İHLALDE: çevrimdışıyken Kelime ekranı açılmaz ya da yükleme/alma ağ ister; yenilemeden sonra havuz/kart kaybolur; yeni sürümde eski önbellek kalır;
//          havuz kodu sunucuya (sw.js dışında) istek gönderir.
//
// VARSAYIM: Çevrimdışı denetimi iki katman (gate-b3 gibi): CDP Network.emulateNetworkConditions(offline) ve sunucuya /sw.js dışında istek GELMEMESİ.
// VARSAYIM: Çevrimdışı "alma" = Date taklidiyle (CDP, test/havuz-fixture.js zamanKur) ertesi güne geçip çevrimdışı yenilemek: açılış tetiği 10 yeni kart alır.
//           Çevrimdışı "yükleme" = DOM.setFileInputFiles ile 60 satırlık sentetik dosya.
// VARSAYIM: Bu kapı sw.js'in ICERIK/bayatlık denetimini (B3) tekrarlamaz; yalnız havuz akışının çevrimdışı çalışmasını ve sürüm anahtarı değişince
//           eski önbelleğin silinmesini sınar. SURUM sw.js'deki `var SURUM = '...'` satırından okunur.
// VARSAYIM: Yeni SW etkinleşmesi için gerekirse sekme about:blank'a alınıp yeniden açılır (bekleyen SW, istemci kalmayınca etkinleşir; gate-b3 deseni).
import fs from 'node:fs';
import path from 'node:path';
import fx from './havuz-fixture.js';
import { sunucuBaslat, tarayiciBaslat, kontrolYarat, tohumDurum, durumYukle, normMetin, sleep, KOK } from './chrome-yardimci.mjs';

const K = kontrolYarat('HB4 çevrimdışı: yükleme + alma + yenileme + sürüm anahtarı');
const ON_EK = 'ales-yds-takip-';
const sunucu = await sunucuBaslat();
let tarayici = null, dosya = null;
const havuzSay = (x) => (x.havuz || []).reduce((a, g) => a + (g.iptal ? 0 : g.o.length), 0);

await K.calistir(async () => {
  const sw = path.join(KOK, 'sw.js');
  K.ok('sw.js var', fs.existsSync(sw));
  if (!fs.existsSync(sw)) K.dur('sw.js yok');
  const eslesme = fs.readFileSync(sw, 'utf8').match(/var\s+SURUM\s*=\s*(['"])([^'"]*)\1/);
  K.ok("sw.js'de `var SURUM = '...'` satırı var", !!eslesme);
  if (!eslesme) K.dur('SURUM okunamadı');
  const SURUM0 = eslesme[2];

  tarayici = await tarayiciBaslat();
  const s = await tarayici.sayfaAc({ genislik: 390, yukseklik: 844 });
  await fx.zamanKur(s, 0);
  await durumYukle(s, sunucu.url, tohumDurum({}));
  await s.git(sunucu.url + 'index.html#kelime');
  try { await s.bekle(`q('#havuz')`, { ms: 5000, ad: '#havuz bölümü' }); }
  catch (e) { K.dur('Kelime ekranında #havuz bölümü var', 'Kelime havuzu arayüzü henüz yok: ' + e.message); }

  // ---- Service worker etkin, sayfa kontrolünde ----
  const hazir = await s.calistir(`if(!('serviceWorker' in navigator)) return 'destek-yok'; return await Promise.race([navigator.serviceWorker.ready.then(()=>'hazir'), new Promise(r=>setTimeout(()=>r('zaman-asimi'),10000))]);`);
  K.ok('service worker etkinleşir (navigator.serviceWorker.ready)', hazir === 'hazir', hazir);
  if (hazir !== 'hazir') K.dur('SW etkin değil');
  let kontrolde = await s.calistir(`return !!navigator.serviceWorker.controller`);
  if (!kontrolde) { await s.yenile(); await sleep(400); kontrolde = await s.calistir(`return !!navigator.serviceWorker.controller`); }
  K.ok('sayfa SW kontrolü altında (gerekirse bir yenilemeyle)', kontrolde === true);
  const onbellekler = async () => s.calistir(`return (await caches.keys()).filter(k=>k.startsWith('${ON_EK}')).sort()`);
  const ilk = await onbellekler();
  K.ok(`önbellek ${ON_EK}<SURUM> ve yalnız bir tane`, ilk.length === 1 && ilk[0] === ON_EK + SURUM0, ilk);

  // ---- ÇEVRİMDIŞI: aç, dosya yükle ----
  await s.cevrimdisi(true);
  sunucu.istekSifirla();
  await s.git('about:blank');
  let acildi = true, acilisHata = null;
  try { await s.git(sunucu.url + 'index.html#kelime'); } catch (e) { acildi = false; acilisHata = e.message; }
  K.ok('çevrimdışı açılış: Kelime ekranı yüklenir', acildi, acilisHata);
  if (!acildi) K.dur('çevrimdışı açılamadı', acilisHata);
  try { await s.bekle(`q('#havuz') && q('#havuz-dosya')`, { ms: 6000, ad: 'çevrimdışı #havuz' }); }
  catch (e) { K.dur('çevrimdışı Kelime ekranında #havuz var', e.message); }
  dosya = fx.dosyalariYaz([{ ad: 'liste.txt', metin: fx.metin(0, 60) + '\n' }]);
  await fx.dosyaSec(s, '#havuz-dosya', dosya.yollar);
  try { await s.bekle(`q('#havuz-sonuc') && q('#havuz-sonuc').textContent.trim().length>0`, { ms: 8000, ad: 'çevrimdışı yükleme sonucu' }); }
  catch (e) { K.dur('çevrimdışı dosya yükleme #havuz-sonuc\'u doldurur', e.message); }
  const sonuc = normMetin(await s.calistir(`return q('#havuz-sonuc').textContent`));
  K.ok('çevrimdışı yükleme: "60 satır: 60 eklendi, 0 yinelenen, 0 geçersiz · 10 kart bugüne alındı"', /^60 satır: 60 eklendi, 0 yinelenen, 0 geçersiz/.test(sonuc) && /· 10 kart bugüne alındı\.?$/.test(sonuc), sonuc);
  let d = await s.calistir(`return durum()`);
  K.ok('çevrimdışı yükleme: havuz 50, kart 10 (durum localStorage\'da)', havuzSay(d) === 50 && d.kelime.length === 10, { havuz: havuzSay(d), kart: d.kelime.length });

  // ---- yenileme: durum durur ----
  await s.yenile();
  await s.bekle(`q('#havuz-durum') && q('#havuz-durum').textContent.trim().length>0`, { ad: 'yenileme sonrası #havuz-durum' });
  d = await s.calistir(`return durum()`);
  K.ok('çevrimdışı yenileme: havuz 50, kart 10 aynen; alma fazladan kart eklemedi', havuzSay(d) === 50 && d.kelime.length === 10, { havuz: havuzSay(d), kart: d.kelime.length });
  K.ok('çevrimdışı yenileme: #havuz-durum "Havuz: 50 bekliyor · bugün 10/10 alındı"', /Havuz: 50 bekliyor · bugün 10\/10 alındı/.test(normMetin(await s.calistir(`return q('#havuz-durum').textContent`))), await s.calistir(`return q('#havuz-durum').textContent`));

  // ---- çevrimdışı alma: ertesi gün ----
  await fx.zamanKur(s, 1);
  await s.yenile();
  await s.bekle(`q('#havuz-durum') && q('#havuz-durum').textContent.trim().length>0`, { ad: 'ertesi gün #havuz-durum' });
  d = await s.calistir(`return durum()`);
  K.ok('çevrimdışı ertesi gün: 10 yeni kelime alındı (kart 20, havuz 40)', d.kelime.length === 20 && havuzSay(d) === 40, { havuz: havuzSay(d), kart: d.kelime.length });
  const agIstekleri = sunucu.istekler.filter(r => r.yol !== '/sw.js').map(r => r.yol);
  K.ok('çevrimdışıyken sunucuya (sw.js dışında) istek gitmedi: her şey önbellekten, havuz kodu ağ istemedi', agIstekleri.length === 0, agIstekleri);
  await s.cevrimdisi(false);                               // saat ertesi günde kalır (yeni sürüm açılışları aynı gün: ek alma olmaz)

  // ---- Sürüm anahtarı: yeni SURUM → yeni önbellek, eskisi silinir; durum durur ----
  const YENI = 'kapi-' + Date.now();
  sunucu.swSurumYap(YENI);
  await s.git(sunucu.url + 'index.html#kelime');
  await s.calistir(`const r=await navigator.serviceWorker.getRegistration(); if(r) await r.update(); return true;`);
  let yeniVar = false;
  for (let i = 0; i < 40 && !yeniVar; i++) { yeniVar = (await onbellekler()).includes(ON_EK + YENI); if (!yeniVar) await sleep(250); }
  K.ok('yeni sürüm yüklenince yeni önbellek oluşur', yeniVar, await onbellekler());
  let yalnizYeni = false, son = [];
  for (let tur = 0; tur < 2 && !yalnizYeni; tur++) {
    for (let i = 0; i < 20 && !yalnizYeni; i++) { son = await onbellekler(); yalnizYeni = son.length === 1 && son[0] === ON_EK + YENI; if (!yalnizYeni) await sleep(250); }
    if (!yalnizYeni) { await s.git('about:blank'); await sleep(1500); await s.git(sunucu.url + 'index.html#kelime'); }
  }
  K.ok(`yeni SW etkinleşince ${ON_EK} ile başlayan yalnız yeni sürümün önbelleği kalır, eskisi silinir`, yalnizYeni, { beklenen: [ON_EK + YENI], bulunan: son });
  await s.bekle(`q('#havuz-durum') && q('#havuz-durum').textContent.trim().length>0`, { ad: 'yeni sürümde #havuz-durum' });
  d = await s.calistir(`return durum()`);
  K.ok('sürüm değişiminden sonra da havuz ve kartlar duruyor (durum silinmedi)', d.kelime.length === 20 && havuzSay(d) === 40, { havuz: havuzSay(d), kart: d.kelime.length });
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (dosya) dosya.sil(); if (tarayici) await tarayici.kapat(); sunucu.kapat(); });
