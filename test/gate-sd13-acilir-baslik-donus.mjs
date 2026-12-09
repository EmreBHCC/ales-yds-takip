// KAPI SD13 Açılır başlık işareti ve dönüş bağları (Paket F 2. tur, madde 6+7), gerçek headless Chrome, GERÇEK dokunuşlar (CDP), 390×844.
// Kural 6: bölüm içindeki her `.sd-alt > summary` (Basılı test, Yedekle ve taşı, Daha fazla seçenek) görünür bir açılır işareti taşır (▸/▾ metin ya da ::before/::after içeriği ya da çizilen list-item işareti);
//   Süreli test ekranında en az 2 (Basılı test + Daha fazla seçenek), Soru bankam ekranında en az 1 (Yedekle ve taşı) `.sd-alt` vardır.
// Kural 7: (a) test sonucundaki "Yeni test" (#st-yeni) `#soru?ac=test`'e gider; (b) PDF ekranındaki "← Soru çöz" (#pdf-geri) `#soru?ac=test`'e gider;
//   (c) BOŞ bankada `#soru?ac=test` ve `#soru?konu=Tenses` ile gelen kullanıcı açılışta (bölüm ekranı değil) "Test için önce soru ekle" tek satırını görür (aynı açılışta PDF ya da resim seç düğmesi #sc-ekle de var).
// İhlalde gözlenen: açılır başlıklarda işaret yok (summary display:flex marker'ı siler), "Yeni test" ve PDF geri bağı açılışa (#soru) gider, boş bankada ?ac=test sessizce açılış gösterir.
// Çalıştır: node test/gate-sd13-acilir-baslik-donus.mjs
// VARSAYIM: açılır işareti ölçüsü bilgisayarlıdır (hesaplanmış stil): özet metninde ▸▾▶▼►, ya da ::before/::after content, ya da display:list-item + list-style-type≠none. Görsel doğrulama SD8 görüntüleriyle.
// VARSAYIM: "tek satır" = "Test için önce soru ekle" metni açılışın görünür metninde geçer, taşıyan öğe etkileşimli çocuk içermez ve 80 karakterden kısadır; metin SABİT sayılır (sözleşme tırnaklı yazar), büyük/küçük harf duyarsız.
// VARSAYIM: test sonucu NF.testCoz akışıyla (20 soru, gerçek dokunuş) üretilir; #pdf-geri adresi #soru-pdf rotasında (hazır PDF testi olmasa da) okunur.
import { kur, NF, sleep, tikla, alanDoldur, detayAc, ac } from './netlik2-yardimci.mjs';
import { kontrolYarat } from './chrome-yardimci.mjs';
import { hashAc, acDolu, acBos } from './sd-yardimci.mjs';

const K = kontrolYarat('SD13 Açılır başlık işareti ve dönüş bağları');
let o = null;
const ISARET_JS = NF.ARAC + `
const k=q('#sd-ekran'); if(!k) return null;
const l=qa('.sd-alt > summary',k);
return l.map(sm=>{ const cs=getComputedStyle(sm); const txt=norm(sm.textContent); let nasil=null;
  if(/[▸▾▶▼►◂◀▴▲⏵⏷›⌄]/.test(txt)) nasil='metin';
  for(const ps of ['::before','::after']){ if(nasil) break; const c=getComputedStyle(sm,ps).content; if(c&&c!=='none'&&c!=='normal'&&c!=='""'&&c!=="''") nasil=ps+' '+c; }
  if(!nasil&&cs.display==='list-item'&&cs.listStyleType!=='none') nasil='marker';
  return {ozet:txt.slice(0,40), nasil, display:cs.display, liste:cs.listStyleType}; });`;

await K.calistir(async () => {
  o = await kur();
  const s = o.s;

  // ---- madde 6: açılır işareti
  for (const [bolum, en_az] of [['test', 2], ['ekle', 1]]) {
    await acDolu(o, hashAc(bolum)); await sleep(300);
    const l = await s.calistir(ISARET_JS);
    K.ok(`${bolum} ekranı: en az ${en_az} açılır başlık (.sd-alt > summary) var (şimdi ${l.length}: ${l.map((x) => x.ozet).join(' | ')})`, l.length >= en_az, l);
    for (const x of l) K.ok(`${bolum} ekranı: "${x.ozet}" açılır işareti taşır (${x.nasil || 'işaret yok; display ' + x.display + ', list-style ' + x.liste})`, !!x.nasil, x);
  }

  // ---- madde 7a: test sonucundaki "Yeni test"
  let sonucVar = false;
  try { await NF.testCoz(s, { tikla, alanDoldur, detayAc }, o.url, { sayi: 20, dogru: 14, yanlis: 4, sinavId: 'S2' }); sonucVar = true; } catch (e) { K.ok('test çözülüp sonuç ekranına gelindi', false, String(e.message)); }
  if (sonucVar) {
    const h = await s.calistir(`const a=document.querySelector('#st-yeni'); return a?decodeURIComponent(a.getAttribute('href')):null;`);
    K.ok(`test sonucundaki "Yeni test" #soru?ac=test'e gider (şimdi ${h})`, h === hashAc('test'), h);
    // dokununca Süreli test formu açılır
    if (h) { try { await tikla(s, '#st-yeni'); await sleep(700); const d = await s.calistir(NF.ARAC + `return {hash:decodeURIComponent(location.hash), form:gor(q('#sb-test-baslat'))};`); K.ok('"Yeni test"e dokununca Süreli test formu (Testi başlat) görünür', d.form === true, d); } catch (e) { K.ok('"Yeni test"e dokunulabilir', false, String(e.message)); } }
  }

  // ---- madde 7b: PDF ekranı geri bağı
  await acDolu(o, '#bugun');
  await s.git(o.url + 'index.html#soru-pdf');
  try { await s.bekle(`q('#pdf-geri')`, { ms: 8000, ad: '#pdf-geri' }); const h = await s.calistir(`return decodeURIComponent(q('#pdf-geri').getAttribute('href'));`); K.ok(`PDF ekranındaki "← Soru çöz" #soru?ac=test'e gider (şimdi ${h})`, h === hashAc('test'), h); }
  catch (e) { K.ok('#soru-pdf ekranında #pdf-geri var', false, String(e.message)); }

  // ---- madde 7c: boş banka, ?ac=test ve ?konu=
  for (const hash of [hashAc('test'), '#soru?konu=Tenses']) {
    await acBos(o, hash); await sleep(500);
    const r = await s.calistir(NF.ARAC + `const ana=q('#ana'); const m=norm(ana.innerText); const e=qa('*',ana).filter(x=>gor(x)&&/test için önce soru ekle/i.test(norm(x.textContent))&&![...x.children].some(c=>/test için önce soru ekle/i.test(norm(c.textContent)))).pop();
      return {var:/test için önce soru ekle/i.test(m), kisa:!!e&&norm(e.textContent).length<80, etkilesimsiz:!!e&&!e.querySelector('button,a[href],input,select'), bolum:gor(q('#sd-ekran')), karar:gor(q('#soru-karar')), ekle:gor(q('#sc-ekle')), metin:m.slice(0,160)};`);
    K.ok(`boş banka ${hash}: açılışta "Test için önce soru ekle" görünür`, r.var === true, r);
    K.ok(`boş banka ${hash}: tek kısa satır (80 karakterden kısa, etkileşimsiz), bölüm ekranı değil, #sc-ekle de var`, r.kisa && r.etkilesimsiz && r.bolum === false && r.karar === true && r.ekle === true, r);
  }
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
