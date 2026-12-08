// KAPI KB3: Bugün ekranı, gerçek headless Chrome, sabit örnek veri (test/bugun-fixture.js), sabit gün 2026-12-08 (saat taklidi CDP ile). goal-prompt-ab "B1", "VİTRİNLER 2", bölüm 9 KB3.
// Denetlenen: 390×844'te belge yüksekliği ≤ BUGUN_YUKSEKLIK_UST_PX (hedefler-ab.json; 3.150 px'ten); yatay taşma ≤ TASMA_PX (390×844 ve 360×640, kapalı ve açık);
//   rozet rafı ve yedek hatırlatması <details> içinde, varsayılan KAPALI ve görünmez; özet "Rozetler 6/12"; dokunulunca açılır ve içerik görünür;
//   en yakın sınav (YDS/1, 110 gün) TAM kart ("110 gün kaldı"), diğerleri (ALES/1 · 131 gün, ALES/2 · 215 gün) TEK satır;
//   Boşluk girişi, Soru modu, günün planı, hedefe yol, haftanın özeti yerinde.
// Çalıştır: node test/gate-kb3-bugun.mjs
// VARSAYIM: tek satır biçimi "AD · N gün" (örnekteki gibi " · " ayraçlı; ayraç · • | - – — olabilir) ve aynı öğe içinde birden çok sınav durabilir.
// VARSAYIM: "tek satır" = en fazla 3 satır yüksekliği (dar ekranda sarmalanabilir); tam kart bundan çok daha yüksektir.
import { sunucuBaslat, tarayiciBaslat, kontrolYarat, durumYukle, sleep } from './chrome-yardimci.mjs';
import fx from './bugun-fixture.js';

// Kapalı <details> içeriği: Chrome getClientRects()'i boş döndürmeyebilir; bu yüzden ata zincirinde kapalı details ve checkVisibility() da denetlenir.
const GOR = "const gor=(e)=>{ if(!e||!e.getClientRects().length||getComputedStyle(e).visibility==='hidden') return false; for(let p=e;p;p=p.parentElement){ if(p.tagName==='DETAILS'&&!p.open){ const sm=p.querySelector(':scope > summary'); if(!(sm&&sm.contains(e))) return false; } } return typeof e.checkVisibility!=='function'||e.checkVisibility(); };";
const K = kontrolYarat('KB3 Bugün: yükseklik ≤ hedef, <details> katlama, tam kart + tek satır sınav');
const sunucu = await sunucuBaslat();
let tarayici = null;
const H = fx.hedefAb();

