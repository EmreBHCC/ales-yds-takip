/* KAPI A1: anlık kayıt (IMPLEMENTATION.md "bosluCevapla", Pazarlık edilemez 1, K3).
   Çalıştır: node --test test/gate-a1-anlik-kayit.test.js

   VARSAYIM: oge, bosluKuyruk'un ürettiği biçimde elle kurulur: {tur:'kart', id, kart} / {tur:'hata', id, hata}.
   VARSAYIM: kayıt.t === simdi (cevap anı); kayıt.guncel yalnız sayı olarak aranır (kartCevapla Date.now() kullanır).
   VARSAYIM: 'bildi'|'bilemedi'|'cozdu' dışı bir sonuç ('sonra' dahil) uygulanmaz: uygulandi:false, yaz çağrılmaz
             ("Sonra" kayıt üretmez; UI'daki Sonra düğmesi bu işleve hiç gitmez, burada yalnız savunma).
   VARSAYIM: bosluCevapla eşzamanlıdır (Promise dönmez); depo.yaz dönmeden önce çağrılmış olmalıdır. */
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
function durumKur(ek) {
  return Object.assign({
    v: 1, ayar: { tarihler: [], ydsHedef: 80, alesHedefNet: 40, haftalikSaat: 5 },
    calisma: [{ id: 'c1', tarih: '2026-12-01', sinav: 'yds', konu: 'x', dk: 30 }], deneme: [], hata: [], kelime: [], konu: {},
    alesSonuc: [], soruKayit: [], silinen: {}, guncel: 1
  }, ek || {});
}
function kart(id, ek) { return Object.assign({ id: id, en: 'en-' + id, tr: 'tr-' + id, ornek: '', kutu: 0, sonraki: '2026-11-30' }, ek || {}); }
function hata(id, ek) { return Object.assign({ id: id, tarih: '2026-11-20', sinav: 'yds', konu: 'konu-' + id, neden: 'Bilgi eksiği', not: '', cozuldu: false }, ek || {}); }
/* JSON string tutan sahte depo: oku() her seferinde yeniden ayrıştırır (gerçek localStorage gibi). */
function sahteDepo(durum) {
  let ham = JSON.stringify(durum);
  const d = {
    yazimlar: [], donuldu: false, yazDonmedenOnce: [],
    oku() { return JSON.parse(ham); },
    yaz(yeni) { d.yazimlar.push(JSON.parse(JSON.stringify(yeni))); d.yazDonmedenOnce.push(!d.donuldu); ham = JSON.stringify(yeni); }
  };
  return d;
}
function cevapla(depo, oge, sonuc, bg, simdi) {
  depo.donuldu = false;
  const s = fn('bosluCevapla')(depo, oge, sonuc, bg || BG, simdi === undefined ? SIMDI : simdi);
  depo.donuldu = true;
  assert.ok(s && typeof s === 'object' && typeof s.then !== 'function', 'bosluCevapla eşzamanlı nesne dönmeli');
  return s;
}
const kartOge = (k) => ({ tur: 'kart', id: k.id, kart: k });
const hataOge = (h) => ({ tur: 'hata', id: h.id, hata: h });

test('A1: Logic.bosluCevapla var', () => { fn('bosluCevapla'); });

test('A1: bildi: yaz tam bir kez, dönmeden önce; kart + bosluk kaydı AYNI yazımda', () => {
  const k = kart('k1', { kutu: 0 });
  const depo = sahteDepo(durumKur({ kelime: [k, kart('k2')] }));
  const s = cevapla(depo, kartOge(k), 'bildi');
  assert.equal(s.uygulandi, true);
  assert.equal(depo.yazimlar.length, 1, 'depo.yaz tam bir kez çağrılmalı');
  assert.equal(depo.yazDonmedenOnce[0], true, 'yaz, bosluCevapla dönmeden önce çağrılmalı');
  const y = depo.yazimlar[0];
  assert.equal(y.bosluk.length, 1, 'yazılan durumda bosluk kaydı olmalı');
  const k1 = y.kelime.find(x => x.id === 'k1');
  assert.equal(k1.kutu, 1, 'yazılan AYNI durumda kart kutusu da değişmiş olmalı');
  assert.equal(k1.son, BG);
  assert.equal(k1.sonraki, Logic.kartCevapla(k, true, BG).sonraki);
});

