// Vitrinler (Soru bankası): gerçek headless Chrome'da hem 360×640 hem 390×844 için beş senaryo ve bir boyut vitrini; ham çıktı reports/ altına yazılır.
//   reports/vitrin-soru-1.txt      metin katmanlı sentetik deneme: 80 soru, iki sütun, 3 paragraf; yükle, sayfa seç, çıkar, doğrula, kaydet; sekmeyi kapat-aç hâlâ orada
//   reports/vitrin-soru-2.txt      taranmış sentetik deneme (3 sayfa, metin katmansız): OCR hattı, kelime doğruluğu, sayfa başı süre. ZAYIF YERİ: sentetik görüntü temiz, düz, 200 dpi; gerçek tarama eğik/gürültülü/bulanık, doğruluk daha düşük çıkar
//   reports/vitrin-soru-3.txt      şifreli PDF (AES): qpdf/pikepdf varsa sonuç, yoksa "sınanmadı"
//   reports/vitrin-soru-4.txt      telefon günü: 5 soru, 2 kez Ayrıldım, sekme kapat-aç, 3 farklı gün (Date taklidi CDP ile), karışık sıra; sayaçlar ve kuyruk
//   reports/vitrin-soru-5.txt      test PDF turu: 20 soru → printToPDF → vendor pdf.js ile geri okuma → sahte işaretli cevap yükle → puan beklenenle aynı
//   reports/vitrin-soru-boyut.txt  30 sınav × 80 = 2.400 soru + 600 küçültülmüş sayfa görüntüsü: ilk çizim, Soru modu açılışı, IndexedDB boyutu
// Çalıştır: node test/vitrin-soru.mjs   (çıkış kodu: herhangi biri FAIL ise 1). Ekran görüntüsü (ikili) ÜRETİLMEZ; rapora soru/paragraf METNİ YAZILMAZ (yalnız sayılar).
//
// SINIR: Gerçek ALES/YDS içeriği KULLANILMADI (yasak); her girdi sentetiktir. Gerçek dosyalardaki doğruluk (özellikle OCR) ve gerçek telefon kullanımı bu vitrinlerin ÖLÇMEDİĞİ şeydir:
//        o U3/U4 kapısıdır, Emre kendi gözüyle ölçer. Sentetik skor gerçek skor gibi sunulmamalıdır. Emre'nin telefonunda sınama YOK; boyut vitrini masaüstü headless Chrome'dadır.
// SINIR: Şifreli PDF vitrini yalnız sistemde qpdf/pikepdf varsa sınanır (kurulmaz); yoksa "sınanmadı" yazılır ve gerçek şifreli dosya U3'e kalır.
// VARSAYIM: Zaman, CDP Page.addScriptToEvaluateOnNewDocument ile Date taklidi (test/havuz-fixture.js zamanKur); ürün koduna bayrak yok. Her (senaryo × ekran) kendi Chrome profilinde koşar (veri sızmaz).
// VARSAYIM: Senaryo 2'de yalnız 3 sayfa taranır (OCR yavaş); doğruluk o sayfaların gerçek DOM metnine karşı ölçülür. Süreler bilgi içindir; geçme ölçütü doğruluk ≥ OCR_DOGRULUK_MIN'dir.
// VARSAYIM: Senaryo 4: 5 soruluk banka; gün 0: Ayrıldım + kapat-aç + Ayrıldım + kapat-aç, 2 cevap; gün 1: 1 cevap; gün 2: 2 cevap, sonra #sm-bos. Beklenen: her soru TAM BİR kez cevaplanır,
//           Ayrıldım hiçbir sayaçta yok, her gün kendi toplam kaydı (soruKayit) ve kendi denemeler kaydı (tekli-<tarih>), kuyruk numara sırasında değil.
// VARSAYIM: Senaryo 5: sahte işaretli cevap = testteki sıraya göre 14 doğru, 4 yanlış, 2 boş; beklenen puan sayfadaki Logic.ydsPuan(14, 20) ile aynı olmalı ("sb-<testId>" kaydında soru = 18).
// VARSAYIM: Boyut vitrininde geçme ölçütü: Soru bankası ekranı ilk çizimi ve Soru modu açılışı ortancası ≤ ILK_CIZIM_MS (3 ölçüm); IndexedDB boyutu navigator.storage.estimate() ile (tahmin) rapora yazılır.
import fs from 'node:fs';
import path from 'node:path';
import fx from './havuz-fixture.js';
import { sunucuBaslat, tarayiciBaslat, tohumDurum, durumYukle, normMetin, hedefOku, soruHazirBekle, soruIceAktar, depoOku, tikla, alanDoldur, bankaTohumla, ilkCizimKurGenel, sleep, KOK } from './chrome-yardimci.mjs';
import { SAYFA_G, SAYFA_Y, sentetikDeneme, metinPdfUret, taramaPdfUret, sifreliPdfUret, pdfGeriOku, sayfaSatirlari, soruBloklari, bankaKayitlari, bankaBuyuk, cevapHarfi, sikEslesmeOrani, kelimeDogrulugu } from './soru-pdf-uret.mjs';

