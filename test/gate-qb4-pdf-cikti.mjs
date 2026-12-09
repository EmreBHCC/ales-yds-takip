// KAPI QB4: test PDF'sinin çıktısı. #soru-pdf önizlemesi → Page.printToPDF → vendor pdf.js ile geri okuma (Chrome içinde):
// A4 sayfa boyutu, N soru ve numaralar sırayla, hiçbir soru/şık sayfa arasında bölünmemiş, paragraf bağlı sorularla aynı bölümde, son sayfada "Optik cevap formu" ve 1..N,
// test kimliği T-NNNN başlıkta, cevap anahtarı yalnız seçildiyse ve ayrı (son) sayfada, sayfa görüntüsü yok (PDF'te resim operatörü yok). Gerçek headless Chrome (CDP).
// Çalıştır: node test/gate-qb4-pdf-cikti.mjs
//
// Çıktı biçimi gate-hb* gibi ("ok  "/"FAIL", sonda "SONUÇ: PASS|FAIL"). Gerçek içerik yok: banka sentetik 80 sorudan window.__soru.depo ile tohumlanır.
// İHLALDE: soru ya da şıkları sayfa/sütun arasında bölünür; paragraf bağlı sorularından kopar; optik form son sayfada değil; anahtar test sayfasında ya da seçilmeden görünür;
//          PDF'e sayfa görüntüsü girer; sayfa A4 değil; test kimliği başlıkta yok.
//
// VARSAYIM: Banka tohumlaması sözleşmedeki depo biçimiyle (soru-pdf-uret bankaKayitlari) window.__soru.depo.koy üzerinden; sonra sayfa yenilenir. Bu kapı içe aktarma hattını sınamaz (QB1/QB2).
// VARSAYIM: PDF'teki soru numaraları testteki sıradır (1..N), özgün numaralar değil; i. blok, testler kaydındaki i. sorunun "Sentetik soru K:" gövdesini içerir.
// VARSAYIM: Bölünme denetimi sütun sırasından yapılır (pdf.js öğeleri: x < sayfa ortası = 1. sütun): her soru bloğu (numara satırı → A..E şıkları) tam 5 şık içerir ve hiçbir sütun numarasız şık satırıyla (yetim) başlamaz.
//           Sütun içinde de bölünmemesi beklenir (break-inside: avoid iki sütunu da kapsar).
// VARSAYIM: Paragraf bağı iki katmanda: (1) önizleme DOM'u: her .pdf-paragraf bir section.pdf-grup içinde, grupta o paragrafa bağlı tüm .pdf-soru'lar var, bağsız soru grupta yok; (2) PDF'te paragraf metni
//           ilk bağlı sorunun sayfasındadır ve bağlı soruların sayfa farkı ≤ 1 (grup sayfa kırılımına denk gelebilir).
// VARSAYIM: Testte paragraf grubu çıksın diye (ekran 8 tohum dener) önizlemede en az bir section.pdf-grup olan tohum seçilir; hiçbiri çıkmazsa kapı FAIL.
// VARSAYIM: "Optik cevap formu" ve 1..N sayıları optik sayfada (break-before: page ile kendi sayfası) öğe/satır başı sayı olarak aranır; A..E harfleri de aranır.
import { sunucuBaslat, tarayiciBaslat, kontrolYarat, tohumDurum, durumYukle, normMetin, soruHazirBekle, bankaTohumla, depoOku, tikla, alanDoldur, sleep } from './chrome-yardimci.mjs';
import { sentetikDeneme, bankaKayitlari, pdfGeriOku, sayfaSatirlari, soruBloklari } from './soru-pdf-uret.mjs';

const K = kontrolYarat('QB4 test PDF çıktısı: A4, sıra, bölünme yok, paragraf bağı, optik form, T-NNNN, anahtar ayrı sayfa, resim yok');
const sunucu = await sunucuBaslat();
let tarayici = null;
const N = 30;
const sutsuz = (m) => normMetin(m).replace(/\s+/g, '');

