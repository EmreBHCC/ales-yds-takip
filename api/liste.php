<?php
/* Paylaşılan kelime listeleri (kopya paylaşımı). Yalnız davetli hesaplar; kişisel alan hiç saklanmaz. PHP 7.0. */
require __DIR__ . '/cekirdek.php';
require __DIR__ . '/baglanti.php';
require __DIR__ . '/dogrula.php';

$ayar = ac_baslat('liste');
$kim = dg_kimlik($ayar);
$pdo = bg_baglan($ayar);
$davetli = bg_kullanici($pdo, $kim);
if ($davetli !== 1) {
    ac_yanit(403, array('hata' => 'davetli_degil'));
}
$uid = $kim['uid'];
$yontem = ac_yontem();

/* gövdenin herhangi bir derinliğinde kişisel alan ANAHTARI var mı (değer değil) */
function ls_kisisel_var($x)
{
    if (is_object($x)) {
        foreach (get_object_vars($x) as $k => $v) {
            if ($k === 'kutu' || $k === 'sonraki' || $k === 'son' || ls_kisisel_var($v)) {
                return true;
            }
        }
    } elseif (is_array($x)) {
        foreach ($x as $v) {
            if (ls_kisisel_var($v)) {
                return true;
            }
        }
    }
    return false;
}

/* her öğe tam olarak id (metin), t (sayı), o (metin dizisi) */
function ls_sema_gecerli($govde)
{
    if (!is_array($govde)) {
        return false;
    }
    foreach ($govde as $oge) {
        if (!is_object($oge)) {
            return false;
        }
        $v = get_object_vars($oge);
        $anahtarlar = array_keys($v);
        sort($anahtarlar);
        if ($anahtarlar !== array('id', 'o', 't')) {
            return false;
        }
        if (!is_string($v['id']) || !(is_int($v['t']) || is_float($v['t'])) || !is_array($v['o'])) {
            return false;
        }
        foreach ($v['o'] as $s) {
            if (!is_string($s)) {
                return false;
            }
        }
    }
    return true;
}

function ls_kelime_sayisi($govdeMetni)
{
    $g = json_decode($govdeMetni);
    $n = 0;
    if (is_array($g)) {
        foreach ($g as $oge) {
            if (is_object($oge) && isset($oge->o) && is_array($oge->o)) {
                $n += count($oge->o);
            }
        }
    }
    return $n;
}

if ($yontem === 'GET') {
    if (isset($_GET['id'])) {
        if (!is_string($_GET['id']) || !ctype_digit($_GET['id'])) {
            ac_yanit(404, array('hata' => 'yok'));
        }
        $s = $pdo->prepare('SELECT id, ad, govde FROM liste WHERE id = ? AND yayinda = 1');
        $s->execute(array((int)$_GET['id']));
        $r = $s->fetch(PDO::FETCH_ASSOC);
        if (!$r) {
            ac_yanit(404, array('hata' => 'yok'));
        }
        $ham = '{"id":' . (int)$r['id'] . ',"ad":' . json_encode($r['ad'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . ',"govde":' . $r['govde'] . '}';
        ac_yanit(200, null, array(), $ham);
    }
    $s = $pdo->prepare('SELECT l.id, l.ad, l.govde, l.sahip_uid, k.eposta FROM liste l LEFT JOIN kullanici k ON k.uid = l.sahip_uid WHERE l.yayinda = 1 ORDER BY l.id DESC');
    $s->execute(array());
    $cikti = array();
    while ($r = $s->fetch(PDO::FETCH_ASSOC)) {
        $cikti[] = array(
            'id' => (int)$r['id'],
            'ad' => $r['ad'],
            'sahip_eposta' => (string)$r['eposta'],
            'kelime_sayisi' => ls_kelime_sayisi($r['govde']),
            'benim' => $r['sahip_uid'] === $uid
        );
    }
    ac_yanit(200, array('listeler' => $cikti));
}

if ($yontem !== 'POST' && $yontem !== 'DELETE') {
    ac_yanit(405, array('hata' => 'yontem'), array('Allow: GET, POST, DELETE, OPTIONS'));
}

ac_yazma_say($pdo, $uid);

if ($yontem === 'DELETE') {
    if (!isset($_GET['id']) || !is_string($_GET['id']) || !ctype_digit($_GET['id'])) {
        ac_yanit(404, array('hata' => 'yok'));
    }
    $g = $pdo->prepare('UPDATE liste SET yayinda = 0 WHERE id = ? AND sahip_uid = ? AND yayinda = 1');
    $g->execute(array((int)$_GET['id'], $uid));
    if ($g->rowCount() < 1) {
        ac_yanit(404, array('hata' => 'yok'));
    }
    ac_yanit(200, array('ok' => true));
}

/* POST */
$ham = ac_govde_oku(2 * AC_LISTE_UST + 8192);
$j = json_decode($ham);
if (!is_object($j) || !isset($j->govde) || !isset($j->ad)) {
    ac_yanit(422, array('hata' => 'govde'));
}
if (ls_kisisel_var($j->govde)) {
    ac_yanit(422, array('hata' => 'kisisel_alan'));
}
if (!is_string($j->ad) || mb_strlen($j->ad, 'UTF-8') < 1 || mb_strlen($j->ad, 'UTF-8') > 120 || !ls_sema_gecerli($j->govde)) {
    ac_yanit(422, array('hata' => 'govde'));
}
$saklanan = json_encode($j->govde, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
if ($saklanan === false) {
    ac_yanit(422, array('hata' => 'govde'));
}
if (strlen($saklanan) > AC_LISTE_UST) {
    ac_yanit(413, array('hata' => 'buyuk'));
}
$e = $pdo->prepare('INSERT INTO liste (sahip_uid, ad, govde, yayinda, olusturuldu) VALUES (?, ?, ?, 1, ?)');
$e->execute(array($uid, $j->ad, $saklanan, ac_tarih()));
ac_yanit(201, array('id' => (int)$pdo->lastInsertId()));
