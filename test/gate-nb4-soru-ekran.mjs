// KAPI NB4: Soru çöz karar ekranı, gerçek headless Chrome. goal-prompt-e bölüm 9 NB4, E1, E2.
// Denetlenen (390×844 ve 360×640, saat 2026-12-08 taklit, GERÇEK dokunuşlar):
//   BOŞ banka: ilk 844 px'te bir [data-adim] ve TAM BİR görünür .ana düğmesi, "Soru ekle" görünür, #sc-* kartları görünmez;
//   DOLU banka: "Ne yapmak istiyorsun?" ve #sc-hizli / #sc-test / #sc-kagit görünür, ilk ekranda tam bir .ana; #sc-hizli → #soru-modu; #sc-test → #sb-test-baslat görünür, #sd-daha katı açılınca #sbf-kip görünür (Paket F 2. tur);
//   #sc-kagit → #sd-kagit açılır, soru kronometresi ve "Süresiz ekle" görünür; Süresiz ekle gerçekten soruKayit ekler;
//   #sd-ekle, #sd-kagit, #sd-paket açılışta görünmez (içerik ekranı doldurmaz), #sc-banka dokununca bölüm açılır (#sb-dosya-sec, #sb-paket-resim görünür), "← Soru çöz" (#sd-geri) dokununca kapanıp açılışa döner;
//   yatay taşma 0 (kapalı ve açık), yeni kart ve soluk bağlantılar >= 48 px, yeni metinlerde kontrast >= 4.5 (açık ve koyu tema).
// PAKET F UYARLAMASI (2026-12-09): Paket E'nin "katlı çubuk" tasarımı kasıtlı kalktı (Soru-Coz-Sadelestirme.md). Eski yapısal kontroller (kapalı <details>, "> summary" hedefi, #sc-kagit'in
//   #sd-kagit <details>'ini açması, boş bankada #sc-kagit görünmez, boş bankada "Soru ekle" metni) aynı NİYETİ sınayan kontrollerle değiştirildi; ayrıntı IMPLEMENTATION.md "Güncellenen eski testler".
// Çalıştır: node test/gate-nb4-soru-ekran.mjs
// VARSAYIM: dokunma ve kontrast taramasının kapsamı YALNIZ yeni öğelerdir (#sc-* kartları ve soluk bağlantılar): içindeki eski form girdileri bu kapıda taranmaz (eski kapılar QB*/KB* sürer).
import { kur, NF, fx, sleep, tikla, alanDoldur, detayAc, ac, git, gorunurMu, gorunurMetin, metinleDokun, dugmeVar, etiketDoldur, durumOku } from './netlik-yardimci.mjs';
import { kontrolYarat, KONTRAST_TARA_JS } from './chrome-yardimci.mjs';

const K = kontrolYarat('NB4 Soru çöz: karar ekranı, üç kart, katlı bakım bölümleri');
let o = null;
const H = NF.hedefOku();
const KOKLER = "['#bosluk-ekran','#bosluk-sayac','#bosluk-cik']";
const YENI_KOKLER = "['#sc-hizli','#sc-test','#sc-banka','#sc-kagit','#sc-gecmis']";
const KONTRAST = KONTRAST_TARA_JS.replace(KOKLER, YENI_KOKLER);
const TASMA = `return {g:document.documentElement.scrollWidth, b:document.body.scrollWidth, i:window.innerWidth};`;
const DOKUNMA = NF.ARAC + `const l=[...qa('#sc-hizli, #sc-test, #sc-banka'), ...qa('#sc-kagit, #sc-gecmis')].filter(gor); const k=[]; l.forEach(e=>{ const b=e.getBoundingClientRect(); if(b.width<47.99||b.height<47.99) k.push({sec:e.id||e.tagName, w:Math.round(b.width), h:Math.round(b.height)}); }); return {sayi:l.length, kucukler:k};`;
/* Bölüm kökünün içeriği: kök var mı, kökün kendisi görünür mü, yaprak metin öğelerinden kaçı görünür (Paket F: <details> değil <section>; "açık/kapalı" yerine "görünür"). */
const BOLUM_GORUNUR = (id) => NF.ARAC + `const d=q('#${id}'); if(!d) return {var:false, gorunur:false, icGorunen:0, icToplam:0}; const ic=qa('*',d).filter(x=>!x.closest('summary')&&x.children.length===0&&norm(x.textContent)); return {var:true, gorunur:gor(d), icGorunen:ic.filter(gor).length, icToplam:ic.length};`;

