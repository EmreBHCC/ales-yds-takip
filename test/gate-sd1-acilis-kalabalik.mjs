// KAPI SD1 Açılış kalabalığı (Paket F, Soru çöz sadeleştirme), gerçek headless Chrome, 390×844, sabit gün.
// Kural: dolu bankada `#soru` açılışında #ana içinde görünür .sc-kart TAM 3, bunların .ana olanı TAM 1 (#sc-hizli); görünür KAPALI <details> çubuğu (summary) 0; kart dışı görünür etkileşimli öğe <= 2 (#sc-soluk'un iki bağlantısı).
// İhlalde gözlenen: karar kartının altında kapalı çubuklar (Paket E'de 6), açılışta 9 giriş noktası.
// Ayrıca sabit kimlikler: #sc-hizli, #sc-test, #sc-banka kart; #sc-soluk içinde #sc-kagit ve #sc-gecmis bağlantı. Etiket metni SABİTLENMEZ.
// Çalıştır: node test/gate-sd1-acilis-kalabalik.mjs
// VARSAYIM: kart dışı etkileşimli = button, a[href], summary, [role=button], input/select/textarea (görünür), .sc-kart dışında; üst gezinme #nav, #ana dışındadır ve sayılmaz.
import { kur, NF, ac, gorunurMu } from './netlik2-yardimci.mjs';
import { kontrolYarat } from './chrome-yardimci.mjs';
import { ACILIS_JS, dolu } from './sd-yardimci.mjs';

const K = kontrolYarat('SD1 Açılış kalabalığı: 3 kart, kapalı çubuk yok');
let o = null;
await K.calistir(async () => {
  o = await kur();
  const s = o.s;
  await ac(o, { banka: dolu(), hash: '#soru' });
  const a = await s.calistir(ACILIS_JS);
  K.ok(`dolu banka açılışı: görünür .sc-kart tam 3 (şimdi ${a.kart}: ${a.kartKimlik.join(', ')})`, a.kart === 3, a);
  K.ok(`açılışta .ana olan kart tam 1 (şimdi ${a.anaKart})`, a.anaKart === 1, a);
  K.ok(`açılışta görünür .ana düğme/bağlantı tam 1 (şimdi ${a.anaSayi}: ${a.anaMetin.join(' | ')})`, a.anaSayi === 1, a);
  K.ok(`görünür KAPALI <details> çubuğu 0 (şimdi ${a.kapaliCubuk}: ${a.kapaliMetin.join(' | ')})`, a.kapaliCubuk === 0, a);
  K.ok(`kart dışı görünür etkileşimli öğe <= 2 (şimdi ${a.kartDisi}: ${a.kartDisiMetin.join(' | ')})`, a.kartDisi <= 2, a);
  for (const kimlik of ['#sc-hizli', '#sc-test', '#sc-banka'])
    K.ok(`${kimlik} kart olarak görünür`, (await gorunurMu(s, kimlik)) && (await s.calistir(`const e=q(${JSON.stringify(kimlik)}); return !!e&&e.classList.contains('sc-kart');`)), kimlik);
  K.ok('birincil (.ana) kart #sc-hizli', await s.calistir(`const e=q('#sc-hizli'); return !!e&&e.classList.contains('ana');`));
  K.ok('#sc-soluk görünür ve içinde #sc-kagit ile #sc-gecmis bağlantıları görünür', (await gorunurMu(s, '#sc-soluk')) && (await gorunurMu(s, '#sc-soluk #sc-kagit')) && (await gorunurMu(s, '#sc-soluk #sc-gecmis')));
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
