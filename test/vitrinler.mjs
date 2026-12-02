// Vitrinler: gerçek headless Chrome'da hem 360×640 hem 390×844 için üç senaryo; ham çıktı reports/ altına yazılır.
//   reports/vitrin-1-3dk.txt            3 dk: iki kart cevaplanır, çıkılır, sayaç 2, kayıt 2
//   reports/vitrin-2-12dk.txt           12 dk: 5 kart + 2 hata (kartlar önce), taban aşılır, seri bugünü sayar, kayıt = cevap sayısı
//   reports/vitrin-3-yarida-kesilen.txt Göster → sayfa kapanır → aynı kart, yarım kayıt yok
// Çalıştır: node test/vitrinler.mjs   (çıkış kodu: herhangi biri FAIL ise 1). Ekran görüntüsü (ikili) ÜRETİLMEZ.
//
// SINIR: yalnız sekme kapanma/yenileme anı kapsanır (kilitlenen ekran, arka planda öldürülme, kota dolması vb. değil).
// VARSAYIM: süreler (ms) bilgi içindir, geçme ölçütü değildir; dokunuş sayısı gerçek fare girdisi sayısıdır.
// VARSAYIM: "seri bugünü sayar" = Logic.seri([], bugün, durum.bosluk, 3) >= 1 (hiç çalışma kaydı olmadan, yalnız Boşluk cevaplarıyla).
import fs from 'node:fs';
import path from 'node:path';
import { sunucuBaslat, tarayiciBaslat, tohumDurum, tohumKart, tohumHata, durumYukle, sleep, KOK } from './chrome-yardimci.mjs';

const EKRANLAR = [[360, 640], [390, 844]];
const SINIR = 'SINIR: yalnız sekme kapanma/yenileme anı kapsanır (kilitlenen ekran, arka planda öldürülme, kota dolması vb. kapsam dışı).';
const BOSLUK_BEKLE = `q('#bosluk-ekran') && q('#bosluk-ekran').getAttribute('data-oge-tur')`;

class Rapor {
  constructor(baslik) { this.satir = ['# ' + baslik, SINIR, 'tarih: ' + new Date().toISOString(), '']; this.basarisiz = 0; this.n = 0; }
  bolum(m) { this.satir.push('', '## ' + m); }
  adim(m) { this.n++; this.satir.push('adım ' + this.n + ': ' + m); }
  olc(ad, v) { this.satir.push('  ölçüm ' + ad + ' = ' + (typeof v === 'string' ? v : JSON.stringify(v))); }
  ok(ad, kosul, ek) { if (kosul) this.satir.push('  ok   ' + ad); else { this.basarisiz++; this.satir.push('  FAIL ' + ad + (ek !== undefined ? ' ' + JSON.stringify(ek) : '')); } return !!kosul; }
  bitir(dosya) {
    this.satir.push('', 'SONUÇ: ' + (this.basarisiz ? 'FAIL' : 'PASS') + ' (' + this.basarisiz + ' başarısız kontrol)');
    fs.mkdirSync(path.join(KOK, 'reports'), { recursive: true });
    fs.writeFileSync(path.join(KOK, 'reports', dosya), this.satir.join('\n') + '\n', 'utf8');
    console.log((this.basarisiz ? 'FAIL ' : 'PASS ') + 'reports/' + dosya);
    return this.basarisiz === 0;
  }
}
class Durdu extends Error { }
const dur = (R, ad, ek) => { R.ok(ad, false, ek); throw new Durdu(ad); };

const sunucu = await sunucuBaslat();
const tarayici = await tarayiciBaslat();
let tumuGecti = true;

