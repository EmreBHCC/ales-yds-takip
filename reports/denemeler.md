# Denemeler günlüğü

Her deneme 2-4 satır: ne denendi, skor, neden tutuldu/geri alındı. Her tur önce bunu oku.
Kapı koşusu bütçesi: en çok 10 tam `node test/gates.mjs` koşusu (tek dosya koşuları sayılmaz). Duvar saati sınırı 5 saat (başlangıç 2026-12-02 ~16:45).

| # | Koşu | Sonuç |
| --- | --- | --- |
| 0 | Mevcut testler (A6 tabanı) | 29/29 birim, 40/40 Chrome, yeşil |
| 1 | Tam `node test/gates.mjs` (taban, kod yok), commit 2838765 | 4 PASS (A5, A6, A7, A8: A5/A8 henüz taranacak yeni kod yok = olumsuz kapı, A7 bulgu belgesi hazır, A6 regresyon tabanı), 12 FAIL (A1-A4, B1-B4, P1-P4). Beklenen: kapılar şimdi kırmızı. Bütçe: 1/10 |
| 2 | Tam koşu, commit 39c0ab7 (mantık + SW + UI) | 16 PASS / 0 FAIL. Bütçe 2/10. Kodu yazan ajanlar kapıya dokunmadı. |
| 3 | Tam koşu, commit 051fe2d (+ README, karar kaydı) | 16 PASS / 0 FAIL. Bütçe 3/10; son koşu, kanıt reports/gates.md. |

## Notlar
- Test yazarı kapıları geçici bir uygulamayla (repo dışı) sınadı: A1-A4, P1-P4, B1-B4 ve vitrinler orada PASS; kapı kodu bozuk değil.
- Kapıların bağlayıcı varsayımları her gate dosyasının başındaki `VARSAYIM:` yorumlarında; bayatlık özeti tarifi `gate-b3-cevrimdisi.mjs` başında.
- Tutulan sapmalar: ekstra öğesinde `onceki` alanı (K9), 600 ms çift tık koruması (K11). Geri alınan deneme yok; kötü sonuç veren deneme olmadı.
- Ekran görüntüleriyle elle kontrol (360×640, açık/koyu): Boşluk kart ön/arka yüzü, Bugün girişi okunur ve taşmasız.

## Kelime havuzu (dal kelime-havuzu)

