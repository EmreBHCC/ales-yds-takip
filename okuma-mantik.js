/* Hızlı okuma: saf mantık (DOM yok, saklama yok). Tarayıcıda window.OkumaMantik, Node'da module.exports.
   Metin üretmez: yalnız verilen metni kelimeye/cümleye böler, hız ve oturum kaydı hesaplar. */
(function (root) {
  'use strict';

  var DILLER = ['en', 'tr'];
  var MODLAR = ['kelime', 'cerceve', 'paragraf'];
  var HIZ = { min: 60, max: 1200, varsayilan: 250, adim: 25 };
  var METIN_SINIR = { enAz: 3, enCok: 20000, adCok: 40 };
  var TARIH_RE = /^\d{4}-\d{2}-\d{2}$/;

  function kelimeAyir(metin) {
    if (typeof metin !== 'string') return [];
    return metin.split(/\s+/).filter(function (k) { return k.length > 0; });
  }

  /* Cümle sonu: . ! ? … (ardından kapanış tırnak/parantez). Noktalama yoksa tüm metin tek cümle. */
  function cumleAyir(metin) {
    if (typeof metin !== 'string') return [];
    var ham = metin.replace(/\s+/g, ' ').trim();
    if (!ham) return [];
    var parca = ham.match(/[^.!?…]+(?:[.!?…]+["”’')\]]*|$)/g) || [ham];
    return parca.map(function (p) { return p.trim(); }).filter(function (p) { return /[\wÀ-ɏ]/.test(p); });
  }

  /* RSVP: bir kelimenin ekranda kalma süresi (ms) = 60000 / hız (kelime/dk). */
  function gecikme(hiz) { return 60000 / hizAyar(hiz); }

  function hizAyar(ham) {
    var n = typeof ham === 'string' ? (/^\s*\d+\s*$/.test(ham) ? +ham : NaN) : ham;
    if (typeof n !== 'number' || !isFinite(n) || Math.floor(n) !== n || n < HIZ.min || n > HIZ.max) return HIZ.varsayilan;
    return n;
  }

  /* Çerçeve: cümlenin başı ve sonu aynı anda, ortası "…" ile gizli.
     Kelime sayısı ≤ 4: bölünmez (tam). 5-8: 2+2. 9+: 3+3. Ortada en az 1 kelime kalır. */
  function cerceve(cumle) {
    var k = kelimeAyir(cumle), n = k.length;
    if (n <= 4) return { tam: true, bas: k.join(' '), orta: '', son: '', gosterilen: n, toplam: n };
    var t = n <= 8 ? 2 : 3;
    return { tam: false, bas: k.slice(0, t).join(' '), orta: k.slice(t, n - t).join(' '), son: k.slice(n - t).join(' '), gosterilen: 2 * t, toplam: n };
  }

  /* Çerçevenin ekranda kalma süresi (ms): gösterilen kelime sayısı × RSVP gecikmesi. */
  function cerceveSuresi(c, hiz) { return Math.round(c.gosterilen * gecikme(hiz)); }

  function wpm(kelime, ms) {
    if (!(kelime > 0) || !(ms > 0)) return 0;
    return Math.round(kelime * 60000 / ms);
  }

  /* Hız önerisi: son oturumun KAYITLI hızına bağlı (şimdiki hız sonucu etkilemez). Aynı dil+modun son iki oturumu "anladım" ise
     son.hiz+25, son oturum "anlamadım" ise son.hiz-25. Öneri yoksa şimdiki hız döner (arayüz yalnız farklıysa gösterir). */
  function hizOner(kayitlar, dil, mod, simdiki) {
    var hiz = hizAyar(simdiki);
    var son = (Array.isArray(kayitlar) ? kayitlar : []).filter(function (r) { return r && r.dil === dil && r.mod === mod && (r.anlama === 'evet' || r.anlama === 'hayir'); })
      .sort(function (a, b) { return (a.t || 0) - (b.t || 0); });
    if (!son.length) return hiz;
    var sonOturum = son[son.length - 1], kayitli = hizAyar(sonOturum.hiz);
    if (sonOturum.anlama === 'hayir') return Math.max(HIZ.min, kayitli - HIZ.adim);
    if (son.length >= 2 && son[son.length - 2].anlama === 'evet') return Math.min(HIZ.max, kayitli + HIZ.adim);
    return hiz;
  }

  /* Oturum kaydı: { id, tarih, t, dil, mod, hiz, kelime, sn, anlama:'evet'|'hayir', guncel }. Geçersizse null. */
  function oturumKaydi(g, bg, simdi, kimlik) {
    if (!g || DILLER.indexOf(g.dil) < 0 || MODLAR.indexOf(g.mod) < 0) return null;
    if (!TARIH_RE.test(bg || '')) return null;
    if (g.anlama !== 'evet' && g.anlama !== 'hayir') return null;
    var kelime = Math.floor(+g.kelime), sn = Math.round(+g.sn);
    if (!(kelime >= 1) || !(sn >= 1)) return null;
    return { id: kimlik, tarih: bg, t: simdi, dil: g.dil, mod: g.mod, hiz: hizAyar(g.hiz), kelime: kelime, sn: sn, anlama: g.anlama, guncel: simdi };
  }

  /* Eklenecek metin: { dil, ad, metin } → temiz kayıt ya da { hata }. */
  function metinKaydi(g, bg, simdi, kimlik) {
    if (!g || DILLER.indexOf(g.dil) < 0) return { hata: 'Dili seç: İngilizce ya da Türkçe.' };
    var metin = typeof g.metin === 'string' ? g.metin.replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim() : '';
    var n = kelimeAyir(metin).length;
    if (n < METIN_SINIR.enAz) return { hata: 'Metin en az ' + METIN_SINIR.enAz + ' kelime olmalı.' };
    if (metin.length > METIN_SINIR.enCok) return { hata: 'Metin en çok ' + METIN_SINIR.enCok + ' karakter olabilir; böl ve ayrı ekle.' };
    var ad = typeof g.ad === 'string' ? g.ad.trim() : '';
    if (!ad) ad = kelimeAyir(metin).slice(0, 6).join(' ');
    return { id: kimlik, dil: g.dil, ad: ad.slice(0, METIN_SINIR.adCok), metin: metin, tarih: bg, guncel: simdi };
  }

  /* Seçilen dilin okuma havuzu: eklenen metinler + (yalnız EN) kelime kartlarının örnek cümleleri.
     Dönüş: [{ kaynak:'metin'|'kelime', id, ad, metin }]. Bozuk kayıt atlanır. */
  function havuz(durum, dil) {
    var cikti = [];
    ((durum && durum.okumaMetin) || []).forEach(function (m) {
      if (m && m.dil === dil && typeof m.metin === 'string' && kelimeAyir(m.metin).length >= METIN_SINIR.enAz) cikti.push({ kaynak: 'metin', id: m.id, ad: m.ad || '', metin: m.metin });
    });
    if (dil === 'en') ((durum && durum.kelime) || []).forEach(function (k) {
      if (k && typeof k.ornek === 'string' && kelimeAyir(k.ornek).length >= METIN_SINIR.enAz) cikti.push({ kaynak: 'kelime', id: k.id, ad: k.en || '', metin: k.ornek.trim() });
    });
    return cikti;
  }

  /* Kelime kipinde "kelime listesinden oku": kelime kartlarının İngilizce sözcükleri + yüklenen havuz (tekilleştirilmiş). */
  function kelimeListesi(durum) {
    var gor = {}, c = [];
    function ekle(w) { w = typeof w === 'string' ? w.trim() : ''; var a = w.toLowerCase(); if (w && !gor[a]) { gor[a] = true; c.push(w); } }
    ((durum && durum.kelime) || []).forEach(function (k) { if (k) ekle(k.en); });
    ((durum && durum.havuz) || []).forEach(function (g) {
      if (g && !g.iptal && Array.isArray(g.o)) g.o.forEach(function (o) { if (typeof o === 'string') ekle(o.slice(0, o.indexOf('\t') < 0 ? o.length : o.indexOf('\t'))); });
    });
    return c;
  }

  /* Özet: o dilin oturum sayısı, son 5 oturumun ortalama hızı, anlamayla bitenlerin en yüksek hızı. */
  function ozet(kayitlar, dil) {
    var r = (Array.isArray(kayitlar) ? kayitlar : []).filter(function (x) { return x && x.dil === dil; }).sort(function (a, b) { return (a.t || 0) - (b.t || 0); });
    var son = r.slice(-5), top = 0;
    son.forEach(function (x) { top += x.hiz; });
    var iyi = 0;
    r.forEach(function (x) { if (x.anlama === 'evet' && x.hiz > iyi) iyi = x.hiz; });
    return { oturum: r.length, sonOrtalama: son.length ? Math.round(top / son.length) : 0, enIyi: iyi };
  }

  var api = {
    DILLER: DILLER, MODLAR: MODLAR, HIZ: HIZ, METIN_SINIR: METIN_SINIR, kelimeAyir: kelimeAyir, cumleAyir: cumleAyir, gecikme: gecikme, hizAyar: hizAyar,
    cerceve: cerceve, cerceveSuresi: cerceveSuresi, wpm: wpm, hizOner: hizOner, oturumKaydi: oturumKaydi, metinKaydi: metinKaydi, havuz: havuz, kelimeListesi: kelimeListesi, ozet: ozet
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.OkumaMantik = api;
})(typeof window !== 'undefined' ? window : this);
