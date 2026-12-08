/* KAPI K1: ipucu gerçeği söyler (goal-prompt-ab "A1", "PAZARLIK EDİLEMEZ 3", bölüm 9 K1).
   Çalıştır: node --test test/gate-k1-ipucu.test.js

   SÖZLEŞME (sabit): Logic.kartIpucu(kart, bg) → { bilmedi, emin, bildi } (üçü de metin).
   Kural: ipucu metni kartCevapla / bosluCevapla'nın GERÇEK çıktısından türer (ayrı gün tablosu yok); düğmenin söylediği = uygulamanın yaptığı.
   Biçim (bu kapı bunu sınar):
     bildi  : kartCevapla(kart,true,bg).sonraki ile bg arasındaki gün farkı N. N>=2 ise metindeki TEK sayı N'dir ve "gün" geçer ("7 gün sonra");
              N==1 ise "yarın" ya da "1 gün" demek yeter. Kutu 5'te "35 gün".
     emin   : bosluCevapla(...,'emin') sonucu kutu DEĞİŞMEZ ve sonraki = bg+1 → metin "yarın" der, sayı yok, "kutu" demez.
     bilmedi: kutu 0'a düşer ve kart "Bugün bilemediklerimi tekrar et" listesine (bosluKuyruk.ekstra) girer → metin "bugün" ve "tekrar" der.
   SÖZ KAPISI: Logic.KUTU_GUN değişirse (Leitner kuralı değişirse) ipucu onunla birlikte değişmeli; ayrı bir tablo tutan uygulama burada düşer. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Logic = require('../logic.js');

const BG = '2026-12-02';
const SIMDI = 1796200000000;
function ipucu(kart, bg) {
  if (typeof Logic.kartIpucu !== 'function') assert.fail('Logic.kartIpucu yok: ipucu mantığı henüz yazılmadı');
  return Logic.kartIpucu(kart, bg);
}
const kartKur = (kutu, ek) => Object.assign({ id: 'k1', en: 'alpha', tr: 'beta', ornek: '', kutu: kutu, sonraki: '2026-11-20' }, ek || {});
function sahteDepo(durum) {
  let ham = JSON.stringify(durum);
  const d = { yazim: 0, oku() { return JSON.parse(ham); }, yaz(y) { d.yazim++; ham = JSON.stringify(y); } };
  return d;
}
const durumKur = (kelime) => ({ v: 1, ayar: { tarihler: [] }, calisma: [], deneme: [], hata: [], kelime: kelime, konu: {}, alesSonuc: [], soruKayit: [], bosluk: [], silinen: {}, guncel: 1 });
/* Gerçek sonuç: bosluCevapla ile uygulanan yeni kart. */
function gercek(kart, sonuc, bg) {
  const depo = sahteDepo(durumKur([kart]));
  const r = Logic.bosluCevapla(depo, { tur: 'kart', id: kart.id, kart: kart }, sonuc, bg, SIMDI);
  assert.equal(r.uygulandi, true, 'bosluCevapla uygulanmalı (kart vadesi gelmiş olmalı)');
  return depo.oku().kelime[0];
}
const sayilar = (m) => (String(m).match(/\d+/g) || []).map(Number);

test('K1: Logic.kartIpucu var ve { bilmedi, emin, bildi } üç boş olmayan metin döner', () => {
  const r = ipucu(kartKur(2), BG);
  ['bilmedi', 'emin', 'bildi'].forEach(a => { assert.equal(typeof r[a], 'string', a + ' metin olmalı'); assert.ok(r[a].trim().length > 0, a + ' boş olmamalı'); });
});

test('K1: "bildi" metnindeki gün sayısı, kartCevapla(kart,true,bg)\'nin gerçek sonraki farkına eşit (kutu 0-5, birkaç bugün)', () => {
  ['2026-12-02', '2026-12-30', '2027-02-27', '2028-02-20'].forEach((bg) => {
    for (let kutu = 0; kutu <= 5; kutu++) {
      const kart = kartKur(kutu);
      const n = Logic.gunFarki(bg, Logic.kartCevapla(kart, true, bg).sonraki);
      const m = ipucu(kart, bg).bildi;
      if (n === 1) assert.ok(/yarın/i.test(m) || /\b1\s*gün/.test(m), `kutu ${kutu} bg ${bg}: gerçek 1 gün, metin: "${m}"`);
      else {
        assert.deepEqual(sayilar(m), [n], `kutu ${kutu} bg ${bg}: gerçek ${n} gün; metindeki sayılar: "${m}"`);
        assert.ok(/gün/i.test(m), `kutu ${kutu}: "gün" geçmeli: "${m}"`);
      }
      assert.ok(!/yarın/i.test(m) || n === 1, `kutu ${kutu}: gerçek ${n} gün iken "yarın" denmemeli: "${m}"`);
    }
  });
});

test('K1: kutu 5 (üst kutu, terfi yok) "35 gün" der', () => {
  assert.ok(/\b35\s*gün/.test(ipucu(kartKur(5), BG).bildi), ipucu(kartKur(5), BG).bildi);
  assert.deepEqual(sayilar(ipucu(kartKur(4), BG).bildi), [35], 'kutu 4 → 5: 35 gün');
});

