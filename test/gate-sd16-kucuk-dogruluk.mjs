// KAPI SD16 Küçük doğruluklar (Paket F 4. tur, madde 3), gerçek headless Chrome (1-4), kaynak/dosya taraması (5-6), 390×844, GERÇEK dokunuşlar (CDP).
// Kural: (1) boş bankada `#soru?ac=ekle` liste metni "Yukarıdaki düğmeyle" der, "Aşağıdaki" demez (düğme listenin üstünde);
//   (2) Kâğıttan çözdüm'deki "Basılı test çözdüysen…" bağlantısına dokununca Süreli test + Basılı test katı AÇIK ve #sb-cevap ("Kâğıttaki cevaplarımı gir" bloğu) görünüm alanında (kaydırılmış);
//   (3) `.sd-alt > summary::before` hesaplanmış content değeri ALT-METİN biçiminde (`"▸" / ""`): ekran okuyucuya okunmaz;
//   (4) Yedekle ve taşı: "Yedek al", "Yedekten yükle" (başarı), dosya seçmeden yükle ve geçersiz dosya (hata) iletilerinde /paket|dışa aktar|içe aktar/i YOK (metin sabitlenmez, yokluk sınanır);
//   (5) soru-akis.js rapor metninde "doğrulama ekranında" YOK (kaynak taraması); (6) README.md "Soru çöz" anlatımı "Hemen çöz", "Süreli test", "Soru bankam" adlarını içerir ve eski akışı (Hızlı çöz, Kâğıttan girdim, "Ne yapmak istiyorsun", karar kartı, altı kapalı bölüm) anlatmaz.
// İhlalde gözlenen: "Aşağıdaki düğmeyle" (düğme artık üstte), bağlantı katı açar ama #sb-cevap ekran dışında, kat işareti düz content ("▸" ekran okuyucuya okunur), "Paket hazır/Paketi içe aktarılamadı" iletileri, rapor "doğrulama ekranında", README eski karar kartı akışı.
// Çalıştır: node test/gate-sd16-kucuk-dogruluk.mjs
// VARSAYIM (3): Chrome `getComputedStyle(el,'::before').content` alt-metinli değeri `"▸" / ""` biçiminde döndürür; kapı /^"[^"]*"\s*\/\s*"[^"]*"$/ arar (alt-metin kısmı boş ya da dolu olabilir, ama düz content değil). Tarayıcı bu biçimi döndürmezse kapı FAIL yazar ve ölçülen dize hata ayrıntısındadır.
// VARSAYIM (4): iletiler Türkçe küçük harfe çevrilerek (İ → i) taranır; #sb-paket-sonuc'tan okunur; "…" ile biten geçici ileti beklenir, son ileti ölçülür. Geçerli yedek `window.__soru.sonPaket` ("Yedek al" sonrası) JSON'u; geçersiz dosya düz metindir.
// VARSAYIM (6): README'de Soru çöz anlatımı "Soru çöz" geçen satırlardır; "Test çöz" yasaklanmaz (Deneme sekmesinde ayrı bir düğme olarak kalır).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { kur, NF, sleep, pencerede } from './netlik2-yardimci.mjs';
import { kontrolYarat, KOK } from './chrome-yardimci.mjs';
import { hashAc, acDolu, acBos, dokun, dosyaSec, isaretle } from './sd-yardimci.mjs';

