// KAPI OK: Pomodoro (Çalışma sekmesi) + Okuma sekmesi, gerçek Chrome (CDP).
// Çalıştır: node test/gate-ok-okuma-pomodoro.mjs
import { sunucuBaslat, tarayiciBaslat, kontrolYarat, tohumDurum, durumYukle, sleep, DOKUNMA_TARA_JS } from './chrome-yardimci.mjs';

const K = kontrolYarat('OK Pomodoro + Okuma: akış, kayıt, taşma, ≥48 px');
const sunucu = await sunucuBaslat();
let tarayici = null;
const METIN = 'The quick brown fox jumps over the lazy dog today. A second sentence follows here quite nicely indeed. Reading fast needs steady practice and clear focus every day.';
const durumTohum = () => {
  const d = tohumDurum({ kartlar: [{ id: 'k1', en: 'run', tr: 'koşmak', ornek: 'I run every single morning before work.', kutu: 0, sonraki: '2099-01-01' }] });
  d.okuma = []; d.okumaMetin = [{ id: 'm1', dil: 'en', ad: 'Deneme', metin: METIN, tarih: '2026-12-11', guncel: 1 }];
  return d;
};
const tasma = (s) => s.calistir(`return [document.documentElement.scrollWidth, window.innerWidth]`);
const kucukler = (s, kok) => s.calistir(`return qa('${kok} button, ${kok} a, ${kok} input, ${kok} summary, ${kok} textarea').filter(gorunur).map(e=>{const b=e.getBoundingClientRect();return {id:e.id||e.textContent.slice(0,20),w:Math.round(b.width),h:Math.round(b.height)}}).filter(x=>x.w<48||x.h<48)`);

