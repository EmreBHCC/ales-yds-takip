// KAPI DZ-D4b: Okuma ekranında hız −/+ ile oynadıkça "Öneri: N" etiketi KAYMAZ. Gerçek headless Chrome (CDP), 390 px, GERÇEK fare tıklaması.
// Kurulum: kayıtlı son oturum "anlamadım" (hız 300, kip Kelime, dil en), şimdiki hız 300. −/+ düğmeleriyle (#ok-hiz-az, #ok-hiz-cok) hız adım adım oynatılır; her adımda:
//   şimdiki hız ≠ 275 ise TAM 1 adet #ok-oner ve metni "Öneri: 275"; şimdiki hız = 275 ise etiket yok (öneri şimdikiyle aynı). Etiket sayısı ≤ 1 ve değeri her adımda 275.
//   Ayrıca #ok-hiz girdisine doğrudan 150 ve 400 yazılınca (change olayı) aynı kural.
// Eşik: test/hedefler-dz.json oner_sabit_son_hiz, oner_beklenen.
// İhlalde gözlenen: "hız 275 iken Öneri: 250 etiketi çıktı; hız 250 → Öneri: 225" (öneri şimdiki hızın ±25'i).
// Çalıştır: node test/gate-dz-d4-oner-ui.mjs
import { sleep } from './chrome-yardimci.mjs';
import { HEDEF, okumaTohum, okumaKayit, kapiKos, sayfaHazirla } from './gate-dz-yardimci.mjs';

const SABIT = HEDEF.oner_sabit_son_hiz, BEKLENEN = HEDEF.oner_beklenen;
const OKU_JS = `const e=qa('#ok-oner'); return {sayi:e.length, metin:e.map(x=>x.textContent.trim()), hiz:+q('#ok-hiz').value};`;

await kapiKos(['DZ-D4b'], async ({ sunucu, tarayici, rapor }) => {
  const kayitlar = [okumaKayit(1, { anlama: 'evet', hiz: 250 }), okumaKayit(2, { anlama: 'hayir', hiz: SABIT })];
  const durum = okumaTohum({ okuma: kayitlar, metinSayisi: 2, ayarOkuma: { en: SABIT, tr: 250 } });
  const s = await sayfaHazirla(tarayici, sunucu, durum, { hash: '#okuma' });
  await s.bekle(`q('#ok-hiz-az')&&q('#ok-hiz-cok')`, { ad: 'Okuma hız düğmeleri' });
  const kusur = [], gozlem = [];
  const kontrol = (ad, g) => {
    const beklenenSayi = g.hiz === BEKLENEN ? 0 : 1;
    const deger = g.metin.map((m) => (m.match(/(\d+)/) || [])[1]).map(Number);
    gozlem.push(`${ad}: hız ${g.hiz} → ${g.sayi ? g.metin.join('/') : 'etiket yok'}`);
    if (g.sayi > 1) kusur.push(`${ad}: ${g.sayi} adet Öneri etiketi`);
    else if (g.sayi !== beklenenSayi) kusur.push(`${ad}: hız ${g.hiz} iken Öneri etiketi ${g.sayi ? '"' + g.metin[0] + '" çıktı (' + BEKLENEN + ' ise gizli olmalı)' : 'yok (Öneri: ' + BEKLENEN + ' görünmeli)'}`);
    else if (g.sayi === 1 && deger[0] !== BEKLENEN) kusur.push(`${ad}: hız ${g.hiz} iken "${g.metin[0]}" (Öneri: ${BEKLENEN} beklenir; öneri şimdiki hızla kayıyor)`);
  };
  kontrol('başlangıç', await s.calistir(OKU_JS));
  // −,−,−  sonra +,+,+,+,+,+ (300 → 225 → 375)
  const adimlar = ['az', 'az', 'az', 'cok', 'cok', 'cok', 'cok', 'cok', 'cok'];
  for (let i = 0; i < adimlar.length; i++) {
    await s.dokun('#ok-hiz-' + adimlar[i]);
    await s.bekle(`q('#ok-hiz')`, { ad: 'ekran yeniden çizildi' }); await sleep(150);
    kontrol(`${i + 1}. ${adimlar[i] === 'az' ? '−' : '+'}`, await s.calistir(OKU_JS));
  }
  // doğrudan yazma (change olayı): 150 ve 400
  for (const hedef of [150, 400, 275]) {
    await s.calistir(`const e=q('#ok-hiz'); e.value='${hedef}'; e.dispatchEvent(new Event('change',{bubbles:true})); return 1`);
    await sleep(250);
    kontrol(`yazılan ${hedef}`, await s.calistir(OKU_JS));
  }
  rapor('DZ-D4b', kusur.length === 0, kusur.length ? `${kusur.length} ihlal, ilki: ${kusur.slice(0, 3).join(' | ')} (gözlem: ${gozlem.slice(0, 6).join('; ')})` : `Öneri hep ${BEKLENEN} (${gozlem.length} adım)`);
});
