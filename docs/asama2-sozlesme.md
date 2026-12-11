# Aşama 2: bağlayıcı arayüz sözleşmesi

Spec: `docs/superpowers/specs/2026-12-11-asama2-sunucu-design.md`. Bu belge spec'in **test edilebilir** ayrıntısıdır. Testi yazan ajan ve kodu yazan ajan yalnız buna ve spec'e dayanır. Çelişki: şef (ana oturum) karar verir, buraya yazılır.

## 1. Sunucu (`api/`, PHP 7.0, çerçeve yok)

Dosyalar: `cekirdek.php` (ortak: yapılandırma, JSON yanıt, CORS, günlük, hız sınırı), `baglanti.php` (PDO), `dogrula.php` (JWT), `durum.php`, `liste.php`, `sema.sql`. Uç noktalar kendi dosyasından doğrudan çağrılır (`api/durum.php`).

### 1.1 Yapılandırma
JSON dosyası. Yol: ortam değişkeni `ALES_CONFIG`, yoksa `dirname(__DIR__, 3) . '/ales-yds-config.json'` (httpdocs dışı). **Her istekte yeniden okunur.** Eksik/okunamazsa `500 {"hata":"yapilandirma"}`, ayrıntı yok.
Anahtarlar: `db_dsn`, `db_kullanici`, `db_parola`, `proje_kimligi` (Firebase proje kimliği: `iss`=`https://securetoken.google.com/<proje>`, `aud`=`<proje>`), `izinli_origin` (CORS, varsayılan `https://ales-yds.bbclub.space`), `anahtar_dosyasi` (yalnız test: `{ "<kid>": "<PEM açık anahtar ya da sertifika>" }`; yoksa Google x509 uç noktasından çekilir ve `Cache-Control max-age` kadar dosya önbelleğinde tutulur), `anahtar_onbellek_dizini` (varsayılan `sys_get_temp_dir()`), `gunluk_dosyasi` (varsa istek günlüğü yazılır), `test_zaman` (varsa "şimdi" bu unix saniyesidir; hız sınırı, `exp`/`iat` kontrolü ve günlük bunu kullanır; üretim yapılandırmasında yoktur).

### 1.2 Kimlik (`dogrula.php`)
`Authorization: Bearer <JWT>`. RS256. Sırayla: üç parça; başlık `alg=RS256` ve `kid` var ve anahtar kümesinde; `openssl_verify` imza; `iss`, `aud` tam eşit; `exp > şimdi-30`; `iat <= şimdi+30`; `sub` boş değil. Herhangi biri başarısız ya da başlık yok → **`401 {"hata":"kimlik"}`** + `WWW-Authenticate: Bearer`. Asla anonim kabul yok. uid = `sub`, eposta = `email` talebi (yoksa boş). **uid yalnız belirteçten**; gövde/sorgu/başlıktaki her `uid` yok sayılır. İlk doğrulanmış istekte `kullanici` satırı oluşur (`davetli=0`); sonraki isteklerde e-posta güncellenir.

