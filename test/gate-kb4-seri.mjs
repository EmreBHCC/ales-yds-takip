// KAPI KB4: seri vitrini, gerçek headless Chrome, saat taklidi CDP ile (ürün koduna bayrak yok). goal-prompt-ab "B2", "VİTRİNLER 3", bölüm 9 KB4.
// Senaryolar (390×844):
//   1. 28 gün, her haftada yalnız bir gün boş, bugün Paz 2026-12-06 → seri sürer: ekranda 24 ve "dinlenme günün: kullanıldı".
//   2. Bu hafta henüz boş gün yok (yalnız önceki haftada 1 boş) → "dinlenme günün: var".
//   3. Bugün Pzt 2026-12-07, henüz çalışılmadı, dün (Paz) çalışıldı → seri sürer (24), yeni haftada hak "var".
//   4. Bir haftada iki gün boş (Pzt-Sal), bugün Çar 2026-12-09 → seri kırılır (0): ekranda "Toplam 24 gün çalıştın"; "Seri bitti" YOK.
// Çalıştır: node test/gate-kb4-seri.mjs
// VARSAYIM: Seri kartı Bugün'de görünür (details içinde değil); metin "dinlenme günün" + "var"/"kullanıldı" (aynı öğede, aralarında ":" olabilir).
// VARSAYIM: "Toplam N gün çalıştın" seri 0 iken görünür; N = Logic.seriDetay(...).toplamGun (çalışılan farklı gün sayısı).
import { sunucuBaslat, tarayiciBaslat, kontrolYarat, tohumDurum, durumYukle, sleep } from './chrome-yardimci.mjs';
import fx from './bugun-fixture.js';

const K = kontrolYarat('KB4 seri vitrini: dinlenme günün var/kullanıldı, seri 0 → Toplam N gün çalıştın');
const sunucu = await sunucuBaslat();
let tarayici = null;

const aralik = (bas, son, haric) => { const a = []; for (let t = bas; t <= son; t = fx.gunEkle(t, 1)) if (!(haric || []).includes(t)) a.push(t); return a; };
const calisma = (gunler) => gunler.map((t, i) => ({ id: 'c' + i, tarih: t, sinav: 'yds', konu: 'Konu', dk: 30, not: '' }));
const HARIC28 = ['2026-11-11', '2026-11-21', '2026-11-23', '2026-12-04']; // her haftada bir boş gün
const GUN28 = aralik('2026-11-09', '2026-12-06', HARIC28); // 24 çalışılan gün

