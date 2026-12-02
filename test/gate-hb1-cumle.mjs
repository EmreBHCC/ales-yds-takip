// KAPI HB1: Emre'nin cümlesi, adım adım, gerçek headless Chrome'da (390×844, mobil).
// "Kelime sekmesini aç, dosyayı seç, yükle: kaç eklendiğini gör. Bugün'e dön: Boşluk'ta en çok kota kadar madde sırada.
//  Sekmeyi kapat, yeniden aç: havuz da kartlar da duruyor. Ertesi gün yine kota kadar yeni kelime geliyor."
// Çalıştır: node test/gate-hb1-cumle.mjs   (CHROME ortam değişkeni ile Chrome yolu verilebilir)
//
// Çıktı biçimi gate-b1 gibi: her kontrol "ok  " / "FAIL" satırı, sonda "SONUÇ: PASS|FAIL". Gerçek kelime listesi yok: test/havuz-fixture.js üreteci.
// İHLALDE: yükleme sonucu sayıları tutmaz (#havuz-sonuc), yükleme Bugün/Boşluk sırasını kotanın (10) üstüne çıkarır, sekme kapanınca havuz ya da
//          kartlar kaybolur ya da açılışta fazladan kart alınır, ertesi gün kota kadar yeni kelime gelmez ya da 10'dan fazla gelir.
//
// VARSAYIM: "Kelime sekmesi" = location.hash '#kelime' (mevcut nav ve PLAN_SEKME). Dosya seçimi DOM.setFileInputFiles ile #havuz-dosya (gizli girdi); #havuz-dosya-sec
//           düğmesinin yerel seçiciyi gerçekten açtığı bu kapıda SINANMAZ (yalnız görünür ve ≥48 px olduğu HB3'te sınanır).
// VARSAYIM: Dosyada 120 geçerli satır + 1 ayraçsız satır + 1 yinelenen (aynı kelime ikinci kez) vardır → "122 satır: 120 eklendi, 1 yinelenen, 1 geçersiz"
//           ve "· 10 kart bugüne alındı"; havuzda 110, kartta 10 kalır. Yükleme öncesi durum ESKİ biçimde (havuz alanı yok) tohumlanır.
// VARSAYIM: Zaman, Chrome'da CDP Page.addScriptToEvaluateOnNewDocument ile Date taklidi (test/havuz-fixture.js zamanKur); ürün koduna bayrak yok.
//           Yeni gün iki yoldan sınanır: sekme kapatıp yeni gün saatinde yeniden açmak (açılış tetiği) ve açık sekmede saat ilerletip
//           visibilitychange/focus/pageshow olayları göndermek (gün değişimi tetiği).
// VARSAYIM: kartların sıra dizisi `durum.kelime`de alınma sırasıdır: ilk gün ilk 10 kelime (üreteç 0..9), ertesi gün 10..19, sonra 20..29.
// VARSAYIM: Bugün'ün mevcut "N kart bekliyor" bağlantısı (app.js) bugün vadesi gelen kartların sayısını gösterir; yeni kartlar vadesi bugün olduğundan 10 görünür.
import fx from './havuz-fixture.js';
import { sunucuBaslat, tarayiciBaslat, kontrolYarat, tohumDurum, durumYukle, normMetin } from './chrome-yardimci.mjs';

const K = kontrolYarat('HB1 cümle: Kelime sekmesi → dosya seç → yükle → Bugün/Boşluk → kapat-aç → ertesi gün');
const sunucu = await sunucuBaslat();
let tarayici = null, dosya = null;
const KOTA = 10, ESIK = 40;
const EKRAN = { genislik: 390, yukseklik: 844, mobil: true };

