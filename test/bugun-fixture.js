/* Arayüz A+B kapıları (K1-K5, KB1-KB4) için ORTAK sabit örnek veri ve yardımcılar. Hem node:test (require) hem .mjs (import) kullanır.
   Bağımlılık yok. Kod yazan ajan bu dosyayı DEĞİŞTİRMEZ ("kapı yanlış" ise IMPLEMENTATION.md'ye yazılır; test yazarı düzeltir).

   SABİT ÖRNEK (goal-prompt "VİTRİNLER 2"): BUGUN = 2026-12-08 (Salı; takvim haftası Pzt 2026-12-07).
     14 günlük çalışma (BUGUN-14 .. BUGUN-1, kesintisiz, günde 45 dk), 40 kart, 9 hata (3 çözülmüş), 6 deneme, 3 sınav tarihi
     (YDS/1 = 110 gün, ALES/1 = 131 gün, ALES/2 = 215 gün), açık rozet 6/12 (ilk-adim, seri-3, seri-7, saat-10, ilk-deneme, deneme-5).
   Saat taklidi ürün koduna bayrak koymadan CDP ile: sabitGunKur(sayfa, 'YYYY-MM-DD') (o günün öğlesi). */
'use strict';
const BUGUN = '2026-12-08';
const ROZET_ACIK = 6, ROZET_TOPLAM = 12;
const YAKIN_SINAV = { ad: 'YDS/1', tarih: '2027-03-28', gun: 110 };
const DIGER_SINAV = [{ ad: 'ALES/1', tarih: '2027-04-18', gun: 131 }, { ad: 'ALES/2', tarih: '2027-07-11', gun: 215 }];

/* Saf takvim aritmetiği (logic.js'ten BAĞIMSIZ: kapılar logic.js'in kendi tarih yardımcılarına güvenmesin). */
function gunEkle(tarih, n) {
  const p = tarih.split('-');
  return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n)).toISOString().slice(0, 10);
}
function gunFarki(a, b) { // b - a
  const pa = a.split('-'), pb = b.split('-');
  return Math.round((Date.UTC(+pb[0], +pb[1] - 1, +pb[2]) - Date.UTC(+pa[0], +pa[1] - 1, +pa[2])) / 86400000);
}
function haftaBasi(tarih) { // Pazartesi
  const p = tarih.split('-');
  const g = (new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay() + 6) % 7;
  return gunEkle(tarih, -g);
}

const NEDENLER = ['Bilgi eksiği', 'Dikkat hatası', 'Süre yetmedi', 'Kelime bilmiyordum', 'Tahminle doğru çıktı', 'Soruyu yanlış okudum'];

function bugunDurum() {
  const calisma = [];
  for (let i = 14; i >= 1; i--) calisma.push({ id: 'c' + i, tarih: gunEkle(BUGUN, -i), sinav: i % 2 ? 'yds' : 'ales', konu: 'Konu ' + i, dk: 45, not: '' });
  const KUTU = [0, 1, 2, 3, 0, 1, 2, 3, 4, 5]; // 40 kart; kutu >= 4 olan yalnız 2 (kutu-4 rozeti için en az 10 gerekir: kapalı kalır)
  const kelime = [];
  for (let i = 1; i <= 40; i++) {
    const kutu = i <= 32 ? [0, 1, 2, 3][i % 4] : KUTU[i - 31];
    kelime.push({ id: 'k' + i, en: 'kelime' + i, tr: 'karşılık ' + i, ornek: 'Bu bir örnek cümledir ' + i + '.', kutu, sonraki: gunEkle(BUGUN, (i % 4 === 0 ? -(i % 9) : (i % 7) + 1)) });
  }
  const hata = [];
  for (let i = 1; i <= 9; i++) hata.push({ id: 'h' + i, tarih: gunEkle(BUGUN, -i), sinav: i % 2 ? 'yds' : 'ales', konu: 'Hata konusu ' + i, neden: NEDENLER[i % 6], not: 'Not ' + i, cozuldu: i <= 3 });
  const deneme = [];
  for (let i = 1; i <= 6; i++) {
    const yds = i % 2 === 1;
    deneme.push(yds
      ? { id: 'd' + i, tarih: gunEkle(BUGUN, -i * 3), sinav: 'yds', soru: 80, dogru: 50 + i, not: '' }
      : { id: 'd' + i, tarih: gunEkle(BUGUN, -i * 3), sinav: 'ales-sayisal', soru: 50, dogru: 28 + i, yanlis: 10, not: '' });
  }
  const sil = 1700000000000;
  return {
    v: 1,
    ayar: {
      ydsHedef: 80, alesHedefNet: 40, alesHedefPuan: 70, haftalikSaat: 5, tema: 'oto', hareket: 'oto', sonYedek: null,
      tarihler: [
        { id: 't1', ad: 'YDS/1', tarih: '2027-03-28', dogrulandi: false },
        { id: 't2', ad: 'ALES/1', tarih: '2027-04-18', dogrulandi: false },
        { id: 't3', ad: 'ALES/2', tarih: '2027-07-11', dogrulandi: false }
      ]
    },
    calisma, deneme, hata, kelime, konu: {}, alesSonuc: [], soruKayit: [], bosluk: [],
    // uygulama takvimi kendiliğinden tamamlar (takvimiBirlestir); silinmiş sayılan dört satır geri gelmesin: tam 3 sınav kalır
    silinen: { 'takvim:YÖKDİL/1': sil, 'takvim:YÖKDİL/2': sil, 'takvim:YDS/2': sil, 'takvim:ALES/3': sil },
    guncel: 1
  };
}

