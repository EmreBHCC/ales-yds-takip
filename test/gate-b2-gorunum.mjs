// KAPI B2: görünüm. 360×640 ve 390×844; açık tema ve koyu tema + azaltılmış hareket; kart (ön/arka), hata, bitti, bitti+devam.
// Denetlenen: yatay taşma 0 (#bosluk ve Bugün), #bosluk-ekran içi etkileşimli öğeler ≥48×48 px, animasyon 0,
// konfeti/#bildirim yok (rozet açtıracak bir cevaptan sonra bile), html[data-hareket]="yok", konsol hatası 0, kontrast ≥4.5.
// Çalıştır: node test/gate-b2-gorunum.mjs
//
// VARSAYIM: "#bosluk" = Boşluk rotası (location.hash). Taşma ölçüsü document.documentElement.scrollWidth <= window.innerWidth.
// VARSAYIM: etkileşimli öğe taraması #bosluk-ekran, #bosluk-sayac, #bosluk-cik köklerinin altındakilerdir (cik/sayac ekran dışında olabilir).
// VARSAYIM: data-hareket="yok" Boşluk rotasında her zaman (azaltma emülasyonu olsun olmasın) beklenir (sözleşme: Boşluk ekranı hareketsiz).
// VARSAYIM: kontrast: metin düğümü olan görünür öğelerin hesaplanmış color/background-color'u; yarı saydam renk ve ata opacity'si
//           üst öğeye katlanır; arka plan görseli/gradyan yok sayılır; hiç opak arka plan yoksa tuval beyaz (koyu color-scheme'de #121212).
// VARSAYIM: durumlarda zorunlu kimlikler: kart-ön #bosluk-on+#bosluk-goster; kart-arka #bosluk-arka+#bosluk-bildi+#bosluk-bilmedi;
//           hata #bosluk-konu+#bosluk-not+#bosluk-cozdum+#bosluk-sonra; bitti #bosluk-bitti (devam durumunda ayrıca #bosluk-devam).
import { sunucuBaslat, tarayiciBaslat, kontrolYarat, tohumDurum, tohumKart, tohumHata, durumYukle, DOKUNMA_TARA_JS, KONTRAST_TARA_JS, sleep } from './chrome-yardimci.mjs';

const K = kontrolYarat('B2 görünüm: taşma, ≥48 px, hareketsiz, kontrast');
const sunucu = await sunucuBaslat();
let tarayici = null;

const UZUN_TR = 'Bu çok uzun bir Türkçe karşılık metnidir ve satır sonlarında düzgün kaydırılmalı, ekranı yatayda taşırmamalıdır.';
const uzunKart = (i, ek) => tohumKart(i, Object.assign({ en: 'incomprehensibilities ' + i, tr: UZUN_TR, ornek: 'A long example sentence that should wrap nicely inside the narrow phone screen without overflow ' + i }, ek || {}));
const uzunHata = (i, ek) => tohumHata(i, Object.assign({ konu: 'Uzun konu adı: passive voice ile reduced relative clause ayrımı', not: UZUN_TR + ' ' + UZUN_TR }, ek || {}));

const DURUMLAR = [
  { ad: 'kart-ön', tur: 'kart', zorunlu: ['#bosluk-on', '#bosluk-goster', '#bosluk-cik'], tohum: () => tohumDurum({ kartlar: [uzunKart(1), tohumKart(2), tohumKart(3)] }) },
  { ad: 'kart-arka', tur: 'kart', once: '#bosluk-goster', zorunlu: ['#bosluk-arka', '#bosluk-bildi', '#bosluk-bilmedi', '#bosluk-cik'], tohum: () => tohumDurum({ kartlar: [uzunKart(1), tohumKart(2)] }) },
  { ad: 'hata', tur: 'hata', zorunlu: ['#bosluk-konu', '#bosluk-not', '#bosluk-cozdum', '#bosluk-sonra', '#bosluk-cik'], tohum: () => tohumDurum({ hatalar: [uzunHata(1), tohumHata(2)] }) },
  { ad: 'bitti', tur: 'bitti', zorunlu: ['#bosluk-bitti', '#bosluk-cik'], tohum: () => tohumDurum({}) },
  { ad: 'bitti+devam', tur: 'bitti', zorunlu: ['#bosluk-bitti', '#bosluk-devam', '#bosluk-cik'], tohum: (bg) => tohumDurum({ kartlar: [tohumKart(1, { son: bg, kutu: 0, sonraki: '2099-01-01' })] }) }
];
const AYARLAR = [{ ad: 'açık', tema: 'light', azalt: false }, { ad: 'koyu+azalt', tema: 'dark', azalt: true }];
const EKRANLAR = [[360, 640], [390, 844]];

