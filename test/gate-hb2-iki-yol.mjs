// KAPI HB2: iki yükleme yolu aynı sonucu verir: yapıştırma alanı (#havuz-metin + #havuz-yukle) ve çoklu dosya seçimi (#havuz-dosya).
// Çoklu dosyada sıra dosya adı sırasıdır (B01, A01 ters seçilse de A01 önce; A2 < A10 doğal sıra). Gerçek headless Chrome, 390×844.
// Çalıştır: node test/gate-hb2-iki-yol.mjs
//
// Çıktı biçimi gate-b1 gibi ("ok  "/"FAIL", sonda "SONUÇ: PASS|FAIL").
// İHLALDE: iki yol farklı sayı/sıra/kart üretir; dosya sırası seçim sırasına ya da ad sırasının dışında bir şeye bağlıdır; çoklu dosya birden çok grup açar;
//          başarılı yapıştırmadan sonra textarea dolu kalır; dosya adı sıralaması doğal sayı sırasını bilmez (A10, A2'den önce gelir).
//
// VARSAYIM: Kıyas ölçütü: aynı 120 kelimelik içerik (A01 = üreteç 0..59, B01 = 60..119) yapıştırmayla ve dosyayla ayrı, temiz durumlarda yüklenir;
//           karşılaştırılan: #havuz-sonuc metni, havuz öğelerinin düzleştirilmiş sırası (durum.havuz), kartların kelime sırası, grup sayısı (1).
//           Grup kimliği/zamanı (t) karşılaştırılmaz (zamana bağlı).
// VARSAYIM: Kartların `durum.kelime` sırası alma sırasıdır (havuzdan baştan 10 öğe); havuzda kalan öğeler kalan sırayı korur.
// VARSAYIM: Yapıştırmada textarea değeri doğrudan atanır ve 'input' olayı gönderilir (gerçek klavye yazımı yok); yükleme düğmesi gerçek fare girdisiyle tıklanır.
// VARSAYIM: Dosya adı sıralaması: büyük/küçük harf duyarsız, doğal sayı (A2 < A10) — sözleşmedeki Logic.dosyaSirala tarifi. Birden çok dosya TEK grup olur.
import fx from './havuz-fixture.js';
import { sunucuBaslat, tarayiciBaslat, kontrolYarat, tohumDurum, durumYukle, normMetin } from './chrome-yardimci.mjs';

const K = kontrolYarat('HB2 iki yol: yapıştırma = çoklu dosya (ad sırası)');
const sunucu = await sunucuBaslat();
let tarayici = null; const geciciler = [];
const KOTA = 10;

const havuzDuz = (d) => (d.havuz || []).reduce((a, g) => a.concat(g.o), []);
const beklenen = (bas, adet) => Array.from({ length: adet }, (_, i) => fx.oge(bas + i));

async function temizAc(s) {
  await durumYukle(s, sunucu.url, tohumDurum({}));
  await s.git(sunucu.url + 'index.html#kelime');
  try { await s.bekle(`q('#havuz-yukle') && q('#havuz-dosya')`, { ms: 5000, ad: '#havuz arayüzü' }); }
  catch (e) { K.dur('Kelime ekranında yükleme arayüzü (#havuz-yukle, #havuz-dosya) var', 'Kelime havuzu arayüzü henüz yok: ' + e.message); }
}
const sonucMetni = async (s) => normMetin(await s.calistir(`return q('#havuz-sonuc').textContent`));
const sonucBekle = (s, ad) => s.bekle(`q('#havuz-sonuc') && q('#havuz-sonuc').textContent.trim().length>0`, { ms: 8000, ad });
async function durumOzeti(s) {
  const d = await s.calistir(`return durum()`);
  return { duz: havuzDuz(d), kartlar: d.kelime.map(k => k.en), kartId: d.kelime.map(k => k.id), grup: d.havuz.length, d };
}

