// KAPI QB5: görünüm ve başarım. 360×640 ve 390×844; açık tema ve koyu tema + azaltılmış hareket (Emre'nin tarayıcısında Dark Reader ve azaltılmış hareket açık).
// Denetlenen: Bugün, Soru çöz (Soru bankası + doğrulama), Soru modu (soru, geri bildirim, Ayrıldım), ekran testi (öğrenme, sonuç), kart, test PDF'si önizlemesi:
// yatay taşma 0; yeni bölümlerdeki tüm dokunma hedefleri ≥ DOKUNMA_PX; koyu+azaltılmış harekette animasyon/konfeti yok; kontrast ≥ 4,5; konsol hatası 0;
// 2.400 soru + 600 küçültülmüş sayfa görüntüsü IndexedDB'ye window.__soru.depo ile tohumlanınca Soru bankası ekranı ilk çizimi ve Soru modu açılışı ≤ ILK_CIZIM_MS.
// Çalıştır: node test/gate-qb5-gorunum.mjs
//
// Çıktı biçimi gate-hb3 gibi ("ok  "/"FAIL", sonda "SONUÇ: PASS|FAIL"). Gerçek içerik yok: sentetik banka (test/soru-pdf-uret.mjs).
// İHLALDE: 360 px'te yatay kaydırma; bir düğme/girdi/onay kutusu 48 px'in altında; koyu temada metin okunmaz; Soru modu animasyon/konfeti üretir; 2.400 soruluk bankada ekran 1 sn'yi aşar.
//
// VARSAYIM: Dokunma kökleri: Bugün'de #soru-modu-ac; Soru çöz'de #soru-banka; yeni rotalarda (#soru-modu, #soru-test, #soru-kart, #soru-pdf) #ana'nın tamamı (rota baştan sona yenidir).
//           Görünür her button/a/input/select/textarea ≥ 48×48 (gizli dosya girdileri hariç); yalnızca bu kapı için yeni bölümler ölçülür, eski ekranlar B2'ye aittir.
// VARSAYIM: Kontrast: chrome-yardimci KONTRAST_TARA_JS ile aynı yöntem, kökler yukarıdaki gibi. Test PDF'si önizlemesi (#pdf-sayfa) kâğıt görünümüdür; kendi (açık) zemininde ölçülür.
// VARSAYIM: Hareket denetimi yalnız koyu+azalt birleşiminde: #ana altında document.getAnimations() 0, .konfeti 0, #bildirim boş; Soru modunda doğru/yanlış geri bildirimi ve Ayrıldım durumu dahil.
// VARSAYIM: İlk çizim süresi = gezinme başlangıcından (performance.timeOrigin) hedef öğenin ilk kez beklenen metni almasına kadar ms (MutationObserver, CDP ile enjekte): Soru bankası için #sb-ozet
//           "2400 soru" (ya da 2.400) içerirken; Soru modu için #sm-soru metin alırken. Her ekran × tema birleşiminde 3 ölçüm, ORTANCA ≤ ILK_CIZIM_MS aranır (en büyük değer bilgi için yazılır).
//           Headless Chrome ve bu makinenin yükü ölçümü etkiler.
// VARSAYIM: Bankanın küçük görsel testi önce (80 soru, yarısı taslak, 2 sınav); büyük banka (30 sınav × 80 = 2.400 soru, 600 sayfa görüntüsü × 30.000 bayt) ölçümden önce önceki banka silinip tohumlanır.
import { sunucuBaslat, tarayiciBaslat, kontrolYarat, tohumDurum, durumYukle, normMetin, hedefOku, soruHazirBekle, soruTaramaJs, ilkCizimKurGenel, bankaTohumla, bankaTemizle, depoOku, tikla, alanDoldur, detayAc, sleep } from './chrome-yardimci.mjs';
import { sentetikDeneme, bankaKayitlari, bankaBuyuk } from './soru-pdf-uret.mjs';