const EKRANLAR = [[360, 640], [390, 844]];
const HEDEF = hedefOku();
const SINIR = "SINIR: Gerçek ALES/YDS içeriği kullanılmadı (yasak): her girdi sentetik. Gerçek dosyadaki doğruluk ve gerçek telefon kullanımı ölçülmedi (U3/U4, Emre'nin). Sentetik skor gerçek skor değildir.";

class Rapor {
  constructor(baslik) { this.satir = ['# ' + baslik, SINIR, 'tarih: ' + new Date().toISOString(), '']; this.basarisiz = 0; this.n = 0; }
  bolum(m) { this.satir.push('', '## ' + m); }
  adim(m) { this.n++; this.satir.push('adım ' + this.n + ': ' + m); }
  olc(ad, v) { this.satir.push('  ölçüm ' + ad + ' = ' + (typeof v === 'string' ? v : JSON.stringify(v))); }
  not(m) { this.satir.push('  not  ' + m); }
  ok(ad, kosul, ek) { if (kosul) this.satir.push('  ok   ' + ad); else { this.basarisiz++; this.satir.push('  FAIL ' + ad + (ek !== undefined ? ' ' + JSON.stringify(ek) : '')); } return !!kosul; }
  bitir(dosya, sonEk) {
    if (sonEk) this.satir.push('', ...sonEk);
    this.satir.push('', 'SONUÇ: ' + (this.basarisiz ? 'FAIL' : 'PASS') + ' (' + this.basarisiz + ' başarısız kontrol)');
    fs.mkdirSync(path.join(KOK, 'reports'), { recursive: true });
    fs.writeFileSync(path.join(KOK, 'reports', dosya), this.satir.join('\n') + '\n', 'utf8');
    console.log((this.basarisiz ? 'FAIL ' : 'PASS ') + 'reports/' + dosya);
    return this.basarisiz === 0;
  }
}
class Durdu extends Error { }
const dur = (R, ad, ek) => { R.ok(ad, false, ek); throw new Durdu(ad); };
const medyan = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];

const sunucu = await sunucuBaslat();
let tumuGecti = true;

/* Her (senaryo × ekran) kendi Chrome profilinde: ctx = { t (tarayıcı), s (uygulama sekmesi), u (üretim sekmesi), ekran }. */
async function senaryo(dosya, baslik, govde, { sonEk } = {}) {
  const R = new Rapor(baslik);
  const ekler = [];
  for (const [g, y] of EKRANLAR) {
    R.bolum(`ekran ${g}×${y} (mobil)`);
    const ekran = { genislik: g, yukseklik: y, mobil: true };
    const t = await tarayiciBaslat();
    const ctx = { t, ekran, hatalar: [], temizler: [] };
    try {
      ctx.u = await t.sayfaAc({ genislik: SAYFA_G, yukseklik: SAYFA_Y, mobil: false });
      ctx.s = await t.sayfaAc(ekran);
      R.olc('ekran', `${g}×${y}`);
      await govde(ctx, R);
    } catch (e) { if (!(e instanceof Durdu)) R.ok('beklenmeyen istisna yok', false, e.message); }
    R.ok('konsol hatası/istisna yok', ctx.hatalar.length + (ctx.s ? ctx.s.hatalar.length : 0) === 0, ctx.hatalar.concat(ctx.s ? ctx.s.hatalar : []));
    for (const f of ctx.temizler) { try { f(); } catch { } }
    await t.kapat();
  }
  if (!R.bitir(dosya, sonEk)) tumuGecti = false;
}
async function soruAc(R, ctx, hash, durum) {
  await durumYukle(ctx.s, sunucu.url, durum || tohumDurum({}));
  await ctx.s.git(sunucu.url + 'index.html' + (hash || '#soru'));
  try { await ctx.s.bekle(`q('#sb-dosya') && q('#sb-basla')`, { ms: 8000, ad: 'Soru bankası bölümü' }); }
  catch (e) { dur(R, 'Soru çöz sekmesinde Soru bankası bölümü açılır', 'Soru bankası arayüzü henüz yok: ' + e.message); }
  await soruHazirBekle(ctx.s);
}
async function kapatAc(ctx, hash, gun) {
  ctx.hatalar.push(...ctx.s.hatalar);
  ctx.s = await ctx.t.yenidenAc(ctx.s, ctx.ekran);
  if (gun !== undefined) await fx.zamanKur(ctx.s, gun);
  await ctx.s.git(sunucu.url + 'index.html' + hash);
  await ctx.s.bekle(`window.__soru`, { ms: 8000, ad: 'window.__soru' });
  await soruHazirBekle(ctx.s);
  return ctx.s;
}
const sorular = (s) => depoOku(s, 'sorular');

