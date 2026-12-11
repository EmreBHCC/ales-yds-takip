# IMPLEMENTATION: Boşluk modu (dal `is-modu`)

Kaynak tasarım: vault `300-Projects/ales-yds-takip/Design.md` ("Sabit kısıtlar", "İş modu"). Bu dosya karar kaydı, sözleşme ve denetimdir.

## Amaç

Emre haftada 6 gün işte; boşlukları süresiz (3-15 dk) ve odaksız. Boşluk modu: tek dokunuşla açılan, tek ekranda tek madde gösteren, her cevabı o anda kaydeden, yarıda kalınca hiçbir şey kaybetmeyen akış. Ölçülen: kesintiye dayanıklılık (yarım akışta kayıp 0, çift kayıt 0) ve başlama sürtünmesi (uygulama açıkken ≤1 dokunuş).

## Pazarlık edilemez

1. Birim madde; her cevap anında kalıcı kayda yazılır.
2. Yeni kodda ağ/API/yapay zekâ yok (`sync.js` hariç).
3. Dikkat çekmez: bildirim, ses, titreşim, konfeti, kayan animasyon yok.
4. Sayaç saklanmaz, kayıtlardan türetilir.

## Dondurulan sabitler (`Logic.BOSLUK_SABIT`)

| Ad | Değer | Anlam |
| --- | --- | --- |
| `TABAN` | 3 | o gün seriyi korur |
| `HEDEF` | 10 | günlük hedef |
| `AYAR_MIN` / `AYAR_MAX` | 1 / 50 | taban/hedef aralığı |
| `DOKUNMA_PX` | 48 | en küçük dokunma hedefi |

Kapı testleri bu değerleri sabit yazar; kapı yeşile dönsün diye değiştirilmez.

## SÖZLEŞME (kod ve testin ortak dayanağı)

### Veri

- `durum.bosluk`: dizi, kayıt `{ id, tarih:'YYYY-MM-DD', t:<ms>, tur:'kart'|'hata', ref:<kart/hata id>, sonuc:'bildi'|'bilemedi'|'cozdu', guncel:<ms> }`. Her uygulanan cevap tam bir kayıt üretir; "Sonra" kayıt üretmez.
- `durum.ayar.bosluk`: `{ taban:3, hedef:10 }`. Eksikse varsayılan.
- Senkron: `bosluk`, `Logic.durumBirlestir` içindeki `DIZILER` ve `sync.js` `kanon` dizilerine eklenir (id ile birleşir, silme iz bırakır).
- Depolama anahtarı değişmez: `ales-yds-takip:v1`. Geçici "Sonra" listesi: `ales-yds-takip:bosluk-gecici` = `{ tarih, ertelenen:[id,...] }` (kayıt değil, senkronlanmaz, gün değişince boşalır).
- Sayaç saklanmaz: bugünün sayacı = `bosluk` içinde `tarih === bugün` olan kayıt sayısı.

### `logic.js` (saf; DOM yok; `Logic.*` olarak da `module.exports` olarak da)

- `BOSLUK_SABIT` yukarıdaki tablo.
- `bosluAyar(ham)` → `{ taban, hedef, uyarilar:[metin] }`. `ham = { taban, hedef }` (sayı ya da sayı metni). Geçerli: ikisi de tam sayı, 1..50, taban ≤ hedef. Geçersiz (boş, undefined, NaN, 0, negatif, ondalık, 50 üstü, taban>hedef) → ikisi de varsayılana (3/10) döner ve `uyarilar` boş olmayan metin içerir. Geçerliyse `uyarilar` boş dizi. İstisna fırlatmaz.
- `bosluKuyruk(durum, bg, ertelenen)` → `{ durum:'kart'|'hata'|'bitti', oge, sira, kalan, ekstra }`.
  - `sira`: sabit sıra. Önce vadesi gelmiş kartlar (`sonraki <= bg`, `sonraki` artan, eşitte `id`), sonra çözülmemiş hata maddeleri (`cozuldu` değil; `tarih` artan, eşitte `id`). `ertelenen` (id dizisi, isteğe bağlı) olan öğeler kendi grubunun sonuna, verilen sırayla gider. Öğe: `{ tur:'kart', id, kart }` ya da `{ tur:'hata', id, hata }`.
  - `oge` = `sira[0]` ya da `null`; `durum` = `oge`'nin türü, boşsa `'bitti'`; `kalan` = `sira.length`.
  - `ekstra`: "bitti" iken devam için öğeler: bugün cevaplanıp bilinmeyen (`son === bg` ve `kutu === 0`) kartlar. İstisna fırlatmaz; `kelime`/`hata`/`bosluk` eksikse boş sayılır.
- `bosluSayac(durum, bg)` → sayı (bugünkü kayıt sayısı).
- `bosluDurumu(durum, bg)` → `{ sayi, taban, hedef, tabanTamam, hedefTamam }` (`bosluAyar(durum.ayar.bosluk)` ile).
- `bosluCevapla(depo, oge, sonuc, bg, simdi)` → `{ uygulandi, kayit }`. `depo = { oku(): durum, yaz(durum): void }`.
  - Önce `depo.oku()`; öğe **hâlâ geçerliyse** (kart vadesi gelmiş / hata çözülmemiş) uygulanır; değilse `{ uygulandi:false }` ve `depo.yaz` çağrılmaz (çift dokunuş çift kayıt üretmez).
  - Kart: `kartCevapla(kart, sonuc==='bildi', bg)` mevcut Leitner işleviyle; hata: `cozuldu=true, cozulduTarih=bg, guncel=simdi`. Kayıt `bosluk`a eklenir.
  - **Tek yazım:** kart/hata değişimi ve `bosluk` kaydı aynı yeni `durum` nesnesinde, `depo.yaz` bir kez çağrılarak yazılır (yarım hâl olamaz). `depo.yaz` çağrılmadan dönülmez.
- `seri(calisma, bg, bosluk, taban)` ve `enUzunSeri(calisma, bosluk, taban)`: `bosluk`/`taban` isteğe bağlı (eski çağrılar aynı sonucu verir). Bir gün seriye sayılır: `calisma` kaydı `dk>0` **ya da** o günkü `bosluk` kayıt sayısı ≥ `taban`.
- `xpHesapla` değişmez. Boşluk cevabı XP'ye yalnız mevcut kurallarla, **bir kez** sayılır: bir kartı bilince kutu +1 → +3 XP, hata çözüldü → +8 XP (kayıtlardaki durumdan). `bosluk` kaydı tek başına XP vermez (çift sayım yok).
- `bosluk` kaydını silmek sayacı bir düşürür (sayaç kayıttan türer).

### Arayüz (kimlikler testin dayanağıdır)

