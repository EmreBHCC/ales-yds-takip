// Vitrinler (Kelime havuzu): gerçek headless Chrome'da hem 360×640 hem 390×844 için üç senaryo; ham çıktı reports/ altına yazılır.
//   reports/vitrin-havuz-1.txt  250 satırlık sentetik dosya: havuzda 240, kartta 10, Boşluk'ta 10 sırada; sekmeyi kapat-aç hâlâ aynı
//   reports/vitrin-havuz-2.txt  tam yük: 6.850 satır, 29 dosya (A01..C09) birden, ad sırasıyla; açılış süresi, Bugün/Boşluk sıra uzunluğu, durum JSON boyutu
//   reports/vitrin-havuz-3.txt  üç günlük ara: gün 1 kota dolar, gün 2-3 açılmaz, gün 4 yalnız 10 alınır (30 değil); ayrı koşu: bekleyen 41 iken 0 alınır, 40'a inince kalan kota kadar
// Çalıştır: node test/vitrin-havuz.mjs   (çıkış kodu: herhangi biri FAIL ise 1). Ekran görüntüsü (ikili) ÜRETİLMEZ; rapora sözcük listesi YAZILMAZ (yalnız sayılar).
//
// SINIR: Gerçek Firebase'e bağlanılamadı; durum boyutu JSON.stringify (UTF-8 bayt) ile ölçüldü; Firestore'un gerçek reddi SINANMADI.
// SINIR: Yalnız sekme kapanma/yenileme ve (saat taklidiyle) gün değişimi kapsanır; telefonun gerçek saat dilimi/uyku davranışı kapsam dışı.
// VARSAYIM: Zaman, CDP Page.addScriptToEvaluateOnNewDocument ile Date taklidi (test/havuz-fixture.js zamanKur); ürün koduna bayrak yok. "Gün 2-3 hiç açılmaz" =
//           uygulama o günlerde açılmaz (sekme kapalı); gün 4'te saat +3 gün ile açılır.
// VARSAYIM: Süreler (ms) bilgi içindir; geçme ölçütü yalnız 6.850'lik tam yükte Kelime ekranı ilk çizimi ≤1000 ms (sözleşme sabiti), durum ≤800.000 bayt.
// VARSAYIM: Senaryo 3b'de 41 vadesi gelmiş kart + bugün alınmış 4 kart (giris=bugün, vadesi 2099) tohumlanır: bekleyen = 41 (giris=bugün olanlar bekleyen sayılmaz);
//           Boşluk ekranında bir kart "Biliyordum" cevaplanınca bekleyen 40'a iner; sekme yeniden açılınca kalan kota (10-4=6) alınır.
// VARSAYIM: Senaryo 2'de dosyalar ters sırayla seçilir (C09..A01) ve havuz sırası ad sırasındaki üreteç sırasına eşit olmalıdır.
import fs from 'node:fs';
import path from 'node:path';
import fx from './havuz-fixture.js';
import { sunucuBaslat, tarayiciBaslat, tohumDurum, durumYukle, normMetin, ilkCizimKur, sleep, KOK } from './chrome-yardimci.mjs';

const EKRANLAR = [[360, 640], [390, 844]];
const SINIR = 'SINIR: Gerçek Firebase\'e bağlanılamadı; durum boyutu JSON.stringify ile ölçüldü; Firestore\'un gerçek reddi SINANMADI. Yalnız sekme kapanma/yenileme ve saat taklidiyle gün değişimi kapsanır.';
const KOTA = 10;
const havuzSay = (x) => (x.havuz || []).reduce((a, g) => a + (g.iptal ? 0 : g.o.length), 0);
const havuzDuz = (x) => (x.havuz || []).reduce((a, g) => a.concat(g.o), []);

