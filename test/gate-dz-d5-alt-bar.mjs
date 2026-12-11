// KAPI DZ-D5: "Alttaki barı sevmedim." Gerçek headless Chrome (CDP), 360 ve 390 px. Ekranlar: Çalışma (#calis), Okuma (#okuma), Soru (#soru), Ayarlar (#ayar).
// Kural (sözleşme 7.5, eşik test/hedefler-dz.json alt_kenar_px): hiçbir ekranda position:fixed|sticky olup görünür alanın alt kenarına (alt 120 px içine) yapışan, #bildirim dışında
//   bir eleman yok (sayfa en üstteyken VE en altta, yani kaydırmayla yer değiştirmeyen); AYRICA footer.alt ya hiç yok ya da içerik (<main id="ana">) İÇİNDE (içeriğe gömülü).
//   Ön koşul: aria-hidden + pointer-events:none süs katmanı (.bocekler: ateş böcekleri, tüm görünümü kaplar) "bar" sayılmaz.
// Önce ekran görüntüsü + sayım raporu yazılır: reports/dz-d5-ekranlar/<ekran>-<genişlik>-<ust|alt>.png ve reports/dz-d5-ekranlar/sayim.json (karar IMPLEMENTATION.md'ye yazılır).
// İhlalde gözlenen: "footer.alt içerik dışında (main'den sonra, sayfanın en altında)".
// Çalıştır: node test/gate-dz-d5-alt-bar.mjs
import fs from 'node:fs';
import path from 'node:path';
import { sleep } from './chrome-yardimci.mjs';
import { HEDEF, RAPOR_KOK, okumaTohum, okumaKayit, kapiKos, sayfaHazirla, KAYDIRMA_JS } from './gate-dz-yardimci.mjs';

const BOLGE = HEDEF.alt_kenar_px;
const EKRANLAR = [['calis', '#calis', "q('#zamanlayici')"], ['okuma', '#okuma', "q('#okuma')"], ['soru', '#soru', "q('#ana') && q('#ana').children.length>0 && !q('#zamanlayici')"], ['ayar', '#ayar', "q('#ana') && q('#ana').textContent.indexOf('Yedek')>=0"]];

/* Alt bölgedeki sabit/yapışkan elemanlar (bildirim ve süs katmanı hariç). */
const TARA_JS = `
const H=window.innerHeight, bolge=${BOLGE};
const sonuc=[];
qa('body *').forEach(e=>{
  const cs=getComputedStyle(e);
  if(cs.position!=='fixed'&&cs.position!=='sticky') return;
  if(e.id==='bildirim'||e.closest('#bildirim')) return;
  const b=e.getBoundingClientRect();
  if(b.width<=0||b.height<=0||cs.display==='none'||cs.visibility==='hidden') return;
  const sus=e.closest('[aria-hidden="true"]')&&cs.pointerEvents==='none';
  if(sus) return;
  if(b.bottom>H-bolge && b.top<H) sonuc.push({sec:(e.id?'#'+e.id:e.tagName.toLowerCase()+(e.className?'.'+String(e.className).trim().split(/\\s+/).join('.'):'')), konum:cs.position, ust:Math.round(b.top), alt:Math.round(b.bottom), yuk:Math.round(b.height)});
});
const f=document.querySelector('footer.alt'), ana=document.querySelector('main');
return {sabit:sonuc, footer: f?{var:true, icerikte: !!(ana&&ana.contains(f)), ust:Math.round(f.getBoundingClientRect().top+window.scrollY), yuk:Math.round(f.getBoundingClientRect().height)}:{var:false}, bildirim:!!document.getElementById('bildirim')};`;

async function goruntu(s, yol) {
  const r = await s.gonder('Page.captureScreenshot', { format: 'png' });
  if (r.result && r.result.data) fs.writeFileSync(yol, Buffer.from(r.result.data, 'base64'));
}

await kapiKos(['DZ-D5'], async ({ sunucu, tarayici, rapor }) => {
  const klasor = path.join(RAPOR_KOK, 'dz-d5-ekranlar'); fs.mkdirSync(klasor, { recursive: true });
  const durum = () => okumaTohum({ okuma: [okumaKayit(1), okumaKayit(2)], metinSayisi: 3, calisma: 12, soruKayit: 8, hata: 3 });
  const sayim = [], kusur = [];
  for (const g of [390, 360]) {
    const s = await sayfaHazirla(tarayici, sunucu, durum(), { genislik: g, yukseklik: g === 390 ? 844 : 740, hash: '#calis' });
    for (const [ad, hash, hazir] of EKRANLAR) {
      await s.git(sunucu.url + 'index.html' + hash);
      await s.bekle(hazir, { ad: ad + ' ekranı' }); await sleep(400);
      const konumlar = [];
      for (const nokta of ['ust', 'alt']) {
        await s.calistir(nokta === 'ust' ? `window.scrollTo(0,0); return 1` : `window.scrollTo(0, document.documentElement.scrollHeight); return 1`);
        await sleep(300);
        const k = await s.calistir(KAYDIRMA_JS), t = await s.calistir(TARA_JS);
        await goruntu(s, path.join(klasor, `${ad}-${g}-${nokta}.png`));
        konumlar.push({ nokta, scrollY: k.y, sayfaYuk: k.yuk, ...t });
      }
      // kaydırmayla yer değiştirmeyen (iki konumda da alt bölgede olan) sabit/yapışkan elemanlar; sayfa kaydırılamıyorsa tek konum yeter
      const kaydirilabilir = konumlar[1].sayfaYuk > (g === 390 ? 844 : 740) + 40;
      const adlar = (k) => k.sabit.map((x) => x.sec);
      const kalici = kaydirilabilir ? adlar(konumlar[0]).filter((a) => adlar(konumlar[1]).includes(a)) : adlar(konumlar[1]);
      const f = konumlar[1].footer;
      sayim.push({ ekran: ad, genislik: g, kaydirilabilir, sabitAltElemanlar: kalici, footerAlt: f, bildirimVar: konumlar[1].bildirim, konumlar });
      if (kalici.length) kusur.push(`${ad}@${g}: alt ${BOLGE} px içinde sabit/yapışkan eleman: ${kalici.join(', ')}`);
      if (f.var && !f.icerikte) kusur.push(`${ad}@${g}: footer.alt içerik (main) dışında, sayfanın en altında (${f.yuk} px yüksekliğinde bar)`);
    }
    await s.kapat();
  }
  fs.writeFileSync(path.join(klasor, 'sayim.json'), JSON.stringify({ alt_kenar_px: BOLGE, ozet: sayim.map((x) => ({ ekran: x.ekran, genislik: x.genislik, sabitAlt: x.sabitAltElemanlar, footerAlt: x.footerAlt })), ayrinti: sayim }, null, 2), 'utf8');
  const tekil = [...new Set(kusur)];
  rapor('DZ-D5', tekil.length === 0, tekil.length ? `${tekil.length} ihlal: ${tekil.slice(0, 4).join(' | ')} (rapor: reports/dz-d5-ekranlar/sayim.json)` : `390/360 px, 4 ekran: alt ${BOLGE} px içinde sabit eleman yok, footer.alt ${sayim[0].footerAlt.var ? 'içerikte' : 'kaldırılmış'}`);
});
