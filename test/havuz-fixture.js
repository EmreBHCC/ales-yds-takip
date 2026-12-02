/* Kelime havuzu kapıları ve vitrinleri için ORTAK sentetik üreteç. Hiçbir sabit kelime metni yoktur: her şey döngüyle üretilir
   (gerçek sözcük listesi kullanılmaz, repoya sabit liste girmez). H9 kapısı bu dosyayı da tarar.
   Boyut gerçekçidir: en ~11 karakter (yalnız ASCII), tr ~26 karakter (Türkçe karakterli) → boyut kapıları (H8) iyimser olmaz.
   Hem node:test dosyaları (require) hem .mjs dosyaları (import) kullanır. Bağımlılık yok. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const HECE = ['ba', 'ke', 'lo', 'mi', 'su', 'ra', 'tu', 'ne'];
const GUN_MS = 86400000;
const pad = (n, g) => String(n).padStart(g, '0');

/* i. sentetik kelime: benzersiz (0..32767), ~11 karakter, yalnız ASCII küçük harf */
function en(i) {
  let s = '', n = i;
  for (let k = 0; k < 5; k++) { s += HECE[n % 8]; n = Math.floor(n / 8); }
  return 'x' + s;
}
const tr = (i) => 'çözümleme ' + pad(i, 4) + ' öğesi yüklü';
const kelime = (i) => ({ en: en(i), tr: tr(i) });
const satir = (i, ayrac) => en(i) + (ayrac === undefined ? ' - ' : ayrac) + tr(i);
const satirlar = (bas, adet, ayrac) => { const a = []; for (let i = bas; i < bas + adet; i++) a.push(satir(i, ayrac)); return a; };
const metin = (bas, adet, ayrac) => satirlar(bas, adet, ayrac).join('\n');
const anahtar = (e) => String(e).trim().toLowerCase(); // sözleşme: havuzAnahtar; burada bağımsız yazıldı

/* Havuz grubu (sözleşme biçimi): { id: t.toString(36), t, o: ['en\ttr', ...] } */
const oge = (i) => en(i) + '\t' + tr(i);
function havuzGrubu(t, bas, adet) {
  const o = []; for (let i = bas; i < bas + adet; i++) o.push(oge(i));
  return { id: t.toString(36), t: t, o: o };
}
/* toplam kelimeyi adet gruba (eşite yakın) böler; kelime numaraları bas'tan sırayla */
function havuzGruplari(toplam, adet, t0, bas) {
  const g = [], taban = Math.floor(toplam / adet), artan = toplam - taban * adet;
  let sira = bas || 0;
  for (let k = 0; k < adet; k++) { const n = taban + (k < artan ? 1 : 0); g.push(havuzGrubu(t0 + k, sira, n)); sira += n; }
  return g;
}

/* ---- durum üreteçleri ---- */
function durumBos(ek) {
  return Object.assign({
    v: 1, ayar: { ydsHedef: 80, alesHedefNet: 40, alesHedefPuan: 70, haftalikSaat: 5, tema: 'oto', hareket: 'oto', sonYedek: null, tarihler: [] },
    calisma: [], deneme: [], hata: [], kelime: [], konu: {}, alesSonuc: [], soruKayit: [], bosluk: [], silinen: {}, guncel: 1, havuz: []
  }, ek || {});
}
/* n adet "eski" kart: vadesi çoktan gelmiş (bekleyen), giris yok; en adı sentetik havuz kelimelerinden farklı */
function kartlar(n, ek, onek) {
  const a = [];
  for (let i = 1; i <= n; i++) a.push(Object.assign({ id: (onek || 'k') + i, en: 'kart' + (onek || '') + i, tr: 'öğe ' + i, ornek: '', kutu: 0, sonraki: '2020-01-01' }, ek || {}));
  return a;
}
const bosluKayitlari = (n, tarih) => { const a = []; for (let i = 0; i < n; i++) a.push({ id: 'b-' + (1700000000000 + i) + '-k-k' + i, tarih: tarih || '2026-11-20', t: 1700000000000 + i, tur: 'kart', ref: 'k' + i, sonuc: 'bildi', guncel: 1700000000000 + i }); return a; };
const calismaKayitlari = (n) => { const a = []; for (let i = 0; i < n; i++) a.push({ id: 'c' + i + 'abcd', tarih: '2026-10-' + pad(1 + (i % 28), 2), sinav: 'yds', konu: 'Tenses', dk: 25, not: 'çalışma notu ' + i }); return a; };

