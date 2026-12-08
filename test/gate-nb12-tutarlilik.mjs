// KAPI NB12 (Paket E, 2. tur, denetim bulguları B6, B8 ve B9), gerçek headless Chrome, GERÇEK dokunuşlar (390×844), saat taklidi ürün koduna bayraksız.
// B6: Konular rozeti ile Hata defteri süzgeci tutarlı: Hata defterinde alan süzgecini ALES seçip Konular'a geç, YDS'deki "Tenses · 3 açık hata" rozetine dokun: liste 3 açık kayıt gösterir
//   ("Süzgece uyan kayıt yok." çıkmaz) ve "Kayıtlar (N açık)" başlığındaki N görünen satır sayısıyla AYNIDIR.
// B8: Türkçe büyük/küçük harf: "İşlem yeteneği" / "işlem yeteneği" / "İŞLEM YETENEĞİ" ve "Sözel mantık" / "SÖZEL MANTIK" hata kayıtları Hata defterinde tek konu satırı olur ve Konular rozetiyle eşleşir (3 ve 2 açık hata).
// B9: testten kaydedilen (sb-) ALES denemesinin sonuç kartında #deneme-hataya YOK (hata testten zaten ekleniyor; çift giriş riski); elle girilen kâğıt ALES denemesinde VAR kalır.
// Çalıştır: node test/gate-nb12-tutarlilik.mjs
// VARSAYIM: alan süzgeci `select[aria-label="Alan süzgeci"]` (mevcut Hata defteri arayüzü); kayıtlar başlığı "Kayıtlar (N açık)" `#hata-kayitlar` içinde; Konular listesinde konu adı `.konu .ad`.
import { kur, NF, fx, sleep, tikla, alanDoldur, detayAc, ac, git, gorunurMu, gorunurMetin, durumOku } from './netlik2-yardimci.mjs';
import { kontrolYarat } from './chrome-yardimci.mjs';

