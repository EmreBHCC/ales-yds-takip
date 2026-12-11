# Aşama 2 yayın adımları (Emre onaylı; HİÇBİRİ YAPILMADI)

Sebep: canlı veritabanı, canlı site ve dışarı giden push geri alınamaz/dış etkilidir. Sırayla:

1. **Tabloları kur:** `api/sema.sql`'i veritabanında çalıştır (phpMyAdmin → SQL). Dört tablo: `kullanici`, `durum`, `liste`, `yazma_sayaci`.
2. **Yapılandırma dosyasını `httpdocs` dışına koy:** yol `dirname(api, 3)/ales-yds-config.json` (alan adı klasörü, `httpdocs`'un yanı). Şablon (parolasız, değerleri sen doldur):
   `{ "db_dsn": "mysql:host=localhost;dbname=<ad>;charset=utf8mb4", "db_kullanici": "<kullanıcı>", "db_parola": "<parola>", "proje_kimligi": "ales-yds-takip", "izinli_origin": "https://ales-yds.bbclub.space" }`
   Test alanları (`anahtar_dosyasi`, `test_zaman`, `gunluk_dosyasi`) CANLIDA OLMAMALI.
3. **`asama2`'yi `main`'e birleştir ve push et.**
4. **Plesk "Şimdi çek".**
5. **Gerçek Google girişi duman testi:** yeni adreste giriş yap; `api/durum.php` canlıda belirteçle `200`, belirteçsiz `401`. Bakılacaklar: (a) `Authorization` başlığı LiteSpeed'de PHP'ye ulaşıyor mu (`api/.htaccess` bunun için eklendi; ulaşmazsa her istek 401 olur); (b) Google x509 anahtar çekimi + dosya önbelleği (testlerde yalnız sahte anahtar dosyası kullanıldı); (c) `GET durum` boş kullanıcıda `{"surum":0,"govde":null}`, ilk eşitleme sonrası ikinci cihazda veri görünür.
6. **`davetli` bayrağını phpMyAdmin'den aç:** `UPDATE kullanici SET davetli=1 WHERE eposta='<kişi>'` (kişi bir kez giriş yaptıktan sonra satırı oluşur).

Açık kullanım kapıları (makineyle geçilmez): **U1** Emre yeni adreste Google ile girdi, iki cihazda veri birleşti. **U2** bir davetli listeyi içe aktardı.
Geçiş notu: ilk girişte sunucuda kayıt yoksa cihaz durumu yazılır; Firestore'daki eski veri SİLİNMEZ (kapatma kararı birkaç hafta sonra Emre'nin).
