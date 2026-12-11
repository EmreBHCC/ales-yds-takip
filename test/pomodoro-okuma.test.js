'use strict';
// Pomodoro + hızlı okuma saf mantığı. Çalıştır: node --test test/pomodoro-okuma.test.js
const test = require('node:test');
const assert = require('node:assert');
const P = require('../pomodoro.js');
const O = require('../okuma-mantik.js');

test('pomodoro ayar: varsayılan 25/5/15/4, geçersiz alan kendi varsayılanına döner', () => {
  assert.deepStrictEqual(P.ayar(undefined), { calis: 25, mola: 5, uzun: 15, tur: 4 });
  assert.deepStrictEqual(P.ayar({ calis: '50', mola: 10, uzun: 0, tur: 99 }), { calis: 50, mola: 10, uzun: 15, tur: 4 });
  assert.strictEqual(P.ayar({ calis: 2.5 }).calis, 25);
  assert.strictEqual(P.ayar({ calis: 'abc' }).calis, 25);
});

test('pomodoro durumu: kalan süre başlangıçtan türer, taşmaz, saat geri giderse tam süre', () => {
  const k = P.baslat({}, 'calis', 1, 1000000);
  assert.strictEqual(P.durumu(k, 1000000).kalanSn, 1500);
  assert.strictEqual(P.durumu(k, 1000000 + 60000).kalanSn, 1440);
  const son = P.durumu(k, 1000000 + 26 * 60000);
  assert.strictEqual(son.kalanSn, 0); assert.strictEqual(son.bitti, true); assert.strictEqual(son.oran, 1);
  assert.strictEqual(P.durumu(k, 1000000 - 5000).kalanSn, 1500);
  assert.strictEqual(P.durumu(k, 1000000 - 5000).bitti, false);
});

test('pomodoro sıra: 4. çalışmadan sonra uzun mola, sonra 5. tur', () => {
  const a = P.ayar({});
  let k = P.baslat(a, 'calis', 1, 1);
  const sira = [];
  for (let i = 0; i < 8; i++) {
    const s = P.sonrakiFaz(a, k); sira.push(s.faz + s.tur);
    k = P.baslat(a, s.faz, s.tur, 1);
  }
  assert.deepStrictEqual(sira, ['mola1', 'calis2', 'mola2', 'calis3', 'mola3', 'calis4', 'uzun4', 'calis5']);
  assert.strictEqual(P.turSirasi(a, 5), 1); assert.strictEqual(P.turSirasi(a, 4), 4);
});

test('pomodoro günlük dakikası: yalnız çalışma fazı, 30 sn altı 0, en çok planlanan', () => {
  const k = P.baslat({}, 'calis', 1, 0);
  assert.strictEqual(P.calismaDk(k, 10000), 0);
  assert.strictEqual(P.calismaDk(k, 30000), 1);
  assert.strictEqual(P.calismaDk(k, 12 * 60000), 12);
  assert.strictEqual(P.calismaDk(k, 90 * 60000), 25);
  assert.strictEqual(P.calismaDk(P.baslat({}, 'mola', 1, 0), 60000), 0);
});

test('pomodoro kayıt doğrulama: bozuk kayıt null', () => {
  assert.strictEqual(P.kayitDogrula(null), null);
  assert.strictEqual(P.kayitDogrula({ faz: 'x', tur: 1, baslangic: 1, sureDk: 1 }), null);
  assert.strictEqual(P.kayitDogrula({ faz: 'calis', tur: 1, baslangic: 0, sureDk: 25 }), null);
  assert.ok(P.kayitDogrula({ faz: 'calis', tur: 2, baslangic: 5, sureDk: 25 }));
  assert.strictEqual(P.saatMetni(1500), '25:00'); assert.strictEqual(P.saatMetni(65), '01:05');
});

