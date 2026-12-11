/* Google girişi + kendi sunucumuza senkron (Aşama 2). Firebase yalnız kimlik (Auth) için; veri api/durum.php ve api/liste.php üzerinden gider.
   Veri tek bir opak metin: durum JSON'u + sürüm numarası. Birleştirme Logic.durumBirlestir ile; iki cihaz da aynı sonuca varır, yazma kaybolmaz.
   Bir tur: GET → birleştir → (değiştiyse) PUT beklenen_surum; 409'da güncel belgeyle yeniden birleştirip en çok 3 deneme.
   Hiçbir hata durumunda yerel veri silinmez ya da değiştirilmez. Yapılandırma yoksa hiçbir şey yapmaz. */
(function () {
  'use strict';
  var L = window.Logic;
  var SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var cfg = window.FIREBASE_CONFIG;
  var DENEME_UST = 3, BEKLE_MS = 30000, GECIKME_MS = 1500;
  var METIN = {
    401: 'Yeniden giriş yap',
    403: 'Bu özellik davetli hesaplar için',
    413: 'Veri 3 MiB sınırını aştı: eşitleme durdu, veri bu cihazda duruyor',
    429: 'Çok sık eşitleme: biraz sonra yeniden denenecek',
    bekleme: 'Eşitleme beklemede'
  };
  var api = null, auth = null, yukleniyor = null;
  var durum = { kod: cfg ? 'giris-yok' : 'kapali', ileti: '', zaman: null, eposta: null };
  var denendi = false, bekle = null, yenidenZamani = null, turda = null, tekrar = false;

  function bildir() { if (api && api.durumDegisti) api.durumDegisti(); }
  function ayarla(kod, ileti) { durum.kod = kod; durum.ileti = ileti || ''; bildir(); }
  function zamanla(f, ms) { return window.setTimeout(f, ms); }
  function zamanIptal(t) { if (t !== null && t !== undefined) window.clearTimeout(t); }

  /* Anahtar sırası ve dizi sırasından bağımsız karşılaştırma için kanonik metin. */
  function kanon(o) {
    var diziler = ['calisma', 'deneme', 'hata', 'kelime', 'alesSonuc', 'soruKayit', 'bosluk', 'okuma', 'okumaMetin'];
    function sirala(x, anahtar) {
      if (Array.isArray(x)) {
        var kopya = x.map(function (y) { return sirala(y); });
        if (anahtar && diziler.indexOf(anahtar) >= 0) kopya.sort(function (p, q) { return String(p.id) < String(q.id) ? -1 : 1; });
        return kopya;
      }
      if (x && typeof x === 'object') {
        var s = {}; Object.keys(x).sort().forEach(function (k) { s[k] = sirala(x[k], k); }); return s;
      }
      return x;
    }
    return JSON.stringify(sirala(o));
  }

  /* ---------- Giriş (yalnız Firebase app + auth) ---------- */
  function betik(url) {
    return new Promise(function (coz, red) {
      var s = document.createElement('script'); s.src = url; s.onload = coz; s.onerror = function () { red(new Error('Firebase yüklenemedi (çevrimdışı olabilir)')); };
      document.head.appendChild(s);
    });
  }
  function yukle() {
    if (yukleniyor) return yukleniyor;
    var hazir = window.firebase && typeof window.firebase.auth === 'function';
    yukleniyor = (hazir ? Promise.resolve() : betik(SDK + 'firebase-app-compat.js').then(function () { return betik(SDK + 'firebase-auth-compat.js'); }))
      .then(function () {
        if (!window.firebase.apps || !window.firebase.apps.length) window.firebase.initializeApp(cfg);
        auth = window.firebase.auth();
        auth.onAuthStateChanged(oturum);
      }, function (e) { yukleniyor = null; throw e; });
    return yukleniyor;
  }

  function oturum(kullanici) {
    zamanIptal(bekle); bekle = null; zamanIptal(yenidenZamani); yenidenZamani = null;
    denendi = true;
    if (!kullanici) { durum.eposta = null; ayarla('giris-yok'); return; }
    durum.eposta = kullanici.email || null;
    ayarla('esitleniyor');
    simdi();
  }

  function girisHatasi(e) {
    var k = e && e.code || '';
    if (k === 'auth/unauthorized-domain') return 'Bu alan adı Firebase → Authentication → Ayarlar → Yetkili alan adları listesinde yok.';
    if (k === 'auth/popup-closed-by-user') return 'Giriş penceresi kapatıldı.';
    if (k === 'auth/network-request-failed') return 'Bağlantı yok; çevrimiçi olunca dene.';
    return (e && e.message) || 'Bilinmeyen hata';
  }

  /* ---------- Sunucu isteği ---------- */
  function taban() { var t = window.ALES_API_TABAN; return typeof t === 'string' && t ? t : 'api/'; }
  /* Çözülür: { durum, json, basliklar }. Reddeder: ağ/belirteç hatası ({ kimlik: true } ise oturum yok ya da belirteç alınamadı). */
  function istek(yontem, uc, govde) {
    var kul = auth && auth.currentUser;
    if (!kul) return Promise.reject({ kimlik: true });
    return Promise.resolve().then(function () { return kul.getIdToken(); }).then(function (belirtec) {
      var basliklar = { Authorization: 'Bearer ' + belirtec };
      var init = { method: yontem, headers: basliklar };
      if (govde !== undefined) { basliklar['Content-Type'] = 'application/json'; init.body = JSON.stringify(govde); }
      return window.fetch(taban() + uc, init);
    }, function (e) { throw (e && e.code === 'auth/network-request-failed') ? e : { kimlik: true }; }).then(function (y) {
      return y.text().then(function (metin) {
        var json = null; try { json = metin ? JSON.parse(metin) : null; } catch (e) { json = null; }
        return { durum: y.status, json: json, basliklar: y.headers };
      }, function () { return { durum: y.status, json: null, basliklar: y.headers }; });
    });
  }
  function retryMs(basliklar) {
    var v = basliklar && typeof basliklar.get === 'function' ? Number(basliklar.get('Retry-After')) : NaN;
    return isFinite(v) && v > 0 ? Math.round(v * 1000) : BEKLE_MS;
  }

  /* Hata yanıtını şerit durumuna çevirir ve (gerekirse) yeniden deneme kurar. Yerel veriye dokunmaz. */
  function hataYaniti(y) {
    var s = y.durum;
    if (s === 401 || s === 403 || s === 413) { ayarla('hata', METIN[s]); return; }
    if (s === 429) { ayarla('hata', METIN[429]); yenidenDene(retryMs(y.basliklar)); return; }
    if (s >= 500) { ayarla('beklemede', METIN.bekleme); yenidenDene(BEKLE_MS); return; }
    ayarla('hata', 'Eşitleme başarısız (' + s + ')');
  }
  function agHatasi(e) {
    if (e && e.kimlik) { ayarla('hata', METIN[401]); return; }
    ayarla('beklemede', METIN.bekleme); yenidenDene(BEKLE_MS);
  }
  function yenidenDene(ms) {
    zamanIptal(yenidenZamani);
    yenidenZamani = zamanla(function () { yenidenZamani = null; simdi(); }, ms);
  }

  /* ---------- Eşitleme turu ---------- */
  function uzakCoz(json) { // { ok, uzak, surum }; govde null = kayıt yok
    if (!json || typeof json !== 'object' || typeof json.surum !== 'number' || !isFinite(json.surum)) return { ok: false };
    if (json.govde === null || json.govde === undefined) return { ok: true, uzak: null, surum: json.surum };
    if (typeof json.govde !== 'string') return { ok: false };
    var u = null;
    try { u = L.durumDogrula(JSON.parse(json.govde)); } catch (e) { u = null; }
    if (!u) return { ok: false };
    return { ok: true, uzak: api.tamamla(u), surum: json.surum };
  }
  function okunamadi() { ayarla('hata', 'Bulut verisi okunamadı; üzerine yazılmadı.'); }

  function tur() {
    var yerel = api.al();
    ayarla('esitleniyor');
    return istek('GET', 'durum.php').then(function (g) {
      if (g.durum !== 200) { hataYaniti(g); return; }
      var c = uzakCoz(g.json);
      if (!c.ok) { okunamadi(); return; }
      return yaz(yerel, c.uzak, c.surum, 1);
    }).catch(agHatasi);
  }

  /* yerel + uzak → birleşik; gerekirse yerele ata, gerekirse yaz. n: kaçıncı PUT denemesi. */
  function yaz(yerel, uzak, surum, n) {
    var simdikiYerel = api.al();
    var birlesik = uzak ? L.durumBirlestir(yerel, uzak) : yerel;
    if (kanon(simdikiYerel) !== kanon(yerel)) birlesik = L.durumBirlestir(simdikiYerel, birlesik); // tur sürerken kullanıcı değişiklik yaptı
    if (L.durumBoyutu(birlesik) > L.HAVUZ_SABIT.SENKRON_UST_BAYT) { ayarla('hata', METIN[413]); return; }
    var uzakDegisti = !uzak || kanon(birlesik) !== kanon(uzak);
    if (kanon(birlesik) !== kanon(simdikiYerel)) api.ata(birlesik);
    if (!uzakDegisti) { basari(); return; }
    return istek('PUT', 'durum.php', { beklenen_surum: surum, govde: JSON.stringify(birlesik) }).then(function (p) {
      if (p.durum === 200) { basari(); return; }
      if (p.durum === 409) {
        if (n >= DENEME_UST) { ayarla('hata', 'Başka cihazla çakışma çözülemedi; biraz sonra yeniden dene.'); return; }
        var c = uzakCoz(p.json);
        if (!c.ok) { okunamadi(); return; }
        return yaz(api.al(), c.uzak, c.surum, n + 1);
      }
      hataYaniti(p);
    });
  }
  function basari() { zamanIptal(yenidenZamani); yenidenZamani = null; durum.zaman = new Date(); ayarla('tamam'); }

  function dongu() {
    return tur().then(function () {
      if (tekrar) { tekrar = false; return dongu(); }
    });
  }
  /* Bir eşitleme turu bitince çözülür; asla reddetmez. Tur sürerken çağrılırsa tur bitince bir kez daha döner. */
  function simdi() {
    if (!api || !auth || !auth.currentUser) return Promise.resolve();
    if (turda) { tekrar = true; return turda; }
    turda = dongu().catch(function (e) { agHatasi(e); }).then(function () { turda = null; tekrar = false; });
    return turda;
  }

  /* ---------- Paylaşılan listeler (şeridi değiştirmez) ---------- */
  function liste(yontem, sorgu, govde) {
    return istek(yontem, 'liste.php' + (sorgu || ''), govde).then(function (y) {
      return { ok: y.durum >= 200 && y.durum < 300, durum: y.durum, veri: y.json };
    }, function (e) { return { ok: false, durum: e && e.kimlik ? 401 : 0, veri: null }; });
  }

  window.Sync = {
    kullanilabilir: !!cfg,
    durum: function () { return durum; },
    denendi: function () { return denendi; }, // oturum durumu en az bir kez bildirildi mi
    baslat: function (a) {
      api = a;
      if (!cfg) return;
      // Daha önce giriş yapıldıysa SDK'yı hemen yükle (oturum kendiliğinden döner); yapılmadıysa tıklamayı bekle.
      var onceki = false; try { onceki = localStorage.getItem('ales-yds-takip:sync') === '1'; } catch (e) { }
      if (onceki) yukle().catch(function (e) { ayarla('hata', girisHatasi(e)); });
    },
    giris: function () {
      if (!cfg) return;
      ayarla('esitleniyor');
      yukle().then(function () {
        var s = new window.firebase.auth.GoogleAuthProvider();
        return auth.signInWithPopup(s).catch(function (e) {
          if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) return auth.signInWithRedirect(s);
          throw e;
        });
      }).then(function () { try { localStorage.setItem('ales-yds-takip:sync', '1'); } catch (e) { } })
        .catch(function (e) { ayarla(durum.eposta ? 'tamam' : 'giris-yok', ''); ayarla('hata', girisHatasi(e)); });
    },
    cikis: function () {
      try { localStorage.removeItem('ales-yds-takip:sync'); } catch (e) { }
      if (auth) auth.signOut();
    },
    /* Yerel değişiklikten sonra çağrılır: kısa gecikmeyle bir tur çalıştırır. */
    degisti: function () {
      if (!auth || !auth.currentUser) return;
      zamanIptal(bekle);
      bekle = zamanla(function () { bekle = null; simdi(); }, GECIKME_MS);
    },
    simdi: simdi,
    liste: {
      listele: function () { return liste('GET'); },
      al: function (id) { return liste('GET', '?id=' + encodeURIComponent(id)); },
      yayinla: function (ad, govde) { return liste('POST', '', { ad: ad, govde: govde }); },
      kaldir: function (id) { return liste('DELETE', '?id=' + encodeURIComponent(id)); }
    }
  };
})();
