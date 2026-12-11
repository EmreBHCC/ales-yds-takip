<?php
/* PDO bağlantısı. Bilgiler yapılandırma dosyasından (httpdocs dışı) gelir; hata ayrıntısı dışarı verilmez. PHP 7.0. */

function bg_baglan($ayar)
{
    $kul = isset($ayar['db_kullanici']) ? $ayar['db_kullanici'] : '';
    $par = isset($ayar['db_parola']) ? $ayar['db_parola'] : '';
    try {
        $pdo = new PDO($ayar['db_dsn'], $kul, $par);
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $pdo->setAttribute(PDO::ATTR_EMULATE_PREPARES, false);
    } catch (PDOException $e) {
        error_log('ales-yds api: veritabani baglantisi kurulamadi');
        ac_yanit(500, array('hata' => 'sunucu'));
    }
    return $pdo;
}

/* İlk doğrulanmış istekte kullanıcı satırı açar; sonrakilerde e-postayı günceller. davetli bayrağını döndürür. */
function bg_kullanici($pdo, $kim)
{
    $s = $pdo->prepare('SELECT eposta, davetli FROM kullanici WHERE uid = ?');
    $s->execute(array($kim['uid']));
    $r = $s->fetch(PDO::FETCH_ASSOC);
    if (!$r) {
        try {
            $e = $pdo->prepare('INSERT INTO kullanici (uid, eposta, davetli, olusturuldu) VALUES (?, ?, 0, ?)');
            $e->execute(array($kim['uid'], $kim['eposta'], ac_tarih()));
        } catch (PDOException $x) {
            /* eşzamanlı ilk istek: satır başkası tarafından açıldı */
        }
        $s->execute(array($kim['uid']));
        $r = $s->fetch(PDO::FETCH_ASSOC);
        return $r ? (int)$r['davetli'] : 0;
    }
    if ($kim['eposta'] !== '' && $kim['eposta'] !== $r['eposta']) {
        $g = $pdo->prepare('UPDATE kullanici SET eposta = ? WHERE uid = ?');
        $g->execute(array($kim['eposta'], $kim['uid']));
    }
    return (int)$r['davetli'];
}
