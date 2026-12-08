/* KAPI K3: esnek seri (goal-prompt-ab "B2", bölüm 9 K3).
   Çalıştır: node --test test/gate-k3-seri.test.js

   SÖZLEŞME (sabit): Logic.seriDetay(calisma, bg, bosluk, taban) → { seri, dinlenme: [tarihler], hakVar, toplamGun }.
   Girdi biçimi mevcut Logic.seri ile aynıdır (calisma: [{tarih, dk}], bosluk: Boşluk kayıtları, taban: günü sayan en az Boşluk cevabı; verilmezse 3).
   Logic.seri(...) AYNI argümanlarla aynı sayıyı (seriDetay.seri) döndürmeye devam eder; çağıranlar kırılmaz.

   KURAL (bu kapının tek doğru yorumu; birebir tarifi aşağıdaki `oracle` fonksiyonudur):
     * "çalışılan gün": calisma kaydı dk>0 YA DA o günkü Boşluk kaydı sayısı >= taban (mevcut calisilanGunler).
     * Seri, bugünden geriye giden en uzun zincirdir; zincirde, takvim haftası (Pzt-Paz) başına çalışılmamış en çok BİR gün olabilir.
       Seri yalnız çalışılan günleri sayar; dinlenme günü sayıya girmez.
     * Bugün çalışılmadıysa BUGÜN ne sayılır ne dinlenme sayılır (gün henüz bitmedi); zincir dünden başlar.
     * Zincirin en eski günü daima çalışılmış gündür: bir çalışılan günle köprülenmeyen (en eski uçtaki) boş gün `dinlenme`ye girmez.
       Zincirdeki çalışılmamış günler `dinlenme` listesidir (dünün çalışılmamış olması da dahil; bugün hariç).
     * hakVar (seri > 0 iken): bugünün takvim haftasında dinlenme listesinde tarih YOK. (seri 0 iken sınanmaz.)
     * toplamGun: bugüne kadar (dahil) çalışılan farklı günlerin sayısı; seriden bağımsız.
     * Yeni saklanan alan yok: şema ve kayıt JSON'u değişmez. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Logic = require('../logic.js');
const F = require('./bugun-fixture.js');

function detay(...a) {
  if (typeof Logic.seriDetay !== 'function') assert.fail('Logic.seriDetay yok: esnek seri mantığı henüz yazılmadı');
  return Logic.seriDetay.apply(Logic, a);
}
const cal = (...tarihler) => tarihler.map((t, i) => ({ id: 'c' + i, tarih: t, dk: 30 }));
const bosluKayit = (tarih, n) => { const a = []; for (let i = 0; i < n; i++) a.push({ id: 'b-' + tarih + '-' + i, tarih: tarih, t: 1796200000000 + i, tur: 'kart', ref: 'k' + i, sonuc: 'bildi', guncel: 1796200000000 + i }); return a; };
/* [bas, son] aralığındaki tüm günler (dahil), hariç tutulanlar çıkarılır */
function aralik(bas, son, haric) {
  const a = [];
  for (let t = bas; t <= son; t = F.gunEkle(t, 1)) if (!(haric || []).includes(t)) a.push(t);
  return a;
}

