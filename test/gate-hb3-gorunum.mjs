// KAPI HB3: görünüm ve başarım. 360×640 ve 390×844; açık tema ve koyu tema + azaltılmış hareket; 6.850 kelimelik havuz + 600 kart.
// Denetlenen: Kelime ekranında yatay taşma 0; #havuz içindeki tüm dokunma hedefleri ≥48×48 px; koyu+azaltılmış harekette yükleme sonrası animasyon/konfeti yok;
// konsol hatası 0; #havuz metinleri kontrast ≥4.5; Kelime ekranı ilk çizimi ≤1.000 ms; havuz içeriği DOM'a basılmaz (yalnız ilk 5 İngilizce kısım).
// Çalıştır: node test/gate-hb3-gorunum.mjs
//
// Çıktı biçimi gate-b2 gibi ("ok  "/"FAIL", sonda "SONUÇ: PASS|FAIL"). Gerçek kelime listesi yok: test/havuz-fixture.js üreteci.
// İHLALDE: 360 px'te yatay kaydırma çıkar; bir düğme/girdi 48 px'in altında kalır; koyu temada metin okunmaz; yükleme animasyon/konfeti üretir;
//          6.850 öğe DOM'a basılınca ilk çizim 1 sn'yi aşar; havuzdaki kelimeler (ilk 5 dışında) sayfa HTML'inde görünür.
//
// VARSAYIM: Durum: tohumDurum + 600 kart (vadesi 2099, kutu 1: alma eşiği tıkanmaz) + havuz fx.havuzGruplari(6850, 29 grup). Açılışta kota gereği 10 kelime karta
//           alınır (alma açılış tetiği) ⇒ ölçülen durum 610 kart + 6.840 havuz öğesi; DOM kontrolünde "havuz" = alma sonrası kalan öğeler.
// VARSAYIM: İlk çizim süresi = gezinme başlangıcından (performance.timeOrigin) #havuz-durum'un ilk kez metin almasına kadar ms (MutationObserver, CDP ile enjekte;
//           ürün kodunda bayrak yok). Her ekran×tema birleşiminde durum yeniden yüklenip 3 kez ölçülür; ORTANCA ≤1000 ms aranır, en büyük değer bilgi için yazılır.
//           Headless Chrome, bu makinenin yükü ölçümü etkiler: "yavaş makine" bu kapıyı kırabilir (kapı kodu bozuk değil, ürün/ortam yavaş).
// VARSAYIM: Hareket denetimi yalnız koyu+azaltılmış-hareket birleşiminde: #havuz alt ağacında CSS animasyonu/geçişi (getAnimations({subtree:true})) 0,
//           .konfeti 0, #bildirim boş; sayfanın geri kalanındaki (üst başlık "parıltı" gibi) animasyonlar bu kapının konusu değildir, yalnız yükleme öncesine
//           göre ARTMAMASI aranır. Yükleme küçük bir dosya (30 satır) ile #havuz-dosya üzerinden yapılır.
// VARSAYIM: Kontrast: chrome-yardimci KONTRAST_TARA_JS ile aynı yöntem (kök yalnız #havuz). Dokunma: DOKUNMA_TARA_JS ile aynı (kök yalnız #havuz);
//           zorunlu öğeler #havuz-dosya-sec, #havuz-metin, #havuz-yukle, #havuz-geri, #havuz-bosalt görünür olmalı (hidden #havuz-dosya hariç).
// VARSAYIM: Ayarlar'daki #havuz-kota ve #havuz-esik girdileri de ≥48×48 px (sözleşme: "Tüm düğme/girdi ≥ 48×48 px"); #ayar rotasında ölçülür.
import fx from './havuz-fixture.js';
import { sunucuBaslat, tarayiciBaslat, kontrolYarat, tohumDurum, durumYukle, normMetin, ilkCizimKur, HAVUZ_DOKUNMA_TARA_JS, HAVUZ_KONTRAST_TARA_JS, sleep } from './chrome-yardimci.mjs';

const K = kontrolYarat('HB3 görünüm: taşma, ≥48 px, hareketsiz, kontrast, ilk çizim ≤1000 ms, DOM\'a içerik basılmaz');
const sunucu = await sunucuBaslat();
let tarayici = null, dosya = null;
const ILK_CIZIM_UST_MS = 1000, DOKUNMA_PX = 48;
const EKRANLAR = [[360, 640], [390, 844]];
const AYARLAR = [{ ad: 'açık', tema: 'light', azalt: false }, { ad: 'koyu+azalt', tema: 'dark', azalt: true }];
const ZORUNLU = ['#havuz-dosya-sec', '#havuz-metin', '#havuz-yukle', '#havuz-geri', '#havuz-bosalt'];

