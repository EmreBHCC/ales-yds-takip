// KAPI NB13 (Paket E, U9): cevap anahtarı olmayan sorular sonuç kartında ve Deneme kaydında paydadan düşer, gerçek headless Chrome (390×844, saat 2026-12-08 taklit), GERÇEK dokunuşlar.
// Kural: anahtarsız soru kullanıcının hatası değil anahtarın eksikliğidir; kart puanı ile Deneme sekmesi AYNI testi AYNI soru sayısıyla söyler (sözleşme U9-sozlesme.md madde 4 ve 5).
// (a) 20 soruluk YDS testi, 15 anahtarsız (cevaplanmış) + 5 doğru: #st-soru-sayisi 20; #st-anahtarsiz metninde 15 ve 5 geçer; #st-puan 100; "Deneme olarak kaydet" -> kayıt soru 5, dogru 5, yanlis 0;
//     Deneme ekranındaki değer kart puanıyla AYNI (100).
// (b) SÖZ KAPISI: Logic.testDenemeSorusu yamalanınca (çıktıya +7) ekrandaki K de değişir (5 -> 12): ekran K'yı çalışma anında fonksiyondan alır, kendi çıkarmasını yapmaz.
// (c) tüm sorular anahtarsız: #st-deneme-ekle HİÇ çizilmez, #st-deneme-yok vardır, #st-puan sahte "0 puan" göstermez, depoda yeni `sb-` kaydı yoktur.
// (d) anahtarsızsız test (20 soru, 14 doğru, 4 yanlış, 2 boş): #st-anahtarsiz yok, #st-deneme-yok yok, kayıt bugünküyle aynı (soru 20, dogru 14, yanlis 0), #st-puan 70.
// Kırmızı nedeni (özellik yokken): #st-soru-sayisi ve #st-deneme-yok yok, kayıt soru 20 (beklenen 5), puan 25 (beklenen 100), Logic.testDenemeSorusu yok.
// Çalıştır: node test/gate-nb13-anahtarsiz-ekran.mjs   (ya da node test/gates.mjs --sadece NB13)
// VARSAYIM: test türü sınavın türünden gelir (S2 = yds); anahtarsız soru = cevap anahtarı null olan, ama kullanıcının bir şık seçtiği soru (Soru.puanla: cevap var, anahtar yok).
// VARSAYIM: etiket metni ve biçim sınanmaz; yalnız sayılar (soru sayısı, K, puan) ve öğelerin varlığı sınanır.
import { kur, NF, fx, sleep, tikla, alanDoldur, detayAc, ac, gorunurMu, gorunurMetin, yamala, yamaSonu, durumOku } from './netlik-yardimci.mjs';
import { kontrolYarat } from './chrome-yardimci.mjs';

const K = kontrolYarat('NB13 anahtarsız sorular paydadan düşer (U9): kart ve Deneme kaydı aynı sayıyı söyler');
let o = null;

/* S2 (yds) yalnız `toplam` soru olur (her test hepsini çeker); ilk `anahtarli` sorunun cevap anahtarı kalır, gerisi null (anahtarsız). Diğer sınavlar olduğu gibi. */
function bankaU9(toplam, anahtarli) {
  const b = NF.bankaDolu({ turlar: ['ales-sayisal', 'yds', 'yds'] });
  b.sorular = b.sorular.filter((x) => x.sinav !== 'S2' || x.no <= toplam);
  b.sorular.forEach((x) => { if (x.sinav === 'S2' && x.no > anahtarli) x.cevap = null; });
  b.sinavlar.forEach((x) => { if (x.id === 'S2') x.beklenen = toplam; });
  return b;
}