/* ---- bağımsız referans ---- */
function oracle(calisma, bg, bosluk, taban) {
  const tb = typeof taban === 'number' && isFinite(taban) && taban >= 1 ? taban : 3;
  const set = new Set();
  (calisma || []).forEach(c => { if (c.dk > 0) set.add(c.tarih); });
  const say = {};
  (bosluk || []).forEach(r => { say[r.tarih] = (say[r.tarih] || 0) + 1; });
  Object.keys(say).forEach(g => { if (say[g] >= tb) set.add(g); });
  const calisilan = Array.from(set).filter(t => t <= bg).sort();
  const son = set.has(bg) ? bg : F.gunEkle(bg, -1);
  let sonuc = { seri: 0, dinlenme: [] };
  for (const s of calisilan.filter(t => t <= son)) {
    const haftaSay = {}; let gecerli = true; const din = []; let calisildi = 0;
    for (let d = s; d <= son; d = F.gunEkle(d, 1)) {
      if (set.has(d)) calisildi++;
      else { const w = F.haftaBasi(d); haftaSay[w] = (haftaSay[w] || 0) + 1; din.push(d); if (haftaSay[w] > 1) { gecerli = false; break; } }
    }
    if (gecerli) { sonuc = { seri: calisildi, dinlenme: din }; break; }
  }
  const hb = F.haftaBasi(bg);
  return { seri: sonuc.seri, dinlenme: sonuc.dinlenme, hakVar: !sonuc.dinlenme.some(d => F.haftaBasi(d) === hb), toplamGun: calisilan.length };
}
function dene(ad, calisma, bg, bosluk, taban, beklenen) {
  const r = detay(calisma, bg, bosluk, taban);
  assert.equal(typeof r, 'object', ad);
  assert.equal(r.seri, beklenen.seri, ad + ': seri');
  assert.deepEqual(r.dinlenme.slice().sort(), beklenen.dinlenme, ad + ': dinlenme');
  if (beklenen.hakVar !== undefined) assert.equal(r.hakVar, beklenen.hakVar, ad + ': hakVar');
  assert.equal(r.toplamGun, beklenen.toplamGun, ad + ': toplamGun');
  assert.equal(Logic.seri(calisma, bg, bosluk, taban), beklenen.seri, ad + ': Logic.seri aynı sayı');
  // referansla da aynı (kapının kendi tutarlılığı)
  const o = oracle(calisma, bg, bosluk, taban);
  assert.equal(o.seri, beklenen.seri, ad + ': (kapı) referans seri');
  assert.deepEqual(o.dinlenme.slice().sort(), beklenen.dinlenme, ad + ': (kapı) referans dinlenme');
}

test('K3: kapının takvim varsayımları (Pzt-Paz hafta) doğru', () => {
  assert.equal(F.haftaBasi('2026-12-02'), '2026-11-30'); // Çarşamba
  assert.equal(F.haftaBasi('2026-12-06'), '2026-11-30'); // Pazar
  assert.equal(F.haftaBasi('2026-11-29'), '2026-11-23'); // Pazar
  assert.equal(F.haftaBasi('2026-11-30'), '2026-11-30'); // Pazartesi
});

test('K3: Logic.seriDetay var; { seri, dinlenme, hakVar, toplamGun } biçimi', () => {
  const r = detay([], '2026-12-02', [], 3);
  assert.deepEqual(Object.keys(r).sort(), ['dinlenme', 'hakVar', 'seri', 'toplamGun']);
  assert.equal(typeof r.seri, 'number'); assert.ok(Array.isArray(r.dinlenme)); assert.equal(typeof r.hakVar, 'boolean'); assert.equal(typeof r.toplamGun, 'number');
});

test('K3: boş geçmiş → seri 0, toplamGun 0, dinlenme boş, hakVar true; eksik argümanlarla istisna yok', () => {
  dene('boş', [], '2026-12-02', [], 3, { seri: 0, dinlenme: [], hakVar: true, toplamGun: 0 });
  assert.doesNotThrow(() => detay([], '2026-12-02'));
  assert.doesNotThrow(() => detay(undefined, '2026-12-02', undefined, undefined));
  assert.equal(detay([], '2026-12-02').seri, 0);
  assert.equal(Logic.seri([], '2026-12-02'), 0);
});

