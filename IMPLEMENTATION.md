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
