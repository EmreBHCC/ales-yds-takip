// KAPI NB11 (Paket E, 2. tur, denetim bulguları B4 ve B5), gerçek headless Chrome, GERÇEK dokunuşlar (390×844), saat taklidi ürün koduna bayraksız.
// B4: "Bu konudan çöz" ve "Test çöz" bağlarının indiği ekranda ilk ekrandaki TEK görünür .ana düğmesi konuyu/niyeti taşır.
//   (a) konulu dolu bankada `#soru?konu=Tenses`: tek görünür .ana'ya dokunulunca ya konu süzgecli test başlar (hepsi Tenses) ya #sbf-konu=Tenses ve "Testi başlat" kaydırmadan görünür
//       (ya da konu parametreli Soru modu); KONUSUZ Soru moduna (#soru-modu) düşmez.
//   (b) `#soru?ac=test` (Deneme'deki "Test çöz"): .ana dokunuşundan sonra test başlatma formu görünür (ya da test başlamıştır); #soru-modu açılmaz.
// B5: bankadaki sorular konusuz (konu ''), hata kayıtlarının konusu 'Soru bankası' (sbh-): #hata-adim ana düğmesine dokunuş sonrası #sb-konu-yok görünmez; kullanıcı YANLIŞLARINDAN çözmeye götürülür
//   (#sbf-yanlis işaretli test formu, yanlışlarla Soru modu ya da yalnız o sorulardan başlamış test). Konulu bankada (NB3) konu bağı bozulmaz.
// Çalıştır: node test/gate-nb11-ana-dugme.mjs
// VARSAYIM: "tek görünür .ana" = belge koordinatında ilk 844 px içindeki görünür .ana sayısı 1 (NB4 ile aynı ölçü).
// VARSAYIM: konusuz bankada yanlışlardan çözme için ürün seçeneği serbest (3 kabul edilen çıkıştan biri); kapı kimlik biçimini ya da sihirbaz adımlarını dayatmaz.
import { kur, NF, fx, sleep, tikla, ac, git, gorunurMu, gorunurMetin, durumOku, anaIsaretle, pencerede } from './netlik2-yardimci.mjs';
import { kontrolYarat } from './chrome-yardimci.mjs';