// ===================================================== 1) metin katmanlı =====================================================
await senaryo('vitrin-soru-1.txt', 'Vitrin 1: metin katmanlı sentetik deneme (80 soru, iki sütun, 3 paragraf)', async (ctx, R) => {
  const d = sentetikDeneme();
  const pdf = await metinPdfUret(ctx.u, d); ctx.temizler.push(pdf.sil);
  R.adim('sentetik PDF üretildi (Chrome printToPDF)'); R.olc('sayfa', pdf.sayfaSayisi); R.olc('ilk sayfadaki soru', pdf.sayfaSorulari[0].length);
  await soruAc(R, ctx, '#soru');
  const bas = Date.now();
  let rapor;
  try { rapor = await soruIceAktar(ctx.s, [pdf.dosya], { ad: 'Vitrin metin', tur: 'yds', beklenen: 80, ms: 120000 }, fx.dosyaSec); }
  catch (e) { dur(R, 'PDF seçilir, sayfalar seçilir, sorular çıkar', e.message); }
  R.adim('PDF seçildi, tüm sayfalar işaretli, "Soruları çıkar"'); R.olc('süre ms', Date.now() - bas); R.olc('rapor', rapor);
  R.ok('rapor "80/80 soru bulundu"', /^80\/80 soru bulundu/.test(rapor), rapor);
  const sn = (await depoOku(ctx.s, 'sinavlar')).find(x => x.ad === 'Vitrin metin');
  const so = (await sorular(ctx.s)).filter(x => sn && x.sinav === sn.id);
  const oran = sikEslesmeOrani(so, d.dogru);
  R.olc('soru', so.length); R.olc('şık tam eşleşme oranı', Math.round(oran * 10000) / 10000);
  R.ok(`şık metni tam eşleşme ≥ ${HEDEF.METIN_ESLESME_MIN}`, oran >= HEDEF.METIN_ESLESME_MIN, oran);
  const par = (await depoOku(ctx.s, 'paragraflar')).filter(x => sn && x.sinav === sn.id);
  R.olc('paragraf grupları', par.map(p => p.aralik.join('-')));
  R.ok('3 paragraf grubu (11-15, 36-40, 61-65), bağlı sorularıyla', par.length === 3 && so.filter(x => x.paragraf).length === 15, { par: par.length, bagli: so.filter(x => x.paragraf).length });
  R.ok('hepsi taslak (otomatik doğru sayılmadı)', so.every(x => x.durum === 'taslak'));
  await tikla(ctx.s, '#sb-tumunu-onayla'); await sleep(600);
  R.adim('tümü onaylandı'); R.olc('#sb-ozet', normMetin(await ctx.s.calistir(`return q('#sb-ozet').textContent`)));
  await kapatAc(ctx, '#soru');
  const ozet2 = normMetin(await ctx.s.calistir(`return q('#sb-ozet').textContent`));
  R.adim('sekme kapatılıp yeniden açıldı'); R.olc('#sb-ozet', ozet2);
  R.ok('yeniden açılışta 80 soru, 80 onaylı duruyor', /80 soru\s*·\s*80 onaylı/.test(ozet2), ozet2);
  // ikinci içe aktarma: ilk sayfa dışarıda
  const kopya = fx.dosyalariYaz([]); ctx.temizler.push(kopya.sil);
  const b = path.join(kopya.dizin, 'vitrin-b.pdf'); fs.copyFileSync(pdf.dosya, b);
  const r2 = await soruIceAktar(ctx.s, [b], { ad: 'Vitrin metin B', tur: 'yds', beklenen: 80, ilk: 2, ms: 120000 }, fx.dosyaSec).catch(e => 'HATA ' + e.message);
  R.adim('sayfa seçici: ilk sayfa dışarıda'); R.olc('rapor', r2);
  R.ok(`rapor ${80 - pdf.sayfaSorulari[0].length}/80 der ve ilk sayfanın numaralarını eksik sayar`, r2.startsWith((80 - pdf.sayfaSorulari[0].length) + '/80') && r2.includes('eksik: ' + pdf.sayfaSorulari[0][0]), r2);
});

