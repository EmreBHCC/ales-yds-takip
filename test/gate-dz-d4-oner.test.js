'use strict';
// KAPI DZ-D4a: hizOner(kayitlar, dil, mod, simdiki) SAF fonksiyonu öneriyi "şimdiki hıza" değil son oturumun KAYITLI hızına (son.hiz) bağlar.
// Sözleşme: goal-prompt-duzeltme.txt D4 ("Anlamadım dediğimde önerdiği kelime/dk dururken ben azalttığımda ya da artırdığımda önerilen de azalıp artıyor").
// Kurallar: son oturum "anlamadım" → son.hiz − 25; son İKİ oturum "anladım" → son.hiz + 25; yoksa öneri YOK. Şimdiki hız (üçüncü/dördüncü bağımsız değişken)
// sonucu DEĞİŞTİRMEZ. "Öneri yok" = null/undefined/NaN ya da şimdiki hızın kendisi (arayüz öneri yalnız şimdikiden farklıysa gösterir).
// İmza okuma-mantik.js'ten: hizOner(kayitlar, dil, mod, simdiki); kayıt: { id, tarih, t, dil, mod, hiz, kelime, sn, anlama:'evet'|'hayir', guncel }.
// İhlalde gözlenen: "son oturum anlamadım@300, şimdiki 150 → öneri 275 olmalı, geldi 125".
// Çalıştır: node --test test/gate-dz-d4-oner.test.js
const test = require('node:test');
const assert = require('node:assert');
const O = require('../okuma-mantik.js');

const HEDEF = require('./hedefler-dz.json');
const SABIT = HEDEF.oner_sabit_son_hiz, BEKLENEN = HEDEF.oner_beklenen; // 300 ve 275

const kayit = (i, anlama, hiz, ek) => Object.assign({ id: 'o' + i, tarih: '2026-12-0' + i, t: 1760000000000 + i * 1000, dil: 'en', mod: 'kelime', hiz, kelime: 40, sn: 10, anlama, guncel: 1760000000000 + i * 1000 }, ek || {});
const yok = (v, simdiki) => v === null || v === undefined || (typeof v === 'number' && isNaN(v)) || v === simdiki;
const yokMu = (v, simdiki) => assert.ok(yok(v, simdiki), `öneri YOK beklenir (null/undefined/şimdiki hız ${simdiki}), geldi ${v}`);

test('D4a-1: son oturum "anlamadım" (hız 300): şimdiki 150 / 275 / 400 iken öneri hep 275 (= 300 − 25)', () => {
  const k = [kayit(1, 'evet', 250), kayit(2, 'hayir', SABIT)];
  for (const simdiki of [150, 275, 400]) {
    assert.strictEqual(O.hizOner(k, 'en', 'kelime', simdiki), BEKLENEN,
      `son oturum anlamadım@${SABIT}, şimdiki ${simdiki} → öneri ${BEKLENEN} olmalı, geldi ${O.hizOner(k, 'en', 'kelime', simdiki)} (öneri şimdiki hıza bağlı)`);
  }
});

test('D4a-2: son iki oturum "anladım" (son hız 300): şimdiki 150 / 400 iken öneri hep 325 (= 300 + 25)', () => {
  const k = [kayit(1, 'evet', 275), kayit(2, 'evet', SABIT)];
  for (const simdiki of [150, 300, 400]) {
    const v = O.hizOner(k, 'en', 'kelime', simdiki);
    assert.strictEqual(v, SABIT + 25, `son iki oturum anladım, son hız ${SABIT}, şimdiki ${simdiki} → öneri ${SABIT + 25} olmalı, geldi ${v}`);
  }
});

test('D4a-3: kayıt yok → öneri yok (şimdiki hız ne olursa olsun)', () => {
  for (const simdiki of [150, 275, 400]) yokMu(O.hizOner([], 'en', 'kelime', simdiki), simdiki);
  for (const simdiki of [150, 400]) yokMu(O.hizOner(undefined, 'en', 'kelime', simdiki), simdiki);
});

test('D4a-4: tek "anladım" ya da son oturum "anladım" ama öncesi "anlamadım" ya da başka dil/kip → öneri yok', () => {
  for (const simdiki of [150, 400]) {
    yokMu(O.hizOner([kayit(1, 'evet', SABIT)], 'en', 'kelime', simdiki), simdiki);                                   // tek anladım
    yokMu(O.hizOner([kayit(1, 'hayir', SABIT), kayit(2, 'evet', SABIT)], 'en', 'kelime', simdiki), simdiki);       // anladım ama art arda iki değil
    yokMu(O.hizOner([kayit(1, 'hayir', SABIT, { mod: 'cerceve' })], 'en', 'kelime', simdiki), simdiki);            // başka kip anlamadım: karışmaz
    yokMu(O.hizOner([kayit(1, 'hayir', SABIT, { dil: 'tr' })], 'en', 'kelime', simdiki), simdiki);                 // başka dil anlamadım: karışmaz
  }
});
