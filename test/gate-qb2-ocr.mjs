// KAPI QB2: OCR. Sentetik, metin katmansız (görüntü tabanlı) PDF: kelime doğruluğu, ana iş parçacığı uzun görev, ilerleme göstergesi, iptal, devam (bitmiş sayfa yeniden OCR'lanmaz).
// Gerçek headless Chrome (CDP), 390×844. OCR yavaştır: yalnız 3 sayfa kullanılır; koşucuda zamanAsimiMs uzatılır.
// Çalıştır: node test/gate-qb2-ocr.mjs
//
// Çıktı biçimi gate-hb* gibi ("ok  "/"FAIL", sonda "SONUÇ: PASS|FAIL").
// İHLALDE: OCR ana iş parçacığında koşar (longtask > UZUN_GOREV_MS, arayüz donar); doğruluk OCR_DOGRULUK_MIN altında; #sb-ilerleme sayfa sayısını söylemez; #sb-iptal etkisiz;
//          aynı dosya yeniden seçilince biten sayfalar yeniden OCR'lanır (ocrSayac artar).
//
// VARSAYIM: Girdi İNGİLİZCE, Türkçe karaktersiz sentetik içerik (sentetikDeneme({turkce:false})), 200 dpi temiz render: gerçek tarama (eğik, gürültülü, bulanık) daha düşük çıkar;
//           bu kapı yalnız sentetik hattı sınar, gerçek doğruluğu Emre'nin U3 kapısı ölçer.
// VARSAYIM: Doğruluk, uygulamanın saklanan sayfa metinleri (depo `sayfalar[].metin`) ile sayfanın gerçek DOM metni arasında kelimeDogrulugu (jeton çoklu-küme kesişimi) ile ölçülür;
//           ayrıştırıcı sonucundan bağımsızdır (OCR'ı ölçer, ayrıştırmayı değil).
// VARSAYIM: Uzun görev = PerformanceObserver 'longtask' (Chrome eşiği 50 ms), sayfa yüklenmeden önce kurulur; yalnız #sb-basla'ya basıldıktan sonraki görevler sayılır, en uzunu ≤ UZUN_GOREV_MS aranır.
// VARSAYIM: "#sb-ilerleme sayfa sayısını söyler" = OCR sürerken metni /Sayfa\s*\d+\s*\/\s*3/ eşleşir ve bir an "OCR" içerir (örn. "Sayfa 2/3 · OCR").
// VARSAYIM: İptal: ilk sayfa depoya yazıldıktan sonra #sb-iptal'e basılır; yazımlar durmalı (en çok 1 uçuştaki sayfa daha biter). Sonra sayfa yenilenir (ocrSayac sıfırlanır),
//           aynı dosya yeniden seçilir (aynı imza), başlatılır: ocrSayac = 3 − (iptalde biten sayfa sayısı).
import fx from './havuz-fixture.js';
import { sunucuBaslat, tarayiciBaslat, kontrolYarat, tohumDurum, durumYukle, normMetin, hedefOku, soruHazirBekle, depoOku, tikla, alanDoldur, uzunGorevKur, sleep } from './chrome-yardimci.mjs';
import { SAYFA_G, SAYFA_Y, sentetikDeneme, taramaPdfUret, pdfHamOzet, kelimeDogrulugu } from './soru-pdf-uret.mjs';

const K = kontrolYarat('QB2 OCR: doğruluk, uzun görev, ilerleme, iptal, devam');
const HEDEF = hedefOku();
const sunucu = await sunucuBaslat();
let tarayici = null, tarama = null;
const EKRAN = { genislik: 390, yukseklik: 844, mobil: true };
const SAYFA = 3;
const ocrSayac = (s) => s.calistir(`return window.__soru && window.__soru.ice ? window.__soru.ice.ocrSayac : null`);
const kayitliSayfa = async (s, ad) => { const sn = (await depoOku(s, 'sinavlar')).find(x => x.ad === ad); return sn ? (await depoOku(s, 'sayfalar')).filter(x => x.sinav === sn.id) : []; };

async function ac(yol) {
  const s = await tarayici.sayfaAc(EKRAN);
  await uzunGorevKur(s);
  await durumYukle(s, sunucu.url, tohumDurum({}));
  await s.git(sunucu.url + 'index.html#soru?ac=ekle'); // Paket F: banka paneli Soru bankam bölümünde
  try { await s.bekle(`q('#sb-dosya') && q('#sb-basla')`, { ms: 8000, ad: 'Soru bankası bölümü' }); }
  catch (e) { K.dur('Soru çöz sekmesinde Soru bankası bölümü var', 'Soru bankası arayüzü henüz yok: ' + e.message); }
  await soruHazirBekle(s);
  return s;
}
async function dosyaVeBaslat(s, yol, ad) {
  await fx.dosyaSec(s, '#sb-dosya', [yol]);
  await s.bekle(`qa('.sb-kucuk').length===${SAYFA}`, { ms: 60000, ad: SAYFA + ' küçük resim' });
  await alanDoldur(s, '#sb-ad', ad); await alanDoldur(s, '#sb-tur', 'yds'); await alanDoldur(s, '#sb-beklenen', 80);
  await s.calistir(`window.__t0=performance.now(); return true;`);
  await tikla(s, '#sb-basla');
}

