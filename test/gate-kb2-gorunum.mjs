// KAPI KB2: Boşluk kart ekranı görünümü, gerçek headless Chrome. goal-prompt-ab "A1", "VİTRİNLER 1", bölüm 9 KB2.
// 360×640 ve 390×844; açık tema ve koyu tema + azaltılmış hareket; kısa ve çok uzun kart metni.
// Denetlenen (cevap açıkken, klasik kart): düğme altı ipucu görünür ve Logic.kartIpucu çıktısının AYNISI; her ipucu kendi düğmesinin altında;
//   üç düğme ≥ DOKUNMA_PX (hedefler-ab.json); yatay taşma ≤ TASMA_PX; ipucu metni kontrastı ≥ KONTRAST_MIN (ipucu #bosluk-ekran içinde olmalı);
//   kısa kartta üç düğme + ipucu ilk ekrana (kaydırmadan) sığar; şıklı kipte ipucu yok.
// Çalıştır: node test/gate-kb2-gorunum.mjs
// VARSAYIM: ipucu, #bosluk-ekran içinde, ilgili düğmenin içinde ya da hemen altında (yatay merkezi düğmenin sütununda) herhangi bir öğedir;
//   kimlik/sınıf aranmaz, METİN aranır (Logic.kartIpucu çıktısı). Kimlikler mevcut #bosluk-bilmedi / #bosluk-emin / #bosluk-bildi.
import { sunucuBaslat, tarayiciBaslat, kontrolYarat, tohumDurum, tohumKart, durumYukle, DOKUNMA_TARA_JS, KONTRAST_TARA_JS, soruTaramaJs, sleep } from './chrome-yardimci.mjs';
import fx from './bugun-fixture.js';

const K = kontrolYarat('KB2 görünüm: ipucu görünür, 3 düğme ≥48 px, taşma 0, ipucu kontrastı ≥4,5');
const sunucu = await sunucuBaslat();
let tarayici = null;
const H = fx.hedefAb();

const UZUN_TR = 'Bu çok uzun bir Türkçe karşılık metnidir ve satır sonlarında düzgün kaydırılmalı, ekranı yatayda taşırmamalıdır.';
const KISA = (kutu) => tohumKart(1, { kutu, en: 'alpha', tr: 'beta', ornek: '' });
const UZUN = (kutu) => tohumKart(1, { kutu, en: 'incomprehensibilities', tr: UZUN_TR, ornek: 'A long example sentence that should wrap nicely inside the narrow phone screen without any overflow at all.' });
const DUGMELER = { bilmedi: '#bosluk-bilmedi', emin: '#bosluk-emin', bildi: '#bosluk-bildi' };
const DURUMLAR = [{ ad: 'kısa kart', kart: KISA, sigmali: true }, { ad: 'uzun kart', kart: UZUN, sigmali: false }];
const EKRANLAR = [[360, 640], [390, 844]];
const AYARLAR = [{ ad: 'açık', tema: 'light', azalt: false }, { ad: 'koyu+azalt', tema: 'dark', azalt: true }];

