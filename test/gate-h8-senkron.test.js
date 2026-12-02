/* KAPI H8: senkron güvenliği (Pazarlık edilemez 4; HK2, HK3, HK4, HK6, HK7).
   Çalıştır: node --test test/gate-h8-senkron.test.js

   Ölçülen:
   (a) Hedef durum (6.850 havuz + 800 kart + 1.500 Boşluk kaydı + 500 çalışma kaydı) UTF-8 bayt olarak ≤ 800.000: hem ürünün kendi
       havuzYukle/havuzAl çıktısıyla kurulan durumda hem sentetik (fixture) durumda; Logic.durumBoyutu = Buffer.byteLength(JSON.stringify).
   (b) İki cihaz birleştirmesi (Logic.durumBirlestir): A kelimeyi karta aldı, B hâlâ havuzda tutuyor → birleşikte yalnız kartta, çift yok;
       A'da silinen kartın mezar taşı (silinen['h-'+anahtar] >= grup.t) B'nin havuzundan geri gelmeyi bastırır, ama sonradan yüklenen yeni
       grup (t > mezar taşı) bastırılmaz; iptal grup iskeleti birleşimde iptal kalır, öğeleri geri gelmez; birleştirme değişmeli.
   (c) Havuzsuz eski durum ve eski yedek durumDogrula'dan geçer, v 1 kalır; havuzlu durum durumDogrula'dan havuzu kaybetmeden geçer.
   (d) sync.js it(): durumBoyutu > 1.000.000 ise belge.set ÇAĞRILMAZ ve Sync.durum().kod 'hata' olur (ileti "1 MiB" içerir);
       1.000.000 bayt ve altı yazılır (pozitif kontrol); sınır aşıldıktan sonra durum küçülünce yazım yeniden çalışır (senkron kalıcı durmaz).
       sync.js, sahte window/document/firebase ile node:vm içinde çalıştırılır (ağ yok; gerçek Firestore'un reddi SINANMAZ).
   İHLALDE: 800.000 aşılır (6.850 nesne öğe ~550 KB gibi), A'nın kartı B'nin havuzundan ikinci kez kart olur ya da havuzda kalır (çift),
            silinen kart havuz yoluyla geri gelir, iptal edilen grup öğeleri geri getirir, birleştirme tarafa bağımlıdır, eski yedek reddedilir,
            1 MiB üstü durum sessizce set edilir (Firestore reddeder, senkron bozulur) ya da hata ayarlanmaz.
   Sentetik veri: test/havuz-fixture.js (gerçek sözcük yok).

   VARSAYIM: kart biçimi sözleşmedeki gibi: { id:'h-'+anahtar, en, tr, ornek:'', kutu:0, sonraki:bg, giris:bg, guncel:simdi }. Ürün-kurulumlu durumda
             kartlar havuzAl ile oluşur; "çalışılmış" görünsün diye alınan kartlar kutu 1 / sonraki 2099-01-01 / son yapılır (alma eşik tıkamasın).
   VARSAYIM: Boşluk kaydı biçimi mevcut logic.js bosluCevapla'dan: { id:'b-<t>-k-<kartId>', tarih, t, tur:'kart', ref, sonuc, guncel }; çalışma kaydı
             test/havuz-fixture.js calismaKayitlari. Kayıtlar gerçekçi boyut için uzun kart kimliği (h-...) ve ~70 karakterlik örnek cümle taşır.
   VARSAYIM: birleştirme değişmeliliği havuz grup dizisi (deepEqual), kart KÜMESİ (id'ye göre sıralı) ve silinen için aranır; `kelime` dizi SIRASI
             mevcut durumBirlestir'de (harita ekleme sırası) taraftan bağımlıdır ve sözleşme bunu değiştirmez.
   VARSAYIM: iki cihaz durumlarında `guncel` değerleri farklıdır (eşitlikte ayar/konu hangi tarafın kazandığı sözleşme dışı).
   VARSAYIM: "eksik havuz = []": ikisinde de havuz yoksa birleşikte `havuz` boş DİZİ olarak bulunur.
   VARSAYIM: oversize sınaması sınırı tam bayt olarak hedefler: 1.000.000 bayt yazılır, 1.000.001 bayt yazılmaz (sözleşme: "> 1.000.000 ise yazmaz").
   VARSAYIM: sınır aşıldıktan sonra küçülen durumun yazılabilmesi (itiyor bayrağı takılı kalmaz) sözleşmede açık değil; "senkron sessizce durmaz"
             hedefinden türetildi. İleti metni yalnız "1 MiB" ile aranır (tam cümle sözleşmede var ama aynen yazılmadı). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const fx = require('./havuz-fixture.js');

const SABIT = { SENKRON_UST_BAYT: 800000, BULUT_UST: 1000000, KOTA: 10 };
const BG = '2026-12-10';
const SIMDI = Date.UTC(2026, 11, 10, 9, 0, 0);
const KOK = path.resolve(__dirname, '..');

const kartOf = (enMetin, bg, simdi, tr) => ({ id: 'h-' + fx.anahtar(enMetin), en: enMetin, tr: tr || 'karşılık', ornek: '', kutu: 0, sonraki: bg || BG, giris: bg || BG, guncel: simdi || SIMDI });
const grup = (t, bas, adet) => fx.havuzGrubu(t, bas, adet);
const anahtarlar = (d) => fx.havuzEnleri(d).map(fx.anahtar);
const kartIdleri = (d) => d.kelime.map(k => k.id).sort();

/* ---------- (a) boyut ---------- */
const ORNEK_CUMLE = 'This is a user typed example sentence of moderate length 0000.';
function kayitlarEkle(d) {
  const kartlar = d.kelime, bos = [];
  for (let i = 0; i < 1500; i++) { const k = kartlar[i % kartlar.length]; bos.push({ id: 'b-' + (1700000000000 + i) + '-k-' + k.id, tarih: '2026-11-' + String(1 + (i % 28)).padStart(2, '0'), t: 1700000000000 + i, tur: 'kart', ref: k.id, sonuc: 'bildi', guncel: 1700000000000 + i }); }
  d.bosluk = bos; d.calisma = fx.calismaKayitlari(500);
  return d;
}
test('H8: HAVUZ_SABIT.SENKRON_UST_BAYT sabit yazılı değerle aynı (800000)', () => {
  const S = fx.mantik().HAVUZ_SABIT;
  assert.ok(S && typeof S === 'object', 'Logic.HAVUZ_SABIT is not an object: henüz yazılmadı');
  assert.equal(S.SENKRON_UST_BAYT, SABIT.SENKRON_UST_BAYT);
});