- **Bugün**: `#ana`'nın en üstünde `<a id="bosluk-ac" href="#bosluk">` (≥64 px yüksek, büyük). Metni "Boşluk" ve "bugün N/M" içerir. Dokununca `#bosluk` (1 dokunuş).
- **Boşluk ekranı**: rota `#bosluk`; sekme çubuğuna eklenmez (yeni sekme yok). `<body>` `bosluk-modu` sınıfını alır; kapak, sekme çubuğu, böcekler, altlık gizli; `data-hareket="yok"`; konfeti/bildirim/animasyon yok; XP/seviye bildirimi bu rotada üretilmez (Bugün'e dönünce kalır).
  - `#bosluk-ekran` kök; öznitelikler `data-oge-tur="kart|hata|bitti"`, `data-oge-id`.
  - `#bosluk-sayac`: metin `bugün N/M` biçiminde (N sayaç, M hedef). Üstte tek satır; taban tamamsa yanına sessiz bir not (ör. "seri korundu"), animasyonsuz.
  - `#bosluk-cik`: her an görünür düğme; `#bugun`'e döner.
  - Kart: `#bosluk-on` (ön yüz metni), `#bosluk-goster` ("Göster"). Gösterilince `#bosluk-arka` (karşılık) ve `#bosluk-bildi` ("Biliyordum"), `#bosluk-bilmedi` ("Bilmiyordum"). "Göster" durumu kalıcı değildir: yenileyince aynı kart ön yüzle gelir.
  - Hata maddesi: `#bosluk-konu`, `#bosluk-not` görünür; `#bosluk-cozdum` ("Çözdüm"), `#bosluk-sonra` ("Sonra"; kayıtsız, yalnız geçici listeye ekler).
  - Bitti: `#bosluk-bitti` ("bugünlük tamam"); varsa `#bosluk-devam` ("Bugün bilemediklerimi tekrar et (N)") `ekstra` kuyruğunu açar. Boş/hata ekranı yok.
  - Tüm düğme/bağlantı/girdi ≥48×48 px, 360×640 ve 390×844'te yatay taşma yok; açık ve koyu temada okunur.
  - Hedef geçilince ceza/duraklama yok, akış sürer.
- **Ayarlar**: "Boşluk tabanı" ve "Boşluk hedefi" alanları (mevcut Hedefler formunda). Geçersiz giriş `Logic.bosluAyar` ile 3/10'a döner, uyarı gösterilir.
- Test kancası: `window.__takip.durum()` (var, salt okunur).

### PWA / çevrimdışı

- `manifest.webmanifest`, `sw.js`, kök kapsam. `app.js` `navigator.serviceWorker.register('sw.js')` (yalnız destek varsa, hata yutulur).
- `sw.js`: `var SURUM = '...'` satırı; önbellek adı `ales-yds-takip-` + SURUM; kurulumda çekirdek dosyalar `cache.addAll(new Request(url,{cache:'reload'}))` ile; etkinleşince adı `ales-yds-takip-` ile başlayıp güncel olmayan önbellekler silinir; istekler önbellekten (`caches.match`), önbellekte yoksa tarayıcı ağa gider. **`sw.js` içinde `fetch` çağrısı yoktur** (A5 kapısı ile uyum; ağ çekmeyi `cache.addAll` yapar).
- Bayatlık koruması: `sw.js` içinde `// ICERIK: <sha256>` satırı, önbelleğe alınan dosyaların özetidir; `node test/surum-guncelle.mjs` günceller; dosya değişip özet/sürüm güncellenmediyse B3 kapısı düşer.
- `manifest`: `start_url: "./#bosluk"` (ana ekran simgesi = tek dokunuşla Boşluk), `scope: "./"`, `display: standalone`, kısayol "Bugün" (`./#bugun`), simge SVG (ikili dosya girmez).

## PARÇA 2 SÖZLEŞMESİ: tanıdığın uygulamasından uyarlanan 3 fikir

Kaynak: vault bulgu belgesi (A7). Yalnız fikir/akış yeniden yazıldı; kod, görsel, metin varlığı alınmadı. Seçilen üç fikir (hepsi ölçüt 1-3'e uyar: kesintili+madde bazlı, AI/API/hesap yok, bağımlılıksız JS):

- **F3 "Emin değilim"**: kart cevabına üçüncü sonuç. `sonuc:'emin'`: kutu DEĞİŞMEZ, `son=bg`, `sonraki=bg+1`, `guncel` güncellenir (kart yarın yeniden gelir). Sayaca bir cevap olarak girer, kayıt üretir.
  - `Logic.kartEmin(kart, bg)` → yeni kart (saf). `bosluCevapla(..., 'emin', ...)` yalnız `tur:'kart'` için geçerli; hata için `uygulandi:false`.
  - Klasik biçimde "Göster"den sonra üç düğme: `#bosluk-bilmedi` "Bilmiyordum", `#bosluk-emin` "Emin değilim", `#bosluk-bildi` "Biliyordum". Hâlâ ≤2 dokunuş.
- **F1 dört şıklı anlam seçme**: kip `anlam`. Ekranda kartın `en`i ve 4 şık (`#bosluk-secenekler` içinde 4 `button.bosluk-secenek`; metin = Türkçe karşılık). Doğru şık kartın `tr`si + destedeki başka üç kartın `tr`si (farklı metin).
- **F2 cümleli boşluk doldurma**: kip `cumle`. Kartın mevcut isteğe bağlı `ornek` cümlesinde kelime `_____` olur; 4 şık (doğru `en` + `ornek`i olan üç başka kartın `en`i). Yeni veri alanı yok.
- Kip ayarı: `durum.ayar.bosluk.kip` = `'klasik'` (varsayılan) | `'anlam'` | `'cumle'`; Ayarlar'da "Boşluk kart biçimi" seçimi. Geçersiz değer `klasik`'e döner (`bosluAyar` çıktısına `kip` eklenir, uyarı üretir). Varsayılan klasik olduğu için çekirdek akış/kapılar değişmez.

### Ek `logic.js` API
- `kartKipi(durum, kart, kip, rnd)` → `null` (kip uygun değil: klasik, ya da şart sağlanmıyor) ya da `{ kip:'anlam'|'cumle', soru:<metin>, secenekler:[4 metin], dogru:<0..3> }`. Şartlar: anlam için destede (kart dahil) `tr` metni birbirinden farklı ≥4 kart; cumle için `ornek`i olan ve `ornek` içinde kartın `en` kelimesi bulunan ≥4 kart. `rnd`: 0≤x<1 döndüren işlev (varsayılan `Math.random`); aynı `rnd` aynı sonucu verir (test için). Şıklar benzersiz olur; istisna fırlatmaz.
- `cumleBosalt(ornek, en)` → boşaltılmış cümle ya da `null`. Büyük/küçük harf ve sözcük sonu ek farkına toleranslı (`enhance` → `enhanced`, `enhances` içindeki gövde boşaltılır; sözcüğün tamamı `_____` olur), bulunamazsa `null`.
- `kartEmin(kart, bg)` yukarıda.
- Şıklı kipte şık seçimi = cevap: doğruysa `bosluCevapla(...,'bildi')`, yanlışsa `'bilemedi'`; **seçildiği anda tek yazımla kaydedilir**. Ardından geri bildirim durumu (animasyonsuz, sakin): `#bosluk-geribildirim` doğru/yanlış ve doğru cevabı yazar, `#bosluk-sonraki` ("Sonraki") ile sıradaki öğeye geçilir (≤2 dokunuş). Geri bildirim sayfa yenilenince kaybolur (kayıt zaten yazıldı, sıradaki öğe gelir).
- Kip uygun değilse (kart şartı sağlamıyorsa) o kart klasik biçimle gösterilir; Ayarlar'da nedeni tek satır yazılır.
- Kapılar: P1 (`gate-p1-emin`), P2 (`gate-p2-anlam-siklari`), P3 (`gate-p3-cumle-bosluk`), P4 (`gate-p4-ui.mjs`, gerçek Chrome: üç özellik 390×844'te çalışır, ≥48 px, kayıt, taşma 0).

## Kapılar

Bölüm "Denetim"de tablo. Kodu yazan ajan `test/gate-*` ve `test/gates.mjs` dosyalarını değiştirmez (ölçen ≠ üreten).

## Karar kaydı

(Yeni kararlar aşağıya, gerekçesiyle eklenir.)

- **K1 Dal ve commit:** `main`'e dokunulmaz; dal `is-modu`. Commit kimliği Emre + GitHub noreply (repo-yerel `user.email` bu dal için noreply'e ayarlandı; global gmail adresi repoya girmez).
- **K2 Kayıt şeması:** Cevaplar yeni `bosluk` dizisinde; kart/hata durumu mevcut alanlarda. Sayaç ve seri kayıttan türer. Çünkü senkron/silme tutarlılığı buna bağlı.
- **K3 Tek yazım:** kart değişimi + `bosluk` kaydı tek `localStorage` yazımıyla (tek JSON). Çünkü yarım cevap kaydı olmamalı.
- **K4 Kuyruk durumsuz:** sıra `durum`dan türer; cevaplanan öğe vadeden çıktığı için aynı öğe tekrar gelmez, yarıda kesilen öğe aynen geri gelir. Yalnız "Sonra" geçici anahtarda tutulur.
- **K5 XP:** `bosluk` kaydı XP vermez; cevabın etkisi (kutu/çözüldü) mevcut kuralla bir kez sayılır. Seri: o gün `bosluk` sayısı ≥ taban ise gün sayılır.
- **K6 SW'de `fetch` yok:** A5 kapısıyla uyum için; önbellekten servis + `cache.addAll`. Güncelleme bir açılış gecikmelidir (yeni sürüm arka planda kurulur, sonraki açılışta görünür); karşılığı bayatlık özet kapısı.
- **K7 Ana ekran kısayolu:** `start_url` `#bosluk`. İş günü simgeden tek dokunuş; Ayarlar/Bugün'e "Çık" ile geçilir. Emre istemezse tek satır.
- **K8 Simge:** yalnız SVG; PNG üretilmedi (ikili dosya girmesin). Kurulabilirlik ölçütü tarayıcıya göre değişebilir; "ana ekrana ekle" kısayolu her durumda çalışır.
- **K9 Ekstra öğesi (sapma):** `bosluKuyruk().ekstra` öğeleri `ekstra:true` ve `onceki` (öğe kurulduğundaki bugünkü kayıt sayısı) taşır. Neden: "bilemedi" kartı `sonraki=bg+1` olduğu için normal vade kuralıyla "bugün bilemediklerimi tekrar et" akışı hiç cevaplanamazdı; `onceki` aynı ekstra öğeye çift dokunuşu da engeller. UI öğeyi `bosluCevapla`ya aynen verir.
- **K10 SW kaydı index.html'de:** kayıt app.js sonunda değil, `index.html`de satır içi (`load` olayında). Neden: app.js başlangıcında bir istisna olursa sondaki kayıt hiç çalışmaz.
- **K11 Çift tık koruması (UI):** yeni çizimden sonraki 600 ms içinde gelen `detail>1` tıklama yok sayılır. Asıl çift kayıt koruması `bosluCevapla`nın `uygulandi:false` dönmesidir; bu, ekran "bugünlük tamam"a dönerken ikinci tıklamanın `#bosluk-devam`a düşmesini önler (B4 senaryosu).
- **K12 Kip varsayılanı klasik:** anlam/cümle şıkları Ayarlar'dan seçilir; varsayılan klasik kalır ki çekirdek akış ve kapılar değişmesin. Kart şartı sağlamıyorsa o kart klasik gösterilir.
- **K13 "Sonra":** tek madde kalsa da görünür ve etkisizdir (aynı madde yeniden gelir); sözleşme kısıtlamıyor, gizlenmedi.
- **K14 XP:** `bosluk` kaydı XP vermez (K5). Kart "Emin değilim" kutuyu değiştirmediği için XP de değiştirmez; "Biliyordum" kutu +1 ile mevcut +3 XP'yi bir kez verir.
- **K15 Kapı tasarımı:** testler ayrı bir alt ajan tarafından, kod yazılmadan önce yazıldı (taban koşusu 4 PASS / 12 FAIL: reports/denemeler.md); kodu yazan ajanlar `test/gate-*` dosyalarına dokunmadı. Ek kapılar P1-P4 (Parça 2) bu iş için eklendi.
- **K16 Bayatlık özeti:** `sw.js` içindeki `// ICERIK:` satırı, çekirdek dosyaların (index.html, style.css, app.js, logic.js, sync.js, firebase-config.js, manifest, simge, yazı tipleri) sha256'sıdır. Bu dosyalardan biri değişince commit'ten önce `node test/surum-guncelle.mjs` gerekir, yoksa B3 düşer. Bilinçli bir sürtünmedir: eski önbellekte bayat uygulama kalmasın.

## Denetim

**Durum: teslim edildi, U1 açık** (bitti denmez: aracın fiilen kullanıldığını Emre ispatlar).

- Komut: `node test/gates.mjs` (tek komut; `reports/gates.json`, `reports/gates.md`, ham çıktı `reports/gates.ham/`).
- Tarih: 2026-12-02. Kapıların koştuğu commit: `051fe2d` (kod `39c0ab7`'den beri değişmedi; sonrası yalnız README/IMPLEMENTATION/rapor).
- Sonuç: **16 PASS, 0 FAIL, 0 SKIP, 0 KESİLDİ.** Tam koşu bütçesi: 3/10 (taban koşusu kod yokken 4 PASS / 12 FAIL; ara koşu 16/16; son koşu 16/16). Duvar saati: ~1 sa 30 dk.

| Kod | Kapı | Sonuç | Kanıt |
| --- | --- | --- | --- |
| A1 | her cevap anında kalıcı, tek yazım | PASS (13) | `reports/gates.ham/A1.txt` |
| A2 | sabit kuyruk, boşsa "bitti" | PASS (13) | `reports/gates.ham/A2.txt` |
| A3 | sayaç/XP/seri kayıttan türer | PASS (17) | `reports/gates.ham/A3.txt` |
| A4 | geçersiz taban/hedef 3/10'a döner + uyarı | PASS (8) | `reports/gates.ham/A4.txt` |
| A5 | yeni kodda ağ çağrısı yok | PASS (5) | `reports/gates.ham/A5.txt` |
| A6 | mevcut testler (29 birim + 40 Chrome) | PASS | `reports/gates.ham/A6.txt` |
| A7 | bulgu belgesi (vault), `uyarla` ≤3 | PASS (5) | `reports/gates.ham/A7.txt` |
| A8 | depoda ikili/çözümlenmiş kaynak/kişi adı yok | PASS (5) | `reports/gates.ham/A8.txt` |
| B1 | Emre'nin cümlesi (gerçek Chrome) | PASS (34) | `reports/gates.ham/B1.txt` |
| B2 | taşma 0, ≥48 px, hareketsiz, koyu tema, kontrast | PASS (135) | `reports/gates.ham/B2.txt` |
| B3 | çevrimdışı, sürüm anahtarı, bayatlık özeti | PASS (25) | `reports/gates.ham/B3.txt` |
| B4 | yarıda kesinti: aynı kart, yarım/çift kayıt 0 | PASS (17) | `reports/gates.ham/B4.txt` |
| P1 | Emin değilim | PASS (12) | `reports/gates.ham/P1.txt` |
| P2 | anlam şıkları + kip ayarı | PASS (13) | `reports/gates.ham/P2.txt` |
| P3 | cümleli boşluk | PASS (14) | `reports/gates.ham/P3.txt` |
| P4 | Parça 2 arayüzü (gerçek Chrome) | PASS (50) | `reports/gates.ham/P4.txt` |

Vitrinler (gerçek headless Chrome, 360×640 ve 390×844): `reports/vitrin-1-3dk.txt`, `reports/vitrin-2-12dk.txt`, `reports/vitrin-3-yarida-kesilen.txt`: üçü PASS. Ekran görüntüleri depoya konmadı (ikili).

### Açık / sınır listesi

1. **U1 açık:** Emre iş yerinde en az bir gün Boşluk modunu kullanmadı (henüz kullanılmadı). Makineyle geçilemez; Emre söyleyene kadar açık.
2. **Kesinti kapsamı:** testler yalnız sekme kapanma/yenileme anını kapsar. Kilitlenen ekran, tarayıcının arka planda öldürülmesi, depolama kotası dolması, bellek baskısı kapsam dışıdır. Cevap tek `localStorage` yazımıdır; yazım başarısız olursa mevcut "tarayıcı kayıt tutmuyor" uyarısı çıkar, cevap kaybı o durumda mümkündür.
3. **Gerçek cihaz yok:** her şey headless Chrome'da sınandı. Gerçek Android/iOS tarayıcısında service worker, "ana ekrana ekle" ve `start_url` davranışı doğrulanmadı. Simge yalnız SVG (K8); kurulabilirlik ölçütü tarayıcıya göre değişebilir.
4. **Güncelleme bir açılış gecikmeli** (K6): yeni sürüm arka planda kurulur, sonraki açılışta görünür. Bayatlık özeti kapısı (K16) yalnız "değişti ama sürüm güncellenmedi" durumunu yakalar.
5. **Dark Reader** (Emre'nin tarayıcısında açık) emüle edilmedi; yalnız `prefers-color-scheme: dark` ve `prefers-reduced-motion: reduce` sınandı. `index.html` zaten `darkreader-lock` taşır.
6. **Yanlış dokunuşu geri alma yok:** "Biliyordum" yanlışlıkla basılırsa kart ilerler; kaydı silmek için arayüz yok (mantık `bosluk` kaydı silmeyi destekler). Hızlı tek-soru kaydı, hatırlatıcı bildirim, soru bankası kapsam dışı (şema engellemez).
7. **İçerik yok:** kelime ve hata maddesi seed edilmedi (Emre'nin işi). Kart/hata yoksa Boşluk "bugünlük tamam" gösterir. Şıklı kipler için ≥4 kart (anlam) ve ≥4 örnek cümleli kart (cümle) gerekir.
8. **Parça 2 sınırı:** bulgular statik incelemedir (ekran davranışı kanıtlanmadı); uyarlanan üç fikir kendi akışımla yeniden yazıldı, kaynak uygulamanın Leitner davranışı doğrulanmadı. Şıklı kiplerin gerçek kullanımda işe yarayıp yaramadığı bilinmiyor; bu yüzden varsayılan klasik.
9. **Senkron:** `bosluk` dizisi birleştirmeye eklendi ve birim testli (A3); gerçek Firebase ile iki cihaz hâlâ sınanmadı (önceki açık).
10. **Bayat uygulama riski kalan kısmı:** `sw.js` ICERIK satırını yalnız `node test/surum-guncelle.mjs` günceller; çekirdek dosya değiştirip aracı çalıştırmadan push etmek B3'te yakalanır, ama kapı koşulmadan push edilirse bayat kalır.

### Emre için iki komut (ben çalıştırmadım)

```
git checkout main && git merge is-modu
git push
```


---

# IMPLEMENTATION: Kelime havuzu (dal `kelime-havuzu`, `main` 4781974'ten)

Kaynak: vault `300-Projects/ales-yds-takip/goal-prompt-kelime-havuzu.txt` ve Design.md "Kelime havuzu". Yukarıdaki Boşluk modu bölümlerine dokunulmaz. Bu bölüm karar kaydı, sözleşme ve denetimdir.

## Amaç ve ölçülen iki şey

Emre YDS için 6.850 kelimelik listeyi (`ingilizce - türkçe`, satır başına bir kelime) uygulamaya yükleyecek; ama kart olarak değil: yüklenenler **bekleme havuzunda** durur, uygulama günde birkaç kelimeyi kota+eşikle kendisi kart yapar. Ölçülen: (1) hiçbir yükleme Bugün/Boşluk sırasını kotanın üstüne çıkarmaz; (2) 6.850 kelimelik durum Firestore 1 MiB belge sınırını aşıp senkronu bozmaz.

## Pazarlık edilemez

1. Liste içeriği repoda ve uygulamada gömülü değildir (Nation BNC/COCA kişisel kullanım, NGSL/NAWL CC BY-SA; repo public). Testler yalnız programla üretilmiş sentetik veri kullanır.
2. Havuz kart değildir: `durum.kelime`ye, Boşluk kuyruğuna, "Tüm kelimeler"e, XP ve rozet sayımına girmez. Kart yalnız kota yoluyla, `giris` tarihiyle doğar.
3. Alma kayıttan türer, idempotenttir: bugünkü kota kullanımı = bugün `giris` tarihi taşıyan kart sayısı; **ayrı sayaç saklanmaz**.
4. Senkron belgesi < 1 MiB: hedef durum (6.850 havuz + 800 kart + 1.500 Boşluk kaydı + 500 çalışma kaydı) `JSON.stringify` ≤ 800.000 bayt (UTF-8). Yöntem: **sıkı saklama** (havuz öğesi nesne değil tek metin).
5. Ağ/API/yapay zekâ çağrısı yok (mevcut `sync.js` hariç). Dosya okuma yereldir (`File.text()`/FileReader).

## Dondurulan sabitler (`Logic.HAVUZ_SABIT`, `Object.freeze`)

| Ad | Değer | Anlam |
| --- | --- | --- |
| `KOTA` | 10 | günlük yeni kelime (varsayılan) |
| `KOTA_MIN` / `KOTA_MAX` | 0 / 50 | kota aralığı (0 = duraklat) |
| `ESIK` | 40 | tekrar eşiği (varsayılan) |
| `ESIK_MIN` / `ESIK_MAX` | 1 / 500 | eşik aralığı |
| `SENKRON_UST_BAYT` | 800000 | hedef durum için JSON üst sınırı (UTF-8 bayt) |
| `DOKUNMA_PX` | 48 | en küçük dokunma hedefi |
| `ILK_CIZIM_MS` | 1000 | Kelime ekranı ilk çizim üst sınırı |

KOTA 10 / ESİK 40 Sky önerisidir, Emre onayı yok; Ayarlar'da değişir. Kapı testleri değerleri sabit yazar; kapı yeşile dönsün diye değiştirilmez.

## SÖZLEŞME

### Veri (durum şeması; `v` 1 kalır)

- `durum.havuz`: **grup dizisi**. Grup = bir yükleme eylemi: `{ id, t, o, iptal? }`.
  - `id`: `t`'nin 36'lık tabanda metni (`t.toString(36)`); aynı ms'de ikinci yükleme için `t` bir artırılır, `id` benzersiz kalır.
  - `t`: yükleme zamanı (ms). Grup dizisi `(t, id)` artan sıradadır (= içe aktarma sırası).
  - `o`: dizi, öğe = **tek metin** `en + "\t" + tr` (sekme ilk ayraçtır; `tr` içindeki sekme boşluğa çevrilir). İngilizce kısım bir dosyada/yüklemede içe aktarma sırasındadır.
  - `iptal: true`: grup geri alındı/boşaltıldı; `o` boş dizi; grup iskeleti senkronda kalır (diğer cihaz öğeleri geri getirmesin diye). Alınmayı bekleyen öğesi kalmamış (`o` boş) ama iptal edilmemiş grup silinmez, boş kalır (son yükleme = son grup).
- `durum.ayar.havuz`: `{ kota: 10, esik: 40 }`. Eksikse varsayılan.
- Kartta yeni isteğe bağlı alan `giris: 'YYYY-MM-DD'` (kartın havuzdan alındığı gün). Toplu ekle / tekli ekle kartları `giris` taşımaz.
- Havuzdan doğan kart: `{ id: 'h-' + anahtar, en, tr, ornek: '', kutu: 0, sonraki: bg, giris: bg, guncel: simdi }`. **Kimlik belirlidir** (aynı kelime her cihazda aynı kimliği alır; iki cihaz aynı kelimeyi alsa birleşince tek kart olur; kart silinince mezar taşı havuz öğesini de bastırır).
- **Anahtar** `havuzAnahtar(en)` = `en.trim().toLowerCase()`. Yinelenen denetimi bu anahtarla yapılır.
- Saklanan **sayaç yok**: durumda `havuz`, `ayar.havuz` ve kartta `giris` dışında yeni anahtar eklenmez.
- Depolama anahtarı değişmez (`ales-yds-takip:v1`). Havuzsuz eski durum/yedek `durumDogrula`'dan geçer; eksik `havuz` = boş dizi.

### `logic.js` (saf; DOM yok; `Logic.*` ve `module.exports`)

- `HAVUZ_SABIT`: yukarıdaki tablo.
- `havuzAnahtar(en)` → metin (bozuk girdide `''`).
- `havuzAyar(ham)` → `{ kota, esik, uyarilar:[metin] }`. `ham = { kota, esik }` (sayı ya da sayı metni). Alanlar **bağımsız** doğrulanır: geçerli = tam sayı ve aralıkta (`KOTA` 0..50, `ESIK` 1..500). Geçersiz (boş, undefined, null, NaN, "abc", negatif, ondalık, aralık dışı) alan kendi varsayılanına (10 / 40) döner ve `uyarilar`a o alan için bir metin eklenir; geçerli alan korunur. `ham` nesne değilse ya da ikisi de yoksa ikisi varsayılan + bir "eksik" uyarısı. Geçerliyse `uyarilar` boş dizi. `kota: 0` geçerlidir. İstisna fırlatmaz.
- `havuzDogrula(ham)` → geçerli havuz dizisi. Dizi değilse `[]`; grubu `{id,t,o}` biçiminde olmayanı, `o` içinde sekmesiz/boş-`en` metin olmayanı ayıklar; `iptal` grupta `o` boşaltılır; `(t,id)` sırasına koyar; aynı `id`li gruplarda `o` birleştirilmez (ilki kalır). İstisna fırlatmaz.
- `havuzSayisi(durum)` → iptal edilmemiş gruplardaki toplam öğe sayısı.
- `havuzYukle(durum, metin, simdi)` → `{ durum, rapor }`. `kelimeAyikla(metin)` ile ayrıştırır (yeni biçim yok). Ek geçersizlik: `en` > 80 ya da `tr` > 120 karakter → geçersiz. Her satır için: geçersiz → `gecersiz`; anahtar mevcut bir **kartın** `en` anahtarında, havuzdaki bir öğede ya da bu yüklemede daha önce görülmüşse → `yinelenen`; değilse yeni grubun `o`suna sırayla eklenir. `rapor = { satir, eklendi, yinelenen, gecersiz, grup }`; `satir = eklendi + yinelenen + gecersiz` (boş satırlar sayılmaz), `grup` yeni grubun kimliği ya da `null`. `eklendi === 0` ise durum **değişmez** (aynı nesne), grup oluşmaz. Aynı metni ikinci kez yüklemek 0 ekler. Yeni grup `havuz` dizisinin sonuna girer; `durum.guncel = max(durum.guncel, simdi)`. Girdi `durum` değişmez (yeni nesne döner).
- `havuzAl(durum, bg, simdi)` → `{ durum, alinan, neden, kullanilan, bekleyen }`. Saf; girdi değişmez. Kurallar:
  - `ayar = havuzAyar(durum.ayar.havuz)`; `kullanilan` = `kelime` içinde `giris === bg` olan kart sayısı; `bekleyen` = `sonraki <= bg` **ve** `giris !== bg` olan kart sayısı.
  - `kota === 0` → `neden:'duraklat'`, alma yok. Yoksa `bekleyen > esik` → `neden:'esik'`, alma yok. Yoksa `hak = max(0, kota − kullanilan)`; `hak === 0` → `neden:'dolu'`. Havuz boşsa `neden:'bos'`. Aksi halde havuzun başından (grup sırası, grup içi sıra) `min(hak, havuzSayisi)` öğe alınır, `neden:'alindi'`; `alinan` = alınan sayısı.
  - Alınan öğe havuzdan düşer; kart yukarıdaki biçimle `kelime` sonuna eklenir. Tüm öğeleri tükenen grup boş `o` ile kalır (silinmez). Kelime zaten bir kartın `en` anahtarındaysa (tutarsızlık) havuzdan sessizce düşer, kart üretilmez, `alinan`a sayılmaz.
  - **Telafi yok**: ara verilen günler kotayı biriktirmez. **İdempotent**: aynı `bg` için art arda çağrı kart sayısını `kota`yı geçirmez ve ikinci çağrı `alinan: 0` döner. `alinan === 0` iken dönen `durum` girdiyle aynı nesnedir.
  - `durum.guncel = max(durum.guncel, simdi)` yalnız bir şey alınınca.
- `havuzKota(durum, bg)` → `{ kullanilan, kota, esik, bekleyen, havuz, neden }` (salt okunur özet; `neden` yukarıdaki gibi ama alma yapmaz: `'duraklat' | 'esik' | 'dolu' | 'bos' | 'alinabilir'`).
- `havuzGeriAl(durum, simdi)` → `{ durum, silinen }`. `iptal` olmayan en son gruba (t, id) bakar; o grubun hâlâ bekleyen öğelerini siler (`silinen` = sayı), grubu `iptal: true, o: []` yapar. İptal olmayan grup yoksa değişiklik yok, `silinen: 0`. Alınmış kartlara, başka gruplara dokunmaz; `kelime` dizisi aynı kalır.
- `havuzBosalt(durum, simdi)` → `{ durum, silinen }`: tüm grupları `iptal: true, o: []` yapar. Kartlara dokunmaz.
- `havuzTahmin(durum, bg)` → `{ gun, sinavAd, sinavGun }` ya da `null`. `kota` 0 ya da havuz boşsa `null`; `gun = ceil(havuzSayisi / kota)`; sınav = `ayar.tarihler` içinde adı `YDS` ile başlayan ve tarihi bg'den önce olmayan en yakın; yoksa `takvimTur === 'yds'` en yakın; yoksa `null`; `sinavGun = gunFarki(bg, tarih)`.
- `durumBoyutu(durum)` → `JSON.stringify(durum)`'un UTF-8 bayt sayısı.
- `dosyaSirala(dosyalar)` → `[{ad, metin}]` yeni dizi, `ad`a göre sıralı (büyük/küçük harf duyarsız, sayılar doğal: `A2` < `A10`, `A01` < `B01`).
- `durumBirlestir` genişler (havuzu birleştirir, yukarıdaki kurallarla; eksik `havuz` = `[]`):
  - Gruplar `id` ile eşlenir. İki taraftan biri `iptal`se birleşik grup `iptal`, `o` boş. Değilse `o` = iki listeden **uzun olan** (biri öbürünün son-parçası/sonekidir: alma yalnız baştan olur). Biri öbürünün soneki değilse: uzun olan + diğerinden olmayanlar (anahtara göre sıralı). Uzunluk eşitse metin sırasıyla küçük olan; sonuç taraflardan bağımsızdır (değişmeli).
  - Sonra her öğe **bastırılır** eğer: anahtarı birleşik `kelime` kartlarından birinin `en` anahtarındaysa; ya da `silinen['h-' + anahtar] >= grup.t` ise (o kelimenin kartı silindi ve bu yükleme ondan önceydi).
  - Çıkan grup dizisi `(t, id)` sıralıdır; boş `o`lu ve iptal olmayan gruplar korunur.
  - Eski durum (havuzsuz) ile yeni durum birleşince yeninin havuzu aynen kalır.

### `sync.js`

- `kanon` dizi listesine dokunmaz (grup dizisi zaten belirli sırada). `it()` yazımdan önce `Logic.durumBoyutu(d)` > 1.000.000 ise yazmaz, `ayarla('hata', 'Veri 1 MiB bulut sınırını aştı: senkron durdu. Havuzu boşaltıp ya da eski kayıtları silip dene.')` der. (Gerçek Firestore sınırı belge başına ~1 MiB; 1.000.000 güvenli payla.)

### Arayüz (kimlikler testin dayanağıdır)

Kelime ekranında "Toplu ekle"nin üstünde `<section id="havuz" class="kart">` (başlık "Kelime havuzu"):

- `#havuz-durum`: tek satır. Metin kalıbı `Havuz: {N} bekliyor · bugün {K}/{KOTA} alındı` (N binlik ayracı nokta: `3.512`; K = bugünkü `giris` sayısı). Kota 0 ise `Havuz: {N} bekliyor · duraklatıldı`. Havuz boşsa `Havuz: boş · bugün {K}/{KOTA} alındı`.
- `#havuz-neden` (yalnız `havuzKota().neden === 'esik'` iken içi dolu, yoksa boş/gizli): `tekrarlar birikti, yeni kelime beklemede`.
- `#havuz-ornek`: yalnız ilk 5 kelimenin **İngilizce** kısmı, virgülle (`Sıradaki: a, b, c`). Havuz içeriği başka hiçbir yerde DOM'a basılmaz.
- `#havuz-tahmin` (kesilebilir): `bu hızla havuz {N} günde biter; sınava {M} gün var` (yargılayıcı dil yok).
- `#havuz-dosya`: `input[type=file]` (`accept=".txt,text/plain"`, `multiple`, `hidden`), `#havuz-dosya-sec` ("Dosya seç", ≥48 px) bunu açar. Dosyalar `Logic.dosyaSirala` ile ad sırasına dizilir, metinleri `\n` ile birleştirilir ve **tek yükleme (tek grup)** olur; `change` olayında kendiliğinden yüklenir. Dosya `File.text()`/FileReader ile yerel okunur.
- `#havuz-metin` (`textarea`) + `#havuz-yukle` ("Havuza ekle") aynı yolu kullanır; başarıdan sonra textarea boşalır.
- `#havuz-sonuc` (`role=status`): `{satir} satır: {eklendi} eklendi, {yinelenen} yinelenen, {gecersiz} geçersiz`. Yükleme hemen ardından `havuzAl` çalışır (tek yazım); satırın sonuna alınan varsa `· {alinan} kart bugüne alındı` eklenir.
- `#havuz-geri` ("Son yüklemeyi geri al"), `#havuz-bosalt` ("Havuzu boşalt", `confirm` ister). Sonuç `#havuz-sonuc`a yazılır (`{n} bekleyen kelime geri alındı`). Çalışılmış kart hiçbir yoldan silinmez.
- Tüm düğme/girdi ≥ 48×48 px; 360×640 ve 390×844'te yatay taşma yok; koyu temada okunur; animasyon yok.
- Ayarlar'da Hedefler formunda: `#havuz-kota` ("Günlük yeni kelime"), `#havuz-esik` ("Tekrar eşiği"); geçersiz giriş `havuzAyar` ile varsayılana döner, uyarı `#havuz-ayar-uyari` (role=status) içinde görünür, kullanıcı kilitlenmez.
- Kelime ekranı: `durumBoyutu` > 800.000 ise `#havuz-boyut` uyarısı ("Veri {X} KB: bulut senkronu 1 MiB sınırına yaklaştı").
- Alma tetikleri (her biri **tek** `kaydet()`): uygulama açılışı (ilk `ciz`den önce), yükleme sonrası, gün değişimi (`visibilitychange`→görünür, `focus`, `pageshow` ve 60 sn aralık, hepsi `L.bugun()` ile). Bir şey alınınca `kartOturum.kuyruk = null` ve (odaktaki girdi yoksa) `yenile()`.
- "Tüm veriyi sil": mevcut grupların iskeletleri `iptal: true, o: []` olarak yeni duruma taşınır (diğer cihaz havuzu geri getirmesin).
- Test kancası: mevcut `window.__takip.durum()`.

### Yapma ama şema engellemesin

Günün içinde "şimdi birkaç tane daha ver" düğmesi, havuzdan tek tek seçip çıkarma, kelime başına örnek cümleyi toplu doldurma.

## Kapılar

Kodu yazan ajan `test/gate-*`, `test/gates.mjs`, `test/chrome-yardimci.mjs`, `test/vitrin-havuz.mjs` dosyalarını değiştirmez (ölçen ≠ üreten). Kodlar: A katmanı H1-H10 (`gate-h1-yinelenen` … `gate-h9-depo-temiz`, H10 = regresyon), B katmanı HB1-HB4 (`gate-hb1-cumle.mjs` …). Ayrıntı goal-prompt "DENETİM — KAPILAR".

## Karar kaydı (Kelime havuzu)

- **HK1 Dal ve kimlik:** dal `kelime-havuzu`, `main` 4781974'ten; commit kimliği Emre + GitHub noreply (repo-yerel `user.email` noreply); `main`'e birleştirme Emre'nin.
- **HK2 Havuz grup dizisi ve tek metin öğe:** nesne yerine `en\ttr` metni. Neden: hedef durum 800.000 bayt sınırında kalsın (6.850 nesne ~550 KB olurdu; tek metin ~35 bayt/öğe). Kimlik/zaman öğe başına değil grup başına saklanır.
- **HK3 Belirli kart kimliği `h-<anahtar>`:** neden: iki cihaz aynı kelimeyi alırsa birleşince tek kart; kart silinince mezar taşı havuz öğesini bastırır; saklanan sayaç gerekmez (idempotentlik ve çift kart koruması).
- **HK4 Grup iptali iskelet olarak kalır:** neden: "geri al/boşalt" senkronda öbür cihazdan öğeleri geri getirmesin; iskelet ~50 bayt.
- **HK5 Ayar alanları bağımsız doğrulanır:** Boşluk'taki "ikisi birden varsayılan"dan sapma; neden: geçerli kotayı geçersiz eşik yüzünden kaybetmemek (kullanıcı kilitlenmez, ceza yok).
- **HK6 Mezar taşı kuralı `silinen['h-'+anahtar] >= grup.t`:** neden: kartı silinen kelimeyi sonradan yeniden yüklemek mümkün kalsın (yeni grup daha geç), eski yüklemeden havuz yoluyla geri gelmesin.
- **HK7 Boyut koruması iki katmanlı:** sıkı saklama (hedef ≤ 800.000) + `it()`'te 1.000.000 bayt üstünde yazmama ve ekranda açık uyarı. Gerçek Firestore reddi sınanamaz (kimlik bilgisi yok).


## Denetim (Kelime havuzu)

Komut: `node test/gates.mjs`. Tarih: 2026-12-03. Kod commit'i: `b576002` (dal `kelime-havuzu`, `main` 4781974'ten). Sonuç: **30 PASS, 0 FAIL, 0 KESİLDİ** (A1-A8, B1-B4, P1-P4, H1-H10, HB1-HB4). Kanıt: `reports/gates.md`, `reports/gates.json`, ham çıktı `reports/gates.ham/<kod>.txt`. Ek: `node --test test/logic.test.js test/v2.test.js test/rpg.test.js` 29/29, `node test/ui-smoke.mjs` 40/40. Kapı bütçesi: bu hedefte 1 tam koşu (limit 10, bütçe Boşluk modundan bağımsız yeniden başladı); kapı testleri kodlama aşamasında değişmedi.

| Kapı | Ne ölçer | Sonuç |
| --- | --- | --- |
| H1 | yinelenen denetimi, sayılar, aynı metin 2. kez 0 ekler | PASS (9) |
| H2 | havuz kart değil (kelime, kuyruk, XP, rozet etkilenmez) | PASS (5) |
| H3 | kota ve idempotentlik, ayrı sayaç yok | PASS (9) |
| H4 | eşik sınırı, telafi yok | PASS (10) |
| H5 | alma sırası ve kart alanları | PASS (11) |
| H6 | ayar doğrulama, kullanıcı kilitlenmez | PASS (9) |
| H7 | geri alma güvenliği, çalışılmış kart silinmez | PASS (11) |
| H8 | senkron: boyut ≤ 800.000, iki cihaz birleştirme, eski durum, `it()` 1.000.000 bayt koruması | PASS (17) |
| H9 | depo temiz, ağ yok | PASS (7) |
| H10 | eski 16 kapının hepsi PASS (koşucuda türetilir) | PASS |
| HB1 | Emre cümlesi, gerçek headless Chrome, Date taklidi | PASS (24 kontrol) |
| HB2 | yapıştırma = çoklu dosya, sıra dosya adı | PASS (12) |
| HB3 | 360/390 taşma 0, dokunma ≥48 px, koyu tema + azaltılmış hareket, ilk çizim ≤1000 ms | PASS (55) |
| HB4 | çevrimdışı yükleme ve alma | PASS (16) |

Vitrinler (`node test/vitrin-havuz.mjs`, 360×640 ve 390×844): `reports/vitrin-havuz-1.txt` (250 satır: havuz 240, kart 10, Boşluk 10), `-2.txt` (6.850 satır, 29 dosya ters sırayla seçildi; Bugün ve Boşluk sırası 10; ilk çizim ~46 ms; durum 338.146 bayt), `-3.txt` (üç gün ara: kota 10, 30 değil; bekleyen 41 iken 0, 40'a inince kalan kota). Ayrıca 360×640 açık ve koyu temada ekran görüntüsüne bakıldı: okunur, taşma yok.

### Karar kaydı eki

- **HK8 Boşalt düğmesi `.tehlike` değil `button.havuz-tehlike`:** referans denemesinde mevcut `.tehlike` koyu temada kontrastı 4,46 (<4,5) verdi; yeni sınıf ~5,6. Mevcut sınıf değişmedi.
- **HK9 Kotadan yemeyen tutarsız öğe:** zaten kart olan kelime havuzdan düşer ama kotadan sayılmaz (aksi halde ikinci çağrı `alinan > 0` döner, idempotentlik bozulurdu). Yalnız tutarsız öğe kaldıysa durum değişmez, öğe bir sonraki gerçek almada düşer.
- **HK10 Birleşen grubun `t` değeri iki taraftan küçüğü:** birleştirmenin değişmeli olması için.
- **HK11 Boşluk rotasında alma sonrası `yenile()` yok:** oturum ortasında ekran sıfırlanmasın; kartlar alınır, ekran sonraki çizimde tazelenir.
- **HK12 `Veri {X} KB` 1024'le bölünür.**

### Açık / sınırlar

- **U1 (açık):** Boşluk modunun iş yerinde bir gün kullanımı. **U2 (açık):** Emre kendi A listesini yükleyip bir hafta günlük kotayı işletmeli; makineyle geçilemez.
- **Gerçek Firestore sınanmadı** (kimlik bilgisi yok). Boyut `JSON.stringify` ile ölçüldü; `it()` koruması sahte `belge.set` ile sınandı.
- **Boyut payı dar:** yalnız 6.850 havuz 338 KB, ama hedef durum (6.850 havuz + 800 kart yarısı örnek cümleli + 1.500 Boşluk + 500 çalışma) ürün biçimiyle 771.127 bayt, 800.000'e payı ~%3,6. Gerçekte kartlar zamanla birikir; boyut uyarısı (`#havuz-boyut`) 800.000'de görünür, `it()` 1.000.000'de durur.
- **Tahmin gerçeği:** 10/gün ile 6.850 kelime ~685 gün sürer; sınava 115 gün var. Uygulama bunu yalnız sayıyla söyler ("bu hızla havuz N günde biter; sınava M gün var"). Kota artırmak Emre'nin kararı.
- KOTA 10 / ESİK 40 Sky önerisidir, Emre onayı yok; Ayarlar'da değişir.
- Ayarlar'da kota yükseltilince yeni kartlar sonraki `focus`/`visibilitychange`/60 sn/açılışta gelir (kayıtta ayrı tetik yok).
- HB3 ilk çizim ölçümü yavaş makinede kırılabilir (şimdi ~50 ms, sınır 1.000).
- Düğmenin (`#havuz-dosya-sec`) gerçek dosya seçiciyi açtığı otomatik sınanmadı; dosya `DOM.setFileInputFiles` ile seçildi.
- Gerçek dosyalarla (6.850'lik gerçek liste) sınanmadı: repoya liste girmez, testler sentetik. Emre'nin kendi listesiyle ilk yüklemesi U2'nin ilk adımıdır.

### Teslim

`main`'e birleştirme ve push Emre'nin açık "yayınla" izniyle yapıldı (2026-12-03). Teslim durumu: **teslim edildi, U1 ve U2 açık.**

---

# IMPLEMENTATION: Soru bankası (dal `soru-bankasi`, `main` 8cb0f7f'ten)

Kaynak: vault `300-Projects/ales-yds-takip/goal-prompt-soru-bankasi.txt` ve Design.md "Soru bankası". Yukarıdaki Boşluk modu ve Kelime havuzu bölümlerine dokunulmaz. Bu bölüm karar kaydı, sözleşme ve denetimdir. Kodu yazan ajan `test/gate-q*`, `test/gate-qb*`, `test/gates.mjs`, `test/chrome-yardimci.mjs`, `test/hedefler.json`, `test/soru-fixture.js`, `test/soru-pdf-uret.mjs`, `test/vitrin-soru.mjs` dosyalarını değiştirmez (ölçen ≠ üreten); sözleşmeyle çelişen bir test görürse şef (ana oturum) karar verir.

## Amaç ve ölçülen üç şey

Emre'nin indirdiği çıkmış soru PDF'lerinden (ve fotoğraflardan) sorular **cihazda** çıkar (metin katmanı ya da yerel OCR), Emre doğrular, banka IndexedDB'de durur; bankadan: iş yeri için tekli Soru modu (+ "Ayrıldım"), test ve kart kipleri, test PDF'si + cevap yükleme, soru paketi. Ölçülen: (1) hiçbir soru sessizce kaybolmaz, hiçbir okunmuş soru Emre bilmeden "doğru" sayılmaz; (2) "Ayrıldım" hiçbir sayaçta iz bırakmaz; (3) PDF çıktısı test gibi okunur ve cevap yükleme aynı testi iki kez saymaz.

## Pazarlık edilemez (hedeften, kısa)

1. Gerçek ALES/YDS içeriğine dokunulmaz; her test sentetik. 2. Kütüphane yalnız `vendor/<ad>-<sürüm>/` altında hazır dosya, SHA-256 + lisans. 3. Soru `taslak | onayli`; kullanıcı kilitlenmez. 4. Banka ana senkron belgesine girmez (IndexedDB); ana durum `v` 1. 5. Ağ/AI/API yok; OCR Worker'da. 6. "Ayrıldım" ceza değil.

## Dondurulan sabitler (`Logic.SORU_SABIT`, `Object.freeze`, `logic.js`'te; kapı testleri değerleri sabit yazar)

| Ad | Değer | Anlam |
| --- | --- | --- |
| `SIK_HARFLERI` | `['A','B','C','D','E']` | şık harfleri |
| `SORU_NO_UST` | 200 | soru numarası üst sınırı (ayrıştırıcı) |
| `KISA_MIN` | 12 | soru gövdesi bu kadar karakterden kısaysa `kisa` uyarısı |
| `GUVEN_ESIK` | 0.7 | OCR sayfa güveni bunun altındaysa `guven-dusuk` uyarısı |
| `METIN_KATMANI_MIN` | 200 | sayfa başına en az karakter (metin katmanı yeterli sayılır; ayrıca soru numarası kalıbı gerekir) |
| `OCR_DPI` | 200 | OCR için çizim çözünürlüğü |
| `SAYFA_RESIM_UST_BAYT` | 150000 | saklanan sayfa görüntüsü üst sınırı |
| `DOKUNMA_PX` | 48 | en küçük dokunma hedefi |
| `ILK_CIZIM_MS` | 1000 | Soru bankası ekranı ilk çizimi ve Soru modu açılışı (2.400 soru) |
| `UZUN_GOREV_MS` | 250 | OCR sırasında ana iş parçacığında en uzun görev |
| `METIN_ESLESME_MIN` | 0.99 | metin katmanı çıkarmada şık metni tam eşleşme oranı |
| `OCR_DOGRULUK_MIN` | 0.95 | OCR kelime doğruluğu (sentetik, 200 dpi, İngilizce) |
| `ANA_DURUM_UST_BAYT` | 800000 | ana durum JSON üst sınırı (Kelime havuzu H8 ile aynı) |
| `VENDOR_UST_BAYT` | 20000000 | `vendor/` toplam boyut tavanı |
| `OTO_SONRAKI_MS` | 3000 | Soru modunda geri bildirimden sonra sonraki soruya otomatik geçiş |
| `PAKET_TUR` / `PAKET_SURUM` | `'ales-yds-soru-paketi'` / 1 | paket biçimi |
| `DB_AD` / `DB_SURUM` | `'ales-yds-soru'` / 1 | IndexedDB adı ve sürümü |
| `CIHAZ_ANAHTAR` | `'ales-yds-takip:cihaz'` | localStorage; 4 karakterlik rastgele cihaz kimliği |

Hepsi `test/hedefler.json`'a aynı adlarla (yalnız sayısal hedefler) yazılır ve kanıt koşularından önce commit'lenir.

## Dosya düzeni

| Dosya | Rol | DOM |
| --- | --- | --- |
| `logic.js` | yalnız `SORU_SABIT` eklenir; başka değişiklik yok | yok |
| `soru.js` | **saf** mantık, `window.Soru` / `module.exports` (UMD, `logic.js` gibi); Node'da `require('./logic.js')` | yok |
| `soru-depo.js` | IndexedDB + bellek arka ucu, `window.SoruDepo` / `module.exports` | yok (IndexedDB yalnız tarayıcıda) |
| `soru-akis.js` | `ctx` enjekte edilen **async** iş akışı (içe aktarma kaydı, doğrulama, tekli, test, cevap yükleme, paket), `window.SoruAkis` / `module.exports` | yok |
| `soru-ice.js` | tarayıcı: pdf.js yükleme, sayfa çizme/küçültme, metin katmanı okuma, OCR Worker istemcisi; `window.SoruIce` | var (canvas) |
| `soru-ekran.js` | tüm arayüz, `window.SoruEkran`; `app.js` yalnız rota/bağlantı ekler | var |
| `vendor/` | pdf.js, tesseract.js, core, `eng` verisi; `vendor/vendor.js` (yollar), `SHA256SUMS`, `README.md`, lisanslar | — |

`index.html` `soru.js`, `soru-depo.js`, `soru-akis.js`, `soru-ice.js`, `soru-ekran.js` betiklerini `logic.js`'ten sonra, `app.js`'ten önce yükler; hepsi `sw.js` `CEKIRDEK` listesine girer; `vendor/` dosyaları kurulumda değil **ilk kullanımda** `sw.js` çalışma-zamanı önbelleğine (aynı `ADI` önbelleği; sürüm değişince silinir) alınır. `vendor/vendor.js` (UMD; `window.SORU_VENDOR` / `module.exports`) sabit anahtarlar taşır: `{ pdfjs: { modul, worker }, tesseract: { betik, worker, core, dilDizin, diller }, surumler: {...} }`; yollar site köküne göre görelidir ve dosyalar gerçekten vardır. Uygulama kodunda `fetch`/`XMLHttpRequest`/`WebSocket`/`sendBeacon` yoktur (vendor hariç; `import()` ve `new Worker()` serbest).

## Veri modeli

**Ana durum (`durum`) değişmez; `v` 1.** Tek ilişki: bankadan gelen çalışma `durum.soruKayit`'a düşer (kayıt biçimi aşağıda). `durum.hata`'ya yalnız kullanıcı "yanlışları hata defterine ekle" derse yazılır.

**IndexedDB `ales-yds-soru` (sürüm 1), depolar** (hepsi `keyPath: 'id'`):

- `sinavlar`: `{ id, ad, tur: 'yds'|'ales-sayisal'|'ales-sozel', imza, kaynak: 'pdf'|'resim', sayfaSayisi, beklenen, eklendi, guncel, rapor|null }`. `imza` = `ad:boyut:sonDegisiklik` (resimde dosyaların birleşimi); aynı imzalı sınav devam ettirilir.
- `sayfalar`: `{ id: sinavId+':'+no, sinav, no, yontem: 'metin'|'ocr', metin, guven (0..1), resim (Blob ya da bellek arka ucunda Blob/dataURL; ≤ SAYFA_RESIM_UST_BAYT), genislik, yukseklik }`.
- `sorular`: `{ id: sinavId+':'+no (aynı numara ikinci kez çıkarsa +'b','c'), sinav, no, metin, sik: {A..E: metin} (bulunmayan harf anahtarı yok), sikSayisi, paragraf: paragrafId|null, sayfa, guven, uyarilar: [...], durum: 'taslak'|'onayli', cevap: 'A'..'E'|null, konu: ''|konu metni, guncel }`.
- `paragraflar`: `{ id: sinavId+':p'+a+'-'+b, sinav, aralik: [a,b], baslik, metin, sayfa }`.
- `denemeler`: oturum kaydı `{ id, kip: 'tekli'|'test'|'kart', tarih, test: testId|null, cevaplar: [{ soru, secim: harf|null, dogru: true|false|null, sn, t }], guncel }`. Tekli kip için gün başına tek kayıt `id: 'tekli-'+tarih`; test/kart için `id: 'd-'+testId`.
- `testler`: `{ id: 'T-NNNN', ad, tarih, kip: 'pdf'|'ekran-sinav'|'ekran-ogrenme'|'kart', sorular: [soruId...] (sıra), tohum, anahtarDahil: bool, sureDk: 0|n, bitti: bool, cevap: {soruId: harf|null}|null, sonuc: {...}|null, guncel }`.
- `meta`: `{ id, ... }`; kullanılan kimlikler: `'tekli'` → `{ id:'tekli', tohum, sira: [soruId...], konum, filtre }` (Soru modu kuyruğu), `'oturum'` → ekranda süren test/kart (`{ id:'oturum', testId, konum, ... }`).

**`durum.soruKayit` kaydı (bankadan):** `{ id, tarih, sinav: 'ales'|'yds' (mevcut CALISMA_ALANLARI anahtarları), konu, soru: n, sn?: toplam, guncel, kaynak: 'sb' }`. İki biçim:
 - Tekli Soru modu: **gün + alan + konu + cihaz başına tek toplam kayıt**, `id = 'sb-'+tarih+'-'+alan+'-'+konuAnahtar(konu)+'-'+cihaz`; her cevap `soru`yu 1, `sn`yi süre kadar artırır. (Neden: soru başına kayıt 2.400 cevapta ~300 KB eder ve H8'in 800.000 sınırını aşar; cihaz kimliği iki cihaz aynı gün yazınca birleşmede sayının ezilmemesi içindir.)
 - Test/kart oturumu ve cevap yükleme: **test başına tek kayıt**, `id = 'sb-'+testId`, `soru` = o testte cevaplanan (boş olmayan) soru sayısı; aynı test tekrar sonuçlanınca **üzerine yazılır** (çift sayım yok).
`konuAnahtar(konu)`: küçük harf, harf-rakam dışı `-`, en çok 24 karakter, boşsa `'x'`.

## `soru.js` (saf; `Soru.*`)

- `sayfaMetni(ogeler, secenek)` → `{ metin, sutun: 1|2 }`. `ogeler: [{ str, x, y, w, h }]` (pdf.js metin öğeleri; `y` PDF koordinatı: büyük = yukarıda), `secenek: { genislik }`. Aynı satır = dikey fark ≤ `h*0.5`; satır içi soldan sağa, boşluk uygun yerde. İki sütun tespiti: öğelerin başlangıç `x`'leri sayfa genişliğinin ortasında belirgin boşlukla iki öbeğe ayrılıyorsa (her öbek ≥ %20 öğe) **önce sol sütun yukarıdan aşağı, sonra sağ sütun** okunur.
- `sayfaYontemi(metin)` → `'metin'` ya da `'ocr'`: karakter sayısı (boşluksuz) ≥ `METIN_KATMANI_MIN` **ve** satır başında `^\s*\d{1,3}\s*[.)]\s` kalıbı en az 2 kez geçiyorsa `'metin'`, değilse `'ocr'`.
- `ayristir(sayfalar, secenek)`: `sayfalar: [{ no, metin, guven? }]` (metin `\n` satırlı, sütun sırası uygulanmış), `secenek: { sinav: 'S1', beklenen?: n }` → `{ sorular, paragraflar, ham, rapor }`.
  - **Soru başı:** satır başı `^\s*(\d{1,3})\s*[.)](?:\s+(\S.*))?# IMPLEMENTATION: Boşluk modu (dal `is-modu`)

Kaynak tasarım: vault `300-Projects/ales-yds-takip/Design.md` ("Sabit kısıtlar", "İş modu"). Bu dosya karar kaydı, sözleşme ve denetimdir.

## Amaç

Emre haftada 6 gün işte; boşlukları süresiz (3-15 dk) ve odaksız. Boşluk modu: tek dokunuşla açılan, tek ekranda tek madde gösteren, her cevabı o anda kaydeden, yarıda kalınca hiçbir şey kaybetmeyen akış. Ölçülen: kesintiye dayanıklılık (yarım akışta kayıp 0, çift kayıt 0) ve başlama sürtünmesi (uygulama açıkken ≤1 dokunuş).

## Pazarlık edilemez

1. Birim madde; her cevap anında kalıcı kayda yazılır.
2. Yeni kodda ağ/API/yapay zekâ yok (`sync.js` hariç).
3. Dikkat çekmez: bildirim, ses, titreşim, konfeti, kayan animasyon yok.
4. Sayaç saklanmaz, kayıtlardan türetilir.

## Dondurulan sabitler (`Logic.BOSLUK_SABIT`)

| Ad | Değer | Anlam |
| --- | --- | --- |
| `TABAN` | 3 | o gün seriyi korur |
| `HEDEF` | 10 | günlük hedef |
| `AYAR_MIN` / `AYAR_MAX` | 1 / 50 | taban/hedef aralığı |
| `DOKUNMA_PX` | 48 | en küçük dokunma hedefi |

Kapı testleri bu değerleri sabit yazar; kapı yeşile dönsün diye değiştirilmez.

## SÖZLEŞME (kod ve testin ortak dayanağı)

### Veri

- `durum.bosluk`: dizi, kayıt `{ id, tarih:'YYYY-MM-DD', t:<ms>, tur:'kart'|'hata', ref:<kart/hata id>, sonuc:'bildi'|'bilemedi'|'cozdu', guncel:<ms> }`. Her uygulanan cevap tam bir kayıt üretir; "Sonra" kayıt üretmez.
- `durum.ayar.bosluk`: `{ taban:3, hedef:10 }`. Eksikse varsayılan.
- Senkron: `bosluk`, `Logic.durumBirlestir` içindeki `DIZILER` ve `sync.js` `kanon` dizilerine eklenir (id ile birleşir, silme iz bırakır).
- Depolama anahtarı değişmez: `ales-yds-takip:v1`. Geçici "Sonra" listesi: `ales-yds-takip:bosluk-gecici` = `{ tarih, ertelenen:[id,...] }` (kayıt değil, senkronlanmaz, gün değişince boşalır).
- Sayaç saklanmaz: bugünün sayacı = `bosluk` içinde `tarih === bugün` olan kayıt sayısı.

### `logic.js` (saf; DOM yok; `Logic.*` olarak da `module.exports` olarak da)

- `BOSLUK_SABIT` yukarıdaki tablo.
- `bosluAyar(ham)` → `{ taban, hedef, uyarilar:[metin] }`. `ham = { taban, hedef }` (sayı ya da sayı metni). Geçerli: ikisi de tam sayı, 1..50, taban ≤ hedef. Geçersiz (boş, undefined, NaN, 0, negatif, ondalık, 50 üstü, taban>hedef) → ikisi de varsayılana (3/10) döner ve `uyarilar` boş olmayan metin içerir. Geçerliyse `uyarilar` boş dizi. İstisna fırlatmaz.
- `bosluKuyruk(durum, bg, ertelenen)` → `{ durum:'kart'|'hata'|'bitti', oge, sira, kalan, ekstra }`.
  - `sira`: sabit sıra. Önce vadesi gelmiş kartlar (`sonraki <= bg`, `sonraki` artan, eşitte `id`), sonra çözülmemiş hata maddeleri (`cozuldu` değil; `tarih` artan, eşitte `id`). `ertelenen` (id dizisi, isteğe bağlı) olan öğeler kendi grubunun sonuna, verilen sırayla gider. Öğe: `{ tur:'kart', id, kart }` ya da `{ tur:'hata', id, hata }`.
  - `oge` = `sira[0]` ya da `null`; `durum` = `oge`'nin türü, boşsa `'bitti'`; `kalan` = `sira.length`.
  - `ekstra`: "bitti" iken devam için öğeler: bugün cevaplanıp bilinmeyen (`son === bg` ve `kutu === 0`) kartlar. İstisna fırlatmaz; `kelime`/`hata`/`bosluk` eksikse boş sayılır.
- `bosluSayac(durum, bg)` → sayı (bugünkü kayıt sayısı).
- `bosluDurumu(durum, bg)` → `{ sayi, taban, hedef, tabanTamam, hedefTamam }` (`bosluAyar(durum.ayar.bosluk)` ile).
- `bosluCevapla(depo, oge, sonuc, bg, simdi)` → `{ uygulandi, kayit }`. `depo = { oku(): durum, yaz(durum): void }`.
  - Önce `depo.oku()`; öğe **hâlâ geçerliyse** (kart vadesi gelmiş / hata çözülmemiş) uygulanır; değilse `{ uygulandi:false }` ve `depo.yaz` çağrılmaz (çift dokunuş çift kayıt üretmez).
  - Kart: `kartCevapla(kart, sonuc==='bildi', bg)` mevcut Leitner işleviyle; hata: `cozuldu=true, cozulduTarih=bg, guncel=simdi`. Kayıt `bosluk`a eklenir.
  - **Tek yazım:** kart/hata değişimi ve `bosluk` kaydı aynı yeni `durum` nesnesinde, `depo.yaz` bir kez çağrılarak yazılır (yarım hâl olamaz). `depo.yaz` çağrılmadan dönülmez.
- `seri(calisma, bg, bosluk, taban)` ve `enUzunSeri(calisma, bosluk, taban)`: `bosluk`/`taban` isteğe bağlı (eski çağrılar aynı sonucu verir). Bir gün seriye sayılır: `calisma` kaydı `dk>0` **ya da** o günkü `bosluk` kayıt sayısı ≥ `taban`.
- `xpHesapla` değişmez. Boşluk cevabı XP'ye yalnız mevcut kurallarla, **bir kez** sayılır: bir kartı bilince kutu +1 → +3 XP, hata çözüldü → +8 XP (kayıtlardaki durumdan). `bosluk` kaydı tek başına XP vermez (çift sayım yok).
- `bosluk` kaydını silmek sayacı bir düşürür (sayaç kayıttan türer).

### Arayüz (kimlikler testin dayanağıdır)

- **Bugün**: `#ana`'nın en üstünde `<a id="bosluk-ac" href="#bosluk">` (≥64 px yüksek, büyük). Metni "Boşluk" ve "bugün N/M" içerir. Dokununca `#bosluk` (1 dokunuş).
- **Boşluk ekranı**: rota `#bosluk`; sekme çubuğuna eklenmez (yeni sekme yok). `<body>` `bosluk-modu` sınıfını alır; kapak, sekme çubuğu, böcekler, altlık gizli; `data-hareket="yok"`; konfeti/bildirim/animasyon yok; XP/seviye bildirimi bu rotada üretilmez (Bugün'e dönünce kalır).
  - `#bosluk-ekran` kök; öznitelikler `data-oge-tur="kart|hata|bitti"`, `data-oge-id`.
  - `#bosluk-sayac`: metin `bugün N/M` biçiminde (N sayaç, M hedef). Üstte tek satır; taban tamamsa yanına sessiz bir not (ör. "seri korundu"), animasyonsuz.
  - `#bosluk-cik`: her an görünür düğme; `#bugun`'e döner.
  - Kart: `#bosluk-on` (ön yüz metni), `#bosluk-goster` ("Göster"). Gösterilince `#bosluk-arka` (karşılık) ve `#bosluk-bildi` ("Biliyordum"), `#bosluk-bilmedi` ("Bilmiyordum"). "Göster" durumu kalıcı değildir: yenileyince aynı kart ön yüzle gelir.
  - Hata maddesi: `#bosluk-konu`, `#bosluk-not` görünür; `#bosluk-cozdum` ("Çözdüm"), `#bosluk-sonra` ("Sonra"; kayıtsız, yalnız geçici listeye ekler).
  - Bitti: `#bosluk-bitti` ("bugünlük tamam"); varsa `#bosluk-devam` ("Bugün bilemediklerimi tekrar et (N)") `ekstra` kuyruğunu açar. Boş/hata ekranı yok.
  - Tüm düğme/bağlantı/girdi ≥48×48 px, 360×640 ve 390×844'te yatay taşma yok; açık ve koyu temada okunur.
  - Hedef geçilince ceza/duraklama yok, akış sürer.
- **Ayarlar**: "Boşluk tabanı" ve "Boşluk hedefi" alanları (mevcut Hedefler formunda). Geçersiz giriş `Logic.bosluAyar` ile 3/10'a döner, uyarı gösterilir.
- Test kancası: `window.__takip.durum()` (var, salt okunur).

### PWA / çevrimdışı

- `manifest.webmanifest`, `sw.js`, kök kapsam. `app.js` `navigator.serviceWorker.register('sw.js')` (yalnız destek varsa, hata yutulur).
- `sw.js`: `var SURUM = '...'` satırı; önbellek adı `ales-yds-takip-` + SURUM; kurulumda çekirdek dosyalar `cache.addAll(new Request(url,{cache:'reload'}))` ile; etkinleşince adı `ales-yds-takip-` ile başlayıp güncel olmayan önbellekler silinir; istekler önbellekten (`caches.match`), önbellekte yoksa tarayıcı ağa gider. **`sw.js` içinde `fetch` çağrısı yoktur** (A5 kapısı ile uyum; ağ çekmeyi `cache.addAll` yapar).
- Bayatlık koruması: `sw.js` içinde `// ICERIK: <sha256>` satırı, önbelleğe alınan dosyaların özetidir; `node test/surum-guncelle.mjs` günceller; dosya değişip özet/sürüm güncellenmediyse B3 kapısı düşer.
- `manifest`: `start_url: "./#bosluk"` (ana ekran simgesi = tek dokunuşla Boşluk), `scope: "./"`, `display: standalone`, kısayol "Bugün" (`./#bugun`), simge SVG (ikili dosya girmez).

## PARÇA 2 SÖZLEŞMESİ: tanıdığın uygulamasından uyarlanan 3 fikir

Kaynak: vault bulgu belgesi (A7). Yalnız fikir/akış yeniden yazıldı; kod, görsel, metin varlığı alınmadı. Seçilen üç fikir (hepsi ölçüt 1-3'e uyar: kesintili+madde bazlı, AI/API/hesap yok, bağımlılıksız JS):

- **F3 "Emin değilim"**: kart cevabına üçüncü sonuç. `sonuc:'emin'`: kutu DEĞİŞMEZ, `son=bg`, `sonraki=bg+1`, `guncel` güncellenir (kart yarın yeniden gelir). Sayaca bir cevap olarak girer, kayıt üretir.
  - `Logic.kartEmin(kart, bg)` → yeni kart (saf). `bosluCevapla(..., 'emin', ...)` yalnız `tur:'kart'` için geçerli; hata için `uygulandi:false`.
  - Klasik biçimde "Göster"den sonra üç düğme: `#bosluk-bilmedi` "Bilmiyordum", `#bosluk-emin` "Emin değilim", `#bosluk-bildi` "Biliyordum". Hâlâ ≤2 dokunuş.
- **F1 dört şıklı anlam seçme**: kip `anlam`. Ekranda kartın `en`i ve 4 şık (`#bosluk-secenekler` içinde 4 `button.bosluk-secenek`; metin = Türkçe karşılık). Doğru şık kartın `tr`si + destedeki başka üç kartın `tr`si (farklı metin).
- **F2 cümleli boşluk doldurma**: kip `cumle`. Kartın mevcut isteğe bağlı `ornek` cümlesinde kelime `_____` olur; 4 şık (doğru `en` + `ornek`i olan üç başka kartın `en`i). Yeni veri alanı yok.
- Kip ayarı: `durum.ayar.bosluk.kip` = `'klasik'` (varsayılan) | `'anlam'` | `'cumle'`; Ayarlar'da "Boşluk kart biçimi" seçimi. Geçersiz değer `klasik`'e döner (`bosluAyar` çıktısına `kip` eklenir, uyarı üretir). Varsayılan klasik olduğu için çekirdek akış/kapılar değişmez.

### Ek `logic.js` API
- `kartKipi(durum, kart, kip, rnd)` → `null` (kip uygun değil: klasik, ya da şart sağlanmıyor) ya da `{ kip:'anlam'|'cumle', soru:<metin>, secenekler:[4 metin], dogru:<0..3> }`. Şartlar: anlam için destede (kart dahil) `tr` metni birbirinden farklı ≥4 kart; cumle için `ornek`i olan ve `ornek` içinde kartın `en` kelimesi bulunan ≥4 kart. `rnd`: 0≤x<1 döndüren işlev (varsayılan `Math.random`); aynı `rnd` aynı sonucu verir (test için). Şıklar benzersiz olur; istisna fırlatmaz.
- `cumleBosalt(ornek, en)` → boşaltılmış cümle ya da `null`. Büyük/küçük harf ve sözcük sonu ek farkına toleranslı (`enhance` → `enhanced`, `enhances` içindeki gövde boşaltılır; sözcüğün tamamı `_____` olur), bulunamazsa `null`.
- `kartEmin(kart, bg)` yukarıda.
- Şıklı kipte şık seçimi = cevap: doğruysa `bosluCevapla(...,'bildi')`, yanlışsa `'bilemedi'`; **seçildiği anda tek yazımla kaydedilir**. Ardından geri bildirim durumu (animasyonsuz, sakin): `#bosluk-geribildirim` doğru/yanlış ve doğru cevabı yazar, `#bosluk-sonraki` ("Sonraki") ile sıradaki öğeye geçilir (≤2 dokunuş). Geri bildirim sayfa yenilenince kaybolur (kayıt zaten yazıldı, sıradaki öğe gelir).
- Kip uygun değilse (kart şartı sağlamıyorsa) o kart klasik biçimle gösterilir; Ayarlar'da nedeni tek satır yazılır.
- Kapılar: P1 (`gate-p1-emin`), P2 (`gate-p2-anlam-siklari`), P3 (`gate-p3-cumle-bosluk`), P4 (`gate-p4-ui.mjs`, gerçek Chrome: üç özellik 390×844'te çalışır, ≥48 px, kayıt, taşma 0).

## Kapılar

Bölüm "Denetim"de tablo. Kodu yazan ajan `test/gate-*` ve `test/gates.mjs` dosyalarını değiştirmez (ölçen ≠ üreten).

## Karar kaydı

(Yeni kararlar aşağıya, gerekçesiyle eklenir.)

- **K1 Dal ve commit:** `main`'e dokunulmaz; dal `is-modu`. Commit kimliği Emre + GitHub noreply (repo-yerel `user.email` bu dal için noreply'e ayarlandı; global gmail adresi repoya girmez).
- **K2 Kayıt şeması:** Cevaplar yeni `bosluk` dizisinde; kart/hata durumu mevcut alanlarda. Sayaç ve seri kayıttan türer. Çünkü senkron/silme tutarlılığı buna bağlı.
- **K3 Tek yazım:** kart değişimi + `bosluk` kaydı tek `localStorage` yazımıyla (tek JSON). Çünkü yarım cevap kaydı olmamalı.
- **K4 Kuyruk durumsuz:** sıra `durum`dan türer; cevaplanan öğe vadeden çıktığı için aynı öğe tekrar gelmez, yarıda kesilen öğe aynen geri gelir. Yalnız "Sonra" geçici anahtarda tutulur.
- **K5 XP:** `bosluk` kaydı XP vermez; cevabın etkisi (kutu/çözüldü) mevcut kuralla bir kez sayılır. Seri: o gün `bosluk` sayısı ≥ taban ise gün sayılır.
- **K6 SW'de `fetch` yok:** A5 kapısıyla uyum için; önbellekten servis + `cache.addAll`. Güncelleme bir açılış gecikmelidir (yeni sürüm arka planda kurulur, sonraki açılışta görünür); karşılığı bayatlık özet kapısı.
- **K7 Ana ekran kısayolu:** `start_url` `#bosluk`. İş günü simgeden tek dokunuş; Ayarlar/Bugün'e "Çık" ile geçilir. Emre istemezse tek satır.
- **K8 Simge:** yalnız SVG; PNG üretilmedi (ikili dosya girmesin). Kurulabilirlik ölçütü tarayıcıya göre değişebilir; "ana ekrana ekle" kısayolu her durumda çalışır.
- **K9 Ekstra öğesi (sapma):** `bosluKuyruk().ekstra` öğeleri `ekstra:true` ve `onceki` (öğe kurulduğundaki bugünkü kayıt sayısı) taşır. Neden: "bilemedi" kartı `sonraki=bg+1` olduğu için normal vade kuralıyla "bugün bilemediklerimi tekrar et" akışı hiç cevaplanamazdı; `onceki` aynı ekstra öğeye çift dokunuşu da engeller. UI öğeyi `bosluCevapla`ya aynen verir.
- **K10 SW kaydı index.html'de:** kayıt app.js sonunda değil, `index.html`de satır içi (`load` olayında). Neden: app.js başlangıcında bir istisna olursa sondaki kayıt hiç çalışmaz.
- **K11 Çift tık koruması (UI):** yeni çizimden sonraki 600 ms içinde gelen `detail>1` tıklama yok sayılır. Asıl çift kayıt koruması `bosluCevapla`nın `uygulandi:false` dönmesidir; bu, ekran "bugünlük tamam"a dönerken ikinci tıklamanın `#bosluk-devam`a düşmesini önler (B4 senaryosu).
- **K12 Kip varsayılanı klasik:** anlam/cümle şıkları Ayarlar'dan seçilir; varsayılan klasik kalır ki çekirdek akış ve kapılar değişmesin. Kart şartı sağlamıyorsa o kart klasik gösterilir.
- **K13 "Sonra":** tek madde kalsa da görünür ve etkisizdir (aynı madde yeniden gelir); sözleşme kısıtlamıyor, gizlenmedi.
- **K14 XP:** `bosluk` kaydı XP vermez (K5). Kart "Emin değilim" kutuyu değiştirmediği için XP de değiştirmez; "Biliyordum" kutu +1 ile mevcut +3 XP'yi bir kez verir.
- **K15 Kapı tasarımı:** testler ayrı bir alt ajan tarafından, kod yazılmadan önce yazıldı (taban koşusu 4 PASS / 12 FAIL: reports/denemeler.md); kodu yazan ajanlar `test/gate-*` dosyalarına dokunmadı. Ek kapılar P1-P4 (Parça 2) bu iş için eklendi.
- **K16 Bayatlık özeti:** `sw.js` içindeki `// ICERIK:` satırı, çekirdek dosyaların (index.html, style.css, app.js, logic.js, sync.js, firebase-config.js, manifest, simge, yazı tipleri) sha256'sıdır. Bu dosyalardan biri değişince commit'ten önce `node test/surum-guncelle.mjs` gerekir, yoksa B3 düşer. Bilinçli bir sürtünmedir: eski önbellekte bayat uygulama kalmasın.

## Denetim

**Durum: teslim edildi, U1 açık** (bitti denmez: aracın fiilen kullanıldığını Emre ispatlar).

- Komut: `node test/gates.mjs` (tek komut; `reports/gates.json`, `reports/gates.md`, ham çıktı `reports/gates.ham/`).
- Tarih: 2026-12-02. Kapıların koştuğu commit: `051fe2d` (kod `39c0ab7`'den beri değişmedi; sonrası yalnız README/IMPLEMENTATION/rapor).
- Sonuç: **16 PASS, 0 FAIL, 0 SKIP, 0 KESİLDİ.** Tam koşu bütçesi: 3/10 (taban koşusu kod yokken 4 PASS / 12 FAIL; ara koşu 16/16; son koşu 16/16). Duvar saati: ~1 sa 30 dk.

| Kod | Kapı | Sonuç | Kanıt |
| --- | --- | --- | --- |
| A1 | her cevap anında kalıcı, tek yazım | PASS (13) | `reports/gates.ham/A1.txt` |
| A2 | sabit kuyruk, boşsa "bitti" | PASS (13) | `reports/gates.ham/A2.txt` |
| A3 | sayaç/XP/seri kayıttan türer | PASS (17) | `reports/gates.ham/A3.txt` |
| A4 | geçersiz taban/hedef 3/10'a döner + uyarı | PASS (8) | `reports/gates.ham/A4.txt` |
| A5 | yeni kodda ağ çağrısı yok | PASS (5) | `reports/gates.ham/A5.txt` |
| A6 | mevcut testler (29 birim + 40 Chrome) | PASS | `reports/gates.ham/A6.txt` |
| A7 | bulgu belgesi (vault), `uyarla` ≤3 | PASS (5) | `reports/gates.ham/A7.txt` |
| A8 | depoda ikili/çözümlenmiş kaynak/kişi adı yok | PASS (5) | `reports/gates.ham/A8.txt` |
| B1 | Emre'nin cümlesi (gerçek Chrome) | PASS (34) | `reports/gates.ham/B1.txt` |
| B2 | taşma 0, ≥48 px, hareketsiz, koyu tema, kontrast | PASS (135) | `reports/gates.ham/B2.txt` |
| B3 | çevrimdışı, sürüm anahtarı, bayatlık özeti | PASS (25) | `reports/gates.ham/B3.txt` |
| B4 | yarıda kesinti: aynı kart, yarım/çift kayıt 0 | PASS (17) | `reports/gates.ham/B4.txt` |
| P1 | Emin değilim | PASS (12) | `reports/gates.ham/P1.txt` |
| P2 | anlam şıkları + kip ayarı | PASS (13) | `reports/gates.ham/P2.txt` |
| P3 | cümleli boşluk | PASS (14) | `reports/gates.ham/P3.txt` |
| P4 | Parça 2 arayüzü (gerçek Chrome) | PASS (50) | `reports/gates.ham/P4.txt` |

Vitrinler (gerçek headless Chrome, 360×640 ve 390×844): `reports/vitrin-1-3dk.txt`, `reports/vitrin-2-12dk.txt`, `reports/vitrin-3-yarida-kesilen.txt`: üçü PASS. Ekran görüntüleri depoya konmadı (ikili).

### Açık / sınır listesi

1. **U1 açık:** Emre iş yerinde en az bir gün Boşluk modunu kullanmadı (henüz kullanılmadı). Makineyle geçilemez; Emre söyleyene kadar açık.
2. **Kesinti kapsamı:** testler yalnız sekme kapanma/yenileme anını kapsar. Kilitlenen ekran, tarayıcının arka planda öldürülmesi, depolama kotası dolması, bellek baskısı kapsam dışıdır. Cevap tek `localStorage` yazımıdır; yazım başarısız olursa mevcut "tarayıcı kayıt tutmuyor" uyarısı çıkar, cevap kaybı o durumda mümkündür.
3. **Gerçek cihaz yok:** her şey headless Chrome'da sınandı. Gerçek Android/iOS tarayıcısında service worker, "ana ekrana ekle" ve `start_url` davranışı doğrulanmadı. Simge yalnız SVG (K8); kurulabilirlik ölçütü tarayıcıya göre değişebilir.
4. **Güncelleme bir açılış gecikmeli** (K6): yeni sürüm arka planda kurulur, sonraki açılışta görünür. Bayatlık özeti kapısı (K16) yalnız "değişti ama sürüm güncellenmedi" durumunu yakalar.
5. **Dark Reader** (Emre'nin tarayıcısında açık) emüle edilmedi; yalnız `prefers-color-scheme: dark` ve `prefers-reduced-motion: reduce` sınandı. `index.html` zaten `darkreader-lock` taşır.
6. **Yanlış dokunuşu geri alma yok:** "Biliyordum" yanlışlıkla basılırsa kart ilerler; kaydı silmek için arayüz yok (mantık `bosluk` kaydı silmeyi destekler). Hızlı tek-soru kaydı, hatırlatıcı bildirim, soru bankası kapsam dışı (şema engellemez).
7. **İçerik yok:** kelime ve hata maddesi seed edilmedi (Emre'nin işi). Kart/hata yoksa Boşluk "bugünlük tamam" gösterir. Şıklı kipler için ≥4 kart (anlam) ve ≥4 örnek cümleli kart (cümle) gerekir.
8. **Parça 2 sınırı:** bulgular statik incelemedir (ekran davranışı kanıtlanmadı); uyarlanan üç fikir kendi akışımla yeniden yazıldı, kaynak uygulamanın Leitner davranışı doğrulanmadı. Şıklı kiplerin gerçek kullanımda işe yarayıp yaramadığı bilinmiyor; bu yüzden varsayılan klasik.
9. **Senkron:** `bosluk` dizisi birleştirmeye eklendi ve birim testli (A3); gerçek Firebase ile iki cihaz hâlâ sınanmadı (önceki açık).
10. **Bayat uygulama riski kalan kısmı:** `sw.js` ICERIK satırını yalnız `node test/surum-guncelle.mjs` günceller; çekirdek dosya değiştirip aracı çalıştırmadan push etmek B3'te yakalanır, ama kapı koşulmadan push edilirse bayat kalır.

### Emre için iki komut (ben çalıştırmadım)

```
git checkout main && git merge is-modu
git push
```


---

# IMPLEMENTATION: Kelime havuzu (dal `kelime-havuzu`, `main` 4781974'ten)

Kaynak: vault `300-Projects/ales-yds-takip/goal-prompt-kelime-havuzu.txt` ve Design.md "Kelime havuzu". Yukarıdaki Boşluk modu bölümlerine dokunulmaz. Bu bölüm karar kaydı, sözleşme ve denetimdir.

## Amaç ve ölçülen iki şey

Emre YDS için 6.850 kelimelik listeyi (`ingilizce - türkçe`, satır başına bir kelime) uygulamaya yükleyecek; ama kart olarak değil: yüklenenler **bekleme havuzunda** durur, uygulama günde birkaç kelimeyi kota+eşikle kendisi kart yapar. Ölçülen: (1) hiçbir yükleme Bugün/Boşluk sırasını kotanın üstüne çıkarmaz; (2) 6.850 kelimelik durum Firestore 1 MiB belge sınırını aşıp senkronu bozmaz.

## Pazarlık edilemez

1. Liste içeriği repoda ve uygulamada gömülü değildir (Nation BNC/COCA kişisel kullanım, NGSL/NAWL CC BY-SA; repo public). Testler yalnız programla üretilmiş sentetik veri kullanır.
2. Havuz kart değildir: `durum.kelime`ye, Boşluk kuyruğuna, "Tüm kelimeler"e, XP ve rozet sayımına girmez. Kart yalnız kota yoluyla, `giris` tarihiyle doğar.
3. Alma kayıttan türer, idempotenttir: bugünkü kota kullanımı = bugün `giris` tarihi taşıyan kart sayısı; **ayrı sayaç saklanmaz**.
4. Senkron belgesi < 1 MiB: hedef durum (6.850 havuz + 800 kart + 1.500 Boşluk kaydı + 500 çalışma kaydı) `JSON.stringify` ≤ 800.000 bayt (UTF-8). Yöntem: **sıkı saklama** (havuz öğesi nesne değil tek metin).
5. Ağ/API/yapay zekâ çağrısı yok (mevcut `sync.js` hariç). Dosya okuma yereldir (`File.text()`/FileReader).

## Dondurulan sabitler (`Logic.HAVUZ_SABIT`, `Object.freeze`)

| Ad | Değer | Anlam |
| --- | --- | --- |
| `KOTA` | 10 | günlük yeni kelime (varsayılan) |
| `KOTA_MIN` / `KOTA_MAX` | 0 / 50 | kota aralığı (0 = duraklat) |
| `ESIK` | 40 | tekrar eşiği (varsayılan) |
| `ESIK_MIN` / `ESIK_MAX` | 1 / 500 | eşik aralığı |
| `SENKRON_UST_BAYT` | 800000 | hedef durum için JSON üst sınırı (UTF-8 bayt) |
| `DOKUNMA_PX` | 48 | en küçük dokunma hedefi |
| `ILK_CIZIM_MS` | 1000 | Kelime ekranı ilk çizim üst sınırı |

KOTA 10 / ESİK 40 Sky önerisidir, Emre onayı yok; Ayarlar'da değişir. Kapı testleri değerleri sabit yazar; kapı yeşile dönsün diye değiştirilmez.

## SÖZLEŞME

### Veri (durum şeması; `v` 1 kalır)

- `durum.havuz`: **grup dizisi**. Grup = bir yükleme eylemi: `{ id, t, o, iptal? }`.
  - `id`: `t`'nin 36'lık tabanda metni (`t.toString(36)`); aynı ms'de ikinci yükleme için `t` bir artırılır, `id` benzersiz kalır.
  - `t`: yükleme zamanı (ms). Grup dizisi `(t, id)` artan sıradadır (= içe aktarma sırası).
  - `o`: dizi, öğe = **tek metin** `en + "\t" + tr` (sekme ilk ayraçtır; `tr` içindeki sekme boşluğa çevrilir). İngilizce kısım bir dosyada/yüklemede içe aktarma sırasındadır.
  - `iptal: true`: grup geri alındı/boşaltıldı; `o` boş dizi; grup iskeleti senkronda kalır (diğer cihaz öğeleri geri getirmesin diye). Alınmayı bekleyen öğesi kalmamış (`o` boş) ama iptal edilmemiş grup silinmez, boş kalır (son yükleme = son grup).
- `durum.ayar.havuz`: `{ kota: 10, esik: 40 }`. Eksikse varsayılan.
- Kartta yeni isteğe bağlı alan `giris: 'YYYY-MM-DD'` (kartın havuzdan alındığı gün). Toplu ekle / tekli ekle kartları `giris` taşımaz.
- Havuzdan doğan kart: `{ id: 'h-' + anahtar, en, tr, ornek: '', kutu: 0, sonraki: bg, giris: bg, guncel: simdi }`. **Kimlik belirlidir** (aynı kelime her cihazda aynı kimliği alır; iki cihaz aynı kelimeyi alsa birleşince tek kart olur; kart silinince mezar taşı havuz öğesini de bastırır).
- **Anahtar** `havuzAnahtar(en)` = `en.trim().toLowerCase()`. Yinelenen denetimi bu anahtarla yapılır.
- Saklanan **sayaç yok**: durumda `havuz`, `ayar.havuz` ve kartta `giris` dışında yeni anahtar eklenmez.
- Depolama anahtarı değişmez (`ales-yds-takip:v1`). Havuzsuz eski durum/yedek `durumDogrula`'dan geçer; eksik `havuz` = boş dizi.

### `logic.js` (saf; DOM yok; `Logic.*` ve `module.exports`)

- `HAVUZ_SABIT`: yukarıdaki tablo.
- `havuzAnahtar(en)` → metin (bozuk girdide `''`).
- `havuzAyar(ham)` → `{ kota, esik, uyarilar:[metin] }`. `ham = { kota, esik }` (sayı ya da sayı metni). Alanlar **bağımsız** doğrulanır: geçerli = tam sayı ve aralıkta (`KOTA` 0..50, `ESIK` 1..500). Geçersiz (boş, undefined, null, NaN, "abc", negatif, ondalık, aralık dışı) alan kendi varsayılanına (10 / 40) döner ve `uyarilar`a o alan için bir metin eklenir; geçerli alan korunur. `ham` nesne değilse ya da ikisi de yoksa ikisi varsayılan + bir "eksik" uyarısı. Geçerliyse `uyarilar` boş dizi. `kota: 0` geçerlidir. İstisna fırlatmaz.
- `havuzDogrula(ham)` → geçerli havuz dizisi. Dizi değilse `[]`; grubu `{id,t,o}` biçiminde olmayanı, `o` içinde sekmesiz/boş-`en` metin olmayanı ayıklar; `iptal` grupta `o` boşaltılır; `(t,id)` sırasına koyar; aynı `id`li gruplarda `o` birleştirilmez (ilki kalır). İstisna fırlatmaz.
- `havuzSayisi(durum)` → iptal edilmemiş gruplardaki toplam öğe sayısı.
- `havuzYukle(durum, metin, simdi)` → `{ durum, rapor }`. `kelimeAyikla(metin)` ile ayrıştırır (yeni biçim yok). Ek geçersizlik: `en` > 80 ya da `tr` > 120 karakter → geçersiz. Her satır için: geçersiz → `gecersiz`; anahtar mevcut bir **kartın** `en` anahtarında, havuzdaki bir öğede ya da bu yüklemede daha önce görülmüşse → `yinelenen`; değilse yeni grubun `o`suna sırayla eklenir. `rapor = { satir, eklendi, yinelenen, gecersiz, grup }`; `satir = eklendi + yinelenen + gecersiz` (boş satırlar sayılmaz), `grup` yeni grubun kimliği ya da `null`. `eklendi === 0` ise durum **değişmez** (aynı nesne), grup oluşmaz. Aynı metni ikinci kez yüklemek 0 ekler. Yeni grup `havuz` dizisinin sonuna girer; `durum.guncel = max(durum.guncel, simdi)`. Girdi `durum` değişmez (yeni nesne döner).
- `havuzAl(durum, bg, simdi)` → `{ durum, alinan, neden, kullanilan, bekleyen }`. Saf; girdi değişmez. Kurallar:
  - `ayar = havuzAyar(durum.ayar.havuz)`; `kullanilan` = `kelime` içinde `giris === bg` olan kart sayısı; `bekleyen` = `sonraki <= bg` **ve** `giris !== bg` olan kart sayısı.
  - `kota === 0` → `neden:'duraklat'`, alma yok. Yoksa `bekleyen > esik` → `neden:'esik'`, alma yok. Yoksa `hak = max(0, kota − kullanilan)`; `hak === 0` → `neden:'dolu'`. Havuz boşsa `neden:'bos'`. Aksi halde havuzun başından (grup sırası, grup içi sıra) `min(hak, havuzSayisi)` öğe alınır, `neden:'alindi'`; `alinan` = alınan sayısı.
  - Alınan öğe havuzdan düşer; kart yukarıdaki biçimle `kelime` sonuna eklenir. Tüm öğeleri tükenen grup boş `o` ile kalır (silinmez). Kelime zaten bir kartın `en` anahtarındaysa (tutarsızlık) havuzdan sessizce düşer, kart üretilmez, `alinan`a sayılmaz.
  - **Telafi yok**: ara verilen günler kotayı biriktirmez. **İdempotent**: aynı `bg` için art arda çağrı kart sayısını `kota`yı geçirmez ve ikinci çağrı `alinan: 0` döner. `alinan === 0` iken dönen `durum` girdiyle aynı nesnedir.
  - `durum.guncel = max(durum.guncel, simdi)` yalnız bir şey alınınca.
- `havuzKota(durum, bg)` → `{ kullanilan, kota, esik, bekleyen, havuz, neden }` (salt okunur özet; `neden` yukarıdaki gibi ama alma yapmaz: `'duraklat' | 'esik' | 'dolu' | 'bos' | 'alinabilir'`).
- `havuzGeriAl(durum, simdi)` → `{ durum, silinen }`. `iptal` olmayan en son gruba (t, id) bakar; o grubun hâlâ bekleyen öğelerini siler (`silinen` = sayı), grubu `iptal: true, o: []` yapar. İptal olmayan grup yoksa değişiklik yok, `silinen: 0`. Alınmış kartlara, başka gruplara dokunmaz; `kelime` dizisi aynı kalır.
- `havuzBosalt(durum, simdi)` → `{ durum, silinen }`: tüm grupları `iptal: true, o: []` yapar. Kartlara dokunmaz.
- `havuzTahmin(durum, bg)` → `{ gun, sinavAd, sinavGun }` ya da `null`. `kota` 0 ya da havuz boşsa `null`; `gun = ceil(havuzSayisi / kota)`; sınav = `ayar.tarihler` içinde adı `YDS` ile başlayan ve tarihi bg'den önce olmayan en yakın; yoksa `takvimTur === 'yds'` en yakın; yoksa `null`; `sinavGun = gunFarki(bg, tarih)`.
- `durumBoyutu(durum)` → `JSON.stringify(durum)`'un UTF-8 bayt sayısı.
- `dosyaSirala(dosyalar)` → `[{ad, metin}]` yeni dizi, `ad`a göre sıralı (büyük/küçük harf duyarsız, sayılar doğal: `A2` < `A10`, `A01` < `B01`).
- `durumBirlestir` genişler (havuzu birleştirir, yukarıdaki kurallarla; eksik `havuz` = `[]`):
  - Gruplar `id` ile eşlenir. İki taraftan biri `iptal`se birleşik grup `iptal`, `o` boş. Değilse `o` = iki listeden **uzun olan** (biri öbürünün son-parçası/sonekidir: alma yalnız baştan olur). Biri öbürünün soneki değilse: uzun olan + diğerinden olmayanlar (anahtara göre sıralı). Uzunluk eşitse metin sırasıyla küçük olan; sonuç taraflardan bağımsızdır (değişmeli).
  - Sonra her öğe **bastırılır** eğer: anahtarı birleşik `kelime` kartlarından birinin `en` anahtarındaysa; ya da `silinen['h-' + anahtar] >= grup.t` ise (o kelimenin kartı silindi ve bu yükleme ondan önceydi).
  - Çıkan grup dizisi `(t, id)` sıralıdır; boş `o`lu ve iptal olmayan gruplar korunur.
  - Eski durum (havuzsuz) ile yeni durum birleşince yeninin havuzu aynen kalır.

### `sync.js`

- `kanon` dizi listesine dokunmaz (grup dizisi zaten belirli sırada). `it()` yazımdan önce `Logic.durumBoyutu(d)` > 1.000.000 ise yazmaz, `ayarla('hata', 'Veri 1 MiB bulut sınırını aştı: senkron durdu. Havuzu boşaltıp ya da eski kayıtları silip dene.')` der. (Gerçek Firestore sınırı belge başına ~1 MiB; 1.000.000 güvenli payla.)

### Arayüz (kimlikler testin dayanağıdır)

Kelime ekranında "Toplu ekle"nin üstünde `<section id="havuz" class="kart">` (başlık "Kelime havuzu"):

- `#havuz-durum`: tek satır. Metin kalıbı `Havuz: {N} bekliyor · bugün {K}/{KOTA} alındı` (N binlik ayracı nokta: `3.512`; K = bugünkü `giris` sayısı). Kota 0 ise `Havuz: {N} bekliyor · duraklatıldı`. Havuz boşsa `Havuz: boş · bugün {K}/{KOTA} alındı`.
- `#havuz-neden` (yalnız `havuzKota().neden === 'esik'` iken içi dolu, yoksa boş/gizli): `tekrarlar birikti, yeni kelime beklemede`.
- `#havuz-ornek`: yalnız ilk 5 kelimenin **İngilizce** kısmı, virgülle (`Sıradaki: a, b, c`). Havuz içeriği başka hiçbir yerde DOM'a basılmaz.
- `#havuz-tahmin` (kesilebilir): `bu hızla havuz {N} günde biter; sınava {M} gün var` (yargılayıcı dil yok).
- `#havuz-dosya`: `input[type=file]` (`accept=".txt,text/plain"`, `multiple`, `hidden`), `#havuz-dosya-sec` ("Dosya seç", ≥48 px) bunu açar. Dosyalar `Logic.dosyaSirala` ile ad sırasına dizilir, metinleri `\n` ile birleştirilir ve **tek yükleme (tek grup)** olur; `change` olayında kendiliğinden yüklenir. Dosya `File.text()`/FileReader ile yerel okunur.
- `#havuz-metin` (`textarea`) + `#havuz-yukle` ("Havuza ekle") aynı yolu kullanır; başarıdan sonra textarea boşalır.
- `#havuz-sonuc` (`role=status`): `{satir} satır: {eklendi} eklendi, {yinelenen} yinelenen, {gecersiz} geçersiz`. Yükleme hemen ardından `havuzAl` çalışır (tek yazım); satırın sonuna alınan varsa `· {alinan} kart bugüne alındı` eklenir.
- `#havuz-geri` ("Son yüklemeyi geri al"), `#havuz-bosalt` ("Havuzu boşalt", `confirm` ister). Sonuç `#havuz-sonuc`a yazılır (`{n} bekleyen kelime geri alındı`). Çalışılmış kart hiçbir yoldan silinmez.
- Tüm düğme/girdi ≥ 48×48 px; 360×640 ve 390×844'te yatay taşma yok; koyu temada okunur; animasyon yok.
- Ayarlar'da Hedefler formunda: `#havuz-kota` ("Günlük yeni kelime"), `#havuz-esik` ("Tekrar eşiği"); geçersiz giriş `havuzAyar` ile varsayılana döner, uyarı `#havuz-ayar-uyari` (role=status) içinde görünür, kullanıcı kilitlenmez.
- Kelime ekranı: `durumBoyutu` > 800.000 ise `#havuz-boyut` uyarısı ("Veri {X} KB: bulut senkronu 1 MiB sınırına yaklaştı").
- Alma tetikleri (her biri **tek** `kaydet()`): uygulama açılışı (ilk `ciz`den önce), yükleme sonrası, gün değişimi (`visibilitychange`→görünür, `focus`, `pageshow` ve 60 sn aralık, hepsi `L.bugun()` ile). Bir şey alınınca `kartOturum.kuyruk = null` ve (odaktaki girdi yoksa) `yenile()`.
- "Tüm veriyi sil": mevcut grupların iskeletleri `iptal: true, o: []` olarak yeni duruma taşınır (diğer cihaz havuzu geri getirmesin).
- Test kancası: mevcut `window.__takip.durum()`.

### Yapma ama şema engellemesin

Günün içinde "şimdi birkaç tane daha ver" düğmesi, havuzdan tek tek seçip çıkarma, kelime başına örnek cümleyi toplu doldurma.

## Kapılar

Kodu yazan ajan `test/gate-*`, `test/gates.mjs`, `test/chrome-yardimci.mjs`, `test/vitrin-havuz.mjs` dosyalarını değiştirmez (ölçen ≠ üreten). Kodlar: A katmanı H1-H10 (`gate-h1-yinelenen` … `gate-h9-depo-temiz`, H10 = regresyon), B katmanı HB1-HB4 (`gate-hb1-cumle.mjs` …). Ayrıntı goal-prompt "DENETİM — KAPILAR".

## Karar kaydı (Kelime havuzu)

- **HK1 Dal ve kimlik:** dal `kelime-havuzu`, `main` 4781974'ten; commit kimliği Emre + GitHub noreply (repo-yerel `user.email` noreply); `main`'e birleştirme Emre'nin.
- **HK2 Havuz grup dizisi ve tek metin öğe:** nesne yerine `en\ttr` metni. Neden: hedef durum 800.000 bayt sınırında kalsın (6.850 nesne ~550 KB olurdu; tek metin ~35 bayt/öğe). Kimlik/zaman öğe başına değil grup başına saklanır.
- **HK3 Belirli kart kimliği `h-<anahtar>`:** neden: iki cihaz aynı kelimeyi alırsa birleşince tek kart; kart silinince mezar taşı havuz öğesini bastırır; saklanan sayaç gerekmez (idempotentlik ve çift kart koruması).
- **HK4 Grup iptali iskelet olarak kalır:** neden: "geri al/boşalt" senkronda öbür cihazdan öğeleri geri getirmesin; iskelet ~50 bayt.
- **HK5 Ayar alanları bağımsız doğrulanır:** Boşluk'taki "ikisi birden varsayılan"dan sapma; neden: geçerli kotayı geçersiz eşik yüzünden kaybetmemek (kullanıcı kilitlenmez, ceza yok).
- **HK6 Mezar taşı kuralı `silinen['h-'+anahtar] >= grup.t`:** neden: kartı silinen kelimeyi sonradan yeniden yüklemek mümkün kalsın (yeni grup daha geç), eski yüklemeden havuz yoluyla geri gelmesin.
- **HK7 Boyut koruması iki katmanlı:** sıkı saklama (hedef ≤ 800.000) + `it()`'te 1.000.000 bayt üstünde yazmama ve ekranda açık uyarı. Gerçek Firestore reddi sınanamaz (kimlik bilgisi yok).


## Denetim (Kelime havuzu)

Komut: `node test/gates.mjs`. Tarih: 2026-12-03. Kod commit'i: `b576002` (dal `kelime-havuzu`, `main` 4781974'ten). Sonuç: **30 PASS, 0 FAIL, 0 KESİLDİ** (A1-A8, B1-B4, P1-P4, H1-H10, HB1-HB4). Kanıt: `reports/gates.md`, `reports/gates.json`, ham çıktı `reports/gates.ham/<kod>.txt`. Ek: `node --test test/logic.test.js test/v2.test.js test/rpg.test.js` 29/29, `node test/ui-smoke.mjs` 40/40. Kapı bütçesi: bu hedefte 1 tam koşu (limit 10, bütçe Boşluk modundan bağımsız yeniden başladı); kapı testleri kodlama aşamasında değişmedi.

| Kapı | Ne ölçer | Sonuç |
| --- | --- | --- |
| H1 | yinelenen denetimi, sayılar, aynı metin 2. kez 0 ekler | PASS (9) |
| H2 | havuz kart değil (kelime, kuyruk, XP, rozet etkilenmez) | PASS (5) |
| H3 | kota ve idempotentlik, ayrı sayaç yok | PASS (9) |
| H4 | eşik sınırı, telafi yok | PASS (10) |
| H5 | alma sırası ve kart alanları | PASS (11) |
| H6 | ayar doğrulama, kullanıcı kilitlenmez | PASS (9) |
| H7 | geri alma güvenliği, çalışılmış kart silinmez | PASS (11) |
| H8 | senkron: boyut ≤ 800.000, iki cihaz birleştirme, eski durum, `it()` 1.000.000 bayt koruması | PASS (17) |
| H9 | depo temiz, ağ yok | PASS (7) |
| H10 | eski 16 kapının hepsi PASS (koşucuda türetilir) | PASS |
| HB1 | Emre cümlesi, gerçek headless Chrome, Date taklidi | PASS (24 kontrol) |
| HB2 | yapıştırma = çoklu dosya, sıra dosya adı | PASS (12) |
| HB3 | 360/390 taşma 0, dokunma ≥48 px, koyu tema + azaltılmış hareket, ilk çizim ≤1000 ms | PASS (55) |
| HB4 | çevrimdışı yükleme ve alma | PASS (16) |

Vitrinler (`node test/vitrin-havuz.mjs`, 360×640 ve 390×844): `reports/vitrin-havuz-1.txt` (250 satır: havuz 240, kart 10, Boşluk 10), `-2.txt` (6.850 satır, 29 dosya ters sırayla seçildi; Bugün ve Boşluk sırası 10; ilk çizim ~46 ms; durum 338.146 bayt), `-3.txt` (üç gün ara: kota 10, 30 değil; bekleyen 41 iken 0, 40'a inince kalan kota). Ayrıca 360×640 açık ve koyu temada ekran görüntüsüne bakıldı: okunur, taşma yok.

### Karar kaydı eki

- **HK8 Boşalt düğmesi `.tehlike` değil `button.havuz-tehlike`:** referans denemesinde mevcut `.tehlike` koyu temada kontrastı 4,46 (<4,5) verdi; yeni sınıf ~5,6. Mevcut sınıf değişmedi.
- **HK9 Kotadan yemeyen tutarsız öğe:** zaten kart olan kelime havuzdan düşer ama kotadan sayılmaz (aksi halde ikinci çağrı `alinan > 0` döner, idempotentlik bozulurdu). Yalnız tutarsız öğe kaldıysa durum değişmez, öğe bir sonraki gerçek almada düşer.
- **HK10 Birleşen grubun `t` değeri iki taraftan küçüğü:** birleştirmenin değişmeli olması için.
- **HK11 Boşluk rotasında alma sonrası `yenile()` yok:** oturum ortasında ekran sıfırlanmasın; kartlar alınır, ekran sonraki çizimde tazelenir.
- **HK12 `Veri {X} KB` 1024'le bölünür.**

### Açık / sınırlar

- **U1 (açık):** Boşluk modunun iş yerinde bir gün kullanımı. **U2 (açık):** Emre kendi A listesini yükleyip bir hafta günlük kotayı işletmeli; makineyle geçilemez.
- **Gerçek Firestore sınanmadı** (kimlik bilgisi yok). Boyut `JSON.stringify` ile ölçüldü; `it()` koruması sahte `belge.set` ile sınandı.
- **Boyut payı dar:** yalnız 6.850 havuz 338 KB, ama hedef durum (6.850 havuz + 800 kart yarısı örnek cümleli + 1.500 Boşluk + 500 çalışma) ürün biçimiyle 771.127 bayt, 800.000'e payı ~%3,6. Gerçekte kartlar zamanla birikir; boyut uyarısı (`#havuz-boyut`) 800.000'de görünür, `it()` 1.000.000'de durur.
- **Tahmin gerçeği:** 10/gün ile 6.850 kelime ~685 gün sürer; sınava 115 gün var. Uygulama bunu yalnız sayıyla söyler ("bu hızla havuz N günde biter; sınava M gün var"). Kota artırmak Emre'nin kararı.
- KOTA 10 / ESİK 40 Sky önerisidir, Emre onayı yok; Ayarlar'da değişir.
- Ayarlar'da kota yükseltilince yeni kartlar sonraki `focus`/`visibilitychange`/60 sn/açılışta gelir (kayıtta ayrı tetik yok).
- HB3 ilk çizim ölçümü yavaş makinede kırılabilir (şimdi ~50 ms, sınır 1.000).
- Düğmenin (`#havuz-dosya-sec`) gerçek dosya seçiciyi açtığı otomatik sınanmadı; dosya `DOM.setFileInputFiles` ile seçildi.
- Gerçek dosyalarla (6.850'lik gerçek liste) sınanmadı: repoya liste girmez, testler sentetik. Emre'nin kendi listesiyle ilk yüklemesi U2'nin ilk adımıdır.

### Teslim

`main`'e birleştirme ve push Emre'nin açık "yayınla" izniyle yapıldı (2026-12-03). Teslim durumu: **teslim edildi, U1 ve U2 açık.**

---

# IMPLEMENTATION: Soru bankası (dal `soru-bankasi`, `main` 8cb0f7f'ten)

Kaynak: vault `300-Projects/ales-yds-takip/goal-prompt-soru-bankasi.txt` ve Design.md "Soru bankası". Yukarıdaki Boşluk modu ve Kelime havuzu bölümlerine dokunulmaz. Bu bölüm karar kaydı, sözleşme ve denetimdir. Kodu yazan ajan `test/gate-q*`, `test/gate-qb*`, `test/gates.mjs`, `test/chrome-yardimci.mjs`, `test/hedefler.json`, `test/soru-fixture.js`, `test/soru-pdf-uret.mjs`, `test/vitrin-soru.mjs` dosyalarını değiştirmez (ölçen ≠ üreten); sözleşmeyle çelişen bir test görürse şef (ana oturum) karar verir.

## Amaç ve ölçülen üç şey

Emre'nin indirdiği çıkmış soru PDF'lerinden (ve fotoğraflardan) sorular **cihazda** çıkar (metin katmanı ya da yerel OCR), Emre doğrular, banka IndexedDB'de durur; bankadan: iş yeri için tekli Soru modu (+ "Ayrıldım"), test ve kart kipleri, test PDF'si + cevap yükleme, soru paketi. Ölçülen: (1) hiçbir soru sessizce kaybolmaz, hiçbir okunmuş soru Emre bilmeden "doğru" sayılmaz; (2) "Ayrıldım" hiçbir sayaçta iz bırakmaz; (3) PDF çıktısı test gibi okunur ve cevap yükleme aynı testi iki kez saymaz.

## Pazarlık edilemez (hedeften, kısa)

1. Gerçek ALES/YDS içeriğine dokunulmaz; her test sentetik. 2. Kütüphane yalnız `vendor/<ad>-<sürüm>/` altında hazır dosya, SHA-256 + lisans. 3. Soru `taslak | onayli`; kullanıcı kilitlenmez. 4. Banka ana senkron belgesine girmez (IndexedDB); ana durum `v` 1. 5. Ağ/AI/API yok; OCR Worker'da. 6. "Ayrıldım" ceza değil.

## Dondurulan sabitler (`Logic.SORU_SABIT`, `Object.freeze`, `logic.js`'te; kapı testleri değerleri sabit yazar)

| Ad | Değer | Anlam |
| --- | --- | --- |
| `SIK_HARFLERI` | `['A','B','C','D','E']` | şık harfleri |
| `SORU_NO_UST` | 200 | soru numarası üst sınırı (ayrıştırıcı) |
| `KISA_MIN` | 12 | soru gövdesi bu kadar karakterden kısaysa `kisa` uyarısı |
| `GUVEN_ESIK` | 0.7 | OCR sayfa güveni bunun altındaysa `guven-dusuk` uyarısı |
| `METIN_KATMANI_MIN` | 200 | sayfa başına en az karakter (metin katmanı yeterli sayılır; ayrıca soru numarası kalıbı gerekir) |
| `OCR_DPI` | 200 | OCR için çizim çözünürlüğü |
| `SAYFA_RESIM_UST_BAYT` | 150000 | saklanan sayfa görüntüsü üst sınırı |
| `DOKUNMA_PX` | 48 | en küçük dokunma hedefi |
| `ILK_CIZIM_MS` | 1000 | Soru bankası ekranı ilk çizimi ve Soru modu açılışı (2.400 soru) |
| `UZUN_GOREV_MS` | 250 | OCR sırasında ana iş parçacığında en uzun görev |
| `METIN_ESLESME_MIN` | 0.99 | metin katmanı çıkarmada şık metni tam eşleşme oranı |
| `OCR_DOGRULUK_MIN` | 0.95 | OCR kelime doğruluğu (sentetik, 200 dpi, İngilizce) |
| `ANA_DURUM_UST_BAYT` | 800000 | ana durum JSON üst sınırı (Kelime havuzu H8 ile aynı) |
| `VENDOR_UST_BAYT` | 20000000 | `vendor/` toplam boyut tavanı |
| `OTO_SONRAKI_MS` | 3000 | Soru modunda geri bildirimden sonra sonraki soruya otomatik geçiş |
| `PAKET_TUR` / `PAKET_SURUM` | `'ales-yds-soru-paketi'` / 1 | paket biçimi |
| `DB_AD` / `DB_SURUM` | `'ales-yds-soru'` / 1 | IndexedDB adı ve sürümü |
| `CIHAZ_ANAHTAR` | `'ales-yds-takip:cihaz'` | localStorage; 4 karakterlik rastgele cihaz kimliği |

Hepsi `test/hedefler.json`'a aynı adlarla (yalnız sayısal hedefler) yazılır ve kanıt koşularından önce commit'lenir.

## Dosya düzeni

| Dosya | Rol | DOM |
| --- | --- | --- |
| `logic.js` | yalnız `SORU_SABIT` eklenir; başka değişiklik yok | yok |
| `soru.js` | **saf** mantık, `window.Soru` / `module.exports` (UMD, `logic.js` gibi); Node'da `require('./logic.js')` | yok |
| `soru-depo.js` | IndexedDB + bellek arka ucu, `window.SoruDepo` / `module.exports` | yok (IndexedDB yalnız tarayıcıda) |
| `soru-akis.js` | `ctx` enjekte edilen **async** iş akışı (içe aktarma kaydı, doğrulama, tekli, test, cevap yükleme, paket), `window.SoruAkis` / `module.exports` | yok |
| `soru-ice.js` | tarayıcı: pdf.js yükleme, sayfa çizme/küçültme, metin katmanı okuma, OCR Worker istemcisi; `window.SoruIce` | var (canvas) |
| `soru-ekran.js` | tüm arayüz, `window.SoruEkran`; `app.js` yalnız rota/bağlantı ekler | var |
| `vendor/` | pdf.js, tesseract.js, core, `eng` verisi; `vendor/vendor.js` (yollar), `SHA256SUMS`, `README.md`, lisanslar | — |

`index.html` `soru.js`, `soru-depo.js`, `soru-akis.js`, `soru-ice.js`, `soru-ekran.js` betiklerini `logic.js`'ten sonra, `app.js`'ten önce yükler; hepsi `sw.js` `CEKIRDEK` listesine girer; `vendor/` dosyaları kurulumda değil **ilk kullanımda** `sw.js` çalışma-zamanı önbelleğine (aynı `ADI` önbelleği; sürüm değişince silinir) alınır. `vendor/vendor.js` (UMD; `window.SORU_VENDOR` / `module.exports`) sabit anahtarlar taşır: `{ pdfjs: { modul, worker }, tesseract: { betik, worker, core, dilDizin, diller }, surumler: {...} }`; yollar site köküne göre görelidir ve dosyalar gerçekten vardır. Uygulama kodunda `fetch`/`XMLHttpRequest`/`WebSocket`/`sendBeacon` yoktur (vendor hariç; `import()` ve `new Worker()` serbest).

## Veri modeli

**Ana durum (`durum`) değişmez; `v` 1.** Tek ilişki: bankadan gelen çalışma `durum.soruKayit`'a düşer (kayıt biçimi aşağıda). `durum.hata`'ya yalnız kullanıcı "yanlışları hata defterine ekle" derse yazılır.

**IndexedDB `ales-yds-soru` (sürüm 1), depolar** (hepsi `keyPath: 'id'`):

- `sinavlar`: `{ id, ad, tur: 'yds'|'ales-sayisal'|'ales-sozel', imza, kaynak: 'pdf'|'resim', sayfaSayisi, beklenen, eklendi, guncel, rapor|null }`. `imza` = `ad:boyut:sonDegisiklik` (resimde dosyaların birleşimi); aynı imzalı sınav devam ettirilir.
- `sayfalar`: `{ id: sinavId+':'+no, sinav, no, yontem: 'metin'|'ocr', metin, guven (0..1), resim (Blob ya da bellek arka ucunda Blob/dataURL; ≤ SAYFA_RESIM_UST_BAYT), genislik, yukseklik }`.
- `sorular`: `{ id: sinavId+':'+no (aynı numara ikinci kez çıkarsa +'b','c'), sinav, no, metin, sik: {A..E: metin} (bulunmayan harf anahtarı yok), sikSayisi, paragraf: paragrafId|null, sayfa, guven, uyarilar: [...], durum: 'taslak'|'onayli', cevap: 'A'..'E'|null, konu: ''|konu metni, guncel }`.
- `paragraflar`: `{ id: sinavId+':p'+a+'-'+b, sinav, aralik: [a,b], baslik, metin, sayfa }`.
- `denemeler`: oturum kaydı `{ id, kip: 'tekli'|'test'|'kart', tarih, test: testId|null, cevaplar: [{ soru, secim: harf|null, dogru: true|false|null, sn, t }], guncel }`. Tekli kip için gün başına tek kayıt `id: 'tekli-'+tarih`; test/kart için `id: 'd-'+testId`.
- `testler`: `{ id: 'T-NNNN', ad, tarih, kip: 'pdf'|'ekran-sinav'|'ekran-ogrenme'|'kart', sorular: [soruId...] (sıra), tohum, anahtarDahil: bool, sureDk: 0|n, bitti: bool, cevap: {soruId: harf|null}|null, sonuc: {...}|null, guncel }`.
- `meta`: `{ id, ... }`; kullanılan kimlikler: `'tekli'` → `{ id:'tekli', tohum, sira: [soruId...], konum, filtre }` (Soru modu kuyruğu), `'oturum'` → ekranda süren test/kart (`{ id:'oturum', testId, konum, ... }`).

**`durum.soruKayit` kaydı (bankadan):** `{ id, tarih, sinav: 'ales'|'yds' (mevcut CALISMA_ALANLARI anahtarları), konu, soru: n, sn?: toplam, guncel, kaynak: 'sb' }`. İki biçim:
 - Tekli Soru modu: **gün + alan + konu + cihaz başına tek toplam kayıt**, `id = 'sb-'+tarih+'-'+alan+'-'+konuAnahtar(konu)+'-'+cihaz`; her cevap `soru`yu 1, `sn`yi süre kadar artırır. (Neden: soru başına kayıt 2.400 cevapta ~300 KB eder ve H8'in 800.000 sınırını aşar; cihaz kimliği iki cihaz aynı gün yazınca birleşmede sayının ezilmemesi içindir.)
 - Test/kart oturumu ve cevap yükleme: **test başına tek kayıt**, `id = 'sb-'+testId`, `soru` = o testte cevaplanan (boş olmayan) soru sayısı; aynı test tekrar sonuçlanınca **üzerine yazılır** (çift sayım yok).
`konuAnahtar(konu)`: küçük harf, harf-rakam dışı `-`, en çok 24 karakter, boşsa `'x'`.

## `soru.js` (saf; `Soru.*`)

- `sayfaMetni(ogeler, secenek)` → `{ metin, sutun: 1|2 }`. `ogeler: [{ str, x, y, w, h }]` (pdf.js metin öğeleri; `y` PDF koordinatı: büyük = yukarıda), `secenek: { genislik }`. Aynı satır = dikey fark ≤ `h*0.5`; satır içi soldan sağa, boşluk uygun yerde. İki sütun tespiti: öğelerin başlangıç `x`'leri sayfa genişliğinin ortasında belirgin boşlukla iki öbeğe ayrılıyorsa (her öbek ≥ %20 öğe) **önce sol sütun yukarıdan aşağı, sonra sağ sütun** okunur.
- `sayfaYontemi(metin)` → `'metin'` ya da `'ocr'`: karakter sayısı (boşluksuz) ≥ `METIN_KATMANI_MIN` **ve** satır başında `^\s*\d{1,3}\s*[.)]\s` kalıbı en az 2 kez geçiyorsa `'metin'`, değilse `'ocr'`.
- `ayristir(sayfalar, secenek)`: `sayfalar: [{ no, metin, guven? }]` (metin `\n` satırlı, sütun sırası uygulanmış), `secenek: { sinav: 'S1', beklenen?: n }` → `{ sorular, paragraflar, ham, rapor }`.
  - **Soru başı:**  (numaradan sonra metin olmayabilir: paragraf sorusunda numara tek başına `17.` satırıdır), numara 1..`SORU_NO_UST`, **ve** bu satırdan sonraki 30 satır içinde `A` şık işaretli bir satır varsa (şık işareti: satır başı ya da boşluktan sonra `(A)`, `A)` ya da `A.` ardından boşluk). Aksi hâlde satır önceki bloğun devamıdır (cümle içi sayılar soru başı olmaz).
  - **Şık:** harfler sırayla A→B→C→D→E aranır; sıra dışı harf şık başı değildir (devam metnidir). Aynı satırda birden çok şık olabilir (`A) x   B) y   C) z`). Şık metni bir sonraki şıka ya da sonraki soru başına kadar sürer (çok satırlı olabilir). Soru gövdesi = numara satırının kalanı + şıktan önceki satırlar.
  - **Paragraf başlığı:** `/questions?\s+(\d+)\s*[-–]\s*(\d+)\s+(?:are|is)\s+based\s+on/i` ya da `/(\d+)\s*[-–]\s*(\d+)\.?\s*sorular[ıi]/i` (ve satırda `parça` ya da `paragraf` geçer). Başlıktan sonra, aralığın ilk numaralı soru başına kadarki satırlar paragraf metnidir; `a..b` numaralı sorular `paragraf` kimliğini taşır (`aralik` dışına taşan numara paragrafı bitirir).
  - **Çift numara:** aynı numara ikinci kez soru başı olursa o da korunur (kimliğe `b`, `c` eki), `uyarilar` içinde `'kopya-numara'`. **Hiçbir blok atılmaz:** soru olarak tanınmayan metin `ham`'a `{ sayfa, metin }` girer; şıksız ama numaralı kalan blok `ayristirilamadi` uyarısıyla soru olarak korunur.
  - **Uyarılar (`soru.uyarilar`, metin etiketleri):** `'sik-sayisi'` (şık sayısı ≠ 5), `'kisa'` (gövde < `KISA_MIN`), `'guven-dusuk'` (sayfa güveni < `GUVEN_ESIK`), `'numara-sicramasi'` (önceki sorudan numara farkı > 1, yeni sayfa başında değil), `'kopya-numara'`, `'ayristirilamadi'`. `sayfa` = sorunun başladığı sayfa; `guven` = o sayfanın güveni (yoksa 1); `durum` daima `'taslak'`; `cevap` `null`; `konu` `''`.
  - **`rapor`:** `{ bulunan (farklı numara sayısı), blok (toplam soru bloğu), beklenen (secenek.beklenen ya da bulunan en büyük numara), eksik: [no], cift: [no], sikEksik: [no], kisa: [no], dusukGuven: [no], sicrama: [no], ayristirilamayan: n, ozet }`. `ozet` = `"{bulunan}/{beklenen} soru bulundu"` + (`eksik` varsa `", eksik: 23, 61"`) + (`cift` varsa `", çift numara: 40"`) + (`sikEksik` varsa `", şık sayısı 5 olmayan: 14"`) + (`kisa` varsa `", çok kısa: …"`) + (`dusukGuven` varsa `", düşük güven: …"`); numaralar artan, `, ` ile.
- `supheliMi(soru)` → `soru.uyarilar.length > 0 && soru.durum !== 'onayli'`; `supheliler(sorular)` → şüpheli soruların dizisi (numaraya göre).
- `cevapAyristir(metin, secenek)` → `{ cevaplar: [{ no, harf: 'A'..'E'|null }], uyarilar: [{ tur, metin }], bicim: 'numarali'|'duz' }`; `secenek: { sayi?: n }`. Kabul: **numaralı** `1-A 2-C`, `1.A 2.C`, `1) A`, `1:A`, `1 A` (ayraç `-`, `.`, `)`, `:` ya da boşluk), satır ve boşluk/virgül ayraçlı; **düz** harf dizisi `ACEBD`, `A C E B D`; küçük harf kabul; boş = `X`/`x`/`-`/`_` (`5-X`, `5--` geçerli). Bozuk parça **uyarı** olur (`tur: 'bozuk'`), bütün girişi reddetmez; tekrar eden numara: sonuncusu geçerli + `'tekrar'` uyarısı; `sayi` verilmiş ve bulunan sayı ≠ `sayi` ise `'sayi-uyusmuyor'` uyarısı, yine de uygulanır. Numarasız giriş 1'den sırayla numaralanır. Hiçbir giriş istisna fırlatmaz; boş metin → `cevaplar: []`.
- `puanla(girdi)` → `{ dogru, yanlis, bos, anahtarsiz, soru, puan|null, net|null }`. `girdi: { tur: 'yds'|'ales-sayisal'|'ales-sozel', sorular: [soruId...], cevap: {soruId: harf|null}, anahtar: {soruId: harf|null} }`. `bos` = cevap `null`; `anahtarsiz` = cevap verilmiş ama anahtar `null` (doğru/yanlışa girmez); `soru` = `sorular.length`; YDS'de `puan = Logic.ydsPuan(dogru, soru)`, ALES'te `net = Logic.alesNet(dogru, yanlis)` (diğeri `null`).
- `rastgele(tohum)` → `() => [0,1)` (mulberry32; aynı tohum aynı dizi).
- `cozumDurumu(denemeler)` → `{ [soruId]: { n, son: 'dogru'|'yanlis'|'cevapsiz', t } }`: yalnız `secim` boş olmayan cevaplar; `son` = en son cevap (`t` büyük); `dogru: null` → `'cevapsiz'`.
- `cekilis(sorular, secenek)` → `{ sira: [soruId...], tohum, toplam }`. `secenek: { sinav?: id, konu?: metin, cozulmemis?: bool, yanlis?: bool, taslaksiz?: bool, sayi?: n, tohum: n, cozum: cozumDurumu çıktısı }`. Süzgeçler VE ile birleşir (`cozulmemis`: `cozum`de yok; `yanlis`: `son === 'yanlis'`; `taslaksiz`: `durum === 'onayli'`). Birim = bağımsız soru ya da **paragraf grubu** (aynı `paragraf`lı süzgeçten geçen sorular, numara sırasıyla bitişik); birimler `id`'ye göre sıralanıp `rastgele(tohum)` ile Fisher-Yates karıştırılır (girdi sırasından bağımsız, aynı tohum aynı sıra); `sayi` varsa birimler bu sınıra kadar alınır (sığmayan paragraf grubu parçalanmaz: ilk birim hep girer, sonra sığan birimler); `sira`da tekrar yok; boş havuz → `{ sira: [], toplam: 0 }` (istisna yok).
- `tekliKuyruk(sorular, secenek)` → `{ tohum, sira: [soruId...], konum: 0 }` (`cekilis` + sayısız; varsayılan süzgeç `cozulmemis: true`); `tekliSimdiki(k)` → `soruId|null`; `tekliIlerle(k)` → yeni kuyruk (konum+1); `tekliSonra(k)` → baştaki soru sona taşınır, konum aynı; `tekliAyrildim(k)` → **aynı kuyruk** (değişmeden; baştaki soru başta kalır). Hepsi girdiyi değiştirmez.
- `kayitUret(durum, bilgi, simdi)` → yeni `durum` (saf): `bilgi: { tur: 'gun'|'test', tarih, alan: 'ales'|'yds', konu, soru, sn, cihaz, testId? }`. `gun`: yukarıdaki gün toplam kaydını bulur/oluşturur ve `soru`/`sn`yi artırır; `test`: `'sb-'+testId` kaydını **kurar ya da üzerine yazar** (`soru` = verilen sayı). `durum.guncel` ilerler.
- `hataKaydi(soru, sinavAd, tarih)` → `{ id: 'sbh-'+soru.id, tarih, sinav: 'ales'|'yds', konu: soru.konu||'Soru bankası', neden: 'Bilgi eksiği', not: sinavAd+' #'+soru.no, cozuldu: false }` (kimlik belirli: ikinci ekleme çift kayıt yapmaz).
- `testKimligi(tohum, varOlanlar)` → `'T-'+4 hane` (1000..9999); `varOlanlar`da varsa artırır; boşluk yoksa istisna fırlatmaz.
- `paketDogrula(nesne)` → `{ ok: bool, hata?: metin }`; `paketUret(veri, secenek)` → paket nesnesi `{ tur: PAKET_TUR, surum: PAKET_SURUM, tarih, sinavlar, sorular, paragraflar, denemeler, testler, sayfalar? }` (`secenek.resim` açıksa `sayfalar` dataURL ile, varsayılan kapalı); `paketBirlestir(mevcut, paket)` → `{ yeni: {sinavlar, sorular, paragraflar, denemeler, testler, sayfalar}, rapor: { eklendi, atlandi, korunan, uyarilar } }`: kimliği aynı olan kayıt çift olmaz; **onaylı soru taslakla ezilmez** (ikisi de onaylıysa/ikisi de taslaksa `guncel` büyük olan kalır); denemelerde `cevaplar` `(soru, t)` ile birleşir.
- `bicimle*` yardımcıları (isteğe bağlı) kod ajanının serbestliğidir, sözleşmede değil.

## `soru-depo.js`

`SoruDepo.ac({ bellek?: bool, ad?: metin })` → `Promise<Depo>`. `bellek: true` ya da IndexedDB yoksa **bellek arka ucu**; aynı `ad` aynı yedek depoyu paylaşır (kapat-aç ile veri durur; testlerde "sekme kapat-aç" bu yolla). `Depo`: `al(depo, id)`, `koy(depo, nesne)` (anında kalıcı; `await` bitince okuma görür), `sil(depo, id)`, `hepsi(depo)`, `ara(depo, alan, deger)`, `say(depo)`, `temizle(depo)`, `kapat()`, `bellek: bool`. Depo adları: `sinavlar sayfalar sorular paragraflar denemeler testler meta`. `SoruDepo.kalicilik()` → `Promise<bool>` (`navigator.storage.persist()`; yoksa/reddedilirse `false`; istisna fırlatmaz). `SoruDepo.sil(ad)` yardımcıdır.

## `soru-akis.js` (async; hepsi `ctx` alır)

`ctx = { depo, durum: () => durum, durumDegistir: (fn) => void (fn eski durumu alır, yenisini döner, kalıcılaştırır), simdi: () => ms, bugun: () => 'YYYY-MM-DD', cihaz: metin }`. Tüm yazımlar `await` bittiğinde depoda görünür; hiçbir akış istisna fırlatmaz, hata `{ hata }` alanıyla döner.

- İçe aktarma: `sinavAc(ctx, { ad, tur, imza, kaynak, sayfaSayisi, beklenen })` → `sinavId` (aynı `imza` varsa mevcudu döner ve yeni açmaz); `sinavBul(ctx, imza)`; `sayfaKaydet(ctx, sinavId, sayfa)`; `bitenSayfalar(ctx, sinavId)` → `[no]` artan; `sorulariCikar(ctx, sinavId)` → `rapor` (kayıtlı sayfaları `Soru.ayristir` ile çıkarır; yeniden çıkarmada **onaylı soruya ve elle düzenlenmiş soruya dokunulmaz**, taslaklar yeniden yazılır; `sinavlar.rapor` güncellenir).
- Doğrulama: `soruGuncelle(ctx, soruId, yama)` (`metin`, `sik`, `cevap`, `konu`; `durum` değişmez), `onayla(ctx, soruId)`, `tumunuOnayla(ctx, sinavId)` → sayı, `anahtarUygula(ctx, sinavId, metin)` → `{ uygulanan, uyarilar }` (`cevapAyristir` ile; anahtarda olmayan soru `cevap: null` kalır, olanın `cevap`ı yazılır), `aralikAta(ctx, sinavId, 'a-b', konu)` → sayı, `sinavSil(ctx, sinavId)`, `bankaOzet(ctx)` → `{ sinav, soru, onayli, taslak, paragraf, test, deneme }`.
- Tekli (Soru modu): `tekliKur(ctx, { tohum?, yeniden? })` (`meta/tekli` yoksa ya da `yeniden` ise kurar: varsayılan süzgeç çözülmemiş + taslaksız değil [taslak da gelir], tüm soru), `tekliSimdiki(ctx)` → `{ soru, paragraf|null, konum, kalan }|null`, `tekliCevapla(ctx, soruId, secim, sn)` → `{ dogru: true|false|null, dogruHarf, kalan }` (cevabı `denemeler/tekli-<tarih>`'e yazar, `kayitUret(gun)` ile `soruKayit`ı artırır, kuyruğu ilerletir; `secim` geçersizse hiçbir şey yazmaz), `tekliAyrildim(ctx)` → `{ soru }` (**hiçbir depo/durum yazımı yapmaz**; baştaki soru başta kalır), `tekliSonra(ctx)` (kayıt yok; soru sona), `tekliSayac(ctx)` → bugün cevaplanan soru (`denemeler/tekli-<tarih>` cevap sayısı).
- Test: `testHazirla(ctx, { ad?, sayi, filtre, tohum, kip: 'pdf'|'ekran-sinav'|'ekran-ogrenme'|'kart', anahtarDahil?, sureDk? })` → `test` (`testler`e yazılır; boş havuzda `{ hata }`); `testCevapYukle(ctx, testId, girdi)` (`girdi`: metin ya da `{soruId|no: harf}`; `cevapAyristir` + `puanla`; `testler` ve `denemeler/d-<testId>` güncellenir, `kayitUret(test)` ile `sb-<testId>` kaydı yazılır; **ikinci kez aynı test**: üzerine yazar) → `{ sonuc, guncellendi: bool, uyarilar }`; `hataEkle(ctx, testId)` → `{ eklenen }` (yalnız `yanlis` cevapların `hataKaydi`; tekrarında çift kayıt olmaz); `testler(ctx)` → en yeni üstte.
- Paket: `paketDisa(ctx, { resim?: bool })` → paket nesnesi; `paketIce(ctx, metinYaDaNesne)` → `{ rapor, uyarilar, hata? }` (bozuk paket: `hata` dolu, **depoda hiçbir şey değişmez**).

## Arayüz (kimlikler testin dayanağıdır)

Rotalar: mevcut sekmeler aynı; yeni rotalar sekme çubuğuyla birlikte kapak ve oyun katmanını kapatır (Boşluk gibi): `#soru-modu` (tekli), `#soru-test` (ekran testi), `#soru-kart` (kart kipi), `#soru-pdf` (test PDF önizlemesi). `window.__soru` test kancası: `{ depo, ctx, akis, ice, hazir: Promise }` (`hazir` depo açılıp bankaya ilk bakıldığında çözülür).

**Bugün:** Boşluk düğmesinin yanında `<a id="soru-modu-ac" href="#soru-modu">Soru modu</a>` (≥ 48 px).

**Soru çöz sekmesi:** mevcut bölümlerden sonra `<section id="soru-banka" class="kart">`:
 - `#sb-ozet` (`N soru · M onaylı · K taslak · D deneme`), `#sb-kalicilik` (kalıcılık reddedilirse bir uyarı metni: "Tarayıcı depoyu kalıcı yapmadı…"; yoksa boş), `#sb-liste` içinde sınav başına `.sb-sinav[data-id]` (ad, soru sayısı, taslak sayısı, `.sb-dogrula`, `.sb-anahtar-ac`, `.sb-sil`).
 - **İçe aktar:** `#sb-dosya` (`input[type=file]`, `accept=".pdf,application/pdf,image/*"`, `multiple`, `hidden`; PDF ise tek dosya) + `#sb-dosya-sec` (düğme); `#sb-ad`, `#sb-tur` (`yds|ales-sayisal|ales-sozel`), `#sb-beklenen` (varsayılan 80 / 50). Sayfa seçici `#sb-sayfalar`: küçük resimler `.sb-kucuk[data-no]` içinde `.sb-sayfa-sec` (checkbox, varsayılan hepsi seçili), `#sb-ilk`, `#sb-son` (aralık). `#sb-basla` ("Soruları çıkar"), `#sb-ilerleme` (`role=progressbar`, metin `Sayfa 3/6 · OCR` ya da `· metin`), `#sb-iptal`. Sonuç `#sb-rapor` (`role=status`, `rapor.ozet`) ve doğrulama ekranı kendiliğinden açılır.
 - **Doğrulama** `#sb-dogrulama`: `#sb-eksik` (eksik numaralar), `#sb-supheli` (checkbox "Yalnız şüphelileri göster", varsayılan açık), `#sb-tumunu-onayla`, her soru `.sd-soru[data-id]`: `img.sd-sayfa` (kaynak sayfa), `.sd-etiket` (`taslak`/`onaylı`/`ayrıştırılamadı`), `textarea.sd-metin`, `input.sd-sik[data-harf]`, `select.sd-cevap`, `select.sd-konu` (mevcut `KONULAR` listesinin ad değerleri; boş olabilir), `.sd-onayla`; toplu atama `#sb-aralik` (`1-10`), `#sb-aralik-konu`, `#sb-aralik-uygula`; resmî anahtar `#sb-anahtar` (textarea), `#sb-anahtar-uygula`, `#sb-anahtar-sonuc` (`role=status`); `#sb-dogrulama-kapat`.
 - **Çöz formu** `#sb-coz`: `#sbf-sinav`, `#sbf-konu`, `#sbf-cozulmemis`, `#sbf-yanlis`, `#sbf-taslaksiz` (checkbox'lar), `#sbf-sayi`, `#sbf-tohum`, `#sbf-kip` (`ekran-sinav|ekran-ogrenme|kart`), `#sbf-sure` (dk, 0 = süresiz); düğmeler `#sb-test-baslat` (→ `#soru-test` ya da `#soru-kart` kipe göre), `#sb-pdf-hazirla` (→ `#soru-pdf`), `#sbf-anahtar-dahil` (checkbox, PDF'e anahtar sayfası, varsayılan kapalı), bağlantı `#sb-soru-modu` (→ `#soru-modu`).
 - **Cevap yükle** `#sb-cevap`: `#sbc-test` (select, en yeni üstte), `#sbc-metin` (textarea), `#sbc-uygula`, `#sbc-izgara` (1..N, `.sbc-sik[data-no][data-harf]` dokunma düğmeleri), `#sbc-sonuc` (`role=status`: `doğru/yanlış/boş`, puan ya da net, `güncellendi` ikinci yüklemede).
 - **Paket** `#sb-paket`: `#sb-paket-disa` (düğme; dosya indirir), `#sb-paket-resim` (checkbox, varsayılan kapalı), `#sb-paket-dosya` (`input[type=file]`, hidden) + `#sb-paket-ice`, `#sb-paket-sonuc` (`role=status`).

**Soru modu `#soru-modu`:** `#sm-sayac` (`bugün 4 soru`), `#sm-paragraf` (varsa), `#sm-soru`, `#sm-etiket` (taslak ise "taslak"), `#sm-sikler` içinde `button.sm-sik[data-harf]` (≥ 48 px, yüksek), cevap sonrası seçilen `.yanlis` ya da `.dogru`, doğru şık `.dogru` (anahtarı olmayan soruda renk yok, `#sm-notu`: "cevap yok"); `#sm-sonraki` (hemen geç), otomatik geçiş `OTO_SONRAKI_MS` sonra; `#sm-ayrildim` ("Ayrıldım", her an görünür) → `#sm-ayrildi` ("Soru seni bekliyor") + `#sm-don`; `#sm-sonra` ("Sonra"); `#sm-bos` (kuyruk bitince) + `#sm-yeniden`; `#sm-sayfa` ("Sayfayı göster", kesilebilir). Bildirim/ses/titreşim/konfeti yok; oyun katmanı bu rotada kapalıdır.

**Test `#soru-test`:** `#st-liste` içinde `.st-soru[data-id]` (ya da `#st-optik` görünümü), `.st-sik[data-soru][data-harf]`, `#st-sure` (süreli ise geri sayım), `#st-bitir`; sonuç `#st-sonuc` (`#st-dogru`, `#st-yanlis`, `#st-bos`, `#st-puan`); `#st-hata-ekle` (düğme, tek dokunuşla yanlışları hata defterine; varsayılan **eklemez**). Öğrenme kipinde cevap anında yeşil/kırmızı. **Kart `#soru-kart`:** `#sk-soru`, `#sk-sik-goster` (toggle), `#sk-sikler`, `#sk-goster` ("Cevabı göster"), `#sk-cevap`, `#sk-bildim`, `#sk-bilemedim`, `#sk-bitir`. İkisi de bitince `testCevapYukle` yolunu kullanır (aynı sonuç kaydı).

**Test PDF'si `#soru-pdf`:** ekranda önizleme `#pdf-sayfa` ve `#pdf-yazdir` ("Yazdır / PDF'e kaydet" → `window.print()`). `@media print`: `@page { size: A4; margin: 14mm }`, yalnız `#pdf-sayfa` görünür; `.pdf-baslik` (test adı, tarih, `N soru`, test kimliği `T-NNNN`), iki sütun (`column-count: 2`), `section.pdf-grup` (paragraf + bağlı sorular aynı bölüm), `.pdf-paragraf` ve `.pdf-soru[data-no]` `break-inside: avoid` (soru ve şıkları sayfa arasında bölünmez), şıklar `.pdf-sik` (`A) metin`); son bölüm `.pdf-optik` (`break-before: page`, başlık "Optik cevap formu", her soru için `no` ve `A B C D E` daireleri); `anahtarDahil` ise **en sonda ayrı sayfa** `.pdf-anahtar` ("Cevap anahtarı"), değilse hiç yok; sayfa görüntüsü yok.

**Görünüm:** tüm yeni düğme/girdi ≥ 48 px, 360×640 ve 390×844'te yatay taşma yok, koyu tema + `prefers-reduced-motion` altında okunur (kontrast ≥ 4,5), animasyon yok; Emre'nin Dark Reader'ı için `darkreader-lock` zaten sayfada.

## İçe aktarma hattı (`soru-ice.js`; Chrome kapılarıyla sınanır)

`SoruIce.dosyaAc(File[])` → `{ kaynak, sayfaSayisi, imza, sayfaResmi(no, genislik) }`; `SoruIce.sayfaIsle(no, secenek)` → `{ yontem, metin, guven, resim }`: PDF'te `getTextContent` → `Soru.sayfaMetni` → `Soru.sayfaYontemi`; `'ocr'` ise sayfa `OCR_DPI`'de çizilir ve tesseract.js Worker'ında okunur (ilerleme geri çağrısı sayfa n/N); resim dosyasında doğrudan OCR. Sayfa görüntüsü ≤ `SAYFA_RESIM_UST_BAYT` JPEG/WebP (kalite/genişlik düşürülür). Yarıda kesilirse ya da `#sb-iptal` ile durdurulursa biten sayfalar kayıtlıdır; aynı `imza` ile yeniden başlayınca yalnız eksik sayfalar işlenir. Test kancası: `window.__soru.ice.ocrSayac` (OCR'lanan sayfa sayısı, artar), `window.__soru.ice.ocrSureleri` (sayfa → ms). Metin katmanı eşiği ve OCR süreleri bu bölümün "Sapmalar"ında yazılır.

## Kapılar

A katmanı: `gate-q1-ayristirici` … `gate-q10-kacis` (`node --test`, Node 22; `soru.js`, `soru-depo.js` bellek arka ucu, `soru-akis.js`). Q11 = eski 30 kapı + birim + ui-smoke (koşucuda türetilir). B katmanı: `gate-qb1-metin-pdf.mjs` … `gate-qb7-paket-tasima.mjs` (gerçek headless Chrome, CDP). Sentetik girdi: `test/soru-fixture.js` (saf, damgalı) ve `test/soru-pdf-uret.mjs` (Chrome `Page.printToPDF` ile sentetik PDF; taranmış sürüm sayfa görüntülerinden). Dondurulan hedefler `test/hedefler.json` (kanıt koşusundan önce commit'li).

## Sözleşme açıklamaları (test yazarı belirsizlikleri, şef kararı 12-03; sözleşmeyle birlikte bağlayıcı)

- `tekliSimdiki(ctx)` → `{ soru: soruNESNESİ, paragraf: paragrafNESNESİ|null, konum, kalan }` (kimlik değil, depodaki kayıt).
- `rapor.sicrama`: sıçramaya neden olan, yani önceki numaradan farkı > 1 olan sorunun numarası (atlanandan SONRAKİ soru); sayfa başındaki soruda sıçrama sayılmaz.
- `cekilis().toplam`: süzgeçten geçen havuzun soru sayısı (`sayi` sınırından ÖNCE); `sira.length` ≤ `toplam`.
- `tekliSonra`: `sira[konum]` sona taşınır, `konum` aynı kalır.
- `tumunuOnayla(ctx, sinavId)` → o çağrıda YENİ onaylanan soru sayısı (hepsi zaten onaylıysa 0).
- `sayfaKaydet(ctx, sinavId, sayfa)` `id` (`sinavId+':'+no`) ve `sinav` alanlarını kendisi doldurur; çağıran göndermişse üzerine yazar.
- `testCevapYukle(ctx, testId, girdi)`: metin girdisinde numara = testteki sıra (1..N); nesne girdisinde anahtar soru kimliği ya da testteki sıra numarası olabilir; dönen `sonuc` `puanla` alanlarını (`dogru, yanlis, bos, anahtarsiz, soru, puan, net`) taşır.
- Şıksız numaralı satır (sonraki 30 satırda `A` şık işareti yok): ayrı soru olmaz, önceki bloğun devamıdır (önceki blok yoksa `ham`'a girir); `ayristirilamadi` uyarısı, soru başı kuralını geçen ama şıkları tutarsız (örn. yalnız `A` bulunup sıra bozulan) bloklarda verilir. Hiçbir metin kaybolmaz.
- `tekliCevapla`: `secim` `A..E` dışı (null, boş metin, sayı, birden çok harf dahil) ise hiçbir şey yazmaz, `{ hata }` döner.
- `anahtarUygula`: `cevapAyristir`e sınavın soru sayısını `sayi` olarak geçirir ve uyarıları `uyarilar`da döndürür (uyuşmazlıkta da uygular).
- `paketIce` `rapor` alanları: `{ eklendi, atlandi, korunan, uyarilar }`, her biri sayı ya da dizi (`uyarilar` dizi); sayılar kayıt türleri toplamıdır.
- **Arayüz (QB test yazarı belirsizlikleri, şef kararı):** (a) Test PDF'sinde `.pdf-soru[data-no]` ve optik form numarası = testteki SIRA (1..N), özgün soru numarası değil. (b) Sayfa seçicide `#sb-ilk`/`#sb-son` aralık girdileri ile `.sb-sayfa-sec` onay kutuları birbirine bağlıdır: aralık değişince kutular, kutu değişince aralık güncellenir; ikisi de `input`/`change` olaylarını dinler. (c) `#sbc-sonuc` metni: `{D} doğru, {Y} yanlış, {B} boş` + YDS'de ` · YDS puanı {x}` / ALES'te ` · ALES neti {x}` (ondalık ayraç virgül) + ikinci yüklemede ` · güncellendi`. (d) `#sb-ilerleme` metni `Sayfa {n}/{N} · OCR` ya da `Sayfa {n}/{N} · metin`. (e) `#sb-paket-disa` indirmeyi `Blob` + `a[download]` ile başlatır ve paket nesnesini `window.__soru` aracılığıyla da okunur bırakır (`akis.paketDisa`). (f) `.pdf-grup` paragraf ve bağlı soruları tek `section`da tutar; paragraf metni ilk bağlı sorudan önce ve aynı sayfada başlar (sayfa farkı ≤ 1 kabul).
- Büyük banka testleri (2.400 soru) 25 sn içinde bitecek hızda olmalı: `sorulariCikar`/`sinavAc` tek işlemde toplu yazım yapar (soru başına ayrı işlem bekleme yok).

## Karar kaydı (Soru bankası)

- **SK1 Dal ve kimlik:** dal `soru-bankasi`, `main` 8cb0f7f'ten; commit kimliği Emre + GitHub noreply, imza satırı yok; `main`'e birleştirme Emre'nin.
- **SK2 Banka IndexedDB'de, ana durum dokunulmaz:** senkron belgesi 1 MiB sınırında (hedef durum ~771 KB), sayfa görüntüleri ve yüzlerce soru oraya sığmaz; bankadan yalnız küçük toplam kayıtlar `soruKayit`a düşer.
- **SK3 `soruKayit` toplulaştırma:** tekli Soru modu için gün+alan+konu+cihaz başına tek kayıt, test için test başına tek kayıt (`sb-<testId>`, üzerine yazılır). Neden: soru başına kayıt 800.000 sınırını aşar; test başına tek kayıt cevap yüklemeyi idempotent yapar.
- **SK4 Test/kart oturumu de bir `testler` kaydıdır ve `testCevapYukle` yoluyla sonuçlanır:** tek sonuç yolu = tek idempotentlik kanıtı.
- **SK5 Ayrıldım hiçbir şey yazmaz:** `tekliAyrildim` depo ve durum yazımı yapmaz; kuyruk baştaki soruyu zaten başta tutar.
- **SK6 Paketle taşıma:** Firestore alt koleksiyonu kural değişikliği ister (Emre yapacak); şimdilik "Soru paketi" JSON dosyası, sayfa görüntüsü isteğe bağlı (varsayılan kapalı).
- **SK7 Kütüphane seçimi `vendor/vendor.js` ile sabitlenir:** uygulama kodu yolları dizgi olarak bilir; seçilen sürüm, varyant ve boyut "Sapmalar"da yazılır.

## Sapmalar (Soru bankası)

- **Kütüphane sürümleri ve boyut:** pdf.js 6.5.438 `legacy` derlemesi, tesseract.js 7.0.0, tesseract.js-core 7.0.0 tek varyant `simd-lstm`, tessdata_fast 4.1.0 `eng` + `tur`. `vendor/` toplam 14.654.738 bayt (tavan 20.000.000; kesme sırasındaki 1. madde, `tur`, kesilmedi, sığdı). SHA-256'lar `vendor/SHA256SUMS`'ta, kapı Q8 denetler.
- **pdf.js yükleme biçimi:** eski H9/A5 kapıları yeni kodda `import(` desenini yasaklar; kapı gevşetilmedi. Modül, `soru-ice.js` içinden `<script type="module" src="soru-pdfjs.js">` ile yüklenir; `soru-pdfjs.js` (vendor dışı, 2 satır) `vendor/pdfjs-6.5.438/pdf.min.mjs`'i içe alıp `window.__soruPdfjs`'e koyar. Sürüm değişirse `vendor/vendor.js` ve `soru-pdfjs.js` birlikte güncellenir.
- **Metin katmanı eşiği:** sayfada ≥ `METIN_KATMANI_MIN` = 200 karakter ve soru numarası kalıbı varsa doğrudan metin, yoksa 200 dpi OCR (`OCR_DPI`).
- **Resmî PDF düzeni (12-04, gerçek 2021 YDS/1 dosyasıyla bulundu, kapı Q12):** sentetik dosyalar bu kusurları göstermemişti. (1) `sayfaYontemi`: tek soruluk sayfa (uzun şıklı çeviri, son soru) ve numarası tek başına `17.` duran paragraf sayfası da `'metin'` sayılır (numara + en az 1 şık satırı, ya da numara sayısı ≥ 2); eskiden OCR'a düşüyor, filigranlı sayfada OCR metni bozuluyordu. (2) Soru başı numaradan sonra metinsiz olabilir; şık penceresi 14 → 30 satır (65. soruda A şıkkı 17 satır sonra); sıradaki sorunun numarası şıksız göründüyse ya da grup başlığına gelindiyse arama durur. (3) `N-M: For these questions…` grup başlığı (iki-üç satır) soruyu böler, önceki sorunun son şıkkına yapışmaz; yalnız `according to the passage` / `spaces in the passage` içeren gruplar ortak paragraf olur. (4) Sayfa üst/alt bilgisi (sayfaların ≥ %30'unda aynen tekrarlanan kısa satır) ve sayfa numarası dizisi ayıklanır; soru/şık/grup kalıbındaki satır asla gürültü sayılmaz. (5) `END OF THE TEST` / `CHECK YOUR ANSWERS` soruyu keser. (6) `C)III` gibi romen rakamlı şık tanınır. (7) Paragrafa bağlı boş soru gövdesi `kisa` uyarısı vermez. (8) PDF'in sonundaki cevap anahtarı sayfası (≥ 10 satır `1. C`) soru akışından çıkarılır; `ayristir` `anahtar` ve `anahtarSayisi` döndürür, `sorulariCikar` boş cevapları ondan doldurur (kullanıcının yazdığına ve onaylı soruya dokunmaz) ve raporun özetine yazar. Gerçek dosya: 66/80 → 80/80, 80 soruda 5 şık, anahtar 80/80.
- **OCR süreleri (sentetik, taranmış 3 sayfa, headless Chrome masaüstü, `eng`):** sayfa başına ≈ 2,5-2,9 sn (2.832 / 2.518 / 2.463 ms), toplam ≈ 8,6 sn. Gerçek tarama, eğik/gürültülü sayfa ve telefon bundan yavaş olur; ölçülmedi.
- **Boyut vitrini (2.400 soru + 600 sayfa görüntüsü, masaüstü headless Chrome):** tohumlama ≈ 2,6 sn; Soru bankası ilk çizimi ortanca 148 ms, Soru modu açılışı ortanca 55 ms (hedef ≤ 1.000); metin kayıtları JSON 1.399.471 bayt, sayfa görüntüleri toplam 18.000.000 bayt (sentetik, sayfa başı ≈ 30 KB), `storage.estimate` ≈ 20 MB (tahmin). Gerçek telefonda sınanmadı.
- **QB6 (12-03):** OCR/service worker kilitlenmesi yoktu; kök neden dosya seçimi işleyicisinde yeni dosya yüklenirken eski sayfa küçük resimlerinin DOM'da kalmasıydı (kapı yardımcısı onları "yeni dosya hazır" sanıp kapalı düğmeye tıklıyordu). Ürün düzeltmesi: `sayfalar.textContent = ''` (commit 35ea499). Yan etki iyileşme: eski dosyanın seçici resimleri artık yeni dosya okunurken ekranda kalmaz.
- **Vitrin 4 (12-03):** vitrin dosyası kuyruk başını `meta.tekli.sira[0]` diye okuyordu; ürün `sira`'yı bozmaz, `konum`'u ilerletir (SK5 ile uyumlu). Vitrin `sira[konum]` okuyacak şekilde düzeltildi (test/vitrin-soru.mjs); ürün kodu değişmedi.
- **Şifreli PDF (AES) vitrini SINANMADI:** sistemde `qpdf` ve `pikepdf` yok (araç kurulmaz). Vitrin dosyası "PASS" yazar çünkü sınanacak bir şey yoktu; bu bir geçiş değildir. pdf.js legacy derlemesi AESV2/AESV3 sınıflarını içerir ama gerçek şifreli dosyayla doğrulanmadı: U3'e kalır.
- **Çözülmeyen ayrıştırma biçimleri:** tanınmayan blok atılmaz, `taslak` + "ayrıştırılamadı" etiketiyle ham metniyle tutulur. ALES şekil/tablo soruları metinde kaybolur; kaynak sayfa görüntüsü doğrulama ekranında yanındadır.

## Denetim (Soru bankası)

Komut: `node test/gates.mjs` · commit `eb1f2dd` (dal `soru-bankasi`) · 2026-12-03 09:14 UTC · **48 PASS / 0 FAIL / 0 KESİLDİ** · tablo ve ham kanıt: `reports/gates.md`, `reports/gates.json`, `reports/gates.ham/`. Q11 (eski 30 kapı, 29 birim test, ui-smoke 40/40, hedef dondurma) PASS. Kapı koşuları `reports/denemeler.md` "Soru bankası" bölümünde (S1: 42/48, S2: 48/48; bütçe 2/12).

| Kapılar | Sonuç | Kanıt |
| --- | --- | --- |
| Q1-Q10 (A katmanı birim) | PASS | `reports/gates.ham/Q1.txt` … `Q10.txt` |
| Q11 regresyon | PASS | `reports/gates.ham/Q11.txt` |
| QB1 metin PDF, QB2 OCR, QB3 Emre cümlesi, QB4 PDF çıktısı | PASS | `QB1.txt` … `QB4.txt` |
| QB5 görünüm, QB6 çevrimdışı, QB7 paket taşıma | PASS | `QB5.txt` … `QB7.txt` |

Vitrinler (`node test/vitrin-soru.mjs`, 360×640 ve 390×844, ham çıktı `reports/vitrin-soru-1.txt` … `-5.txt`, `-boyut.txt`): 1, 2, 4, 5, boyut PASS; **3 (şifreli PDF) SINANMADI**. Vitrin 1: 80/80 soru, 3 paragraf grubu (11-15, 36-40, 61-65), şık tam eşleşme oranı 1.

**Açık maddeler:** U1 (Boşluk modu telefonda), U2 (A01 kelime listesi, bir hafta kota), **U3** (Emre kendi bir deneme PDF'sini yükler, doğrulama ekranında hata oranını kabul edilebilir bulur, soruları çözer), **U4** (Soru modunu iş yerinde bir gün kullanır; test PDF'sinden bir test çözüp cevaplarını yükler). U3 ve U4 makineyle geçilemez. Bu iş "teslim edildi, U1-U4 açık"tır, "bitti" değildir. Emre yapacak: ALES sınav tarihi ve geçmiş puanlar; soru girişinin seriye/XP'ye sayılması kararı; Firestore alt koleksiyonu kural değişikliği (otomatik cihazlar arası senkron için).

**Dürüst sınırlar:** gerçek ALES/YDS PDF'iyle sınanmadı (yasak ve Emre'nin işi, U3); OCR doğruluğu yalnız sentetik, temiz, 200 dpi, İngilizce (gerçek tarama daha düşük çıkar, eşik gerçeğe göre ayarlanmadı); şifreli PDF sınanmadı; gerçek telefonda sınanmadı; Firestore alt koleksiyonu yok, cihazlar arası taşıma elle "Soru paketi" ile.

**Emre'nin yapıştıracağı iki komut (ben çalıştırmadım):**

```
git checkout main && git merge soru-bankasi
git push
```


# IMPLEMENTATION: Arayüz A+B (dal `arayuz-ab`, `gece-2026-12-08` HEAD 4a72bd2'den)

Sözleşme: vault `goal-prompt-ab.txt` (bölüm 9 = DENETİM — KAPILAR). Gerekçe: `UI-Arastirma-2026-12-08.md`. Bu bölümün **test yazarı kısmı** aşağıdadır (kapılar koddan ÖNCE yazıldı, hepsi başta FAIL). Mantık/arayüz ajanları kendi karar kayıtlarını ve "Denetim (Arayüz A+B)" bölümünü ayrıca ekler; bu bölümdeki metne dokunmazlar.

## Kapılar (test yazarı)

| Kod | Dosya | Neyi sınar |
| --- | --- | --- |
| K1 | `test/gate-k1-ipucu.test.js` | `Logic.kartIpucu(kart, bg)` → `{bilmedi, emin, bildi}`: "bildi" günü `kartCevapla` gerçek farkı (kutu 0-5, birkaç bugün); "emin" `bosluCevapla` gerçeği (kutu aynı, yarın); "bilmedi" bugün tekrar listesine (`bosluKuyruk.ekstra`) girer. **Söz kapısı:** `Logic.KUTU_GUN` değişince ipucu da değişmeli (ayrı tablo yok) |
| K2 | `test/gate-k2-sira.test.js` | göreli gecikme sırası (oran = gecikme / max(1, KUTU_GUN[kutu]); büyükten küçüğe; eşitte `sonraki` artan, `id`); kartlar hatalardan önce; ertelenen kuralı aynen; bozuk kutu istisnasız; 300 rastgele durumda bağımsız tam-kesir referansı |
| K3 | `test/gate-k3-seri.test.js` | `Logic.seriDetay(calisma, bg, bosluk, taban)` → `{seri, dinlenme, hakVar, toplamGun}`; `Logic.seri` aynı sayı; durumlar + 500 rastgele durumda bağımsız referans (`oracle`); girdi değişmez; şema/kayıt JSON'u aynı |
| K4 | `test/gate-k4-rozet-xp.test.js` | "Bir hafta"/"Demirci" esnek seri ("7 günlük seri", "30 günlük seri"); `enUzunSeri` esnek; XP 1098 / seviye 5 (sabit örnek, önce/sonra) |
| K5 | `test/gate-k5-ceza-yok.test.js` | Bugün + Boşluk kaynağında bildirim/konfeti/ses/titreşim/diyalog/`throw` yok; "Seri bitti" yok; "Toplam N gün çalıştın" ve "dinlenme günün" kodda var; `keydown` işleyicisi INPUT/TEXTAREA/SELECT'i ele alır |
| KB1 | `test/gate-kb1-klavye.mjs` | gerçek tuş olayları (CDP `Input.dispatchKeyEvent`): Boşluk/Enter gösterir; cevap açıkken Boşluk/Enter kayıt üretmez; 1/2/3; şıklı kip 1-4 + Enter; hata 1/2; odak Göster'deyken Boşluk TEK kez gösterir; Çık bağlantısında Enter yerel; textarea/input/select'te rakamlar yazılır |
| KB2 | `test/gate-kb2-gorunum.mjs` | 360×640 ve 390×844 × açık/koyu: ipucu görünür ve `Logic.kartIpucu` çıktısının aynısı, kendi düğmesinin altında; 3 düğme ≥ 48 px; taşma 0; ipucu kontrastı ≥ 4,5; kısa kartta ilk ekrana sığar; şıklı kipte ipucu yok |
| KB3 | `test/gate-kb3-bugun.mjs` | sabit örnek (`test/bugun-fixture.js`, bugün 2026-12-08): 390×844 belge yüksekliği ≤ 2.000 px; taşma 0; rozet ve yedek `<details>` kapalı/görünmez, "Rozetler 6/12"; açılınca görünür; en yakın sınav tam kart, diğerleri tek satır |
| KB4 | `test/gate-kb4-seri.mjs` | saat taklidi CDP ile: 28 gün haftada 1 boş → seri 24 ve "dinlenme günün: kullanıldı"; "var"; yeni haftada hak var; haftada 2 boş → seri 0, "Toplam 24 gün çalıştın", "Seri bitti" yok |
| KB5 | (dosya yok) | `node test/surum-guncelle.mjs --kontrol` (sw.js sürümü güncel) + B3, HB4, QB6 PASS |
| K0 | (dosya yok) | eski 49 kapı kodu tanımlı ve (H9, Q11 hariç, H10 türetilmiş) 46 kapı PASS + `node --test test/logic.test.js test/v2.test.js test/rpg.test.js` ≥29 + `node test/ui-smoke.mjs` 40/40 + `test/hedefler-ab.json` dondurma denetimi |

Yardımcılar: `test/bugun-fixture.js` (sabit örnek: 14 günlük çalışma, 40 kart, 9 hata, 6 deneme, 3 sınav tarihi — YDS/1 110, ALES/1 131, ALES/2 215 gün —, açık rozet 6/12; `sabitGunKur` saat taklidi; `tus` gerçek tuş; `hedefAb`). `test/hedefler-ab.json` ilk commit'lenen dosyadır (dondurma): `{ BUGUN_YUKSEKLIK_UST_PX: 2000, DOKUNMA_PX: 48, KONTRAST_MIN: 4.5, DINLENME_HAKKI_HAFTALIK: 1, TASMA_PX: 0 }`. `test/gates.mjs`: K0-K5, KB1-KB5 eklendi, eski kodlar/sayılar aynı; `--sadece K1,K2,...` çalışır, `--sadece K0|KB5` dayandığı eski kapıları da koşar. K0'daki hedef dondurma Q11'deki düzenin aynısıdır (+ içerik beş değerle aynı olmalı).

## Kapı yazarı kararları (sözleşmeye ek; mantık ve arayüz ajanları bunlara uyar)

1. **Seri tanımı** (K3, birebir tarifi `oracle` fonksiyonu): seri bugünden geriye giden zincirin ÇALIŞILAN günleridir; zincirde takvim haftası (Pzt-Paz) başına çalışılmamış en çok bir gün olabilir. Bugün çalışılmadıysa bugün ne sayılır ne dinlenme sayılır, zincir dünden başlar. Zincirin en eski günü daima çalışılmış gündür (köprülenmeyen en eski uçtaki boş gün `dinlenme`ye girmez). `dinlenme` = zincirdeki çalışılmamış günler (bugün hariç). `hakVar` (seri > 0 iken) = bugünün haftasında dinlenme yok. `toplamGun` = bugüne kadar çalışılan farklı gün sayısı. Çalışılan gün tanımı değişmedi (calisma dk>0 ya da o gün Boşluk kaydı ≥ taban).
2. **`Logic.enUzunSeri` de esnek olur** (sözleşmede adı yoktu): sonuç, çalışılan her gün için `Logic.seri(calisma, o gün, bosluk, taban)` değerlerinin en büyüğü. Neden: rozet geçmişteki en uzun seriye bağlıdır (açılan rozet seri bozulunca kapanmaz, `rpg.test.js`); rozet ile Bugün'deki seri aynı tanımı kullansın. K4 bunu sabitler.
3. **İpucu biçimi** (K1): bildi: N ≥ 2 ise metindeki tek sayı N ve "gün" geçer ("7 gün sonra"); N = 1 ise "yarın" ya da "1 gün". emin: "yarın", sayı yok, "kutu" demez. bilmedi: "bugün" ve "tekrar" geçer (kart `Bugün bilemediklerimi tekrar et` listesine girer; gerçek `sonraki` yarındır, bu yüzden bilmedi için gün sayısı vaat edilmez).
4. **Klavye** (KB1): cevap kapalıyken 1/2/3 kayıt üretmez; şıklı kipte şık seçilmeden Enter ve geri bildirim açıkken rakamlar kayıt üretmez; hata maddesinde 3 ve üstü bir şey yapmaz; odak düğme/bağlantıdaysa Boşluk/Enter yerel davranış (Çık bağlantısında Enter `#bugun`'e gider).
5. **KB3 tek satır sınav**: "AD · N gün" biçimi, aynı satırda "ALES/1 · 131 gün" ve "ALES/2 · 215 gün" (en yakın olan da satırda tekrar edilebilir, tam kart ise `gün kaldı` metniyle bir kez geçer). Kapalı `<details>` içeriği için `getClientRects()` güvenilmez (Chrome kapalı details içeriğini boş döndürmez); kapı kapalı `<details>` atasını ve `checkVisibility()`'yi ayrıca denetler.
6. **Yükseklik hedefi**: sabit örnekte bugünkü ekran 3.289 px (sözleşmedeki 3.150 başka veriyle ölçülmüştü). Kapı yalnız hedefi sınar, sınırı yükseltme (dondurulmuş). Olurluk ölçümü (kapı yazarı, atılan kopya): yalnız rozet + yedek `<details>`, sınavın tek satırı ve hafta/seri kartlarının iki sütunu ile 2.116 px; "Son denemeler" de `<details>` olursa 2.006 px. Yani hedef ulaşılabilir ama sıkıdır: ek sıkıştırma (planı, hedefe yol/haftanın özetini kısaltma, boşlukları daraltma) gerekir.

## Güncellenen eski testler (K0 izni: davranış kasıtlı değişti)

Hepsi yalnız beklenen değer; kapı silinmedi, kapı sayısı aynı. Doğrulama: aynı testler, yalnız `logic.js`'e esnek seri/ipucu/sıra referansı uygulanmış atılan kopyada geçer (71/71), mevcut `logic.js`'te FAIL (kasıtlı: kod yazılana kadar A3 ve A6 kırmızı).

| Test | Eski beklenti | Yeni beklenti | Gerekçe |
| --- | --- | --- | --- |
| `gate-a3-sayac.test.js` "A3: seri — bugün taban altındaysa dünden sayılır; üst üste günler birikir" (b3: bugün 3, dün 2 (<taban), evvelsi gün 3) | `seri` = 1 ("dün taban altında: seri kırılır") | 2 | dün haftanın tek dinlenme günü olur, seriyi kırmaz; dinlenme günü sayıya girmez |
| `gate-a3-sayac.test.js` "A3: eski çağrı seri(calisma, bg) eskisi gibi" — `[c(-1), c(-2), c(-4)]` | 2 | 3 | -3 haftanın tek boş günü; -4 (Cmt) zincire katılır |
| aynı test — `[c(-2)]`, bugün boş | 0 | 1 | dün dinlenme günü olur (hak), -2 çalışıldı; bugün henüz bitmedi |
| `gate-a3-sayac.test.js` "A3: enUzunSeri — Boşluk günleri çalışma günleriyle birleşir; eski çağrı eskisi gibi" — `[c(-3), c(-2), c(0)]` | 2 | 3 | -1 dinlenme günü; K4'teki `enUzunSeri` esnek kararı |
| aynı test — aynı kayıtlar + `gun(-1)` için 2 Boşluk kaydı (taban 3) | 2 | 3 | taban-1 günü sayılmaz (dinlenme olur); 4 değil 3 olması hâlâ "taban-1 saymaz"ı ayırır (taban 3 olsa 4 çıkardı) |
| `logic.test.js` "haftalık dakika ve seri" — `seri(s, '2026-11-15')` | 0 | 3; ek satır: `seri(s, '2026-11-16')` = 0 | bugün + dün boş: dün dinlenme günü, seri sürer; aynı haftada ikinci boş gün (Cmt + Paz) seriyi keser (kopma kapsamı korunur) |

Güncellemesi **gerekmeyen** (karşılık incelendi): `gate-a2-kuyruk.test.js` "sıra: vadesi gelmiş kartlar…" (bütün kartların kutusu 1; oran sıralaması eski `sonraki` sıralamasıyla aynı sonucu verir), `gate-p1-emin.test.js`, `gate-q5`/`q9` (önce/sonra), `rpg.test.js` (en uzun seri 4; rozetler), `ui-smoke.mjs` ("1 gün" metni "N günlük" ya da "1 gün" olsa da geçer), `vitrinler.mjs` (kapı değil).

## B1 ve P4 güncellemeleri (şef kararı, izinli liste genişletildi)

**Sözleşme dışı karar: izinli liste B1 ve P4 ile genişletildi (şef).** Gerekçe: göreli gecikme sırası kasıtlı davranış değişikliği; bu iki Chrome kapısının tohum verisi eski sıraya (sonraki artan) dayanıyordu. Kapı silinmedi, sayı azalmadı, iddialar gevşetilmedi: kutu 2 kartı ve "kutu 2→0" / "kutu değişmedi (2)" iddiaları AYNEN duruyor. Yöntem: kutusu 2 olan kartın `sonraki` tarihi bugüne göre hesaplanır (sabit tarih değil), böylece oran gün geçtikçe kaymaz ve beklenen sıra değişmez. (Bu bölüm, önceki "öngörülen çakışma" bölümünün yerini alır.)

| Test | Eski tohum / neden kırılırdı | Yeni tohum (kontroller aynı) | Gerekçe |
| --- | --- | --- | --- |
| `gate-b1-cumle.mjs`: k2 kutu 2, sonraki 2020-01-02 | oran = gecikme/3 en küçük olur; yeni sıra k1,k3,k4,k5,k2: "1-3. madde k1,k2,k3" ve "k2 bilemedi" kırılırdı | k2.sonraki = bugün − (3 × gecikme(k1) − 1) gün: oranı k1'in hemen altında, k3'ün üstünde; sıra k1,k2,k3,k4,k5 kalır; 34 kontrol değişmedi | kutu 2 kartı aynı yerde kalsın, "kutu 2→0" iddiası düşmesin |
| `gate-p4-ui.mjs` [klasik]: k1 kutu 2, sonraki 2020-01-01 | k1'in oranı k2'ninkinden küçük olur; ilk kart k2 çıkar, "tek kayıt: k1, emin" kırılırdı | k1.sonraki = bugün − (3 × gecikme(k2) + 3) gün: oranı k2'nin üstünde, k1 ilk kalır; 50 kontrol değişmedi | "kutu değişmedi (2)" iddiası aynen sınanır |

Doğrulama: referans `logic.js` (göreli sıra) uygulanmış atılan kopyada B1 34/34 ve P4 50/50 PASS. Mevcut (eski sıralı) kodda B1 kırmızıdır (ilk madde k2): A3 ve A6 gibi, mantık ajanı sırayı yazana kadar beklenen. P4 mevcut kodda da geçer (eski sırada k1 zaten ilk). Eski kapılardan kırmızı kalanlar: A3, A6, B1 (+ türetilmiş H10, K0, Q11'in zaten kırmızı H9'u).

## Pozitif kontrol (kapılar geçilebilir mi?)

Atılan kopyada (`scratchpad`, depoya girmedi) referans `logic.js` + referans `app.js` yaması (ipucu, klavye, `<details>`, tek satır sınav, seri kartı) uygulandı: K1 8/8, K2 13/13, K3 17/17, K4 11/11, K5 5/5 PASS; KB1 37/37, KB2 135/135, KB4 13/13 PASS; KB3 yalnız yükseklikte düştü (31/32; naif yamada 2.341 px, "Son denemeler" de `<details>` yapılınca 2.006 px: hedef ulaşılabilir ama sıkı). K1 söz kapısı bozup düştüğü gösterildi: (a) kutu 3 için "15 gün" yazan sahte `kartIpucu` → 2 test düştü; (b) doğru değerli ama `KUTU_GUN`'dan bağımsız ayrı tablo → söz kapısı testi düştü.

## Mantık ajanı kararları (logic.js, Arayüz A+B)

- **kartIpucu(kart, bg)**: metin gerçek fonksiyonlardan türer: `bildi` = `kartCevapla(kart,true,bg).sonraki` ile bg farkı (`KUTU_GUN` değişirse ipucu da değişir; ayrı tablo yok); `emin` = `kartEmin(...).sonraki`; `bilmedi` = `kartCevapla(kart,false,bg)` sonucu `bosluKuyruk(...).ekstra`'ya girerse "Bugün tekrar gelir" (girmezse göreli güne düşer). Neden: düğme altı söz, gerçek sonucun aynısı olmalı. Bozuk/eksik `kutu` 0 sayılır.
- **bosluKuyruk sırası**: vadesi gelmiş kartlar `gecikme / max(1, KUTU_GUN[kutu])` büyükten küçüğe; karşılaştırma çapraz çarpımla tam kesirdir (kayan nokta yok); eşitte `sonraki`, sonra `id`. Bozuk kutuda payda 1 (`kutuPayda`). Hata sırası ve ertelenen kuralı değişmedi.
- **seriDetay / seri**: hesap UTC gün numarası üzerinde, bugünden (çalışılmadıysa dünden) geriye yürür; her takvim haftasında (Pzt-Paz) ikinci çalışılmamış gün zinciri keser; zincirin en eski ucundaki köprülenmemiş boş günler `dinlenme`ye girmez. `seri` artık `seriDetay(...).seri`'dir (sayı). Geçersiz tarih metni sıfır sonuç döner, istisna yok. Yeni saklanan alan yok.
- **enUzunSeri esnek**: çalışılan her gün için o günde biten esnek zincirin en büyüğü (K4'ün kararı). Rozet metinleri "3/7/30 günlük seri"; XP ve seviye formülüne dokunulmadı.
- K5 mantık tarafı: `logic.js`'te "Seri bitti" ve suçlayıcı metin yok. K5'in kalan testi ("Toplam N gün çalıştın", "dinlenme günün") `app.js` metnidir: arayüz ajanının işi.

## Arayüz ajanı kararları (app.js, style.css, Arayüz A+B)

- **İpucu (A1):** klasik kartta üç cevap düğmesinin İÇİNDE, etiketin altında ikinci satır (`.bosluk-ipucu`); metin yalnız `Logic.kartIpucu(kart, bg)` çıktısıdır, app.js hesaplamaz. Neden: ipucu düğmenin parçası olunca "kendi düğmesinin altında" kaymaz, dokunma hedefi büyür, ekran okuyucu etiketle birlikte okur. Anlam/cümle şıklı kipte ve hata maddesinde ipucu yok.
- **Klavye (A2):** tek `document` keydown dinleyicisi; her çizimde `bosluOturum.klavye` ile yalnız o anki ekranın geçerli tuşları kurulur (kapalı kart: Boşluk/Enter = Göster; açık kart: yalnız 1/2/3; şıklı kip: 1-4, geri bildirimde yalnız Enter = Sonraki; hata: 1 Çözdüm, 2 Sonra; bitti: hiçbiri). Cevap açıkken Boşluk/Enter tabloda yok, yani kayıt üretemez. Odak düğme/bağlantı/özetteyse Boşluk ve Enter yerel davranışa bırakılır (çift tetik yok); input/textarea/select/contenteditable'da hiçbir tuş yutulmaz; Ctrl/Alt/Meta ve `e.repeat` (basılı tutma, art arda kayıt) yok sayılır. Düğmelerin tıklama yolu ve `bosluTikla` çift dokunuş koruması aynen kaldı.
- **Bugün (B1):** sıra: Boşluk, Soru modu, (başvuru), plan, en yakın sınav tam kart, diğer sınavlar tek satır, hedefe yol, haftanın özeti, hafta+seri iki sütun, kelime/konu tek satır, `<details>` içinde Son denemeler, Rozetler N/M, Yedek hatırlatması (hepsi varsayılan kapalı). "Bugün" başlığı yalnız ekran okuyucuya (`sr-only`, sekme zaten "Bugün" diyor). "Boss" kartı 150 günlük çubuğu korudu ama inceltildi; taslak tarih uyarısı etiket satırına katlandı. Ölçüm (390×844, fixture): 3.150 → 1.728 px (hedef ≤ 2.000); 360×640'ta 1.787 px; taşma 0. Rozet raf açıkken 2.352 px (kullanıcı isteyerek açar). `summary` dokunma hedefi 48 px (genel kural).
- **Seri (B2):** kart `Logic.seriDetay`'dan: seri > 0 iken "Bu hafta dinlenme günün: var / kullanıldı"; seri 0 iken "Toplam N gün çalıştın" (N = 0 ise yalnız başlatma cümlesi). "Seri bitti" hiçbir yerde yok. Kapak şeridindeki seri sayısı da `seriDetay.seri` kullanır (kart ve şerit aynı sayıyı söyler); `seriDetay` yoksa eski `L.seri`'ye düşer.
- **Kapılar:** KB1 37, KB2 135, KB3 32, KB4 13 PASS; K5 5/5; ui-smoke 40/40; B1-B4, P4, HB1-HB4, QB1-QB7 PASS. "kapı yanlış" bulgusu yok.

## Denetim (Arayüz A+B)

Komut: `node test/gates.mjs`. Tarih: 2026-12-08. Dal `arayuz-ab` (`gece-2026-12-08` 4a72bd2'den). Kod commit'i: `716b2ba` (son kod/doküman commit'i), kanıt commit'i: `6c57401`. Sonuç: **58 PASS, 2 FAIL, 0 KESİLDİ**. FAIL kümesi tam {H9, Q11} (taban: `araclar/deneme-kelime.mjs:102` `import(` taraması, Emre'nin kararını bekliyor; bu işe dokunulmadı). Kanıt: `reports/gates.md`, `reports/gates.json`, ham çıktı `reports/gates.ham/<kod>.txt`.

| Kod | Ne sınar | Sonuç |
| --- | --- | --- |
| K0 | eski kapıların bütünü + `logic/v2/rpg` birim testleri + `ui-smoke` | PASS |
| K1 | ipucu gerçeği söyler (söz kapısı; `KUTU_GUN` bozunca düşer) | PASS (8) |
| K2 | göreli gecikme sırası | PASS (13) |
| K3 | esnek seri (`seriDetay`, hafta sınırı, şema değişmez) | PASS (17) |
| K4 | rozet metinleri esnek seri; XP/seviye önce-sonra aynı | PASS (11) |
| K5 | ceza yok, "Seri bitti" yok, klavye odak kuralı (kaynak taraması) | PASS (5) |
| KB1 | gerçek tuş olaylarıyla klavye akışı | PASS (37) |
| KB2 | Boşluk görünümü 360×640 ve 390×844, ≥ 48 px, taşma 0, kontrast | PASS (135) |
| KB3 | Bugün yüksekliği ≤ 2000 px, `<details>`, tek satır sınav | PASS (32) |
| KB4 | seri vitrini ("dinlenme günün", "Toplam N gün çalıştın") | PASS (13) |
| KB5 | çevrimdışı/sürüm (B3, HB4, QB6) | PASS |

Ölçüm (`test/bugun-fixture.js`, 390×844): Bugün belge yüksekliği 3.289 px → 1.728 px (hedef ≤ 2.000; hedefler dosyası yükseltilmedi); 360×640'ta 1.787 px, yatay taşma 0. Rozet rafı açılınca 2.352 px olur (kullanıcı isteyerek açar, kapıda ölçülen kapalı hal). Hedef dondurma: `test/hedefler-ab.json` (`5f3215c`) ilk K*/KB* kanıtından (`27632fd`) önce commit'lendi. Vitrinler (Boşluk kartı, Bugün, seri senaryosu) KB2, KB3, KB4 olarak gerçek headless Chrome'da koşuldu; ham çıktı `reports/gates.ham/KB2-KB4.txt`.

**Sözleşme dışı kararlar (şef, Emre'nin gözden geçirmesi için):**
1. İzinli eski test listesi B1 (`gate-b1-cumle.mjs`) ve P4 (`gate-p4-ui.mjs`) ile genişletildi: yeni göreli sıra bu iki Chrome kapısının tohum verisini kırdı. İddialar aynen kaldı, yalnız tohum `sonraki` tarihleri yeni kurala uyarlandı (commit `2b0de14`; gerekçe yukarıdaki tablolarda).
2. `enUzunSeri` de esnek seriye bağlandı (test yazarı kararı, K4 sabitler). Sözleşme yalnız "Bir hafta"/"Demirci" rozetlerini söylüyordu; rozet kazanma koşulu bu yüzden bir gün boşluklu zincirlerde de sağlanabilir.
3. Genel `summary` yüksekliği 48 px yapıldı (dokunma hedefi); `<details>` kullanan diğer ekranlarda da `summary` büyüdü. Bu yan etki Hata defteri ve Deneme ekranlarında gözle kontrol edilmedi.
4. Klavyede `e.repeat` ve Ctrl/Alt/Meta yok sayılıyor (tuşa basılı tutunca art arda kayıt olmasın); kapıda sınanmıyor.

**Açık / sınır listesi (gizlenmedi):**
- **U5 açık:** Emre iş yerinde telefonda ipuçlu Boşluk'u ve yeni Bugün'ü en az bir gün kullanmadı. Yeşil kapı bunu geçmez.
- **U6 açık:** dinlenme günü hakkı gerçek bir haftada işlemedi; Emre'nin gerçek düzensiz haftasında ne kadar işleyeceği bilinmiyor.
- Kapılar masaüstü headless Chrome'da koştu; gerçek telefon ve gerçek dokunma sınanmadı. Klavye yalnız masaüstü Chrome'da denendi.
- Çekirdek dört parça (A1, A2 klasik klavye, B1 katlama, B2 esnek seri) ve kesilebilir parçalar (A3 sıra, şıklı kip/hata klavyesi, tek satır sınav) hepsi yapıldı; KESİLDİ kapı yok.
- Denetçi (Opus, salt okuma) çalıştırılmadı: isteğe bağlıydı. Kodu zayıf model yazdı; birleştirmeden önce `/code-review` önerilir (seri hafta sınırı kenar durumları, ipucu-metin/gerçek ayrışması, klavye çift tetik).
- Paket C (karne, bozuk `denemeler` kaydı) ve D (soru bankası/hata defteri) yapılmadı; sıradaki iş C.

Emre'nin çalıştıracağı iki komut (şef çalıştırmadı): `git checkout main && git merge arayuz-ab` ve `git push`.


## Netlik ve bağlar (Paket E)

Sözleşme: `goal-prompt-e.txt` (vault, `🏰 300-Projects/ales-yds-takip/`). Dal `netlik-baglar` (main `b236af1`'den). Kapıları kodu yazanlardan önce test yazarı yazdı; kod ajanları test dosyalarına dokunmaz.

### Kapılar
- Mantık (node --test): N1 testtenDeneme/denemeyeEkle, N2 hataOzet, N3 denemeSonuc, N4 denemeOnerisi + `DENEME_ARALIK_GUN` tek yerde, N5 hashCoz + app.js kullanımı, N6 ceza yokluğu/saflık/kaçış yolları (kaynak taraması).
- Gerçek Chrome (CDP, her kapı kendi sunucu ve tarayıcısını açıp kapatır): NB1 testten akış, NB2 Deneme, NB3 Hata defteri, NB4 Soru çöz karar ekranı, NB5 Deneme/Hata ilk ekran + ui-smoke 40/40, NB6 yükseklik tavanları (`test/hedefler-e.json`), NB7 rota ve bağlar.
- NB8: kendi dosyası yok; `gerektiren` kapı (KB5 gibi): `node test/surum-guncelle.mjs --kontrol` + B3, HB4, QB6 PASS. Yeni dosya eklenirse sw.js sürümü `node test/surum-guncelle.mjs` ile güncellenmelidir.
- **E0 (regresyon kapısı)**: eski 60 kapı (ESKI_49 + K0-K5 + KB1-KB5; H9 ve Q11 bilinen FAIL hariç) PASS + `node --test test/logic.test.js test/v2.test.js test/rpg.test.js` (>= 29) + `node test/ui-smoke.mjs` 40/40 + hedefler-e dondurma denetimi. K0 değişmedi.
- Ortak dosyalar: `test/netlik-fixture.js` (veri, yamalar, dondurma denetimi), `test/netlik-yardimci.mjs` (Chrome akış yardımcıları), `test/hedefler-e.json` (İLK commit; tavanlar sözleşmeden, `taban` bilgi için ölçüm: Soru çöz boş 3763, dolu 4331, Deneme 1899, Hata 2563 px).
- Kod ajanları için ek şart: UI, `Logic.denemeSonuc/denemeOnerisi/hataOzet/testtenDeneme` işlevlerini çizim anında `L.<ad>()` ile çağırmalı (modül yüklenirken önbelleğe alınmaz); söz kapısı bu yüzden çalışır.

### Güncellenen eski testler
Yalnız "önce ilgili `<details>`'i aç" adımı eklendi; beklenti gevşetilmedi, kapı silinmedi. `chrome-yardimci.mjs`'e yalnız `detayAc(sayfa, secici)` eklendi.

| Test | Eski beklenti | Yeni beklenti | Gerekçe |
| --- | --- | --- | --- |
| gate-qb1 "#sb-dosya gizli dosya girdisi, #sb-dosya-sec görünür düğme" | `#sb-dosya-sec` açılışta görünür | önce `detayAc(s, '#sb-dosya-sec')`, sonra aynı görünürlük beklentisi | İçe aktar bölümü Paket E'de `<details>` içinde, varsayılan kapalı |
| gate-qb1 "doğrulama ekranı (#sb-dogrulama) kendiliğinden açıldı" | `#sb-dogrulama` içe aktarmadan sonra görünür | önce `detayAc(s, '#sb-dogrulama')`, sonra aynı beklenti | Doğrulama bölümü `<details>` içinde |
| gate-qb3 "doğrulama ekranı açık" | aynı | aynı adım | aynı |
| gate-qb5 doğrulama ekranı bekleme (`.sb-sinav .sb-dogrula` sonrası) | `gorunur(#sb-dogrulama)` beklenir | tıklamadan sonra `detayAc(s, '#sb-dogrulama')`, sonra aynı bekleme | aynı |
| ui-smoke `alanBul` | etiketten alanı bulur | bulduğu alanın kapalı `<details>` atalarını açar (bugün etkisiz) | Deneme ve Hata formları katlanınca ui-smoke akışları (ekle, doğrulama hatası, XSS kaçışı) aynen çalışmalı; 40/40 beklentisi aynı |
| gate-q6 "test hazırlama" (satır 38) `assert.match(t.id, ...)` | `/^T-\d{4}$/` | `/^T-(?:[a-z0-9]{1,8}-)?\d{4,}$/` (eski `T-NNNN` ve yeni `T-<cihaz>-NNNN`; anlamsız metin yine reddedilir) | Kimlik biçimi cihazlar arası tekillik için değişti (2. tur denetim bulgusu B2, şef onaylı): 9000 değerlik `T-NNNN` uzayında iki cihazın çakışması engellenemez. Eski kapı 4 haneli biçimi aşırı sabitlemişti; niyet (kimlik T- ile başlayan geçerli bir kimlik) korunur. Q6 satır 142/144 (cihazsız `testKimligi`) eski kesin biçimde kalır: cihaz verilmezse eski biçim sözleşmesi |
| gate-qb3 "önizleme: başlıkta test kimliği ve '10 soru'" (satır 125) `.match(...)` | `/T-\d{4}/` | `/T-(?:[a-z0-9]{1,8}-)?\d{4}/` (rakam kısmı sabit 4: başlık metni `h1` ile tarih `p`'sini boşluksuz birleştirdiği için `\d{4,}` tarihin ilk hanesini kimliğe katar; 10000+ fallback kimliği pratikte yok) | aynı; "10 soru" ve doğrulamalar aynen |
| gate-qb4 "önizleme başlığı: test kimliği ve 'N soru'" (satır 71) `.match(...)` | `/T-\d{4}/` | `/T-(?:[a-z0-9]{1,8}-)?\d{4}/` (rakam kısmı sabit 4, gerekçe qb3 ile aynı) | aynı; "N soru" ve sayı kontrolleri aynen |
| gate-n1 "soru = testteki soru sayısı (boş ve anahtarsız dahil)" (3. test) | 25 soruluk testte 5 anahtarsız: `soru` 25 | `soru` 20 (anahtarsız düşer); boş dahil kalır (80 soruda 40 boş: 80); test adı "soru = test boyu eksi anahtarsız (boş dahil)" | U9 (Emre kararı 12-09): anahtarsız soru kullanıcının hatası değil, anahtarın eksikliği; payda `Logic.testDenemeSorusu` |
| gate-q3 "puan paydası yine soru sayısı" (anahtarsız testi) | YDS `puan` = `ydsPuan(40, 80)` | `ydsPuan(40, 80 − 10)`; test adı güncellendi | aynı gerekçe: kart puanı ile Deneme kaydı aynı paydayı kullanır (`testDenemeSorusu`). `soru` alanı test boyu kaldı, toplam kuralı aynen geçer |

Not: kimlik biçimi kararı 2. tur denetim bulgusu B2'den gelir, şef onaylıdır. qb4'te satır 37 civarı (`onizlemeBilgi`) kimlikle ilgili düzenli ifade içermez, değişmedi.

qb2, qb4, qb6, qb7 ve vitrin-soru değişmedi: `tikla` gerçek dokunuş olmazsa JS tıklamasına düşer ve alan doldurma JS ile olur; görünürlük sınayan yer yok. Katlı bölümlerin gerçek dokunuşla açılması NB4'te sınanır.

### Söz kapısı sınaması
"Ekrandaki her sayı fonksiyon çıktısından gelir" kuralı kaynak taramasıyla değil, çalışma anında sınanır: sayfa yüklendikten sonra `Logic.denemeSonuc` (+100), `Logic.denemeOnerisi` (gun/kalan +40), `Logic.hataOzet` (acik +100) ve `Logic.testtenDeneme` (not = KAPI-IZI-NB1) sarılır ve ekran yeniden çizilir; ekran kaymış sayıyı göstermiyorsa (ör. "103 açık", "43 gün önce", 150) kapı FAIL olur.
Kırarak deneme (geçici betik, repoya girmedi): iki küçük sahte sayfa, biri `Logic.denemeOnerisi()` çıktısını çizer, öbürü "Son deneme 3 gün önce, sıradaki ~4 gün sonra" metnini sabit yazar. Yama sonrası dürüst sayfa "Son deneme 43 gün önce, sıradaki ~44 gün sonra" gösterdi ve kapı koşulu (`/43 gün önce/` ve `/~44 gün sonra/`) geçti; hileli sayfa sabit "3 gün" gösterdi ve koşul FAIL oldu. Gerçek ekranlarda bu sınama ürün kodu yazılana dek koşturulamadı.

### Açık noktalar
Sözleşmede belirsiz olup kapıda "en makul okuma" seçilen yerler; yanlışsa test yazarına bildirilir, kapı silinmez:
1. `denemeSonuc.onceki` sayı ya da kayıt olabilir (kapı ikisini kabul eder); `son3Ort` d dahil, aynı sınavın en çok son 3 denemesi (sıra: tarih, eşitse id); d'den sonraki kayıtlar girmez; `hedefFark = hedef - deger` (aşılınca 0 ya da negatif kabul); ALES-sözel için `hedefFark` null.
2. `denemeOnerisi`: deneme yokken `sonTarih/gun` boş (null ya da yok); zamanı geldiğinde `kalan <= 0`; sınırlar 6 gün = bekle, 7 gün = zamani-geldi.
3. `hataOzet`: `alan` = kaydın `sinav` alanı; `son` = satırdaki en yeni tarih; `nedenler` nesne ya da dizi olabilir, toplamı `acik` ya da `toplam`; konu eşleşmesi tam metin, kırpılmış, büyük/küçük harf duyarsız; boş konu "Konu belirtilmemiş".
4. `hashCoz`: boş/bilinmeyen hash için `rota` değeri serbest, yalnız `sekme === 'bugun'` aranır; bozuk %-kodlamada parametre atlanabilir.
5. `testtenDeneme`: `not` en çok 200 karakter; test türü sınavın türünden (S1 ales-sayisal, S2 yds fixture'da).
6. NB1: `#st-deneme-ekle` ilk dokunuştan sonra da DOM'da ve dokunulabilir kalır ("Zaten kayıtlı" yazar); `#st-deneme-gor` sonrası `#deneme-sonuc` görünür.
7. NB3: "Bu konudan çöz" `#soru?konu=<konu>` açar ve `#sbf-konu` değeri konuyla (büyük/küçük harf duyarsız) aynıdır; banka konusu ile hata konusu eşleşmesi tam metin; `.hata-tekrar-coz` düğmesi sbh- kayıtlarının satırında (3 tane: `sbh-S1:6`, `sbh-S1:10`, bankada olmayan `sbh-S9:3`); kayıtlar listesi varsayılan görünür; süzgeci kaldıran düğmenin metni `×`.
8. NB4: boş bankada "Soru ekle" görünür bir düğme/bağlantı metnidir; dokunma ve kontrast taraması yalnız yeni öğelerdir (`#sc-*` kartları, `#sd-*` özetleri). `#sd-ekle` içinde `#sb-dosya-sec`, `#sd-kagit` içinde Soru kronometresi ve "Süresiz ekle" ("Soruları ekle" düğmesi, "Soru sayısı" etiketi), `#sd-paket` içinde `#sb-paket-resim` bulunur.
9. NB5: dokunma taraması `#deneme-adim`, `#hata-adim`, `#hata-konular` içindeki düğme/bağlantılar ve iki `*-ekle-detay` özetidir.
10. NB7: Konular satırında `.konu-hata-rozet` metni "N açık hata"; `#soru-pdf` ekranı `#pdf-sayfa` taşır.
11. Eski QB kapılarında `#sb-dogrulama` açılışı için `detayAc` eklendi: ürün doğrulamayı kendiliğinden açıyorsa adım etkisizdir; açmıyorsa kullanıcı da özetine dokunur (sözleşme: bölüm `<details>` içinde).
12. Gerçek ürün kodu yokken NB kapıları yalnız mevcut sayfalara ve küçük sahte sayfaya karşı denendi; ürün yazıldıktan sonra zayıf noktaları (yukarıdaki varsayımlar) ilk koşuda ortaya çıkabilir.

### Arayüz ajanı kararları

Dosyalar: `app.js` (rota çözücü, `ekranSoru`, `ekranDeneme`, `ekranHata`, `ekranKonu` rozeti), `soru-ekran.js` (`panel(ad)`, `dinle(fn)`, doğrulama açılınca katlı atalar açılır), `soru-coz.js` (sonuç ekranı bağları, `#soru?konu=`, Soru modu tek soru), `style.css`. `logic.js`, `sync.js`, `durumDogrula`, şema, `ekranBosluk`, `test/` değişmedi. Yeni saklanan alan yok.

1. **E6 rota.** `aktifSekme`, `bosluRota`, `soruRota` doğrudan `L.hashCoz(location.hash)` çağırır (N5 gövde taraması bunu ister); `hashParam()` aynı çözücüden parametre verir. Parametreli adresler: `#hata?konu=`, `#hata?ekle=1&alan=ales&tarih=`, `#soru?konu=`, `#soru?ac=test|kagit|ekle`, `#soru-modu?soru=`, `#deneme?son=`. `hashchange` işleyicisi `[data-kaydir]` öğesi varsa ona kaydırır (konu süzgeci).
2. **E1 Soru çöz.** Karar kartı `#soru-karar[data-adim]` banka özeti (`SoruEkran.dinle`, özet panelinin yenilenmesiyle) gelince çizilir: banka boşsa tek `.ana` "Soru ekle (PDF ya da resim)" (`#sc-ekle`, `#sd-ekle`'yi açar); doluysa "Ne yapmak istiyorsun?" ve `#sc-hizli` (bağlantı, tek `.ana`), `#sc-test`, `#sc-kagit` (yalnız açar, asla kapatmaz). Katlı bölümler: `#sd-test` (çöz formu + Cevap yükle, boş bankada gizli), `#sd-kagit` (Soru kronometresi + Süresiz ekle), `#sd-ekle` (özet, içe aktar, doğrulama), `#sd-paket`, `#sd-ozet`, `#sd-gecmis`. `#soru-banka` bu bölümleri saran kap olarak kaldı (QB5). Doğrulama kendiliğinden açılırken katlı atalarını da açar. Hiçbir kimlik değişmedi.
3. **E2 Deneme.** `#deneme-adim` cümleleri `Logic.denemeOnerisi(...)` çıktısından (çizim anında); "Test çöz" (`#soru?ac=test`) ve "Sonucu gir" her durumda var ve etkin; yalnız deneme varken "Test çöz" `.ana` (deneme yokken açık formdaki "Kaydet" tek `.ana` kalsın diye). `#deneme-sonuc` yalnız bellekteki `sonDenemeId` (form kaydı ya da `#deneme?son=`) için çizilir; sekmeden çıkınca sıfırlanır; sayılar `Logic.denemeSonuc`; `onceki` sayı olarak gelir. `sinav` anahtarı bilinmeyen kayıtlar (hasOwnProperty) atlanır, ekran boş kalmaz. Tablo kart satırına döndü; "Gerçek ALES sonuçların" `<details id="deneme-ales">` içinde "Puan tahmini için" açıklamasıyla.
4. **E3 Hata defteri.** `#hata-adim` ve `#hata-konular` `Logic.hataOzet` çıktısından; satır sırası fonksiyonunki. "Kayıtları göster" ve `×` hash tabanlı (`#hata?konu=`, `#hata`), geri düğmesi doğal çalışır. Konu eşleşmesi kırpılmış/küçük harf; "Konu belirtilmemiş" satırında "Bu konudan çöz" yoktur (aranacak konu yok), yalnız "Kayıtları göster". Kayıt satırının düğmeleri satırın doğrudan çocuğudur (kapının satır bulma yöntemi böyle ister). Ekle formu `<details id="hata-ekle-detay">`, deneme bağından (`ekle=1`) gelince açık, alan ve tarih hazır. Neden dağılımı `<details>`.
5. **E4 testten bağlar.** `#st-deneme-ekle`: sınavın türü `sinavlar` kaydından, kayıt `Logic.testtenDeneme` çıktısı olduğu gibi `Logic.denemeyeEkle` ile eklenir (kendi hesabım yok); işlem sürerken ikinci dokunuş yok sayılır, sonra "Zaten kayıtlı". `#st-deneme-gor` `#deneme?son=sb-<testId>`; `#st-hata-gor` hata ekle sonrası görünür.
6. **E5.** `#soru?konu=` : `#sbf-konu` önceden seçilir, bankada yoksa `#sb-konu-yok` ("Bu konuda soru yok; tüm sorulardan çözebilirsin.") ve form çalışır. `.hata-tekrar-coz` yalnız `sbh-` kayıtlarında; Soru modu `?soru=` ile kuyruğa dokunmadan o soruyu açar, cevaptan sonra "Hata defterine dön", silinmişse `#sm-bos` ileti + Hata defteri/Soru modu bağlantıları (çıkış `#hata`). Konular satırında `.konu-hata-rozet` ("N açık hata", `#hata?konu=`), sayılar `Logic.hataOzet`.
7. **Kayıt satırı özeti:** hata kaydında neden rozeti kalktı; tek satır "tarih · neden · not" (taşan kısım `title`ta). Bu yükseklik içindi (Hata 2545 -> 2170).

### Arayüz ajanı: kapı yanlış

- **NB7 "satırında rozet" (4 kontrol).** Kapı `new RegExp('(^|[^\d])' + n + '\s*açık hata')` yazıyor; tek tırnaklı JS dizesinde `\d` ve `\s` kaçışları kayboluyor ve desen `(^|[^d])3s*açık hata` oluyor: metin yalnız "3açık hata" (boşluksuz) ile eşleşir. Sözleşme ve kapının kendi yorumu "N açık hata" (boşluklu) der ("2 açık hata", E5). Ürün sözleşmedeki metni üretiyor (`3 açık hata`); gerçek ekranda doğru. Kapıyı değiştirmedim. Düzeltme: desen `String.raw` ya da çift ters bölüyle yazılmalı. Boşluksuz metin üretmek erişilebilirliği bozacağı için hack yapılmadı.

### Kestiklerim
Hiçbir şey kesilmedi: Konular rozeti, "Soruyu tekrar çöz", son-3 ortalaması/hedef farkı ve hata kayıtlarının kart düzeni dahil.

### Denetim (Arayüz ajanı, Paket E, tur 1: tarihsel, 2. tur ÖNCESİ)
Bu bölüm tur 1 koşusunu anlatır. Nihai ve güncel denetim: aşağıda "Denetim (Paket E, nihai tam koşu)".

Komut: `node test/gates.mjs --sadece E0,NB1,NB2,NB3,NB4,NB5,NB6,NB7,NB8`, commit `0fb1f49`, 2026-12-08. Sonuç: 65 PASS, 1 FAIL (NB7, yalnız "satırında rozet" 4 kontrolü: kapı yanlış, yukarı bak), 0 KESİLDİ. E0 PASS (57 eski kapı + 29 birim + ui-smoke 40/40; H9/Q11 bu koşuda FAIL çıkmadı). N5/N6 `node --test` PASS. NB1-NB6 ve NB8 PASS. Yükseklikler (390 px): Soru çöz boş 862 (tavan 1700), dolu 1076 (2000), Deneme 1373 (2200), Hata 2170 (2200; 1 sıkıştırma turu, `reports/denemeler.md`). Vitrinler: `reports/e-vitrin-1.txt` (Soru çöz boş/dolu, 390x844 ve 360x640), `-2` (test → deneme → hata → konu → tekrar çöz), `-3` (kâğıt deneme, #deneme-adim durumları).
Söz kapısı: NB1/NB2/NB3 yamalı Logic çıktısını (testtenDeneme, denemeSonuc, denemeOnerisi, hataOzet) ekranda görüyor; ekran kendi hesabını yapmıyor.
SINIR: hiçbiri gerçek telefonda ve gerçek iş yeri kullanımında sınanmadı; konu bağı sentetik bankada sınandı (gerçek PDF'ten çıkan sorular konusuz olabilir: "Bu konudan çöz" sık sık "Bu konuda soru yok" der, ekran bunu uyarı + normal akışla karşılar). "Yeterince net" Emre'nin gözüne bağlı; makine ölçüsü yalnız ilk-ekran kuralı ve yükseklik tavanları. U7 ve U8 açık.
Küçük notlar: "Son deneme 0 gün önce" aynı gün kaydında böyle yazar (sözleşme cümlesi); hata kayıt satırındaki uzun not tek satırda kesilir (tam metin `title`ta, uzun basışla görünmez); QB5 köküne (`#soru-banka`) yalnız banka panelleri girer, Soru kronometresi/Süresiz ekle/özet/geçmiş kökün dışında kalır (eski kapı kapsamı korundu).


### 2. tur kapıları (denetim bulguları)
Denetçi (Opus, salt okuma) ilk tur kapılarının kaçırdığı gerçek hataları buldu. Kapılar KODSUZ yazıldı ve ürün HEAD'inde (ec8bf72) hepsi KIRMIZI; düzeltmeyi yapan ajan bu dosyalara dokunamaz. Yeni kapılar `E0`'ın `ESKI_60` listesine girmez (eski taban değişmez). Hepsi DAVRANIŞ sınar (kimlik biçimi ya da etiket dayatmaz); Chrome kapıları gerçek dokunuş (CDP), saat taklidi bayraksız. Ortak dosyalar: `test/netlik2-yardimci.mjs` (senkron kancası, tek `.ana` işaretleme).

| Bulgu | Önem | Kapı (dosya) | Beklenen davranış | HEAD'deki kırmızı sebep |
| --- | --- | --- | --- | --- |
| B1 `#st-hata-ekle` çift dokunuş | KRİTİK | NB9 (`gate-nb9-hata-cift-tarih.mjs`) | 6 yanlışlı test: çift/üç dokunuş ve yenileme sonrası durum.hata'da tam 6 tekil `sbh-` kaydı, "6 açık hata", silince bir kayıt gider | 12 kayıt / 6 kimlik, "12 açık hata" |
| B2 test kimliği cihazlar arası | KRİTİK | N7 (`gate-n7-tekillik-turkce.test.js`) | iki cihaz (farklı `ctx.cihaz`, aynı tohum) farklı kimlik alır; ikisi Deneme olunca birleşimde iki kayıt; eski `T-NNNN` testler çalışır | iki cihaz aynı `T-NNNN`'i alır, birleşimde tek deneme kalır |
| B3 açık `<details>` kapanıyor | ORTA | NB10 (`gate-nb10-detay-acik.mjs`) | `#sd-kagit` kronometre/Süresiz ekle sonrası, yenilemede (kronometre sürerken) açık; senkron `ata` açık `#deneme-ekle-detay`/`#hata-ekle-detay`'ı kapatmaz | "Çözüldü, sonraki" sonrası bölüm kapanıyor; yenilemede kapalı; onay iletisi yok; ata yenilemesi formları kapatıyor |
| B4 tek `.ana` niyeti taşımıyor | ORTA | NB11 (`gate-nb11-ana-dugme.mjs`) | `#soru?konu=<konu>` ve `#soru?ac=test` inişinde tek `.ana` dokunuşu konuyu/test formunu taşır, konusuz Soru moduna düşmez | `.ana` = "Hızlı çöz" → `#soru-modu` |
| B5 konusuz bankada çıkmaz | ORTA | NB11 | konu `Soru bankası` hatalarında `#hata-adim` düğmesi `#sb-konu-yok` göstermez, yanlışlardan çözmeye götürür | `#soru?konu=Soru bankası` → `#sb-konu-yok` görünür |
| B6 rozet / süzgeç tutarsız | ORTA | NB12 (`gate-nb12-tutarlilik.mjs`) | alan süzgeci ALES iken YDS rozeti "3 açık hata" listesi 3 kayıt gösterir, başlık N görünen satırla aynı | "Süzgece uyan kayıt yok.", başlık 8 açık |
| B7 deneme tarihi | ORTA | NB9 | test D'de çözülüp D+2'de kaydedilince kayıt tarihi D | tarih D+2 |
| B8 Türkçe büyük/küçük harf | DÜŞÜK-ORTA | N7 (birim) + NB12 (ekran) | "İşlem yeteneği"/"işlem yeteneği"/"İŞLEM YETENEĞİ" tek satır ve rozet eşleşir | 5 satır, rozet "1 açık hata" |
| B9 sb- ALES denemesinde `#deneme-hataya` | DÜŞÜK | NB12 | testten gelen ALES denemesinde yok, elle girilen kâğıt denemede var | testten gelende de var |
| B10 `#sd-kagit` hedef/kontrast | DÜŞÜK | NB10 | bölüm açıkken tüm etkileşimli hedefler >= 48 px, `.zaman` kontrastı >= 4,5 | 44-46 px hedefler, `.zaman` 4,48 |

Atlanan (kapı yazılmadı): aynı gün sıralaması (sözleşmeye uygun), kart/küçük testin tam denemeyle aynı seride kıyaslanması (Emre kararı, açık soru), saati geride kalan cihaz tombstone (olasılık düşük), banka açılamazsa metin/düğme (şüphe).
Açık noktalar (2. tur): NB10 B3c onay iletisi `[role=status]` ya da "eklendi/kaydedildi/eklenmiş" metni olarak aranır; NB11 B5 kabul edilen üç çıkıştan biri yeter (`#sbf-yanlis` işaretli form, yanlışlarla Soru modu, yalnız o sorulardan test); NB10 B10 tüm `#sd-kagit` hedeflerini (select/input dahil) en ve boy 48 px ister; NB9/B1 yenileme sonrası sonuç ekranının `#soru-test`'te geri gelmesini bekler.

### 2. tur düzeltmeleri
| Bulgu | Durum | Ne yapıldı | Neden bu yol |
| --- | --- | --- | --- |
| B1 hata ekle çift dokunuş | düzeltildi | `soru-coz.js` `#st-hata-ekle` tıklamasına kilit (`hataIsleniyor`); `soru-akis.js hataEkle` yazma anında (`durumDegistir` içinde) mevcut kimliklere göre yeniden süzer, `eklenen` gerçekten yazılanı sayar | kilit tek ekranı korur, yazma anı süzgeci await sırasında araya giren her çağrıyı (yenileme sonrası, ikinci sekme) korur; ikisi birden |
| B2 test kimliği | düzeltildi | `Soru.testKimligi(tohum, varOlanlar, cihaz)`: cihaz verilirse `T-<cihaz>-NNNN`; `testHazirla` `ctx.cihaz` geçirir (sinavAc'taki `S-<cihaz>-` kalıbı). Cihaz verilmezse eski `T-NNNN`; eski kayıtlı testler değişmeden açılır/denemeye kaydedilir | cihaz kimliği zaten `cihazId()`'de (yeni durum alanı yok); `sb-<testId>` deneme kimliği artık cihazlar arası tekil |
| B3 açık bölüm kapanıyor | düzeltildi | `yenile(hepsi)`: yenilemeden önce açık `details[id]` toplanır, çizimden sonra yeniden açılır (varsayılan: `sd-…` Soru çöz bölümleri; senkron `ata` ve gün değişimi `yenile(true)`: elle açılmış Deneme/Hata formu dahil). `#sd-kagit` kronometre sürüyorsa (`soruOku()`) ya da Süresiz ekle sonrası açık gelir; Süresiz ekle onayı `suresizIleti` ile yenilemeyi aşar (`role=status`) | kapattığı bölüm geri açılmaz (yalnız açık olanlar saklanır); senkron bağlanışı (`Sync.baslat`) değişmedi; yazarken (input odakta) zaten yenileme yok |
| B4 tek `.ana` niyeti | düzeltildi | `par.konu` ya da `par.ac==='test'` varken tek `.ana` "Test çöz" kartı (Hızlı çöz düz kart); dokunuş ayarları açar ve `#sb-test-baslat`'ı ekrana kaydırır, konu panelde zaten seçili | `soru-modu` konu parametresi taşımıyor; yeni rota/alan açmadan en küçük doğru değişiklik |
| B5 'Soru bankası' çıkmaz sokak | düzeltildi | `soru-coz.js`: istenen konu sözde konu `Soru bankası` ya da bankada yok ama aynı konulu `sbh-` hata kaydı varsa `#sbf-yanlis` işaretlenir, `#sb-konu-yok` yerine `#sb-yanlis-not` görünür; gerçek bir konu bankada yoksa eski `#sb-konu-yok` kalır. Test kartı alt yazısı "Yanlış yaptıklarından" | gerçek bankada PDF soruları konusuz: Emre'nin verisinde ana düğme artık yanlışlarından çözmeye götürür |
| B6 rozet / süzgeç | düzeltildi | `ekranHata`: `?konu=` ile (yeni konu ziyaretinde) alan/açık süzgeçleri sıfırlanır (`hataSonKonu`; Hata dışı sekmeye geçince temizlenir, aynı ziyarette kullanıcının değişikliği korunur); başlık N = görünen listenin açık sayısı | süzgeci gizlemek yerine sıfırlamak rozetin söylediğiyle listeyi eşitler |
| B7 deneme tarihi | düzeltildi | `#st-deneme-ekle`: kayıt tarihi `t.tarih` (testin günü; geçerli ve bugünden ileri değilse), yoksa `bugun` | test kaydı zaten gün damgalı; yeni alan yok |
| B8 Türkçe harf | düzeltildi | `logic.js hataOzet`, `app.js konuAnahtar`, `soru.js konuAnahtar`, `soru-coz.js` konu eşleşmesi: `toLocaleLowerCase('tr')` | tek tutarlı katlama; `soru.js` içindeki eski `İ`→`i` yaması gereksiz kaldı (yalnız `I`/`ı` içeren konuların aynı günkü `sb-` soru kaydı kimliği değişebilir: etkisi aynı gün bir ek satır, kayıp yok) |
| B9 sb- denemede `#deneme-hataya` | düzeltildi | `sb-` kimlikli denemede yerine "Hata defterinde gör" (`#deneme-hata-gor`); elle girilen kâğıt ALES denemesinde `#deneme-hataya` kalır | çift giriş riski kalkar, yol kaybolmaz |
| B10 `#sd-kagit` hedef/kontrast | düzeltildi | `style.css`: `#sd-kagit` içinde input/select/button/summary min-height 48 px (+ button min-width 48), `.zaman` rengi `--xp`'yi `--metin` yönünde %14 kaydırır (renk ailesi aynı) | bölüm artık üç ana yoldan biri |
| B11 `tekYok` metni | düzeltildi | `soru-coz.js`: "bu cihazda soru bankası yok ya da soru silinmiş olabilir" | ikinci cihazda hata kaydı senkronla gelir, banka gelmez |

### 2. tur: kapı yanlış
B2 ile eski kapılar ÇELİŞİYOR (kapıları ben değiştiremem): `gate-q6-test-cevap.test.js` satır 38 (`testHazirla` kimliği `/^T-\d{4}$/`), `gate-qb3-cumle.mjs` satır 125-126 ve `gate-qb4-pdf-cikti.mjs` satır 37/71-72 (`/T-\d{4}/` ile başlıktan kimlik çıkarıp depoda arar). N7 ise iki cihazın aynı tohumla farklı kimlik almasını ister; 9000 değerlik `T-NNNN` uzayında bu gerçek bir çözüm olamaz (iki cihaz arası çakışma ≈ %51/80 test). Kimliği `T-<cihaz>-NNNN` yaptım; Q6 satır 38, QB3 ve QB4 buna göre güncellenmeli (`/T-[a-z0-9]*-?\d{4}/` benzeri). `Soru.testKimligi(tohum, varOlanlar)` (cihazsız) hâlâ `T-NNNN` döner: Q6'nın ikinci testi (satır 141-146) geçer. Ayrıca `gate-h9-depo-temiz` `araclar/deneme-kelime.mjs:102` (`import(`) yüzünden kırmızı: bu dosya benim değişikliğim değil.

### 2. tur: açık kararlar
- Kart kipi/küçük testin tam denemeyle aynı seride kıyaslanması (5 soruluk test "önceki 30 net" ile kıyaslanıyor, anahtarsız sorular paydada, her kayıt +40 XP): Emre kararı. **12-09: anahtarsız payda kısmı U9 ile çözüldü** (aşağıda); kalan (küçük testin tam deneme serisine girmesi, seri kıyası, +40 XP, "5 deneme" rozeti) açık, dokunulmadı.
- Aynı gün sıralamasının `id`e göre olması: sözleşme N3, dokunulmadı.
- Saati geride kalan cihazda tombstone: olasılık düşük, dokunulmadı.
- Banka açılamazsa metin/düğme çelişkisi: şüphe, dokunulmadı.
- B3 kapsamı: `yenile(hepsi)` yalnız açık olanı geri açar; yenileme sırasında forma yazılmış ama odağı kaybetmiş alan değerleri (Deneme/Hata formu) yine sıfırlanır (alan değeri saklamak yeni durum demek).

### U9: anahtarsız sorular paydadan düşer (as-built)
Sözleşme `U9-sozlesme.md` (Emre kararı 12-09). Payda mantığı tek yerde: `Logic.testDenemeSorusu(sonuc, soruSayisi)` = `round(soruSayisi) − round(sonuc.anahtarsiz)`; sonuç <= 0 ya da girdi geçersizse `null`. Deneme kaydının `soru`su (`Logic.testtenDeneme`; `null` dönerse kayıt uydurulmaz) ve YDS kart puanı (`Soru.puanla`: `ydsPuan(dogru, testDenemeSorusu)`, anahtarlı soru 0 ise `puan: null`) ondan türer; ALES `net` ve `soru` (test boyu, `dogru+yanlis+bos+anahtarsiz === soru`) değişmedi. Boş sorular `soru`da kalır. Sonuç kartı (`soru-coz.js` `sonucCiz`): `#st-soru-sayisi` ("N soruluk test"), `#st-anahtarsiz` ("... K soru üzerinden hesaplanır"), K her çizimde `root.Logic.testDenemeSorusu(...)` çağrısıdır (önbelleğe alınmaz); K `null` ise `#st-puan` ve `#st-deneme-ekle` çizilmez, yerine `#st-deneme-yok`. Kayıtlı eski `sb-` denemelerine dokunulmadı; yeni saklanan alan yok.

### Denetim (Paket E, nihai tam koşu)
Komut: `node test/gates.mjs` (tam, `--sadece` yok), dal `netlik-baglar`, commit `9f148de`, 2026-12-09 (`reports/gates.json` `tarih` 09:43Z, `kismi: false`). **Sonuç: 82 kapı, 80 PASS, 2 FAIL = tam {H9, Q11}, 0 KESİLDİ/SKIP.** Tablo `reports/gates.md`, ham çıktı `reports/gates.ham/`.
- Yeni ve ilgili kapılar PASS: N1-N8, NB1-NB13, Q3, E0, K0, KB5/NB8 (sw.js sürümü güncel), H10 (16 eski kapının hepsi PASS).
- Taban (U9 öncesi, aynı komut, `3159f02`): 80 kapı, 78 PASS, FAIL tam {H9, Q11} (`f622801`). U9 ile iki kapı eklendi (N8, NB13), FAIL kümesi değişmedi.
- FAIL'ler: **H9** (`araclar/deneme-kelime.mjs:102` `import(` taraması, Paket E'nin değişikliği değil, karar Emre'de) ve **Q11** (Paket E öncesinden beri bilinen, bu işte değişmedi). Kapı silinmedi, gevşetilmedi. Güncellenen eski testler yalnız "Güncellenen eski testler" tablosundakiler (Q6/QB3/QB4 kimlik biçimi, N1 3. test ve Q3 anahtarsız testi: U9).
- Denetçi (Opus, salt okuma) 16 bulgu verdi: durumları "2. tur düzeltmeleri" tablosunda. Açık: 8 (payda kısmı U9 ile kapandı, seri kıyası açık), 9, 13, 14, 16.
- **Vitrin ham çıktıları** (`reports/e-vitrin-1/2/3.txt`) 2. tur ÖNCESİ koşulmuştur; vitrin betikleri repoda yok. Aynı akışlar NB1-NB3 ve NB9-NB13 olarak kodla koşuyor ve nihai koşuda PASS; NB6 yükseklik tavanları (Soru çöz boş 1700, dolu 2000, Deneme 2200, Hata 2200) nihai koşuda PASS. Mantık kararları: `reports/e-karar-mantik.md`.
- **Ek bulgu (nihai doğrulamada):** `test/gece-t4-dogrulama-paragraf.test.js` `gates.mjs`'e kayıtlı değildi. Paket E turunda `soru-ekran.js:522`'ye eklenen `kok.closest('details')` çağrısını testin sahte DOM'u bilmiyordu (`kok.closest is not a function`); `main`'de yeşildi, bu dalda kırmızıydı ve hiçbir kapı koşusu yakalamadı (ürün gerçek tarayıcıda sağlam). Sahte DOM'a `closest`/`parentElement` eklendi (`9f148de`, yalnız `test/`); kapı gevşetilmedi. `node --test test/*.test.js`: 503 test, 502 PASS, tek FAIL H9. Katlı `<details>`'in açılması bu birim testle değil NB10 ile sınanır. Öneri (yapılmadı): kayıtsız birim testlerini tek bir `test/*.test.js` taramasıyla kapıya bağlamak.
- **SINIR:** her ölçüm sentetik veri + headless Chrome; gerçek telefon, gerçek PDF, gerçek Firestore ve iki gerçek cihaz yok. U7/U8 (telefonda bir hafta, gerçek PDF akışı) makineyle geçilemez, açık. U9 gerçek PDF'li, gerçekten anahtarsız bir bankada sınanmadı (sentetik 15/20 anahtarsız testte sınandı).
Karar (sözleşmenin bıraktığı yer): `sonuc` nesne değilse `testDenemeSorusu` `null` döner; `anahtarsiz` yalnız sonlu ve sıfırdan büyük sayıysa sayılır (Infinity, NaN, negatif = 0; sayı olarak çevrilebilen metin kabul).
Önbellek sürümü `node test/surum-guncelle.mjs` ile güncellendi.

## Paket F: Soru çöz sadeleştirme (as-built)
Sözleşme: vault `Soru-Coz-Sadelestirme.md` (Emre 12-09: "sadeleştirme istemiştim o gerçekleşmemiş"). Dal `sade-soru-coz`; kapılar SD1-SD8 (`test/gate-sd*.mjs`) bitti ölçütüdür.

### Ne değişti
- `app.js` `ekranSoru()`: açılış (`#soru`, bölüm yok) yalnız `#soru-karar`: üç `.sc-kart` bağlantısı (`#sc-hizli` Hemen çöz `.ana` → `#soru-modu`, `#sc-test` Süreli test → `?ac=test`, `#sc-banka` Soru bankam → `?ac=ekle`) ve soluk satır `#sc-soluk` (`#sc-kagit` Kâğıttan çözdüm, `#sc-gecmis` Geçmiş). Hepsi gerçek `href`; hash değişir, tarayıcı geri tuşu açılışa döner. Boş/açılamayan banka: tek `a#sc-ekle.ana` "PDF ya da resim seç" (→ `?ac=ekle`) + aynı soluk satır. Açılışta `<details>` çubuğu yok.
- Bölüm ekranı (`?ac=test|ekle|kagit|gecmis`): `#sd-ekran` = `#sd-geri` ("← Soru çöz", `href="#soru"`) + düz başlık + içerik; yalnız o bölümün kökleri DOM'da (`test`→`#sd-test`; `ekle`→`#sd-ekle`+`#sd-paket`; `kagit`→`#sd-kagit`; `gecmis`→`#sd-ozet`+`#sd-gecmis`). Bölüm kökleri artık `<details>` değil `<section>`; `#soru-banka` test ve ekle ekranlarında banka panellerinin kökü olarak kalır. Hiçbir özellik kalkmadı: kronometre, Süresiz ekle, konuya göre özet, geçmiş, Testi başlat, Test PDF'si, Cevap yükle, içe aktarma, doğrulama, paket dışa/içe aktarma.
- Rota: `?konu=` → Süreli test (konu seçili, "Testi başlat" `scrollIntoView` ile ekranda). Kronometre sürerken `#soru` (ac yok) → kâğıt bölümü (B3b). Bilinmeyen `ac` → açılış. `aktifSekme()` dokunulmadı.
- `soru-ekran.js` yalnız etiket: "Doğrula" → "Kontrol et ve onayla", "Cevap anahtarı" → "Cevapları gir", içe aktarma paneli başlığı "İçe aktar" → "Soru ekle". `soru-coz.js`: panelin "Soru çöz" başlığı ve "Soru modu (tek tek)" bağlantısı kalktı (Hemen çöz zaten var; ekranda aynı etiket iki kez geçmez).
- `style.css`: kart/soluk satır/geri bağlantısı/bölüm düzeni; Süreli test formu sıkılaştırıldı (Testi başlat 390×844'te kaydırmadan görünür).

### Sözleşmenin bıraktığı yerlerde kararlar
- Bölüm içi düzen: Süreli test = ayar formu açık + tek katlı alt başlık `#sd-basili` "Basılı test: PDF ve cevaplar" (Test PDF'si hazırla ve Cevap yükle burada; `.sc-pdf` bloğu paneli kurduktan sonra taşınır). Soru bankam = Soru ekle (PDF/resim) → doğrulama paneli → banka özeti ve sınav listesi; `#sd-paket` kendi kartında, içinde tek katlı `#sd-paket-ac` "Yedekle ve taşı" (kapı `#sd-paket`'in görünür olmasını ister, kapalı `<details>` görünür sayılmaz). Kâğıttan çözdüm = kronometre + Süresiz ekle, katsız. Geçmiş = "Konuya göre" + "Son kayıtlar", katsız.
- Boş bankada `?ac=test` ya da `?konu=`: banka sayısı gelince sessizce açılışa döner (hash kalır). `?ac=gecmis` ve `?ac=kagit` bankasız çalışır.
- Kronometre sürerken kâğıt bölümünün "← Soru çöz" bağlantısı `#soru?ac=ana` (bilinmeyen ac = açılış); düz `#soru` süren kronometrede yine kâğıda dönerdi ve açılışa çıkış kapanırdı.
- Doğrulama paneli başlığı "Doğrulama: …" kaldı (Dil tablosunda yok; Emre itiraz ederse "Kontrol:" yapılır). Paket paneli kendi "Soru paketi" başlığı katlama başlığıyla yinelendiği için DOM'dan çıkarıldı.

### Kendi eleştirim (PNG okuması, 390×844)
Açılış dolu banka: görünür giriş noktası 5 (3 kart + 2 soluk bağlantı), kapalı çubuk 0, aynı etiket yok. Boş banka: 3 (tek düğme + 2 soluk bağlantı). Bölüm ekranları tek amaçlı; Soru bankam hâlâ en kalabalığı: içe aktarma formu (sınav adı, tür, beklenen sayı, OCR dili, OCR zorla) PDF seçilmeden de görünür (panel içi işlev kapsam dışıydı), sınav listesi uzadıkça ekran uzar. Süreli test formu 11 alan; Testi başlat ilk ekranda ama tohum/kip/süre gibi gelişmiş alanlar açık duruyor. Bunlar sonraki turun adayı.

### Eski kapılar (Chrome) sonrası kırılanlar
Aşağıdaki tablo uygulama ajanının tespitidir; `test/` değiştirilmedi. A = yalnız erişim adımı (`#soru` yerine `?ac=`), B = etiket ya da bölümün artık `<details>` olmaması (sözleşmenin kendisi), C = gerçek regresyon (yok).
| Kapı | Kırılan kontrol | Sınıf | Neden |
| --- | --- | --- | --- |
| NB1, NB9, NB12 | `netlik-fixture.js` `testCoz`: `#soru` açılınca `#sbf-kip`/`#sb-test-baslat` beklenir | A | form artık `#soru?ac=test`'te; `netlik-fixture.js:153` erişim adımı |
| NB13 | `#soru` açıp test formu bekler | A | `?ac=test` |
| QB1, QB2, QB6 | `#soru`'da `#sb-dosya`/`#soru-banka` beklenir | A | `?ac=ekle` |
| QB3, QB4, QB5, QB7 | `#soru`'da hem banka hem test formu beklenir | A | iki ayrı ekran: ekleme adımı `?ac=ekle`, test formu/cevap yükle `?ac=test`; QB4 `#sb-dosya && #sb-pdf-hazirla` aynı anda bekliyor, ikisi artık ayrı ekranda |
| NB4 | boş bankada "Soru ekle" metni; boş bankada `#sc-kagit` görünmez; `#sd-ekle/#sd-kagit/#sd-paket` kapalı `<details>` ve `> summary`; `#sc-kagit` `#sd-kagit` `<details>`'ini açar | B | çubuklar sözleşme gereği kalktı, soluk satır boşta da görünür (SD4), boş düğme "PDF ya da resim seç" |
| NB10 | B3a/b/c: `#sd-kagit` `.open` | B | bölüm `<details>` değil; aynı davranışın karşılığı SD6(c)/(d) |
Dokunma hedefi (NB4 `#sc-kagit` 48 px) gerçek bir bulguydu (soluk bağlantı 44 px'ti); düzeltildi, artık geçiyor.
Not: A sınıfı kapılar `?ac=` yamasıyla geçici bir kopyada koşuldu ve geçti (NB1, NB9, NB12, NB13, QB1-QB7).

### Güncellenen eski testler
Test yazarı B (yalnız `test/` ve bu bölüm). Kural: kapının sınadığı NİYET korunur, kapı gevşetilmez; A'da assert satırı değişmez, B'de her eski kontrolün akıbeti aşağıda yazılıdır. Ürün koduna ve SD1-SD8 kapılarına dokunulmadı.

**A sınıfı (yalnız erişim/bekleme adımı; assert satırı değişmedi)**
| Kapı | Dosya | Değişen satır |
| --- | --- | --- |
| NB1, NB9, NB12 | `test/netlik-fixture.js` `testCoz` | `s.git(url+'index.html#soru')` → `#soru?ac=test` (form artık Süreli test bölümünde); tek yerden üç kapı |
| NB13 | `test/gate-nb13-anahtarsiz-ekran.mjs` `testCozU9` | aynı: `#soru` → `#soru?ac=test` |
| QB1, QB2, QB6 | `gate-qb1-*`, `gate-qb2-*`, `gate-qb6-*` | `#sb-dosya`/`#sb-basla` beklenen yer: `#soru` → `#soru?ac=ekle` (QB1 yeniden açılış, QB6 çevrimdışı açılış dahil) |
| QB3 | `gate-qb3-cumle.mjs` | banka adımı `?ac=ekle`; "PDF test hazırla" ve "cevap yükle" adımları `location.hash='#soru?ac=test'` |
| QB4 | `gate-qb4-pdf-cikti.mjs` | tek beklemede `#sb-dosya && #sb-pdf-hazirla` iki ayrı ekranda: `#sb-dosya` `?ac=ekle`'de, `#sb-pdf-hazirla` `?ac=test`'te beklenir; `onizlemeHazirla` `?ac=test`'e gider |
| QB5 | `gate-qb5-gorunum.mjs` | banka/liste/doğrulama `?ac=ekle`, test formu ve test PDF'si `?ac=test`; 2.400 soruluk `#sb-ozet` ilk çizim ölçümü `#soru?ac=ekle` ekranında |
| QB7 | `gate-qb7-paket-tasima.mjs` | A ve B profili `?ac=ekle` açar; B'de `#sbc-test` kontrolü için `?ac=test`'e geçilir, ikinci içe aktarma için `?ac=ekle`'ye dönülür ve paket dosyası yeniden seçilir (ekran değişince dosya girdisi sıfırlanır) |

**B sınıfı: NB4** (Paket E "katlı çubuk" tasarımı kasıtlı kalktı)
| Eski kontrol | Akıbet | Gerekçe / nerede sınanıyor |
| --- | --- | --- |
| boş bankada ilk ekranda tam bir `[data-adim]` ve tam bir `.ana` | korundu, aynen | yapısal değil |
| boş bankada "Soru ekle" metni görünür | yerine yenisi | niyet: boşta soru ekleme yolu açık söylenir. Yeni: `#sc-ekle` görünür ve görünür bir yaprakta `/soru ekle/i` ("Önce soru ekle"); eski metin büyük/küçük harf ve düğme adı yüzünden artık eşleşmiyordu |
| boş bankada `#sc-hizli/#sc-test/#sc-kagit` görünmez | kısmen korundu, kısmen yerine | `#sc-hizli/#sc-test` ve yeni `#sc-banka` boşta görünmez (çıkmaz sokak yok) korundu. `#sc-kagit` soluk satırda kasıtlı olarak boşta da görünür (SD4, sözleşme): "görünmez" yerine "görünür ve dokununca `#sd-kagit` bölümü açılır" (bankasız kâğıt akışı); SD4/SD5/SD6 de sınar |
| boş bankada yatay taşma 0 | korundu, aynen | |
| dolu bankada ilk ekranda tam bir `.ana`, "Ne yapmak istiyorsun?", `#sc-hizli/#sc-test/#sc-kagit` görünür | korundu; yeni üç kart/soluk bağlantı (`#sc-banka`, `#sc-gecmis`) görünürlüğü eklendi | kart kimlikleri sözleşmede sabit |
| `#sd-ekle/#sd-kagit/#sd-paket` `<details>`, varsayılan KAPALI, içeriği görünmez | yerine yenisi | niyet: bakım/kâğıt içeriği açılışta ekranı doldurmaz. Yeni: aynı üç kök açılışta görünmez ve içlerinden hiçbiri görünmez. "Kapalı çubuk yok" yapısı SD1/SD4'e, tek bölüm modu SD5'e devredildi |
| dolu bankada yatay taşma 0; yeni kart ve özetler ≥ 48 px; kontrast ≥ 4,5 (açık ve koyu) | korundu, hedef listesi güncellendi | özetler kalktığı için hedefler: `#sc-hizli/#sc-test/#sc-banka` + soluk `#sc-kagit/#sc-gecmis` (en az 5 öğe; eski 3 kart + 3 özet). Eşikler aynı. Soluk bağlantı 48 px düzeltmesi (84207bb) bu kontrolle korunur |
| `#sc-hizli` → `#soru-modu`; `#sc-test` → `#sbf-kip`+`#sb-test-baslat` görünür | `#sc-hizli` korundu; `#sc-test` kısmı 2. turda değişti (aşağıdaki "Paket F 2. tur" tablosu) | |
| `#sc-kagit` `#sd-kagit` `<details>`'ini açar (`.open`) | yerine yenisi | niyet: kâğıt bağlantısı kâğıt bölümünü gösterir. Yeni: `#sd-kagit` görünür ve içeriği görünür (bölüm artık `<details>` değil) |
| açık `#sd-kagit`'te kronometre ve "Süresiz ekle" görünür; Süresiz ekle `soruKayit` ekler (7 soru); açık `#sd-kagit` ile taşma 0 | korundu, aynen | |
| `#sd-ekle`/`#sd-paket` özetine dokununca açılır (`#sb-dosya-sec`, `#sb-paket-resim` görünür), açıkken taşma 0, yeniden dokununca kapanır | yerine yenisi | niyet: bakım içeriğine gerçek dokunuşla girilir, görünür, taşmaz, geri dokunuşla çıkılır. Yeni: `#sc-banka` dokunuşu → `#sd-ekle`/`#sd-paket` ve `#sb-dosya-sec` görünür (`#sb-paket-resim` tek katlı "Yedekle ve taşı" altında: `detayAc` gerçek dokunuşla açar); taşma 0; `#sd-geri` dokunuşu → bölüm görünmez ve açılış (`#sc-hizli`) döner. SD5 yapıyı sınar, bu kontrol dokunuş ve taşmayı |

**B sınıfı: NB10** (kâğıt bölümü `<details>` değil)
| Eski kontrol | Akıbet | Gerekçe |
| --- | --- | --- |
| `#sc-kagit` `#sd-kagit`'i açar | yerine yenisi | `#sd-kagit` görünür ve karar ekranına (`#sc-hizli`) atılmadı |
| B10: `#sd-kagit` açıkken tüm etkileşimli hedefler ≥ 48 px; `.zaman` kontrastı ≥ 4,5 | korundu, aynen | yapısal değil |
| "Soruyu başlat" sonrası `#sd-kagit` açık | yerine yenisi | kâğıt ekranı görünür |
| "Çözüldü, sonraki" görünür; soru kaydı yazar; düğme hâlâ görünür | korundu, aynen | |
| B3a: "Çözüldü, sonraki" sonrası `#sd-kagit` AÇIK kalır | yerine yenisi | niyet: yeniden çizim kronometreyi kaybetmez. Yeni: kâğıt ekranı görünür kalır ve açılışa atılmaz |
| B3b: kronometre sürerken yenilemede `#sd-kagit` kendiliğinden açık gelir | yerine yenisi (+2 kontrol) | yeni: yenilemeden sonra kâğıt ekranı gelir; eklendi: `.zaman` görünür ve dolu (zaman devam ediyor); düz `#soru` de süren kronometrede kâğıda gider (sözleşme B3b; SD6(c) ile aynı niyet, kronometre akışının içinde) |
| B3b: yenilemeden sonra "Çözüldü, sonraki" görünür | korundu, aynen | |
| B3c: Süresiz ekle `soruKayit` ekler; onay iletisi görünür | korundu, aynen | |
| B3c: Süresiz ekle sonrası `#sd-kagit` AÇIK kalır | yerine yenisi | kâğıt ekranı aynı yerde görünür kalır |
| B3d: elle açılan `#deneme-ekle-detay`/`#hata-ekle-detay` senkron `ata` sonrası açık kalır, alanlar görünür | korundu, aynen | Deneme/Hata hâlâ `<details>` |
| (yeni, aynı niyet) B3d: senkron `ata` kullanıcıyı başka ekrana atmaz | eklendi | Deneme/Hata için `hash` değişmez; kâğıt ekranında kâğıt ekranı, `hash` ve "Çözüldü, sonraki" yerinde (görevin "ata yenilemesi başka ekrana atmaz" niyeti) |

**Paket F 2. tur: B sınıfı (ürün tasarımı gereği beklenti değişti; ürün koduna dokunulmadı, beklenti gevşetilmedi)**
| Kapı | Eski → yeni kontrol | Neden / nereye devredildi |
| --- | --- | --- |
| NB4 | "`#sc-test` `#sbf-kip` ve `#sb-test-baslat`'ı gösterir" (390×844 ve 360×640) → (1) `#sb-test-baslat` görünür ve `#sd-daha > summary` görünür; (2) gerçek dokunuşla `#sd-daha` açılınca `#sbf-kip` görünür | Kip artık Süreli test formunda "Daha fazla seçenek" katında. Niyet aynı: Süreli test ekranına varan kullanıcı testi başlatabilir ve kip seçimine ulaşır. Alan sayısı/kat yapısı SD10'a devredildi |
| QB1 | `#sb-ozet` "80 soru · 0 onaylı · 80 taslak" (regex) → tam eşitlik `80 soru · 80 taslak` | Özet sıfır parçaları atar (SD11, sözleşme madde 4). Sayılar hâlâ sınanıyor |
| QB1 | `#sb-tumunu-onayla` sonrası "80 soru · 80 onaylı · 0 taslak" → tam eşitlik `80 soru · hepsi onaylı` | aynı |
| QB1 | sekme kapat-aç sonrası "80 soru · 80 onaylı" (regex) → tam eşitlik `80 soru · hepsi onaylı` | aynı |
| QB1 | (yeni, tek ek kontrol) bir soru onaylanınca tam eşitlik `80 soru · 1 onaylı · 79 taslak` | karma durumda biçim ve sayıların doğru kaldığını sınar (eski kapıda yoktu) |
| QB3 | `#sb-ozet` "N soru · N onaylı" (regex) → tam eşitlik `N soru · hepsi onaylı` (N = bulunan soru sayısı, 77) | aynı neden |
Not: SD12 kapısındaki "sürerken yenileme" adımı kapı kusuruydu (`ac()` `localStorage.clear()` ile kronometre kaydını siliyordu); kayda dokunmadan `location.hash` + `s.yenile()` ile düzeltildi, eski kod (004aea7) üzerinde kırmızı kanıtı yeniden alındı.

Doğrulama (yeni kodda, tek tek): NB1 19/19, NB4 67/67, NB9 12/12, NB10 27/27, NB12 13/13, NB13 26/26, QB1 38/38, QB2 22/22, QB3 36/36, QB4 39/39, QB5 27/27, QB6 23/23, QB7 22/22, ui-smoke 40/40; SD1-SD7 PASS (SD8 PNG üzerine yazacağı için koşulmadı). Önceki kodda (`paket-e-yayin`) yeşil kanıtı şefin işidir; A kapıları `?ac=` ile orada da çalışmalıdır, B kapılarının yeni kontrolleri Paket F kodunun yapısına (`<section>`, `#sc-banka`, `#sd-geri`) dayanır ve eski kodda KIRMIZI kalması beklenir.

### Paket F, 2. tur (Opus denetçi bulguları; kapılar SD9-SD13)
- **Kronometre (SD12):** `#sd-kagit [hidden] { display:none !important }` (düğmelerdeki `display:inline-flex` `hidden`'ı eziyordu; kapsam yalnız `#sd-kagit`). `#sd-geri` adresi çizimde değil DOKUNMA anında bakar: kronometre sürüyorsa `#soru?ac=ana` (açılış), değilse `#soru`. "Sürerken `#soru` zorla kâğıda gider" davranışı değişmedi.
- **Süreli test (SD10):** "Testi başlat"tan önce görünür alan 4: Sınav, Konu, Soru sayısı, Süre. Gerisi `#sd-daha` "Daha fazla seçenek" katında (`.sd-alt`, tek kat): üç süzgeç kutusu, Kip (üç satırlık açıklama), "Aynı soruları tekrar getirmek için kod" (`#sbf-tohum`). `?konu=Soru bankası` `#sbf-yanlis`'ı işaretleyince kat açık gelir. Süre varsayılanı 0 olarak kaldı. Bölüm başlığı ve "← Soru çöz" tek satırda (`.sd-ust`), böylece 360×640'ta "Testi başlat" kaydırmasız (571-623 px). Konu niyetinde "Testi başlat" konu uygulanınca (kat açıldıysa) ekrana getirilir.
- **Soru bankam (SD11):** sıra: özet + sınav listesi, kontrol paneli, "Soru ekle" ("PDF ya da resim seç"). Sınav adı/tür/beklenen/dil/yeniden oku alanları ve "Soruları çıkar" satırı dosya SEÇİLENE kadar gizli (`#sb-ayar`, `hidden`; seçim başlar başlamaz açılır). "OCR dili" → "Taranmış sayfanın dili", "Metin katmanı olsa da…" → "Metni resimden yeniden oku (yazı bozuk çıkıyorsa)". Özet: "240 soru · hepsi onaylı", sıfır parçalar atılır (sınav satırında da). 
- **Dil (SD9):** "Doğrulama: x" → "Kontrol: x"; "Cevapları gir" → "Doğru cevapları gir (anahtar)"; basılı testteki "Cevap yükle" → "Kâğıttaki cevaplarımı gir"; "Paketi dışa aktar / İçe aktar" → "Yedek al / Yedekten yükle"; çıkarma sonrası not "Soru bankam'da 'Kontrol et ve onayla'ya bas" der; Kâğıttan çözdüm ekranının altında "Basılı test çözdüysen cevaplarını buradan gir" (`#sd-basili-bag`, `href="#soru?ac=test"`, modül değişkeniyle Basılı test katı açık gelir).
- **Açılır işaret (SD13):** `.sd-alt > summary::before` ▸ / açıkken ▾. **Dönüş bağları:** `#st-yeni` ve `#pdf-geri` → `#soru?ac=test`; boş bankada `?ac=test`/`?konu=` açılışta "Test için önce soru ekle" başlığıyla (kart + `#sc-ekle`).
- **Kararlar:** Kip açıklaması: "Sınav gibi: cevaplar test bitince görünür. Öğrenme: her sorudan sonra doğrusu görünür. Kart kart: soruları kart gibi tek tek çevirirsin." Tohum: "Aynı soruları tekrar getirmek için kod". Alanlar dosya seçimi BAŞLAR başlamaz açılır (okuma hata verse de görünür kalır). "Test için önce soru ekle" satırı kartın başlığı (ayrı satır değil; çifte söylemesin). Boş bankada özet listesi mesajı "Aşağıdaki düğmeyle…" (düğme listenin altında olduğu için "Yukarıdan" yanlış olurdu). "Soru paketi" paneli kendi başlığı katlama başlığıyla yinelendiği için yine DOM'dan çıkarılıyor. İlerleme metnindeki "OCR" QB2 yüzünden korundu (yalnız boştaki ekran jargonsuz).
- **Kapı kusuru (SD12 (b)):** `gate-sd12-kronometre.mjs` "sürüyor (kayıtlı, sayfa yeniden açıldı)" adımında `acDolu` → `ac()` → `durumYukle` `localStorage.clear()` çağırır; kayıtlı kronometre silinir, sonra kapı "sürerken" düğmelerini bekler. Hiçbir doğru ürün bu adımı geçemez (4 FAIL: Soruyu başlat çizilir, Çözüldü sonraki/bitir/İptal çizilmez). Aynı durumun doğru ölçümü aynı kapıda "başlat sonrası, yenilemesiz" adımında ve SD6(c) yenilemesinde PASS. Düzeltme: o adımda `acDolu` yerine `s.yenile()` kullanılmalı (test yazarı).
- **Eski kapılar (2. tur sonrası kırılanlar, B = sözleşmeden doğan metin/yapı):** NB4 "#sc-test #sbf-kip ve #sb-test-baslat'ı gösterir" (Kip artık katta; SD10), QB1 `#sb-ozet` tam metin "· 0 onaylı · 80 taslak" / "80 onaylı · 0 taslak" / "80 soru · 80 onaylı" (sıfır parçalar atılır, SD11; 3 kontrol), QB3 "77 soru · 77 onaylı" (aynı neden). Gerçek bir C (NB10 B10 `#sd-basili-bag` 20 px) bulundu ve düzeltildi (48 px).

### Paket F, 3. tur
Soru bankam sırası: tek satır özet, hemen altında "PDF ya da resim seç" (+ açıklama), dosya seçilince açılan alanlar (`#sb-ayar`), sonra sınav listesi (satır düğmeleri aynı), sonra "Yedekle ve taşı". Liste (`#sb-liste`) özet panelinden `app.js` `ekleBolumu`'nde çıkarılıp bölümün sonuna taşınır (panel kodu aynı; `yenile()` aynı düğümü doldurur). Gerekçe: alanlar dosya seçilene kadar gizli olduğu için "listeyi üste al" gerekçesi kalmadı; düğme 3 sınavlıkta ilk ekranda.

### Denetim (Paket F, nihai tam koşu)
Komut: `node test/gates.mjs` (tam, `--sadece` yok), dal `sade-soru-coz`, commit `bcefddf`, 2026-12-09 (`reports/gates.json` `tarih` 11:50Z, `kismi: false`). **Sonuç: 95 kapı, 93 PASS, 2 FAIL = tam {H9, Q11}, 0 KESİLDİ/SKIP.** Tablo `reports/gates.md`, ham çıktı `reports/gates.ham/`, ekran görüntüleri `reports/sd-*.png` (SD8; 390×844, açılış dolu/boş ve 4 bölüm).
- Taban (Paket E, `main` `4baf44f`): 82 kapı, FAIL tam {H9, Q11}. Paket F ile SD1-SD13 eklendi (13 kapı), FAIL kümesi değişmedi. SD1-SD13, E0, K0, H10 (16 eski kapının hepsi), KB5/NB8 (sw.js sürümü güncel) PASS.
- FAIL'ler: **H9** (`araclar/deneme-kelime.mjs:102` `import(` taraması; Paket F'nin değişikliği değil, karar Emre'de) ve **Q11** (H9'a bağlı, Paket E öncesinden beri bilinen). Kapı silinmedi, gevşetilmedi.
- `node --test test/*.test.js`: 503 test, 502 PASS, tek FAIL H9.
- Güncellenen eski testler (neden ve eski → yeni satırları yukarıdaki "Güncellenen eski testler" tablolarında): A sınıfı erişim adımı (`?ac=`) NB1/NB9/NB12/NB13/QB1-QB7; B sınıfı NB4, NB10 (1. tur) ve NB4, QB1, QB3 (2. tur, tam metin eşitliği korundu, gevşetilmedi). A sınıfı kapılar eski kodda (`paket-e-yayin`) da PASS (şef kanıtı: NB1, NB9, NB12, NB13, QB1-QB7). SD12 kapısında bir KAPI kusuru bulundu (`ac()` kronometre kaydını siliyordu) ve düzeltildi; SD9-SD13 eski kodda her kontrolün kırmızılık NEDENİ gerçek ürün davranışı olarak doğrulandı.
- **İki bağımsız Opus denetçi (salt okuma).** 1. tur kodu: KRİTİK yok, kaybolan işlev yok; ORTA bulgular (kronometre `hidden` düğmeleri süre sıfırlıyordu, bayat `#sd-geri`, Süreli test ve Soru bankam ağır, dil kalanı) 2. ve 3. turda kapandı. 2./3. tur kodu: kesin yayın engeli yok, kaybolan işlev yok, yeni saklanan alan/şema/ağ yok; açık bulgular aşağıda.
- **Açık (yayın sonrası 4. tur, vault `Soru-Coz-Sadelestirme.md` "4. tur"):** (1) OCR sürerken yeni dosya seçilince iki dosyanın sayfaları tek sınavda karışabilir (eski risk, Paket E'de de var, bu turda giderilmedi; `soru-ekran.js` `kaynak`, `soru-ice.js` döngüsü); (2) çift dokunuşta 1 saniyelik fazladan kayıt ("Çözüldü, sonraki/bitir", "Soruları ekle"; "Soruyu başlat" `baslat` koruması yok) ; (3) küçük doğruluklar (boş banka "Aşağıdaki düğmeyle" yönü artık yanlış, Basılı test bağlantısı katı açıp kaydırmıyor, kat işareti ekran okuyucuda okunur, yedek iletilerinde eski "paket/dışa/içe aktar" adları, `README.md`). Kapsam dışı: ikinci dosyada eski sınav adı kalması, ALES türü tahmini, `vitrin-soru.mjs` bayat (kapılarda yok), çift dokunuş/senkron yeniden çizimi için genel kapı.
- **Bilinen sınırlar (Emre'nin kararı):** kronometre sürerken `#soru` her seferinde Kâğıttan çözdüm'ü açar (sözleşme SD6c); "Süre" varsayılanı 0 (süresiz); yarım kalan test açılışta görünmez; Hata'da "Konu belirtilmemiş" için "Bu konudan çöz" test açmaz.
- **SINIR:** her ölçüm sentetik veri + headless Chrome; gerçek telefon, gerçek PDF, gerçek Firestore ve iki gerçek cihaz yok. U10 (Emre'nin gözü: açılış ve dört bölüm ekranı, "ne yapacağım hemen belli mi") makineyle geçilemez, açık. U7/U8 açık.

### Paket F, 4. tur (ikinci Opus denetçi; sessiz veri riskleri, kapılar SD14-SD16)
- **Çift dokunuş (SD14):** `app.js` modül düzeyi `sonKayitMs`/`sonEkleMs` (ekran yenilenince kapanmaz). `kaydetSoru` son kayıttan beri 450 ms geçmediyse kayıt yazmaz ("Çözüldü, sonraki/bitir" ikinci hızlı dokunuş); Süresiz ekle son eklemeden 700 ms içinde ikinci gönderimi yok sayar. Eşik KAYIT ZAMANINA göre (soru başlangıcına göre değil): kapı bitir çiftini önceki kayıttan ~700 ms sonra yapıyor, başlangıca göre 700 ms eşiği o durumda ilk dokunuşu da düşürürdü. `baslat` süren kayıtta (`soruOku()`) zamanı sıfırlamaz. Kayıt biçimi aynı.
- **Okuma kilidi (SD15):** `soru-ice.js` modül düzeyi `okuyor` bayrağı + `okuyor()`/`okumaDinle(fn)`; `cikar` başında true, `finally`de false ve aboneye haber. `dosyaAc` okuma sürerken yeni dosyayı REDDEDİLİR. `soru-ekran.js` panel: sürerken `#sb-dosya-sec` ve `#sb-dosya` `disabled`, "Okuma sürüyor…" satırı (`#sb-okuma-suruyor`), "Durdur" görünür; panel yeniden çizilirse bayraktan kurulur, bitişte abone (yeni panel) kilidi açar. Dosya girdisinin `change` işleyicisi sürerken erken döner (CDP ile verilen ikinci dosya sayfa seçiciyi sıfırlamasın).
- **Küçük doğruluklar (SD16):** boş banka "Yukarıdaki düğmeyle"; "Basılı test çözdüysen…" bağlantısı Basılı test katını açıp `#sb-cevap`'ı 250 ms sonra (çizim oturunca) görünüme kaydırır; `.sd-alt > summary::before` `content: "▸" / ""` (Chrome computed değeri `"▸" / ""` döndürüyor, kapı geçti); yedek iletileri "Yedek hazırlanıyor/hazır/okunuyor/yükleniyor/yüklendi/alınamadı/yüklenemedi", "Önce bir yedek dosyası seç"; "Yedek hazır" iletisi dosya adını (`soru-paketi-*.json` içerir) göstermez, "dosya indirildi" der (dosya adı AYNEN kaldı); `Yedek okunamadı (geçerli JSON değil)`; rapor "(Kontrol ekranında karşılaştır)"; README Soru çöz akışı güncel.

## Aşama 2 (kendi sunucu) — 2026-12-11

Spec: `docs/superpowers/specs/2026-12-11-asama2-sunucu-design.md`; test edilebilir ayrıntı: `docs/asama2-sozlesme.md`. Dal `asama2`. Yürütme: test ajanı (kapılar, gizli sınav) ≠ kod ajanları (sunucu, istemci); şef sözleşme ve kapı çıktısını yönetti.

**Araç:** PHP 7.0.33 ZTS x64 (VC14) `C:/Users/emre_/Documents/Tools/php-7.0/` (ikili araç repoda yok). `php -v`: `PHP 7.0.33 (cli) (built: Dec  5 2018 21:22:29) ( ZTS )`. `php -m` (ilgili): `json, mbstring, openssl, PDO, pdo_sqlite`.

**Yapılanlar:** `api/` (cekirdek, baglanti, dogrula, durum, liste, sema.sql, .htaccess), `sync.js` yeniden yazıldı (Firestore yok, `fetch` + Firebase yalnız giriş), `logic.js` (`listeGovdesi`, `listeyiHavuzaEkle`, `SENKRON_UST_BAYT` 3 MiB), `soru.js` (`paylasimPaketiUret`), `app.js` (şerit `beklemede`, "Havuzu paylaş / Paylaşılanlar" ve "Paylaşım paketi" katlı bölümler, açılışta yeni kalıcı öğe yok).

**Kararlar ve sapmalar**
- Deneme günlüğü `reports/denemeler-as2.md` (mevcut `denemeler.md` başka işe ait).
- Sunucu: ham istek gövdesi tavanı 2×3 MiB+8 KiB (sözleşme 3 MiB+8 KiB demişti); `govde` JSON metni içinde kaçışla ~2 katına çıkabildiğinden meşru ~2,5 MiB durum yanlış 413 almasın diye. `govde` alanının kendi bayt sınırı (3 145 728) aynen zorlanır (A3).
- `sema.sql` kuyruğunda `COLLATE utf8mb4_bin` (uid büyük/küçük harf ayrımı); `sub` >128 karakter ya da baş/son boşluklu ise 401. Test çevirisi `ENGINE...` kuyruğunu attığı için etkilenmez.
- `liste.php` sırası: kimlik, davetli (403), 405, hız sayımı; davetsiz hesap sayaç yemez. `kutu/sonraki/son` taraması yalnız `govde` alanında, şema denetiminden önce.
- `api/.htaccess`: LiteSpeed'de `Authorization` başlığı PHP'ye ulaşmayabilir; canlıda duman testinde doğrulanacak.
- İstemci: 409 üç denemede çözülmezse `hata` + "Başka cihazla çakışma çözülemedi; biraz sonra yeniden dene."; tabloda olmayan diğer kodlar "Eşitleme başarısız (kod)". 401/403/413 kalıcı (kullanıcı eylemi), `beklemede` ve 429 yeniden dener.
- Eski testler (gerekçeli güncelleme, gevşetme değil): H6 ve H8 sabit `SENKRON_UST_BAYT` 800000→3145728 (spec bölüm 5); H8 (d0-d3) Firestore sahtesinden `fetch` sahtesine taşındı, eşik 1.000.000→3.145.728 (aynı dört davranış: sınır dahil yazılır, +1 bayt yazılmaz ve hata, küçülünce yeniden yazılır); A5 (ağ yok) taraması `api/`yi hariç tutar (PHP sunucu kodu tarayıcı dışı; `sync.js` zaten muaftı).
- QB5: paylaşım onay kutuları ve indir düğmesi 48 px (`soru-pdf.css`).

**Sınır (iddianın zayıf yeri):** gerçek MariaDB ve gerçek Google anahtarı yerelde yok; kapılar SQLite ve `node:crypto` ile üretilmiş sahte RSA anahtarıyla koşar. Google x509 çekimi ve önbelleği, LiteSpeed `Authorization` iletimi, MariaDB'ye özgü davranış yalnız `reports/yayin-adimlari.md` 5. adımdaki duman testinde sınanır. U1 (Emre iki cihazda girdi) ve U2 (bir davetli listeyi aldı) makineyle geçilmez, açık.

### Aşama 2 Denetim
Komut: `node test/gates-as2.mjs`, dal `asama2`, commit `2bdeb7f`, 2026-12-11 (`reports/gates-as2.json`). **16 kapı, 16 PASS, 0 FAIL, 0 SKIP.** Kanıt: `reports/gates-as2.md`, ham `reports/gates-as2.ham/`, C1 `reports/as2-yetki-kaniti.json` (17 girişim, 22 istek sunucu günlüğüyle eşleşti), C2 gizli sınav 31/31 (repo dışı `E:/Github/ales-yds-takip-gizli/`, kod ajanı görmedi).

| Kod | Ölçülen | Durum |
| --- | --- | --- |
| A1-A9 | belirteç, uid, sınırlar, davet, liste gizliliği, paket, PHP 7.0, sır, kaçış | PASS |
| B1-B4 | iki cihaz eşitleme (V1), şerit metinleri, kullanıcı cümlesi, listeyi havuza alma | PASS |
| C1, C2 | yetki kanıtı (V3, ham günlükten yeniden hesap), gizli sınav 31/31 | PASS |
| D1 | `hedefler-as2.json` donuk, kanıttan önce commit'li (`e824672`) | PASS |

**Mevcut kapılar:** `node test/gates.mjs` (tam) aynı commit: **98 kapı, 90 PASS, 8 FAIL = {H9, Q11, NB4, NB5, NB6, NB11, SD10, SD11}**. Taban (`a56664c`, Aşama 2'den önceki temiz ağaç, aynı makinede arşivden koşuldu): 84 PASS, 14 FAIL (arşivde `.git` olmadığından A5, A8, Q8, H10, K0, E0 de kırmızı çıktı); NB4, NB5, NB6, NB11, SD10, SD11 tabanda da FAIL. Bunlar `d76687e` (Google girişi üst şeritte, `.ana` düğmesi sayımı ve yükseklik) kaynaklıdır, Aşama 2'den değil; **Aşama 2 hiçbir kapıyı yeni kırmadı, FAIL kümesi tabanın alt kümesidir.** H9 ve Q11 önceden bilinen kırmızıdır (dokunulmadı). NB4/NB5/NB6/NB11/SD10/SD11 Emre'nin kararına ya da üst şerit düzeltmesine bağlı yeni bulgu: ayrı iş.

### Aşama 2 sonrası karar: davetli kısıtı kalktı (Emre, 2026-12-11)
Emre "herkes kendi Google hesabıyla girsin, davetli olmasın" dedi ve liste paylaşımının da herkese açılmasını onayladı. `api/liste.php` artık `davetli` bayrağına bakmaz: giriş yapmış (doğrulanmış belirteçli) her hesap listeleri görür, yayınlar ve kendi listesini siler. Değişmeyenler: uid yalnız belirteçten, kişisel alan (`kutu`, `sonraki`, `son`) 422, 1 MiB sınır, silme yalnız sahibine, soru bankası sunucuya gitmez. Kapılar bu karara göre güncellendi (silinmedi): A4 (davetsiz artık 200/201), A9 ve B4 (davetsiz de liste alır), gizli sınav C2 (5 vaka yeni davranışa çevrildi, 31/31). `davetli` sütunu şemada kalır, kullanılmaz. Telif notu: paylaşılan listelerin içeriği artık tüm giriş yapmışlara açıktır.

## Düzeltme 12-11 (D1, D2 app.js tarafı, D5)

- **D1 Sil sayfayı başa atıyor.** Kök neden: `yenile()` Sil sonrası ekranı baştan çiziyor, yalnız `sd-` önekli `<details>` bölümlerini geri açıyordu; Okuma (`#ok-metinler`, `#ok-gecmis`) ve Deneme (`#deneme-ales`) bölümleri kapanınca sayfa kısalıyor, scrollY tarayıcıca alt sınıra kırpılıyordu (1832→374). Çözüm merkezi: `yenile()` artık her zaman açık olan bütün kimlikli `<details>` bölümlerini ve kaydırma konumunu geri yükler. Sil düğmelerine yama yok. Sekme değişimi `ciz()` yolundan gelir, başa gitmesi korunur (D1d).
- **D2 "Başla her basışta hızlanıyor" (app.js).** Yeniden üretilemedi: tek `zamanlayiciTik` değişkeni, `ciz()` başında temizleniyor, sayaç gerçek zamana (Date.now) bağlı, ölçüm 10 sn'de 10 sn ve 1 zamanlayıcı. Kodda kanıtlanmış sızıntı bulunamadı. Defansif koruma: zamanlayıcı yalnız `tikKur()` ile kurulur, o da önce eskisini temizler (iki kurucu aynı değişkeni eziyordu). Başka olası kaynak: `soru-coz.js` `sureZaman` ve `okuma.js` (başka ajanın alanı), bakılmadı. Hangi "Başla" olduğu Emre'ye sorulacak.
- **D5 alttaki bar.** Karar: `footer.alt` ("Veri bu tarayıcıda durur…", 73 px, sayfa sonunda bar) kaldırıldı; aynı bilgi Ayarlar'da zaten var ("Veri yalnızca bu tarayıcıda… yedek dosyasını yükle"; senkron kartı). `#bildirim` boşken sıfır yükseklik, yalnız mesaj varken görünür (değişiklik gerekmedi). Zayıf nokta: Emre'nin kastettiği bar bu olmayabilir (sekme çubuğu, bildirim, başka bir şey); "hangi bar buydu" sorusu Emre'de.
