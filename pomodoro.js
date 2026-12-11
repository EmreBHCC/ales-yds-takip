/* Pomodoro: saf mantık (DOM yok, saklama yok). Tarayıcıda window.Pomodoro, Node'da module.exports.
   Kayıt (yalnız bu cihazda, localStorage'ta tek kayıt; senkronlanmaz): { faz:'calis'|'mola'|'uzun', tur:<1'den>, baslangic:<ms>, sureDk:<dk> }.
   Kalan süre başlangıç zamanından türetilir: sayfa yenilense, sekme arka planda kalsa da doğru kalır. */
(function (root) {
  'use strict';

  var VARSAYILAN = { calis: 25, mola: 5, uzun: 15, tur: 4 };
  var SINIR = { calis: [1, 180], mola: [1, 60], uzun: [1, 120], tur: [2, 12] };
  var FAZLAR = ['calis', 'mola', 'uzun'];

  function tamSayi(v) {
    if (typeof v === 'string') { if (!/^\s*\d+\s*$/.test(v)) return NaN; v = +v; }
    return typeof v === 'number' && isFinite(v) && Math.floor(v) === v ? v : NaN;
  }
  /* ham = { calis, mola, uzun, tur } (sayı ya da sayı metni). Her alan kendi sınırında değilse kendi varsayılanına döner. */
  function ayar(ham) {
    var o = {};
    Object.keys(VARSAYILAN).forEach(function (k) {
      var n = tamSayi(ham && ham[k]);
      o[k] = n >= SINIR[k][0] && n <= SINIR[k][1] ? n : VARSAYILAN[k];
    });
    return o;
  }

  function sureDk(a, faz) { a = ayar(a); return faz === 'mola' ? a.mola : faz === 'uzun' ? a.uzun : a.calis; }

  function baslat(a, faz, tur, simdi) {
    faz = FAZLAR.indexOf(faz) >= 0 ? faz : 'calis';
    return { faz: faz, tur: tur >= 1 ? Math.floor(tur) : 1, baslangic: simdi, sureDk: sureDk(a, faz) };
  }

  /* Kayıt bozuksa ya da eksikse null: arayüz "Serbest"e düşer, hata vermez. */
  function kayitDogrula(k) {
    if (!k || typeof k !== 'object') return null;
    if (FAZLAR.indexOf(k.faz) < 0) return null;
    if (!(k.baslangic > 0) || !(k.sureDk >= 1) || !(k.tur >= 1)) return null;
    return { faz: k.faz, tur: Math.floor(k.tur), baslangic: k.baslangic, sureDk: k.sureDk };
  }

  /* { faz, tur, kalanSn, toplamSn, gecenSn, oran:0..1, bitti }. Saat geri giderse (simdi < baslangic) süre tam sayılır. */
  function durumu(k, simdi) {
    var toplam = Math.round(k.sureDk * 60);
    var gecen = Math.max(0, Math.floor((simdi - k.baslangic) / 1000));
    if (gecen > toplam) gecen = toplam;
    return { faz: k.faz, tur: k.tur, kalanSn: toplam - gecen, toplamSn: toplam, gecenSn: gecen, oran: toplam ? gecen / toplam : 1, bitti: gecen >= toplam };
  }

  /* Turun döngü içindeki sırası: 4'lü döngüde 1..4. */
  function turSirasi(a, tur) { var n = ayar(a).tur; return ((Math.max(1, tur) - 1) % n) + 1; }

  /* Çalışma bitince: döngünün son turuysa uzun mola, değilse kısa mola. Mola bitince sonraki tur çalışması. */
  function sonrakiFaz(a, k) {
    if (k.faz === 'calis') return { faz: turSirasi(a, k.tur) === ayar(a).tur ? 'uzun' : 'mola', tur: k.tur };
    return { faz: 'calis', tur: k.tur + 1 };
  }

  /* Çalışma fazından günlüğe yazılacak dakika: geçen süre (en çok planlanan). 30 sn'den azsa 0 (kayıt yazılmaz). */
  function calismaDk(k, simdi) {
    if (!k || k.faz !== 'calis') return 0;
    var d = durumu(k, simdi);
    var dk = Math.min(k.sureDk, Math.round(d.gecenSn / 60));
    return d.gecenSn >= 30 ? Math.max(1, dk) : 0;
  }

  function saatMetni(sn) {
    sn = Math.max(0, Math.floor(sn));
    var m = Math.floor(sn / 60), s = sn % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  var api = {
    VARSAYILAN: VARSAYILAN, SINIR: SINIR, ayar: ayar, sureDk: sureDk, baslat: baslat, kayitDogrula: kayitDogrula,
    durumu: durumu, turSirasi: turSirasi, sonrakiFaz: sonrakiFaz, calismaDk: calismaDk, saatMetni: saatMetni
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Pomodoro = api;
})(typeof window !== 'undefined' ? window : this);
