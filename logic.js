/* Saf mantık: DOM yok, yan etki yok. Tarayıcıda window.Logic, Node'da module.exports. */
(function (root) {
  'use strict';

  var KUTU_GUN = [0, 1, 3, 7, 16, 35]; // Leitner: kutu -> bir sonraki tekrara kadar gün

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function bugun(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function gunEkle(tarih, n) {
    var p = tarih.split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2] + n);
    return bugun(d);
  }
  function gunFarki(a, b) { // b - a, gün
    var pa = a.split('-'), pb = b.split('-');
    var da = Date.UTC(+pa[0], +pa[1] - 1, +pa[2]);
    var db = Date.UTC(+pb[0], +pb[1] - 1, +pb[2]);
    return Math.round((db - da) / 86400000);
  }
  function haftaBasi(tarih) { // Pazartesi
    var p = tarih.split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    var g = (d.getDay() + 6) % 7;
    return gunEkle(tarih, -g);
  }

  /* YDS: puan = doğru × 1,25 (80 soruda). Bölüm denemesinde aynı oran (doğru/soru × 100). */
  function ydsPuan(dogru, soru) {
    if (!soru) return 0;
    return Math.round((dogru / soru) * 1000) / 10;
  }
  function ydsHarf(puan) {
    if (puan >= 90) return 'A';
    if (puan >= 80) return 'B';
    if (puan >= 70) return 'C';
    if (puan >= 60) return 'D';
    if (puan >= 50) return 'E';
    return '—';
  }
  /* ALES: 4 yanlış 1 doğruyu götürür. */
  function alesNet(dogru, yanlis) {
    return Math.round((dogru - yanlis / 4) * 100) / 100;
  }

  /* Deneme kaydından görüntülenecek tek değer (grafikte y ekseni). */
  function denemeDeger(d) {
    if (d.sinav === 'yds') return ydsPuan(d.dogru, d.soru);
    return alesNet(d.dogru, d.yanlis || 0);
  }

  function dogrula(d, yeniSoruSayisi) {
    var hatalar = [];
    if (!(d.soru > 0)) hatalar.push('Soru sayısı 0’dan büyük olmalı.');
    if (!(d.dogru >= 0)) hatalar.push('Doğru sayısı geçersiz.');
    if (d.dogru > d.soru) hatalar.push('Doğru sayısı soru sayısını aşamaz.');
    if (d.sinav !== 'yds') {
      if (!(d.yanlis >= 0)) hatalar.push('Yanlış sayısı geçersiz.');
      if (d.dogru + d.yanlis > d.soru) hatalar.push('Doğru + yanlış soru sayısını aşamaz.');
    }
    return hatalar;
  }

  /* Haftalık dakika: haftaBasi'ndan 7 gün, günlük dizi. */
  function haftalik(calisma, haftaBasiTarihi) {
    var gunler = [0, 0, 0, 0, 0, 0, 0];
    calisma.forEach(function (c) {
      var f = gunFarki(haftaBasiTarihi, c.tarih);
      if (f >= 0 && f < 7) gunler[f] += c.dk;
    });
    return gunler;
  }

  /* ---------- Boşluk modu: sabitler ---------- */
  var BOSLUK_SABIT = Object.freeze({ TABAN: 3, HEDEF: 10, AYAR_MIN: 1, AYAR_MAX: 50, DOKUNMA_PX: 48 });
  var BOSLUK_KIPLER = ['klasik', 'anlam', 'cumle'];

  /* Çalışılan günler kümesi: calisma kaydı dk>0 YA DA o günkü bosluk kayıt sayısı >= taban.
     bosluk/taban isteğe bağlı; taban verilmezse (ya da geçersizse) BOSLUK_SABIT.TABAN. */
  function calisilanGunler(calisma, bosluk, taban) {
    var set = {};
    (calisma || []).forEach(function (c) { if (c.dk > 0) set[c.tarih] = true; });
    if (Array.isArray(bosluk) && bosluk.length) {
      var t = typeof taban === 'number' && isFinite(taban) && taban >= 1 ? taban : BOSLUK_SABIT.TABAN;
      var say = {};
      bosluk.forEach(function (r) { if (r && r.tarih) say[r.tarih] = (say[r.tarih] || 0) + 1; });
      Object.keys(say).forEach(function (g) { if (say[g] >= t) set[g] = true; });
    }
    return set;
  }

  /* Esnek seri (hepsi kayıttan türer, saklanan alan yok). Takvim haftası (Pzt-Paz) başına çalışılmamış
     en çok BİR gün (dinlenme) seriyi kırmaz. Seri yalnız çalışılan günleri sayar. Bugün çalışılmadıysa
     bugün ne sayılır ne dinlenme sayılır: zincir dünden başlar. Zincirin en eski günü daima çalışılmış gündür.
     İç hesap tam sayı gün numarasıyla (UTC) yapılır: gün 0 = 1970-01-01 (Perşembe). */
  var TARIH_RE = /^\d{4}-\d{2}-\d{2}$/;
  function gunNo(tarih) { var p = tarih.split('-'); return Math.round(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000); }
  function gunNoTarih(n) { var d = new Date(n * 86400000); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function haftaNo(n) { return Math.floor((n + 3) / 7); } // Pazartesi başlangıçlı hafta
  /* Gün numarası kümesi (çalışılan günler) + sadece geçerli tarihler. */
  function calisilanNolar(calisma, bosluk, taban) {
    var set = {};
    Object.keys(calisilanGunler(calisma, bosluk, taban)).forEach(function (t) { if (TARIH_RE.test(t)) set[gunNo(t)] = true; });
    return set;
  }
  /* son gününden geriye en uzun geçerli zincir: { seri, dinlenme: [gün no] }. */
  function zincir(set, son, enEski) {
    var hafta = {}, n = 0, din = [], bekleyen = [], t;
    for (t = son; t >= enEski; t--) {
      if (set[t]) { n++; din = din.concat(bekleyen); bekleyen = []; continue; }
      var w = haftaNo(t);
      if (hafta[w]) break;
      hafta[w] = true; bekleyen.push(t);
    }
    return { seri: n, dinlenme: din };
  }
  function seriDetay(calisma, bugunTarihi, bosluk, taban) {
    var bos = { seri: 0, dinlenme: [], hakVar: true, toplamGun: 0 };
    if (typeof bugunTarihi !== 'string' || !TARIH_RE.test(bugunTarihi)) return bos;
    var set = calisilanNolar(calisma, bosluk, taban), bg = gunNo(bugunTarihi);
    var gunler = Object.keys(set).map(Number).filter(function (n) { return n <= bg; });
    if (!gunler.length) return bos;
    var enEski = Math.min.apply(null, gunler);
    var z = zincir(set, set[bg] ? bg : bg - 1, enEski);
    var hb = haftaNo(bg);
    return {
      seri: z.seri,
      dinlenme: z.dinlenme.slice().sort(function (a, b) { return a - b; }).map(gunNoTarih),
      hakVar: !z.dinlenme.some(function (g) { return haftaNo(g) === hb; }),
      toplamGun: gunler.length
    };
  }
  /* Seri: esnek seri sayısı (bkz. seriDetay). bosluk/taban isteğe bağlı: o günkü Boşluk cevabı sayısı >= taban da günü sayar. */
  function seri(calisma, bugunTarihi, bosluk, taban) { return seriDetay(calisma, bugunTarihi, bosluk, taban).seri; }

  /* Düğme altı ipucu: kartCevapla / kartEmin'in GERÇEK çıktısından türer (ayrı gün tablosu yok). */
  function kartIpucu(kart, bg) {
    var k = Object.assign({}, kart);
    if (typeof k.kutu !== 'number' || !isFinite(k.kutu) || k.kutu < 0) k.kutu = 0;
    var bildiGun = gunFarki(bg, kartCevapla(k, true, bg).sonraki);
    var eminGun = gunFarki(bg, kartEmin(k, bg, 0).sonraki);
    var y = kartCevapla(k, false, bg);
    var listede = bosluKuyruk({ kelime: [Object.assign({}, y, { id: 'ipucu' })], bosluk: [] }, bg).ekstra.length === 1;
    var goreli = function (n) { return n <= 0 ? 'bugün' : n === 1 ? 'yarın' : n + ' gün sonra'; };
    return {
      bilmedi: listede ? 'Bugün tekrar gelir' : goreli(gunFarki(bg, y.sonraki)) + ' tekrar gelir',
      emin: goreli(eminGun) + ' tekrar gelir',
      bildi: goreli(bildiGun) + ' gelir'
    };
  }

  /* Leitner: bildi -> bir kutu ilerle, bilemedi -> kutu 0. Yeni durum döner. */
  function kartCevapla(kart, bildi, bugunTarihi) {
    var kutu = bildi ? Math.min(kart.kutu + 1, KUTU_GUN.length - 1) : 0;
    var gun = KUTU_GUN[kutu];
    if (!bildi) gun = 0; // aynı oturumda değil, ama bugün tekrar listesinde kalsın
    return Object.assign({}, kart, {
      kutu: kutu, son: bugunTarihi, guncel: Date.now(),
      sonraki: bildi ? gunEkle(bugunTarihi, gun) : gunEkle(bugunTarihi, 1)
    });
  }
  function bugunTekrar(kartlar, bugunTarihi) {
    return kartlar.filter(function (k) { return k.sonraki <= bugunTarihi; });
  }

  /* "en - tr" satırları. Ayraç: " - ", " – ", "=", ";" veya sekme. Geçersiz satırları sayar. */
  function kelimeAyikla(metin) {
    var sonuc = [], atlanan = 0;
    String(metin).split(/\r?\n/).forEach(function (satir) {
      satir = satir.trim();
      if (!satir) return;
      var m = satir.match(/^(.+?)\s*(?:\t|\s[-–—]\s|=|;)\s*(.+)$/);
      if (!m) { atlanan++; return; }
      sonuc.push({ en: m[1].trim(), tr: m[2].trim() });
    });
    return { kelimeler: sonuc, atlanan: atlanan };
  }

  function geriSayim(tarih, bugunTarihi) { return gunFarki(bugunTarihi, tarih); }

  /* İçe aktarılan JSON'un biçimini denetle; bozuksa null. */
  function durumDogrula(o) {
    if (!o || typeof o !== 'object' || o.v !== 1) return null;
    var dizi = ['calisma', 'deneme', 'hata', 'kelime'];
    for (var i = 0; i < dizi.length; i++) if (!Array.isArray(o[dizi[i]])) return null;
    if (!o.ayar || typeof o.ayar !== 'object' || !Array.isArray(o.ayar.tarihler)) return null;
    if (!o.konu || typeof o.konu !== 'object') return null;
    /* Kelime havuzu: eksik havuz = boş dizi; bozuk grup/öğe ayıklanır; ayar.havuz varsa doğrulanır; geçersiz `giris` atılır.
       Havuzsuz eski durum ve yedek olduğu gibi geçer (v 1 kalır). Girdi nesnesi değiştirilmez. */
    var sonuc = Object.assign({}, o);
    sonuc.havuz = havuzDogrula(o.havuz);
    if (o.ayar.havuz !== undefined) {
      var ha = havuzAyar(o.ayar.havuz);
      sonuc.ayar = Object.assign({}, o.ayar, { havuz: { kota: ha.kota, esik: ha.esik } });
    }
    var girisGecerli = function (k) { return !k || typeof k !== 'object' || k.giris === undefined || (typeof k.giris === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k.giris)); };
    if (!o.kelime.every(girisGecerli)) {
      sonuc.kelime = o.kelime.map(function (k) {
        if (girisGecerli(k)) return k;
        var y = Object.assign({}, k); delete y.giris; return y;
      });
    }
    return sonuc;
  }

  /* ---------- 2027 ÖSYM takvimi (ikincil kaynaklar; ÖSYM sayfasından doğrulanmadı) ---------- */
  var TAKVIM_2027 = [
    { ad: 'YÖKDİL/1', tur: 'yds', tarih: '2027-02-28', basvuru: ['2027-01-12', '2027-01-20'], sonuc: '2027-03-26' },
    { ad: 'YDS/1', tur: 'yds', tarih: '2027-03-28', basvuru: ['2027-02-03', '2027-02-11'], sonuc: '2027-04-21' },
    { ad: 'ALES/1', tur: 'ales', tarih: '2027-04-18', basvuru: ['2027-02-24', '2027-03-04'], sonuc: '2027-05-07' },
    { ad: 'ALES/2', tur: 'ales', tarih: '2027-07-11', basvuru: ['2027-05-25', '2027-06-02'], sonuc: '2027-07-30' },
    { ad: 'YÖKDİL/2', tur: 'yds', tarih: '2027-07-25', basvuru: ['2027-06-08', '2027-06-16'], sonuc: '2027-08-13' },
    { ad: 'YDS/2', tur: 'yds', tarih: '2027-11-21', basvuru: ['2027-10-05', '2027-10-13'], sonuc: '2027-12-10' },
    { ad: 'ALES/3', tur: 'ales', tarih: '2027-11-28', basvuru: ['2027-10-12', '2027-10-20'], sonuc: '2027-12-17' }
  ];
  function takvimTur(ad) { return /^ALES/.test(ad) ? 'ales' : 'yds'; }
  function takvimSatiri(t, i) {
    return { id: 'd' + (i + 1), ad: t.ad, tarih: t.tarih, basvuru: t.basvuru, sonuc: t.sonuc, dogrulandi: false };
  }
  /* Kayıtlı tarih listesine takvimi ekler; kullanıcının dokunduğu satıra (aynı ad) başvuru/sonuç bilgisini
     yalnız eksikse tamamlar, tarihine ve "doğrulandı" işaretine dokunmaz. Eksik sınavları ekler. */
  function takvimiBirlestir(tarihler, silinen) {
    var cikti = tarihler.map(function (t) { return Object.assign({}, t); });
    TAKVIM_2027.forEach(function (k, i) {
      if (silinen && silinen['takvim:' + k.ad]) return; // kullanıcı sildi: yeniden eklenmez
      var var_ = cikti.filter(function (t) { return t.ad === k.ad; })[0];
      if (var_) {
        if (!var_.basvuru && var_.tarih === k.tarih) { var_.basvuru = k.basvuru; var_.sonuc = k.sonuc; }
      } else {
        var s = takvimSatiri(k, i); s.id = 'k' + (i + 1); cikti.push(s);
      }
    });
    return cikti;
  }

  /* ---------- Başvuru hatırlatması ---------- */
  /* Her sınav için: başvuru açılmadıysa kalan gün (≤21 gün kala uyar), açıksa son güne kalan gün. */
  function basvuruDurumu(tarihler, bg) {
    var cikti = [];
    tarihler.forEach(function (t) {
      if (!t.basvuru || !t.basvuru[0] || !t.basvuru[1]) return;
      if (gunFarki(bg, t.tarih) < 0) return; // sınav geçti
      var acilis = gunFarki(bg, t.basvuru[0]), kapanis = gunFarki(bg, t.basvuru[1]);
      if (kapanis < 0) return;
      if (acilis > 0 && acilis <= 21) cikti.push({ ad: t.ad, durum: 'yakin', gun: acilis, acilis: t.basvuru[0], kapanis: t.basvuru[1] });
      else if (acilis <= 0) cikti.push({ ad: t.ad, durum: 'acik', gun: kapanis, acilis: t.basvuru[0], kapanis: t.basvuru[1] });
    });
    return cikti.sort(function (a, b) { return a.gun - b.gun; });
  }

  /* ---------- ALES puan tahmini ---------- */
  /* ÖSYM katsayı yayımlamaz; puan her oturumun ortalama/standart sapmasına bağlı. Bu yüzden tahmin
     yalnızca Emre'nin GERÇEK sonuçlarından kurulur: sonuç yoksa null (uydurma katsayı yok).
     sonuclar: [{tur:'sayisal'|'sozel', net, puan}]. */
  function alesModel(sonuclar, tur) {
    var s = (sonuclar || []).filter(function (x) { return x.tur === tur && x.net >= 0 && x.puan > 0; });
    if (!s.length) return null;
    var n = s.length;
    var mx = s.reduce(function (a, x) { return a + x.net; }, 0) / n;
    var my = s.reduce(function (a, x) { return a + x.puan; }, 0) / n;
    var egim = 0.8, yayilim = 0;
    s.forEach(function (x) { yayilim = Math.max(yayilim, Math.abs(x.net - mx)); });
    if (n >= 2 && yayilim >= 1.5) {
      var sxy = 0, sxx = 0;
      s.forEach(function (x) { sxy += (x.net - mx) * (x.puan - my); sxx += (x.net - mx) * (x.net - mx); });
      egim = Math.min(1.5, Math.max(0.3, sxy / sxx));
    }
    return { s: s, n: n, mx: mx, my: my, egim: egim };
  }
  function alesTahmin(sonuclar, tur, net) {
    var m = alesModel(sonuclar, tur);
    if (!m) return null;
    var s = m.s, n = m.n, mx = m.mx, my = m.my, egim = m.egim;
    var orta = my + egim * (net - mx);
    var sd = 0;
    if (n >= 3) {
      var ss = 0; s.forEach(function (x) { var r = x.puan - (my + egim * (x.net - mx)); ss += r * r; });
      sd = Math.sqrt(ss / (n - 2 > 0 ? n - 2 : 1));
    }
    var pay = Math.max(n === 1 ? 4 : 2.5, sd * 1.5);
    var yuvar = function (v) { return Math.round(Math.max(0, Math.min(100, v)) * 10) / 10; };
    return { orta: yuvar(orta), alt: yuvar(orta - pay), ust: yuvar(orta + pay), nokta: n, egim: Math.round(egim * 100) / 100 };
  }

  /* Hedef puan için gereken net (tahmin doğrusunun tersi). Sonuç yoksa null. */
  function alesHedefNet(sonuclar, tur, hedefPuan) {
    /* Kırpılmış (0-100) tahmin uçlarından eğim çıkarılmaz: yüksek puanda eğimi bozar. orta = my + egim·(net − mx). */
    var m = alesModel(sonuclar, tur);
    if (!m || !(m.egim > 0)) return null;
    return Math.round((m.mx + (hedefPuan - m.my) / m.egim) * 10) / 10;
  }

  /* ---------- Günün planı ---------- */
  function dkToplam(calisma, tarih, alan) {
    return calisma.reduce(function (a, c) { return a + (c.tarih === tarih && (!alan || c.sinav === alan) ? c.dk : 0); }, 0);
  }
  function yaklasanSinav(tarihler, bg) {
    var g = tarihler.filter(function (t) { return gunFarki(bg, t.tarih) >= 0; })
      .sort(function (a, b) { return a.tarih < b.tarih ? -1 : 1; });
    return g[0] || null;
  }
  /* Bugünün en fazla 4 maddesi: kart tekrarı, çalışma payı, hata gözden geçirme, deneme.
     Her madde {anahtar, baslik, ayrinti, bitti}. Ek veri tutmadan, kayıtlardan türetilir. */
  function gunlukPlan(d, bg) {
    var plan = [];
    var tur = takvimTur((yaklasanSinav(d.ayar.tarihler, bg) || { ad: 'YDS' }).ad); // hangi alan önde
    // 1. Kelime kartları
    var bekleyen = bugunTekrar(d.kelime, bg).length;
    var bugunCevap = d.kelime.filter(function (k) { return k.son === bg; }).length;
    if (bekleyen + bugunCevap > 0) {
      plan.push({ anahtar: 'kelime', baslik: 'Kelime kartları', bitti: bekleyen === 0,
        ayrinti: bekleyen ? bekleyen + ' kart bekliyor (~' + Math.max(2, Math.round(bekleyen * 0.4)) + ' dk)' : 'Bugünkü tekrar bitti' });
    }
    // 2. Çalışma payı: haftalık hedefin kalanı, kalan güne bölünür; en az 20, en çok 120 dk
    var hb = haftaBasi(bg), kalanGun = 7 - gunFarki(hb, bg);
    var hedefDk = d.ayar.haftalikSaat * 60;
    var buHafta = haftalik(d.calisma, hb).reduce(function (a, b) { return a + b; }, 0);
    var bugunDk = dkToplam(d.calisma, bg);
    var haftaBaslangicBugun = buHafta - bugunDk;
    var pay = Math.round(Math.max(20, Math.min(120, (hedefDk - haftaBaslangicBugun) / kalanGun)) / 5) * 5;
    var yds = 0, ales = 0;
    d.calisma.forEach(function (c) { var f = gunFarki(hb, c.tarih); if (f >= 0 && f < 7) { if (c.sinav === 'ales') ales += c.dk; else yds += c.dk; } });
    var oncelik = tur === 'ales' ? 'ales' : 'yds';
    var toplam = yds + ales;
    if (toplam >= 120 && (oncelik === 'ales' ? ales : yds) / toplam > 0.7) oncelik = oncelik === 'ales' ? 'yds' : 'ales';
    plan.push({ anahtar: 'calisma', baslik: pay + ' dk ' + (oncelik === 'ales' ? 'ALES' : 'YDS / İngilizce') + ' çalış', bitti: bugunDk >= pay,
      ayrinti: bugunDk ? 'Bugün ' + bugunDk + ' dk' : (oncelik === 'ales' ? 'Sınava yakın alan' : 'Sınava yakın alan'), alan: oncelik, dk: pay });
    // 3. Hata defteri
    var acik = d.hata.filter(function (x) { return !x.cozuldu; });
    var bugunCozulen = d.hata.filter(function (x) { return x.cozulduTarih === bg; }).length;
    if (acik.length + bugunCozulen > 0) {
      plan.push({ anahtar: 'hata', baslik: 'Hata defterinden 3 soruyu yeniden çöz', bitti: bugunCozulen >= 1,
        ayrinti: acik.length + ' açık hata' + (bugunCozulen ? ' · bugün ' + bugunCozulen + ' çözüldü' : '') });
    }
    // 4. Deneme: son 14 günde yoksa
    var son14 = d.deneme.filter(function (x) { return gunFarki(x.tarih, bg) >= 0 && gunFarki(x.tarih, bg) <= 14; });
    var bugunDeneme = d.deneme.filter(function (x) { return x.tarih === bg; }).length;
    if (!son14.length || bugunDeneme) {
      plan.push({ anahtar: 'deneme', baslik: d.deneme.length ? 'Bir deneme çöz' : 'İlk deneme: baz çizgini ölç', bitti: bugunDeneme > 0,
        ayrinti: bugunDeneme ? 'Bugün çözdün' : (d.deneme.length ? 'Son 14 günde deneme yok' : 'Gidişat grafiği ilk denemeden sonra başlar') });
    }
    return plan;
  }

  /* ---------- Haftalık özet ---------- */
  function haftalikOzet(d, bg) {
    var hb = haftaBasi(bg), onceki = gunEkle(hb, -7);
    var bu = haftalik(d.calisma, hb).reduce(function (a, b) { return a + b; }, 0);
    var once = haftalik(d.calisma, onceki).reduce(function (a, b) { return a + b; }, 0);
    var gunSay = haftalik(d.calisma, hb).filter(function (x) { return x > 0; }).length;
    var nedenSay = {}, enNeden = null;
    d.hata.forEach(function (x) { if (gunFarki(hb, x.tarih) >= -14) nedenSay[x.neden] = (nedenSay[x.neden] || 0) + 1; });
    Object.keys(nedenSay).forEach(function (k) { if (!enNeden || nedenSay[k] > nedenSay[enNeden]) enNeden = k; });
    return { bu: bu, once: once, gunSay: gunSay, enNeden: enNeden, enNedenSay: enNeden ? nedenSay[enNeden] : 0 };
  }

  /* Hedefe giden yol: son net/puan, hedef, sınava kalan hafta, haftada gereken artış. */
  function hedefYolu(d, bg, sinavKey) {
    var seri_ = d.deneme.filter(function (x) { return x.sinav === sinavKey; }).sort(function (a, b) { return a.tarih < b.tarih ? -1 : 1; });
    if (!seri_.length) return null;
    var son = denemeDeger(seri_[seri_.length - 1]);
    var hedef = sinavKey === 'yds' ? d.ayar.ydsHedef : d.ayar.alesHedefNet;
    var ad = sinavKey === 'yds' ? 'YDS' : 'ALES';
    var sinav = yaklasanSinav(d.ayar.tarihler.filter(function (t) { return takvimTur(t.ad) === (sinavKey === 'yds' ? 'yds' : 'ales'); }), bg);
    if (!sinav) return null;
    var hafta = Math.max(1, Math.ceil(gunFarki(bg, sinav.tarih) / 7));
    var fark = Math.round((hedef - son) * 10) / 10;
    return { sinav: ad, sinavAd: sinav.ad, son: son, hedef: hedef, hafta: hafta, fark: fark, haftalik: fark > 0 ? Math.round(fark / hafta * 10) / 10 : 0, tamam: fark <= 0 };
  }

  /* Ara verildiyse (son çalışmadan beri ≥2 gün) yumuşak dönüş cümlesi; yoksa null. */
  function araMesaji(calisma, bg, bosluk, taban) {
    // taban kadar Boşluk cevabı olan gün de çalışılmış gündür (seriyle tutarlı)
    var bosGunler = Object.keys(calisilanGunler([], bosluk, taban)).map(function (t) { return { tarih: t }; });
    if (!calisma.length && !bosGunler.length) return null;
    var son = calisma.concat(bosGunler).reduce(function (a, c) { return c.tarih > a ? c.tarih : a; }, '0000-00-00');
    var ara = gunFarki(son, bg);
    return ara >= 2 ? { gun: ara } : null;
  }

  /* ---------- Senkron birleştirme ---------- */
  var DIZILER = ['calisma', 'deneme', 'hata', 'kelime', 'alesSonuc', 'soruKayit', 'bosluk', 'okuma', 'okumaMetin'];
  function kayitZamani(x) { return x && x.guncel ? x.guncel : 0; }
  /* İki cihaz durumunu birleştirir. Diziler id ile birleşir, çakışmada daha yeni `guncel` kazanır;
     silinenler `silinen` ({id: zaman}) ile anılır ki geri gelmesinler. Ayar/konu: `guncel`i yeni olan kazanır. */
  function durumBirlestir(a, b) {
    var sil = Object.assign({}, a.silinen || {}, b.silinen || {});
    Object.keys(b.silinen || {}).forEach(function (k) { if ((a.silinen || {})[k] > b.silinen[k]) sil[k] = a.silinen[k]; });
    var yeni = (a.guncel || 0) >= (b.guncel || 0) ? a : b, eski = yeni === a ? b : a;
    var sonuc = Object.assign({}, eski, yeni);
    sonuc.ayar = Object.assign({}, eski.ayar, yeni.ayar);
    sonuc.ayar.tarihler = takvimiBirlestir(yeni.ayar.tarihler, sil);
    sonuc.konu = Object.assign({}, eski.konu, yeni.konu);
    DIZILER.forEach(function (ad) {
      var harita = {};
      (eski[ad] || []).concat(yeni[ad] || []).forEach(function (x) {
        var o = harita[x.id];
        if (!o || kayitZamani(x) >= kayitZamani(o)) harita[x.id] = x;
      });
      sonuc[ad] = Object.keys(harita).map(function (k) { return harita[k]; }).filter(function (x) {
        return !(sil[x.id] && sil[x.id] >= kayitZamani(x));
      });
    });
    sonuc.silinen = sil;
    sonuc.havuz = havuzBirlestir(eski.havuz, yeni.havuz, sonuc.kelime, sil);
    sonuc.guncel = Math.max(a.guncel || 0, b.guncel || 0);
    return sonuc;
  }

  /* ---------- Oyunlaştırma: kayıtlardan türetilir, ayrıca saklanan bir sayı yok ---------- */
  var XP_KURAL = { calismaDk: 1, deneme: 40, hataCozuldu: 8, kartKutu: 3, konuCalistim: 6, konuTamam: 15 };
  var UNVANLAR = [[1, 'Çaylak'], [3, 'Çırak'], [5, 'Gezgin'], [8, 'Kâşif'], [12, 'Usta'], [17, 'Büyücü'], [23, 'Efsane']];

  function xpHesapla(d) {
    var k = XP_KURAL, xp = 0;
    d.calisma.forEach(function (c) { xp += (c.dk > 0 ? c.dk : 0) * k.calismaDk; });
    xp += d.deneme.length * k.deneme;
    d.hata.forEach(function (x) { if (x.cozuldu) xp += k.hataCozuldu; });
    d.kelime.forEach(function (c) { xp += (c.kutu > 0 ? c.kutu : 0) * k.kartKutu; });
    Object.keys(d.konu || {}).forEach(function (a) { xp += d.konu[a] === 2 ? k.konuTamam : d.konu[a] === 1 ? k.konuCalistim : 0; });
    return xp;
  }
  /* Seviye n, 50·(n−1)² XP'de başlar: 1→2: 50, 2→3: 150, 3→4: 250 ... */
  function seviyeEsik(n) { return 50 * (n - 1) * (n - 1); }
  function unvan(sv) { var u = UNVANLAR[0][1]; UNVANLAR.forEach(function (x) { if (sv >= x[0]) u = x[1]; }); return u; }
  function fidanAsama(sv) { return sv < 3 ? 0 : sv < 6 ? 1 : sv < 10 ? 2 : 3; }

  /* Geçmişteki EN UZUN esnek seri: çalışılan her gün d için seri(d) değerlerinin en büyüğü (çalışılan gün yoksa 0).
     Açılan rozet seri bozulunca kapanmaz; rozet ile Bugün'deki seri aynı tanımı kullanır. */
  function enUzunSeri(calisma, bosluk, taban) {
    var set = calisilanNolar(calisma, bosluk, taban), liste = Object.keys(set).map(Number);
    if (!liste.length) return 0;
    var enEski = Math.min.apply(null, liste), en = 0;
    liste.forEach(function (g) { var n = zincir(set, g, enEski).seri; if (n > en) en = n; });
    return en;
  }

  /* Rozet tanımları: ad, nasıl açılır, simge, koşul. Koşullar yalnız kayıtlara bakar. */
  function rozetTaban(d) { return bosluAyar(d && d.ayar && d.ayar.bosluk).taban; }
  var ROZETLER = [
    { id: 'ilk-adim', ad: 'İlk adım', nasil: 'İlk çalışma kaydını gir', simge: '▲', kosul: function (d) { return d.calisma.some(function (c) { return c.dk > 0; }); } },
    { id: 'seri-3', ad: 'Isınma', nasil: '3 günlük seri', simge: '♦', kosul: function (d) { return enUzunSeri(d.calisma, d.bosluk, rozetTaban(d)) >= 3; } },
    { id: 'seri-7', ad: 'Bir hafta', nasil: '7 günlük seri', simge: '★', kosul: function (d) { return enUzunSeri(d.calisma, d.bosluk, rozetTaban(d)) >= 7; } },
    { id: 'seri-30', ad: 'Demirci', nasil: '30 günlük seri', simge: '✦', kosul: function (d) { return enUzunSeri(d.calisma, d.bosluk, rozetTaban(d)) >= 30; } },
    { id: 'saat-10', ad: 'On saat', nasil: 'Toplam 10 saat çalış', simge: '●', kosul: function (d) { return dkTumu(d) >= 600; } },
    { id: 'saat-50', ad: 'Elli saat', nasil: 'Toplam 50 saat çalış', simge: '◆', kosul: function (d) { return dkTumu(d) >= 3000; } },
    { id: 'ilk-deneme', ad: 'Sınav provası', nasil: 'İlk denemeni gir', simge: '✚', kosul: function (d) { return d.deneme.length >= 1; } },
    { id: 'deneme-5', ad: 'Savaş tecrübesi', nasil: '5 deneme gir', simge: '⚔', kosul: function (d) { return d.deneme.length >= 5; } },
    { id: 'kelime-50', ad: 'Sözlük kurdu', nasil: '50 kelime kartı ekle', simge: '✎', kosul: function (d) { return d.kelime.length >= 50; } },
    { id: 'kutu-4', ad: 'Hafızada kalıcı', nasil: '10 kartı 5. kutuya çıkar', simge: '♥', kosul: function (d) { return d.kelime.filter(function (c) { return c.kutu >= 4; }).length >= 10; } },
    { id: 'hata-10', ad: 'Hata avcısı', nasil: '10 hatayı çözüldü yap', simge: '⚑', kosul: function (d) { return d.hata.filter(function (x) { return x.cozuldu; }).length >= 10; } },
    { id: 'konu-yari', ad: 'Yolun yarısı', nasil: 'Konuların yarısını bitir', simge: '◐', kosul: function (d, konuToplam) {
      if (!konuToplam) return false;
      var bitti = 0; Object.keys(d.konu || {}).forEach(function (a) { bitti += (d.konu[a] || 0) / 2; });
      return bitti / konuToplam >= 0.5;
    } }
  ];
  function dkTumu(d) { return d.calisma.reduce(function (a, c) { return a + (c.dk > 0 ? c.dk : 0); }, 0); }

  /* konuToplam: uygulamadaki toplam konu sayısı (liste app.js'te). */
  function oyuncu(d, konuToplam) {
    var xp = xpHesapla(d);
    var sv = Math.floor(Math.sqrt(xp / 50)) + 1;
    var bas = seviyeEsik(sv), son = seviyeEsik(sv + 1);
    return {
      xp: xp, seviye: sv, unvan: unvan(sv), asama: fidanAsama(sv),
      seviyeXp: xp - bas, seviyeGerek: son - bas, yuzde: (xp - bas) / (son - bas) * 100,
      rozetler: ROZETLER.map(function (r) { return { id: r.id, ad: r.ad, nasil: r.nasil, simge: r.simge, acik: !!r.kosul(d, konuToplam) }; })
    };
  }

  /* ---------- Boşluk modu: saf mantık ---------- */
  function tamSayiAyar(v) { // 1..50 tam sayı ya da sayı metni; yoksa null
    var n;
    if (typeof v === 'number') n = v;
    else if (typeof v === 'string' && /^\s*\d+\s*$/.test(v)) n = Number(v);
    else return null;
    return Number.isInteger(n) && n >= BOSLUK_SABIT.AYAR_MIN && n <= BOSLUK_SABIT.AYAR_MAX ? n : null;
  }
  /* ham = { taban, hedef, kip }. Geçersiz taban/hedef (ya da taban > hedef): ikisi de varsayılana + uyarı.
     kip eksikse klasik (uyarısız); geçersizse klasik + uyarı. İstisna fırlatmaz. */
  function bosluAyar(ham) {
    var uyarilar = [], o = ham && typeof ham === 'object' && !Array.isArray(ham) ? ham : null;
    var taban = o ? tamSayiAyar(o.taban) : null, hedef = o ? tamSayiAyar(o.hedef) : null;
    var aralik = BOSLUK_SABIT.AYAR_MIN + '-' + BOSLUK_SABIT.AYAR_MAX;
    if (taban === null || hedef === null) {
      if (!o || (o.taban === undefined && o.hedef === undefined)) uyarilar.push('Boşluk ayarı eksik; varsayılan kullanıldı (' + BOSLUK_SABIT.TABAN + '/' + BOSLUK_SABIT.HEDEF + ').');
      else {
        if (taban === null) uyarilar.push('Boşluk tabanı ' + aralik + ' arasında bir tam sayı olmalı; varsayılan kullanıldı.');
        if (hedef === null) uyarilar.push('Boşluk hedefi ' + aralik + ' arasında bir tam sayı olmalı; varsayılan kullanıldı.');
      }
      taban = BOSLUK_SABIT.TABAN; hedef = BOSLUK_SABIT.HEDEF;
    } else if (taban > hedef) {
      uyarilar.push('Boşluk tabanı hedeften büyük olamaz; varsayılan kullanıldı.');
      taban = BOSLUK_SABIT.TABAN; hedef = BOSLUK_SABIT.HEDEF;
    }
    var kip = 'klasik';
    if (o && o.kip !== undefined && o.kip !== null) {
      if (BOSLUK_KIPLER.indexOf(o.kip) >= 0) kip = o.kip;
      else uyarilar.push('Boşluk kart biçimi geçersiz; klasik kullanıldı.');
    }
    return { taban: taban, hedef: hedef, kip: kip, uyarilar: uyarilar };
  }

  function diziAl(x) { return Array.isArray(x) ? x : []; }
  function bugunKayitSayisi(bosluk, bg, ref, tur) {
    return diziAl(bosluk).filter(function (r) { return r && r.tarih === bg && (ref === undefined || (r.ref === ref && r.tur === tur)); }).length;
  }
  function kucuktenBuyuge(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  /* Kartın bugünkü son Boşluk cevabı (bildi/bilemedi/emin); bugün kaydı yoksa null. */
  function bugunSonSonuc(bosluk, bg, id) {
    var son = null;
    diziAl(bosluk).forEach(function (r) { if (r && r.tarih === bg && r.tur === 'kart' && r.ref === id && (!son || r.t >= son.t)) son = r; });
    return son ? son.sonuc : null;
  }
  /* Ertelenenleri (verilen sırayla) grubun sonuna taşır; tanınmayan kimlikler yok sayılır. */
  function ertelemeUygula(grup, ertelenen) {
    var liste = diziAl(ertelenen), ek = [], goruldu = {};
    liste.forEach(function (id) {
      if (goruldu[id]) return;
      var o = grup.filter(function (x) { return x.id === id; })[0];
      if (o) { goruldu[id] = true; ek.push(o); }
    });
    return grup.filter(function (x) { return !goruldu[x.id]; }).concat(ek);
  }
  function kutuPayda(k) { // bozuk/eksik kutuda 1
    var g = typeof k.kutu === 'number' && k.kutu >= 0 && k.kutu < KUTU_GUN.length && k.kutu % 1 === 0 ? KUTU_GUN[k.kutu] : 0;
    return Math.max(1, g);
  }
  /* Sıra durumdan türer (durumsuz): vadesi gelmiş kartlar, sonra çözülmemiş hatalar; ertelenen grubun sonuna. */
  function bosluKuyruk(durum, bg, ertelenen) {
    durum = durum || {};
    var kartlar = diziAl(durum.kelime).filter(function (k) { return k && k.sonraki <= bg; })
      .sort(function (a, b) { // göreli gecikme: gecikme / max(1, KUTU_GUN[kutu]) büyükten küçüğe (tam kesir), sonra sonraki, id
        var sol = gunFarki(a.sonraki, bg) * kutuPayda(b), sag = gunFarki(b.sonraki, bg) * kutuPayda(a);
        return (sag - sol) || kucuktenBuyuge(a.sonraki, b.sonraki) || kucuktenBuyuge(a.id, b.id);
      })
      .map(function (k) { return { tur: 'kart', id: k.id, kart: k }; });
    var hatalar = diziAl(durum.hata).filter(function (h) { return h && !h.cozuldu; })
      .sort(function (a, b) { return kucuktenBuyuge(a.tarih, b.tarih) || kucuktenBuyuge(a.id, b.id); })
      .map(function (h) { return { tur: 'hata', id: h.id, hata: h }; });
    var sira = ertelemeUygula(kartlar, ertelenen).concat(ertelemeUygula(hatalar, ertelenen));
    var oge = sira[0] || null, ekstra = [], ekstraBildi = [];
    if (!oge) {
      // "Bugün bilemediklerimi tekrar et": bugün cevaplanıp bilinmeyen kartlar. `onceki` bugünkü kayıt sayısıdır;
      // bosluCevapla bunu çift dokunuş koruması olarak kullanır (öğe vadesi gelmiş olmadığı için başka yolu yok).
      ekstra = diziAl(durum.kelime).filter(function (k) { return k && k.son === bg && k.kutu === 0; })
        .sort(function (a, b) { return kucuktenBuyuge(a.id, b.id); })
        .map(function (k) { return { tur: 'kart', id: k.id, kart: k, ekstra: true, onceki: bugunKayitSayisi(durum.bosluk, bg, k.id, 'kart') }; });
      // "Bugün bildiklerimi tekrar et": bugün cevaplanıp bilinen kartlar (son===bg, kutu>0); bugünkü son cevabı "emin" olan sayılmaz.
      ekstraBildi = diziAl(durum.kelime).filter(function (k) { return k && k.son === bg && k.kutu > 0 && bugunSonSonuc(durum.bosluk, bg, k.id) !== 'emin'; })
        .sort(function (a, b) { return kucuktenBuyuge(a.id, b.id); })
        .map(function (k) { return { tur: 'kart', id: k.id, kart: k, ekstra: true, ekstraTur: 'bildi', onceki: bugunKayitSayisi(durum.bosluk, bg, k.id, 'kart') }; });
    }
    return { durum: oge ? oge.tur : 'bitti', oge: oge, sira: sira, kalan: sira.length, ekstra: ekstra, ekstraBildi: ekstraBildi };
  }

  function bosluSayac(durum, bg) { return bugunKayitSayisi(durum && durum.bosluk, bg); }
  function bosluDurumu(durum, bg) {
    var a = bosluAyar(durum && durum.ayar && durum.ayar.bosluk), n = bosluSayac(durum, bg);
    return { sayi: n, taban: a.taban, hedef: a.hedef, tabanTamam: n >= a.taban, hedefTamam: n >= a.hedef };
  }

  /* "Emin değilim": kutu değişmez, kart yarın yeniden gelir. Saf: yeni kart döner. */
  function kartEmin(kart, bugunTarihi, simdi) {
    return Object.assign({}, kart, { son: bugunTarihi, sonraki: gunEkle(bugunTarihi, 1), guncel: simdi === undefined ? Date.now() : simdi });
  }

  var BOSLUK_SONUC = { kart: ['bildi', 'bilemedi', 'emin'], hata: ['cozdu'] };
  /* Cevabı TEK yazımla kaydeder: kart/hata değişimi ve bosluk kaydı aynı yeni durumda, depo.yaz bir kez.
     Öğe hâlâ geçerli değilse (vadesi gelmemiş kart, çözülmüş hata, silinmiş öğe) uygulanmaz ve yaz çağrılmaz. */
  function bosluCevapla(depo, oge, sonuc, bg, simdi) {
    var yok = { uygulandi: false };
    if (!oge || !BOSLUK_SONUC[oge.tur] || BOSLUK_SONUC[oge.tur].indexOf(sonuc) < 0) return yok;
    if (simdi === undefined) simdi = Date.now();
    var d = depo.oku(), yeni = Object.assign({}, d), nesne = null, i;
    if (oge.tur === 'kart') {
      var kelime = diziAl(d.kelime);
      for (i = 0; i < kelime.length; i++) if (kelime[i] && kelime[i].id === oge.id) { nesne = kelime[i]; break; }
      if (!nesne) return yok;
      var vade = nesne.sonraki <= bg;
      var bildiEkstra = oge.ekstra === true && oge.ekstraTur === 'bildi'; // bilinenleri tekrar: kutu>0
      var ekstraGecerli = oge.ekstra === true && nesne.son === bg && (bildiEkstra ? nesne.kutu > 0 : nesne.kutu === 0) &&
        bugunKayitSayisi(d.bosluk, bg, oge.id, 'kart') === oge.onceki;
      if (!vade && !ekstraGecerli) return yok;
      // Bilinen kartı yeniden "Biliyordum" demek aynı gün ikinci terfi vermez (kutu aynı kalır); "Bilmiyordum" kutuyu sıfırlar.
      var yk = sonuc === 'emin' ? kartEmin(nesne, bg, simdi)
        : bildiEkstra && !vade && sonuc === 'bildi' ? nesne
        : Object.assign(kartCevapla(nesne, sonuc === 'bildi', bg), { guncel: simdi });
      yeni.kelime = kelime.slice(); yeni.kelime[i] = yk;
    } else {
      var hatalar = diziAl(d.hata);
      for (i = 0; i < hatalar.length; i++) if (hatalar[i] && hatalar[i].id === oge.id) { nesne = hatalar[i]; break; }
      if (!nesne || nesne.cozuldu) return yok;
      yeni.hata = hatalar.slice();
      yeni.hata[i] = Object.assign({}, nesne, { cozuldu: true, cozulduTarih: bg, guncel: simdi });
    }
    var kayit = { id: 'b-' + simdi + '-' + oge.tur.charAt(0) + '-' + oge.id, tarih: bg, t: simdi, tur: oge.tur, ref: oge.id, sonuc: sonuc, guncel: simdi };
    yeni.bosluk = diziAl(d.bosluk).concat([kayit]);
    if (typeof yeni.guncel !== 'number' || yeni.guncel < simdi) yeni.guncel = simdi;
    depo.yaz(yeni);
    return { uygulandi: true, kayit: kayit };
  }

  /* ---------- Boşluk modu: şıklı kipler ---------- */
  function rndKur(rnd) {
    var f = typeof rnd === 'function' ? rnd : Math.random;
    return function () { var x = Number(f()); return x >= 0 && x < 1 ? x : 0; };
  }
  function karistir(dizi, r) {
    var a = dizi.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function bosDegil(s) { return typeof s === 'string' && s.trim().length > 0; }
  function kacis(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  /* Örnek cümlede kelimeyi (büyük/küçük harf ve sözcük sonu eki toleransıyla) '_____' yapar; sözcüğün tamamı gider. */
  function cumleBosalt(ornek, en) {
    if (!bosDegil(ornek) || !bosDegil(en)) return null;
    en = en.trim();
    var ekler = ['s', 'es', 'd', 'ed', 'ing', 'ly', 'er', 'ers'], bicimler = [en];
    ekler.forEach(function (e) { bicimler.push(en + e); });
    if (/e$/i.test(en)) bicimler.push(en.slice(0, -1) + 'ing');
    if (/[^aeiou]y$/i.test(en)) { bicimler.push(en.slice(0, -1) + 'ies'); bicimler.push(en.slice(0, -1) + 'ied'); }
    bicimler.sort(function (a, b) { return b.length - a.length; });
    var re = new RegExp('(^|[^\\p{L}\\p{N}])(' + bicimler.map(kacis).join('|') + ')(?![\\p{L}\\p{N}])', 'giu');
    var bulundu = false;
    var sonuc = ornek.replace(re, function (_, once) { bulundu = true; return once + '_____'; });
    return bulundu ? sonuc : null;
  }

  /* Şıklı kip: null (klasik ya da şart sağlanmıyor) ya da { kip, soru, secenekler:[4], dogru:0..3 }. */
  function kartKipi(durum, kart, kip, rnd) {
    if (kip !== 'anlam' && kip !== 'cumle') return null;
    if (!kart || typeof kart !== 'object' || !bosDegil(kart.en)) return null;
    var kelime = diziAl(durum && durum.kelime), r = rndKur(rnd), soru, dogru, havuz = [], gorulen = {};
    if (kip === 'anlam') {
      if (!bosDegil(kart.tr)) return null;
      soru = kart.en; dogru = kart.tr; gorulen[kart.tr.trim()] = true;
      kelime.forEach(function (k) {
        if (!k || k.id === kart.id || !bosDegil(k.tr) || gorulen[k.tr.trim()]) return;
        gorulen[k.tr.trim()] = true; havuz.push(k.tr);
      });
    } else {
      soru = cumleBosalt(kart.ornek, kart.en);
      if (soru === null) return null;
      dogru = kart.en; gorulen[kart.en.trim().toLowerCase()] = true;
      kelime.forEach(function (k) {
        if (!k || k.id === kart.id || !bosDegil(k.en) || cumleBosalt(k.ornek, k.en) === null) return;
        var a = k.en.trim().toLowerCase();
        if (gorulen[a]) return;
        gorulen[a] = true; havuz.push(k.en);
      });
    }
    if (havuz.length < 3) return null;
    var secenekler = karistir([dogru].concat(karistir(havuz, r).slice(0, 3)), r);
    return { kip: kip, soru: soru, secenekler: secenekler, dogru: secenekler.indexOf(dogru) };
  }

  /* ---------- Kelime havuzu: bekleme havuzu (kart değil), kota ve eşikle kart olur ---------- */
  var HAVUZ_SABIT = Object.freeze({
    KOTA: 10, KOTA_MIN: 0, KOTA_MAX: 50, ESIK: 40, ESIK_MIN: 1, ESIK_MAX: 500,
    SENKRON_UST_BAYT: 3145728, DOKUNMA_PX: 48, ILK_CIZIM_MS: 1000
  });
  var HAVUZ_EN_UST = 80, HAVUZ_TR_UST = 120;

  function havuzAnahtar(en) { return typeof en === 'string' ? en.trim().toLowerCase() : ''; }

  function havuzTamSayi(v, alt, ust) { // tam sayı ya da tam sayı metni, aralıkta; yoksa null
    var n;
    if (typeof v === 'number') n = v;
    else if (typeof v === 'string' && /^\s*-?\d+\s*$/.test(v)) n = Number(v);
    else return null;
    return Number.isInteger(n) && n >= alt && n <= ust ? n : null;
  }
  /* ham = { kota, esik }. Alanlar bağımsız: geçersiz alan kendi varsayılanına döner + uyarı; geçerli alan korunur. */
  function havuzAyar(ham) {
    var S = HAVUZ_SABIT, uyarilar = [], o = ham && typeof ham === 'object' && !Array.isArray(ham) ? ham : null;
    var kota = o ? havuzTamSayi(o.kota, S.KOTA_MIN, S.KOTA_MAX) : null;
    var esik = o ? havuzTamSayi(o.esik, S.ESIK_MIN, S.ESIK_MAX) : null;
    if (!o || (o.kota === undefined && o.esik === undefined)) {
      uyarilar.push('Havuz ayarı eksik; varsayılan kullanıldı (' + S.KOTA + '/' + S.ESIK + ').');
    } else {
      if (kota === null) uyarilar.push('Günlük yeni kelime ' + S.KOTA_MIN + '-' + S.KOTA_MAX + ' arasında bir tam sayı olmalı; ' + S.KOTA + ' kullanıldı.');
      if (esik === null) uyarilar.push('Tekrar eşiği ' + S.ESIK_MIN + '-' + S.ESIK_MAX + ' arasında bir tam sayı olmalı; ' + S.ESIK + ' kullanıldı.');
    }
    return { kota: kota === null ? S.KOTA : kota, esik: esik === null ? S.ESIK : esik, uyarilar: uyarilar };
  }

  function havuzOgeGecerli(x) {
    if (typeof x !== 'string') return false;
    var i = x.indexOf('\t');
    return i > 0 && x.slice(0, i).trim().length > 0 && x.slice(i + 1).length > 0;
  }
  function havuzGrupSirala(a, b) { return a.t - b.t || kucuktenBuyuge(a.id, b.id); }
  /* Ham havuz alanını geçerli grup dizisine çevirir; bozuk grup/öğe ayıklanır. İstisna fırlatmaz. */
  function havuzDogrula(ham) {
    if (!Array.isArray(ham)) return [];
    var gorulen = {}, cikti = [];
    ham.forEach(function (g) {
      if (!g || typeof g !== 'object' || typeof g.id !== 'string' || !g.id || typeof g.t !== 'number' || !isFinite(g.t) || !Array.isArray(g.o)) return;
      if (gorulen[g.id]) return;
      gorulen[g.id] = true;
      var y = { id: g.id, t: g.t, o: g.iptal === true ? [] : g.o.filter(havuzOgeGecerli) };
      if (g.iptal === true) y.iptal = true;
      cikti.push(y);
    });
    return cikti.sort(havuzGrupSirala);
  }
  function havuzSayisi(durum) {
    var n = 0;
    diziAl(durum && durum.havuz).forEach(function (g) { if (g && !g.iptal && Array.isArray(g.o)) n += g.o.length; });
    return n;
  }
  function havuzOgeEn(oge) { return oge.slice(0, oge.indexOf('\t')); }

  /* Yükleme metni: kelimeAyikla ile ayrıştırılır; yinelenen = kartta, havuzda ya da bu yüklemede zaten var. */
  function havuzYukle(durum, metin, simdi) {
    var ayiklanan = kelimeAyikla(metin), gecersiz = ayiklanan.atlanan, yinelenen = 0, satir = 0;
    var mevcut = {}, o = [], gruplar = diziAl(durum.havuz);
    diziAl(durum.kelime).forEach(function (k) { if (k) mevcut[havuzAnahtar(k.en)] = true; });
    gruplar.forEach(function (g) { if (g && Array.isArray(g.o)) g.o.forEach(function (x) { mevcut[havuzAnahtar(havuzOgeEn(x))] = true; }); });
    ayiklanan.kelimeler.forEach(function (k) {
      if (k.en.length > HAVUZ_EN_UST || k.tr.length > HAVUZ_TR_UST) { gecersiz++; return; }
      var a = havuzAnahtar(k.en);
      if (mevcut[a]) { yinelenen++; return; }
      mevcut[a] = true;
      o.push(k.en + '\t' + k.tr.replace(/\t/g, ' '));
    });
    satir = o.length + yinelenen + gecersiz;
    if (!o.length) return { durum: durum, rapor: { satir: satir, eklendi: 0, yinelenen: yinelenen, gecersiz: gecersiz, grup: null } };
    var t = simdi;
    gruplar.forEach(function (g) { if (g && typeof g.t === 'number' && g.t >= t) t = g.t + 1; });
    var grup = { id: t.toString(36), t: t, o: o };
    var yeni = Object.assign({}, durum, { havuz: gruplar.concat([grup]), guncel: Math.max(durum.guncel || 0, simdi) });
    return { durum: yeni, rapor: { satir: satir, eklendi: o.length, yinelenen: yinelenen, gecersiz: gecersiz, grup: grup.id } };
  }

  /* Paylaşılan liste gövdesi: iptal olmayan gruplar, YALNIZ {id,t,o} (kutu/sonraki/son ve başka her alan atılır); grupIdleri verilirse yalnız onlar. */
  function listeGovdesi(durum, grupIdleri) {
    var sec = null;
    if (Array.isArray(grupIdleri)) { sec = {}; grupIdleri.forEach(function (i) { sec[i] = true; }); }
    var cikti = [];
    diziAl(durum && durum.havuz).forEach(function (g) {
      if (!g || typeof g !== 'object' || g.iptal === true || typeof g.id !== 'string' || !g.id || typeof g.t !== 'number' || !isFinite(g.t) || !Array.isArray(g.o)) return;
      if (sec && sec[g.id] !== true) return;
      cikti.push({ id: g.id, t: g.t, o: g.o.filter(havuzOgeGecerli) });
    });
    return cikti;
  }
  /* Listeyi havuza ekler: kartta/havuzda/listenin kendi içinde olanlar atlanır, kalanlar tek yeni grup olur (havuzYukle ile aynı kimlik/zaman kuralı). */
  function listeyiHavuzaEkle(durum, govde, simdi) {
    var mevcut = {}, o = [], atlanan = 0, gruplar = diziAl(durum.havuz);
    diziAl(durum.kelime).forEach(function (k) { if (k) mevcut[havuzAnahtar(k.en)] = true; });
    gruplar.forEach(function (g) { if (g && Array.isArray(g.o)) g.o.forEach(function (x) { if (havuzOgeGecerli(x)) mevcut[havuzAnahtar(havuzOgeEn(x))] = true; }); });
    diziAl(govde).forEach(function (g) {
      if (!g || !Array.isArray(g.o)) return;
      g.o.forEach(function (x) {
        if (!havuzOgeGecerli(x)) { atlanan++; return; }
        var en = havuzOgeEn(x), tr = x.slice(x.indexOf('\t') + 1), a = havuzAnahtar(en);
        if (en.length > HAVUZ_EN_UST || tr.length > HAVUZ_TR_UST || mevcut[a]) { atlanan++; return; }
        mevcut[a] = true;
        o.push(x);
      });
    });
    if (!o.length) return { durum: durum, eklenen: 0, atlanan: atlanan };
    var t = simdi;
    gruplar.forEach(function (g) { if (g && typeof g.t === 'number' && g.t >= t) t = g.t + 1; });
    var grup = { id: t.toString(36), t: t, o: o };
    return { durum: Object.assign({}, durum, { havuz: gruplar.concat([grup]), guncel: Math.max(durum.guncel || 0, simdi) }), eklenen: o.length, atlanan: atlanan };
  }

  /* Kota özeti (salt okunur). neden önceliği: duraklat, esik, dolu, bos, alinabilir. */
  function havuzOzet(durum, bg) {
    var ayar = havuzAyar(durum && durum.ayar && durum.ayar.havuz), kullanilan = 0, bekleyen = 0;
    diziAl(durum && durum.kelime).forEach(function (k) {
      if (!k) return;
      if (k.giris === bg) kullanilan++;
      else if (k.sonraki <= bg) bekleyen++;
    });
    var sayi = havuzSayisi(durum), neden;
    if (ayar.kota === 0) neden = 'duraklat';
    else if (bekleyen > ayar.esik) neden = 'esik';
    else if (ayar.kota - kullanilan <= 0) neden = 'dolu';
    else if (!sayi) neden = 'bos';
    else neden = 'alinabilir';
    return { kullanilan: kullanilan, kota: ayar.kota, esik: ayar.esik, bekleyen: bekleyen, havuz: sayi, neden: neden };
  }
  function havuzKota(durum, bg) { return havuzOzet(durum, bg); }

  /* Havuzun başından hak kadar kart alır. Telafi yok, ayrı sayaç yok: kullanım bugünkü `giris` kartlarından türer.
     Hiçbir şey alınmazsa dönen durum girdiyle aynı nesnedir. Dönen kullanilan/bekleyen alma SONRASI durumu yansıtır.
     ek = true: kullanıcının isteğiyle bugüne bir kota kadar DAHA alınır (bugünkü kullanım sayılmaz); duraklat ve eşik yine engeller.
     Ek alma yalnız elle çağrılır, otomatik alma (ek yok) bugünkü kullanım kotayı aşmışsa hiçbir şey almaz; ertesi gün kota yine tek kotadır. */
  function havuzAl(durum, bg, simdi, ek) {
    var oz = havuzOzet(durum, bg), hak = ek === true ? oz.kota : Math.max(0, oz.kota - oz.kullanilan);
    var yok = function (neden) { return { durum: durum, alinan: 0, neden: neden, kullanilan: oz.kullanilan, bekleyen: oz.bekleyen }; };
    if (oz.neden === 'duraklat' || oz.neden === 'esik' || (oz.neden === 'dolu' && ek !== true)) return yok(oz.neden);
    var kartAnahtar = {}, kartlar = [], gruplar = diziAl(durum.havuz).slice(), alinan = 0, i, j;
    diziAl(durum.kelime).forEach(function (k) { if (k) kartAnahtar[havuzAnahtar(k.en)] = true; });
    for (i = 0; i < gruplar.length && alinan < hak; i++) {
      var g = gruplar[i];
      if (!g || g.iptal || !Array.isArray(g.o) || !g.o.length) continue;
      for (j = 0; j < g.o.length && alinan < hak; j++) {
        var oge = g.o[j], en = havuzOgeEn(oge), a = havuzAnahtar(en);
        if (kartAnahtar[a]) continue; // tutarsızlık: zaten kart; havuzdan sessizce düşer, hak yemez
        kartAnahtar[a] = true; alinan++;
        kartlar.push({ id: 'h-' + a, en: en, tr: oge.slice(oge.indexOf('\t') + 1), ornek: '', kutu: 0, sonraki: bg, giris: bg, guncel: simdi });
      }
      gruplar[i] = Object.assign({}, g, { o: g.o.slice(j) });
    }
    if (!alinan) return yok('bos');
    var yeni = Object.assign({}, durum, {
      kelime: diziAl(durum.kelime).concat(kartlar), havuz: gruplar, guncel: Math.max(durum.guncel || 0, simdi)
    });
    return { durum: yeni, alinan: alinan, neden: 'alindi', kullanilan: oz.kullanilan + alinan, bekleyen: oz.bekleyen };
  }

  function havuzIptalGrubu(g) { return { id: g.id, t: g.t, o: [], iptal: true }; }
  /* Son (iptal olmayan) yüklemenin hâlâ bekleyen öğelerini siler; grup iptal iskeleti olarak kalır. Kartlara dokunmaz. */
  function havuzGeriAl(durum, simdi) {
    var gruplar = diziAl(durum.havuz), son = -1, i;
    for (i = gruplar.length - 1; i >= 0; i--) if (gruplar[i] && !gruplar[i].iptal) { son = i; break; }
    if (son < 0) return { durum: durum, silinen: 0 };
    var silinen = Array.isArray(gruplar[son].o) ? gruplar[son].o.length : 0, yeni = gruplar.slice();
    yeni[son] = havuzIptalGrubu(gruplar[son]);
    return { durum: Object.assign({}, durum, { havuz: yeni, guncel: Math.max(durum.guncel || 0, simdi) }), silinen: silinen };
  }
  function havuzBosalt(durum, simdi) {
    var gruplar = diziAl(durum.havuz), silinen = 0, degisti = false;
    var yeni = gruplar.map(function (g) {
      if (!g || g.iptal) return g;
      degisti = true; silinen += Array.isArray(g.o) ? g.o.length : 0;
      return havuzIptalGrubu(g);
    });
    if (!degisti) return { durum: durum, silinen: 0 };
    return { durum: Object.assign({}, durum, { havuz: yeni, guncel: Math.max(durum.guncel || 0, simdi) }), silinen: silinen };
  }

  /* Havuz kaç günde biter, sınava kaç gün var. Kota 0 ya da havuz boşsa null; yakın sınav yoksa null. */
  function havuzTahmin(durum, bg) {
    var ayar = havuzAyar(durum && durum.ayar && durum.ayar.havuz), sayi = havuzSayisi(durum);
    if (ayar.kota === 0 || !sayi) return null;
    var tarihler = diziAl(durum && durum.ayar && durum.ayar.tarihler).filter(function (t) {
      return t && typeof t.ad === 'string' && typeof t.tarih === 'string' && t.tarih >= bg;
    }).sort(function (a, b) { return kucuktenBuyuge(a.tarih, b.tarih); });
    var sinav = tarihler.filter(function (t) { return /^YDS/.test(t.ad); })[0] ||
      tarihler.filter(function (t) { return takvimTur(t.ad) === 'yds'; })[0];
    if (!sinav) return null;
    return { gun: Math.ceil(sayi / ayar.kota), sinavAd: sinav.ad, sinavGun: gunFarki(bg, sinav.tarih) };
  }

  /* JSON.stringify(durum) metninin UTF-8 bayt sayısı (tarayıcıda Buffer yok: elle sayılır). */
  function durumBoyutu(durum) {
    var s = JSON.stringify(durum), n = 0, i, c;
    if (s === undefined) return 0;
    for (i = 0; i < s.length; i++) {
      c = s.charCodeAt(i);
      if (c < 0x80) n += 1;
      else if (c < 0x800) n += 2;
      else if (c >= 0xD800 && c < 0xDC00 && i + 1 < s.length && (s.charCodeAt(i + 1) & 0xFC00) === 0xDC00) { n += 4; i++; }
      else n += 3;
    }
    return n;
  }

  /* Dosya adlarına göre doğal sıra: büyük/küçük harf duyarsız, ardışık rakamlar sayı olarak (A2 < A10). */
  function dogalParcala(ad) { return String(ad).toLowerCase().match(/\d+|\D+/g) || []; }
  function dogalKarsilastir(x, y) {
    var p = dogalParcala(x), q = dogalParcala(y), i, a, b;
    for (i = 0; i < p.length && i < q.length; i++) {
      a = p[i]; b = q[i];
      if (a === b) continue;
      if (/^\d/.test(a) && /^\d/.test(b)) { if (Number(a) !== Number(b)) return Number(a) < Number(b) ? -1 : 1; continue; }
      return a < b ? -1 : 1;
    }
    return p.length - q.length;
  }
  function dosyaSirala(dosyalar) {
    return diziAl(dosyalar).map(function (f, i) { return { ad: f.ad, metin: f.metin, i: i }; })
      .sort(function (a, b) { return dogalKarsilastir(a.ad, b.ad) || kucuktenBuyuge(String(a.ad), String(b.ad)) || a.i - b.i; })
      .map(function (f) { return { ad: f.ad, metin: f.metin }; });
  }

  /* Havuz birleştirme: gruplar id ile eşlenir; iptal baskındır; öğe listeleri değişmeli birleşir; kart olmuş/silinmiş öğeler bastırılır. */
  function havuzListeBirlestir(x, y) {
    var yukle = function (s, l) { return s.length <= l.length && s.every(function (v, i) { return v === l[l.length - s.length + i]; }); };
    if (yukle(x, y) && x.length <= y.length) return y.slice();
    if (yukle(y, x)) return x.slice();
    var tabanX = x.length !== y.length ? x.length > y.length : x.join('\n') < y.join('\n');
    var taban = tabanX ? x : y, diger = tabanX ? y : x, var_ = {};
    taban.forEach(function (v) { var_[havuzAnahtar(havuzOgeEn(v))] = true; });
    var ek = diger.filter(function (v) { return !var_[havuzAnahtar(havuzOgeEn(v))]; })
      .sort(function (a, b) { return kucuktenBuyuge(havuzAnahtar(havuzOgeEn(a)), havuzAnahtar(havuzOgeEn(b))) || kucuktenBuyuge(a, b); });
    return taban.concat(ek);
  }
  function havuzBirlestir(a, b, kartlar, sil) {
    var harita = {}, kartAnahtar = {};
    kartlar.forEach(function (k) { if (k) kartAnahtar[havuzAnahtar(k.en)] = true; });
    havuzDogrula(a).concat(havuzDogrula(b)).forEach(function (g) {
      var o = harita[g.id];
      if (!o) { harita[g.id] = g; return; }
      var iptal = o.iptal === true || g.iptal === true, t = Math.min(o.t, g.t);
      harita[g.id] = iptal ? { id: g.id, t: t, o: [], iptal: true } : { id: g.id, t: t, o: havuzListeBirlestir(o.o, g.o) };
    });
    return Object.keys(harita).map(function (k) { return harita[k]; }).sort(havuzGrupSirala).map(function (g) {
      if (g.iptal) return g;
      return { id: g.id, t: g.t, o: g.o.filter(function (x) {
        var an = havuzAnahtar(havuzOgeEn(x));
        return !kartAnahtar[an] && !(sil['h-' + an] >= g.t);
      }) };
    });
  }

  /* Soru bankası dondurulmuş sabitleri (IMPLEMENTATION.md "Soru bankası"; test/hedefler.json ile aynı adlar). */
  var SORU_SABIT = Object.freeze({
    SIK_HARFLERI: Object.freeze(['A', 'B', 'C', 'D', 'E']), SORU_NO_UST: 200, KISA_MIN: 12, GUVEN_ESIK: 0.7, METIN_KATMANI_MIN: 200,
    OCR_DPI: 200, SAYFA_RESIM_UST_BAYT: 150000, DOKUNMA_PX: 48, ILK_CIZIM_MS: 1000, UZUN_GOREV_MS: 250,
    METIN_ESLESME_MIN: 0.99, OCR_DOGRULUK_MIN: 0.95, ANA_DURUM_UST_BAYT: 800000, VENDOR_UST_BAYT: 20000000,
    OTO_SONRAKI_MS: 3000, PAKET_TUR: 'ales-yds-soru-paketi', PAKET_SURUM: 1, DB_AD: 'ales-yds-soru', DB_SURUM: 1,
    CIHAZ_ANAHTAR: 'ales-yds-takip:cihaz'
  });

  /* ---------- Netlik ve bağlar (Paket E): hepsi saf, girdiyi değiştirmez, kayıttan türer (saklanan yeni alan yok) ---------- */
  var DENEME_ARALIK_GUN = 7; // iki deneme arası önerilen gün; ekran ve mantık yalnız bu sabiti okur
  var DENEME_SINAVLAR = ['yds', 'ales-sayisal', 'ales-sozel'];
  var SEKME_ID = ['bugun', 'calis', 'soru', 'okuma', 'deneme', 'hata', 'kelime', 'konu', 'ayar'];
  var KONU_YOK = 'Konu belirtilmemiş';
  var NEDEN_YOK = 'Neden belirtilmemiş';

  function nesneMi(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function tarihMi(t) { return typeof t === 'string' && TARIH_RE.test(t); }
  function yuvarla2(n) { return Math.round(n * 100) / 100; }
  /* Geçerli deneme kaydı: bilinen sınav anahtarı, ISO tarih, soru > 0, doğru >= 0 (bozuk kayıt atlanır). */
  function denemeKaydiMi(d) {
    return nesneMi(d) && DENEME_SINAVLAR.indexOf(d.sinav) >= 0 && tarihMi(d.tarih) && d.soru > 0 && d.dogru >= 0 && isFinite(d.soru) && isFinite(d.dogru);
  }
  function kayitSirasi(a, b) { // tarih, eşitse id
    if (a.tarih !== b.tarih) return a.tarih < b.tarih ? -1 : 1;
    var x = String(a.id), y = String(b.id);
    return x < y ? -1 : x > y ? 1 : 0;
  }

  /* Testin Deneme/puan paydası: test boyu eksi cevap anahtarı olmayan soru sayısı (boş sorular kalır: cevapsız ≠ anahtarsız).
     `anahtarsiz` yalnız sonlu ve sıfırdan büyük sayıysa sayılır (sayı olarak çevrilebilen metin kabul; NaN, Infinity, negatif = 0).
     Sonuç tamsayı; <= 0 ya da girdi geçersizse null. Saf, istisna atmaz. Kart puanı ve Deneme kaydı payda için yalnız bunu kullanır. */
  function testDenemeSorusu(sonuc, soruSayisi) {
    if (!nesneMi(sonuc)) return null;
    var n = +soruSayisi;
    if (typeof soruSayisi === 'boolean' || soruSayisi === null || !isFinite(n)) return null;
    var a = +sonuc.anahtarsiz;
    a = isFinite(a) && a > 0 ? Math.round(a) : 0;
    var k = Math.round(n) - a;
    return k > 0 ? k : null;
  }

  /* Soru bankası test sonucundan Deneme kaydı. `sonuc` = Soru.puanla çıktısı; `tur`: yds | ales-sayisal | ales-sozel;
     `soruSayisi` testteki soru sayısı (boş ve anahtarsız dahil); kayıttaki `soru` = testDenemeSorusu (anahtarsızlar düşer, boş kalır).
     Geçersiz girdide ya da anahtarlı soru yoksa null (sahte kayıt uydurulmaz). */
  function testtenDeneme(sonuc, tur, tarih, testId, soruSayisi) {
    if (!nesneMi(sonuc) || DENEME_SINAVLAR.indexOf(tur) < 0 || !tarihMi(tarih)) return null;
    if ((typeof testId !== 'string' && typeof testId !== 'number') || String(testId) === '') return null;
    var soru = testDenemeSorusu(sonuc, soruSayisi), dogru = +sonuc.dogru, yanlis = tur === 'yds' ? 0 : +sonuc.yanlis;
    if (soru === null || !(dogru >= 0) || !(yanlis >= 0)) return null;
    var bos = +sonuc.bos > 0 ? Math.round(+sonuc.bos) : 0, anahtarsiz = +sonuc.anahtarsiz > 0 ? Math.round(+sonuc.anahtarsiz) : 0;
    var not = 'Soru bankası testi' + (bos ? ', ' + bos + ' boş' : '') + (anahtarsiz ? ', ' + anahtarsiz + ' soruda anahtar yok' : '');
    var kayit = { id: 'sb-' + testId, sinav: tur, soru: soru, dogru: Math.round(dogru), yanlis: Math.round(yanlis), tarih: tarih, not: not.slice(0, 200) };
    return dogrula(kayit).length ? null : kayit;
  }

  /* Yeni durum döner (girdi değişmez). Aynı id varsa durum olduğu gibi döner; geçersiz kayıtta da. Yeni kayda senkron damgası `guncel` konur
     (silinen/tombstone karşılaştırması ve iki cihaz birleşimi için); durum.guncel de ilerler. */
  function denemeyeEkle(durum, kayit) {
    if (!nesneMi(durum) || !nesneMi(kayit) || typeof kayit.id !== 'string' || !kayit.id) return durum;
    if (DENEME_SINAVLAR.indexOf(kayit.sinav) < 0 || !tarihMi(kayit.tarih) || dogrula(kayit).length) return durum;
    var liste = Array.isArray(durum.deneme) ? durum.deneme : [];
    for (var i = 0; i < liste.length; i++) if (nesneMi(liste[i]) && liste[i].id === kayit.id) return durum;
    var damga = Date.now();
    var yeni = Object.assign({}, kayit);
    if (!(yeni.guncel > 0)) yeni.guncel = damga;
    return Object.assign({}, durum, { deneme: liste.concat([yeni]), guncel: Math.max(durum.guncel || 0, yeni.guncel) });
  }

  /* Hata özeti: konu × alan (hata kaydının `sinav` alanı: ales | yds) satırları. Konu eşleşmesi tam metin, kırpılmış, büyük/küçük harf duyarsız;
     boş konu "Konu belirtilmemiş". `acik` çözülmemişler, `toplam` hepsi; `nedenler` yalnız AÇIK kayıtların { neden: adet } dağılımı (toplamı acik);
     `son` satırdaki en yeni tarih (çözülenler dahil) ya da null. Sıra: açık azalan, eşitte konu adı, sonra alan. */
  function hataOzet(hatalar) {
    if (!Array.isArray(hatalar)) return [];
    var harita = Object.create(null), anahtarlar = [];
    hatalar.forEach(function (h) {
      if (!nesneMi(h) || (h.sinav !== 'ales' && h.sinav !== 'yds')) return;
      var konu = typeof h.konu === 'string' ? h.konu.trim() : '';
      var ad = konu || KONU_YOK, ak = h.sinav + '\u0000' + ad.toLocaleLowerCase('tr');
      var s = harita[ak];
      if (!s) { s = harita[ak] = { alan: h.sinav, adlar: Object.create(null), acik: 0, toplam: 0, nedenler: {}, son: null }; anahtarlar.push(ak); }
      s.adlar[ad] = (s.adlar[ad] || 0) + 1;
      s.toplam++;
      if (tarihMi(h.tarih) && (s.son === null || h.tarih > s.son)) s.son = h.tarih;
      if (!h.cozuldu) {
        s.acik++;
        var n = typeof h.neden === 'string' && h.neden.trim() ? h.neden.trim() : NEDEN_YOK;
        if (Object.prototype.hasOwnProperty.call(s.nedenler, n)) s.nedenler[n]++;
        else Object.defineProperty(s.nedenler, n, { value: 1, writable: true, enumerable: true, configurable: true });
      }
    });
    return anahtarlar.map(function (ak) {
      var s = harita[ak], en = null; // görünen ad: en sık yazılış, eşitte alfabetik ilk (sıradan bağımsız)
      Object.keys(s.adlar).forEach(function (a) { if (en === null || s.adlar[a] > s.adlar[en] || (s.adlar[a] === s.adlar[en] && a.localeCompare(en, 'tr') < 0)) en = a; });
      return { konu: en, alan: s.alan, acik: s.acik, toplam: s.toplam, nedenler: s.nedenler, son: s.son };
    }).sort(function (a, b) { return (b.acik - a.acik) || a.konu.localeCompare(b.konu, 'tr') || (a.alan < b.alan ? -1 : a.alan > b.alan ? 1 : 0); });
  }

  /* Deneme sonucu: d'nin değeri, aynı sınavın bir önceki denemesine göre farkı, d dahil son 3 ortalaması, hedefe kalan (hedef - değer).
     `denemeler` d'yi içerir (içermiyorsa d eklenmiş sayılır). d'den sonraki kayıtlar önceki/ortalamaya girmez. Geçersiz d ya da sınav anahtarı: null. */
  function denemeSonuc(denemeler, d, ayar) {
    if (!denemeKaydiMi(d)) return null;
    var seri = (Array.isArray(denemeler) ? denemeler : []).filter(function (x) { return denemeKaydiMi(x) && x.sinav === d.sinav; });
    var listede = seri.some(function (x) { return x.id === d.id; });
    if (!listede) seri = seri.concat([d]);
    seri = seri.slice().sort(kayitSirasi);
    var i = -1;
    for (var k = 0; k < seri.length; k++) if (seri[k].id === d.id) { i = k; break; }
    var deger = denemeDeger(d), onceki = i > 0 ? denemeDeger(seri[i - 1]) : null;
    var son = seri.slice(Math.max(0, i - 2), i + 1).map(denemeDeger);
    var ort = son.reduce(function (a, b) { return a + b; }, 0) / son.length;
    var a = nesneMi(ayar) ? ayar : {};
    var hedef = d.sinav === 'yds' ? a.ydsHedef : d.sinav === 'ales-sayisal' ? a.alesHedefNet : null;
    return {
      deger: yuvarla2(deger), birim: d.sinav === 'yds' ? 'puan' : 'net', onceki: onceki === null ? null : yuvarla2(onceki),
      fark: onceki === null ? null : yuvarla2(deger - onceki), son3Ort: yuvarla2(ort),
      hedefFark: typeof hedef === 'number' && isFinite(hedef) && hedef > 0 ? yuvarla2(hedef - deger) : null
    };
  }

  /* Deneme önerisi (yalnız ipucu): son deneme (herhangi bir sınavın en yenisi; bg'den sonrası, yani gelecek tarihli kayıt, sayılmaz) ile bg arası gün.
     bg dışarıdan gelir (zamanı okumaz). Deneme yok: 'ilk'. gun < aralık: 'bekle' (kalan = aralık - gun). Aksi: 'zamani-geldi' (kalan 0).
     bg geçersizse sonTarih verilir, gun/kalan null, durum 'zamani-geldi' (engelleyici bir şey yok). */
  function denemeOnerisi(denemeler, bg) {
    var gecerliBg = tarihMi(bg), sonTarih = null;
    (Array.isArray(denemeler) ? denemeler : []).forEach(function (x) {
      if (!nesneMi(x) || !tarihMi(x.tarih)) return;
      if (gecerliBg && x.tarih > bg) return;
      if (sonTarih === null || x.tarih > sonTarih) sonTarih = x.tarih;
    });
    if (sonTarih === null) return { durum: 'ilk', sonTarih: null, gun: null, kalan: null };
    if (!gecerliBg) return { durum: 'zamani-geldi', sonTarih: sonTarih, gun: null, kalan: null };
    var gun = gunFarki(sonTarih, bg);
    if (gun < DENEME_ARALIK_GUN) return { durum: 'bekle', sonTarih: sonTarih, gun: gun, kalan: DENEME_ARALIK_GUN - gun };
    return { durum: 'zamani-geldi', sonTarih: sonTarih, gun: gun, kalan: 0 };
  }

  /* location.hash çözücü: "#hata?konu=Passive%20voice" -> { rota: 'hata', sekme: 'hata', parametre: { konu: 'Passive voice' } }.
     rota ham adıdır (çözülmez); sekme yalnız bilinen sekme kimliğiyle tam eşleşirse o, yoksa 'bugun'. Bozuk %-kodlu parametre atlanır. */
  function hashCoz(hash) {
    var s = typeof hash === 'string' ? hash : '';
    if (s.charAt(0) === '#') s = s.slice(1);
    var q = s.indexOf('?'), rota = q < 0 ? s : s.slice(0, q), ham = q < 0 ? '' : s.slice(q + 1), parametre = {};
    ham.split('&').forEach(function (parca) {
      if (!parca) return;
      var e = parca.indexOf('='), ad = e < 0 ? parca : parca.slice(0, e), deger = e < 0 ? '' : parca.slice(e + 1);
      try { ad = decodeURIComponent(ad); deger = decodeURIComponent(deger); } catch (hata) { return; }
      if (ad) Object.defineProperty(parametre, ad, { value: deger, writable: true, enumerable: true, configurable: true });
    });
    return { rota: rota, sekme: SEKME_ID.indexOf(rota) >= 0 ? rota : 'bugun', parametre: parametre };
  }

  var api = {
    DENEME_ARALIK_GUN: DENEME_ARALIK_GUN, testDenemeSorusu: testDenemeSorusu, testtenDeneme: testtenDeneme, denemeyeEkle: denemeyeEkle, hataOzet: hataOzet,
    denemeSonuc: denemeSonuc, denemeOnerisi: denemeOnerisi, hashCoz: hashCoz,
    SORU_SABIT: SORU_SABIT,
    HAVUZ_SABIT: HAVUZ_SABIT, havuzAnahtar: havuzAnahtar, havuzAyar: havuzAyar, havuzDogrula: havuzDogrula, havuzSayisi: havuzSayisi,
    havuzYukle: havuzYukle, listeGovdesi: listeGovdesi, listeyiHavuzaEkle: listeyiHavuzaEkle, havuzAl: havuzAl, havuzKota: havuzKota, havuzGeriAl: havuzGeriAl, havuzBosalt: havuzBosalt,
    havuzTahmin: havuzTahmin, durumBoyutu: durumBoyutu, dosyaSirala: dosyaSirala,
    BOSLUK_SABIT: BOSLUK_SABIT, bosluAyar: bosluAyar, bosluKuyruk: bosluKuyruk, bosluSayac: bosluSayac, bosluDurumu: bosluDurumu,
    bosluCevapla: bosluCevapla, kartEmin: kartEmin, kartKipi: kartKipi, cumleBosalt: cumleBosalt,
    XP_KURAL: XP_KURAL, xpHesapla: xpHesapla, seviyeEsik: seviyeEsik, enUzunSeri: enUzunSeri, oyuncu: oyuncu,
    KUTU_GUN: KUTU_GUN, bugun: bugun, gunEkle: gunEkle, gunFarki: gunFarki, haftaBasi: haftaBasi,
    ydsPuan: ydsPuan, ydsHarf: ydsHarf, alesNet: alesNet, denemeDeger: denemeDeger, dogrula: dogrula,
    haftalik: haftalik, seri: seri, seriDetay: seriDetay, kartIpucu: kartIpucu, kartCevapla: kartCevapla, bugunTekrar: bugunTekrar,
    kelimeAyikla: kelimeAyikla, geriSayim: geriSayim, durumDogrula: durumDogrula,
    TAKVIM_2027: TAKVIM_2027, takvimTur: takvimTur, takvimiBirlestir: takvimiBirlestir, basvuruDurumu: basvuruDurumu,
    alesTahmin: alesTahmin, alesHedefNet: alesHedefNet, gunlukPlan: gunlukPlan, haftalikOzet: haftalikOzet,
    hedefYolu: hedefYolu, araMesaji: araMesaji, durumBirlestir: durumBirlestir
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : this);