await K.calistir(async () => {
  o = await kur();
  const s = o.s, bos = null, dolu = NF.bankaDolu({ konulu: true });
  for (const [g, y] of [[390, 844], [360, 640]]) {
    const ek = `[${g}×${y}]`;
    await s.boyut(g, y, true); await s.medya({ tema: 'light', azalt: false });

    // ---- boş banka ----
    await ac(o, { durum: NF.durumIskelet(), banka: bos, hash: '#soru' });
    const e0 = await s.calistir(NF.ILK_EKRAN_JS);
    if (e0.adim === 0) K.dur(`${ek} boş banka: ilk 844 px'te [data-adim] yok: özellik henüz yazılmadı (Soru çöz tek adım kartı)`, e0);
    K.ok(`${ek} boş banka: ilk ekranda tam BİR görünür [data-adim]`, e0.adim === 1, e0);
    K.ok(`${ek} boş banka: ilk ekranda tam BİR görünür .ana (şimdi ${e0.ana})`, e0.ana === 1, e0);
    // NİYET (eski: "Soru ekle" metni): boş bankada kullanıcıya soru EKLEME yolu açıkça söylenir. Paket F: tek düğme #sc-ekle ("PDF ya da resim seç") + başlıkta "Önce soru ekle".
    K.ok(`${ek} boş banka: soru ekleme yolu görünür ("soru ekle" metni ve #sc-ekle düğmesi)`, (await gorunurMu(s, '#sc-ekle')) && (await s.calistir(NF.ARAC + `return qa('*',q('#ana')).some(e=>e.children.length===0&&/soru ekle/i.test(norm(e.textContent))&&gor(e))`)));
    // NİYET (eski: #sc-* kartları boşta görünmez): bankasız çalışmayan seçenekler (Hemen çöz, Süreli test, Soru bankam kartı) boş bankada sunulmaz = çıkmaz sokak yok.
    // #sc-kagit artık kasıtlı olarak görünür (soluk satır; kâğıt akışı bankasız çalışır, SD4/SD5/SD6): görünmezlik kontrolü yalnız bankalı kartlar için.
    for (const k of ['sc-hizli', 'sc-test', 'sc-banka']) K.ok(`${ek} boş banka: #${k} görünmez`, !(await gorunurMu(s, '#' + k)));
    K.ok(`${ek} boş banka: #sc-kagit (soluk, bankasız çalışan) görünür ve dokununca #sd-kagit bölümü açılır`, await (async () => {
      if (!(await gorunurMu(s, '#sc-kagit'))) return false;
      await tikla(s, '#sc-kagit'); await sleep(400);
      const b = await s.calistir(BOLUM_GORUNUR('sd-kagit')); return b.var && b.gorunur && b.icGorunen > 0;
    })());
    await git(o, '#soru'); await sleep(300);
    const t0 = await s.calistir(TASMA); K.ok(`${ek} boş banka: yatay taşma ${H.TASMA_PX}`, t0.g - t0.i <= H.TASMA_PX && t0.b - t0.i <= H.TASMA_PX, t0);

    // ---- dolu banka ----
    await ac(o, { durum: NF.durumIskelet(), banka: dolu, hash: '#soru' });
    const e1 = await s.calistir(NF.ILK_EKRAN_JS);
    K.ok(`${ek} dolu banka: ilk ekranda tam BİR görünür .ana`, e1.ana === 1, e1);
    K.ok(`${ek} dolu banka: "Ne yapmak istiyorsun?" görünür`, /Ne yapmak istiyorsun\?/.test(await gorunurMetin(s, '#ana')), (await gorunurMetin(s, '#ana')).slice(0, 200));
    // Paket F: üç kart (#sc-hizli, #sc-test, #sc-banka) + soluk satırın iki bağlantısı (#sc-kagit, #sc-gecmis)
    for (const k of ['sc-hizli', 'sc-test', 'sc-banka', 'sc-kagit', 'sc-gecmis']) K.ok(`${ek} dolu banka: #${k} görünür`, await gorunurMu(s, '#' + k));
    // NİYET (eski: #sd-ekle/#sd-kagit/#sd-paket <details>, varsayılan KAPALI, içeriği görünmez): bakım/kâğıt bölümlerinin içeriği açılışta ekranı doldurmaz.
    // Paket F: bölümler açılışta DOM'da hiç yok ya da görünmez; içlerinden hiçbiri görünmez. (Kapalı çubuğun yokluğu SD1/SD4'te, tek bölüm modu SD5'te sınanır.)
    for (const k of ['sd-ekle', 'sd-kagit', 'sd-paket']) {
      const d = await s.calistir(BOLUM_GORUNUR(k));
      K.ok(`${ek} #${k} açılışta görünmez, içeriği ekranı doldurmaz`, !d.gorunur && d.icGorunen === 0, d);
    }
    const t1 = await s.calistir(TASMA); K.ok(`${ek} dolu banka: yatay taşma ${H.TASMA_PX}`, t1.g - t1.i <= H.TASMA_PX && t1.b - t1.i <= H.TASMA_PX, t1);
    const dk = await s.calistir(DOKUNMA);
    K.ok(`${ek} yeni kartlar ve soluk bağlantılar >= ${H.DOKUNMA_PX} px (${dk.sayi} öğe)`, dk.sayi >= 5 && dk.kucukler.length === 0, dk); // Paket F: 3 kart + 2 soluk bağlantı (eski: 3 kart + 3 özet)
    const kn = await s.calistir(KONTRAST);
    K.ok(`${ek} yeni metinlerde kontrast >= ${H.KONTRAST_MIN} (en düşük ${kn.enDusuk}, ${kn.sayi} metin)`, kn.sayi > 0 && kn.dusukler.length === 0, kn);
    if (g === 390) {
      await s.medya({ tema: 'dark', azalt: false }); await sleep(200);
      const kd = await s.calistir(KONTRAST);
      K.ok(`${ek} koyu temada kontrast >= ${H.KONTRAST_MIN} (en düşük ${kd.enDusuk})`, kd.sayi > 0 && kd.dusukler.length === 0, kd);
      await s.medya({ tema: 'light', azalt: false });
    }

    // ---- kartlar ----
    await tikla(s, '#sc-hizli'); await sleep(500);
    K.ok(`${ek} #sc-hizli Soru moduna götürür (#soru-modu)`, (await s.calistir(`return location.hash`)).split('?')[0] === '#soru-modu', await s.calistir(`return location.hash`));
    await git(o, '#soru');
    await tikla(s, '#sc-test'); await sleep(400);
    // Paket F 2. tur (SD10): Kip artık "Daha fazla seçenek" katında (#sd-daha). Niyet aynı: Süreli test ekranına varan kullanıcı testi başlatabilir ve kip seçimine ulaşır (kat gerçek dokunuşla açılır).
    K.ok(`${ek} #sc-test #sb-test-baslat'ı gösterir ve #sd-daha katı görünür`, (await gorunurMu(s, '#sb-test-baslat')) && (await gorunurMu(s, '#sd-daha > summary')));
    await tikla(s, '#sd-daha > summary'); await sleep(300);
    K.ok(`${ek} #sd-daha açılınca #sbf-kip görünür (kip seçimine ulaşılır)`, await gorunurMu(s, '#sbf-kip'));
    await git(o, '#ayar'); await git(o, '#soru'); await sleep(300);
    await tikla(s, '#sc-kagit'); await sleep(400);
    const kg = await s.calistir(BOLUM_GORUNUR('sd-kagit'));
    K.ok(`${ek} #sc-kagit #sd-kagit bölümünü açar (görünür, içeriği görünür)`, kg.var && kg.gorunur && kg.icGorunen > 0, kg); // Paket F: <details>.open yerine görünürlük
    const kt = await gorunurMetin(s, '#sd-kagit');
    K.ok(`${ek} açık #sd-kagit'te soru kronometresi ve "Süresiz ekle" görünür`, /kronometre/i.test(kt || '') && /Süresiz ekle/.test(kt || ''), kt);
    if (g === 390) {
      const sk0 = (await durumOku(s)).soruKayit.length;
      await etiketDoldur(s, '#sd-kagit', 'Soru sayısı', 7);
      await metinleDokun(s, '#sd-kagit', 'Soruları ekle'); await sleep(400);
      const sk = (await durumOku(s)).soruKayit;
      K.ok('Süresiz ekle gerçekten bir soruKayit ekler (7 soru)', sk.length === sk0 + 1 && sk[sk.length - 1].soru === 7, sk);
    }
    const t2 = await s.calistir(TASMA); K.ok(`${ek} açık #sd-kagit ile yatay taşma ${H.TASMA_PX}`, t2.g - t2.i <= H.TASMA_PX && t2.b - t2.i <= H.TASMA_PX, t2);

    // ---- gerçek dokunuşla bölüme gir ve çık ----
    // NİYET (eski: #sd-ekle/#sd-paket özetine dokununca açılır, yeniden dokununca kapanır): bakım içeriğine gerçek dokunuşla ulaşılır, içerik görünür ve taşmaz, geri dokunuşla kapanır.
    // Paket F: giriş #sc-banka (→ ?ac=ekle; #sd-ekle + #sd-paket), çıkış #sd-geri ("← Soru çöz"). #sb-paket-resim tek katlı "Yedekle ve taşı" altındadır: detayAc ile gerçek dokunuşla açılır.
    await ac(o, { durum: NF.durumIskelet(), banka: dolu, hash: '#soru' });
    for (const [k, ic] of [['sd-ekle', '#sb-dosya-sec'], ['sd-paket', '#sb-paket-resim']]) {
      await tikla(s, '#sc-banka'); await sleep(300);
      if (ic === '#sb-paket-resim') await detayAc(s, ic);
      const ac1 = await s.calistir(NF.ARAC + `const r=q('#${k}'); const e=q(${JSON.stringify(ic)}); return {acik:!!r&&gor(r), ic:!!e&&gor(e)};`);
      K.ok(`${ek} #sc-banka dokununca #${k} açılır ve ${ic} görünür`, ac1.acik && ac1.ic, ac1);
      const tx = await s.calistir(TASMA); K.ok(`${ek} #${k} açıkken yatay taşma ${H.TASMA_PX}`, tx.g - tx.i <= H.TASMA_PX && tx.b - tx.i <= H.TASMA_PX, tx);
      await tikla(s, '#sd-geri'); await sleep(300);
      K.ok(`${ek} #sd-geri dokununca #${k} kapanır (açılışa dönülür)`, await s.calistir(NF.ARAC + `const r=q('#${k}'); return (!r||!gor(r)) && !!q('#sc-hizli') && gor(q('#sc-hizli'));`));
    }
  }
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
