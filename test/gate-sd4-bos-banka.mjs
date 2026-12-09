// KAPI SD4 Boş banka (Paket F), gerçek headless Chrome, 390×844.
// Kural: banka boşken `#soru` açılışında tek birincil düğme (#sc-ekle, tek görünür .ana), .sc-kart en çok 1, görünür kapalı çubuk (details > summary) 0, bakım terimi çubuğu yok;
//   altında #sc-soluk satırı ve içinde #sc-kagit + #sc-gecmis bağlantıları (kâğıt akışı bankasız çalışır); kart dışı etkileşimli öğe <= 3 (#sc-ekle kart olmayabilir + soluk satırın iki bağlantısı).
// İhlalde gözlenen: banka boşken ilk ekran 6 kapalı çubuk (Paket E'de de böyleydi).
// Çalıştır: node test/gate-sd4-bos-banka.mjs
// VARSAYIM: #sc-ekle kart ya da düğme olabilir; kart sayılırsa .sc-kart en çok 1 sınırı içinde kalır. Kart dışı sayısı ACILIS_JS'ten gelir (.sc-kart içindekiler hariç).
import { kur, ac, gorunurMu } from './netlik2-yardimci.mjs';
import { kontrolYarat } from './chrome-yardimci.mjs';
import { ACILIS_JS } from './sd-yardimci.mjs';

const K = kontrolYarat('SD4 Boş banka: tek birincil düğme, kapalı çubuk yok');
let o = null;
await K.calistir(async () => {
  o = await kur();
  const s = o.s;
  await ac(o, { banka: null, hash: '#soru' });
  const a = await s.calistir(ACILIS_JS);
  K.ok(`tek birincil düğme: görünür .ana tam 1 (şimdi ${a.anaSayi}: ${a.anaMetin.join(' | ')})`, a.anaSayi === 1, a);
  K.ok('#sc-ekle görünür ve o tek birincil düğme', (await gorunurMu(s, '#sc-ekle')) && await s.calistir(`const e=q('#sc-ekle'); return !!e&&e.classList.contains('ana');`));
  K.ok(`.sc-kart en çok 1 (şimdi ${a.kart})`, a.kart <= 1, a);
  K.ok(`görünür kapalı <details> çubuğu 0 (şimdi ${a.kapaliCubuk}: ${a.kapaliMetin.join(' | ')})`, a.kapaliCubuk === 0, a);
  K.ok(`kart dışı görünür etkileşimli öğe <= 3 (şimdi ${a.kartDisi}: ${a.kartDisiMetin.join(' | ')})`, a.kartDisi <= 3, a);
  K.ok('#sc-soluk görünür, #sc-kagit ve #sc-gecmis bağlantıları görünür', (await gorunurMu(s, '#sc-soluk')) && (await gorunurMu(s, '#sc-soluk #sc-kagit')) && (await gorunurMu(s, '#sc-soluk #sc-gecmis')));
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