test('H8 (a1): durumBoyutu = UTF-8 bayt sayısı (Türkçe karakterli içerik dahil)', () => {
  const bayt = fx.fn('durumBoyutu');
  const d = fx.durumBos({ havuz: [grup(1000, 0, 20)], kelime: [kartOf('abc', BG, SIMDI, 'çok şey öğüt ığ')] });
  assert.equal(bayt(d), Buffer.byteLength(JSON.stringify(d), 'utf8'));
  assert.ok(bayt(d) > JSON.stringify(d).length, 'Türkçe karakterler bayt sayısını karakter sayısından büyük yapmalı');
});

test('H8 (a2): sentetik hedef durum (6.850 havuz + 800 kart + 1.500 Boşluk + 500 çalışma) ≤ 800.000 bayt', () => {
  const bayt = fx.fn('durumBoyutu');
  const kartlar = []; for (let i = 0; i < 800; i++) { const e = fx.en(10000 + i); kartlar.push(Object.assign(kartOf(e, '2026-12-01', 1760000000000 + i, fx.tr(i)), { kutu: 1 + (i % 5), son: '2026-12-09', sonraki: '2026-12-20', ornek: i % 2 ? ORNEK_CUMLE : '' })); }
  const d = kayitlarEkle(fx.durumBos({ havuz: fx.havuzGruplari(6850, 29, 1760000000000, 0), kelime: kartlar }));
  assert.equal(fx.havuzOgeleri(d).length, 6850);
  const b = bayt(d);
  assert.equal(b, fx.bayt(d), 'durumBoyutu ile bağımsız ölçüm aynı olmalı');
  assert.ok(b <= SABIT.SENKRON_UST_BAYT, 'hedef durum ' + b + ' bayt > ' + SABIT.SENKRON_UST_BAYT);
});

