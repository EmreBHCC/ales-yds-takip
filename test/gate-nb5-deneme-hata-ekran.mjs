// KAPI NB5: Deneme ve Hata defteri ilk ekranı, gerçek headless Chrome. goal-prompt-e bölüm 9 NB5, E4, E5.
// Denetlenen (390×844 ve 360×640, saat 2026-12-08 taklit): Deneme (boş / 6 deneme) ve Hata (boş / 9 kayıt) ilk 844 px'inde #deneme-adim / #hata-adim görünür, görünür .ana en çok 1,
//   yatay taşma 0, yeni düğme/bağlantı/özet >= 48 px; bozuk `sinav` anahtarlı kayıt Deneme ekranını BOŞ BIRAKMAZ (ekran çizilir, konsol hatası yok, #deneme-adim görünür);
//   mevcut davranış korunur: `node test/ui-smoke.mjs` 40/40 geçer.
// Çalıştır: node test/gate-nb5-deneme-hata-ekran.mjs
// VARSAYIM: dokunma taraması yalnız yeni öğelerdir: #deneme-adim, #hata-adim, #hata-konular içindeki düğme/bağlantı ve #deneme-ekle-detay, #hata-ekle-detay özetleri.
import { spawnSync } from 'node:child_process';
import { kur, NF, fx, sleep, ac, gorunurMu } from './netlik-yardimci.mjs';
import { kontrolYarat } from './chrome-yardimci.mjs';

const K = kontrolYarat('NB5 Deneme ve Hata defteri: ilk ekran, bozuk kayıt, ui-smoke');
let o = null;
const H = NF.hedefOku();
const DOKUNMA = NF.ARAC + `const l=[...qa('#deneme-adim button, #deneme-adim a, #deneme-hataya, #hata-adim button, #hata-adim a, #hata-konular button, #hata-konular a'), ...qa('#deneme-ekle-detay > summary, #hata-ekle-detay > summary')].filter(gor); const k=[]; l.forEach(e=>{ const b=e.getBoundingClientRect(); if(b.width<47.99||b.height<47.99) k.push({sec:(e.id||e.tagName)+':'+norm(e.textContent).slice(0,20), w:Math.round(b.width), h:Math.round(b.height)}); }); return {sayi:l.length, kucukler:k};`;
const TASMA = `return {g:document.documentElement.scrollWidth, b:document.body.scrollWidth, i:window.innerWidth};`;
const durumlar = () => {
  const bos = NF.durumIskelet();
  const bd = fx.bugunDurum();
  const bozuk = NF.durumIskelet({ deneme: [{ id: 'z1', tarih: '2026-12-02', sinav: 'foo', soru: 10, dogru: 5, not: '' }, { id: 'z2', tarih: '2026-12-04', sinav: 'yds', soru: 80, dogru: 50, not: '' }] });
  return { bos, dolu: bd, bozuk, hata9: NF.durumIskelet({ hata: NF.hataNB3() }) };
};
await K.calistir(async () => {
  // ---- eski davranış: ui-smoke ----
  const r = spawnSync(process.execPath, ['test/ui-smoke.mjs'], { cwd: NF.KOK, encoding: 'utf8', timeout: 240000 });
  const cikti = (r.stdout || '') + (r.stderr || '');
  K.ok('ui-smoke 40/40 geçer (çıkış 0)', r.status === 0 && /40\/40 geçti/.test(cikti), cikti.split(/\r?\n/).filter((l) => /FAIL|geçti/.test(l)).slice(0, 6));
  o = await kur();
  const s = o.s, D = durumlar();
  for (const [g, y] of [[390, 844], [360, 640]]) {
    const ek = `[${g}×${y}]`;
    await s.boyut(g, y, true); await s.medya({ tema: 'light', azalt: false });
    for (const [ad, durum, hash, adim] of [['Deneme boş', D.bos, '#deneme', '#deneme-adim'], ['Deneme 6 kayıt', D.dolu, '#deneme', '#deneme-adim'], ['Hata boş', D.bos, '#hata', '#hata-adim'], ['Hata 9 kayıt', D.hata9, '#hata', '#hata-adim']]) {
      await ac(o, { durum, hash });
      if (!(await gorunurMu(s, adim))) K.dur(`${ek} ${ad}: ${adim} görünür değil: özellik henüz yazılmadı`);
      const e = await s.calistir(NF.ILK_EKRAN_JS);
      K.ok(`${ek} ${ad}: ilk 844 px'te ${adim} görünür ([data-adim] >= 1)`, e.adim >= 1, e);
      K.ok(`${ek} ${ad}: ilk ekranda görünür .ana <= 1 (şimdi ${e.ana})`, e.ana <= 1, e);
      const t = await s.calistir(TASMA); K.ok(`${ek} ${ad}: yatay taşma ${H.TASMA_PX}`, t.g - t.i <= H.TASMA_PX && t.b - t.i <= H.TASMA_PX, t);
      const d = await s.calistir(DOKUNMA);
      K.ok(`${ek} ${ad}: yeni düğme/bağlantı/özet >= ${H.DOKUNMA_PX} px (${d.sayi} öğe)`, d.sayi >= 1 && d.kucukler.length === 0, d);
    }
  }
  // ---- bozuk sinav anahtarı ----
  await s.boyut(390, 844, true);
  const hn = s.hatalar.length;
  await ac(o, { durum: D.bozuk, hash: '#deneme' });
  const bz = await s.calistir(NF.ARAC + `return {adim:gor(q('#deneme-adim')), kok:q('#ana').children.length, baslik:!!qa('h2',q('#ana')).find(gor), metin:norm(q('#ana').innerText).slice(0,120)};`);
  K.ok('bozuk `sinav` kayıtlı durumda Deneme ekranı çizilir (boş değil)', bz.kok > 0 && bz.baslik, bz);
  K.ok('bozuk `sinav` kayıtlı durumda #deneme-adim görünür', bz.adim === true, bz);
  K.ok('bozuk `sinav` kayıtlı durumda konsol hatası/istisna yok', s.hatalar.length === hn, s.hatalar.slice(hn));
  K.ok('konsol hatası/istisna yok (tüm koşu)', s.hatalar.length === 0, s.hatalar);

}, async () => { if (o) await o.kapat(); });
