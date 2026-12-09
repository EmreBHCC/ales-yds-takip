// KAPI QB1: metin katmanlı PDF içe aktarma. Sentetik 80 soruluk, iki sütunlu, 3 paragraf grubu olan PDF (Chrome printToPDF) seçilir, sayfa seçici kullanılır,
// sorular çıkar; süreklilik raporu, doğrulama ekranı, taslak etiketi, onay, sekmeyi kapat-aç. Gerçek headless Chrome (CDP), 390×844.
// Çalıştır: node test/gate-qb1-metin-pdf.mjs
//
// Çıktı biçimi gate-hb* gibi ("ok  "/"FAIL", sonda "SONUÇ: PASS|FAIL").
// İHLALDE: 80 sorudan biri sessizce düşer ya da rapor eksiği saklar; şık metni hedefler.json METIN_ESLESME_MIN altında kalır; paragraf grubu bağlanmaz;
//          sayfa seçicide dışarıda bırakılan sayfa yine çıkar; çıkan soru taslak etiketsiz gelir; sekme kapanınca sorular kaybolur; şifreli PDF okunamaz.
//
// VARSAYIM: Gerçek içerik yok: test/soru-pdf-uret.mjs sentetik üretir; üretim ayrı bir sekmede (uygulama sekmesi değil) yapılır.
// VARSAYIM: Doğrulama listesi varsayılan "yalnız şüphelileri göster"dir; 80 soruyu görmek için #sb-supheli kapatılır. Sentetik içerikte şüpheli yoksa liste boş olabilir.
// VARSAYIM: "Kaydet" = çıkarma sonuçları ve onaylar depoya anında yazılır (sözleşme); ayrı kaydet düğmesi yoktur. Kalıcılık depodan (window.__soru.depo) ve #sb-ozet'ten okunur.
// VARSAYIM: Sayfa seçicide ilk sayfa #sb-ilk=2 ile dışarıda bırakılır. Beklenen: bulunan = 80 − ilk sayfadaki soru sayısı; ilk sayfanın numaraları raporda "eksik" olur.
// VARSAYIM: Aynı dosya adı/boyut/sonDegisiklik = aynı imza (sözleşme); ikinci içe aktarma için dosya farklı adla kopyalanır ki yeni sınav sayılsın.
// VARSAYIM: Şifreli PDF vitrini yalnız sistemde qpdf/pikepdf varsa sınanır; yoksa "sınanmadı" yazılır (FAIL değildir).
import fx from './havuz-fixture.js';
import { sunucuBaslat, tarayiciBaslat, kontrolYarat, tohumDurum, durumYukle, normMetin, hedefOku, soruHazirBekle, soruIceAktar, depoOku, tikla, alanDoldur, detayAc, sleep } from './chrome-yardimci.mjs';
import { SAYFA_G, SAYFA_Y, sentetikDeneme, metinPdfUret, pdfHamOzet, dosyaKopyala, sifreliPdfUret, sikEslesmeOrani } from './soru-pdf-uret.mjs';

const K = kontrolYarat('QB1 metin katmanlı PDF: 80/80, 3 paragraf, rapor, doğrulama, taslak, kapat-aç, sayfa seçici');
const HEDEF = hedefOku();
const sunucu = await sunucuBaslat();
let tarayici = null, pdf = null, sifreli = null;
const EKRAN = { genislik: 390, yukseklik: 844, mobil: true };

