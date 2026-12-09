# Kapı raporu

Tarih: 2026-12-09T09:43:46.153Z · commit: 9f148de · dal: netlik-baglar

Özet: 80 PASS, 2 FAIL, 0 KESİLDİ (82 kapı)

| Kod | Kapı | Durum | Süre (sn) | Kanıt | Neden | KESİLDİ gerekçesi |
| --- | --- | --- | --- | --- | --- | --- |
| A1 | anlık kayıt | PASS | 0.1 | reports/gates.ham/A1.txt | 13 test geçti |  |
| A2 | kuyruk | PASS | 0.1 | reports/gates.ham/A2.txt | 13 test geçti |  |
| A3 | sayaç / XP / seri / senkron | PASS | 0.1 | reports/gates.ham/A3.txt | 17 test geçti |  |
| A4 | ayar doğrulama | PASS | 0.1 | reports/gates.ham/A4.txt | 8 test geçti |  |
| A5 | ağ yok (kaynak taraması) | PASS | 0.3 | reports/gates.ham/A5.txt | 5 test geçti |  |
| A6 | mevcut testler (29 birim + 40 Chrome kontrolü) | PASS | 11 | reports/gates.ham/A6.txt | 29 birim test + 40/40 Chrome kontrolü |  |
| A7 | bulgu belgesi (vault) | PASS | 0.1 | reports/gates.ham/A7.txt | 5 test geçti |  |
| A8 | depo temiz | PASS | 0.2 | reports/gates.ham/A8.txt | 5 test geçti |  |
| B1 | Emre'nin cümlesi (gerçek Chrome) | PASS | 2.6 | reports/gates.ham/B1.txt | 34 kontrol ok |  |
| B2 | görünüm (taşma, 48 px, hareketsiz, kontrast) | PASS | 26.9 | reports/gates.ham/B2.txt | 135 kontrol ok |  |
| B3 | çevrimdışı + sürüm + bayatlık | PASS | 5.1 | reports/gates.ham/B3.txt | 25 kontrol ok |  |
| B4 | yarı kesinti | PASS | 4 | reports/gates.ham/B4.txt | 17 kontrol ok |  |
| P1 | Parça 2: emin değilim | PASS | 0.1 | reports/gates.ham/P1.txt | 12 test geçti |  |
| P2 | Parça 2: anlam şıkları + kip ayarı | PASS | 0.1 | reports/gates.ham/P2.txt | 13 test geçti |  |
| P3 | Parça 2: cümleli boşluk | PASS | 0.1 | reports/gates.ham/P3.txt | 14 test geçti |  |
| P4 | Parça 2: arayüz (gerçek Chrome) | PASS | 3.9 | reports/gates.ham/P4.txt | 50 kontrol ok |  |
| H1 | havuz: yinelenen denetimi | PASS | 0.1 | reports/gates.ham/H1.txt | 9 test geçti |  |
| H2 | havuz: kart değildir (Boşluk/XP/rozet dışı) | PASS | 0.2 | reports/gates.ham/H2.txt | 5 test geçti |  |
| H3 | havuz: kota ve idempotentlik | PASS | 0.1 | reports/gates.ham/H3.txt | 9 test geçti |  |
| H4 | havuz: eşik ve telafi yok | PASS | 0.1 | reports/gates.ham/H4.txt | 10 test geçti |  |
| H5 | havuz: alma sırası | PASS | 0.1 | reports/gates.ham/H5.txt | 11 test geçti |  |
| H6 | havuz: ayar doğrulama | PASS | 0.1 | reports/gates.ham/H6.txt | 9 test geçti |  |
| H7 | havuz: geri alma güvenliği | PASS | 0.1 | reports/gates.ham/H7.txt | 11 test geçti |  |
| H8 | havuz: senkron (boyut, birleştirme, 1 MiB koruması) | PASS | 0.2 | reports/gates.ham/H8.txt | 17 test geçti |  |
| H9 | havuz: depo temiz (kelime listesi yok, ağ yok) | FAIL | 0.6 | reports/gates.ham/H9.txt | çıkış kodu 1, 1 başarısız test |  |
| H10 | regresyon: eski 16 kapının hepsi PASS (A6: birim testler + ui-smoke dahil) | PASS | 0 |  | 16 eski kapının hepsi PASS |  |
| HB1 | havuz: Emre'nin cümlesi (gerçek Chrome) | PASS | 2.5 | reports/gates.ham/HB1.txt | 24 kontrol ok |  |
| HB2 | havuz: yapıştırma = çoklu dosya (ad sırası) | PASS | 3.3 | reports/gates.ham/HB2.txt | 12 kontrol ok |  |
| HB3 | havuz: görünüm (taşma, 48 px, hareketsiz, kontrast, ilk çizim ≤1000 ms, DOM temiz) | PASS | 10.5 | reports/gates.ham/HB3.txt | 55 kontrol ok |  |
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
| Q11 | regresyon: eski 30 kapı PASS + birim testler + ui-smoke 40/40 + hedef dondurma denetimi | FAIL | 11 | reports/gates.ham/Q11.txt | PASS olmayan eski kapı: H9 FAIL |  |
| QB1 | soru: metin katmanlı PDF içe aktarma (gerçek Chrome) | PASS | 6.1 | reports/gates.ham/QB1.txt | 38 kontrol ok |  |
| QB2 | soru: OCR (doğruluk, uzun görev, iptal, devam) | PASS | 33 | reports/gates.ham/QB2.txt | 22 kontrol ok |  |
| QB3 | soru: Emre'nin cümlesi (gerçek Chrome) | PASS | 4.4 | reports/gates.ham/QB3.txt | 36 kontrol ok |  |
| QB4 | soru: test PDF çıktısı (printToPDF → pdf.js) | PASS | 2.9 | reports/gates.ham/QB4.txt | 39 kontrol ok |  |
| QB5 | soru: görünüm (taşma, 48 px, hareketsiz, kontrast, 2.400 soruda ilk çizim) | PASS | 21.2 | reports/gates.ham/QB5.txt | 27 kontrol ok |  |
| QB6 | soru: çevrimdışı + ağ izleme + vendor önbelleği | PASS | 13.1 | reports/gates.ham/QB6.txt | 23 kontrol ok |  |
| QB7 | soru: iki profil, paket taşıma | PASS | 9.7 | reports/gates.ham/QB7.txt | 22 kontrol ok |  |
| K1 | arayüz: ipucu gerçeği söyler (söz kapısı) | PASS | 0.1 | reports/gates.ham/K1.txt | 8 test geçti |  |
| K2 | arayüz: göreli gecikme sırası | PASS | 0.1 | reports/gates.ham/K2.txt | 13 test geçti |  |
| K3 | arayüz: esnek seri (seriDetay, Logic.seri uyumu, şema değişmez) | PASS | 0.4 | reports/gates.ham/K3.txt | 17 test geçti |  |
| K4 | arayüz: seri rozetleri esnek seri, XP/seviye aynı | PASS | 0.5 | reports/gates.ham/K4.txt | 11 test geçti |  |
| K5 | arayüz: kaçış yolu ve ceza yokluğu (kaynak taraması) | PASS | 0.1 | reports/gates.ham/K5.txt | 5 test geçti |  |
| KB1 | arayüz: klavye akışı (gerçek tuş olayları) | PASS | 15.7 | reports/gates.ham/KB1.txt | 37 kontrol ok |  |
| KB2 | arayüz: Boşluk görünümü (ipucu, 48 px, taşma, kontrast) | PASS | 10 | reports/gates.ham/KB2.txt | 135 kontrol ok |  |
| KB3 | arayüz: Bugün (yükseklik, <details>, tam kart + tek satır sınav) | PASS | 5 | reports/gates.ham/KB3.txt | 32 kontrol ok |  |
| KB4 | arayüz: seri vitrini (dinlenme günün, Toplam N gün) | PASS | 4.8 | reports/gates.ham/KB4.txt | 13 kontrol ok |  |
| KB5 | arayüz: çevrimdışı (sw.js sürümü güncel + B3, HB4, QB6) | PASS | 0.1 | reports/gates.ham/KB5.txt | sw.js sürümü güncel + B3, HB4, QB6 PASS |  |
| K0 | regresyon: eski 49 kapı (H9, Q11 hariç) PASS + birim testler + ui-smoke 40/40 + hedefler-ab dondurma | PASS | 11.1 | reports/gates.ham/K0.txt | 46 eski kapı PASS (H9, Q11 bilinen FAIL hariç) + 29 birim test + ui-smoke 40/40 + hedef dondurma (hedefler-ab.json (5f3215c) ilk kanıttan (27632fd) önce, temiz) |  |
| N1 | netlik: testten deneme (testtenDeneme, denemeyeEkle; aynı test iki kez eklenmez) | PASS | 0.1 | reports/gates.ham/N1.txt | 7 test geçti |  |
| N2 | netlik: hata özeti (hataOzet: konu×alan, açık sayısı, sıra, bozuk kayıt) | PASS | 0.1 | reports/gates.ham/N2.txt | 5 test geçti |  |
| N3 | netlik: deneme sonucu (denemeSonuc: değer, önceki, fark, son 3, hedefe kalan) | PASS | 0.1 | reports/gates.ham/N3.txt | 7 test geçti |  |
| N4 | netlik: deneme önerisi (denemeOnerisi, DENEME_ARALIK_GUN tek yerde) | PASS | 0.1 | reports/gates.ham/N4.txt | 9 test geçti |  |
| N5 | netlik: rota çözücü (hashCoz, app.js onu kullanır) | PASS | 0.1 | reports/gates.ham/N5.txt | 10 test geçti |  |
| N6 | netlik: ceza yokluğu, saflık, kaçış yolları (kaynak taraması) | PASS | 0.1 | reports/gates.ham/N6.txt | 9 test geçti |  |
| NB1 | netlik: testten sonuç akışı (tek deneme kaydı, tekrar yok, hata ekle, bağlar) | PASS | 10.8 | reports/gates.ham/NB1.txt | 19 kontrol ok |  |
| NB2 | netlik: Deneme ekranı (sıradaki adım, sonuç kartı, hataya bağ, söz kapısı) | PASS | 15.9 | reports/gates.ham/NB2.txt | 33 kontrol ok |  |
| NB3 | netlik: Hata defteri (Şimdi kartı, konu satırları, konudan çöz, tekrar çöz, süzgeç) | PASS | 13.9 | reports/gates.ham/NB3.txt | 33 kontrol ok |  |
| NB4 | netlik: Soru çöz karar ekranı (üç kart, katlı bölümler, 48 px, kontrast) | PASS | 18.4 | reports/gates.ham/NB4.txt | 61 kontrol ok |  |
| NB5 | netlik: Deneme ve Hata ilk ekranı, bozuk kayıt, ui-smoke 40/40 | PASS | 22.8 | reports/gates.ham/NB5.txt | 37 kontrol ok |  |
| NB6 | netlik: belge yüksekliği tavanları (hedefler-e) + dondurma | PASS | 6.2 | reports/gates.ham/NB6.txt | 6 kontrol ok |  |
| NB7 | netlik: rota ve bağlar (Konular rozeti, parametreli adresler, geri) | PASS | 12.1 | reports/gates.ham/NB7.txt | 25 kontrol ok |  |
| NB8 | netlik: çevrimdışı (sw.js sürümü güncel + B3, HB4, QB6) | PASS | 0.1 | reports/gates.ham/NB8.txt | netlik: sw.js sürümü güncel + B3, HB4, QB6 PASS |  |
| E0 | regresyon: eski 60 kapı (H9, Q11 hariç) PASS + birim testler + ui-smoke 40/40 + hedefler-e dondurma | PASS | 11.1 | reports/gates.ham/E0.txt | 57 eski kapı PASS (H9, Q11 bilinen FAIL hariç) + 29 birim test + ui-smoke 40/40 + hedef dondurma (hedefler-e.json (aee772a) ürün kodundan ve kanıttan önce, temiz) |  |
| N7 | netlik 2. tur: test kimliği cihazlar arası tekil (B2), Türkçe harf konu eşleşmesi (B8) | PASS | 0.2 | reports/gates.ham/N7.txt | 7 test geçti |  |
| NB9 | netlik 2. tur: hata ekle çift dokunuş (B1), deneme tarihi testin günü (B7) | PASS | 16.1 | reports/gates.ham/NB9.txt | 12 kontrol ok |  |
| NB10 | netlik 2. tur: açık <details> yeniden çizimde kapanmaz (B3), #sd-kagit hedef boyutu ve kontrast (B10) | PASS | 10.5 | reports/gates.ham/NB10.txt | 21 kontrol ok |  |
| NB11 | netlik 2. tur: tek .ana düğmesi konuyu/niyeti taşır (B4), konusuz bankada çıkmaz yok (B5) | PASS | 12.2 | reports/gates.ham/NB11.txt | 12 kontrol ok |  |
| NB12 | netlik 2. tur: rozet-süzgeç tutarlılığı (B6), Türkçe harf ekranda (B8), sb- denemede hataya bağ yok (B9) | PASS | 14 | reports/gates.ham/NB12.txt | 13 kontrol ok |  |
| N8 | U9: anahtarsız sorular Deneme soru değerinden ve YDS kart puanı paydasından düşer (testDenemeSorusu, testtenDeneme, puanla, tutarlılık) | PASS | 0.1 | reports/gates.ham/N8.txt | 14 test geçti |  |
| NB13 | U9: sonuç kartı ve Deneme kaydı anahtarsızı paydadan düşer, aynı sayıyı söyler (söz kapısı, hepsi anahtarsız, anahtarsızsız test) | PASS | 17.4 | reports/gates.ham/NB13.txt | 26 kontrol ok |  |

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
# duration_ms 538.3819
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
