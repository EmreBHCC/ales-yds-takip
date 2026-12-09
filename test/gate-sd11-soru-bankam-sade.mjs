// KAPI SD11 Soru bankam sade (Paket F 2. tur, madde 4), gerçek headless Chrome, GERÇEK dokunuşlar/dosya seçimi (CDP), 390×844.
// Kural: `#soru?ac=ekle` (dolu banka): (1) sıra (karar değişikliği 12-09): tek satır özet, hemen altında "PDF ya da resim seç" düğmesi, onun ALTINDA sınav listesi; düğme ilk ekranda kaydırmadan görünür (390×844 ve 360×640, 3 sınavlık banka); (2) dosya SEÇİLENE kadar sınav adı/tür/beklenen sayı/dil alanları
//   (#sb-ad, #sb-tur, #sb-beklenen, #sb-dil, #sb-ocr-zorla) görünmez, bölümde görünür form alanı 0; dosya seçilince sınav adı/tür/beklenen/dil görünür; (3) görünür metinde OCR/"metin katmanı"/tohum yok,
//   dil alanı "Taranmış sayfanın dili", yeniden okuma onayı "Metni resimden yeniden oku" der; (4) özet satırı sıfır parçaları atar (0 taslak / 0 deneme / 0 onaylı yok; "N soru" ile başlar);
//   (5) sınav satırı düğmeleri aynı kalır: her sınav için Kontrol et ve onayla / Cevapları gir (anahtar) / Sil.
// İhlalde gözlenen: açılır açılmaz 5 alan (sınav adı, tür, beklenen, OCR dili, "metin katmanı olsa da her sayfayı OCR ile oku") PDF seç düğmesi sınav listesinin ALTINDA (3 sınavda y≈345 değil ≈1150 px, ilk ekranın çok altı), özet "240 soru · 240 onaylı · 0 taslak · 0 deneme".
// Çalıştır: node test/gate-sd11-soru-bankam-sade.mjs
// VARSAYIM: özet satırı = bölümdeki ilk yaprak öğe, metni /^\d+ soru/; sıra ölçüsü belge koordinatında üst kenar: özet < "PDF ya da resim seç" < ilk "Kontrol et ve onayla"; "ilk ekranda" = düğmenin alt kenarı (belge koordinatı, kaydırma 0) <= görünüm yüksekliği (844 ve 640).
// VARSAYIM: "Taranmış sayfanın dili" ve "Metni resimden yeniden oku" sözleşmedeki yeni etiketlerdir (regex /taranmış sayfa/i, /resimden yeniden oku/i); dosya seçimi gerçek PNG ile #sb-dosya'ya DOM.setFileInputFiles.
// VARSAYIM: "tek düğme" = görünür etkileşimli öğeler arasında dosya seçici düğmesi dosya seçilene kadar tek "birincil" (.ana) düğmedir ve görünür form alanı 0.
import { kur, NF, sleep, pencerede } from './netlik2-yardimci.mjs';
import { kontrolYarat } from './chrome-yardimci.mjs';
import { ALANLAR_JS, acDolu, dosyaSec, ornekPng } from './sd-yardimci.mjs';

const K = kontrolYarat('SD11 Soru bankam sade: özet+liste üstte, alanlar dosya seçilince');
let o = null;
const ALANLAR = ['sb-ad', 'sb-tur', 'sb-beklenen', 'sb-dil', 'sb-ocr-zorla'];
const SIRA_JS = NF.ARAC + `
const k=q('#sd-ekle'); if(!k) return null;
const secBtn=qa('button',k).filter(gor).find(b=>/PDF ya da resim seç/i.test(norm(b.textContent)));
const ozet=qa('*',k).filter(e=>gor(e)&&!e.children.length&&/^\\d+ soru\\b/.test(norm(e.textContent)))[0];
const kontrol=qa('button',k).filter(gor).filter(b=>/Kontrol et ve onayla/i.test(norm(b.textContent)));
const cevap=qa('button',k).filter(gor).filter(b=>/cevapları gir/i.test(norm(b.textContent)));
const sil=qa('button',k).filter(gor).filter(b=>norm(b.textContent)==='Sil');
return {sec:secBtn?ust(secBtn):null, secAlt:secBtn?Math.round(secBtn.getBoundingClientRect().bottom+window.scrollY):null, ic:innerHeight, ozet:ozet?ust(ozet):null, ozetMetin:ozet?norm(ozet.textContent):null, kontrolIlk:kontrol.length?Math.min(...kontrol.map(ust)):null, kontrol:kontrol.length, cevap:cevap.length, sil:sil.length,
  ana:qa('.ana',k).filter(gor).map(e=>norm(e.textContent).slice(0,30)), metin:norm(k.innerText)};`;
const ETIKET_JS = NF.ARAC + `const k=q('#sd-ekle'); const t=(i)=>{ const e=q('#'+i); if(!e) return ''; const l=q('label[for='+i+']')||e.closest('label'); return norm((l||e.parentElement).textContent); }; return {dil:t('sb-dil'), ocr:t('sb-ocr-zorla'), metin:norm(k.innerText)};`;
const JARGON = /OCR|metin katmanı|tohum/i;

