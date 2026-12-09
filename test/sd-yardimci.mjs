// Paket F (Soru çöz sadeleştirme) SD1-SD8 kapıları için ORTAK yardımcılar. Kod yazan ajanlar bu dosyayı DEĞİŞTİRMEZ.
// Sözleşme: 🏰 300-Projects/ales-yds-takip/Soru-Coz-Sadelestirme.md ("Tasarım", "Sabit kimlikler", "Kapılar").
// İlke: SAYI ve GÖRÜNÜRLÜK ölçülür; kart/düğme etiketinin tam metni sabitlenmez (yalnız jargon regex'i ve yinelenen etiket denetiminde metinler karşılaştırılır).
// "Görünür" = netlik-fixture ARAC.gor (kapalı <details> içeriği, hidden ve görünmez öğeler dışarıda; kapalı details'in <summary>'si GÖRÜNÜR sayılır: "kapalı çubuk" budur).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { KOK } from './chrome-yardimci.mjs';
export * from './netlik2-yardimci.mjs';
import { NF, sleep, ac, git } from './netlik2-yardimci.mjs';

/* Bölüm haritası (sözleşme): ?ac= değeri -> birlikte GÖRÜNÜR olan bölüm kökleri. */
export const BOLUMLER = {
  test: ['#sd-test'],
  ekle: ['#sd-ekle', '#sd-paket'],
  kagit: ['#sd-kagit'],
  gecmis: ['#sd-ozet', '#sd-gecmis']
};
export const TUM_KOKLER = ['#sd-test', '#sd-ekle', '#sd-paket', '#sd-kagit', '#sd-ozet', '#sd-gecmis'];
export const hashAc = (b) => '#soru?ac=' + b;

/* Etkileşimli öğe seçicisi (form denetimleri dahil) ve etiket taşıyan öğeler (düğme/bağlantı/özet/başlık). */
const ETK = `button, a[href], summary, [role=button], input:not([type=hidden]), select, textarea`;
const ETIKET = `button, a[href], summary, [role=button], h1, h2, h3, h4`;

/* Açılış ölçümü: #ana içinde görünür kart/ana/kapalı çubuk/kart dışı etkileşim sayıları. */
export const ACILIS_JS = NF.ARAC + `
const ana=q('#ana'); if(!ana) return null;
const kartlar=qa('.sc-kart',ana).filter(gor);
const anaDugme=qa('.ana',ana).filter(gor);
const kapali=qa('summary',ana).filter(e=>gor(e)&&e.parentElement&&e.parentElement.tagName==='DETAILS'&&!e.parentElement.open);
const kartDisi=qa(${JSON.stringify(ETK)},ana).filter(gor).filter(e=>!e.closest('.sc-kart'));
const tan=(e)=>(e.id?'#'+e.id:e.tagName.toLowerCase())+':'+norm(e.textContent).slice(0,24);
return {kart:kartlar.length, kartKimlik:kartlar.map(e=>e.id||'(kimliksiz)'), anaSayi:anaDugme.length, anaKart:anaDugme.filter(e=>e.classList.contains('sc-kart')).length, anaMetin:anaDugme.map(tan),
  kapaliCubuk:kapali.length, kapaliMetin:kapali.map(tan), kartDisi:kartDisi.length, kartDisiMetin:kartDisi.map(tan)};`;

/* Bölüm durumu: hangi sd-* kökleri görünür, açılış kökü ve geri bağlantısı. */
export const DURUM_JS = NF.ARAC + `
const kokler=${JSON.stringify(TUM_KOKLER)};
const g=q('#sd-geri');
/* gorunur: kök gerçekten görünür (içerik açık). mevcut: ayrıca kapalı <details> kökünün başlık ÇUBUĞU görünüyorsa da sayılır (kapalı çubuk ekranda bir giriş noktasıdır). */
const mevcut=kokler.filter(k=>{ const e=q(k); if(!e) return false; if(gor(e)) return true; if(e.tagName==='DETAILS'){ const sm=e.querySelector(':scope > summary'); return !!sm&&gor(sm); } return false; });
return {hash:decodeURIComponent(location.hash), gorunur:kokler.filter(k=>gor(q(k))), mevcut, karar:gor(q('#soru-karar')), geri:gor(g), geriHref:g?g.getAttribute('href'):null};`;