await K.calistir(async () => {
  tarayici = await tarayiciBaslat();
  const u = await tarayici.sayfaAc({ genislik: SAYFA_G, yukseklik: SAYFA_Y, mobil: false });
  const deneme = sentetikDeneme({ turkce: false });
  tarama = await taramaPdfUret(u, deneme, { sayfalar: SAYFA });
  const ham = pdfHamOzet(tarama.dosya);
  K.ok('sentetik PDF görüntü tabanlı (ham baytta /Subtype /Image var, /Font yok)', ham.resim && !ham.font, ham);
  K.ok(`taranmış PDF ${SAYFA} sayfa, ~${tarama.dpi} dpi`, ham.sayfa === SAYFA && tarama.sayfaSayisi === SAYFA, ham);
  const dogruMetin = tarama.sayfaMetinleri.join('\n');

  // ---- 1) tam OCR: doğruluk, uzun görev, ilerleme ----
  let s = await ac();
  K.ok('window.__soru.ice.ocrSayac sayaç olarak var (0)', (await ocrSayac(s)) === 0, await ocrSayac(s));
  await dosyaVeBaslat(s, tarama.dosya, 'Sentetik tarama A');
  const goruldu = { sayfa: false, ocr: false, metinler: new Set() };
  const bitis = Date.now() + 540000; let rapor = '';
  while (Date.now() < bitis) {
    const r = await s.calistir(`const i=q('#sb-ilerleme'); const o=q('#sb-rapor'); return {ilerleme:i?i.textContent.replace(/\\s+/g,' ').trim():'', rapor:o?o.textContent.replace(/\\s+/g,' ').trim():''};`);
    if (r.ilerleme) { goruldu.metinler.add(r.ilerleme); if (/Sayfa\s*\d+\s*\/\s*3/.test(r.ilerleme)) goruldu.sayfa = true; if (/OCR/i.test(r.ilerleme)) goruldu.ocr = true; }
    if (r.rapor) { rapor = r.rapor; break; }
    await sleep(250);
  }
  if (!rapor) K.dur('OCR tamamlanır ve #sb-rapor dolar (9 dk içinde)', [...goruldu.metinler].slice(0, 6));
  K.ok('#sb-ilerleme sayfa sayısını söyler ("Sayfa n/3")', goruldu.sayfa, [...goruldu.metinler].slice(0, 8));
  K.ok('#sb-ilerleme yöntemi söyler ("· OCR")', goruldu.ocr, [...goruldu.metinler].slice(0, 8));
  K.ok('#sb-ilerleme role=progressbar', await s.calistir(`const i=q('#sb-ilerleme'); return !!i && i.getAttribute('role')==='progressbar'`));
  const sayfalar = await kayitliSayfa(s, 'Sentetik tarama A');
  K.ok(`sayfalar: ${SAYFA} kayıt, hepsi yöntem "ocr" ve güven 0..1`, sayfalar.length === SAYFA && sayfalar.every(x => x.yontem === 'ocr' && x.guven >= 0 && x.guven <= 1), sayfalar.map(x => [x.no, x.yontem, x.guven]));
  const dogruluk = kelimeDogrulugu(sayfalar.sort((a, b) => a.no - b.no).map(x => x.metin).join('\n'), dogruMetin);
  K.ok(`OCR kelime doğruluğu ≥ ${HEDEF.OCR_DOGRULUK_MIN} (sentetik, ${tarama.dpi} dpi, İngilizce; gerçek tarama daha düşük çıkar)`, dogruluk >= HEDEF.OCR_DOGRULUK_MIN, Math.round(dogruluk * 10000) / 10000);
  K.not('OCR doğruluğu = ' + (Math.round(dogruluk * 10000) / 100) + '% (sentetik temiz görüntü; gerçek doğruluk U3 kapısı, Emre\'nin)');
  const sayac1 = await ocrSayac(s);
  K.ok(`ocrSayac = ${SAYFA} (her sayfa bir kez OCR'landı)`, sayac1 === SAYFA, sayac1);
  const sureler = await s.calistir(`return window.__soru.ice.ocrSureleri || null`);
  K.ok('window.__soru.ice.ocrSureleri sayfa → ms kaydı tutar', !!sureler && Object.keys(sureler).length === SAYFA, sureler);
  const olcum = await s.calistir(`return {yok:!!window.__uzunGorevOlcumYok, t0:window.__t0, gorevler:window.__uzunGorevler.filter(g=>g.baslangic>=window.__t0).map(g=>Math.round(g.sure))};`);
  K.ok('uzun görev ölçümü çalışıyor (PerformanceObserver longtask destekli)', !olcum.yok);
  const enUzun = olcum.gorevler.length ? Math.max(...olcum.gorevler) : 0;
  K.not(`OCR boyunca ${olcum.gorevler.length} uzun görev (>50 ms), en uzunu ${enUzun} ms`);
  K.ok(`OCR sırasında ana iş parçacığında ${HEDEF.UZUN_GOREV_MS} ms üstünde görev yok (OCR Worker'da)`, enUzun <= HEDEF.UZUN_GOREV_MS, olcum.gorevler);
  await s.kapat();

  // ---- 2) iptal ve devam ----
  s = await ac();
  await dosyaVeBaslat(s, tarama.dosya, 'Sentetik tarama B');
  let biten = 0;
  try {
    const son = Date.now() + 300000;
    while (Date.now() < son && biten < 1) { biten = (await kayitliSayfa(s, 'Sentetik tarama B')).length; if (biten < 1) await sleep(150); }
  } catch (e) { K.dur('OCR ilk sayfayı depoya yazar', e.message); }
  const iptalGor = await s.calistir(`const e=q('#sb-iptal'); return {var:!!e, gorunur:gorunur(e), pasif:!!e&&e.disabled};`);
  K.ok('OCR sürerken #sb-iptal görünür ve etkin', iptalGor.var && iptalGor.gorunur && !iptalGor.pasif, iptalGor);
  await tikla(s, '#sb-iptal');
  await sleep(2500);
  const iptalde = (await kayitliSayfa(s, 'Sentetik tarama B')).length;
  const sayacIptal = await ocrSayac(s);
  await sleep(9000);
  const sonra = (await kayitliSayfa(s, 'Sentetik tarama B')).length;
  K.ok('iptal: OCR durur (iptalden 9 sn sonra yeni sayfa kaydı yok)', sonra === iptalde, { iptalde, sonra });
  K.ok(`iptal: tüm sayfalar bitmeden durdu (${iptalde}/${SAYFA}); bitenler kayıtlı`, iptalde >= 1 && iptalde < SAYFA, iptalde);
  K.ok('iptal: arayüz iptalden sonra yanıt verir (#sb-ilerleme ya da #sb-rapor iptali söyler / sayfa donmadı)', await s.calistir(`return new Promise(r=>{const t=performance.now(); setTimeout(()=>r(performance.now()-t<2000),50);})`));
  K.not(`iptalde biten sayfa: ${iptalde}, ocrSayac: ${sayacIptal}`);

  // sayfa yenilenir, aynı dosya yeniden seçilir: biten sayfalar yeniden OCR'lanmaz
  await s.yenile();
  await soruHazirBekle(s);
  K.ok('yeniden yüklemeden sonra ocrSayac 0\'dan başlar', (await ocrSayac(s)) === 0, await ocrSayac(s));
  K.ok(`yeniden yükleme: ${iptalde} biten sayfa depoda duruyor`, (await kayitliSayfa(s, 'Sentetik tarama B')).length === iptalde);
  await dosyaVeBaslat(s, tarama.dosya, 'Sentetik tarama B');
  try { await s.bekle(`q('#sb-rapor') && q('#sb-rapor').textContent.trim().length>0`, { ms: 540000, ad: 'devam eden OCR tamamlanır' }); }
  catch (e) { K.dur('aynı dosya yeniden seçilince OCR kaldığı yerden tamamlanır', e.message); }
  const bitenSon = await kayitliSayfa(s, 'Sentetik tarama B');
  const sayacDevam = await ocrSayac(s);
  K.ok(`devam: ocrSayac = ${SAYFA - iptalde} (yalnız eksik sayfalar OCR'landı, biten ${iptalde} sayfa tekrarlanmadı)`, sayacDevam === SAYFA - iptalde, { sayacDevam, beklenen: SAYFA - iptalde });
  K.ok('devam: aynı imza aynı sınavı sürdürdü (tek "Sentetik tarama B" sınavı, 3 sayfa kaydı)', bitenSon.length === SAYFA && (await depoOku(s, 'sinavlar')).filter(x => x.ad === 'Sentetik tarama B').length === 1, bitenSon.length);
  const dogruluk2 = kelimeDogrulugu(bitenSon.sort((a, b) => a.no - b.no).map(x => x.metin).join('\n'), dogruMetin);
  K.ok('devamdan sonra da doğruluk ≥ hedef (yarım kalan sayfa bozuk kaydedilmedi)', dogruluk2 >= HEDEF.OCR_DOGRULUK_MIN, dogruluk2);
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (tarama) tarama.sil(); if (tarayici) await tarayici.kapat(); sunucu.kapat(); });
