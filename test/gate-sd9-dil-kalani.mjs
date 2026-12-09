// KAPI SD9 Dil kalanı (Paket F 2. tur, madde 5), gerçek headless Chrome, GERÇEK dokunuşlar (CDP), 390×844, dolu banka.
// Kural: (1) dört bölüm ekranında (test, ekle, kagit, gecmis; katlar kapalıyken) görünür metinde /OCR|tohum|dışa aktar|içe aktar|doğrulama/i YOK;
//   (2) Soru bankam'da bir sınavın "Kontrol et ve onayla"sına basınca başlık "Kontrol: <sınav>" der ("Doğrulama:" değil); (3) satırdaki anahtar düğmesi "Doğru cevapları gir (anahtar)" der, yalın "Cevapları gir" yok;
//   (4) Yedekle ve taşı katı açılınca "Yedek al" ve "Yedekten yükle" DÜĞMELERİ var, düğme/etiket metninde dışa/içe aktar yok (açıklama cümlesi sınanmaz); (5) Süreli test > Basılı test katı açılınca "Cevap yükle" yok, "Kâğıttaki cevaplarımı gir" var;
//   (6) Kâğıttan çözdüm ekranında "Basılı test…" bağlantısı var, `#soru?ac=test` adresine gider ve Basılı test katı AÇIK gelir.
// İhlalde gözlenen: "OCR dili", "Metin katmanı…", "dışa aktar" notu görünür metinde; "Doğrulama: <sınav>", "Cevapları gir", "Cevap yükle", "Paketi dışa aktar" eski adlarıyla.
// Çalıştır: node test/gate-sd9-dil-kalani.mjs
// VARSAYIM: etiket yeniden adlandırması sözleşme madde 5'in teslimidir, bu yüzden bu kapıda regex'le (tam metin değil) sabitlenir: /^Kontrol:/, /doğru cevapları gir/i, /yedek al/i, /yedekten yükle/i, /kâğıttaki cevaplarımı gir/i.
// VARSAYIM: "görünür metin" = #sd-ekran.innerText (kapalı <details> içeriği dışarıda); Basılı test katı #sd-basili, Yedekle ve taşı katı #sd-paket-ac (app.js kimlikleri); bulunamazsa özet metniyle aranır.
import { kur, NF, sleep, gorunurMetin } from './netlik2-yardimci.mjs';
import { kontrolYarat } from './chrome-yardimci.mjs';
import { BOLUMLER, hashAc, acDolu, dokun } from './sd-yardimci.mjs';

