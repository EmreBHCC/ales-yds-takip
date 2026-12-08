// KAPI KB1: klavye akışı, gerçek headless Chrome + gerçek tuş olayları (CDP Input.dispatchKeyEvent). goal-prompt-ab "A2", "PAZARLIK EDİLEMEZ 4", bölüm 9 KB1.
// Çalıştır: node test/gate-kb1-klavye.mjs
//
// SÖZLEŞME (A2):
//   * Boşluk ya da Enter kartı gösterir. Cevap açıkken 1/2/3 sırayla Bilmiyordum (bilemedi) / Emin değilim (emin) / Biliyordum (bildi).
//   * Cevap açıkken Boşluk ve Enter HİÇBİR ŞEY yapmaz (çift basış sessizce "Biliyordum" kaydetmesin). Cevap kapalıyken 1/2/3 de kayıt üretmez.
//   * Şıklı kipte 1-4 şık seçer (cevap kaydı), sonra Enter Sonraki'ne geçer; şık seçilmeden Enter ve geri bildirim açıkken rakamlar kayıt üretmez.
//   * Hata maddesinde 1 = Çözdüm (kayıt, sonuc cozdu), 2 = Sonra (kayıt YOK, madde sona gider).
//   * Odak düğme/bağlantıdaysa Boşluk ve Enter yerel davranışına bırakılır (Göster düğmesindeyken Boşluk TEK kez gösterir, çift tetik yok;
//     "Çık" bağlantısındayken Enter bağlantıyı izler). input/textarea/select odaktayken rakam tuşları yutulmaz (metne yazılır; kayıt yok).
// VARSAYIM: kayıt sayısı = localStorage'daki durum.bosluk uzunluğu (her cevap anında tek yazımla kaydedilir; B1 kapısı aynısını varsayar).
// VARSAYIM: mevcut kimlikler (#bosluk-ekran[data-oge-id], #bosluk-goster, #bosluk-arka, #bosluk-cik, #bosluk-secenekler, #bosluk-geribildirim) değişmez.
import { sunucuBaslat, tarayiciBaslat, kontrolYarat, tohumDurum, tohumKart, tohumHata, durumYukle, sleep } from './chrome-yardimci.mjs';
import fx from './bugun-fixture.js';

const K = kontrolYarat('KB1 klavye: Boşluk/Enter/1-2-3/1-4/hata/odak (gerçek tuş olayları)');
const sunucu = await sunucuBaslat();
let tarayici = null;

