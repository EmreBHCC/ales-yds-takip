// KAPI QB7: iki profil, paket taşıma. Chrome A profilinde banka kurulur (PDF içe aktarma, cevap anahtarı, kısmi onay, Soru modunda cevaplar, bir test + cevap yükleme)
// ve "Soru paketi" dışa aktarılır; AYRI bir Chrome B profilinde (başka user-data-dir) içe aktarılır: sorular, onay durumları, cevaplar, denemeler, testler aynı; B'de Soru modu açılır;
// aynı paketi ikinci kez içe aktarmak çift kayıt yapmaz. Gerçek headless Chrome (CDP), 390×844. Çalıştır: node test/gate-qb7-paket-tasima.mjs
//
// Çıktı biçimi gate-hb* gibi ("ok  "/"FAIL", sonda "SONUÇ: PASS|FAIL"). Gerçek içerik yok: sentetik PDF (test/soru-pdf-uret.mjs).
// İHLALDE: paket sorular/onay durumları/denemeleri taşımaz; B'de onaylı soru taslağa döner; aynı paket iki kez yüklenince çift kayıt; B'de Soru modu açılmaz.
//
// VARSAYIM (BELİRSİZLİK): Dışa aktarma: sözleşme #sb-paket-disa'yı "dosya indirir" diye tanımlar. Kapı önce Page.setDownloadBehavior ile indirmeyi yakalamayı dener; headless Chrome indirmeyi
//           vermezse (10 sn) paketi window.__soru.akis.paketDisa(ctx) ile okuyup dosyaya yazar ve bunu raporda "not" olarak belirtir. İkisi de paketi aynı akıştan üretir.
// VARSAYIM: A'da 40 soru onaylı (3'ü .sd-onayla ile arayüzden, kalanı akis.onayla ile), 40 taslak; paket resimsiz (#sb-paket-resim kapalı); sayfa görüntüleri B'de aranmaz.
// VARSAYIM: Karşılaştırma kimliğe göre: sorular (no, metin, sık, cevap, durum, paragraf), paragraflar, sinavlar (ad, tür), denemeler (cevaplar), testler (sorular sırası, cevap, sonuç); `guncel` karşılaştırılmaz.
// VARSAYIM: Test akis.testHazirla/testCevapYukle ile kurulur (arayüz akışı QB3'te sınanır); Soru modu cevapları arayüzden verilir.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import fx from './havuz-fixture.js';
import { sunucuBaslat, tarayiciBaslat, kontrolYarat, tohumDurum, durumYukle, normMetin, soruHazirBekle, soruIceAktar, depoOku, tikla, alanDoldur, sleep } from './chrome-yardimci.mjs';
import { SAYFA_G, SAYFA_Y, sentetikDeneme, metinPdfUret, cevapHarfi } from './soru-pdf-uret.mjs';

const K = kontrolYarat('QB7 iki profil: A\'da banka kur ve paketi dışa aktar, B\'de içe aktar');
const sunucu = await sunucuBaslat();
let A = null, B = null, pdf = null, indirDizin = null;
const EKRAN = { genislik: 390, yukseklik: 844, mobil: true };
const kimlikle = (liste, alanlar) => JSON.stringify(liste.map(o => Object.fromEntries(alanlar.map(a => [a, o[a]]))).sort((x, y) => String(x.id).localeCompare(String(y.id))));

