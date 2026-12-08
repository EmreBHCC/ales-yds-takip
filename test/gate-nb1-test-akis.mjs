// KAPI NB1: testten sonuç akışı, gerçek headless Chrome. goal-prompt-e bölüm 9 NB1, E3.
// Denetlenen (390×844, saat 2026-12-08 taklit, dolu banka 3×80 onaylı soru, GERÇEK dokunuşlar):
//   YDS testi 20 soru, 14 doğru / 4 yanlış / 2 boş: #st-deneme-ekle tek `sb-<testId>` kaydı (yds, soru 20, dogru 14, yanlis 0) ekler ve KAYIT Logic.testtenDeneme ÇIKTISIDIR (söz kapısı yaması);
//   ikinci dokunuş kayıt eklemez ve "Zaten kayıtlı" gösterir; #st-hata-ekle yanlışları sbh-<soruId> olarak ekler; #st-deneme-gor → #deneme, #deneme-sonuc görünür, grafikte yeni nokta;
//   ALES testi (12 doğru / 5 yanlış / 3 boş) hızlı çift dokunuşta TEK kayıt (ales-sayisal, dogru 12, yanlis 5); #st-hata-gor → #hata ve yanlışlar görünür.
// Çalıştır: node test/gate-nb1-test-akis.mjs
// VARSAYIM: test türü sınavın türünden gelir (S1 = ales-sayisal, S2 = yds); testten sonra sonuç ekranı #st-sonuc'tur.
import { kur, NF, fx, sleep, tikla, alanDoldur, detayAc, ac, gorunurMu, gorunurMetin, yamala, yamaSonu, durumOku, depo } from './netlik-yardimci.mjs';
import { kontrolYarat } from './chrome-yardimci.mjs';