await K.calistir(async () => {
  tarayici = await tarayiciBaslat();
  const s = await tarayici.sayfaAc({ genislik: 390, yukseklik: 844 });
  await s.boyut(390, 844, true); await s.medya({ tema: 'light', azalt: false });
  K.ok('önkoşul: senaryo verisi 28 günde 24 çalışılan gün', GUN28.length === 24);

  async function goster(bugun, gunler) {
    await fx.sabitGunKur(s, bugun);
    const d = tohumDurum({});
    d.calisma = calisma(gunler);
    await durumYukle(s, sunucu.url, d);
    await s.git(sunucu.url + 'index.html#bugun');
    await s.bekle(`q('#ana') && q('#ana').children.length>0`, { ad: 'Bugün çizildi' });
    await sleep(450);
    if ((await s.calistir(`return bg()`)) !== bugun) K.dur(`saat taklidi: bugün ${bugun}`, await s.calistir(`return bg()`));
    if (!(await s.calistir(`return typeof Logic.seriDetay==='function'`))) K.dur('Logic.seriDetay (sayfada)', 'Logic.seriDetay yok: esnek seri mantığı henüz yazılmadı');
    return s.calistir(`
      const norm=(t)=>t.replace(/\\s+/g,' ').trim();
      const tum=qa('*',q('#ana')).filter(e=>gorunur(e)&&/dinlenme günün/i.test(norm(e.innerText)));
      const derin=tum.filter(e=>!tum.some(c=>c!==e&&e.contains(c)))[0]||null;
      let kart=null, seriMetni=null, hakMetni=null;
      if(derin){ for(let e=derin,i=0;e&&i<4;e=e.parentElement,i++){ if(/dinlenme günün\\s*:?\\s*(var|kullanıldı)/i.test(norm(e.innerText))){ hakMetni=norm(e.innerText); break; } } kart=derin; for(let i=0;i<5&&kart.parentElement&&kart.id!=='ana';i++){ if(/\\bSeri\\b/i.test(norm(kart.innerText))) break; kart=kart.parentElement; } seriMetni=norm(kart.innerText); }
      const ham=norm(document.body.innerText);
      const L=Logic.seriDetay(durum().calisma,bg(),durum().bosluk||[],3);
      return {dinlenmeMetni: hakMetni, seriMetni, ham, mantik:L, tas:[document.documentElement.scrollWidth, window.innerWidth]};`);
  }
  const hakDurumu = (m) => { const x = /dinlenme günün\s*:?\s*(var|kullanıldı)/i.exec(m || ''); return x ? x[1].toLowerCase() : null; };

  // 1. seri sürer, hak kullanıldı
  const a = await goster('2026-12-06', GUN28);
  K.ok('1: Logic.seriDetay: seri 24, 4 dinlenme (mantık hazır)', a.mantik && a.mantik.seri === 24 && a.mantik.dinlenme.length === 4, a.mantik);
  K.ok('1: seri kartında "bu hafta dinlenme günün: kullanıldı" yazar', hakDurumu(a.dinlenmeMetni) === 'kullanıldı', a.dinlenmeMetni);
  K.ok('1: seri kartı 24 sayısını gösterir (dinlenme günleri sayıya girmez: 28 değil)', !!a.seriMetni && /\b24\b/.test(a.seriMetni) && !/\b28\s*gün/.test(a.seriMetni), a.seriMetni);
  K.ok('1: "Seri bitti" yok; yatay taşma 0', !/seri bitti/i.test(a.ham) && a.tas[0] <= a.tas[1], a.tas);

  // 2. bu hafta hak var
  const b = await goster('2026-12-06', aralik('2026-11-23', '2026-12-06', ['2026-11-25']));
  K.ok('2: bu haftada boş gün yok → "dinlenme günün: var"', hakDurumu(b.dinlenmeMetni) === 'var', b.dinlenmeMetni);
  K.ok('2: seri 13 gösterilir', !!b.seriMetni && /\b13\b/.test(b.seriMetni), b.seriMetni);

  // 3. yeni haftanın ilk günü, bugün henüz çalışılmadı: seri sürer
  const c = await goster('2026-12-07', GUN28);
  K.ok('3: Pazartesi henüz çalışılmadı, dün çalışıldı → seri sürer (24), hak "var"', c.mantik.seri === 24 && hakDurumu(c.dinlenmeMetni) === 'var' && /\b24\b/.test(c.seriMetni || ''), { mantik: c.mantik, dinlenme: c.dinlenmeMetni, seri: c.seriMetni });

  // 4. bir haftada iki boş gün: seri kırılır; toplam gösterilir
  const d = await goster('2026-12-09', GUN28);
  K.ok('4: Logic.seriDetay: seri 0, toplamGun 24', d.mantik.seri === 0 && d.mantik.toplamGun === 24, d.mantik);
  K.ok('4: ekranda "Toplam 24 gün çalıştın" görünür', /Toplam\s+24\s+gün çalıştın/i.test(d.ham), d.ham.slice(0, 400));
  K.ok('4: seri 0 iken "Seri bitti" YOK ve suçlayıcı metin yok', !/seri bitti|serin (koptu|bitti)|kaybettin/i.test(d.ham), d.ham.slice(0, 400));
  K.ok('4: yatay taşma 0', d.tas[0] <= d.tas[1], d.tas);

  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (tarayici) await tarayici.kapat(); sunucu.kapat(); });