/* #soru'dan S2'den `sayi` soruluk ekran-sinav testi başlatır; `strateji(soru, sira)` seçilecek harfi ya da null (boş) verir; `bitirmedenOnce` #st-bitir'den hemen önce çalışır. */
async function testCozU9(s, sayi, strateji, bitirmedenOnce) {
  await s.git(o.url + 'index.html#soru?ac=test'); // Paket F: test formu Süreli test bölümünde
  await s.bekle(`window.__soru && window.__soru.ctx && q('#sbf-kip') && q('#sb-test-baslat')`, { ms: 10000, ad: 'Soru çöz formu' });
  await s.calistir(`await window.__soru.hazir; return true;`);
  if (await s.calistir(`const k=q('#sc-test'); return !!k && !gorunur(q('#sb-test-baslat'));`)) { await tikla(s, '#sc-test'); await sleep(250); }
  await s.bekle(`q('#sbf-sinav option[value="S2"]')`, { ms: 8000, ad: '#sbf-sinav S2' });
  await alanDoldur(s, '#sbf-sinav', 'S2'); await alanDoldur(s, '#sbf-sayi', sayi); await alanDoldur(s, '#sbf-kip', 'ekran-sinav'); await alanDoldur(s, '#sbf-sure', 0);
  await detayAc(s, '#sb-test-baslat'); await tikla(s, '#sb-test-baslat');
  await s.bekle(`q('#st-liste') && qa('.st-soru').length===${sayi}`, { ms: 10000, ad: 'ekran testi (' + sayi + ' soru)' });
  const plan = await s.calistir(`const d=window.__soru.depo; const m=await d.al('meta','oturum'); const t=await d.al('testler',m.testId); const l=[];
    for(const id of t.sorular){ const x=await d.al('sorular',id); l.push({id, cevap:x.cevap}); } return {testId:m.testId, sorular:l};`);
  for (let i = 0; i < plan.sorular.length; i++) {
    const h = strateji(plan.sorular[i], i);
    if (h) await tikla(s, `.st-sik[data-soru=${JSON.stringify(plan.sorular[i].id)}][data-harf="${h}"]`);
  }
  if (bitirmedenOnce) await bitirmedenOnce();
  await tikla(s, '#st-bitir');
  await s.bekle(`q('#st-sonuc') && gorunur(q('#st-sonuc'))`, { ms: 10000, ad: '#st-sonuc' });
  return plan;
}
const yok = (s, secici) => s.calistir(`return !q(${JSON.stringify(secici)});`);
const SIK = ['A', 'B', 'C', 'D', 'E'];
const yanlisHarf = (c) => SIK[(SIK.indexOf(c) + 1) % 5];
const sb = async (s) => (await durumOku(s)).deneme.filter((x) => /^sb-/.test(x.id));

