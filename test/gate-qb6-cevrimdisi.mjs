// KAPI QB6: çevrimdışı ve ağ izleme. Service worker etkinken, ilk kullanımdan SONRA CDP ağı kapatılınca PDF okuma, OCR ve Soru modu çalışır; çalışma boyunca
// ağ günlüğünde (sayfa + Worker'lar) aynı kaynak dışına tek istek gitmez; çevrimdışıyken sunucuya (sw.js dışında) istek gitmez; vendor önbelleği sürüme bağlıdır
// (sürüm anahtarı değişince eski önbellek, içindeki vendor dosyalarıyla birlikte silinir; eski önbelleğin silinmesinin genel denetimi B3'tedir).
// Gerçek headless Chrome (CDP), 390×844. Çalıştır: node test/gate-qb6-cevrimdisi.mjs
//
// Çıktı biçimi gate-hb4 gibi ("ok  "/"FAIL", sonda "SONUÇ: PASS|FAIL"). Gerçek içerik yok: sentetik PDF'ler (test/soru-pdf-uret.mjs).
// İHLALDE: OCR/pdf.js ilk kullanımdan sonra da ağ ister (çevrimdışıyken içe aktarma çalışmaz ya da sunucuya istek gider); dış alan adına istek gider (CDN); sürüm değişince eski vendor önbelleği kalır.
//
// VARSAYIM: Ağ günlüğü, aynı hedefe ikinci bir CDP bağlantısıyla (chrome-yardimci agDinleyici) Network.requestWillBeSent olaylarından kurulur; Target.setAutoAttach ile Worker'lar da izlenir
//           (OCR Worker'ının WASM/eğitilmiş veri istekleri dahil). data:/blob: sayılmaz. "Aynı kaynak" = sunucu.url ile başlayan adresler; başka her şey ihlaldir.
// VARSAYIM: CDP offline emülasyonu Worker'lara geçmeyebilir; bu yüzden çevrimdışı denetim iki katman: sayfa/Worker istekleri ağ günlüğünde yok VE sunucu istek günlüğü (sw.js dışında) boş.
// VARSAYIM: "İlk kullanım" = çevrimiçi iken bir metin PDF'i ve 1 sayfalık taranmış PDF içe aktarılır, Soru modu açılır (vendor dosyaları sw.js çalışma-zamanı önbelleğine bu sırada girer).
//           Çevrimdışı turda AYNI içerik farklı adla kopyalanıp yeniden içe aktarılır (yeni imza: yeni sınav; OCR gerçekten yeniden çalışır).
// VARSAYIM: Vendor önbelleği = sw.js'in `var SURUM = '...'` önbelleği (ales-yds-takip-<SURUM>); vendor dosyaları orada "/vendor/" yolu içeren kayıtlardır. Sürüm değişimi HB4 deseniyle (swSurumYap + update) sınanır.
import fs from 'node:fs';
import path from 'node:path';
import fx from './havuz-fixture.js';
import { sunucuBaslat, tarayiciBaslat, kontrolYarat, tohumDurum, durumYukle, normMetin, soruHazirBekle, soruIceAktar, depoOku, agDinleyici, KOK, sleep } from './chrome-yardimci.mjs';
import { SAYFA_G, SAYFA_Y, sentetikDeneme, metinPdfUret, taramaPdfUret, dosyaKopyala, kelimeDogrulugu } from './soru-pdf-uret.mjs';

const K = kontrolYarat('QB6 çevrimdışı + ağ izleme: PDF okuma, OCR, Soru modu çevrimdışı; dış istek yok; vendor önbelleği sürüme bağlı');
const ON_EK = 'ales-yds-takip-';
const sunucu = await sunucuBaslat();
let tarayici = null, metin = null, tarama = null, ag = null;
const EKRAN = { genislik: 390, yukseklik: 844, mobil: true };
const ocrSayac = (s) => s.calistir(`return window.__soru.ice.ocrSayac`);
const onbellekler = (s) => s.calistir(`return (await caches.keys()).filter(k=>k.startsWith('${ON_EK}')).sort()`);
const vendorKayit = (s) => s.calistir(`const o={}; for(const k of (await caches.keys()).filter(k=>k.startsWith('${ON_EK}'))){ const c=await caches.open(k); o[k]=(await c.keys()).map(r=>new URL(r.url).pathname).filter(p=>p.indexOf('/vendor/')>=0); } return o;`);