/* Görünür etiketlerin tekilliği: "Test çöz: ayarlar" ile "Test çöz" aynı iş sayılır (anahtar = ilk ':', '(' ya da '·' öncesi). Kartta etiket = kartın ilk strong/başlık çocuğu, yoksa tüm metin.
   Tablo içindekiler ve TEKRARLI SATIR düğmeleri (aynı etiketli düğmeler, ortak atanın aynı etiket/sınıflı çocuklarında: soru listesinde her satırın "Sil"i) yinelenen sayılmaz. */
export const ETIKET_JS = NF.ARAC + `
const ana=q('#ana'); if(!ana) return null;
const etiket=(e)=>{ const c=e.querySelector(':scope > strong, :scope > b, :scope > h1, :scope > h2, :scope > h3, :scope > h4'); return norm((c||e).textContent); };
const anahtar=(t)=>t.toLocaleLowerCase('tr').split(/[:(·]/)[0].trim();
const l=qa(${JSON.stringify(ETIKET)},ana).filter(gor).filter(e=>!e.closest('table')).map(e=>({e,t:etiket(e),k:anahtar(etiket(e))})).filter(x=>x.k);
const grup={}; l.forEach(x=>{ (grup[x.k]=grup[x.k]||[]).push(x); });
const tekrarliSatir=(g)=>{ let nca=g[0].e; while(nca&&!g.every(x=>nca.contains(x.e))) nca=nca.parentElement; if(!nca) return false;
  const imza=g.map(x=>{ let c=x.e; while(c.parentElement&&c.parentElement!==nca) c=c.parentElement; return c===nca?'(kendisi)':c.tagName+'.'+c.className; });
  return imza.every(s=>s!=='(kendisi)'&&s===imza[0]); };
const yinelenen=Object.entries(grup).filter(([k,g])=>g.length>1&&!tekrarliSatir(g)).map(([k,g])=>({anahtar:k,metinler:g.map(x=>x.t)}));
return {toplam:l.length, yinelenen};`;

/* Boş banka: ac() hash'e banka=null ile gider. */
export const dolu = () => NF.bankaDolu({ konulu: true });
export async function acDolu(o, hash) { return ac(o, { banka: dolu(), hash }); }
export async function acBos(o, hash) { return ac(o, { banka: null, hash }); }

/* Gerçek dokunuş (CDP); başarısızlık istisnadır, JS tıklamaya düşmez. */
export async function dokun(s, secici) { await s.dokun(secici); await sleep(500); }
export const varMi = (s, secici) => s.calistir(`return !!q(${JSON.stringify(secici)});`);

