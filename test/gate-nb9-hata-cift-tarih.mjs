// KAPI NB9 (Paket E, 2. tur, denetim bulguları B1 ve B7), gerçek headless Chrome, GERÇEK dokunuşlar, saat taklidi ürün koduna bayraksız.
// B1 (KRİTİK): "Yanlışları hata defterine ekle" hızlı çift (ve üç) dokunuş + sayfa yenileme sonrası tekrar: 6 yanlışlı 20 soruluk YDS testi için durum.hata'da TAM 6 kayıt, 6 TEKİL `sbh-` kimliği,
//   Hata defteri "6 açık hata" der; bir kaydı silince tam bir kayıt gider (aynı kimlikli çift kayıt silmeyi yarım bırakır). Bugün: çift dokunuşta 12 kayıt / 6 kimlik.
// B7: test gün D'de çözülür, D+2'de sonuç ekranından "Deneme olarak kaydet": kayıt tarihi D (testin günü), D+2 değil.
// Çalıştır: node test/gate-nb9-hata-cift-tarih.mjs
// VARSAYIM: sayfa yenilenince sonuç ekranı (#st-sonuc, #st-hata-ekle) geri gelir (#soru-test rotası); gelmezse B1'in "yenileme sonrası" ve B7 adımları FAIL (kaçış yolu: kapıyı değil ürünü düzelt).
// VARSAYIM: silme düğmesi "Sil" metinli, aria-label "Kaydı sil" (mevcut Hata defteri arayüzü); silme onayı window.confirm.
import { kur, NF, fx, sleep, tikla, alanDoldur, detayAc, ac, git, gorunurMu, gorunurMetin, durumOku, onayAc } from './netlik2-yardimci.mjs';
import { kontrolYarat } from './chrome-yardimci.mjs';

const K = kontrolYarat('NB9 Hata ekle çift dokunuş (B1) ve deneme tarihi testin günü (B7)');
let o = null;
const tekil = (l) => new Set(l.map((x) => x.id)).size;
await K.calistir(async () => {
  o = await kur();
  const s = o.s, D = fx.BUGUN; // 2026-12-08
  await ac(o, { banka: NF.bankaDolu({ turlar: ['ales-sayisal', 'yds', 'yds'] }), hash: '#soru' });

  // ---- B1 ----
  const t = await NF.testCoz(s, { tikla, alanDoldur, detayAc }, o.url, { sayi: 20, dogru: 10, yanlis: 6, sinavId: 'S2' });
  K.ok('YDS testi çözüldü: 10 doğru, 6 yanlış, 4 boş', t.dogruIds.length === 10 && t.yanlisIds.length === 6 && t.bosIds.length === 4);
  if (!(await gorunurMu(s, '#st-hata-ekle'))) K.dur('#st-hata-ekle sonuç ekranında görünür değil');
  await s.dokunCift('#st-hata-ekle'); await sleep(900);
  let h = (await durumOku(s)).hata;
  K.ok('hızlı ÇİFT dokunuştan sonra durum.hata\'da TAM 6 kayıt (şimdi ' + h.length + ')', h.length === 6, h.map((x) => x.id));
  K.ok('6 kayıt da TEKİL `sbh-<soruId>` kimlikli (yinelenen kimlik yok; tekil ' + tekil(h) + ')', tekil(h) === 6 && h.every((x) => /^sbh-/.test(x.id)) && t.yanlisIds.every((id) => h.some((x) => x.id === 'sbh-' + id)), h.map((x) => x.id));
  await s.dokunCift('#st-hata-ekle'); await sleep(200); await s.dokun('#st-hata-ekle'); await sleep(900);
  h = (await durumOku(s)).hata;
  K.ok('ardından çift + tek dokunuş (toplam üç ek dokunuş) kayıt sayısını DEĞİŞTİRMEZ (6)', h.length === 6 && tekil(h) === 6, { sayi: h.length, tekil: tekil(h) });

  await s.yenile(); await sleep(1200);
  if (!(await gorunurMu(s, '#st-hata-ekle'))) K.dur('yenilemeden sonra #st-hata-ekle yok: sonuç ekranı geri gelmedi (#soru-test)', await s.calistir(`return location.hash`));
  await s.dokunCift('#st-hata-ekle'); await sleep(900);
  h = (await durumOku(s)).hata;
  K.ok('sayfa yenilendikten sonra çift dokunuş da 6 kayıtta kalır (tekil ' + tekil(h) + ', toplam ' + h.length + ')', h.length === 6 && tekil(h) === 6, h.map((x) => x.id));

  await git(o, '#hata');
  const adim = await gorunurMetin(s, '#hata-adim');
  K.ok('Hata defteri "6 açık hata" der', /(^|\D)6\s*açık hata/.test(adim || ''), adim);
  await onayAc(s);
  const sat0 = await s.calistir(NF.ARAC + `return kayitSatirlari().length;`);
  K.ok('Hata defterinde 6 kayıt satırı görünür (şimdi ' + sat0 + ')', sat0 === 6, sat0);
  await s.calistir(NF.ARAC + `const b=tiklar(q('#ana')).find(x=>norm(x.textContent)==='Sil'); if(b) b.setAttribute('data-kapi-sil','1'); return !!b;`);
  await tikla(s, '[data-kapi-sil]'); await sleep(500);
  h = (await durumOku(s)).hata;
  K.ok('bir kaydı silince TAM bir kayıt gider (6 → 5; şimdi ' + h.length + ')', h.length === 5, h.map((x) => x.id));

  // ---- B7: deneme tarihi = testin günü ----
  await ac(o, { banka: NF.bankaDolu({ turlar: ['ales-sayisal', 'yds', 'yds'] }), hash: '#soru' }); // saat hâlâ D
  const t2 = await NF.testCoz(s, { tikla, alanDoldur, detayAc }, o.url, { sayi: 20, dogru: 14, yanlis: 4, sinavId: 'S2' });
  const gun = fx.gunEkle(D, 2);
  await fx.sabitGunKur(s, gun);
  await s.git('about:blank'); await s.git(o.url + 'index.html#soru-test'); await sleep(1500);
  K.ok('saat taklidi D+2 (' + gun + ')', (await s.calistir(`return Logic.bugun()`)) === gun, await s.calistir(`return Logic.bugun()`));
  if (!(await gorunurMu(s, '#st-deneme-ekle'))) K.dur('D+2\'de sonuç ekranı ve #st-deneme-ekle görünür değil (#soru-test)', await s.calistir(`return location.hash`));
  await tikla(s, '#st-deneme-ekle'); await sleep(600);
  const dn = (await durumOku(s)).deneme.find((x) => x.id === 'sb-' + t2.testId);
  K.ok('deneme kaydı oluştu', !!dn, (await durumOku(s)).deneme.map((x) => x.id));
  if (dn) K.ok(`kayıt tarihi testin günü ${D} (D+2 = ${gun} değil; şimdi ${dn.tarih})`, dn.tarih === D, dn);
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