await K.calistir(async () => {
  const sw = path.join(KOK, 'sw.js');
  const eslesme = fs.readFileSync(sw, 'utf8').match(/var\s+SURUM\s*=\s*(['"])([^'"]*)\1/);
  K.ok("sw.js'de `var SURUM = '...'` satırı var", !!eslesme);
  if (!eslesme) K.dur('SURUM okunamadı');
  const SURUM0 = eslesme[2];

  tarayici = await tarayiciBaslat();
  const u = await tarayici.sayfaAc({ genislik: SAYFA_G, yukseklik: SAYFA_Y, mobil: false });
  metin = await metinPdfUret(u, sentetikDeneme());
  tarama = await taramaPdfUret(u, sentetikDeneme({ turkce: false }), { sayfalar: 1 });
  const metinB = dosyaKopyala(metin.dosya, 'cevrimdisi-metin-b.pdf'), taramaB = dosyaKopyala(tarama.dosya, 'cevrimdisi-tarama-b.pdf');

  const s = await tarayici.sayfaAc(EKRAN);
  ag = await agDinleyici(tarayici, s);
  await durumYukle(s, sunucu.url, tohumDurum({}));
  await s.git(sunucu.url + 'index.html#soru?ac=ekle'); // Paket F: banka paneli Soru bankam bölümünde
  try { await s.bekle(`q('#sb-dosya') && q('#sb-basla')`, { ms: 8000, ad: 'Soru bankası bölümü' }); }
  catch (e) { K.dur('Soru çöz sekmesinde Soru bankası bölümü var', 'Soru bankası arayüzü henüz yok: ' + e.message); }
  await soruHazirBekle(s);

  // ---- service worker etkin, sayfa kontrolünde ----
  const hazir = await s.calistir(`if(!('serviceWorker' in navigator)) return 'destek-yok'; return await Promise.race([navigator.serviceWorker.ready.then(()=>'hazir'), new Promise(r=>setTimeout(()=>r('zaman-asimi'),10000))]);`);
  K.ok('service worker etkinleşir', hazir === 'hazir', hazir);
  if (hazir !== 'hazir') K.dur('SW etkin değil');
  let kontrolde = await s.calistir(`return !!navigator.serviceWorker.controller`);
  if (!kontrolde) { await s.yenile(); await soruHazirBekle(s); kontrolde = await s.calistir(`return !!navigator.serviceWorker.controller`); }
  K.ok('sayfa SW kontrolü altında', kontrolde === true);

  // ---- ilk kullanım (çevrimiçi): metin PDF, OCR, Soru modu ----
  let r1;
  try { r1 = await soruIceAktar(s, [metin.dosya], { ad: 'Çevrimiçi metin', tur: 'yds', beklenen: 80, ms: 120000 }, fx.dosyaSec); }
  catch (e) { K.dur('çevrimiçi ilk kullanım: PDF okuma', e.message); }
  K.ok('çevrimiçi: metin PDF "80/80 soru bulundu"', /^80\/80 soru bulundu/.test(r1), r1);
  let r2;
  try { r2 = await soruIceAktar(s, [tarama.dosya], { ad: 'Çevrimiçi tarama', tur: 'yds', beklenen: 80, ms: 420000 }, fx.dosyaSec); }
  catch (e) { K.dur('çevrimiçi ilk kullanım: OCR', e.message); }
  K.ok('çevrimiçi: OCR tamamlandı (ocrSayac ≥ 1)', (await ocrSayac(s)) >= 1, await ocrSayac(s));
  await s.calistir(`location.hash='#soru-modu'; return true`);
  try { await s.bekle(`q('#sm-soru') && q('#sm-soru').textContent.trim().length>0`, { ms: 8000, ad: 'Soru modu' }); K.ok('çevrimiçi: Soru modu soru gösterir', true); }
  catch (e) { K.ok('çevrimiçi: Soru modu soru gösterir', false, e.message); }
  const dis1 = ag.disindakiler(sunucu.url);
  K.ok('çevrimiçi kullanım boyunca ağ günlüğünde aynı kaynak dışına tek istek yok (sayfa + Worker)', dis1.length === 0, dis1);
  K.not(`çevrimiçi turda ağ günlüğü: ${ag.istekler.length} istek, ${ag.workerIstekleri().length} Worker isteği`);

  // ---- vendor önbelleği ----
  const ilk = await onbellekler(s);
  K.ok(`önbellek ${ON_EK}<SURUM> ve yalnız bir tane`, ilk.length === 1 && ilk[0] === ON_EK + SURUM0, ilk);
  const vk = await vendorKayit(s);
  const vendorDosya = vk[ON_EK + SURUM0] || [];
  K.ok('vendor dosyaları (pdf.js, tesseract) ilk kullanımda bu sürümün önbelleğine girdi', vendorDosya.some(p => /pdf/i.test(p)) && vendorDosya.some(p => /tesseract|core|worker/i.test(p)), vendorDosya.slice(0, 8));

  // ---- ÇEVRİMDIŞI: yeni sekme gibi aç, aynı içeriği yeniden içe aktar ----
  await s.cevrimdisi(true);
  sunucu.istekSifirla(); ag.sifirla();
  await s.git('about:blank');
  let acildi = true, hata = null;
  try { await s.git(sunucu.url + 'index.html#soru?ac=ekle'); } catch (e) { acildi = false; hata = e.message; }
  K.ok('çevrimdışı açılış: Soru çöz sekmesi yüklenir', acildi, hata);
  if (!acildi) K.dur('çevrimdışı açılamadı', hata);
  try { await s.bekle(`q('#sb-dosya') && q('#sb-basla')`, { ms: 8000, ad: 'çevrimdışı Soru bankası' }); await soruHazirBekle(s); }
  catch (e) { K.dur('çevrimdışı Soru bankası bölümü var', e.message); }
  K.ok('çevrimdışı: çevrimiçi içe aktarılan banka duruyor (#sb-ozet ≥ 80 soru)', /\d+ soru/.test(normMetin(await s.calistir(`return q('#sb-ozet').textContent`))) && (await depoOku(s, 'sorular')).length >= 80);
  let c1;
  try { c1 = await soruIceAktar(s, [metinB], { ad: 'Çevrimdışı metin', tur: 'yds', beklenen: 80, ms: 120000 }, fx.dosyaSec); }
  catch (e) { K.dur('çevrimdışı PDF okuma çalışır (pdf.js önbellekten)', e.message); }
  K.ok('çevrimdışı: metin PDF "80/80 soru bulundu" (pdf.js ağsız)', /^80\/80 soru bulundu/.test(c1), c1);
  let c2;
  try { c2 = await soruIceAktar(s, [taramaB], { ad: 'Çevrimdışı tarama', tur: 'yds', beklenen: 80, ms: 420000 }, fx.dosyaSec); }
  catch (e) { K.dur('çevrimdışı OCR çalışır (tesseract Worker + çekirdek + eğitilmiş veri önbellekten)', e.message); }
  K.ok('çevrimdışı: OCR gerçekten çalıştı (ocrSayac = 1)', (await ocrSayac(s)) === 1, await ocrSayac(s));
  const sn = (await depoOku(s, 'sinavlar')).find(x => x.ad === 'Çevrimdışı tarama');
  const pg = sn ? (await depoOku(s, 'sayfalar')).filter(x => x.sinav === sn.id) : [];
  K.ok('çevrimdışı OCR metni üretti (sayfa kaydı yöntem "ocr", kelime doğruluğu ≥ 0,5: ağsız çalıştığının işareti)', pg.length === 1 && pg[0].yontem === 'ocr' && kelimeDogrulugu(pg[0].metin, tarama.sayfaMetinleri[0]) >= 0.5, pg.map(x => [x.yontem, (x.metin || '').length]));
  await s.calistir(`location.hash='#soru-modu'; return true`);
  try { await s.bekle(`q('#sm-soru') && q('#sm-soru').textContent.trim().length>0`, { ms: 8000, ad: 'çevrimdışı Soru modu' }); K.ok('çevrimdışı: Soru modu soru gösterir', true); }
  catch (e) { K.ok('çevrimdışı: Soru modu soru gösterir', false, e.message); }
  await s.bekle(`q('#sm-sikler .sm-sik')`, { ms: 5000, ad: 'şıklar' });
  await s.dokun('#sm-sikler .sm-sik');
  await s.bekle(`/1 soru/.test(q('#sm-sayac').textContent)`, { ms: 5000, ad: '#sm-sayac' }).then(() => K.ok('çevrimdışı: Soru modunda cevap kaydedilir (#sm-sayac "bugün 1 soru")', true), (e) => K.ok('çevrimdışı: Soru modunda cevap kaydedilir (#sm-sayac "bugün 1 soru")', false, e.message));
  const sunucuIstek = sunucu.istekler.filter(r => r.yol !== '/sw.js').map(r => r.yol);
  K.ok('çevrimdışıyken sunucuya (sw.js dışında) istek gitmedi: pdf.js, OCR ve uygulama önbellekten', sunucuIstek.length === 0, sunucuIstek);
  const dis2 = ag.disindakiler(sunucu.url);
  K.ok('çevrimdışı çalışma boyunca ağ günlüğünde aynı kaynak dışına tek istek yok (sayfa + Worker)', dis2.length === 0, dis2);
  await s.cevrimdisi(false);

  // ---- sürüm anahtarı: vendor önbelleği sürüme bağlı ----
  const YENI = 'qb6-' + Date.now();
  sunucu.swSurumYap(YENI);
  await s.git(sunucu.url + 'index.html#soru');
  await s.calistir(`const r=await navigator.serviceWorker.getRegistration(); if(r) await r.update(); return true;`);
  let yeniVar = false;
  for (let i = 0; i < 40 && !yeniVar; i++) { yeniVar = (await onbellekler(s)).includes(ON_EK + YENI); if (!yeniVar) await sleep(250); }
  K.ok('yeni sürüm yüklenince yeni önbellek oluşur', yeniVar, await onbellekler(s));
  let yalnizYeni = false, son = [];
  for (let tur = 0; tur < 2 && !yalnizYeni; tur++) {
    for (let i = 0; i < 20 && !yalnizYeni; i++) { son = await onbellekler(s); yalnizYeni = son.length === 1 && son[0] === ON_EK + YENI; if (!yalnizYeni) await sleep(250); }
    if (!yalnizYeni) { await s.git('about:blank'); await sleep(1500); await s.git(sunucu.url + 'index.html#soru'); }
  }
  K.ok('yeni SW etkinleşince yalnız yeni sürümün önbelleği kalır, eskisi silinir', yalnizYeni, { beklenen: [ON_EK + YENI], bulunan: son });
  const vk2 = await vendorKayit(s);
  const eskiVendor = Object.keys(vk2).filter(k => k !== ON_EK + YENI && vk2[k].length > 0);
  K.ok('eski sürümün vendor kayıtları hiçbir önbellekte kalmadı (vendor önbelleği sürüme bağlı)', eskiVendor.length === 0, eskiVendor);
  K.ok('sürüm değişiminden sonra banka duruyor (IndexedDB silinmedi)', (await depoOku(s, 'sorular')).length >= 160);
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (ag) ag.kapat(); if (metin) metin.sil(); if (tarama) tarama.sil(); if (tarayici) await tarayici.kapat(); sunucu.kapat(); });