test('H8 (a3): ürünle kurulan hedef durum (havuzYukle 7.650 satır, 80 günlük havuzAl, +Boşluk +çalışma) ≤ 800.000 bayt', () => {
  const yukle = fx.fn('havuzYukle'), al = fx.fn('havuzAl'), bayt = fx.fn('durumBoyutu'), gunEkle = fx.mantik().gunEkle;
  const y = yukle(fx.durumBos(), fx.metin(0, 7650), SIMDI);
  assert.equal(y.rapor.eklendi, 7650);
  let d = y.durum;
  for (let gun = 0; gun < 80; gun++) {
    const g = gunEkle(BG, gun);
    d = al(d, g, SIMDI + gun * fx.GUN_MS).durum;
    d.kelime = d.kelime.map(k => k.giris === g ? Object.assign({}, k, { kutu: 1, son: g, sonraki: '2099-01-01', ornek: gun % 2 ? ORNEK_CUMLE : '' }) : k); // çalışılmış: eşik tıkanmasın
  }
  assert.equal(d.kelime.length, 800, '80 gün × kota 10 = 800 kart');
  assert.equal(fx.havuzOgeleri(d).length, 6850);
  kayitlarEkle(d);
  const b = bayt(d);
  assert.equal(b, fx.bayt(d));
  assert.ok(b <= SABIT.SENKRON_UST_BAYT, 'ürün biçimiyle hedef durum ' + b + ' bayt > ' + SABIT.SENKRON_UST_BAYT);
});

/* ---------- (b) birleştirme ---------- */
const durumA = (ek) => fx.durumBos(Object.assign({ guncel: 2000 }, ek));
const durumB = (ek) => fx.durumBos(Object.assign({ guncel: 1000 }, ek));
/* 4 birleşim: (a,b), (b,a) ve guncel değerleri değiş tokuş edilmiş aynı ikili (hangi cihaz "yeni" olursa olsun sonuç aynı olmalı) */
const harmanla = (a, b) => {
  const bir = fx.fn('durumBirlestir'), a2 = fx.kopya(a), b2 = fx.kopya(b);
  const ga = a2.guncel; a2.guncel = b2.guncel; b2.guncel = ga;
  return [bir(fx.kopya(a), fx.kopya(b)), bir(fx.kopya(b), fx.kopya(a)), bir(fx.kopya(a2), fx.kopya(b2)), bir(fx.kopya(b2), fx.kopya(a2))];
};
const kartSirali = (m) => m.kelime.slice().sort((x, y) => (x.id < y.id ? -1 : 1));
function degismeli(ms) {
  ms.slice(1).forEach((m, i) => {
    assert.deepEqual(m.havuz, ms[0].havuz, 'havuz birleşimi tarafa/sıraya bağımlı olmamalı (birleşim ' + (i + 1) + ')');
    assert.deepEqual(kartSirali(m), kartSirali(ms[0]), 'kart kümesi tarafa bağımlı olmamalı (birleşim ' + (i + 1) + ')');
    assert.deepEqual(m.silinen, ms[0].silinen, 'silinen tarafa bağımlı olmamalı (birleşim ' + (i + 1) + ')');
  });
}

test('H8 (b1): A bir kelimeyi karta aldı, B havuzda tutuyor → birleşikte yalnız kartta; çift yok; değişmeli (guncel hangi tarafta olursa olsun)', () => {
  const G = grup(5000, 0, 12), w = G.o[0].split('\t')[0];
  const a = durumA({ havuz: [Object.assign({}, G, { o: G.o.slice(1) })], kelime: [kartOf(w)] });
  const b = durumB({ havuz: [fx.kopya(G)] });
  const ms = harmanla(a, b);
  ms.forEach((m, i) => {
    assert.deepEqual(m.kelime.map(k => k.id), ['h-' + fx.anahtar(w)], 'birleşik ' + i + ': tek kart');
    assert.ok(!anahtarlar(m).includes(fx.anahtar(w)), 'birleşik ' + i + ': kelime havuzda kalmamalı');
    assert.equal(fx.havuzOgeleri(m).length, 11, 'birleşik ' + i + ': kalan 11 öğe');
    const tum = m.kelime.map(k => fx.anahtar(k.en)).concat(anahtarlar(m));
    assert.equal(new Set(tum).size, tum.length, 'birleşik ' + i + ': kart + havuz arasında çift anahtar yok');
  });
  degismeli(ms);
});

test('H8 (b2): A birkaç kelime aldı (öğeler baştan), B tam listeyi tutuyor → alınanlar kart, kalan sıra korunur', () => {
  const G = grup(5000, 0, 15), alinan = G.o.slice(0, 3).map(x => x.split('\t')[0]);
  const a = durumA({ havuz: [Object.assign({}, G, { o: G.o.slice(3) })], kelime: alinan.map(e => kartOf(e)) });
  const b = durumB({ havuz: [fx.kopya(G)] });
  const ms = harmanla(a, b);
  ms.forEach((m) => {
    assert.deepEqual(m.havuz.map(g => g.id), [G.id]);
    assert.deepEqual(m.havuz[0].o, G.o.slice(3), 'kalan 12 öğe aynı sırada');
    assert.deepEqual(kartIdleri(m), alinan.map(e => 'h-' + fx.anahtar(e)).sort());
  });
  degismeli(ms);
});

