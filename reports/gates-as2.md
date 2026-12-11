# Aşama 2 kapı raporu

Tarih: 2026-12-11T13:19:40.751Z · commit: 2bdeb7f · dal: asama2

Özet: 16 PASS, 0 FAIL (16 kapı)

| Kod | Kapı | Durum | Süre (sn) | Kanıt | Neden |
| --- | --- | --- | --- | --- | --- |
| A1 | dogrula: JWT RS256 (eksik/bozuk/süresi dolmuş/yanlış aud-iss/imza, alg=none, HS256 → 401; geçerli → 200), gerçek PHP | PASS | 2 | reports/gates-as2.ham/A1.txt | 8 test geçti |
| A2 | uid: kimlik yalnız doğrulanmış belirteçten; gövde/sorgu/başlıktaki uid yok sayılır, A, B'nin satırını okuyamaz/yazamaz | PASS | 1.5 | reports/gates-as2.ham/A2.txt | 6 test geçti |
| A3 | sinirlar: 3145728 bayt 200, +1 bayt 413; dakikada 30 yazma 200, 31. 429; eski beklenen_surum 409 + güncel belge | PASS | 3.2 | reports/gates-as2.ham/A3.txt | 10 test geçti |
| A4 | davet: davetli=0 → liste.php 403, davetli=1 → 200/201; liste yaşam döngüsü, doğrulama, 1 MiB sınırı | PASS | 1.8 | reports/gates-as2.ham/A4.txt | 9 test geçti |
| A5 | liste-gizlilik: Logic.listeGovdesi kutu/sonraki/son atar; sunucu doğrudan POST'ta (iç içe de) 422 | PASS | 1 | reports/gates-as2.ham/A5.txt | 5 test geçti |
| A6 | paket: Soru.paylasimPaketiUret dolu bankadan denemeler/testler boş, taslak yok, izin listesi dışı alan yok; paketDogrula ok, paketBirlestir hatasız | PASS | 0.2 | reports/gates-as2.ham/A6.txt | 5 test geçti |
| A7 | php70: api/ yasak sözdizimi taraması + php -l; tarayıcı kendi öz sınavından geçer; api/ yoksa FAIL | PASS | 0.6 | reports/gates-as2.ham/A7.txt | 6 test geçti |
| A8 | sir: repoda parola/özel anahtar/e-posta/hosting kullanıcı/veritabanı adı yok (öz sınavlı tarama) | PASS | 0.4 | reports/gates-as2.ham/A8.txt | 3 test geçti |
| A9 | kacis: 403/413/429 sonrası api.ata çağrılmaz, yerel durum aynı, kullanıcı kilitlenmez (toparlanır) | PASS | 1.5 | reports/gates-as2.ham/A9.txt | 4 test geçti |
| B1 | esitleme: iki cihaz (ayrı sync.js), aynı hesap, farklı kayıtlar, gerçek 409 sonrası ikisi de birleşik durumu görür | PASS | 1.4 | reports/gates-as2.ham/B1.txt | 2 test geçti |
| B2 | serit: 401/403/413/429/5xx/çevrimdışı tam metin ve kod, yerel veri korunur, 409 en çok 3 deneme | PASS | 3.3 | reports/gates-as2.ham/B2.txt | 12 test geçti |
| B3 | kullanici-cumlesi: "Telefonda kelime ekledim, bilgisayarda giriş yapınca orada da görünüyor." | PASS | 1 | reports/gates-as2.ham/B3.txt | 1 test geçti |
| B4 | liste-al: Logic.listeyiHavuzaEkle (kartta/havuzda olan atlanır, tek yeni grup, ikinci alış 0) + davetli uçtan uca | PASS | 0.9 | reports/gates-as2.ham/B4.txt | 5 test geçti |
| C1 | yetki-kaniti: >= 12 girişim reddedilir, rapor sunucu istek günlüğüyle çapraz sayımda eşleşir | PASS | 1.8 | reports/gates-as2.ham/C1.txt | 3 test geçti; 17 girişim, 22 istek günlükle eşleşti |
| C2 | gizli: repo dışı gizli sınav (yalnız GIZLI: g/t sayıları), vaka sayısı >= alt sınır ve hepsi geçer | PASS | 3.5 | reports/gates-as2.ham/C2.txt | gizli sınav 31/31 |
| D1 | hedef dondurma: hedefler-as2.json izlenir, temiz, değerler dondurulmuş, kanıttan önce commit'li | PASS | 0.1 | reports/gates-as2.ham/D1.txt | hedefler-as2.json temiz, commit'li (e824672), değerler dondurulmuş; commit'li kanıt henüz yok |
