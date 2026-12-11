/* KAPI A8: repoda sır yok (repo public). Çalıştır: node --test test/as2/a8-sir.test.js
   Ölçülen: (1) tarayıcının kendini sınaması: parola, özel anahtar bloğu, e-posta adresi, hosting kimliği (URL, ssh, ev dizini, kullanıcı anahtarı), veritabanı adı kalıpları içeren
   geçici sahte dosyalarda HER kural yakalanır; GitHub noreply ve yer tutucu adresler/değerler yakalanmaz. Sahte sırlar çalışma anında parçalardan kurulur (bu dosya kendini tetiklemez).
   (2) bu repo (.git ve vendor hariç, repo kökünden) taranır: bulgu yok. Bulgu raporunda yalnız dosya:satır ve kural adı yazılır, eşleşen metin ASLA yazılmaz.
   NEDEN: kör tarayıcı hep "temiz" der; ve sızan sır geri alınamaz (eski commit'ler kalır). */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Y = import('./yardimci.mjs');

const j = (...p) => p.join('');
/* her kural için: kötü örnek (parçalardan), kural adı */
const KOTU = [
  ['parola', j('db_', 'parola', "' => '", 'Zr9kLm2pQx', "';")],
  ['parola', j('const PASS', 'WORD = "', 'hunter2hunter', '";')],
  ['ozel-anahtar', j('-----BEG', 'IN RSA PRIV', 'ATE KEY-----')],
  ['ozel-anahtar', j('-----BEG', 'IN PRIV', 'ATE KEY-----')],
  ['eposta', j('birisi', '@', 'gercekalan', '.com')],
  ['hosting-url-kimlik', j('ft', 'p://', 'kullaniciadi', ':', 'p4ss', '@', 'sunucu.example')],
  ['hosting-ssh', j('ss', 'h ', 'aliveli', '@', '203.0.113.9')],
  ['hosting-ev-dizini', j('/ho', 'me/', 'aliveli', '/httpdocs')],
  ['hosting-kullanici', j('"ftp_', 'kullanici": "', 'aliveli', '"')],
  ['veritabani-adi-dsn', j('mysql:host=localhost;', 'dbn', 'ame=', 'ales_prod_db')],
  ['veritabani-adi', j('"db_', 'ad": "', 'ales_prod_db', '"')]
];
const IYI = [
  j('db_', 'parola', "' => ''"),
  j('db_', 'parola', '": ""'),
  j('"parola": "', 'ornek', '"'),
  j('kimlik: 12345', '@', 'users.noreply.github.com'),
  j('sahte', '@', 'example.test'),
  j('senin-adresin', '@', 'gmail.com'),
  j('securetoken', '@', 'system.gserviceaccount.com'),
  j('mysql:host=localhost;', 'dbn', 'ame=<veritabani>'),
  'şifre alanı boş bırakılır; parola yapılandırma dosyasında durur',
  j('ssh', ' anahtarı kullanılır')
];

describe('A8 sir', () => {
  it('tarayıcı kendini sınar: her sır kalıbı yakalanır', async () => {
    const Yd = await Y;
    const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'a8-'));
    try {
      KOTU.forEach(([kural, metin], i) => {
        const alt = path.join(dizin, 'k' + i); fs.mkdirSync(alt);
        fs.writeFileSync(path.join(alt, 'dosya.txt'), 'satir bir\n' + metin + '\nson satir\n');
        const r = Yd.sirTara(alt);
        assert.ok(r.bulgu.some((b) => b.kural === kural && b.satir === 2), 'tarayıcı "' + kural + '" kalıbını yakalamadı (kör tarayıcı), örnek #' + i);
      });
    } finally { fs.rmSync(dizin, { recursive: true, force: true }); }
  });
  it('tarayıcı kendini sınar: noreply, yer tutucu ve sade metin yanlış alarm vermez; .git ve vendor atlanır', async () => {
    const Yd = await Y;
    const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'a8-'));
    try {
      fs.writeFileSync(path.join(dizin, 'temiz.txt'), IYI.join('\n') + '\n');
      const r = Yd.sirTara(dizin);
      assert.deepEqual(r.bulgu, [], 'yanlış alarm: ' + JSON.stringify(r.bulgu));
      ['.git', 'vendor'].forEach((d) => { fs.mkdirSync(path.join(dizin, d)); fs.writeFileSync(path.join(dizin, d, 'x.txt'), KOTU[4][1]); });
      assert.deepEqual(Yd.sirTara(dizin).bulgu, [], '.git ve vendor taranmamalı');
      assert.ok(Yd.sirTara(dizin).dosyaSayisi >= 1);
    } finally { fs.rmSync(dizin, { recursive: true, force: true }); }
  });
  it('repoda sır yok (.git ve vendor hariç); en az yüz dosya tarandı', async () => {
    const Yd = await Y;
    const r = Yd.sirTara(Yd.TEST_KOK);
    assert.ok(r.dosyaSayisi >= 100, 'tarama kapsamı beklenenden küçük: ' + r.dosyaSayisi + ' dosya (kök yanlış olabilir)');
    assert.deepEqual(r.bulgu.map((b) => b.dosya + ':' + b.satir + ' ' + b.kural), [], 'sır kalıbı bulundu (eşleşen metin bilerek yazılmaz)');
  });
});