test('H8 (b3): A\'da silinen kart (mezar taşı) B\'nin havuzundan geri gelmez; sonradan yüklenen yeni grup bastırılmaz', () => {
  const G = grup(5000, 0, 10), w = G.o[0].split('\t')[0], anahtar = 'h-' + fx.anahtar(w);
  const MEZAR = 9000;                                   // G.t (5000) <= mezar taşı
  const a = durumA({ havuz: [Object.assign({}, G, { o: G.o.slice(1) })], silinen: { [anahtar]: MEZAR } });
  const b = durumB({ havuz: [fx.kopya(G)] });
  const ms = harmanla(a, b);
  ms.forEach((m, i) => {
    assert.ok(!anahtarlar(m).includes(fx.anahtar(w)), 'birleşik ' + i + ': silinen kart havuz yoluyla geri gelmedi');
    assert.equal(m.kelime.length, 0, 'birleşik ' + i + ': kart de yok');
    assert.equal(fx.havuzOgeleri(m).length, 9);
    assert.ok(m.silinen[anahtar] >= MEZAR, 'mezar taşı korundu');
  });
  degismeli(ms);
  // mezar taşından SONRA yüklenmiş yeni grup aynı kelimeyi içerebilir (HK6: yeniden yükleme mümkün)
  const yeniGrup = { id: (12000).toString(36), t: 12000, o: [fx.oge(0)] };
  const b2 = durumB({ havuz: [fx.kopya(G), yeniGrup] });
  harmanla(a, b2).forEach((m, i) => {
    assert.ok(anahtarlar(m).includes(fx.anahtar(w)), 'birleşik ' + i + ': mezar taşından sonraki yükleme bastırılmamalı');
    assert.equal(m.havuz.find(g => g.id === G.id).o.includes(fx.oge(0)), false, 'eski grupta aynı kelime yine bastırılmış');
  });
});

test('H8 (b4): iptal edilen grup iskelet olarak kalır; öğeleri öbür cihazdan geri gelmez; öbür grup etkilenmez', () => {
  const G1 = grup(5000, 0, 8), G2 = grup(6000, 100, 6);
  const a = durumA({ havuz: [Object.assign({}, G1, { o: [], iptal: true }), fx.kopya(G2)] });
  const b = durumB({ havuz: [fx.kopya(G1), fx.kopya(G2)] });
  const ms = harmanla(a, b);
  ms.forEach((m, i) => {
    const g1 = m.havuz.find(g => g.id === G1.id);
    assert.ok(g1 && g1.iptal === true, 'birleşik ' + i + ': iptal iskeleti korundu');
    assert.deepEqual(g1.o, [], 'birleşik ' + i + ': iptal grupta öğe yok');
    assert.deepEqual(m.havuz.find(g => g.id === G2.id).o, G2.o);
    assert.deepEqual(m.havuz.map(g => g.id), [G1.id, G2.id], '(t, id) sırası');
  });
  degismeli(ms);
  // iptal tarafı B de olabilir (simetri)
  harmanla(durumA({ havuz: [fx.kopya(G1)] }), durumB({ havuz: [Object.assign({}, G1, { o: [], iptal: true })] })).forEach(m => { assert.equal(m.havuz[0].iptal, true); assert.deepEqual(m.havuz[0].o, []); });
});

test('H8 (b5): iki cihaz aynı kelimeyi aldı → birleşince tek kart (belirli kimlik h-anahtar); kendi içinde çift yok', () => {
  const G = grup(5000, 0, 6), w = G.o[0].split('\t')[0];
  const a = durumA({ havuz: [Object.assign({}, G, { o: G.o.slice(1) })], kelime: [kartOf(w, BG, 111)] });
  const b = durumB({ havuz: [Object.assign({}, G, { o: G.o.slice(1) })], kelime: [kartOf(w, BG, 222)] });
  const ms = harmanla(a, b);
  ms.forEach(m => { assert.equal(m.kelime.length, 1); assert.equal(m.kelime[0].id, 'h-' + fx.anahtar(w)); assert.equal(fx.havuzOgeleri(m).length, 5); });
  degismeli(ms);
});