test('okuma: kelime/cümle ayırma', () => {
  assert.deepStrictEqual(O.kelimeAyir('  bir  iki\nüç '), ['bir', 'iki', 'üç']);
  assert.deepStrictEqual(O.kelimeAyir(''), []); assert.deepStrictEqual(O.kelimeAyir(null), []);
  assert.deepStrictEqual(O.cumleAyir('Bu ilk. Bu ikinci mi? Evet! Noktasız son'), ['Bu ilk.', 'Bu ikinci mi?', 'Evet!', 'Noktasız son']);
  assert.deepStrictEqual(O.cumleAyir('Tek cümle noktasız'), ['Tek cümle noktasız']);
  assert.deepStrictEqual(O.cumleAyir('   '), []);
});

test('okuma: RSVP gecikmesi = 60000/hız; geçersiz hız varsayılana (250) döner', () => {
  assert.strictEqual(O.gecikme(300), 200);
  assert.strictEqual(O.gecikme(600), 100);
  assert.strictEqual(O.gecikme(0), 240);
  assert.strictEqual(O.hizAyar('abc'), 250); assert.strictEqual(O.hizAyar(30), 250); assert.strictEqual(O.hizAyar(5000), 250); assert.strictEqual(O.hizAyar('400'), 400);
});

test('okuma çerçeve: ≤4 kelime tam; 5-8 → 2+2; 9+ → 3+3; orta en az 1 kelime', () => {
  assert.deepStrictEqual(O.cerceve('Bir iki üç dört'), { tam: true, bas: 'Bir iki üç dört', orta: '', son: '', gosterilen: 4, toplam: 4 });
  const c5 = O.cerceve('a b c d e');
  assert.strictEqual(c5.bas, 'a b'); assert.strictEqual(c5.orta, 'c'); assert.strictEqual(c5.son, 'd e'); assert.strictEqual(c5.gosterilen, 4);
  const c9 = O.cerceve('a b c d e f g h i');
  assert.strictEqual(c9.bas, 'a b c'); assert.strictEqual(c9.orta, 'd e f'); assert.strictEqual(c9.son, 'g h i'); assert.strictEqual(c9.gosterilen, 6);
  const c8 = O.cerceve('a b c d e f g h');
  assert.strictEqual(c8.bas, 'a b'); assert.strictEqual(c8.orta, 'c d e f'); assert.strictEqual(c8.son, 'g h');
  assert.strictEqual(O.cerceveSuresi(c9, 300), 1200);
});

test('okuma wpm ve hız önerisi', () => {
  assert.strictEqual(O.wpm(300, 60000), 300); assert.strictEqual(O.wpm(0, 1000), 0); assert.strictEqual(O.wpm(100, 0), 0);
  const kayit = (t, anlama, hiz) => ({ t, dil: 'en', mod: 'kelime', anlama, hiz: hiz || 250 });
  assert.strictEqual(O.hizOner([], 'en', 'kelime', 250), 250);
  assert.strictEqual(O.hizOner([kayit(1, 'hayir')], 'en', 'kelime', 250), 225);
  assert.strictEqual(O.hizOner([kayit(1, 'evet')], 'en', 'kelime', 250), 250);
  assert.strictEqual(O.hizOner([kayit(1, 'evet'), kayit(2, 'evet')], 'en', 'kelime', 250), 275);
  assert.strictEqual(O.hizOner([kayit(1, 'evet'), kayit(2, 'evet')], 'tr', 'kelime', 250), 250);
  assert.strictEqual(O.hizOner([kayit(1, 'evet', 1200), kayit(2, 'evet', 1200)], 'en', 'kelime', 100), 1200);
  assert.strictEqual(O.hizOner([kayit(1, 'hayir', 60)], 'en', 'kelime', 400), 60);
  // öneri son oturumun KAYITLI hızına bağlı: şimdiki hız değişse de sabit
  for (const simdiki of [150, 275, 400]) assert.strictEqual(O.hizOner([kayit(1, 'hayir', 300)], 'en', 'kelime', simdiki), 275);
});

