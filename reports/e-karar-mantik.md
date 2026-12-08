# Paket E mantık kararları (logic.js)

Kapı yanlış: yok. Yorum kararları (sözleşme belirsiz yerler):

- `testtenDeneme`: geçersiz girdide (sonuç nesnesi değil, bilinmeyen tür, geçersiz tarih/testId/soru sayısı, `dogrula` geçmeyen kayıt) `null` döner; sahte kayıt uydurulmaz. `not` = "Soru bankası testi" + ", N boş" + ", N soruda anahtar yok" (en çok 200 karakter). YDS'te `yanlis` 0.
- `denemeyeEkle`: geçersiz/yinelenen kayıtta durum olduğu gibi (aynı nesne) döner. Yeni kayda `guncel = Date.now()` ve durum `guncel`i ilerletilir (tombstone `silinen` karşılaştırması ve iki cihaz birleşimi için: damgasız kayıt silinen kaydın yeniden eklenmesinde kaybolurdu). Not: bu işlev saati okur (yalnız `denemeOnerisi` okumaz).
- `hataOzet`: `alan` = kaydın `sinav`'ı (ales|yds), bunların dışı ve sinav'sız kayıt atlanır. `nedenler` yalnız AÇIK kayıtların { neden: adet } dağılımı (toplamı `acik`); nedeni boş açık kayıt "Neden belirtilmemiş". `son` çözülenler dahil en yeni geçerli tarih (yoksa null). Görünen konu adı: satırdaki en sık yazılış (eşitte alfabetik ilk), sıradan bağımsız. Konu olmayan/metin olmayan `konu` = "Konu belirtilmemiş".
- `denemeSonuc`: `onceki` ve `fark` sayıdır (`onceki` önceki denemenin DEĞERİ, kayıt değil). Sayılar 2 ondalığa yuvarlanır. d listede yoksa listeye eklenmiş sayılır. Geçersiz d (bilinmeyen sinav, tarih/soru/doğru bozuk) `null`. Bozuk liste kayıtları atlanır. `hedefFark = hedef - deger` (aşılırsa negatif); ydsHedef/alesHedefNet sayı ve > 0 değilse null.
- `denemeOnerisi`: bg'den SONRA tarihli kayıtlar son deneme sayılmaz (saat kayması/yazım hatası "gun" negatif ve "kalan" 7'den büyük çıkarmasın); yalnız gelecek kayıt varsa `ilk`. `zamani-geldi`'de `kalan` 0 (gecikme sayısı gösterilmez). `ilk`'te sonTarih/gun/kalan null. Geçersiz bg: sonTarih verilir, gun/kalan null, durum `zamani-geldi` (engel yok).
- `hashCoz`: `rota` ham ad (çözülmez); `sekme` yalnız tam eşleşen sekme kimliği (`bugun, calis, soru, deneme, hata, kelime, konu, ayar`; büyük/küçük harf duyarlı), değilse `bugun`. `+` boşluk sayılmaz. Bozuk %-kodlu parametre atlanır (ham değer taşınmaz). `__proto__` vb. ad prototipi bozmaz. NOT: sekme kimlikleri logic.js'te `SEKME_ID` olarak app.js `SEKMELER` ile ayrı tutulur (app.js değişirse ikisi birlikte).
- `DENEME_ARALIK_GUN = 7` tek tanım, `Logic.DENEME_ARALIK_GUN` olarak açık.

Arayüz ajanına: `denemeyeEkle` sonrası `kaydet()` zaten çağrılır; ek damga gerekmez. `hataOzet(...).nedenler` düz nesne ({ neden: adet }).
