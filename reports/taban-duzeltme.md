# Taban (main e52b975, düzeltmeden önce, 12-11)

88 PASS, 10 FAIL. Hedefte 8 FAIL yazıyordu; ölçümde K5 ve E0 de kırmızı (E0 = K5'in türevi). Kod değişmeden önce ölçüldü, taban listesine eklendi (sapma, IMPLEMENTATION.md).

```
H9 FAIL (0.7 sn): çıkış kodu 1, 2 başarısız test
Q11 FAIL (11.1 sn): PASS olmayan eski kapı: H9 FAIL
K5 FAIL (0.2 sn): çıkış kodu 1, 1 başarısız test
K0 PASS (11.5 sn): 46 eski kapı PASS (H9, Q11 bilinen FAIL hariç) + 29 birim test + ui-smoke 40/40 + hedef dondurma (hedefler-ab.json (5f3215c) ilk kanıttan (27632fd) önce, temiz)
NB4 FAIL (22.7 sn): çıkış kodu 1, 4 FAIL satırı
NB5 FAIL (23.2 sn): çıkış kodu 1, 5 FAIL satırı
NB6 FAIL (6.4 sn): çıkış kodu 1, 1 FAIL satırı
E0 FAIL (11.2 sn): PASS olmayan eski kapı (1): K5 FAIL
NB11 FAIL (3.1 sn): çıkış kodu 1, 2 FAIL satırı
SD10 FAIL (8 sn): çıkış kodu 1, 1 FAIL satırı
SD11 FAIL (7 sn): çıkış kodu 1, 1 FAIL satırı
Özet: 88 PASS, 10 FAIL, 0 KESİLDİ → reports/gates.md, reports/gates.json
done
```
