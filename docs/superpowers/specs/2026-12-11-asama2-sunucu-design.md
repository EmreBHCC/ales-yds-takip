# Aşama 2: kendi sunucu altyapısı (kimlik + eşitleme + paylaşım)

Tarih: 2026-12-11. Durum: Emre onaylı tasarım (üç bölüm, brainstorming). Kod yok.
Bağlam: `🏰 300-Projects/ales-yds-takip/Design.md` (vault) "Pomodoro + Hızlı okuma, yeni yayın yeri, altyapı" bölümü.
Gizlilik: bu repo public. Bu belgede ve repoda parola, anahtar, e-posta adresi yok.

## 1. Amaç ve karar özeti

Veri Firestore yerine kendi MariaDB'mizde durur. Kimlik Firebase Auth'tan (yalnız Google sağlayıcısı) gelir; sunucu belirteci kendisi doğrular. Firestore'a yazma bırakılır.

| Karar | Değer | Kaynak |
| --- | --- | --- |
| Soru bankası | Sunucuya **gitmez**, IndexedDB'de kalır | Emre 12-11 |
| Eşitleme verisi | Kullanıcı başına tek JSON belge, sürüm numaralı | Emre 12-11 (yaklaşım 1) |
| Erişim | Google hesabı olan herkes kendi verisini eşitler (B); paylaşılan listeyi yalnız `davetli` hesap alır | Emre 12-11 |
| Boyut sınırı | **3 MiB** kullanıcı başına, dakikada **30** yazma | Emre 12-11 |
| Kelime havuzu paylaşımı | **B1 kopya**: yayınla, davetli içe aktarır, ilerleme gitmez | Emre 12-11 |
| Soru paylaşımı | **C2 seçmeli paket**, sunucusuz, kişisel alan yok | Emre 12-11 |
| Geçiş | **A**: cihazdaki yerel veri sunucuya birleştirilerek yazılır | Emre 12-11 |
| Sunucu dili | **PHP 7.0** (gerçekte çalışan 7.0.33 LiteSpeed); sürüm değişmez | Emre 12-11 |