/* Ekran görüntüsünü reports/<ad>.png yazar; {var, boyut}. */
export async function goruntuYaz(s, ad) {
  const r = await s.gonder('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  if (r.error || !r.result || !r.result.data) return { var: false, boyut: 0, hata: r.error ? r.error.message : 'veri yok' };
  const yol = path.join(KOK, 'reports', ad + '.png');
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  fs.writeFileSync(yol, Buffer.from(r.result.data, 'base64'));
  const boyut = fs.existsSync(yol) ? fs.statSync(yol).size : 0;
  return { var: fs.existsSync(yol), boyut, yol };
}

/* ---- 2. tur (SD9-SD13) ek yardımcılar ---- */
/* Kök içinde GÖRÜNÜR form alanları (kapalı <details> içindekiler hariç; type=hidden hariç; checkbox/radio dahil). Dönüş: kimlik listesi. */
export const ALANLAR_JS = (kok) => NF.ARAC + `const k=q(${JSON.stringify(kok)}); if(!k) return null; return qa('input:not([type=hidden]),select,textarea',k).filter(gor).map(e=>e.id||(e.type+':'+(e.name||'')));`;
/* Gerçekten ÇİZİLEN (hidden özniteliği CSS ile ezilse de görünen) öğe: ekranda kutusu var, display/visibility gizli değil. gor() hidden özniteliğine bakar, bu bakmaz. */
export const RENDERLI_JS = `const renderli=(e)=>{ if(!e||!e.getClientRects().length) return false; const c=getComputedStyle(e); return c.display!=='none'&&c.visibility!=='hidden'; };`;
/* Kök içinde metni birebir ilgili olan düğmelerden herhangi biri çiziliyor mu (hidden öznitelikli olanlar dahil aranır). */
export const DUGME_CIZILIYOR_JS = (kok, metin) => NF.ARAC + RENDERLI_JS + `const k=q(${JSON.stringify(kok)}); if(!k) return null; return qa('button',k).filter(b=>norm(b.textContent)===${JSON.stringify(metin)}).some(renderli);`;
export const KRONOMETRE_KEY = 'ales-yds-takip:soru-kronometre';
/* Önceki sayfadan kalan kronometre kaydını siler (aynı kaynak; sayfa yüklenmemişse sessizce geçer). */
export async function kronometreSifirla(s) { try { await s.calistir(`localStorage.removeItem(${JSON.stringify(KRONOMETRE_KEY)}); return true;`); } catch { } }
/* 1x1 PNG yazıp dosya yoludunu döndürür; DOM.setFileInputFiles ile gerçek dosya seçimi. */
export async function dosyaSec(s, secici, yol) {
  const d = await s.gonder('DOM.getDocument', { depth: 0 });
  const n = await s.gonder('DOM.querySelector', { nodeId: d.result.root.nodeId, selector: secici });
  if (!n.result || !n.result.nodeId) throw new Error('dosya girdisi yok: ' + secici);
  await s.gonder('DOM.setFileInputFiles', { nodeId: n.result.nodeId, files: [yol] });
}
export function ornekPng() {
  const yol = path.join(os.tmpdir(), 'sd-ornek-' + process.pid + '.png');
  fs.writeFileSync(yol, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
  return yol;
}

/* ---- 4. tur (SD14-SD16) ek yardımcılar ---- */
/* Hızlı gerçek dokunuş: öğenin merkezi BİR KEZ hesaplanır, sonra `adet` tam tıklama (fare basma+bırakma, CDP) `aralik` ms arayla gönderilir; dokun()'daki 500 ms uyku ve her dokunuştaki
   yeniden merkezleme (≈150 ms) YOKTUR. Ekran ilk dokunuşta yeniden çizilse de ikinci dokunuş AYNI koordinata gider (kullanıcının parmağı gibi). Dönüş: merkez {x,y}. */
export async function hizliDokun(s, secici, adet = 2, aralik = 100) {
  const m = await s._merkez(secici);
  for (let i = 0; i < adet; i++) {
    await s.gonder('Input.dispatchMouseEvent', { type: 'mousePressed', x: m.x, y: m.y, button: 'left', clickCount: 1 });
    await s.gonder('Input.dispatchMouseEvent', { type: 'mouseReleased', x: m.x, y: m.y, button: 'left', clickCount: 1 });
    s.dokunus++;
    if (i < adet - 1) await sleep(aralik);
  }
  return { x: m.x, y: m.y };
}
export const SORU_KAYIT_JS = `const d=durum(); const k=d.soruKayit||[]; return {n:k.length, soru:k.reduce((a,r)=>a+(+r.soru||0),0)};`;
export const kronometreKaydi = (s) => s.calistir(`return localStorage.getItem(${JSON.stringify(KRONOMETRE_KEY)});`);
/* Kök içinde görünür, metni birebir `metin` olan düğmeye geçici [data-kapi-dugme] işareti koyar; dönüş: bulundu mu. */
export async function isaretle(s, kok, metin) {
  return s.calistir(NF.ARAC + `qa('[data-kapi-dugme]').forEach(x=>x.removeAttribute('data-kapi-dugme')); const k=q(${JSON.stringify(kok)})||document; const e=tiklar(k).find(x=>norm(x.textContent)===${JSON.stringify(metin)}); if(!e) return false; e.setAttribute('data-kapi-dugme','1'); return true;`);
}