await K.calistir(async () => {
  tarayici = await tarayiciBaslat();
  const s = await tarayici.sayfaAc({ genislik: 390, yukseklik: 844, mobil: true });

  // ---- Yol 1: yapıştırma ----
  await temizAc(s);
  const metin = fx.metin(0, 60) + '\n' + fx.metin(60, 60) + '\n';
  await s.calistir(`const t=q('#havuz-metin'); if(!t) throw new Error('#havuz-metin yok'); t.value=${JSON.stringify(metin)}; t.dispatchEvent(new Event('input',{bubbles:true})); return true`);
  await s.dokun('#havuz-yukle');
  try { await sonucBekle(s, 'yapıştırma sonucu'); } catch (e) { K.dur('yapıştırma: #havuz-yukle sonrası #havuz-sonuc dolar', e.message); }
  const sonucP = await sonucMetni(s), P = await durumOzeti(s);
  K.ok('yapıştırma: "120 satır: 120 eklendi, 0 yinelenen, 0 geçersiz · 10 kart bugüne alındı"', /^120 satır: 120 eklendi, 0 yinelenen, 0 geçersiz/.test(sonucP) && /· 10 kart bugüne alındı\.?$/.test(sonucP), sonucP);
  K.ok('yapıştırma: tek grup; havuz 110 (üreteç 10..119 sırasıyla), kart 10 (0..9)', P.grup === 1 && JSON.stringify(P.duz) === JSON.stringify(beklenen(10, 110)) && JSON.stringify(P.kartlar) === JSON.stringify(Array.from({ length: 10 }, (_, i) => fx.en(i))), { grup: P.grup, duz: P.duz.length, kartlar: P.kartlar });
  K.ok('yapıştırma başarılı: textarea boşaldı', (await s.calistir(`return q('#havuz-metin').value`)) === '');
  K.ok('yapıştırma: kota dışında kart yok (kelime sayısı = kota)', P.d.kelime.length === KOTA);

  // ---- Yol 2: çoklu dosya, TERS seçim (B01 önce, A01 sonra) ----
  await temizAc(s);
  const dos = fx.dosyalariYaz([{ ad: 'A01.txt', metin: fx.metin(0, 60) + '\n' }, { ad: 'B01.txt', metin: fx.metin(60, 60) + '\n' }]);
  geciciler.push(dos);
  await fx.dosyaSec(s, '#havuz-dosya', [dos.yollar[1], dos.yollar[0]]);      // seçim sırası: B01, A01
  try { await sonucBekle(s, 'dosya sonucu'); } catch (e) { K.dur('çoklu dosya: seçince #havuz-sonuc dolar', e.message); }
  const sonucD = await sonucMetni(s), D = await durumOzeti(s);
  K.ok('dosya (B01, A01 ters seçildi): sonuç metni yapıştırmayla aynı', sonucD === sonucP, [sonucD, sonucP]);
  K.ok('dosya: ad sırası A01 → B01: havuz öğeleri üreteç 10..119 sırasıyla (durum.havuz)', JSON.stringify(D.duz) === JSON.stringify(P.duz), { ilk: D.duz.slice(0, 2), son: D.duz.slice(-1) });
  K.ok('dosya: alınan 10 kart A01\'in ilk 10 kelimesi (A01 önce)', JSON.stringify(D.kartlar) === JSON.stringify(P.kartlar), D.kartlar);
  K.ok('dosya: kart kimlikleri yapıştırmayla aynı (belirli kimlik h-<anahtar>)', JSON.stringify(D.kartId) === JSON.stringify(P.kartId), D.kartId);
  K.ok('dosya: birden çok dosya TEK yükleme (tek grup)', D.grup === 1, D.grup);

  // ---- Yol 2b: doğal sayı sırası (C2 < C10), seçim C10, C2 ----
  await temizAc(s);
  const nat = fx.dosyalariYaz([{ ad: 'C10.txt', metin: fx.metin(200, 8) + '\n' }, { ad: 'C2.txt', metin: fx.metin(300, 8) + '\n' }]);
  geciciler.push(nat);
  await fx.dosyaSec(s, '#havuz-dosya', [nat.yollar[0], nat.yollar[1]]);      // seçim sırası: C10, C2
  try { await sonucBekle(s, 'doğal sıra sonucu'); } catch (e) { K.dur('doğal sıra: #havuz-sonuc dolar', e.message); }
  const N = await durumOzeti(s);
  const bek = beklenen(300, 8).concat(beklenen(200, 8));                       // C2 önce, sonra C10
  K.ok('dosya adı doğal sıralanır: C2 önce, C10 sonra (kartlar ilk 10, havuz kalan 6)', JSON.stringify(N.kartlar) === JSON.stringify(bek.slice(0, 10).map(x => x.split('\t')[0])) && JSON.stringify(N.duz) === JSON.stringify(bek.slice(10)), { kartlar: N.kartlar, havuz: N.duz.length });

  // ---- Yol 2c: aynı dosyaları ters yükleme sırası yine aynı sonuç; küçük/büyük harf ----
  await temizAc(s);
  const kb = fx.dosyalariYaz([{ ad: 'b.txt', metin: fx.metin(500, 6) + '\n' }, { ad: 'A.txt', metin: fx.metin(400, 6) + '\n' }]);
  geciciler.push(kb);
  await fx.dosyaSec(s, '#havuz-dosya', [kb.yollar[0], kb.yollar[1]]);          // seçim sırası: b.txt, A.txt
  try { await sonucBekle(s, 'harf duyarsız sıra sonucu'); } catch (e) { K.dur('harf duyarsız sıra: #havuz-sonuc dolar', e.message); }
  const H = await durumOzeti(s);
  const bekH = beklenen(400, 6).concat(beklenen(500, 6));                      // A.txt, b.txt
  K.ok('dosya adı büyük/küçük harf duyarsız sıralanır: A.txt önce, b.txt sonra', JSON.stringify(H.kartlar.concat(H.duz.map(x => x.split('\t')[0]))) === JSON.stringify(bekH.map(x => x.split('\t')[0])), H.kartlar);

  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { geciciler.forEach(g => g.sil()); if (tarayici) await tarayici.kapat(); sunucu.kapat(); });
