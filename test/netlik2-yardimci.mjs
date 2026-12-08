// Paket E 2. tur (denetim bulguları) NB9-NB12 için EK Chrome yardımcıları. netlik-yardimci.mjs'e dokunmaz. Kod ajanları bu dosyayı DEĞİŞTİRMEZ.
import { NF, sleep, tikla } from './netlik-yardimci.mjs';
export { NF, sleep, tikla };
export * from './netlik-yardimci.mjs';

/* Senkron kancası (ürün koduna bayrak YOK): sync.js'in kurduğu window.Sync yerine sayfa yüklenmeden önce bir kukla koyar; app.js `Sync.baslat({al, tamamla, ata, durumDegisti})` ile
   kendi gerçek `ata` işleyicisini bize verir. Test `senkronAta()` ile "buluttan birleşik durum geldi" olayını GERÇEK ata yolundan tetikler. Çağrı: kur() sonrası, ilk ac()'tan önce. */
export async function senkronKancasiKur(s) {
  const kaynak = `(function(){ var kukla={ baslat:function(h){ window.__senkron=h; }, degisti:function(){}, durum:function(){ return {kod:'giris-yok'}; }, girisYap:function(){}, cikisYap:function(){} };
    try{ Object.defineProperty(window,'Sync',{ configurable:true, get:function(){ return kukla; }, set:function(){} }); }catch(e){} })();`;
  await s.gonder('Page.addScriptToEvaluateOnNewDocument', { source: kaynak });
}
/* Buluttan "ilgisiz" bir değişiklik geldi: başka cihazdan bir çalışma kaydı. Ürünün gerçek ata() işleyicisi çağrılır (ekran yenilenebilir). */
export async function senkronAta(s) {
  return s.calistir(`if(!window.__senkron||!window.__senkron.ata) return 'kanca-yok'; const d=JSON.parse(JSON.stringify(durum())); d.calisma=(d.calisma||[]).concat([{id:'sync-x-'+Date.now(),tarih:Logic.bugun(),sinav:'yds',konu:'Sync',dk:5,not:''}]); d.guncel=Date.now()+5; window.__senkron.ata(d); return 'ata';`);
}
/* İlk 844 px içindeki TEK görünür .ana'yı işaretler; {sayi, metin}. */
export async function anaIsaretle(s) {
  return s.calistir(NF.ARAC + `qa('[data-kapi-ana]').forEach(x=>x.removeAttribute('data-kapi-ana')); const l=qa('.ana').filter(e=>gor(e)&&ust(e)<844); if(l.length===1) l[0].setAttribute('data-kapi-ana','1'); return {sayi:l.length, metin:l.map(e=>norm(e.textContent).slice(0,40)), href:l.map(e=>e.getAttribute('href'))};`);
}
/* Bir öğenin görünüm penceresinde (kaydırmadan) olup olmadığı. */
export const pencerede = (s, secici) => s.calistir(NF.ARAC + `const e=q(${JSON.stringify(secici)}); if(!e||!gor(e)) return false; const r=e.getBoundingClientRect(); return r.top>=0&&r.bottom<=innerHeight+1;`);
/* confirm() her zaman onay (silme akışları). */
export const onayAc = (s) => s.calistir(`window.confirm=()=>true; return true;`);
/* Test oturumundan çözülen testin kayıtları (kimlik, soru kimlikleri). */
export const hataKayitlari = async (s) => (await s.calistir(`return durum().hata;`));
