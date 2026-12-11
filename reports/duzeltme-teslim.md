# Düzeltme 12-11 teslim

Durum: **teslim edildi, U1 (Emre telefonda) açık.** Bağımsız denetçi ajanı koşulmadı (yapılmadı: Emre push'u istedi, süre/limit).

## gates-dz
```
D1a PASS (10.8 sn): Okuma geçmişi: scrollY 1799→1739 (beklenen 1739, sapma 0 px; sayfa 2643→2583 px)
D1b PASS (0 sn): Okuma metin listesi: scrollY 1188→1188 (beklenen 1188, sapma 0 px; sayfa 2583→2523 px)
D1c PASS (0 sn): ok Çalışma son kayıtlar: scrollY 1384→1384 (beklenen 1384, sapma 0 px; sayfa 3664→3600 px) | ok Soru geçmişi: scrollY 3846→3846 (be
D1d PASS (0 sn): Çalışma 700→Okuma sekmesi 0, Okuma 300→Çalışma sekmesi 0 (her ikisi ≤ 8 beklenir: sekme değişimi başa gider)
D2a PASS (71.7 sn): Kelime: 3.99 kelime/sn (beklenen 4.17), etkin zamanlayıcı ≤ 1
D2b PASS (0 sn): Çerçeve 0.68 adım/sn (taban 0.67), Paragraf 4.00 kelime/sn (beklenen 4.17), etkin zamanlayıcı ≤ 1
D2c PASS (0 sn): Çalışma Serbest 10 sn, 1 zamanlayıcı; Çalışma Pomodoro 10 sn, 1 zamanlayıcı; Soru kronometre 10 sn, 1 zamanlayıcı
D3 PASS (12.9 sn): tüm metinler test sorusu rengi ya da daha koyu, kontrast ≥ 7:1 (acik/kelime: 1 metin, en düşük kontrast 21; acik/cerceve: 4 metin, en d
D4a PASS (0.1 sn): 4 test geçti
D4b PASS (4.6 sn): Öneri hep 275 (13 adım)
D5 PASS (12.3 sn): 390/360 px, 4 ekran: alt 120 px içinde sabit eleman yok, footer.alt kaldırılmış
K2 PASS (0.2 sn): kapı/hedef son commit'i 585a8d0 ilk kod commit'inden 1d9ea85 önce, temiz
R1 PASS (577 sn): FAIL kümesi {H9, Q11, K5, NB4, NB5, NB6, E0, NB11, SD10, SD11} taban_fail'in alt kümesi (98 kapı)
Özet: 13 PASS, 0 FAIL → reports/gates-dz.md, reports/gates-dz.json
```

## gates.mjs
```
Özet: 88 PASS, 10 FAIL, 0 KESİLDİ → reports/gates.md, reports/gates.json
H9 FAIL (0.8 sn): çıkış kodu 1, 2 başarısız test
Q11 FAIL (11 sn): PASS olmayan eski kapı: H9 FAIL
K5 FAIL (0.2 sn): çıkış kodu 1, 1 başarısız test
K0 PASS (11.3 sn): 46 eski kapı PASS (H9, Q11 bilinen FAIL hariç) + 29 birim t
NB4 FAIL (23.3 sn): çıkış kodu 1, 4 FAIL satırı
NB5 FAIL (23.5 sn): çıkış kodu 1, 5 FAIL satırı
NB6 FAIL (6.6 sn): çıkış kodu 1, 1 FAIL satırı
E0 FAIL (11.1 sn): PASS olmayan eski kapı (1): K5 FAIL
NB11 FAIL (2.8 sn): çıkış kodu 1, 2 FAIL satırı
SD10 FAIL (7.7 sn): çıkış kodu 1, 1 FAIL satırı
SD11 FAIL (6.9 sn): çıkış kodu 1, 1 FAIL satırı
```

## birim
# tests 14
# pass 14
# fail 0
