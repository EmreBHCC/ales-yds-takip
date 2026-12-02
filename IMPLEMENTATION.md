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