test('K3: bugün çalışıldı / çalışılmadı', () => {
  dene('bugün çalışıldı', cal('2026-11-30', '2026-12-01', '2026-12-02'), '2026-12-02', [], 3, { seri: 3, dinlenme: [], hakVar: true, toplamGun: 3 });
  dene('bugün çalışılmadı, dün çalışıldı', cal('2026-11-30', '2026-12-01'), '2026-12-02', [], 3, { seri: 2, dinlenme: [], hakVar: true, toplamGun: 2 });
  dene('dk=0 sayılmaz', [{ id: 'c', tarih: '2026-12-02', dk: 0 }, { id: 'd', tarih: '2026-12-01', dk: 30 }], '2026-12-02', [], 3, { seri: 1, dinlenme: [], hakVar: true, toplamGun: 1 });
});

test('K3: haftada tek boş gün geçer; seri çalışılan günleri sayar, dinlenme sayıya girmez', () => {
  dene('Sal boş', cal('2026-11-30', '2026-12-02', '2026-12-03', '2026-12-04'), '2026-12-04', [], 3, { seri: 4, dinlenme: ['2026-12-01'], hakVar: false, toplamGun: 4 });
  dene('Çar boş', cal('2026-11-30', '2026-12-01', '2026-12-03', '2026-12-04'), '2026-12-04', [], 3, { seri: 4, dinlenme: ['2026-12-02'], hakVar: false, toplamGun: 4 });
});

test('K3: dün dinlenme günüyse (bugün henüz çalışılmadı) zincir sürer; dün tüketilmiş haktır', () => {
  // Çar bugün boş, Sal boş (dinlenme), Pzt çalışıldı
  dene('dün dinlenme', cal('2026-11-30'), '2026-12-02', [], 3, { seri: 1, dinlenme: ['2026-12-01'], hakVar: false, toplamGun: 1 });
});

test('K3: aynı haftada ikinci boş gün seriyi keser', () => {
  dene('Sal-Çar-Per boş', cal('2026-11-30', '2026-12-04'), '2026-12-04', [], 3, { seri: 1, dinlenme: [], toplamGun: 2 });
  dene('Çar-Per boş', cal('2026-11-30', '2026-12-01', '2026-12-04'), '2026-12-04', [], 3, { seri: 1, dinlenme: [], toplamGun: 3 });
  dene('üç haftalık ara', cal('2026-11-23', '2026-11-24', '2026-11-25'), '2026-12-02', [], 3, { seri: 0, dinlenme: [], toplamGun: 3 });
});

test('K3: Pzt-Paz hafta sınırı: Paz (önceki hafta) + Pzt (yeni hafta) boş olabilir; Cmt + Paz (aynı hafta) boş olamaz', () => {
  dene('Paz ve Pzt boş: iki ayrı hafta', cal('2026-11-27', '2026-11-28', '2026-12-01'), '2026-12-01', [], 3, { seri: 3, dinlenme: ['2026-11-29', '2026-11-30'], hakVar: false, toplamGun: 3 });
  dene('Cmt ve Paz boş: aynı hafta', cal('2026-11-27', '2026-11-30'), '2026-11-30', [], 3, { seri: 1, dinlenme: [], toplamGun: 2 });
});

test('K3: iki farklı haftada birer boşluk geçer; hak bu haftada tüketilmediyse hakVar true', () => {
  const g2 = aralik('2026-11-23', '2026-12-06', ['2026-11-25', '2026-12-02']);
  dene('iki hafta, ikişer değil birer boş', cal(...g2), '2026-12-06', [], 3, { seri: 12, dinlenme: ['2026-11-25', '2026-12-02'], hakVar: false, toplamGun: 12 });
  const g1 = aralik('2026-11-23', '2026-12-06', ['2026-11-25']);
  dene('yalnız geçen hafta boş', cal(...g1), '2026-12-06', [], 3, { seri: 13, dinlenme: ['2026-11-25'], hakVar: true, toplamGun: 13 });
});

test('K3: çok eski kayıt seriyi sürdürmez; toplamGun yine sayar', () => {
  dene('yalnız eski', cal('2026-11-01'), '2026-12-02', [], 3, { seri: 0, dinlenme: [], toplamGun: 1 });
});