async function onizlemeHazirla(s, tohum, anahtar) {
  await s.calistir(`location.hash='#soru?ac=test'; return true`); // Paket F: test PDF'si Süreli test bölümünde
  await s.bekle(`q('#sb-pdf-hazirla')`, { ms: 6000, ad: '#sb-pdf-hazirla' });
  await alanDoldur(s, '#sbf-sayi', N); await alanDoldur(s, '#sbf-tohum', tohum);
  await alanDoldur(s, '#sbf-anahtar-dahil', anahtar);
  await tikla(s, '#sb-pdf-hazirla');
  await s.bekle(`location.hash==='#soru-pdf' && q('#pdf-sayfa') && q('#pdf-sayfa').querySelectorAll('.pdf-soru').length>0`, { ms: 8000, ad: '#soru-pdf önizleme' });
}
const onizlemeBilgi = (s) => s.calistir(`const b=q('.pdf-baslik'); const gr=qa('#pdf-sayfa section.pdf-grup').map(g=>({par:g.querySelectorAll('.pdf-paragraf').length, nolar:[...g.querySelectorAll('.pdf-soru')].map(e=>+e.dataset.no)}));
  return {baslik:b?b.textContent.replace(/\\s+/g,' ').trim():'', nolar:qa('#pdf-sayfa .pdf-soru').map(e=>+e.dataset.no), gruplar:gr, grupDisiSoru:qa('#pdf-sayfa .pdf-soru').filter(e=>!e.closest('section.pdf-grup')).map(e=>+e.dataset.no),
    optik:qa('#pdf-sayfa .pdf-optik').length, anahtar:qa('#pdf-sayfa .pdf-anahtar').length, sikSayisi:qa('#pdf-sayfa .pdf-soru').map(e=>e.querySelectorAll('.pdf-sik').length), kimlik:(document.querySelector('#pdf-sayfa')||{}).textContent.match(/T-\\d{4}/)?.[0]||null};`);

async function pdfAl(s) {
  const r = await s.gonder('Page.printToPDF', { preferCSSPageSize: true, printBackground: true });
  if (r.error || !r.result || !r.result.data) throw new Error('Page.printToPDF: ' + (r.error ? r.error.message : 'veri yok'));
  return Buffer.from(r.result.data, 'base64');
}

