# Düzeltme 12-11 kapı raporu

Tarih: 2026-12-11T16:20:23.482Z · commit: 67b3462 · dal: duzeltme-1211

Özet: 13 PASS, 0 FAIL (13 kapı)

| Kod | Kapı | Durum | Süre (sn) | Kanıt | Neden |
| --- | --- | --- | --- | --- | --- |
| D1a | Okuma geçmişinde Sil: scrollY korunur, açık bölüm kapanmaz | PASS | 10.8 | reports/gates-dz.ham/D1a.txt | Okuma geçmişi: scrollY 1799→1739 (beklenen 1739, sapma 0 px; sayfa 2643→2583 px) |
| D1b | Okuma "Metin ekle" listesinde Sil: scrollY korunur | PASS | 0 | reports/gates-dz.ham/D1b.txt | Okuma metin listesi: scrollY 1188→1188 (beklenen 1188, sapma 0 px; sayfa 2583→2523 px) |
| D1c | Çalışma/Soru/Hata/Deneme listelerinde Sil: scrollY korunur | PASS | 0 | reports/gates-dz.ham/D1c.txt | ok Çalışma son kayıtlar: scrollY 1384→1384 (beklenen 1384, sapma 0 px; sayfa 3664→3600 px) \| ok Soru geçmişi: scrollY 3846→3846 (beklenen 3846, sapma 0 px; sayfa 6739→6588 px) \| ok Hata defteri: scrollY 4050→4050 (beklenen 4050, sapma 0 px; sayfa 6540→6312 px) \| ok Deneme: ALES sonuçları (katlı bölüm): scrollY 2436→2380 (beklenen 2380, sapma 0 px; sayfa 3287→3224 px) |
| D1d | Sekme değişimi sayfayı başa götürür | PASS | 0 | reports/gates-dz.ham/D1d.txt | Çalışma 700→Okuma sekmesi 0, Okuma 300→Çalışma sekmesi 0 (her ikisi ≤ 8 beklenir: sekme değişimi başa gider) |
| D2a | Kelime: 3 Başla/yenile sonrası hız ±%10, etkin zamanlayıcı <= 1 | PASS | 71.7 | reports/gates-dz.ham/D2a.txt | Kelime: 3.99 kelime/sn (beklenen 4.17), etkin zamanlayıcı ≤ 1 |
| D2b | Çerçeve + Paragraf: 3 Başla/yenile sonrası hız ve zamanlayıcı | PASS | 0 | reports/gates-dz.ham/D2b.txt | Çerçeve 0.68 adım/sn (taban 0.67), Paragraf 4.00 kelime/sn (beklenen 4.17), etkin zamanlayıcı ≤ 1 |
| D2c | Çalışma Serbest/Pomodoro ve soru kronometresi: 3 yenileme sonrası sayaç 10±1 sn | PASS | 0 | reports/gates-dz.ham/D2c.txt | Çalışma Serbest 10 sn, 1 zamanlayıcı; Çalışma Pomodoro 10 sn, 1 zamanlayıcı; Soru kronometre 10 sn, 1 zamanlayıcı |
| D3 | Okuma yazı rengi: test sorusu rengi ya da koyu, kontrast >= 7:1, açık+koyu tema | PASS | 12.9 | reports/gates-dz.ham/D3.txt | tüm metinler test sorusu rengi ya da daha koyu, kontrast ≥ 7:1 (acik/kelime: 1 metin, en düşük kontrast 21; acik/cerceve: 4 metin, en düşük kontrast 21; acik/paragraf: 226 metin, en düşük kontrast 15.63; koyu/kelime: 1 metin, en düşük kontrast 21; koyu/cerceve: 4 metin, en düşük kontrast 21; koyu/paragraf: 226 metin, en düşük kontrast 15.63) |
| D4a | hizOner saf: öneri şimdiki hıza bağlı değil (anlamadım@300 → 275) | PASS | 0.1 | reports/gates-dz.ham/D4a.txt | 4 test geçti |
| D4b | Öneri etiketi hız −/+ oynarken sabit | PASS | 4.6 | reports/gates-dz.ham/D4b.txt | Öneri hep 275 (13 adım) |
| D5 | Alttaki bar yok: alt 120 px içinde sabit eleman yok, footer.alt içerikte | PASS | 12.3 | reports/gates-dz.ham/D5.txt | 390/360 px, 4 ekran: alt 120 px içinde sabit eleman yok, footer.alt kaldırılmış |
| K2 | kapı dosyaları + hedefler-dz.json, uygulama kodu değişmeden önce commit'li | PASS | 0.2 | reports/gates-dz.ham/K2.txt | kapı/hedef son commit'i 585a8d0 ilk kod commit'inden 1d9ea85 önce, temiz |
| R1 | tam gates.mjs FAIL kümesi taban_fail'in alt kümesi (YAVAŞ) | PASS | 577 | reports/gates-dz.ham/R1.txt | FAIL kümesi {H9, Q11, K5, NB4, NB5, NB6, E0, NB11, SD10, SD11} taban_fail'in alt kümesi (98 kapı) |