await K.calistir(async () => {
  tarayici = await tarayiciBaslat();
  const s = await tarayici.sayfaAc({ genislik: 390, yukseklik: 844 });
  await fx.sabitGunKur(s, fx.BUGUN);

  for (const [g, y] of [[390, 844], [360, 640]]) {
    const ek = `[${g}×${y}]`;
    await s.boyut(g, y, true); await s.medya({ tema: 'light', azalt: false });
    await durumYukle(s, sunucu.url, fx.bugunDurum());
    await s.git(sunucu.url + 'index.html#bugun');
    await s.bekle(`q('#ana') && q('#ana').children.length>0`, { ad: 'Bugün çizildi' });
    await sleep(500);
    K.ok(`${ek} saat taklidi: bugün ${fx.BUGUN}`, (await s.calistir(GOR + `return bg()`)) === fx.BUGUN, await s.calistir(GOR + `return bg()`));

    // ---- yükseklik ve taşma (kapalı) ----
    const olc = () => s.calistir(GOR + `return {yuk: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight), tas:[document.documentElement.scrollWidth, window.innerWidth, document.body.scrollWidth]};`);
    const o1 = await olc();
    K.not(`${ek} belge yüksekliği (details kapalı): ${o1.yuk} px`);
    if (g === 390) K.ok(`${ek} belge yüksekliği ${o1.yuk} ≤ ${H.BUGUN_YUKSEKLIK_UST_PX} px (eskiden 3.150)`, o1.yuk <= H.BUGUN_YUKSEKLIK_UST_PX, o1);
    K.ok(`${ek} yatay taşma ≤ ${H.TASMA_PX} (kapalı)`, o1.tas[0] - o1.tas[1] <= H.TASMA_PX && o1.tas[2] - o1.tas[1] <= H.TASMA_PX, o1.tas);

    // ---- yerinde kalanlar ----
    const yerinde = await s.calistir(GOR + `const t=q('#ana').innerText; return {bosluk: gor(q('#bosluk-ac')), soru: gor(q('#soru-modu-ac')), plan:/Bugünün planı/.test(t), yol:/Hedefe yol/.test(t), ozet:/Haftanın özeti/.test(t)};`);
    K.ok(`${ek} Boşluk girişi, Soru modu, günün planı, hedefe yol, haftanın özeti yerinde`, Object.values(yerinde).every(Boolean), yerinde);

    // ---- sınav geri sayımı: tam kart + tek satır ----
    const sinav = await s.calistir(GOR + `
      const norm=(t)=>t.replace(/\\s+/g,' ').trim(); const ana=q('#ana');
      const tum=qa('*',ana).filter(e=>gor(e));
      const derin=(f)=>{ const a=tum.filter(f); return a.filter(e=>!a.some(c=>c!==e&&e.contains(c))); };
      const tam=derin(e=>{const t=norm(e.innerText); return t.includes('YDS/1')&&/\\b110\\b/.test(t)&&/gün kaldı/.test(t);});
      const satir=derin(e=>{const t=norm(e.innerText); return /ALES\\/1\\s*[·•|\\-–—]\\s*131\\s*gün/.test(t)&&/ALES\\/2\\s*[·•|\\-–—]\\s*215\\s*gün/.test(t);});
      const kaldi=norm(ana.innerText).match(/\\d+\\s*gün kaldı/g)||[];
      const b=(e)=>{const r=e.getBoundingClientRect(); const lh=parseFloat(getComputedStyle(e).lineHeight)||parseFloat(getComputedStyle(e).fontSize)*1.3; return {h:Math.round(r.height), satir:Math.round(r.height/lh*10)/10};};
      return {tam:tam.map(e=>({...b(e), etiket:e.tagName+(e.className?'.'+String(e.className).split(' ')[0]:'')})), satir:satir.map(e=>({...b(e), metin:norm(e.innerText).slice(0,70), kaldiVar:/gün kaldı/.test(norm(e.innerText))})), kaldi};`);
    K.ok(`${ek} en yakın sınav (YDS/1, 110 gün) tam kart: "110 gün kaldı"`, sinav.tam.length >= 1 && sinav.kaldi.length === 1 && /110/.test(sinav.kaldi[0]), sinav);
    K.ok(`${ek} tam kart yalnız bir tane ("gün kaldı" bir kez geçer)`, sinav.kaldi.length === 1, sinav.kaldi);
    K.ok(`${ek} diğerleri tek satır: "ALES/1 · 131 gün" ve "ALES/2 · 215 gün" aynı satırda`, sinav.satir.length >= 1 && sinav.satir[0].satir <= 3.2 && !sinav.satir[0].kaldiVar, sinav.satir);
    if (sinav.tam.length) K.ok(`${ek} tam kart tek satırdan belirgin yüksek (≥ 80 px)`, sinav.tam[0].h >= 80, sinav.tam);

    // ---- <details>: rozet rafı ve yedek hatırlatması ----
    const kuruluk = await s.calistir(GOR + `
      const norm=(t)=>t.replace(/\\s+/g,' ').trim();
      const oy=Logic.oyuncu(durum(), 38); const acik=oy.rozetler.filter(r=>r.acik).length, toplam=oy.rozetler.length;
      const dets=qa('details',q('#ana'));
      const rozetDet=dets.find(d=>{const sm=d.querySelector('summary'); return sm&&/Rozetler/.test(sm.textContent);});
      const adlar=oy.rozetler.map(r=>r.ad);
      let adVar=0, adGorunur=0;
      if(rozetDet) adlar.forEach(a=>{ const hepsi=qa('*',rozetDet).filter(x=>!x.closest('summary')&&x.children.length===0&&norm(x.textContent)===a); if(hepsi.length) adVar++; if(hepsi.some(x=>gor(x))) adGorunur++; });
      const yedekEl=qa('*',q('#ana')).filter(e=>/Henüz yedek almadın/.test(norm(e.textContent))); const yedekDerin=yedekEl.filter(e=>!yedekEl.some(c=>c!==e&&e.contains(c)))[0]||null;
      const yedekDet=yedekDerin?yedekDerin.closest('details'):null;
      if(rozetDet){ rozetDet.querySelector('summary').setAttribute('data-kapi-rozet','1'); }
      if(yedekDet){ yedekDet.querySelector('summary').setAttribute('data-kapi-yedek','1'); }
      return {acik, toplam, adlar:adlar.length, rozetDetVar:!!rozetDet, ozet:rozetDet?norm(rozetDet.querySelector('summary').textContent):null, rozetKapali:rozetDet?!rozetDet.open:null, adVar, adGorunur,
        yedekVar:!!yedekDerin, yedekDetVar:!!yedekDet, yedekKapali:yedekDet?!yedekDet.open:null, yedekGorunur:yedekDerin?gor(yedekDerin):null, ayniDetails: !!rozetDet && rozetDet===yedekDet};`);
    K.ok(`${ek} fixture rozet sayısı ${fx.ROZET_ACIK}/${fx.ROZET_TOPLAM}`, kuruluk.acik === fx.ROZET_ACIK && kuruluk.toplam === fx.ROZET_TOPLAM, kuruluk);
    K.ok(`${ek} rozet rafı <details> içinde ve özeti "Rozetler ${kuruluk.acik}/${kuruluk.toplam}"`, kuruluk.rozetDetVar && new RegExp('Rozetler\\s*·?\\s*' + kuruluk.acik + '\\s*/\\s*' + kuruluk.toplam).test(kuruluk.ozet || ''), kuruluk);
    K.ok(`${ek} rozet <details> varsayılan KAPALI; rozet adları DOM'da var ama görünmez`, kuruluk.rozetKapali === true && kuruluk.adVar === kuruluk.adlar && kuruluk.adGorunur === 0, kuruluk);
    K.ok(`${ek} yedek hatırlatması (Henüz yedek almadın) <details> içinde, varsayılan kapalı ve görünmez`, kuruluk.yedekVar && kuruluk.yedekDetVar && kuruluk.yedekKapali === true && kuruluk.yedekGorunur === false, kuruluk);

    if (kuruluk.rozetDetVar) {
      await s.dokun('[data-kapi-rozet]');
      await sleep(250);
      const acildi = await s.calistir(GOR + `const norm=(t)=>t.replace(/\\s+/g,' ').trim(); const d=q('[data-kapi-rozet]').closest('details'); const oy=Logic.oyuncu(durum(),38); const gsay=oy.rozetler.filter(r=>qa('*',d).some(b=>!b.closest('summary')&&b.children.length===0&&norm(b.textContent)===r.ad&&gor(b))).length; return {open:d.open, gorunen:gsay, toplam:oy.rozetler.length, tas:[document.documentElement.scrollWidth, window.innerWidth], yuk:Math.max(document.documentElement.scrollHeight, document.body.scrollHeight)};`);
      K.ok(`${ek} özete dokununca rozet rafı açılır ve ${acildi.toplam} rozetin hepsi görünür`, acildi.open === true && acildi.gorunen === acildi.toplam, acildi);
      K.ok(`${ek} açıkken yatay taşma ≤ ${H.TASMA_PX}`, acildi.tas[0] - acildi.tas[1] <= H.TASMA_PX, acildi.tas);
      K.not(`${ek} belge yüksekliği (rozet rafı açık): ${acildi.yuk} px`);
      await s.dokun('[data-kapi-rozet]'); await sleep(200);
      K.ok(`${ek} yeniden dokununca kapanır`, await s.calistir(GOR + `return !q('[data-kapi-rozet]').closest('details').open`));
    }
    if (kuruluk.yedekDetVar) {
      await s.calistir(GOR + `qa('details',q('#ana')).forEach(d=>{d.open=false}); return 1`);
      await s.dokun('[data-kapi-yedek]');
      await sleep(250);
      const y2 = await s.calistir(GOR + `const norm=(t)=>t.replace(/\\s+/g,' ').trim(); const e=qa('*',q('#ana')).filter(x=>/Henüz yedek almadın/.test(norm(x.textContent))); const d=e.map(x=>({v:gor(x)})); const a=qa('a',q('#ana')).find(x=>/Yedek al/.test(x.textContent)); return {gorunur:d.some(x=>x.v), yedekAl: a?gor(a):null, tas:[document.documentElement.scrollWidth, window.innerWidth]};`);
      K.ok(`${ek} yedek <details> açılınca hatırlatma ve "Yedek al" bağlantısı görünür`, y2.gorunur && y2.yedekAl === true && y2.tas[0] - y2.tas[1] <= H.TASMA_PX, y2);
    }
  }

  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (tarayici) await tarayici.kapat(); sunucu.kapat(); });
