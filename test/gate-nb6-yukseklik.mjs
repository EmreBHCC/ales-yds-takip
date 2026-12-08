// KAPI NB6: belge yüksekliği tavanları, gerçek headless Chrome. goal-prompt-e bölüm 10, E1, E4, E5; hedefler test/hedefler-e.json (kanıt koşusundan ÖNCE dondurulur).
// Denetlenen (390×844, saat 2026-12-08 taklit, sabit örnek veri): Soru çöz boş banka <= SORU_BOS_UST_PX, dolu banka (3×80 soru) <= SORU_DOLU_UST_PX, Deneme (6 deneme) <= DENEME_UST_PX, Hata (9 kayıt) <= HATA_UST_PX;
//   ölçü = max(documentElement.scrollHeight, body.scrollHeight); ayrıca hedefler-e.json dondurma denetimi (git'te izlenir, temiz, değerler sözleşmeyle aynı, ürün kodundan ve kanıttan ESKİ).
// Çalıştır: node test/gate-nb6-yukseklik.mjs
// VARSAYIM: Deneme ölçümü test/bugun-fixture.js bugunDurum() (6 deneme, 9 hata) ile; Hata ölçümü aynı durumun hata listesiyle; Soru çöz dolu = netlik-fixture bankaDolu().
import { kur, NF, fx, ac } from './netlik-yardimci.mjs';
import { kontrolYarat } from './chrome-yardimci.mjs';

const K = kontrolYarat('NB6 Yükseklik tavanları (hedefler-e.json)');
let o = null;
await K.calistir(async () => {
  const den = NF.hedefDondurmaDenetimi();
  den.satir.forEach((l) => K.not(l));
  K.ok('hedefler-e.json dondurma denetimi: ' + den.neden, den.gecti, den);
  const H = NF.hedefOku();
  o = await kur(390, 844);
  const s = o.s, dolu = NF.bankaDolu({ konulu: true });
  const olcumler = [
    ['Soru çöz boş banka', 'SORU_BOS_UST_PX', fx.bugunDurum(), null, '#soru'],
    ['Soru çöz dolu banka', 'SORU_DOLU_UST_PX', fx.bugunDurum(), dolu, '#soru'],
    ['Deneme (6 deneme)', 'DENEME_UST_PX', fx.bugunDurum(), null, '#deneme'],
    ['Hata defteri (9 kayıt)', 'HATA_UST_PX', fx.bugunDurum(), null, '#hata']
  ];
  for (const [ad, anahtar, durum, banka, hash] of olcumler) {
    await ac(o, { durum, banka, hash });
    const yuk = await s.calistir(NF.YUKSEKLIK_JS);
    K.ok(`${ad}: belge yüksekliği ${yuk} px <= ${H[anahtar]} px`, yuk <= H[anahtar], { yuk, tavan: H[anahtar], taban: H.taban });
  }
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0, s.hatalar);
}, async () => { if (o) await o.kapat(); });
