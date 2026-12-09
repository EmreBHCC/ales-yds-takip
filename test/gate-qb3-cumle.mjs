// KAPI QB3: Emre'nin cümlesi, adım adım, gerçek headless Chrome'da (390×844, mobil).
// "PDF'i seç, sayfaları seç, sorular çıksın, kontrol edip onayla. Soru modunu aç, karışık gelsin, bir soruda Ayrıldım'a bas, geri dön, aynı soru en başta.
//  Bir test PDF'si hazırla, cevaplarını yükle, sonucu gör."
// Çalıştır: node test/gate-qb3-cumle.mjs
//
// Çıktı biçimi gate-hb* gibi ("ok  "/"FAIL", sonda "SONUÇ: PASS|FAIL"). Gerçek içerik yok: test/soru-pdf-uret.mjs sentetik üretir.
// İHLALDE: sayfa seçici dışarıdaki sayfadan soru çıkarır; Bugün'de "Soru modu" bağlantısı yok; Soru modu kuyruğu sıralı gelir; "Ayrıldım" soruyu cevaplanmış sayar, sayaç/soruKayit değişir
//          ya da soru kuyruğun başından gider; test PDF'si hazırlanmaz ya da kimliği (T-NNNN) yok; cevap yükleme yanlış puan verir ya da aynı testi iki kez sayar.
//
// VARSAYIM: "Sayfaları seç" = son sayfa #sb-son ile dışarıda bırakılır; çıkan soru sayısı = ilk (N−1) sayfadaki sorular (üretecin sayfaSorulari'ndan). Cevap anahtarı #sb-anahtar'a "1-A 2-C ..." (80 numara) yapıştırılır,
//           numarası bankada olmayan girdi yoksayılır (uyarı olabilir); soru cevapları cevapHarfi(no) olur.
// VARSAYIM: "Karışık gelsin" = Soru modu kuyruğu (window.__soru.depo meta/tekli.sira) numara sırasında değildir (tohumlu karışık; 70 soruda eşit olma olasılığı ihmal edilir).
// VARSAYIM: Ayrıldım sonrası "aynı soru en başta" = geri dönünce #sm-soru metni aynı ve meta/tekli.sira[0] aynı; durum.soruKayit (localStorage) ve #sm-sayac Ayrıldım'dan önce/sonra aynı.
// VARSAYIM: Test PDF'si hazırlanınca rota #soru-pdf, #pdf-sayfa görünür, .pdf-baslik içinde T-NNNN ve "10 soru"; 10 .pdf-soru. Yazdır düğmesi #pdf-yazdir sınanmaz (QB4 printToPDF ile sınar).
// VARSAYIM: Cevap yükleme #sbc-test (en yeni üstte) + #sbc-metin + #sbc-uygula; sonuç #sbc-sonuc "N doğru ... N yanlış ... N boş ... puan". İkinci yükleme "güncellendi" der ve soruKayit
//           'sb-'+testId kaydı TEK kalır (soru sayısı üzerine yazılır). YDS puanı sayfadaki Logic.ydsPuan ile hesaplanır (kapı kendi formülünü yazmaz).
import fx from './havuz-fixture.js';
import { sunucuBaslat, tarayiciBaslat, kontrolYarat, tohumDurum, durumYukle, normMetin, soruHazirBekle, soruIceAktar, depoOku, tikla, alanDoldur, detayAc, sleep } from './chrome-yardimci.mjs';
import { SAYFA_G, SAYFA_Y, sentetikDeneme, metinPdfUret, cevapHarfi } from './soru-pdf-uret.mjs';

const K = kontrolYarat('QB3 cümle: PDF seç → sayfa seç → çıkar → onayla → Soru modu → Ayrıldım → test PDF → cevap yükle → sonuç');
const sunucu = await sunucuBaslat();
let tarayici = null, pdf = null;
const EKRAN = { genislik: 390, yukseklik: 844, mobil: true };
const sayiVar = (metin, etiket, n) => new RegExp('(?:(?<![\\d.,])' + n + '\\s*' + etiket + '|' + etiket + '\\s*[:=]?\\s*(?<![\\d.,])' + n + '(?![\\d.,]))', 'i').test(metin);

