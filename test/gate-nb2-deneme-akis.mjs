// KAPI NB2: Deneme ekranı akışı, gerçek headless Chrome. goal-prompt-e bölüm 9 NB2, E4.
// Denetlenen (390×844, saat 2026-12-08 taklit, GERÇEK dokunuşlar): boş durumda "İlk denemen baz çizgin" ve açık form (#deneme-ekle-detay); deneme sonrası form kapalı;
//   YDS 80/46 (57,5) ve 80/52 (65) ile ALES 50 soru 30 doğru 8 yanlış (net 28) kaydı sonrası #deneme-sonuc sayıları (değer, önceki, fark, son 3 ortalaması, hedefe kalan) BAĞIMSIZ beklentilerle eşleşir;
//   #deneme-hataya yalnız ALES ve yanlış > 0 iken görünür ve Hata formunu (#hata-ekle-detay) ALES + deneme tarihiyle açar;
//   #deneme-adim üç durumda (ilk / bekle 3 gün / zamanı geldi 7 ve 12 gün) doğru cümleyi söyler; "Test çöz" ve "Sonucu gir" HER durumda görünür ve etkindir;
//   söz kapısı: ekrandaki sayılar Logic.denemeSonuc ve Logic.denemeOnerisi çıktısından gelir (yama).
// Çalıştır: node test/gate-nb2-deneme-akis.mjs
// VARSAYIM: formdaki alanlar etiket metniyle bulunur (Tarih, Sınav, Soru sayısı, Doğru, Yanlış); kaydet düğmesi "Kaydet"; cümleler "Son deneme N gün önce, sıradaki ~M gün sonra" ve "Son denemenin üstünden N gün oldu" (E4).
import { kur, NF, fx, sleep, tikla, ac, git, gorunurMu, gorunurMetin, metinleDokun, dugmeVar, yamala, durumOku, etiketDoldur, etiketDegeri } from './netlik-yardimci.mjs';
import { kontrolYarat } from './chrome-yardimci.mjs';

