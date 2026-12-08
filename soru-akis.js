/* Soru bankası iş akışı: async, DOM yok. `ctx` enjekte edilir:
   ctx = { depo, durum: () => durum, durumDegistir: (fn) => void, simdi: () => ms, bugun: () => 'YYYY-MM-DD', cihaz: metin }.
   Hiçbir akış istisna fırlatmaz; hata { hata } alanıyla döner. Tarayıcıda window.SoruAkis, Node'da module.exports.
   Sözleşme: IMPLEMENTATION.md "Soru bankası" (soru-akis.js ve "Sözleşme açıklamaları"). */
(function (root) {
  'use strict';

  var Logic = (typeof module !== 'undefined' && module.exports) ? require('./logic.js') : root.Logic;
  var Soru = (typeof module !== 'undefined' && module.exports) ? require('./soru.js') : root.Soru;
  var S = Logic.SORU_SABIT;
  var HARFLER = S.SIK_HARFLERI;
  var TURLER = ['yds', 'ales-sayisal', 'ales-sozel'];
  var KIPLER = ['pdf', 'ekran-sinav', 'ekran-ogrenme', 'kart'];

  function nesneMi(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function dizi(x) { return Array.isArray(x) ? x : []; }
  function hata(e) { return { hata: String(e && e.message ? e.message : e) }; }
  function harf(v) { return typeof v === 'string' && /^[A-Ea-e]$/.test(v) ? v.toUpperCase() : null; }
  function alanOf(tur) { return /^ales/.test(tur || '') ? 'ales' : 'yds'; }
  function sirali(a, anahtar) { return a.slice().sort(function (x, y) { var p = x[anahtar], q = y[anahtar]; return p < q ? -1 : p > q ? 1 : 0; }); }
  function toplu(ctx, depo, nesneler) {
    if (!nesneler.length) return Promise.resolve();
    if (typeof ctx.depo.topluKoy === 'function') return ctx.depo.topluKoy(depo, nesneler);
    return nesneler.reduce(function (p, n) { return p.then(function () { return ctx.depo.koy(depo, n); }); }, Promise.resolve());
  }
  function topluSilme(ctx, depo, idler) {
    if (!idler.length) return Promise.resolve();
    if (typeof ctx.depo.topluSil === 'function') return ctx.depo.topluSil(depo, idler);
    return idler.reduce(function (p, i) { return p.then(function () { return ctx.depo.sil(depo, i); }); }, Promise.resolve());
  }
  function sinavSorulari(ctx, sinavId) { return ctx.depo.ara('sorular', 'sinav', sinavId); }

  /* ---------- İçe aktarma ---------- */
  async function sinavAc(ctx, girdi) {
    try {
      if (!nesneMi(girdi) || (!girdi.ad && !girdi.imza)) return { hata: 'Sınav adı ya da imzası yok' };
      var tum = await ctx.depo.hepsi('sinavlar');
      if (girdi.imza) {
        for (var i = 0; i < tum.length; i++) if (tum[i].imza === girdi.imza) {
          /* Sürdürülen sınavda kullanıcının düzelttiği tür ve beklenen soru sayısı yok sayılmaz (yoksa ALES sınavı YDS puanıyla kalır). */
          var m = tum[i], tur2 = TURLER.indexOf(girdi.tur) >= 0 ? girdi.tur : m.tur, bek2 = +girdi.beklenen > 0 ? +girdi.beklenen : m.beklenen;
          if (tur2 !== m.tur || bek2 !== m.beklenen) await ctx.depo.koy('sinavlar', Object.assign({}, m, { tur: tur2, beklenen: bek2, guncel: ctx.simdi() }));
          return m.id;
        }
      }
      var cihaz = String(ctx.cihaz || 'x'), onek = 'S-' + cihaz + '-', en = 0;
      var gor = function (id) { if (typeof id === 'string' && id.indexOf(onek) === 0) en = Math.max(en, parseInt(id.slice(onek.length), 10) || 0); };
      tum.forEach(function (s) { gor(s.id); });
      /* Silinen sınavın kimliği yeniden verilirse denemeler/testlerde kalan eski soru kimlikleri yeni sınavın sorularına yapışır; geride iz kalan kimlikler de sayılır. */
      (await ctx.depo.hepsi('denemeler')).forEach(function (d) { dizi(d && d.cevaplar).forEach(function (c) { gor(c && c.soru); }); });
      (await ctx.depo.hepsi('testler')).forEach(function (t) { dizi(t && t.sorular).forEach(gor); });
      var simdi = ctx.simdi(), id = onek + (en + 1);
      await ctx.depo.koy('sinavlar', {
        id: id, ad: String(girdi.ad || 'Adsız sınav'), tur: TURLER.indexOf(girdi.tur) >= 0 ? girdi.tur : 'yds', imza: girdi.imza ? String(girdi.imza) : id,
        kaynak: girdi.kaynak === 'resim' ? 'resim' : 'pdf', sayfaSayisi: +girdi.sayfaSayisi || 0, beklenen: +girdi.beklenen || 0, eklendi: simdi, guncel: simdi, rapor: null
      });
      return id;
    } catch (e) { return hata(e); }
  }
  async function sinavBul(ctx, imza) {
    try {
      if (!imza) return null;
      var l = await ctx.depo.ara('sinavlar', 'imza', imza);
      return l.length ? l[0] : null;
    } catch (e) { return null; }
  }
  async function sayfaKaydet(ctx, sinavId, sayfa) {
    try {
      if (!nesneMi(sayfa)) return { hata: 'Sayfa verisi yok' };
      var no = +sayfa.no;
      if (!(no >= 1) || Math.floor(no) !== no) return { hata: 'Sayfa numarası geçersiz' };
      if (!(await ctx.depo.al('sinavlar', sinavId))) return { hata: 'Sınav yok: ' + sinavId };
      var kayit = Object.assign({}, sayfa, { id: sinavId + ':' + no, sinav: sinavId, no: no });
      if (typeof kayit.metin !== 'string') kayit.metin = '';
      await ctx.depo.koy('sayfalar', kayit);
      return kayit;
    } catch (e) { return hata(e); }
  }
  async function bitenSayfalar(ctx, sinavId) {
    try {
      var l = await ctx.depo.ara('sayfalar', 'sinav', sinavId);
      return l.map(function (s) { return s.no; }).sort(function (a, b) { return a - b; });
    } catch (e) { return []; }
  }
  async function sorulariCikar(ctx, sinavId) {
    try {
      var sinav = await ctx.depo.al('sinavlar', sinavId);
      if (!sinav) return { hata: 'Sınav yok: ' + sinavId };
      var sayfalar = sirali(await ctx.depo.ara('sayfalar', 'sinav', sinavId), 'no').map(function (s) { return { no: s.no, metin: s.metin, guven: s.guven }; });
      var sonuc = Soru.ayristir(sayfalar, { sinav: sinavId, beklenen: sinav.beklenen > 0 ? sinav.beklenen : undefined });
      var eski = {}, eskiler = await sinavSorulari(ctx, sinavId);
      eskiler.forEach(function (s) { eski[s.id] = s; });
      var yeniIds = {}, yaz = [], simdi = ctx.simdi(), anahtarlanan = 0;
      sonuc.sorular.forEach(function (s) {
        yeniIds[s.id] = true;
        var e = eski[s.id];
        if (e && (e.durum === 'onayli' || e.elle)) return; // onaylı ve elle düzenlenmiş soruya dokunulmaz
        if (e) { s.cevap = e.cevap === undefined ? null : e.cevap; s.konu = e.konu || ''; }
        /* PDF'in kendi sonunda resmî cevap anahtarı sayfası varsa (ayrıştırıcı bulur) boş cevaplar oradan dolar; kullanıcının yazdığına dokunulmaz. */
        if (!s.cevap && sonuc.anahtar && s.id === sinavId + ':' + s.no && sonuc.anahtar[s.no]) { s.cevap = sonuc.anahtar[s.no]; anahtarlanan++; }
        s.guncel = simdi;
        yaz.push(s);
      });
      var silinecek = eskiler.filter(function (e) { return !yeniIds[e.id] && e.durum !== 'onayli' && !e.elle; }).map(function (e) { return e.id; });
      var korunanPar = {};
      eskiler.forEach(function (e) { if (e.paragraf && !(silinecek.indexOf(e.id) >= 0)) korunanPar[e.paragraf] = true; });
      var yeniPar = {}; sonuc.paragraflar.forEach(function (p) { yeniPar[p.id] = true; });
      var eskiPar = await ctx.depo.ara('paragraflar', 'sinav', sinavId);
      var parSil = eskiPar.filter(function (p) { return !yeniPar[p.id] && !korunanPar[p.id]; }).map(function (p) { return p.id; });
      await toplu(ctx, 'sorular', yaz);
      await toplu(ctx, 'paragraflar', sonuc.paragraflar);
      await topluSilme(ctx, 'sorular', silinecek);
      await topluSilme(ctx, 'paragraflar', parSil);
      if (sonuc.anahtarSayisi > 0) {
        sonuc.rapor.anahtar = sonuc.anahtarSayisi; sonuc.rapor.anahtarUygulanan = anahtarlanan;
        sonuc.rapor.ozet += '. PDF’te cevap anahtarı sayfası var: ' + sonuc.anahtarSayisi + ' cevap okundu, ' + anahtarlanan + ' soruya yazıldı (doğrulama ekranında karşılaştır)';
      }
      sinav.rapor = sonuc.rapor; sinav.guncel = ctx.simdi();
      await ctx.depo.koy('sinavlar', sinav);
      return sonuc.rapor;
    } catch (e) { return hata(e); }
  }

  /* ---------- Doğrulama ---------- */
  function yamaUygula(soru, yama) {
    if (typeof yama.metin === 'string') soru.metin = yama.metin.replace(/\s+/g, ' ').trim();
    if (nesneMi(yama.sik)) {
      var sik = Object.assign({}, soru.sik);
      HARFLER.forEach(function (h) {
        if (typeof yama.sik[h] !== 'string') return;
        var t = yama.sik[h].replace(/\s+/g, ' ').trim();
        if (t) sik[h] = t; else delete sik[h];
      });
      soru.sik = sik; soru.sikSayisi = Object.keys(sik).length;
    }
    if (yama.cevap === null || yama.cevap === '') soru.cevap = null;
    else if (harf(yama.cevap)) soru.cevap = harf(yama.cevap);
    if (typeof yama.konu === 'string') soru.konu = yama.konu.trim();
  }
  async function soruGuncelle(ctx, soruId, yama) {
    try {
      if (!nesneMi(yama)) return { hata: 'Değişiklik verisi yok' };
      var soru = await ctx.depo.al('sorular', soruId);
      if (!soru) return { hata: 'Soru yok: ' + soruId };
      yamaUygula(soru, yama);
      soru.elle = true; soru.guncel = ctx.simdi();
      await ctx.depo.koy('sorular', soru);
      return soru;
    } catch (e) { return hata(e); }
  }
  async function onayla(ctx, soruId) {
    try {
      var soru = await ctx.depo.al('sorular', soruId);
      if (!soru) return { hata: 'Soru yok: ' + soruId };
      if (soru.durum !== 'onayli') { soru.durum = 'onayli'; soru.guncel = ctx.simdi(); await ctx.depo.koy('sorular', soru); }
      return soru;
    } catch (e) { return hata(e); }
  }
  async function tumunuOnayla(ctx, sinavId) {
    try {
      var yeni = (await sinavSorulari(ctx, sinavId)).filter(function (s) { return s.durum !== 'onayli'; });
      var simdi = ctx.simdi();
      yeni.forEach(function (s) { s.durum = 'onayli'; s.guncel = simdi; });
      await toplu(ctx, 'sorular', yeni);
      return yeni.length;
    } catch (e) { return 0; }
  }
  async function anahtarUygula(ctx, sinavId, metin) {
    try {
      var sinav = await ctx.depo.al('sinavlar', sinavId);
      if (!sinav) return { hata: 'Sınav yok: ' + sinavId, uygulanan: 0, uyarilar: [] };
      var sorular = await sinavSorulari(ctx, sinavId), no = {};
      sorular.forEach(function (s) { if (s.id === sinavId + ':' + s.no) no[s.no] = s; });
      var sayi = sinav.beklenen > 0 ? sinav.beklenen : Object.keys(no).length;
      var r = Soru.cevapAyristir(metin, { sayi: sayi }), yaz = [], uygulanan = 0, simdi = ctx.simdi();
      r.cevaplar.forEach(function (c) {
        var s = no[c.no];
        if (!s) return;
        if (c.harf) uygulanan++;
        if (s.cevap !== c.harf) { s.cevap = c.harf; s.guncel = simdi; yaz.push(s); }
      });
      await toplu(ctx, 'sorular', yaz);
      return { uygulanan: uygulanan, uyarilar: r.uyarilar };
    } catch (e) { var h = hata(e); h.uygulanan = 0; h.uyarilar = []; return h; }
  }
  async function aralikAta(ctx, sinavId, aralik, konu) {
    try {
      var m = /^\s*(\d+)\s*(?:[-–]\s*(\d+))?\s*$/.exec(String(aralik));
      if (!m) return 0;
      var a = parseInt(m[1], 10), b = m[2] === undefined ? a : parseInt(m[2], 10);
      if (b < a) return 0;
      var k = typeof konu === 'string' ? konu.trim() : '', simdi = ctx.simdi();
      var hedef = (await sinavSorulari(ctx, sinavId)).filter(function (s) { return s.no >= a && s.no <= b; });
      hedef.forEach(function (s) { s.konu = k; s.guncel = simdi; });
      await toplu(ctx, 'sorular', hedef);
      return hedef.length;
    } catch (e) { return 0; }
  }
  async function sinavSil(ctx, sinavId) {
    try {
      var sorular = await sinavSorulari(ctx, sinavId);
      var pars = await ctx.depo.ara('paragraflar', 'sinav', sinavId), says = await ctx.depo.ara('sayfalar', 'sinav', sinavId);
      await topluSilme(ctx, 'sorular', sorular.map(function (s) { return s.id; }));
      await topluSilme(ctx, 'paragraflar', pars.map(function (s) { return s.id; }));
      await topluSilme(ctx, 'sayfalar', says.map(function (s) { return s.id; }));
      await ctx.depo.sil('sinavlar', sinavId);
      return { silinen: sorular.length };
    } catch (e) { return hata(e); }
  }
  async function bankaOzet(ctx) {
    try {
      var sorular = await ctx.depo.hepsi('sorular'), onayli = sorular.filter(function (s) { return s.durum === 'onayli'; }).length;
      return {
        sinav: await ctx.depo.say('sinavlar'), soru: sorular.length, onayli: onayli, taslak: sorular.length - onayli,
        paragraf: await ctx.depo.say('paragraflar'), test: await ctx.depo.say('testler'), deneme: await ctx.depo.say('denemeler')
      };
    } catch (e) { return { sinav: 0, soru: 0, onayli: 0, taslak: 0, paragraf: 0, test: 0, deneme: 0, hata: hata(e).hata }; }
  }

  /* ---------- Tekli (Soru modu) ---------- */
  async function cozumHaritasi(ctx) { return Soru.cozumDurumu(await ctx.depo.hepsi('denemeler')); }
  async function tekliKur(ctx, secenek) {
    try {
      secenek = nesneMi(secenek) ? secenek : {};
      var var_ = await ctx.depo.al('meta', 'tekli');
      /* Boş kuyruk (banka boşken kurulmuş) "kurulu" sayılmaz: soru eklenince Soru modu "Sıra bitti" gösterip kalmasın. */
      var sorular = await ctx.depo.hepsi('sorular'), cozum = await cozumHaritasi(ctx);
      if (var_ && !secenek.yeniden && Array.isArray(var_.sira) && var_.sira.length) {
        /* Kuyruk kurulduktan sonra içe aktarılan (kuyrukta hiç olmamış, çözülmemiş) sorular sona eklenir; yoksa ikinci sınav Soru modunda hiç görünmez. */
        var bilinen = {}; var_.sira.forEach(function (id) { bilinen[id] = true; });
        var ek = Soru.tekliKur(sorular.filter(function (s) { return !bilinen[s.id]; }), { tohum: var_.tohum, cozum: cozum }).sira;
        if (!ek.length) return var_;
        var genis = Object.assign({}, var_, { sira: var_.sira.concat(ek) });
        await ctx.depo.koy('meta', genis);
        return genis;
      }
      var k = Soru.tekliKur(sorular, { tohum: typeof secenek.tohum === 'number' ? secenek.tohum : ctx.simdi(), cozum: cozum });
      var meta = { id: 'tekli', tohum: k.tohum, sira: k.sira, konum: k.konum, filtre: { cozulmemis: true } };
      await ctx.depo.koy('meta', meta);
      return meta;
    } catch (e) { return hata(e); }
  }
  async function tekliSimdiki(ctx) {
    try {
      var meta = await ctx.depo.al('meta', 'tekli');
      if (!meta || !Array.isArray(meta.sira)) return null;
      var konum = meta.konum || 0, soru = null, atlanan = false;
      while (konum < meta.sira.length) {
        soru = await ctx.depo.al('sorular', meta.sira[konum]);
        if (soru) break;
        konum++; atlanan = true; // silinmiş soru kuyrukta kaldıysa atla
      }
      if (atlanan) await ctx.depo.koy('meta', Object.assign({}, meta, { konum: konum }));
      if (!soru) return null;
      var par = soru.paragraf ? await ctx.depo.al('paragraflar', soru.paragraf) : null;
      return { soru: soru, paragraf: par, konum: konum, kalan: meta.sira.length - konum };
    } catch (e) { return null; }
  }
  async function tekliCevapla(ctx, soruId, secim, sn) {
    try {
      var h = harf(secim);
      if (!h) return { hata: 'Geçersiz seçim (A-E bekleniyor)' };
      var soru = await ctx.depo.al('sorular', soruId);
      if (!soru) return { hata: 'Soru yok: ' + soruId };
      var sinav = await ctx.depo.al('sinavlar', soru.sinav), tarih = ctx.bugun();
      var saniye = typeof sn === 'number' && isFinite(sn) && sn > 0 ? sn : 0;
      var dogru = soru.cevap ? h === soru.cevap : null, simdi = ctx.simdi();
      var deneme = await ctx.depo.al('denemeler', 'tekli-' + tarih) || { id: 'tekli-' + tarih, kip: 'tekli', tarih: tarih, test: null, cevaplar: [], guncel: simdi };
      deneme.cevaplar.push({ soru: soruId, secim: h, dogru: dogru, sn: saniye, t: simdi });
      deneme.guncel = simdi;
      await ctx.depo.koy('denemeler', deneme);
      var bilgi = { tur: 'gun', tarih: tarih, alan: alanOf(sinav && sinav.tur), konu: soru.konu || '', soru: 1, sn: saniye, cihaz: ctx.cihaz };
      ctx.durumDegistir(function (d) { return Soru.kayitUret(d, bilgi, ctx.simdi()); });
      var meta = await ctx.depo.al('meta', 'tekli'), kalan = 0;
      if (meta && Array.isArray(meta.sira)) {
        var konum = meta.konum || 0;
        if (meta.sira[konum] === soruId) konum++;
        else { var i = meta.sira.indexOf(soruId, konum); if (i > konum) meta.sira.splice(i, 1); }
        meta.konum = konum;
        await ctx.depo.koy('meta', meta);
        kalan = Math.max(0, meta.sira.length - konum);
      }
      return { dogru: dogru, dogruHarf: soru.cevap || null, kalan: kalan };
    } catch (e) { return hata(e); }
  }
  async function tekliAyrildim(ctx) {
    // Hiçbir depo ya da durum yazımı yapmaz: baştaki soru başta kalır (SK5).
    var k = await tekliSimdiki(ctx);
    return { soru: k ? k.soru : null };
  }
  async function tekliSonra(ctx) {
    try {
      var meta = await ctx.depo.al('meta', 'tekli');
      if (!meta || !Array.isArray(meta.sira)) return { soru: null };
      var k = Soru.tekliSonra(meta);
      await ctx.depo.koy('meta', Object.assign({}, meta, { sira: k.sira, konum: k.konum }));
      var simdiki = await tekliSimdiki(ctx);
      return { soru: simdiki ? simdiki.soru : null };
    } catch (e) { return hata(e); }
  }
  async function tekliSayac(ctx) {
    try {
      var d = await ctx.depo.al('denemeler', 'tekli-' + ctx.bugun());
      return d ? dizi(d.cevaplar).length : 0;
    } catch (e) { return 0; }
  }

  /* ---------- Test ---------- */
  async function testHazirla(ctx, o) {
    try {
      if (!nesneMi(o)) return { hata: 'Test isteği yok' };
      var kip = o.kip === undefined ? 'pdf' : o.kip;
      if (KIPLER.indexOf(kip) < 0) return { hata: 'Geçersiz test kipi' };
      var filtre = nesneMi(o.filtre) ? o.filtre : {};
      var sorular = await ctx.depo.hepsi('sorular'), cozum = (filtre.cozulmemis || filtre.yanlis) ? await cozumHaritasi(ctx) : {};
      var tohum = typeof o.tohum === 'number' && isFinite(o.tohum) ? o.tohum : ctx.simdi();
      var r = Soru.cekilis(sorular, { sinav: filtre.sinav, konu: filtre.konu, cozulmemis: filtre.cozulmemis, yanlis: filtre.yanlis, taslaksiz: filtre.taslaksiz, sayi: o.sayi, tohum: tohum, cozum: cozum });
      if (!r.sira.length) return { hata: 'Süzgece uyan soru yok' };
      var testler = await ctx.depo.hepsi('testler'), simdi = ctx.simdi();
      var id = Soru.testKimligi(tohum, testler.map(function (t) { return t.id; }), ctx.cihaz);
      var test = {
        id: id, ad: typeof o.ad === 'string' && o.ad.trim() ? o.ad.trim() : 'Test ' + id, tarih: ctx.bugun(), kip: kip, sorular: r.sira, tohum: tohum,
        anahtarDahil: !!o.anahtarDahil, sureDk: typeof o.sureDk === 'number' && o.sureDk > 0 ? o.sureDk : 0, bitti: false, cevap: null, sonuc: null, olustu: simdi, guncel: simdi
      };
      await ctx.depo.koy('testler', test);
      return test;
    } catch (e) { return hata(e); }
  }
  /* Girdiyi { soruId: harf|null } haritasına çevirir (metin: sıra numarası; nesne: soru kimliği ya da sıra numarası). */
  function cevapHaritasi(test, girdi) {
    var uyarilar = [], cevap = {}, n = test.sorular.length;
    test.sorular.forEach(function (id) { cevap[id] = null; });
    if (typeof girdi === 'string') {
      var r = Soru.cevapAyristir(girdi, { sayi: n });
      uyarilar = r.uyarilar.slice();
      var disarida = 0;
      r.cevaplar.forEach(function (c) { if (c.no >= 1 && c.no <= n) cevap[test.sorular[c.no - 1]] = c.harf; else disarida++; });
      if (disarida) uyarilar.push({ tur: 'aralik-disi', metin: disarida + ' cevap testteki soru sayısının dışında kaldı, yok sayıldı' });
    } else if (nesneMi(girdi)) {
      var sayi = 0;
      Object.keys(girdi).forEach(function (k) {
        var id = cevap[k] !== undefined ? k : (/^\d+$/.test(k) && +k >= 1 && +k <= n ? test.sorular[+k - 1] : null);
        var v = girdi[k], h = v === null || v === '' ? null : harf(v);
        if (id === null) { uyarilar.push({ tur: 'bozuk', metin: 'Testte olmayan soru: ' + k }); return; }
        if (v !== null && v !== '' && !h) { uyarilar.push({ tur: 'bozuk', metin: id + ' için geçersiz cevap' }); return; }
        cevap[id] = h; sayi++;
      });
      if (sayi !== n) uyarilar.push({ tur: 'sayi-uyusmuyor', metin: sayi + ' cevap bulundu, ' + n + ' bekleniyordu; yine de uygulanır' });
    } else return null;
    return { cevap: cevap, uyarilar: uyarilar };
  }
  async function testCevapYukle(ctx, testId, girdi) {
    try {
      var test = await ctx.depo.al('testler', testId);
      if (!test) return { hata: 'Test yok: ' + testId };
      var h = cevapHaritasi(test, girdi);
      if (!h) return { hata: 'Cevap girdisi okunamadı' };
      var sorular = {}, anahtar = {}, sinavlar = {};
      for (var i = 0; i < test.sorular.length; i++) {
        var s = await ctx.depo.al('sorular', test.sorular[i]);
        sorular[test.sorular[i]] = s; anahtar[test.sorular[i]] = s && s.cevap ? s.cevap : null;
        if (s && !sinavlar[s.sinav]) sinavlar[s.sinav] = await ctx.depo.al('sinavlar', s.sinav);
      }
      var ilk = sorular[test.sorular[0]], sinav = ilk ? sinavlar[ilk.sinav] : null, tur = sinav ? sinav.tur : 'yds';
      var sonuc = Soru.puanla({ tur: tur, sorular: test.sorular, cevap: h.cevap, anahtar: anahtar });
      var simdi = ctx.simdi(), cevaplanan = 0, tarih = ctx.bugun();
      var cevaplar = test.sorular.map(function (id) {
        var c = h.cevap[id];
        if (c) cevaplanan++;
        return { soru: id, secim: c || null, dogru: c && anahtar[id] ? c === anahtar[id] : null, sn: 0, t: simdi };
      });
      var guncellendi = test.cevap !== null && test.cevap !== undefined;
      var denemeId = 'd-' + testId, eskiDeneme = await ctx.depo.al('denemeler', denemeId);
      await ctx.depo.koy('denemeler', { id: denemeId, kip: test.kip === 'kart' ? 'kart' : 'test', tarih: eskiDeneme ? eskiDeneme.tarih : tarih, test: testId, cevaplar: cevaplar, guncel: simdi });
      test.cevap = h.cevap; test.sonuc = sonuc; test.bitti = true; test.guncel = simdi;
      await ctx.depo.koy('testler', test);
      var bilgi = { tur: 'test', tarih: tarih, alan: alanOf(tur), konu: '', soru: cevaplanan, sn: 0, cihaz: ctx.cihaz, testId: testId };
      ctx.durumDegistir(function (d) { return Soru.kayitUret(d, bilgi, ctx.simdi()); });
      return { sonuc: sonuc, guncellendi: guncellendi, uyarilar: h.uyarilar };
    } catch (e) { return hata(e); }
  }
  async function hataEkle(ctx, testId) {
    try {
      var test = await ctx.depo.al('testler', testId);
      if (!test) return { hata: 'Test yok: ' + testId };
      if (!nesneMi(test.cevap)) return { eklenen: 0 };
      var mevcut = {}, yeni = [], tarih = ctx.bugun(), simdi = ctx.simdi();
      dizi(ctx.durum().hata).forEach(function (x) { mevcut[x.id] = true; });
      for (var i = 0; i < test.sorular.length; i++) {
        var id = test.sorular[i], c = test.cevap[id];
        if (!c) continue;
        var s = await ctx.depo.al('sorular', id);
        if (!s || !s.cevap || s.cevap === c || mevcut['sbh-' + id]) continue;
        var sinav = await ctx.depo.al('sinavlar', s.sinav);
        var kayit = Soru.hataKaydi(s, sinav ? sinav.ad : s.sinav, tarih, alanOf(sinav && sinav.tur));
        kayit.guncel = simdi;
        mevcut[kayit.id] = true; yeni.push(kayit);
      }
      var eklenen = 0;
      if (yeni.length) ctx.durumDegistir(function (d) {
        // yazma anında mevcut kimliklere göre yeniden süz: await sırasında başka bir çağrı (çift dokunuş) aynı kayıtları eklemiş olabilir (B1)
        var var_ = {}; dizi(d.hata).forEach(function (x) { var_[x.id] = true; });
        var gercek = yeni.filter(function (k) { return !var_[k.id]; });
        eklenen = gercek.length;
        if (!gercek.length) return d;
        return Object.assign({}, d, { hata: dizi(d.hata).concat(gercek), guncel: Math.max(simdi, (d.guncel || 0) + 1) });
      });
      return { eklenen: eklenen };
    } catch (e) { return hata(e); }
  }
  async function testler(ctx) {
    try {
      var l = await ctx.depo.hepsi('testler');
      return l.sort(function (a, b) { return ((b.olustu || 0) - (a.olustu || 0)) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0); });
    } catch (e) { return []; }
  }

  /* ---------- Paket ---------- */
  function bayttanDataUrl(buf, tur) {
    var b = new Uint8Array(buf), s = '';
    for (var i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
    return 'data:' + (tur || 'application/octet-stream') + ';base64,' + btoa(s);
  }
  async function resimMetni(r) {
    if (typeof r === 'string') return r;
    if (r && typeof r.arrayBuffer === 'function') return bayttanDataUrl(await r.arrayBuffer(), r.type);
    return null;
  }
  async function paketDisa(ctx, secenek) {
    try {
      var veri = {};
      for (var i = 0; i < Soru.PAKET_ADLARI.length; i++) veri[Soru.PAKET_ADLARI[i]] = await ctx.depo.hepsi(Soru.PAKET_ADLARI[i]);
      var resim = !!(secenek && secenek.resim);
      if (resim) {
        veri.sayfalar = await ctx.depo.hepsi('sayfalar');
        for (var j = 0; j < veri.sayfalar.length; j++) {
          var m = await resimMetni(veri.sayfalar[j].resim);
          if (m) veri.sayfalar[j].resim = m; else delete veri.sayfalar[j].resim;
        }
      }
      return Soru.paketUret(veri, { resim: resim, tarih: new Date(ctx.simdi()).toISOString() });
    } catch (e) { return hata(e); }
  }
  function kayitDuzelt(ad, x) {
    if (ad !== 'sorular') return x;
    var d = Object.assign({}, x);
    if (!nesneMi(d.sik)) d.sik = {};
    if (!Array.isArray(d.uyarilar)) d.uyarilar = [];
    if (d.durum !== 'onayli') d.durum = 'taslak';
    if (d.cevap !== null && !harf(d.cevap)) d.cevap = null;
    if (typeof d.guncel !== 'number') d.guncel = 0;
    return JSON.stringify(d) === JSON.stringify(x) ? x : d;
  }
  async function paketIce(ctx, girdi) {
    try {
      var paket = girdi;
      if (typeof girdi === 'string') { try { paket = JSON.parse(girdi); } catch (e) { return { hata: 'Paket okunamadı (geçerli JSON değil)' }; } }
      var d = Soru.paketDogrula(paket);
      if (!d.ok) return { hata: d.hata };
      var uyari = [], temiz = Object.assign({}, paket);
      Soru.PAKET_ADLARI.concat(['sayfalar']).forEach(function (ad) {
        if (!Array.isArray(paket[ad])) return;
        temiz[ad] = paket[ad].filter(function (x) { return nesneMi(x) && typeof x.id === 'string' && x.id; }).map(function (x) { return kayitDuzelt(ad, x); });
        var atilan = paket[ad].length - temiz[ad].length;
        if (atilan) uyari.push(ad + ': ' + atilan + ' bozuk kayıt atlandı');
      });
      var mevcut = {}, ad_ = Soru.PAKET_ADLARI.concat(['sayfalar']);
      for (var i = 0; i < ad_.length; i++) {
        if (ad_[i] === 'sayfalar' && !(temiz.sayfalar && temiz.sayfalar.length)) { mevcut.sayfalar = []; continue; }
        mevcut[ad_[i]] = await ctx.depo.hepsi(ad_[i]);
      }
      var b = Soru.paketBirlestir(mevcut, temiz);
      for (var k = 0; k < ad_.length; k++) {
        var eski = {}; mevcut[ad_[k]].forEach(function (x) { eski[x.id] = x; });
        var yaz = b.yeni[ad_[k]].filter(function (x) { return eski[x.id] !== x; });
        await toplu(ctx, ad_[k], yaz);
      }
      var rapor = Object.assign({}, b.rapor, { uyarilar: uyari.concat(b.rapor.uyarilar) });
      return { rapor: rapor, uyarilar: rapor.uyarilar };
    } catch (e) { return hata(e); }
  }

  var api = {
    sinavAc: sinavAc, sinavBul: sinavBul, sayfaKaydet: sayfaKaydet, bitenSayfalar: bitenSayfalar, sorulariCikar: sorulariCikar,
    soruGuncelle: soruGuncelle, onayla: onayla, tumunuOnayla: tumunuOnayla, anahtarUygula: anahtarUygula, aralikAta: aralikAta, sinavSil: sinavSil, bankaOzet: bankaOzet,
    tekliKur: tekliKur, tekliSimdiki: tekliSimdiki, tekliCevapla: tekliCevapla, tekliAyrildim: tekliAyrildim, tekliSonra: tekliSonra, tekliSayac: tekliSayac,
    testHazirla: testHazirla, testCevapYukle: testCevapYukle, hataEkle: hataEkle, testler: testler,
    paketDisa: paketDisa, paketIce: paketIce
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SoruAkis = api;
})(typeof window !== 'undefined' ? window : this);