| # | Koşu | Sonuç |
| --- | --- | --- |
| H0 | H1-H7 testleri, kod yok (716a279) | 64/64 test FAIL, beklenen |
| H1 | H8, H9, HB1-HB4, vitrin, gates.mjs eklendi (ed18d91), kod yok | 13/13 FAIL (Logic.<fn> yok / #havuz yok), beklenen. Test yazarı kapıları repo dışı referansla PASS gördü, kasıtlı ihlallerle FAIL gördü |
| H2 | logic.js + sync.js (485dfab) | H1-H9 PASS, eski kapılar PASS |
| H3 | arayüz (b576002), tam `node test/gates.mjs` | 30 PASS / 0 FAIL / 0 KESİLDİ. Tam koşu bütçesi 1/10 |

- Kodu yazan ajanlar kapı dosyalarına dokunmadı. Geri alınan deneme yok. Referans denemesinde mevcut `.tehlike` koyu temada 4,46 kontrast verdi; ürün yeni `havuz-tehlike` sınıfını kullandı (HK8).

## Soru bankası (dal soru-bankasi)

Bu hedef için tam koşu bütçesi yeniden başladı (12 tam `node test/gates.mjs`). 12-03 oturumu 06:51-07:55 arası kesildi, 11:51'de devralındı.

| # | Koşu | Sonuç |
| --- | --- | --- |
| S1 | Tam koşu, commit c177360 (devralınan WIP: içe aktarma hattı + doğrulama ekranı). Bütçe 1/12 | 42 PASS / 6 FAIL. Q1-Q10, QB1-QB4, QB7 PASS. FAIL: B3 (sw.js özeti bayat), H9/A5 (`import(` deseni, soru-ice.js), QB5 (44 px hedefler, kontrast 2,51), QB6 (OCR zaman aşımı 424 sn); Q11 ve H10 bunlardan türedi |
| S2 | Tam koşu, commit eb1f2dd. Bütçe 2/12 | 48 PASS / 0 FAIL / 0 KESİLDİ |

- Düzeltmeler: QB5 `.sbp` panellerine 48 px ve pasif düğme kontrastı (436b518, yalnız soru-pdf.css). H9/A5 `import()` yerine yerel `soru-pdfjs.js` sarmalayıcı modülü `<script type="module">` ile yüklenir (24bd896); kapı gevşetilmedi. QB6 kök neden ürün-kapı birleşimi: yeni dosya seçilince eski sayfa küçük resimleri DOM'da kalıyor, kapı yardımcısı onları "yeni dosya hazır" sanıp kapalı düğmeye tıklıyordu; `sayfalar.textContent = ''` ile temizlendi (35ea499), OCR/SW kilitlenmesi yoktu (ajan SW'li/SW'siz ve dinleyicili/dinleyicisiz dört varyantla ayırdı). B3 `node test/surum-guncelle.mjs` ile (eb1f2dd).
- Geri alınan deneme yok. Kodu yazan ajanlar kapı dosyalarına dokunmadı; kapı dosyaları ve hedefler.json (2641646) kanıt koşularından önce commit'liydi.

## Netlik ve bağlar (Paket E, dal netlik-baglar): yükseklik sıkıştırma

Ölçü: 390x844, test/gate-nb6-yukseklik.mjs (belge yüksekliği). Taban (b236af1): Soru çöz boş 3763, dolu 4331, Deneme 1899, Hata 2563.

| # | Deneme | Ölçülen | Sonuç |
| --- | --- | --- | --- |
| E-0 | İlk uygulama (commit 9b329f6): Soru çöz katlı bölümler + karar kartı, Deneme adım kartı/katlı form/kart satırları, Hata Şimdi kartı/konu grupları/kart düzeni | Soru çöz boş 862, dolu 1076, Deneme 1373, Hata 2545 | Üçü tavan altında; Hata 2200'ün 345 px üstünde, sıkıştırma gerekti |
| E-1 | Hata defteri tur 1: kayıt satırında neden rozeti ve not satırı tek satıra (tarih · neden · not, ellipsis, tam metin title), Şimdi kartı tek başlık (açık sayı + en çok konu), konu kartı başlığı atıldı (aria-label), kart dolgusu daraltıldı | Hata 2170 (kayıt satırı 175 -> 118 px, konu grubu 790 -> 680) | Tutuldu: 2170 <= 2200. Tur 2-3 gerekmedi |

## Düzeltme 12-11 (D1, D2, D5)

| # | Deneme | Ölçülen | Sonuç |
| --- | --- | --- | --- |
| DZ-1 | `yenile()` her açık kimlikli details'i geri açsın | D1a 1816→1756 (sapma 0), D1b 1205→1205, D1c dört liste ok, D1d 0/0 | PASS |
| DZ-2 | `footer.alt` + CSS kaldırıldı | D5 390/360 px 4 ekran, alt 120 px'te sabit eleman yok | PASS |
| DZ-3 | `tikKur/tikTemizle`; sızıntı yeniden üretilemedi | D2c 10 sn/10 sn, 1 zamanlayıcı; DZ_SINA=sizinti ile kapı 4>1 yakalıyor | PASS |
| DZ-4 | Tam gates.mjs (tur 1): her açık details geri açılınca NB2 "ilk denemeden sonra form KAPALI" bozuldu; ayrıca sw.js bayat (B3, KB5, NB8, K0, H10 zinciri, K-OKUMA'nın okuma dosyaları da hash'e girer) | NB2 FAIL, B3/KB5/NB8 bayat | `*-ekle-detay` formları kayıttan sonra kapanır (hepsi=true korur); `surum-guncelle` yeniden. NB2 PASS, B3 PASS |