await K.calistir(async () => {
  tarayici = await tarayiciBaslat();
  const s = await tarayici.sayfaAc({ genislik: 390, yukseklik: 844 });
  await s.git(sunucu.url + 'index.html');
  const bg = await s.calistir(`return bg()`);

  for (const [g, y] of EKRANLAR) {
    for (const a of AYARLAR) {
      await s.boyut(g, y, true);
      await s.medya({ tema: a.tema, azalt: a.azalt });
      const ek = `${g}×${y} ${a.ad}`;

      // Bugün: yatay taşma
      await durumYukle(s, sunucu.url, tohumDurum({ kartlar: [uzunKart(1), tohumKart(2)], hatalar: [uzunHata(1)] }));
      await s.git(sunucu.url + 'index.html#bugun');
      await s.bekle(`q('#ana') && q('#ana').children.length>0`, { ad: 'Bugün çizildi' });
      const tasB = await s.calistir(`return [document.documentElement.scrollWidth, window.innerWidth]`);
      K.ok(`[${ek}] görüntü alanı ${g} px genişlikte (taşma ölçümü anlamlı)`, tasB[1] === g, tasB);
      K.ok(`[${ek}] Bugün'de yatay taşma 0`, tasB[0] <= tasB[1], tasB);

      for (const d of DURUMLAR) {
        const ad = `[${ek}] ${d.ad}`;
        await durumYukle(s, sunucu.url, d.tohum(bg));
        await s.git(sunucu.url + 'index.html#bosluk');
        try { await s.bekle(`q('#bosluk-ekran') && q('#bosluk-ekran').getAttribute('data-oge-tur')`, { ms: 4000, ad: 'Boşluk ekranı' }); }
        catch (e) { K.dur(`${ad}: Boşluk ekranı açılır (#bosluk-ekran[data-oge-tur])`, 'Boşluk modu henüz yok ya da açılmadı'); }
        if (d.once) { await s.dokun(d.once); await sleep(150); }
        await sleep(500); // geçişler/animasyonlar otursun

        const bilgi = await s.calistir(`const e=q('#bosluk-ekran'); return {tur:e.getAttribute('data-oge-tur'), yok:${JSON.stringify(d.zorunlu)}.filter(x=>!gorunur(q(x))), tas:[document.documentElement.scrollWidth, window.innerWidth, document.body.scrollWidth]};`);
        K.ok(`${ad}: durum türü ${d.tur}`, bilgi.tur === d.tur, bilgi.tur);
        K.ok(`${ad}: zorunlu öğeler görünür`, bilgi.yok.length === 0, bilgi.yok);
        K.ok(`${ad}: #bosluk'ta yatay taşma 0`, bilgi.tas[0] <= bilgi.tas[1] && bilgi.tas[2] <= bilgi.tas[1], bilgi.tas);

        const dok = await s.calistir(DOKUNMA_TARA_JS);
        K.ok(`${ad}: etkileşimli öğeler ≥48×48 px (${dok.sayi} öğe)`, dok.sayi >= d.zorunlu.filter(z => /goster|bildi|bilmedi|cozdum|sonra|cik|devam/.test(z)).length && dok.kucukler.length === 0, dok);

        const hareket = await s.calistir(`return {anim: document.getAnimations().length, konfeti: qa('.konfeti').length, bildirim: (q('#bildirim')||{children:[]}).children.length, hareket: document.documentElement.getAttribute('data-hareket')};`);
        K.ok(`${ad}: animasyon 0, konfeti 0, #bildirim boş, data-hareket="yok"`, hareket.anim === 0 && hareket.konfeti === 0 && hareket.bildirim === 0 && hareket.hareket === 'yok', hareket);

        const kon = await s.calistir(KONTRAST_TARA_JS);
        K.ok(`${ad}: kontrast ≥4.5 (${kon.sayi} metin öğesi, en düşük ${kon.enDusuk})`, kon.sayi > 0 && kon.dusukler.length === 0, kon.dusukler.length ? kon.dusukler : kon);
      }
    }
  }

  // Rozet açtıracak bir cevaptan sonra bile bildirim/konfeti yok (açık+tam hareket ve koyu+azaltılmış hareket)
  for (const a of AYARLAR) {
    await s.boyut(390, 844, true);
    await s.medya({ tema: a.tema, azalt: a.azalt });
    const cozulmus = []; for (let i = 1; i <= 9; i++) cozulmus.push(tohumHata(i, { id: 'c' + i, cozuldu: true, cozulduTarih: '2026-11-01' }));
    await durumYukle(s, sunucu.url, tohumDurum({ hatalar: cozulmus.concat([tohumHata(20, { id: 'h20' })]) }));
    await s.git(sunucu.url + 'index.html#bugun'); // ilk açılış: mevcut durum "görüldü" sayılır
    await s.bekle(`q('#ana') && q('#ana').children.length>0`, { ad: 'Bugün çizildi' });
    await s.calistir(`location.hash='#bosluk'; return true`);
    try { await s.bekle(`q('#bosluk-ekran') && q('#bosluk-ekran').getAttribute('data-oge-tur')==='hata'`, { ms: 4000, ad: 'hata maddesi' }); }
    catch (e) { K.dur(`[bildirim ${a.ad}] Boşluk ekranında hata maddesi açılır`, 'Boşluk modu henüz yok ya da açılmadı'); }
    await s.dokun('#bosluk-cozdum');
    const rozet = await s.calistir(`const d=durum(); return Logic.oyuncu(d, 38).rozetler.find(r=>r.id==='hata-10').acik;`);
    K.ok(`[bildirim ${a.ad}] senaryo geçerli: bu cevap 10. çözülen hatayı yaptı (hata-10 rozeti açılır)`, rozet === true);
    for (const bekle of [0, 700]) {
      if (bekle) await sleep(bekle);
      const r = await s.calistir(`return {bildirim:(q('#bildirim')||{children:[]}).children.length, konfeti:qa('.konfeti').length, anim:document.getAnimations().length, hash:location.hash}`);
      K.ok(`[bildirim ${a.ad}] cevaptan ${bekle || 0} ms sonra Boşluk ekranında bildirim/konfeti/animasyon yok`, r.bildirim === 0 && r.konfeti === 0 && r.anim === 0, r);
    }
  }

  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (tarayici) await tarayici.kapat(); sunucu.kapat(); });