// ===================================================== 2) taranmış =====================================================
await senaryo('vitrin-soru-2.txt', 'Vitrin 2: taranmış sentetik deneme (metin katmansız, OCR, 3 sayfa)', async (ctx, R) => {
  const d = sentetikDeneme({ turkce: false });
  const tr = await taramaPdfUret(ctx.u, d, { sayfalar: 3 }); ctx.temizler.push(tr.sil);
  R.adim('metin katmansız PDF üretildi (sayfa görüntülerinden)'); R.olc('sayfa', tr.sayfaSayisi); R.olc('dpi', tr.dpi);
  R.not('ZAYIF YER: sentetik görüntü temiz, düz ve yüksek çözünürlüklü; gerçek taramalar eğik, gürültülü, bulanık olur ve doğruluk daha düşük çıkar. Bu skor gerçek skor DEĞİLDİR; gerçek doğruluğu Emre U3 kapısında ölçer.');
  await soruAc(R, ctx, '#soru');
  const bas = Date.now();
  let rapor;
  try { rapor = await soruIceAktar(ctx.s, [tr.dosya], { ad: 'Vitrin tarama', tur: 'yds', beklenen: 80, ms: 540000 }, fx.dosyaSec); }
  catch (e) { dur(R, 'taranmış PDF OCR ile okunur', e.message); }
  R.adim('OCR tamamlandı'); R.olc('toplam süre ms', Date.now() - bas); R.olc('rapor', rapor);
  const sn = (await depoOku(ctx.s, 'sinavlar')).find(x => x.ad === 'Vitrin tarama');
  const pg = (await depoOku(ctx.s, 'sayfalar')).filter(x => sn && x.sinav === sn.id).sort((a, b) => a.no - b.no);
  const dogr = kelimeDogrulugu(pg.map(x => x.metin).join('\n'), tr.sayfaMetinleri.join('\n'));
  R.olc('OCR kelime doğruluğu (sentetik, temiz)', Math.round(dogr * 10000) / 10000);
  R.olc('sayfa güvenleri', pg.map(x => Math.round(x.guven * 100) / 100));
  R.olc('OCR süreleri ms (sayfa → ms)', await ctx.s.calistir(`return window.__soru.ice.ocrSureleri || null`));
  R.olc('ocrSayac', await ctx.s.calistir(`return window.__soru.ice.ocrSayac`));
  R.ok(`kelime doğruluğu ≥ ${HEDEF.OCR_DOGRULUK_MIN} (YALNIZ sentetik)`, dogr >= HEDEF.OCR_DOGRULUK_MIN, dogr);
  R.ok('3 sayfa "ocr" yöntemiyle kaydedildi', pg.length === 3 && pg.every(x => x.yontem === 'ocr'), pg.map(x => x.yontem));
  const so = (await sorular(ctx.s)).filter(x => sn && x.sinav === sn.id);
  R.olc('OCR sonrası çıkan soru sayısı (3 sayfada ' + tr.sayfaSorulari.flat().length + ' soru var)', so.length);
  R.ok('çıkan soruların hepsi taslak', so.every(x => x.durum === 'taslak'));
});