await K.calistir(async () => {
  o = await kur();
  const s = o.s;

  // ---------------- (a) 15 anahtarsız + 5 doğru ----------------
  await ac(o, { banka: bankaU9(20, 5), hash: '#soru' });
  const pa = await testCozU9(s, 20, (x) => x.cevap || 'A');
  K.ok('(a) test çözüldü: 5 anahtarlı + 15 anahtarsız soru (hepsi cevaplandı)', pa.sorular.filter((x) => x.cevap).length === 5 && pa.sorular.filter((x) => !x.cevap).length === 15, pa.sorular.map((x) => x.cevap));
  const sa = await gorunurMetin(s, '#st-soru-sayisi');
  K.ok('(a) #st-soru-sayisi var ve 20 der (testin boyu)', sa !== null && NF.sayiVar(sa, 20), sa);
  const an = await gorunurMetin(s, '#st-anahtarsiz');
  K.ok('(a) #st-anahtarsiz metninde 15 (anahtarsız) ve 5 (kalan soru) geçer', an !== null && NF.sayiVar(an, 15) && NF.sayiVar(an, 5), an);
  const puanMetni = await gorunurMetin(s, '#st-puan');
  K.ok('(a) #st-puan 100 (5 doğru / 5 anahtarlı soru; bugün 25)', puanMetni !== null && NF.sayiVar(puanMetni, 100), puanMetni);
  const dogruMetni = await gorunurMetin(s, '#st-dogru');
  K.ok('(a) doğru sayısı 5', dogruMetni !== null && NF.sayiVar(dogruMetni, 5), dogruMetni);
  const kartPuan = NF.sayilar(puanMetni || '')[0];

  K.ok('(a) #st-deneme-ekle görünür', await gorunurMu(s, '#st-deneme-ekle'));
  const d0 = (await sb(s)).length;
  await tikla(s, '#st-deneme-ekle'); await sleep(500);
  const kayit = (await sb(s)).find((x) => x.id === 'sb-' + pa.testId);
  K.ok('(a) bir dokunuş TEK sb- kaydı ekler', (await sb(s)).length === d0 + 1 && !!kayit, { once: d0, kayitlar: (await sb(s)).map((x) => x.id) });
  if (kayit) {
    K.ok('(a) kayıt: soru 5 (20 değil), dogru 5, yanlis 0, yds', kayit.soru === 5 && kayit.dogru === 5 && kayit.yanlis === 0 && kayit.sinav === 'yds', kayit);
    K.ok('(a) kayıt Logic.dogrula geçer', NF.mantik().dogrula(kayit).length === 0, NF.mantik().dogrula(kayit));
  }
  if (await gorunurMu(s, '#st-deneme-gor')) {
    await tikla(s, '#st-deneme-gor'); await sleep(500);
    K.ok('(a) Deneme sekmesine geçildi (#deneme)', (await s.calistir(`return location.hash`)).split('?')[0] === '#deneme');
    const dm = await gorunurMetin(s, '#deneme-sonuc');
    K.ok('(a) Deneme ekranındaki değer 100 (kart ' + kartPuan + ' ile aynı): kart ve Deneme sekmesi aynı sayıyı söyler', dm !== null && NF.sayiVar(dm, 100) && NF.sayiVar(dm, kartPuan), { kartPuan, deneme: dm });
  } else K.ok('(a) #st-deneme-gor ("Denemelerde gör") görünür', false);

  // ---------------- (b) söz kapısı: K Logic.testDenemeSorusu'dan gelir ----------------
  await ac(o, { banka: bankaU9(20, 5), hash: '#soru' });
  let yama = null;
  await testCozU9(s, 20, (x) => x.cevap || 'A', async () => { yama = await yamala(s, ['testDenemeSorusu']); });
  const yamaVar = !!yama && yama.testDenemeSorusu === true;
  K.ok('(b) Logic.testDenemeSorusu var (yama uygulanabildi; yoksa özellik henüz yazılmadı)', yamaVar, yama);
  if (yamaVar) {
    const izb = await yamaSonu(s, 'testDenemeSorusu');
    K.ok('(b) sonuç kartı Logic.testDenemeSorusu\'nu ÇALIŞMA ANINDA çağırdı', !!izb && izb.sayi >= 1, izb);
    const anb = await gorunurMetin(s, '#st-anahtarsiz');
    K.ok('(b) yama sonrası K 5 -> 12 (kart sayıyı fonksiyondan alır, kendi çıkarmasını yapmaz); 15 aynı kalır', anb !== null && NF.sayiVar(anb, 12) && NF.sayiVar(anb, 15) && !NF.sayilar(anb).includes(5), { yama: izb && izb.yamali, metin: anb });
  }

  // ---------------- (c) hepsi anahtarsız ----------------
  await ac(o, { banka: bankaU9(20, 0), hash: '#soru' });
  const pc = await testCozU9(s, 20, () => 'A');
  K.ok('(c) test çözüldü: 20 sorunun hepsi anahtarsız', pc.sorular.every((x) => !x.cevap), pc.sorular.map((x) => x.cevap));
  K.ok('(c) #st-deneme-ekle HİÇ çizilmez (DOM\'da yok)', await yok(s, '#st-deneme-ekle'));
  const yokMetni = await gorunurMetin(s, '#st-deneme-yok');
  K.ok('(c) #st-deneme-yok var ve görünür', yokMetni !== null && yokMetni.length > 0, yokMetni);
  const pm = await gorunurMetin(s, '#st-puan');
  K.ok('(c) #st-puan sahte "0 puan" göstermez (yok ya da 0 içermez)', pm === null || !NF.sayilar(pm).includes(0), pm);
  const sc = await gorunurMetin(s, '#st-soru-sayisi');
  K.ok('(c) #st-soru-sayisi yine 20 der', sc !== null && NF.sayiVar(sc, 20), sc);
  K.ok('(c) depoda yeni sb- kaydı yok', (await sb(s)).length === 0, (await sb(s)).map((x) => x.id));

  // ---------------- (d) anahtarsızsız test: bugünkü davranış ----------------
  await ac(o, { banka: bankaU9(20, 20), hash: '#soru' });
  const pd = await testCozU9(s, 20, (x, i) => (i < 14 ? x.cevap : i < 18 ? yanlisHarf(x.cevap) : null));
  K.ok('(d) test çözüldü (anahtarlı 20 soru)', pd.sorular.every((x) => x.cevap));
  K.ok('(d) #st-anahtarsiz yok (anahtarsız soru yok)', await yok(s, '#st-anahtarsiz'));
  K.ok('(d) #st-deneme-yok yok, #st-deneme-ekle görünür', (await yok(s, '#st-deneme-yok')) && (await gorunurMu(s, '#st-deneme-ekle')));
  const pdm = await gorunurMetin(s, '#st-puan');
  K.ok('(d) #st-puan 70', pdm !== null && NF.sayiVar(pdm, 70), pdm);
  await tikla(s, '#st-deneme-ekle'); await sleep(500);
  const kd = (await sb(s)).find((x) => x.id === 'sb-' + pd.testId);
  K.ok('(d) kayıt bugünküyle aynı: soru 20, dogru 14, yanlis 0, yds, tarih ' + fx.BUGUN, !!kd && kd.soru === 20 && kd.dogru === 14 && kd.yanlis === 0 && kd.sinav === 'yds' && kd.tarih === fx.BUGUN, kd);
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
