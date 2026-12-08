// KAPI NB4: Soru çöz karar ekranı, gerçek headless Chrome. goal-prompt-e bölüm 9 NB4, E1, E2.
// Denetlenen (390×844 ve 360×640, saat 2026-12-08 taklit, GERÇEK dokunuşlar):
//   BOŞ banka: ilk 844 px'te bir [data-adim] ve TAM BİR görünür .ana düğmesi, "Soru ekle" görünür, #sc-* kartları görünmez;
//   DOLU banka: "Ne yapmak istiyorsun?" ve #sc-hizli / #sc-test / #sc-kagit görünür, ilk ekranda tam bir .ana; #sc-hizli → #soru-modu; #sc-test → #sbf-kip ve #sb-test-baslat görünür;
//   #sc-kagit → #sd-kagit açılır, soru kronometresi ve "Süresiz ekle" görünür; Süresiz ekle gerçekten soruKayit ekler;
//   #sd-ekle, #sd-kagit, #sd-paket varsayılan KAPALI (içerik görünmez), özetine dokununca AÇILIR (#sb-dosya-sec, #sb-paket-resim görünür), yeniden dokununca kapanır;
//   yatay taşma 0 (kapalı ve açık), yeni kart ve özetler >= 48 px, yeni metinlerde kontrast >= 4.5 (açık ve koyu tema).
// Çalıştır: node test/gate-nb4-soru-ekran.mjs
// VARSAYIM: dokunma ve kontrast taramasının kapsamı YALNIZ yeni öğelerdir (#sc-* kartları ve #sd-* özetleri): içindeki eski form girdileri bu kapıda taranmaz (eski kapılar QB*/KB* sürer).
import { kur, NF, fx, sleep, tikla, alanDoldur, detayAc, ac, git, gorunurMu, gorunurMetin, metinleDokun, dugmeVar, etiketDoldur, durumOku } from './netlik-yardimci.mjs';
import { kontrolYarat, KONTRAST_TARA_JS } from './chrome-yardimci.mjs';

const K = kontrolYarat('NB4 Soru çöz: karar ekranı, üç kart, katlı bakım bölümleri');
let o = null;
const H = NF.hedefOku();
const KOKLER = "['#bosluk-ekran','#bosluk-sayac','#bosluk-cik']";
const YENI_KOKLER = "['#sc-hizli','#sc-test','#sc-kagit','#sd-ekle > summary','#sd-kagit > summary','#sd-paket > summary']";
const KONTRAST = KONTRAST_TARA_JS.replace(KOKLER, YENI_KOKLER);
const TASMA = `return {g:document.documentElement.scrollWidth, b:document.body.scrollWidth, i:window.innerWidth};`;
const DOKUNMA = NF.ARAC + `const l=[...qa('#sc-hizli, #sc-test, #sc-kagit'), ...qa('#sd-ekle > summary, #sd-kagit > summary, #sd-paket > summary')].filter(gor); const k=[]; l.forEach(e=>{ const b=e.getBoundingClientRect(); if(b.width<47.99||b.height<47.99) k.push({sec:e.id||e.tagName, w:Math.round(b.width), h:Math.round(b.height)}); }); return {sayi:l.length, kucukler:k};`;
const KAPALI_MI = (id) => NF.ARAC + `const d=q('#${id}'); if(!d) return {var:false}; const ic=qa('*',d).filter(x=>!x.closest('summary')&&x.children.length===0&&norm(x.textContent)); return {var:true, details:d.tagName==='DETAILS', acik:!!d.open, icGorunen:ic.filter(gor).length, icToplam:ic.length};`;