async function senaryo(dosya, baslik, govde) {
  const R = new Rapor(baslik);
  for (const [g, y] of EKRANLAR) {
    R.bolum(`ekran ${g}×${y} (mobil)`);
    const s = await tarayici.sayfaAc({ genislik: g, yukseklik: y, mobil: true });
    try { R.olc('ekran', `${g}×${y}`); await govde(s, R, { g, y }); }
    catch (e) { if (!(e instanceof Durdu)) R.ok('beklenmeyen istisna yok', false, e.message); }
    R.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
    await s.kapat();
  }
  if (!R.bitir(dosya)) tumuGecti = false;
}
async function ac(s, durum) {
  await durumYukle(s, sunucu.url, durum);
  await s.git(sunucu.url + 'index.html#bugun');
  await s.bekle(`q('#ana') && q('#ana').children.length>0`, { ad: 'Bugün çizildi' });
}
const ekranOzet = (s) => s.calistir(`const e=q('#bosluk-ekran'); const d=durum(); return {tur:e.getAttribute('data-oge-tur'), id:e.getAttribute('data-oge-id'), sayac:(q('#bosluk-sayac')||{textContent:''}).textContent.replace(/\\s+/g,' ').trim(), kayit:(d.bosluk||[]).length};`);
const bosluguAc = async (s, R, g) => {
  s.dokunus = 0;
  try { await s.dokun('#bosluk-ac'); await s.bekle(BOSLUK_BEKLE, { ms: 5000, ad: 'Boşluk ekranı' }); }
  catch (e) { dur(R, 'Bugün\'den #bosluk-ac ile tek dokunuşta Boşluk açılır', 'Boşluk modu henüz yok ya da açılmadı: ' + e.message); }
  R.olc('açılış dokunuşu', s.dokunus);
  R.ok('görüntü alanı genişliği ekran genişliğine eşit', await s.calistir(`return innerWidth===${g}`), await s.calistir(`return innerWidth`));
  R.ok('Boşluk 1 dokunuşta açıldı', s.dokunus === 1, s.dokunus);
};
async function kartCevapla(s, R, sonuc) {
  const once = await ekranOzet(s);
  await s.dokun('#bosluk-goster');
  await s.bekle(`gorunur(q('#bosluk-arka'))`, { ad: 'karşılık göründü' });
  await s.dokun(sonuc === 'bildi' ? '#bosluk-bildi' : '#bosluk-bilmedi');
  const sonra = await ekranOzet(s);
  R.adim(`${once.id} (${once.tur}) → ${sonuc}; kayıt ${once.kayit}→${sonra.kayit}; sayaç "${sonra.sayac}"`);
  return { once, sonra };
}

// ---- Senaryo 1: 3 dakika ----
await senaryo('vitrin-1-3dk.txt', 'Vitrin 1 — 3 dakika: iki kart cevaplanır, çıkılır; sayaç 2, kayıt 2', async (s, R, ekran) => {
  const t0 = Date.now();
  R.adim('tohum: 2 vadesi gelmiş kart (k1, k2), kayıt yok'); await ac(s, tohumDurum({ kartlar: [tohumKart(1), tohumKart(2)] }));
  R.adim('Bugün açık; Boşluk girişine tek dokunuş'); await bosluguAc(s, R, ekran.g);
  const a = await kartCevapla(s, R, 'bildi');
  R.ok('1. madde k1 idi', a.once.id === 'k1', a.once);
  R.ok('1. cevaptan sonra kayıt 1', a.sonra.kayit === 1, a.sonra);
  const b = await kartCevapla(s, R, 'bilemedi');
  R.ok('2. madde k2 idi', b.once.id === 'k2', b.once);
  R.ok('2. cevaptan sonra kayıt 2, sayaç "bugün 2/10"', b.sonra.kayit === 2 && /bugün 2\/10/.test(b.sonra.sayac), b.sonra);
  const bitti = await ekranOzet(s);
  R.ok('kuyruk bitti: "bugünlük tamam"', bitti.tur === 'bitti' && await s.calistir(`return gorunur(q('#bosluk-bitti'))`), bitti);
  s.dokunus = 0;
  R.adim('çık: #bosluk-cik'); await s.dokun('#bosluk-cik');
  await s.bekle(`q('#bosluk-ac')`, { ad: 'Bugün\'e dönüldü' });
  const son = await s.calistir(`const d=durum(); return {hash:location.hash, ac:q('#bosluk-ac').textContent.replace(/\\s+/g,' ').trim(), kayit:d.bosluk.length, refler:d.bosluk.map(r=>r.ref+':'+r.sonuc)};`);
  R.olc('Bugün giriş metni', son.ac); R.olc('kayıtlar', son.refler); R.olc('geçen süre (ms)', Date.now() - t0);
  R.ok('çıkınca #bugun', son.hash === '#bugun', son.hash);
  R.ok('sayaç 2 ("bugün 2/10")', /bugün 2\/10/.test(son.ac), son.ac);
  R.ok('kayıt sayısı 2', son.kayit === 2, son.kayit);
});