test('H8 (b6): eski (havuzsuz) durumla yeni birleşince yeninin havuzu aynen kalır; ikisinde de yoksa havuz boş dizi', () => {
  const G = grup(5000, 0, 9);
  const yeni = durumA({ havuz: [fx.kopya(G)] }), eski = durumB({}); delete eski.havuz;
  harmanla(yeni, eski).forEach((m, i) => assert.deepEqual(m.havuz, [G], 'birleşik ' + i + ': havuz aynen'));
  const eski2 = durumA({}); delete eski2.havuz; const eski3 = durumB({}); delete eski3.havuz;
  const bos = fx.fn('durumBirlestir')(eski2, eski3);
  assert.ok(Array.isArray(bos.havuz) && bos.havuz.length === 0, 'eksik havuz = []');
});

test('H8 (b7): havuzlu durumda Logic.durumBirlestir girdileri değiştirmez ve v 1 kalır', () => {
  const G = grup(5000, 0, 5);
  const a = durumA({ havuz: [G], kelime: [kartOf(G.o[0].split('\t')[0])] }), b = durumB({ havuz: [fx.kopya(G)] });
  const a0 = fx.kopya(a), b0 = fx.kopya(b);
  const m = fx.fn('durumBirlestir')(a, b);
  assert.deepEqual(a, a0); assert.deepEqual(b, b0);
  assert.equal(m.v, 1);
});

/* ---------- (c) eski durum / yedek ---------- */
test('H8 (c1): havuzsuz eski durum ve eski yedek durumDogrula\'dan geçer; v 1; havuzlu durum havuzunu korur', () => {
  const L = fx.mantik();
  assert.equal(typeof L.durumDogrula, 'function');
  const eski = fx.durumBos({ kelime: fx.kartlar(3) }); delete eski.havuz; delete eski.bosluk;       // v2-öncesi: havuz ve bosluk yok
  const r = L.durumDogrula(fx.kopya(eski));
  assert.ok(r, 'havuzsuz eski durum reddedilmemeli'); assert.equal(r.v, 1); assert.equal(r.kelime.length, 3);
  const yedek = JSON.parse(JSON.stringify(eski)); yedek.ayar.bosluk = { taban: 3, hedef: 10, kip: 'klasik' };   // ayar.havuz yok
  const ry = L.durumDogrula(yedek); assert.ok(ry); assert.equal(ry.v, 1);
  const G = grup(5000, 0, 4);
  const yeni = fx.durumBos({ havuz: [G] });
  const rn = L.durumDogrula(fx.kopya(yeni));
  assert.ok(rn); assert.equal(rn.v, 1); assert.deepEqual(rn.havuz, [G], 'durumDogrula havuzu kaybetmemeli');
  assert.equal(L.durumDogrula(Object.assign(fx.kopya(yeni), { v: 2 })), null, 'v 1 dışı hâlâ reddedilir');
});

test('H8 (c2): havuz yükleme sonrası durumun v alanı 1 kalır, depolama biçimi bozulmaz', () => {
  const s = fx.fn('havuzYukle')(fx.durumBos(), fx.metin(0, 15), SIMDI);
  assert.equal(s.durum.v, 1);
  assert.ok(fx.mantik().durumDogrula(fx.kopya(s.durum)), 'yükleme sonrası durum durumDogrula\'dan geçmeli');
});

/* ---------- (d) sync.js it() boyut koruması (node:vm, sahte Firestore) ---------- */
const SYNC_KAYNAK = () => fs.readFileSync(path.join(KOK, 'sync.js'), 'utf8');
const tikla = () => new Promise(r => setImmediate(r));
async function bekleKadar(kosul, tur) { for (let i = 0; i < (tur || 40) && !kosul(); i++) await tikla(); }