### 1.3 `durum.php`
- `GET` → `200 {"surum":N,"govde":"<metin>"}`; kayıt yoksa `{"surum":0,"govde":null}`. `govde` sunucuya **opak bir metindir** (istemcinin durum JSON'u).
- `PUT` gövde `{"beklenen_surum":N,"govde":"<metin>"}`:
  1. (kimlik) 2. **hız sınırı** (aşağıda) 3. `govde` metin değilse ya da geçerli JSON değilse `400 {"hata":"govde"}` 4. `strlen(govde) > 3145728` ya da istek gövdesi 3145728+8192 üstü → `413 {"hata":"buyuk"}` 5. `beklenen_surum` ≠ kayıtlı sürüm (kayıt yoksa 0) → `409 {"hata":"surum","surum":N,"govde":...}` (güncel belge) 6. yaz, `200 {"surum":N+1}`.
- Başka yöntem `405`. `OPTIONS` `204` + CORS.
- **Hız sınırı:** her kimliği doğrulanmış **yazma isteği** (`durum` PUT, `liste` POST/DELETE) kullanıcı başına dakika penceresinde (`floor(şimdi/60)`) sayılır; 31. ve sonrası `429 {"hata":"hiz"}` + `Retry-After`. Sayım, diğer kontrollerden (boyut, sürüm) ÖNCE yapılır, reddedilen yazma da sayılır. Tablo `yazma_sayaci`; eski dakikalar her yazmada silinir.

### 1.4 `liste.php` (yalnız `davetli=1`; değilse her yöntemde `403 {"hata":"davetli_degil"}`, kimlikten sonra)
- `GET` → `200 {"listeler":[{"id":N,"ad":"..","sahip_eposta":"..","kelime_sayisi":N,"benim":true|false}]}` (yalnız `yayinda=1`).
- `GET ?id=N` → `200 {"id","ad","govde":[{"id","t","o":["..",".."]}]}`; yayında değilse/yoksa `404`.
- `POST {"ad":"..","govde":[{id,t,o}...]}` → `201 {"id":N}`. Doğrulama: `ad` 1-120 karakter; `govde` bir dizi; her öğe **tam olarak** `id` (metin), `t` (sayı), `o` (metin dizisi) anahtarlarını taşır, başka anahtar yok; **gövdenin herhangi bir yerinde** `kutu`, `sonraki`, `son` anahtarı varsa **`422 {"hata":"kisisel_alan"}`**; başka şema ihlali `422 {"hata":"govde"}`; serileşmiş `govde` > 1048576 bayt `413`.
- `DELETE ?id=N` → yalnız sahibi: `yayinda=0`, `200 {"ok":true}`; başkasının ya da olmayan `404`.

### 1.5 Genel
Tüm yanıtlar `Content-Type: application/json; charset=utf-8`. Hata gövdesinde SQL/yol/yığın izi yok. CORS: `Access-Control-Allow-Origin` yalnız `izinli_origin` (`*` asla), `Vary: Origin`, izinli başlıklar `Authorization, Content-Type`. Tüm sorgular hazırlanmış ifade. Belirteç/parola günlüğe yazılmaz.
**İstek günlüğü** (`gunluk_dosyasi` varsa): her yanıtta bir JSON satırı `{"t":<şimdi>,"yontem":"PUT","uc":"durum","durum":401,"uid":"<sha256(uid) ilk 12 hane ya da null>"}` (dosyaya ekle, `LOCK_EX`).

### 1.6 `sema.sql` alt kümesi (hem MariaDB hem SQLite çevirisi için)
Tablolar spec bölüm 3. Yalnız `CREATE TABLE IF NOT EXISTS ... ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`. Otomatik artan tek biçim: `id INT NOT NULL AUTO_INCREMENT,` + `PRIMARY KEY (id)`. Türler: `VARCHAR(n)`, `INT`, `TINYINT(1)`, `MEDIUMTEXT`, `DATETIME`. `ON DUPLICATE KEY`, `NOW()` yok (PHP'den değer ver). Test yardımcısı bu alt kümeyi SQLite'a çevirir (`AUTO_INCREMENT`→`INTEGER PRIMARY KEY AUTOINCREMENT`, `MEDIUMTEXT/VARCHAR/DATETIME`→`TEXT`, `TINYINT(1)/INT`→`INTEGER`, `ENGINE...` kuyruğu atılır).

### 1.7 PHP 7.0 yasakları (A7 tarar)
`??=`, `?->`, `match`, `fn(`, `str_contains`/`str_starts_with`/`str_ends_with`, `?tip` (nullable tür), `: void`, tipli sınıf özelliği, `iterable`, sınıf sabiti görünürlüğü, `list()` içinde anahtar, `catch (A | B`. Her dosya `php -l` temiz.

## 2. İstemci

### 2.1 `sync.js` (yeniden yazılır; Firestore yok)
- Giriş için yalnız Firebase app+auth compat SDK'sı yüklenir (`window.firebase` zaten varsa betik yüklenmez; test bunu kullanır). Firestore SDK'sı yüklenmez.
- API tabanı: `window.ALES_API_TABAN` (yoksa `'api/'`); uç noktalar `<taban>durum.php`, `<taban>liste.php`. `fetch` `window.fetch`'ten.
- Her istekte `Authorization: Bearer ` + `await auth.currentUser.getIdToken()`.
- `Sync.simdi()` **Promise** döner (bir eşitleme turu bitince çözülür, asla reddetmez). `Sync.degisti()` 1500 ms gecikmeyle `simdi`yi çağırır (değişmedi). `Sync.durum()` `{kod, ileti, zaman, eposta}`.
- Tur: `GET durum` → `uzak = L.durumDogrula(JSON.parse(govde))` (govde null ise uzak yok) → `birlesik = durumBirlestir(yerel, uzak)`; yerel değiştiyse `api.ata(birlesik)`; uzak değiştiyse (ya da uzak yoksa) `PUT {beklenen_surum: GET'teki sürüm, govde: JSON.stringify(birlesik)}`; `409` → yanıttaki güncel belgeyle yeniden birleştir-yaz, **en çok 3 deneme**; aşılırsa kod `hata`. Başarı: `kod='tamam'`, `zaman`.
- `L.durumBoyutu(birlesik) > 3145728` ise PUT **atılmaz**, kod `hata`, ileti `413` metni. Eşik `HAVUZ_SABIT.SENKRON_UST_BAYT = 3145728` (app.js uyarı metni "3 MiB").
- Durum kodları ve metinleri (**tam eşit**, testler bunlara bakar):
  | Koşul | `kod` | `ileti` |
  | --- | --- | --- |
  | 401 | `hata` | `Yeniden giriş yap` |
  | 403 | `hata` | `Bu özellik davetli hesaplar için` |
  | 413 (sunucu ya da yerel boyut) | `hata` | `Veri 3 MiB sınırını aştı: eşitleme durdu, veri bu cihazda duruyor` |
  | 429 | `hata` | `Çok sık eşitleme: biraz sonra yeniden denenecek` |
  | 5xx ya da `fetch` reddi (çevrimdışı) | `beklemede` | `Eşitleme beklemede` |
  Hiçbir hata durumunda yerel veri silinmez/değiştirilmez (`api.ata` çağrılmaz). `beklemede` ve 429'da `window.setTimeout` ile yeniden deneme planlanır (ilki 30 000 ms, 429'da `Retry-After` varsa o). Başarıda `kod='tamam'`.
- `Sync.liste = { listele(), al(id), yayinla(ad, govde), kaldir(id) }`: her biri `Promise<{ok, durum, veri}>` (`durum` HTTP kodu; hata durumunda `ok=false`, şerit kodunu değiştirmez).
- `api` arabirimi (`Sync.baslat(api)`): `al()`, `ata(durum)`, `tamamla(durum)`, `durumDegisti()` (mevcut). Oturum açıksa `ales-yds-takip:sync==='1'` (localStorage) ile otomatik başlar.
- `app.js` şeridi `beklemede` kodunu da gösterir (metin: ileti). Firestore'a yazma kalkar; eski veri silinmez.

### 2.2 `logic.js` eklemeleri
- `Logic.listeGovdesi(durum, grupIdleri?)` → `[{id,t,o}]`: `durum.havuz` içinden `iptal` olmayan gruplar (`grupIdleri` verilirse yalnız onlar); her grup **yalnız** `{id,t,o}` anahtarlarıyla (başka her anahtar, `kutu`/`sonraki`/`son` dahil, atılır); `o` yalnız geçerli havuz öğeleri.
- `Logic.listeyiHavuzaEkle(durum, govde, simdi)` → `{durum, eklenen, atlanan}`: `govde` gruplarındaki öğelerden kartta/havuzda zaten olanlar (havuzAnahtar) **atlanır**, kalanlar tek yeni grup olarak havuza eklenir (`havuzYukle`ile aynı grup kimliği/zaman kuralı), `guncel` yükselir. Girdi değişmez. Aynı liste ikinci kez eklenirse `eklenen=0`.
- `HAVUZ_SABIT.SENKRON_UST_BAYT` = 3145728.

### 2.3 `soru.js` eklemesi
`Soru.paylasimPaketiUret(veri, secim)`: `secim = {sinavlar:[sinavId..]|undefined, konular:[ad..]|undefined, resim:bool}` → `paketUret` biçiminde paket (`tur`, `surum` aynı; `paketDogrula` geçer). Kurallar: `denemeler=[]`, `testler=[]` her zaman; `durum==='taslak'` sorular dışarıda (ve onlara bağlı yalnız-taslak paragraf/sayfa gerekmez); seçilmeyen sınav/konu dışarıda; `sayfalar` yalnız `resim=true` ise ve yalnız seçilen sınavların sayfaları; her soru **izin listesiyle** kopyalanır: `id,sinav,no,metin,sik,sikSayisi,paragraf,sayfa,guven,uyarilar,durum,cevap,konu,guncel` (bunun dışındaki her alan, ör. kişisel not, atılır); sınav kaydı izin listesi: `id,ad,tur,beklenen,dil,guncel` ve kaynak kayıttaki diğer alanlar atılır. Girdi değişmez. Geri içe aktarma: `paketDogrula` ok, `paketBirlestir(boşBanka, paket)` hatasız.

## 3. Kapılar (hepsi `node test/gates-as2.mjs` ile; kodlar spec/goal bölüm 9)
Test dosyaları `test/as2/<kod-küçük>-<ad>.test.js`. Ortak yardımcı `test/as2/yardimci.mjs` (PHP bulma: `ALES_PHP` ya da `C:/Users/emre_/Documents/Tools/php-7.0/php.exe`, `-c` ile ini; `php -S 127.0.0.1:<boş port>` ile gerçek HTTP; RSA anahtar çifti `node:crypto`; JWT imzalayıcı; SQLite şema çevirisi; `davetli` açma; günlük okuma). Hedefler `test/hedefler-as2.json` (ilk commit'te donar).
