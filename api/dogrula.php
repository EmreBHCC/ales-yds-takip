<?php
/* Firebase kimlik belirteci (RS256 JWT) doğrulama. uid yalnız belirteçten gelir. PHP 7.0. */

define('DG_GOOGLE_ANAHTARLAR', 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com');

function dg_kimlik_red()
{
    ac_yanit(401, array('hata' => 'kimlik'), array('WWW-Authenticate: Bearer'));
}

function dg_baslik_degeri()
{
    if (!empty($_SERVER['HTTP_AUTHORIZATION'])) {
        return $_SERVER['HTTP_AUTHORIZATION'];
    }
    if (!empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
        return $_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
    }
    if (function_exists('apache_request_headers')) {
        $h = apache_request_headers();
        if (is_array($h)) {
            foreach ($h as $ad => $deger) {
                if (strtolower($ad) === 'authorization') {
                    return $deger;
                }
            }
        }
    }
    return '';
}

function dg_b64u($s)
{
    if (!is_string($s) || $s === '' || !preg_match('/^[A-Za-z0-9_-]+$/', $s)) {
        return false;
    }
    $s = strtr($s, '-_', '+/');
    $kalan = strlen($s) % 4;
    if ($kalan === 1) {
        return false;
    }
    if ($kalan > 0) {
        $s .= str_repeat('=', 4 - $kalan);
    }
    return base64_decode($s, true);
}

function dg_uzaktan_cek()
{
    $bas = array();
    $govde = false;
    if (ini_get('allow_url_fopen')) {
        $baglam = stream_context_create(array('http' => array('timeout' => 5, 'ignore_errors' => false)));
        $govde = @file_get_contents(DG_GOOGLE_ANAHTARLAR, false, $baglam);
        if (isset($http_response_header) && is_array($http_response_header)) {
            $bas = $http_response_header;
        }
    }
    if ($govde === false && function_exists('curl_init')) {
        $c = curl_init(DG_GOOGLE_ANAHTARLAR);
        curl_setopt($c, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($c, CURLOPT_HEADER, true);
        curl_setopt($c, CURLOPT_TIMEOUT, 5);
        $tam = curl_exec($c);
        if (is_string($tam)) {
            $uz = curl_getinfo($c, CURLINFO_HEADER_SIZE);
            $bas = explode("\n", substr($tam, 0, $uz));
            $govde = substr($tam, $uz);
        }
        curl_close($c);
    }
    if (!is_string($govde)) {
        return null;
    }
    $anahtarlar = json_decode($govde, true);
    if (!is_array($anahtarlar)) {
        return null;
    }
    $omur = 3600;
    foreach ($bas as $satir) {
        if (stripos($satir, 'cache-control:') === 0 && preg_match('/max-age=(\d+)/i', $satir, $m)) {
            $omur = (int)$m[1];
        }
    }
    return array('alindi' => time(), 'bitis' => time() + $omur, 'anahtarlar' => $anahtarlar);
}

/* kid için PEM açık anahtar ya da sertifika; yoksa null. */
function dg_anahtar($ayar, $kid)
{
    if (!empty($ayar['anahtar_dosyasi'])) {
        $ham = @file_get_contents($ayar['anahtar_dosyasi']);
        $k = is_string($ham) ? json_decode($ham, true) : null;
        return (is_array($k) && isset($k[$kid]) && is_string($k[$kid])) ? $k[$kid] : null;
    }
    $dizin = !empty($ayar['anahtar_onbellek_dizini']) ? $ayar['anahtar_onbellek_dizini'] : sys_get_temp_dir();
    $dosya = rtrim($dizin, '/\\') . '/ales-yds-google-anahtarlar.json';
    $onbellek = null;
    $ham = @file_get_contents($dosya);
    if (is_string($ham)) {
        $onbellek = json_decode($ham, true);
        if (!is_array($onbellek) || !isset($onbellek['anahtarlar'], $onbellek['bitis'], $onbellek['alindi'])) {
            $onbellek = null;
        }
    }
    $simdi = time();
    $taze = $onbellek !== null && $onbellek['bitis'] > $simdi;
    $kidVar = $onbellek !== null && isset($onbellek['anahtarlar'][$kid]);
    $yenile = !$taze || (!$kidVar && $simdi - $onbellek['alindi'] > 60);
    if ($yenile) {
        $yeni = dg_uzaktan_cek();
        if ($yeni !== null) {
            @file_put_contents($dosya, json_encode($yeni), LOCK_EX);
            $onbellek = $yeni;
        }
    }
    if ($onbellek !== null && isset($onbellek['anahtarlar'][$kid]) && is_string($onbellek['anahtarlar'][$kid])) {
        return $onbellek['anahtarlar'][$kid];
    }
    return null;
}

/* Başarıda array('uid' =>, 'eposta' =>); aksi halde 401 ile çıkar. */
function dg_kimlik($ayar)
{
    if (!preg_match('/^Bearer[ \t]+([^\s]+)$/i', trim(dg_baslik_degeri()), $m)) {
        dg_kimlik_red();
    }
    $parcalar = explode('.', $m[1]);
    if (count($parcalar) !== 3) {
        dg_kimlik_red();
    }
    $baslikHam = dg_b64u($parcalar[0]);
    $yukHam = dg_b64u($parcalar[1]);
    $imza = dg_b64u($parcalar[2]);
    if ($baslikHam === false || $yukHam === false || $imza === false) {
        dg_kimlik_red();
    }
    $baslik = json_decode($baslikHam, true);
    $yuk = json_decode($yukHam, true);
    if (!is_array($baslik) || !is_array($yuk)) {
        dg_kimlik_red();
    }
    if (!isset($baslik['alg']) || $baslik['alg'] !== 'RS256' || !isset($baslik['kid']) || !is_string($baslik['kid']) || $baslik['kid'] === '') {
        dg_kimlik_red();
    }
    $pem = dg_anahtar($ayar, $baslik['kid']);
    if ($pem === null) {
        dg_kimlik_red();
    }
    $anahtar = @openssl_pkey_get_public($pem);
    if ($anahtar === false) {
        dg_kimlik_red();
    }
    if (openssl_verify($parcalar[0] . '.' . $parcalar[1], $imza, $anahtar, OPENSSL_ALGO_SHA256) !== 1) {
        dg_kimlik_red();
    }
    $proje = (string)$ayar['proje_kimligi'];
    $simdi = ac_simdi();
    if (!isset($yuk['iss']) || $yuk['iss'] !== 'https://securetoken.google.com/' . $proje) {
        dg_kimlik_red();
    }
    if (!isset($yuk['aud']) || $yuk['aud'] !== $proje) {
        dg_kimlik_red();
    }
    if (!isset($yuk['exp']) || !is_numeric($yuk['exp']) || !($yuk['exp'] > $simdi - 30)) {
        dg_kimlik_red();
    }
    if (!isset($yuk['iat']) || !is_numeric($yuk['iat']) || !($yuk['iat'] <= $simdi + 30)) {
        dg_kimlik_red();
    }
    if (!isset($yuk['sub']) || !is_string($yuk['sub']) || $yuk['sub'] === '' || $yuk['sub'] !== trim($yuk['sub']) || strlen($yuk['sub']) > 128) {
        dg_kimlik_red();
    }
    $eposta = (isset($yuk['email']) && is_string($yuk['email'])) ? substr($yuk['email'], 0, 255) : '';
    $GLOBALS['ac']['uid'] = $yuk['sub'];
    return array('uid' => $yuk['sub'], 'eposta' => $eposta);
}