// ===================================================== 3) şifreli =====================================================
await senaryo('vitrin-soru-3.txt', 'Vitrin 3: şifreli PDF (AES)', async (ctx, R) => {
  const d = sentetikDeneme();
  const pdf = await metinPdfUret(ctx.u, d); ctx.temizler.push(pdf.sil);
  const sf = sifreliPdfUret(pdf.dosya);
  if (!sf) { R.adim('şifreli PDF üretilemedi: sistemde qpdf/pikepdf yok (araç kurulmaz)'); R.not('SINANMADI: şifreli PDF vitrini bu makinede çalıştırılamadı; gerçek şifreli dosya U3 kapısına kalır'); return; }
  ctx.temizler.push(sf.sil);
  R.adim('AES şifreli PDF üretildi (' + sf.arac + ')');
  await soruAc(R, ctx, '#soru');
  const rapor = await soruIceAktar(ctx.s, [sf.dosya], { ad: 'Vitrin şifreli', tur: 'yds', beklenen: 80, ms: 120000 }, fx.dosyaSec).catch(e => 'HATA ' + e.message);
  R.olc('rapor', rapor);
  R.ok('şifreli PDF okunur: "80/80 soru bulundu"', /^80\/80 soru bulundu/.test(rapor), rapor);
});

// ===================================================== 4) telefon günü =====================================================
await senaryo('vitrin-soru-4.txt', 'Vitrin 4: telefon günü (5 soru, 2 Ayrıldım, kapat-aç, 3 gün)', async (ctx, R) => {
  const d = sentetikDeneme({ soruSayisi: 5 });
  await fx.zamanKur(ctx.s, 0);
  await soruAc(R, ctx, '#soru');
  await bankaTohumla(ctx.s, bankaKayitlari(d, { sinavNo: 1, ad: 'Vitrin telefon', onayli: true, sayfaSayisi: 1 }));
  R.adim('5 soruluk banka tohumlandı'); R.olc('soru', (await sorular(ctx.s)).length);
  const tarihler = [0, 1, 2].map(g => fx.bugunMetin(g));
  const cevaplanan = [];
  const bas = async () => { const t = (await depoOku(ctx.s, 'meta')).find(x => x.id === 'tekli'); return t ? (t.sira[t.konum || 0] || null) : null; };
  const cevapla = async () => {
    const id = await bas(); const soru = (await sorular(ctx.s)).find(x => x.id === id);
    await tikla(ctx.s, `#sm-sikler .sm-sik[data-harf="${soru.cevap}"]`);
    await ctx.s.bekle(`q('#sm-sikler .sm-sik.dogru')`, { ms: 4000, ad: 'doğru şık' });
    cevaplanan.push(id); await tikla(ctx.s, '#sm-sonraki'); await sleep(300);
    return id;
  };
  const soruModuAc = async (gun) => {
    await kapatAc(ctx, '#soru-modu', gun);
    await ctx.s.bekle(`(q('#sm-soru') && q('#sm-soru').textContent.trim().length>0) || q('#sm-bos')`, { ms: 8000, ad: 'Soru modu' });
  };
  // gün 0
  await soruModuAc(0);
  const t0 = (await depoOku(ctx.s, 'meta')).find(x => x.id === 'tekli');
  R.olc('kuyruk (kimlik sırası)', t0.sira);
  R.not('kuyruk numara sırasında mı: ' + (JSON.stringify(t0.sira) === JSON.stringify(t0.sira.slice().sort()) ? 'evet (5 soruda tohum sıralı çıkabilir; karışıklık QB3/Q4 ile sınanır)' : 'hayır (karışık)'));
  const h1 = await bas();
  await tikla(ctx.s, '#sm-ayrildim'); R.adim('gün 0: Ayrıldım (1)');
  await soruModuAc(0); R.adim('sekme kapatıp açıldı');
  R.ok('Ayrıldım sonrası aynı soru en başta', (await bas()) === h1, { h1, simdi: await bas() });
  await tikla(ctx.s, '#sm-ayrildim'); R.adim('gün 0: Ayrıldım (2)');
  await soruModuAc(0); R.adim('sekme kapatıp açıldı');
  R.ok('ikinci Ayrıldım sonrası da aynı soru en başta', (await bas()) === h1);
  R.ok('iki Ayrıldım hiçbir kayıt bırakmadı (soruKayit boş, deneme yok)', (await ctx.s.calistir(`return durum().soruKayit.length`)) === 0 && (await depoOku(ctx.s, 'denemeler')).length === 0);
  const c1 = await cevapla(); const c2 = await cevapla(); R.adim('gün 0: 2 soru cevaplandı'); R.ok('ilk cevaplanan Ayrıldım yapılan soru', c1 === h1);
  R.ok('gün 0 sayacı "bugün 2 soru"', /2 soru/.test(normMetin(await ctx.s.calistir(`return q('#sm-sayac').textContent`))), await ctx.s.calistir(`return q('#sm-sayac').textContent`));
  // gün 1
  await soruModuAc(1); R.adim('gün 1: yeni gün, sekme açıldı');
  R.ok('gün 1 sayacı "bugün 0 soru" (yeni gün)', /0 soru/.test(normMetin(await ctx.s.calistir(`return q('#sm-sayac').textContent`))), await ctx.s.calistir(`return q('#sm-sayac').textContent`));
  R.ok('kuyruk başı gün 0 cevaplananlardan biri değil', !cevaplanan.includes(await bas()));
  await cevapla(); R.adim('gün 1: 1 soru cevaplandı');
  // gün 2
  await soruModuAc(2); R.adim('gün 2: yeni gün');
  await cevapla(); await cevapla(); R.adim('gün 2: 2 soru cevaplandı');
  await ctx.s.bekle(`q('#sm-bos') && gorunur(q('#sm-bos'))`, { ms: 6000, ad: '#sm-bos' }).then(() => R.ok('5 soru bitince #sm-bos (kuyruk boş) görünür', true), (e) => R.ok('5 soru bitince #sm-bos görünür', false, e.message));
  // sayımlar
  R.ok('5 soru, her biri TAM BİR kez cevaplandı (tekrar yok)', new Set(cevaplanan).size === 5 && cevaplanan.length === 5, cevaplanan);
  const den = await depoOku(ctx.s, 'denemeler');
  const sayilar = tarihler.map(t => { const x = den.find(y => y.id === 'tekli-' + t); return x ? x.cevaplar.length : 0; });
  R.olc('gün başına deneme kaydı (tekli-<tarih>) cevap sayıları', sayilar);
  R.ok('denemeler: üç gün, 2 + 1 + 2 cevap', JSON.stringify(sayilar) === '[2,1,2]', { sayilar, ids: den.map(x => x.id) });
  const sk = await ctx.s.calistir(`return durum().soruKayit.filter(k=>k.kaynak==='sb').map(k=>[k.tarih,k.soru])`);
  R.olc('soruKayit (tarih, soru)', sk);
  R.ok('soruKayit: gün başına tek toplam kaydı, 2 + 1 + 2', JSON.stringify(tarihler.map(t => (sk.find(k => k[0] === t) || [0, 0])[1])) === '[2,1,2]' && sk.length === 3, sk);
  R.ok('Ayrıldım sayaçlara girmedi: toplam soruKayit = 5 (cevaplanan), 7 değil', sk.reduce((a, k) => a + k[1], 0) === 5);
});

