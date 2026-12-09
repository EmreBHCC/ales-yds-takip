// KAPI SD2 Yinelenen etiket yok (Paket F), gerçek headless Chrome, 390×844.
// Kural: açılışta (dolu ve boş banka) ve dört bölüm ekranının her birinde (dolu banka) görünür düğme/bağlantı/özet/başlık etiketleri tekildir; aynı iş iki kez (kartta ve çubukta) söylenmez.
// İhlalde gözlenen: "Kâğıttan girdim" hem kartta hem kapalı çubukta, "Test çöz" kartta ve "Test çöz: ayarlar" çubuğunda (Paket E'de kullanıcı bunu gördü).
// Karşılaştırma: boşluk/büyük-küçük harf normalleştirilmiş (tr); anahtar = ilk ':', '(' ya da '·' öncesi ("Test çöz: ayarlar" ≡ "Test çöz"). Kartta etiket = kartın ilk strong/başlık çocuğu. Tablo içindeki satır düğmeleri (Sil) sayılmaz.
// Çalıştır: node test/gate-sd2-yinelenen-etiket.mjs
// VARSAYIM: bölüm ekranlarında yalnız #ana içi taranır; "Soru çöz" sayfa başlığı ile "← Soru çöz" geri bağlantısı farklı etiket sayılır (ok işareti dahil).
import { kur, ac } from './netlik2-yardimci.mjs';
import { kontrolYarat } from './chrome-yardimci.mjs';
import { ETIKET_JS, BOLUMLER, hashAc, dolu } from './sd-yardimci.mjs';

const K = kontrolYarat('SD2 Yinelenen etiket yok (açılış ve bölüm ekranları)');
let o = null;
await K.calistir(async () => {
  o = await kur();
  const s = o.s;
  const durumlar = [['açılış (dolu banka)', dolu(), '#soru'], ['açılış (boş banka)', null, '#soru'], ...Object.keys(BOLUMLER).map((b) => [`bölüm "${b}" (dolu banka)`, dolu(), hashAc(b)])];
  for (const [ad, banka, hash] of durumlar) {
    await ac(o, { banka, hash });
    const r = await s.calistir(ETIKET_JS);
    K.ok(`${ad}: görünür etiketler tekil (${r.toplam} etiket${r.yinelenen.length ? '; yinelenen: ' + r.yinelenen.map((y) => y.metinler.join(' / ')).join(' | ') : ''})`, r.toplam > 0 && r.yinelenen.length === 0, r);
  }
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