test('K3: Boşluk kayıtları taban kadarsa günü sayar, taban-1 saymaz (dinlenme olur); taban ayarı uygulanır', () => {
  const b = bosluKayit('2026-12-01', 3).concat(bosluKayit('2026-12-02', 2));
  dene('taban 3: 12-01 sayılır, 12-02 (2 kayıt) bugün sayılmaz', cal('2026-11-30'), '2026-12-02', b, 3, { seri: 2, dinlenme: [], hakVar: true, toplamGun: 2 });
  dene('taban 2: 12-02 de sayılır', cal('2026-11-30'), '2026-12-02', b, 2, { seri: 3, dinlenme: [], hakVar: true, toplamGun: 3 });
  dene('12-01 yalnız 2 kayıt: dinlenme', cal('2026-11-30', '2026-12-02'), '2026-12-02', bosluKayit('2026-12-01', 2), 3, { seri: 2, dinlenme: ['2026-12-01'], hakVar: false, toplamGun: 2 });
  assert.equal(Logic.seri([], '2026-12-02', bosluKayit('2026-12-02', 3), 3), 1, 'eski sözleşme: yalnız Boşluk ile bugün sayılır');
});

test('K3: vitrin senaryosu — 28 gün, her haftada yalnız bir gün boş → seri sürer (24 gün, 4 dinlenme)', () => {
  const haric = ['2026-11-11', '2026-11-21', '2026-11-23', '2026-12-04'];
  dene('28 gün', cal(...aralik('2026-11-09', '2026-12-06', haric)), '2026-12-06', [], 3, { seri: 24, dinlenme: haric, hakVar: false, toplamGun: 24 });
});

test('K3: vitrin senaryosu — bir haftada iki gün boş → seri kırılır (bugün Çar, Pzt-Sal boş), toplamGun korunur', () => {
  const g = aralik('2026-11-09', '2026-12-06', ['2026-11-11', '2026-11-21', '2026-11-23', '2026-12-04']);
  dene('kırık', cal(...g), '2026-12-09', [], 3, { seri: 0, dinlenme: [], toplamGun: 24 });
  // aynı veri, bir gün önce hâlâ canlı
  assert.equal(detay(cal(...g), '2026-12-07', [], 3).seri, 24, 'aynı veri, bugün Pzt henüz çalışılmadı: dünden (Paz) zincir sürer');
});

test('K3: seri sayısı ile eski Logic.seri çağrı biçimleri: seri(calisma, bg), seri(calisma, bg, bosluk), seri(.., taban)', () => {
  const c = cal('2026-11-30', '2026-12-01', '2026-12-02');
  assert.equal(typeof Logic.seri(c, '2026-12-02'), 'number');
  assert.equal(Logic.seri(c, '2026-12-02'), 3);
  assert.equal(Logic.seri(c, '2026-12-02', undefined, undefined), 3);
  assert.equal(Logic.seri(c, '2026-12-02', [], 3), 3);
});

