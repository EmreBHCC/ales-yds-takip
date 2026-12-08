/* KAPI N6: ceza ve dikkat çekme yokluğu, saflık, kaçış yolları (kaynak taraması + saflık denemesi). goal-prompt-e "PAZARLIK EDİLEMEZ 2", bölüm 9 N6, "Sert hata ayrımı".
   Çalıştır: node --test test/gate-n6-ceza-yok.test.js
   Kapsam kararı (gate-k5-ceza-yok.test.js örnek alındı: bölüm işaretleri app.js'teki mevcut başlıklardır, yorumlar atılır):
     YENI_EKRANLAR = app.js, "Soru çöz" başlık işaretinden "Kelime" işaretine kadar (Soru çöz, Deneme, Hata defteri) + "Konular" işaretinden "Boşluk modu" işaretine kadar
     YENI_DOSYALAR = soru-coz.js, soru-ekran.js, soru-akis.js, soru.js ve logic.js'in tamamı (yeni akışlar buralarda yaşar)
   BUGÜNKÜ kaynakta zaten var olan metinler (Seviye atladın!, IndexedDB hata iletileri vb.) taranmaz: taranan bölümlerde bugün yasak ifade/çağrı yok, bu yüzden bu kapının bugünkü FAIL sebebi
   yalnızca "yeni özellik (işlev/kimlik/çıkış yolu) yok"tur.
   Kurallar:
     1. Yeni metinlerde ceza/suçlama dili yok: geciktin, kaçırdın, başarısız, tembel, kaybettin (ve gecik-/kaçır- kökleri).
     2. Yeni akışlarda bildirim (bildir), konfeti, ses (Audio), titreşim (vibrate), Notification, alert/prompt/confirm, throw çağrısı yok.
     3. Logic.denemeOnerisi (ve yeni saf işlevler) hiçbir kaydı değiştirmez: donmuş (deep-freeze) girdiyle çağrılır, istisna atmaz; zamanı kendisi okumaz (Date.now/new Date yok).
     4. Deneme önerisi yalnız ipucudur: Test çöz ve Sonucu gir her durumda var (denemeOnerisi'ne bağlı koşulda gizlenmez/devre dışı bırakılmaz); kaynakta ikisi de tek bir `durum ===` dalına bağlı değil.
     5. Her yeni akışta çıkış (Çık, bağlantı ya da katlama) vardır; bağ başarısızlığında (konu yok, test yok, soru silinmiş) uyarı + normal akışa devam yolu kaynakta vardır. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const NF = require('./netlik-fixture.js');

const oku = (a) => fs.readFileSync(path.join(NF.KOK, a), 'utf8');
function yorumsuz(k) {
  return k.replace(/\/\*[\s\S]*?\*\//g, ' ').split(/\r?\n/).map((s) => s.replace(/(^|\s)\/\/.*$/, '$1')).join('\n');
}
function bolum(kaynak, bas, son) {
  const i = kaynak.indexOf(bas), j = kaynak.indexOf(son, i + 1);
  assert.ok(i >= 0, 'bölüm işareti yok: ' + bas);
  assert.ok(j > i, 'bölüm sonu işareti yok: ' + son);
  return kaynak.slice(i, j);
}
const APP = oku('app.js');
const EKRANLAR = yorumsuz(bolum(APP, '/* ---------- Soru çöz', '/* ---------- Kelime ----------')) + '\n' + yorumsuz(bolum(APP, '/* ---------- Konular', '/* ---------- Boşluk modu'));
const DOSYALAR = ['soru-coz.js', 'soru-ekran.js', 'soru-akis.js', 'soru.js', 'logic.js'].map((f) => [f, yorumsuz(oku(f))]);
const HEPSI = [['app.js (Soru çöz, Deneme, Hata, Konular)', EKRANLAR]].concat(DOSYALAR);

const CEZA = /gecik(ti|tir)|kaçırdın|kaçırdınız|başarısız|tembel|kaybettin|kaybettiniz/i;
const YASAK_CAGRI = [
  [/\bbildir\s*\(/, 'bildirim: bildir('], [/\bkonfeti\s*\(/, 'konfeti('], [/new\s+Audio\b|AudioContext|\.play\s*\(/, 'ses'],
  [/vibrate/, 'titreşim: vibrate'], [/\bNotification\b/, 'Notification'], [/\balert\s*\(|\bprompt\s*\(|(^|[^.\w])confirm\s*\(/, 'alert/prompt/confirm'], [/\bthrow\b/, 'throw']
];

test('N6: yeni akışların metinlerinde ceza/suçlama dili yok', () => {
  HEPSI.forEach(([ad, kaynak]) => assert.ok(!CEZA.test(kaynak), ad + ': ceza/suçlama dili (' + (CEZA.exec(kaynak) || [''])[0] + ')'));
  assert.ok(!CEZA.test(oku('index.html')), 'index.html');
});

test('N6: yeni akışlarda bildirim/konfeti/ses/titreşim/Notification/alert/prompt/confirm/throw çağrısı yok', () => {
  HEPSI.forEach(([ad, kaynak]) => YASAK_CAGRI.forEach(([re, ne]) => assert.ok(!re.test(kaynak), ad + ': yasak çağrı ' + ne)));
});

/* ---- saflık: deep-freeze ---- */
function dondur(o) { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.keys(o).forEach((k) => dondur(o[k])); } return o; }
test('N6: Logic.denemeOnerisi saf: donmuş girdiyle istisna atmaz, aynı girdiye aynı çıktıyı verir', () => {
  const f = NF.fn('denemeOnerisi');
  const liste = dondur([{ id: 'a', tarih: '2026-12-05', sinav: 'yds', soru: 80, dogru: 50, not: '' }, { id: 'b', tarih: '2026-11-01', sinav: 'ales-sayisal', soru: 50, dogru: 30, yanlis: 8, not: '' }]);
  let r1, r2;
  assert.doesNotThrow(() => { r1 = f(liste, '2026-12-08'); r2 = f(liste, '2026-12-08'); });
  assert.deepEqual(r1, r2);
  assert.doesNotThrow(() => f(dondur([]), '2026-12-08'));
});
test('N6: yeni saf işlevler (denemeSonuc, hataOzet, testtenDeneme, denemeyeEkle, hashCoz) donmuş girdiyle istisna atmaz', () => {
  const d = dondur({ id: 'a', tarih: '2026-12-05', sinav: 'yds', soru: 80, dogru: 50, not: '' });
  assert.doesNotThrow(() => NF.fn('denemeSonuc')(dondur([NF.kopya(d)]), d, dondur({ ydsHedef: 80, alesHedefNet: 40 })));
  assert.doesNotThrow(() => NF.fn('hataOzet')(dondur([{ id: 'h', tarih: '2026-12-01', sinav: 'yds', konu: 'Tenses', neden: 'Bilgi eksiği', not: '', cozuldu: false }])));
  const kayit = NF.fn('testtenDeneme')(dondur({ dogru: 14, yanlis: 4, bos: 2, puan: 70, net: null, anahtarsiz: 0 }), 'yds', '2026-12-08', 'T-1', 20);
  assert.doesNotThrow(() => NF.fn('denemeyeEkle')(dondur(NF.hf.durumBos()), kayit));
  assert.doesNotThrow(() => NF.fn('hashCoz')('#hata?konu=x'));
});
test('N6: denemeOnerisi zamanı kendisi okumaz (Date.now / new Date yok): bugünü çağıran verir', () => {
  const logic = oku('logic.js');
  const m = /(function\s+denemeOnerisi\s*\(|denemeOnerisi\s*[:=]\s*function\s*\()/.exec(logic);
  assert.ok(m, 'logic.js\'te denemeOnerisi işlevi yok (özellik henüz yazılmadı)');
  let i = logic.indexOf('{', m.index), d = 0, j = i;
  for (; j < logic.length; j++) { if (logic[j] === '{') d++; else if (logic[j] === '}') { d--; if (d === 0) break; } }
  const govde = yorumsuz(logic.slice(i, j + 1));
  assert.ok(!/Date\.now|new\s+Date|Math\.random/.test(govde), 'denemeOnerisi saat/rastgele okumamalı');
});

/* ---- kaçış yolları ve ipucu yalnız ipucudur (kaynak) ---- */
test('N6: Deneme "sıradaki adım" kartı: Test çöz ve Sonucu gir her durumda; öneriye bağlı değil', () => {
  assert.ok(/deneme-adim/.test(EKRANLAR), '#deneme-adim kartı app.js\'te yok (özellik henüz yazılmadı)');
  assert.ok(/Test çöz/.test(EKRANLAR) && /Sonucu gir/.test(EKRANLAR), '"Test çöz" ve "Sonucu gir" yolları kaynakta yok');
  assert.ok(/deneme-ekle-detay/.test(EKRANLAR) && /<details|'details'|"details"/.test(EKRANLAR), 'Deneme ekle formu <details id="deneme-ekle-detay"> değil');
  assert.ok(/deneme-hataya/.test(EKRANLAR), '#deneme-hataya bağlantısı yok');
  // iki düğme `onerisi.durum`/`durum ===` koşuluna bağlanıp gizlenmez/devre dışı bırakılmaz
  const i = EKRANLAR.indexOf('Sonucu gir'), pencere = EKRANLAR.slice(Math.max(0, i - 400), i + 200);
  assert.ok(!/disabled|hidden\s*:\s*[^,}]*durum/.test(pencere), '"Sonucu gir" devre dışı/gizli bırakılmamalı');
  const j = EKRANLAR.indexOf('Test çöz'), pencere2 = EKRANLAR.slice(Math.max(0, j - 400), j + 200);
  assert.ok(!/disabled|hidden\s*:\s*[^,}]*durum/.test(pencere2), '"Test çöz" devre dışı/gizli bırakılmamalı');
});
test('N6: Hata defteri "Şimdi" kartı: açık hata yoksa "Açık hata yok" + Soru çöz çıkışı; süzgeç ×; konu çözümü', () => {
  assert.ok(/hata-adim/.test(EKRANLAR) && /hata-konular/.test(EKRANLAR), '#hata-adim / #hata-konular app.js\'te yok (özellik henüz yazılmadı)');
  assert.ok(/Açık hata yok/.test(EKRANLAR), '"Açık hata yok" metni yok');
  assert.ok(/Bu konudan çöz/.test(EKRANLAR) && /Kayıtları göster/.test(EKRANLAR), '"Bu konudan çöz" / "Kayıtları göster" yok');
  assert.ok(/×/.test(EKRANLAR), 'konu süzgecini kaldıran × yok');
  assert.ok(/hata-ekle-detay/.test(EKRANLAR), 'Hata ekle formu <details id="hata-ekle-detay"> değil');
  const i = EKRANLAR.indexOf('Açık hata yok');
  assert.ok(/#soru/.test(EKRANLAR.slice(i, i + 600)), '"Açık hata yok" yanında Soru çöz bağlantısı (#soru) yok');
});
test('N6: Soru çöz karar ekranı: üç seçim kartı, katlı bakım bölümleri, "Bu konuda soru yok" kaçış metni', () => {
  const tum = EKRANLAR + '\n' + DOSYALAR.map((x) => x[1]).join('\n');
  ['sc-hizli', 'sc-test', 'sc-kagit', 'sd-ekle', 'sd-kagit', 'sd-paket', 'sb-konu-yok'].forEach((k) => assert.ok(tum.indexOf(k) >= 0, k + ' kimliği kaynakta yok (özellik henüz yazılmadı)'));
  assert.ok(/Ne yapmak istiyorsun/.test(tum), '"Ne yapmak istiyorsun?" sorusu yok');
  assert.ok(/Bu konuda soru yok/.test(tum), '"Bu konuda soru yok; tüm sorulardan çözebilirsin" metni yok (bağ başarısız olunca uyarı + normal akış)');
  assert.ok(/Soru ekle/.test(tum), 'boş bankada "Soru ekle" yolu yok');
});
test('N6: testten bağlar: Deneme olarak kaydet / Denemelerde gör / Hata defterinde gör; tekrar çöz; Konular rozeti', () => {
  const tum = EKRANLAR + '\n' + DOSYALAR.map((x) => x[1]).join('\n');
  ['st-deneme-ekle', 'st-deneme-gor', 'st-hata-gor', 'hata-tekrar-coz', 'konu-hata-rozet'].forEach((k) => assert.ok(tum.indexOf(k) >= 0, k + ' kaynakta yok (özellik henüz yazılmadı)'));
  assert.ok(/Zaten kayıtlı/.test(tum), '"Zaten kayıtlı" metni yok (ikinci tıklama yeni kayıt üretmez)');
  assert.ok(/Soruyu tekrar çöz/.test(tum) && /Deneme olarak kaydet/.test(tum) && /Denemelerde gör/.test(tum) && /Hata defterinde gör/.test(tum), 'düğme metinlerinden biri yok');
});