class Rapor {
  constructor(baslik) { this.satir = ['# ' + baslik, SINIR, 'tarih: ' + new Date().toISOString(), '']; this.basarisiz = 0; this.n = 0; }
  bolum(m) { this.satir.push('', '## ' + m); }
  adim(m) { this.n++; this.satir.push('adım ' + this.n + ': ' + m); }
  olc(ad, v) { this.satir.push('  ölçüm ' + ad + ' = ' + (typeof v === 'string' ? v : JSON.stringify(v))); }
  not(m) { this.satir.push('  not  ' + m); }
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
const geciciler = [];

async function senaryo(dosya, baslik, govde) {
  const R = new Rapor(baslik);
  for (const [g, y] of EKRANLAR) {
    R.bolum(`ekran ${g}×${y} (mobil)`);
    const ekran = { genislik: g, yukseklik: y, mobil: true };
    const ctx = { s: await tarayici.sayfaAc(ekran), ekran, hatalar: [] };
    try { R.olc('ekran', `${g}×${y}`); await fx.zamanKur(ctx.s, 0); await ilkCizimKur(ctx.s); await govde(ctx, R); }
    catch (e) { if (!(e instanceof Durdu)) R.ok('beklenmeyen istisna yok', false, e.message); }
    R.ok('konsol hatası/istisna yok', ctx.hatalar.length + ctx.s.hatalar.length === 0, ctx.hatalar.concat(ctx.s.hatalar));
    await ctx.s.kapat();
  }
  if (!R.bitir(dosya)) tumuGecti = false;
}
/* Eski sekmeyi kapat, aynı profilde yeni sekme aç; saat `gun` gün ileri; hash'e git */
async function kapatAc(ctx, gun, hash) {
  ctx.hatalar.push(...ctx.s.hatalar);
  ctx.s = await tarayici.yenidenAc(ctx.s, ctx.ekran);
  await ilkCizimKur(ctx.s); await fx.zamanKur(ctx.s, gun);
  await ctx.s.git(sunucu.url + 'index.html' + (hash || '#kelime'));
  await ctx.s.bekle(`q('#havuz-durum') && q('#havuz-durum').textContent.trim().length>0`, { ad: 'Kelime ekranı #havuz-durum' });
  return ctx.s;
}
async function kelimeAc(R, ctx, durum) {
  await durumYukle(ctx.s, sunucu.url, durum);
  await ctx.s.git(sunucu.url + 'index.html#kelime');
  try { await ctx.s.bekle(`q('#havuz-dosya') && q('#havuz-durum') && q('#havuz-durum').textContent.trim().length>0`, { ms: 8000, ad: '#havuz arayüzü' }); }
  catch (e) { dur(R, 'Kelime ekranında #havuz arayüzü açılır', 'Kelime havuzu arayüzü henüz yok: ' + e.message); }
}
const sonucBekle = (s) => s.bekle(`q('#havuz-sonuc') && q('#havuz-sonuc').textContent.trim().length>0`, { ms: 30000, ad: '#havuz-sonuc' });
const ozet = (s) => s.calistir(`const d=durum(); const hv=d.havuz.reduce((a,g)=>a+(g.iptal?0:g.o.length),0); const b=bg();
  return {havuz:hv, kart:d.kelime.length, bugunGiris:d.kelime.filter(k=>k.giris===b).length, kuyruk:Logic.bosluKuyruk(d,b).kalan, tekrar:Logic.bugunTekrar(d.kelime,b).length, durumMetin:q('#havuz-durum').textContent.replace(/\\s+/g,' ').trim(), bg:b};`);

// ---- Senaryo 1 ----
await senaryo('vitrin-havuz-1.txt', 'Vitrin Havuz 1 — 250 satırlık dosya: havuzda 240, kartta 10, Boşluk\'ta 10 sırada; kapat-aç aynı', async (ctx, R) => {
  R.adim('tohum: boş durum (eski biçim, havuz alanı yok); Kelime sekmesi açıldı'); await kelimeAc(R, ctx, tohumDurum({}));
  const dos = fx.dosyalariYaz([{ ad: 'yuz.txt', metin: fx.metin(0, 250) + '\n' }]); geciciler.push(dos);
  R.adim('250 satırlık sentetik dosya seçildi (kendiliğinden yüklenir)');
  const t0 = Date.now(); await fx.dosyaSec(ctx.s, '#havuz-dosya', dos.yollar);
  try { await sonucBekle(ctx.s); } catch (e) { dur(R, '#havuz-sonuc yükleme sonrası dolar', e.message); }
  R.olc('yükleme süresi (ms)', Date.now() - t0);
  const sonuc = normMetin(await ctx.s.calistir(`return q('#havuz-sonuc').textContent`));
  R.olc('#havuz-sonuc', sonuc);
  R.ok('"250 satır: 250 eklendi, 0 yinelenen, 0 geçersiz · 10 kart bugüne alındı"', /^250 satır: 250 eklendi, 0 yinelenen, 0 geçersiz/.test(sonuc) && /· 10 kart bugüne alındı\.?$/.test(sonuc), sonuc);
  let o = await ozet(ctx.s); R.olc('yükleme sonrası', o);
  R.ok('havuzda 240, kartta 10', o.havuz === 240 && o.kart === 10, o);
  R.ok('Boşluk kuyruğunda 10 madde, Bugün\'de 10 kart bekliyor (kota aşılmadı)', o.kuyruk === KOTA && o.tekrar === KOTA, o);
  R.ok('#havuz-durum "Havuz: 240 bekliyor · bugün 10/10 alındı"', /Havuz: 240 bekliyor · bugün 10\/10 alındı/.test(o.durumMetin), o.durumMetin);
  R.adim('Bugün\'e dönüldü; Boşluk girişine dokunuldu');
  await ctx.s.calistir(`location.hash='#bugun'; return true`); await ctx.s.bekle(`q('#bosluk-ac')`, { ad: 'Bugün' });
  await ctx.s.dokun('#bosluk-ac'); await ctx.s.bekle(`q('#bosluk-ekran') && q('#bosluk-ekran').getAttribute('data-oge-tur')`, { ad: 'Boşluk ekranı' });
  const b = await ctx.s.calistir(`const d=durum(); return {tur:q('#bosluk-ekran').getAttribute('data-oge-tur'), kalan:Logic.bosluKuyruk(d,bg()).kalan}`);
  R.olc('Boşluk ekranı', b); R.ok('Boşluk ilk madde kart, sırada 10', b.tur === 'kart' && b.kalan === KOTA, b);
  R.adim('sekme kapatıldı, aynı profilde yeni sekme açıldı');
  await kapatAc(ctx, 0, '#kelime');
  o = await ozet(ctx.s); R.olc('yeniden açılış', o);
  R.ok('yeniden açılışta havuz 240, kart 10, Boşluk 10, "bugün 10/10" (fazladan kart yok)', o.havuz === 240 && o.kart === 10 && o.kuyruk === KOTA && /bugün 10\/10/.test(o.durumMetin), o);
});

// ---- Senaryo 2 ----
await senaryo('vitrin-havuz-2.txt', 'Vitrin Havuz 2 — tam yük: 6.850 satır, 29 dosya birden (ad sırası); açılış, sıra uzunlukları, durum boyutu', async (ctx, R) => {
  R.adim('tohum: boş durum; Kelime sekmesi açıldı'); await kelimeAc(R, ctx, tohumDurum({}));
  const parca = fx.parcaDosyalari(6850, 29); const dos = fx.dosyalariYaz(parca.map(p => ({ ad: p.ad, metin: p.metin }))); geciciler.push(dos);
  R.olc('dosya sayısı', parca.length); R.olc('dosya adları (ilk, son)', [parca[0].ad, parca[parca.length - 1].ad]);
  R.adim('29 dosya ters sırayla (C09 .. A01) tek seçimle verildi');
  const t0 = Date.now(); await fx.dosyaSec(ctx.s, '#havuz-dosya', dos.yollar.slice().reverse());
  try { await sonucBekle(ctx.s); } catch (e) { dur(R, '#havuz-sonuc tam yükten sonra dolar', e.message); }
  R.olc('yükleme + alma süresi (ms)', Date.now() - t0);
  const sonuc = normMetin(await ctx.s.calistir(`return q('#havuz-sonuc').textContent`)); R.olc('#havuz-sonuc', sonuc);
  R.ok('"6850 satır: 6850 eklendi, 0 yinelenen, 0 geçersiz · 10 kart bugüne alındı"', /^6850 satır: 6850 eklendi, 0 yinelenen, 0 geçersiz/.test(sonuc) && /· 10 kart bugüne alındı\.?$/.test(sonuc), sonuc);
  const d = await ctx.s.calistir(`return durum()`);
  R.ok('havuz 6.840, kart 10, tek grup', havuzSay(d) === 6840 && d.kelime.length === 10 && d.havuz.length === 1, { havuz: havuzSay(d), kart: d.kelime.length, grup: d.havuz.length });
  const beklenen = Array.from({ length: 6840 }, (_, i) => fx.oge(10 + i));
  R.ok('havuz sırası dosya adı sırası = üretim sırası (öğe 10..6849)', JSON.stringify(havuzDuz(d)) === JSON.stringify(beklenen));
  R.ok('kartlar ilk 10 kelime', JSON.stringify(d.kelime.map(k => k.en)) === JSON.stringify(Array.from({ length: 10 }, (_, i) => fx.en(i))));
  const bayt = await ctx.s.calistir(`const j=JSON.stringify(durum()); return {kodUnit:j.length, bayt:new TextEncoder().encode(j).length, mantik: Logic.durumBoyutu?Logic.durumBoyutu(durum()):null}`);
  R.olc('durum JSON boyutu (UTF-8 bayt; JSON.stringify ile ölçüldü)', bayt);
  R.not('gerçek Firebase\'e bağlanılamadı, boyut JSON.stringify ile ölçüldü, Firestore\'un gerçek reddi sınanmadı');
  R.ok('durum JSON ≤ 800.000 bayt (6.850 havuz)', bayt.bayt <= 800000, bayt);
  R.ok('Logic.durumBoyutu varsa tarayıcıdaki ölçümle aynı', bayt.mantik === bayt.bayt, bayt);
  const o = await ozet(ctx.s); R.olc('Bugün/Boşluk sıra uzunluğu', { kuyruk: o.kuyruk, tekrar: o.tekrar });
  R.ok('Bugün ve Boşluk sırası kotayı aşmıyor (10)', o.kuyruk === KOTA && o.tekrar === KOTA, o);
  R.adim('sekme kapatıldı, yeniden açıldı: Kelime ekranı ilk çizim süresi ölçülür');
  const sureler = [];
  for (let i = 0; i < 3; i++) {
    await kapatAc(ctx, 0, '#kelime');
    await ctx.s.bekle(`window.__ilkCizim!==null && window.__ilkCizim!==undefined`, { ad: 'ilk çizim' });
    sureler.push(Math.round(await ctx.s.calistir(`return window.__ilkCizim`)));
  }
  R.olc('Kelime ekranı ilk çizim ms (3 açılış)', sureler);
  R.ok('Kelime ekranı ilk çizimi ≤1000 ms (en büyük ' + Math.max(...sureler) + ')', Math.max(...sureler) <= 1000, sureler);
  const o2 = await ozet(ctx.s);
  R.ok('yeniden açılışta havuz 6.840, kart 10 (fazladan alma yok)', o2.havuz === 6840 && o2.kart === 10, o2);
});

// ---- Senaryo 3 ----
await senaryo('vitrin-havuz-3.txt', 'Vitrin Havuz 3 — üç günlük ara (telafi yok) + eşik: bekleyen 41 → 0, 40 → kalan kota', async (ctx, R) => {
  R.bolum('A) gün 1 kota dolar; gün 2-3 açılmaz; gün 4 yalnız 10 alınır');
  R.adim('gün 1: boş durum; 100 satırlık dosya yüklenir'); await kelimeAc(R, ctx, tohumDurum({}));
  const dos = fx.dosyalariYaz([{ ad: 'yuz.txt', metin: fx.metin(0, 100) + '\n' }]); geciciler.push(dos);
  await fx.dosyaSec(ctx.s, '#havuz-dosya', dos.yollar);
  try { await sonucBekle(ctx.s); } catch (e) { dur(R, 'gün 1: #havuz-sonuc dolar', e.message); }
  let o = await ozet(ctx.s); const bg1 = o.bg; R.olc('gün 1 (yükleme sonrası)', o);
  R.ok('gün 1: kota doldu: kart 10, havuz 90, "bugün 10/10"', o.kart === 10 && o.havuz === 90 && o.bugunGiris === 10 && /bugün 10\/10/.test(o.durumMetin), o);
  R.adim('gün 1 içinde sekme kapatılıp açıldı (aynı gün)'); await kapatAc(ctx, 0, '#kelime');
  o = await ozet(ctx.s); R.ok('gün 1: yeniden açış kart eklemedi (kart 10, havuz 90)', o.kart === 10 && o.havuz === 90, o);
  R.adim('gün 2 ve gün 3: uygulama HİÇ açılmaz (sekme kapalı); gün 4: saat +3 gün, uygulama açılır');
  await kapatAc(ctx, 3, '#kelime');
  o = await ozet(ctx.s); R.olc('gün 4 açılışı', o);
  R.ok('gün 4: yeni tarih = gün 1 + 3', o.bg === await ctx.s.calistir(`return Logic.gunEkle(${JSON.stringify(bg1)}, 3)`), [bg1, o.bg]);
  R.ok('gün 4: YALNIZ 10 kelime alındı (30 değil): kart 20, havuz 80, bugünkü giriş 10', o.kart === 20 && o.havuz === 80 && o.bugunGiris === 10, o);
  R.ok('gün 4: "bugün 10/10"; telafi birikmedi', /Havuz: 80 bekliyor · bugün 10\/10 alındı/.test(o.durumMetin), o.durumMetin);
  const giris = await ctx.s.calistir(`const say={}; durum().kelime.forEach(k=>say[k.giris]=(say[k.giris]||0)+1); return say`);
  R.olc('gün başına giriş sayısı', giris); R.ok('yalnız iki günde 10\'ar giriş (gün 1, gün 4)', Object.keys(giris).length === 2 && Object.values(giris).every(n => n === 10), giris);

  R.bolum('B) ayrı koşu: bekleyen 41 iken o gün 0 alınır; 40\'a inince kalan kota kadar');
  await kapatAc(ctx, 0, '#kelime');                           // temiz sekme, saat gün 0
  const bg = await ctx.s.calistir(`return bg()`);
  const kartlar = fx.kartlar(41, { sonraki: '2020-01-01' }, 'b').concat(fx.kartlar(4, { sonraki: '2099-01-01', kutu: 1, giris: bg }, 'g'));
  const d0 = tohumDurum({ kartlar }); d0.havuz = [fx.havuzGrubu(1760000000000, 0, 60)];
  R.adim('tohum: 41 vadesi gelmiş kart + bugün alınmış 4 kart + 60 havuz; saat gün 0');
  await durumYukle(ctx.s, sunucu.url, d0);
  await ctx.s.git(sunucu.url + 'index.html#kelime');
  await ctx.s.bekle(`q('#havuz-durum') && q('#havuz-durum').textContent.trim().length>0`, { ad: '#havuz-durum' });
  o = await ozet(ctx.s); R.olc('açılış (bekleyen 41)', o);
  const bekleyen = (s) => s.calistir(`const b=bg(); return durum().kelime.filter(k=>k.sonraki<=b && k.giris!==b).length`);
  R.ok('bekleyen 41 (>40 eşik)', (await bekleyen(ctx.s)) === 41);
  R.ok('o gün 0 alındı: kart 45, havuz 60, bugünkü giriş 4', o.kart === 45 && o.havuz === 60 && o.bugunGiris === 4, o);
  const neden = normMetin(await ctx.s.calistir(`return (q('#havuz-neden')||{}).textContent||''`));
  R.ok('#havuz-neden "tekrarlar birikti, yeni kelime beklemede"', /tekrarlar birikti, yeni kelime beklemede/.test(neden), neden);
  R.adim('Boşluk ekranında bir kart cevaplanır (bekleyen 40\'a iner)');
  await ctx.s.calistir(`location.hash='#bosluk'; return true`);
  await ctx.s.bekle(`q('#bosluk-ekran') && q('#bosluk-ekran').getAttribute('data-oge-tur')==='kart'`, { ad: 'Boşluk kartı' });
  await ctx.s.dokun('#bosluk-goster'); await ctx.s.bekle(`gorunur(q('#bosluk-bildi'))`, { ad: 'cevap düğmeleri' }); await ctx.s.dokun('#bosluk-bildi');
  R.ok('bekleyen 40\'a indi', (await bekleyen(ctx.s)) === 40, await bekleyen(ctx.s));
  R.adim('sekme kapatılıp yeniden açılır (açılış tetiği)'); await kapatAc(ctx, 0, '#kelime');
  o = await ozet(ctx.s); R.olc('bekleyen 40 iken açılış', o);
  R.ok('40\'a inince kalan kota (10 - 4 = 6) kadar alındı: kart 51, havuz 54, bugünkü giriş 10', o.kart === 51 && o.havuz === 54 && o.bugunGiris === 10, o);
  R.ok('#havuz-durum "bugün 10/10" ve eşik uyarısı kalktı', /bugün 10\/10/.test(o.durumMetin) && (await ctx.s.calistir(`return ((q('#havuz-neden')||{}).textContent||'').trim()===''`)), o.durumMetin);
});

geciciler.forEach(g => g.sil());
await tarayici.kapat();
sunucu.kapat();
console.log(tumuGecti ? 'VİTRİNLER (HAVUZ): PASS' : 'VİTRİNLER (HAVUZ): FAIL');
process.exit(tumuGecti ? 0 : 1);
