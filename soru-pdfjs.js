/* Soru bankası: pdf.js ES modülünü yerel vendor/ dosyasından yükleyip window.__soruPdfjs olarak bırakır.
   soru-ice.js bunu <script type="module"> ile yükler (dinamik içe aktarma ifadesi kullanılmaz). Yol vendor/vendor.js ile aynı olmalı. */
import * as pdfjs from './vendor/pdfjs-6.5.438/pdf.min.mjs';
window.__soruPdfjs = pdfjs;
