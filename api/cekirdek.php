<?php
/* Ortak çekirdek: yapılandırma, JSON yanıt, CORS, istek günlüğü, hız sınırı. PHP 7.0. */

define('AC_DURUM_UST', 3145728);
define('AC_LISTE_UST', 1048576);
define('AC_YAZMA_UST', 30);

ini_set('display_errors', '0');
error_reporting(E_ALL);

$GLOBALS['ac'] = array('ayar' => null, 'uc' => '', 'uid' => null, 'simdi' => null);

function ac_ayar_yolu()
{
    $y = getenv('ALES_CONFIG');
    if (is_string($y) && $y !== '') {
        return $y;
    }
    return dirname(__DIR__, 3) . '/ales-yds-config.json';
}

function ac_simdi()
{
    $a = $GLOBALS['ac']['ayar'];
    if (is_array($a) && isset($a['test_zaman']) && is_numeric($a['test_zaman'])) {
        return (int)$a['test_zaman'];
    }
    return time();
}

function ac_izinli_origin()
{
    $a = $GLOBALS['ac']['ayar'];
    if (is_array($a) && isset($a['izinli_origin']) && is_string($a['izinli_origin']) && $a['izinli_origin'] !== '') {
        return $a['izinli_origin'];
    }
    return 'https://ales-yds.bbclub.space';
}

function ac_istisna($e)
{
    error_log('ales-yds api: ' . get_class($e));
    if (!headers_sent()) {
        ac_yanit(500, array('hata' => 'sunucu'));
    }
}

/* Her uç nokta ilk iş bunu çağırır. OPTIONS burada biter. */
function ac_baslat($uc)
{
    set_exception_handler('ac_istisna');
    $GLOBALS['ac']['uc'] = $uc;
    $yol = ac_ayar_yolu();
    $ham = @file_get_contents($yol);
    $ayar = is_string($ham) ? json_decode($ham, true) : null;
    if (!is_array($ayar) || !isset($ayar['db_dsn']) || !isset($ayar['proje_kimligi'])) {
        ac_yanit(500, array('hata' => 'yapilandirma'));
    }
    $GLOBALS['ac']['ayar'] = $ayar;
    $GLOBALS['ac']['simdi'] = ac_simdi();
    if (isset($_SERVER['REQUEST_METHOD']) && $_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
        ac_yanit(204, null);
    }
    return $ayar;
}

function ac_yontem()
{
    return isset($_SERVER['REQUEST_METHOD']) ? strtoupper($_SERVER['REQUEST_METHOD']) : 'GET';
}

function ac_cors()
{
    header('Vary: Origin');
    $izin = ac_izinli_origin();
    if (isset($_SERVER['HTTP_ORIGIN']) && $_SERVER['HTTP_ORIGIN'] === $izin) {
        header('Access-Control-Allow-Origin: ' . $izin);
        header('Access-Control-Allow-Methods: GET, PUT, POST, DELETE, OPTIONS');
        header('Access-Control-Allow-Headers: Authorization, Content-Type');
        header('Access-Control-Expose-Headers: Retry-After');
        header('Access-Control-Max-Age: 600');
    }
}

function ac_gunluk($kod)
{
    $a = $GLOBALS['ac']['ayar'];
    if (!is_array($a) || empty($a['gunluk_dosyasi']) || !is_string($a['gunluk_dosyasi'])) {
        return;
    }
    $uid = $GLOBALS['ac']['uid'];
    $satir = json_encode(array(
        't' => ac_simdi(),
        'yontem' => ac_yontem(),
        'uc' => $GLOBALS['ac']['uc'],
        'durum' => $kod,
        'uid' => $uid === null ? null : substr(hash('sha256', $uid), 0, 12)
    ));
    @file_put_contents($a['gunluk_dosyasi'], $satir . "\n", FILE_APPEND | LOCK_EX);
}

/* $veri dizi ya da null; $hamJson verilirse gövde olarak aynen yazılır. */
function ac_yanit($kod, $veri, $basliklar = array(), $hamJson = null)
{
    http_response_code($kod);
    ac_cors();
    header('Cache-Control: no-store');
    foreach ($basliklar as $b) {
        header($b);
    }
    $govde = '';
    if ($kod !== 204) {
        header('Content-Type: application/json; charset=utf-8');
        if ($hamJson !== null) {
            $govde = $hamJson;
        } else {
            $govde = json_encode($veri, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            if ($govde === false) {
                http_response_code(500);
                $kod = 500;
                $govde = '{"hata":"sunucu"}';
            }
        }
    }
    ac_gunluk($kod);
    echo $govde;
    exit;
}

function ac_govde_oku($ust)
{
    $ham = file_get_contents('php://input');
    if (!is_string($ham)) {
        $ham = '';
    }
    if (strlen($ham) > $ust) {
        ac_yanit(413, array('hata' => 'buyuk'));
    }
    return $ham;
}

function ac_tarih()
{
    return gmdate('Y-m-d H:i:s', ac_simdi());
}

/* Kimliği doğrulanmış yazma isteğini kullanıcı başına dakika penceresinde sayar; 31. ve sonrası 429. */
function ac_yazma_say($pdo, $uid)
{
    $simdi = ac_simdi();
    $dk = intdiv($simdi, 60);
    $s = $pdo->prepare('DELETE FROM yazma_sayaci WHERE uid = ? AND dakika < ?');
    $s->execute(array($uid, $dk));
    $g = $pdo->prepare('UPDATE yazma_sayaci SET sayi = sayi + 1 WHERE uid = ? AND dakika = ?');
    $g->execute(array($uid, $dk));
    if ($g->rowCount() < 1) {
        try {
            $e = $pdo->prepare('INSERT INTO yazma_sayaci (uid, dakika, sayi) VALUES (?, ?, 1)');
            $e->execute(array($uid, $dk));
        } catch (PDOException $x) {
            $g->execute(array($uid, $dk));
        }
    }
    $o = $pdo->prepare('SELECT sayi FROM yazma_sayaci WHERE uid = ? AND dakika = ?');
    $o->execute(array($uid, $dk));
    $r = $o->fetch(PDO::FETCH_ASSOC);
    $sayi = $r ? (int)$r['sayi'] : 1;
    if ($sayi > AC_YAZMA_UST) {
        $bekle = 60 - ($simdi % 60);
        ac_yanit(429, array('hata' => 'hiz'), array('Retry-After: ' . $bekle));
    }
}
