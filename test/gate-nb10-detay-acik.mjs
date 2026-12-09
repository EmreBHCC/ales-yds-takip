// KAPI NB10 (Paket E, 2. tur, denetim bulguları B3 ve B10), gerçek headless Chrome, GERÇEK dokunuşlar.
// B3: kâğıt akışı yeniden çizimde (ekranın kendi yenile yolu) kullanıcıyı kaybetmez.
//   (a) #sc-kagit'e dokun, "Soruyu başlat", "Çözüldü, sonraki": kâğıt ekranı (#sd-kagit) görünür kalır ve "Çözüldü, sonraki" görünür kalır (kronometre kullanıcının gözü önünde yoldaşını kaybetmez);
//   (b) sayfa yenilenince kronometre sürüyorsa (kayıtlı soru var) kâğıt ekranı kendiliğinden GELİR, zaman görünür ve "Çözüldü, sonraki" görünür; düz #soru da süren kronometrede kâğıda gider;
//   (c) "Süresiz ekle" ("Soruları ekle") sonrası kâğıt ekranı aynı yerde kalır ve bir onay iletisi görünür (role=status ya da "eklendi/kaydedildi" metni);
//   (d) kullanıcı #deneme-ekle-detay / #hata-ekle-detay'ı elle açmışken ilgisiz bir veri değişimi (başka cihazdan senkron birleşimi, ürünün GERÇEK `ata` işleyicisi) açık formu kapatmaz ve kullanıcıyı başka ekrana atmaz;
//       aynı senkron birleşimi kâğıt ekranında da kullanıcıyı açılışa atmaz.
// PAKET F UYARLAMASI (2026-12-09): kâğıt bölümü artık <details> değil açık <section>; "details.open" kontrolleri "bölüm görünür ve açılışa dönülmedi" kontrolüne çevrildi (niyet aynı: yeniden çizim bölümü/ekranı kapatmaz).
//   Ayrıntı IMPLEMENTATION.md "Güncellenen eski testler". Deneme/Hata <details> formları (d) aynen kalır.
// B10: #sd-kagit açıkken içindeki tüm etkileşimli hedefler >= 48 px (en ve boy) ve .zaman kontrastı >= 4,5.
// Çalıştır: node test/gate-nb10-detay-acik.mjs
// VARSAYIM: "Soruyu başlat", "Çözüldü, sonraki", "Soruları ekle", "Soru sayısı" mevcut kronometre/Süresiz ekle arayüzünün metinleridir (sözleşmede adlı, ilk turda da kullanıldı).
// VARSAYIM: senkron kancası: sayfa yüklenmeden window.Sync kukla ile değiştirilir; app.js kendi ata() işleyicisini Sync.baslat ile bu kukladan geçirir (ürün bayrağı yok).
import { kur, NF, sleep, tikla, ac, git, gorunurMu, gorunurMetin, metinleDokun, dugmeVar, etiketDoldur, durumOku, detayAc, senkronKancasiKur, senkronAta } from './netlik2-yardimci.mjs';
import { kontrolYarat, KONTRAST_TARA_JS } from './chrome-yardimci.mjs';

