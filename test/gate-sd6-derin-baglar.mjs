// KAPI SD6 Derin bağlantılar ve durum (Paket F), gerçek headless Chrome, GERÇEK dokunuşlar (CDP), saat taklidi ürün koduna bayraksız, 390×844.
// Kural: (a) `#soru?konu=Tenses` doğrudan Süreli test bölümü: yalnız #sd-test görünür, #sbf-konu=Tenses, "Testi başlat" ekranda (ek dokunuş yok), açılış kartları yok;
//   (b) `#soru?ac=test|ekle|kagit|gecmis` doğrudan ilgili bölümü (yalnız o kökler) ve #sd-geri'yi açar; (c) kronometre SÜRERKEN `#soru` (hash değişimi ve yenileme) doğrudan kâğıt bölümü, "Çözüldü, sonraki" görünür;
//   (d) Süresiz ekle sonrası onay iletisi AYNI bölümde (yalnız #sd-kagit, hash ?ac=kagit) görünür, yenilemede bölüm kaybolmaz; (e) bilinmeyen `ac` → açılış (bölüm kökü yok, #soru-karar görünür, #sd-geri yok).
// İhlalde gözlenen: derin bağlantı bölümü açar ama diğer beş çubuk görünür kalır; kronometre sürerken #soru karar kartını gösterir.
// Çalıştır: node test/gate-sd6-derin-baglar.mjs
// BUGÜN YEŞİL OLABİLEN alt kontroller (meşru: davranış zaten böyle): (e) açılışta #soru-karar görünür ve #sd-geri yok; (d)'nin hash/ileti/soruKayit kısmı; (a)'nın konu değeri ve "Testi başlat" konumu. Kırmızı olması gereken: "yalnız o bölüm görünür" kontrolleri.
import { NF, kur, ac, sleep, gorunurMu, pencerede, metinleDokun, etiketDoldur, durumOku, dugmeVar, git } from './netlik2-yardimci.mjs';
import { kontrolYarat } from './chrome-yardimci.mjs';
import { BOLUMLER, TUM_KOKLER, DURUM_JS, hashAc, dolu, acDolu, dokun } from './sd-yardimci.mjs';

const K = kontrolYarat('SD6 Derin bağlantılar ve durum');
let o = null;
// Sayfa içi: #sd-kagit içinde role=status dolu görünür ya da "eklendi/kaydedildi" metni (NB10 ile aynı ölçüt).
const NF_ARAC_ONAY = NF.ARAC + `const k=q('#sd-kagit'); if(!k) return false; return qa('[role=status]',k).some(e=>gor(e)&&norm(e.textContent))||/(eklendi|kaydedildi|eklenmiş|kaydettim)/i.test(norm(k.innerText));`;
const yalnizBolum = (ad, d, bek) => {
  K.ok(`${ad}: ${bek.join(' + ')} görünür`, bek.every((k) => d.gorunur.includes(k)), d.gorunur);
  K.ok(`${ad}: diğer bölüm kökleri görünmez, kapalı çubuk olarak bile (fazlalık: ${d.mevcut.filter((k) => !bek.includes(k)).join(', ') || 'yok'})`, d.mevcut.every((k) => bek.includes(k)), d.mevcut);
};
await K.calistir(async () => {
  o = await kur();
  const s = o.s;

  // (a) konu bağı
  await acDolu(o, '#soru?konu=Tenses'); await sleep(400);
  let d = await s.calistir(DURUM_JS);
  yalnizBolum('(a) ?konu=Tenses', d, BOLUMLER.test);
  K.ok('(a) açılış kartları görünmez (#soru-karar yok)', d.karar === false, d);
  K.ok('(a) konu seçili (#sbf-konu = Tenses)', await s.calistir(`const e=q('#sbf-konu'); return !!e&&e.value.trim().toLowerCase()==='tenses';`));
  K.ok('(a) "Testi başlat" (#sb-test-baslat) kaydırmadan ekranda', await pencerede(s, '#sb-test-baslat'));

  // (b) ?ac= doğrudan
  for (const b of Object.keys(BOLUMLER)) {
    await acDolu(o, hashAc(b)); await sleep(300);
    d = await s.calistir(DURUM_JS);
    yalnizBolum(`(b) ?ac=${b}`, d, BOLUMLER[b]);
    K.ok(`(b) ?ac=${b}: açılış kartları yok, "← Soru çöz" var`, d.karar === false && d.geri === true, d);
  }

  // (c) kronometre sürerken #soru → kâğıt bölümü
  await acDolu(o, hashAc('kagit'));
  try { await metinleDokun(s, '#sd-kagit', 'Soruyu başlat'); } catch (e) { K.dur('(c) "Soruyu başlat" dokunulamadı', String(e.message)); }
  K.ok('(c) kronometre başladı (kayıt var)', await s.calistir(`return Object.keys(localStorage).some(k=>/soru-kronometre/.test(k)&&localStorage.getItem(k));`));
  await git(o, '#soru'); await sleep(400);
  d = await s.calistir(DURUM_JS);
  yalnizBolum('(c) kronometre sürerken #soru (hash değişimi)', d, BOLUMLER.kagit);
  K.ok('(c) "Çözüldü, sonraki" görünür', (await dugmeVar(s, '#sd-kagit', 'Çözüldü, sonraki')).var);
  await s.git(o.url + 'index.html#soru'); await s.yenile(); await sleep(1000);
  d = await s.calistir(DURUM_JS);
  yalnizBolum('(c) kronometre sürerken #soru yenilemesi', d, BOLUMLER.kagit);
  K.ok('(c) yenileme sonrası "Çözüldü, sonraki" görünür', (await dugmeVar(s, '#sd-kagit', 'Çözüldü, sonraki')).var);

  // (d) Süresiz ekle sonrası aynı bölümde onay (kronometre sürmüyor)
  await acDolu(o, hashAc('kagit'));
  const once = (await durumOku(s)).soruKayit.length;
  await etiketDoldur(s, '#sd-kagit', 'Soru sayısı', 7);
  await metinleDokun(s, '#sd-kagit', 'Soruları ekle'); await sleep(600);
  K.ok('(d) Süresiz ekle bir soru kaydı yazar (7 soru)', (await durumOku(s)).soruKayit.length === once + 1 && (await durumOku(s)).soruKayit.slice(-1)[0].soru === 7);
  d = await s.calistir(DURUM_JS);
  yalnizBolum('(d) Süresiz ekle sonrası', d, BOLUMLER.kagit);
  K.ok('(d) hash hâlâ ?ac=kagit (yenileme bölümü kaybetmez)', d.hash === hashAc('kagit'), d.hash);
  const onay = () => s.calistir(NF_ARAC_ONAY);
  K.ok('(d) aynı bölümde onay iletisi görünür (role=status dolu ya da "eklendi")', await onay());
  await s.yenile(); await sleep(1000);
  d = await s.calistir(DURUM_JS);
  yalnizBolum('(d) yenilemeden sonra', d, BOLUMLER.kagit);

  // (e) bilinmeyen ac → açılış
  await acDolu(o, '#soru?ac=yok'); await sleep(400);
  d = await s.calistir(DURUM_JS);
  K.ok('(e) bilinmeyen ac: açılış kartları görünür, "← Soru çöz" yok', d.karar === true && d.geri === false, d);
  K.ok(`(e) bilinmeyen ac: hiçbir bölüm kökü görünmez, kapalı çubuk olarak bile (açılış gibi; fazlalık: ${d.mevcut.join(', ') || 'yok'})`, d.mevcut.length === 0, d.mevcut);
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