test('K1: "bildi" kutu başına doğru gün (kutu 1→3, 2→7, 3→16): sözleşmedeki Leitner günleri', () => {
  assert.deepEqual(sayilar(ipucu(kartKur(1), BG).bildi), [3]);
  assert.deepEqual(sayilar(ipucu(kartKur(2), BG).bildi), [7]);
  assert.deepEqual(sayilar(ipucu(kartKur(3), BG).bildi), [16]);
});

test('K1: "emin" bosluCevapla\'nın gerçek sonucuyla tutarlı: kutu değişmez, sonraki yarın → "yarın", sayı yok, "kutu" demez', () => {
  for (let kutu = 0; kutu <= 5; kutu++) {
    const kart = kartKur(kutu);
    const y = gercek(kart, 'emin', BG);
    assert.equal(y.kutu, kutu, `gerçek: emin kutuyu değiştirmez (kutu ${kutu})`);
    assert.equal(Logic.gunFarki(BG, y.sonraki), 1, 'gerçek: emin → yarın');
    const m = ipucu(kart, BG).emin;
    assert.ok(/yarın/i.test(m), `kutu ${kutu}: "emin" yarın demeli: "${m}"`);
    assert.deepEqual(sayilar(m), [], `kutu ${kutu}: "emin" sayı içermemeli: "${m}"`);
    assert.ok(!/kutu/i.test(m), `kutu ${kutu}: "emin" kutu değişimi vaat etmemeli: "${m}"`);
  }
});

test('K1: "bilmedi" gerçeğe bağlı: kutu 0\'a düşer ve kart bugün tekrar listesine (bosluKuyruk.ekstra) girer; metin "bugün" ve "tekrar" der', () => {
  for (let kutu = 0; kutu <= 5; kutu++) {
    const kart = kartKur(kutu);
    const y = gercek(kart, 'bilemedi', BG);
    assert.equal(y.kutu, 0, 'gerçek: bilemedi kutuyu 0 yapar');
    const k = Logic.bosluKuyruk(durumKur([y]), BG);
    assert.equal(k.durum, 'bitti');
    assert.deepEqual(k.ekstra.map(o => o.id), ['k1'], 'gerçek: bilemeyen kart "bugün bilemediklerimi tekrar et" listesinde');
    const m = ipucu(kart, BG).bilmedi;
    assert.ok(/bugün/i.test(m) && /tekrar/i.test(m), `kutu ${kutu}: "bilmedi" bugün tekrar demeli: "${m}"`);
    assert.deepEqual(sayilar(m), [], `"bilmedi" sayı içermemeli: "${m}"`);
  }
});

test('K1: ipucu kartı değiştirmez, bg\'den bağımsız göreli metin verir, saat/rastgelelikten etkilenmez', () => {
  const kart = Object.freeze(kartKur(3, { son: '2026-11-01' }));
  const once = JSON.stringify(kart);
  const a = ipucu(kart, '2026-12-02'), b = ipucu(kart, '2027-03-15');
  assert.equal(JSON.stringify(kart), once, 'kart değişmemeli');
  assert.deepEqual(a, b, 'metin göreli gün söyler; bugünün tarihine bağlı değil');
  assert.deepEqual(ipucu(kart, '2026-12-02'), a, 'aynı girdi aynı çıktı');
  // vadesi gelmemiş/çok gecikmiş kart da aynı: ipucu "bugün cevaplasan ne olur"
  assert.deepEqual(ipucu(kartKur(3, { sonraki: '2020-01-01' }), BG), a);
  assert.deepEqual(ipucu(kartKur(3, { sonraki: '2030-01-01' }), BG), a);
});

test('K1 SÖZ KAPISI: Leitner günleri (Logic.KUTU_GUN) değişirse ipucu da değişir (ayrı gün tablosu yok)', () => {
  assert.ok(Array.isArray(Logic.KUTU_GUN), 'Logic.KUTU_GUN dışa açık olmalı');
  const yedek = Logic.KUTU_GUN.slice();
  try {
    Logic.KUTU_GUN[3] = 9; Logic.KUTU_GUN[5] = 40; Logic.KUTU_GUN[2] = 4;
    assert.equal(Logic.gunFarki(BG, Logic.kartCevapla(kartKur(2), true, BG).sonraki), 9, 'önkoşul: kartCevapla değişen tabloyu kullanıyor');
    assert.deepEqual(sayilar(ipucu(kartKur(2), BG).bildi), [9], 'kutu 2→3 artık 9 gün: ipucu bunu söylemeli');
    assert.deepEqual(sayilar(ipucu(kartKur(1), BG).bildi), [4], 'kutu 1→2 artık 4 gün');
    assert.deepEqual(sayilar(ipucu(kartKur(5), BG).bildi), [40], 'kutu 5 artık 40 gün');
  } finally {
    for (let i = 0; i < yedek.length; i++) Logic.KUTU_GUN[i] = yedek[i];
  }
  assert.deepEqual(Logic.KUTU_GUN, [0, 1, 3, 7, 16, 35], 'tablo geri yüklendi');
  assert.deepEqual(sayilar(ipucu(kartKur(2), BG).bildi), [7], 'geri yüklenince 7 gün');
});
