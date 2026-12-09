// KAPI SD5 Tek bölüm modu (Paket F), gerçek headless Chrome, GERÇEK dokunuşlar (CDP), 390×844.
// Kural: açılıştaki her kart/soluk bağlantı doğru bölümü açar; o ekranda YALNIZ o bölümün kökü görünür (diğer #sd-* kökleri görünmez, açılış kartları da gitmiştir);
//   "← Soru çöz" (#sd-geri, href="#soru") var ve dokununca açılışa döner (#sd-geri artık yok); tarayıcı geri tuşu da açılışa döner.
//   Harita: #sc-test→?ac=test→#sd-test; #sc-banka→?ac=ekle→#sd-ekle+#sd-paket; #sc-kagit→?ac=kagit→#sd-kagit; #sc-gecmis→?ac=gecmis→#sd-ozet+#sd-gecmis; #sc-hizli→#soru-modu.
//   Boş bankada #sc-ekle → ?ac=ekle; soluk satır orada da çalışır.
// İhlalde gözlenen: karta dokununca yalnız bir çubuk açılır, ama diğer beş kapalı çubuk görünür kalır; "← Soru çöz" yok; hash değişmez, geri tuşu sayfadan çıkar.
// Çalıştır: node test/gate-sd5-tek-bolum.mjs
// VARSAYIM: "açılış kartları gitmiştir" = #soru-karar bölüm ekranında görünmez (tek bölüm modunun gereği; sözleşme "bölüm ekranı" der, karar kökünü adlandırır).
// VARSAYIM: tarayıcı geri tuşu = sayfada history.back() (hash geçmişi); hash gerçek gezinmeyle (kart bağı/düğmesi) değişmiş olmalıdır.
import { kur, ac, sleep } from './netlik2-yardimci.mjs';
import { kontrolYarat } from './chrome-yardimci.mjs';
import { BOLUMLER, TUM_KOKLER, DURUM_JS, hashAc, dokun, varMi, acDolu, acBos } from './sd-yardimci.mjs';

const K = kontrolYarat('SD5 Tek bölüm modu (kart → bölüm, ← Soru çöz, geri tuşu)');
let o = null;
const HARITA = [['#sc-test', 'test'], ['#sc-banka', 'ekle'], ['#sc-kagit', 'kagit'], ['#sc-gecmis', 'gecmis']];

async function bolumKontrol(s, ad, b) {
  const d = await s.calistir(DURUM_JS);
  const bek = BOLUMLER[b], digerleri = TUM_KOKLER.filter((k) => !bek.includes(k));
  K.ok(`${ad}: hash ${hashAc(b)}`, d.hash === hashAc(b), d.hash);
  K.ok(`${ad}: ${bek.join(' + ')} görünür`, bek.every((k) => d.gorunur.includes(k)), d.gorunur);
  K.ok(`${ad}: diğer bölüm kökleri görünmez, kapalı çubuk olarak bile (fazlalık: ${d.mevcut.filter((k) => !bek.includes(k)).join(', ') || 'yok'})`, d.mevcut.every((k) => bek.includes(k)), d.mevcut);
  K.ok(`${ad}: açılış kartları gitmiş (#soru-karar görünmez)`, d.karar === false, d);
  K.ok(`${ad}: "← Soru çöz" (#sd-geri) görünür ve href="#soru"`, d.geri === true && d.geriHref === '#soru', { geri: d.geri, href: d.geriHref });
}
async function acilisaDondu(s, ad) {
  let d; try { d = await s.calistir(DURUM_JS); } catch (e) { K.ok(`${ad}: açılışa döndü (sayfa uygulamadan çıkmış: ${String(e.message).split('\n')[0]})`, false); return; }
  K.ok(`${ad}: açılışa döndü (hash #soru, #soru-karar görünür, #sd-geri yok, hiçbir bölüm kökü görünmez)`, d.hash === '#soru' && d.karar === true && d.geri === false && d.mevcut.length === 0, d);
}

await K.calistir(async () => {
  o = await kur();
  const s = o.s;
  for (const [kart, b] of HARITA) {
    // 1) kart/bağ dokunuşu → bölüm
    await acDolu(o, '#soru');
    if (!(await varMi(s, kart))) { K.ok(`${kart} var (açılışta)`, false); continue; }
    try { await dokun(s, kart); } catch (e) { K.ok(`${kart} dokunulabilir`, false, String(e.message)); continue; }
    await bolumKontrol(s, kart + ' → ' + b, b);
    // 2) "← Soru çöz" → açılış
    if (await varMi(s, '#sd-geri')) { try { await dokun(s, '#sd-geri'); await acilisaDondu(s, kart + ': "← Soru çöz" sonrası'); } catch (e) { K.ok(kart + ': #sd-geri dokunulabilir', false, String(e.message)); } }
    else K.ok(kart + ': "← Soru çöz" (#sd-geri) var', false);
    // 3) tarayıcı geri tuşu: açılış → bölüm → geri → açılış
    await acDolu(o, '#soru');
    try { await dokun(s, kart); } catch { }
    try { await s.calistir(`history.back(); return true;`); } catch { } await sleep(900);
    await acilisaDondu(s, kart + ': tarayıcı geri tuşu sonrası');
  }

  // #sc-hizli: Hemen çöz → #soru-modu (rota değişmez)
  await acDolu(o, '#soru');
  K.ok('#sc-hizli href="#soru-modu"', await s.calistir(`const e=q('#sc-hizli'); return !!e&&e.getAttribute('href')==='#soru-modu';`));
  try { await dokun(s, '#sc-hizli'); const h = await s.calistir(`return location.hash;`); K.ok('#sc-hizli dokunuşu #soru-modu rotasına gider', /^#soru-modu/.test(h), h); } catch (e) { K.ok('#sc-hizli dokunulabilir', false, String(e.message)); }

  // Boş banka: #sc-ekle → ekle bölümü; soluk satırdan kâğıt bölümü
  await acBos(o, '#soru');
  if (await varMi(s, '#sc-ekle')) { try { await dokun(s, '#sc-ekle'); await bolumKontrol(s, 'boş banka #sc-ekle → ekle', 'ekle'); } catch (e) { K.ok('#sc-ekle dokunulabilir', false, String(e.message)); } }
  else K.ok('boş bankada #sc-ekle var', false);
  await acBos(o, '#soru');
  if (await varMi(s, '#sc-soluk #sc-kagit')) { try { await dokun(s, '#sc-soluk #sc-kagit'); await bolumKontrol(s, 'boş banka soluk satır #sc-kagit → kagit', 'kagit'); } catch (e) { K.ok('boş banka #sc-kagit dokunulabilir', false, String(e.message)); } }
  else K.ok('boş bankada #sc-soluk içinde #sc-kagit var', false);
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