await K.calistir(async () => {
  tarayici = await tarayiciBaslat();
  const s = await tarayici.sayfaAc({ genislik: 1000, yukseklik: 900, mobil: false });
  const okuma = await tarayici.sayfaAc({ genislik: 800, yukseklik: 600, mobil: false });
  await s.gonder('Page.bringToFront'); // ikinci sekme açılınca ilk sekme gizli kalır (rAF/zamanlayıcılar durur)
  await durumYukle(s, sunucu.url, tohumDurum({}));
  // Paket F: #sb-dosya Soru bankam bölümünde (?ac=ekle), #sb-pdf-hazirla Süreli test bölümünde (?ac=test): iki ayrı ekran, ikisi de beklenir
  await s.git(sunucu.url + 'index.html#soru?ac=ekle');
  try { await s.bekle(`q('#sb-dosya')`, { ms: 8000, ad: 'Soru bankası bölümü (#sb-dosya)' }); }
  catch (e) { K.dur('Soru çöz sekmesinde Soru bankası bölümü var', 'Soru bankası arayüzü henüz yok: ' + e.message); }
  await s.calistir(`location.hash='#soru?ac=test'; return true`);
  try { await s.bekle(`q('#sb-pdf-hazirla')`, { ms: 8000, ad: 'Süreli test bölümü (#sb-pdf-hazirla)' }); }
  catch (e) { K.dur('Soru çöz sekmesinde test PDF\'si hazırlama düğmesi var', e.message); }
  await soruHazirBekle(s);
  const deneme = sentetikDeneme();
  await bankaTohumla(s, bankaKayitlari(deneme, { sinavNo: 1, ad: 'Sentetik PDF denemesi', onayli: true }));
  await s.yenile(); await soruHazirBekle(s);
  K.ok('tohumlanan banka: 80 soru, 3 paragraf', (await depoOku(s, 'sorular')).length === 80 && (await depoOku(s, 'paragraflar')).length === 3);
  const sorularDepo = await depoOku(s, 'sorular');

  async function tur(anahtar) {
    const ek = anahtar ? 'anahtarlı' : 'anahtarsız';
    let bilgi = null, tohum = 0;
    for (let t = 1; t <= 8 && !bilgi; t++) {
      try { await onizlemeHazirla(s, t, anahtar); } catch (e) { K.dur(`[${ek}] "PDF test hazırla" önizlemeyi açar`, e.message); }
      const b = await onizlemeBilgi(s);
      if (b.gruplar.length >= 1) { bilgi = b; tohum = t; }
    }
    K.ok(`[${ek}] önizlemede paragraf grubu çıkan bir tohum bulundu (1..8 denendi)`, !!bilgi);
    if (!bilgi) K.dur(`[${ek}] paragraf grubu içeren önizleme yok`);
    const testId = (bilgi.baslik.match(/T-(?:[a-z0-9]{1,8}-)?\d{4}/) || [])[0];
    K.ok(`[${ek}] önizleme başlığı: test kimliği T-NNNN ve "${N} soru"`, !!testId && new RegExp(N + ' soru').test(bilgi.baslik), bilgi.baslik);
    K.ok(`[${ek}] önizleme: ${N} .pdf-soru, data-no 1..${N} sırayla, her soruda 5 .pdf-sik`, JSON.stringify(bilgi.nolar) === JSON.stringify(Array.from({ length: N }, (_, i) => i + 1)) && bilgi.sikSayisi.every(x => x === 5), { nolar: bilgi.nolar.slice(0, 5), sik: bilgi.sikSayisi.slice(0, 5) });
    const test = (await depoOku(s, 'testler')).find(x => x.id === testId);
    K.ok(`[${ek}] testler kaydı: ${N} soru sırası, kip "pdf", anahtarDahil ${anahtar}`, !!test && test.sorular.length === N && test.kip === 'pdf' && test.anahtarDahil === anahtar, test && { n: test.sorular.length, kip: test.kip, ad: test.anahtarDahil });
    if (!test) K.dur('test kaydı yok');
    const siraSorular = test.sorular.map(id => sorularDepo.find(x => x.id === id));
    // DOM: paragraf bağı
    const parNolar = {}; siraSorular.forEach((q, i) => { if (q.paragraf) (parNolar[q.paragraf] = parNolar[q.paragraf] || []).push(i + 1); });
    const gruplarBeklenen = Object.values(parNolar).map(a => JSON.stringify(a)).sort();
    const gruplarGercek = bilgi.gruplar.map(g => JSON.stringify(g.nolar)).sort();
    K.ok(`[${ek}] DOM: her paragraf bir section.pdf-grup içinde, bağlı sorularla birlikte; bağsız soru grupta değil`,
      bilgi.gruplar.every(g => g.par === 1) && JSON.stringify(gruplarBeklenen) === JSON.stringify(gruplarGercek) && bilgi.grupDisiSoru.every(n => !siraSorular[n - 1].paragraf), { beklenen: gruplarBeklenen, gercek: gruplarGercek });
    K.ok(`[${ek}] DOM: .pdf-optik ${'var'}; .pdf-anahtar ${anahtar ? 'VAR (seçildi)' : 'YOK (seçilmedi)'}`, bilgi.optik === 1 && bilgi.anahtar === (anahtar ? 1 : 0), { optik: bilgi.optik, anahtar: bilgi.anahtar });

    // ---- printToPDF → pdf.js ----
    const bayt = await pdfAl(s);
    K.ok(`[${ek}] printToPDF bir PDF üretti (%PDF)`, bayt.slice(0, 4).toString() === '%PDF', bayt.length);
    let o;
    try { o = await pdfGeriOku(okuma, bayt, sunucu.url); }
    catch (e) { K.dur(`[${ek}] vendor pdf.js ile geri okuma`, 'vendor/pdf.js henüz yok ya da okunamadı: ' + e.message); }
    const sayfalar = o.sayfalar.map(p => Object.assign({}, p, { satirlar: sayfaSatirlari(p.ogeler, p.genislik) }));
    sayfalar.forEach(p => { p.metin = normMetin(p.satirlar.map(x => x.metin).join(' ')); });
    K.ok(`[${ek}] PDF ${sayfalar.length} sayfa (≥ 3: sorular + optik form${anahtar ? ' + anahtar' : ''})`, sayfalar.length >= (anahtar ? 4 : 3), sayfalar.length);
    K.ok(`[${ek}] her sayfa A4 (595×842 pt, ±2)`, sayfalar.every(p => Math.abs(p.genislik - 595.28) <= 2 && Math.abs(p.yukseklik - 841.89) <= 2), sayfalar.map(p => [Math.round(p.genislik), Math.round(p.yukseklik)]));
    K.ok(`[${ek}] sayfa görüntüsü yok (hiçbir sayfada resim operatörü yok)`, sayfalar.every(p => !p.resim), sayfalar.map(p => p.resim));
    K.ok(`[${ek}] başlık ilk sayfada: ${testId} ve "${N} soru"`, sayfalar[0].metin.includes(testId) && new RegExp(N + ' soru').test(sayfalar[0].metin), sayfalar[0].metin.slice(0, 120));
    const optikIdx = sayfalar.findIndex(p => /Optik cevap formu/i.test(p.metin));
    const anahtarIdx = sayfalar.findIndex(p => /Cevap anahtar/i.test(p.metin));
    K.ok(`[${ek}] "Optik cevap formu" var ve ${anahtar ? 'sondan bir önceki' : 'SON'} sayfa`, optikIdx === (anahtar ? sayfalar.length - 2 : sayfalar.length - 1), { optikIdx, sayfa: sayfalar.length });
    if (anahtar) K.ok(`[${ek}] "Cevap anahtarı" yalnız SON sayfada (ayrı sayfa; optik sayfada ve test sayfalarında yok)`, anahtarIdx === sayfalar.length - 1 && sayfalar.filter(p => /Cevap anahtar/i.test(p.metin)).length === 1 && !/Optik cevap formu/i.test(sayfalar[anahtarIdx].metin), { anahtarIdx });
    else K.ok(`[${ek}] anahtar seçilmedi: hiçbir sayfada "Cevap anahtarı" yok`, anahtarIdx === -1, anahtarIdx);
    if (optikIdx < 0) K.dur(`[${ek}] optik form bulunamadı`);
    const optikSayilar = new Set(), optikHarf = new Set();
    sayfalar[optikIdx].ogeler.forEach(o => { const t = o.str.trim(); if (/^\d{1,3}$/.test(t)) optikSayilar.add(+t); if (/^[A-E]$/.test(t)) optikHarf.add(t); });
    sayfalar[optikIdx].satirlar.forEach(l => { const m = /^(\d{1,3})\b/.exec(l.metin); if (m) optikSayilar.add(+m[1]); (l.metin.match(/\b[A-E]\b/g) || []).forEach(h => optikHarf.add(h)); });
    K.ok(`[${ek}] optik formda 1..${N} soru numaraları ve A B C D E daireleri`, Array.from({ length: N }, (_, i) => i + 1).every(n => optikSayilar.has(n)) && 'ABCDE'.split('').every(h => optikHarf.has(h)), { sayilar: [...optikSayilar].length, harf: [...optikHarf].join('') });
    if (anahtar) K.ok(`[${ek}] anahtar sayfasında 1..${N} numaraları ve harfleri var`, (() => { const a = new Set(); sayfalar[anahtarIdx].satirlar.forEach(l => (l.metin.match(/\b\d{1,3}\b/g) || []).forEach(x => a.add(+x))); return Array.from({ length: N }, (_, i) => i + 1).every(n => a.has(n)); })());

    // ---- bölünme, sıra, paragraf ----
    const testSayfalari = sayfalar.slice(0, optikIdx);
    const blokTum = []; let yetimTum = [];
    testSayfalari.forEach((p, i) => { const r = soruBloklari(p.satirlar); r.bloklar.forEach(b => blokTum.push(Object.assign({ sayfa: i }, b))); yetimTum = yetimTum.concat(r.yetim); });
    K.ok(`[${ek}] test sayfalarında ${N} soru bloğu, numaralar 1..${N} sırayla`, JSON.stringify(blokTum.map(b => b.no)) === JSON.stringify(Array.from({ length: N }, (_, i) => i + 1)), blokTum.map(b => b.no));
    const bolunen = blokTum.filter(b => b.harfler.join('') !== 'ABCDE').map(b => b.no);
    K.ok(`[${ek}] hiçbir soru/şık sayfa ya da sütun arasında bölünmemiş (her blokta A..E tam, yetim şık yok)`, bolunen.length === 0 && yetimTum.length === 0, { bolunen, yetim: yetimTum.slice(0, 3) });
    const govdeOk = blokTum.every((b, i) => sutsuz(b.satirlar.join(' ')).includes(sutsuz((siraSorular[i].metin.match(/^Sentetik soru \d+:/) || [''])[0])));
    K.ok(`[${ek}] i. blok testler kaydındaki i. sorunun gövdesini taşır (sıra = test sırası)`, blokTum.length === N && govdeOk);
    const sayfaIcin = (par) => testSayfalari.findIndex(p => sutsuz(p.metin).includes(sutsuz(par.metin).slice(0, 25)));
    const paragraflarDepo = await depoOku(s, 'paragraflar');
    const hepsiBagli = Object.entries(parNolar).map(([pid, nolar]) => {
      const par = paragraflarDepo.find(x => x.id === pid); const ps = sayfaIcin(par);
      const qs = nolar.map(n => blokTum[n - 1].sayfa);
      return { pid, ps, qs, ok: ps >= 0 && ps === Math.min(...qs) && Math.max(...qs) - ps <= 1 };
    });
    K.ok(`[${ek}] PDF: paragraf metni ilk bağlı sorunun sayfasında, bağlı sorular en çok bir sayfa farkla`, hepsiBagli.length >= 1 && hepsiBagli.every(x => x.ok), hepsiBagli);
    return { tohum, testId };
  }

  await tur(false);
  await tur(true);
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0 && okuma.hatalar.length === 0, s.hatalar.concat(okuma.hatalar));
}, async () => { if (tarayici) await tarayici.kapat(); sunucu.kapat(); });