await K.calistir(async () => {
  tarayici = await tarayiciBaslat();
  const s = await tarayici.sayfaAc({ genislik: 390, yukseklik: 844, mobil: true });
  const tus = (ad, ms) => fx.tus(s, ad, ms);

  const ac = async (durum) => {
    await durumYukle(s, sunucu.url, durum);
    await s.git(sunucu.url + 'index.html#bosluk');
    await s.bekle(`q('#bosluk-ekran') && q('#bosluk-ekran').getAttribute('data-oge-tur')`, { ms: 6000, ad: 'Boşluk ekranı' });
  };
  const kayitlar = () => s.calistir(`const d=durum(); return (d.bosluk||[]).map(r=>({tur:r.tur,ref:r.ref,sonuc:r.sonuc}));`);
  const ogeId = () => s.calistir(`const e=q('#bosluk-ekran'); return e?e.getAttribute('data-oge-id'):null;`);
  const arkaAcik = () => s.calistir(`return gorunur(q('#bosluk-arka'));`);
  const kayitSay = async () => (await kayitlar()).length;
  const bekleMi = async (kosul, ad, ms = 2500) => { try { await s.bekle(kosul, { ms, ad }); return true; } catch (e) { return false; } };
  const kartlar = (n, ek) => { const a = []; for (let i = 1; i <= n; i++) a.push(tohumKart(i, Object.assign({ kutu: 2 }, ek || {}))); return a; };

  // ---------- A: klasik kart, gövde odağı ----------
  await ac(tohumDurum({ kartlar: kartlar(4) }));
  const id0 = await ogeId();
  K.ok('A: ilk ekranda Göster var, cevap kapalı, kayıt 0', (await s.calistir(`return gorunur(q('#bosluk-goster'))`)) && !(await arkaAcik()) && (await kayitSay()) === 0);

  for (const t of ['1', '2', '3']) await tus(t);
  K.ok('A: cevap KAPALIYKEN 1/2/3 kayıt üretmez ve kartı açmaz', (await kayitSay()) === 0 && !(await arkaAcik()), await kayitlar());

  await tus('Space');
  if (!(await bekleMi(`gorunur(q('#bosluk-arka'))`, 'Boşluk tuşu cevabı gösterir'))) K.dur('A: Boşluk tuşu kartı gösterir (#bosluk-arka görünür)', 'klavye işleyicisi yok ya da Boşluk gösterme yapmıyor');
  K.ok('A: Boşluk kartı gösterdi; kayıt 0', (await kayitSay()) === 0);

  for (const t of ['Space', 'Space', 'Enter', 'Enter', 'Space']) await tus(t);
  await sleep(300);
  K.ok('A: cevap açıkken Boşluk/Enter (5 basış) HİÇBİR ŞEY yapmaz: kayıt sayısı aynı (0), aynı kart, cevap hâlâ açık',
    (await kayitSay()) === 0 && (await ogeId()) === id0 && (await arkaAcik()), { kayit: await kayitlar(), id: await ogeId() });

  await tus('1');
  const k1 = await kayitlar();
  K.ok('A: 1 → tam bir kayıt: Bilmiyordum (bilemedi), gösterilen kart için', k1.length === 1 && k1[0].tur === 'kart' && k1[0].ref === id0 && k1[0].sonuc === 'bilemedi', k1);
  const id1 = await ogeId();
  K.ok('A: sonraki kart geldi, cevap kapalı', id1 !== id0 && !(await arkaAcik()), { id0, id1 });

  await tus('Enter'); // Enter gösterir
  K.ok('A: Enter de kartı gösterir; kayıt hâlâ 1', (await arkaAcik()) && (await kayitSay()) === 1);
  await tus('2');
  const k2 = await kayitlar();
  K.ok('A: 2 → Emin değilim (emin), ikinci kart için', k2.length === 2 && k2[1].ref === id1 && k2[1].sonuc === 'emin', k2);
  const id2 = await ogeId();
  await tus('Space'); await tus('3');
  const k3 = await kayitlar();
  K.ok('A: 3 → Biliyordum (bildi), üçüncü kart için; toplam tam 3 kayıt', k3.length === 3 && k3[2].ref === id2 && k3[2].sonuc === 'bildi', k3);
  const d3 = await s.calistir(`const d=durum(); return d.kelime.map(k=>({id:k.id,kutu:k.kutu,sonraki:k.sonraki}));`);
  const bg = await s.calistir(`return bg()`);
  const kart = (id) => d3.find(k => k.id === id);
  K.ok('A: kayıtlar gerçek sonucu doğurdu (bilemedi→kutu 0; emin→kutu 2, yarın; bildi→kutu 3)',
    kart(id0).kutu === 0 && kart(id1).kutu === 2 && kart(id1).sonraki > bg && kart(id2).kutu === 3, d3);
  const id3 = await ogeId();
  await tus('Space'); await tus('Enter'); await tus('Enter'); await tus('Space');
  K.ok('A: dördüncü kartta da Boşluk+Enter çiftleri yalnız gösterir, kayıt 3 kalır', (await kayitSay()) === 3 && (await ogeId()) === id3 && (await arkaAcik()));

  // ---------- B: odak Göster düğmesinde: Boşluk TEK kez gösterir (çift tetik yok) ----------
  for (const gosterTusu of ['Space', 'Enter']) {
    await ac(tohumDurum({ kartlar: kartlar(3) }));
    await s.calistir(`q('#bosluk-goster').focus(); return document.activeElement.id`);
    await tus(gosterTusu);
    await sleep(350); // keyup / geç tetikler otursun
    K.ok(`B: odak Göster'deyken ${gosterTusu} cevabı TEK kez gösterir (açık kalır, kapanmaz), kayıt 0`, (await arkaAcik()) && (await kayitSay()) === 0, await kayitlar());
    for (const t of ['Space', 'Enter']) await tus(t);
    await sleep(300);
    K.ok(`B: ${gosterTusu} ile gösterdikten sonra Boşluk+Enter yine kayıt üretmez (odak nereye giderse gitsin)`, (await kayitSay()) === 0 && (await arkaAcik()), { kayit: await kayitlar(), odak: await s.calistir(`return document.activeElement.id||document.activeElement.tagName`) });
  }

  // ---------- C: fare ile göster, sonra klavye ----------
  await ac(tohumDurum({ kartlar: kartlar(3) }));
  await s.dokun('#bosluk-goster');
  await sleep(200);
  for (const t of ['Enter', 'Enter', 'Space', 'Space']) await tus(t);
  await sleep(300);
  K.ok('C: Göster fareyle açıldıktan sonra Enter/Boşluk (4 basış) kayıt üretmez', (await kayitSay()) === 0 && (await arkaAcik()), { kayit: await kayitlar(), odak: await s.calistir(`return document.activeElement.id||document.activeElement.tagName`) });
  await tus('3');
  K.ok('C: ardından 3 → bildi kaydı', (await kayitlar()).map(r => r.sonuc).join() === 'bildi', await kayitlar());

  // ---------- D: Çık bağlantısı odaktayken Enter yerel davranışı ----------
  await ac(tohumDurum({ kartlar: kartlar(2) }));
  await s.calistir(`q('#bosluk-cik').focus(); return 1`);
  await tus('Enter');
  await sleep(300);
  K.ok('D: odak "Çık" bağlantısındayken Enter yerel davranışa bırakılır: #bugun\'e gider, kayıt 0', (await s.calistir(`return location.hash`)) === '#bugun' && (await kayitSay()) === 0, await s.calistir(`return location.hash`));

  // ---------- E: şıklı kip (anlam): 1-4 şık seçer, Enter Sonraki ----------
  const sikliKartlar = []; for (let i = 1; i <= 6; i++) sikliKartlar.push(tohumKart(i, { kutu: 1, tr: 'karşılık ' + i, en: 'kelime' + i }));
  await ac(tohumDurum({ kartlar: sikliKartlar, ayarBosluk: { taban: 3, hedef: 10, kip: 'anlam' } }));
  const secenekSay = await s.calistir(`return qa('#bosluk-secenekler button').length`);
  K.ok('E: şıklı kipte 4 şık görünür', secenekSay === 4, secenekSay);
  for (const t of ['Enter', 'Space']) await tus(t);
  K.ok('E: şık seçilmeden Enter/Boşluk kayıt üretmez ve geri bildirim açmaz', (await kayitSay()) === 0 && !(await s.calistir(`return gorunur(q('#bosluk-geribildirim'))`)));
  await tus('5');
  K.ok('E: 5 (şık yok) kayıt üretmez', (await kayitSay()) === 0);
  const eId0 = await ogeId();
  await tus('3');
  const e1 = await kayitlar();
  if (e1.length !== 1) K.dur('E: 3 → üçüncü şık seçilir ve tam 1 kayıt oluşur', e1);
  const siniflar = await s.calistir(`return qa('#bosluk-secenekler button').map(b=>b.className)`);
  const secilenIsaretli = e1[0].sonuc === 'bildi' ? /dogru/.test(siniflar[2]) : /yanlis/.test(siniflar[2]);
  K.ok('E: 3 → 3. şık işlendi: kayıt ilgili öğe için, doğruysa bildi / yanlışsa bilemedi ve 3. şık geri bildirimde işaretli', e1[0].ref === eId0 && ['bildi', 'bilemedi'].includes(e1[0].sonuc) && secilenIsaretli, { e1, siniflar });
  K.ok('E: geri bildirim görünür', await s.calistir(`return gorunur(q('#bosluk-geribildirim'))`));
  await tus('1'); await tus('4');
  K.ok('E: geri bildirim açıkken 1/4 yeni kayıt üretmez', (await kayitSay()) === 1, await kayitlar());
  await tus('Enter');
  K.ok('E: Enter → Sonraki: yeni öğe, geri bildirim kalktı, kayıt 1', (await ogeId()) !== eId0 && !(await s.calistir(`return gorunur(q('#bosluk-geribildirim'))`)) && (await kayitSay()) === 1, { id: await ogeId() });
  await tus('Enter');
  K.ok('E: yeni öğede şık seçmeden Enter kayıt üretmez', (await kayitSay()) === 1);
  const eId1 = await ogeId();
  await tus('4');
  const e2 = await kayitlar();
  K.ok('E: 4 → 4. şık: ikinci kayıt, yeni öğe için', e2.length === 2 && e2[1].ref === eId1, e2);
  K.ok('E: şıklı kipte düğme altı ipucu yok (A1 yalnız klasik kartta)', !(await s.calistir(`return /gün sonra|yarın|bugün tekrar/.test(q('#bosluk-ekran').innerText)`)), await s.calistir(`return q('#bosluk-ekran').innerText`));

  // ---------- F: hata maddesi: 1 Çözdüm, 2 Sonra ----------
  await ac(tohumDurum({ hatalar: [tohumHata(1), tohumHata(2), tohumHata(3)] }));
  const hA = await ogeId();
  K.ok('F: hata maddesi açıldı', (await s.calistir(`return q('#bosluk-ekran').getAttribute('data-oge-tur')`)) === 'hata');
  await tus('Space'); await tus('Enter'); await tus('3');
  K.ok('F: Boşluk/Enter/3 hata maddesinde kayıt üretmez', (await kayitSay()) === 0 && (await ogeId()) === hA);
  await tus('2');
  const hB = await ogeId();
  K.ok('F: 2 → Sonra: kayıt YOK, madde değişti', (await kayitSay()) === 0 && hB !== hA, { hA, hB });
  await tus('1');
  const f1 = await kayitlar();
  const cozulen = await s.calistir(`return durum().hata.filter(h=>h.cozuldu).map(h=>h.id)`);
  K.ok('F: 1 → Çözdüm: tam 1 kayıt (cozdu), gösterilen maddeyi çözer', f1.length === 1 && f1[0].tur === 'hata' && f1[0].ref === hB && f1[0].sonuc === 'cozdu' && cozulen.length === 1 && cozulen[0] === hB, { f1, cozulen });

  // ---------- G: input/textarea/select odaktayken rakamlar yutulmaz ----------
  await ac(tohumDurum({ kartlar: kartlar(3) }));
  await tus('Space');
  if (!(await bekleMi(`gorunur(q('#bosluk-arka'))`, 'cevap açıldı'))) K.dur('G: önkoşul: cevap açık', 'Boşluk tuşu kartı göstermedi');
  await s.calistir(`const ta=document.createElement('textarea'); ta.id='kapi-ta'; const gi=document.createElement('input'); gi.id='kapi-in'; gi.type='text'; const se=document.createElement('select'); se.id='kapi-se'; se.innerHTML='<option>a</option><option>b</option>'; document.body.append(ta,gi,se); ta.focus(); return document.activeElement.id`);
  await tus('1'); await tus('2'); await tus('3');
  const ta = await s.calistir(`return q('#kapi-ta').value`);
  K.ok('G: textarea odaktayken rakamlar metne yazılır ("123"), kayıt üretmez, cevap açık kalır', ta === '123' && (await kayitSay()) === 0 && (await arkaAcik()), { ta, kayit: await kayitlar() });
  await s.calistir(`q('#kapi-in').focus(); return 1`);
  await tus('3'); await tus('1');
  K.ok('G: input odaktayken rakamlar yazılır ("31"), kayıt yok', (await s.calistir(`return q('#kapi-in').value`)) === '31' && (await kayitSay()) === 0);
  await s.calistir(`q('#kapi-se').focus(); return 1`);
  await tus('1'); await tus('2'); await tus('3');
  K.ok('G: select odaktayken rakamlar kayıt üretmez', (await kayitSay()) === 0 && (await arkaAcik()), await kayitlar());
  await s.calistir(`document.activeElement.blur(); return 1`);
  await tus('3');
  K.ok('G: odak alanlardan çıkınca işleyici yine çalışır: 3 → bildi kaydı', (await kayitlar()).map(r => r.sonuc).join() === 'bildi', await kayitlar());

  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (tarayici) await tarayici.kapat(); sunucu.kapat(); });
