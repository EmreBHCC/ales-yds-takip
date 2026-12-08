/* KAPI K4: seri rozetleri esnek seriyi kullanır; XP ve seviye DEĞİŞMEZ (goal-prompt-ab "B2", bölüm 9 K4).
   Çalıştır: node --test test/gate-k4-rozet-xp.test.js

   KARAR (kapı yazarı; IMPLEMENTATION.md "Arayüz A+B"): rozet "açılış koşulu" geçmişteki EN UZUN esnek seridir, bu yüzden
     Logic.enUzunSeri(calisma, bosluk, taban) de esnek olur: sonuç = çalışılan her gün d için Logic.seri(calisma, d, bosluk, taban) değerlerinin en büyüğü
     (hiç çalışılan gün yoksa 0). Böylece açılan rozet seri bozulunca kapanmaz (eski kural) ve rozet ile Bugün'deki seri aynı tanımı kullanır.
   Rozet metinleri: "Bir hafta" (seri-7) → "7 günlük seri", "Demirci" (seri-30) → "30 günlük seri". Diğer rozetlerin metni DEĞİŞMEZ.
   XP/seviye: bugunDurum() için eski mantığın değerleri bu dosyada SABİTLENDİ (önce/sonra karşılaştırması): xp 1098, seviye 5. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Logic = require('../logic.js');
const F = require('./bugun-fixture.js');

const cal = (...tarihler) => tarihler.map((t, i) => ({ id: 'c' + i, tarih: t, dk: 20 }));
const bos = () => ({ v: 1, ayar: { tarihler: [] }, calisma: [], deneme: [], hata: [], kelime: [], konu: {}, alesSonuc: [], soruKayit: [], silinen: {}, guncel: 1 });
const durumCal = (tarihler) => Object.assign(bos(), { calisma: cal(...tarihler) });
function aralik(bas, son, haric) { const a = []; for (let t = bas; t <= son; t = F.gunEkle(t, 1)) if (!(haric || []).includes(t)) a.push(t); return a; }
const rozet = (d, id) => Logic.oyuncu(d, 38).rozetler.find(r => r.id === id);

test('K4: rozet metinleri — Bir hafta "7 günlük seri", Demirci "30 günlük seri"; adları aynı', () => {
  const r = Logic.oyuncu(bos(), 38).rozetler;
  const a = r.find(x => x.id === 'seri-7'), b = r.find(x => x.id === 'seri-30');
  assert.equal(a.ad, 'Bir hafta'); assert.equal(a.nasil, '7 günlük seri');
  assert.equal(b.ad, 'Demirci'); assert.equal(b.nasil, '30 günlük seri');
});

test('K4: diğer rozetlerin ad/nasıl/simge metni değişmedi (Isınma hariç: ya eski ya "3 günlük seri")', () => {
  const beklenen = {
    'ilk-adim': ['İlk adım', 'İlk çalışma kaydını gir', '▲'], 'saat-10': ['On saat', 'Toplam 10 saat çalış', '●'], 'saat-50': ['Elli saat', 'Toplam 50 saat çalış', '◆'],
    'ilk-deneme': ['Sınav provası', 'İlk denemeni gir', '✚'], 'deneme-5': ['Savaş tecrübesi', '5 deneme gir', '⚔'], 'kelime-50': ['Sözlük kurdu', '50 kelime kartı ekle', '✎'],
    'kutu-4': ['Hafızada kalıcı', '10 kartı 5. kutuya çıkar', '♥'], 'hata-10': ['Hata avcısı', '10 hatayı çözüldü yap', '⚑'], 'konu-yari': ['Yolun yarısı', 'Konuların yarısını bitir', '◐']
  };
  const r = Logic.oyuncu(bos(), 38).rozetler;
  assert.equal(r.length, 12);
  Object.keys(beklenen).forEach(id => { const x = r.find(y => y.id === id); assert.deepEqual([x.ad, x.nasil, x.simge], beklenen[id], id); });
  const i = r.find(x => x.id === 'seri-3');
  assert.equal(i.ad, 'Isınma');
  assert.ok(i.nasil === '3 gün üst üste çalış' || i.nasil === '3 günlük seri', i.nasil);
});

test('K4: "Bir hafta" esnek seriyle açılır: 8 takvim gününde 7 çalışılan gün + 1 dinlenme (eski mantıkta en uzun ardışık 4)', () => {
  const d = durumCal(['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30']); // 26 Kas dinlenme
  assert.equal(rozet(d, 'seri-7').acik, true, 'seri 7 (çalışılan gün), dinlenme sayıya girmez');
});

test('K4: "Bir hafta" 6 çalışılan günle açılmaz (dinlenme günü sayıya girmez; 7 takvim günü yetmez)', () => {
  const d = durumCal(['2026-11-24', '2026-11-25', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30']);
  assert.equal(rozet(d, 'seri-7').acik, false);
});

test('K4: aynı haftada iki boş gün zinciri keser: toplam 7 çalışılan gün ama en uzun seri 6 → "Bir hafta" kapalı', () => {
  const d = durumCal(['2026-11-23', '2026-11-25', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01']); // 24 ve 26 Kas boş (aynı hafta)
  assert.equal(Logic.enUzunSeri(d.calisma), 6);
  assert.equal(rozet(d, 'seri-7').acik, false);
});

test('K4: 7 ardışık gün hâlâ "Bir hafta" açar; açılan rozet seri bozulunca kapanmaz', () => {
  const d = durumCal(aralik('2026-11-23', '2026-11-29'));
  assert.equal(rozet(d, 'seri-7').acik, true);
  d.calisma.push({ id: 'son', tarih: '2026-12-20', dk: 10 }); // aradaki uzun boşlukla seri bozuldu
  assert.equal(rozet(d, 'seri-7').acik, true, 'rozet kalır');
  assert.equal(Logic.seri(d.calisma, '2026-12-20'), 1);
});

test('K4: "Demirci": 5 hafta, her hafta 1 dinlenme → 30 çalışılan gün açar; 29 açmaz', () => {
  const dinlenme = ['2026-10-28', '2026-11-04', '2026-11-11', '2026-11-18', '2026-11-25']; // her haftanın Çarşambası
  const otuz = aralik('2026-10-26', '2026-11-29', dinlenme);
  assert.equal(otuz.length, 30);
  assert.equal(rozet(durumCal(otuz), 'seri-30').acik, true);
  const yirmidokuz = otuz.slice(1);
  assert.equal(yirmidokuz.length, 29);
  assert.equal(rozet(durumCal(yirmidokuz), 'seri-30').acik, false);
  // eski mantıkta (ardışık) en uzun seri 6 idi
  assert.equal(rozet(durumCal(otuz), 'seri-7').acik, true);
});

test('K4: Logic.enUzunSeri esnek: boş 0; dk=0 0; aynı gün iki kayıt 1; en iyi korunur; Boşluk günleri çalışmayla birleşir', () => {
  assert.equal(Logic.enUzunSeri([]), 0);
  assert.equal(Logic.enUzunSeri([{ id: 'x', tarih: '2026-11-01', dk: 0 }]), 0);
  assert.equal(Logic.enUzunSeri([{ id: 'x', tarih: '2026-11-01', dk: 5 }, { id: 'y', tarih: '2026-11-01', dk: 5 }]), 1);
  assert.equal(Logic.enUzunSeri(cal('2026-11-23', '2026-11-24', '2026-11-25', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30')), 7);
  const b = []; for (let i = 0; i < 3; i++) b.push({ id: 'b' + i, tarih: '2026-11-26', t: 1, tur: 'kart', ref: 'k' + i, sonuc: 'bildi', guncel: 1 });
  assert.equal(Logic.enUzunSeri(cal('2026-11-24', '2026-11-25', '2026-11-27'), b, 3), 4, 'Boşluk günü (taban 3) çalışılan gündür');
  assert.equal(Logic.enUzunSeri(cal('2026-11-24', '2026-11-25', '2026-11-27'), b.slice(0, 2), 3), 3, 'taban-1 sayılmaz (dinlenme olur)');
});

test('K4: enUzunSeri = çalışılan her gün için Logic.seri değerlerinin en büyüğü (rastgele 150 durum)', () => {
  let tohum = 424242;
  const rnd = () => { tohum = (tohum * 1103515245 + 12345) % 2147483648; return tohum / 2147483648; };
  for (let t = 0; t < 150; t++) {
    const p = 0.5 + rnd() * 0.45, calisma = [];
    for (let i = 0; i < 70; i++) if (rnd() < p) calisma.push({ id: 'c' + i, tarih: F.gunEkle('2026-09-01', i), dk: 10 });
    let en = 0;
    calisma.forEach(c => { en = Math.max(en, Logic.seri(calisma, c.tarih)); });
    assert.equal(Logic.enUzunSeri(calisma), en, 'durum #' + t);
  }
});

test('K4: XP ve seviye bu işten ÖNCEKİ değerle aynı: sabit örnek (bugunDurum) xp 1098, seviye 5, Gezgin', () => {
  const d = F.bugunDurum();
  assert.equal(F.bugunXpBagimsiz(d), 1098, 'önkoşul: bağımsız formül');
  const o = Logic.oyuncu(d, 38);
  assert.equal(Logic.xpHesapla(d), 1098);
  assert.equal(o.xp, 1098);
  assert.equal(o.seviye, 5);
  assert.equal(o.unvan, 'Gezgin');
  assert.equal(o.asama, 1);
  assert.equal(o.seviyeXp, 298);
  assert.equal(o.seviyeGerek, 450);
  assert.deepEqual(o.rozetler.filter(r => r.acik).map(r => r.id), ['ilk-adim', 'seri-3', 'seri-7', 'saat-10', 'ilk-deneme', 'deneme-5']);
  assert.equal(o.rozetler.length, F.ROZET_TOPLAM);
});

test('K4: XP seriden bağımsız: dinlenme günlü kayıt kümesinde de yalnız kayıtlar sayılır (30 gün × 20 dk = 600 XP, seviye 4)', () => {
  const dinlenme = ['2026-10-28', '2026-11-04', '2026-11-11', '2026-11-18', '2026-11-25'];
  const d = durumCal(aralik('2026-10-26', '2026-11-29', dinlenme));
  assert.equal(Logic.xpHesapla(d), 600);
  const o = Logic.oyuncu(d, 38);
  assert.equal(o.xp, 600); assert.equal(o.seviye, 4);
  // seri/dinlenme hesabı çağrıları XP'yi değiştirmez; Boşluk kayıtları XP'ye girmez
  if (typeof Logic.seriDetay === 'function') Logic.seriDetay(d.calisma, '2026-11-29', d.bosluk, 3);
  d.bosluk = []; for (let i = 0; i < 9; i++) d.bosluk.push({ id: 'b' + i, tarih: '2026-11-29', t: 1, tur: 'kart', ref: 'k' + i, sonuc: 'bildi', guncel: 1 });
  assert.equal(Logic.xpHesapla(d), 600);
  assert.equal(Logic.oyuncu(d, 38).seviye, 4);
});