test('K3: rastgele (sabit tohumlu) 500 durum: seriDetay referansla birebir aynı, Logic.seri aynı sayı', () => {
  let tohum = 987654;
  const rnd = () => { tohum = (tohum * 1103515245 + 12345) % 2147483648; return tohum / 2147483648; };
  for (let t = 0; t < 500; t++) {
    const bg = F.gunEkle('2026-11-15', Math.floor(rnd() * 30));
    const p = 0.55 + rnd() * 0.4, calisma = [], bosluk = [];
    for (let i = 55; i >= 0; i--) {
      const gun = F.gunEkle(bg, -i);
      const r = rnd();
      if (r < p * 0.7) calisma.push({ id: 'c' + calisma.length, tarih: gun, dk: 1 + Math.floor(rnd() * 90) });
      else if (r < p * 0.85) bosluk.push(...bosluKayit(gun, 3 + Math.floor(rnd() * 3)));
      else if (r < p * 0.92) bosluk.push(...bosluKayit(gun, 1 + Math.floor(rnd() * 2))); // taban altı: sayılmaz
      else if (r < p * 0.96) calisma.push({ id: 'c' + calisma.length, tarih: gun, dk: 0 }); // dk=0: sayılmaz
    }
    const taban = [undefined, 3, 3, 4, 2][Math.floor(rnd() * 5)];
    const girdi = JSON.stringify([calisma, bosluk]);
    const o = oracle(calisma, bg, bosluk, taban), r = detay(calisma, bg, bosluk, taban);
    const ek = ' #' + t + ' bg=' + bg + ' taban=' + taban;
    assert.equal(r.seri, o.seri, 'seri' + ek);
    assert.deepEqual(r.dinlenme.slice().sort(), o.dinlenme, 'dinlenme' + ek);
    assert.equal(r.toplamGun, o.toplamGun, 'toplamGun' + ek);
    if (o.seri > 0) assert.equal(r.hakVar, o.hakVar, 'hakVar' + ek);
    assert.equal(Logic.seri(calisma, bg, bosluk, taban), o.seri, 'Logic.seri' + ek);
    assert.equal(JSON.stringify([calisma, bosluk]), girdi, 'girdi değişmemeli' + ek);
  }
});

test('K3: girdi dizileri ve kayıtlar değişmez (dondurulmuş girdiyle çalışır), dönen dinlenme yeni dizidir', () => {
  const calisma = Object.freeze(cal('2026-11-30', '2026-12-02').map(x => Object.freeze(x)));
  const bosluk = Object.freeze(bosluKayit('2026-12-01', 2).map(x => Object.freeze(x)));
  const r1 = detay(calisma, '2026-12-02', bosluk, 3);
  const r2 = detay(calisma, '2026-12-02', bosluk, 3);
  assert.deepEqual(r1, r2, 'aynı girdi aynı çıktı');
  assert.notEqual(r1.dinlenme, r2.dinlenme, 'her çağrı yeni dizi döner');
  assert.doesNotThrow(() => r1.dinlenme.push('x'));
  assert.deepEqual(detay(calisma, '2026-12-02', bosluk, 3), r2, 'önceki sonucun değiştirilmesi sonraki çağrıyı etkilemez');
});

test('K3: durum şemasına alan eklenmez: yeni işlevler kaydı değiştirmez, durumDogrula alan listesi sabit', () => {
  const d = F.bugunDurum();
  const once = JSON.stringify(d);
  detay(d.calisma, F.BUGUN, d.bosluk, 3);
  Logic.seri(d.calisma, F.BUGUN, d.bosluk, 3);
  Logic.oyuncu(d, 38);
  if (typeof Logic.kartIpucu === 'function') d.kelime.forEach(k => Logic.kartIpucu(k, F.BUGUN));
  Logic.bosluKuyruk(d, F.BUGUN);
  assert.equal(JSON.stringify(d), once, 'kayıt JSON\'u önce/sonra aynı');
  // kayıt yüklenince/doğrulanınca yeni alan türemez
  const v = Logic.durumDogrula(JSON.parse(once));
  const IZINLI = ['v', 'ayar', 'calisma', 'deneme', 'hata', 'kelime', 'konu', 'alesSonuc', 'soruKayit', 'bosluk', 'silinen', 'guncel', 'havuz'];
  assert.deepEqual(Object.keys(v).filter(a => !IZINLI.includes(a)), [], 'durum şemasına yeni üst alan eklenmemeli');
  assert.deepEqual(Object.keys(v.ayar).filter(a => !['ydsHedef', 'alesHedefNet', 'alesHedefPuan', 'haftalikSaat', 'tema', 'hareket', 'sonYedek', 'tarihler', 'bosluk', 'havuz'].includes(a)), [], 'ayar şemasına yeni alan eklenmemeli (dinlenme hakkı ayarı yok)');
  // sürümler
  assert.equal(v.v, 1);
});