await K.calistir(async () => {
  tarayici = await tarayiciBaslat();
  const s = await tarayici.sayfaAc({ genislik: 390, yukseklik: 844 });
  await durumYukle(s, sunucu.url, durumTohum(), { 'ales-yds-takip:okuma-dil': 'en' });

  // ---- Pomodoro ----
  await s.git(sunucu.url + 'index.html#calis');
  await s.bekle(`q('#zamanlayici')`, { ad: 'zamanlayıcı kartı' });
  K.ok('Zamanlayıcı kartında Serbest ve Pomodoro seçenekleri', await s.calistir(`return !!q('#zm-serbest')&&!!q('#zm-pomodoro')`));
  await s.dokun('#zm-pomodoro');
  K.ok('Pomodoro kutusu görünür', await s.calistir(`return gorunur(q('#zm-pomodoro-kutu'))&&!gorunur(q('#zm-serbest-kutu'))`));
  K.ok('Hazır: 25:00', await s.calistir(`return q('#pom-saat').textContent==='25:00'`));
  await s.dokun('#pom-ana');
  K.ok('Başlatınca kayıt saklandı', await s.calistir(`const k=JSON.parse(localStorage.getItem('ales-yds-takip:pomodoro'));return !!k&&k.faz==='calis'&&k.sureDk===25`));
  // yenilemeye dayanıklı: başlangıcı 10 dk geriye çek, yenile
  await s.calistir(`const k=JSON.parse(localStorage.getItem('ales-yds-takip:pomodoro'));k.baslangic-=10*60000;localStorage.setItem('ales-yds-takip:pomodoro',JSON.stringify(k));return 1`);
  await s.yenile();
  await s.bekle(`q('#pom-saat')`, { ad: 'yenileme sonrası saat' });
  const saat = await s.calistir(`return q('#pom-saat').textContent`);
  K.ok('Yenilemeden sonra kalan ≈15:00', /^14:5\d$|^15:00$/.test(saat), saat);
  K.ok('Yenilemeden sonra Pomodoro kutusu açık', await s.calistir(`return gorunur(q('#zm-pomodoro-kutu'))`));
  K.ok('Zamanlayıcı yatay taşma yok', (r => r[0] <= r[1])(await tasma(s)), await tasma(s));
  K.ok('Zamanlayıcıda ≥48 px dışı öğe yok', (await kucukler(s, '#zamanlayici')).length === 0, await kucukler(s, '#zamanlayici'));
  // 25 dk tamamla, tek dokunuşla kaydet
  await s.calistir(`const k=JSON.parse(localStorage.getItem('ales-yds-takip:pomodoro'));k.baslangic-=30*60000;localStorage.setItem('ales-yds-takip:pomodoro',JSON.stringify(k));return 1`);
  await s.bekle(`q('#pom-ana')&&/Kaydet ve molaya/.test(q('#pom-ana').textContent)`, { ad: 'tur bitti düğmesi' });
  await s.dokunCift('#pom-ana');
  await sleep(300);
  const cal = await s.calistir(`return durum().calisma.filter(c=>c.not==='Pomodoro').map(c=>c.dk)`);
  K.ok('Çift dokunuşta tek calisma kaydı, 25 dk', cal.length === 1 && cal[0] === 25, cal);
  K.ok('Sonra mola fazı başladı', await s.calistir(`return JSON.parse(localStorage.getItem('ales-yds-takip:pomodoro')).faz==='mola'`));

  // ---- Okuma ----
  const hatalarOnce = s.hatalar.length;
  for (const [g, y] of [[360, 640], [390, 844]]) {
    await s.boyut(g, y, true);
    await s.git(sunucu.url + 'index.html#okuma');
    await s.bekle(`q('#okuma')`, { ad: 'okuma sekmesi' });
    K.ok(`[${g}] Okuma sekmesi nav'da`, await s.calistir(`return qa('#nav a').some(a=>a.textContent==='Okuma')`));
    K.ok(`[${g}] taşma yok`, (r => r[0] <= r[1])(await tasma(s)), await tasma(s));
    K.ok(`[${g}] ≥48 px dışı öğe yok`, (await kucukler(s, '#okuma')).length === 0, await kucukler(s, '#okuma'));
  }
  await s.boyut(390, 844, true);

  // Kelime
  await s.git(sunucu.url + 'index.html#okuma');
  await s.bekle(`q('#ok-basla')`, { ad: 'kelime başla' });
  await s.calistir(`const e=q('#ok-hiz');e.value='1200';e.dispatchEvent(new Event('change',{bubbles:true}));return 1`);
  await s.bekle(`q('#ok-basla')&&q('#ok-hiz').value==='1200'`, { ad: 'hız 1200' });
  await s.dokun('#ok-basla');
  await s.bekle(`q('#ok-anladim')`, { ms: 12000, ad: 'kelime bitti → anlama' });
  await s.dokun('#ok-anladim');
  await s.bekle(`durum().okuma.length===1`, { ad: 'kelime oturumu kaydı' });
  const o1 = await s.calistir(`return durum().okuma[0]`);
  K.ok('Kelime oturumu: dil en, mod kelime, hız 1200, anlama evet', o1.dil === 'en' && o1.mod === 'kelime' && o1.hiz === 1200 && o1.anlama === 'evet' && o1.kelime === 28, o1);

  // Çerçeve
  await s.dokun('#ok-mod-cerceve');
  await s.bekle(`q('#ok-basla')`, { ad: 'çerçeve başla' });
  await s.dokun('#ok-basla');
  K.ok('Çerçevede “…” görünür', await s.calistir(`return q('#ok-cerceve').textContent.includes('…')`));
  for (let i = 0; i < 3; i++) { await s.bekle(`q('#ok-anladim')`, { ms: 8000, ad: 'çerçeve açıldı ' + i }); await s.dokun('#ok-anladim'); await sleep(100); }
  await s.bekle(`durum().okuma.length===2`, { ms: 8000, ad: 'çerçeve oturumu kaydı' });
  const o2 = await s.calistir(`return durum().okuma[1]`);
  K.ok('Çerçeve oturumu: mod cerceve, anlama evet', o2.mod === 'cerceve' && o2.anlama === 'evet', o2);

  // Paragraf (kılavuzlu)
  await s.dokun('#ok-mod-paragraf');
  await s.bekle(`q('#ok-basla')`, { ad: 'paragraf başla' });
  await s.dokun('#ok-basla');
  await s.bekle(`q('#ok-anlamadim')`, { ms: 12000, ad: 'paragraf bitti' });
  await s.dokun('#ok-anlamadim');
  await s.bekle(`durum().okuma.length===3`, { ad: 'paragraf kaydı' });
  const o3 = await s.calistir(`return durum().okuma[2]`);
  K.ok('Paragraf oturumu: mod paragraf, anlama hayir', o3.mod === 'paragraf' && o3.anlama === 'hayir', o3);

  // Paragraf (serbest) + hız önerisi + TR boş havuz + metin ekleme
  await s.dokun('#ok-dil-tr');
  await s.bekle(`q('#ok-bos')`, { ad: 'TR havuz boş' });
  K.ok('TR havuz boşken tek satır “Metin ekle”', await s.calistir(`return /Metin ekle/.test(q('#ok-bos').textContent)&&!q('#ok-basla')`));
  await s.calistir(`const t=q('#ok-metin');t.value='kısa';t.dispatchEvent(new Event('input',{bubbles:true}));q('#ok-metin-ekle').click();return 1`);
  K.ok('Çok kısa metin reddedilir', await s.calistir(`return /en az 3 kelime/.test(q('#ok-metin-hata').textContent)`));
  await s.calistir(`q('#ok-metin').value='Bu bir Türkçe deneme metnidir ve yeterince uzundur.';q('#ok-metin-ekle').click();return 1`);
  await s.bekle(`durum().okumaMetin.filter(m=>m.dil==='tr').length===1`, { ad: 'TR metin eklendi' });
  await s.bekle(`q('#ok-basla')`, { ad: 'TR başla' });
  K.ok('Metin eklenince TR okunabilir', true);
  K.ok('EN geçmişi TR’ye karışmadı', await s.calistir(`return durum().okuma.every(r=>r.dil==='en')`));

  K.ok('Konsol hatası yok', s.hatalar.length === hatalarOnce && s.hatalar.length === 0, s.hatalar);
}, async () => { if (tarayici) await tarayici.kapat(); await sunucu.kapat?.(); });