await K.calistir(async () => {
  o = await kur();
  const s = o.s;
  await acDolu(o, '#soru?ac=ekle'); await sleep(400);
  const r = await s.calistir(SIRA_JS);
  K.ok('"PDF ya da resim seç" düğmesi görünür', r.sec !== null, r);
  K.ok(`sıra: banka özeti "PDF ya da resim seç" düğmesinin üstünde (özet ${r.ozet}px, düğme ${r.sec}px)`, r.ozet !== null && r.sec !== null && r.ozet < r.sec, r);
  K.ok(`sıra: sınav listesi düğmenin ALTINDA (düğme ${r.sec}px, ilk "Kontrol et ve onayla" ${r.kontrolIlk}px)`, r.kontrolIlk !== null && r.sec !== null && r.sec < r.kontrolIlk, r);
  K.ok(`"PDF ya da resim seç" ilk ekranda kaydırmadan görünür, 390×844 (alt kenar ${r.secAlt}px <= ${r.ic}px)`, r.secAlt !== null && r.secAlt <= r.ic, r);
  const alan = await s.calistir(ALANLAR_JS('#sd-ekle'));
  K.ok(`dosya seçilmeden görünür form alanı 0 (şimdi ${alan.length}: ${alan.join(', ')})`, alan.length === 0, alan);
  const gor = await s.calistir(NF.ARAC + `return ${JSON.stringify(ALANLAR)}.filter(i=>gor(q('#'+i)));`);
  K.ok(`sınav adı/tür/beklenen/dil alanları dosya seçilene kadar gizli (görünen: ${gor.join(', ') || 'yok'})`, gor.length === 0, gor);
  K.ok(`açılış görünür metninde OCR / "metin katmanı" / tohum yok (${(r.metin.match(new RegExp(JARGON.source, 'gi')) || []).join(', ') || 'temiz'})`, !JARGON.test(r.metin), r.metin.slice(0, 300));
  K.ok(`özet satırı "N soru" ile başlar ve sıfır parça taşımaz (özet: ${r.ozetMetin})`, !!r.ozetMetin && /^\d+ soru/.test(r.ozetMetin) && !/\b0 (taslak|deneme|onaylı)\b/i.test(r.ozetMetin), r.ozetMetin);
  K.ok(`sınav satırı düğmeleri aynı: 3 sınav için Kontrol et ve onayla ${r.kontrol}, Cevapları gir ${r.cevap}, Sil ${r.sil} (her biri 3)`, r.kontrol === 3 && r.cevap === 3 && r.sil === 3, r);

  // 360×640: düğme yine ilk ekranda
  const o2 = await kur(360, 640);
  try {
    await acDolu(o2, '#soru?ac=ekle'); await sleep(400);
    const r2 = await o2.s.calistir(SIRA_JS);
    K.ok(`"PDF ya da resim seç" ilk ekranda kaydırmadan görünür, 360×640 (alt kenar ${r2.secAlt}px <= ${r2.ic}px)`, r2.secAlt !== null && r2.secAlt <= r2.ic, r2);
  } finally { await o2.kapat(); }

  // dosya seç → alanlar açılır
  let secildi = false;
  try { await dosyaSec(s, '#sb-dosya', ornekPng()); secildi = true; } catch (e) { K.ok('#sb-dosya\'ya dosya seçilebildi', false, String(e.message)); }
  if (secildi) {
    await sleep(1500);
    const g2 = await s.calistir(NF.ARAC + `return ${JSON.stringify(ALANLAR)}.filter(i=>gor(q('#'+i)));`);
    K.ok(`dosya seçilince sınav adı, tür, beklenen sayı ve dil alanları görünür (görünen: ${g2.join(', ')})`, ['sb-ad', 'sb-tur', 'sb-beklenen', 'sb-dil'].every((i) => g2.includes(i)), g2);
    const e = await s.calistir(ETIKET_JS);
    K.ok(`dil alanı "Taranmış sayfanın dili" der (etiket: ${e.dil})`, /taranmış sayfa/i.test(e.dil), e.dil);
    K.ok(`yeniden okuma onayı "Metni resimden yeniden oku" der (etiket: ${e.ocr})`, /resimden yeniden oku/i.test(e.ocr), e.ocr);
    K.ok(`dosya seçilince de görünür metinde OCR / "metin katmanı" yok (${(e.metin.match(new RegExp(JARGON.source, 'gi')) || []).join(', ') || 'temiz'})`, !JARGON.test(e.metin), e.metin.slice(0, 300));
  } else { for (const a of ['alanlar açılır', 'dil etiketi', 'yeniden okuma etiketi', 'dosya sonrası jargon']) K.ok(`dosya seçilince ${a} (dosya seçilemediği için sınanamadı)`, false); }
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