await K.calistir(async () => {
  tarayici = await tarayiciBaslat();
  const u = await tarayici.sayfaAc({ genislik: SAYFA_G, yukseklik: SAYFA_Y, mobil: false });
  const deneme = sentetikDeneme();
  K.ok('sentetik deneme: 80 soru, 3 paragraf grubu (11-15, 36-40, 61-65)', deneme.dogru.length === 80 && deneme.paragraflar.length === 3);
  pdf = await metinPdfUret(u, deneme);
  const ham = pdfHamOzet(pdf.dosya);
  K.ok('sentetik PDF metin katmanlı (ham baytta /Font var, gömülü resim yok)', ham.font && !ham.resim, ham);
  K.ok('sentetik PDF çok sayfalı ve sayfa sayısı ham bayttaki /Type /Page ile aynı', pdf.sayfaSayisi >= 3 && ham.sayfa === pdf.sayfaSayisi, { sayfa: pdf.sayfaSayisi, ham: ham.sayfa });
  K.ok('ilk sayfada en az 5 soru var (sayfa seçici sınaması anlamlı)', pdf.sayfaSorulari[0].length >= 5, pdf.sayfaSorulari[0]);

  let s = await tarayici.sayfaAc(EKRAN);
  await durumYukle(s, sunucu.url, tohumDurum({}));
  await s.git(sunucu.url + 'index.html#soru?ac=ekle'); // Paket F: banka paneli Soru bankam bölümünde
  try { await s.bekle(`q('#sb-dosya') && q('#sb-basla')`, { ms: 8000, ad: '#sb-dosya, #sb-basla (Soru bankası bölümü)' }); }
  catch (e) { K.dur('Soru çöz sekmesinde Soru bankası bölümü var', 'Soru bankası arayüzü henüz yok: ' + e.message); }
  try { await soruHazirBekle(s); } catch (e) { K.dur('window.__soru kancası hazır', e.message); }
  K.ok('#sb-ozet bankanın boş olduğunu söyler (0 soru)', /^0 soru/.test(normMetin(await s.calistir(`return q('#sb-ozet').textContent`))), await s.calistir(`return q('#sb-ozet').textContent`));
  await detayAc(s, '#sb-dosya-sec'); // Paket E: İçe aktar bölümü <details> içinde (katlı); yalnız aç adımı
  const girdi = await s.calistir(`const i=q('#sb-dosya'); return {tur:i.type, accept:i.accept, coklu:i.multiple, gizli:i.hidden, sec:gorunur(q('#sb-dosya-sec'))};`);
  K.ok('#sb-dosya gizli dosya girdisi (pdf kabul eder), #sb-dosya-sec görünür düğme', girdi.tur === 'file' && /pdf/.test(girdi.accept) && girdi.sec, girdi);

  // ---- 1) PDF'i seç, sayfa seçici, çıkar ----
  let rapor;
  try { rapor = await soruIceAktar(s, [pdf.dosya], { ad: 'Sentetik deneme A', tur: 'yds', beklenen: 80, ms: 120000 }, fx.dosyaSec); }
  catch (e) { K.dur('PDF seçilince sayfa seçici açılır, "Soruları çıkar" rapor üretir', e.message); }
  const kucuk = await s.calistir(`return {n:qa('.sb-kucuk').length, secili:qa('.sb-kucuk .sb-sayfa-sec').filter(c=>c.checked).length}`);
  K.ok(`sayfa seçici: PDF'in ${pdf.sayfaSayisi} sayfası küçük resimle, hepsi varsayılan seçili`, kucuk.n === pdf.sayfaSayisi && kucuk.secili === pdf.sayfaSayisi, kucuk);
  K.ok('#sb-rapor "80/80 soru bulundu" der (eksik/çift/şık uyarısı yok)', /^80\/80 soru bulundu\.?$/.test(rapor), rapor);
  K.ok('#sb-rapor role=status', await s.calistir(`return q('#sb-rapor').getAttribute('role')==='status'`));
  await detayAc(s, '#sb-dogrulama'); // Paket E: doğrulama bölümü <details> içinde; yalnız aç adımı
  K.ok('doğrulama ekranı (#sb-dogrulama) kendiliğinden açıldı', await s.calistir(`return gorunur(q('#sb-dogrulama'))`));

  // ---- 2) depodaki sonuç ----
  const sinavlar = await depoOku(s, 'sinavlar');
  const sinav = sinavlar.find(x => x.ad === 'Sentetik deneme A');
  K.ok('sinavlar: "Sentetik deneme A" kaydı var (kaynak pdf, tür yds)', !!sinav && sinav.kaynak === 'pdf' && sinav.tur === 'yds', sinavlar.map(x => [x.ad, x.kaynak, x.tur]));
  if (!sinav) K.dur('sınav kaydı yok');
  const sorular = (await depoOku(s, 'sorular')).filter(x => x.sinav === sinav.id);
  K.ok('sorular: 80 soru kaydı (hiçbiri sessizce düşmedi)', sorular.length === 80, sorular.length);
  const nolar = new Set(sorular.map(x => x.no));
  K.ok('1..80 numaralarının hepsi var', deneme.dogru.every(d => nolar.has(d.no)), deneme.dogru.filter(d => !nolar.has(d.no)).map(d => d.no));
  const oran = sikEslesmeOrani(sorular, deneme.dogru);
  K.ok(`şık metni tam eşleşme oranı ≥ ${HEDEF.METIN_ESLESME_MIN} (80×5 şık)`, oran >= HEDEF.METIN_ESLESME_MIN, oran);
  const metinOk = deneme.dogru.filter(d => { const c = sorular.find(x => x.no === d.no); return c && normMetin(c.metin).includes(normMetin(d.metin).slice(0, 60)); }).length;
  K.ok('soru gövdeleri ("Sentetik soru N: ...") doğru sorulara ait (ilk 60 karakter)', metinOk >= 79, metinOk);
  const paragraflar = (await depoOku(s, 'paragraflar')).filter(x => x.sinav === sinav.id);
  K.ok('paragraflar: 3 kayıt, aralıklar 11-15, 36-40, 61-65', paragraflar.length === 3 && JSON.stringify(paragraflar.map(p => p.aralik).sort((a, b) => a[0] - b[0])) === '[[11,15],[36,40],[61,65]]', paragraflar.map(p => p.aralik));
  const bagli = deneme.dogru.filter(d => d.paragraf).every(d => { const c = sorular.find(x => x.no === d.no); const p = c && paragraflar.find(x => x.id === c.paragraf); return p && p.aralik[0] <= d.no && d.no <= p.aralik[1]; });
  const bagsiz = deneme.dogru.filter(d => !d.paragraf).every(d => { const c = sorular.find(x => x.no === d.no); return c && !c.paragraf; });
  K.ok('paragraf bağı: 11-15, 36-40, 61-65 sorularının hepsi kendi paragrafına bağlı, diğerleri bağsız', bagli && bagsiz);
  K.ok('paragraf metni sentetik pasajı içerir (ilk 40 karakter)', deneme.paragraflar.every(p => paragraflar.some(x => x.aralik[0] === p.aralik[0] && normMetin(x.metin).includes(normMetin(p.metin).slice(0, 40)))));
  K.ok('hepsi taslak, cevap null, şık 5 (A..E)', sorular.every(x => x.durum === 'taslak' && x.cevap === null && ['A', 'B', 'C', 'D', 'E'].every(h => typeof x.sik[h] === 'string' && x.sik[h])), sorular.filter(x => x.durum !== 'taslak').length);
  const sayfalar = (await depoOku(s, 'sayfalar')).filter(x => x.sinav === sinav.id);
  K.ok(`sayfalar: ${pdf.sayfaSayisi} kayıt, yöntem "metin" (OCR'a düşmedi), görüntü ≤ ${HEDEF.SAYFA_RESIM_UST_BAYT} bayt`,
    sayfalar.length === pdf.sayfaSayisi && sayfalar.every(x => x.yontem === 'metin' && x.resim && x.resim.bayt > 0 && x.resim.bayt <= HEDEF.SAYFA_RESIM_UST_BAYT), sayfalar.map(x => [x.no, x.yontem, x.resim && x.resim.bayt]));

  // ---- 3) doğrulama ekranı, taslak etiketi ----
  const acik = await s.calistir(`const c=q('#sb-supheli'); return !!c && c.checked`);
  K.ok('#sb-supheli ("Yalnız şüphelileri göster") var ve varsayılan açık', acik === true);
  if (acik) await tikla(s, '#sb-supheli');
  try { await s.bekle(`qa('.sd-soru').length===80`, { ms: 8000, ad: '80 .sd-soru' }); } catch (e) { K.ok('şüpheli süzgeci kapatılınca 80 .sd-soru görünür', false, await s.calistir(`return qa('.sd-soru').length`)); }
  const dz = await s.calistir(`const e=qa('.sd-soru'); const b=e[0]; return {n:e.length, etiket:e.every(x=>/taslak/i.test((q('.sd-etiket',x)||{}).textContent||'')), sayfaImg:!!q('img.sd-sayfa',b), metin:!!q('textarea.sd-metin',b), sik:qa('input.sd-sik',b).length, cevap:!!q('select.sd-cevap',b), konu:!!q('select.sd-konu',b), onayla:!!q('.sd-onayla',b), eksik:!!q('#sb-eksik'), aralik:!!q('#sb-aralik')&&!!q('#sb-aralik-konu')&&!!q('#sb-aralik-uygula'), anahtar:!!q('#sb-anahtar')&&!!q('#sb-anahtar-uygula')&&!!q('#sb-anahtar-sonuc')};`);
  K.ok('her .sd-soru: "taslak" etiketi', dz.etiket, dz);
  K.ok('her .sd-soru: img.sd-sayfa, textarea.sd-metin, 5 input.sd-sik, select.sd-cevap, select.sd-konu, .sd-onayla', dz.sayfaImg && dz.metin && dz.sik === 5 && dz.cevap && dz.konu && dz.onayla, dz);
  K.ok('doğrulama araçları: #sb-eksik, #sb-aralik(+konu,+uygula), #sb-anahtar(+uygula,+sonuç)', dz.eksik && dz.aralik && dz.anahtar, dz);
  K.ok('#sb-ozet "80 soru · 80 taslak" (sıfır parça atılır: onaylı yok; taslak sayısı görünür)', normMetin(await s.calistir(`return q('#sb-ozet').textContent`)) === '80 soru · 80 taslak', await s.calistir(`return q('#sb-ozet').textContent`));

  // ---- 4) tek soru onayla, tümünü onayla, kaydet ----
  const ilkId = await s.calistir(`return q('.sd-soru').dataset.id`);
  await tikla(s, '.sd-soru .sd-onayla');
  try { await s.bekle(`/onay/i.test(q('.sd-soru[data-id=${JSON.stringify(ilkId)}] .sd-etiket').textContent) && !/taslak/i.test(q('.sd-soru[data-id=${JSON.stringify(ilkId)}] .sd-etiket').textContent)`, { ms: 5000, ad: 'onaylanan sorunun etiketi' }); K.ok('.sd-onayla: soru "onaylı" etiketine geçer', true); }
  catch (e) { K.ok('.sd-onayla: soru "onaylı" etiketine geçer', false, e.message); }
  // Paket F 2. tur: karma durumda özet "N soru · M onaylı · K taslak" biçimini korur (sıfır parça yoktur) ve sayılar doğrudur.
  K.ok('#sb-ozet bir soru onaylanınca "80 soru · 1 onaylı · 79 taslak"', normMetin(await s.calistir(`return q('#sb-ozet').textContent`)) === '80 soru · 1 onaylı · 79 taslak', await s.calistir(`return q('#sb-ozet').textContent`));
  K.ok('onay depoya anında yazıldı (durum "onayli")', (await depoOku(s, 'sorular')).find(x => x.id === ilkId)?.durum === 'onayli');
  await tikla(s, '#sb-tumunu-onayla');
  try { await s.bekle(`q('#sb-ozet').textContent.replace(/\\s+/g,' ').trim()==='80 soru · hepsi onaylı'`, { ms: 8000, ad: '#sb-ozet hepsi onaylı' }); K.ok('#sb-tumunu-onayla: #sb-ozet "80 soru · hepsi onaylı"', true); }
  catch (e) { K.ok('#sb-tumunu-onayla: #sb-ozet "80 soru · hepsi onaylı"', false, await s.calistir(`return q('#sb-ozet').textContent`)); }
  await tikla(s, '#sb-dogrulama-kapat');
  K.ok('#sb-dogrulama-kapat doğrulama ekranını kapatır', !(await s.calistir(`return gorunur(q('#sb-dogrulama'))`)));
  K.ok('banka listesi: .sb-sinav[data-id] içinde sınav adı ve .sb-dogrula, .sb-anahtar-ac, .sb-sil', await s.calistir(`const e=q('.sb-sinav'); return !!e && !!e.dataset.id && /Sentetik deneme A/.test(e.textContent) && !!q('.sb-dogrula',e) && !!q('.sb-anahtar-ac',e) && !!q('.sb-sil',e)`));

  // ---- 5) sekmeyi kapat-aç: sorular duruyor ----
  s = await tarayici.yenidenAc(s, EKRAN);
  await s.git(sunucu.url + 'index.html#soru?ac=ekle');
  try { await soruHazirBekle(s); await s.bekle(`/80 soru/.test(q('#sb-ozet').textContent)`, { ms: 8000, ad: '#sb-ozet yeniden açılışta' }); }
  catch (e) { K.dur('yeniden açılışta banka okunur', e.message); }
  K.ok('sekme kapatılıp açılınca #sb-ozet "80 soru · hepsi onaylı"', normMetin(await s.calistir(`return q('#sb-ozet').textContent`)) === '80 soru · hepsi onaylı', await s.calistir(`return q('#sb-ozet').textContent`));
  K.ok('yeniden açılışta depoda 80 soru, 3 paragraf, sınav kaydı aynen', (await depoOku(s, 'sorular')).length === 80 && (await depoOku(s, 'paragraflar')).length === 3 && (await depoOku(s, 'sinavlar')).length === 1);
  K.ok('yeniden açılışta .sb-sinav listesinde sınav görünür', await s.calistir(`return qa('.sb-sinav').length===1 && /Sentetik deneme A/.test(q('.sb-sinav').textContent)`));

  // ---- 6) sayfa seçici: ilk sayfa dışarıda ----
  const kopya = dosyaKopyala(pdf.dosya, 'sentetik-deneme-b.pdf');
  const ilkSayfa = pdf.sayfaSorulari[0], beklenenBulunan = 80 - ilkSayfa.length;
  let rapor2;
  try { rapor2 = await soruIceAktar(s, [kopya], { ad: 'Sentetik deneme B', tur: 'yds', beklenen: 80, ilk: 2, ms: 120000 }, fx.dosyaSec); }
  catch (e) { K.dur('ilk sayfa dışarıda bırakılıp içe aktarma tamamlanır', e.message); }
  K.ok(`sayfa seçici (#sb-ilk=2): rapor "${beklenenBulunan}/80 soru bulundu"`, new RegExp('^' + beklenenBulunan + '/80 soru bulundu').test(rapor2), rapor2);
  K.ok('rapor ilk sayfanın numaralarını "eksik" olarak sayar (sessizce düşmez)', rapor2.includes('eksik: ' + ilkSayfa.slice(0, 2).join(', ')), rapor2);
  const sinavB = (await depoOku(s, 'sinavlar')).find(x => x.ad === 'Sentetik deneme B');
  const sorularB = (await depoOku(s, 'sorular')).filter(x => sinavB && x.sinav === sinavB.id);
  K.ok(`B sınavında ${beklenenBulunan} soru, ilk sayfanın soruları yok`, sorularB.length === beklenenBulunan && ilkSayfa.every(n => !sorularB.some(x => x.no === n)), sorularB.length);
  K.ok('B sınavında yalnız seçili sayfalar işlendi (sayfalar kaydı = sayfa sayısı − 1)', (await depoOku(s, 'sayfalar')).filter(x => sinavB && x.sinav === sinavB.id).length === pdf.sayfaSayisi - 1);

  // ---- 7) şifreli PDF vitrini ----
  sifreli = sifreliPdfUret(pdf.dosya);
  if (!sifreli) K.not('şifreli PDF vitrini SINANMADI: sistemde qpdf/pikepdf yok (kurulmaz); gerçek şifreli dosya U3 kapısına kalır');
  else {
    const raporS = await soruIceAktar(s, [sifreli.dosya], { ad: 'Sentetik deneme S', tur: 'yds', beklenen: 80, ms: 120000 }, fx.dosyaSec).catch(e => 'HATA: ' + e.message);
    K.ok(`şifreli (AES, ${sifreli.arac}) PDF okunur: "80/80 soru bulundu"`, /^80\/80 soru bulundu/.test(raporS), raporS);
  }
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (pdf) pdf.sil(); if (sifreli) sifreli.sil(); if (tarayici) await tarayici.kapat(); sunucu.kapat(); });