const K = kontrolYarat('NB2 Deneme: ne yapacağım, sonuç kartı, hataya bağ, öneri cümleleri');
let o = null;
const tarihGeri = (n) => fx.gunEkle(fx.BUGUN, -n);
async function ekle(s, { sinav, soru, dogru, yanlis, tarih }) {
  await etiketDoldur(s, '#deneme-ekle-detay', 'Sınav', sinav);
  if (soru !== undefined) await etiketDoldur(s, '#deneme-ekle-detay', 'Soru sayısı', soru);
  await etiketDoldur(s, '#deneme-ekle-detay', 'Doğru', dogru);
  if (yanlis !== undefined) await etiketDoldur(s, '#deneme-ekle-detay', 'Yanlış', yanlis);
  await etiketDoldur(s, '#deneme-ekle-detay', 'Tarih', tarih);
  await metinleDokun(s, '#deneme-ekle-detay', 'Kaydet'); await sleep(400);
}
await K.calistir(async () => {
  o = await kur();
  const s = o.s;

  // ---- boş durum ----
  await ac(o, { durum: NF.durumIskelet(), hash: '#deneme' });
  if (!(await gorunurMu(s, '#deneme-adim'))) K.dur('#deneme-adim görünür değil: özellik henüz yazılmadı (Deneme "sıradaki adım" kartı)');
  const bosMetin = await gorunurMetin(s, '#ana');
  K.ok('boş durumda "İlk denemen baz çizgin" yazar', /İlk denemen baz çizgin/.test(bosMetin), bosMetin.slice(0, 200));
  K.ok('boş durumda #deneme-ekle-detay AÇIK ve form alanları görünür', await s.calistir(`const d=q('#deneme-ekle-detay'); return !!d && d.tagName==='DETAILS' && d.open && gorunur(q('button.ana',d));`));

  // ---- üç deneme ----
  await ekle(s, { sinav: 'yds', soru: 80, dogru: 46, tarih: tarihGeri(3) });
  K.ok('ilk denemeden sonra form KAPALI', await s.calistir(`const d=q('#deneme-ekle-detay'); return !!d && !d.open;`));
  K.ok('ilk denemeden sonra #deneme-sonuc görünür', await gorunurMu(s, '#deneme-sonuc'));
  let m = await gorunurMetin(s, '#deneme-sonuc');
  K.ok('ilk deneme: değer 57,5 sonuç kartında görünür', NF.sayiVar(m, 57.5), m);
  await ekle(s, { sinav: 'yds', soru: 80, dogru: 52, tarih: tarihGeri(2) });
  m = await gorunurMetin(s, '#deneme-sonuc');
  const bek = NF.sozEslesme(m, [65, 57.5, 7.5, 61.25, 15]);
  K.ok('ikinci deneme: değer 65, önceki 57,5, fark 7,5, son 3 ort. 61,25, hedefe 15 kalan sonuç kartında', bek.ok, { eksik: bek.eksik, metin: m });
  K.ok('YDS sonuçta #deneme-hataya YOK', !(await gorunurMu(s, '#deneme-hataya')));
  await ekle(s, { sinav: 'ales-sayisal', soru: 50, dogru: 30, yanlis: 8, tarih: tarihGeri(1) });
  m = await gorunurMetin(s, '#deneme-sonuc');
  K.ok('ALES kaydı: net 28 sonuç kartında', NF.sayiVar(m, 28), m);
  K.ok('ALES kaydında yanlış > 0: #deneme-hataya görünür', await gorunurMu(s, '#deneme-hataya'));
  const dd = await durumOku(s);
  K.ok('üç kayıt durumda', dd.deneme.length === 3, dd.deneme);

  // ---- hataya bağ ----
  await tikla(s, '#deneme-hataya'); await sleep(500);
  K.ok('#deneme-hataya Hata sekmesine götürür', (await s.calistir(`return location.hash`)).split('?')[0] === '#hata', await s.calistir(`return location.hash`));
  K.ok('Hata ekle formu (#hata-ekle-detay) AÇIK', await s.calistir(`const d=q('#hata-ekle-detay'); return !!d&&d.tagName==='DETAILS'&&d.open;`));
  K.ok('Alan = ALES, Tarih = deneme tarihi', (await etiketDegeri(s, '#hata-ekle-detay', 'Alan')) === 'ales' && (await etiketDegeri(s, '#hata-ekle-detay', 'Tarih')) === tarihGeri(1), { alan: await etiketDegeri(s, '#hata-ekle-detay', 'Alan'), tarih: await etiketDegeri(s, '#hata-ekle-detay', 'Tarih') });

  // ---- #deneme-adim durumları ve çıkış yolları ----
  const durumlar = [
    { gun: null, ad: 'ilk', re: [/İlk denemen baz çizgin/] },
    { gun: 3, ad: 'bekle (3 gün)', re: [/Son deneme\s+3\s+gün önce/, /sıradaki\s*~\s*4\s+gün sonra/] },
    { gun: 7, ad: 'zamanı geldi (7 gün)', re: [/Son denemenin üstünden\s+7\s+gün oldu/] },
    { gun: 12, ad: 'zamanı geldi (12 gün)', re: [/Son denemenin üstünden\s+12\s+gün oldu/] }
  ];
  for (const d of durumlar) {
    await ac(o, { durum: NF.denemeDurumu(d.gun), hash: '#deneme' });
    const t = await gorunurMetin(s, '#deneme-adim');
    d.re.forEach((r) => K.ok(`#deneme-adim [${d.ad}] ${r}`, r.test(t), t));
    for (const dg of ['Test çöz', 'Sonucu gir']) {
      const v = await dugmeVar(s, '#deneme-adim', dg);
      K.ok(`[${d.ad}] "${dg}" görünür ve etkin`, v.var && !v.devreDisi, v);
    }
  }
  // ---- Sonucu gir / Test çöz ----
  await ac(o, { durum: NF.denemeDurumu(3), hash: '#deneme' });
  K.ok('deneme varken #deneme-ekle-detay KAPALI', await s.calistir(`const d=q('#deneme-ekle-detay'); return !!d&&!d.open;`));
  await metinleDokun(s, '#deneme-adim', 'Sonucu gir');
  K.ok('"Sonucu gir" formu açar ve görünür yapar', await s.calistir(NF.ARAC + `const d=q('#deneme-ekle-detay'); return !!d&&d.open&&gor(q('button.ana',d));`));
  await metinleDokun(s, '#deneme-adim', 'Test çöz'); await sleep(400);
  K.ok('"Test çöz" Soru çöz sekmesine götürür', (await s.calistir(`return location.hash`)).split('?')[0] === '#soru', await s.calistir(`return location.hash`));

  // ---- söz kapısı: sayılar fonksiyondan ----
  await ac(o, { durum: NF.denemeDurumu(3), hash: '#deneme' });
  const y1 = await yamala(s, ['denemeOnerisi', 'denemeSonuc']);
  K.ok('Logic.denemeOnerisi ve Logic.denemeSonuc var (yama uygulandı)', y1.denemeOnerisi === true && y1.denemeSonuc === true, y1);
  await git(o, '#ayar'); await git(o, '#deneme');
  const tp = await gorunurMetin(s, '#deneme-adim');
  K.ok('SÖZ KAPISI: #deneme-adim sayıları Logic.denemeOnerisi çıktısından (yama +40: "43 gün önce", "~44 gün sonra")', /43\s+gün önce/.test(tp) && /~\s*44\s+gün sonra/.test(tp), tp);
  await ekle(s, { sinav: 'yds', soru: 80, dogru: 40, tarih: tarihGeri(1) });
  const ts = await gorunurMetin(s, '#deneme-sonuc');
  K.ok('SÖZ KAPISI: #deneme-sonuc değeri Logic.denemeSonuc çıktısından (yama +100: 50 + 100 = 150)', NF.sayiVar(ts, 150), ts);
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