const K = kontrolYarat('QB5 görünüm: taşma, ≥48 px, hareketsiz, kontrast, 2.400 soruda ilk çizim ≤ ILK_CIZIM_MS');
const HEDEF = hedefOku();
const sunucu = await sunucuBaslat();
let tarayici = null;
const EKRANLAR = [[360, 640], [390, 844]];
const AYARLAR = [{ ad: 'açık', tema: 'light', azalt: false }, { ad: 'koyu+azalt', tema: 'dark', azalt: true }];
const medyan = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];

async function tara(s, kokler, ekler) {
  const j = soruTaramaJs(kokler);
  const [d, k] = [await s.calistir(j.dokunma), await s.calistir(j.kontrast)];
  const tasma = await s.calistir(`return {sw:document.documentElement.scrollWidth, bw:document.body.scrollWidth, iw:innerWidth}`);
  ekler.tasma.push({ ...tasma, ok: tasma.sw <= tasma.iw && tasma.bw <= tasma.iw });
  ekler.dokunma.push(...d.kucukler.map(x => ({ ...x, kok: kokler[0] })));
  ekler.dokunmaSayi += d.sayi;
  ekler.kontrast.push(...k.dusukler); ekler.kontrastSayi += k.sayi;
}

await K.calistir(async () => {
  tarayici = await tarayiciBaslat();
  const s = await tarayici.sayfaAc({ genislik: 390, yukseklik: 844, mobil: true });
  await durumYukle(s, sunucu.url, tohumDurum({}));
  await s.git(sunucu.url + 'index.html#soru?ac=ekle'); // Paket F: banka paneli Soru bankam bölümünde
  try { await s.bekle(`q('#soru-banka') && q('#sb-dosya')`, { ms: 8000, ad: '#soru-banka bölümü' }); }
  catch (e) { K.dur('Soru çöz sekmesinde #soru-banka bölümü var', 'Soru bankası arayüzü henüz yok: ' + e.message); }
  await soruHazirBekle(s);

  // ---- küçük banka: ekranların hepsi gerçek veriyle çizilsin ----
  const d = sentetikDeneme();
  const k1 = bankaKayitlari(d, { sinavNo: 1, ad: 'Sentetik görünüm A', onayli: true, sayfaSayisi: 5, resimBayt: 20000 });
  const k2 = bankaKayitlari(d, { sinavNo: 2, ad: 'Sentetik görünüm B', onayli: false, sayfaSayisi: 5 });
  await bankaTohumla(s, { sinavlar: k1.sinavlar.concat(k2.sinavlar), sorular: k1.sorular.concat(k2.sorular), paragraflar: k1.paragraflar.concat(k2.paragraflar), sayfalar: k1.sayfalar.concat(k2.sayfalar) });
  await s.yenile(); await soruHazirBekle(s);
  K.ok('küçük banka tohumlandı: 160 soru, 2 sınav', (await depoOku(s, 'sorular')).length === 160 && (await depoOku(s, 'sinavlar')).length === 2);

  async function rotaGez(ek) {
    const E = { tasma: [], dokunma: [], dokunmaSayi: 0, kontrast: [], kontrastSayi: 0, hareket: [] };
    const hareket = async (ad) => { E.hareket.push({ ad, ...(await s.calistir(`const ana=q('#ana'); return {anim:document.getAnimations().filter(a=>a.effect&&a.effect.target&&ana&&ana.contains(a.effect.target)).length, konfeti:qa('.konfeti').length, bildirim:(q('#bildirim')||{textContent:''}).textContent.trim().length};`)) }); };
    const git = async (hash, bekle) => { await s.calistir(`location.hash=${JSON.stringify(hash)}; return true`); await s.bekle(bekle, { ms: 8000, ad: hash + ': ' + bekle }); await sleep(120); };
    const sec = async (kip, sayi) => { await git('#soru?ac=test', `q('#sbf-kip') && q('#sb-test-baslat')`); await alanDoldur(s, '#sbf-sayi', sayi); await alanDoldur(s, '#sbf-kip', kip); };

    await git('#bugun', `q('#soru-modu-ac')`);
    await tara(s, ['#soru-modu-ac'], E);
    await git('#soru?ac=ekle', `q('#soru-banka') && q('#sb-liste') && q('.sb-sinav')`);
    await tara(s, ['#soru-banka'], E);
    await tikla(s, '.sb-sinav .sb-dogrula');
    await detayAc(s, '#sb-dogrulama'); // Paket E: doğrulama bölümü <details> içinde; yalnız aç adımı
    await s.bekle(`gorunur(q('#sb-dogrulama')) && qa('.sd-soru').length>0`, { ms: 8000, ad: 'doğrulama ekranı' });
    await tara(s, ['#soru-banka'], E);

    await git('#soru-modu', `q('#sm-soru') && q('#sm-soru').textContent.trim().length>0`);
    await tara(s, ['#ana'], E); await hareket('soru modu: soru');
    await tikla(s, '#sm-sikler .sm-sik');
    await s.bekle(`q('#sm-sikler .sm-sik.dogru')||q('#sm-sikler .sm-sik.yanlis')||q('#sm-notu')`, { ms: 5000, ad: 'geri bildirim' });
    await tara(s, ['#ana'], E); await hareket('soru modu: geri bildirim');
    await s.calistir(`location.hash='#soru'; return true`); await s.calistir(`location.hash='#soru-modu'; return true`);
    await s.bekle(`q('#sm-ayrildim')`, { ms: 5000, ad: '#sm-ayrildim' });
    await tikla(s, '#sm-ayrildim');
    await s.bekle(`gorunur(q('#sm-ayrildi'))`, { ms: 5000, ad: '#sm-ayrildi' });
    await tara(s, ['#ana'], E); await hareket('soru modu: ayrıldım');

    await sec('ekran-ogrenme', 5); await tikla(s, '#sb-test-baslat');
    await s.bekle(`q('#st-liste') && qa('.st-soru').length>0`, { ms: 8000, ad: '#st-liste' });
    await tara(s, ['#ana'], E); await hareket('test: liste');
    await tikla(s, '.st-sik');
    await sleep(150); await hareket('test: geri bildirim');
    await tikla(s, '#st-bitir');
    await s.bekle(`q('#st-sonuc') && gorunur(q('#st-sonuc'))`, { ms: 8000, ad: '#st-sonuc' });
    await tara(s, ['#ana'], E); await hareket('test: sonuç');

    await sec('kart', 5); await tikla(s, '#sb-test-baslat');
    await s.bekle(`q('#sk-soru') && q('#sk-soru').textContent.trim().length>0`, { ms: 8000, ad: '#sk-soru' });
    await tara(s, ['#ana'], E); await hareket('kart: soru');
    await tikla(s, '#sk-goster');
    await s.bekle(`gorunur(q('#sk-cevap'))`, { ms: 5000, ad: '#sk-cevap' });
    await tara(s, ['#ana'], E); await hareket('kart: cevap');

    await git('#soru?ac=test', `q('#sb-pdf-hazirla')`); await alanDoldur(s, '#sbf-sayi', 8);
    await tikla(s, '#sb-pdf-hazirla');
    await s.bekle(`q('#pdf-sayfa') && q('#pdf-sayfa').querySelectorAll('.pdf-soru').length>0`, { ms: 8000, ad: '#pdf-sayfa' });
    await tara(s, ['#ana'], E); await hareket('test PDF önizleme');
    return E;
  }

  for (const [g, y] of EKRANLAR) {
    for (const a of AYARLAR) {
      const ek = `${g}×${y} ${a.ad}`;
      await s.boyut(g, y, true); await s.medya({ tema: a.tema, azalt: a.azalt });
      await s.calistir(`location.hash='#bugun'; return true`); await s.yenile(); await soruHazirBekle(s);
      let E;
      try { E = await rotaGez(ek); } catch (e) { K.dur(`[${ek}] ekranlar gezilir (Bugün, Soru çöz, Soru modu, test, kart, PDF)`, e.message); }
      K.ok(`[${ek}] yatay taşma 0 (${E.tasma.length} ekran/durum)`, E.tasma.every(t => t.ok), E.tasma.filter(t => !t.ok));
      K.ok(`[${ek}] yeni bölümlerde ${E.dokunmaSayi} etkileşimli öğe, hepsi ≥ ${HEDEF.DOKUNMA_PX}×${HEDEF.DOKUNMA_PX} px`, E.dokunmaSayi > 0 && E.dokunma.length === 0, E.dokunma.slice(0, 8));
      K.ok(`[${ek}] kontrast ≥ 4,5 (${E.kontrastSayi} metin öğesi)`, E.kontrastSayi > 0 && E.kontrast.length === 0, E.kontrast.slice(0, 8));
      if (a.azalt) K.ok(`[${ek}] animasyon/konfeti/bildirim yok (${E.hareket.length} durum)`, E.hareket.every(h => h.anim === 0 && h.konfeti === 0 && h.bildirim === 0), E.hareket.filter(h => h.anim || h.konfeti || h.bildirim));
    }
  }
  K.ok('gezinti boyunca konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);

  // ---- 2.400 soru + 600 sayfa görüntüsü: ilk çizim ----
  await bankaTemizle(s);
  const buyuk = bankaBuyuk(30);
  K.ok('büyük banka: 30 sınav × 80 = 2.400 soru, 600 sayfa görüntüsü', buyuk.sinavlar.length === 30 && buyuk.sorular.length === 2400 && buyuk.sayfalar.length === 600);
  await bankaTohumla(s, buyuk);
  await s.yenile(); await soruHazirBekle(s);
  const sayilar = { soru: (await depoOku(s, 'sorular')).length, sayfa: (await depoOku(s, 'sayfalar')).length };
  K.ok('tohumlama doğrulandı: depoda 2.400 soru, 600 sayfa görüntüsü', sayilar.soru === 2400 && sayilar.sayfa === 600, sayilar);
  const boyut = await s.calistir(`const e=await navigator.storage.estimate(); return {kullanim:e.usage||0, kota:e.quota||0}`);
  K.not(`IndexedDB/depolama kullanımı ≈ ${Math.round(boyut.kullanim / 1e6 * 10) / 10} MB (tahmin; sayfa görüntüleri ~30.000 bayt × 600)`);
  const s2 = await tarayici.sayfaAc({ genislik: 390, yukseklik: 844, mobil: true });
  await ilkCizimKurGenel(s2, '#sb-ozet', '__ilkSb', '2\\.?400 soru');
  await ilkCizimKurGenel(s2, '#sm-soru', '__ilkSm');
  for (const [g, y] of EKRANLAR) {
    for (const a of AYARLAR) {
      const ek = `${g}×${y} ${a.ad}`;
      await s2.boyut(g, y, true); await s2.medya({ tema: a.tema, azalt: a.azalt });
      for (const [ad, hash, degisken, bekle] of [['Soru bankası ekranı ilk çizimi', '#soru?ac=ekle', '__ilkSb', `q('#sb-ozet')`], ['Soru modu açılışı', '#soru-modu', '__ilkSm', `q('#sm-soru')`]]) {
        const sureler = [];
        for (let i = 0; i < 3; i++) {
          await s2.git('about:blank');
          await s2.git(sunucu.url + 'index.html' + hash);
          try { await s2.bekle(`window.${degisken}!==null && window.${degisken}!==undefined`, { ms: 12000, ad }); }
          catch (e) { K.dur(`[${ek}] ${ad} çizilir`, e.message); }
          sureler.push(Math.round(await s2.calistir(`return window.${degisken}`)));
        }
        K.not(`[${ek}] ${ad}: ${sureler.join(', ')} ms`);
        K.ok(`[${ek}] ${ad} (2.400 soru): ortanca ${medyan(sureler)} ms ≤ ${HEDEF.ILK_CIZIM_MS} ms`, medyan(sureler) <= HEDEF.ILK_CIZIM_MS, sureler);
      }
    }
  }
  K.ok('büyük bankada konsol hatası/istisna yok', s2.hatalar.length === 0, s2.hatalar);
}, async () => { if (tarayici) await tarayici.kapat(); sunucu.kapat(); });
