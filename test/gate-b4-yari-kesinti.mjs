// KAPI B4: yarı kesinti. "Göster"den sonra cevaplamadan sayfa yenilenir/kapanıp açılır → aynı kart, ön yüzle, yarım kayıt yok;
// sonra cevaplayınca tam 1 kayıt; çift hızlı dokunuş 1 kayıt.
// Çalıştır: node test/gate-b4-yari-kesinti.mjs
//
// SINIR (rapora): yalnız sayfa yenileme ve sekme kapanıp açılma anı kapsanır. Kilitlenen ekran, tarayıcının arka planda
// öldürülmesi, depolama kotasının dolması, bellek baskısı vb. KAPSAM DIŞIDIR.
// VARSAYIM: "çift hızlı dokunuş" = (a) aynı tick'te iki click() (tutulan düğme referansıyla, DOM yenilenmiş olsa da),
//           (b) SON öğede iki gerçek tıklamanın beklemeden art arda gönderilmesi (son öğe seçilir ki ikinci tıklama
//           başka bir maddenin düğmesine denk gelmesin); ikisi de toplam +1 kayıt üretmeli.
// VARSAYIM: yenileme anında cevap verme: tıklama ile yenileme art arda gönderilir; durum ya tümüyle yazılmış (kayıt + kart) ya da hiç.
import { sunucuBaslat, tarayiciBaslat, kontrolYarat, tohumDurum, tohumKart, tohumHata, durumYukle, sleep } from './chrome-yardimci.mjs';

const K = kontrolYarat('B4 yarı kesinti: yenileme/kapanma anı');
const sunucu = await sunucuBaslat();
let tarayici = null;
const BOSLUK_BEKLE = `q('#bosluk-ekran') && q('#bosluk-ekran').getAttribute('data-oge-tur')`;