await K.calistir(async () => {
  tarayici = await tarayiciBaslat();
  const s = await tarayici.sayfaAc({ genislik: 390, yukseklik: 844 });
  await s.git(sunucu.url + 'index.html');

  for (const [g, y] of EKRANLAR) {
    for (const a of AYARLAR) {
      for (const d of DURUMLAR) {
        const ek = `[${g}×${y} ${a.ad} ${d.ad}]`;
        await s.boyut(g, y, true); await s.medya({ tema: a.tema, azalt: a.azalt });
        await durumYukle(s, sunucu.url, tohumDurum({ kartlar: [d.kart(2), tohumKart(2, { kutu: 2 })] }));
        await s.git(sunucu.url + 'index.html#bosluk');
        try { await s.bekle(`q('#bosluk-goster')`, { ms: 5000, ad: 'Göster düğmesi' }); } catch (e) { K.dur(`${ek} Boşluk kart ekranı açılır`, e.message); }
        await s.dokun('#bosluk-goster');
        try { await s.bekle(`gorunur(q('#bosluk-arka')) && gorunur(q('#bosluk-bildi'))`, { ms: 4000, ad: 'cevap açıldı' }); } catch (e) { K.dur(`${ek} Göster cevabı açar`, e.message); }
        await sleep(400);

        if (!(await s.calistir(`return typeof Logic.kartIpucu==='function'`))) K.dur(`${ek} Logic.kartIpucu (sayfada)`, 'Logic.kartIpucu yok: ipucu mantığı henüz yazılmadı');
        const beklenen = await s.calistir(`const id=q('#bosluk-ekran').getAttribute('data-oge-id'); const k=durum().kelime.find(x=>x.id===id); return Logic.kartIpucu(k,bg());`);

        // her ipucu: görünür, doğru metin, kendi düğmesinin altında/içinde, #bosluk-ekran içinde
        const bilgi = await s.calistir(`
          const norm=(t)=>t.replace(/\\s+/g,' ').trim(); const bek=${JSON.stringify(beklenen)}; const dug=${JSON.stringify(DUGMELER)};
          const ekran=q('#bosluk-ekran'); const sonuc={};
          Object.keys(dug).forEach((a,i)=>{
            const adaylar=qa('*',ekran).filter(e=>gorunur(e)&&norm(e.textContent).includes(norm(bek[a])));
            const derin=adaylar.filter(e=>!adaylar.some(c=>c!==e&&e.contains(c)));
            const dugme=q(dug[a]); const db=dugme.getBoundingClientRect();
            const sec=derin.find(e=>{ const b=e.getBoundingClientRect(); const mx=b.left+b.width/2; return mx>=db.left-1&&mx<=db.right+1&&b.top>=db.top-1; });
            if(!sec){ sonuc[a]={yok:true,aday:derin.length,metin:bek[a]}; return; }
            sec.setAttribute('data-kapi-ipucu-'+i,'1');
            const b=sec.getBoundingClientRect();
            sonuc[a]={metin:norm(sec.textContent).slice(0,40), sol:b.left, sag:b.right, ust:b.top, alt:b.bottom, dugmeW:db.width, dugmeH:db.height, dugmeAlt:db.bottom, i};
          });
          return {sonuc, tas:[document.documentElement.scrollWidth, window.innerWidth, document.body.scrollWidth], yuk:window.innerHeight};`);
        for (const a of Object.keys(DUGMELER)) {
          const r = bilgi.sonuc[a];
          K.ok(`${ek} "${a}" ipucu ("${beklenen[a]}") görünür ve kendi düğmesinin altında/içinde`, r && !r.yok, r);
          if (!r || r.yok) continue;
          K.ok(`${ek} "${a}" ipucu yatayda ekran içinde (taşmıyor)`, r.sol >= -0.5 && r.sag <= g + H.TASMA_PX + 0.5, r);
          K.ok(`${ek} "${a}" düğmesi ≥ ${H.DOKUNMA_PX} px (${Math.round(r.dugmeW)}×${Math.round(r.dugmeH)})`, r.dugmeW >= H.DOKUNMA_PX - 0.01 && r.dugmeH >= H.DOKUNMA_PX - 0.01, r);
          if (d.sigmali) K.ok(`${ek} "${a}" düğme + ipucu ilk ekrana sığar (alt ${Math.round(Math.max(r.alt, r.dugmeAlt))} ≤ ${bilgi.yuk})`, Math.max(r.alt, r.dugmeAlt) <= bilgi.yuk + 0.5, r);
          const kon = await s.calistir(soruTaramaJs([`[data-kapi-ipucu-${r.i}]`]).kontrast);
          K.ok(`${ek} "${a}" ipucu kontrastı ≥ ${H.KONTRAST_MIN} (en düşük ${kon.enDusuk})`, kon.sayi > 0 && kon.dusukler.length === 0 && kon.enDusuk >= H.KONTRAST_MIN, kon);
        }
        K.ok(`${ek} yatay taşma ≤ ${H.TASMA_PX}`, bilgi.tas[0] - bilgi.tas[1] <= H.TASMA_PX && bilgi.tas[2] - bilgi.tas[1] <= H.TASMA_PX, bilgi.tas);
        const dok = await s.calistir(DOKUNMA_TARA_JS);
        K.ok(`${ek} etkileşimli öğeler ≥48×48 (${dok.sayi} öğe, en az 4: üç cevap + Çık)`, dok.sayi >= 4 && dok.kucukler.length === 0, dok);
        const kon = await s.calistir(KONTRAST_TARA_JS);
        K.ok(`${ek} ekranın tüm metni kontrast ≥4,5 (${kon.sayi} öğe, en düşük ${kon.enDusuk})`, kon.sayi > 0 && kon.dusukler.length === 0 && kon.enDusuk >= H.KONTRAST_MIN, kon.dusukler.length ? kon.dusukler : kon);
      }
    }
  }

  // ipucu gerçek kutudan türer: kutu 4 kartı "35" der
  await s.boyut(390, 844, true); await s.medya({ tema: 'light', azalt: false });
  await durumYukle(s, sunucu.url, tohumDurum({ kartlar: [KISA(4)] }));
  await s.git(sunucu.url + 'index.html#bosluk');
  await s.bekle(`q('#bosluk-goster')`, { ms: 5000, ad: 'Göster' });
  await s.dokun('#bosluk-goster');
  await s.bekle(`gorunur(q('#bosluk-bildi'))`, { ms: 4000, ad: 'cevap açıldı' });
  const ekranMetni = await s.calistir(`return q('#bosluk-ekran').innerText.replace(/\\s+/g,' ')`);
  K.ok('kutu 4 kartında "Biliyordum" altında 35 gün yazar; Emin değilim için "yarın"; Bilmiyordum için "bugün"', /35\s*gün/.test(ekranMetni) && /yarın/i.test(ekranMetni) && /bugün/i.test(ekranMetni.replace(/bugün \d+\/\d+/g, '')), ekranMetni);

  // şıklı kipte (anlam) ipucu yok
  const siklar = []; for (let i = 1; i <= 6; i++) siklar.push(tohumKart(i, { kutu: 2, en: 'kelime' + i, tr: 'karşılık ' + i }));
  await durumYukle(s, sunucu.url, tohumDurum({ kartlar: siklar, ayarBosluk: { taban: 3, hedef: 10, kip: 'anlam' } }));
  await s.git(sunucu.url + 'index.html#bosluk');
  await s.bekle(`q('#bosluk-secenekler')`, { ms: 5000, ad: 'şıklı kip' });
  const sikMetin = await s.calistir(`return q('#bosluk-ekran').innerText.replace(/\\s+/g,' ')`);
  K.ok('şıklı kipte (anlam) ipucu metni yok (gün sonra / yarın / bugün tekrar)', !/gün sonra|yarın|bugün tekrar/i.test(sikMetin), sikMetin);

  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (tarayici) await tarayici.kapat(); sunucu.kapat(); });