/* Fixture'ın eski mantıkla XP'si, kapıda bağımsız hesaplanır (formül: dk×1, deneme×40, çözülen hata×8, kutu×3). */
function bugunXpBagimsiz(d) {
  let xp = 0;
  d.calisma.forEach(c => { xp += c.dk > 0 ? c.dk : 0; });
  xp += d.deneme.length * 40;
  d.hata.forEach(h => { if (h.cozuldu) xp += 8; });
  d.kelime.forEach(k => { xp += k.kutu > 0 ? k.kutu * 3 : 0; });
  return xp;
}

/* Sabit gün: CDP ile Date taklidi (yeni belgelere enjekte edilir; ürün koduna bayrak yok). Gün öğlesine kaydırır. */
async function sabitGunKur(sayfa, tarih) {
  const { zamanKaynagi } = require('./havuz-fixture.js');
  const p = tarih.split('-');
  const ofs = new Date(+p[0], +p[1] - 1, +p[2], 12, 0, 0).getTime() - Date.now();
  if (sayfa._sabitGunId) await sayfa.gonder('Page.removeScriptToEvaluateOnNewDocument', { identifier: sayfa._sabitGunId });
  const r = await sayfa.gonder('Page.addScriptToEvaluateOnNewDocument', { source: zamanKaynagi(ofs) });
  sayfa._sabitGunId = r.result.identifier;
  await sayfa.gonder('Runtime.evaluate', { expression: 'window.__sahteZaman ? (window.__sahteZaman.ofs=' + ofs + ') : 0' });
}

/* Dondurulan hedefler (test/hedefler-ab.json) */
function hedefAb() { return JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, 'hedefler-ab.json'), 'utf8')); }

/* Gerçek tuş girdisi (CDP Input.dispatchKeyEvent): keyDown(+text) ve keyUp. Odaktaki öğenin yerel davranışı da çalışır
   (düğmede Boşluk keyup'ta, Enter keydown'da tıklar; textarea'ya yazılır). ad: 'Space' | 'Enter' | '1'..'9' */
const TUSLAR = { Space: { key: ' ', code: 'Space', vk: 32, text: ' ' }, Enter: { key: 'Enter', code: 'Enter', vk: 13, text: '\r' } };
for (let i = 1; i <= 9; i++) TUSLAR[String(i)] = { key: String(i), code: 'Digit' + i, vk: 48 + i, text: String(i) };
async function tus(sayfa, ad, bekleMs) {
  const t = TUSLAR[ad];
  if (!t) throw new Error('bilinmeyen tuş: ' + ad);
  await sayfa.gonder('Page.bringToFront');
  await sayfa.gonder('Input.dispatchKeyEvent', { type: 'keyDown', key: t.key, code: t.code, windowsVirtualKeyCode: t.vk, nativeVirtualKeyCode: t.vk, text: t.text, unmodifiedText: t.text });
  await sayfa.gonder('Input.dispatchKeyEvent', { type: 'keyUp', key: t.key, code: t.code, windowsVirtualKeyCode: t.vk, nativeVirtualKeyCode: t.vk });
  await new Promise(r => setTimeout(r, bekleMs === undefined ? 140 : bekleMs));
}

module.exports = { BUGUN, ROZET_ACIK, ROZET_TOPLAM, YAKIN_SINAV, DIGER_SINAV, gunEkle, gunFarki, haftaBasi, bugunDurum, bugunXpBagimsiz, sabitGunKur, hedefAb, tus };