await K.calistir(async () => {
  tarayici = await tarayiciBaslat();
  let s = await tarayici.sayfaAc({ genislik: 390, yukseklik: 844 });
  const tumHatalar = [];

  await durumYukle(s, sunucu.url, tohumDurum({ kartlar: [tohumKart(1), tohumKart(2), tohumKart(3)], hatalar: [tohumHata(1), tohumHata(2)] }));
  await s.git(sunucu.url + 'index.html#bosluk');
  try { await s.bekle(BOSLUK_BEKLE, { ms: 5000, ad: 'Boşluk ekranı' }); } catch (e) { K.dur('Boşluk ekranı açılır (#bosluk-ekran[data-oge-tur])', 'Boşluk modu henüz yok ya da açılmadı'); }
  const bg = await s.calistir(`return bg()`);
  const ozet = () => s.calistir(`const d=durum(); const e=q('#bosluk-ekran'); return {id:e.getAttribute('data-oge-id'), tur:e.getAttribute('data-oge-tur'), n:(d.bosluk||[]).length, kutu1:(d.kelime.find(k=>k.id==='k1')||{}).kutu, sonraki1:(d.kelime.find(k=>k.id==='k1')||{}).sonraki, on:gorunur(q('#bosluk-goster')), arka:gorunur(q('#bosluk-arka'))};`);

  // 1) Göster → yenile
  let o = await ozet();
  K.ok('ilk madde k1, ön yüzle, kayıt 0', o.id === 'k1' && o.tur === 'kart' && o.on && !o.arka && o.n === 0, o);
  await s.dokun('#bosluk-goster');
  await s.bekle(`gorunur(q('#bosluk-arka'))`, { ad: 'karşılık göründü' });
  K.ok('Göster sonrası karşılık görünür, hâlâ kayıt 0', (await ozet()).n === 0);
  await s.yenile();
  await s.bekle(BOSLUK_BEKLE, { ad: 'yenileme sonrası Boşluk ekranı' });
  o = await ozet();
  K.ok('yenilemeden sonra aynı kart (k1), ön yüzle', o.id === 'k1' && o.tur === 'kart' && o.on && !o.arka, o);
  K.ok('yenilemeden sonra yarım kayıt yok: bosluk 0, kart durumu aynı', o.n === 0 && o.kutu1 === 0 && o.sonraki1 === '2020-01-01', o);

  // 2) Göster → sekme kapan, yeniden aç
  await s.dokun('#bosluk-goster');
  await s.bekle(`gorunur(q('#bosluk-arka'))`, { ad: 'karşılık göründü (2)' });
  tumHatalar.push(...s.hatalar);
  s = await tarayici.yenidenAc(s, { genislik: 390, yukseklik: 844 });
  await s.git(sunucu.url + 'index.html#bosluk');
  await s.bekle(BOSLUK_BEKLE, { ad: 'kapanıp açılınca Boşluk ekranı' });
  o = await ozet();
  K.ok('sekme kapanıp açılınca aynı kart (k1), ön yüzle', o.id === 'k1' && o.tur === 'kart' && o.on && !o.arka, o);
  K.ok('sekme kapanıp açılınca yarım kayıt yok', o.n === 0 && o.kutu1 === 0, o);

  // 3) Cevapla → tam 1 kayıt
  await s.dokun('#bosluk-goster');
  await s.bekle(`gorunur(q('#bosluk-bildi'))`, { ad: 'cevap düğmeleri' });
  await s.dokun('#bosluk-bildi');
  let d = await s.calistir(`return durum()`);
  K.ok('cevaplayınca tam 1 kayıt (k1, bildi); kart ilerledi', d.bosluk.length === 1 && d.bosluk[0].ref === 'k1' && d.bosluk[0].sonuc === 'bildi' && d.kelime.find(k => k.id === 'k1').kutu === 1, d.bosluk);
  await s.bekle(`q('#bosluk-ekran').getAttribute('data-oge-id')==='k2'`, { ad: 'sıradaki k2' });

  // 4) Çift hızlı dokunuş (a): aynı tick'te iki click() — tutulan düğme referansıyla
  await s.dokun('#bosluk-goster');
  await s.bekle(`gorunur(q('#bosluk-bildi'))`, { ad: 'k2 cevap düğmeleri' });
  await s.calistir(`const b=q('#bosluk-bildi'); b.click(); b.click(); return true;`);
  await sleep(300);
  d = await s.calistir(`return durum()`);
  K.ok('aynı tick\'te iki click: k2 için 1 kayıt', d.bosluk.length === 2 && d.bosluk.filter(r => r.ref === 'k2').length === 1, d.bosluk.map(r => r.ref));
  K.ok('çift click kutuyu iki kez ilerletmedi (k2 kutu 1)', d.kelime.find(k => k.id === 'k2').kutu === 1, d.kelime.find(k => k.id === 'k2'));

  // 5) k3: normal cevap (sıradaki hata maddesine geçilir)
  await s.bekle(`q('#bosluk-ekran').getAttribute('data-oge-id')==='k3'`, { ad: 'sıradaki k3' });
  await s.dokun('#bosluk-goster');
  await s.bekle(`gorunur(q('#bosluk-bilmedi'))`, { ad: 'k3 cevap düğmeleri' });
  await s.dokun('#bosluk-bilmedi');

  // 6) Hata maddeleri: h1 aynı tick'te çift "Çözdüm" (tutulan düğmeyle)
  await s.bekle(`q('#bosluk-ekran').getAttribute('data-oge-tur')==='hata' && q('#bosluk-ekran').getAttribute('data-oge-id')==='h1'`, { ad: 'hata maddesi h1' });
  await s.calistir(`const b=q('#bosluk-cozdum'); b.click(); b.click(); return true;`);
  await sleep(300);
  d = await s.calistir(`return durum()`);
  K.ok('çift "Çözdüm" (aynı tick): h1 için 1 kayıt, toplam 4', d.bosluk.filter(r => r.ref === 'h1').length === 1 && d.bosluk.length === 4, d.bosluk.map(r => r.ref));

  // 5b) SON öğede iki gerçek tıklama art arda (ikincisi bir sonraki ekrana, yani "bugünlük tamam"a düşer; başka kayıt doğurmamalı)
  await s.bekle(`q('#bosluk-ekran').getAttribute('data-oge-id')==='h2'`, { ad: 'son öğe h2' });
  await s.dokunCift('#bosluk-cozdum');
  d = await s.calistir(`return durum()`);
  K.ok('son öğede art arda iki gerçek tıklama: h2 için 1 kayıt, toplam 5', d.bosluk.filter(r => r.ref === 'h2').length === 1 && d.bosluk.length === 5, d.bosluk.map(r => r.ref));
  K.ok('toplam: kayıt kimlikleri benzersiz, her ref bir kez', new Set(d.bosluk.map(r => r.id)).size === 5 && new Set(d.bosluk.map(r => r.ref)).size === 5, d.bosluk);
  K.ok('hatalar bir kez çözüldü (cozuldu true, 2 hata)', d.hata.filter(h => h.cozuldu).length === 2, d.hata);
  const son = await s.calistir(`return {tur:q('#bosluk-ekran').getAttribute('data-oge-tur'), bitti: gorunur(q('#bosluk-bitti'))}`);
  K.ok('hepsi cevaplanınca "bugünlük tamam"', son.tur === 'bitti' && son.bitti, son);

  // 7) Cevap anında yenileme: tıklama ile yenileme art arda → ya hep ya hiç (yarım hâl yok)
  tumHatalar.push(...s.hatalar);
  await durumYukle(s, sunucu.url, tohumDurum({ kartlar: [tohumKart(1), tohumKart(2)] }));
  await s.git(sunucu.url + 'index.html#bosluk');
  await s.bekle(BOSLUK_BEKLE, { ad: 'Boşluk ekranı (2. tohum)' });
  await s.dokun('#bosluk-goster');
  await s.bekle(`gorunur(q('#bosluk-bildi'))`, { ad: 'cevap düğmeleri' });
  const m = await s._merkez('#bosluk-bildi');
  const p = (type) => s.gonder('Input.dispatchMouseEvent', { type, x: m.x, y: m.y, button: 'left', clickCount: 1 });
  await p('mousePressed'); const rel = p('mouseReleased'); const yen = s.yenile();
  await Promise.all([rel, yen]);
  await s.bekle(BOSLUK_BEKLE, { ad: 'yenileme sonrası Boşluk ekranı' });
  d = await s.calistir(`return durum()`);
  const k1 = d.kelime.find(k => k.id === 'k1');
  const hepsi = d.bosluk.length === 1 && k1.kutu === 1 && k1.sonraki > bg;
  const hic = (d.bosluk || []).length === 0 && k1.kutu === 0 && k1.sonraki === '2020-01-01';
  K.ok('cevap anında yenileme: ya tam yazım (kayıt + kart) ya hiç; yarım hâl yok', hepsi || hic, { kayit: (d.bosluk || []).length, kutu: k1.kutu, sonraki: k1.sonraki });
  K.ok('yenilemeden sonra madde tutarlı: ya k1 ön yüzle ya sıradaki k2', await s.calistir(`const i=q('#bosluk-ekran').getAttribute('data-oge-id'); return (i==='k1'||i==='k2') && gorunur(q('#bosluk-goster'))`));

  tumHatalar.push(...s.hatalar);
  K.ok('konsol hatası/istisna yok', tumHatalar.length === 0, tumHatalar);
  K.not('SINIR: yalnız sayfa yenileme ve sekme kapanma/açılma anı kapsanır (kilitlenen ekran, arka planda öldürme, kota dolması kapsam dışı).');
}, async () => { if (tarayici) await tarayici.kapat(); sunucu.kapat(); });