const K = kontrolYarat('SD9 Dil kalanı: jargon bölüm ekranlarında yok, yeni adlar');
let o = null;
const JARGON = /OCR|tohum|dışa aktar|içe aktar|doğrulama/i;
const gor = (m) => (m.match(new RegExp(JARGON.source, 'gi')) || []).map((x) => x.toLowerCase());
/* Özet metnine göre kapalı katı bulup özetini işaretler; dönüş: bulundu mu. */
const KAT_ISARETLE_JS = (re, kimlik) => NF.ARAC + `qa('[data-kapi-ozet]').forEach(x=>x.removeAttribute('data-kapi-ozet')); let d=q(${JSON.stringify(kimlik)}); if(!d){ d=qa('details').find(x=>${re}.test(norm((x.querySelector(':scope > summary')||{}).textContent))); } if(!d) return false; const sm=d.querySelector(':scope > summary'); if(!sm) return false; if(d.open) return 'acik'; sm.setAttribute('data-kapi-ozet','1'); return true;`;
async function katAc(s, re, kimlik) {
  const r = await s.calistir(KAT_ISARETLE_JS(re, kimlik));
  if (r === true) { await dokun(s, '[data-kapi-ozet]'); await sleep(300); }
  return r !== false;
}
await K.calistir(async () => {
  o = await kur();
  const s = o.s;
  for (const b of Object.keys(BOLUMLER)) {
    await acDolu(o, hashAc(b)); await sleep(300);
    const m = (await gorunurMetin(s, '#sd-ekran')) || '';
    const g = gor(m);
    K.ok(`bölüm "${b}": görünür metinde OCR/tohum/dışa aktar/içe aktar/doğrulama yok${g.length ? ' (bulundu: ' + [...new Set(g)].join(', ') + ')' : ''}`, m.length > 0 && g.length === 0, m.slice(0, 200));
  }

  // Soru bankam: Kontrol başlığı ve anahtar düğmesi
  await acDolu(o, hashAc('ekle')); await sleep(300);
  const satir = await s.calistir(NF.ARAC + `const k=q('#sd-ekle'); const b=qa('button',k).filter(gor); return {anahtar:b.filter(x=>/cevapları gir/i.test(norm(x.textContent))).map(x=>norm(x.textContent)), kontrol:b.filter(x=>/Kontrol et ve onayla/i.test(norm(x.textContent))).length};`);
  K.ok(`satırlarda anahtar düğmesi "Doğru cevapları gir (anahtar)" der, yalın "Cevapları gir" yok (şimdi: ${[...new Set(satir.anahtar)].join(' | ')})`, satir.anahtar.length > 0 && satir.anahtar.every((t) => /doğru cevapları gir/i.test(t)), satir);
  if (satir.kontrol) {
    await s.calistir(NF.ARAC + `qa('[data-kapi-ozet]').forEach(x=>x.removeAttribute('data-kapi-ozet')); const b=qa('button',q('#sd-ekle')).filter(gor).find(x=>/Kontrol et ve onayla/i.test(norm(x.textContent))); b.setAttribute('data-kapi-ozet','1'); return true;`);
    try { await dokun(s, '[data-kapi-ozet]'); } catch (e) { K.ok('"Kontrol et ve onayla"ya dokunulabilir', false, String(e.message)); }
    await sleep(500);
    const bas = await s.calistir(NF.ARAC + `return qa('h1,h2,h3,h4',q('#ana')).filter(gor).map(e=>norm(e.textContent));`);
    K.ok(`kontrol ekranı başlığı "Kontrol: <sınav>" der, "Doğrulama:" yok (başlıklar: ${bas.join(' | ')})`, bas.some((t) => /^Kontrol:/.test(t)) && !bas.some((t) => /doğrulama/i.test(t)), bas);
  } else K.ok('"Kontrol et ve onayla" düğmesi var', false, satir);

  // Yedekle ve taşı
  await acDolu(o, hashAc('ekle')); await sleep(300);
  const pk = await katAc(s, /yedekle ve taşı/i, '#sd-paket-ac');
  K.ok('"Yedekle ve taşı" katı var', pk);
  const pd = await s.calistir(NF.ARAC + `return qa('button, a[href], label',q('#sd-paket')).filter(gor).map(e=>norm(e.textContent));`);
  K.ok(`Yedekle ve taşı düğmelerinde "Yedek al" ve "Yedekten yükle" var (düğmeler: ${pd.join(' | ')})`, pd.some((x) => /yedek al/i.test(x)) && pd.some((x) => /yedekten yükle/i.test(x)), pd);
  K.ok('Yedekle ve taşı düğmelerinde "dışa aktar / içe aktar" yok', !pd.some((x) => /dışa aktar|içe aktar/i.test(x)), pd);

  // Basılı test
  await acDolu(o, hashAc('test')); await sleep(300);
  const bk = await katAc(s, /basılı test/i, '#sd-basili');
  K.ok('"Basılı test" katı var', bk);
  const bm = (await gorunurMetin(s, '#sd-test')) || '';
  K.ok('Basılı test içinde "Cevap yükle" yok, "Kâğıttaki cevaplarımı gir" var', !/cevap yükle/i.test(bm) && /kâğıttaki cevaplarımı gir/i.test(bm), bm.slice(-300));

  // Kâğıttan çözdüm: Basılı test bağlantısı
  await acDolu(o, hashAc('kagit')); await sleep(300);
  const bag = await s.calistir(NF.ARAC + `const l=qa('a[href]',q('#sd-ekran')).filter(gor).find(a=>/basılı test/i.test(norm(a.textContent))); return l?{href:decodeURIComponent(l.getAttribute('href')),metin:norm(l.textContent)}:null;`);
  K.ok('Kâğıttan çözdüm ekranında "Basılı test…" bağlantısı görünür ve #soru?ac=test adresine gider', !!bag && bag.href === hashAc('test'), bag);
  if (bag) {
    await s.calistir(NF.ARAC + `qa('[data-kapi-ozet]').forEach(x=>x.removeAttribute('data-kapi-ozet')); const l=qa('a[href]',q('#sd-ekran')).filter(gor).find(a=>/basılı test/i.test(norm(a.textContent))); l.setAttribute('data-kapi-ozet','1'); return true;`);
    try { await dokun(s, '[data-kapi-ozet]'); } catch (e) { K.ok('bağlantıya dokunulabilir', false, String(e.message)); }
    await sleep(500);
    const d = await s.calistir(NF.ARAC + `const d=q('#sd-basili')||qa('details').find(x=>/basılı test/i.test(norm((x.querySelector(':scope > summary')||{}).textContent))); return {hash:decodeURIComponent(location.hash), test:gor(q('#sd-test')), acik:d?d.open:null};`);
    K.ok('dokununca Süreli test ekranı açılır ve Basılı test katı AÇIK gelir', d.hash === hashAc('test') && d.test === true && d.acik === true, d);
  } else K.ok('bağlantıya dokununca Basılı test katı açık gelir (bağlantı yok)', false);
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
