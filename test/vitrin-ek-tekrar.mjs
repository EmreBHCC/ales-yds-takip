// Vitrin (Boşluk ek tekrar): gerçek headless Chrome'da "Bugün bildiklerimi / bilemediklerimi tekrar et" ayrı düğmeler, 360×640 ve 390×844.
// Çalıştır: node test/vitrin-ek-tekrar.mjs   (çıkış kodu: FAIL varsa 1)
// Tohum: sıra boş; bugün 2 bilinen (kutu 1, 3) + 1 bilinmeyen (kutu 0) kart.
import { sunucuBaslat, tarayiciBaslat, tohumDurum, tohumKart, durumYukle, ilkCizimKur } from './chrome-yardimci.mjs';

const sunucu = await sunucuBaslat(), tarayici = await tarayiciBaslat();
let hata = 0;
const ok = (ad, k, ek) => { if (k) console.log('  ok   ' + ad); else { hata++; console.log('  FAIL ' + ad + (ek !== undefined ? ' ' + JSON.stringify(ek) : '')); } };
const gor = (s) => s.calistir(`const v=(i)=>{const e=q(i);return e?{metin:e.textContent.trim(),h:Math.round(e.getBoundingClientRect().height)}:null};
  return {bildi:v('#bosluk-devam-bildi'),bilmedi:v('#bosluk-devam'),bitti:!!q('#bosluk-bitti'),on:(q('#bosluk-on')||{}).textContent,sayac:(q('#bosluk-sayac')||{}).textContent}`);

for (const [g, y] of [[360, 640], [390, 844]]) {
  console.log(`## ekran ${g}x${y}`);
  const ekran = { genislik: g, yukseklik: y, mobil: true };
  const s = await tarayici.sayfaAc(ekran); await ilkCizimKur(s);
  await s.git(sunucu.url + 'index.html'); await s.bekle(`typeof Logic!=='undefined'`, { ms: 8000, ad: 'Logic' });
  const bg = await s.calistir(`return Logic.bugun()`);
  const t = tohumDurum({ kartlar: [tohumKart(1, { son: bg, kutu: 1, sonraki: '2099-01-01' }), tohumKart(2, { son: bg, kutu: 3, sonraki: '2099-01-01' }), tohumKart(3, { son: bg, kutu: 0, sonraki: '2099-01-01' })] });
  await durumYukle(s, sunucu.url, t);
  await s.git(sunucu.url + 'index.html#bosluk'); await s.bekle(`q('#bosluk-bitti')`, { ms: 8000, ad: 'bitti ekranı' });
  let o = await gor(s); console.log('  bitti', JSON.stringify(o));
  ok('iki ayrı düğme: "bildiklerimi (2)" ve "bilemediklerimi (1)", ≥44 px', o.bildi && o.bilmedi && /bildiklerimi tekrar et \(2\)/.test(o.bildi.metin) && /bilemediklerimi tekrar et \(1\)/.test(o.bilmedi.metin) && o.bildi.h >= 44 && o.bilmedi.h >= 44, o);
  // bildiklerim: 2 kart, her birine Biliyordum (kutu değişmemeli)
  await s.dokun('#bosluk-devam-bildi'); await s.bekle(`q('#bosluk-on')`, { ms: 5000, ad: 'kart' });
  for (let i = 0; i < 2; i++) {
    await s.dokun('#bosluk-goster'); await s.bekle(`q('#bosluk-bildi')`, { ms: 5000, ad: 'Biliyordum' });
    await s.dokun('#bosluk-bildi');
    await s.bekle(`q('#bosluk-bitti') || q('#bosluk-goster')`, { ms: 5000, ad: 'sonraki' });
  }
  o = await gor(s); const d = await s.calistir(`return durum()`);
  console.log('  bildiklerim sonrası', JSON.stringify(o), JSON.stringify(d.kelime.map(k => [k.id, k.kutu])), 'kayıt', d.bosluk.length);
  ok('bilinenler bitti; kutular aynı (1,3,0), 2 kayıt', o.bitti && !o.bildi && !!o.bilmedi && d.kelime.map(k => k.kutu).join() === '1,3,0' && d.bosluk.length === 2, { kutular: d.kelime.map(k => k.kutu), kayit: d.bosluk.length });
  // bilemediklerim: kart 3'e Bilmiyordum
  await s.dokun('#bosluk-devam'); await s.bekle(`q('#bosluk-on')`, { ms: 5000, ad: 'bilemediklerim kartı' });
  o = await gor(s); ok('bilemediklerim modunda bilinen kart gelmedi (kart3)', /3/.test(o.on || ''), o);
  await s.dokun('#bosluk-goster'); await s.bekle(`q('#bosluk-bilmedi')`, { ms: 5000, ad: 'Bilmiyordum' }); await s.dokun('#bosluk-bilmedi');
  await s.bekle(`q('#bosluk-bitti')`, { ms: 5000, ad: 'bitti' });
  o = await gor(s); ok('hepsi bitti: ek düğme kalmadı', o.bitti && !o.bildi && !o.bilmedi, o);
  const hatalar = s.hatalar || []; ok('konsol hatası yok', hatalar.length === 0, hatalar);
  await s.kapat();
}
await tarayici.kapat(); sunucu.kapat();
console.log(hata ? 'VİTRİN (EK TEKRAR): FAIL' : 'VİTRİN (EK TEKRAR): PASS'); process.exit(hata ? 1 : 0);
