// KAPI DZ-D2 (a, b, c): "Başla'ya her bastığımda hız artıyor." Gerçek headless Chrome (CDP), 390 px, GERÇEK fare tıklaması.
// Mekanizma varsayımı: her başlatma/yenileme önceki zamanlayıcıyı temizlemezse sayaçlar üst üste biner ve hız katlanır. Kapı bunu iki yolla yakalar:
//   (1) Etkin "tik" zamanlayıcıları (setInterval gecikmesi ≤ 5000 ms ya da okuma.js setTimeout'u; kalıcı 60000 ms gunKontrol sayılmaz) ≤ aktif_zamanlayici_ust,
//   (2) Gözlenen hız: Kelime/Paragraf'ta kelime/sn, seçili hızın (#ok-hiz / 60) ±hiz_tolerans_yuzde'si içinde; Çerçeve'de adım/sn, yenilemesiz ilk turla ±aynı yüzde;
//       Çalışma zamanlayıcıları ve soru kronometresi: ekran 3 kez yenilendikten sonra sayaç sayac_pencere_sn içinde sayac_tolerans_sn kadar ilerler.
// "Yenileme": Başla'ya basmadan önce ekran 3 kez yeniden çizilir (Okuma: kip düğmesine tıklama; Çalışma/Soru: hashchange). setInterval/setTimeout izleme sarmalayıcısı
//   Page.addScriptToEvaluateOnNewDocument ile sayfa yüklenmeden kurulur. Eşikler test/hedefler-dz.json'dan.
// DİKKAT: Bu kapı, mevcut kodda (headless) Emre'nin telefonundaki hızlanmayı yeniden ÜRETEMEDİ; sızıntı enjekte eden DZ_SINA=sizinti ile kapının duyarlılığı gösterilir.
// Çalıştır: node test/gate-dz-d2-basla-hiz.mjs  (kapı duyarlılık denemesi: DZ_SINA=sizinti node test/gate-dz-d2-basla-hiz.mjs)
import { sleep } from './chrome-yardimci.mjs';
import { HEDEF, okumaTohum, kapiKos, sayfaHazirla } from './gate-dz-yardimci.mjs';

const TIK_JS = `return window.__zm.aktif().filter(x=>(x.tur==='interval'&&x.gecikme<=5000)||(x.tur==='timeout'&&/okuma\\.js/.test(x.dosya)||(x.tur==='timeout'&&x.gecikme<=5000&&/app\\.js|pomodoro\\.js|soru-coz\\.js/.test(x.dosya)))).map(x=>x.tur+':'+x.gecikme+':'+x.dosya);`;
const UST = HEDEF.aktif_zamanlayici_ust, TOL = HEDEF.hiz_tolerans_yuzde / 100, PENCERE = HEDEF.sayac_pencere_sn, SAPMA = HEDEF.sayac_tolerans_sn;
const YENILE_HASH = `window.dispatchEvent(new HashChangeEvent('hashchange')); return 1`;
const EK = (mod) => ({ 'ales-yds-takip:okuma-dil': 'en', 'ales-yds-takip:okuma-mod': mod, 'ales-yds-takip:okuma-kilavuz': '1' });

