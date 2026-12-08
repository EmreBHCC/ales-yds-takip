/* KAPI K5: kaçış yolu ve ceza yokluğu (kaynak taraması; goal-prompt-ab "PAZARLIK EDİLEMEZ 2", "Teşvik ilkesi", bölüm 9 K5).
   Çalıştır: node --test test/gate-k5-ceza-yok.test.js

   Taranan bölümler (app.js, yorumlar atılarak; bölüm işaretleri app.js'teki mevcut başlıklardır):
     BUGÜN  = "/* ---------- Bugün: teşvik katmanı" ... "/* ---------- Çalışma"
     BOŞLUK = "/* ---------- Boşluk modu" ... "/* ---------- Senkron kartı"
   İşaretler kaybolursa bu kapı FAIL olur ("kapı yanlış" ise IMPLEMENTATION.md'ye yazılır; test yazarı düzeltir).
   Kurallar:
     1. BUGÜN ve BOŞLUK'ta bildirim (bildir(...)), konfeti(...), ses (Audio/AudioContext), titreşim (vibrate), Notification çağrısı YOK;
        ayrıca alert/confirm/prompt ve `throw` YOK ("sert hata yalnız teknik değişmezde": kullanıcıya dönük akışta engelleyici ya da yıkıcı hata yok).
     2. Bütün app.js'te ses/titreşim/Notification çağrısı yok.
     3. "Seri bitti" (ve kopan seriyi suçlayan benzeri) hiçbir yerde yazmaz; seri 0 iken "Toplam N gün çalıştın" metni kodda vardır.
     4. Seri kartı "dinlenme günün" metnini içerir (var/kullanıldı).
     5. Klavye işleyicisi vardır (keydown) ve input/textarea/select odaktayken rakamları yutmaz: işleyici bu üç etiketi ele alır. (Davranışı KB1 gerçek tuşlarla sınar.) */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const KOK = path.join(__dirname, '..');
const oku = (a) => fs.readFileSync(path.join(KOK, a), 'utf8');
/* Yorumları atar (dizgi içindeki // ve /* korunur: yalnız satır başı/boşluk sonrası // ve blok yorumlar). */
function yorumsuz(k) {
  return k.replace(/\/\*[\s\S]*?\*\//g, ' ').split(/\r?\n/).map(s => s.replace(/(^|\s)\/\/.*$/, '$1')).join('\n');
}
function bolum(kaynak, bas, son) {
  const i = kaynak.indexOf(bas), j = kaynak.indexOf(son, i + 1);
  assert.ok(i >= 0, 'bölüm işareti yok: ' + bas);
  assert.ok(j > i, 'bölüm sonu işareti yok: ' + son);
  return kaynak.slice(i, j);
}
const APP = oku('app.js');
const BUGUN = yorumsuz(bolum(APP, '/* ---------- Bugün: teşvik katmanı', '/* ---------- Çalışma'));
const BOSLUK = yorumsuz(bolum(APP, '/* ---------- Boşluk modu', '/* ---------- Senkron kartı'));
const TUM = yorumsuz(APP);

const YASAK = [
  [/\bbildir\s*\(/, 'bildirim: bildir('], [/\bkonfeti\s*\(/, 'konfeti('], [/new\s+Audio\b|AudioContext|\.play\s*\(/, 'ses'],
  [/vibrate/, 'titreşim: vibrate'], [/\bNotification\b/, 'Notification'], [/\balert\s*\(|\bconfirm\s*\(|\bprompt\s*\(/, 'alert/confirm/prompt'], [/\bthrow\b/, 'throw']
];

test('K5: Bugün ve Boşluk kaynağında bildirim/konfeti/ses/titreşim/diyalog/throw çağrısı yok', () => {
  [['Bugün', BUGUN], ['Boşluk', BOSLUK]].forEach(([ad, kaynak]) => {
    YASAK.forEach(([re, ne]) => assert.ok(!re.test(kaynak), `${ad} bölümünde yasak çağrı: ${ne}`));
  });
});

test('K5: bütün app.js\'te ses/titreşim/Notification çağrısı yok', () => {
  assert.ok(!/new\s+Audio\b|AudioContext|vibrate|\bNotification\b/.test(TUM));
});

test('K5: "Seri bitti" ve kopan seriyi suçlayan metin hiçbir yerde yok; mantıkta da yok', () => {
  ['app.js', 'logic.js', 'index.html', 'style.css'].forEach((f) => {
    const k = oku(f);
    assert.ok(!/seri\s+bitti/i.test(k), f + ': "Seri bitti" yazmamalı');
    assert.ok(!/seri(n|yi)?\s*(koptu|kırıldı|sıfırlandı|kaybol)/i.test(k), f + ': kopan seriyi suçlayan metin');
    assert.ok(!/kaybettin|kaybedeceksin|kaybedersin/i.test(k), f + ': kayıp korkutması');
  });
});

test('K5: seri 0 iken gösterilecek "Toplam N gün çalıştın" ve seri kartındaki "dinlenme günün" metinleri kodda var', () => {
  assert.ok(/Toplam[\s\S]{0,80}gün çalıştın/.test(BUGUN) || /Toplam[\s\S]{0,80}gün çalıştın/.test(TUM), '"Toplam N gün çalıştın" metni app.js\'te yok');
  assert.ok(/dinlenme günün/.test(TUM), '"dinlenme günün" metni app.js\'te yok');
  assert.ok(/kullanıldı/.test(TUM) && /\bvar\b/.test(TUM), 'dinlenme durumu var/kullanıldı');
});

test('K5: klavye işleyicisi var (keydown) ve input/textarea/select odaktayken rakamları yutmaz', () => {
  const idx = []; const re = /['"]keydown['"]/g; let m;
  while ((m = re.exec(TUM))) idx.push(m.index);
  assert.ok(idx.length > 0, 'app.js\'te keydown işleyicisi yok: Boşluk klavyesi henüz yazılmadı');
  const uygun = idx.some((i) => {
    const pencere = TUM.slice(i, i + 4000);
    return /INPUT/i.test(pencere) && /TEXTAREA/i.test(pencere) && /SELECT/i.test(pencere);
  });
  assert.ok(uygun, 'keydown işleyicisi INPUT/TEXTAREA/SELECT odağını ele almıyor (rakamlar yutulur)');
});
