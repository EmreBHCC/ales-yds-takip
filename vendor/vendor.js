/* Soru bankası: vendor kütüphane yolları (UMD). Node'da require edilir, tarayıcıda window.SORU_VENDOR olur.
   Tüm yollar site köküne göre görelidir; dosyalar bu dizinde gerçekten vardır (bütünlük: vendor/SHA256SUMS).
   OCR notu: tesseract.js createWorker(..., { workerPath, corePath, langPath, workerBlobURL: false, gzip: false, cacheMethod: 'none' })
   ile kullanılır (ayrıntı: vendor/README.md). */
(function (kok, fabrika) {
  var v = fabrika();
  if (typeof module === 'object' && module.exports) module.exports = v;
  else kok.SORU_VENDOR = v;
})(typeof self !== 'undefined' ? self : this, function () {
  return {
    pdfjs: {
      modul: 'vendor/pdfjs-6.5.438/pdf.min.mjs',
      worker: 'vendor/pdfjs-6.5.438/pdf.worker.min.mjs'
    },
    tesseract: {
      betik: 'vendor/tesseract.js-7.0.0/tesseract.min.js',
      worker: 'vendor/tesseract.js-7.0.0/worker.min.js',
      core: 'vendor/tesseract-core-7.0.0/tesseract-core-simd-lstm.wasm.js',
      dilDizin: 'vendor/tessdata-fast-4.1.0/',
      diller: ['eng', 'tur']
    },
    surumler: {
      pdfjs: '6.5.438',
      tesseract: '7.0.0',
      core: '7.0.0',
      eng: 'tessdata_fast 4.1.0',
      tur: 'tessdata_fast 4.1.0'
    }
  };
});