// ---- Senaryo 2: 12 dakika ----
await senaryo('vitrin-2-12dk.txt', 'Vitrin 2 — 12 dakika: 5 kart + 2 hata (kartlar önce), taban aşılır, seri bugünü sayar, kayıt = cevap sayısı', async (s, R, ekran) => {
  const t0 = Date.now();
  R.adim('tohum: 5 kart (k1-k5) + 2 hata (h1, h2), çalışma kaydı yok'); await ac(s, tohumDurum({ kartlar: [1, 2, 3, 4, 5].map(i => tohumKart(i)), hatalar: [tohumHata(1), tohumHata(2)] }));
  R.adim('Boşluk aç'); await bosluguAc(s, R, ekran.g);
  const seriBak = () => s.calistir(`const d=durum(); return Logic.seri(d.calisma, bg(), d.bosluk||[], 3)`);
  const gorulen = [], sonuclar = ['bildi', 'bilemedi', 'bildi', 'bilemedi', 'bildi'];
  let cevapSayisi = 0;
  for (let i = 1; i <= 5; i++) {
    const r = await kartCevapla(s, R, sonuclar[i - 1]); cevapSayisi++; gorulen.push(r.once.id);
    const seri = await seriBak();
    R.olc(`${i}. cevap sonrası seri`, seri);
    if (i === 2) R.ok('2 cevap (taban 3 altı): seri henüz bugünü saymaz (0)', seri === 0 && r.sonra.kayit === 2, [seri, r.sonra.kayit]);
    if (i === 3) R.ok('3. cevap (taban): seri bugünü sayar (≥1)', seri >= 1, seri);
  }
  R.ok('önce 5 kart sırayla k1..k5', JSON.stringify(gorulen) === JSON.stringify(['k1', 'k2', 'k3', 'k4', 'k5']), gorulen);
  let o = await ekranOzet(s);
  R.ok('kartlardan sonra sıra hata maddesinde (h1)', o.tur === 'hata' && o.id === 'h1', o);
  // Sonra: kayıt üretmez, sıradaki hata gelir
  const kayitOnce = o.kayit;
  await s.dokun('#bosluk-sonra');
  o = await ekranOzet(s);
  R.adim(`h1 → Sonra; kayıt ${kayitOnce}→${o.kayit}; sıradaki ${o.id}`);
  R.ok('"Sonra" kayıt üretmedi, sıradaki h2', o.kayit === kayitOnce && o.id === 'h2', o);
  for (const beklenen of ['h2', 'h1']) {
    o = await ekranOzet(s);
    R.ok(`hata ${beklenen} sırada`, o.tur === 'hata' && o.id === beklenen, o);
    await s.dokun('#bosluk-cozdum'); cevapSayisi++;
    const sonra = await ekranOzet(s);
    R.adim(`${beklenen} → Çözdüm; kayıt ${o.kayit}→${sonra.kayit}; sayaç "${sonra.sayac}"`);
  }
  const son = await s.calistir(`const d=durum(); return {tur:q('#bosluk-ekran').getAttribute('data-oge-tur'), sayac:q('#bosluk-sayac').textContent.replace(/\\s+/g,' ').trim(), kayit:d.bosluk.length, turler:d.bosluk.map(r=>r.tur), seri:Logic.seri(d.calisma,bg(),d.bosluk,3), hatalarCozuldu:d.hata.filter(h=>h.cozuldu).length};`);
  R.olc('toplam cevap (dokunulan)', cevapSayisi); R.olc('son durum', son); R.olc('geçen süre (ms)', Date.now() - t0);
  R.ok('kayıt sayısı = cevap sayısı (7)', son.kayit === cevapSayisi && cevapSayisi === 7, [son.kayit, cevapSayisi]);
  R.ok('kayıt sırası: 5 kart sonra 2 hata', JSON.stringify(son.turler) === JSON.stringify(['kart', 'kart', 'kart', 'kart', 'kart', 'hata', 'hata']), son.turler);
  R.ok('taban 3 aşıldı: sayaç "bugün 7/10"', /bugün 7\/10/.test(son.sayac), son.sayac);
  R.ok('seri bugünü sayar (Logic.seri ≥ 1)', son.seri >= 1, son.seri);
  R.ok('iki hata da çözüldü', son.hatalarCozuldu === 2, son.hatalarCozuldu);
  R.ok('kuyruk bitti', son.tur === 'bitti', son.tur);
});

