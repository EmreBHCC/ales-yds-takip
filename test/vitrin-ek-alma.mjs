// Vitrin (Ek alma): gerçek headless Chrome'da "+N kelime daha al" düğmesi, 360×640 ve 390×844.
// Çalıştır: node test/vitrin-ek-alma.mjs   (çıkış kodu: herhangi bir kontrol FAIL ise 1)
// Senaryo: 100 kelimelik havuz; açılışta 10 kart (10/10) -> düğmeye bas -> 20 kart, durum "bugün 20 alındı (kota 10)" ->
//          sekmeyi kapat-aç -> hâlâ 20 (açılışta fazladan kart yok) -> eşik aşılınca düğme pasif.
import fx from './havuz-fixture.js';
import { sunucuBaslat, tarayiciBaslat, tohumDurum, durumYukle, normMetin, ilkCizimKur } from './chrome-yardimci.mjs';

const sunucu = await sunucuBaslat(), tarayici = await tarayiciBaslat();
let hata = 0;
const ok = (ad, k, ek) => { if (k) console.log('  ok   ' + ad); else { hata++; console.log('  FAIL ' + ad + (ek !== undefined ? ' ' + JSON.stringify(ek) : '')); } };
const ozet = (s) => s.calistir(`const d=durum(); const b=bg(); const e=q('#havuz-ek');
  return {kart:d.kelime.length, havuz:d.havuz.reduce((a,g)=>a+(g.iptal?0:g.o.length),0), durumMetin:q('#havuz-durum').textContent.replace(/\s+/g,' ').trim(),
    dugme: e?e.textContent.trim():null, pasif: e?e.disabled:null, yukseklik: e?Math.round(e.getBoundingClientRect().height):null, sonuc:(q('#havuz-sonuc')||{}).textContent};`);

for (const [g, y] of [[360, 640], [390, 844]]) {
  console.log(`## ekran ${g}x${y}`);
  const ekran = { genislik: g, yukseklik: y, mobil: true };
  let s = await tarayici.sayfaAc(ekran);
  await fx.zamanKur(s, 0); await ilkCizimKur(s);
  const tohum = tohumDurum({}); tohum.havuz = [fx.havuzGrubu(1000, 0, 100)];
  await durumYukle(s, sunucu.url, tohum);
  await s.git(sunucu.url + 'index.html#kelime');
  await s.bekle(`q('#havuz-ek')`, { ms: 8000, ad: '#havuz-ek' });
  let o = await ozet(s); console.log('  açılış', JSON.stringify(o));
  ok('açılışta 10 kart, "bugün 10/10 alındı"', o.kart === 10 && /bugün 10\/10 alındı/.test(o.durumMetin), o);
  ok('düğme "+10 kelime daha al", aktif, ≥44 px', o.dugme === '+10 kelime daha al' && o.pasif === false && o.yukseklik >= 44, o);
  await s.dokun('#havuz-ek');
  await s.bekle(`durum().kelime.length===20`, { ms: 5000, ad: 'ek kartlar' });
  o = await ozet(s); console.log('  basış 1', JSON.stringify(o));
  ok('20 kart, havuz 80, "bugün 20 alındı (kota 10)", sonuç metni', o.kart === 20 && o.havuz === 80 && /bugün 20 alındı \(kota 10\)/.test(o.durumMetin) && /10 kelime daha bugüne alındı/.test(o.sonuc || ''), o);
  s = await tarayici.yenidenAc(s, ekran); await ilkCizimKur(s); await fx.zamanKur(s, 0);
  await s.git(sunucu.url + 'index.html#kelime'); await s.bekle(`q('#havuz-ek')`, { ms: 8000, ad: '#havuz-ek yeniden' });
  o = await ozet(s); console.log('  yeniden açılış', JSON.stringify(o));
  ok('yeniden açılışta hâlâ 20 kart (fazladan alma yok)', o.kart === 20 && o.havuz === 80, o);
  await s.dokun('#havuz-ek'); await s.bekle(`durum().kelime.length===30`, { ms: 5000, ad: 'ikinci ek' });
  o = await ozet(s); ok('ikinci basış: 30 kart, havuz 70', o.kart === 30 && o.havuz === 70, o);
  // eşik: 45 vadesi gelmiş kart -> düğme pasif
  const yigin = tohumDurum({}); yigin.havuz = [fx.havuzGrubu(1000, 200, 100)]; yigin.kelime = fx.kartlar(45, { sonraki: '2020-01-01' });
  await durumYukle(s, sunucu.url, yigin); await s.git(sunucu.url + 'index.html#kelime'); await s.bekle(`q('#havuz-ek')`, { ms: 8000, ad: 'eşik' });
  o = await ozet(s); console.log('  eşik', JSON.stringify(o));
  ok('eşik aşıldı: düğme pasif, kart sayısı değişmedi (45)', o.pasif === true && o.kart === 45, o);
  const hatalar = s.hatalar || []; ok('konsol hatası yok', hatalar.length === 0, hatalar);
  await s.kapat();
}
await tarayici.kapat(); sunucu.kapat();
console.log(hata ? 'VİTRİN (EK ALMA): FAIL' : 'VİTRİN (EK ALMA): PASS'); process.exit(hata ? 1 : 0);