const K = kontrolYarat('NB1 testten deneme ve hata akışı: tek kayıt, tekrar yok, bağlar');
let o = null;
await K.calistir(async () => {
  o = await kur();
  const s = o.s, L = NF.mantik();
  const banka = NF.bankaDolu({ turlar: ['ales-sayisal', 'yds', 'yds'] });
  await ac(o, { banka, hash: '#soru' });

  // ---- 1) YDS testi ----
  await s.bekle(`q('#sc-test') && q('#st-deneme-ekle')===null`, { ms: 3000 }).catch(() => K.dur('"Test çöz" kartı #sc-test yok: özellik henüz yazılmadı (Soru çöz karar ekranı)'));
  const t1 = await NF.testCoz(s, { tikla, alanDoldur, detayAc }, o.url, { sayi: 20, dogru: 14, yanlis: 4, sinavId: 'S2' });
  K.ok('YDS testi çözüldü: 14 doğru, 4 yanlış, 2 boş', t1.dogruIds.length === 14 && t1.yanlisIds.length === 4 && t1.bosIds.length === 2, { d: t1.dogruIds.length, y: t1.yanlisIds.length, b: t1.bosIds.length });
  const sonuc1 = await s.calistir(NF.ARAC + `return {d:norm(q('#st-dogru')&&q('#st-dogru').textContent), y:norm(q('#st-yanlis')&&q('#st-yanlis').textContent), b:norm(q('#st-bos')&&q('#st-bos').textContent)};`);
  K.ok('sonuç ekranı 14/4/2 gösterir', /14/.test(sonuc1.d) && /4/.test(sonuc1.y) && /2/.test(sonuc1.b), sonuc1);

  if (!(await gorunurMu(s, '#st-deneme-ekle'))) K.dur('#st-deneme-ekle ("Deneme olarak kaydet") sonuç ekranında görünür değil: özellik henüz yazılmadı');
  // söz kapısı: kayıt Logic.testtenDeneme çıktısından gelmeli
  const yamaOk = await yamala(s, ['testtenDeneme']);
  K.ok('Logic.testtenDeneme var (yama uygulanabildi)', yamaOk.testtenDeneme === true, yamaOk);
  const d0 = (await durumOku(s)).deneme.length;
  await tikla(s, '#st-deneme-ekle'); await sleep(400);
  const d1 = (await durumOku(s)).deneme;
  const kayit = d1.find((x) => x.id === 'sb-' + t1.testId);
  K.ok('bir dokunuş TEK deneme kaydı ekler', d1.length === d0 + 1 && !!kayit, { once: d0, sonra: d1.length, beklenenId: 'sb-' + t1.testId });
  if (kayit) {
    K.ok('kayıt: yds, soru 20, dogru 14, yanlis 0, tarih 2026-12-08', kayit.sinav === 'yds' && kayit.soru === 20 && kayit.dogru === 14 && kayit.yanlis === 0 && kayit.tarih === fx.BUGUN, kayit);
    K.ok('kayıt Logic.testtenDeneme ÇIKTISIDIR (söz kapısı: yama izi not alanında)', kayit.not === 'KAPI-IZI-NB1', { not: kayit.not, yama: await yamaSonu(s, 'testtenDeneme') });
    K.ok('kayıt Logic.dogrula geçer', L.dogrula(kayit).length === 0, L.dogrula(kayit));
  }
  const metin1 = await gorunurMetin(s, '#ana');
  // ikinci dokunuş
  let ikinciHata = null;
  try { await tikla(s, '#st-deneme-ekle'); } catch (e) { ikinciHata = e.message; }
  await sleep(300);
  const d2 = (await durumOku(s)).deneme;
  K.ok('ikinci dokunuş yeni kayıt EKLEMEZ', d2.length === d0 + 1, { sayi: d2.length });
  K.ok('ikinci dokunuşta "Zaten kayıtlı" gösterilir (düğme yerinde kalır, gizlenmez)', ikinciHata === null && /Zaten kayıtlı/.test(await gorunurMetin(s, '#ana')), { ikinciHata });

  // hata ekle
  if (!(await gorunurMu(s, '#st-hata-ekle'))) K.dur('#st-hata-ekle sonuç ekranında görünür değil');
  const h0 = (await durumOku(s)).hata.length;
  await tikla(s, '#st-hata-ekle'); await sleep(400);
  const h1 = (await durumOku(s)).hata, yeniHata = h1.filter((x) => /^sbh-/.test(x.id));
  K.ok('#st-hata-ekle 4 yanlış için 4 sbh- kaydı ekler', h1.length === h0 + 4 && yeniHata.length === 4 && t1.yanlisIds.every((id) => yeniHata.some((x) => x.id === 'sbh-' + id)), { eklenen: yeniHata.map((x) => x.id), beklenen: t1.yanlisIds.map((x) => 'sbh-' + x) });

  // Denemelerde gör
  if (!(await gorunurMu(s, '#st-deneme-gor'))) K.dur('#st-deneme-gor ("Denemelerde gör") görünür değil: özellik henüz yazılmadı');
  await tikla(s, '#st-deneme-gor'); await sleep(500);
  K.ok('#st-deneme-gor Deneme sekmesine götürür (#deneme)', (await s.calistir(`return location.hash`)).split('?')[0] === '#deneme', await s.calistir(`return location.hash`));
  if (!(await gorunurMu(s, '#deneme-sonuc'))) K.dur('#deneme-sonuc testten gelince görünür değil: özellik henüz yazılmadı');
  const beklenen = L.denemeDeger(kayit || { sinav: 'yds', soru: 20, dogru: 14, yanlis: 0 });
  const sonucMetni = await gorunurMetin(s, '#deneme-sonuc');
  K.ok('#deneme-sonuc yeni denemenin değerini gösterir (' + beklenen + ')', NF.sayiVar(sonucMetni, beklenen), sonucMetni);
  const nokta = await s.calistir(`return qa('#ana svg circle, #ana svg .nokta, #ana svg [data-nokta]').length;`);
  K.ok('grafikte yeni nokta var (svg işaretleyici >= 1)', nokta >= 1, nokta);

  // ---- 2) ALES testi, hızlı çift dokunuş ----
  await s.calistir(`location.hash='#soru'; return true;`); await sleep(500);
  const t2 = await NF.testCoz(s, { tikla, alanDoldur, detayAc }, o.url, { sayi: 20, dogru: 12, yanlis: 5, sinavId: 'S1' });
  K.ok('ALES testi çözüldü: 12 doğru, 5 yanlış, 3 boş', t2.dogruIds.length === 12 && t2.yanlisIds.length === 5 && t2.bosIds.length === 3);
  const e0 = (await durumOku(s)).deneme.length;
  await s.dokunCift('#st-deneme-ekle'); await sleep(500);
  const e1 = (await durumOku(s)).deneme, k2 = e1.filter((x) => x.id === 'sb-' + t2.testId);
  K.ok('hızlı çift dokunuş TEK kayıt üretir', e1.length === e0 + 1 && k2.length === 1, { once: e0, sonra: e1.length, ayniId: k2.length });
  if (k2[0]) K.ok('ALES kaydı: ales-sayisal, dogru 12, yanlis 5, soru 20', k2[0].sinav === 'ales-sayisal' && k2[0].dogru === 12 && k2[0].yanlis === 5 && k2[0].soru === 20, k2[0]);
  await tikla(s, '#st-hata-ekle'); await sleep(400);
  if (!(await gorunurMu(s, '#st-hata-gor'))) K.dur('#st-hata-gor ("Hata defterinde gör") görünür değil: özellik henüz yazılmadı');
  await tikla(s, '#st-hata-gor'); await sleep(500);
  K.ok('#st-hata-gor Hata sekmesine götürür (#hata)', (await s.calistir(`return location.hash`)).split('?')[0] === '#hata', await s.calistir(`return location.hash`));
  const satirlar = await s.calistir(NF.ARAC + NF.ALAN_BUL_JS.replace('const alanBul', 'const _a') + `return kayitSatirlari().length;`);
  K.ok('Hata defterinde yeni yanlışlar görünür (>= 5 kayıt satırı)', satirlar >= 5, satirlar);
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
