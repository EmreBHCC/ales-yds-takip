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
