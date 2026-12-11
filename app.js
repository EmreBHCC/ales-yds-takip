(function () {
  'use strict';
  var L = window.Logic;
  var ANAHTAR = 'ales-yds-takip:v1';
  var ZAMAN_ANAHTAR = 'ales-yds-takip:zamanlayici';

  var SINAVLAR = {
    'ales-sayisal': { ad: 'ALES Sayısal', kisa: 'ALES-S', soru: 50, sinif: 'ales', ales: true },
    'ales-sozel': { ad: 'ALES Sözel', kisa: 'ALES-Sö', soru: 50, sinif: 'ales', ales: true },
    'yds': { ad: 'YDS / YÖKDİL', kisa: 'YDS', soru: 80, sinif: 'yds', ales: false }
  };
  var CALISMA_ALANLARI = { ales: 'ALES', yds: 'YDS / İngilizce' };
  var NEDENLER = ['Bilgi eksiği', 'Dikkat hatası', 'Süre yetmedi', 'Kelime bilmiyordum', 'Tahminle doğru çıktı', 'Soruyu yanlış okudum'];

  var KONULAR = [
    { grup: 'ALES · Temel matematik', konular: ['Temel kavramlar', 'Bölme ve bölünebilme', 'Rasyonel sayılar', 'Üslü ve köklü ifadeler', 'Mutlak değer', 'Eşitsizlikler', 'Çarpanlara ayırma'] },
    { grup: 'ALES · Problemler', konular: ['Sayı ve kesir problemleri', 'Yaş problemleri', 'Yüzde, kâr-zarar', 'Hız problemleri', 'Tablo ve grafik yorumu'] },
    { grup: 'ALES · Sayısal mantık', konular: ['Sayı dizileri', 'Örüntüler', 'Modüler kurgular', 'İşlem yeteneği'] },
    { grup: 'ALES · Geometri', konular: ['Doğruda ve üçgende açılar', 'Özel üçgenler', 'Çokgenler', 'Çember ve daire', 'Analitik geometri'] },
    { grup: 'ALES · Sözel', konular: ['Paragraf', 'Sözel mantık'] },
    { grup: 'YDS · Dil bilgisi', konular: ['Tenses', 'Modals', 'Active / passive', 'Conjunctions ve transitions', 'Relative clauses', 'Noun clauses', 'Prepositions'] },
    { grup: 'YDS · Soru tipleri', konular: ['Kelime bilgisi', 'Cloze test', 'Cümle tamamlama', 'Çeviri (İng-Tür / Tür-İng)', 'Paragraf soruları', 'Diyalog tamamlama', 'Restatement', 'Paragraf tamamlama', 'Anlam bütünlüğünü bozan cümle'] }
  ];

  function varsayilan() {
    return {
      v: 1,
      ayar: {
        ydsHedef: 80, alesHedefNet: 40, alesHedefPuan: 70, haftalikSaat: 5, tema: 'oto', hareket: 'oto', sonYedek: null,
        tarihler: L.takvimiBirlestir([]),
        bosluk: { taban: L.BOSLUK_SABIT.TABAN, hedef: L.BOSLUK_SABIT.HEDEF, kip: 'klasik' },
        havuz: { kota: L.HAVUZ_SABIT.KOTA, esik: L.HAVUZ_SABIT.ESIK }
      },
      calisma: [], deneme: [], hata: [], kelime: [], havuz: [], konu: {}, alesSonuc: [], soruKayit: [], bosluk: [], okuma: [], okumaMetin: [], silinen: {}, guncel: 0
    };
  }
  /* Eski/eksik alanları varsayılanla doldurur; sınav takvimini eksik satırlarla tamamlar. */
  function tamamla(o) {
    var v = varsayilan();
    Object.keys(v.ayar).forEach(function (k) { if (o.ayar[k] === undefined) o.ayar[k] = v.ayar[k]; });
    o.ayar.tarihler = L.takvimiBirlestir(o.ayar.tarihler, o.silinen && typeof o.silinen === 'object' ? o.silinen : null); // silinen sınav geri gelmez
    var ba = L.bosluAyar(o.ayar.bosluk); // bozuk/eksik değer varsayılana döner
    o.ayar.bosluk = { taban: ba.taban, hedef: ba.hedef, kip: ba.kip };
    var ha = L.havuzAyar(o.ayar.havuz); // eksik/bozuk alan kendi varsayılanına döner
    o.ayar.havuz = { kota: ha.kota, esik: ha.esik };
    if (!Array.isArray(o.havuz)) o.havuz = [];
    if (!Array.isArray(o.bosluk)) o.bosluk = [];
    if (!Array.isArray(o.okuma)) o.okuma = [];
    if (!Array.isArray(o.okumaMetin)) o.okumaMetin = [];
    o.ayar.pomodoro = window.Pomodoro.ayar(o.ayar.pomodoro);
    o.ayar.okuma = { en: window.OkumaMantik.hizAyar(o.ayar.okuma && o.ayar.okuma.en), tr: window.OkumaMantik.hizAyar(o.ayar.okuma && o.ayar.okuma.tr) };
    if (!Array.isArray(o.alesSonuc)) o.alesSonuc = [];
    if (!Array.isArray(o.soruKayit)) o.soruKayit = [];
    if (!o.silinen || typeof o.silinen !== 'object') o.silinen = {};
    if (typeof o.guncel !== 'number') o.guncel = 0;
    return o;
  }

  /* ---------- depolama ---------- */
  var depoVar = true, bozukKayit = false;
  var durum;
  function yukle() {
    var ham = null;
    try { ham = localStorage.getItem(ANAHTAR); } catch (e) { depoVar = false; return varsayilan(); }
    if (ham) {
      var o = null;
      try { o = L.durumDogrula(JSON.parse(ham)); } catch (e) { o = null; }
      if (o) return o;
      // Okunamayan kayıt: üzerine yazmadan önce ayrı anahtara kopyala, kullanıcı kurtarabilsin.
      try { localStorage.setItem(ANAHTAR + ':bozuk', ham); } catch (e) { }
      bozukKayit = true;
    }
    return varsayilan();
  }
  function kaydet(yerel) {
    if (!yerel) durum.guncel = Date.now(); // yerel=true: buluttan gelen birleşik durum, zamanı bozulmasın
    try { localStorage.setItem(ANAHTAR, JSON.stringify(durum)); depoVar = true; }
    catch (e) { depoVar = false; uyar(); }
    if (!yerel && window.Sync) window.Sync.degisti();
  }
  /* Silinen kaydı diziden çıkarır ve iz bırakır (senkronda geri dirilmesin). */
  function sil(dizi, kid) {
    durum[dizi] = durum[dizi].filter(function (x) { return x.id !== kid; });
    durum.silinen[kid] = Date.now();
  }
  function uyar() {
    var u = document.getElementById('uyari');
    if (!depoVar) { u.hidden = false; u.textContent = 'Tarayıcı kayıt tutmuyor (gizli pencere ya da site verisi kapalı olabilir). Girdiğin veri sekme kapanınca kaybolur; Ayarlar’dan yedek alabilirsin.'; }
    else if (bozukKayit) { u.hidden = false; u.textContent = 'Önceki kayıt okunamadı, boş başlandı. Eski ham veri tarayıcıda “ales-yds-takip:v1:bozuk” anahtarında duruyor.'; }
    else u.hidden = true;
  }
  durum = tamamla(yukle());

  /* ---------- yardımcılar ---------- */
  function h(tag, a) {
    var e = document.createElement(tag);
    a = a || {};
    Object.keys(a).forEach(function (k) {
      var v = a[k];
      if (v === false || v == null) return;
      if (k.indexOf('on') === 0) e.addEventListener(k.slice(2), v);
      else if (k === 'class') e.className = v;
      else if (k === 'value') e.value = v;
      else if (v === true) e.setAttribute(k, '');
      else e.setAttribute(k, v);
    });
    for (var i = 2; i < arguments.length; i++) ekle(e, arguments[i]);
    return e;
  }
  function ekle(e, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach(function (x) { ekle(e, x); });
    else e.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
  }
  function id() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function bugun() { return L.bugun(); }
  function sayi(v) { var n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? NaN : n; }
  function tarihTR(t) {
    var p = t.split('-'); var ay = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
    return +p[2] + ' ' + ay[+p[1] - 1] + ' ' + p[0];
  }
  function saatDk(dk) {
    var s = Math.floor(dk / 60), m = dk % 60;
    return s ? s + ' sa ' + (m ? m + ' dk' : '') : m + ' dk';
  }
  function alan(etiket, girdi) { return h('div', {}, h('label', {}, etiket), girdi); }
  function secenekler(map, secili) {
    return Object.keys(map).map(function (k) {
      return h('option', { value: k, selected: k === secili }, typeof map[k] === 'string' ? map[k] : map[k].ad);
    });
  }
  function onayla(m) { return window.confirm(m); }

  /* ---------- grafik (inline SVG) ---------- */
  function svgEl(tag, a) {
    var e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(a || {}).forEach(function (k) { e.setAttribute(k, a[k]); });
    for (var i = 2; i < arguments.length; i++) if (arguments[i] != null) e.appendChild(typeof arguments[i] === 'string' ? document.createTextNode(arguments[i]) : arguments[i]);
    return e;
  }
  function cizgiGrafik(noktalar, hedef, etiketY, aciklama) {
    var W = 640, Ht = 230, sol = 44, sag = 16, ust = 14, alt = 34;
    var vals = noktalar.map(function (n) { return n.y; });
    if (hedef != null) vals.push(hedef);
    var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
    var pay = Math.max((mx - mn) * 0.15, 2);
    mn = Math.max(0, Math.floor(mn - pay)); mx = Math.ceil(mx + pay);
    if (mx === mn) mx = mn + 1;
    var yx = function (v) { return ust + (Ht - ust - alt) * (1 - (v - mn) / (mx - mn)); };
    var n = noktalar.length;
    var xx = function (i) { return n === 1 ? (sol + (W - sol - sag) / 2) : sol + (W - sol - sag) * i / (n - 1); };
    var svg = svgEl('svg', { 'class': 'grafik', viewBox: '0 0 ' + W + ' ' + Ht, role: 'img', 'aria-label': aciklama });
    for (var t = 0; t <= 4; t++) {
      var v = mn + (mx - mn) * t / 4, y = yx(v);
      svg.appendChild(svgEl('line', { 'class': 'izgara-cizgi', x1: sol, x2: W - sag, y1: y, y2: y }));
      svg.appendChild(svgEl('text', { x: sol - 6, y: y + 4, 'text-anchor': 'end' }, String(Math.round(v * 10) / 10)));
    }
    if (hedef != null) {
      svg.appendChild(svgEl('line', { 'class': 'hedef', x1: sol, x2: W - sag, y1: yx(hedef), y2: yx(hedef) }));
      svg.appendChild(svgEl('text', { x: W - sag, y: yx(hedef) - 5, 'text-anchor': 'end' }, 'hedef ' + hedef));
    }
    if (n > 1) svg.appendChild(svgEl('polyline', { 'class': 'cizgi', points: noktalar.map(function (p, i) { return xx(i) + ',' + yx(p.y); }).join(' ') }));
    noktalar.forEach(function (p, i) {
      svg.appendChild(svgEl('circle', { 'class': 'nokta', cx: xx(i), cy: yx(p.y), r: 4.5 }, svgEl('title', {}, tarihTR(p.tarih) + ': ' + p.y + ' ' + etiketY)));
    });
    svg.appendChild(svgEl('text', { x: xx(0), y: Ht - 10, 'text-anchor': n === 1 ? 'middle' : 'start' }, tarihTR(noktalar[0].tarih)));
    if (n > 1) svg.appendChild(svgEl('text', { x: xx(n - 1), y: Ht - 10, 'text-anchor': 'end' }, tarihTR(noktalar[n - 1].tarih)));
    return svg;
  }

  /* ---------- yönlendirme ---------- */
  var SEKMELER = [
    ['bugun', 'Bugün'], ['calis', 'Çalışma'], ['soru', 'Soru çöz'], ['okuma', 'Okuma'], ['deneme', 'Deneme'], ['hata', 'Hata defteri'],
    ['kelime', 'Kelime'], ['konu', 'Konular'], ['ayar', 'Ayarlar']
  ];
  var zamanlayiciTik = null;
  /* Tek zamanlayıcı kuralı (D2): ekran zamanlayıcısı yalnız buradan kurulur ve kurulmadan önce eskisi temizlenir; çift kurulum sayacı hızlandırırdı. */
  function tikTemizle() { if (zamanlayiciTik) { clearInterval(zamanlayiciTik); zamanlayiciTik = null; } }
  function tikKur(fn) { tikTemizle(); zamanlayiciTik = setInterval(fn, 1000); }
  function rotaCoz() { return L.hashCoz(location.hash || ''); }
  function hashParam() { var r = rotaCoz(); return (r && r.parametre) || {}; }
  function aktifSekme() {
    var k = L.hashCoz(location.hash || '').sekme;
    return SEKMELER.some(function (s) { return s[0] === k; }) ? k : 'bugun';
  }
  /* Boşluk modu rotası: sekme değil; kapak, sekme çubuğu ve oyun katmanı bu rotada kapalıdır. */
  function bosluRota() { return L.hashCoz(location.hash || '').rota === 'bosluk'; }
  /* Soru bankası rotaları (tam ekran; Boşluk gibi kapak/sekme/oyun katmanı kapalı): soru-modu, soru-test, soru-kart, soru-pdf. */
  function soruRota() { var r = L.hashCoz(location.hash || '').rota; return /^(soru-modu|soru-test|soru-kart|soru-pdf)$/.test(r) ? r : null; }
  var bosluktaydi = false;
  function ciz() {
    tikTemizle();
    var bosluk = bosluRota();
    if (bosluk && !bosluktaydi) bosluOturumSifirla(); // girişte "Göster", geri bildirim, ekstra kuyruğu bellekte kalmaz
    bosluktaydi = bosluk;
    var soruR = soruRota();
    document.body.classList.toggle('bosluk-modu', bosluk || !!soruR);
    document.body.classList.toggle('soru-rota', !!soruR);
    var k = aktifSekme();
    if (k !== 'deneme') sonDenemeId = null;
    if (k !== 'hata') hataSonKonu = null;
    var nav = document.getElementById('nav'), eskiKayma = nav.scrollLeft; nav.textContent = '';
    SEKMELER.forEach(function (s) {
      nav.appendChild(h('a', { href: '#' + s[0], 'aria-current': s[0] === k ? 'page' : false }, s[1]));
    });
    // Sıkışınca kaydırılır: önceki konum korunur, etkin sekme görünmüyorsa ortaya getirilir.
    function kenarIpucu() {
      nav.parentNode.classList.toggle('sag-var', nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 2);
      nav.parentNode.classList.toggle('sol-var', nav.scrollLeft > 2);
    }
    if (!nav.dataset.surukle) { // fare: tekerlek yatay kaydırır, basılı tutup sürüklenir (bir kez bağlanır)
      nav.dataset.surukle = '1';
      nav.addEventListener('wheel', function (e) {
        if (nav.scrollWidth <= nav.clientWidth || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
        nav.scrollLeft += e.deltaY; e.preventDefault();
      }, { passive: false });
      var bas = null, surukleniyor = false, sonSurukleme = 0;
      nav.addEventListener('pointerdown', function (e) {
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        bas = { x: e.clientX, sol: nav.scrollLeft }; surukleniyor = false;
      });
      nav.addEventListener('pointermove', function (e) {
        if (!bas) return;
        var dx = e.clientX - bas.x;
        if (!surukleniyor && Math.abs(dx) > 5) { surukleniyor = true; nav.classList.add('suruklenen'); try { nav.setPointerCapture(e.pointerId); } catch (x) { } }
        if (surukleniyor) nav.scrollLeft = bas.sol - dx;
      });
      function birak() { if (surukleniyor) sonSurukleme = Date.now(); bas = null; surukleniyor = false; nav.classList.remove('suruklenen'); }
      nav.addEventListener('pointerup', birak); nav.addEventListener('pointercancel', birak);
      nav.addEventListener('click', function (e) { if (Date.now() - sonSurukleme < 300) { e.preventDefault(); e.stopPropagation(); } }, true);
    }
    function sekmeKaydir() {
      var etkin = nav.querySelector('[aria-current="page"]');
      var sol = etkin ? etkin.getBoundingClientRect().left - nav.getBoundingClientRect().left + nav.scrollLeft : 0;
      if (etkin && (sol < nav.scrollLeft || sol + etkin.offsetWidth > nav.scrollLeft + nav.clientWidth))
        nav.scrollLeft = sol - (nav.clientWidth - etkin.offsetWidth) / 2;
      kenarIpucu();
    }
    nav.scrollLeft = eskiKayma; nav.onscroll = kenarIpucu; sekmeKaydir();
    // İlk açılışta yazı tipi/yerleşim oturunca bir kez daha (genişlikler değişir).
    requestAnimationFrame(sekmeKaydir); setTimeout(sekmeKaydir, 300);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(sekmeKaydir);
    tema(); hareketUygula();
    var ana = document.getElementById('ana');
    if (soruR) {
      // Soru bankası rotası: oyun katmanı (bildirim, konfeti) çalışmaz; ekranı soru-ekran.js + kayıtlı rota dosyaları çizer.
      bildirimTemizle();
      ana.textContent = '';
      ana.appendChild(window.SoruEkran.rotaCiz(soruR));
      uyar();
      return;
    }
    if (bosluk) {
      // Boşluk modu: oyun katmanı (seviye/rozet bildirimi, konfeti) çalışmaz; oyunHafiza dokunulmaz, bildirim Bugün'e dönünce gelir.
      bildirimTemizle();
      ana.textContent = '';
      ana.appendChild(ekranBosluk());
      uyar();
      return;
    }
    var oy = oyunDegisim();
    ana.textContent = '';
    ana.appendChild(EKRANLAR[k]());
    oyuncuCiz(oy);
    oyunKaydet(oy);
    uyar();
  }
  function bildirimTemizle() {
    var kutu = document.getElementById('bildirim'); if (kutu) kutu.textContent = '';
    Array.prototype.slice.call(document.querySelectorAll('.konfeti')).forEach(function (e) { e.parentNode.removeChild(e); });
  }
  function tema() {
    var t = durum.ayar.tema;
    if (t === 'acik' || t === 'koyu') document.documentElement.setAttribute('data-tema', t);
    else document.documentElement.removeAttribute('data-tema');
  }

  /* ---------- Oyun katmanı: hareket modu, bildirim, konfeti, oyuncu şeridi ----------
     XP/seviye/rozet kayıtlardan türetilir (logic.js). Burada yalnız "ne değişti" için tarayıcıya özel,
     eşitlenmeyen küçük bir hafıza tutulur: son seviye, açılmış rozetler, bugün işaretlenen plan maddeleri. */
  var OYUN_ANAHTAR = 'ales-yds-takip:oyun';
  var KONU_TOPLAM = KONULAR.reduce(function (a, g) { return a + g.konular.length; }, 0);
  var oyunHafiza = null;
  try { oyunHafiza = JSON.parse(localStorage.getItem(OYUN_ANAHTAR)); } catch (e) { oyunHafiza = null; }
  if (!oyunHafiza || typeof oyunHafiza !== 'object') oyunHafiza = null;
  var planBiten = null;      // Bugün ekranı çizilince {tarih, liste}
  var yeniRozetler = {};     // bu çizimde yeni açılanlar (raf parlaması için)
  var azaltMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  function hareketUygula() {
    var a = durum.ayar.hareket, m;
    if (bosluRota() || a === 'kapali') m = 'yok';
    else if (a === 'acik') m = 'tam';
    else m = azaltMq && azaltMq.matches ? 'hafif' : 'tam';
    document.documentElement.setAttribute('data-hareket', m);
  }
  function hareket() { return document.documentElement.getAttribute('data-hareket') || 'hafif'; }
  if (azaltMq && azaltMq.addEventListener) azaltMq.addEventListener('change', hareketUygula);

  /* 12×12 piksel fidan, 4 aşama; seviyeyle büyür. Harf → renk. */
  var FIDAN_RENK = { g: '#4fae7f', G: '#2f7d5c', l: '#8fdc9c', b: '#8a5a34', B: '#6b4226', s: '#4b3a2a', S: '#3a2c20', y: '#ffd24a', r: '#f06a5a' };
  var FIDAN = [
    ['............', '............', '............', '............', '............', '....gg.gg...', '.....gGg....', '......G.....', '......G.....', '..ssssssss..', '.sssSssssss.', '............'],
    ['............', '............', '..gg....gg..', '.gggg..gggg.', '.gGggg.ggGg.', '..gggGGggg..', '......G.....', '......G.....', '......G.....', '..ssssssss..', '.ssSsssssss.', '............'],
    ['............', '....gggg....', '...ggllgg...', '..gglggggg..', '..ggggGggg..', '...gGggGg...', '.....bb.....', '.....bb.....', '.....bb.....', '..ssssssss..', '.ssSsssssss.', '............'],
    ['...gggggg...', '..gglgggGg..', '.gggygggrggg', '.ggGggggggGg', '..gggGgggg..', '...ggggGg...', '.....bb.....', '.....bB.....', '.....bb.....', '..ssssssss..', '.ssSsssssss.', '............']
  ];
  function fidanSvg(asama) {
    var s = svgEl('svg', { viewBox: '0 0 12 12', 'shape-rendering': 'crispEdges', 'aria-hidden': 'true', focusable: 'false' });
    FIDAN[asama].forEach(function (satir, y) {
      for (var x = 0; x < satir.length; x++) {
        var r = FIDAN_RENK[satir[x]];
        if (r) s.appendChild(svgEl('rect', { x: x, y: y, width: 1, height: 1, fill: r }));
      }
    });
    return s;
  }

  function bildir(baslik, metin, simge) {
    var kutu = document.getElementById('bildirim'); if (!kutu) return;
    while (kutu.children.length >= 3) kutu.removeChild(kutu.firstChild);
    var e = h('div', { 'class': 'bildirim' }, h('span', { 'class': 'simge', 'aria-hidden': 'true' }, simge || '★'),
      h('div', {}, h('b', {}, baslik), metin));
    kutu.appendChild(e);
    setTimeout(function () { if (e.parentNode) e.parentNode.removeChild(e); }, 4500);
  }
  function konfeti() {
    if (hareket() !== 'tam') return;
    var f = document.getElementById('fidan'); if (!f) return;
    var r = f.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    var renkler = ['#ffd24a', '#5fd3a8', '#f06a5a', '#8fb4ea', '#8fdc9c'];
    for (var i = 0; i < 28; i++) {
      var a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 120;
      var p = h('i', { 'class': 'konfeti', 'aria-hidden': 'true' });
      p.style.left = cx + 'px'; p.style.top = cy + 'px'; p.style.background = renkler[i % renkler.length];
      p.style.setProperty('--x', Math.round(Math.cos(a) * d) + 'px');
      p.style.setProperty('--y', Math.round(Math.sin(a) * d + 40) + 'px');
      p.style.setProperty('--r', Math.round(Math.random() * 540 - 270) + 'deg');
      p.style.setProperty('--sure', (0.8 + Math.random() * 0.5).toFixed(2) + 's');
      document.body.appendChild(p);
      (function (q) { setTimeout(function () { if (q.parentNode) q.parentNode.removeChild(q); }, 1500); })(p);
    }
  }
  function bocekleriKur() {
    var kap = document.getElementById('bocekler'); if (!kap) return;
    for (var i = 0; i < 14; i++) {
      var b = document.createElement('i');
      b.style.left = Math.round(Math.random() * 100) + '%'; b.style.top = Math.round(25 + Math.random() * 70) + '%';
      b.style.setProperty('--s', (7 + Math.random() * 7).toFixed(1) + 's');
      b.style.setProperty('--g', (-Math.random() * 10).toFixed(1) + 's');
      b.style.setProperty('--dx', Math.round(Math.random() * 60 - 30) + 'px');
      kap.appendChild(b);
    }
  }

  /* Bu çizimde ne değişti? Kaydetmez; oyunKaydet ekran çizildikten sonra yazar. */
  function oyunDegisim() {
    var o = L.oyuncu(durum, KONU_TOPLAM);
    var acik = o.rozetler.filter(function (r) { return r.acik; }).map(function (r) { return r.id; });
    var ev = { o: o, seviyeAtladi: false, yeni: [], onceki: oyunHafiza ? oyunHafiza.yuzde : null, oncekiSv: oyunHafiza ? oyunHafiza.sv : null, acik: acik };
    yeniRozetler = {};
    if (oyunHafiza) {
      if (o.seviye > oyunHafiza.sv) ev.seviyeAtladi = true;
      var gorulen = oyunHafiza.rozet || [];
      acik.forEach(function (id) { if (gorulen.indexOf(id) < 0) { ev.yeni.push(id); yeniRozetler[id] = true; } });
      ev.acik = gorulen.concat(ev.yeni);
    } // ilk açılış: mevcut veri sessizce "görüldü" sayılır, geriye dönük bildirim yağmaz
    return ev;
  }
  function oyunKaydet(ev) {
    var plan = planBiten || (oyunHafiza && oyunHafiza.plan) || null;
    oyunHafiza = { sv: ev.o.seviye, yuzde: ev.o.yuzde, rozet: ev.acik, plan: plan };
    try { localStorage.setItem(OYUN_ANAHTAR, JSON.stringify(oyunHafiza)); } catch (e) { }
  }
  function oyuncuCiz(ev) {
    var o = ev.o, bg = bugun();
    var f = document.getElementById('fidan'); f.textContent = ''; f.appendChild(fidanSvg(o.asama));
    var seriN = seriHesapla(bg);
    // Çubuk, aynı seviyedeyken eski değerden yeni değere dolar; seviye atlayınca 0'dan başlar.
    var baslangic = ev.onceki != null && ev.oncekiSv === o.seviye ? ev.onceki : (ev.seviyeAtladi ? 0 : o.yuzde);
    var dolgu = h('i', { style: 'width:' + baslangic + '%' });
    var cubuk = h('div', { 'class': 'cubuk xp', role: 'progressbar', 'aria-valuenow': Math.round(o.yuzde), 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': 'Seviye ilerlemesi' }, dolgu);
    if (baslangic !== o.yuzde) setTimeout(function () { dolgu.style.width = o.yuzde + '%'; }, 40);
    var ic = document.getElementById('oyuncu'); ic.textContent = '';
    ic.appendChild(h('div', { 'class': 'kapak-ust' },
      h('h1', {}, 'ALES · YDS ', h('span', {}, 'takip')),
      h('span', { 'class': 'sv' }, 'Sv ' + o.seviye + ' · ' + o.unvan),
      h('span', { 'class': 'seri-etiket', title: 'Üst üste çalışılan gün' }, 'Seri ', h('b', {}, String(seriN)), ' gün')));
    ic.appendChild(cubuk);
    ic.appendChild(h('div', { 'class': 'xp-yazi' }, h('span', {}, o.seviyeXp + ' / ' + o.seviyeGerek + ' XP'), h('span', {}, 'Sv ' + (o.seviye + 1) + ' için ' + (o.seviyeGerek - o.seviyeXp) + ' XP')));
    if (ev.seviyeAtladi) { bildir('Seviye atladın!', 'Sv ' + o.seviye + ' · ' + o.unvan, '▲'); konfeti(); }
    ev.yeni.forEach(function (id) {
      var r = o.rozetler.filter(function (x) { return x.id === id; })[0];
      if (r) { bildir('Rozet açıldı: ' + r.ad, r.nasil, r.simge); if (!ev.seviyeAtladi) konfeti(); }
    });
  }
  var SELAMLAR = ['Bugün tek madde yeter. İlki zor olan.', 'Dün yaptığın bugünün XP’si değil; bugün yap.', 'Kelime kartları 5 dakika sürer, başlat.', 'Hata defteri en ucuz XP.', 'Seri bir günlük çalışmayla sürer.', 'Yavaş da olsa dolan çubuk dolar.'];
  var selamSira = 0;
  document.getElementById('fidan').addEventListener('click', function () {
    var f = this; f.classList.remove('salla'); void f.offsetWidth; f.classList.add('salla');
    bildir('Fidanın', SELAMLAR[selamSira++ % SELAMLAR.length], '♥');
  });
  bocekleriKur();
  /* Aynı ekranın yeniden çiziminde (Sil, kayıt, süzgeç...) kaydırma konumu ve kullanıcının açtığı kimlikli <details> bölümleri korunur (D1: Sil sayfayı başa atıyordu).
     Sekme değişimi yenile() değil ciz() yolundan gelir; başa gitmesi bozulmaz. Yalnız ekleme formları (`*-ekle-detay`) kayıttan sonra kapanır (NB2); `hepsi=true` (senkron/gün değişimi) onları da korur. */
  function yenile(hepsi) {
    var y = window.scrollY, acik = [];
    try {
      Array.prototype.forEach.call(document.querySelectorAll('details[id]'), function (d) { if (d.open && (hepsi === true || !/-ekle-detay$/.test(d.id))) acik.push(d.id); });
    } catch (e) { }
    ciz();
    acik.forEach(function (k) { var d = document.getElementById(k); if (d) d.open = true; });
    window.scrollTo(0, y);
  }

  /* ---------- Bugün: teşvik katmanı ---------- */
  var PLAN_SEKME = { kelime: '#kelime', calisma: '#calis', hata: '#hata', deneme: '#deneme' };
  function kartPlan(bg) {
    var plan = L.gunlukPlan(durum, bg);
    var biten = plan.filter(function (p) { return p.bitti; }).length;
    var tamam = biten === plan.length;
    var ara = L.araMesaji(durum.calisma, bg, durum.bosluk, L.bosluAyar(durum.ayar.bosluk).taban);
    var kart = h('div', { 'class': 'kart plan' },
      h('div', { 'class': 'satir' }, h('h3', { style: 'margin:0' }, 'Bugünün planı'), h('span', { 'class': 'bosluk' }), h('span', { 'class': 'soluk' }, biten + ' / ' + plan.length)),
      h('div', { 'class': 'cubuk', style: 'margin:.5rem 0', role: 'progressbar', 'aria-valuenow': biten, 'aria-valuemin': 0, 'aria-valuemax': plan.length, 'aria-label': 'Günün planı' },
        h('i', { style: 'width:' + (plan.length ? biten / plan.length * 100 : 0) + '%' })));
    if (ara && !tamam && !biten) kart.appendChild(h('p', { 'class': 'soluk' }, ara.gun + ' gündür ara var, sorun değil. Bugün tek bir maddeyle başla; ilki yeter.'));
    // Bu çizimde yeni tamamlanan maddeler (tik animasyonu için). İlk açılışta hepsi "görüldü" sayılır.
    var gorulen = oyunHafiza ? (oyunHafiza.plan && oyunHafiza.plan.tarih === bg ? oyunHafiza.plan.liste : []) : null;
    var biten_ = plan.filter(function (p) { return p.bitti; }).map(function (p) { return p.anahtar; });
    planBiten = { tarih: bg, liste: (gorulen || []).concat(biten_.filter(function (a) { return (gorulen || []).indexOf(a) < 0; })) };
    var ODUL = { calisma: function (p) { return '+' + p.dk + ' XP'; }, hata: function () { return '+' + L.XP_KURAL.hataCozuldu + ' XP'; }, deneme: function () { return '+' + L.XP_KURAL.deneme + ' XP'; } };
    plan.forEach(function (p) {
      var yeni = p.bitti && gorulen && gorulen.indexOf(p.anahtar) < 0;
      kart.appendChild(h('a', { href: PLAN_SEKME[p.anahtar], 'class': 'plan-satir' + (p.bitti ? ' bitti' : '') },
        h('span', { 'class': 'tik' + (yeni ? ' yeni' : ''), 'aria-hidden': 'true' }, p.bitti ? '✓' : ''),
        h('span', { 'class': 'ad' }, h('strong', {}, p.baslik), h('span', { 'class': 'soluk' }, ' · ' + p.ayrinti)),
        ODUL[p.anahtar] ? h('span', { 'class': 'odul', title: 'Kazanacağın XP' }, ODUL[p.anahtar](p)) : null,
        h('span', { 'class': 'sr-only' }, p.bitti ? 'tamamlandı' : 'yapılacak')));
    });
    if (tamam) kart.appendChild(h('p', { 'class': 'tamam' }, 'Bugünlük tamam. Dinlen; yarın aynı yerden devam.'));
    return kart;
  }
  function kartBasvuru(bg) {
    var liste = L.basvuruDurumu(durum.ayar.tarihler, bg);
    if (!liste.length) return null;
    return h('div', { 'class': 'kart', style: 'border-color:var(--uyari)' },
      h('h3', {}, 'Başvuru takvimi'),
      liste.slice(0, 3).map(function (b) {
        return h('p', { style: 'margin:.25rem 0' }, h('strong', {}, b.ad), b.durum === 'acik'
          ? ' başvurusu açık: son gün ' + tarihTR(b.kapanis) + ' (' + (b.gun === 0 ? 'bugün' : b.gun + ' gün kaldı') + ')'
          : ' başvurusu ' + b.gun + ' gün sonra açılıyor (' + tarihTR(b.acilis) + ' – ' + tarihTR(b.kapanis) + ')');
      }),
      h('p', { 'class': 'soluk' }, 'Başvuruyu kaçırırsan sınava giremezsin. Tarihler taslak; ais.osym.gov.tr’den doğrula.'));
  }
  function kartYol(bg) {
    var parcalar = ['yds', 'ales-sayisal'].map(function (k) { return L.hedefYolu(durum, bg, k); }).filter(Boolean);
    if (!parcalar.length) return null;
    return h('div', { 'class': 'kart' }, h('h3', {}, 'Hedefe yol'), parcalar.map(function (y) {
      var birim = y.sinav === 'YDS' ? 'puan' : 'net';
      return h('p', { style: 'margin:.35rem 0' }, h('strong', {}, y.sinav + ' '), 'şu an ' + y.son + ', hedef ' + y.hedef + ' ' + birim + '. ',
        y.tamam ? 'Hedefe ulaştın; seviyeyi koru.'
          : y.sinavAd + '’e ' + y.hafta + ' hafta var: haftada ≈ ' + y.haftalik + ' ' + birim + ' artış yeter.');
    }));
  }
  function kartOzet(bg) {
    var o = L.haftalikOzet(durum, bg);
    if (!o.bu && !o.once) return null;
    var fark = o.bu - o.once;
    return h('div', { 'class': 'kart' }, h('h3', {}, 'Haftanın özeti'),
      h('p', { style: 'margin:.25rem 0' }, o.gunSay + ' gün çalıştın, toplam ' + saatDk(o.bu) + '.',
        o.once ? (fark >= 0 ? ' Geçen haftadan ' + saatDk(fark) + ' fazla.' : ' Geçen hafta ' + saatDk(o.once) + ' idi; bu hafta ' + saatDk(-fark) + ' geride, hafta bitmedi.') : ''),
      o.enNeden && o.enNedenSay >= 2 ? h('p', { 'class': 'soluk' }, 'Son iki haftada en sık hata nedenin “' + o.enNeden + '” (' + o.enNedenSay + '). Bir sonraki denemede buna dikkat et.') : null);
  }

  /* ---------- Bugün ---------- */
  /* Seri: çalışma günleri + (o gün Boşluk cevabı ≥ taban) günleri. */
  function seriDetay(bg) { return typeof L.seriDetay === 'function' ? L.seriDetay(durum.calisma, bg, durum.bosluk, L.bosluAyar(durum.ayar.bosluk).taban) : null; }
  function seriHesapla(bg) { var d = seriDetay(bg); return d ? d.seri : L.seri(durum.calisma, bg, durum.bosluk, L.bosluAyar(durum.ayar.bosluk).taban); }
  /* Tek dokunuşla Boşluk: Bugün'ün en üstünde büyük bağlantı. */
  function bosluGiris(bg) {
    var d = L.bosluDurumu(durum, bg), kalan = L.bosluKuyruk(durum, bg).kalan;
    return h('a', { id: 'bosluk-ac', 'class': 'bosluk-ac', href: '#bosluk' },
      h('span', { 'class': 'bosluk-ac-ust' }, h('strong', {}, 'Boşluk'), ' · bugün ' + d.sayi + '/' + d.hedef),
      h('span', { 'class': 'bosluk-ac-alt' }, kalan ? kalan + ' madde sırada, tek dokunuşla başla' : 'Sırada madde yok'));
  }
  function ekranBugun() {
    var bg = bugun(), kok = h('div');
    kok.appendChild(bosluGiris(bg));
    kok.appendChild(h('a', { id: 'soru-modu-ac', 'class': 'soru-ac', href: '#soru-modu' }, h('strong', {}, 'Soru modu'), h('span', { 'class': 'soluk' }, ' · tek soru, karışık sıra')));
    kok.appendChild(h('h2', { 'class': 'sr-only' }, 'Bugün'));
    var bas = kartBasvuru(bg); if (bas) kok.appendChild(bas);
    kok.appendChild(kartPlan(bg));

    // Sınav geri sayımı: en yakın sınav tam kart, diğerleri tek satır
    var tarihler = durum.ayar.tarihler.slice().sort(function (a, b) { return a.tarih < b.tarih ? -1 : 1; });
    var gelecek = tarihler.filter(function (t) { return L.geriSayim(t.tarih, bg) >= 0; });
    if (!gelecek.length) {
      kok.appendChild(h('div', { 'class': 'kart' }, h('div', { 'class': 'etiket' }, 'Sınav tarihi yok'), h('a', { href: '#ayar' }, 'Ayarlar’dan ekle')));
    } else {
      var t0 = gelecek[0], g0 = L.geriSayim(t0.tarih, bg);
      kok.appendChild(h('div', { 'class': 'kart boss' },
        h('div', { 'class': 'etiket' }, 'Boss · ' + t0.ad + ' · ' + tarihTR(t0.tarih) + (t0.dogrulandi ? '' : ' · taslak tarih, ÖSYM’den doğrula')),
        h('div', { 'class': 'sayac' }, String(g0), ' ', h('small', {}, g0 === 0 ? 'bugün' : 'gün kaldı')),
        h('div', { 'class': 'cubuk hp', role: 'img', 'aria-label': 'Sınava kalan süre, 150 günlük ölçekte', title: '150 günlük ölçek' },
          h('i', { style: 'width:' + Math.max(2, Math.min(100, g0 / 150 * 100)) + '%' }))));
      var digerleri = gelecek.slice(1, 3);
      if (digerleri.length) {
        var sat = h('p', { 'class': 'sinav-satir' });
        digerleri.forEach(function (t, i) {
          var g = L.geriSayim(t.tarih, bg);
          if (i) sat.appendChild(document.createTextNode(' · '));
          sat.appendChild(h('span', {}, t.ad + ' · ' + g + ' gün'));
        });
        kok.appendChild(sat);
      }
    }

    var yol = kartYol(bg); if (yol) kok.appendChild(yol);
    var oz = kartOzet(bg); if (oz) kok.appendChild(oz);

    // Hafta + seri: yan yana
    var hb = L.haftaBasi(bg), gunler = L.haftalik(durum.calisma, hb);
    var toplam = gunler.reduce(function (a, b) { return a + b; }, 0);
    var hedefDk = durum.ayar.haftalikSaat * 60;
    var enBuyuk = Math.max.apply(null, gunler.concat([30]));
    var adlar = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
    var bgIdx = L.gunFarki(hb, bg);
    var hafta = h('div', { 'class': 'kart' },
      h('h3', {}, 'Bu hafta'),
      h('div', { 'class': 'sayac' }, saatDk(toplam), ' ', h('small', {}, '/ ' + durum.ayar.haftalikSaat + ' sa')),
      h('div', { 'class': 'cubuk', role: 'progressbar', 'aria-valuenow': Math.min(100, Math.round(toplam / hedefDk * 100)), 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': 'Haftalık hedef' },
        h('i', { style: 'width:' + Math.min(100, toplam / hedefDk * 100) + '%' })),
      h('div', { 'class': 'hafta' }, gunler.map(function (dk, i) {
        return h('div', { 'class': i === bgIdx ? 'bugun' : '', title: saatDk(dk) }, h('i', { style: 'height:' + Math.max(2, dk / enBuyuk * 56) + 'px' }), adlar[i]);
      })));

    var sd = seriDetay(bg), seriN = sd ? sd.seri : seriHesapla(bg);
    var tekrar = L.bugunTekrar(durum.kelime, bg).length;
    var tum = 0, bitti = 0;
    KONULAR.forEach(function (g) { g.konular.forEach(function (k) { tum++; bitti += (durum.konu[k] || 0) / 2; }); });
    var seriAlt = null;
    if (sd) {
      if (seriN > 0) seriAlt = h('p', { 'class': 'soluk' }, 'Bu hafta dinlenme günün: ' + (sd.hakVar ? 'var' : 'kullanıldı'));
      else seriAlt = h('p', { 'class': 'soluk' }, sd.toplamGun > 0 ? 'Toplam ' + sd.toplamGun + ' gün çalıştın. Bir çalışma kaydı yeni seriyi başlatır.' : 'Bir çalışma kaydı seriyi başlatır.');
    } else seriAlt = h('p', { 'class': 'soluk' }, seriN ? 'Bugün çalışırsan seri sürer.' : 'Bir çalışma kaydı seriyi başlatır.');
    var seri = h('div', { 'class': 'kart', id: 'seri-kart' },
      h('h3', {}, 'Seri'),
      h('div', { 'class': 'sayac' }, String(seriN), ' ', h('small', {}, 'gün')),
      seriAlt);
    kok.appendChild(h('div', { 'class': 'izgara iki' }, hafta, seri));

    // Kelime tekrarı + konu ilerlemesi: tek satır
    kok.appendChild(h('p', { 'class': 'bugun-ozet' },
      tekrar ? h('a', { href: '#kelime' }, tekrar + ' kart bekliyor') : 'Bekleyen kart yok', ' · ',
      h('a', { href: '#konu' }, 'Konular %' + Math.round(tum ? bitti / tum * 100 : 0))));

    // Son denemeler: katlı
    var satirlar = Object.keys(SINAVLAR).map(function (k) {
      var d = durum.deneme.filter(function (x) { return x.sinav === k; }).sort(function (a, b) { return a.tarih < b.tarih ? 1 : -1; })[0];
      if (!d) return null;
      var deger = L.denemeDeger(d);
      return h('tr', {}, h('td', {}, h('span', { 'class': 'rozet ' + SINAVLAR[k].sinif }, SINAVLAR[k].kisa)), h('td', {}, tarihTR(d.tarih)),
        h('td', { 'class': 'sayi' }, k === 'yds' ? deger + ' puan (' + L.ydsHarf(deger) + ')' : deger + ' net'),
        h('td', { 'class': 'sayi soluk' }, k === 'yds' ? 'hedef ' + durum.ayar.ydsHedef : (k === 'ales-sayisal' ? 'hedef ' + durum.ayar.alesHedefNet + ' net' : '')));
    }).filter(Boolean);
    kok.appendChild(h('details', { 'class': 'kart katli', id: 'son-denemeler' }, h('summary', {}, 'Son denemeler'),
      satirlar.length ? h('div', { 'class': 'kaydir' }, h('table', {}, h('tbody', {}, satirlar)))
        : h('div', { 'class': 'bos' }, 'Henüz deneme yok. İlk deneme baz çizgin olur: ', h('a', { href: '#deneme' }, 'ekle'))));

    // Rozet rafı: katlı
    var oy = L.oyuncu(durum, KONU_TOPLAM), acilan = oy.rozetler.filter(function (r) { return r.acik; }).length;
    kok.appendChild(h('details', { 'class': 'kart katli', id: 'rozet-raf' },
      h('summary', {}, 'Rozetler ' + acilan + '/' + oy.rozetler.length),
      h('div', { 'class': 'raf' }, oy.rozetler.map(function (r) {
        return h('div', { 'class': 'raf-rozet ' + (r.acik ? 'acik' : 'kilit') + (yeniRozetler[r.id] ? ' yeni' : '') },
          h('span', { 'class': 'simge', 'aria-hidden': 'true' }, r.acik ? r.simge : '?'),
          h('div', {}, h('b', {}, r.ad), h('small', {}, r.nasil), h('span', { 'class': 'sr-only' }, r.acik ? 'açıldı' : 'kilitli')));
      })),
      h('p', { 'class': 'soluk', style: 'margin:.75rem 0 0' }, 'XP: çalışma dakikası, deneme (+' + L.XP_KURAL.deneme + '), çözülen hata (+' + L.XP_KURAL.hataCozuldu + '), kart kutusu başına +' + L.XP_KURAL.kartKutu + ', konular. Hepsi kayıtlarından hesaplanır; sildiğin kayıt XP’yi de siler.')));

    // Yedek hatırlatması: katlı
    var veriVar = durum.calisma.length + durum.deneme.length + durum.hata.length + durum.kelime.length > 0;
    var sy = durum.ayar.sonYedek;
    if (veriVar && (!sy || L.gunFarki(sy, bg) > 14)) {
      kok.appendChild(h('details', { 'class': 'kart katli uyari-katli', id: 'yedek-hatirlatma' }, h('summary', {}, 'Yedek hatırlatması'),
        h('p', {}, sy ? 'Son yedeğin ' + tarihTR(sy) + '.' : 'Henüz yedek almadın.', ' Tarayıcı verisi silinirse kayıtlar gider.'),
        h('a', { href: '#ayar', 'class': 'dugme' }, 'Yedek al')));
    }
    return kok;
  }

  /* ---------- Çalışma ---------- */
  function zamanBaslangic() { try { return +localStorage.getItem(ZAMAN_ANAHTAR) || 0; } catch (e) { return 0; } }
  function zamanYaz(v) { try { if (v) localStorage.setItem(ZAMAN_ANAHTAR, String(v)); else localStorage.removeItem(ZAMAN_ANAHTAR); } catch (e) { } }
  var pomSonTik = 0; // son Pomodoro ana düğme dokunuşu (ms); ekran yenilense de korunur
  var POM_ANAHTAR = 'ales-yds-takip:pomodoro', POM_SES = 'ales-yds-takip:pomodoro-ses', ZAMAN_MOD = 'ales-yds-takip:zaman-mod';
  function pomKayit() { try { return window.Pomodoro.kayitDogrula(JSON.parse(localStorage.getItem(POM_ANAHTAR))); } catch (e) { return null; } }
  function pomYaz(k) { try { if (k) localStorage.setItem(POM_ANAHTAR, JSON.stringify(k)); else localStorage.removeItem(POM_ANAHTAR); } catch (e) { } }
  function pomSesAcik() { try { return localStorage.getItem(POM_SES) === '1'; } catch (e) { return false; } }
  function zamanModOku() { try { var m = localStorage.getItem(ZAMAN_MOD); if (m === 'serbest' || m === 'pomodoro') return m; } catch (e) { } return pomKayit() ? 'pomodoro' : 'serbest'; }
  function zamanModYaz(m) { try { localStorage.setItem(ZAMAN_MOD, m); } catch (e) { } }
  function ekranCalis() {
    var kok = h('div'); kok.appendChild(h('h2', {}, 'Çalışma günlüğü'));
    var onDk = null;

    var dkGirdi = h('input', { type: 'number', min: '1', max: '1440', step: '1', inputmode: 'numeric', required: true });
    var sinavSec = h('select', {}, secenekler(CALISMA_ALANLARI, 'yds'));
    var konuGirdi = h('input', { type: 'text', maxlength: '80', placeholder: 'ör. Passive, Yaş problemleri', list: 'konu-oneri' });
    var tarihGirdi = h('input', { type: 'date', value: bugun(), max: bugun(), required: true });
    var notGirdi = h('input', { type: 'text', maxlength: '200' });
    var hata = h('p', { 'class': 'hata-metni', role: 'alert' });
    var oneri = h('datalist', { id: 'konu-oneri' });
    KONULAR.forEach(function (g) { g.konular.forEach(function (k) { oneri.appendChild(h('option', { value: k })); }); });

    // Zamanlayıcı: Serbest (kronometre) ya da Pomodoro. İkisi de başlangıç zamanını saklar, yenilemeye dayanıklıdır.
    var P = window.Pomodoro;
    var zamanGoster = h('div', { 'class': 'zaman', 'aria-live': 'off' }, '00:00');
    var baslat = h('button', { 'class': 'ana', type: 'button' });
    var bitir = h('button', { type: 'button' }, 'Bitir ve forma aktar');
    function pad2(n) { return (n < 10 ? '0' : '') + n; }
    function guncelleZaman() {
      var b = zamanBaslangic();
      var sn = b ? Math.floor((Date.now() - b) / 1000) : 0;
      zamanGoster.textContent = pad2(Math.floor(sn / 60)) + ':' + pad2(sn % 60);
      baslat.textContent = b ? 'Sıfırla' : 'Başlat';
      bitir.disabled = !b;
    }
    baslat.addEventListener('click', function () {
      if (zamanBaslangic()) zamanYaz(0); else zamanYaz(Date.now());
      guncelleZaman();
    });
    bitir.addEventListener('click', function () {
      var b = zamanBaslangic(); if (!b) return;
      var dk = Math.max(1, Math.round((Date.now() - b) / 60000));
      zamanYaz(0); guncelleZaman(); dkGirdi.value = dk; dkGirdi.focus();
    });
    var serbestKutu = h('div', { id: 'zm-serbest-kutu' }, zamanGoster,
      h('div', { 'class': 'satir', style: 'justify-content:center' }, baslat, bitir),
      h('p', { 'class': 'soluk', style: 'text-align:center;margin-top:.5rem' }, 'Sayfayı yenilesen de devam eder.'));

    var pFaz = h('div', { id: 'pom-faz', 'class': 'pom-faz' });
    var pSaat = h('div', { id: 'pom-saat', 'class': 'zaman', 'aria-live': 'off' }, '25:00');
    var pCubuk = h('div', { 'class': 'cubuk pom-cubuk' }, h('i', { id: 'pom-dolgu', style: 'width:0%' }));
    var pAna = h('button', { id: 'pom-ana', 'class': 'ana', type: 'button' });
    var pIkinci = h('button', { id: 'pom-ikinci', type: 'button' });
    var pSifirla = h('button', { id: 'pom-sifirla', type: 'button', 'class': 'kucuk' }, 'Sıfırla');
    var pNot = h('p', { id: 'pom-not', 'class': 'soluk', style: 'text-align:center;margin:.5rem 0 0' });
    var sesKutu = h('input', { id: 'pom-ses', type: 'checkbox', checked: pomSesAcik() });
    sesKutu.addEventListener('change', function () { try { localStorage.setItem(POM_SES, sesKutu.checked ? '1' : '0'); } catch (e) { } });
    var pa = durum.ayar.pomodoro;
    var sureGirdi = { calis: null, mola: null, uzun: null, tur: null };
    var sureAlan = [['calis', 'Çalışma (dk)'], ['mola', 'Mola (dk)'], ['uzun', 'Uzun mola (dk)'], ['tur', 'Uzun molaya tur']].map(function (x) {
      sureGirdi[x[0]] = h('input', { id: 'pom-ayar-' + x[0], type: 'number', min: String(P.SINIR[x[0]][0]), max: String(P.SINIR[x[0]][1]), step: '1', inputmode: 'numeric', value: String(pa[x[0]]) });
      return alan(x[1], sureGirdi[x[0]]);
    });
    var sureKaydet = h('button', { id: 'pom-ayar-kaydet', type: 'button', 'class': 'kucuk' }, 'Süreleri kaydet');
    sureKaydet.addEventListener('click', function () {
      durum.ayar.pomodoro = P.ayar({ calis: sureGirdi.calis.value, mola: sureGirdi.mola.value, uzun: sureGirdi.uzun.value, tur: sureGirdi.tur.value });
      kaydet(); yenile();
    });
    var pomKutu = h('div', { id: 'zm-pomodoro-kutu' }, pFaz, pSaat, pCubuk,
      h('div', { 'class': 'satir', style: 'justify-content:center;margin-top:.5rem' }, pAna, pIkinci, pSifirla), pNot,
      h('details', { 'class': 'pom-ayar' }, h('summary', {}, 'Süreler ve ses'),
        h('div', { 'class': 'form' }, sureAlan), h('div', { 'class': 'satir' }, sureKaydet),
        h('label', { 'class': 'pom-ses-etiket' }, sesKutu, ' Tur bitince kısa ses çal (varsayılan kapalı)')));

    function pomBeep() {
      if (!pomSesAcik()) return;
      try {
        var C = window.AudioContext || window.webkitAudioContext; if (!C) return;
        var c = new C(), o = c.createOscillator(), g = c.createGain();
        o.frequency.value = 660; g.gain.value = 0.08; o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + 0.25);
      } catch (e) { }
    }
    var pomBitisBildirildi = false;
    function pomGuncelle() {
      var k = pomKayit(), a = durum.ayar.pomodoro;
      pAna.hidden = pIkinci.hidden = false;
      if (!k) {
        pFaz.textContent = 'Hazır · ' + a.calis + ' dk çalışma, ' + a.mola + ' dk mola';
        pSaat.textContent = P.saatMetni(a.calis * 60); pCubuk.firstChild.style.width = '0%';
        pAna.textContent = 'Başlat'; pIkinci.hidden = true; pSifirla.hidden = true; pNot.textContent = '';
        pomKutu.removeAttribute('data-faz'); pomKutu.removeAttribute('data-bitti'); return;
      }
      var d = P.durumu(k, Date.now()), ad = k.faz === 'calis' ? 'Çalışma' : k.faz === 'uzun' ? 'Uzun mola' : 'Mola';
      pSifirla.hidden = false;
      pomKutu.setAttribute('data-faz', k.faz); pomKutu.setAttribute('data-bitti', d.bitti ? '1' : '0');
      pFaz.textContent = ad + (k.faz === 'calis' ? ' · tur ' + P.turSirasi(a, k.tur) + '/' + a.tur : '') + (d.bitti ? ' · bitti' : '');
      pSaat.textContent = P.saatMetni(d.kalanSn); pCubuk.firstChild.style.width = Math.round(d.oran * 100) + '%';
      if (k.faz === 'calis') {
        pAna.textContent = d.bitti ? 'Kaydet ve molaya geç' : 'Erken bitir ve kaydet'; pIkinci.hidden = true;
        pNot.textContent = d.bitti ? 'Tur bitti. Dokununca ' + k.sureDk + ' dk günlüğe yazılır.' : 'Konu ve alan, aşağıdaki formdan alınır.';
      } else {
        pAna.textContent = d.bitti ? 'Sonraki tura başla' : 'Molayı atla'; pIkinci.hidden = true;
        pNot.textContent = d.bitti ? 'Mola bitti.' : '';
      }
      if (d.bitti && !pomBitisBildirildi) { pomBitisBildirildi = true; document.title = '● ' + ad + ' bitti · ALES · YDS Takip'; pomBeep(); }
      if (!d.bitti) { pomBitisBildirildi = false; if (document.title.charAt(0) === '●') document.title = 'ALES · YDS Takip'; }
    }
    function pomSonraki(k) {
      var s = P.sonrakiFaz(durum.ayar.pomodoro, k);
      pomYaz(P.baslat(durum.ayar.pomodoro, s.faz, s.tur, Date.now()));
    }
    pAna.addEventListener('click', function () {
      if (Date.now() - pomSonTik < 700) return; pomSonTik = Date.now(); // çift dokunuş ikinci kez ilerletmesin
      var k = pomKayit(), a = durum.ayar.pomodoro;
      if (!k) { pomYaz(P.baslat(a, 'calis', 1, Date.now())); pomBitisBildirildi = false; pomGuncelle(); return; }
      if (k.faz === 'calis') {
        var dk = P.calismaDk(k, Date.now());
        if (dk > 0) {
          durum.calisma.push({ id: id(), tarih: bugun(), sinav: sinavSec.value, konu: konuGirdi.value.trim(), dk: dk, not: 'Pomodoro' });
          kaydet();
        }
        pomSonraki(k); pomBitisBildirildi = false;
        document.title = 'ALES · YDS Takip';
        yenile(); return;
      }
      pomSonraki(k); // mola bitti ya da atlandı: sıradaki tur çalışması
      pomBitisBildirildi = false; document.title = 'ALES · YDS Takip'; pomGuncelle();
    });
    pSifirla.addEventListener('click', function () { pomYaz(null); pomBitisBildirildi = false; document.title = 'ALES · YDS Takip'; pomGuncelle(); });

    var modSerbest = h('button', { id: 'zm-serbest', type: 'button', 'class': 'zm-sekme' }, 'Serbest');
    var modPom = h('button', { id: 'zm-pomodoro', type: 'button', 'class': 'zm-sekme' }, 'Pomodoro');
    function modUygula(m) {
      zamanModYaz(m);
      modSerbest.setAttribute('aria-pressed', m === 'serbest' ? 'true' : 'false'); modPom.setAttribute('aria-pressed', m === 'pomodoro' ? 'true' : 'false');
      serbestKutu.hidden = m !== 'serbest'; pomKutu.hidden = m !== 'pomodoro';
      if (m === 'pomodoro') pomGuncelle(); else guncelleZaman();
    }
    modSerbest.addEventListener('click', function () { modUygula('serbest'); });
    modPom.addEventListener('click', function () { modUygula('pomodoro'); });
    modUygula(zamanModOku());
    tikKur(function () { if (zamanModOku() === 'pomodoro') pomGuncelle(); else guncelleZaman(); });

    kok.appendChild(h('div', { 'class': 'kart', id: 'zamanlayici' }, h('div', { 'class': 'satir' }, h('h3', { style: 'margin:0' }, 'Zamanlayıcı'), h('span', { 'class': 'bosluk' }),
      h('div', { 'class': 'zm-grup', role: 'group', 'aria-label': 'Zamanlayıcı türü' }, modSerbest, modPom)), serbestKutu, pomKutu));

    var form = h('form', { 'class': 'kart', novalidate: true, onsubmit: function (e) {
      e.preventDefault();
      var dk = Math.round(sayi(dkGirdi.value));
      if (!(dk >= 1 && dk <= 1440)) { hata.textContent = 'Süreyi 1–1440 dakika arasında gir.'; dkGirdi.focus(); return; }
      if (!tarihGirdi.value) { hata.textContent = 'Tarih seç.'; return; }
      durum.calisma.push({ id: id(), tarih: tarihGirdi.value, sinav: sinavSec.value, konu: konuGirdi.value.trim(), dk: dk, not: notGirdi.value.trim() });
      kaydet(); yenile();
    } },
      h('h3', {}, 'Çalışma ekle'),
      h('div', { 'class': 'form' }, alan('Tarih', tarihGirdi), alan('Alan', sinavSec), alan('Süre (dk)', dkGirdi), alan('Konu', konuGirdi), alan('Not', notGirdi),
        h('div', {}, h('button', { 'class': 'ana', type: 'submit' }, 'Kaydet'))), oneri, hata);
    kok.appendChild(form);

    var liste = durum.calisma.slice().sort(function (a, b) { return a.tarih < b.tarih ? 1 : (a.tarih > b.tarih ? -1 : 0); }).slice(0, 40);
    var kart = h('div', { 'class': 'kart' }, h('h3', {}, 'Son kayıtlar'));
    if (!liste.length) kart.appendChild(h('div', { 'class': 'bos' }, 'Henüz kayıt yok.'));
    else kart.appendChild(h('div', { 'class': 'kaydir' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Tarih'), h('th', {}, 'Alan'), h('th', {}, 'Konu'), h('th', { 'class': 'sayi' }, 'Süre'), h('th', {}, ''))),
      h('tbody', {}, liste.map(function (c) {
        return h('tr', {}, h('td', {}, tarihTR(c.tarih)), h('td', {}, h('span', { 'class': 'rozet ' + c.sinav }, CALISMA_ALANLARI[c.sinav] || c.sinav)),
          h('td', {}, c.konu || '', c.not ? h('div', { 'class': 'soluk' }, c.not) : null), h('td', { 'class': 'sayi' }, saatDk(c.dk)),
          h('td', {}, h('button', { 'class': 'kucuk tehlike', type: 'button', 'aria-label': 'Kaydı sil', onclick: function () {
            if (!onayla('Bu çalışma kaydı silinsin mi?')) return;
            sil('calisma', c.id); kaydet(); yenile();
          } }, 'Sil')));
      })))));
    kok.appendChild(kart);
    return kok;
  }


  /* ---------- Okuma (hızlı okuma) ---------- */
  function ekranOkuma() {
    return window.OkumaEkran.ekran({
      h: h, durum: function () { return durum; }, kaydet: function () { kaydet(); }, yenile: function () { yenile(); },
      sil: sil, id: id, bugun: bugun, onayla: onayla
    });
  }

  /* ---------- Soru çöz ---------- */
  var SORU_ANAHTAR = 'ales-yds-takip:soru-kronometre';
  var suresizIleti = '';
  var sonKayitMs = 0, sonEkleMs = 0; // çift dokunuş korumaları: ekran yenilendikten sonra da geçerli olsun diye modül düzeyinde (kayıt sonrası ~450 ms / Süresiz ekle sonrası ~700 ms içindeki ikinci dokunuş yok sayılır)
  var basiliAcik = false; // Kâğıttan çözdüm'deki "Basılı test…" bağlantısı Süreli test'te Basılı test katını açık getirir (bir kez)
  function soruOku() { try { var o = JSON.parse(localStorage.getItem(SORU_ANAHTAR) || 'null'); return o && +o.t > 0 ? o : null; } catch (e) { return null; } }
  function soruYaz(o) { try { if (o) localStorage.setItem(SORU_ANAHTAR, JSON.stringify(o)); else localStorage.removeItem(SORU_ANAHTAR); } catch (e) { } }
  function snMetin(sn) { return sn >= 3600 ? Math.floor(sn / 3600) + ':' + ('0' + Math.floor(sn % 3600 / 60)).slice(-2) + ':' + ('0' + sn % 60).slice(-2) : Math.floor(sn / 60) + ':' + ('0' + sn % 60).slice(-2); }
  function ekranSoru() {
    var kok = h('div');
    var E = window.SoruEkran, par = hashParam();
    var ileti = suresizIleti; suresizIleti = ''; // Süresiz ekle sonrası onay: yenilemeden sonra bir kez görünür (B3c)
    var oneri = h('datalist', { id: 'soru-konu-oneri' });
    KONULAR.forEach(function (g) { g.konular.forEach(function (k) { oneri.appendChild(h('option', { value: k })); }); });
    kok.appendChild(oneri);

    // Tek soru kronometresi
    var sinavSec = h('select', {}, secenekler(CALISMA_ALANLARI, 'yds'));
    var konuGirdi = h('input', { type: 'text', maxlength: '80', placeholder: 'ör. Passive, Yaş problemleri', list: 'soru-konu-oneri' });
    var kayitli = soruOku();
    if (kayitli) { sinavSec.value = kayitli.sinav || sinavSec.value; konuGirdi.value = kayitli.konu || ''; }
    var zamanGoster = h('div', { 'class': 'zaman', 'aria-live': 'off' }, '00:00');
    var sayacGoster = h('div', { 'class': 'soluk', style: 'text-align:center', 'aria-live': 'off' });
    var baslat = h('button', { 'class': 'ana', type: 'button' }, 'Soruyu başlat');
    var sonraki = h('button', { 'class': 'ana', type: 'button' }, 'Çözüldü, sonraki');
    var durdur = h('button', { type: 'button' }, 'Çözüldü, bitir');
    var iptal = h('button', { 'class': 'tehlike', type: 'button' }, 'İptal');
    function bugunSoruSay() { return durum.soruKayit.filter(function (r) { return r.tarih === bugun(); }).reduce(function (a, r) { return a + r.soru; }, 0); }
    function guncelle() {
      var o = soruOku(), sn = o ? Math.floor((Date.now() - o.t) / 1000) : 0;
      zamanGoster.textContent = pad2(Math.floor(sn / 60)) + ':' + pad2(sn % 60);
      baslat.hidden = !!o; sonraki.hidden = !o; durdur.hidden = !o; iptal.hidden = !o;
      sayacGoster.textContent = o ? 'Bugün çözülen: ' + bugunSoruSay() : '';
    }
    function pad2(n) { return (n < 10 ? '0' : '') + n; }
    function kaydetSoru() {
      var o = soruOku(); if (!o) return false;
      if (Date.now() - sonKayitMs < 450) return false; // iki hızlı dokunuş: ikinci kayıt yazılmaz
      var sn = Math.max(1, Math.round((Date.now() - o.t) / 1000));
      durum.soruKayit.push({ id: id(), tarih: bugun(), sinav: sinavSec.value, konu: konuGirdi.value.trim(), soru: 1, sn: sn, guncel: Date.now() });
      sonKayitMs = Date.now();
      return true;
    }
    baslat.addEventListener('click', function () { if (soruOku()) return; /* süren kayıtta başlangıç zamanı sıfırlanmaz */ soruYaz({ t: Date.now(), sinav: sinavSec.value, konu: konuGirdi.value.trim() }); guncelle(); });
    sonraki.addEventListener('click', function () {
      if (!kaydetSoru()) return;
      soruYaz({ t: Date.now(), sinav: sinavSec.value, konu: konuGirdi.value.trim() }); kaydet(); yenile();
    });
    durdur.addEventListener('click', function () { if (!kaydetSoru()) return; soruYaz(null); kaydet(); yenile(); });
    iptal.addEventListener('click', function () { if (!onayla('Bu sorunun süresi kaydedilmeden silinsin mi?')) return; soruYaz(null); guncelle(); });
    guncelle();
    tikKur(guncelle);
    var kronometre = h('div', { 'class': 'sd-blok' }, h('h3', {}, 'Soru kronometresi'),
      h('div', { 'class': 'form' }, alan('Alan', sinavSec), alan('Konu', konuGirdi)),
      zamanGoster, sayacGoster,
      h('div', { 'class': 'satir', style: 'justify-content:center;margin-top:.5rem' }, baslat, sonraki, durdur, iptal),
      h('p', { 'class': 'soluk', style: 'text-align:center;margin-top:.5rem' }, 'Her soru için süre tutulur; “Çözüldü, sonraki” kaydeder ve yeni soruyu hemen başlatır. Sayfayı yenilesen de devam eder.'));

    // Süresiz hızlı giriş
    var hSinav = h('select', {}, secenekler(CALISMA_ALANLARI, 'yds'));
    var hKonu = h('input', { type: 'text', maxlength: '80', placeholder: 'ör. Passive, Yaş problemleri', list: 'soru-konu-oneri' });
    var hSoru = h('input', { type: 'number', min: '1', max: '2000', step: '1', inputmode: 'numeric', value: '10', required: true });
    var hTarih = h('input', { type: 'date', value: bugun(), max: bugun(), required: true });
    var hHata = h('p', { 'class': 'hata-metni', role: 'alert' });
    var suresiz = h('form', { 'class': 'sd-blok', novalidate: true, onsubmit: function (e) {
      e.preventDefault();
      if (Date.now() - sonEkleMs < 700) return; // iki hızlı dokunuş tek kayıt
      var n = Math.round(sayi(hSoru.value));
      if (!(n >= 1 && n <= 2000)) { hHata.textContent = 'Soru sayısını 1–2000 arasında gir.'; hSoru.focus(); return; }
      if (!hTarih.value) { hHata.textContent = 'Tarih seç.'; return; }
      durum.soruKayit.push({ id: id(), tarih: hTarih.value, sinav: hSinav.value, konu: hKonu.value.trim(), soru: n, guncel: Date.now() });
      suresizIleti = n + ' soru eklendi.'; sonEkleMs = Date.now();
      kaydet(); yenile();
    } },
      h('h3', {}, 'Süresiz ekle'),
      h('p', { 'class': 'soluk', style: 'margin-top:0' }, 'Süre tutmadan, “şu konudan şu kadar soru çözdüm” diye gir. Çalışma süresine/XP’ye eklenmez.'),
      h('div', { 'class': 'form' }, alan('Tarih', hTarih), alan('Alan', hSinav), alan('Konu', hKonu), alan('Soru sayısı', hSoru),
        h('div', {}, h('button', { 'class': 'ana', type: 'submit' }, 'Soruları ekle'))), hHata,
      h('p', { 'class': 'soluk', role: 'status', style: 'margin:.5rem 0 0' }, ileti));

    // Konuya göre özet
    var konuSay = {};
    durum.soruKayit.forEach(function (r) {
      var ad = r.konu || 'Konu belirtilmemiş', k = r.sinav + '|' + ad;
      var o = konuSay[k] || (konuSay[k] = { sinav: r.sinav, ad: ad, soru: 0, bugun: 0, sn: 0, sure: 0 });
      o.soru += r.soru; if (r.tarih === bugun()) o.bugun += r.soru;
      if (r.sn > 0) { o.sn += r.sn; o.sure += r.soru; }
    });
    var konuListe = Object.keys(konuSay).map(function (k) { return konuSay[k]; }).sort(function (a, b) { return b.soru - a.soru; });
    var ozetKart = konuListe.length ? h('div', { 'class': 'kaydir' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Alan'), h('th', {}, 'Konu'), h('th', { 'class': 'sayi' }, 'Bugün'), h('th', { 'class': 'sayi' }, 'Toplam'), h('th', { 'class': 'sayi' }, 'Ort. süre'))),
      h('tbody', {}, konuListe.map(function (o) {
        return h('tr', {}, h('td', {}, h('span', { 'class': 'rozet ' + o.sinav }, CALISMA_ALANLARI[o.sinav] || o.sinav)), h('td', {}, o.ad),
          h('td', { 'class': 'sayi' }, o.bugun ? String(o.bugun) : '—'), h('td', { 'class': 'sayi' }, String(o.soru)),
          h('td', { 'class': 'sayi soluk' }, o.sure ? snMetin(Math.round(o.sn / o.sure)) : '—'));
      })))) : h('div', { 'class': 'bos' }, 'Henüz çözülen soru kaydı yok.');

    // Geçmiş
    var gecmis = h('div', {});
    if (!durum.soruKayit.length) gecmis.appendChild(h('div', { 'class': 'bos' }, 'Henüz soru kaydı yok.'));
    else {
      var topSoru = durum.soruKayit.reduce(function (a, r) { return a + r.soru; }, 0);
      var sureli = durum.soruKayit.filter(function (r) { return r.sn > 0; });
      var sureSoru = sureli.reduce(function (a, r) { return a + r.soru; }, 0), sureSn = sureli.reduce(function (a, r) { return a + r.sn; }, 0);
      gecmis.appendChild(h('p', {}, 'Bugün ', h('strong', {}, bugunSoruSay() + ' soru'), ' · toplam ', h('strong', {}, topSoru + ' soru'),
        sureSoru ? [' · ortalama ', h('strong', {}, snMetin(Math.round(sureSn / sureSoru))), ' / soru'] : null));
      var sirali = durum.soruKayit.slice().sort(function (a, b) { return a.tarih === b.tarih ? (b.guncel || 0) - (a.guncel || 0) : (a.tarih < b.tarih ? 1 : -1); }).slice(0, 60);
      gecmis.appendChild(h('div', { 'class': 'kaydir' }, h('table', {},
        h('thead', {}, h('tr', {}, h('th', {}, 'Tarih'), h('th', {}, 'Alan'), h('th', {}, 'Konu'), h('th', { 'class': 'sayi' }, 'Soru'), h('th', { 'class': 'sayi' }, 'Süre'), h('th', {}, ''))),
        h('tbody', {}, sirali.map(function (r) {
          return h('tr', {}, h('td', {}, tarihTR(r.tarih)), h('td', {}, h('span', { 'class': 'rozet ' + r.sinav }, CALISMA_ALANLARI[r.sinav] || r.sinav)),
            h('td', {}, r.konu || ''), h('td', { 'class': 'sayi' }, String(r.soru)), h('td', { 'class': 'sayi' }, r.sn > 0 ? snMetin(r.sn) : '—'),
            h('td', {}, h('button', { 'class': 'kucuk tehlike', type: 'button', 'aria-label': 'Kaydı sil', onclick: function () {
              if (!onayla('Bu soru kaydı silinsin mi?')) return;
              sil('soruKayit', r.id); kaydet(); yenile();
            } }, 'Sil')));
        })))));
    }

    /* Tek bölüm modu (Paket F): açılışta yalnız üç kart + soluk satır; her kart/bağlantı kendi ekranını açar (?ac=), orada yalnız o bölüm görünür. Hiçbir işlev kalkmadı. */
    var BOLUM_AD = { test: 'Süreli test', ekle: 'Soru bankam', kagit: 'Kâğıttan çözdüm', gecmis: 'Geçmiş' };
    var bolum = Object.prototype.hasOwnProperty.call(BOLUM_AD, par.ac) ? par.ac
      : par.konu ? 'test' // "Bu konudan çöz" (#soru?konu=…): doğrudan Süreli test, konu seçili (B4)
      : (!('ac' in par) && kayitli) ? 'kagit' // süren soru kronometresi bölümü kaybettirmez (B3b)
      : null; // yok ya da bilinmeyen ac: açılış
    var ozetPanel = E.panel('özet'); // banka sayısını açılış kartına bildirir; yalnız Soru bankam ekranında görünür
    function baslikKaldir(el) { var b = el && el.querySelector && el.querySelector('h4'); if (b) b.parentNode.removeChild(b); return el; }

    function testBolumu() {
      var coz = E.panel('coz'), cevap = E.panel('cevap'), acik = basiliAcik; basiliAcik = false;
      var pdf = coz && coz.querySelector('.sc-pdf'); // Test PDF'si hazırla: ayarlarla aynı panelde yaşar, basılı test grubuna taşınır
      var basili = h('details', { id: 'sd-basili', 'class': 'sd-alt', open: acik }, h('summary', {}, 'Basılı test: PDF ve cevaplar'), pdf, cevap);
      if (acik) setTimeout(function () { var c = document.getElementById('sb-cevap'); if (c && c.scrollIntoView) { try { c.scrollIntoView({ block: 'start' }); } catch (e) { } } }, 250); // bağlantıyla açıldıysa "Kâğıttaki cevaplarımı gir" görünür alanda
      return h('section', { id: 'sd-test', 'class': 'kart sd-bolum' }, coz, basili);
    }
    function ekleBolumu() {
      var paket = E.panel('paket');
      var sonuc = paket && paket.querySelector('#sb-paket-sonuc');
      var dPaket = h('details', { id: 'sd-paket-ac', 'class': 'sd-alt' }, h('summary', {}, 'Yedekle ve taşı'), baslikKaldir(paket)); // bölümün tek katlı alt başlığı
      if (sonuc && sonuc.textContent) dPaket.open = true; // içe aktarma sonucu yenilemeden sonra da görünsün
      var liste = ozetPanel && ozetPanel.querySelector('#sb-liste'); // sınav listesi PDF düğmesinin ALTINA taşınır (özet ve düğme ilk ekranda)
      if (liste) liste.parentNode.removeChild(liste);
      return [h('section', { id: 'sd-ekle', 'class': 'kart sd-bolum' }, ozetPanel, E.panel('içe-aktar'), E.panel('doğrulama'), liste ? h('div', { 'class': 'sb-panel' }, liste) : null), h('section', { id: 'sd-paket', 'class': 'kart sd-bolum' }, dPaket, soruPaylasPaneli())];
    }
    var govde = null, bolumEkran = null;
    var sayfaBaslik = h('h2', {}, 'Soru çöz');
    if (bolum) {
      var icerik = bolum === 'test' ? [testBolumu()]
        : bolum === 'ekle' ? [h('div', { id: 'soru-banka', 'class': 'sd-grup' }, ekleBolumu())]
        : bolum === 'kagit' ? [h('section', { id: 'sd-kagit', 'class': 'kart sd-bolum' }, kronometre, suresiz, h('p', { 'class': 'soluk', style: 'margin:.5rem 0 0' }, h('a', { id: 'sd-basili-bag', href: '#soru?ac=test', onclick: function () { basiliAcik = true; } }, 'Basılı test çözdüysen cevaplarını buradan gir')))]
        : [h('section', { id: 'sd-ozet', 'class': 'kart sd-bolum' }, h('h3', {}, 'Konuya göre'), ozetKart),
          h('section', { id: 'sd-gecmis', 'class': 'kart sd-bolum' }, h('h3', {}, 'Son kayıtlar'), gecmis)];
      if (bolum === 'test') icerik = [h('div', { id: 'soru-banka', 'class': 'sd-grup' }, icerik)]; // QB5: banka panellerinin kökü
      /* Kronometre sürerken #soru kâğıt bölümünü gösterir; açılışa dönüş yolu kapanmasın diye geri bağlantısı DOKUNMA ANINDA bakar (başlat sonrası çizim yenilenmez) ve bilinmeyen ac ile açılışa gider. */
      bolumEkran = h('div', { id: 'sd-ekran' }, h('div', { 'class': 'sd-ust' }, h('a', { id: 'sd-geri', 'class': 'sd-geri', href: '#soru', onclick: function (e) { if (soruOku()) { e.preventDefault(); location.hash = '#soru?ac=ana'; } } }, '← Soru çöz'), h('h2', {}, BOLUM_AD[bolum])), icerik);
      sayfaBaslik.hidden = true;
    }

    // Açılış: tek soru, üç yol (banka boşsa tek yol); soluk satır kâğıt ve geçmişe götürür
    govde = h('div', { id: 'sc-govde' }, h('p', { 'class': 'soluk', style: 'margin:0' }, 'Soru bankasına bakılıyor…'));
    var karar = h('section', { id: 'soru-karar', 'class': 'sc-karar', 'data-adim': 'soru' }, govde,
      h('p', { id: 'sc-soluk', 'class': 'soluk sc-soluk' }, h('a', { id: 'sc-kagit', href: '#soru?ac=kagit' }, 'Kâğıttan çözdüm'), ' · ', h('a', { id: 'sc-gecmis', href: '#soru?ac=gecmis' }, 'Geçmiş')));
    karar.hidden = !!bolum;
    function acilisaDon() { if (bolumEkran) bolumEkran.hidden = true; sayfaBaslik.hidden = false; karar.hidden = false; }
    function kararCiz(o) {
      govde.textContent = '';
      if (o.soru === 0) {
        if (bolum === 'test') acilisaDon(); // boş bankada Süreli test anlamsız: sessizce açılış
        govde.appendChild(h('div', { 'class': 'kart' },
          h('h3', {}, bolum === 'test' ? 'Test için önce soru ekle' : 'Önce soru ekle'),
          h('p', {}, o.hata ? 'Soru bankası açılamadı; kâğıttan çözdüklerini aşağıdan girebilirsin.' : 'Bir deneme PDF’i ya da resmi ekle; sorular cihazında okunur, dışarı çıkmaz.'),
          h('a', { id: 'sc-ekle', 'class': 'dugme ana sc-tek', href: '#soru?ac=ekle' }, 'PDF ya da resim seç')));
        return;
      }
      govde.appendChild(h('p', { id: 'sc-ozet', 'class': 'soluk' }, o.soru + ' soru bankada. Ne yapmak istiyorsun?'));
      govde.appendChild(h('div', { 'class': 'sc-kartlar' },
        h('a', { id: 'sc-hizli', 'class': 'dugme sc-kart ana', href: '#soru-modu' }, h('strong', {}, 'Hemen çöz'), h('span', {}, 'Süresiz, tek tek. Boş vaktin için.')),
        h('a', { id: 'sc-test', 'class': 'dugme sc-kart', href: '#soru?ac=test' }, h('strong', {}, 'Süreli test'), h('span', {}, 'Belli sayıda soru, sonunda sonuç.')),
        h('a', { id: 'sc-banka', 'class': 'dugme sc-kart', href: '#soru?ac=ekle' }, h('strong', {}, 'Soru bankam'), h('span', {}, 'Soru ekle, kontrol et, yedekle.'))));
    }
    if (ozetPanel) E.dinle(function (o) { if (!document.body.contains(karar)) return false; kararCiz(o); return true; });
    else kararCiz({ soru: 0, hata: true });
    kok.appendChild(sayfaBaslik);
    kok.appendChild(karar);
    if (bolumEkran) kok.appendChild(bolumEkran);
    if (par.konu && bolum === 'test') setTimeout(function () { var b = document.getElementById('sb-test-baslat'); if (b && b.scrollIntoView) { try { b.scrollIntoView({ block: 'center' }); } catch (e) { } } }, 0); // "Testi başlat" ekranda (ekstra dokunuş yok)
    return kok;
  }

  /* ---------- Deneme ---------- */
  var ALES_TUR = { 'ales-sayisal': 'sayisal', 'ales-sozel': 'sozel' };
  /* ALES neti -> tahmini puan aralığı. Yalnızca Emre'nin girdiği GERÇEK sonuçlardan hesaplanır. */
  function tahminAraligi(sinavKey, net) {
    var tur = ALES_TUR[sinavKey]; if (!tur) return null;
    var t = L.alesTahmin(durum.alesSonuc, tur, net);
    return t ? { metin: '≈ ' + t.alt + '–' + t.ust + ' puan', t: t } : null;
  }
  function kartAlesSonuc() {
    var tur = h('select', {}, secenekler({ sayisal: 'ALES Sayısal', sozel: 'ALES Sözel' }, 'sayisal'));
    var tarih = h('input', { type: 'date', value: bugun(), max: bugun(), required: true });
    var net = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'ör. 36,5', required: true });
    var puan = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'ör. 71,2', required: true });
    var hata = h('p', { 'class': 'hata-metni', role: 'alert' });
    var kart = h('div', { 'class': 'sd-blok' },
      h('p', { 'class': 'soluk' }, 'Puan tahmini için: ÖSYM katsayı yayımlamıyor; puan her oturumun ortalamasına bağlı. Bu yüzden net → puan tahmini yalnız senin gerçek sonuçlarından kurulur: ne kadar çok girersen aralık o kadar daralır. Net = o bölümün (sayısal ya da sözel) neti.'),
      h('form', { novalidate: true, onsubmit: function (e) {
        e.preventDefault();
        var n = sayi(net.value), p = sayi(puan.value);
        if (!(n >= 0 && n <= 50)) { hata.textContent = 'Net 0–50 arasında olmalı.'; return; }
        if (!(p > 0 && p <= 100)) { hata.textContent = 'Puan 0–100 arasında olmalı.'; return; }
        if (!tarih.value) { hata.textContent = 'Tarih seç.'; return; }
        durum.alesSonuc.push({ id: id(), tur: tur.value, tarih: tarih.value, net: n, puan: p, guncel: Date.now() });
        kaydet(); yenile();
      } }, h('div', { 'class': 'form' }, alan('Bölüm', tur), alan('Tarih', tarih), alan('Net', net), alan('Puan', puan),
        h('div', {}, h('button', { type: 'submit' }, 'Sonuç ekle'))), hata));
    durum.alesSonuc.slice().sort(function (a, b) { return a.tarih < b.tarih ? 1 : -1; }).forEach(function (s) {
      kart.appendChild(h('div', { 'class': 'konu' }, h('span', { 'class': 'ad' }, tarihTR(s.tarih) + ' · ' + (s.tur === 'sayisal' ? 'Sayısal' : 'Sözel') + ' · ' + s.net + ' net → ' + s.puan + ' puan'),
        h('button', { 'class': 'kucuk tehlike', type: 'button', 'aria-label': 'Sonucu sil', onclick: function () {
          if (!onayla('Bu ALES sonucu silinsin mi?')) return;
          sil('alesSonuc', s.id); kaydet(); yenile();
        } }, 'Sil')));
    });
    var hp = durum.ayar.alesHedefPuan, gn = L.alesHedefNet(durum.alesSonuc, 'sayisal', hp);
    if (gn != null) kart.appendChild(h('p', {}, h('strong', {}, hp + ' puan'), ' için ALES Sayısal’da yaklaşık ', h('strong', {}, String(gn) + ' net'), ' gerekir (tahmin).'));
    return kart;
  }
  var denemeGrafikSinav = 'yds';
  var sonDenemeId = null; // yalnız bellekte: Deneme sekmesindeki "son kayıt" sonuç kartı (saklanan alan değil)
  function sinavVar(k) { return Object.prototype.hasOwnProperty.call(SINAVLAR, k); }
  function sayiYaz(v) { return typeof v === 'number' && isFinite(v) ? String(Math.round(v * 100) / 100).replace('.', ',') : '—'; }
  function farkYaz(v) { return (v > 0 ? '+' : v < 0 ? '−' : '') + sayiYaz(Math.abs(v)); }
  function ekranDeneme() {
    var kok = h('div'); kok.appendChild(h('h2', {}, 'Denemeler'));
    var par = hashParam();
    if (par.son) sonDenemeId = par.son;
    // bozuk/bilinmeyen sınav anahtarlı kayıtlar atlanır (ekran boş kalmaz)
    var gecerli = durum.deneme.filter(function (d) { return d && sinavVar(d.sinav); });

    // Sıradaki adım: yalnız ipucu, hiçbir şeyi engellemez; sayılar Logic.denemeOnerisi çıktısından
    var oner = L.denemeOnerisi(gecerli, bugun()) || {};
    var cumle = oner.durum === 'bekle' ? 'Son deneme ' + oner.gun + ' gün önce, sıradaki ~' + oner.kalan + ' gün sonra'
      : oner.durum === 'zamani-geldi' ? 'Son denemenin üstünden ' + oner.gun + ' gün oldu' : 'İlk denemen baz çizgin';
    var alt = oner.durum === 'ilk' || !oner.durum ? 'Bu ilk nokta, sonraki denemelerin kıyas noktası olur.' : 'İstersen şimdi bir test çöz, istersen kâğıt denemenin sonucunu gir.';
    var detay = h('details', { id: 'deneme-ekle-detay', 'class': 'kart sd' });
    if (!gecerli.length) detay.open = true;
    var adim = h('section', { id: 'deneme-adim', 'class': 'kart sc-karar', 'data-adim': 'deneme' },
      h('h3', {}, cumle), h('p', { 'class': 'soluk' }, alt),
      h('div', { 'class': 'satir sc-ikili' },
        h('a', { 'class': 'dugme' + (gecerli.length ? ' ana' : ''), href: '#soru?ac=test' }, 'Test çöz'),
        h('button', { type: 'button', onclick: function () {
          detay.open = true;
          try { detay.scrollIntoView({ block: 'start' }); } catch (e) { }
          var g = detay.querySelector('input,select'); if (g) { try { g.focus({ preventScroll: true }); } catch (e) { } }
        } }, 'Sonucu gir')));
    kok.appendChild(adim);

    // Kayıt sonrası sonuç kartı
    var sonD = sonDenemeId ? durum.deneme.filter(function (d) { return d.id === sonDenemeId; })[0] : null;
    var sonuc = sonD && sinavVar(sonD.sinav) ? L.denemeSonuc(durum.deneme, sonD, durum.ayar) : null;
    if (sonuc) {
      var yd = sonD.sinav === 'yds', birim = sonuc.birim || (yd ? 'puan' : 'net');
      var satirlar = [];
      if (typeof sonuc.onceki === 'number') {
        satirlar.push(h('li', {}, 'Önceki ' + SINAVLAR[sonD.sinav].kisa + ': ', h('strong', {}, sayiYaz(sonuc.onceki) + ' ' + birim), typeof sonuc.fark === 'number' ? ' · fark ' + farkYaz(sonuc.fark) : ''));
      } else satirlar.push(h('li', {}, 'Bu, ' + SINAVLAR[sonD.sinav].kisa + ' için ilk kayıt: sonrakiler bununla kıyaslanır.'));
      if (typeof sonuc.son3Ort === 'number') satirlar.push(h('li', {}, 'Son 3 deneme ortalaması: ', h('strong', {}, sayiYaz(sonuc.son3Ort) + ' ' + birim)));
      if (typeof sonuc.hedefFark === 'number') satirlar.push(h('li', {}, sonuc.hedefFark > 0 ? 'Hedefe kalan: ' : 'Hedefin üstünde: ', h('strong', {}, sayiYaz(Math.abs(sonuc.hedefFark)) + ' ' + birim)));
      var yanlisVar = !yd && sonD.yanlis > 0;
      kok.appendChild(h('section', { id: 'deneme-sonuc', 'class': 'kart', role: 'status' },
        h('h3', {}, 'Son kayıt · ' + SINAVLAR[sonD.sinav].kisa + ' · ' + tarihTR(sonD.tarih)),
        h('p', { 'class': 'dn-buyuk' }, sayiYaz(sonuc.deger) + ' ' + birim, yd ? ' (' + L.ydsHarf(sonuc.deger) + ')' : ''),
        h('ul', { 'class': 'dn-liste' }, satirlar),
        // testten (sb-) gelen denemenin yanlışları test sonucundan zaten hata defterine eklenir: elle forma götürmek çift girişe yol açar (B9)
        yanlisVar && /^sb-/.test(String(sonD.id)) ? h('a', { id: 'deneme-hata-gor', 'class': 'dugme', href: '#hata' }, 'Hata defterinde gör')
          : yanlisVar ? h('a', { id: 'deneme-hataya', 'class': 'dugme', href: '#hata?ekle=1&alan=ales&tarih=' + encodeURIComponent(sonD.tarih) }, 'Yanlışlarını hata defterine ekle') : null));
    }

    // Deneme ekle formu (katlı)
    var tarih = h('input', { type: 'date', value: bugun(), max: bugun(), required: true });
    var sinav = h('select', {}, secenekler(SINAVLAR, 'yds'));
    var soru = h('input', { type: 'number', min: '1', max: '200', value: '80', inputmode: 'numeric' });
    var dogru = h('input', { type: 'number', min: '0', max: '200', inputmode: 'numeric' });
    var yanlis = h('input', { type: 'number', min: '0', max: '200', inputmode: 'numeric', value: '0' });
    var yanlisKutu = alan('Yanlış', yanlis); yanlisKutu.hidden = true;
    var notG = h('input', { type: 'text', maxlength: '200', placeholder: 'ör. süre yetmedi, tam deneme' });
    var hata = h('p', { 'class': 'hata-metni', role: 'alert' });
    sinav.addEventListener('change', function () {
      soru.value = SINAVLAR[sinav.value].soru;
      yanlisKutu.hidden = !SINAVLAR[sinav.value].ales;
    });
    detay.appendChild(h('summary', {}, 'Deneme sonucu ekle'));
    detay.appendChild(h('form', { novalidate: true, onsubmit: function (e) {
      e.preventDefault();
      var d = { sinav: sinav.value, soru: Math.round(sayi(soru.value)), dogru: Math.round(sayi(dogru.value)), yanlis: SINAVLAR[sinav.value].ales ? Math.round(sayi(yanlis.value) || 0) : 0 };
      var hatalar = L.dogrula(d);
      if (!tarih.value) hatalar.unshift('Tarih seç.');
      if (hatalar.length) { hata.textContent = hatalar.join(' '); return; }
      d.id = id(); d.tarih = tarih.value; d.not = notG.value.trim();
      durum.deneme.push(d); kaydet(); denemeGrafikSinav = d.sinav; sonDenemeId = d.id; yenile();
    } },
      h('div', { 'class': 'form' }, alan('Tarih', tarih), alan('Sınav', sinav), alan('Soru sayısı', soru), alan('Doğru', dogru), yanlisKutu, alan('Not', notG),
        h('div', {}, h('button', { 'class': 'ana', type: 'submit' }, 'Kaydet'))), hata,
      h('p', { 'class': 'soluk' }, 'YDS: puan = doğru × 1,25 (80 soruda), yanlış doğruyu götürmez. ALES: 4 yanlış 1 doğruyu götürür, net = doğru − yanlış/4. Bölüm denemesinde soru sayısını değiştir.')));
    kok.appendChild(detay);

    // Grafik
    var secici = h('div', { 'class': 'sekme-sec', role: 'group', 'aria-label': 'Grafik sınavı' }, Object.keys(SINAVLAR).map(function (k) {
      return h('button', { type: 'button', 'aria-pressed': k === denemeGrafikSinav ? 'true' : 'false', onclick: function () { denemeGrafikSinav = k; yenile(); } }, SINAVLAR[k].kisa);
    }));
    var seri = gecerli.filter(function (d) { return d.sinav === denemeGrafikSinav; }).sort(function (a, b) { return a.tarih < b.tarih ? -1 : (a.tarih > b.tarih ? 1 : 0); });
    var g = h('div', { 'class': 'kart' }, h('div', { 'class': 'satir' }, h('h3', { style: 'margin:0' }, 'Gidişat'), h('span', { 'class': 'bosluk' }), secici));
    if (!seri.length) g.appendChild(h('div', { 'class': 'bos', style: 'margin-top:.75rem' }, 'Bu sınav için deneme yok.'));
    else {
      var yds = denemeGrafikSinav === 'yds';
      var hedef = yds ? durum.ayar.ydsHedef : (denemeGrafikSinav === 'ales-sayisal' ? durum.ayar.alesHedefNet : null);
      g.appendChild(cizgiGrafik(seri.map(function (d) { return { tarih: d.tarih, y: L.denemeDeger(d) }; }), hedef, yds ? 'puan' : 'net',
        SINAVLAR[denemeGrafikSinav].ad + ' deneme ' + (yds ? 'puanları' : 'netleri') + ', ' + seri.length + ' deneme'));
    }
    kok.appendChild(g);

    // Tüm denemeler: telefonda kart satırı (tarih + sınav tek satır, sonuç büyük)
    var liste = gecerli.slice().sort(function (a, b) { return a.tarih < b.tarih ? 1 : (a.tarih > b.tarih ? -1 : 0); });
    var kart = h('div', { 'class': 'kart' }, h('h3', {}, 'Tüm denemeler'));
    if (!liste.length) kart.appendChild(h('div', { 'class': 'bos' }, 'Henüz deneme yok.'));
    else liste.forEach(function (d) {
      var yd = d.sinav === 'yds', v = L.denemeDeger(d), t = yd ? null : tahminAraligi(d.sinav, v);
      kart.appendChild(h('div', { 'class': 'dn-satir' },
        h('div', { 'class': 'dn-sol' },
          h('div', {}, tarihTR(d.tarih) + ' ', h('span', { 'class': 'rozet ' + SINAVLAR[d.sinav].sinif }, SINAVLAR[d.sinav].kisa)),
          h('div', { 'class': 'soluk' }, d.dogru + (yd ? '' : '/' + d.yanlis) + '/' + d.soru + (d.not ? ' · ' + d.not : '')), t ? h('div', { 'class': 'tahmin' }, t.metin) : null),
        h('div', { 'class': 'dn-sag' }, h('strong', { 'class': 'dn-deger' }, yd ? v + ' (' + L.ydsHarf(v) + ')' : v + ' net')),
        h('button', { 'class': 'kucuk tehlike dn-sil', type: 'button', 'aria-label': 'Denemeyi sil', onclick: function () {
          if (!onayla('Bu deneme silinsin mi?')) return;
          sil('deneme', d.id); kaydet(); yenile();
        } }, 'Sil')));
    });
    kok.appendChild(kart);

    // Gerçek ALES sonuçların (puan tahmini için), katlı
    kok.appendChild(h('details', { id: 'deneme-ales', 'class': 'kart sd' }, h('summary', {}, 'Gerçek ALES sonuçların (puan tahmini için)'), kartAlesSonuc()));
    return kok;
  }

  /* ---------- Hata defteri ---------- */
  var hataFiltre = { sinav: 'hepsi', sadeceAcik: true }, hataSonKonu = null;
  function konuAnahtar(k) { return String(k === undefined || k === null ? '' : k).trim().toLocaleLowerCase('tr'); }
  /* L.hataOzet nedenler: nesne, [{neden,sayi}] ya da [[neden,adet]] olabilir; "Bilgi eksiği 2, Dikkat hatası 1" metni üretir. */
  function nedenMetni(n) {
    var l = [];
    if (Array.isArray(n)) n.forEach(function (x) { if (Array.isArray(x)) l.push([x[0], x[1]]); else if (x && typeof x === 'object') l.push([x.neden || x.ad || x.metin, x.sayi !== undefined ? x.sayi : x.adet]); });
    else if (n && typeof n === 'object') Object.keys(n).forEach(function (k) { l.push([k, n[k]]); });
    l.sort(function (a, b) { return b[1] - a[1]; });
    return l.map(function (x) { return x[0] + ' ' + x[1]; }).join(', ');
  }
  function ekranHata() {
    var kok = h('div'); kok.appendChild(h('h2', {}, 'Hata defteri'));
    var par = hashParam(), konuSuz = typeof par.konu === 'string' ? par.konu : null;
    /* Konu bağıyla (Konular rozeti, "Kayıtları göster") gelince bellekte kalmış alan/açık süzgeçleri sıfırlanır; yoksa rozetin söylediği kayıtlar
       "Süzgece uyan kayıt yok" ile gizlenir (B6). Aynı ziyaret içinde kullanıcının sonradan değiştirdiği süzgeç yenilemede korunur. */
    if (konuSuz === null) hataSonKonu = null;
    else if (hataSonKonu !== konuSuz) { hataSonKonu = konuSuz; hataFiltre.sinav = 'hepsi'; hataFiltre.sadeceAcik = true; }
    var ozet = L.hataOzet(durum.hata) || [];
    var acikSatirlar = ozet.filter(function (o) { return o.acik > 0; });
    var toplamAcik = acikSatirlar.reduce(function (a, o) { return a + o.acik; }, 0);

    // Şimdi kartı: tek soru, tek ana düğme
    var adim = h('section', { id: 'hata-adim', 'class': 'kart sc-karar', 'data-adim': 'hata' });
    if (!acikSatirlar.length) {
      adim.appendChild(h('h3', {}, 'Açık hata yok'));
      adim.appendChild(h('p', { 'class': 'soluk' }, durum.hata.length ? 'Tüm kayıtlar çözüldü. Soru çözerek yeni hata biriktirebilirsin.' : 'Yanlış yaptığın sorular burada birikir.'));
      adim.appendChild(h('a', { 'class': 'dugme', href: '#soru' }, 'Soru çöz'));
    } else {
      var ilk = acikSatirlar[0];
      adim.appendChild(h('h3', {}, toplamAcik + ' açık hata · en çok ' + ilk.konu + ' (' + ilk.acik + ')'));
      adim.appendChild(h('a', { 'class': 'dugme ana', href: '#soru?konu=' + encodeURIComponent(ilk.konu === 'Konu belirtilmemiş' ? '' : ilk.konu) }, 'Bu konudan çöz'));
    }
    kok.appendChild(adim);

    // Konu grupları
    if (acikSatirlar.length) {
      var gr = h('section', { id: 'hata-konular', 'class': 'kart', 'aria-label': 'Konulara göre açık hatalar' });
      acikSatirlar.forEach(function (o) {
        var bos = o.konu === 'Konu belirtilmemiş', kp = encodeURIComponent(bos ? '' : o.konu);
        var nm = nedenMetni(o.nedenler);
        gr.appendChild(h('div', { 'class': 'hk-satir' },
          h('div', { 'class': 'hk-bilgi' }, h('strong', {}, o.konu), ' ', h('span', { 'class': 'rozet ' + o.alan }, o.alan === 'ales' ? 'ALES' : 'YDS'),
            h('div', { 'class': 'soluk' }, o.acik + ' açık' + (nm ? ' · ' + nm : ''))),
          h('div', { 'class': 'hk-dugmeler' },
            bos ? null : h('a', { 'class': 'dugme', href: '#soru?konu=' + kp }, 'Bu konudan çöz'),
            h('a', { 'class': 'dugme', href: '#hata?konu=' + (bos ? encodeURIComponent('Konu belirtilmemiş') : kp) }, 'Kayıtları göster'))));
      });
      kok.appendChild(gr);
    }

    // Hata ekle (katlı; deneme bağından gelince hazır alanlarla açık)
    var tarih = h('input', { type: 'date', value: par.ekle && par.tarih && /^\d{4}-\d{2}-\d{2}$/.test(par.tarih) && par.tarih <= bugun() ? par.tarih : bugun(), max: bugun(), required: true });
    var sinav = h('select', {}, secenekler({ 'ales': 'ALES', 'yds': 'YDS / İngilizce' }, par.ekle && par.alan === 'ales' ? 'ales' : 'yds'));
    var konu = h('input', { type: 'text', maxlength: '80', list: 'hata-konu', required: true, placeholder: 'ör. Relative clauses' });
    var oneri = h('datalist', { id: 'hata-konu' }); KONULAR.forEach(function (g) { g.konular.forEach(function (k) { oneri.appendChild(h('option', { value: k })); }); });
    var neden = h('select', {}, NEDENLER.map(function (n) { return h('option', { value: n }, n); }));
    var notG = h('textarea', { maxlength: '600', placeholder: 'Neyi kaçırdım? Doğru mantık ne?' });
    var hata = h('p', { 'class': 'hata-metni', role: 'alert' });
    var ekleDetay = h('details', { id: 'hata-ekle-detay', 'class': 'kart sd' }, h('summary', {}, 'Hata ekle'),
      h('form', { novalidate: true, onsubmit: function (e) {
        e.preventDefault();
        if (!konu.value.trim()) { hata.textContent = 'Konu yaz.'; konu.focus(); return; }
        if (!tarih.value) { hata.textContent = 'Tarih seç.'; return; }
        durum.hata.push({ id: id(), tarih: tarih.value, sinav: sinav.value, konu: konu.value.trim(), neden: neden.value, not: notG.value.trim(), cozuldu: false });
        kaydet(); yenile();
      } },
        h('div', { 'class': 'form' }, alan('Tarih', tarih), alan('Alan', sinav), alan('Konu', konu), alan('Neden', neden),
          h('div', { 'class': 'genis' }, alan('Not', notG)), h('div', {}, h('button', { 'class': 'ana', type: 'submit' }, 'Kaydet'))), oneri, hata));
    if (par.ekle) ekleDetay.open = true;
    kok.appendChild(ekleDetay);

    // Kayıtlar
    var fSinav = h('select', { 'aria-label': 'Alan süzgeci', onchange: function () { hataFiltre.sinav = fSinav.value; yenile(); } },
      h('option', { value: 'hepsi', selected: hataFiltre.sinav === 'hepsi' }, 'Hepsi'),
      h('option', { value: 'ales', selected: hataFiltre.sinav === 'ales' }, 'ALES'),
      h('option', { value: 'yds', selected: hataFiltre.sinav === 'yds' }, 'YDS'));
    var fAcik = h('input', { type: 'checkbox', id: 'f-acik', checked: hataFiltre.sadeceAcik, onchange: function () { hataFiltre.sadeceAcik = fAcik.checked; yenile(); } });
    var liste = durum.hata.filter(function (x) {
      if (konuSuz !== null) { var kx = konuAnahtar(x.konu) || 'konu belirtilmemiş'; if (kx !== (konuAnahtar(konuSuz) || 'konu belirtilmemiş')) return false; }
      return (hataFiltre.sinav === 'hepsi' || x.sinav === hataFiltre.sinav) && (!hataFiltre.sadeceAcik || !x.cozuldu);
    }).sort(function (a, b) { return a.tarih < b.tarih ? 1 : (a.tarih > b.tarih ? -1 : 0); });
    var acikSayi = liste.filter(function (x) { return !x.cozuldu; }).length; // başlık görünen listeyle tutarlı (B6)

    var kart = h('div', { id: 'hata-kayitlar', 'class': 'kart', 'data-kaydir': konuSuz !== null ? '1' : false },
      h('div', { 'class': 'satir' }, h('h3', { style: 'margin:0' }, 'Kayıtlar (' + acikSayi + ' açık)'), h('span', { 'class': 'bosluk' }),
        fSinav, h('label', { 'for': 'f-acik', style: 'display:flex;gap:.4rem;align-items:center;margin:0' }, fAcik, 'Yalnız çözülmemiş')));
    if (konuSuz !== null) kart.appendChild(h('div', { 'class': 'hk-suzgec' }, h('span', {}, 'Konu: ' + (konuSuz || 'Konu belirtilmemiş')),
      h('a', { 'class': 'dugme', href: '#hata', 'aria-label': 'Konu süzgecini kaldır' }, '×')));
    if (!liste.length) kart.appendChild(h('div', { 'class': 'bos', style: 'margin-top:.75rem' }, durum.hata.length ? 'Süzgece uyan kayıt yok.' : 'Henüz kayıt yok.'));
    else liste.forEach(function (x) {
      var sbh = /^sbh-/.test(String(x.id));
      kart.appendChild(h('div', { 'class': 'hk-kayit' },
        h('div', { 'class': 'ad' }, h('strong', {}, x.konu || 'Konu belirtilmemiş'), ' ', h('span', { 'class': 'rozet ' + x.sinav }, x.sinav === 'ales' ? 'ALES' : 'YDS'),
          h('div', { 'class': 'soluk hk-alt', title: x.not || false }, tarihTR(x.tarih) + ' · ' + x.neden + (x.not ? ' · ' + x.not : ''))),
        h('button', { 'class': 'kucuk hk-d' + (x.cozuldu ? ' d2' : ''), type: 'button', 'aria-pressed': x.cozuldu ? 'true' : 'false', onclick: function () { x.cozuldu = !x.cozuldu; x.cozulduTarih = x.cozuldu ? bugun() : null; x.guncel = Date.now(); kaydet(); yenile(); } }, x.cozuldu ? 'Çözüldü' : 'Çözüldü yap'),
        sbh ? h('a', { 'class': 'dugme hk-d hata-tekrar-coz', href: '#soru-modu?soru=' + encodeURIComponent(String(x.id).slice(4)) }, 'Soruyu tekrar çöz') : null,
        h('button', { 'class': 'kucuk tehlike hk-d', type: 'button', 'aria-label': 'Kaydı sil', onclick: function () {
          if (!onayla('Bu hata kaydı silinsin mi?')) return;
          sil('hata', x.id); kaydet(); yenile();
        } }, 'Sil')));
    });
    kok.appendChild(kart);

    // Neden dağılımı (katlı)
    if (durum.hata.length >= 3) {
      var say = {}; durum.hata.forEach(function (x) { say[x.neden] = (say[x.neden] || 0) + 1; });
      var ks = Object.keys(say).sort(function (a, b) { return say[b] - say[a]; });
      kok.appendChild(h('details', { 'class': 'kart sd' }, h('summary', {}, 'Hangi nedenle yanlış yapıyorum?'),
        ks.map(function (k) { return h('div', { style: 'margin:.5rem 0' }, h('div', { 'class': 'satir' }, k, h('span', { 'class': 'bosluk' }), h('span', { 'class': 'soluk' }, String(say[k]))), h('div', { 'class': 'cubuk' }, h('i', { style: 'width:' + say[k] / durum.hata.length * 100 + '%' }))); })));
    }
    return kok;
  }

  /* ---------- Kelime ---------- */
  var kartOturum = { kuyruk: null, acik: false };

  /* ---------- Kelime havuzu (arayüz): mantık Logic.havuz* içinde; burada yalnız çağrı ve çizim ---------- */
  var havuzSonuc = ''; // #havuz-sonuc metni; ekran yenilense de görünür kalır, sekme değişince silinir
  var havuzAyarUyari = [];
  function binlik(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  /* Bugünün kotası kadar kartı havuzdan alır: tek kaydet(). Bir şey alındıysa true. */
  function havuzAlmaDene() {
    var r = L.havuzAl(durum, bugun(), Date.now());
    if (!r.alinan) return false;
    durum = r.durum; kartOturum.kuyruk = null; kaydet();
    return true;
  }
  function havuzIlk5() { // havuzdan yalnız ilk 5 İngilizce kısım (içerik başka hiçbir yere basılmaz)
    var cikti = [];
    for (var i = 0; i < durum.havuz.length && cikti.length < 5; i++) {
      var g = durum.havuz[i];
      if (g.iptal) continue;
      for (var j = 0; j < g.o.length && cikti.length < 5; j++) cikti.push(g.o[j].slice(0, g.o[j].indexOf('\t')));
    }
    return cikti;
  }
  function dosyaOku(f) {
    if (typeof f.text === 'function') return f.text();
    return new Promise(function (ok, red) { var r = new FileReader(); r.onload = function () { ok(String(r.result)); }; r.onerror = function () { red(r.error); }; r.readAsText(f); });
  }
  /* Metni havuza yükler, hemen ardından alma: toplam tek kaydet(). Dönüş: sonuç metni; eklenen yoksa durum değişmez. */
  function havuzYukleUygula(metin) {
    var simdi = Date.now(), r = L.havuzYukle(durum, metin, simdi), s = r.rapor;
    var m = s.satir + ' satır: ' + s.eklendi + ' eklendi, ' + s.yinelenen + ' yinelenen, ' + s.gecersiz + ' geçersiz';
    if (!s.eklendi) return { metin: m, degisti: false };
    var a = L.havuzAl(r.durum, bugun(), simdi);
    durum = a.durum;
    if (a.alinan) { m += ' · ' + a.alinan + ' kart bugüne alındı'; kartOturum.kuyruk = null; }
    kaydet();
    return { metin: m, degisti: true };
  }
  /* ---------- Paylaşım: kelime listesi (davetli hesap, sunucu) ve soru paketi (dosya) ---------- */
  function paylasimHatasi(r) { // sunucu reddi: kullanıcı cümlesi; eşitleme şeridini ve veriyi etkilemez
    if (r.durum === 403) return 'Bu özellik davetli hesaplar için';
    if (r.durum === 401) return 'Yeniden giriş yap';
    if (r.durum === 0) return 'Bağlantı yok; sonra yeniden dene';
    return 'İşlem başarısız (' + r.durum + ')';
  }
  /* Listedeki kelimeleri havuza ekler (kartta/havuzda olan atlanır), ardından bugünün kotası kadarını alır: tek kaydet(). */
  function listeyiHavuzaAl(govde) {
    var simdi = Date.now(), r = L.listeyiHavuzaEkle(durum, govde, simdi);
    var m = r.eklenen + ' kelime havuza eklendi, ' + r.atlanan + ' zaten vardı';
    if (!r.eklenen) return { metin: m, degisti: false };
    var a = L.havuzAl(r.durum, bugun(), simdi);
    durum = a.durum;
    if (a.alinan) { m += ' · ' + a.alinan + ' kart bugüne alındı'; kartOturum.kuyruk = null; }
    kaydet();
    return { metin: m, degisti: true };
  }
  function listePaylasPaneli() {
    var S = window.Sync;
    if (!S || !S.kullanilabilir || !S.liste) return null;
    var sonuc = h('p', { id: 'paylas-sonuc', 'class': 'soluk', role: 'status' });
    var kutu = h('div', { id: 'paylas-liste' });
    var ad = h('input', { id: 'paylas-ad', type: 'text', maxlength: '120', 'aria-label': 'Liste adı', placeholder: 'Liste adı' });
    function yaz(m, hata) { sonuc.className = hata ? 'hata-metni' : 'soluk'; sonuc.textContent = m; }
    function girisli() { if (S.durum().eposta) return true; yaz('Önce Google ile giriş yap.', true); return false; }
    function listele() {
      if (!girisli()) return;
      yaz('Yükleniyor…');
      S.liste.listele().then(function (r) {
        kutu.textContent = '';
        if (!r.ok) { yaz(paylasimHatasi(r), true); return; }
        var l = r.veri && Array.isArray(r.veri.listeler) ? r.veri.listeler : [];
        yaz(l.length ? '' : 'Paylaşılan liste yok.');
        l.forEach(function (x) {
          var al = h('button', { type: 'button', onclick: function () {
            al.disabled = true; yaz('Liste alınıyor…');
            S.liste.al(x.id).then(function (t) {
              al.disabled = false;
              if (!t.ok || !t.veri || !Array.isArray(t.veri.govde)) { yaz(t.ok ? 'Liste okunamadı' : paylasimHatasi(t), true); return; }
              var u = listeyiHavuzaAl(t.veri.govde);
              if (u.degisti) { havuzSonuc = u.metin; yenile(); } else yaz(u.metin);
            });
          } }, 'Havuza al');
          var kaldir = x.benim ? h('button', { type: 'button', 'class': 'havuz-tehlike', onclick: function () {
            if (!onayla('Bu liste paylaşımdan kalksın mı? Havuzuna dokunulmaz.')) return;
            S.liste.kaldir(x.id).then(function (t) { if (t.ok) listele(); else yaz(paylasimHatasi(t), true); });
          } }, 'Paylaşımı kaldır') : null;
          kutu.appendChild(h('div', { 'class': 'satir' }, h('span', {}, String(x.ad) + ' · ' + String(x.sahip_eposta || '') + ' · ' + binlik(Number(x.kelime_sayisi) || 0) + ' kelime'), al, kaldir));
        });
      });
    }
    function paylas() {
      if (!girisli()) return;
      var govde = L.listeGovdesi(durum);
      if (!govde.length) { yaz('Paylaşılacak havuz yok.', true); return; }
      yaz('Paylaşılıyor…');
      S.liste.yayinla(ad.value.trim() || 'Havuzum', govde).then(function (r) {
        if (r.ok) { yaz('Paylaşıldı: davetli kişiler Paylaşılanlar’dan alabilir.'); listele(); } else yaz(paylasimHatasi(r), true);
      });
    }
    return h('details', { id: 'havuz-paylas', 'class': 'sd-alt' }, h('summary', {}, 'Havuzu paylaş / Paylaşılanlar'),
      h('p', { 'class': 'soluk' }, 'Yalnız kelime ve karşılığı gider; kutuların, tekrar günlerin ve ilerlemen gitmez. Davetli hesaplar içindir.'),
      h('div', { 'class': 'satir' }, ad, h('button', { id: 'paylas-yayinla', type: 'button', onclick: paylas }, 'Havuzumu paylaş'),
        h('button', { id: 'paylas-goster', type: 'button', onclick: listele }, 'Paylaşılanlar')),
      sonuc, kutu);
  }
  /* Soru bankam: paylaşım paketi. Denemeler, testler, taslaklar ve kişisel alanlar girmez (Soru.paylasimPaketiUret). Dosya olarak iner. */
  function soruPaylasPaneli() {
    var E = window.SoruEkran;
    if (!E || !E.hazir || !window.SoruAkis || !window.Soru) return null;
    var sonuc = h('p', { id: 'sb-paylas-sonuc', 'class': 'soluk', role: 'status' });
    var kutular = h('div', { id: 'sb-paylas-sinavlar' }), secimler = [];
    var resim = h('input', { type: 'checkbox', id: 'sb-paylas-resim' });
    var indir = h('button', { id: 'sb-paylas-indir', 'class': 'ana', type: 'button' }, 'Paylaşım paketini indir');
    function yaz(m, hata) { sonuc.className = hata ? 'hata-metni' : 'soluk'; sonuc.textContent = m; }
    E.hazir.then(function (ctx) { return ctx ? ctx.depo.hepsi('sinavlar') : []; }).then(function (liste) {
      (liste || []).forEach(function (s) {
        var k = h('input', { type: 'checkbox', checked: true, 'aria-label': String(s.ad || s.id) });
        secimler.push({ id: s.id, kutu: k });
        kutular.appendChild(h('label', { 'class': 'sbp-onay' }, k, ' ' + String(s.ad || s.id)));
      });
    }, function () { });
    indir.addEventListener('click', function () {
      var secili = secimler.filter(function (x) { return x.kutu.checked; }).map(function (x) { return x.id; });
      if (secimler.length && !secili.length) { yaz('En az bir sınav seç.', true); return; }
      indir.disabled = true; yaz('Paket hazırlanıyor…');
      E.hazir.then(function (ctx) {
        if (!ctx) throw new Error('Soru bankası açılamadı');
        return window.SoruAkis.paketDisa(ctx, { resim: resim.checked });
      }).then(function (tam) {
        if (!tam || tam.hata) throw new Error(tam && tam.hata || 'paket üretilemedi');
        var p = window.Soru.paylasimPaketiUret(tam, { sinavlar: secili.length === secimler.length ? undefined : secili, resim: resim.checked });
        var blob = new Blob([JSON.stringify(p)], { type: 'application/json' }), url = URL.createObjectURL(blob);
        var link = h('a', { href: url, download: 'paylasim-paketi-' + bugun() + '.json' });
        link.style.display = 'none'; document.body.appendChild(link); link.click();
        setTimeout(function () { if (link.parentNode) link.parentNode.removeChild(link); URL.revokeObjectURL(url); }, 30000);
        yaz('Paket hazır: ' + p.sorular.length + ' soru, ' + p.sinavlar.length + ' sınav · dosya indirildi. Karşı taraf “Yedekten yükle” ile alır.');
      }).then(function () { indir.disabled = false; }, function (e) { indir.disabled = false; yaz('Paket hazırlanamadı: ' + (e && e.message || e), true); });
    });
    return h('details', { id: 'sd-paylas-ac', 'class': 'sd-alt' }, h('summary', {}, 'Paylaşım paketi'),
      h('p', { 'class': 'soluk' }, 'ÖSYM soruları, yalnız tanıdığın kişiyle paylaş. Çözüm geçmişin, denemelerin ve testlerin pakete girmez; taslak sorular da girmez.'),
      kutular,
      h('label', { 'class': 'sbp-onay', 'for': 'sb-paylas-resim' }, resim, ' Sayfa görüntüleri de dahil (dosya büyür)'),
      h('div', { 'class': 'satir' }, indir), sonuc);
  }
  function havuzBolum(bg) {
    var oz = L.havuzKota(durum, bg), n = oz.havuz;
    var durumMetin = 'Havuz: ' + (n ? binlik(n) + ' bekliyor' : 'boş') + ' · ' + (oz.kota === 0 ? 'duraklatıldı' : oz.kullanilan > oz.kota ? 'bugün ' + oz.kullanilan + ' alındı (kota ' + oz.kota + ')' : 'bugün ' + oz.kullanilan + '/' + oz.kota + ' alındı');
    var ilk = n ? havuzIlk5() : [];
    var tahmin = L.havuzTahmin(durum, bg);
    var boyut = L.durumBoyutu(durum);
    var sonuc = h('p', { id: 'havuz-sonuc', 'class': 'soluk', role: 'status' }, havuzSonuc);
    var metin = h('textarea', { id: 'havuz-metin', rows: '4', 'aria-label': 'Havuza eklenecek kelimeler', placeholder: 'her satıra bir kelime:\nenhance - geliştirmek\nboost = artırmak' });
    var dosya = h('input', { id: 'havuz-dosya', type: 'file', accept: '.txt,text/plain', multiple: true, hidden: true });
    function bildirSonuc(m) { havuzSonuc = m; sonuc.textContent = m; }
    function yuklemeBitir(m, degisti) {
      bildirSonuc(m.metin || m);
      if (degisti) yenile();
    }
    dosya.addEventListener('change', function () {
      var dosyalar = Array.prototype.slice.call(dosya.files || []);
      if (!dosyalar.length) return;
      Promise.all(dosyalar.map(function (f) { return dosyaOku(f).then(function (t) { return { ad: f.name, metin: t }; }); })).then(function (liste) {
        var u = havuzYukleUygula(L.dosyaSirala(liste).map(function (d) { return d.metin; }).join('\n'));
        dosya.value = ''; // aynı dosya yeniden seçilebilsin
        yuklemeBitir(u.metin, u.degisti);
      }, function () { dosya.value = ''; bildirSonuc('Dosya okunamadı; hiçbir şey değişmedi.'); });
    });
    var ekAl = function () { // bugüne bir kota kadar daha: yalnız bu tıklamada; ayar ve ertesi günün kotası değişmez
      var r = L.havuzAl(durum, bg, Date.now(), true);
      if (!r.alinan) { bildirSonuc('Şu an alınacak kelime yok.'); return; }
      durum = r.durum; kartOturum.kuyruk = null; kaydet(); havuzSonuc = r.alinan + ' kelime daha bugüne alındı'; yenile();
    };
    var ekAcik = n > 0 && oz.kota > 0 && oz.neden !== 'esik';
    var geri = function () {
      var r = L.havuzGeriAl(durum, Date.now());
      if (!r.silinen) { bildirSonuc('Geri alınacak yükleme yok.'); return; }
      durum = r.durum; kaydet(); havuzSonuc = r.silinen + ' bekleyen kelime geri alındı'; yenile();
    };
    var bosalt = function () {
      if (!n) { bildirSonuc('Havuz zaten boş.'); return; }
      if (!onayla('Havuzdaki bekleyen kelimelerin hepsi silinsin mi? Çalıştığın kartlara dokunulmaz.')) return;
      var r = L.havuzBosalt(durum, Date.now());
      durum = r.durum; kaydet(); havuzSonuc = r.silinen + ' bekleyen kelime geri alındı'; yenile();
    };
    return h('section', { id: 'havuz', 'class': 'kart havuz' }, h('h3', {}, 'Kelime havuzu'),
      h('p', { id: 'havuz-durum' }, durumMetin),
      h('p', { id: 'havuz-neden', 'class': 'soluk', hidden: oz.neden !== 'esik' }, oz.neden === 'esik' ? 'tekrarlar birikti, yeni kelime beklemede' : ''),
      h('div', { 'class': 'satir' }, h('button', { id: 'havuz-ek', 'class': 'ana', type: 'button', disabled: !ekAcik, onclick: ekAl }, '+' + Math.min(oz.kota, n) + ' kelime daha al')),
      h('p', { id: 'havuz-ornek', 'class': 'soluk', hidden: !ilk.length }, ilk.length ? 'Sıradaki: ' + ilk.join(', ') : ''),
      tahmin ? h('p', { id: 'havuz-tahmin', 'class': 'soluk' }, 'bu hızla havuz ' + binlik(tahmin.gun) + ' günde biter; sınava ' + tahmin.sinavGun + ' gün var') : null,
      boyut > L.HAVUZ_SABIT.SENKRON_UST_BAYT * 0.9 ? h('p', { id: 'havuz-boyut', 'class': 'havuz-uyari' }, 'Veri ' + binlik(Math.round(boyut / 1024)) + ' KB: bulut senkronu 3 MiB sınırına ' + (boyut > L.HAVUZ_SABIT.SENKRON_UST_BAYT ? 'ulaştı' : 'yaklaştı')) : null,
      h('div', { 'class': 'satir' }, h('button', { id: 'havuz-dosya-sec', 'class': 'ana', type: 'button', onclick: function () { dosya.click(); } }, 'Dosya seç'), dosya),
      h('div', { style: 'margin-top:.6rem' }, metin),
      h('div', { 'class': 'satir', style: 'margin-top:.5rem' }, h('button', { id: 'havuz-yukle', 'class': 'ana', type: 'button', onclick: function () {
        var u = havuzYukleUygula(metin.value);
        if (u.degisti) { havuzSonuc = u.metin; yenile(); } else bildirSonuc(u.metin);
      } }, 'Havuza ekle')),
      sonuc,
      h('div', { 'class': 'satir' }, h('button', { id: 'havuz-geri', type: 'button', onclick: geri }, 'Son yüklemeyi geri al'),
        h('button', { id: 'havuz-bosalt', 'class': 'havuz-tehlike', type: 'button', onclick: bosalt }, 'Havuzu boşalt')),
      h('p', { 'class': 'soluk', style: 'margin-top:.6rem' }, 'Yüklenenler kart olmaz, bekler; her gün kotan kadarı kart olur. Satır biçimi: ', h('em', {}, 'kelime - karşılık'), '.'),
      listePaylasPaneli());
  }

  function ekranKelime() {
    var kok = h('div'); kok.appendChild(h('h2', {}, 'Kelime kartları'));
    var bg = bugun();
    if (!kartOturum.kuyruk) kartOturum.kuyruk = L.bugunTekrar(durum.kelime, bg).map(function (k) { return k.id; });
    var kuyruk = kartOturum.kuyruk.filter(function (kid) { return durum.kelime.some(function (k) { return k.id === kid; }); });
    kartOturum.kuyruk = kuyruk;

    var ust = h('div', { 'class': 'kart' });
    if (!durum.kelime.length) ust.appendChild(h('div', { 'class': 'bos' }, 'Henüz kelime yok. Aşağıdan ekle.'));
    else if (!kuyruk.length) ust.appendChild(h('div', { 'class': 'bos' }, 'Bugünlük tekrar bitti. Yeni kelime ekleyebilir ya da yarın dönebilirsin.'));
    else {
      var kart = durum.kelime.filter(function (k) { return k.id === kuyruk[0]; })[0];
      var cevap = function (bildi) {
        var i = durum.kelime.findIndex(function (k) { return k.id === kart.id; });
        durum.kelime[i] = L.kartCevapla(kart, bildi, bg);
        kartOturum.kuyruk.shift(); kartOturum.acik = false; kaydet(); yenile();
      };
      ust.appendChild(h('div', { 'class': 'etiket' }, kuyruk.length + ' kart kaldı'));
      ust.appendChild(h('div', { 'class': 'kelime-kart' }, h('div', { 'class': 'en' }, kart.en),
        h('div', { 'class': 'tr', 'aria-live': 'polite' }, kartOturum.acik ? kart.tr : ''), kartOturum.acik && kart.ornek ? h('div', { 'class': 'ornek' }, kart.ornek) : null));
      ust.appendChild(kartOturum.acik
        ? h('div', { 'class': 'satir', style: 'justify-content:center' }, h('button', { type: 'button', onclick: function () { cevap(false); } }, 'Bilemedim'), h('button', { 'class': 'ana', type: 'button', onclick: function () { cevap(true); } }, 'Bildim'))
        : h('div', { 'class': 'satir', style: 'justify-content:center' }, h('button', { 'class': 'ana', type: 'button', onclick: function () { kartOturum.acik = true; yenile(); } }, 'Cevabı göster')));
    }
    kok.appendChild(ust);

    // Ekle
    var en = h('input', { type: 'text', maxlength: '80', required: true });
    var tr = h('input', { type: 'text', maxlength: '120', required: true });
    var ornek = h('input', { type: 'text', maxlength: '200', placeholder: 'isteğe bağlı örnek cümle' });
    var hata = h('p', { 'class': 'hata-metni', role: 'alert' });
    kok.appendChild(h('form', { 'class': 'kart', novalidate: true, onsubmit: function (e) {
      e.preventDefault();
      if (!en.value.trim() || !tr.value.trim()) { hata.textContent = 'İngilizce ve Türkçe karşılık gerekli.'; return; }
      durum.kelime.push({ id: id(), en: en.value.trim(), tr: tr.value.trim(), ornek: ornek.value.trim(), kutu: 0, sonraki: bugun() });
      kartOturum.kuyruk = null; kaydet(); yenile();
    } }, h('h3', {}, 'Kelime ekle'),
      h('div', { 'class': 'form' }, alan('İngilizce', en), alan('Türkçe', tr), alan('Örnek', ornek), h('div', {}, h('button', { 'class': 'ana', type: 'submit' }, 'Ekle'))), hata,
      h('p', { 'class': 'soluk' }, 'Kartı eş anlamlısıyla ya da cümle içinde yaz: ', h('em', {}, 'enhance = improve'), '. Bilmediğin kelime yarın, bildiğin 1-3-7-16-35 günde bir döner.')));

    kok.appendChild(havuzBolum(bg));

    var toplu = h('textarea', { rows: '5', placeholder: 'her satıra bir kelime:\nenhance - geliştirmek\nboost = artırmak\nrely on; güvenmek' });
    var topluSonuc = h('p', { 'class': 'soluk', role: 'status' });
    kok.appendChild(h('details', { 'class': 'kart' }, h('summary', {}, 'Toplu ekle'),
      toplu, h('div', { 'class': 'satir', style: 'margin-top:.5rem' }, h('button', { 'class': 'ana', type: 'button', onclick: function () {
        var r = L.kelimeAyikla(toplu.value);
        r.kelimeler.forEach(function (k) { durum.kelime.push({ id: id(), en: k.en, tr: k.tr, ornek: '', kutu: 0, sonraki: bugun() }); });
        if (r.kelimeler.length) { kartOturum.kuyruk = null; kaydet(); yenile(); }
        else topluSonuc.textContent = 'Geçerli satır yok. Biçim: "kelime - karşılık".';
      } }, 'Ekle'), topluSonuc)));

    // Liste
    if (durum.kelime.length) {
      var say = [0, 0, 0, 0, 0, 0]; durum.kelime.forEach(function (k) { say[k.kutu]++; });
      var liste = durum.kelime.slice().sort(function (a, b) { return a.en.toLowerCase() < b.en.toLowerCase() ? -1 : 1; });
      kok.appendChild(h('details', { 'class': 'kart' }, h('summary', {}, 'Tüm kelimeler (' + durum.kelime.length + ')'),
        h('p', { 'class': 'soluk' }, 'Kutulara göre: ' + say.map(function (n, i) { return (i + 1) + '. kutu ' + n; }).join(' · ')),
        h('div', { 'class': 'kaydir' }, h('table', {}, h('tbody', {}, liste.map(function (k) {
          return h('tr', {}, h('td', {}, k.en), h('td', {}, k.tr), h('td', { 'class': 'soluk' }, 'K' + (k.kutu + 1)),
            h('td', {}, h('button', { 'class': 'kucuk tehlike', type: 'button', 'aria-label': k.en + ' kelimesini sil', onclick: function () {
              sil('kelime', k.id); kartOturum.kuyruk = null; kaydet(); yenile();
            } }, 'Sil')));
        }))))));
    }
    return kok;
  }

  /* ---------- Konular ---------- */
  var DURUM_AD = ['Başlamadım', 'Çalıştım', 'Pekişti'];
  function ekranKonu() {
    var kok = h('div'); kok.appendChild(h('h2', {}, 'Konu listesi'));
    kok.appendChild(h('p', { 'class': 'soluk' }, 'Düğmeye dokun: Başlamadım → Çalıştım → Pekişti. “Pekişti” = soruları hatasız çözebiliyorum.'));
    var hataSay = {}; // konu (kırpılmış, küçük harf) -> açık hata; sayılar L.hataOzet çıktısından
    (L.hataOzet(durum.hata) || []).forEach(function (o) { if (o.acik > 0) hataSay[konuAnahtar(o.konu)] = (hataSay[konuAnahtar(o.konu)] || 0) + o.acik; });
    KONULAR.forEach(function (g) {
      var top = g.konular.reduce(function (a, k) { return a + (durum.konu[k] || 0); }, 0);
      var yuzde = top / (g.konular.length * 2) * 100;
      var kart = h('div', { 'class': 'kart konu-grup' }, h('div', { 'class': 'satir' }, h('h3', { style: 'margin:0' }, g.grup), h('span', { 'class': 'bosluk' }), h('span', { 'class': 'soluk' }, Math.round(yuzde) + '%')),
        h('div', { 'class': 'cubuk', style: 'margin:.5rem 0' }, h('i', { style: 'width:' + yuzde + '%' })));
      g.konular.forEach(function (k) {
        var d = durum.konu[k] || 0;
        var hs = hataSay[konuAnahtar(k)];
        kart.appendChild(h('div', { 'class': 'konu' }, h('span', { 'class': 'ad' }, k),
          hs ? h('a', { 'class': 'konu-hata-rozet', href: '#hata?konu=' + encodeURIComponent(k) }, hs + ' açık hata') : null,
          h('button', { type: 'button', 'class': d ? 'd' + d : '', onclick: function () { durum.konu[k] = (d + 1) % 3; kaydet(); yenile(); }, 'aria-label': k + ': ' + DURUM_AD[d] + ', değiştirmek için bas' }, DURUM_AD[d])));
      });
      kok.appendChild(kart);
    });
    return kok;
  }

  /* ---------- Boşluk modu ----------
     İş başındaki 3-15 dk'lık süresiz boşluklar için: tek ekranda tek madde, her cevap o anda tek yazımla kaydedilir
     (L.bosluCevapla). Sıra durumdan türer; "Göster" ve geri bildirim yalnız bellekte durur, yarıda kalan hiçbir şey kaybolmaz.
     Bildirim/ses/titreşim/konfeti/animasyon yok. */
  var BOSLUK_GECICI = 'ales-yds-takip:bosluk-gecici';
  var bosluOturum = null;
  function bosluOturumSifirla() { bosluOturum = { gosterKey: null, ekstra: false, /* false | 'bilemedi' | 'bildi' */ ekstraGorulen: [], sik: null, geri: null, ekranT: 0 }; }
  bosluOturumSifirla();
  var bosluDepo = { oku: function () { return durum; }, yaz: function (y) { durum = y; kaydet(); } };

  /* "Sonra" listesi: kayıt değil, yalnız bu tarayıcıda, gün değişince boşalır. */
  function geciciOku(bg) {
    try {
      var o = JSON.parse(localStorage.getItem(BOSLUK_GECICI) || 'null');
      if (o && o.tarih === bg && Array.isArray(o.ertelenen)) return o.ertelenen;
    } catch (e) { }
    return [];
  }
  function geciciEkle(bg, kid) {
    var l = geciciOku(bg); if (l.indexOf(kid) < 0) l.push(kid);
    try { localStorage.setItem(BOSLUK_GECICI, JSON.stringify({ tarih: bg, ertelenen: l })); } catch (e) { }
  }
  function bosluOgeAnahtar(oge) { return oge.tur + ':' + oge.id + (oge.ekstra ? ':e' + oge.onceki : ''); }
  function ekstraGorulenAnahtar(oge) { return (oge.ekstraTur === 'bildi' ? 'b:' : 'u:') + oge.id; } // iki tekrar listesi ayrı sayılır
  function bosluYenile() { ciz(); window.scrollTo(0, 0); }
  /* Çift dokunuşun ikinci tıklaması (yeni çizimden hemen sonra, aynı yere) yok sayılır. Asıl koruma mantıkta:
     cevaplanmış öğe için bosluCevapla uygulandi:false döner. */
  function bosluTikla(fn) {
    return function (e) {
      if (e && e.detail > 1 && Date.now() - bosluOturum.ekranT < 600) return;
      fn(e);
    };
  }
  /* Cevap: tek yazım; uygulanmadıysa (öğe artık geçerli değil) sessizce yeniden çizilir. Dönüş: uygulandı mı. */
  function bosluCevap(oge, sonuc) {
    var r = L.bosluCevapla(bosluDepo, oge, sonuc, bugun(), Date.now());
    var gk = ekstraGorulenAnahtar(oge);
    if (oge.ekstra && bosluOturum.ekstraGorulen.indexOf(gk) < 0) bosluOturum.ekstraGorulen.push(gk);
    return !!(r && r.uygulandi);
  }
  /* Şıklı kip verisi öğe başına bir kez üretilir (yeniden çizimde şıklar karışmasın). null: o kart klasik gösterilir. */
  function bosluSikVerisi(oge, kip) {
    if (kip === 'klasik' || oge.tur !== 'kart') return null;
    var key = bosluOgeAnahtar(oge);
    if (!bosluOturum.sik || bosluOturum.sik.key !== key || bosluOturum.sik.kip !== kip) bosluOturum.sik = { key: key, kip: kip, veri: L.kartKipi(durum, oge.kart, kip) };
    return bosluOturum.sik.veri;
  }
  function bosluSikSec(oge, veri, i) {
    if (bosluOturum.geri) return; // geri bildirim ekranındayken şıklara dokunmak kayıt üretmez
    var dogru = i === veri.dogru;
    if (!bosluCevap(oge, dogru ? 'bildi' : 'bilemedi')) { bosluYenile(); return; }
    bosluOturum.geri = { oge: oge, veri: veri, secilen: i, dogru: dogru };
    bosluOturum.sik = null;
    bosluYenile();
  }

  function ekranBosluk() {
    var bg = bugun(), ayar = L.bosluAyar(durum.ayar.bosluk), d = L.bosluDurumu(durum, bg);
    var kuy = L.bosluKuyruk(durum, bg, geciciOku(bg));
    var geri = bosluOturum.geri;
    var oge = geri ? geri.oge : kuy.oge, bilmeKalan = [], bildiKalan = [];
    if (!geri && !oge) {
      var gorulmemis = function (x) { return bosluOturum.ekstraGorulen.indexOf(ekstraGorulenAnahtar(x)) < 0; };
      bilmeKalan = kuy.ekstra.filter(gorulmemis);
      bildiKalan = kuy.ekstraBildi.filter(gorulmemis);
      var secili = bosluOturum.ekstra === 'bildi' ? bildiKalan : bosluOturum.ekstra ? bilmeKalan : [];
      if (secili.length) oge = secili[0];
    }
    bosluOturum.ekranT = Date.now();
    bosluOturum.klavye = null; // her çizimde yeniden kurulur; yalnız bu ekrandaki geçerli tuş eşlemesi
    var kok = h('div', { id: 'bosluk-ekran', 'class': 'bosluk-ekran', 'data-oge-tur': oge ? oge.tur : 'bitti', 'data-oge-id': oge ? oge.id : false });
    kok.appendChild(h('div', { 'class': 'bosluk-ust' },
      h('div', { id: 'bosluk-sayac', 'class': 'bosluk-sayac' }, 'bugün ' + d.sayi + '/' + d.hedef, d.tabanTamam ? [' ', h('span', { 'class': 'bosluk-not' }, '· seri korundu')] : null),
      h('a', { id: 'bosluk-cik', 'class': 'dugme bosluk-cik', href: '#bugun' }, 'Çık')));
    var govde = h('div', { 'class': 'bosluk-govde' }), islem = h('div', { 'class': 'bosluk-islem' });
    kok.appendChild(govde); kok.appendChild(islem);

    if (!oge) { // bitti: boş/hata ekranı yok
      govde.appendChild(h('p', { id: 'bosluk-bitti', 'class': 'bosluk-bitti' }, 'bugünlük tamam'));
      govde.appendChild(h('p', { 'class': 'bosluk-alt' }, 'Sırada madde kalmadı. Yarın aynı yerden devam.'));
      if (bildiKalan.length) islem.appendChild(h('button', { id: 'bosluk-devam-bildi', type: 'button', onclick: bosluTikla(function () {
        bosluOturum.ekstra = 'bildi'; bosluYenile();
      }) }, 'Bugün bildiklerimi tekrar et (' + bildiKalan.length + ')'));
      if (bilmeKalan.length) islem.appendChild(h('button', { id: 'bosluk-devam', type: 'button', onclick: bosluTikla(function () {
        bosluOturum.ekstra = 'bilemedi'; bosluYenile();
      }) }, 'Bugün bilemediklerimi tekrar et (' + bilmeKalan.length + ')'));
      return kok;
    }

    if (oge.tur === 'hata') {
      var x = oge.hata;
      govde.appendChild(h('p', { 'class': 'bosluk-etiket' }, 'Hata defteri · ' + (x.sinav === 'ales' ? 'ALES' : 'YDS') + (x.neden ? ' · ' + x.neden : '')));
      govde.appendChild(h('p', { id: 'bosluk-konu', 'class': 'bosluk-konu' }, x.konu || 'Konu yok'));
      govde.appendChild(h('p', { id: 'bosluk-not', 'class': 'bosluk-notu' }, x.not || 'Not yazılmamış.'));
      var cozdum = function () { bosluCevap(oge, 'cozdu'); bosluYenile(); };
      var sonra = function () { geciciEkle(bg, oge.id); bosluYenile(); }; // kayıt üretmez
      islem.appendChild(h('button', { id: 'bosluk-cozdum', 'class': 'ana', type: 'button', onclick: bosluTikla(cozdum) }, 'Çözdüm'));
      islem.appendChild(h('button', { id: 'bosluk-sonra', type: 'button', onclick: bosluTikla(sonra) }, 'Sonra'));
      bosluOturum.klavye = { rakam: { '1': cozdum, '2': sonra } };
      return kok;
    }

    var kart = oge.kart, veri = geri ? geri.veri : bosluSikVerisi(oge, ayar.kip);
    if (veri) { // şıklı kip: şık seçimi = cevap
      govde.appendChild(h('p', { 'class': 'bosluk-etiket' }, veri.kip === 'anlam' ? 'Anlamı hangisi?' : 'Boşluğa hangisi gelir?'));
      govde.appendChild(h('p', { id: 'bosluk-on', 'class': veri.kip === 'anlam' ? 'bosluk-en' : 'bosluk-cumle' }, veri.soru));
      var liste = h('div', { id: 'bosluk-secenekler', 'class': 'bosluk-secenekler', role: 'group', 'aria-label': 'Seçenekler' });
      veri.secenekler.forEach(function (metin, i) {
        var sinif = 'bosluk-secenek';
        if (geri) { if (i === veri.dogru) sinif += ' dogru'; else if (i === geri.secilen) sinif += ' yanlis'; }
        liste.appendChild(h('button', { type: 'button', 'class': sinif, 'aria-disabled': geri ? 'true' : false, onclick: bosluTikla(function () { bosluSikSec(oge, veri, i); }) }, metin));
      });
      islem.appendChild(liste);
      if (!geri) { // 1-4 şıkkı seçer; geri bildirim açıkken rakamlar kayıt üretmez
        var sikRakam = {};
        veri.secenekler.forEach(function (m, i) { sikRakam[String(i + 1)] = function () { bosluSikSec(oge, veri, i); }; });
        bosluOturum.klavye = { rakam: sikRakam };
      }
      if (geri) {
        var dogruMetin = veri.secenekler[veri.dogru];
        govde.appendChild(h('p', { id: 'bosluk-geribildirim', 'class': 'bosluk-geri', role: 'status' }, geri.dogru ? 'Doğru: ' + dogruMetin : 'Yanlış. Doğru cevap: ' + dogruMetin));
        if (veri.kip === 'cumle' && kart.ornek) govde.appendChild(h('p', { 'class': 'bosluk-alt' }, kart.ornek));
        var sonraki = function () { bosluOturum.geri = null; bosluYenile(); };
        islem.appendChild(h('button', { id: 'bosluk-sonraki', 'class': 'ana', type: 'button', onclick: bosluTikla(sonraki) }, 'Sonraki'));
        bosluOturum.klavye = { enter: sonraki }; // yalnız Enter; Boşluk ve rakamlar yok
      }
      return kok;
    }

    // klasik kart: ön yüz, Göster, sonra üç düğme
    var acik = bosluOturum.gosterKey === bosluOgeAnahtar(oge);
    govde.appendChild(h('p', { 'class': 'bosluk-etiket' }, 'Kelime'));
    govde.appendChild(h('p', { id: 'bosluk-on', 'class': 'bosluk-en' }, kart.en));
    if (acik) {
      govde.appendChild(h('div', { id: 'bosluk-arka', 'class': 'bosluk-arka' }, h('p', { 'class': 'bosluk-tr' }, kart.tr), kart.ornek ? h('p', { 'class': 'bosluk-alt' }, kart.ornek) : null));
      // Düğme altı ipucu yalnız klasik kartta; metin Logic.kartIpucu'ndan gelir (burada hesaplanmaz).
      var ip = typeof L.kartIpucu === 'function' ? L.kartIpucu(kart, bg) : null;
      var ipucu = function (a) { return ip && ip[a] ? h('span', { 'class': 'bosluk-ipucu' }, ip[a]) : null; };
      var cevapla = function (sonuc) { return function () { bosluCevap(oge, sonuc); bosluYenile(); }; };
      var bilmedi = cevapla('bilemedi'), emin = cevapla('emin'), bildi = cevapla('bildi');
      var uc = h('div', { 'class': 'bosluk-uc' });
      uc.appendChild(h('button', { id: 'bosluk-bilmedi', type: 'button', onclick: bosluTikla(bilmedi) }, h('span', {}, 'Bilmiyordum'), ipucu('bilmedi')));
      uc.appendChild(h('button', { id: 'bosluk-emin', type: 'button', onclick: bosluTikla(emin) }, h('span', {}, 'Emin değilim'), ipucu('emin')));
      uc.appendChild(h('button', { id: 'bosluk-bildi', 'class': 'ana', type: 'button', onclick: bosluTikla(bildi) }, h('span', {}, 'Biliyordum'), ipucu('bildi')));
      islem.appendChild(uc);
      bosluOturum.klavye = { rakam: { '1': bilmedi, '2': emin, '3': bildi } }; // cevap açıkken Boşluk/Enter hiçbir şey yapmaz
    } else {
      var goster = function () { bosluOturum.gosterKey = bosluOgeAnahtar(oge); bosluYenile(); }; // yalnız bellekte: yenileyince ön yüz
      islem.appendChild(h('button', { id: 'bosluk-goster', 'class': 'ana', type: 'button', onclick: bosluTikla(goster) }, 'Göster'));
      bosluOturum.klavye = { bosluk: goster, enter: goster };
    }
    return kok;
  }

  /* Klavye (masaüstü): Boşluk/Enter kartı gösterir, 1/2/3 cevaplar, 1-4 şık seçer, Enter Sonraki.
     Cevap açıkken Boşluk ve Enter hiçbir şey yapmaz (çift basış sessizce kayıt üretmesin). Odak düğme/bağlantı/özetteyse
     Boşluk ve Enter yerel davranışa bırakılır (çift tetik yok); input/textarea/select odaktayken rakamlar yutulmaz. */
  document.addEventListener('keydown', function (e) {
    if (!bosluRota() || !bosluOturum || !bosluOturum.klavye || e.defaultPrevented) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.isComposing) return;
    var t = e.target, etiket = t && t.tagName ? t.tagName : '';
    if (etiket === 'INPUT' || etiket === 'TEXTAREA' || etiket === 'SELECT' || (t && t.isContentEditable)) return;
    var kl = bosluOturum.klavye, fn = null;
    if (e.key === ' ' || e.key === 'Spacebar') { if (etiket === 'BUTTON' || etiket === 'A' || etiket === 'SUMMARY') return; fn = kl.bosluk; }
    else if (e.key === 'Enter') { if (etiket === 'BUTTON' || etiket === 'A' || etiket === 'SUMMARY') return; fn = kl.enter; }
    else if (kl.rakam && Object.prototype.hasOwnProperty.call(kl.rakam, e.key)) fn = kl.rakam[e.key];
    if (!fn) return;
    e.preventDefault();
    fn();
  });

  /* ---------- Senkron kartı ---------- */
  function syncKart() {
    var S = window.Sync, kart = h('div', { 'class': 'kart', id: 'sync-kart' });
    kart.appendChild(h('h3', {}, 'Cihazlar arası senkron'));
    if (!S || !S.kullanilabilir) {
      kart.appendChild(h('p', { 'class': 'soluk' }, 'Kapalı: bu kurulumda giriş ayarı yok. Telefon ve bilgisayarı Google ile eşlemek için README’deki “Google senkronu” adımlarını yap; o zamana kadar Yedek bölümünü kullan.'));
      return kart;
    }
    var d = S.durum();
    var metin = { 'giris-yok': 'Giriş yapılmadı. Veri yalnız bu cihazda.', esitleniyor: 'Eşitleniyor…', tamam: 'Eşitlendi' + (d.zaman ? ' · ' + d.zaman.toTimeString().slice(0, 5) : ''), beklemede: d.ileti, hata: d.ileti }[d.kod] || '';
    kart.appendChild(h('p', { role: 'status', 'class': d.kod === 'hata' ? 'hata-metni' : 'soluk' }, metin));
    if (d.eposta) kart.appendChild(h('p', { 'class': 'soluk' }, 'Hesap: ' + d.eposta));
    kart.appendChild(h('div', { 'class': 'satir' },
      d.eposta
        ? [h('button', { type: 'button', onclick: function () { S.simdi(); } }, 'Şimdi eşitle'), h('button', { type: 'button', onclick: function () { S.cikis(); } }, 'Çıkış yap')]
        : h('button', { 'class': 'ana', type: 'button', onclick: function () { S.giris(); } }, 'Google ile giriş yap')));
    kart.appendChild(h('p', { 'class': 'soluk' }, 'Giriş yalnız eşitleme içindir; başka hesap ya da şifre yok. İki cihazda da aynı Google hesabıyla gir, veriler birleşir.'));
    return kart;
  }

  /* Üstteki hesap şeridi: Google girişi ön planda. Ayarlar'daki kart ayrıntı (çıkış, durum) için kalır. */
  function hesapSerit() {
    var kap = document.getElementById('hesap'), S = window.Sync;
    if (!kap) return;
    if (!S || !S.kullanilabilir) { kap.hidden = true; kap.textContent = ''; return; }
    var d = S.durum(), onceki = false;
    try { onceki = localStorage.getItem('ales-yds-takip:sync') === '1'; } catch (e) { }
    var ic = h('div', { 'class': 'hesap-ic' });
    if (d.eposta) {
      ic.appendChild(h('p', { role: 'status', 'class': 'soluk' },
        (d.kod === 'esitleniyor' ? 'Eşitleniyor…' : d.kod === 'hata' ? 'Eşitleme hatası' : d.kod === 'beklemede' ? d.ileti : 'Eşitlendi' + (d.zaman ? ' ' + d.zaman.toTimeString().slice(0, 5) : '')) + ' · ' + d.eposta));
      ic.appendChild(h('button', { type: 'button', onclick: function () { S.simdi(); } }, 'Şimdi eşitle'));
    } else if (d.kod === 'hata') {
      ic.appendChild(h('p', { role: 'status', 'class': 'hata-metni' }, d.ileti));
      ic.appendChild(h('button', { 'class': 'ana', type: 'button', onclick: function () { S.giris(); } }, 'Tekrar dene'));
    } else if (d.kod === 'esitleniyor' || (onceki && d.kod === 'giris-yok' && !S.denendi())) {
      ic.appendChild(h('p', { role: 'status', 'class': 'soluk' }, 'Oturum açılıyor…'));
    } else {
      ic.appendChild(h('button', { 'class': 'ana', type: 'button', onclick: function () { S.giris(); } }, 'Google ile giriş yap'));
      ic.appendChild(h('p', { 'class': 'soluk' }, 'Telefon ve bilgisayar aynı veriyi görsün. Giriş yapmadan da çalışır; veri bu cihazda durur.'));
    }
    kap.textContent = ''; kap.appendChild(ic); kap.hidden = false;
  }

  /* ---------- Ayarlar ---------- */
  var bosluUyari = []; // kayıt sonrası bir kez gösterilir
  /* Seçili kart biçimine uygun olmayan kartlar için tek satırlık neden (klasikte boş). */
  function bosluKipNotu(kip) {
    if (kip !== 'anlam' && kip !== 'cumle') return '';
    var n = durum.kelime.length, uygun = 0, gorulen = {}, farkli = 0;
    durum.kelime.forEach(function (k) {
      var anahtar = null;
      if (kip === 'anlam') anahtar = k && typeof k.tr === 'string' && k.tr.trim() ? k.tr.trim() : null;
      else anahtar = k && typeof k.en === 'string' && k.en.trim() && L.cumleBosalt(k.ornek, k.en) !== null ? k.en.trim().toLowerCase() : null;
      if (anahtar === null) return;
      uygun++;
      if (!gorulen[anahtar]) { gorulen[anahtar] = true; farkli++; }
    });
    var ad = kip === 'anlam' ? 'Anlam şıkları' : 'Cümle boşluğu';
    var sart = kip === 'anlam' ? 'en az 4 kartın Türkçe karşılığı birbirinden farklı olmalı' : 'örnek cümlesi olan ve cümlesinde kelimesi geçen en az 4 kart gerekir';
    if (farkli >= 4 && uygun === n) return '';
    return ad + ': ' + (farkli >= 4 ? (n - uygun) + '/' + n : n + '/' + n) + ' kart bu biçime uygun değil, o kartlar klasik gösterilir (' + sart + ').';
  }
  function ekranAyar() {
    var kok = h('div'); kok.appendChild(h('h2', {}, 'Ayarlar'));
    var a = durum.ayar;
    var yds = h('input', { type: 'number', min: '1', max: '100', step: '1', value: a.ydsHedef });
    var ales = h('input', { type: 'number', min: '1', max: '50', step: '1', value: a.alesHedefNet });
    var alesP = h('input', { type: 'number', min: '1', max: '100', step: '1', value: a.alesHedefPuan });
    var saat = h('input', { type: 'number', min: '1', max: '80', step: '0.5', value: a.haftalikSaat });
    var temaSec = h('select', {}, secenekler({ oto: 'Cihaza göre', acik: 'Gündüz ormanı (açık)', koyu: 'Orman gecesi (koyu)' }, a.tema));
    var hareketSec = h('select', {}, secenekler({ oto: 'Cihaza göre', acik: 'Hep açık (animasyonlu)', kapali: 'Kapalı' }, a.hareket));
    var hata = h('p', { 'class': 'hata-metni', role: 'alert' });
    var bAyar = a.bosluk;
    var bTaban = h('input', { type: 'number', min: '1', max: '50', step: '1', inputmode: 'numeric', value: bAyar.taban });
    var bHedef = h('input', { type: 'number', min: '1', max: '50', step: '1', inputmode: 'numeric', value: bAyar.hedef });
    var bKip = h('select', {}, secenekler({ klasik: 'Klasik', anlam: 'Anlam şıkları', cumle: 'Cümle boşluğu' }, bAyar.kip));
    var bUyari = h('p', { 'class': 'hata-metni', role: 'status' }, bosluUyari.join(' ')); bosluUyari = [];
    var kn = bosluKipNotu(bAyar.kip);
    var hAyar = L.havuzAyar(a.havuz);
    var hKota = h('input', { id: 'havuz-kota', type: 'number', min: '0', max: '50', step: '1', inputmode: 'numeric', value: hAyar.kota });
    var hEsik = h('input', { id: 'havuz-esik', type: 'number', min: '1', max: '500', step: '1', inputmode: 'numeric', value: hAyar.esik });
    var hUyari = h('p', { id: 'havuz-ayar-uyari', 'class': 'hata-metni', role: 'status' }, havuzAyarUyari.join(' ')); havuzAyarUyari = [];
    kok.appendChild(h('form', { 'class': 'kart', novalidate: true, onsubmit: function (e) {
      e.preventDefault();
      var y = sayi(yds.value), n = sayi(ales.value), s = sayi(saat.value), ap = sayi(alesP.value);
      if (!(y >= 1 && y <= 100) || !(n >= 1 && n <= 50) || !(s >= 1 && s <= 80) || !(ap >= 1 && ap <= 100)) { hata.textContent = 'Değerler aralık dışı: YDS 1–100, ALES net 1–50, ALES puan 1–100, saat 1–80.'; return; }
      a.ydsHedef = y; a.alesHedefNet = n; a.alesHedefPuan = ap; a.haftalikSaat = s; a.tema = temaSec.value; a.hareket = hareketSec.value;
      // Boşluk ayarı: geçersizse 3/10'a döner, uyarı formda görünür (kullanıcı kilitlenmez, kayıt yine yapılır).
      var br = L.bosluAyar({ taban: bTaban.value, hedef: bHedef.value, kip: bKip.value });
      a.bosluk = { taban: br.taban, hedef: br.hedef, kip: br.kip }; bosluUyari = br.uyarilar.slice();
      // Havuz ayarı: alanlar ayrı ayrı doğrulanır, geçersiz olan kendi varsayılanına döner; uyarı formda görünür.
      var hr = L.havuzAyar({ kota: hKota.value, esik: hEsik.value });
      a.havuz = { kota: hr.kota, esik: hr.esik }; havuzAyarUyari = hr.uyarilar.slice();
      kaydet(); yenile();
    } }, h('h3', {}, 'Hedefler'),
      h('div', { 'class': 'form' }, alan('YDS hedef puan', yds), alan('ALES Sayısal hedef net', ales), alan('ALES hedef puan', alesP), alan('Haftalık çalışma (saat)', saat), alan('Tema', temaSec), alan('Hareket', hareketSec),
        alan('Boşluk tabanı', bTaban), alan('Boşluk hedefi', bHedef), alan('Boşluk kart biçimi', bKip),
        alan('Günlük yeni kelime', hKota), alan('Tekrar eşiği', hEsik),
        h('div', {}, h('button', { 'class': 'ana', type: 'submit' }, 'Kaydet'))), hata, bUyari, hUyari,
      h('p', { 'class': 'soluk' }, 'Boşluk: bir günde en az “taban” kadar madde cevaplarsan o gün serini korur; “hedef” günlük hedeftir (1–50, taban hedeften büyük olamaz).'),
      kn ? h('p', { 'class': 'soluk' }, kn) : null,
      h('p', { 'class': 'soluk' }, 'Kelime havuzu: “günlük yeni kelime” havuzdan her gün kaç kartın alınacağı (0–50; 0 alımı duraklatır). “Tekrar eşiği”: vadesi gelen tekrar bu sayıyı aşınca yeni kelime beklemeye alınır (1–500).'),
      h('p', { 'class': 'soluk' }, 'Hareket “Cihaza göre” iken cihazında “animasyonları azalt” açıksa kayma ve sıçrama durur, yalnız parıltı kalır.'),
      h('p', { 'class': 'soluk' }, 'ALES çalışması net üzerinden izlenir. Hedef puan, gerçek ALES sonuçlarını girince “şu puan için şu net” tahminine çevrilir (Deneme sekmesi).')));

    // Tarihler
    var tk = h('div', { 'class': 'kart' }, h('h3', {}, 'Sınav tarihleri'),
      h('p', { 'class': 'soluk' }, 'Varsayılanlar ikincil kaynaklardan alındı ve taslaktır. osym.gov.tr’den doğrulayınca kutuyu işaretle; ÖSYM tarih değiştirebilir.'));
    a.tarihler.slice().sort(function (x, y) { return x.tarih < y.tarih ? -1 : 1; }).forEach(function (t) {
      tk.appendChild(h('div', { 'class': 'konu' }, h('span', { 'class': 'ad' }, h('strong', {}, t.ad), ' ', tarihTR(t.tarih),
          t.basvuru ? h('div', { 'class': 'soluk' }, 'Başvuru ' + tarihTR(t.basvuru[0]) + ' – ' + tarihTR(t.basvuru[1]) + (t.sonuc ? ' · sonuç ' + tarihTR(t.sonuc) : '')) : null),
        h('label', { style: 'display:flex;gap:.4rem;align-items:center;margin:0', title: 'ÖSYM’den doğruladım' }, h('input', { type: 'checkbox', checked: !!t.dogrulandi, onchange: function (e) { t.dogrulandi = e.target.checked; kaydet(); } }), 'doğrulandı'),
        h('button', { 'class': 'kucuk tehlike', type: 'button', 'aria-label': t.ad + ' tarihini sil', onclick: function () { a.tarihler = a.tarihler.filter(function (x) { return x.id !== t.id; }); durum.silinen['takvim:' + t.ad] = Date.now(); kaydet(); yenile(); } }, 'Sil')));
    });
    var tAd = h('input', { type: 'text', maxlength: '30', placeholder: 'ör. e-YDS' });
    var tTar = h('input', { type: 'date' });
    var tHata = h('p', { 'class': 'hata-metni', role: 'alert' });
    tk.appendChild(h('form', { novalidate: true, onsubmit: function (e) {
      e.preventDefault();
      if (!tAd.value.trim() || !tTar.value) { tHata.textContent = 'Ad ve tarih gerekli.'; return; }
      a.tarihler.push({ id: id(), ad: tAd.value.trim(), tarih: tTar.value, dogrulandi: false }); kaydet(); yenile();
    } }, h('div', { 'class': 'form', style: 'margin-top:.75rem' }, alan('Ad', tAd), alan('Tarih', tTar), h('div', {}, h('button', { type: 'submit' }, 'Tarih ekle'))), tHata));
    kok.appendChild(tk);

    kok.appendChild(syncKart());

    // Yedek
    var yukleDosya = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
    var yHata = h('p', { 'class': 'hata-metni', role: 'alert' });
    yukleDosya.addEventListener('change', function () {
      var f = yukleDosya.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        var o = null; try { o = L.durumDogrula(JSON.parse(r.result)); } catch (e) { }
        if (!o) { yHata.textContent = 'Dosya geçerli bir yedek değil; hiçbir şey değişmedi.'; return; }
        if (!onayla('Mevcut tüm veri bu yedekle değiştirilsin mi?')) return;
        durum = tamamla(o); kartOturum.kuyruk = null; kaydet(); ciz();
      };
      r.readAsText(f);
    });
    kok.appendChild(h('div', { 'class': 'kart' }, h('h3', {}, 'Yedek'),
      h('p', { 'class': 'soluk' }, 'Veri yalnızca bu tarayıcıda. Tarayıcı verisini silersen ya da başka cihaza geçersen yedek dosyasını yükle.' + (a.sonYedek ? ' Son yedek: ' + tarihTR(a.sonYedek) + '.' : '')),
      h('div', { 'class': 'satir' },
        h('button', { 'class': 'ana', type: 'button', onclick: function () {
          var blob = new Blob([JSON.stringify(durum, null, 2)], { type: 'application/json' });
          var u = URL.createObjectURL(blob);
          var el = h('a', { href: u, download: 'ales-yds-takip-yedek-' + bugun() + '.json' });
          document.body.appendChild(el); el.click(); el.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
          durum.ayar.sonYedek = bugun(); kaydet(); yenile();
        } }, 'Yedeği indir'),
        h('button', { type: 'button', onclick: function () { yukleDosya.click(); } }, 'Yedekten yükle'), yukleDosya), yHata));

    kok.appendChild(h('div', { 'class': 'kart' }, h('h3', {}, 'Sıfırla'),
      h('p', { 'class': 'soluk' }, 'Tüm çalışma, deneme, hata, kelime ve konu kayıtlarını siler. Geri alınamaz; önce yedek al.'),
      h('button', { 'class': 'tehlike', type: 'button', onclick: function () {
        if (!onayla('Tüm veri silinsin mi? Bu işlem geri alınamaz.')) return;
        // Sıfırlama bulutta da geçerli olsun: tüm kayıtlar silinmiş sayılır (yoksa senkron hepsini geri getirir).
        var eski = durum, v = varsayilan(), simdi = Date.now();
        ['calisma', 'deneme', 'hata', 'kelime', 'alesSonuc', 'soruKayit', 'bosluk'].forEach(function (dz) { eski[dz].forEach(function (x) { v.silinen[x.id] = simdi; }); });
        Object.keys(eski.silinen).forEach(function (k) { v.silinen[k] = eski.silinen[k]; });
        // Havuz grupları iskelet olarak taşınır (iptal): başka cihaz havuzu geri getirmesin.
        v.havuz = eski.havuz.map(function (g) { return { id: g.id, t: g.t, o: [], iptal: true }; });
        durum = v; kartOturum.kuyruk = null; kaydet(); location.hash = '#bugun'; ciz();
      } }, 'Tüm veriyi sil')));
    return kok;
  }

  var EKRANLAR = { bugun: ekranBugun, calis: ekranCalis, soru: ekranSoru, okuma: ekranOkuma, deneme: ekranDeneme, hata: ekranHata, kelime: ekranKelime, konu: ekranKonu, ayar: ekranAyar };
  window.addEventListener('hashchange', function () {
    havuzSonuc = ''; ciz(); window.scrollTo(0, 0); document.getElementById('ana').focus({ preventScroll: true });
    var kz = document.querySelector('[data-kaydir]'); if (kz && kz.scrollIntoView) { try { kz.scrollIntoView({ block: 'start' }); } catch (e) { } }
  });
  window.__takip = { durum: function () { return durum; } }; // salt okunur kanca: ui-smoke testi
  /* Soru bankası arayüzü: banka IndexedDB'de (ana durum dışında); yalnız durum okuma/yazma kancası verilir. */
  function cihazId() {
    try {
      var c = localStorage.getItem(L.SORU_SABIT.CIHAZ_ANAHTAR);
      if (!c) { c = Math.random().toString(36).slice(2, 6); while (c.length < 4) c += '0'; localStorage.setItem(L.SORU_SABIT.CIHAZ_ANAHTAR, c); }
      return c;
    } catch (e) { return 'x' + Math.random().toString(36).slice(2, 5); }
  }
  window.SoruEkran.kur({
    h: h, ekle: ekle, durum: function () { return durum; },
    durumDegistir: function (fn) { var y = fn(durum); if (y) { durum = y; kaydet(); } },
    kaydet: kaydet, yenile: yenile, bugun: bugun, onayla: onayla, KONULAR: KONULAR, tarihTR: tarihTR, id: id, cihaz: cihazId(), parametre: hashParam
  });
  havuzAlmaDene(); // açılış: ilk çizimden önce, tek yazım
  ciz();
  /* Gün değişimi: uygulama açık kalmışsa yeni günün kotası gelsin (hepsi L.bugun() ile; alma yoksa yazım ve çizim yok). */
  function gunKontrol() {
    if (!havuzAlmaDene()) return;
    var a = document.activeElement;
    if (!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) && !bosluRota() && !soruRota()) yenile(true);
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) gunKontrol(); });
  window.addEventListener('focus', gunKontrol);
  window.addEventListener('pageshow', gunKontrol);
  setInterval(gunKontrol, 60000);
  if (window.Sync) window.Sync.baslat({
    al: function () { return durum; },
    tamamla: tamamla,
    // Buluttan birleşik durum geldi: yerel kaydı güncelle. Kullanıcı bir forma yazıyorsa ekranı yenileme.
    ata: function (d) {
      durum = tamamla(d); kartOturum.kuyruk = null; kaydet(true);
      var a = document.activeElement;
      if (!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) yenile(true); // elle açılmış form açık kalır (B3d)
    },
    // Yalnız Ayarlar'daki durum kartını yerinde tazele (formlardaki yazıyı bozma).
    durumDegisti: function () {
      var k = document.getElementById('sync-kart');
      if (k) k.replaceWith(syncKart());
      hesapSerit();
    }
  });
  hesapSerit();
})();