Sunucu olguları (12-11'de ölçüldü): `pdo_mysql`, `mysqli`, `openssl`, `curl`, `json`, `mbstring` yüklü; `allow_url_fopen=1`; veritabanı (MariaDB, `localhost`; ad ve parola yapılandırma dosyasında), boş; site kökü `httpdocs/ales-yds`; yayın Plesk Git `main`.

## 2. Mimari

Hepsi bu repoda, `api/` altında.

- `api/baglanti.php`: PDO bağlantısı. Veritabanı bilgisi **`httpdocs` dışındaki** bir yapılandırma dosyasından okunur (yol `ALES_CONFIG` ortam değişkeni ya da sabit göreli üst dizin); repoda yok. Yapılandırma eksikse `500` ve genel hata, ayrıntı sızdırılmaz.
- `api/dogrula.php`: `Authorization: Bearer <Firebase kimlik belirteci>`. RS256 JWT: başlık `kid`, imza `openssl_verify`, `iss` = `https://securetoken.google.com/<proje>`, `aud` = proje kimliği, `exp`/`iat` kontrolü (30 sn saat sapması payı), `sub` boş olamaz. Google açık anahtarları (`securetoken@system.gserviceaccount.com` x509 uç noktası) dosya önbelleğinde `Cache-Control max-age` kadar tutulur. Sonuç: `uid`, `eposta`.
- `api/durum.php`: `GET` kendi belgeni döner (`{surum, govde}`; yoksa `{surum:0, govde:null}`). `PUT {beklenen_surum, govde}`: sürüm uyuşursa yazar, `surum+1` döner; uyuşmazsa `409` ve güncel `{surum, govde}`.
- `api/liste.php`: paylaşılan kelime listeleri (bölüm 4). Yalnız `davetli=1`; yayınlama sahibe özel.
- `api/davet.php` yok; ilk sürümde `davetli` bayrağı phpMyAdmin'den açılır (YAGNI).

PHP 7.0 kısıtı: `??` serbest; `??=`, `?->`, `match`, `fn`, tipli özellik, `str_contains`, birleşik tür, adlandırılmış argüman, `?tip` ve `void` dönüş türü (7.1+), sınıf sabiti görünürlüğü (7.1) yok. `declare(strict_types=1)` ve skaler tip ipuçları serbest.

## 3. Veri modeli (MariaDB; testte SQLite aynı SQL alt kümesiyle)

- `kullanici(uid VARCHAR(128) PK, eposta VARCHAR(255), davetli TINYINT(1) DEFAULT 0, olusturuldu DATETIME)`
- `durum(uid PK/FK, govde MEDIUMTEXT, surum INT, guncellendi DATETIME)`; `govde` en çok 3 145 728 bayt.
- `liste(id INT PK AI, sahip_uid FK, ad VARCHAR(120), govde MEDIUMTEXT, yayinda TINYINT(1), olusturuldu DATETIME)`; `govde` en çok 1 MiB.
- `yazma_sayaci(uid, dakika INT, sayi INT, PK(uid, dakika))`; eski satırlar her yazmada temizlenir.

Şema dosyası `api/sema.sql` (repoda, parolasız). `ON DUPLICATE KEY` yok: ayrı güncelle/ekle (SQLite ile aynı davranış).

## 4. Paylaşım

**B1 kelime havuzu (kopya).** İstemci Kelime sekmesinde "Havuzu paylaş": seçilen havuz grupları (`{id,t,o}`) ve bir ad gider. **`kutu`, `sonraki`, `son` ve kart ilerlemesi hiç gönderilmez** (istemci süzer, sunucu da reddeder). Davetli "Paylaşılanlar" listesini görür (ad, sahip e-postası, kelime sayısı), "Havuzuma ekle" der; istemci mevcut `havuzBirlestir` ile kendi durumuna ekler. Sahibi listeyi kaldırırsa yeni kişiler göremez; alınmış kopyalar kalır.

**C2 seçmeli soru paketi (sunucusuz).** Soru bankam → "Paylaşım paketi" (Yedekle ve taşı'dan ayrı; yedek paketi değişmez). Seçim: sınav/yıl, konu, isteğe bağlı sayfa resimleri. **Her zaman dışarıda:** `denemeler`, `testler` (cevap ve süre içerir), kişisel not alanları, `taslak` durumlu sorular. Aynı paket biçimi (`tur`/`surum` değişmez); alan kişi bugünkü içe aktarma yolunu (`paketBirlestir`) kullanır. Ekranda telif notu: ÖSYM soruları, yalnız tanıdığın kişiyle paylaş.

## 5. İstemci

- `sync.js`: Firebase SDK yalnız giriş için yüklenir (app + auth), Firestore SDK'sı yüklenmez. Belirteç her istekte `getIdToken()` ile alınır. Akış: `GET` → `durumBirlestir(yerel, uzak)` → değişmişse `PUT beklenen_surum` → `409` ise yeniden çek-birleştir-yaz (en çok 3 deneme).
- Çevrimdışı/`5xx`: yerel çalışır, şeritte "Eşitleme beklemede", sonra yeniden dener.
- `401` "Yeniden giriş yap"; `403` "Bu özellik davetli hesaplar için"; `413` ve `429` nedeni şeritte söylenir, veri yerelde kalır.
- Uyarı eşiği `HAVUZ_SABIT.SENKRON_UST_BAYT` 1 MiB'tan 3 MiB'a.
- Hesap şeridi (`#hesap`) durumları aynı kalır; metinler yeni hatalarla genişler.
- Firestore'a yazma kalkar. Eski Firestore verisi **silinmez**.

## 6. Güvenlik

uid yalnız belirteçten gelir, istek gövdesinden asla; `davetli=0` hesap `liste` uç noktalarında `403`; gövde sınırı aşılırsa `413`; CORS yalnız `https://ales-yds.bbclub.space`; tüm sorgular hazırlanmış ifade; hata gövdesinde SQL/yol ayrıntısı yok; belirteç ve parola log'a yazılmaz.

## 7. Test ve kapılar

Yerelde PHP yok: taşınabilir PHP 7.0.x `Documents/Tools/php-7.0/` altına kurulur (ikili araç vault'a ve repoya girmez; vault'a yalnız Arsenal notu). Testlerde veritabanı SQLite (PDO), sahte RSA anahtar çiftiyle imzalanmış JWT'ler. Gerçek MariaDB ve gerçek Google anahtarı yalnız yayın sonrası duman testinde.

Kapılar (kodlar `hedef` goal'ünde; koşudan önce dondurulur):
1. Geçersiz/eksik/süresi dolmuş/yanlış `aud`/yanlış `iss`/bozuk imza belirteci `401`.
2. Başka uid'e okuma-yazma imkânsız.
3. 3 MiB üstü `413`; dakikada 31. yazma `429`; eski sürümle `PUT` `409`.
4. `davetli=0` `liste`'de `403`.
5. Yayınlanan listede `kutu/sonraki/son` yok.
6. Paylaşım paketinde `denemeler`, `testler` boş, `taslak` soru yok; geri içe aktarma hatasız.
7. `api/` içinde PHP 7.0 dışı söz dizimi yok (tarama kapısı) ve `php -l` hepsi temiz.
8. İstemci: `409` yeniden deneme, `401/403/413/429` metinleri, çevrimdışı kuyruk (sahte `fetch`).
9. Mevcut kapılar bozulmaz (H9 önceden kırmızı, bu işin dışında).
10. Repoda sır yok: parola/anahtar/e-posta taraması.

Kullanım kapısı (makineyle geçilmez): `U1` Emre yeni adreste Google ile girdi ve iki cihazda veri birleşti; `U2` bir davetli listeyi içe aktardı. Emre söyleyene kadar açık.

## 8. Geçiş ve yayın

1. Geçişten önce Firestore belgesinde olup cihazlarda olmayan veri var mı bir kez kontrol (Emre'nin hesabı).
2. İlk girişte sunucuda kayıt yoksa cihaz durumu `PUT` (`surum` 0); ikinci cihaz `GET` + birleştirir.
3. Yayın adımları geri alınamaz/dışarı dönük olduğu için Emre onayıyla: tabloları kurma (`sema.sql`), yapılandırma dosyasını `httpdocs` dışına koyma, `main`'e birleştirip push, Plesk "Şimdi çek", gerçek giriş duman testi.
4. Firebase Firestore birkaç hafta sonra Emre kararıyla kapatılır.

## 9. Uygulama sırası

1. Taşınabilir PHP 7.0 + kırmızı kapı iskeleti.
2. Sunucu: `baglanti`, `dogrula`, `durum`, `sema.sql`.
3. İstemci: `sync.js`, şerit metinleri, 3 MiB eşiği.
4. `liste` + Kelime "Havuzu paylaş / Paylaşılanlar".
5. C2 paylaşım paketi.
6. Yayın adımları (Emre onaylı) ve duman testi.

## 10. Kapsam dışı

Soru bankasının sunucuya taşınması; canlı ortak liste (B2); davet yönetimi paneli (ilk sürümde phpMyAdmin); Firestore'un kapatılması; PHP sürüm yükseltmesi.
