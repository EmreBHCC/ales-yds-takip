// KAPI B1: Emre'nin cümlesi, adım adım, gerçek headless Chrome'da (390×844, mobil).
// "Telefonda tek dokunuşla Boşluk açılır, ilk madde ekranda; 3 kart cevaplanır; sekme kapanır; yeniden açılınca
//  3 kayıt, sayaç 3/10, kart durumları değişmiş."
// Çalıştır: node test/gate-b1-cumle.mjs   (CHROME ortam değişkeni ile Chrome yolu verilebilir)
//
// VARSAYIM: "dokunuş" = gerçek fare girdisi (Input.dispatchMouseEvent), uygulama açıkken sayılır; ≤1 şartı #bosluk-ac içindir.
// VARSAYIM: yeniden açış `#bosluk` adresinedir (manifest start_url); Bugün'e dönüşte #bosluk-ac metni de "bugün 3/10" içerir.
// VARSAYIM: kuyruk sırası göreli gecikme oranına göredir (arayuz-ab); tohum, k1,k2,k3,k4... sırasını verecek biçimde kurulur (k2'nin tarihi bugüne göre hesaplanır).
// VARSAYIM: sabit değerler (hedef 10) elle yazılıdır.
// [arayuz-ab] Göreli gecikme sırası (oran = gecikme / max(1, KUTU_GUN[kutu])): kutusu >0 olan kart sırada geride kalırdı. Kartı beklenen yerinde tutmak için
// sonraki tarihi BUGÜNE GÖRE hesaplanır (sabit tarih değil): oran gün geçtikçe kaymaz.
const yerelGun = (fark) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - fark); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const gecikmeOnce = (tarih) => Math.round((Date.now() - new Date(tarih + 'T12:00:00').getTime()) / 86400000);
import { sunucuBaslat, tarayiciBaslat, kontrolYarat, tohumDurum, tohumKart, durumYukle } from './chrome-yardimci.mjs';

const K = kontrolYarat('B1 cümle: 390×844 tek dokunuş → 3 cevap → sekme kapat → yeniden aç');
const sunucu = await sunucuBaslat();
let tarayici = null;