async function ac(tarayici, sayfaHash) {
  const s = await tarayici.sayfaAc(EKRAN);
  await durumYukle(s, sunucu.url, tohumDurum({}));
  await s.git(sunucu.url + 'index.html' + sayfaHash);
  try { await s.bekle(`q('#sb-dosya') && q('#sb-paket-disa')`, { ms: 8000, ad: 'Soru bankası ve Paket bölümü' }); }
  catch (e) { K.dur('Soru çöz sekmesinde Soru bankası + Paket bölümü var', 'Soru bankası arayüzü henüz yok: ' + e.message); }
  await soruHazirBekle(s);
  return s;
}
async function durumOzeti(s) {
  return {
    sorular: kimlikle(await depoOku(s, 'sorular'), ['id', 'no', 'metin', 'sik', 'cevap', 'durum', 'paragraf', 'sinav']),
    paragraflar: kimlikle(await depoOku(s, 'paragraflar'), ['id', 'aralik', 'metin']),
    sinavlar: kimlikle(await depoOku(s, 'sinavlar'), ['id', 'ad', 'tur']),
    denemeler: kimlikle((await depoOku(s, 'denemeler')), ['id', 'kip', 'test']) + JSON.stringify((await depoOku(s, 'denemeler')).map(d => [d.id, (d.cevaplar || []).map(c => [c.soru, c.secim, c.dogru]).sort()]).sort()),
    testler: kimlikle(await depoOku(s, 'testler'), ['id', 'sorular', 'cevap', 'sonuc', 'kip', 'bitti']),
    say: { soru: (await depoOku(s, 'sorular')).length, deneme: (await depoOku(s, 'denemeler')).length, test: (await depoOku(s, 'testler')).length }
  };
}

