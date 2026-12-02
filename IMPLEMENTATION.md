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