/* ---- A katmanı yardımcıları ---- */
const bayt = (o) => Buffer.byteLength(JSON.stringify(o), 'utf8');
const kopya = (o) => JSON.parse(JSON.stringify(o));
const havuzOgeleri = (d) => (d.havuz || []).reduce((a, g) => a.concat(g.o || []), []);
const havuzEnleri = (d) => havuzOgeleri(d).map(x => x.split('\t')[0]);
function mantik() { return require('../logic.js'); }
/* Logic.<ad> yoksa anlaşılır FAIL ("... is not a function": kod henüz yok) */
function fn(ad) {
  const L = mantik();
  if (typeof L[ad] !== 'function') assert.fail('Logic.' + ad + ' is not a function: Kelime havuzu mantığı henüz yazılmadı');
  return L[ad];
}

/* ---- B katmanı yardımcıları (sayfa = chrome-yardimci.mjs sayfaAc() nesnesi) ---- */
/* Date taklidi: ürün koduna bayrak konmaz; yeni belgeye CDP ile enjekte edilir. ofs = ms kayması (tüm `new Date()` ve Date.now()). */
const zamanKaynagi = (ofs) => '(function(){var G=Date;window.__sahteZaman={ofs:' + ofs + '};' +
  'class S extends G{constructor(...a){if(a.length===0)super(G.now()+window.__sahteZaman.ofs);else super(...a);}static now(){return G.now()+window.__sahteZaman.ofs;}}' +
  'window.Date=S;})();';
/* gun: bugünden kaç gün ileri. Sonraki yüklemeler bu kaymayla açılır; açık sayfa da (enjeksiyon daha önce yapılmışsa) hemen kayar. */
async function zamanKur(sayfa, gun) {
  const ofs = gun * GUN_MS;
  if (sayfa._zamanId) await sayfa.gonder('Page.removeScriptToEvaluateOnNewDocument', { identifier: sayfa._zamanId });
  const r = await sayfa.gonder('Page.addScriptToEvaluateOnNewDocument', { source: zamanKaynagi(ofs) });
  sayfa._zamanId = r.result.identifier;
  await sayfa.gonder('Runtime.evaluate', { expression: 'window.__sahteZaman ? (window.__sahteZaman.ofs=' + ofs + ') : 0' });
}
/* gün değişimi olayları (visibilitychange, focus, pageshow): sözleşmedeki alma tetikleri */
const GUN_OLAYLARI_JS = "document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); window.dispatchEvent(new Event('pageshow')); return true;";
/* Yerel takvim günü (YYYY-MM-DD), gun kadar ileri; Chrome ile aynı makine saat dilimi */
function bugunMetin(gun) {
  const d = new Date(Date.now() + (gun || 0) * GUN_MS);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2);
}
/* <input type=file> için dosya seçimi (DOM.setFileInputFiles; change olayını Chrome tetikler) */
async function dosyaSec(sayfa, secici, yollar) {
  await sayfa.gonder('DOM.enable');
  const d = await sayfa.gonder('DOM.getDocument', { depth: 0 });
  const q = await sayfa.gonder('DOM.querySelector', { nodeId: d.result.root.nodeId, selector: secici });
  if (!q.result || !q.result.nodeId) throw new Error('dosya girdisi yok: ' + secici);
  const r = await sayfa.gonder('DOM.setFileInputFiles', { files: yollar, nodeId: q.result.nodeId });
  if (r.error) throw new Error('DOM.setFileInputFiles: ' + r.error.message);
}
/* Geçici klasöre dosya yazar: { dizin, yollar (verilen sırayla), sil() } */
function dosyalariYaz(dosyalar) {
  const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'havuz-dosya-'));
  const yollar = dosyalar.map(f => { const y = path.join(dizin, f.ad); fs.writeFileSync(y, f.metin, 'utf8'); return y; });
  return { dizin: dizin, yollar: yollar, sil() { try { fs.rmSync(dizin, { recursive: true, force: true }); } catch (e) { } } };
}
/* A01..A10, B01..B10, C01..C09: toplam kelime n dosyaya bölünür (adet=29 → 6.850 için ~236); sıra = ad sırası = üretim sırası */
function parcaDosyalari(toplam, adet, bas) {
  const taban = Math.floor(toplam / adet), artan = toplam - taban * adet, d = [];
  let sira = bas || 0;
  for (let k = 0; k < adet; k++) {
    const n = taban + (k < artan ? 1 : 0);
    d.push({ ad: String.fromCharCode(65 + Math.floor(k / 10)) + pad(k % 10 + 1, 2) + '.txt', metin: metin(sira, n) + '\n', bas: sira, adet: n });
    sira += n;
  }
  return d;
}
const binlik = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

module.exports = {
  GUN_MS, en, tr, kelime, satir, satirlar, metin, anahtar, oge, havuzGrubu, havuzGruplari, durumBos, kartlar, bosluKayitlari, calismaKayitlari,
  bayt, kopya, havuzOgeleri, havuzEnleri, mantik, fn, zamanKaynagi, zamanKur, GUN_OLAYLARI_JS, bugunMetin, dosyaSec, dosyalariYaz, parcaDosyalari, binlik
};
