<?php
/* Kullanıcı başına tek JSON belge, sürüm numaralı. GET okur, PUT yazar (iyimser kilit). PHP 7.0. */
require __DIR__ . '/cekirdek.php';
require __DIR__ . '/baglanti.php';
require __DIR__ . '/dogrula.php';

$ayar = ac_baslat('durum');
$kim = dg_kimlik($ayar);
$pdo = bg_baglan($ayar);
bg_kullanici($pdo, $kim);
$uid = $kim['uid'];
$yontem = ac_yontem();

function dr_oku($pdo, $uid)
{
    $s = $pdo->prepare('SELECT surum, govde FROM durum WHERE uid = ?');
    $s->execute(array($uid));
    $r = $s->fetch(PDO::FETCH_ASSOC);
    return $r ? array('surum' => (int)$r['surum'], 'govde' => (string)$r['govde']) : array('surum' => 0, 'govde' => null);
}

function dr_cakisma($pdo, $uid)
{
    $g = dr_oku($pdo, $uid);
    ac_yanit(409, array('hata' => 'surum', 'surum' => $g['surum'], 'govde' => $g['govde']));
}

if ($yontem === 'GET') {
    ac_yanit(200, dr_oku($pdo, $uid));
}
if ($yontem !== 'PUT') {
    ac_yanit(405, array('hata' => 'yontem'), array('Allow: GET, PUT, OPTIONS'));
}

/* PUT: sıra kimlik, hız sınırı, gövde geçerliliği, boyut, sürüm */
ac_yazma_say($pdo, $uid);
/* Ham istek gövdesi için güvenlik tavanı: govde metni kaçışlarla (\") şişer, asıl sınır govde'nin kendi bayt uzunluğudur. */
$ham = ac_govde_oku(2 * AC_DURUM_UST + 8192);
$j = json_decode($ham, true);
if (!is_array($j) || !isset($j['govde']) || !is_string($j['govde']) || !isset($j['beklenen_surum']) || !is_int($j['beklenen_surum'])) {
    ac_yanit(400, array('hata' => 'govde'));
}
$govde = $j['govde'];
json_decode($govde);
if (json_last_error() !== JSON_ERROR_NONE) {
    ac_yanit(400, array('hata' => 'govde'));
}
if (strlen($govde) > AC_DURUM_UST) {
    ac_yanit(413, array('hata' => 'buyuk'));
}
$simdiki = dr_oku($pdo, $uid);
if ($j['beklenen_surum'] !== $simdiki['surum']) {
    ac_yanit(409, array('hata' => 'surum', 'surum' => $simdiki['surum'], 'govde' => $simdiki['govde']));
}
$yeni = $simdiki['surum'] + 1;
try {
    if ($simdiki['surum'] === 0) {
        $e = $pdo->prepare('INSERT INTO durum (uid, govde, surum, guncellendi) VALUES (?, ?, ?, ?)');
        $e->execute(array($uid, $govde, $yeni, ac_tarih()));
    } else {
        $g = $pdo->prepare('UPDATE durum SET govde = ?, surum = ?, guncellendi = ? WHERE uid = ? AND surum = ?');
        $g->execute(array($govde, $yeni, ac_tarih(), $uid, $simdiki['surum']));
        if ($g->rowCount() < 1) {
            dr_cakisma($pdo, $uid);
        }
    }
} catch (PDOException $x) {
    /* eşzamanlı ilk yazma: satır başkası tarafından açıldı */
    dr_cakisma($pdo, $uid);
}
ac_yanit(200, array('surum' => $yeni));
