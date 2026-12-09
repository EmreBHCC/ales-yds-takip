// KAPI SD15 OCR sürerken dosya kilidi (Paket F 4. tur, madde 1), gerçek headless Chrome, GERÇEK dokunuşlar ve dosya seçimi (CDP DOM.setFileInputFiles), 390×844.
// Düzen: Soru bankam (`#soru?ac=ekle`, boş banka), 3 sayfalık TARANMIŞ sentetik PDF (QB2 fixture'ı: taramaPdfUret; gerçek OCR sayfa başına saniyeler sürer, yapay gecikme/ürün kancası YOK), "Soruları çıkar".
// Kural: okuma SÜRERKEN (a) "PDF ya da resim seç" (#sb-dosya-sec) kilitli (disabled ya da aria-disabled="true") VE dosya girdisi #sb-dosya `disabled`; (b) #sd-geri ile çıkıp Soru bankam'a dönülünce panel
//   "Okuma sürüyor" satırını gösterir ve #sb-dosya-sec yine kilitli. Okuma BİTİNCE kilit kalkar (düğme etkin, girdi etkin) ve ilk dosyanın sayfaları TEK sınavda toplanır (sınav 1, sayfa 3; ikinci dosyanın sayfası YOK).
//   Okuma sürerken ikinci bir dosyayı CDP ile girdiye vermek denenir: kabul edilmemeli (sayfa seçici ilk dosyanın 3 sayfasında kalır). "Durdur" (#sb-iptal) ile yarıda kesince kilit kalkar.
// NOT: sınav/sayfa sayısı kontrolü (1 sınav, 3 sayfa) yalnız SONUCU sınar; eski kodda ikinci dosya girdiye alınsa da okuma döngüsü bu koşuda ilk dosyayı sürdürdü (zamanlamaya bağlı), bu yüzden o kontrol bugün yeşil kalabilir; karışmayı asıl yakalayan 'ikinci dosya kabul edilmez' kontrolüdür.
// İhlalde gözlenen: okuma sürerken "PDF ya da resim seç" etkin; yeni dosya seçilince D.kaynak değişir ve okuma döngüsü sayfaları yeni dosyadan okur: tek sınavda iki dosyanın sayfaları karışır.
// Çalıştır: node test/gate-sd15-okuma-kilidi.mjs  (yaklaşık 2-4 dakika: iki gerçek OCR çalışması)
// VARSAYIM: "okuma sürüyor" = #sb-ilerleme görünür (QB2 ile aynı) ve #sb-iptal ("Durdur") görünür; ikinci dosya = sentetik METİN PDF'i (farklı sayfa sayısı), CDP ile verilir.
// VARSAYIM: "Okuma sürüyor" satırı = #sd-ekle görünür metninde /okuma sürüyor/i (metin sabitlenmez, büyük/küçük harf duyarsız).
// VARSAYIM: okuma bitişi depodaki sayfa sayısıyla izlenir (üç sayfa yazılınca); bölümden çıkınca okumanın sürüp sürmediği ürün kararıdır, bitmezse kapı zaman aşımıyla FAIL yazar.
import { kur, NF, sleep, tikla, alanDoldur } from './netlik2-yardimci.mjs';
import { kontrolYarat, depoOku, soruHazirBekle } from './chrome-yardimci.mjs';
import { SAYFA_G, SAYFA_Y, sentetikDeneme, taramaPdfUret, metinPdfUret, dosyaKopyala } from './soru-pdf-uret.mjs';
import { acBos, dokun, dosyaSec } from './sd-yardimci.mjs';

