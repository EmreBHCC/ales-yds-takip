/* KAPI A7: bulgu belgesi (vault, Parça 2'nin dayanağı).
   Çalıştır: node --test test/gate-a7-bulgu.test.js

   Belge: <vault>/🏰 300-Projects/ales-yds-takip/ içinde, adı ['Emir','han'] + '-Uygulamasi-Bulgulari.md'
   (yol BULGU_YOLU ortam değişkeniyle değiştirilebilir).
   Biçim sözleşmesi: her özellik "### F<n>. <özellik>" başlığı; satırlar
     - Kanıt: gözlenen: ...   (ya da)   - Kanıt: çıkarım: ...
     - Karar: uyarla|alma|yapılamaz
     - Gerekçe: ...
   Kurallar: dosya var; ≥1 özellik bloğu; her blokta ≥1 Kanıt (HER Kanıt satırı etiketli), tam 1 Karar (üç değerden biri),
   ≥1 Gerekçe; Karar: uyarla sayısı ≤ 3; F numaraları benzersiz.
   VARSAYIM: etiketler küçük harf ve iki nokta ile ("gözlenen:" / "çıkarım:"), satırlar "- " ile başlar.
   VARSAYIM: çıktıda dosya adı yazılmaz (kişi adı içerir; kapı raporlarına sızmasın), yalnız klasör ve sayılar. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const KLASOR = 'C:/Users/emre_/Documents/EmreOS/🏰 300-Projects/ales-yds-takip/';
const DOSYA_ADI = ['Emir', 'han-Uygulamasi-Bulgulari.md'].join('');
const BULGU_YOLU = process.env.BULGU_YOLU || (KLASOR + DOSYA_ADI);
const GORUNEN = path.dirname(BULGU_YOLU).replace(/\\/g, '/') + '/<bulgu-belgesi>';

/* Belge metnini özellik bloklarına ayırır. */
function ayristir(metin) {
  const satirlar = metin.split(/\r?\n/);
  const bloklar = []; let b = null;
  satirlar.forEach((s) => {
    const baslik = s.match(/^### F(\d+)\.\s+(\S.*)$/);
    if (baslik) { b = { no: +baslik[1], ad: baslik[2].trim(), kanit: [], karar: [], gerekce: [], satirlar: [] }; bloklar.push(b); return; }
    if (/^#{1,3}\s/.test(s)) { b = null; return; } // başka başlık bloğu bitirir
    if (!b) return;
    b.satirlar.push(s);
    let m;
    if ((m = s.match(/^- Kanıt:\s*(.*)$/))) b.kanit.push(m[1]);
    else if ((m = s.match(/^- Karar:\s*(.*)$/))) b.karar.push(m[1].trim());
    else if ((m = s.match(/^- Gerekçe:\s*(.*)$/))) b.gerekce.push(m[1].trim());
  });
  return bloklar;
}
/* Bir bloğun sorunları (boşsa geçerli). */
function blokSorunlari(b) {
  const sorun = [];
  if (!b.kanit.length) sorun.push('Kanıt satırı yok');
  b.kanit.forEach((k, i) => { if (!/^(gözlenen|çıkarım):\s*\S/.test(k)) sorun.push('Kanıt #' + (i + 1) + ' etiketsiz (gözlenen:/çıkarım: ile başlamalı ve metin içermeli)'); });
  if (b.karar.length !== 1) sorun.push('tam 1 Karar satırı olmalı (var: ' + b.karar.length + ')');
  else if (!/^(uyarla|alma|yapılamaz)$/.test(b.karar[0])) sorun.push('Karar değeri geçersiz: "' + b.karar[0] + '" (uyarla|alma|yapılamaz)');
  if (!b.gerekce.length || !b.gerekce.some(g => g.length > 0)) sorun.push('Gerekçe yok/boş');
  return sorun;
}

/* ---- Biçim ayrıştırıcının iç kontrolleri ---- */
test('A7 iç kontrol: ayrıştırıcı geçerli ve geçersiz örnekleri ayırır', () => {
  const iyi = '# Başlık\n\n### F1. Bir özellik\n- Kanıt: gözlenen: ekranda görüldü\n- Kanıt: çıkarım: büyük olasılıkla\n- Karar: uyarla\n- Gerekçe: ucuz\n\n### F2. İkinci\n- Kanıt: çıkarım: x\n- Karar: yapılamaz\n- Gerekçe: y\n';
  const b = ayristir(iyi);
  assert.equal(b.length, 2);
  assert.deepEqual(b.map(blokSorunlari), [[], []]);
  const kotu = '### F1. A\n- Kanıt: bence iyi\n- Karar: belki\n- Gerekçe:\n\n### F2. B\n- Karar: alma\n- Karar: uyarla\n';
  const k = ayristir(kotu).map(blokSorunlari);
  assert.ok(k[0].length >= 3, 'etiketsiz kanıt, geçersiz karar ve boş gerekçe yakalanmalı: ' + JSON.stringify(k[0]));
  assert.ok(k[1].length >= 3, 'kanıt yok, çift karar, gerekçe yok yakalanmalı: ' + JSON.stringify(k[1]));
});

/* ---- Asıl kapı ---- */
test('A7: bulgu belgesi var', () => {
  assert.ok(fs.existsSync(BULGU_YOLU), 'bulgu belgesi yok: ' + GORUNEN);
  assert.ok(fs.statSync(BULGU_YOLU).isFile(), 'bulgu yolu dosya değil');
});

test('A7: en az 1 özellik bloğu (### F<n>. başlık)', () => {
  const metin = fs.readFileSync(BULGU_YOLU, 'utf8');
  const bloklar = ayristir(metin);
  assert.ok(bloklar.length >= 1, 'özellik bloğu bulunamadı (### F1. <özellik> biçimi)');
  const nolar = bloklar.map(b => b.no);
  assert.equal(new Set(nolar).size, nolar.length, 'F numaraları benzersiz olmalı: ' + nolar.join(','));
});

test('A7: her blokta etiketli Kanıt, geçerli Karar ve Gerekçe var', () => {
  const bloklar = ayristir(fs.readFileSync(BULGU_YOLU, 'utf8'));
  assert.ok(bloklar.length >= 1, 'özellik bloğu yok');
  const sorunlar = [];
  bloklar.forEach(b => blokSorunlari(b).forEach(s => sorunlar.push('F' + b.no + ' (' + b.ad.slice(0, 40) + '): ' + s)));
  assert.deepEqual(sorunlar, [], 'biçim sorunları:\n' + sorunlar.join('\n'));
});

test('A7: "Karar: uyarla" en çok 3 özellik', () => {
  const bloklar = ayristir(fs.readFileSync(BULGU_YOLU, 'utf8'));
  assert.ok(bloklar.length >= 1, 'özellik bloğu yok');
  const n = bloklar.filter(b => b.karar.indexOf('uyarla') >= 0).length;
  assert.ok(n <= 3, 'uyarla sayısı ' + n + ' > 3');
});