await K.calistir(async () => {
  tarayici = await tarayiciBaslat();
  const u = await tarayici.sayfaAc({ genislik: SAYFA_G, yukseklik: SAYFA_Y, mobil: false });
  const deneme = sentetikDeneme();
  pdf = await metinPdfUret(u, deneme);
  const N = pdf.sayfaSayisi;
  const bulunanNolar = pdf.sayfaSorulari.slice(0, N - 1).flat();
  const BULUNAN = bulunanNolar.length;

  let s = await tarayici.sayfaAc(EKRAN);
  await durumYukle(s, sunucu.url, tohumDurum({}));
  await s.git(sunucu.url + 'index.html#soru?ac=ekle'); // Paket F: banka paneli Soru bankam bölümünde
  try { await s.bekle(`q('#sb-dosya') && q('#sb-basla')`, { ms: 8000, ad: 'Soru bankası bölümü' }); }
  catch (e) { K.dur('Soru çöz sekmesinde Soru bankası bölümü var', 'Soru bankası arayüzü henüz yok: ' + e.message); }
  await soruHazirBekle(s);

  // ---- "PDF'i seç, sayfaları seç, sorular çıksın" ----
  let rapor;
  try { rapor = await soruIceAktar(s, [pdf.dosya], { ad: 'Sentetik cümle denemesi', tur: 'yds', beklenen: 80, son: N - 1, ms: 120000 }, fx.dosyaSec); }
  catch (e) { K.dur('PDF seç, sayfaları seç, "Soruları çıkar" rapor üretir', e.message); }
  K.ok(`sorular çıktı: rapor "${BULUNAN}/80 soru bulundu" (son sayfa seçici dışı)`, new RegExp('^' + BULUNAN + '/80 soru bulundu').test(rapor), rapor);
  const sinav = (await depoOku(s, 'sinavlar')).find(x => x.ad === 'Sentetik cümle denemesi');
  const sorular = () => depoOku(s, 'sorular');
  let bu = (await sorular()).filter(x => sinav && x.sinav === sinav.id);
  K.ok('dışarıda bırakılan son sayfanın soruları bankaya girmedi', bu.length === BULUNAN && pdf.sayfaSorulari[N - 1].every(n => !bu.some(x => x.no === n)), bu.length);

  // ---- "kontrol edip onayla" ----
  await detayAc(s, '#sb-dogrulama'); // Paket E: doğrulama bölümü <details> içinde; yalnız aç adımı
  K.ok('doğrulama ekranı açık', await s.calistir(`return gorunur(q('#sb-dogrulama'))`));
  const anahtar = Array.from({ length: 80 }, (_, i) => (i + 1) + '-' + cevapHarfi(i + 1)).join(' ');
  await alanDoldur(s, '#sb-anahtar', anahtar);
  await tikla(s, '#sb-anahtar-uygula');
  try { await s.bekle(`q('#sb-anahtar-sonuc') && q('#sb-anahtar-sonuc').textContent.trim().length>0`, { ms: 8000, ad: '#sb-anahtar-sonuc' }); } catch (e) { K.ok('#sb-anahtar-uygula sonuç metni üretir', false, e.message); }
  bu = (await sorular()).filter(x => x.sinav === sinav.id);
  K.ok('cevap anahtarı uygulandı: bulunan her sorunun cevabı doğru harf', bu.every(x => x.cevap === cevapHarfi(x.no)), bu.filter(x => x.cevap !== cevapHarfi(x.no)).map(x => x.no));
  await tikla(s, '#sb-tumunu-onayla');
  try { await s.bekle(`new RegExp('${BULUNAN} soru\\\\s*·\\\\s*${BULUNAN} onaylı').test(q('#sb-ozet').textContent.replace(/\\s+/g,' '))`, { ms: 8000, ad: 'hepsi onaylı' }); K.ok(`tümü onaylandı (#sb-ozet "${BULUNAN} soru · ${BULUNAN} onaylı")`, true); }
  catch (e) { K.ok(`tümü onaylandı (#sb-ozet "${BULUNAN} soru · ${BULUNAN} onaylı")`, false, await s.calistir(`return q('#sb-ozet').textContent`)); }
  await tikla(s, '#sb-dogrulama-kapat');

  // ---- "Soru modunu aç": Bugün'deki bağlantı ----
  await s.calistir(`location.hash='#bugun'; return true`);
  try { await s.bekle(`q('#soru-modu-ac')`, { ms: 6000, ad: 'Bugün: #soru-modu-ac' }); }
  catch (e) { K.dur('Bugün\'de "Soru modu" bağlantısı (#soru-modu-ac) var', e.message); }
  const ac = await s.calistir(`const a=q('#soru-modu-ac'); const b=a.getBoundingClientRect(); return {href:a.getAttribute('href'), metin:a.textContent.trim(), w:b.width, h:b.height, boslukYaninda: !!q('#bosluk-ac')};`);
  K.ok('Bugün: <a id="soru-modu-ac" href="#soru-modu">Soru modu</a>, ≥48 px, Boşluk düğmesinin yanında', ac.href === '#soru-modu' && /Soru modu/i.test(ac.metin) && ac.w >= 47.99 && ac.h >= 47.99 && ac.boslukYaninda, ac);
  await tikla(s, '#soru-modu-ac');
  try { await s.bekle(`location.hash==='#soru-modu' && q('#sm-soru') && q('#sm-soru').textContent.trim().length>0`, { ms: 8000, ad: 'Soru modu açılır, #sm-soru dolu' }); }
  catch (e) { K.dur('Soru modu açılır ve bir soru gösterir', e.message); }
  K.ok('Soru modunda sekme çubuğu/oyun katmanı kapalı (tam ekran rota)', await s.calistir(`return !gorunur(q('#nav')) && !gorunur(q('#oyuncu'))`));

  // ---- "karışık gelsin" ----
  const tekli = async () => (await depoOku(s, 'meta')).find(x => x.id === 'tekli');
  let t0 = await tekli();
  K.ok(`kuyruk kuruldu: ${BULUNAN} soru`, !!t0 && t0.sira.length === BULUNAN, t0 && t0.sira.length);
  const sirali = t0 ? t0.sira.slice().sort((a, b) => (+a.split(':')[1].replace(/\D/g, '')) - (+b.split(':')[1].replace(/\D/g, ''))) : [];
  K.ok('karışık: kuyruk numara sırasında değil', !!t0 && JSON.stringify(t0.sira) !== JSON.stringify(sirali));
  const ilkId = t0.sira[0], ilkSoru = (await sorular()).find(x => x.id === ilkId);
  const ekran1 = normMetin(await s.calistir(`return q('#sm-soru').textContent`));
  K.ok('#sm-soru kuyruğun başındaki sorunun metnini gösterir', ekran1.includes(normMetin(ilkSoru.metin).slice(0, 40)), ekran1.slice(0, 80));
  const sikler = await s.calistir(`return qa('#sm-sikler button.sm-sik').map(b=>({harf:b.dataset.harf, h:b.getBoundingClientRect().height, w:b.getBoundingClientRect().width}))`);
  K.ok('5 şık düğmesi (A..E), her biri ≥ 48 px yüksek', sikler.length === 5 && sikler.map(x => x.harf).join('') === 'ABCDE' && sikler.every(x => x.h >= 47.99 && x.w >= 47.99), sikler);
  const durum1 = await s.calistir(`return JSON.stringify(durum().soruKayit)`);
  const sayac1 = normMetin(await s.calistir(`return q('#sm-sayac').textContent`));
  K.ok('#sm-sayac başlangıçta "bugün 0 soru"', /0 soru/.test(sayac1), sayac1);

  // ---- "bir soruda Ayrıldım'a bas, geri dön, aynı soru en başta" ----
  K.ok('#sm-ayrildim ("Ayrıldım") her an görünür', await s.calistir(`return gorunur(q('#sm-ayrildim')) && /Ayrıldım/.test(q('#sm-ayrildim').textContent)`));
  await tikla(s, '#sm-ayrildim');
  try { await s.bekle(`gorunur(q('#sm-ayrildi')) && gorunur(q('#sm-don'))`, { ms: 5000, ad: '#sm-ayrildi + #sm-don' }); K.ok('Ayrıldım: "Soru seni bekliyor" (#sm-ayrildi) ve #sm-don görünür', /Soru seni bekliyor/.test(await s.calistir(`return q('#sm-ayrildi').textContent`))); }
  catch (e) { K.ok('Ayrıldım: #sm-ayrildi ve #sm-don görünür', false, e.message); }
  await tikla(s, '#sm-don');
  try { await s.bekle(`gorunur(q('#sm-soru')) && q('#sm-soru').textContent.trim().length>0`, { ms: 5000, ad: 'geri dönüldü' }); } catch (e) { K.ok('#sm-don soruya geri döner', false, e.message); }
  const ekran2 = normMetin(await s.calistir(`return q('#sm-soru').textContent`));
  K.ok('geri dönünce aynı soru en başta (#sm-soru metni aynı)', ekran2 === ekran1, { once: ekran1.slice(0, 50), sonra: ekran2.slice(0, 50) });
  K.ok('kuyruk başı aynı (meta/tekli.sira[0])', (await tekli()).sira[0] === ilkId);
  K.ok('Ayrıldım hiçbir sayaçta iz bırakmadı: soruKayit aynı, #sm-sayac aynı', (await s.calistir(`return JSON.stringify(durum().soruKayit)`)) === durum1 && normMetin(await s.calistir(`return q('#sm-sayac').textContent`)) === sayac1);
  K.ok('Ayrıldım soruyu cevaplanmış saymadı (denemeler kaydında cevap yok)', (await depoOku(s, 'denemeler')).every(d => !(d.cevaplar || []).some(c => c.soru === ilkId)));

  // ---- bir soruyu gerçekten cevapla: sayaç ve soruKayit ----
  await tikla(s, `#sm-sikler .sm-sik[data-harf="${ilkSoru.cevap}"]`);
  try { await s.bekle(`q('#sm-sikler .sm-sik.dogru')`, { ms: 4000, ad: 'doğru şık yeşil' }); K.ok('doğru şık seçilince anında .dogru işaretlenir', await s.calistir(`return q('#sm-sikler .sm-sik[data-harf="${ilkSoru.cevap}"]').classList.contains('dogru')`)); }
  catch (e) { K.ok('doğru şık seçilince anında .dogru işaretlenir', false, e.message); }
  K.ok('#sm-sayac "bugün 1 soru"', /1 soru/.test(normMetin(await s.calistir(`return q('#sm-sayac').textContent`))));
  const sk = await s.calistir(`return durum().soruKayit`);
  K.ok('durum.soruKayit: tek gün toplam kaydı, soru 1, kaynak "sb"', sk.length === 1 && sk[0].soru === 1 && sk[0].kaynak === 'sb' && /^sb-/.test(sk[0].id), sk);
  await tikla(s, '#sm-sonraki');
  try { await s.bekle(`!q('#sm-sikler .sm-sik.dogru') && !q('#sm-sikler .sm-sik.yanlis')`, { ms: 4000, ad: 'sonraki soru' }); } catch (e) { }
  K.ok('#sm-sonraki sıradaki soruya geçer (kuyruk başı artık ikinci soru)', normMetin(await s.calistir(`return q('#sm-soru').textContent`)) !== ekran1);

  // ---- "Bir test PDF'si hazırla" ----
  await s.calistir(`location.hash='#soru?ac=test'; return true`); // Paket F: test PDF'si Süreli test bölümünde
  await s.bekle(`q('#sb-pdf-hazirla')`, { ms: 6000, ad: '#sb-pdf-hazirla' });
  await alanDoldur(s, '#sbf-sayi', 10); await alanDoldur(s, '#sbf-tohum', 7); await alanDoldur(s, '#sbf-kip', 'ekran-sinav');
  await tikla(s, '#sb-pdf-hazirla');
  try { await s.bekle(`location.hash==='#soru-pdf' && q('#pdf-sayfa') && q('#pdf-sayfa').querySelectorAll('.pdf-soru').length>0`, { ms: 8000, ad: '#soru-pdf önizleme' }); }
  catch (e) { K.dur('"PDF test hazırla" #soru-pdf önizlemesini açar', e.message); }
  const onizleme = await s.calistir(`const b=q('.pdf-baslik'); return {baslik:b?b.textContent.replace(/\\s+/g,' ').trim():'', soru:qa('#pdf-sayfa .pdf-soru').length, optik:!!q('#pdf-sayfa .pdf-optik'), yazdir:!!q('#pdf-yazdir'), anahtar:!!q('#pdf-sayfa .pdf-anahtar')};`);
  const testId = (onizleme.baslik.match(/T-(?:[a-z0-9]{1,8}-)?\d{4}/) || [])[0];
  K.ok('önizleme: başlıkta test kimliği T-NNNN ve "10 soru"', !!testId && /10 soru/.test(onizleme.baslik), onizleme.baslik);
  K.ok('önizleme: 10 .pdf-soru, .pdf-optik var, #pdf-yazdir var, cevap anahtarı yok (varsayılan kapalı)', onizleme.soru === 10 && onizleme.optik && onizleme.yazdir && !onizleme.anahtar, onizleme);
  const testler = await depoOku(s, 'testler');
  const test = testler.find(x => x.id === testId);
  K.ok('testler kaydı: kimlik, 10 soru sırası, kip "pdf", anahtarDahil false', !!test && test.sorular.length === 10 && test.kip === 'pdf' && test.anahtarDahil === false, test);
  if (!test) K.dur('test kaydı yok');

  // ---- "cevaplarını yükle, sonucu gör" ----
  await s.calistir(`location.hash='#soru?ac=test'; return true`); // Paket F: cevap yükleme Süreli test bölümünde
  await s.bekle(`q('#sbc-test') && q('#sbc-metin') && q('#sbc-uygula')`, { ms: 6000, ad: 'Cevap yükle bölümü' });
  const secenekler = await s.calistir(`return [...q('#sbc-test').options].map(o=>({v:o.value,t:o.textContent}))`);
  K.ok('#sbc-test: yeni test en üstte', secenekler.length >= 1 && (secenekler[0].v === testId || secenekler[0].t.includes(testId)), secenekler);
  await alanDoldur(s, '#sbc-test', secenekler[0].v);
  const hepsi = await sorular();
  const harf = (i) => hepsi.find(x => x.id === test.sorular[i]).cevap;
  const yanlis = (i) => 'ABCDE'['ABCDE'.indexOf(harf(i)) + 1 > 4 ? 0 : 'ABCDE'.indexOf(harf(i)) + 1];
  const girdi1 = test.sorular.map((_, i) => (i + 1) + '-' + (i < 6 ? harf(i) : i === 8 ? 'X' : yanlis(i))).join(' ');
  await alanDoldur(s, '#sbc-metin', girdi1);
  await tikla(s, '#sbc-uygula');
  try { await s.bekle(`q('#sbc-sonuc') && q('#sbc-sonuc').textContent.trim().length>0`, { ms: 8000, ad: '#sbc-sonuc' }); }
  catch (e) { K.dur('#sbc-uygula sonucu #sbc-sonuc\'a yazar', e.message); }
  const sonuc1 = normMetin(await s.calistir(`return q('#sbc-sonuc').textContent`));
  K.ok('sonuç: 6 doğru, 3 yanlış, 1 boş', sayiVar(sonuc1, 'doğru', 6) && sayiVar(sonuc1, 'yanlış', 3) && sayiVar(sonuc1, 'boş', 1), sonuc1);
  const puan1 = await s.calistir(`const p=Logic.ydsPuan(6,10); return p;`);
  K.ok('sonuçta YDS puanı Logic.ydsPuan(6, 10) ile aynı', new RegExp('(?<![\\d.,])' + String(puan1).replace('.', '[.,]') + '(?![\\d])').test(sonuc1), { sonuc1, puan1 });
  K.ok('ilk yüklemede "güncellendi" yok', !/güncellendi/i.test(sonuc1), sonuc1);
  K.ok('#sbc-sonuc role=status', await s.calistir(`return q('#sbc-sonuc').getAttribute('role')==='status'`));
  K.ok('#sbc-izgara: 1..N optik form ızgarası (10 soru × 5 = 50 .sbc-sik[data-no][data-harf])', (await s.calistir(`return qa('#sbc-izgara .sbc-sik[data-no][data-harf]').length`)) === 50);
  let kayit = await s.calistir(`return durum().soruKayit.filter(k=>k.id==='sb-${testId}')`);
  K.ok('soruKayit: "sb-<testId>" tek kayıt, soru = 9 (cevaplanan, boş değil)', kayit.length === 1 && kayit[0].soru === 9, kayit);

  // ---- yanlış girişi düzelt: ikinci yükleme üzerine yazar ----
  const girdi2 = test.sorular.map((_, i) => (i + 1) + '-' + (i < 6 || i === 8 ? harf(i) : yanlis(i))).join(' ');
  await alanDoldur(s, '#sbc-metin', girdi2);
  await tikla(s, '#sbc-uygula');
  try { await s.bekle(`/güncellendi/i.test(q('#sbc-sonuc').textContent)`, { ms: 8000, ad: '"güncellendi"' }); } catch (e) { }
  const sonuc2 = normMetin(await s.calistir(`return q('#sbc-sonuc').textContent`));
  K.ok('aynı testin ikinci yüklemesi "güncellendi" der ve yeni sonuç 7 doğru, 3 yanlış, 0 boş', /güncellendi/i.test(sonuc2) && sayiVar(sonuc2, 'doğru', 7) && sayiVar(sonuc2, 'yanlış', 3), sonuc2);
  kayit = await s.calistir(`return durum().soruKayit.filter(k=>k.id==='sb-${testId}')`);
  K.ok('ikinci yükleme çift saymadı: "sb-<testId>" hâlâ TEK kayıt, soru = 10 (üzerine yazıldı)', kayit.length === 1 && kayit[0].soru === 10, kayit);
  const toplamSb = await s.calistir(`return durum().soruKayit.filter(k=>k.kaynak==='sb').reduce((a,k)=>a+k.soru,0)`);
  K.ok('toplam: Soru modunda 1 + testte 10 = 11 (hiçbir şey iki kez sayılmadı)', toplamSb === 11, toplamSb);
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (pdf) pdf.sil(); if (tarayici) await tarayici.kapat(); sunucu.kapat(); });