// ---- Senaryo 3: yarıda kesilen ----
await senaryo('vitrin-3-yarida-kesilen.txt', 'Vitrin 3 — yarıda kesilen: Göster → sayfa kapanır → aynı kart, yarım kayıt yok', async (s0, R, ekran) => {
  let s = s0;
  R.adim('tohum: 3 kart'); await ac(s, tohumDurum({ kartlar: [tohumKart(1), tohumKart(2), tohumKart(3)] }));
  R.adim('Boşluk aç'); await bosluguAc(s, R, ekran.g);
  let o = await ekranOzet(s);
  R.ok('ilk madde k1, kayıt 0', o.id === 'k1' && o.kayit === 0, o);
  await s.dokun('#bosluk-goster'); await s.bekle(`gorunur(q('#bosluk-arka'))`, { ad: 'karşılık göründü' });
  R.adim('Göster basıldı, karşılık ekranda; cevap verilmeden sayfa YENİLENİR');
  await s.yenile(); await s.bekle(BOSLUK_BEKLE, { ad: 'yenileme sonrası' });
  let d = await s.calistir(`const e=q('#bosluk-ekran'); const d=durum(); const k=d.kelime.find(x=>x.id==='k1'); return {id:e.getAttribute('data-oge-id'), on:gorunur(q('#bosluk-goster')), arka:gorunur(q('#bosluk-arka')), kayit:(d.bosluk||[]).length, kutu:k.kutu, sonraki:k.sonraki};`);
  R.olc('yenileme sonrası', d);
  R.ok('yenileme: aynı kart (k1), ön yüzle', d.id === 'k1' && d.on && !d.arka, d);
  R.ok('yenileme: yarım kayıt yok (kayıt 0, kart durumu aynı)', d.kayit === 0 && d.kutu === 0 && d.sonraki === '2020-01-01', d);
  await s.dokun('#bosluk-goster'); await s.bekle(`gorunur(q('#bosluk-arka'))`, { ad: 'karşılık göründü (2)' });
  R.adim('Göster basıldı; sekme KAPANIR, aynı profilde yeni sekme açılır');
  const eskiHatalar = [...s.hatalar];
  s = await tarayici.yenidenAc(s, { genislik: ekran.g, yukseklik: ekran.y, mobil: true });
  s.hatalar.unshift(...eskiHatalar);
  s0.hatalar = s.hatalar; // senaryo sonundaki konsol denetimi yeni sekmeyi de kapsasın
  await s.git(sunucu.url + 'index.html#bosluk'); await s.bekle(BOSLUK_BEKLE, { ad: 'kapanıp açılınca' });
  d = await s.calistir(`const e=q('#bosluk-ekran'); const d=durum(); const k=d.kelime.find(x=>x.id==='k1'); return {id:e.getAttribute('data-oge-id'), on:gorunur(q('#bosluk-goster')), arka:gorunur(q('#bosluk-arka')), kayit:(d.bosluk||[]).length, kutu:k.kutu, sayac:q('#bosluk-sayac').textContent.replace(/\\s+/g,' ').trim()};`);
  R.olc('kapanıp açılınca', d);
  R.ok('kapanıp açılınca aynı kart (k1), ön yüzle', d.id === 'k1' && d.on && !d.arka, d);
  R.ok('kapanıp açılınca yarım kayıt yok, sayaç "bugün 0/10"', d.kayit === 0 && d.kutu === 0 && /bugün 0\/10/.test(d.sayac), d);
  await s.dokun('#bosluk-goster'); await s.bekle(`gorunur(q('#bosluk-bildi'))`, { ad: 'cevap düğmeleri' });
  await s.dokun('#bosluk-bildi');
  d = await s.calistir(`const d=durum(); return {kayit:d.bosluk.length, ref:d.bosluk.map(r=>r.ref), kutu:d.kelime.find(x=>x.id==='k1').kutu}`);
  R.adim('sonra cevap verildi: Biliyordum'); R.olc('cevap sonrası', d);
  R.ok('cevaptan sonra tam 1 kayıt (k1), kart ilerledi', d.kayit === 1 && d.ref[0] === 'k1' && d.kutu === 1, d);
  s0.kapat = async () => { await s.kapat(); }; // sonda yeni sekme kapansın
});

await tarayici.kapat();
sunucu.kapat();
console.log(tumuGecti ? 'VİTRİNLER: PASS' : 'VİTRİNLER: FAIL');
process.exit(tumuGecti ? 0 : 1);
