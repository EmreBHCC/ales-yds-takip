// KAPI NB7: rota ve bağlar, gerçek headless Chrome. goal-prompt-e bölüm 9 NB7, E6, E7.
// Denetlenen (390×844, saat 2026-12-08 taklit, GERÇEK dokunuşlar): Konular ekranında hata kaydı olan her konunun satırında `.konu-hata-rozet` ("N açık hata"), açık hatası olmayan konuda rozet YOK;
//   rozete dokunmak #hata?konu=<konu> açar ve liste yalnız o konunun açık kayıtlarını gösterir; geri düğmesi (history.back) Konular sekmesine döner;
//   parametreli adreslerde rota/sekme doğru: #bosluk(?x=1), #soru-modu(?soru=…), #soru-test, #soru-kart, #soru-pdf, #ayar; bilinmeyen ad Bugün'e düşer; bozuk %-kodlama çökmez.
// Çalıştır: node test/gate-nb7-rota.mjs
// VARSAYIM: rozet metni "N açık hata" ve Konular listesindeki konu adıyla eşleşen satırdadır; #soru-pdf ekranı #pdf-sayfa taşır; sekme çubuğu yalnız sekme rotalarında görünür (aria-current="page").
import { kur, NF, sleep, tikla, ac, git, gorunurMu, gorunurMetin } from './netlik-yardimci.mjs';
import { kontrolYarat } from './chrome-yardimci.mjs';

