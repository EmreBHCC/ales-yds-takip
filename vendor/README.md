# vendor/: hazır kütüphane dosyaları

Derleme yok, npm bağımlılığı yok, CDN yok: uygulama bu dosyaları kendi alan adından yükler. Dosyalar aşağıdaki kaynaklardan **değiştirilmeden** kopyalandı (bayt bayt aynı); bütünlük `SHA256SUMS` ile doğrulanır:

```
cd vendor && sha256sum -c SHA256SUMS      # ya da Node ile yeniden hesapla
```

Yollar `vendor.js` içinde tutulur (UMD: Node'da `require`, tarayıcıda `window.SORU_VENDOR`). Uygulama yolları oradan okur, dizgi olarak gömmez.

## Dizinler

| Dizin | Sürüm | Kaynak | Lisans | Boyut (bayt) |
| --- | --- | --- | --- | --- |
| `pdfjs-6.5.438/` | pdf.js 6.5.438 | npm `pdfjs-dist@6.5.438`, `legacy/build/` (`npm pack`) | Apache-2.0 (`LICENSE`) | 1.875.534 |
| `tesseract.js-7.0.0/` | tesseract.js 7.0.0 | npm `tesseract.js@7.0.0`, `dist/` | Apache-2.0 (`LICENSE.md`) | 185.625 |
| `tesseract-core-7.0.0/` | tesseract.js-core 7.0.0 | npm `tesseract.js-core@7.0.0` | Apache-2.0 (`LICENSE`) | 3.910.830 |
| `tessdata-fast-4.1.0/` | tessdata_fast 4.1.0 | https://github.com/tesseract-ocr/tessdata_fast/tree/4.1.0 (etiket 4.1.0; `eng.traineddata`, `tur.traineddata`, `LICENSE`) | Apache-2.0 (`LICENSE`) | 8.675.000 |

Toplam `vendor/` boyutu `SHA256SUMS`, `vendor.js` ve bu dosya dahil yaklaşık 14,7 MB; tavan `VENDOR_UST_BAYT` = 20.000.000. Kesin değer için: `du -sb vendor`.

### Seçilen varyantlar

- **pdf.js**: `legacy` derlemesi (eski/yeni tarayıcıda çalışan, AES-128 ve AES-256 (`AESV2`, `AESV3`; PDF 1.7 ve 2.0 şifre çözme) sınıfları worker içinde; şifreli PDF boş kullanıcı parolasıyla açılır). Yalnız `pdf.min.mjs` (ana modül) ve `pdf.worker.min.mjs` (Worker). Kullanım: `pdfjs.GlobalWorkerOptions.workerSrc = '/' + V.pdfjs.worker`.
- **tesseract.js**: `tesseract.min.js` (UMD, global `Tesseract`) ve `worker.min.js` (OCR iş parçacığı).
- **core**: tek varyant `tesseract-core-simd-lstm.wasm.js` (SIMD + yalnız LSTM; WASM gömülü, tek dosya, ayrı `.wasm` yok). `corePath` olarak **dosyanın kendisi** verilir (`.js` ile biten yol); dizin verilirse tesseract.js 7 tarayıcı özelliğine göre `relaxedsimd`/`simd`/SIMD'siz dosya adlarını kendisi seçer ve o dosyalar burada yoktur.
- **tessdata**: resmî `tessdata_fast` (hızlı, küçük; `tessdata_best` değil), açılmış `.traineddata` (gzip değil). `eng` 4.113.088 bayt, `tur` 4.550.554 bayt. `tur` eklendi çünkü toplam tavanın altında kaldı.

### OCR çağrısı (zorunlu seçenekler)

```js
const V = window.SORU_VENDOR, mut = (p) => new URL('/' + p, location.href).href;   // alt dizinde yayınlanırsa tabanı ayarla
const w = await Tesseract.createWorker('eng', 1, {
  workerPath: mut(V.tesseract.worker), corePath: mut(V.tesseract.core), langPath: mut(V.tesseract.dilDizin),
  workerBlobURL: false,   // Worker doğrudan yerel dosyadan açılır (blob yok)
  gzip: false,            // veri .traineddata olarak sunulur; varsayılan true .traineddata.gz arar ve 404 alır
  cacheMethod: 'none'     // IndexedDB'ye yazma/okuma yok
});
```

`gzip: false` unutulursa `eng.traineddata.gz` istenir (404). `langPath`, `corePath`, `workerPath` verilmezse tesseract.js jsDelivr CDN'ine gider; üçü de mutlaka verilmeli.

### Alınmayan varyantlar (ve nedeni)

- pdf.js: `build/` (modern) derlemesi, `.mjs` olmayan hâlleri, `*.map`, `pdf.mjs` (okunur sürüm), `pdf.renderer*`, `pdf.sandbox*` (PDF içi JavaScript çalıştırma: gereksiz ve güvenlik yüzeyi), `cmaps/`, `standard_fonts/`, `iccs/`, `wasm/` (JBIG2 ve JPEG 2000 çözücüleri, `quickjs`). Sonuç: gömülü yazı tipli metinli PDF ve JPEG/Flate resimli PDF okunur (sınandı); **JPEG 2000 / JBIG2 sıkıştırmalı taramalar ve gömülü olmayan Standard-14 yazı tipleri / CJK cmap** bu kurulumla çözülmeyebilir. Gerekirse `pdfjs-dist@6.5.438` içindeki `wasm/` (yaklaşık 1,4 MB, lisans dosyalarıyla) eklenir ve `getDocument({ wasmUrl })` verilir.
- tesseract.js-core: `tesseract-core.wasm.js` (SIMD'siz), `tesseract-core-simd.wasm.js` (legacy motor dahil), `tesseract-core-relaxedsimd*.wasm.js`, `*-lstm.wasm.js` (SIMD'siz LSTM), ayrı `.wasm` ve `.js` çiftleri (her biri 2,9 ile 4,7 MB). Neden: istenen tek varyant SIMD + LSTM; bu tek dosya yaklaşık 3,9 MB. **Risk:** WebAssembly SIMD desteklemeyen tarayıcıda (Chrome öncesi 91, Safari öncesi 16.4, Firefox öncesi 89) çekirdek yüklenmez; SIMD'siz yedek (`tesseract-core-lstm.wasm.js`, +3,9 MB) toplamı tavanın içinde tutar ama eklenmedi.
- tessdata: `tessdata_best` ve npm `@tesseract.js-data/eng` paketi (`4.0.0`: 10,9 MB gz, `4.0.0_best_int`: 2,9 MB gz; ikisi `fast` değil). Resmî `tessdata_fast` etiketi doğrudan GitHub'dan alındı.
- Çalışma anı dışındaki her şey: kaynak harita dosyaları, `package.json`, `README`, tür tanımları, `tesseract.esm.min.js` (ES modülü sürümü; UMD yeterli).

### Bilinen sınırlar

- `.mjs` dosyaları GitHub Pages'te `text/javascript` ile sunulması beklenir ama bu depodan **doğrulanmadı**; yerel Node sunucusunda doğru MIME ile sınandı.
- Şifreli (AES) PDF **sınanmadı** (araç yok); AES-128/256 desteği pdf.js 6.5.438 worker kodunda bulundu (`AES128Cipher`, `AES256Cipher`, `AESV2`, `AESV3`).