/* Mod için Okuma sayfası; 3 kez yenile + Başla; sonra pencere içinde hız ölç. */
async function okumaHiz(tarayici, sunucu, mod, tur) {
  const s = await sayfaHazirla(tarayici, sunucu, okumaTohum({ metinSayisi: 2 }), { hash: '#okuma', zamanci: true, ek: EK(mod) });
  await s.bekle(`q('#ok-basla')&&q('#ok-hiz')`, { ad: mod + ' ekranı' });
  const hiz = await s.calistir(`return +q('#ok-hiz').value`);
  // gözlemci: kip başına ilerleme olayı sayacı (ekran yeniden çizilse de gövdeden izlenir)
  const olay = { kelime: `n.id==='ok-kelime'||(n.closest&&n.closest('#ok-kelime'))`, cerceve: `n.closest&&n.closest('#ok-sayac')||n.id==='ok-sayac'`, paragraf: `false` }[mod];
  await s.calistir(`window.__ilerle=0; new MutationObserver((ml)=>{ml.forEach(m=>{const n=m.target.nodeType===1?m.target:m.target.parentElement; if(n&&(${olay})) window.__ilerle++;});}).observe(document.body,{childList:true,characterData:true,subtree:true}); return 1`);
  const tikler = [];
  for (let i = 0; i < tur; i++) {
    await s.dokun('#ok-basla'); await sleep(900);
    tikler.push(await s.calistir(TIK_JS));
    await s.dokun('#ok-mod-' + mod); await sleep(300); // ekranı yeniden çiz (durdurur)
  }
  if (mod === 'cerceve') { // tek cümle gösterilir: "…" ortası açılana dek gecikme = bir adım; hız = 1/gecikme
    await s.calistir(`window.__acik=0; new MutationObserver(()=>{ if(!window.__acik && document.querySelector('#ok-cerceve .ok-orta.acik')) window.__acik=Date.now(); }).observe(document.body,{attributes:true,childList:true,subtree:true}); return 1`);
    const c0 = Date.now(); await s.dokun('#ok-basla'); await sleep(500);
    tikler.push(await s.calistir(TIK_JS));
    await s.bekle(`window.__acik>0`, { ms: 20000, ad: 'çerçeve ortası açıldı' });
    const acik = await s.calistir(`return window.__acik`);
    const gec = (acik - c0) / 1000;
    await s.kapat();
    return { hiz, beklenen: NaN, gozlenen: 1 / gec, sn: gec, tikler };
  }
  await s.dokun('#ok-basla'); await sleep(700);
  tikler.push(await s.calistir(TIK_JS));
  const w0 = await s.calistir(`window.__ilerle=0; return qa('.ok-w.gecti').length`); const t0 = Date.now();
  await sleep(7000);
  const w1 = await s.calistir(`return {ilerle:window.__ilerle, gecti:qa('.ok-w.gecti').length}`); const sn = (Date.now() - t0) / 1000;
  const hizGoz = mod === 'paragraf' ? (w1.gecti - w0) / sn : w1.ilerle / sn;
  await s.kapat();
  return { hiz, beklenen: hiz / 60, gozlenen: hizGoz, sn, tikler };
}