const K = kontrolYarat('SD16 Küçük doğruluklar');
let o = null;
const YASAK_RE = /paket|dışa aktar|içe aktar/;
const yasakVar = (m) => YASAK_RE.test(String(m || '').toLocaleLowerCase('tr')); // 'İçe aktarıldı' büyük İ ile /i'ye takılmaz: Türkçe küçük harfe çevrilir
const sonucOku = (s) => s.calistir(`const e=document.querySelector('#sb-paket-sonuc'); return e?e.textContent.replace(/\\s+/g,' ').trim():null;`);
async function sonucBekle(s, ms = 20000) {
  const son = Date.now() + ms; let m = null;
  while (Date.now() < son) { m = await sonucOku(s); if (m && !/…$/.test(m)) return m; await sleep(250); }
  return m;
}
await K.calistir(async () => {
  o = await kur();
  const s = o.s;

  // (1) boş banka
  await acBos(o, hashAc('ekle')); await sleep(500);
  const bos = (await s.calistir(NF.ARAC + `const k=q('#sd-ekle'); return k?norm(k.innerText):'';`)) || '';
  K.ok('(1) boş bankada liste metni "Yukarıdaki düğmeyle" der', /yukarıdaki düğmeyle/i.test(bos), bos.slice(0, 250));
  K.ok('(1) boş bankada liste metni "Aşağıdaki" demez', !/aşağıdaki/i.test(bos), bos.slice(0, 250));

  // (2) Basılı test bağlantısı
  await acDolu(o, hashAc('kagit')); await sleep(400);
  const bag = await s.calistir(NF.ARAC + `qa('[data-kapi-dugme]').forEach(x=>x.removeAttribute('data-kapi-dugme')); const l=qa('a[href]',q('#sd-ekran')).filter(gor).find(a=>/basılı test/i.test(norm(a.textContent))); if(!l) return false; l.setAttribute('data-kapi-dugme','1'); return true;`);
  K.ok('(2) Kâğıttan çözdüm ekranında "Basılı test…" bağlantısı var', bag === true);
  if (bag) {
    try { await dokun(s, '[data-kapi-dugme]'); } catch (e) { K.ok('(2) bağlantıya dokunulabilir', false, String(e.message)); }
    await sleep(800);
    const d = await s.calistir(NF.ARAC + `const d=q('#sd-basili'); return {hash:decodeURIComponent(location.hash), test:gor(q('#sd-test')), acik:d?d.open:null, cevap:gor(q('#sb-cevap'))};`);
    K.ok('(2) Süreli test ekranı açıldı ve Basılı test katı AÇIK', d.hash === hashAc('test') && d.test === true && d.acik === true, d);
    K.ok('(2) #sb-cevap ("Kâğıttaki cevaplarımı gir" bloğu) görünür ve görünüm alanında (kaydırılmış)', d.cevap === true && (await pencerede(s, '#sb-cevap')), { d, kaydirma: await s.calistir(`return window.scrollY;`) });
  } else K.ok('(2) #sb-cevap görünüm alanında (bağlantı yok)', false);

  // (3) açılır işareti alt-metin biçiminde
  await acDolu(o, hashAc('ekle')); await sleep(400);
  const c = await s.calistir(`const sm=document.querySelector('.sd-alt > summary'); return sm?getComputedStyle(sm,'::before').content:null;`);
  K.ok(`(3) .sd-alt > summary::before content alt-metin biçiminde (ölçülen: ${c})`, typeof c === 'string' && /^"[^"]*"\s*\/\s*"[^"]*"$/.test(c), c);

  // (4) Yedekle ve taşı iletileri
  await s.calistir(NF.ARAC + `qa('[data-kapi-dugme]').forEach(x=>x.removeAttribute('data-kapi-dugme')); const d=q('#sd-paket-ac'); if(d){ d.querySelector(':scope > summary').setAttribute('data-kapi-dugme','1'); } return !!d;`);
  try { await dokun(s, '[data-kapi-dugme]'); } catch (e) { K.ok('(4) "Yedekle ve taşı" katı açılabilir', false, String(e.message)); }
  await sleep(300);
  // dosya seçmeden yükle
  try { await dokun(s, '#sb-paket-ice'); } catch (e) { K.ok('(4) "Yedekten yükle" dokunulabilir', false, String(e.message)); }
  let m = await sonucBekle(s, 5000);
  K.ok(`(4) dosya seçmeden yükle iletisinde paket/dışa aktar/içe aktar yok (ileti: ${m})`, !!m && !yasakVar(m), m);
  // Yedek al
  try { await dokun(s, '#sb-paket-disa'); } catch (e) { K.ok('(4) "Yedek al" dokunulabilir', false, String(e.message)); }
  m = await sonucBekle(s);
  K.ok(`(4) "Yedek al" sonrası iletide paket/dışa aktar/içe aktar yok (ileti: ${m})`, !!m && !yasakVar(m), m);
  // geçerli yedeği yükle
  const json = await s.calistir(`return window.__soru&&window.__soru.sonPaket?JSON.stringify(window.__soru.sonPaket):null;`);
  const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'sd16-'));
  if (json) {
    const yol = path.join(dizin, 'yedek.json'); fs.writeFileSync(yol, json);
    await dosyaSec(s, '#sb-paket-dosya', yol); await sleep(300);
    try { await dokun(s, '#sb-paket-ice'); } catch (e) { K.ok('(4) "Yedekten yükle" dokunulabilir (dosya seçili)', false, String(e.message)); }
    m = await sonucBekle(s);
    K.ok(`(4) "Yedekten yükle" sonrası iletide paket/dışa aktar/içe aktar yok (ileti: ${m})`, !!m && !yasakVar(m), m);
  } else K.ok('(4) "Yedekten yükle" sonrası ileti (yedek üretilemediği için sınanamadı)', false);
  // geçersiz dosya
  const bozuk = path.join(dizin, 'bozuk.json'); fs.writeFileSync(bozuk, 'bu bir yedek degil');
  await dosyaSec(s, '#sb-paket-dosya', bozuk); await sleep(300);
  try { await dokun(s, '#sb-paket-ice'); } catch (e) { K.ok('(4) geçersiz dosyayla "Yedekten yükle" dokunulabilir', false, String(e.message)); }
  m = await sonucBekle(s);
  K.ok(`(4) geçersiz dosya hata iletisinde paket/dışa aktar/içe aktar yok (ileti: ${m})`, !!m && !yasakVar(m), m);
  try { fs.rmSync(dizin, { recursive: true, force: true }); } catch { }

  // (5) soru-akis.js raporu
  const akis = fs.readFileSync(path.join(KOK, 'soru-akis.js'), 'utf8');
  K.ok('(5) soru-akis.js rapor metninde "doğrulama ekranında" yok (kaynak taraması)', !/doğrulama ekranında/i.test(akis), (akis.match(/.{0,60}doğrulama ekranında.{0,20}/i) || [''])[0]);

  // (6) README
  const readme = fs.readFileSync(path.join(KOK, 'README.md'), 'utf8');
  const satirlar = readme.split(/\r?\n/).filter((l) => /Soru çöz/.test(l)).join('\n');
  K.ok('(6) README Soru çöz anlatımı "Hemen çöz", "Süreli test" ve "Soru bankam" adlarını içerir', /Hemen çöz/.test(satirlar) && /Süreli test/.test(satirlar) && /Soru bankam/.test(satirlar), { hemen: /Hemen çöz/.test(satirlar), sureli: /Süreli test/.test(satirlar), bankam: /Soru bankam/.test(satirlar) });
  const eski = readme.match(/Hızlı çöz|Kâğıttan girdim|Ne yapmak istiyorsun|karar kart|altı kapalı/gi) || [];
  K.ok(`(6) README eski akışı anlatmaz (bulunan: ${[...new Set(eski)].join(', ') || 'yok'})`, eski.length === 0, eski);
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