const K = kontrolYarat('SD15 OCR sürerken dosya kilidi');
let o = null;
const KILIT_JS = `const b=document.querySelector('#sb-dosya-sec'), d=document.querySelector('#sb-dosya'); const kilit=(e)=>!!e&&(e.disabled===true||e.getAttribute('aria-disabled')==='true'); return {dugme:!!b, dugmeKilit:kilit(b), girdi:!!d, girdiKilit:!!d&&d.disabled===true};`;
const sinavSayfa = async (s) => ({ sinavlar: await depoOku(s, 'sinavlar'), sayfalar: await depoOku(s, 'sayfalar') });
async function dosyayiHazirla(s, yol, ad) {
  await dosyaSec(s, '#sb-dosya', yol);
  await s.bekle(`qa('.sb-kucuk').length===3`, { ms: 60000, ad: '3 küçük resim' });
  await alanDoldur(s, '#sb-ad', ad); await alanDoldur(s, '#sb-tur', 'yds'); await alanDoldur(s, '#sb-beklenen', 80);
}
async function ilerlemeBekle(s, ms) {
  const son = Date.now() + ms;
  while (Date.now() < son) { if (await s.calistir(NF.ARAC + `return gor(q('#sb-ilerleme'));`)) return true; await sleep(200); }
  return false;
}
await K.calistir(async () => {
  o = await kur();
  const u = await o.tarayici.sayfaAc({ genislik: SAYFA_G, yukseklik: SAYFA_Y, mobil: false });
  const deneme = sentetikDeneme({ turkce: false });
  const tarama = await taramaPdfUret(u, deneme, { sayfalar: 3 });
  const metin = await metinPdfUret(u, deneme);
  const ikinciTarama = dosyaKopyala(tarama.dosya, 'ikinci-tarama.pdf');
  await u.kapat();
  const s = o.s;
  await acBos(o, '#soru?ac=ekle');
  await s.bekle(`q('#sb-dosya') && q('#sb-basla')`, { ms: 8000, ad: 'Soru bankam paneli' });
  await soruHazirBekle(s);

  // ---- 1. okuma
  await dosyayiHazirla(s, tarama.dosya, 'Okuma Bir');
  await tikla(s, '#sb-basla');
  if (!(await ilerlemeBekle(s, 30000))) K.dur('okuma başlamadı (#sb-ilerleme görünmedi)');
  let k = await s.calistir(KILIT_JS);
  K.ok(`(a) okuma sürerken "PDF ya da resim seç" kilitli (disabled/aria-disabled; şimdi ${JSON.stringify(k)})`, k.dugme && k.dugmeKilit, k);
  K.ok('(a) okuma sürerken dosya girdisi #sb-dosya disabled', k.girdi && k.girdiKilit, k);
  // kilit çalışıyorsa etkisiz: ikinci dosyayı girdiye vermeyi dene (ürün buna izin vermemeli)
  try { await dosyaSec(s, '#sb-dosya', metin.dosya); } catch { }
  await sleep(1500);
  const kabul = await s.calistir(`const e=document.querySelector('#sb-dosya-bilgi'); return {bilgi:e?e.textContent:null, kucuk:document.querySelectorAll('.sb-kucuk').length};`);
  K.ok(`okuma sürerken verilen ikinci dosya kabul edilmez: sayfa seçici hâlâ ilk dosyanın 3 sayfası (şimdi ${kabul.kucuk} küçük resim; bilgi: ${kabul.bilgi})`, kabul.kucuk === 3, kabul);

  // ---- (b) çık ve dön
  try { await dokun(s, '#sd-geri'); } catch (e) { K.ok('(b) #sd-geri dokunulabilir', false, String(e.message)); }
  await s.calistir(`location.hash='#soru?ac=ekle'; return true;`); await sleep(1200);
  await s.bekle(`q('#sb-dosya-sec')`, { ms: 8000, ad: 'Soru bankam panelinin yeniden açılması' }).catch(() => { });
  const metin2 = (await s.calistir(NF.ARAC + `const k=q('#sd-ekle'); return k?norm(k.innerText):'';`)) || '';
  K.ok('(b) bölümden çıkıp dönünce panel "Okuma sürüyor" satırını gösterir', /okuma sürüyor/i.test(metin2), metin2.slice(0, 200));
  k = await s.calistir(KILIT_JS);
  K.ok('(b) dönünce "PDF ya da resim seç" yine kilitli', k.dugme && k.dugmeKilit, k);

  // ---- okuma bitişi
  let bitti = false;
  for (let i = 0; i < 240 && !bitti; i++) { const d = await sinavSayfa(s); bitti = d.sayfalar.length >= 3; if (!bitti) await sleep(1000); }
  K.ok('1. dosyanın 3 sayfası okundu (depoda 3 sayfa)', bitti);
  await sleep(1500);
  const d = await sinavSayfa(s);
  const sn = d.sinavlar.find((x) => x.ad === 'Okuma Bir');
  K.ok(`ilk dosyanın sayfaları TEK sınavda: 1 sınav, ad "Okuma Bir", 3 sayfa, ikinci dosyanın sayfası yok (sınav ${d.sinavlar.length}, sayfa ${d.sayfalar.length}, sınavın sayfası ${sn ? d.sayfalar.filter((x) => x.sinav === sn.id).length : '-'})`,
    d.sinavlar.length === 1 && !!sn && d.sayfalar.length === 3 && d.sayfalar.filter((x) => x.sinav === sn.id).length === 3, { sinavlar: d.sinavlar.map((x) => x.ad), sayfaSayisi: d.sayfalar.length });
  await s.calistir(`location.hash='#soru?ac=ekle'; return true;`);
  let acildi = false;
  for (let i = 0; i < 20 && !acildi; i++) { k = await s.calistir(KILIT_JS); acildi = k.dugme && !k.dugmeKilit && k.girdi && !k.girdiKilit; if (!acildi) await sleep(500); }
  K.ok('okuma bitince kilit kalkar ("PDF ya da resim seç" ve #sb-dosya etkin)', acildi, k);

  // ---- Durdur: kilit kalkar
  await dosyayiHazirla(s, ikinciTarama, 'Okuma Iki');
  await tikla(s, '#sb-basla');
  if (!(await ilerlemeBekle(s, 30000))) K.dur('2. okuma başlamadı');
  k = await s.calistir(KILIT_JS);
  K.ok('(durdur öncesi) 2. okumada da kilitli', k.dugme && k.dugmeKilit, k);
  try { await tikla(s, '#sb-iptal'); } catch (e) { K.ok('"Durdur" (#sb-iptal) dokunulabilir', false, String(e.message)); }
  let acik = false;
  for (let i = 0; i < 60 && !acik; i++) { k = await s.calistir(KILIT_JS); acik = k.dugme && !k.dugmeKilit && k.girdi && !k.girdiKilit; if (!acik) await sleep(500); }
  K.ok('"Durdur" sonrası kilit kalkar (düğme ve girdi etkin)', acik, k);
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
  try { tarama.sil && tarama.sil(); metin.sil && metin.sil(); } catch { }
}, async () => { if (o) await o.kapat(); });