await kapiKos(['DZ-D2a', 'DZ-D2b', 'DZ-D2c'], async ({ sunucu, tarayici, rapor }) => {
  const tikEn = (t) => Math.max(...t.map((x) => x.length));
  // ---- a: Kelime, 3 yenile + Başla
  const a = await okumaHiz(tarayici, sunucu, 'kelime', 3);
  const aSapma = Math.abs(a.gozlenen - a.beklenen) / a.beklenen;
  const aKus = [];
  if (tikEn(a.tikler) > UST) aKus.push(`etkin zamanlayıcı ${tikEn(a.tikler)} > ${UST} (${[...new Set(a.tikler.flat())].join(', ')})`);
  if (aSapma > TOL) aKus.push(`hız ${a.gozlenen.toFixed(2)} kelime/sn, beklenen ${a.beklenen.toFixed(2)} (${a.hiz}/dk), sapma %${(aSapma * 100).toFixed(0)} > %${HEDEF.hiz_tolerans_yuzde}`);
  rapor('DZ-D2a', aKus.length === 0, aKus.length ? 'Kelime, 3 Başla/yenile sonrası: ' + aKus.join('; ') : `Kelime: ${a.gozlenen.toFixed(2)} kelime/sn (beklenen ${a.beklenen.toFixed(2)}), etkin zamanlayıcı ≤ ${tikEn(a.tikler)}`);

  // ---- b: Çerçeve (yenilemesiz taban ile) + Paragraf (kelime/sn)
  const cTaban = await okumaHiz(tarayici, sunucu, 'cerceve', 0);
  const c3 = await okumaHiz(tarayici, sunucu, 'cerceve', 3);
  const p3 = await okumaHiz(tarayici, sunucu, 'paragraf', 3);
  const bKus = [];
  const cSapma = cTaban.gozlenen > 0 ? Math.abs(c3.gozlenen - cTaban.gozlenen) / cTaban.gozlenen : 1;
  if (tikEn(c3.tikler) > UST) bKus.push(`Çerçeve etkin zamanlayıcı ${tikEn(c3.tikler)} > ${UST} (${[...new Set(c3.tikler.flat())].join(', ')})`);
  if (cTaban.gozlenen <= 0) bKus.push('Çerçeve taban ölçümü ilerleme göremedi (0 adım/sn)');
  else if (cSapma > TOL) bKus.push(`Çerçeve ${c3.gozlenen.toFixed(2)} adım/sn (${c3.sn.toFixed(2)} sn/adım), yenilemesiz ${cTaban.gozlenen.toFixed(2)} (${cTaban.sn.toFixed(2)} sn/adım), sapma %${(cSapma * 100).toFixed(0)} > %${HEDEF.hiz_tolerans_yuzde}`);
  const pSapma = Math.abs(p3.gozlenen - p3.beklenen) / p3.beklenen;
  if (tikEn(p3.tikler) > UST) bKus.push(`Paragraf etkin zamanlayıcı ${tikEn(p3.tikler)} > ${UST} (${[...new Set(p3.tikler.flat())].join(', ')})`);
  if (pSapma > TOL) bKus.push(`Paragraf ${p3.gozlenen.toFixed(2)} kelime/sn, beklenen ${p3.beklenen.toFixed(2)} (${p3.hiz}/dk), sapma %${(pSapma * 100).toFixed(0)} > %${HEDEF.hiz_tolerans_yuzde}`);
  rapor('DZ-D2b', bKus.length === 0, bKus.length ? '3 Başla/yenile sonrası: ' + bKus.join('; ') : `Çerçeve ${c3.gozlenen.toFixed(2)} adım/sn (taban ${cTaban.gozlenen.toFixed(2)}), Paragraf ${p3.gozlenen.toFixed(2)} kelime/sn (beklenen ${p3.beklenen.toFixed(2)}), etkin zamanlayıcı ≤ ${Math.max(tikEn(c3.tikler), tikEn(p3.tikler))}`);

  // ---- c: Çalışma Serbest + Pomodoro ve soru kronometresi: 3 yenile, sonra pencere içinde sayaç
  const cKus = [], cOz = [];
  const dk = (m, sn) => m * 60 + sn;
  const oku = (m) => { const r = String(m).match(/(\d+):(\d+)/); return r ? dk(+r[1], +r[2]) : NaN; };
  const sayac = async (ad, ac, baslat, sec, yon) => {
    const s = await sayfaHazirla(tarayici, sunucu, okumaTohum({ metinSayisi: 1 }), { hash: ac.hash, zamanci: true });
    await s.bekle(ac.hazir, { ad: ad + ' ekranı' });
    await baslat(s);
    for (let i = 0; i < 3; i++) { await s.calistir(YENILE_HASH); await sleep(400); }
    await s.bekle(ac.hazir, { ad: ad + ' yenilendikten sonra' });
    const tik = await s.calistir(TIK_JS);
    const v0 = oku(await s.calistir(`return (q(${JSON.stringify(sec)})||{}).textContent`));
    await sleep(PENCERE * 1000);
    const v1 = oku(await s.calistir(`return (q(${JSON.stringify(sec)})||{}).textContent`));
    await s.kapat();
    const ilerle = yon * (v1 - v0);
    if (!(Math.abs(ilerle - PENCERE) <= SAPMA)) cKus.push(`${ad}: sayaç ${PENCERE} sn'de ${isNaN(ilerle) ? 'okunamadı' : ilerle + ' sn'} ilerledi (${v0}→${v1}; ${PENCERE}±${SAPMA} beklenir)`);
    if (tik.length > UST) cKus.push(`${ad}: etkin zamanlayıcı ${tik.length} > ${UST} (${tik.join(', ')})`);
    cOz.push(`${ad} ${ilerle} sn, ${tik.length} zamanlayıcı`);
  };
  await sayac('Çalışma Serbest', { hash: '#calis', hazir: `q('#zm-serbest-kutu')` }, async (s) => { await s.dokun('#zm-serbest'); await s.dokun('#zm-serbest-kutu button.ana'); await sleep(300); }, '#zm-serbest-kutu .zaman', 1);
  await sayac('Çalışma Pomodoro', { hash: '#calis', hazir: `q('#pom-saat')` }, async (s) => { await s.dokun('#zm-pomodoro'); await s.dokun('#pom-ana'); await sleep(300); }, '#pom-saat', -1);
  await sayac('Soru kronometre', { hash: '#soru?ac=kagit', hazir: `qa('button').some(b=>b.textContent==='Soruyu başlat'||b.textContent==='Çözüldü, bitir')` }, async (s) => { await s.calistir(`qa('button').find(b=>b.textContent==='Soruyu başlat').click(); return 1`); await sleep(300); }, '.zaman', 1);
  rapor('DZ-D2c', cKus.length === 0, cKus.length ? '3 yenileme sonrası: ' + cKus.join('; ') : cOz.join('; '));
});
