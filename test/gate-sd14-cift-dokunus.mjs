// KAPI SD14 Çift dokunuş fazladan kayıt düşürmez, kronometre kaydı korunur (Paket F 4. tur, madde 2), gerçek headless Chrome, GERÇEK dokunuşlar (CDP), 390×844, saat taklidi bayraksız.
// Kural (ölçü = gerçek `soruKayit` sayısı ve `soru-kronometre` kaydı; düğme görünürlüğü DEĞİL):
//   (a) kronometre SÜRERKEN "Soruyu başlat" işleyicisi yine tetiklenirse (gizli düğmeye programatik click(); display:none olsa da işleyici çalışır) kayıtlı başlangıç zamanı DEĞİŞMEZ (anahtar değeri önce/sonra eşit);
//   (b) "Çözüldü, sonraki"ye ~100 ms arayla iki gerçek dokunuş TAM BİR kayıt ekler (+1); ~1,5 s sonraki ayrı dokunuş meşru ikinci soru: +1 daha;
//   (c) "Çözüldü, bitir"e aynı çift dokunuş: +1 kayıt ve kronometre durmuş (kayıt silinmiş) kalır;
//   (d) Süresiz "Soruları ekle"ye iki hızlı gerçek dokunuş TAM BİR kayıt (10 soru) ekler; toplam soru sayısı 10 artar, 20 değil.
// İhlalde gözlenen: ikinci dokunuş yeniden çizilmiş ekranda aynı düğmeye denk gelir ve ikinci kayıt yazar (kayıt sayısı +2, toplam soru +20); "Soruyu başlat" süreyi sıfırlar.
// Çalıştır: node test/gate-sd14-cift-dokunus.mjs
// ÖNEMLİ: ac()/acDolu() localStorage.clear() yapar ve çalışan kronometre kaydını SİLER; bu yüzden durum kurma BAŞTA bir kez yapılır, kronometreli adımlar arasında ac() YOKTUR (SD12'de bulunan kusur).
// VARSAYIM: "~100 ms arayla iki dokunuş" = öğenin merkezi bir kez hesaplanır, iki tam tıklama 100 ms arayla aynı koordinata gönderilir (s.dokun'un her çağrıda merkezleme/animasyon beklemesi ve sd-yardimci dokun()'un 500 ms uykusu atlanır).
// VARSAYIM: (c)'de "kronometre durur" = bekleme 800 ms sonra `soru-kronometre` anahtarı yok (ikinci dokunuş yeni bir kronometre başlatmamış).
// VARSAYIM: (d) soru sayısı alanı varsayılan 10 (dokunulmaz); aynı tarih/alan/konu ile iki submit iki kayıt sayılır.
import { kur, sleep, metinleDokun, durumOku } from './netlik2-yardimci.mjs';
import { kontrolYarat } from './chrome-yardimci.mjs';
import { hashAc, acDolu, hizliDokun, isaretle, SORU_KAYIT_JS, kronometreKaydi, kronometreSifirla, dokun } from './sd-yardimci.mjs';

const K = kontrolYarat('SD14 Çift dokunuş: tek kayıt, kronometre kaydı korunur');
let o = null;
const say = (s) => s.calistir(SORU_KAYIT_JS);
await K.calistir(async () => {
  o = await kur();
  const s = o.s;
  await kronometreSifirla(s);
  await acDolu(o, hashAc('kagit'));   // durum kurma YALNIZ burada

  // ---- (a) süren kronometrede başlat tekrar tetiklenir
  try { await metinleDokun(s, '#sd-kagit', 'Soruyu başlat'); } catch (e) { K.dur('"Soruyu başlat" dokunulamadı', String(e.message)); }
  await sleep(300);
  const once = await kronometreKaydi(s);
  K.ok('(a) başlat sonrası kronometre kaydı var', !!once, once);
  await sleep(1500); // Date.now() farklı olsun
  const tetik = await s.calistir(`const b=[...document.querySelectorAll('#sd-kagit button')].find(x=>x.textContent.replace(/\\s+/g,' ').trim()==='Soruyu başlat'); if(!b) return false; b.click(); return true;`);
  K.ok('(a) "Soruyu başlat" düğmesi DOM\'da (gizli olsa da) bulundu ve tetiklendi', tetik === true);
  const sonra = await kronometreKaydi(s);
  K.ok(`(a) süren kronometrede başlat tekrar tetiklenince başlangıç zamanı DEĞİŞMEZ (önce ${once}, sonra ${sonra})`, !!once && once === sonra, { once, sonra });

  // ---- (b) Çözüldü, sonraki: çift dokunuş
  const b0 = await say(s);
  K.ok('(b) "Çözüldü, sonraki" işaretlendi', await isaretle(s, '#sd-kagit', 'Çözüldü, sonraki'));
  await hizliDokun(s, '[data-kapi-dugme]', 2, 100);
  await sleep(700);
  const b1 = await say(s);
  K.ok(`(b) ~100 ms arayla iki dokunuş TAM BİR kayıt ekler (kayıt ${b0.n} → ${b1.n}, beklenen +1)`, b1.n === b0.n + 1, { b0, b1 });
  K.ok('(b) kronometre hâlâ sürüyor (yeni soru başladı)', !!(await kronometreKaydi(s)));
  await sleep(1500);
  K.ok('(b) ayrı ikinci dokunuş için düğme işaretlendi', await isaretle(s, '#sd-kagit', 'Çözüldü, sonraki'));
  await dokun(s, '[data-kapi-dugme]');
  const b2 = await say(s);
  K.ok(`(b) ~1,5 s sonraki ayrı dokunuş meşru ikinci soru: +1 kayıt daha (kayıt ${b1.n} → ${b2.n})`, b2.n === b1.n + 1, { b1, b2 });

  // ---- (c) Çözüldü, bitir: çift dokunuş (kronometre hâlâ sürüyor; ac() YOK)
  const c0 = await say(s);
  K.ok('(c) "Çözüldü, bitir" işaretlendi', await isaretle(s, '#sd-kagit', 'Çözüldü, bitir'));
  await hizliDokun(s, '[data-kapi-dugme]', 2, 100);
  await sleep(800);
  const c1 = await say(s);
  K.ok(`(c) çift dokunuş TAM BİR kayıt ekler (kayıt ${c0.n} → ${c1.n}, beklenen +1)`, c1.n === c0.n + 1, { c0, c1 });
  const kr = await kronometreKaydi(s);
  K.ok('(c) kronometre durmuş (kayıt silinmiş, ikinci dokunuş yenisini başlatmadı)', !kr, kr);

  // ---- (d) Süresiz ekle: çift dokunuş
  const d0 = await say(s);
  K.ok('(d) "Soruları ekle" işaretlendi', await isaretle(s, '#sd-kagit', 'Soruları ekle'));
  await hizliDokun(s, '[data-kapi-dugme]', 2, 100);
  await sleep(800);
  const d1 = await say(s);
  K.ok(`(d) iki hızlı dokunuş TAM BİR kayıt ekler (kayıt ${d0.n} → ${d1.n}, beklenen +1)`, d1.n === d0.n + 1, { d0, d1 });
  K.ok(`(d) toplam soru sayısı 10 artar, 20 değil (${d0.soru} → ${d1.soru})`, d1.soru === d0.soru + 10, { d0, d1 });
  await kronometreSifirla(s);
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
