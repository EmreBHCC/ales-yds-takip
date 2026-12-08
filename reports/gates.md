# Kapı raporu

Tarih: 2026-12-08T10:05:53.992Z · commit: 4a72bd2 · dal: arayuz-ab

Özet: 47 PASS, 2 FAIL, 0 KESİLDİ (49 kapı)

| Kod | Kapı | Durum | Süre (sn) | Kanıt | Neden | KESİLDİ gerekçesi |
| --- | --- | --- | --- | --- | --- | --- |
| A1 | anlık kayıt | PASS | 0.1 | reports/gates.ham/A1.txt | 13 test geçti |  |
| A2 | kuyruk | PASS | 0.1 | reports/gates.ham/A2.txt | 13 test geçti |  |
| A3 | sayaç / XP / seri / senkron | PASS | 0.1 | reports/gates.ham/A3.txt | 17 test geçti |  |
| A4 | ayar doğrulama | PASS | 0.1 | reports/gates.ham/A4.txt | 8 test geçti |  |
| A5 | ağ yok (kaynak taraması) | PASS | 0.4 | reports/gates.ham/A5.txt | 5 test geçti |  |
| A6 | mevcut testler (29 birim + 40 Chrome kontrolü) | PASS | 10.9 | reports/gates.ham/A6.txt | 29 birim test + 40/40 Chrome kontrolü |  |
| A7 | bulgu belgesi (vault) | PASS | 0.1 | reports/gates.ham/A7.txt | 5 test geçti |  |
| A8 | depo temiz | PASS | 0.3 | reports/gates.ham/A8.txt | 5 test geçti |  |
| B1 | Emre'nin cümlesi (gerçek Chrome) | PASS | 2.5 | reports/gates.ham/B1.txt | 34 kontrol ok |  |
| B2 | görünüm (taşma, 48 px, hareketsiz, kontrast) | PASS | 26.8 | reports/gates.ham/B2.txt | 135 kontrol ok |  |
| B3 | çevrimdışı + sürüm + bayatlık | PASS | 5 | reports/gates.ham/B3.txt | 25 kontrol ok |  |
| B4 | yarı kesinti | PASS | 4 | reports/gates.ham/B4.txt | 17 kontrol ok |  |
| P1 | Parça 2: emin değilim | PASS | 0.1 | reports/gates.ham/P1.txt | 12 test geçti |  |
| P2 | Parça 2: anlam şıkları + kip ayarı | PASS | 0.1 | reports/gates.ham/P2.txt | 13 test geçti |  |
| P3 | Parça 2: cümleli boşluk | PASS | 0.2 | reports/gates.ham/P3.txt | 14 test geçti |  |
| P4 | Parça 2: arayüz (gerçek Chrome) | PASS | 3.9 | reports/gates.ham/P4.txt | 50 kontrol ok |  |
| H1 | havuz: yinelenen denetimi | PASS | 0.1 | reports/gates.ham/H1.txt | 9 test geçti |  |
| H2 | havuz: kart değildir (Boşluk/XP/rozet dışı) | PASS | 0.2 | reports/gates.ham/H2.txt | 5 test geçti |  |
| H3 | havuz: kota ve idempotentlik | PASS | 0.1 | reports/gates.ham/H3.txt | 9 test geçti |  |
| H4 | havuz: eşik ve telafi yok | PASS | 0.1 | reports/gates.ham/H4.txt | 10 test geçti |  |
| H5 | havuz: alma sırası | PASS | 0.1 | reports/gates.ham/H5.txt | 11 test geçti |  |
| H6 | havuz: ayar doğrulama | PASS | 0.1 | reports/gates.ham/H6.txt | 9 test geçti |  |
| H7 | havuz: geri alma güvenliği | PASS | 0.1 | reports/gates.ham/H7.txt | 11 test geçti |  |
| H8 | havuz: senkron (boyut, birleştirme, 1 MiB koruması) | PASS | 0.2 | reports/gates.ham/H8.txt | 17 test geçti |  |
| H9 | havuz: depo temiz (kelime listesi yok, ağ yok) | FAIL | 0.5 | reports/gates.ham/H9.txt | çıkış kodu 1, 1 başarısız test |  |
| H10 | regresyon: eski 16 kapının hepsi PASS (A6: birim testler + ui-smoke dahil) | PASS | 0 |  | 16 eski kapının hepsi PASS |  |
| HB1 | havuz: Emre'nin cümlesi (gerçek Chrome) | PASS | 2.3 | reports/gates.ham/HB1.txt | 24 kontrol ok |  |
| HB2 | havuz: yapıştırma = çoklu dosya (ad sırası) | PASS | 3.2 | reports/gates.ham/HB2.txt | 12 kontrol ok |  |
| HB3 | havuz: görünüm (taşma, 48 px, hareketsiz, kontrast, ilk çizim ≤1000 ms, DOM temiz) | PASS | 10.3 | reports/gates.ham/HB3.txt | 55 kontrol ok |  |
| HB4 | havuz: çevrimdışı + sürüm anahtarı | PASS | 5 | reports/gates.ham/HB4.txt | 16 kontrol ok |  |
| Q1 | soru: ayrıştırıcı sürekliliği | PASS | 0.2 | reports/gates.ham/Q1.txt | 29 test geçti |  |
| Q2 | soru: paragraf bağı | PASS | 0.2 | reports/gates.ham/Q2.txt | 9 test geçti |  |
| Q3 | soru: cevap ayrıştırıcı ve puan | PASS | 0.1 | reports/gates.ham/Q3.txt | 13 test geçti |  |
| Q4 | soru: karışık çekiliş | PASS | 0.2 | reports/gates.ham/Q4.txt | 15 test geçti |  |
| Q5 | soru: Ayrıldım ve kalıcılık | PASS | 0.2 | reports/gates.ham/Q5.txt | 7 test geçti |  |
| Q6 | soru: test ve cevap yükleme (idempotent) | PASS | 0.2 | reports/gates.ham/Q6.txt | 11 test geçti |  |
| Q7 | soru: soru paketi | PASS | 0.2 | reports/gates.ham/Q7.txt | 11 test geçti |  |
| Q8 | soru: depo temiz + kütüphane bütünlüğü | PASS | 0.3 | reports/gates.ham/Q8.txt | 12 test geçti |  |
| Q9 | soru: ana durum korunur | PASS | 0.7 | reports/gates.ham/Q9.txt | 8 test geçti |  |
| Q10 | soru: kaçış yolu (kilit yok) | PASS | 0.2 | reports/gates.ham/Q10.txt | 12 test geçti |  |
| Q12 | soru: resmî sınav PDF düzeni (üst/alt bilgi, grup başlığı, tek başına numara, romen şık, cevap anahtarı) | PASS | 0.1 | reports/gates.ham/Q12.txt | 8 test geçti |  |
| Q11 | regresyon: eski 30 kapı PASS + birim testler + ui-smoke 40/40 + hedef dondurma denetimi | FAIL | 10.9 | reports/gates.ham/Q11.txt | PASS olmayan eski kapı: H9 FAIL |  |
| QB1 | soru: metin katmanlı PDF içe aktarma (gerçek Chrome) | PASS | 5.8 | reports/gates.ham/QB1.txt | 38 kontrol ok |  |
| QB2 | soru: OCR (doğruluk, uzun görev, iptal, devam) | PASS | 32.1 | reports/gates.ham/QB2.txt | 22 kontrol ok |  |
| QB3 | soru: Emre'nin cümlesi (gerçek Chrome) | PASS | 4.5 | reports/gates.ham/QB3.txt | 36 kontrol ok |  |
| QB4 | soru: test PDF çıktısı (printToPDF → pdf.js) | PASS | 2.8 | reports/gates.ham/QB4.txt | 39 kontrol ok |  |
| QB5 | soru: görünüm (taşma, 48 px, hareketsiz, kontrast, 2.400 soruda ilk çizim) | PASS | 21.4 | reports/gates.ham/QB5.txt | 27 kontrol ok |  |
| QB6 | soru: çevrimdışı + ağ izleme + vendor önbelleği | PASS | 12.9 | reports/gates.ham/QB6.txt | 23 kontrol ok |  |
| QB7 | soru: iki profil, paket taşıma | PASS | 9.9 | reports/gates.ham/QB7.txt | 22 kontrol ok |  |

## FAIL ayrıntıları (ham çıktının önemli ve son satırları)

### H9 havuz: depo temiz (kelime listesi yok, ağ yok)

```
not ok 6 - H9: temele (4781974) göre eklenen kodda (sync.js dahil) ağ/API/dış alan adı yok
  error: |-
  name: 'AssertionError'
...
# pass 6
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 424.9358
```

### Q11 regresyon: eski 30 kapı PASS + birim testler + ui-smoke 40/40 + hedef dondurma denetimi

```
...
ok   Sonuç girilince deneme netine puan aralığı yazılır (≈ a–b puan)
ok   Geçersiz ALES puanı reddedilir
ok   Silinen kayıt iz bırakır (senkronda geri gelmesin)
ok   Ayarlar: başvuru penceresi ve senkron kartı (config yoksa "Kapalı", varsa giriş düğmesi)
ok   Konsol hatası/istisna yok
40/40 geçti
```
