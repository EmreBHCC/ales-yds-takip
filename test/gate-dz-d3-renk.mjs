// KAPI DZ-D3: "Yazı rengi test sorusu renginde değil, silik olmuş." Gerçek headless Chrome (CDP), 390 px, açık VE koyu uygulama teması.
// Kural (sözleşme 7.3, eşik test/hedefler-dz.json kontrast_alt): Okuma alanındaki (#ok-alan) Kelime, Çerçeve ve Paragraf metinlerinin getComputedStyle(color) değeri
//   (1) test çözme ekranındaki soru metninin hesaplanan rengiyle AYNI ya da ondan daha KOYU (göreli parlaklık ≤), ve
//   (2) etkin arka plana göre WCAG kontrastı ≥ kontrast_alt (7:1) olmalı. Okunmuş (.gecti) ve açık olmayan (.ok-orta, "…") metin dahil. Düğmeler (kendi yüzeyleri var) ve onay kutuları hariç.
// Test sorusu rengi: soru-coz.css'in gerçek kuralı sayfada ölçülür: <p class="sc-soru st-metin"> sayfaya konup hesaplanan rengi okunur (sabit yazılmaz); koyu temada o renk açıktır
//   (metin rengi arka plana göre seçilir), bu yüzden (2) arka plan kontrastı asıl koruyucudur.
// İhlalde gözlenen: açık temada ".ok-w.gecti rgb(68,68,68) test sorusu rgb(21,38,29)'dan açık"; koyu temada "#ok-kelime rgb(232,241,236) beyaz kâğıt üstünde kontrast 1.2:1".
// Hesaplanan stille ölçülür (Dark Reader / ekran görüntüsüne güvenilmez).
// Çalıştır: node test/gate-dz-d3-renk.mjs
import { sleep } from './chrome-yardimci.mjs';
import { HEDEF, okumaTohum, kapiKos, sayfaHazirla, RENK_YARDIM_JS } from './gate-dz-yardimci.mjs';

const MIN = HEDEF.kontrast_alt;

const SORU_RENGI_JS = `${RENK_YARDIM_JS}
const p=document.createElement('p'); p.className='sc-soru st-metin'; p.textContent='Soru metni'; document.body.appendChild(p);
const c=ayir(getComputedStyle(p).color); p.remove(); return c;`;

/* #ok-alan altındaki metin taşıyan öğeler (düğme/girdi dışı): renk, etkin zemin, kontrast, parlaklık. */
const OLC_JS = `${RENK_YARDIM_JS}
const soru=ARG_SORU;
const kok=q('#ok-alan'); if(!kok) return {yok:true};
const liste=[];
qa('*',kok).forEach(e=>{
  if(e.closest('button')||e.tagName==='INPUT'||e.tagName==='BUTTON') return;
  const metin=[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim();
  if(!metin) return;
  if(!gorunur(e)) return;
  const cs=getComputedStyle(e), c=ayir(cs.color), bg=etkinBg(e);
  if(!c) return;
  const op=(()=>{let o=1; for(let n=e;n&&n!==document.body;n=n.parentElement){o*=parseFloat(getComputedStyle(n).opacity);} return o;})();
  const cc={r:c.r*c.a*op+bg.r*(1-c.a*op), g:c.g*c.a*op+bg.g*(1-c.a*op), b:c.b*c.a*op+bg.b*(1-c.a*op)};
  liste.push({sec:(e.id?'#'+e.id:'.'+String(e.className||e.tagName).trim().split(/\\s+/).join('.')), metin:metin.slice(0,24), renk:cs.color, oran:Math.round(oran(cc,bg)*100)/100, lum:lum(cc), soruLum:lum(soru), ayniRenk:Math.abs(c.r-soru.r)+Math.abs(c.g-soru.g)+Math.abs(c.b-soru.b)<3, zemin:'rgb('+Math.round(bg.r)+','+Math.round(bg.g)+','+Math.round(bg.b)+')'});
});
return {yok:false, liste};`;

async function olc(s, soru) {
  return s.calistir(OLC_JS.replace('ARG_SORU', JSON.stringify(soru)));
}
function degerlendir(ad, sonuc, soruRenk) {
  if (sonuc.yok) return [`${ad}: #ok-alan yok`];
  if (!sonuc.liste.length) return [`${ad}: ölçülecek metin bulunamadı`];
  const kusur = [];
  const soruStr = `rgb(${Math.round(soruRenk.r)},${Math.round(soruRenk.g)},${Math.round(soruRenk.b)})`;
  for (const m of sonuc.liste) {
    if (m.oran < MIN) kusur.push(`${ad} ${m.sec} "${m.metin}" ${m.renk} zemin ${m.zemin}: kontrast ${m.oran}:1 < ${MIN}:1`);
    else if (!m.ayniRenk && m.lum > m.soruLum + 0.002) kusur.push(`${ad} ${m.sec} "${m.metin}" ${m.renk} test sorusu ${soruStr}'dan daha açık (silik)`);
  }
  return kusur;
}

await kapiKos(['DZ-D3'], async ({ sunucu, tarayici, rapor }) => {
  const kusurlar = []; const ozet = [];
  for (const tema of ['acik', 'koyu']) {
    const durum = okumaTohum({ tema, metinSayisi: 3 });
    for (const [mod, kuru] of [['kelime', 'k'], ['cerceve', 'c'], ['paragraf', 'p']]) {
      const s = await sayfaHazirla(tarayici, sunucu, durum, { hash: '#okuma', ek: { 'ales-yds-takip:okuma-dil': 'en', 'ales-yds-takip:okuma-mod': mod, 'ales-yds-takip:okuma-kilavuz': '1' } });
      await s.bekle(`q('#ok-basla')`, { ad: `${tema}/${mod}: Başla` });
      const soru = await s.calistir(SORU_RENGI_JS);
      await s.dokun('#ok-basla');
      if (mod === 'kelime') await sleep(900);
      else if (mod === 'cerceve') { await s.bekle(`q('#ok-cerceve .ok-orta')`, { ad: 'çerçeve açıldı' }); await sleep(150); }
      else await sleep(1600);
      let o = await olc(s, soru);
      kusurlar.push(...degerlendir(`[${tema}/${mod}]`, o, soru));
      ozet.push(`${tema}/${mod}: ${o.yok ? 'yok' : o.liste.length + ' metin, en düşük kontrast ' + Math.min(...o.liste.map((x) => x.oran))}`);
      if (mod === 'cerceve') { // "…" gizli orta metni açılana kadar da (açık olmayan) ve açıldıktan sonra ölç
        await s.bekle(`q('#ok-cerceve .ok-orta.acik')`, { ms: 6000, ad: 'çerçeve ortası açıldı' });
        o = await olc(s, soru);
        kusurlar.push(...degerlendir(`[${tema}/cerceve-acik]`, o, soru));
      }
      await s.kapat();
    }
  }
  const tekil = [...new Set(kusurlar)].sort((a, b) => (/kontrast/.test(b) ? 1 : 0) - (/kontrast/.test(a) ? 1 : 0)); // kontrast ihlali (okunmaz) önce, "silik" sonra
  rapor('DZ-D3', tekil.length === 0, tekil.length ? `${tekil.length} kusur: ` + tekil.slice(0, 6).join(' | ') : 'tüm metinler test sorusu rengi ya da daha koyu, kontrast ≥ ' + MIN + ':1 (' + ozet.join('; ') + ')');
});