test('A1: kayıt şeması (id, tarih, t, tur, ref, sonuc, guncel)', () => {
  const k = kart('k1');
  const depo = sahteDepo(durumKur({ kelime: [k] }));
  const s = cevapla(depo, kartOge(k), 'bildi');
  const r = depo.yazimlar[0].bosluk[0];
  assert.equal(typeof r.id, 'string'); assert.ok(r.id.length > 0);
  assert.equal(r.tarih, BG);
  assert.equal(r.t, SIMDI);
  assert.equal(r.tur, 'kart');
  assert.equal(r.ref, 'k1');
  assert.equal(r.sonuc, 'bildi');
  assert.equal(typeof r.guncel, 'number'); assert.ok(r.guncel > 0);
  assert.deepEqual(s.kayit, r, 'dönen kayit, yazılan kayıtla aynı olmalı');
});

test('A1: yeniden yükleme sonrası cevap kaydı + kart durumu duruyor (bilemedi: kutu 0, yarına)', () => {
  const k = kart('k1', { kutu: 3, sonraki: '2026-12-01' });
  const baslangic = durumKur({ kelime: [k, kart('k2', { kutu: 2 })] });
  const depo = sahteDepo(baslangic);
  cevapla(depo, kartOge(k), 'bilemedi');
  const yuklu = depo.oku(); // "sayfa yenilendi"
  assert.equal(yuklu.bosluk.length, 1);
  assert.equal(yuklu.bosluk[0].sonuc, 'bilemedi');
  const k1 = yuklu.kelime.find(x => x.id === 'k1');
  assert.equal(k1.kutu, 0);
  assert.equal(k1.son, BG);
  assert.equal(k1.sonraki, '2026-12-03');
  assert.deepEqual(yuklu.kelime.find(x => x.id === 'k2'), baslangic.kelime[1], 'dokunulmayan kart aynen kalmalı');
  assert.deepEqual(yuklu.calisma, baslangic.calisma, 'başka alanlar korunmalı');
});

test('A1: hata çözdü: cozuldu/cozulduTarih/guncel + kayıt aynı yazımda', () => {
  const h = hata('h1');
  const depo = sahteDepo(durumKur({ hata: [h, hata('h2')] }));
  const s = cevapla(depo, hataOge(h), 'cozdu');
  assert.equal(s.uygulandi, true);
  assert.equal(depo.yazimlar.length, 1);
  const y = depo.yazimlar[0];
  const h1 = y.hata.find(x => x.id === 'h1');
  assert.equal(h1.cozuldu, true);
  assert.equal(h1.cozulduTarih, BG);
  assert.equal(h1.guncel, SIMDI);
  assert.equal(y.hata.find(x => x.id === 'h2').cozuldu, false);
  assert.equal(y.bosluk.length, 1);
  assert.equal(y.bosluk[0].tur, 'hata');
  assert.equal(y.bosluk[0].ref, 'h1');
  assert.equal(y.bosluk[0].sonuc, 'cozdu');
});

test('A1: çift dokunuş (aynı öğeye ikinci çağrı): uygulandi:false, yaz yok, çift kayıt 0 — kart', () => {
  const k = kart('k1');
  const depo = sahteDepo(durumKur({ kelime: [k] }));
  const eskiOge = kartOge(k); // arayüzün elinde kalan eski öğe
  assert.equal(cevapla(depo, eskiOge, 'bildi').uygulandi, true);
  const ikinci = cevapla(depo, eskiOge, 'bildi');
  assert.equal(ikinci.uygulandi, false);
  assert.equal(depo.yazimlar.length, 1, 'ikinci çağrı yaz çağırmamalı');
  assert.equal(depo.oku().bosluk.length, 1);
  assert.equal(depo.oku().kelime[0].kutu, 1, 'kutu ikinci kez ilerlememeli');
});

test('A1: çift dokunuş: bilemedi sonrası farklı sonuçla ikinci çağrı da uygulanmaz', () => {
  const k = kart('k1', { kutu: 2 });
  const depo = sahteDepo(durumKur({ kelime: [k] }));
  const oge = kartOge(k);
  assert.equal(cevapla(depo, oge, 'bilemedi').uygulandi, true);
  assert.equal(cevapla(depo, oge, 'bildi').uygulandi, false);
  assert.equal(depo.yazimlar.length, 1);
  assert.equal(depo.oku().bosluk.length, 1);
  assert.equal(depo.oku().kelime[0].kutu, 0);
});

test('A1: çift dokunuş — hata', () => {
  const h = hata('h1');
  const depo = sahteDepo(durumKur({ hata: [h] }));
  const oge = hataOge(h);
  assert.equal(cevapla(depo, oge, 'cozdu').uygulandi, true);
  assert.equal(cevapla(depo, oge, 'cozdu').uygulandi, false);
  assert.equal(depo.yazimlar.length, 1);
  assert.equal(depo.oku().bosluk.length, 1);
});

