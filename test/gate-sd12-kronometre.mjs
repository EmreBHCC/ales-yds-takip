// KAPI SD12 Kronometre düğmeleri ve geri bağlantısı (Paket F 2. tur, madde 1+2), gerçek headless Chrome, GERÇEK dokunuşlar (CDP), 390×844, saat taklidi bayraksız.
// Kural 1 (durum AYRI sınanır): kronometre DURMUŞKEN `#sd-kagit` içinde yalnız "Soruyu başlat" ÇİZİLİR; "Çözüldü, sonraki / Çözüldü, bitir / İptal" çizilmez. SÜRERKEN tersi: yalnız bu üçü çizilir, "Soruyu başlat" çizilmez.
//   "Çizilir" = hidden özniteliğine DEĞİL, gerçek render'a bakar (kutusu var, display/visibility gizli değil): `button{display:inline-flex}` `hidden`'ı ezse de yakalanır (SD6c gor() ile bunu kaçırmıştı).
//   Durumlar: durmuş (yeni sayfa), başlat'a dokunduktan hemen sonra (yenilemesiz), sürerken yenileme.
// Kural 2: kronometre sürerken `#sd-geri` ("← Soru çöz") İLK dokunuşta açılışa götürür (açılış kartları görünür, hiçbir bölüm kökü görünmez, #sd-geri yok): (a) bölümü açıkken "Soruyu başlat"a dokunup hemen geri;
//   (b) sürerken sayfa yenilenip geri; (c) durmuşken geri (kontrol). İhlalde gözlenen: geri bağlantısının adresi çizim anında hesaplandığı için ilk dokunuş aynı bölüme (kâğıt) döner, ikinci dokunuş açılışa götürür.
// Çalıştır: node test/gate-sd12-kronometre.mjs
// BUGÜN YEŞİL OLABİLİR: durmuş durumun "Soruyu başlat çizilir" ve (c)/(b) geri kontrolleri (davranış zaten doğru); kırmızı olması gerekenler: hidden düğmelerin çizilmesi ve (a).
import { kur, sleep, metinleDokun } from './netlik2-yardimci.mjs';
import { kontrolYarat } from './chrome-yardimci.mjs';
import { DURUM_JS, hashAc, acDolu, dokun, DUGME_CIZILIYOR_JS, kronometreSifirla } from './sd-yardimci.mjs';

const K = kontrolYarat('SD12 Kronometre: durmuş/süren düğmeler ayrı, #sd-geri ilk dokunuşta açılış');
let o = null;
const SURERKEN = ['Çözüldü, sonraki', 'Çözüldü, bitir', 'İptal'], DURMUSKEN = ['Soruyu başlat'];
async function dugmeler(s, ad, beklenenCizilen) {
  const hepsi = [...DURMUSKEN, ...SURERKEN];
  for (const t of hepsi) {
    const cizilen = await s.calistir(DUGME_CIZILIYOR_JS('#sd-kagit', t));
    const olmali = beklenenCizilen.includes(t);
    K.ok(`${ad}: "${t}" ${olmali ? 'çizilir' : 'ÇİZİLMEZ'} (şimdi ${cizilen ? 'çiziliyor' : 'çizilmiyor'})`, cizilen === olmali, { t, cizilen });
  }
}
async function acilista(s, ad) {
  await sleep(400);
  const d = await s.calistir(DURUM_JS);
  K.ok(`${ad}: ilk dokunuşta açılışa gitti (#soru-karar görünür, #sd-geri yok, bölüm kökü yok)`, d.karar === true && d.geri === false && d.mevcut.length === 0, d);
}
await K.calistir(async () => {
  o = await kur();
  const s = o.s;

  // durmuş
  await kronometreSifirla(s);
  await acDolu(o, hashAc('kagit'));
  await dugmeler(s, 'durmuş', DURMUSKEN);

  // başlat'a dokunuş, yenilemesiz
  try { await metinleDokun(s, '#sd-kagit', 'Soruyu başlat'); } catch (e) { K.dur('"Soruyu başlat" dokunulamadı', String(e.message)); }
  await sleep(300);
  K.ok('başlat sonrası kronometre kaydı var', await s.calistir(`return Object.keys(localStorage).some(k=>/soru-kronometre/.test(k)&&localStorage.getItem(k));`));
  await dugmeler(s, 'sürüyor (başlat sonrası, yenilemesiz)', SURERKEN);

  // (a) bölümü açıkken başlatıp hemen geri
  try { await dokun(s, '#sd-geri'); } catch (e) { K.ok('(a) #sd-geri dokunulabilir', false, String(e.message)); }
  await acilista(s, '(a) başlat → #sd-geri');

  // sürerken yenileme: düğmeler ve (b) geri
  // ac()/durumYukle() localStorage.clear() yapar ve çalışan kaydı SİLERDİ: kayda dokunmadan aynı sayfada hash değiştirip gerçekten yeniden yüklenir.
  K.ok('(b) öncesi kronometre kaydı hâlâ duruyor (yeniden yükleme kaydı silmez)', await s.calistir(`return Object.keys(localStorage).some(k=>/soru-kronometre/.test(k)&&localStorage.getItem(k));`));
  await s.calistir(`location.hash=${JSON.stringify(hashAc('kagit'))}; return true;`); await sleep(300);
  await s.yenile(); await sleep(1200);
  K.ok('(b) yeniden yükleme sonrası kronometre kaydı duruyor', await s.calistir(`return Object.keys(localStorage).some(k=>/soru-kronometre/.test(k)&&localStorage.getItem(k));`));
  await dugmeler(s, 'sürüyor (kayıtlı, sayfa yeniden açıldı)', SURERKEN);
  try { await dokun(s, '#sd-geri'); } catch (e) { K.ok('(b) #sd-geri dokunulabilir', false, String(e.message)); }
  await acilista(s, '(b) sürerken yeniden açıp #sd-geri');

  // (c) durmuşken geri
  await kronometreSifirla(s);
  await acDolu(o, hashAc('kagit'));
  try { await dokun(s, '#sd-geri'); } catch (e) { K.ok('(c) #sd-geri dokunulabilir', false, String(e.message)); }
  await acilista(s, '(c) durmuşken #sd-geri');
  await kronometreSifirla(s);
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
