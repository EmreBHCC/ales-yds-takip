# ALES · YDS takip

ALES ve YDS/YÖKDİL hazırlığını izlemek için tek sayfalık web uygulaması. Derleme yok, bağımlılık yok, yapay zekâ/API çağrısı yok. Veri varsayılan olarak yalnız tarayıcıda (`localStorage`) durur; istenirse Google girişiyle telefon ve bilgisayar arasında eşitlenir.

**Canlı:** https://emrebhcc.github.io/ales-yds-takip/

## Özellikler

- **Bugün:** günün planı (kart tekrarı, çalışma payı, hata defteri, deneme; kayıtlardan türetilir, kendiliğinden işaretlenir), başvuru takvimi uyarısı, hedefe yol ("haftada ≈ X net yeter"), haftalık özet, sınav geri sayımı, seri. Ara verince suçlamaz, tek maddeyle dönmeyi önerir.
- **Çalışma:** günlük kayıt, kronometre (sayfa yenilense de sürer)
- **Deneme:** YDS (puan = doğru × 1,25, harf notu) ve ALES (net = doğru − yanlış/4); hedef çizgili gidişat grafiği
- **ALES puan tahmini:** ÖSYM katsayı yayımlamaz, bu yüzden tahmin yalnız girdiğin **gerçek ALES sonuçlarından** kurulur (net → puan aralığı, sonuç arttıkça daralır). Sonuç yoksa puan gösterilmez; uydurma katsayı yok.
- **Hata defteri:** konu, neden, not, çözüldü işareti; nedene göre dağılım
- **Kelime kartları:** aralıklı tekrar (1-3-7-16-35 gün), toplu ekleme (`kelime - karşılık`)
- **Kelime havuzu:** listeyi kendin yüklersin, repoda liste yok. Dosya (`.txt`, çoklu, ad sırasıyla) ya da yapıştırma; yüklenenler kart olmaz, bekleme havuzunda durur ve uygulama çalıştıkça günde kota kadar (varsayılan 10) kartı kendisi alır; tekrarlar birikmişse (varsayılan eşik 40) yeni kelime gelmez, ara verince borç birikmez. Yinelenenler eklenmez, son yükleme geri alınabilir.
- **Konular:** ALES ve YDS konu listesi, üç durumlu ilerleme
- **Oyun teması (RPG):** XP, seviye, ünvan, rozet rafı, 4 aşamalı piksel fidan (seviyeyle büyür), sınav "boss" kartı, görev defteri. Hepsi kayıtlardan türetilir (saklanan XP yok; sildiğin kayıt XP'yi de siler). Seviye/rozet açılınca bildirim + konfeti; ateş böceği arka planı. Hareket: Ayarlar'da cihaza göre / hep açık / kapalı (cihazda "animasyonları azalt" açıksa kayma durur, parıltı kalır). Piksel font Pixelify Sans (OFL), `fonts/` altında kendi sunucumuzdan.
- **Boşluk modu:** iş arası 3-15 dakikalık kesintili boşluklar için. Bugün'ün en üstündeki düğmeyle tek dokunuşta açılır; tek ekranda tek madde (önce vadesi gelen kelime kartları, sonra çözülmemiş hata maddeleri); her cevap o anda kaydedilir, yarıda bırakılınca hiçbir şey kaybolmaz. Sayaç ("bugün 4/10") kayıtlardan türer; taban (varsayılan 3) o günü seriye sayar. Bildirim, ses, titreşim, konfeti yok. Kart cevabı: Biliyordum / Emin değilim / Bilmiyordum; isteğe bağlı kart biçimleri (Ayarlar): dört şıklı anlam seçme, cümlede boşluk doldurma. Service worker + manifest ile ağ yokken açılır; ana ekrana eklenince simge doğrudan Boşluk'a açar.
- **Klavye kısayolları (Boşluk modu, masaüstü):** Boşluk/Enter kartı gösterir; cevap açıkken 1 Bilmiyordum, 2 Emin değilim, 3 Biliyordum (cevap açıkken Boşluk/Enter bir şey yapmaz, yanlışlıkla kayıt olmaz); şıklı kipte 1-4 şık seçer, Enter Sonraki; hata maddesinde 1 Çözdüm, 2 Sonra.
- **Akışlar ve bağlantılar (Paket E, Paket F):** Soru çöz açılışta yalnız üç kart gösterir: Hemen çöz (süresiz, tek tek; Soru modu), Süreli test, Soru bankam; altta soluk satırda Kâğıttan çözdüm ve Geçmiş. Her biri kendi ekranında açılır ("← Soru çöz" ile dönülür): Süreli test (ayarlar, "Daha fazla seçenek" ve Basılı test: PDF ve cevaplar), Soru bankam (PDF ya da resim seç, kontrol et ve onayla, "Yedekle ve taşı"), Kâğıttan çözdüm (soru kronometresi, Süresiz ekle), Geçmiş. Banka boşsa açılışta tek düğme "PDF ya da resim seç" vardır; testi bitirince "Deneme olarak kaydet" ve "Yanlışları hata defterine ekle" sonucu Deneme ve Hata defterine taşır; Hata defteri "Şimdi" kartıyla en çok açık hatalı konuyu gösterir, "Bu konudan çöz" Soru çöz'ü o konuyla açar. Parametreli bağlantılar: `#hata?konu=<konu>` (konuya süzülmüş hata listesi), `#soru?konu=<konu>` (Soru çöz'de konu önceden seçili), `#soru-modu?soru=<soruId>` (Soru modu tek soruyla), `#deneme?son=<denemeId>` (son kayıt sonuç kartı), `#hata?ekle=1&alan=ales&tarih=<gün>` (hata formu hazır alanlarla açık). Yeni saklanan alan yok; hepsi mevcut kayıtlardan türer.
- **Ayarlar:** hedefler, sınav tarihleri (başvuru ve sonuç dahil), gündüz/gece tema, hareket, Google senkronu, JSON yedek

