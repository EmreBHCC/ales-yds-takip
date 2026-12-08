// KAPI P4: Parça 2 arayüzü, gerçek headless Chrome, 390×844 mobil.
//   - klasik kip: "Göster" sonrası #bosluk-emin ile 'emin' kaydı; kart kutusu değişmemiş, yarına ertelenmiş.
//   - anlam ve cumle kipleri: #bosluk-secenekler içinde 4 .bosluk-secenek; seçim ANINDA tek yazımla kayıt
//     (doğru → bildi, yanlış → bilemedi); #bosluk-geribildirim (doğru cevabı yazar) + #bosluk-sonraki; ≥48 px; yatay taşma 0.
// Çalıştır: node test/gate-p4-ui.mjs
//
// VARSAYIM: şık düğmeleri metinleriyle bulunur (anlam: Türkçe karşılık; cumle: İngilizce kelime); testin tohum kartları şartları sağlar.
// VARSAYIM: şık seçildikten sonra aynı şıklara/başka şıklara tekrar dokunmak ek kayıt üretmez (çift kayıt 0).
// VARSAYIM: şıklı kipte öğe başına dokunuş ≤2 (şık + Sonraki). Klasik emin: ≤2 (Göster + Emin).
// VARSAYIM: Geri bildirim, sayfa yenilenince kaybolur; yenilemeden sonra sıradaki öğe şıklarıyla gelir; kayıt korunur.
// VARSAYIM: geri bildirim metni doğru cevabın metnini içerir (hem doğru hem yanlış seçimde).
// [arayuz-ab] Göreli gecikme sırası (oran = gecikme / max(1, KUTU_GUN[kutu])): kutusu >0 olan kart sırada geride kalırdı. Kartı beklenen yerinde tutmak için
// sonraki tarihi BUGÜNE GÖRE hesaplanır (sabit tarih değil): oran gün geçtikçe kaymaz.
const yerelGun = (fark) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - fark); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const gecikmeOnce = (tarih) => Math.round((Date.now() - new Date(tarih + 'T12:00:00').getTime()) / 86400000);
import { sunucuBaslat, tarayiciBaslat, kontrolYarat, tohumDurum, tohumKart, durumYukle, DOKUNMA_TARA_JS, sleep } from './chrome-yardimci.mjs';

const K = kontrolYarat('P4 arayüz: emin değilim, anlam şıkları, cümle boşluğu (390×844)');
const sunucu = await sunucuBaslat();
let tarayici = null;
const BOSLUK_BEKLE = `q('#bosluk-ekran') && q('#bosluk-ekran').getAttribute('data-oge-tur')`;

const CUMLE = [['enhance', 'geliştirmek', 'They want to enhance the system.'], ['rely', 'güvenmek', 'You can rely on me.'], ['assess', 'değerlendirmek', 'We assess risks daily.'],
  ['cope', 'başa çıkmak', 'She had to cope with stress.'], ['strive', 'çabalamak', 'Always strive for more.'], ['boost', 'artırmak', 'Sleep will boost memory.']];
const kartlarAnlam = () => [1, 2, 3, 4, 5, 6].map(i => tohumKart(i, { en: 'alpha' + i, tr: 'beta' + i, ornek: '' }));
const kartlarCumle = () => CUMLE.map(([en, tr, ornek], i) => tohumKart(i + 1, { en, tr, ornek }));

const tasma = (s) => s.calistir(`return [document.documentElement.scrollWidth, window.innerWidth]`);

