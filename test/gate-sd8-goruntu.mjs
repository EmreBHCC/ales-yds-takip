// KAPI SD8 Görüntü kanıtı (Paket F), gerçek headless Chrome, 390×844.
// Kural: kapı açılışın (boş ve dolu banka) ve dört bölümün (test, ekle, kagit, gecmis) ekran görüntüsünü reports/sd-*.png olarak YAZAR; makine görüntüyü SINAMAZ (Emre ve denetçi gözle bakar),
//   yalnız (1) her görüntünün bu işin gerçek ekranından alındığını (açılış: #soru-karar görünür; bölüm: #sd-geri + beklenen kök görünür) ve (2) dosyanın var ve boş olmadığını (> 2 KB) denetler.
//   Dosyalar: reports/sd-acilis-bos.png, sd-acilis-dolu.png, sd-bolum-test.png, sd-bolum-ekle.png, sd-bolum-kagit.png, sd-bolum-gecmis.png. Tam sayfa görüntü (captureBeyondViewport).
// İhlalde gözlenen: bölüm ekranı yok (eski ekranda #sd-geri yok), görüntü eski karma ekranı gösterir; kapı "bölüm ekranı" denetiminde FAIL der.
// Çalıştır: node test/gate-sd8-goruntu.mjs
// NOT: kapı kırmızıyken üretilen PNG'ler eski ekrandır; yeşil koşudan önce commit'lenmemelidir. Görüntüler kanıttır, kapı geçince gözle bakılır.
import { kur, ac } from './netlik2-yardimci.mjs';
import { kontrolYarat } from './chrome-yardimci.mjs';
import { BOLUMLER, DURUM_JS, hashAc, dolu, goruntuYaz } from './sd-yardimci.mjs';

const K = kontrolYarat('SD8 Görüntü kanıtı (reports/sd-*.png)');
let o = null;
const EN_AZ = 2048;
await K.calistir(async () => {
  o = await kur();
  const s = o.s;
  for (const [ad, banka, dosya] of [['boş banka', null, 'sd-acilis-bos'], ['dolu banka', dolu(), 'sd-acilis-dolu']]) {
    await ac(o, { banka, hash: '#soru' });
    const d = await s.calistir(DURUM_JS);
    K.ok(`açılış (${ad}): #soru-karar görünür, bölüm ekranı değil`, d.karar === true && d.geri === false, d);
    const g = await goruntuYaz(s, dosya);
    K.ok(`reports/${dosya}.png yazıldı ve boş değil (${g.boyut} bayt)`, g.var && g.boyut > EN_AZ, g);
  }
  for (const b of Object.keys(BOLUMLER)) {
    await ac(o, { banka: dolu(), hash: hashAc(b) });
    const d = await s.calistir(DURUM_JS);
    const bek = BOLUMLER[b];
    K.ok(`bölüm "${b}": gerçek bölüm ekranı (#sd-geri görünür, ${bek.join(' + ')} görünür, #soru-karar yok)`, d.geri === true && bek.every((k) => d.gorunur.includes(k)) && d.karar === false, d);
    const g = await goruntuYaz(s, 'sd-bolum-' + b);
    K.ok(`reports/sd-bolum-${b}.png yazıldı ve boş değil (${g.boyut} bayt)`, g.var && g.boyut > EN_AZ, g);
  }
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