await K.calistir(async () => {
  tarayici = await tarayiciBaslat();
  let s = await tarayici.sayfaAc(EKRAN);
  await fx.zamanKur(s, 0);                                   // Date taklidi enjeksiyonu: sonraki tüm yüklemelerde
  await durumYukle(s, sunucu.url, tohumDurum({}));           // eski biçim: havuz alanı yok
  await s.git(sunucu.url + 'index.html#kelime');
  try { await s.bekle(`q('#havuz')`, { ms: 5000, ad: '#havuz bölümü' }); }
  catch (e) { K.dur('Kelime ekranında #havuz bölümü var', 'Kelime havuzu arayüzü henüz yok: ' + e.message); }
  const bg1 = await s.calistir(`return bg()`);
  const yardim = await s.calistir(`return {dosya: !!q('#havuz-dosya'), sec: gorunur(q('#havuz-dosya-sec')), sonuc: !!q('#havuz-sonuc'), durum: !!q('#havuz-durum')}`);
  K.ok('#havuz-dosya (girdi), #havuz-dosya-sec (görünür), #havuz-sonuc, #havuz-durum var', yardim.dosya && yardim.sec && yardim.sonuc && yardim.durum, yardim);
  K.ok('#havuz-dosya çoklu seçim ve .txt kabul eder', await s.calistir(`const i=q('#havuz-dosya'); return !!i && i.type==='file' && i.multiple===true && /txt/.test(i.accept)`));

  // ---- 1) dosyayı seç, yükle ----
  const satirlar = fx.satirlar(0, 120).concat(['ayraçsızsatır', fx.satir(5, ' - ') + ' (tekrar)']);
  dosya = fx.dosyalariYaz([{ ad: 'liste.txt', metin: satirlar.join('\n') + '\n' }]);
  await fx.dosyaSec(s, '#havuz-dosya', dosya.yollar);
  try { await s.bekle(`q('#havuz-sonuc') && q('#havuz-sonuc').textContent.trim().length>0`, { ms: 8000, ad: 'yükleme sonucu' }); }
  catch (e) { K.dur('dosya seçilince kendiliğinden yüklenir ve #havuz-sonuc dolar', e.message); }
  const sonuc = normMetin(await s.calistir(`return q('#havuz-sonuc').textContent`));
  K.ok('#havuz-sonuc "122 satır: 120 eklendi, 1 yinelenen, 1 geçersiz"', /^122 satır: 120 eklendi, 1 yinelenen, 1 geçersiz/.test(sonuc), sonuc);
  K.ok('#havuz-sonuc sonunda "· 10 kart bugüne alındı"', /· 10 kart bugüne alındı\.?$/.test(sonuc), sonuc);
  K.ok('#havuz-sonuc role=status', await s.calistir(`return q('#havuz-sonuc').getAttribute('role')==='status'`));
  let d = await s.calistir(`return durum()`);
  const havuzSay = (x) => (x.havuz || []).reduce((a, g) => a + (g.iptal ? 0 : g.o.length), 0);
  K.ok('durumda havuz 110 bekliyor, kart 10 (yükleme tek grup)', havuzSay(d) === 110 && d.kelime.length === 10 && d.havuz.length === 1, { havuz: havuzSay(d), kart: d.kelime.length, grup: d.havuz.length });
  K.ok('kartlar kelime sırasıyla ilk 10 (giris = bugün, kimlik h-<anahtar>)', JSON.stringify(d.kelime.map(k => k.en)) === JSON.stringify(Array.from({ length: 10 }, (_, i) => fx.en(i)))
    && d.kelime.every(k => k.giris === bg1 && k.id === 'h-' + fx.anahtar(k.en)), d.kelime.map(k => [k.id, k.giris]));
  K.ok('#havuz-durum "Havuz: 110 bekliyor · bugün 10/10 alındı"', /Havuz: 110 bekliyor · bugün 10\/10 alındı/.test(normMetin(await s.calistir(`return q('#havuz-durum').textContent`))), await s.calistir(`return q('#havuz-durum').textContent`));

  // ---- 2) Bugün'e dön: Boşluk'ta en çok kota kadar madde ----
  await s.calistir(`location.hash='#bugun'; return true`);
  await s.bekle(`q('#ana') && q('#ana').children.length>0 && q('#bosluk-ac')`, { ad: 'Bugün çizildi' });
  const bugun = await s.calistir(`const d=durum(); return {kuyruk: Logic.bosluKuyruk(d, bg()).kalan, tekrar: Logic.bugunTekrar(d.kelime, bg()).length, metin: q('#ana').textContent.replace(/\\s+/g,' ')}`);
  K.ok(`Bugün: bekleyen madde kotayı (${KOTA}) aşmaz: Boşluk kuyruğu 10, vadesi gelen kart 10`, bugun.kuyruk === KOTA && bugun.tekrar === KOTA, { kuyruk: bugun.kuyruk, tekrar: bugun.tekrar });
  K.ok('Bugün "10 kart bekliyor" der', /10 kart bekliyor/.test(bugun.metin), bugun.metin.slice(0, 200));
  await s.dokun('#bosluk-ac');
  await s.bekle(`q('#bosluk-ekran') && q('#bosluk-ekran').getAttribute('data-oge-tur')`, { ad: 'Boşluk ekranı' });
  const ek = await s.calistir(`const d=durum(); return {tur:q('#bosluk-ekran').getAttribute('data-oge-tur'), id:q('#bosluk-ekran').getAttribute('data-oge-id'), kalan:Logic.bosluKuyruk(d,bg()).kalan}`);
  K.ok('Boşluk: ilk madde havuzdan gelen bir kart (h-...), sırada 10', ek.tur === 'kart' && /^h-/.test(ek.id) && ek.kalan === KOTA, ek);
  await s.dokun('#bosluk-cik');
  await s.bekle(`q('#bosluk-ac')`, { ad: "Bugün'e dönüldü" });

  // ---- 3) sekmeyi kapat, yeniden aç ----
  const eskiHatalar = [...s.hatalar];
  s = await tarayici.yenidenAc(s, EKRAN);
  await fx.zamanKur(s, 0);
  await s.git(sunucu.url + 'index.html#kelime');
  await s.bekle(`q('#havuz-durum') && q('#havuz-durum').textContent.trim().length>0`, { ad: 'yeniden açılışta #havuz-durum' });
  const d2 = await s.calistir(`return durum()`);
  K.ok('yeniden açılışta havuz 110, kart 10: aynı kartlar, açılış fazladan kart almadı', havuzSay(d2) === 110 && d2.kelime.length === 10 && JSON.stringify(d2.kelime.map(k => k.id)) === JSON.stringify(d.kelime.map(k => k.id)), { havuz: havuzSay(d2), kart: d2.kelime.length });
  K.ok('yeniden açılışta #havuz-durum aynı', /Havuz: 110 bekliyor · bugün 10\/10 alındı/.test(normMetin(await s.calistir(`return q('#havuz-durum').textContent`))));
  K.ok('yeniden açılışta #havuz-ornek yalnız sıradaki İngilizce kısımlar (ilk 5: üreteç 10..14)', await s.calistir(`const t=(q('#havuz-ornek')||{}).textContent||''; const bek=${JSON.stringify(Array.from({ length: 5 }, (_, i) => fx.en(10 + i)))}; return bek.every(e=>t.includes(e)) && !/çözümleme/.test(t)`), await s.calistir(`return (q('#havuz-ornek')||{}).textContent`));

  // ---- 4) ertesi gün: sekme kapanıp açılır (açılış tetiği) ----
  s = await tarayici.yenidenAc(s, EKRAN);
  await fx.zamanKur(s, 1);                                   // saat 1 gün ileri
  await s.git(sunucu.url + 'index.html#kelime');
  await s.bekle(`q('#havuz-durum') && q('#havuz-durum').textContent.trim().length>0`, { ad: 'ertesi gün #havuz-durum' });
  const bg2 = await s.calistir(`return bg()`);
  K.ok('Date taklidi çalışıyor: bugün bir gün ilerledi', bg2 === await s.calistir(`return Logic.gunEkle(${JSON.stringify(bg1)}, 1)`), [bg1, bg2]);
  const d3 = await s.calistir(`return durum()`);
  const yeni2 = d3.kelime.filter(k => k.giris === bg2);
  K.ok('ertesi gün yine kota kadar (10) yeni kelime geldi, toplam kart 20, havuz 100', yeni2.length === KOTA && d3.kelime.length === 20 && havuzSay(d3) === 100, { yeni: yeni2.length, kart: d3.kelime.length, havuz: havuzSay(d3) });
  K.ok('yeni kelimeler havuz sırasıyla 10..19; eski gün kartları değişmedi', JSON.stringify(yeni2.map(k => k.en)) === JSON.stringify(Array.from({ length: 10 }, (_, i) => fx.en(10 + i)))
    && JSON.stringify(d3.kelime.filter(k => k.giris === bg1).map(k => k.id)) === JSON.stringify(d.kelime.map(k => k.id)), yeni2.map(k => k.en));
  K.ok('#havuz-durum "Havuz: 100 bekliyor · bugün 10/10 alındı"', /Havuz: 100 bekliyor · bugün 10\/10 alındı/.test(normMetin(await s.calistir(`return q('#havuz-durum').textContent`))), await s.calistir(`return q('#havuz-durum').textContent`));
  const kuyruk2 = await s.calistir(`const d=durum(); return Logic.bosluKuyruk(d,bg()).kalan`);
  K.ok('ertesi gün Boşluk kuyruğu 20 (dünün 10 çalışılmamış kartı + 10 yeni); yeni kelime üst sınırı kota', kuyruk2 === 20, kuyruk2);
  const ayniGun = (await s.calistir(`return durum()`));
  K.ok('aynı gün açılışı tekrarlamak (yeniden yükleme) kart eklemez (idempotent)', await (async () => { await s.yenile(); await s.bekle(`q('#havuz-durum') && q('#havuz-durum').textContent.trim().length>0`, { ad: 'yenileme' }); return (await s.calistir(`return durum().kelime.length`)) === ayniGun.kelime.length; })());

  // ---- 5) üçüncü gün: açık sekmede saat ilerler, gün değişimi olayları ----
  await fx.zamanKur(s, 2);
  await s.calistir(fx.GUN_OLAYLARI_JS);
  try { await s.bekle(`durum().kelime.length===30`, { ms: 6000, ad: 'gün değişimi alması' }); } catch (e) { /* aşağıda FAIL olur */ }
  const d4 = await s.calistir(`return durum()`);
  const bg3 = await s.calistir(`return bg()`);
  K.ok('açık sekmede gün değişimi olayları (visibilitychange/focus/pageshow) 10 yeni kelime alır (toplam 30), kota aşılmaz', d4.kelime.length === 30 && d4.kelime.filter(k => k.giris === bg3).length === KOTA, { kart: d4.kelime.length, bugun: d4.kelime.filter(k => k.giris === bg3).length });
  K.ok('bekleyen kart sayısı eşiğin (40) altında kaldığı için alma sürdü (kuralın doğru yoldan işlediğinin sağlaması)', await s.calistir(`const d=durum(); return d.kelime.filter(k=>k.sonraki<=bg() && k.giris!==bg()).length`) <= ESIK);
  K.ok('hiçbir günde bir günün giriş sayısı kotayı aşmadı', (() => { const say = {}; d4.kelime.forEach(k => { say[k.giris] = (say[k.giris] || 0) + 1; }); return Object.values(say).every(n => n <= KOTA); })());
  K.ok('konsol hatası/istisna yok', s.hatalar.length + eskiHatalar.length === 0, [...eskiHatalar, ...s.hatalar]);
}, async () => { if (dosya) dosya.sil(); if (tarayici) await tarayici.kapat(); sunucu.kapat(); });