await K.calistir(async () => {
  o = await kur();
  const s = o.s, bos = null, dolu = NF.bankaDolu({ konulu: true });
  for (const [g, y] of [[390, 844], [360, 640]]) {
    const ek = `[${g}×${y}]`;
    await s.boyut(g, y, true); await s.medya({ tema: 'light', azalt: false });

    // ---- boş banka ----
    await ac(o, { durum: NF.durumIskelet(), banka: bos, hash: '#soru' });
    const e0 = await s.calistir(NF.ILK_EKRAN_JS);
    if (e0.adim === 0) K.dur(`${ek} boş banka: ilk 844 px'te [data-adim] yok: özellik henüz yazılmadı (Soru çöz tek adım kartı)`, e0);
    K.ok(`${ek} boş banka: ilk ekranda tam BİR görünür [data-adim]`, e0.adim === 1, e0);
    K.ok(`${ek} boş banka: ilk ekranda tam BİR görünür .ana (şimdi ${e0.ana})`, e0.ana === 1, e0);
    K.ok(`${ek} boş banka: "Soru ekle" görünür`, (await dugmeVar(s, '#ana', 'Soru ekle')).var || (await s.calistir(NF.ARAC + `return qa('*',q('#ana')).some(e=>e.children.length===0&&/Soru ekle/.test(norm(e.textContent))&&gor(e))`)));
    for (const k of ['sc-hizli', 'sc-test', 'sc-kagit']) K.ok(`${ek} boş banka: #${k} görünmez`, !(await gorunurMu(s, '#' + k)));
    const t0 = await s.calistir(TASMA); K.ok(`${ek} boş banka: yatay taşma ${H.TASMA_PX}`, t0.g - t0.i <= H.TASMA_PX && t0.b - t0.i <= H.TASMA_PX, t0);

    // ---- dolu banka ----
    await ac(o, { durum: NF.durumIskelet(), banka: dolu, hash: '#soru' });
    const e1 = await s.calistir(NF.ILK_EKRAN_JS);
    K.ok(`${ek} dolu banka: ilk ekranda tam BİR görünür .ana`, e1.ana === 1, e1);
    K.ok(`${ek} dolu banka: "Ne yapmak istiyorsun?" görünür`, /Ne yapmak istiyorsun\?/.test(await gorunurMetin(s, '#ana')), (await gorunurMetin(s, '#ana')).slice(0, 200));
    for (const k of ['sc-hizli', 'sc-test', 'sc-kagit']) K.ok(`${ek} dolu banka: #${k} görünür`, await gorunurMu(s, '#' + k));
    for (const k of ['sd-ekle', 'sd-kagit', 'sd-paket']) {
      const d = await s.calistir(KAPALI_MI(k));
      K.ok(`${ek} #${k} <details>, varsayılan KAPALI, içeriği görünmez`, d.var && d.details && !d.acik && d.icGorunen === 0 && d.icToplam > 0, d);
    }
    const t1 = await s.calistir(TASMA); K.ok(`${ek} dolu banka: yatay taşma ${H.TASMA_PX}`, t1.g - t1.i <= H.TASMA_PX && t1.b - t1.i <= H.TASMA_PX, t1);
    const dk = await s.calistir(DOKUNMA);
    K.ok(`${ek} yeni kart ve özetler >= ${H.DOKUNMA_PX} px (${dk.sayi} öğe)`, dk.sayi >= 6 && dk.kucukler.length === 0, dk);
    const kn = await s.calistir(KONTRAST);
    K.ok(`${ek} yeni metinlerde kontrast >= ${H.KONTRAST_MIN} (en düşük ${kn.enDusuk}, ${kn.sayi} metin)`, kn.sayi > 0 && kn.dusukler.length === 0, kn);
    if (g === 390) {
      await s.medya({ tema: 'dark', azalt: false }); await sleep(200);
      const kd = await s.calistir(KONTRAST);
      K.ok(`${ek} koyu temada kontrast >= ${H.KONTRAST_MIN} (en düşük ${kd.enDusuk})`, kd.sayi > 0 && kd.dusukler.length === 0, kd);
      await s.medya({ tema: 'light', azalt: false });
    }

    // ---- kartlar ----
    await tikla(s, '#sc-hizli'); await sleep(500);
    K.ok(`${ek} #sc-hizli Soru moduna götürür (#soru-modu)`, (await s.calistir(`return location.hash`)).split('?')[0] === '#soru-modu', await s.calistir(`return location.hash`));
    await git(o, '#soru');
    await tikla(s, '#sc-test'); await sleep(400);
    K.ok(`${ek} #sc-test #sbf-kip ve #sb-test-baslat'ı gösterir`, (await gorunurMu(s, '#sbf-kip')) && (await gorunurMu(s, '#sb-test-baslat')));
    await git(o, '#ayar'); await git(o, '#soru'); await sleep(300);
    await tikla(s, '#sc-kagit'); await sleep(400);
    const kg = await s.calistir(KAPALI_MI('sd-kagit'));
    K.ok(`${ek} #sc-kagit #sd-kagit'i açar`, kg.acik === true && kg.icGorunen > 0, kg);
    const kt = await gorunurMetin(s, '#sd-kagit');
    K.ok(`${ek} açık #sd-kagit'te soru kronometresi ve "Süresiz ekle" görünür`, /kronometre/i.test(kt || '') && /Süresiz ekle/.test(kt || ''), kt);
    if (g === 390) {
      const sk0 = (await durumOku(s)).soruKayit.length;
      await etiketDoldur(s, '#sd-kagit', 'Soru sayısı', 7);
      await metinleDokun(s, '#sd-kagit', 'Soruları ekle'); await sleep(400);
      const sk = (await durumOku(s)).soruKayit;
      K.ok('Süresiz ekle gerçekten bir soruKayit ekler (7 soru)', sk.length === sk0 + 1 && sk[sk.length - 1].soru === 7, sk);
    }
    const t2 = await s.calistir(TASMA); K.ok(`${ek} açık #sd-kagit ile yatay taşma ${H.TASMA_PX}`, t2.g - t2.i <= H.TASMA_PX && t2.b - t2.i <= H.TASMA_PX, t2);

    // ---- özetlere gerçek dokunuş ----
    await ac(o, { durum: NF.durumIskelet(), banka: dolu, hash: '#soru' });
    for (const [k, ic] of [['sd-ekle', '#sb-dosya-sec'], ['sd-paket', '#sb-paket-resim']]) {
      await s.calistir(`const sm=q('#${k} > summary'); if(sm) sm.setAttribute('data-kapi-ozet2','1'); return !!sm;`);
      const var_ = await s.calistir(`return !!q('[data-kapi-ozet2]')`);
      if (!var_) { K.ok(`${ek} #${k} özeti var`, false); continue; }
      await tikla(s, '[data-kapi-ozet2]'); await sleep(250);
      const ac1 = await s.calistir(NF.ARAC + `return {acik:q('#${k}').open, ic:!!q(${JSON.stringify(ic)})&&gor(q(${JSON.stringify(ic)}))};`);
      K.ok(`${ek} #${k} özetine dokununca açılır ve ${ic} görünür`, ac1.acik && ac1.ic, ac1);
      const tx = await s.calistir(TASMA); K.ok(`${ek} #${k} açıkken yatay taşma ${H.TASMA_PX}`, tx.g - tx.i <= H.TASMA_PX && tx.b - tx.i <= H.TASMA_PX, tx);
      await tikla(s, '[data-kapi-ozet2]'); await sleep(250);
      K.ok(`${ek} #${k} yeniden dokununca kapanır`, await s.calistir(`return !q('#${k}').open`));
      await s.calistir(`q('[data-kapi-ozet2]').removeAttribute('data-kapi-ozet2'); return true;`);
    }
  }
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