// ===================================================== 5) test PDF turu =====================================================
await senaryo('vitrin-soru-5.txt', 'Vitrin 5: test PDF turu (20 soru → printToPDF → geri oku → işaretli cevap → puan)', async (ctx, R) => {
  const d = sentetikDeneme();
  await soruAc(R, ctx, '#soru');
  await bankaTohumla(ctx.s, bankaKayitlari(d, { sinavNo: 1, ad: 'Vitrin test', onayli: true }));
  await ctx.s.yenile(); await soruHazirBekle(ctx.s);
  const N = 20;
  await alanDoldur(ctx.s, '#sbf-sayi', N); await alanDoldur(ctx.s, '#sbf-tohum', 11); await alanDoldur(ctx.s, '#sbf-kip', 'ekran-sinav');
  await tikla(ctx.s, '#sb-pdf-hazirla');
  try { await ctx.s.bekle(`location.hash==='#soru-pdf' && q('#pdf-sayfa') && q('#pdf-sayfa').querySelectorAll('.pdf-soru').length>0`, { ms: 8000, ad: '#soru-pdf önizleme' }); }
  catch (e) { dur(R, '"PDF test hazırla" önizlemeyi açar', e.message); }
  const baslik = normMetin(await ctx.s.calistir(`return q('.pdf-baslik').textContent`));
  const testId = (baslik.match(/T-\d{4}/) || [])[0];
  R.adim('20 soruluk karışık test hazırlandı'); R.olc('başlık', baslik);
  R.ok('başlıkta T-NNNN ve "20 soru"', !!testId && /20 soru/.test(baslik), baslik);
  const test = (await depoOku(ctx.s, 'testler')).find(x => x.id === testId);
  const so = await sorular(ctx.s);
  // printToPDF → pdf.js
  const r = await ctx.s.gonder('Page.printToPDF', { preferCSSPageSize: true, printBackground: true });
  if (r.error || !r.result) dur(R, 'printToPDF PDF üretir', r.error && r.error.message);
  const bayt = Buffer.from(r.result.data, 'base64');
  R.adim('Page.printToPDF ile PDF alındı'); R.olc('bayt', bayt.length);
  let okunan;
  try { okunan = await pdfGeriOku(ctx.u, bayt, sunucu.url); } catch (e) { dur(R, 'vendor pdf.js ile PDF geri okunur', 'vendor/pdf.js henüz yok ya da okunamadı: ' + e.message); }
  const sayfalar = okunan.sayfalar.map(p => Object.assign({}, p, { satirlar: sayfaSatirlari(p.ogeler, p.genislik) }));
  sayfalar.forEach(p => { p.metin = normMetin(p.satirlar.map(x => x.metin).join(' ')); });
  const optikIdx = sayfalar.findIndex(p => /Optik cevap formu/i.test(p.metin));
  const bloklar = []; sayfalar.slice(0, Math.max(optikIdx, 0)).forEach(p => soruBloklari(p.satirlar).bloklar.forEach(b => bloklar.push(b)));
  R.adim('PDF geri okundu (pdf.js)'); R.olc('sayfa', sayfalar.length); R.olc('soru blokları', bloklar.length);
  R.ok('20 soru, numaralar 1..20 sırayla', JSON.stringify(bloklar.map(b => b.no)) === JSON.stringify(Array.from({ length: N }, (_, i) => i + 1)), bloklar.map(b => b.no));
  R.ok('soru sırası testler kaydıyla aynı ("Sentetik soru K:" gövdeleri)', bloklar.length === N && bloklar.every((b, i) => normMetin(b.satirlar.join(' ')).includes((so.find(x => x.id === test.sorular[i]).metin.match(/^Sentetik soru \d+:/) || ['?'])[0])));
  R.ok('son sayfada "Optik cevap formu"', optikIdx === sayfalar.length - 1, optikIdx);
  R.ok('A4 ve sayfa görüntüsü yok', sayfalar.every(p => Math.abs(p.genislik - 595.28) <= 2 && Math.abs(p.yukseklik - 841.89) <= 2 && !p.resim), sayfalar.map(p => [Math.round(p.genislik), Math.round(p.yukseklik), p.resim]));
  // sahte işaretli cevap: PDF'teki sıraya göre 14 doğru, 4 yanlış, 2 boş
  const harf = (i) => so.find(x => x.id === test.sorular[i]).cevap;
  const yanlis = (i) => 'ABCDE'[('ABCDE'.indexOf(harf(i)) + 2) % 5];
  const isaret = test.sorular.map((_, i) => i < 14 ? harf(i) : i < 18 ? yanlis(i) : null);
  const metin = isaret.map((h, i) => (i + 1) + '-' + (h || 'X')).join(' ');
  await ctx.s.calistir(`location.hash='#soru'; return true`);
  await ctx.s.bekle(`q('#sbc-test') && q('#sbc-metin')`, { ms: 6000, ad: 'Cevap yükle' });
  await alanDoldur(ctx.s, '#sbc-test', testId);
  await alanDoldur(ctx.s, '#sbc-metin', metin); await tikla(ctx.s, '#sbc-uygula');
  await ctx.s.bekle(`q('#sbc-sonuc') && q('#sbc-sonuc').textContent.trim().length>0`, { ms: 8000, ad: '#sbc-sonuc' });
  const sonuc = normMetin(await ctx.s.calistir(`return q('#sbc-sonuc').textContent`));
  const puan = await ctx.s.calistir(`return Logic.ydsPuan(14,20)`);
  R.adim('sahte işaretli cevap yüklendi (14 doğru, 4 yanlış, 2 boş)'); R.olc('#sbc-sonuc', sonuc); R.olc('beklenen puan (Logic.ydsPuan(14,20))', puan);
  const sayi = (e, n) => new RegExp('(?:(?<![\\d.,])' + n + '\\s*' + e + '|' + e + '\\s*[:=]?\\s*(?<![\\d.,])' + n + '(?![\\d.,]))', 'i').test(sonuc);
  R.ok('sonuç 14 doğru, 4 yanlış, 2 boş', sayi('doğru', 14) && sayi('yanlış', 4) && sayi('boş', 2), sonuc);
  R.ok('puan beklenenle aynı', new RegExp('(?<![\\d.,])' + String(puan).replace('.', '[.,]') + '(?![\\d])').test(sonuc), { sonuc, puan });
  const kayit = await ctx.s.calistir(`return durum().soruKayit.filter(k=>k.id==='sb-${testId}')`);
  R.ok('soruKayit "sb-<testId>" tek kayıt, soru = 18', kayit.length === 1 && kayit[0].soru === 18, kayit);
});