function buyukDurum() {
  const d = tohumDurum({ kartlar: fx.kartlar(600, { sonraki: '2099-01-01', kutu: 1 }, 'e') });
  d.havuz = fx.havuzGruplari(6850, 29, 1760000000000, 0);
  return d;
}
const medyan = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];

await K.calistir(async () => {
  tarayici = await tarayiciBaslat();
  const s = await tarayici.sayfaAc({ genislik: 390, yukseklik: 844, mobil: true });
  await ilkCizimKur(s);
  const tohum = buyukDurum();
  const KOTA_BASI = fx.bayt(tohum);
  K.not(`tohum durum: 6.850 havuz + 600 kart, ${KOTA_BASI} bayt`);
  dosya = fx.dosyalariYaz([{ ad: 'ek.txt', metin: fx.metin(9000, 30) + '\n' }]);

  for (const [g, y] of EKRANLAR) {
    for (const a of AYARLAR) {
      const ek = `${g}×${y} ${a.ad}`;
      await s.boyut(g, y, true);
      await s.medya({ tema: a.tema, azalt: a.azalt });

      // ---- ilk çizim (3 ölçüm) ----
      const sureler = [];
      for (let i = 0; i < 3; i++) {
        await durumYukle(s, sunucu.url, tohum);
        await s.git(sunucu.url + 'index.html#kelime');
        try { await s.bekle(`window.__ilkCizim!==null && window.__ilkCizim!==undefined`, { ms: 8000, ad: '#havuz-durum ilk çizim' }); }
        catch (e) { K.dur(`[${ek}] Kelime ekranında #havuz-durum çizilir`, 'Kelime havuzu arayüzü henüz yok: ' + e.message); }
        sureler.push(Math.round(await s.calistir(`return window.__ilkCizim`)));
      }
      K.not(`[${ek}] ilk çizim ms: ${sureler.join(', ')} (ortanca ${medyan(sureler)})`);
      K.ok(`[${ek}] Kelime ekranı ilk çizimi ≤${ILK_CIZIM_UST_MS} ms (ortanca ${medyan(sureler)} ms; en büyük ${Math.max(...sureler)})`, medyan(sureler) <= ILK_CIZIM_UST_MS, sureler);

      // ---- taşma ----
      const tas = await s.calistir(`return [document.documentElement.scrollWidth, window.innerWidth, document.body.scrollWidth]`);
      K.ok(`[${ek}] görüntü alanı ${g} px (taşma ölçümü anlamlı)`, tas[1] === g, tas);
      K.ok(`[${ek}] Kelime ekranında yatay taşma 0`, tas[0] <= tas[1] && tas[2] <= tas[1], tas);

      // ---- #havuz öğeleri ----
      const yok = await s.calistir(`return ${JSON.stringify(ZORUNLU)}.filter(x=>!gorunur(q(x)))`);
      K.ok(`[${ek}] #havuz zorunlu öğeleri görünür`, yok.length === 0, yok);
      const dok = await s.calistir(HAVUZ_DOKUNMA_TARA_JS);
      K.ok(`[${ek}] #havuz dokunma hedefleri ≥${DOKUNMA_PX}×${DOKUNMA_PX} px (${dok.sayi} öğe)`, dok.sayi >= ZORUNLU.length && dok.kucukler.length === 0, dok);
      const kon = await s.calistir(HAVUZ_KONTRAST_TARA_JS);
      K.ok(`[${ek}] #havuz kontrast ≥4.5 (${kon.sayi} metin öğesi, en düşük ${kon.enDusuk})`, kon.sayi > 0 && kon.dusukler.length === 0, kon.dusukler.length ? kon.dusukler : kon);

      // ---- havuz içeriği DOM'a basılmaz ----
      const gizli = await s.calistir(`const d=durum(); const ogeler=d.havuz.reduce((a,x)=>a.concat(x.o),[]); const ens=ogeler.map(x=>x.split('\\t')[0]); const trs=ogeler.map(x=>x.split('\\t')[1]);
        const html=document.documentElement.outerHTML; const hav=q('#havuz').textContent;
        return {toplam:ogeler.length, ilk5:ens.slice(0,5), domdaki:ens.filter(e=>html.includes(e)), havuzdaki:ens.filter(e=>hav.includes(e)), trSizan:trs.filter(t=>html.includes(t)).length, ornek:(q('#havuz-ornek')||{}).textContent||'', karts:d.kelime.length};`);
      K.ok(`[${ek}] açılışta kota kadar (10) kelime alındı; havuzda ${gizli.toplam} öğe, kartta ${gizli.karts}`, gizli.karts === 610 && gizli.toplam === 6840, gizli);
      K.ok(`[${ek}] sayfa HTML'inde havuzdan YALNIZ ilk 5 İngilizce kısım var (6.835 öğe DOM'da yok)`, JSON.stringify(gizli.domdaki) === JSON.stringify(gizli.ilk5), { domdaki: gizli.domdaki.length, ilk5: gizli.ilk5 });
      K.ok(`[${ek}] #havuz içinde yalnız ilk 5 İngilizce kısım; Türkçe karşılık hiçbir havuz öğesinin DOM'da yok`, JSON.stringify(gizli.havuzdaki) === JSON.stringify(gizli.ilk5) && gizli.trSizan === 0, { havuzdaki: gizli.havuzdaki.length, trSizan: gizli.trSizan });
      K.ok(`[${ek}] #havuz-ornek "Sıradaki: a, b, c, d, e" kalıbında ve tam 5 kelime`, new RegExp('^Sıradaki: ' + gizli.ilk5.join(', ') + '$').test(normMetin(gizli.ornek)), gizli.ornek);

      // ---- hareket (yalnız koyu + azaltılmış hareket) ----
      if (a.azalt) {
        const once = await s.calistir(`return document.getAnimations().length`);
        await fx.dosyaSec(s, '#havuz-dosya', dosya.yollar);
        try { await s.bekle(`q('#havuz-sonuc') && /eklendi/.test(q('#havuz-sonuc').textContent)`, { ms: 8000, ad: 'yükleme sonucu' }); }
        catch (e) { K.dur(`[${ek}] dosya yükleme #havuz-sonuc'u doldurur`, e.message); }
        for (const bekle of [0, 700]) {
          if (bekle) await sleep(bekle);
          const r = await s.calistir(`return {havuzAnim: q('#havuz').getAnimations({subtree:true}).length, genel: document.getAnimations().length, konfeti: qa('.konfeti').length, bildirim:(q('#bildirim')||{children:[]}).children.length}`);
          K.ok(`[${ek}] yüklemeden ${bekle} ms sonra #havuz'da animasyon 0, genel animasyon artmadı (${once}→${r.genel}), konfeti 0, #bildirim boş`, r.havuzAnim === 0 && r.genel <= once && r.konfeti === 0 && r.bildirim === 0, r);
        }
        const tas2 = await s.calistir(`return [document.documentElement.scrollWidth, window.innerWidth]`);
        K.ok(`[${ek}] yükleme sonrası da yatay taşma 0`, tas2[0] <= tas2[1], tas2);
        const dok2 = await s.calistir(HAVUZ_DOKUNMA_TARA_JS);
        K.ok(`[${ek}] yükleme sonrası #havuz dokunma hedefleri hâlâ ≥48 px`, dok2.kucukler.length === 0, dok2);
        const kon2 = await s.calistir(HAVUZ_KONTRAST_TARA_JS);
        K.ok(`[${ek}] yükleme sonrası kontrast ≥4.5`, kon2.dusukler.length === 0, kon2.dusukler);
      }

      // ---- Ayarlar: #havuz-kota, #havuz-esik ----
      if (!a.azalt) {
        await s.calistir(`location.hash='#ayar'; return true`);
        try { await s.bekle(`q('#havuz-kota') && q('#havuz-esik')`, { ms: 5000, ad: 'Ayarlar havuz girdileri' }); }
        catch (e) { K.dur(`[${ek}] Ayarlar'da #havuz-kota ve #havuz-esik var`, e.message); }
        const ay = await s.calistir(`return ['#havuz-kota','#havuz-esik'].map(x=>{const e=q(x); const b=e.getBoundingClientRect(); return {x, w:Math.round(b.width*10)/10, h:Math.round(b.height*10)/10, gor:gorunur(e)};})`);
        K.ok(`[${ek}] Ayarlar: #havuz-kota ve #havuz-esik görünür, ≥48×48 px`, ay.every(e => e.gor && e.w >= 47.99 && e.h >= 47.99), ay);
        K.ok(`[${ek}] Ayarlar'da yatay taşma 0`, await s.calistir(`return document.documentElement.scrollWidth<=window.innerWidth`));
      }
    }
  }
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (dosya) dosya.sil(); if (tarayici) await tarayici.kapat(); sunucu.kapat(); });
