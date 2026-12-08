// KAPI NB3: Hata defteri akışı, gerçek headless Chrome. goal-prompt-e bölüm 9 NB3, E5, E7.
// Denetlenen (390×844, saat 2026-12-08 taklit, GERÇEK dokunuşlar, dolu konulu banka + 9 kayıtlık hata durumu, 8 açık):
//   #hata-adim toplam açık sayıyı ve en çok hata yapılan konuyu söyler; #hata-konular satırları açık sayısına göre sıralı ("N açık" + neden adları);
//   "Bu konudan çöz" → #soru?konu=… ve #sbf-konu önceden seçili, başlatılan test YALNIZ o konudan; konusuz bankada #sb-konu-yok "Bu konuda soru yok" der, "Testi başlat" yine çalışır;
//   .hata-tekrar-coz yalnız sbh- kayıtlarında (3 tane); dokununca #soru-modu?soru=<id> ve #sm-soru o soruyu gösterir; bankada olmayan soru için çökme yok (ileti + çıkış yolu);
//   "Kayıtları göster" kayıtları o konuya süzer, × tam listeyi geri getirir; açık hata yokken ya da hepsi çözülmüşken "Açık hata yok" + Soru çöz bağlantısı (#soru);
//   söz kapısı: satırlardaki açık sayıları Logic.hataOzet çıktısından gelir (yama).
// Çalıştır: node test/gate-nb3-hata-akis.mjs
// VARSAYIM: konu satırında düğmeler "Bu konudan çöz" ve "Kayıtları göster"; tekrar düğmesi "Soruyu tekrar çöz" (.hata-tekrar-coz); süzgeci kaldıran düğmenin metni "×" (aria-label içerebilir).
import { kur, NF, sleep, tikla, alanDoldur, detayAc, ac, git, gorunurMu, gorunurMetin, metinleDokun, dugmeVar, satirDugmesi, yamala, durumOku } from './netlik-yardimci.mjs';
import { kontrolYarat } from './chrome-yardimci.mjs';