await K.calistir(async () => {
  tarayici = await tarayiciBaslat();
  let s = await tarayici.sayfaAc({ genislik: 390, yukseklik: 844, mobil: true });

  // Tohum: eski kullanıcı durumu (bosluk alanı yok), 5 vadesi gelmiş kart; k2 kutu 2 (bilemedi → 0 olacak)
  // [arayuz-ab] k2'nin gecikmesi = 3 × k1'in gecikmesi − 1 (kutu 2 → gün aralığı 3): oranı k1'in hemen altında, k3'ün üstünde → sıra eskisi gibi k1,k2,k3,k4,k5
  const k2Sonraki = yerelGun(3 * gecikmeOnce('2020-01-01') - 1);
  const kartlar = [tohumKart(1), tohumKart(2, { kutu: 2, sonraki: k2Sonraki }), tohumKart(3), tohumKart(4), tohumKart(5)];
  await durumYukle(s, sunucu.url, tohumDurum({ kartlar }));
  await s.git(sunucu.url + 'index.html#bugun');
  await s.bekle(`q('#ana') && q('#ana').children.length>0`, { ad: 'Bugün çizildi' });
  const bg = await s.calistir(`return bg()`);
  K.ok('telefon boyutu: sayfa 390 px genişlikte düzenlenir (mobil emülasyon, 844 yükseklik)', await s.calistir(`return innerWidth===390 && innerHeight===844`), await s.calistir(`return [innerWidth, innerHeight]`));

  // Bugün: Boşluk girişi
  const giris = await s.calistir(`const a=q('#bosluk-ac'); if(!a) return null; const b=a.getBoundingClientRect(); const ilk=q('#ana').firstElementChild; return {etiket:a.tagName, href:a.getAttribute('href'), yuk:b.height, metin:a.textContent.replace(/\\s+/g,' ').trim(), enUstte: ilk===a||(!!ilk&&ilk.contains(a))};`);
  if (!giris) K.dur('Bugün\'de #bosluk-ac var', 'Boşluk modu henüz yok: #bosluk-ac bulunamadı');
  K.ok('#bosluk-ac bir <a href="#bosluk">', giris.etiket === 'A' && giris.href === '#bosluk', giris);
  K.ok('#bosluk-ac ≥64 px yüksek', giris.yuk >= 64, giris.yuk);
  K.ok('#bosluk-ac #ana\'nın en üstünde', giris.enUstte);
  K.ok('#bosluk-ac metni "Boşluk" ve "bugün 0/10" içerir', /Boşluk/.test(giris.metin) && /bugün 0\/10/.test(giris.metin), giris.metin);

  // TEK dokunuş
  s.dokunus = 0;
  await s.dokun('#bosluk-ac');
  await s.bekle(`q('#bosluk-ekran') && q('#bosluk-ekran').getAttribute('data-oge-tur')`, { ad: 'Boşluk ekranında ilk madde' });
  K.ok('ilk madde ekranda; dokunuş sayısı ≤1', s.dokunus <= 1, s.dokunus);
  const ilk = await s.calistir(`const e=q('#bosluk-ekran'); return {tur:e.getAttribute('data-oge-tur'), id:e.getAttribute('data-oge-id'), on:(q('#bosluk-on')||{}).textContent, hash:location.hash, govde:document.body.classList.contains('bosluk-modu'), sayac:(q('#bosluk-sayac')||{}).textContent};`);
  K.ok('ilk madde kart ve k1 (kuyruk sırası)', ilk.tur === 'kart' && ilk.id === 'k1', ilk);
  K.ok('ön yüz metni kartın en\'ini içerir', (ilk.on || '').includes('alpha1'), ilk.on);
  K.ok('rota #bosluk ve body.bosluk-modu', ilk.hash === '#bosluk' && ilk.govde, ilk);
  K.ok('sayaç "bugün 0/10"', /bugün 0\/10/.test((ilk.sayac || '').replace(/\s+/g, ' ')), ilk.sayac);

  // 3 kartı cevapla: k1 bildi, k2 bilemedi, k3 bildi
  const sonuclar = ['bildi', 'bilemedi', 'bildi'];
  for (let i = 1; i <= 3; i++) {
    const beklenenId = 'k' + i;
    const simdiki = await s.calistir(`return q('#bosluk-ekran').getAttribute('data-oge-id')`);
    K.ok(`${i}. madde ${beklenenId}`, simdiki === beklenenId, simdiki);
    await s.dokun('#bosluk-goster');
    await s.bekle(`gorunur(q('#bosluk-arka'))`, { ad: 'karşılık göründü' });
    const arka = await s.calistir(`return q('#bosluk-arka').textContent`);
    K.ok(`${i}. kart karşılığı gösterir (beta${i})`, arka.includes('beta' + i), arka);
    await s.dokun(sonuclar[i - 1] === 'bildi' ? '#bosluk-bildi' : '#bosluk-bilmedi');
    // kayıt anında kalıcı olmalı (arayüzün yeniden çizilmesini beklemeden)
    const n = await s.calistir(`const d=durum(); return d && d.bosluk ? d.bosluk.length : -1`);
    K.ok(`${i}. cevap anında localStorage'a yazıldı (bosluk ${i} kayıt)`, n === i, n);
    await s.bekle(`q('#bosluk-ekran').getAttribute('data-oge-id') !== '${beklenenId}'`, { ad: 'sıradaki madde geldi' });
    const sayac = await s.calistir(`return q('#bosluk-sayac').textContent.replace(/\\s+/g,' ')`);
    K.ok(`${i}. cevaptan sonra sayaç "bugün ${i}/10"`, new RegExp('bugün ' + i + '/10').test(sayac), sayac);
  }

  // Sekmeyi KAPAT, aynı profilde yeni sekme aç
  const eskiHatalar = [...s.hatalar];
  s = await tarayici.yenidenAc(s, { genislik: 390, yukseklik: 844, mobil: true });
  await s.git(sunucu.url + 'index.html#bosluk');
  await s.bekle(`q('#bosluk-ekran') && q('#bosluk-ekran').getAttribute('data-oge-tur')`, { ad: 'yeniden açılışta Boşluk ekranı' });

  const d = await s.calistir(`return durum()`);
  const b = d.bosluk || [];
  K.ok('yeniden açılışta durum.bosluk 3 kayıt', b.length === 3, b.length);
  K.ok('kayıtlar sırayla k1,k2,k3; sonuçlar bildi,bilemedi,bildi', JSON.stringify(b.map(r => [r.ref, r.sonuc])) === JSON.stringify([['k1', 'bildi'], ['k2', 'bilemedi'], ['k3', 'bildi']]), b.map(r => [r.ref, r.sonuc]));
  K.ok('kayıtlar tur=kart, tarih=bugün, benzersiz id', b.every(r => r.tur === 'kart' && r.tarih === bg && typeof r.id === 'string') && new Set(b.map(r => r.id)).size === 3, b);
  const kart = (id) => d.kelime.find(k => k.id === id);
  K.ok('k1: kutu 0→1, son=bugün', kart('k1').kutu === 1 && kart('k1').son === bg, kart('k1'));
  K.ok('k2: kutu 2→0, son=bugün, yarına ertelendi', kart('k2').kutu === 0 && kart('k2').son === bg && kart('k2').sonraki > bg, kart('k2'));
  K.ok('k3: kutu 0→1', kart('k3').kutu === 1 && kart('k3').son === bg, kart('k3'));
  K.ok('k4, k5 dokunulmamış', kart('k4').kutu === 0 && kart('k4').sonraki === '2020-01-04' && kart('k5').sonraki === '2020-01-05', [kart('k4'), kart('k5')]);

  const ekran = await s.calistir(`const e=q('#bosluk-ekran'); return {tur:e.getAttribute('data-oge-tur'), id:e.getAttribute('data-oge-id'), sayac:q('#bosluk-sayac').textContent.replace(/\\s+/g,' '), goster:gorunur(q('#bosluk-goster')), arka:gorunur(q('#bosluk-arka'))};`);
  K.ok('yeniden açılışta sayaç "bugün 3/10"', /bugün 3\/10/.test(ekran.sayac), ekran.sayac);
  K.ok('sıradaki madde k4, ön yüzle (cevaplananlar tekrar gelmedi)', ekran.tur === 'kart' && ekran.id === 'k4' && ekran.goster && !ekran.arka, ekran);

  // Bugün'e dönüşte giriş düğmesi de sayacı gösterir
  await s.dokun('#bosluk-cik');
  await s.bekle(`q('#bosluk-ac')`, { ad: 'Bugün\'e dönüldü' });
  const ac = await s.calistir(`return {hash:location.hash, metin:q('#bosluk-ac').textContent.replace(/\\s+/g,' ')}`);
  K.ok('#bosluk-cik #bugun\'e döner', ac.hash === '#bugun', ac.hash);
  K.ok('Bugün\'de #bosluk-ac "bugün 3/10" der', /bugün 3\/10/.test(ac.metin), ac.metin);

  K.ok('konsol hatası/istisna yok', s.hatalar.length + eskiHatalar.length === 0, [...eskiHatalar, ...s.hatalar]);
}, async () => { if (tarayici) await tarayici.kapat(); sunucu.kapat(); });