Bir tanıdığın sınav hazırlık uygulamasından esinlenildi.

## Sınav tarihleri (2027)

ÖSYM 2027 takvimini 28 Ekim 2026'da yayımladı. Uygulamadaki 7 sınavın sınav/başvuru/sonuç tarihleri haber sitelerinden alınmıştır, **ÖSYM'nin kendi sayfasından doğrulanmadı** (`ais.osym.gov.tr` / `osym.gov.tr` takvim). Doğrulayınca Ayarlar'da "doğrulandı" işaretle. ÖSYM tarih değiştirebilir (2026'da ALES/2 ve YÖKDİL/2 değişti). e-YDS / e-YÖKDİL tarihleri bulunamadı, elle eklenir.

## Google senkronu (bir kez kurulur)

Statik site olduğu için sunucu yok; senkron Firebase Auth + Firestore ile (ücretsiz katman yeter). Yapılandırma yoksa senkron kapalıdır ve uygulama yalnız yerel çalışır.

1. https://console.firebase.google.com → **Proje ekle** (Analytics gerekmez).
2. **Build → Authentication → Başla → Google** sağlayıcısını etkinleştir.
3. Authentication → **Ayarlar → Yetkili alan adları** → `emrebhcc.github.io` ekle.
4. **Build → Firestore Database → Veritabanı oluştur** (production modu), sonra **Kurallar** sekmesine yapıştır:
   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /kullanicilar/{uid} {
         allow read, write: if request.auth != null && request.auth.uid == uid;
       }
     }
   }
   ```
   (İstersen `&& request.auth.token.email == 'senin-adresin@gmail.com'` ekleyerek yalnız kendi hesabına kilitle.)
5. **Proje ayarları → Uygulamalarınız → Web (`</>`)** → uygulamayı kaydet → çıkan `firebaseConfig` nesnesini `firebase-config.js` içine `window.FIREBASE_CONFIG = {...}` olarak yapıştır, commit + push.
6. Her cihazda Ayarlar → **Google ile giriş yap**. İki cihazın verisi birleşir.

`firebaseConfig` değerleri gizli değildir; veriyi yukarıdaki kurallar korur. Birleştirme: kayıtlar `id` ile birleşir, çakışmada yeni olan kazanır, silinenler iz bırakır (geri gelmez). Giriş yapmadan da uygulama çalışır; senkron bozulursa yerel veri kaybolmaz.

## Veri ve yedek

Senkron kapalıyken kayıtlar tarayıcıya özeldir. Ayarlar → **Yedeği indir** ile JSON alın, **Yedekten yükle** ile geri getirin. Okunamayan bir kayıt bulunursa üzerine yazılmadan `ales-yds-takip:v1:bozuk` anahtarına kopyalanır. Repoda kişisel puan/veri yoktur.

**Soru bankası:** sorular senin PDF'lerinden cihazında çıkar, repoda soru yok.

## Geliştirme

`index.html`, `style.css`, `app.js` (arayüz), `logic.js` (saf mantık), `sync.js` + `firebase-config.js` (senkron), `sw.js` + `manifest.webmanifest` (çevrimdışı; çekirdek dosya değişince `node test/surum-guncelle.mjs`).

```
node --test test/logic.test.js test/v2.test.js test/rpg.test.js   # birim testleri
node test/ui-smoke.mjs                           # gerçek Chrome'da uçtan uca duman testi (Chrome yolu: CHROME)
node test/gates.mjs                              # Boşluk modu kapıları (A/B/P), reports/gates.md üretir
```

Yayın: `main` dalının kökünden GitHub Pages.