/* sync.js'i sahte ortamda başlatır; dönen nesne ile bulut anlık görüntüsü yollanır. */
async function syncKur(baslangicDurum) {
  const L = fx.mantik();
  const yazilan = [];
  let snapCb = null, authCb = null, simdiki = baslangicDurum;
  const belge = { onSnapshot(cb) { snapCb = cb; return function () { }; }, set(o) { yazilan.push(o); return Promise.resolve(); }, get() { return Promise.resolve({ exists: false }); } };
  const firebase = {
    initializeApp() { },
    auth() { return { onAuthStateChanged(cb) { authCb = cb; } }; },
    firestore() { return { collection() { return { doc() { return belge; } }; } }; }
  };
  const docu = { head: { appendChild(s) { Promise.resolve().then(() => { if (s.onload) s.onload(); }); } }, createElement() { return {}; } };
  const depo = { getItem(k) { return k === 'ales-yds-takip:sync' ? '1' : null; }, setItem() { }, removeItem() { } };
  const win = { Logic: L, FIREBASE_CONFIG: { apiKey: 'sahte', projectId: 'sahte' }, firebase };
  const baglam = vm.createContext({ window: win, document: docu, localStorage: depo, setTimeout, clearTimeout, console, Promise, Date, JSON, Object, Array, String, Math, Error });
  vm.runInContext(SYNC_KAYNAK(), baglam, { filename: 'sync.js' });
  const S = win.Sync;
  assert.ok(S && S.kullanilabilir === true, 'sahte FIREBASE_CONFIG ile Sync.kullanilabilir true olmalı');
  S.baslat({ al: () => simdiki, tamamla: (x) => x, ata() { }, durumDegisti() { } });
  await bekleKadar(() => authCb);
  assert.ok(authCb, 'sahte SDK yüklenip onAuthStateChanged kaydedilmeliydi (sync.js yükleme akışı değişmiş olabilir)');
  authCb({ uid: 'u1', email: 'sahte@example.test' });
  assert.ok(snapCb, 'belge.onSnapshot kaydedilmeliydi');
  return {
    S, yazilan,
    durumAta(d) { simdiki = d; },
    /* bulutta belge yokmuş gibi anlık görüntü → yerel durum itilir (it) */
    async it() { snapCb({ exists: false }); await bekleKadar(() => false, 5); }
  };
}
/* tam hedef bayta kadar şişirilmiş durum (JSON.stringify UTF-8 bayt = hedef) */
function sisir(hedefBayt) {
  const d = fx.durumBos({ calisma: [{ id: 'c1', tarih: '2026-10-01', sinav: 'yds', konu: 'Tenses', dk: 25, not: '' }] });
  const bos = fx.bayt(d);
  assert.ok(hedefBayt > bos);
  d.calisma[0].not = 'a'.repeat(hedefBayt - bos);
  assert.equal(fx.bayt(d), hedefBayt, 'sisir: tam bayt hedefi tutmalı');
  return d;
}

test('H8 (d0): pozitif kontrol: sahte ortamda küçük durum yazılır (düzenek çalışıyor)', async () => {
  const o = await syncKur(sisir(5000));
  await o.it();
  assert.equal(o.yazilan.length, 1, 'küçük durumda belge.set bir kez çağrılmalı');
  assert.equal(typeof o.yazilan[0].veri, 'string');
});

test('H8 (d1): 1.000.000 bayt yazılır (sınır dahil); 900.000 yazılır', async () => {
  for (const hedef of [900000, 1000000]) {
    const o = await syncKur(sisir(hedef));
    await o.it();
    assert.equal(o.yazilan.length, 1, hedef + ' bayt yazılmalı');
    assert.notEqual(o.S.durum().kod, 'hata', hedef + ' bayt hata vermemeli');
  }
});

test('H8 (d2): 1.000.001 bayt ve üstü YAZILMAZ; durum "hata", ileti "1 MiB" içerir', async () => {
  for (const hedef of [1000001, 1200000]) {
    const o = await syncKur(sisir(hedef));
    fx.fn('durumBoyutu');                              // sözleşme: it() Logic.durumBoyutu'nu kullanır
    await o.it();
    assert.equal(o.yazilan.length, 0, hedef + ' bayt: belge.set çağrılmamalı (Firestore 1 MiB reddeder)');
    assert.equal(o.S.durum().kod, 'hata', hedef + ' bayt: Sync.durum().kod hata olmalı');
    assert.match(o.S.durum().ileti, /1 MiB/, 'hata iletisi kullanıcıya sınırı söylemeli');
  }
});

test('H8 (d3): sınır aşıldıktan sonra durum küçülünce yazım yeniden çalışır (senkron kalıcı durmaz)', async () => {
  const o = await syncKur(sisir(1100000));
  await o.it();
  assert.equal(o.yazilan.length, 0);
  o.durumAta(sisir(8000));
  await o.it();
  assert.equal(o.yazilan.length, 1, 'küçülen durum yazılmalı');
  assert.notEqual(o.S.durum().kod, 'hata', 'başarılı yazımdan sonra hata temizlenmeli');
});
