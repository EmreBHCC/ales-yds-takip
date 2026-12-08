// Paket E NB kapıları için ORTAK Chrome akışı yardımcıları (chrome-yardimci.mjs'e dokunmadan). Kod yazan ajanlar bu dosyayı DEĞİŞTİRMEZ.
import { createRequire } from 'node:module';
import { sunucuBaslat, tarayiciBaslat, durumYukle, bankaTemizle, bankaTohumla, soruHazirBekle, sleep, tikla, alanDoldur, detayAc } from './chrome-yardimci.mjs';
const require = createRequire(import.meta.url);
export const NF = require('./netlik-fixture.js');
export const fx = NF.bf;
export { sleep, tikla, alanDoldur, detayAc };

/* Sunucu + tarayıcı + sayfa (sabit gün 2026-12-08). kapat() ikisini de kapatır. */
export async function kur(genislik = 390, yukseklik = 844) {
  const sunucu = await sunucuBaslat();
  let tarayici = null;
  try {
    tarayici = await tarayiciBaslat();
    const s = await tarayici.sayfaAc({ genislik, yukseklik });
    await fx.sabitGunKur(s, fx.BUGUN);
    return { sunucu, tarayici, s, url: sunucu.url, kapat: async () => { try { if (tarayici) await tarayici.kapat(); } finally { sunucu.kapat(); } } };
  } catch (e) { try { if (tarayici) await tarayici.kapat(); } catch { } sunucu.kapat(); throw e; }
}
/* Durumu ve bankayı kurup hash'e gider; #ana çizilince döner. banka: bankaDolu() | null (boş). */
export async function ac(o, { durum, banka, hash }) {
  const { s, url } = o;
  await durumYukle(s, url, durum || NF.durumIskelet());
  await s.git(url + 'index.html#soru');
  await soruHazirBekle(s);
  await bankaTemizle(s);
  if (banka) await bankaTohumla(s, banka);
  await s.git('about:blank');
  await s.git(url + 'index.html' + (hash || '#bugun'));
  await s.bekle(`q('#ana') && q('#ana').children.length>0`, { ms: 10000, ad: '#ana çizildi (' + hash + ')' });
  await s.calistir(`await (window.__soru && window.__soru.hazir); return true;`);
  await sleep(350);
}
/* Hash'e (sayfa yeniden yüklenmeden) gider. */
export async function git(o, hash) {
  await o.s.calistir(`location.hash=${JSON.stringify(hash)}; return true;`);
  await sleep(350);
}
/* Görünür metin (kapalı details içeriği hariç), boşluklar sadeleşmiş. */
export const gorunurMetin = (s, secici) => s.calistir(NF.ARAC + `const e=q(${JSON.stringify(secici)}); if(!e) return null; return norm(e.innerText);`); // innerText: kapalı <details> içeriği ve gizli öğeler dışarıda kalır; satır içi <strong> sayıyı bölmez
export const gorunurMu = (s, secici) => s.calistir(NF.ARAC + `return gor(q(${JSON.stringify(secici)}));`);
/* Metne göre görünür düğme/bağlantı/özet: gerçek dokunuş için geçici işaret koyar. */
export async function metinleDokun(s, kok, metin, o = {}) {
  const ok = await s.calistir(NF.ARAC + `qa('[data-kapi-dugme]').forEach(x=>x.removeAttribute('data-kapi-dugme')); const k=q(${JSON.stringify(kok)})||document; const re=${o.re ? 'new RegExp(' + JSON.stringify(metin) + ')' : 'null'}; const e=tiklar(k).find(x=>re?re.test(norm(x.textContent)):norm(x.textContent)===${JSON.stringify(metin)}); if(!e) return false; e.setAttribute('data-kapi-dugme','1'); return true;`);
  if (!ok) throw new Error('görünür düğme yok: "' + metin + '" (' + kok + ')');
  await tikla(s, '[data-kapi-dugme]');
  await sleep(250);
}
export const dugmeVar = (s, kok, metin, re) => s.calistir(NF.ARAC + `const k=q(${JSON.stringify(kok)})||document; const r=${re ? 'new RegExp(' + JSON.stringify(metin) + ')' : 'null'}; const e=tiklar(k).find(x=>r?r.test(norm(x.textContent)):norm(x.textContent)===${JSON.stringify(metin)}); return e?{var:true, h:Math.round(e.getBoundingClientRect().height), w:Math.round(e.getBoundingClientRect().width), devreDisi:!!e.disabled||e.getAttribute('aria-disabled')==='true'}:{var:false};`);
/* Söz kapısı yaması: ad listesi için Logic.* sarılır. Dönüş: yama uygulanan adlar. */
export async function yamala(s, adlar) {
  const sonuc = {};
  for (const ad of adlar) sonuc[ad] = await s.calistir(NF.YAMA_JS[ad].replace(/^\(function/, 'return (function'));
  return sonuc;
}
export const yamaSonu = (s, ad) => s.calistir(`return (window.__yama&&window.__yama[${JSON.stringify(ad)}])||null;`);
/* Ekran yeniden çizilsin (yama sonrası): aynı hash'e dön */
export async function yenidenCiz(o, hash) { await git(o, '#ayar'); await git(o, hash); }
export const depo = (s, ad) => s.calistir(`const l=await window.__soru.depo.hepsi(${JSON.stringify(ad)}); return l.map(o=>({id:o.id}));`);
export const durumOku = (s) => s.calistir(`return durum();`);
/* Etiket metniyle form denetimini bulur, geçici [data-kapi-alan] işareti koyar (kapalı details açılır), değer yazar. */
export async function etiketDoldur(s, kok, etiket, deger) {
  const ok = await s.calistir(NF.ARAC + NF.ALAN_BUL_JS + `qa('[data-kapi-alan]').forEach(x=>x.removeAttribute('data-kapi-alan')); const e=alanBul(${JSON.stringify(kok)}, ${JSON.stringify(etiket)}); if(!e) return false; e.setAttribute('data-kapi-alan','1'); return true;`);
  if (!ok) throw new Error('form alanı yok: "' + etiket + '" (' + kok + ')');
  await detayAc(s, '[data-kapi-alan]');
  await alanDoldur(s, '[data-kapi-alan]', deger);
}
export const etiketDegeri = (s, kok, etiket) => s.calistir(NF.ARAC + NF.ALAN_BUL_JS + `const e=alanBul(${JSON.stringify(kok)}, ${JSON.stringify(etiket)}); return e?e.value:null;`);
/* `kok` içinde, `ipucu` metnini taşıyan satırın (en küçük ata: yalnız o satırdaki düğmeler) `dugme` metinli (ya da CSS seçicili) düğmesini işaretler ve dokunur. */
export async function satirDugmesi(s, kok, ipucu, dugme, { css = false } = {}) {
  const ok = await s.calistir(NF.ARAC + `qa('[data-kapi-dugme]').forEach(x=>x.removeAttribute('data-kapi-dugme')); const k=q(${JSON.stringify(kok)}); if(!k) return false;
    const adaylar=${css ? 'qa(' + JSON.stringify(dugme) + ',k).filter(gor)' : 'tiklar(k).filter(x=>norm(x.textContent)===' + JSON.stringify(dugme) + ')'};
    const hedef=adaylar.find(d=>{ let p=d.parentElement, son=null; while(p&&p!==k.parentElement){ const n=${css ? 'qa(' + JSON.stringify(dugme) + ',p).filter(gor).length' : 'tiklar(p).filter(x=>norm(x.textContent)===' + JSON.stringify(dugme) + ').length'}; if(n>1) break; son=p; p=p.parentElement; } return son&&norm(son.textContent).includes(${JSON.stringify(ipucu)}); });
    if(!hedef) return false; hedef.setAttribute('data-kapi-dugme','1'); return true;`);
  if (!ok) throw new Error('satır düğmesi yok: "' + dugme + '" / satır "' + ipucu + '"');
  await tikla(s, '[data-kapi-dugme]');
  await sleep(300);
}