test('okuma oturum kaydı: geçerli alanlar, geçersiz girdi null, istisna yok', () => {
  const r = O.oturumKaydi({ dil: 'tr', mod: 'paragraf', hiz: 300, kelime: 120, sn: 24, anlama: 'evet' }, '2026-12-11', 99, 'x1');
  assert.deepStrictEqual(r, { id: 'x1', tarih: '2026-12-11', t: 99, dil: 'tr', mod: 'paragraf', hiz: 300, kelime: 120, sn: 24, anlama: 'evet', guncel: 99 });
  assert.strictEqual(O.oturumKaydi({ dil: 'de', mod: 'kelime', kelime: 5, sn: 5, anlama: 'evet' }, '2026-12-11', 1, 'a'), null);
  assert.strictEqual(O.oturumKaydi({ dil: 'en', mod: 'kelime', kelime: 0, sn: 5, anlama: 'evet' }, '2026-12-11', 1, 'a'), null);
  assert.strictEqual(O.oturumKaydi({ dil: 'en', mod: 'kelime', kelime: 5, sn: 5, anlama: null }, '2026-12-11', 1, 'a'), null);
  assert.strictEqual(O.oturumKaydi(null, '2026-12-11', 1, 'a'), null);
});

test('okuma metin kaydı: doğrulama ve temizleme', () => {
  assert.ok(O.metinKaydi({ dil: 'en', metin: 'one two' }, '2026-12-11', 1, 'a').hata);
  assert.ok(O.metinKaydi({ dil: 'de', metin: 'one two three' }, '2026-12-11', 1, 'a').hata);
  assert.ok(O.metinKaydi({ dil: 'en', metin: 'x '.repeat(11000) }, '2026-12-11', 1, 'a').hata);
  const m = O.metinKaydi({ dil: 'en', ad: '', metin: '  The quick   brown fox jumps. ' }, '2026-12-11', 7, 'k');
  assert.strictEqual(m.metin, 'The quick brown fox jumps.'); assert.strictEqual(m.ad, 'The quick brown fox jumps.'); assert.strictEqual(m.dil, 'en');
});

test('okuma havuzu: dil ayrı; EN kelime örnekleri havuza girer, TR girmez; bozuk kayıt atlanır', () => {
  const d = {
    okumaMetin: [{ id: 'a', dil: 'en', ad: 'A', metin: 'One two three four' }, { id: 'b', dil: 'tr', ad: 'B', metin: 'Bir iki üç dört' }, { id: 'c', dil: 'en', metin: 'x' }, null],
    kelime: [{ id: 'k1', en: 'run', ornek: 'I run every morning.' }, { id: 'k2', en: 'sit', ornek: '' }, { id: 'k3', en: 'go' }]
  };
  assert.deepStrictEqual(O.havuz(d, 'en').map(x => x.id), ['a', 'k1']);
  assert.deepStrictEqual(O.havuz(d, 'tr').map(x => x.id), ['b']);
  assert.deepStrictEqual(O.havuz({}, 'en'), []);
});

test('okuma özeti', () => {
  const r = [{ dil: 'en', t: 1, hiz: 200, anlama: 'evet' }, { dil: 'en', t: 2, hiz: 300, anlama: 'hayir' }, { dil: 'tr', t: 3, hiz: 400, anlama: 'evet' }];
  assert.deepStrictEqual(O.ozet(r, 'en'), { oturum: 2, sonOrtalama: 250, enIyi: 200 });
  assert.deepStrictEqual(O.ozet([], 'tr'), { oturum: 0, sonOrtalama: 0, enIyi: 0 });
});

test('kelimeListesi: kartlar + havuz, tekilleştirilmiş, bozuk atlanır', () => {
  const O = require('../okuma-mantik.js');
  const l = O.kelimeListesi({ kelime: [{ en: 'Hinder' }, { en: 'hinder' }, null, { en: ' warrant ' }], havuz: [{ id: 'g', t: 1, o: ['exclude\tdışlamak', 'warrant\tgerektirmek', 5] }, { id: 'i', t: 2, iptal: true, o: ['x\ty'] }] });
  assert.deepStrictEqual(l, ['Hinder', 'warrant', 'exclude']);
  assert.deepStrictEqual(O.kelimeListesi({}), []);
});