const K = kontrolYarat('NB7 Rota ve bağlar: Konular rozeti, parametreli adresler, geri');
let o = null;
const norm = (t) => String(t || '').replace(/\s+/g, ' ').trim();
const hashAl = (s) => s.calistir(`return location.hash`);
const aktifSekme = (s) => s.calistir(`const a=q('#nav [aria-current="page"]'); return a?a.textContent.trim():null;`);
await K.calistir(async () => {
  o = await kur();
  const s = o.s, banka = NF.bankaDolu({ konulu: true }), durum = NF.durumIskelet({ hata: NF.hataNB3() });

  // ---- Konular rozeti ----
  await ac(o, { durum, banka, hash: '#konu' });
  const rozetler = await s.calistir(NF.ARAC + `return qa('.konu-hata-rozet').filter(gor).map(r=>{ let p=r.parentElement; while(p&&!p.classList.contains('konu')) p=p.parentElement; const ad=p&&p.querySelector('.ad'); return {konu:ad?norm(ad.textContent):null, metin:norm(r.textContent)}; });`);
  if (!rozetler.length) K.dur('Konular ekranında .konu-hata-rozet yok: özellik henüz yazılmadı');
  for (const [konu, n] of Object.entries(NF.NB7_ROZET)) {
    const r = rozetler.find((x) => x.konu === konu);
    K.ok(`"${konu}" satırında rozet: "${n} açık hata"`, !!r && new RegExp('(^|[^\\d])' + n + '\\s*açık hata').test(r.metin), { r, rozetler });
  }
  K.ok('açık hatası olmayan konularda rozet YOK (toplam rozet = ' + Object.keys(NF.NB7_ROZET).length + ')', rozetler.length === Object.keys(NF.NB7_ROZET).length, rozetler);
  K.ok('"Konu belirtilmemiş" kaydı Konular listesinde rozet doğurmaz (listede böyle konu yok)', !rozetler.some((x) => x.konu === 'Konu belirtilmemiş' || x.konu === null), rozetler);

  // ---- rozete dokun, hata listesi ve geri ----
  await s.calistir(NF.ARAC + `const r=qa('.konu-hata-rozet').filter(gor).find(x=>{ let p=x.parentElement; while(p&&!p.classList.contains('konu')) p=p.parentElement; return p&&norm(p.querySelector('.ad').textContent)==='Tenses'; }); r.setAttribute('data-kapi-rozet2','1'); return true;`);
  await tikla(s, '[data-kapi-rozet2]'); await sleep(500);
  const h1 = decodeURIComponent(await hashAl(s));
  K.ok('rozet #hata?konu=Tenses adresini açar', /^#hata\?konu=tenses$/i.test(h1), h1);
  K.ok('sekme çubuğunda Hata defteri etkin', (await aktifSekme(s)) === 'Hata defteri', await aktifSekme(s));
  const satirlar = await s.calistir(NF.ARAC + `return kayitSatirlari().map(e=>norm(e.textContent));`);
  K.ok('liste yalnız Tenses açık kayıtlarını gösterir (3 kayıt, hepsi Tenses)', satirlar.length === 3 && satirlar.every((t) => /tenses/i.test(t)), satirlar);
  await s.calistir(`history.back(); return true;`); await sleep(500);
  K.ok('geri düğmesi Konular sekmesine döner (#konu)', (await hashAl(s)) === '#konu' && (await aktifSekme(s)) === 'Konular', { h: await hashAl(s), sekme: await aktifSekme(s) });

  // ---- parametreli rotalar ----
  const rotalar = [
    ['#bosluk', '#bosluk-ekran'], ['#bosluk?x=1', '#bosluk-ekran'],
    ['#soru-modu', '#sm-ekran'], ['#soru-modu?soru=S1:6', '#sm-ekran'], ['#soru-test', '#st-ekran'], ['#soru-kart', '#sk-ekran'], ['#soru-pdf', '#pdf-sayfa']
  ];
  for (const [h, sec] of rotalar) {
    await git(o, '#bugun'); await git(o, h); await s.bekle(`q(${JSON.stringify(sec)})`, { ms: 5000, ad: sec }).catch(() => { });
    K.ok(`${h} → ${sec} çizilir`, await s.calistir(`return !!q(${JSON.stringify(sec)})`), { hash: await hashAl(s), ana: (await gorunurMetin(s, 'body') || '').slice(0, 80) });
  }
  await git(o, '#soru-modu?soru=S1:6');
  K.ok('#soru-modu?soru=S1:6 o soruyu açar (#sm-soru "Sentetik soru 6:")', /Sentetik soru 6:/.test(await gorunurMetin(s, '#sm-soru') || ''), await gorunurMetin(s, '#sm-soru'));
  await git(o, '#ayar');
  K.ok('#ayar Ayarlar sekmesini açar', (await aktifSekme(s)) === 'Ayarlar', await aktifSekme(s));
  await git(o, '#hata?konu=Relative%20clauses');
  K.ok('#hata?konu=… Hata defteri sekmesini açar', (await aktifSekme(s)) === 'Hata defteri', await aktifSekme(s));
  await git(o, '#bilinmeyen-rota');
  K.ok('bilinmeyen rota Bugün sekmesine düşer', (await aktifSekme(s)) === 'Bugün', await aktifSekme(s));
  const hn = s.hatalar.length;
  await git(o, '#hata?konu=%E0%A4%A');
  K.ok('bozuk %-kodlu adres uygulamayı çökertmez (Hata defteri açık, konsol hatası yok)', (await aktifSekme(s)) === 'Hata defteri' && s.hatalar.length === hn, { sekme: await aktifSekme(s), hatalar: s.hatalar.slice(hn) });

  // ---- geri: parametreli hata rotasından ----
  await git(o, '#bugun'); await git(o, '#hata'); await git(o, '#hata?konu=Tenses');
  await s.calistir(`history.back(); return true;`); await sleep(400);
  K.ok('parametreli Hata rotasından geri: #hata (Hata defteri)', (await hashAl(s)) === '#hata' && (await aktifSekme(s)) === 'Hata defteri', { h: await hashAl(s), sekme: await aktifSekme(s) });
  await s.calistir(`history.back(); return true;`); await sleep(400);
  K.ok('bir geri daha: Bugün', (await aktifSekme(s)) === 'Bugün', await aktifSekme(s));
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