const K = kontrolYarat('NB3 Hata defteri: Şimdi kartı, konu satırları, konudan çöz, tekrar çöz, süzgeç');
let o = null;
const norm = (t) => String(t || '').replace(/\s+/g, ' ').trim();
const durumHata = (hata) => NF.durumIskelet({ hata });
const konuSegmentleri = (metin) => { // konu adlarının metindeki sırası ve aralarındaki parçalar
  const poz = NF.NB3_SIRA.map((k) => ({ k, i: metin.indexOf(k) }));
  const sirali = poz.slice().sort((a, b) => a.i - b.i);
  return { poz, sirali, seg: Object.fromEntries(sirali.map((p, n) => [p.k, p.i < 0 ? '' : metin.slice(p.i, n + 1 < sirali.length ? sirali[n + 1].i : metin.length)])) };
};
await K.calistir(async () => {
  o = await kur();
  const s = o.s;
  const banka = NF.bankaDolu({ konulu: true });
  await ac(o, { durum: durumHata(NF.hataNB3()), banka, hash: '#hata' });

  // ---- Şimdi kartı ve konu satırları ----
  if (!(await gorunurMu(s, '#hata-adim'))) K.dur('#hata-adim görünür değil: özellik henüz yazılmadı (Hata defteri "Şimdi" kartı)');
  const adim = await gorunurMetin(s, '#hata-adim');
  K.ok('#hata-adim toplam açık hata sayısını söyler (' + NF.NB3_TOPLAM_ACIK + ')', NF.sayiVar(adim, NF.NB3_TOPLAM_ACIK) && /açık/i.test(adim), adim);
  K.ok('#hata-adim en çok hata yapılan konuyu söyler (Tenses)', /Tenses/.test(adim), adim);
  if (!(await gorunurMu(s, '#hata-konular'))) K.dur('#hata-konular görünür değil: özellik henüz yazılmadı (konu satırları)');
  const kt = norm(await s.calistir(`return q('#hata-konular').innerText`));
  const sg = konuSegmentleri(kt);
  K.ok('beş konu satırının hepsi var', sg.poz.every((p) => p.i >= 0), kt);
  K.ok('satır sırası: açık sayısı azalan, eşitte konu adı (' + NF.NB3_SIRA.join(' > ') + ')', sg.poz.every((p, n) => n === 0 || p.i > sg.poz[n - 1].i), sg.poz);
  NF.NB3_SIRA.forEach((k) => K.ok(`"${k}" satırı "${NF.NB3_ACIK[k]} açık" der`, new RegExp('(^|[^\\d])' + NF.NB3_ACIK[k] + '\\s*açık').test(sg.seg[k]), sg.seg[k]));
  K.ok('Tenses satırında neden adları (Bilgi eksiği, Dikkat hatası)', /Bilgi eksiği/.test(sg.seg['Tenses']) && /Dikkat hatası/.test(sg.seg['Tenses']), sg.seg['Tenses']);
  K.ok('boş konulu kayıt "Konu belirtilmemiş" satırında', /Konu belirtilmemiş/.test(kt), kt);

  // ---- tekrar çöz ----
  const tekrar = await s.calistir(NF.ARAC + `return qa('.hata-tekrar-coz').filter(gor).length;`);
  K.ok('.hata-tekrar-coz yalnız sbh- kayıtlarında: 3 görünür (elle girilen 6 kayıtta yok)', tekrar === 3, tekrar);

  // ---- Kayıtları göster / × ----
  const sayiSatir = () => s.calistir(NF.ARAC + NF.ALAN_BUL_JS + `return kayitSatirlari().length;`);
  const tam = await sayiSatir();
  K.ok('süzgeçsiz kayıt listesi 8 açık kaydı gösterir', tam === 8, tam);
  await satirDugmesi(s, '#hata-konular', 'Tenses', 'Kayıtları göster');
  const sf = await sayiSatir();
  K.ok('"Kayıtları göster" yalnız Tenses kayıtlarını bırakır (3 açık)', sf === 3, sf);
  const dm = await dugmeVar(s, '#ana', '×');
  K.ok('süzgeci kaldıran "×" düğmesi görünür', dm.var, dm);
  if (dm.var) { await metinleDokun(s, '#ana', '×'); const sg2 = await sayiSatir(); K.ok('× tam listeyi geri getirir (8)', sg2 === 8, sg2); }

  // ---- Bu konudan çöz ----
  await satirDugmesi(s, '#hata-konular', 'Tenses', 'Bu konudan çöz'); await sleep(500);
  const h1 = await s.calistir(`return decodeURIComponent(location.hash)`);
  K.ok('"Bu konudan çöz" #soru?konu=Tenses adresine götürür', /^#soru\?konu=tenses$/i.test(h1), h1);
  const onSecili = await s.calistir(`const e=q('#sbf-konu'); return e?e.value:null;`);
  K.ok('#sbf-konu önceden seçili (Tenses)', typeof onSecili === 'string' && onSecili.trim().toLowerCase() === 'tenses', onSecili);
  if (await s.calistir(`return !!q('#sc-test') && !gorunur(q('#sb-test-baslat'))`)) { await tikla(s, '#sc-test'); await sleep(300); }
  await alanDoldur(s, '#sbf-sayi', 12); await alanDoldur(s, '#sbf-kip', 'ekran-sinav'); await alanDoldur(s, '#sbf-sure', 0);
  await detayAc(s, '#sb-test-baslat'); await tikla(s, '#sb-test-baslat');
  await s.bekle(`q('#st-liste') && qa('.st-soru').length>0`, { ms: 10000, ad: 'konu testi başladı' });
  const konular = await s.calistir(`const d=window.__soru.depo; const o=await d.al('meta','oturum'); const t=await d.al('testler',o.testId); const k=[]; for(const id of t.sorular){ const x=await d.al('sorular',id); k.push((x.konu||'').trim().toLowerCase()); } return k;`);
  K.ok('başlatılan test YALNIZ Tenses sorularından (' + konular.length + ' soru)', konular.length > 0 && konular.every((x) => x === 'tenses'), konular);

  // ---- bankada konu yok ----
  await ac(o, { durum: durumHata(NF.hataNB3()), banka: NF.bankaDolu({ konulu: false }), hash: '#soru?konu=Tenses' });
  const kyok = await gorunurMetin(s, '#sb-konu-yok');
  K.ok('bankada o konu yokken #sb-konu-yok "Bu konuda soru yok" der', kyok && /Bu konuda soru yok/.test(kyok), kyok);
  if (await s.calistir(`return !!q('#sc-test') && !gorunur(q('#sb-test-baslat'))`)) { await tikla(s, '#sc-test'); await sleep(300); }
  await alanDoldur(s, '#sbf-sayi', 10); await alanDoldur(s, '#sbf-kip', 'ekran-sinav'); await alanDoldur(s, '#sbf-sure', 0);
  await detayAc(s, '#sb-test-baslat'); await tikla(s, '#sb-test-baslat');
  await s.bekle(`q('#st-liste') && qa('.st-soru').length>0`, { ms: 10000, ad: 'konusuz bankada "Testi başlat" çalıştı' }).then(() => K.ok('"Testi başlat" konu bulunamayınca da çalışır (tüm sorulardan)', true), () => K.ok('"Testi başlat" konu bulunamayınca da çalışır (tüm sorulardan)', false));

  // ---- soruyu tekrar çöz ----
  await ac(o, { durum: durumHata(NF.hataNB3()), banka, hash: '#hata' });
  const hn0 = s.hatalar.length;
  await satirDugmesi(s, '#ana', 'Sentetik sinav 1 #6', '.hata-tekrar-coz', { css: true }); await sleep(600);
  const h2 = await s.calistir(`return decodeURIComponent(location.hash)`);
  K.ok('tekrar çöz #soru-modu?soru=S1:6 adresine götürür', /^#soru-modu\?soru=S1:6$/.test(h2), h2);
  await s.bekle(`q('#sm-soru')`, { ms: 6000, ad: '#sm-soru' }).catch(() => K.dur('#sm-soru görünmedi: Soru modu açılmadı', h2));
  const smt = await gorunurMetin(s, '#sm-soru');
  K.ok('#sm-soru o soruyu gösterir ("Sentetik soru 6:")', /Sentetik soru 6:/.test(smt || ''), smt);
  // ---- bankada olmayan soru ----
  await git(o, '#hata');
  await satirDugmesi(s, '#ana', 'Eski sinav #3', '.hata-tekrar-coz', { css: true }); await sleep(700);
  const yeniHata = s.hatalar.slice(hn0);
  K.ok('bankada olmayan soru için istisna/konsol hatası YOK', yeniHata.length === 0, yeniHata);
  const mesaj = await gorunurMetin(s, '#ana');
  K.ok('bankada olmayan soru için anlaşılır ileti', /bulunamadı|silinmiş|bankada yok|artık yok|yok/i.test(mesaj || ''), mesaj && mesaj.slice(0, 200));
  const cikis = await s.calistir(NF.ARAC + `return tiklar(document).some(e=>/^(Çık|Geri|Hata defteri|Soru çöz|Tamam|Kapat|Hata defterine dön)/.test(norm(e.textContent))||/^#(hata|soru)$/.test(e.getAttribute('href')||''));`);
  K.ok('çıkış yolu var (Çık / Geri / Hata defteri / Soru çöz bağlantısı)', cikis === true);

  // ---- boş ve hepsi çözülmüş ----
  const cozulmus = NF.hataNB3().map((x) => Object.assign({}, x, { cozuldu: true }));
  for (const [ad, hata] of [['hiç kayıt yok', []], ['hepsi çözülmüş', cozulmus]]) {
    await ac(o, { durum: durumHata(hata), banka, hash: '#hata' });
    if (!(await gorunurMu(s, '#hata-adim'))) K.dur('#hata-adim [' + ad + '] görünür değil');
    const t = await gorunurMetin(s, '#hata-adim');
    K.ok(`[${ad}] "Açık hata yok" yazar`, /Açık hata yok/.test(t), t);
    K.ok(`[${ad}] Soru çöz bağlantısı (#soru) var`, await s.calistir(NF.ARAC + `return qa('a[href="#soru"], a[href$="#soru"]',q('#hata-adim')).some(gor)`), t);
  }

  // ---- söz kapısı ----
  await ac(o, { durum: durumHata(NF.hataNB3()), banka, hash: '#hata' });
  const y = await yamala(s, ['hataOzet']);
  K.ok('Logic.hataOzet var (yama uygulandı)', y.hataOzet === true, y);
  await git(o, '#ayar'); await git(o, '#hata');
  const kp = norm(await s.calistir(`return q('#hata-konular').innerText`));
  const gp = konuSegmentleri(kp).seg['Tenses'];
  K.ok('SÖZ KAPISI: konu satırı açık sayısı Logic.hataOzet çıktısından (yama +100: Tenses "103 açık")', /103\s*açık/.test(gp), gp);
  K.ok('konsol hatası/istisna yok (tüm koşu, bilinçli bankada-olmayan-soru hariç)', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