const K = kontrolYarat('NB10 Açık <details> yeniden çizimde kapanmaz (B3); #sd-kagit hedef boyutu ve kontrast (B10)');
let o = null;
const acikMi = (s, sel) => s.calistir(`const e=q(${JSON.stringify(sel)}); return e?!!e.open:null;`);
/* Paket F: kâğıt ekranı görünür mü (bölüm <details> değil): #sd-kagit görünür ve karar ekranına (#sc-hizli) atılmadı. */
const kagitGorunur = (s) => s.calistir(NF.ARAC + `const k=q('#sd-kagit'), h=q('#sc-hizli'); return !!k && gor(k) && !(h && gor(h));`);
const KOKLER = "['#bosluk-ekran','#bosluk-sayac','#bosluk-cik']";
const HEDEF_JS = NF.ARAC + `const l=qa('button, a[href], input, select, textarea, summary, [role=button]',q('#sd-kagit')).filter(e=>gor(e)&&!(e.tagName==='INPUT'&&e.type==='hidden')); const k=[]; l.forEach(e=>{ const b=e.getBoundingClientRect(); if(b.width<47.99||b.height<47.99) k.push({sec:(e.id?'#'+e.id:e.tagName.toLowerCase()+(e.className?'.'+String(e.className).split(' ')[0]:''))+':'+norm(e.textContent).slice(0,18), w:Math.round(b.width), h:Math.round(b.height)}); }); return {sayi:l.length, kucukler:k};`;
await K.calistir(async () => {
  o = await kur();
  const s = o.s, dolu = NF.bankaDolu({ konulu: true });
  await senkronKancasiKur(s);

  // ---- (a) kronometre akışı ----
  await ac(o, { banka: dolu, hash: '#soru' });
  await s.bekle(`q('#sc-kagit')`, { ms: 6000, ad: '#sc-kagit' }).catch(() => K.dur('#sc-kagit yok'));
  await tikla(s, '#sc-kagit'); await sleep(300);
  K.ok('#sc-kagit kâğıt ekranını (#sd-kagit) açar', (await kagitGorunur(s)) === true);

  // ---- B10 (bölüm açıkken) ----
  const hd = await s.calistir(HEDEF_JS);
  K.ok(`B10: #sd-kagit açıkken ${hd.sayi} etkileşimli hedefin hepsi >= ${NF.hedefOku().DOKUNMA_PX} px (en ve boy)`, hd.sayi > 0 && hd.kucukler.length === 0, hd.kucukler);
  const kz = await s.calistir(KONTRAST_TARA_JS.replace(KOKLER, "['#sd-kagit .zaman']"));
  K.ok(`B10: .zaman metninin kontrastı >= ${NF.hedefOku().KONTRAST_MIN} (en düşük ${kz.enDusuk}, ${kz.sayi} metin)`, kz.sayi > 0 && kz.dusukler.length === 0, kz);

  await metinleDokun(s, '#sd-kagit', 'Soruyu başlat'); await sleep(300);
  K.ok('"Soruyu başlat" sonrası kâğıt ekranı görünür', (await kagitGorunur(s)) === true);
  const sonraki = await dugmeVar(s, '#sd-kagit', 'Çözüldü, sonraki');
  K.ok('kronometre başlayınca "Çözüldü, sonraki" görünür', sonraki.var, sonraki);
  if (sonraki.var) {
    const sk0 = (await durumOku(s)).soruKayit.length;
    await metinleDokun(s, '#sd-kagit', 'Çözüldü, sonraki'); await sleep(500);
    K.ok('"Çözüldü, sonraki" bir soru kaydı yazar', (await durumOku(s)).soruKayit.length === sk0 + 1);
    K.ok('B3a: "Çözüldü, sonraki" sonrası kâğıt ekranı görünür kalır (açılışa atılmaz)', (await kagitGorunur(s)) === true);
    K.ok('B3a: "Çözüldü, sonraki" sonrası düğme hâlâ görünür (kronometre devam ediyor)', (await dugmeVar(s, '#sd-kagit', 'Çözüldü, sonraki')).var);
  }

  // ---- (b) yenileme: kronometre sürüyor ----
  const suruyor = await s.calistir(`return Object.keys(localStorage).some(k=>/soru-kronometre/.test(k)&&localStorage.getItem(k));`);
  K.ok('yenilemeden önce kronometre kayıtlı (sürüyor)', suruyor === true, await s.calistir(`return Object.keys(localStorage)`));
  await s.yenile(); await sleep(1000);
  K.ok('B3b: sayfa yenilenince (kronometre sürerken) kâğıt ekranı kendiliğinden gelir', (await kagitGorunur(s)) === true);
  K.ok('B3b: yenilemeden sonra "Çözüldü, sonraki" görünür', (await dugmeVar(s, '#sd-kagit', 'Çözüldü, sonraki')).var);
  K.ok('B3b: yenilemeden sonra kronometre zamanı (.zaman) görünür ve dolu (zaman devam ediyor)', await s.calistir(NF.ARAC + `const z=q('#sd-kagit .zaman'); return !!z&&gor(z)&&norm(z.textContent).length>0;`));
  // düz #soru (bölüm parametresi yok) da süren kronometrede kâğıda gider (sözleşme B3b; SD6 ile aynı niyet, burada kronometre akışının içinde)
  await s.calistir(`location.hash='#soru'; return true`); await sleep(500);
  K.ok('B3b: kronometre sürerken düz #soru kâğıt ekranını gösterir (açılışa değil)', (await kagitGorunur(s)) === true);

  // ---- (c) Süresiz ekle ----
  await detayAc(s, '#sd-kagit input[type=number]'); // zaten açıksa etkisiz
  const once = (await durumOku(s)).soruKayit.length;
  await etiketDoldur(s, '#sd-kagit', 'Soru sayısı', 7);
  const metin0 = (await gorunurMetin(s, '#sd-kagit')) || '';
  await metinleDokun(s, '#sd-kagit', 'Soruları ekle'); await sleep(500);
  K.ok('Süresiz ekle bir soruKayit ekler (7 soru)', (await durumOku(s)).soruKayit.length === once + 1 && (await durumOku(s)).soruKayit.slice(-1)[0].soru === 7);
  K.ok('B3c: Süresiz ekle sonrası kâğıt ekranı aynı yerde görünür kalır', (await kagitGorunur(s)) === true);
  const iletiVar = await s.calistir(NF.ARAC + `const k=q('#sd-kagit'); if(!k) return false; const st=qa('[role=status]',k).some(e=>gor(e)&&norm(e.textContent)); return st||/(eklendi|kaydedildi|eklenmiş|kaydettim)/i.test(norm(k.innerText));`);
  K.ok('B3c: Süresiz ekle sonrası görünür bir onay iletisi var (role=status ya da "eklendi/kaydedildi")', iletiVar === true, metin0.slice(0, 80));

  // ---- (d) elle açılmış form + ilgisiz senkron birleşimi ----
  // Paket F: aynı ilgisiz senkron birleşimi kâğıt ekranındayken kullanıcıyı açılışa atmaz (ekran ve süren kronometre yerinde kalır).
  if (!(await s.calistir(`return !!window.__senkron&&typeof window.__senkron.ata==='function'`))) K.dur('senkron kancası kurulamadı: app.js Sync.baslat çağırmıyor ya da ata yok');
  const hashOnce = await s.calistir(`return location.hash`);
  const rk = await senkronAta(s); await sleep(500);
  K.ok(`B3d: kâğıt ekranında ilgisiz senkron birleşimi (${rk}) sonrası kâğıt ekranı görünür kalır, hash değişmez`, (await kagitGorunur(s)) === true && (await s.calistir(`return location.hash`)) === hashOnce, await s.calistir(`return location.hash`));
  K.ok('B3d: kâğıt ekranında senkron sonrası "Çözüldü, sonraki" hâlâ görünür', (await dugmeVar(s, '#sd-kagit', 'Çözüldü, sonraki')).var);
  for (const [hash, durum, detay, ad] of [['#deneme', NF.denemeDurumu(3), '#deneme-ekle-detay', 'Deneme ekle'], ['#hata', NF.durumIskelet({ hata: NF.hataNB3() }), '#hata-ekle-detay', 'Hata ekle']]) {
    await ac(o, { durum, banka: dolu, hash });
    if (!(await s.calistir(`return !!window.__senkron&&typeof window.__senkron.ata==='function'`))) K.dur('senkron kancası kurulamadı: app.js Sync.baslat çağırmıyor ya da ata yok');
    await s.calistir(NF.ARAC + `const sm=q(${JSON.stringify(detay + ' > summary')}); if(sm) sm.setAttribute('data-kapi-ozet3','1'); return !!sm;`);
    await tikla(s, '[data-kapi-ozet3]'); await sleep(250);
    K.ok(`${ad}: formu elle açtım (${detay} açık)`, (await acikMi(s, detay)) === true);
    const hash1 = await s.calistir(`return location.hash`);
    const r = await senkronAta(s); await sleep(500);
    K.ok(`B3d: ilgisiz senkron birleşimi (${r}) sonrası ${detay} AÇIK kalır`, (await acikMi(s, detay)) === true, await s.calistir(`return !!q(${JSON.stringify(detay)})`));
    K.ok(`B3d: senkron sonrası kullanıcı başka ekrana atılmaz (hash ${hash1} kalır)`, (await s.calistir(`return location.hash`)) === hash1, await s.calistir(`return location.hash`));
    K.ok(`B3d: senkron sonrası form alanları görünür`, await s.calistir(NF.ARAC + `const d=q(${JSON.stringify(detay)}); return !!d&&gor(q('button.ana',d));`));
  }
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