test('A1: geçerli olmayan öğe uygulanmaz ve yaz çağrılmaz (vadesi gelmemiş kart, çözülmüş hata, silinmiş öğe)', () => {
  const gelecek = kart('k1', { sonraki: '2026-12-10' });
  const cozulmus = hata('h1', { cozuldu: true, cozulduTarih: '2026-12-01' });
  const depo = sahteDepo(durumKur({ kelime: [gelecek], hata: [cozulmus] }));
  assert.equal(cevapla(depo, kartOge(gelecek), 'bildi').uygulandi, false);
  assert.equal(cevapla(depo, hataOge(cozulmus), 'cozdu').uygulandi, false);
  assert.equal(cevapla(depo, kartOge(kart('yok')), 'bildi').uygulandi, false, 'durumda olmayan kart');
  assert.equal(cevapla(depo, hataOge(hata('yok')), 'cozdu').uygulandi, false, 'durumda olmayan hata');
  assert.equal(depo.yazimlar.length, 0, 'hiçbirinde yaz çağrılmamalı');
});

test('A1: "Sonra" / bilinmeyen sonuç kayıt üretmez, yaz çağrılmaz', () => {
  const k = kart('k1');
  const depo = sahteDepo(durumKur({ kelime: [k] }));
  assert.equal(cevapla(depo, kartOge(k), 'sonra').uygulandi, false);
  assert.equal(cevapla(depo, kartOge(k), 'x').uygulandi, false);
  assert.equal(cevapla(depo, kartOge(k), undefined).uygulandi, false);
  assert.equal(depo.yazimlar.length, 0);
  assert.equal(depo.oku().bosluk === undefined || depo.oku().bosluk.length === 0, true);
});

test('A1: eski durum (bosluk alanı yok) ile de çalışır; kayıt oluşur', () => {
  const k = kart('k1');
  const d = durumKur({ kelime: [k] });
  assert.equal(d.bosluk, undefined);
  const depo = sahteDepo(d);
  assert.equal(cevapla(depo, kartOge(k), 'bildi').uygulandi, true);
  assert.equal(depo.oku().bosluk.length, 1);
});

test('A1: n cevap = n yazım = n kayıt, kimlikler benzersiz, öncekiler korunur', () => {
  const kartlar = [1, 2, 3, 4].map(i => kart('k' + i, { sonraki: '2026-11-0' + i }));
  const hatalar = [hata('h1')];
  const depo = sahteDepo(durumKur({ kelime: kartlar, hata: hatalar }));
  const sonuclar = ['bildi', 'bilemedi', 'bildi', 'bilemedi'];
  kartlar.forEach((k, i) => assert.equal(cevapla(depo, kartOge(k), sonuclar[i], BG, SIMDI + i).uygulandi, true));
  assert.equal(cevapla(depo, hataOge(hatalar[0]), 'cozdu', BG, SIMDI + 9).uygulandi, true);
  assert.equal(depo.yazimlar.length, 5);
  const son = depo.oku();
  assert.equal(son.bosluk.length, 5);
  assert.equal(new Set(son.bosluk.map(r => r.id)).size, 5, 'kayıt kimlikleri benzersiz olmalı');
  assert.deepEqual(son.bosluk.map(r => r.ref), ['k1', 'k2', 'k3', 'k4', 'h1']);
  // her yazımda bir önceki kayıtlar duruyor (kademeli, yarım hâl yok)
  depo.yazimlar.forEach((y, i) => assert.equal(y.bosluk.length, i + 1));
});

test('A1: kartın kutusu mevcut Leitner kuralıyla aynı (bildi kutu+1, bilemedi 0, üst sınır)', () => {
  [[0, 'bildi'], [2, 'bildi'], [5, 'bildi'], [4, 'bilemedi']].forEach(([kutu, sonuc]) => {
    const k = kart('k1', { kutu: kutu });
    const depo = sahteDepo(durumKur({ kelime: [k] }));
    cevapla(depo, kartOge(k), sonuc);
    const beklenen = Logic.kartCevapla(k, sonuc === 'bildi', BG);
    const y = depo.oku().kelime[0];
    assert.equal(y.kutu, beklenen.kutu, 'kutu ' + kutu + ' ' + sonuc);
    assert.equal(y.sonraki, beklenen.sonraki);
    assert.equal(y.son, beklenen.son);
  });
});