const K = kontrolYarat('NB12 Rozet ve süzgeç tutarlılığı (B6), Türkçe harf (B8), sb- denemede hataya bağ yok (B9)');
let o = null;
const norm = (t) => String(t || '').replace(/\s+/g, ' ').trim();
await K.calistir(async () => {
  o = await kur();
  const s = o.s, dolu = NF.bankaDolu({ konulu: true });

  // ---- B6 ----
  await ac(o, { durum: NF.durumIskelet({ hata: NF.hataNB3() }), banka: dolu, hash: '#hata' }); await sleep(400);
  await alanDoldur(s, 'select[aria-label="Alan süzgeci"]', 'ales'); await sleep(400);
  K.ok('alan süzgeci ALES seçildi', (await s.calistir(`return q('select[aria-label="Alan süzgeci"]').value`)) === 'ales');
  await git(o, '#konu');
  const rozet = await s.calistir(NF.ARAC + `const r=qa('.konu-hata-rozet').find(x=>{ let p=x.parentElement; while(p&&!p.classList.contains('konu')) p=p.parentElement; return p&&norm(p.querySelector('.ad').textContent)==='Tenses'; }); if(!r) return null; r.setAttribute('data-kapi-rozet4','1'); return norm(r.textContent);`);
  if (!rozet) K.dur('Konular\'da Tenses rozeti yok');
  const n = parseInt((/(\d+)/.exec(rozet) || [])[1], 10);
  K.ok('Tenses rozeti 3 açık hata der', n === 3, rozet);
  await tikla(s, '[data-kapi-rozet4]'); await sleep(600);
  const sat = await s.calistir(NF.ARAC + `return kayitSatirlari().length;`);
  const kayit = norm(await gorunurMetin(s, '#hata-kayitlar'));
  K.ok('B6: rozete dokununca liste ' + n + ' açık kaydı gösterir (şimdi ' + sat + ' satır)', sat === n, kayit.slice(0, 120));
  K.ok('B6: "Süzgece uyan kayıt yok." ÇIKMAZ', !/Süzgece uyan kayıt yok/.test(kayit), kayit.slice(0, 120));
  const baslik = /Kayıtlar\s*\((\d+)\s*açık\)/.exec(kayit);
  K.ok('B6: "Kayıtlar (N açık)" başlığındaki N görünen satır sayısıyla aynı (başlık ' + (baslik ? baslik[1] : 'yok') + ', satır ' + sat + ')', !!baslik && +baslik[1] === sat, kayit.slice(0, 120));

  // ---- B8 (ekran) ----
  const H = (id, konu, sinav) => ({ id, tarih: '2026-12-01', sinav: sinav || 'ales', konu, neden: 'Bilgi eksiği', not: '', cozuldu: false });
  const hata8 = [H('a', 'İşlem yeteneği'), H('b', 'işlem yeteneği'), H('c', 'İŞLEM YETENEĞİ'), H('d', 'Sözel mantık'), H('e', 'SÖZEL MANTIK')];
  await ac(o, { durum: NF.durumIskelet({ hata: hata8 }), banka: dolu, hash: '#hata' }); await sleep(400);
  const gr = norm(await s.calistir(`const e=q('#hata-konular'); return e?e.innerText:''`));
  const satirSayi = await s.calistir(NF.ARAC + `return tiklar(q('#hata-konular')).filter(e=>norm(e.textContent)==='Kayıtları göster').length;`);
  K.ok('B8: 5 kayıt (3 İşlem yeteneği + 2 Sözel mantık varyantı) Hata defterinde İKİ konu satırı olur (şimdi ' + satirSayi + ')', satirSayi === 2, gr.slice(0, 200));
  K.ok('B8: satırlar "3 açık" ve "2 açık" der', /(^|\D)3\s*açık/.test(gr) && /(^|\D)2\s*açık/.test(gr), gr.slice(0, 200));
  await git(o, '#konu');
  const roz = await s.calistir(NF.ARAC + `const m={}; qa('.konu').forEach(k=>{ const ad=k.querySelector('.ad'); const r=k.querySelector('.konu-hata-rozet'); if(ad) m[norm(ad.textContent)]=r?norm(r.textContent):null; }); return {i:m['İşlem yeteneği'], s:m['Sözel mantık']};`);
  K.ok('B8: Konular rozeti "İşlem yeteneği" için 3 açık hata, "Sözel mantık" için 2 açık hata', /(^|\D)3\s*açık hata/.test(roz.i || '') && /(^|\D)2\s*açık hata/.test(roz.s || ''), roz);

  // ---- B9 ----
  await ac(o, { banka: NF.bankaDolu({ turlar: ['ales-sayisal', 'yds', 'yds'] }), hash: '#soru' });
  const t = await NF.testCoz(s, { tikla, alanDoldur, detayAc }, o.url, { sayi: 20, dogru: 12, yanlis: 5, sinavId: 'S1' });
  K.ok('ALES testi çözüldü: 12 doğru, 5 yanlış', t.dogruIds.length === 12 && t.yanlisIds.length === 5);
  await tikla(s, '#st-deneme-ekle'); await sleep(500);
  if (!(await gorunurMu(s, '#st-deneme-gor'))) K.dur('#st-deneme-gor görünür değil (deneme kaydı oluşmadı)');
  await tikla(s, '#st-deneme-gor'); await sleep(700);
  K.ok('sb- ALES denemesinin sonuç kartı görünür', await gorunurMu(s, '#deneme-sonuc'));
  K.ok('B9: testten (sb-) gelen ALES denemesinde #deneme-hataya YOK', !(await gorunurMu(s, '#deneme-hataya')));
  const elle = NF.durumIskelet({ deneme: [{ id: 'd-elle', tarih: '2026-12-05', sinav: 'ales-sayisal', soru: 50, dogru: 30, yanlis: 8, not: '' }] });
  await ac(o, { durum: elle, hash: '#deneme?son=d-elle' }); await sleep(400);
  K.ok('B9: elle girilen kâğıt ALES denemesinde (yanlış > 0) #deneme-hataya VAR kalır', await gorunurMu(s, '#deneme-hataya'));
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
