/* Gece incelemesi: sayfa üst/alt bilgisi ayıklama ve iki sütun tespiti gerçek PDF düzenine uymalı. */
const test = require('node:test');
const assert = require('node:assert');
const Soru = require('../soru.js');

test('her sayfada tekrarlanan SORU GÖVDESİ satırı üst/alt bilgi sayılıp silinmez', () => {
  const sayfalar = [];
  let no = 1;
  for (let p = 1; p <= 10; p++) {
    const t = ['2021-YDS/1/ENGLISH'];
    for (let q = 0; q < 2; q++) {
      t.push(no + '. Some sentence number ' + no + ' goes here and is long enough');
      t.push('Which of the following is NOT true?');
      ['A) aaa', 'B) bbb', 'C) ccc', 'D) ddd', 'E) eee'].forEach((x) => t.push(x));
      no++;
    }
    t.push('Go on to the next page.');
    sayfalar.push({ no: p, metin: t.join('\n') });
  }
  const r = Soru.ayristir(sayfalar, { sinav: 'S1' });
  assert.strictEqual(r.sorular.length, 20);
  r.sorular.forEach((s) => assert.match(s.metin, /Which of the following is NOT true\?/, 'soru ' + s.no));
  // gerçek üst/alt bilgi yine de ayıklanır
  r.sorular.forEach((s) => assert.doesNotMatch(s.sik.E, /Go on to the next page|YDS\/1/, 'şık ' + s.no));
});

test('tek sütunlu sayfada kelime kelime gelen öğeler iki sütun sanılıp karışmaz', () => {
  const kelimeler = 'the quick brown fox jumps over the lazy dog and keeps running far away from here today'.split(' ');
  const ogeler = [];
  for (let l = 0; l < 10; l++) {
    let x = 50;
    kelimeler.forEach((w) => { const wd = w.length * 6; ogeler.push({ str: w, x, y: 700 - l * 14, w: wd, h: 10 }); x += wd + 4; });
  }
  const m = Soru.sayfaMetni(ogeler, { genislik: 600 });
  assert.strictEqual(m.sutun, 1);
  const satirlar = m.metin.split('\n');
  assert.strictEqual(satirlar.length, 10);
  assert.strictEqual(satirlar[0], kelimeler.join(' '));
});
