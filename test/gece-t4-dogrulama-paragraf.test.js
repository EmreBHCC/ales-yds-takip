'use strict';
/* Doğrulama ekranı: "yalnız şüphelileri göster" süzgecinde paragraf sorusu, paragraf metni olmadan çıkıyordu
   (paragraf yalnız aralığın İLK sorusunun kartında çiziliyordu; ilk soru onaylı/şüphesizse hiç görünmüyordu).
   Küçük bir sahte DOM ile soru-ekran.js yüklenir; ağ/tarayıcı yok. */
const test = require('node:test');
const assert = require('node:assert');

function Dugum(tur, etiket) {
  this.nodeType = tur; this.tagName = (etiket || '').toUpperCase(); this.childNodes = []; this.parentNode = null;
  this.attrs = {}; this.listeners = {}; this.dataset = {}; this.style = {}; this.className = ''; this.data = '';
}
function metin(s) { const t = new Dugum(3); t.data = s; return t; }
Dugum.prototype.appendChild = function (c) {
  if (c.nodeType === 11) { c.childNodes.slice().forEach((x) => this.appendChild(x)); return c; }
  if (c.parentNode) c.parentNode.childNodes.splice(c.parentNode.childNodes.indexOf(c), 1);
  c.parentNode = this; this.childNodes.push(c); return c;
};
Dugum.prototype.setAttribute = function (k, v) { this.attrs[k] = String(v); if (k === 'class') this.className = String(v); };
Dugum.prototype.getAttribute = function (k) { return k in this.attrs ? this.attrs[k] : null; };
Dugum.prototype.removeAttribute = function (k) { delete this.attrs[k]; };
Dugum.prototype.addEventListener = function (t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); };
/* Gerçek Element.closest anlamı: kendinden başlayıp ata zincirinde etiket seçicisine uyan ilk eleman, yoksa null.
   Yalnız etiket seçicisi desteklenir (ürün kodu 'details' sorar). */
Dugum.prototype.closest = function (sel) {
  const et = String(sel).toUpperCase();
  for (let n = this; n && n.nodeType === 1; n = n.parentNode) if (n.tagName === et) return n;
  return null;
};
Object.defineProperty(Dugum.prototype, 'parentElement', {
  get() { return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null; }
});
Dugum.prototype.focus = function () {};
Dugum.prototype.scrollIntoView = function () {};
Dugum.prototype.cloneNode = function (derin) {
  const k = new Dugum(this.nodeType, this.tagName);
  k.attrs = Object.assign({}, this.attrs); k.className = this.className; k.data = this.data;
  if ('value' in this) k.value = this.value;
  if (derin) this.childNodes.forEach((c) => k.appendChild(c.cloneNode(true)));
  return k;
};
Object.defineProperty(Dugum.prototype, 'classList', {
  get() {
    const s = this;
    return {
      contains(c) { return s.className.split(' ').includes(c); },
      add(c) { if (!this.contains(c)) s.className = (s.className + ' ' + c).trim(); },
      remove(c) { s.className = s.className.split(' ').filter((x) => x && x !== c).join(' '); },
      toggle(c) { if (this.contains(c)) { this.remove(c); return false; } this.add(c); return true; }
    };
  }
});
Object.defineProperty(Dugum.prototype, 'textContent', {
  get() { return this.nodeType === 3 ? this.data : this.childNodes.map((c) => c.textContent).join(''); },
  set(v) {
    this.childNodes.forEach((c) => { c.parentNode = null; }); this.childNodes = [];
    if (v !== '' && v != null) this.appendChild(metin(String(v)));
  }
});
Object.defineProperty(Dugum.prototype, 'options', {
  get() { const o = []; (function g(n) { n.childNodes.forEach((c) => { if (c.tagName === 'OPTION') o.push(c); g(c); }); })(this); return o; }
});
function bul(kok, f, s) { s = s || []; if (kok.nodeType === 1 && f(kok)) s.push(kok); kok.childNodes.forEach((c) => bul(c, f, s)); return s; }
function sinifli(n, s) { return n.className.split(' ').includes(s); }

test('şüpheli süzgecinde paragraf sorusunun paragrafı da görünür', async () => {
  global.document = {
    createElement: (t) => new Dugum(1, t), createTextNode: metin, createDocumentFragment: () => new Dugum(11, ''),
    getElementById: () => null, body: { contains: () => true }
  };
  const W = global.window = { document: global.document, addEventListener() {}, removeEventListener() {}, scrollTo() {} };
  W.Logic = require('../logic.js'); W.Soru = require('../soru.js'); W.SoruDepo = require('../soru-depo.js'); W.SoruAkis = require('../soru-akis.js');
  require('../soru-ekran.js');
  function h(tag, a) {
    const e = document.createElement(tag); a = a || {};
    Object.keys(a).forEach((k) => {
      const v = a[k]; if (v === false || v == null) return;
      if (k.indexOf('on') === 0) e.addEventListener(k.slice(2), v);
      else if (k === 'class') e.className = v; else if (k === 'value') e.value = v;
      else if (v === true) e.setAttribute(k, ''); else e.setAttribute(k, v);
    });
    (function ekle(c) { c.forEach((x) => { if (x == null || x === false) return; if (Array.isArray(x)) ekle(x); else e.appendChild(x.nodeType ? x : metin(String(x))); }); })(Array.prototype.slice.call(arguments, 2));
    return e;
  }
  const ui = { h, durum: () => ({}), durumDegistir() {}, bugun: () => '2026-01-01', cihaz: 'cx01', KONULAR: [], tarihTR: (x) => x, yenile() {} };
  const ctx = await W.SoruEkran.kur(ui);
  assert.ok(ctx, 'depo açılmalı');
  const kok = W.SoruEkran.banka();
  const q = (no, ek) => Object.assign({ id: 'S1:' + no, sinav: 'S1', no, metin: 'Soru gövdesi ' + no, sik: { A: 'a', B: 'b', C: 'c', D: 'd', E: 'e' }, sikSayisi: 5, paragraf: 'S1:p6-8', sayfa: 1, guven: 1, uyarilar: [], durum: 'onayli', cevap: null, konu: '', guncel: 1 }, ek);
  await ctx.depo.koy('sinavlar', { id: 'S1', ad: 'Deneme', tur: 'yds', imza: 'x', kaynak: 'pdf', sayfaSayisi: 1, beklenen: 3, eklendi: 1, guncel: 1, rapor: null });
  await ctx.depo.koy('paragraflar', { id: 'S1:p6-8', sinav: 'S1', aralik: [6, 8], baslik: '', metin: 'PARAGRAF-METNI', sayfa: 1 });
  await ctx.depo.topluKoy('sorular', [q(6), q(7, { durum: 'taslak', uyarilar: ['kisa'] }), q(8)]);
  await W.SoruEkran.dogrulamaAc('S1');
  const kartlar = bul(kok, (n) => sinifli(n, 'sd-soru'));
  assert.deepStrictEqual(kartlar.map((n) => n.attrs['data-no']), ['7'], 'yalnız şüpheli soru 7 listelenmeli');
  const par = bul(kartlar[0], (n) => sinifli(n, 'sd-paragraf'));
  assert.strictEqual(par.length, 1, 'soru 7 kartında paragraf bulunmalı');
  assert.match(par[0].textContent, /PARAGRAF-METNI/);
});