async function sikliAkis(s, kip, kartlar, dogru) {
  const ad = `[${kip}]`;
  await durumYukle(s, sunucu.url, tohumDurum({ kartlar, ayarBosluk: { taban: 3, hedef: 10, kip } }));
  await s.git(sunucu.url + 'index.html#bosluk');
  try { await s.bekle(BOSLUK_BEKLE, { ms: 5000, ad: 'Boşluk ekranı' }); } catch (e) { K.dur(`${ad} Boşluk ekranı açılır`, 'Boşluk modu henüz yok ya da açılmadı'); }
  try { await s.bekle(`gorunur(q('#bosluk-secenekler'))`, { ms: 3000, ad: '#bosluk-secenekler' }); }
  catch (e) { K.dur(`${ad} #bosluk-secenekler görünür (kip ayarı uygulanmıyor olabilir)`, await s.calistir(`return {tur:q('#bosluk-ekran').getAttribute('data-oge-tur'), goster:!!q('#bosluk-goster')}`)); }
  const bg = await s.calistir(`return bg()`);

  const oku = () => s.calistir(`const e=q('#bosluk-ekran'); const d=durum(); return {id:e.getAttribute('data-oge-id'), metin:e.textContent.replace(/\\s+/g,' '), sec:qa('#bosluk-secenekler .bosluk-secenek').map(b=>b.textContent.trim()), kayit:d.bosluk||[]};`);
  let o = await oku();
  K.ok(`${ad} ilk madde k1; #bosluk-secenekler içinde 4 .bosluk-secenek`, o.id === 'k1' && o.sec.length === 4, o);
  K.ok(`${ad} şıklar benzersiz ve doğru cevabı ('${dogru(1)}') içerir`, new Set(o.sec).size === 4 && o.sec.includes(dogru(1)), o.sec);
  if (kip === 'anlam') K.ok(`${ad} ekranda kartın en'i görünür`, o.metin.includes('alpha1'), o.metin);
  else K.ok(`${ad} ekranda boşluklu cümle görünür (_____), doğru kelime açık değil`, o.metin.includes('_____') && !/They want to enhance/.test(o.metin), o.metin);
  let dok = await s.calistir(DOKUNMA_TARA_JS);
  K.ok(`${ad} şık ekranı: etkileşimli öğeler ≥48×48 px (${dok.sayi} öğe, en az 4 şık)`, dok.sayi >= 4 && dok.kucukler.length === 0, dok);
  let tas = await tasma(s);
  K.ok(`${ad} şık ekranı: yatay taşma 0`, tas[0] <= tas[1], tas);

  // doğru şıkka dokun → anında kayıt
  const isaretle = (metin, tersMi) => s.calistir(`const l=qa('#bosluk-secenekler .bosluk-secenek'); const e=l.find(x=>${tersMi ? '!' : ''}(x.textContent.trim()===${JSON.stringify(metin)})); qa('[data-p4]').forEach(x=>x.removeAttribute('data-p4')); if(!e) return false; e.setAttribute('data-p4','1'); return true;`);
  K.ok(`${ad} doğru şık bulundu`, await isaretle(dogru(1), false));
  s.dokunus = 0;
  await s.dokun('[data-p4]');
  let d = await s.calistir(`return durum()`);
  K.ok(`${ad} doğru şık seçilince ANINDA tek yazımla 1 kayıt: k1, kart, bildi`, d.bosluk && d.bosluk.length === 1 && d.bosluk[0].ref === 'k1' && d.bosluk[0].tur === 'kart' && d.bosluk[0].sonuc === 'bildi', d.bosluk);
  K.ok(`${ad} aynı yazımda kart ilerledi (k1 kutu 0→1, son=bugün)`, d.kelime.find(k => k.id === 'k1').kutu === 1 && d.kelime.find(k => k.id === 'k1').son === bg, d.kelime.find(k => k.id === 'k1'));
  try { await s.bekle(`gorunur(q('#bosluk-geribildirim')) && gorunur(q('#bosluk-sonraki'))`, { ms: 3000, ad: 'geri bildirim + Sonraki' }); }
  catch (e) { K.dur(`${ad} #bosluk-geribildirim ve #bosluk-sonraki görünür`, e.message); }
  const gb = await s.calistir(`return {gb:q('#bosluk-geribildirim').textContent.replace(/\\s+/g,' ').trim(), sayac:q('#bosluk-sayac').textContent.replace(/\\s+/g,' ')}`);
  K.ok(`${ad} geri bildirim doğru cevabı yazar`, gb.gb.includes(dogru(1)), gb);
  K.ok(`${ad} sayaç "bugün 1/10"`, /bugün 1\/10/.test(gb.sayac), gb.sayac);
  dok = await s.calistir(DOKUNMA_TARA_JS);
  K.ok(`${ad} geri bildirim ekranı: etkileşimli öğeler ≥48×48 px (${dok.sayi} öğe)`, dok.sayi >= 1 && dok.kucukler.length === 0, dok);
  tas = await tasma(s);
  K.ok(`${ad} geri bildirim ekranı: yatay taşma 0`, tas[0] <= tas[1], tas);
  // tekrar şık dokunuşu çift kayıt üretmez
  await s.calistir(`qa('#bosluk-secenekler .bosluk-secenek').forEach(b=>{b.click();b.click();}); return true;`);
  await sleep(200);
  d = await s.calistir(`return durum()`);
  K.ok(`${ad} şıklara tekrar/çift dokunuş çift kayıt üretmez (hâlâ 1 kayıt)`, d.bosluk.length === 1, d.bosluk.map(r => r.ref + ':' + r.sonuc));
  // Sonraki
  await s.dokun('#bosluk-sonraki');
  o = await oku();
  K.ok(`${ad} öğe başına dokunuş ≤2 (şık + Sonraki)`, s.dokunus <= 2, s.dokunus);
  K.ok(`${ad} Sonraki ile k2'ye geçildi, geri bildirim kalktı, kayıt değişmedi`, o.id === 'k2' && o.kayit.length === 1 && !(await s.calistir(`return gorunur(q('#bosluk-geribildirim'))`)), { id: o.id, kayit: o.kayit.length });

  // yanlış şık → bilemedi
  K.ok(`${ad} k2 için yanlış şık bulundu`, await isaretle(dogru(2), true));
  await s.dokun('[data-p4]');
  d = await s.calistir(`return durum()`);
  K.ok(`${ad} yanlış şık seçilince anında kayıt: k2, bilemedi`, d.bosluk.length === 2 && d.bosluk[1].ref === 'k2' && d.bosluk[1].sonuc === 'bilemedi', d.bosluk);
  K.ok(`${ad} yanlış cevapta kart kutusu 0 ve yarına ertelendi`, d.kelime.find(k => k.id === 'k2').kutu === 0 && d.kelime.find(k => k.id === 'k2').sonraki > bg, d.kelime.find(k => k.id === 'k2'));
  await s.bekle(`gorunur(q('#bosluk-geribildirim'))`, { ad: 'yanlış sonrası geri bildirim' });
  const gb2 = await s.calistir(`return q('#bosluk-geribildirim').textContent.replace(/\\s+/g,' ').trim()`);
  K.ok(`${ad} yanlış cevapta geri bildirim DOĞRU cevabı ('${dogru(2)}') yazar`, gb2.includes(dogru(2)), gb2);

  // yenileme: geri bildirim kaybolur, sıradaki öğe gelir, kayıt durur
  await s.yenile();
  await s.bekle(BOSLUK_BEKLE, { ad: 'yenileme sonrası Boşluk' });
  o = await oku();
  K.ok(`${ad} yenilemeden sonra geri bildirim yok; sıradaki öğe (k3) şıklarıyla; 2 kayıt duruyor`, o.id === 'k3' && o.sec.length === 4 && o.kayit.length === 2 && !(await s.calistir(`return gorunur(q('#bosluk-geribildirim'))`)), { id: o.id, sec: o.sec.length, kayit: o.kayit.length });
}