// ===================================================== boyut vitrini =====================================================
await senaryo('vitrin-soru-boyut.txt', 'Boyut vitrini: 30 sınav × 80 = 2.400 soru + 600 küçültülmüş sayfa görüntüsü', async (ctx, R) => {
  await soruAc(R, ctx, '#soru');
  const buyuk = bankaBuyuk(30);
  const bas = Date.now();
  await bankaTohumla(ctx.s, buyuk);
  R.adim('banka tohumlandı'); R.olc('tohumlama ms', Date.now() - bas);
  R.olc('soru', (await sorular(ctx.s)).length); R.olc('sayfa görüntüsü', (await depoOku(ctx.s, 'sayfalar')).length);
  const resimBayt = (await depoOku(ctx.s, 'sayfalar')).reduce((a, x) => a + (x.resim ? x.resim.bayt : 0), 0);
  const est = await ctx.s.calistir(`const e=await navigator.storage.estimate(); return {kullanim:e.usage||0, kota:e.quota||0}`);
  R.olc('sayfa görüntüleri toplam bayt', resimBayt); R.olc('IndexedDB/depolama kullanımı (storage.estimate, tahmin) MB', Math.round(est.kullanim / 1e5) / 10);
  R.olc('metin kayıtları (JSON bayt, soru+paragraf+sınav)', JSON.stringify([buyuk.sorular, buyuk.paragraflar, buyuk.sinavlar]).length);
  await ilkCizimKurGenel(ctx.s, '#sb-ozet', '__ilkSb', '2\\.?400 soru'); await ilkCizimKurGenel(ctx.s, '#sm-soru', '__ilkSm');
  for (const [ad, hash, degisken] of [['Soru bankası ekranı ilk çizimi', '#soru', '__ilkSb'], ['Soru modu açılışı', '#soru-modu', '__ilkSm']]) {
    const sureler = [];
    for (let i = 0; i < 3; i++) {
      await ctx.s.git('about:blank'); await ctx.s.git(sunucu.url + 'index.html' + hash);
      try { await ctx.s.bekle(`window.${degisken}!==null && window.${degisken}!==undefined`, { ms: 12000, ad }); } catch (e) { dur(R, ad + ' çizilir', e.message); }
      sureler.push(Math.round(await ctx.s.calistir(`return window.${degisken}`)));
    }
    R.olc(ad + ' ms (3 ölçüm)', sureler); R.olc(ad + ' ortanca ms', medyan(sureler));
    R.ok(`${ad}: ortanca ≤ ${HEDEF.ILK_CIZIM_MS} ms`, medyan(sureler) <= HEDEF.ILK_CIZIM_MS, sureler);
  }
  R.not('Emre telefonunda test YOK: ölçüm masaüstü headless Chrome\'dadır; telefondaki süre farklı olacaktır.');
});

sunucu.kapat();
console.log(tumuGecti ? 'TÜM VİTRİNLER PASS' : 'VİTRİNLERDE FAIL VAR');
process.exit(tumuGecti ? 0 : 1);
