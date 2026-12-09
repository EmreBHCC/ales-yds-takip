// KAPI SD7 Tek ekran (Paket F), gerçek headless Chrome, 390×844.
// Kural: Soru çöz AÇILIŞI (dolu ve boş banka) kaydırma gerektirmez: belge yüksekliği (NF.YUKSEKLIK_JS) <= 844 px ve sayfa kaydırılamaz (scrollHeight <= innerHeight); ayrıca açılışın görünür öğelerinin hiçbiri 844 px'in altına taşmaz.
//   Bölüm ekranları için eski tavanlar (NB6: SORU_*_UST_PX) açılış içindir ve NB6'da kalır; bu kapı onları değiştirmez.
// İhlalde gözlenen: dolu banka açılışı kart + 6 çubuk (~1.076 px), boş banka 6 çubuk: ilk ekrana sığmaz.
// Çalıştır: node test/gate-sd7-tek-ekran.mjs
// VARSAYIM: ekran yüksekliği 844 (kur varsayılanı); yükseklik TEK BAŞINA kapı değildir, sadelik SD1-SD6 ile ölçülür.
import { kur, NF, ac } from './netlik2-yardimci.mjs';
import { kontrolYarat } from './chrome-yardimci.mjs';
import { dolu } from './sd-yardimci.mjs';

const K = kontrolYarat('SD7 Açılış tek ekran (<= 844 px)');
let o = null;
const SINIR_JS = NF.ARAC + `const ana=q('#ana'); let alt=0; if(ana) qa('*',ana).filter(gor).forEach(e=>{ const r=e.getBoundingClientRect(); if(r.height>0) alt=Math.max(alt,Math.round(r.bottom+window.scrollY)); }); return {alt, ic:innerHeight, kaydirma:document.scrollingElement.scrollHeight-innerHeight};`;
await K.calistir(async () => {
  o = await kur(390, 844);
  const s = o.s;
  for (const [ad, banka] of [['dolu banka', dolu()], ['boş banka', null]]) {
    await ac(o, { banka, hash: '#soru' });
    const yuk = await s.calistir(NF.YUKSEKLIK_JS), b = await s.calistir(SINIR_JS);
    K.ok(`${ad}: açılış belge yüksekliği ${yuk} px <= 844 px`, yuk <= 844, { yuk });
    K.ok(`${ad}: kaydırma gerekmez (taşan ${b.kaydirma} px)`, b.kaydirma <= 0, b);
    K.ok(`${ad}: açılışın en alttaki görünür öğesi ${b.alt} px <= 844 px`, b.alt <= 844, b);
  }
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
