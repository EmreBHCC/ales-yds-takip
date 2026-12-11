/* KAPI A7: api/ PHP 7.0 uyumu. Çalıştır: node --test test/as2/a7-php70.test.js
   Ölçülen: (1) tarayıcının kendini sınaması: yasaklı söz dizimi içeren geçici sahte dosyalarda her kural YAKALANIR, temiz dosyada (yorum, metin, ->match( gibi) YAKALANMAZ,
   php -l sahte sözdizimi hatasını yakalar. (2) api/ gerçekten var, sözleşmedeki dosyalar mevcut (taranacak dosya yok = FAIL), hiçbir dosyada yasaklı söz dizimi yok,
   her .php dosyası `php -l` temiz (gerçek PHP 7.0.33).
   NEDEN kendini sınama: boş ya da kör bir tarayıcı hep "temiz" der; yeşil ancak tarayıcı kötüyü gördüğünü kanıtlarsa anlamlı. */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Y = import('./yardimci.mjs');

const KOTU = {
  '??= (7.4)': '<?php $a ??= 1;',
  '?-> (8.0)': '<?php $a = $b?->c;',
  'match (8.0)': '<?php $a = match ($x) { 1 => 2 };',
  'fn( (7.4)': '<?php $f = fn($x) => $x;',
  'str_contains/starts_with/ends_with (8.0)': '<?php if (str_contains($a, "b")) {}',
  '?tip parametre (7.1)': '<?php function f(?int $x) {}',
  '?tip dönüş (7.1)': '<?php function f(): ?int { return 1; }',
  ': void (7.1)': '<?php function f(): void {}',
  'tipli sınıf özelliği (7.4)': '<?php class A { public int $x = 1; }',
  'iterable (7.1)': '<?php function f(iterable $x) {}',
  'sınıf sabiti görünürlüğü (7.1)': '<?php class A { private const X = 1; }',
  'list() içinde anahtar (7.1)': '<?php list("a" => $x) = $y;',
  'catch (A | B) (7.1)': '<?php try { } catch (A | B $e) { }'
};
const TEMIZ = [
  '<?php',
  '// str_contains(), fn( ve match( yorumda',
  '/* ??= ve ?-> bu yorumda */',
  '$a = "fn( match( str_contains( ??= ?->";',
  "$b = 'public int $x';",
  '$o->match($x); $o->fn(1); Foo::match(2);',
  'function matchu($x) { return $x ? 1 : 2; }',
  'class T { public $a; public static $b; private $c = 1; const K = 1; public static function f($x, $y = null) { return $x ?: ($y ?? 0); } }',
  '$r = isset($a) ? $a : (empty($b) ? 1 : 2);',
  '$s = <<<EOT',
  'fn( burada metin ??= bitti',
  'EOT;',
  '$ok = strpos($a, "x") !== false;'
].join('\n');

describe('A7 php70', () => {
  it('tarayıcı kendini sınar: her yasaklı söz dizimi yakalanır', async () => {
    const Yd = await Y;
    const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'a7-'));
    try {
      for (const [kural, kod] of Object.entries(KOTU)) {
        const d = path.join(dizin, 'kotu.php'); fs.writeFileSync(d, kod);
        const b = Yd.php70Tara(d);
        assert.ok(b.some((x) => x.kural === kural), 'tarayıcı "' + kural + '" kuralını yakalamadı (kör tarayıcı)');
      }
    } finally { fs.rmSync(dizin, { recursive: true, force: true }); }
  });
  it('tarayıcı kendini sınar: yorum/metin/yöntem adı yanlış alarm vermez', async () => {
    const Yd = await Y;
    const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'a7-'));
    try {
      const d = path.join(dizin, 'temiz.php'); fs.writeFileSync(d, TEMIZ);
      assert.deepEqual(Yd.php70Tara(d), [], 'temiz sahte dosyada yanlış alarm');
    } finally { fs.rmSync(dizin, { recursive: true, force: true }); }
  });
  it('php -l kendini sınar: sözdizimi hatası ve 7.0 dışı sözdizimi FAIL, temiz dosya OK', async () => {
    const Yd = await Y;
    assert.ok(Yd.phpVarMi(), 'PHP 7.0 bulunamadı: ' + Yd.PHP_EXE);
    const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'a7-'));
    try {
      const yaz = (ad, k) => { const d = path.join(dizin, ad); fs.writeFileSync(d, k); return d; };
      assert.equal(Yd.phpLint(yaz('ok.php', '<?php echo 1;')).ok, true, 'temiz dosya php -l geçmeli');
      assert.equal(Yd.phpLint(yaz('hata.php', '<?php echo (;')).ok, false, 'sözdizimi hatası yakalanmalı');
      assert.equal(Yd.phpLint(yaz('fn.php', '<?php $f = fn($x) => $x;')).ok, false, 'fn() PHP 7.0 -l tarafından reddedilmeli');
      assert.equal(Yd.phpLint(yaz('tip.php', '<?php function f(?int $x) {}')).ok, false, '?int PHP 7.0 -l tarafından reddedilmeli');
    } finally { fs.rmSync(dizin, { recursive: true, force: true }); }
  });
  const GEREKLI = ['cekirdek.php', 'baglanti.php', 'dogrula.php', 'durum.php', 'liste.php', 'sema.sql'];
  it('api/ var ve sözleşmedeki dosyalar mevcut (taranacak dosya yok = FAIL)', async () => {
    const Yd = await Y;
    assert.ok(fs.existsSync(Yd.API_DIZIN), 'api/ dizini yok: sunucu kodu henüz yazılmadı');
    const eksik = GEREKLI.filter((f) => !fs.existsSync(path.join(Yd.API_DIZIN, f)));
    assert.deepEqual(eksik, [], 'api/ içinde eksik dosya: ' + eksik.join(', '));
    assert.ok(Yd.phpDosyalari(Yd.API_DIZIN).length >= 5, 'taranacak .php dosyası yok ya da çok az');
  });
  it('api/ içinde PHP 7.0 dışı söz dizimi yok', async () => {
    const Yd = await Y;
    const dosyalar = Yd.phpDosyalari(Yd.API_DIZIN);
    assert.ok(dosyalar.length > 0, 'taranacak dosya yok (api/ yok ya da boş)');
    const bulgu = dosyalar.flatMap((d) => Yd.php70Tara(d));
    assert.deepEqual(bulgu.map((b) => path.relative(Yd.API_DIZIN, b.dosya) + ':' + b.satir + ' ' + b.kural), [], 'PHP 7.0 dışı söz dizimi');
  });
  it('api/ içindeki her .php dosyası php -l temiz', async () => {
    const Yd = await Y;
    const dosyalar = Yd.phpDosyalari(Yd.API_DIZIN);
    assert.ok(dosyalar.length > 0, 'taranacak dosya yok (api/ yok ya da boş)');
    const kotu = dosyalar.map((d) => ({ d, r: Yd.phpLint(d) })).filter((x) => !x.r.ok).map((x) => path.relative(Yd.API_DIZIN, x.d) + ': ' + x.r.cikti.split('\n')[0]);
    assert.deepEqual(kotu, [], 'php -l hatası');
  });
});
