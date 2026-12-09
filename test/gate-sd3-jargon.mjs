// KAPI SD3 Jargon açılışta yok (Paket F), gerçek headless Chrome, 390×844.
// Kural: Soru çöz açılışının GÖRÜNÜR metni (dolu ve boş banka) bakım terimlerini içermez: /doğrulama|dışa\/içe|paket|OCR|taslak/i.
// İhlalde gözlenen: "Soru ekle ve düzenle (PDF, resim, doğrulama)" ve "Soru paketi (dışa/içe aktar)" çubukları, "· N taslak" özeti çözme seçenekleriyle aynı listede.
// Çalıştır: node test/gate-sd3-jargon.mjs
// VARSAYIM: görünür metin = #ana.innerText (kapalı <details> içeriği ve gizli öğeler dışarıda; kapalı çubuğun başlığı DAHİL, çünkü kullanıcı onu görür).
import { kur, ac, gorunurMetin } from './netlik2-yardimci.mjs';
import { kontrolYarat } from './chrome-yardimci.mjs';
import { dolu } from './sd-yardimci.mjs';

const JARGON = /doğrulama|dışa\/içe|paket|OCR|taslak/i;
const K = kontrolYarat('SD3 Jargon açılışta yok');
let o = null;
await K.calistir(async () => {
  o = await kur();
  const s = o.s;
  for (const [ad, banka] of [['dolu banka', dolu()], ['boş banka', null]]) {
    await ac(o, { banka, hash: '#soru' });
    const m = (await gorunurMetin(s, '#ana')) || '';
    const e = m.match(new RegExp(JARGON.source, 'gi')) || [];
    K.ok(`${ad}: açılışın görünür metninde bakım terimi yok${e.length ? ' (bulundu: ' + [...new Set(e.map((x) => x.toLowerCase()))].join(', ') + ')' : ''}`, m.length > 0 && e.length === 0, m.slice(0, 300));
  }
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