const K = kontrolYarat('NB11 Tek .ana düğmesi niyeti taşır (B4, B5)');
let o = null;
/* Dokunuş sonrası durum: hash, başlamış test (kip ve soruların konuları/kimlikleri), form görünürlüğü. */
const DURUM_JS = NF.ARAC + `
const hash=decodeURIComponent(location.hash);
let test=null; if(q('#st-liste')){ try{ const d=window.__soru.depo; const o=await d.al('meta','oturum'); const t=await d.al('testler',o.testId); const konu=[]; for(const id of t.sorular){ const x=await d.al('sorular',id); konu.push(((x&&x.konu)||'').trim().toLowerCase()); } test={n:t.sorular.length, ids:t.sorular, konu}; }catch(e){ test={hata:String(e)}; } }
const konuAlan=q('#sbf-konu'), yanlis=q('#sbf-yanlis'), baslat=q('#sb-test-baslat');
const r=baslat&&gor(baslat)?baslat.getBoundingClientRect():null;
return {hash, test, konuDeger:konuAlan?konuAlan.value:null, yanlisIsaretli:!!(yanlis&&yanlis.checked), baslatGorunur:!!r, baslatPencerede:!!r&&r.top>=0&&r.bottom<=innerHeight+1, konuYokGorunur:gor(q('#sb-konu-yok'))};`;
await K.calistir(async () => {
  o = await kur();
  const s = o.s, dolu = NF.bankaDolu({ konulu: true }), konusuz = NF.bankaDolu({ konulu: false });

  // ---- B4a ----
  await ac(o, { banka: dolu, hash: '#soru?konu=Tenses' }); await sleep(500);
  let a = await anaIsaretle(s);
  K.ok('B4a: `#soru?konu=Tenses` ilk ekranında TEK görünür .ana (şimdi ' + a.sayi + ': ' + a.metin.join(' | ') + ')', a.sayi === 1, a);
  if (a.sayi !== 1) K.dur('B4a: tek .ana bulunamadığı için dokunuş sınanamadı', a);
  await tikla(s, '[data-kapi-ana]'); await sleep(900);
  let d = await s.calistir(DURUM_JS);
  const testTenses = d.test && !d.test.hata && d.test.n > 0 && d.test.konu.every((x) => x === 'tenses');
  const formTenses = typeof d.konuDeger === 'string' && d.konuDeger.trim().toLowerCase() === 'tenses' && d.baslatPencerede;
  const modKonulu = /^#soru-modu\?.*konu=tenses/i.test(d.hash);
  K.ok('B4a: .ana dokunuşu SONRASI konu taşınır (Tenses süzgecli test başladı YA DA #sbf-konu=Tenses + "Testi başlat" ekranda YA DA konu parametreli Soru modu)', testTenses || formTenses || modKonulu, { hash: d.hash, test: d.test && { n: d.test.n, konu: [...new Set(d.test.konu || [])] }, konuDeger: d.konuDeger, baslatPencerede: d.baslatPencerede });
  K.ok('B4a: konusuz Soru moduna (#soru-modu) DÜŞMEZ', !/^#soru-modu(\?|$)/.test(d.hash) || modKonulu, d.hash);

  // ---- B4b ----
  await ac(o, { banka: dolu, hash: '#soru?ac=test' }); await sleep(500);
  a = await anaIsaretle(s);
  K.ok('B4b: `#soru?ac=test` ilk ekranında TEK görünür .ana (şimdi ' + a.sayi + ': ' + a.metin.join(' | ') + ')', a.sayi === 1, a);
  if (a.sayi !== 1) K.dur('B4b: tek .ana bulunamadığı için dokunuş sınanamadı', a);
  await tikla(s, '[data-kapi-ana]'); await sleep(900);
  d = await s.calistir(DURUM_JS);
  K.ok('B4b: .ana dokunuşu sonrası test başlatma formu görünür (ya da test başlamıştır)', d.baslatGorunur || !!d.test, { hash: d.hash, baslatGorunur: d.baslatGorunur, test: !!d.test });
  K.ok('B4b: #soru-modu açılmaz', !/^#soru-modu/.test(d.hash), d.hash);

  // ---- B5: konusuz banka, 'Soru bankası' konulu hata kayıtları ----
  const yanlisIds = ['S1:5', 'S1:9', 'S2:14', 'S2:20'];
  const hata = yanlisIds.map((id, i) => ({ id: 'sbh-' + id, tarih: '2026-12-0' + (3 + i), sinav: 'yds', konu: 'Soru bankası', neden: 'Bilgi eksiği', not: 'Sentetik sinav ' + id.slice(1, 2) + ' #' + id.split(':')[1], cozuldu: false }));
  await ac(o, { durum: NF.durumIskelet({ hata }), banka: konusuz, hash: '#hata' }); await sleep(500);
  const adim = await gorunurMetin(s, '#hata-adim');
  K.ok('B5: #hata-adim 4 açık hata der', /(^|\D)4\s*açık hata/.test(adim || ''), adim);
  a = await anaIsaretle(s);
  K.ok('B5: Hata defteri ilk ekranında TEK görünür .ana (şimdi ' + a.sayi + ')', a.sayi === 1, a);
  if (a.sayi !== 1) K.dur('B5: tek .ana bulunamadığı için dokunuş sınanamadı', a);
  await tikla(s, '[data-kapi-ana]'); await sleep(900);
  d = await s.calistir(DURUM_JS);
  K.ok('B5: dokunuş sonrası #sb-konu-yok ("Bu konuda soru yok") GÖRÜNMEZ', d.konuYokGorunur === false, { hash: d.hash, konuYok: d.konuYokGorunur });
  const yanlisFormu = d.yanlisIsaretli && d.baslatGorunur;
  const yanlisSoruModu = /^#soru-modu\?.*soru=/.test(d.hash) && yanlisIds.some((id) => d.hash.indexOf(id) >= 0);
  const yanlisTest = d.test && !d.test.hata && d.test.n > 0 && d.test.ids.every((id) => yanlisIds.includes(id));
  K.ok('B5: kullanıcı YANLIŞLARINDAN çözmeye götürülür (#sbf-yanlis işaretli form YA DA yanlışlarla Soru modu YA DA yalnız o sorulardan test)', yanlisFormu || yanlisSoruModu || yanlisTest, { hash: d.hash, yanlisIsaretli: d.yanlisIsaretli, baslatGorunur: d.baslatGorunur, test: d.test && { n: d.test.n } });

  // ---- konulu bankada konu bağı bozulmaz (NB3 ile uyumlu) ----
  await ac(o, { durum: NF.durumIskelet({ hata: NF.hataNB3() }), banka: dolu, hash: '#hata' }); await sleep(500);
  a = await anaIsaretle(s);
  if (a.sayi === 1) {
    await tikla(s, '[data-kapi-ana]'); await sleep(900);
    d = await s.calistir(DURUM_JS);
    const tenses = /konu=tenses/i.test(d.hash) || (d.test && !d.test.hata && d.test.konu.every((x) => x === 'tenses')) || (typeof d.konuDeger === 'string' && d.konuDeger.trim().toLowerCase() === 'tenses');
    K.ok('konulu bankada #hata-adim ana düğmesi en çok hata yapılan konuya (Tenses) götürür', tenses && d.konuYokGorunur === false, d);
  } else K.ok('konulu bankada #hata-adim\'de tek .ana var', false, a);
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