await K.calistir(async () => {
  tarayici = await tarayiciBaslat();
  const s = await tarayici.sayfaAc({ genislik: 390, yukseklik: 844, mobil: true });

  // ---- klasik: Emin değilim ----
  // [arayuz-ab] k1 kutu 2: oranı (gecikme/3) k2'nin oranından büyük kalsın diye gecikmesi 3 × k2'nin gecikmesi + 3 gün (bugüne göre; sabit tarih değil)
  const k1Sonraki = yerelGun(3 * gecikmeOnce('2020-01-02') + 3);
  await durumYukle(s, sunucu.url, tohumDurum({ kartlar: [tohumKart(1, { kutu: 2, sonraki: k1Sonraki }), tohumKart(2), tohumKart(3)] }));
  await s.git(sunucu.url + 'index.html#bosluk');
  try { await s.bekle(BOSLUK_BEKLE, { ms: 5000, ad: 'Boşluk ekranı' }); } catch (e) { K.dur('[klasik] Boşluk ekranı açılır', 'Boşluk modu henüz yok ya da açılmadı'); }
  const bg = await s.calistir(`return bg()`);
  K.ok('görüntü alanı 390 px genişlikte (mobil emülasyon)', await s.calistir(`return innerWidth===390`));
  const yarin = await s.calistir(`return Logic.gunEkle(bg(), 1)`);
  s.dokunus = 0;
  await s.dokun('#bosluk-goster');
  await s.bekle(`gorunur(q('#bosluk-arka'))`, { ad: 'karşılık göründü' });
  const dugme = await s.calistir(`return {emin:gorunur(q('#bosluk-emin')), bilmedi:gorunur(q('#bosluk-bilmedi')), bildi:gorunur(q('#bosluk-bildi')), metinler:['#bosluk-bilmedi','#bosluk-emin','#bosluk-bildi'].map(x=>(q(x)||{textContent:''}).textContent.trim())}`);
  K.ok('[klasik] Göster sonrası üç düğme görünür: #bosluk-bilmedi, #bosluk-emin, #bosluk-bildi', dugme.emin && dugme.bilmedi && dugme.bildi, dugme);
  K.ok('[klasik] metinler: Bilmiyordum / Emin değilim / Biliyordum', /Bilmiyordum/.test(dugme.metinler[0]) && /Emin/i.test(dugme.metinler[1]) && /Biliyordum/.test(dugme.metinler[2]), dugme.metinler);
  let dok = await s.calistir(DOKUNMA_TARA_JS);
  K.ok('[klasik] üç düğmeli ekranda etkileşimli öğeler ≥48×48 px', dok.kucukler.length === 0 && dok.sayi >= 4, dok);
  let tas = await tasma(s);
  K.ok('[klasik] yatay taşma 0', tas[0] <= tas[1], tas);
  await s.dokun('#bosluk-emin');
  K.ok('[klasik] Göster + Emin = ≤2 dokunuş', s.dokunus <= 2, s.dokunus);
  let d = await s.calistir(`return durum()`);
  const k1 = d.kelime.find(k => k.id === 'k1');
  K.ok('[klasik] tek kayıt: k1, kart, sonuc "emin"', d.bosluk && d.bosluk.length === 1 && d.bosluk[0].ref === 'k1' && d.bosluk[0].tur === 'kart' && d.bosluk[0].sonuc === 'emin', d.bosluk);
  K.ok('[klasik] kart kutusu değişmedi (2), son=bugün, sonraki=yarın', k1.kutu === 2 && k1.son === bg && k1.sonraki === yarin, k1);
  await s.bekle(`q('#bosluk-ekran').getAttribute('data-oge-id')==='k2'`, { ad: 'sıradaki k2' });
  K.ok('[klasik] emin sonrası sayaç "bugün 1/10" ve sıradaki kart k2 (k1 bugün tekrar gelmez)', /bugün 1\/10/.test(await s.calistir(`return q('#bosluk-sayac').textContent.replace(/\\s+/g,' ')`)));

  // ---- anlam ve cümle ----
  await sikliAkis(s, 'anlam', kartlarAnlam(), (i) => 'beta' + i);
  await sikliAkis(s, 'cumle', kartlarCumle(), (i) => CUMLE[i - 1][0]);

  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (tarayici) await tarayici.kapat(); sunucu.kapat(); });
