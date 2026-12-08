/* KAPI A3: sayaç, XP, seri, senkron birleştirme (IMPLEMENTATION.md; Pazarlık edilemez 4, K5).
   Çalıştır: node --test test/gate-a3-sayac.test.js

   VARSAYIM: "durumda saklanan sayaç alanı yok" davranışla sınanır (anahtar adı aranmaz): durumda sayac/bosluSayac
             gibi alanlara uydurma değer konsa da bosluSayac yalnız kayıtlardan sayar; kayıt silinince 1 düşer.
   VARSAYIM: seri(calisma, bg, bosluk) taban verilmezse taban BOSLUK_SABIT.TABAN (3) alınır.
   VARSAYIM: bosluDurumu eksik/geçersiz ayar.bosluk'ta varsayılana (3/10) düşer. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Logic = require('../logic.js');

const BG = '2026-12-02';
const SIMDI = 1796200000000;
function fn(ad) {
  if (typeof Logic[ad] !== 'function') assert.fail('Logic.' + ad + ' yok: Boşluk modu mantığı henüz yazılmadı');
  return Logic[ad];
}
const gun = (n) => Logic.gunEkle(BG, n); // n=0 bugün, -1 dün
const kayit = (id, tarih, ek) => Object.assign({ id: id, tarih: tarih, t: SIMDI, tur: 'kart', ref: 'k-' + id, sonuc: 'bildi', guncel: SIMDI }, ek || {});
const hepsi = (tarih, n, onek) => { const a = []; for (let i = 0; i < n; i++) a.push(kayit((onek || 'r') + tarih + '-' + i, tarih)); return a; };
function durumKur(ek) {
  return Object.assign({
    v: 1, ayar: { tarihler: [], ydsHedef: 80, alesHedefNet: 40, haftalikSaat: 5 },
    calisma: [], deneme: [], hata: [], kelime: [], konu: {}, alesSonuc: [], soruKayit: [], silinen: {}, guncel: 1
  }, ek || {});
}
function sahteDepo(durum) {
  let ham = JSON.stringify(durum);
  const d = { yazim: 0, oku() { return JSON.parse(ham); }, yaz(y) { d.yazim++; ham = JSON.stringify(y); } };
  return d;
}

test('A3: bosluSayac: yalnız bugünün kayıtları; eksik alan 0', () => {
  const s = fn('bosluSayac');
  const bosluk = [].concat(hepsi(BG, 4), hepsi(gun(-1), 5, 'd'), hepsi(gun(1), 2, 'y'));
  assert.equal(s(durumKur({ bosluk: bosluk }), BG), 4);
  assert.equal(s(durumKur({ bosluk: bosluk }), gun(-1)), 5);
  assert.equal(s(durumKur({ bosluk: [] }), BG), 0);
  assert.equal(s(durumKur(), BG), 0, 'bosluk alanı yoksa 0');
  assert.equal(s({}, BG), 0, 'boş durum nesnesi');
});

test('A3: sayaç yalnız kayıtlardan türer: sahte sayaç alanları yok sayılır, kayıt silinince 1 düşer', () => {
  const s = fn('bosluSayac');
  const d = durumKur({ bosluk: hepsi(BG, 5) });
  d.sayac = 99; d.bosluSayac = 99; d.ayar.bosluk = { taban: 3, hedef: 10, sayac: 99, sayi: 99 }; d.bosluSayi = 99;
  assert.equal(s(d, BG), 5, 'saklanan sayı alanları sayacı etkilememeli');
  d.bosluk.splice(2, 1);
  assert.equal(s(d, BG), 4, 'kayıt silinince sayaç 1 düşmeli');
  d.bosluk = [];
  assert.equal(s(d, BG), 0);
});

test('A3: bosluCevapla sonrası yazılan durumda sayaç = kayıt sayısı; ayrıca saklanan sayı yok', () => {
  const ks = [1, 2, 3].map(i => ({ id: 'k' + i, en: 'e', tr: 't', ornek: '', kutu: 0, sonraki: '2026-11-0' + i }));
  const depo = sahteDepo(durumKur({ kelime: ks }));
  ks.forEach((k, i) => fn('bosluCevapla')(depo, { tur: 'kart', id: k.id, kart: k }, 'bildi', BG, SIMDI + i));
  const y = depo.oku();
  assert.equal(fn('bosluSayac')(y, BG), 3);
  y.bosluk.pop();
  assert.equal(fn('bosluSayac')(y, BG), 2, 'son kayıt silinince 1 düşer; durumdaki başka bir sayaç tutmuyor');
});

test('A3: bosluDurumu: {sayi, taban, hedef, tabanTamam, hedefTamam}', () => {
  const f = fn('bosluDurumu');
  const d = (n, ayar) => durumKur({ bosluk: hepsi(BG, n), ayar: Object.assign({ tarihler: [] }, ayar === undefined ? {} : { bosluk: ayar }) });
  assert.deepEqual(f(d(2), BG), { sayi: 2, taban: 3, hedef: 10, tabanTamam: false, hedefTamam: false });
  assert.deepEqual(f(d(3), BG), { sayi: 3, taban: 3, hedef: 10, tabanTamam: true, hedefTamam: false });
  assert.deepEqual(f(d(9), BG), { sayi: 9, taban: 3, hedef: 10, tabanTamam: true, hedefTamam: false });
  assert.deepEqual(f(d(10), BG), { sayi: 10, taban: 3, hedef: 10, tabanTamam: true, hedefTamam: true });
  assert.deepEqual(f(d(14), BG), { sayi: 14, taban: 3, hedef: 10, tabanTamam: true, hedefTamam: true }, 'hedef aşılınca ceza/duraklama yok, durum tamam kalır');
  assert.deepEqual(f(d(6, { taban: 5, hedef: 7 }), BG), { sayi: 6, taban: 5, hedef: 7, tabanTamam: true, hedefTamam: false });
  assert.deepEqual(f(d(4, { taban: 5, hedef: 7 }), BG), { sayi: 4, taban: 5, hedef: 7, tabanTamam: false, hedefTamam: false });
  assert.deepEqual(f(d(4, { taban: 'abc', hedef: 99 }), BG), { sayi: 4, taban: 3, hedef: 10, tabanTamam: true, hedefTamam: false }, 'geçersiz ayar varsayılana düşer');
});

test('A3: XP — bildi: kutu+1 → +3 XP; hata çözüldü → +8 XP; bilemedi (kutu 0) → 0', () => {
  const k = { id: 'k1', en: 'a', tr: 'b', ornek: '', kutu: 0, sonraki: '2026-11-01' };
  const h = { id: 'h1', tarih: '2026-11-01', sinav: 'yds', konu: 'x', neden: 'Bilgi eksiği', not: '', cozuldu: false };
  const depo = sahteDepo(durumKur({ kelime: [k, Object.assign({}, k, { id: 'k2' })], hata: [h] }));
  const x0 = Logic.xpHesapla(depo.oku());
  fn('bosluCevapla')(depo, { tur: 'kart', id: 'k1', kart: k }, 'bildi', BG, SIMDI);
  const x1 = Logic.xpHesapla(depo.oku());
  assert.equal(x1 - x0, 3, 'bildi: +3 XP, bir kez');
  fn('bosluCevapla')(depo, { tur: 'hata', id: 'h1', hata: h }, 'cozdu', BG, SIMDI + 1);
  const x2 = Logic.xpHesapla(depo.oku());
  assert.equal(x2 - x1, 8, 'hata çözüldü: +8 XP');
  fn('bosluCevapla')(depo, { tur: 'kart', id: 'k2', kart: Object.assign({}, k, { id: 'k2' }) }, 'bilemedi', BG, SIMDI + 2);
  assert.equal(Logic.xpHesapla(depo.oku()) - x2, 0, 'kutu 0 bilemedi: XP değişmez');
});

test('A3: XP — aynı cevabın ikinci (çift dokunuş) çağrısı XP\'yi ikinci kez artırmaz', () => {
  const k = { id: 'k1', en: 'a', tr: 'b', ornek: '', kutu: 0, sonraki: '2026-11-01' };
  const depo = sahteDepo(durumKur({ kelime: [k] }));
  const oge = { tur: 'kart', id: 'k1', kart: k };
  fn('bosluCevapla')(depo, oge, 'bildi', BG, SIMDI);
  const x1 = Logic.xpHesapla(depo.oku());
  fn('bosluCevapla')(depo, oge, 'bildi', BG, SIMDI + 1);
  assert.equal(Logic.xpHesapla(depo.oku()), x1);
});

test('A3: bosluk kaydını tek başına eklemek XP\'yi değiştirmez (çift sayım yok)', () => {
  const d = durumKur({ kelime: [{ id: 'k1', en: 'a', tr: 'b', ornek: '', kutu: 2, sonraki: gun(3) }] });
  const once = Logic.xpHesapla(d);
  d.bosluk = hepsi(BG, 7);
  assert.equal(Logic.xpHesapla(d), once);
  d.bosluk = hepsi(BG, 7).concat([kayit('h', BG, { tur: 'hata', ref: 'h1', sonuc: 'cozdu' })]);
  assert.equal(Logic.xpHesapla(d), once);
  assert.equal(once, 6, 'taban değer: kutu 2 → 6 XP (mevcut kural)');
});

test('A3: seri — taban sayısı kadar Boşluk cevabı o günü seriye sayar, taban-1 saymaz', () => {
  assert.equal(Logic.seri([], BG, hepsi(BG, 3), 3), 1);
  assert.equal(Logic.seri([], BG, hepsi(BG, 2), 3), 0);
  assert.equal(Logic.seri([], BG, hepsi(BG, 10), 3), 1);
  assert.equal(Logic.seri([], BG, hepsi(BG, 5), 5), 1);
  assert.equal(Logic.seri([], BG, hepsi(BG, 4), 5), 0);
  assert.equal(Logic.seri([], BG, hepsi(BG, 1), 1), 1);
  assert.equal(Logic.seri([], BG, [], 3), 0);
});

test('A3: seri — bugün taban altındaysa dünden sayılır; üst üste günler birikir', () => {
  const b = [].concat(hepsi(BG, 2, 'a'), hepsi(gun(-1), 3, 'b'), hepsi(gun(-2), 3, 'c'));
  assert.equal(Logic.seri([], BG, b, 3), 2, 'bugün 2 (<3) sayılmaz; dün ve evvelsi gün 2 gün');
  const b2 = [].concat(hepsi(BG, 3, 'a'), hepsi(gun(-1), 3, 'b'), hepsi(gun(-2), 3, 'c'));
  assert.equal(Logic.seri([], BG, b2, 3), 3);
  const b3 = [].concat(hepsi(BG, 3, 'a'), hepsi(gun(-1), 2, 'b'), hepsi(gun(-2), 3, 'c'));
  assert.equal(Logic.seri([], BG, b3, 3), 2, 'dün taban altında: o gün dinlenme günü olur (haftada 1 hak), seri sürer; dinlenme sayıya girmez [arayuz-ab: eskiden 1, seri kırılırdı]');
});

test('A3: seri — calisma dk>0 ile birleşir (VEYA); dk=0 sayılmaz; tarih t değil tarih alanıdır', () => {
  const calisma = [{ id: 'c1', tarih: gun(-1), dk: 20 }, { id: 'c2', tarih: gun(-2), dk: 0 }];
  assert.equal(Logic.seri(calisma, BG, hepsi(BG, 3), 3), 2, 'bugün Boşluk, dün çalışma');
  assert.equal(Logic.seri(calisma, BG, hepsi(gun(-2), 3), 3), 2, 'bugün yok; dünden başlar: dün (çalışma) + evvelsi gün (Boşluk tabanı) = 2');
});

test('A3: seri — dün çalışma, evvelsi gün Boşluk tabanı: birleşik 2 gün', () => {
  const calisma = [{ id: 'c1', tarih: gun(-1), dk: 20 }];
  assert.equal(Logic.seri(calisma, BG, hepsi(gun(-2), 3), 3), 2);
  // aynı gün hem çalışma hem taban altı Boşluk: çalışma yeter
  assert.equal(Logic.seri([{ id: 'c', tarih: BG, dk: 5 }], BG, hepsi(BG, 1), 3), 1);
  // aynı günde 2 Boşluk + dk>0 çalışma: tek gün
  assert.equal(Logic.seri([{ id: 'c', tarih: BG, dk: 5 }], BG, hepsi(BG, 2), 3), 1);
});

test('A3: eski çağrı seri(calisma, bg) eskisi gibi', () => {
  const c = (t, dk) => ({ id: 'c' + t, tarih: t, dk: dk });
  assert.equal(Logic.seri([], BG), 0);
  assert.equal(Logic.seri([c(BG, 30)], BG), 1);
  assert.equal(Logic.seri([c(gun(-1), 30), c(gun(-2), 15), c(gun(-4), 15)], BG), 3, 'bugün boşsa dünden; gun(-3) haftanın tek dinlenme günü, sayıya girmez [arayuz-ab: eskiden 2, seri kırılırdı]');
  assert.equal(Logic.seri([c(BG, 0), c(gun(-1), 30)], BG), 1);
  assert.equal(Logic.seri([c(gun(-2), 30)], BG), 1, 'dün dinlenme günü (hak tüketilir), bugün henüz çalışılmadı: seri sürer [arayuz-ab: eskiden 0]');
  const cal = [c(BG, 10), c(gun(-1), 10), c(gun(-2), 10)];
  assert.equal(Logic.seri(cal, BG, undefined, undefined), Logic.seri(cal, BG));
  assert.equal(Logic.seri(cal, BG, [], 3), Logic.seri(cal, BG));
  assert.equal(Logic.seri(cal, BG, hepsi(gun(-5), 2), 3), 3, 'ilgisiz Boşluk kaydı sonucu değiştirmez');
});

test('A3: seri — taban verilmezse varsayılan taban 3', () => {
  assert.equal(Logic.seri([], BG, hepsi(BG, 3)), 1);
  assert.equal(Logic.seri([], BG, hepsi(BG, 2)), 0);
});

test('A3: enUzunSeri — Boşluk günleri çalışma günleriyle birleşir; eski çağrı eskisi gibi', () => {
  const c = (t) => ({ id: 'c' + t, tarih: t, dk: 10 });
  assert.equal(Logic.enUzunSeri([]), 0);
  assert.equal(Logic.enUzunSeri([c(gun(-3)), c(gun(-2)), c(gun(0))]), 3, 'esnek: gun(-1) haftanın tek dinlenme günü, -3,-2,0 tek zincir [arayuz-ab: eskiden 2, 0 ayrıydı]');
  const b = hepsi(gun(-1), 3, 'x');
  assert.equal(Logic.enUzunSeri([c(gun(-3)), c(gun(-2)), c(gun(0))], b, 3), 4, 'gun(-1) Boşluk tabanı: 4 gün ardışık');
  assert.equal(Logic.enUzunSeri([c(gun(-3)), c(gun(-2)), c(gun(0))], hepsi(gun(-1), 2, 'x'), 3), 3, 'taban-1 saymaz: gun(-1) dinlenme günü kalır, zincir 3 (taban sayısı olsaydı 4) [arayuz-ab: eskiden 2]');
  assert.equal(Logic.enUzunSeri([], [].concat(hepsi(gun(-1), 3, 'p'), hepsi(gun(0), 3, 'q')), 3), 2, 'yalnız Boşluk günleri');
  assert.equal(Logic.enUzunSeri([c(gun(0))], undefined, undefined), 1);
});

function birlesikTaban(ek) {
  return durumKur(ek);
}
test('A3: durumBirlestir bosluk dizisini id ile birleştirir (iki cihazın kayıtları, çakışmada yeni guncel)', () => {
  const a = birlesikTaban({ guncel: 100, bosluk: [kayit('r1', BG, { guncel: 10 }), kayit('r2', BG, { guncel: 10, sonuc: 'bildi' })] });
  const b = birlesikTaban({ guncel: 200, bosluk: [kayit('r2', BG, { guncel: 20, sonuc: 'bilemedi' }), kayit('r3', BG, { guncel: 15 })] });
  const m = Logic.durumBirlestir(a, b);
  assert.ok(Array.isArray(m.bosluk), 'birleşik durumda bosluk dizisi olmalı');
  assert.deepEqual(m.bosluk.map(r => r.id).sort(), ['r1', 'r2', 'r3']);
  assert.equal(m.bosluk.find(r => r.id === 'r2').sonuc, 'bilemedi', 'çakışmada daha yeni guncel kazanır');
  assert.equal(m.bosluk.length, 3, 'çift kayıt yok');
  const ters = Logic.durumBirlestir(b, a);
  assert.deepEqual(ters.bosluk.map(r => r.id).sort(), ['r1', 'r2', 'r3'], 'sıra bağımsız');
});

test('A3: durumBirlestir silinen bosluk kaydını geri getirmez (ve sayaç düşük kalır)', () => {
  const r1 = kayit('r1', BG, { guncel: 100 }), r2 = kayit('r2', BG, { guncel: 100 });
  const silenSurum = birlesikTaban({ guncel: 300, bosluk: [r2], silinen: { r1: 250 } });
  const eskiSurum = birlesikTaban({ guncel: 200, bosluk: [r1, r2] });
  [Logic.durumBirlestir(silenSurum, eskiSurum), Logic.durumBirlestir(eskiSurum, silenSurum)].forEach((m) => {
    assert.deepEqual(m.bosluk.map(r => r.id), ['r2'], 'silinen r1 geri gelmemeli');
    assert.equal(fn('bosluSayac')(m, BG), 1);
    assert.ok(m.silinen.r1 >= 250, 'silme izi korunmalı');
  });
});

test('A3: durumBirlestir bosluk alanı olmayan eski cihazla istisnasız çalışır', () => {
  const yeni = birlesikTaban({ guncel: 200, bosluk: [kayit('r1', BG, { guncel: 10 })] });
  const eski = birlesikTaban({ guncel: 100 });
  assert.equal(eski.bosluk, undefined);
  let m;
  assert.doesNotThrow(() => { m = Logic.durumBirlestir(yeni, eski); });
  assert.deepEqual(m.bosluk.map(r => r.id), ['r1']);
  assert.doesNotThrow(() => { m = Logic.durumBirlestir(eski, yeni); });
  assert.deepEqual(m.bosluk.map(r => r.id), ['r1']);
  const ikisiBos = Logic.durumBirlestir(eski, birlesikTaban({ guncel: 50 }));
  assert.ok(Array.isArray(ikisiBos.bosluk) && ikisiBos.bosluk.length === 0, 'ikisinde de yoksa boş dizi');
});