await K.calistir(async () => {
  A = await tarayiciBaslat(); B = await tarayiciBaslat();
  K.ok('iki ayrı Chrome profili (farklı user-data-dir)', A.profil !== B.profil, [A.profil, B.profil]);
  const u = await A.sayfaAc({ genislik: SAYFA_G, yukseklik: SAYFA_Y, mobil: false });
  const deneme = sentetikDeneme();
  pdf = await metinPdfUret(u, deneme);

  // ================= A: banka kur =================
  const sa = await ac(A, '#soru?ac=ekle'); // Paket F: banka + paket Soru bankam bölümünde
  let rapor;
  try { rapor = await soruIceAktar(sa, [pdf.dosya], { ad: 'Taşıma denemesi', tur: 'yds', beklenen: 80, ms: 120000 }, fx.dosyaSec); }
  catch (e) { K.dur('A: PDF içe aktarılır', e.message); }
  K.ok('A: 80/80 soru bulundu', /^80\/80 soru bulundu/.test(rapor), rapor);
  await alanDoldur(sa, '#sb-anahtar', Array.from({ length: 80 }, (_, i) => (i + 1) + '-' + cevapHarfi(i + 1)).join(' '));
  await tikla(sa, '#sb-anahtar-uygula');
  await sa.bekle(`q('#sb-anahtar-sonuc') && q('#sb-anahtar-sonuc').textContent.trim().length>0`, { ms: 8000, ad: '#sb-anahtar-sonuc' });
  // 3 soru arayüzden onaylanır (şüpheli süzgeci kapatılır), kalan 37'si akis.onayla ile; 40 taslak kalır
  if (await sa.calistir(`const c=q('#sb-supheli'); return !!c&&c.checked`)) await tikla(sa, '#sb-supheli');
  await sa.bekle(`qa('.sd-soru').length===80`, { ms: 8000, ad: '80 .sd-soru' });
  for (let i = 0; i < 3; i++) { await sa.calistir(`const e=qa('.sd-soru')[${i}]; e.querySelector('.sd-onayla').click(); return true;`); await sleep(120); }
  await sa.calistir(`const L=await window.__soru.depo.hepsi('sorular'); const sn=L.filter(x=>x.no<=40&&x.durum!=='onayli').sort((a,b)=>a.no-b.no); for(const x of sn) await window.__soru.akis.onayla(window.__soru.ctx, x.id); return true;`);
  await tikla(sa, '#sb-dogrulama-kapat');
  const ozetA = normMetin(await sa.calistir(`return q('#sb-ozet').textContent`));
  K.ok('A: #sb-ozet "80 soru · 40 onaylı · 40 taslak"', /80 soru\s*·\s*40 onaylı\s*·\s*40 taslak/.test(ozetA), ozetA);
  // Soru modu: 3 cevap
  await sa.calistir(`location.hash='#soru-modu'; return true`);
  await sa.bekle(`q('#sm-soru') && q('#sm-soru').textContent.trim().length>0`, { ms: 8000, ad: 'A: Soru modu' });
  for (let i = 0; i < 3; i++) {
    await tikla(sa, '#sm-sikler .sm-sik');
    await sa.bekle(`/bugün\\s*${i + 1} soru/i.test(q('#sm-sayac').textContent)`, { ms: 5000, ad: '#sm-sayac ' + (i + 1) });
    await tikla(sa, '#sm-sonraki'); await sleep(200);
  }
  // test + cevap yükleme
  const testId = await sa.calistir(`const t=await window.__soru.akis.testHazirla(window.__soru.ctx,{sayi:10,filtre:{},tohum:5,kip:'ekran-sinav'}); if(!t||t.hata) throw new Error('testHazirla: '+(t&&t.hata)); const y=await window.__soru.akis.testCevapYukle(window.__soru.ctx,t.id,'ACEBDACEBD'); if(y&&y.hata) throw new Error('testCevapYukle: '+y.hata); return t.id;`);
  await sa.calistir(`location.hash='#soru?ac=ekle'; return true`);
  await sa.bekle(`q('#sb-paket-disa')`, { ms: 6000, ad: '#sb-paket-disa' });
  const A_ozet = await durumOzeti(sa);
  K.ok('A: depoda 80 soru, ≥ 2 deneme (tekli + test), 1 test', A_ozet.say.soru === 80 && A_ozet.say.deneme >= 2 && A_ozet.say.test === 1, A_ozet.say);
  K.ok('A: #sb-paket-resim kapalı (varsayılan, sayfa görüntüsü yok)', await sa.calistir(`const c=q('#sb-paket-resim'); return !!c && !c.checked`));

  // ================= dışa aktarma =================
  indirDizin = fs.mkdtempSync(path.join(os.tmpdir(), 'soru-paket-'));
  await sa.gonder('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: indirDizin });
  await tikla(sa, '#sb-paket-disa');
  let dosya = null;
  for (let i = 0; i < 40 && !dosya; i++) {
    const l = fs.readdirSync(indirDizin).filter(f => !/\.crdownload$|\.tmp$/.test(f));
    if (l.length) dosya = path.join(indirDizin, l[0]); else await sleep(250);
  }
  let paketMetni;
  if (dosya) { paketMetni = fs.readFileSync(dosya, 'utf8'); K.ok('#sb-paket-disa bir dosya indirdi', true); }
  else {
    K.not('indirme yakalanamadı (headless): paket window.__soru.akis.paketDisa ile okundu [BELİRSİZLİK: sözleşme "dosya indirir" der]');
    paketMetni = JSON.stringify(await sa.calistir(`return await window.__soru.akis.paketDisa(window.__soru.ctx,{resim:false})`));
    dosya = path.join(indirDizin, 'soru-paketi.json'); fs.writeFileSync(dosya, paketMetni, 'utf8');
  }
  let paket = null; try { paket = JSON.parse(paketMetni); } catch { }
  K.ok('paket geçerli JSON: tur "ales-yds-soru-paketi", surum 1', !!paket && paket.tur === 'ales-yds-soru-paketi' && paket.surum === 1, paket && [paket.tur, paket.surum]);
  K.ok('paket 80 soru, 3 paragraf, 1 sınav, 1 test içerir; sayfa görüntüsü yok', !!paket && paket.sorular.length === 80 && paket.paragraflar.length === 3 && paket.sinavlar.length === 1 && paket.testler.length === 1 && !(paket.sayfalar && paket.sayfalar.length), paket && { s: paket.sorular.length, p: paket.paragraflar.length, sn: paket.sinavlar.length, t: paket.testler.length, sf: paket.sayfalar && paket.sayfalar.length });
  K.ok('paket boyutu makul (< 2 MB: görüntüsüz)', paketMetni.length < 2e6, paketMetni.length);

  // ================= B: içe aktar =================
  const sb = await ac(B, '#soru?ac=ekle');
  K.ok('B: boş banka (#sb-ozet "0 soru")', /^0 soru/.test(normMetin(await sb.calistir(`return q('#sb-ozet').textContent`))));
  await fx.dosyaSec(sb, '#sb-paket-dosya', [dosya]);
  await tikla(sb, '#sb-paket-ice');
  try { await sb.bekle(`q('#sb-paket-sonuc') && q('#sb-paket-sonuc').textContent.trim().length>0`, { ms: 20000, ad: '#sb-paket-sonuc' }); }
  catch (e) { K.dur('B: #sb-paket-ice sonucu #sb-paket-sonuc\'a yazar', e.message); }
  K.ok('B: #sb-paket-sonuc role=status', await sb.calistir(`return q('#sb-paket-sonuc').getAttribute('role')==='status'`));
  const B_ozet = await durumOzeti(sb);
  K.ok('B: 80 soru, aynı deneme ve test sayısı', JSON.stringify(B_ozet.say) === JSON.stringify(A_ozet.say), { A: A_ozet.say, B: B_ozet.say });
  K.ok('B: sorular aynı (metin, şıklar, cevap, paragraf bağı, ONAY DURUMU)', B_ozet.sorular === A_ozet.sorular);
  K.ok('B: onay durumları korundu (40 onaylı, 40 taslak)', /80 soru\s*·\s*40 onaylı\s*·\s*40 taslak/.test(normMetin(await sb.calistir(`return q('#sb-ozet').textContent`))), await sb.calistir(`return q('#sb-ozet').textContent`));
  K.ok('B: paragraflar ve sınav kaydı aynı', B_ozet.paragraflar === A_ozet.paragraflar && B_ozet.sinavlar === A_ozet.sinavlar);
  K.ok('B: denemeler aynı (kimlik, kip, her cevap: soru/seçim/doğru)', B_ozet.denemeler === A_ozet.denemeler);
  K.ok('B: test aynı (kimlik, soru sırası, cevap, sonuç)', B_ozet.testler === A_ozet.testler);
  await sb.calistir(`location.hash='#soru?ac=test'; return true`); // Paket F: cevap yükleme Süreli test bölümünde
  await sb.bekle(`q('#sbc-test')`, { ms: 6000, ad: 'B: #sbc-test (Süreli test)' });
  K.ok(`B: #sbc-test listesinde ${testId} var (cevap yükleme B'de de mümkün)`, await sb.calistir(`return [...q('#sbc-test').options].some(o=>o.value===${JSON.stringify(testId)}||o.textContent.includes(${JSON.stringify(testId)}))`));

  // aynı paketi ikinci kez (içe aktarma Soru bankam bölümünde: ekrana dön, dosya yeniden seçilir)
  await sb.calistir(`location.hash='#soru?ac=ekle'; return true`);
  await sb.bekle(`q('#sb-paket-ice')`, { ms: 6000, ad: 'B: #sb-paket-ice (Soru bankam)' });
  await fx.dosyaSec(sb, '#sb-paket-dosya', [dosya]);
  await tikla(sb, '#sb-paket-ice'); await sleep(2500);
  const B2 = await durumOzeti(sb);
  K.ok('B: aynı paket ikinci kez içe aktarılınca çift kayıt yok (sayılar ve içerik aynı)', JSON.stringify(B2.say) === JSON.stringify(A_ozet.say) && B2.sorular === A_ozet.sorular && B2.denemeler === A_ozet.denemeler);

  // B'de Soru modu
  await sb.calistir(`location.hash='#soru-modu'; return true`);
  try { await sb.bekle(`q('#sm-soru') && q('#sm-soru').textContent.trim().length>0 && q('#sm-sikler .sm-sik')`, { ms: 10000, ad: 'B: Soru modu' }); K.ok('B: Soru modu açılır ve taşınan bir soruyu gösterir', true); }
  catch (e) { K.ok('B: Soru modu açılır ve taşınan bir soruyu gösterir', false, e.message); }
  const gorunen = normMetin(await sb.calistir(`return q('#sm-soru').textContent`));
  K.ok('B: gösterilen soru "Sentetik soru N" (taşınan içerik)', /Sentetik soru \d+/.test(gorunen), gorunen.slice(0, 60));
  K.ok('konsol hatası/istisna yok (A ve B)', sa.hatalar.length === 0 && sb.hatalar.length === 0, sa.hatalar.concat(sb.hatalar));
}, async () => { if (pdf) pdf.sil(); if (indirDizin) try { fs.rmSync(indirDizin, { recursive: true, force: true }); } catch { } if (A) await A.kapat(); if (B) await B.kapat(); sunucu.kapat(); });
