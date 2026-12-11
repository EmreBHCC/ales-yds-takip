// KAPI DZ-D1 (a, b, c, d): "Geçmişteki şeyleri her Sil'e bastığımda sayfada başa atıyor." Gerçek headless Chrome (CDP), 390 px, GERÇEK fare tıklaması.
// Sözleşme: goal-prompt-duzeltme.txt bölüm 2 (D1), 7.1, 8. Eşik: test/hedefler-dz.json scroll_tolerans_px (kapı sabit yazmaz).
//   DZ-D1a Okuma geçmişinde Sil → scrollY korunur.            DZ-D1b Okuma "Metin ekle" listesinde Sil → scrollY korunur.
//   DZ-D1c Çalışma kayıtları, Soru geçmişi, Hata defteri ve Deneme'deki katlı ALES sonuç listesinde Sil → scrollY korunur (üçü de geçmeli).
//   DZ-D1d Sekme DEĞİŞİMİ başa gider (merkezi kaydırma koruması sekme değişiminde eski konuma atmamalı).
// Kural: Sil + onay sonrası beklenen scrollY = min(önceki, yeni sayfanın alt sınırı); ±tolerans. Ek: Sil'den önce AÇIK olan katlı bölüm (details) kapanmamış olmalı;
//   bölüm kapanırsa sayfa kısalır ve scrollY "alt sınıra kadar" bahanesiyle sessizce başa yakın bir yere iner (Emre'nin gördüğü: sayfa başa atıyor).
// İhlalde gözlenen: "Sil sonrası scrollY 1769→374 (sayfa 2613→1218 px), #ok-gecmis açıkken kapandı".
// Onay penceresi (window.confirm) sayfa yüklenmeden önce "tamam"a sabitlenir: gerçek pencere CDP'de takılır; app.js onayla() çağrı anında window.confirm'e bakar.
// Çalıştır: node test/gate-dz-d1-sil-kaydirma.mjs
import { sleep, tohumDurum } from './chrome-yardimci.mjs';
import { HEDEF, okumaTohum, okumaKayit, kapiKos, sayfaHazirla, tiklaOlc, KAYDIRMA_JS } from './gate-dz-yardimci.mjs';

const TOL = HEDEF.scroll_tolerans_px;
const ACIK_JS = `return qa('details[id]').filter(d=>d.open).map(d=>d.id);`;

/* Hedef Sil düğmesini işaretle (yeniden çizimde işaret kaybolur: sorun değil), tıkla, ölç, değerlendir. */
async function silDene(s, ad, secici, indeks) {
  const var_ = await s.calistir(`const l=qa(${JSON.stringify(secici)}); if(!l[${indeks}]) return l.length; l[${indeks}].setAttribute('data-dz-hedef','1'); return -1;`);
  if (var_ !== -1) return { gecti: false, neden: `${ad}: Sil düğmesi bulunamadı (${secici}[${indeks}], listede ${var_} öğe)` };
  const acikOnce = await s.calistir(ACIK_JS);
  const onayOnce = await s.calistir(`return window.__onaylar||0`);
  const once = await tiklaOlc(s, '[data-dz-hedef]');
  await sleep(700);
  const sonra = await s.calistir(KAYDIRMA_JS);
  const acikSonra = await s.calistir(ACIK_JS);
  const onaySonra = await s.calistir(`return window.__onaylar||0`);
  if (onaySonra !== onayOnce + 1) return { gecti: false, neden: `${ad}: onay penceresi ${onaySonra - onayOnce} kez çağrıldı (1 beklenir; tıklama Sil'e ulaşmadı)` };
  if (once.y < 150) return { gecti: false, neden: `${ad}: ölçüm geçersiz, Sil öncesi scrollY=${once.y} (sayfa yeterince uzun/kaydırılmış değil)` };
  const beklenen = Math.min(once.y, sonra.maks);
  const sapma = Math.abs(sonra.y - beklenen);
  const kapanan = acikOnce.filter((k) => !acikSonra.includes(k));
  const ayrinti = `scrollY ${once.y}→${sonra.y} (beklenen ${beklenen}, sapma ${sapma} px; sayfa ${once.yuk}→${sonra.yuk} px)`;
  if (sapma > TOL) return { gecti: false, neden: `${ad}: Sil sonrası ${ayrinti}, tolerans ±${TOL} px` };
  if (kapanan.length) return { gecti: false, neden: `${ad}: Sil sonrası açık bölüm kapandı (${kapanan.map((k) => '#' + k).join(', ')}); ${ayrinti}` };
  return { gecti: true, neden: `${ad}: ${ayrinti}` };
}

const bilesik = (liste) => ({ gecti: liste.every((x) => x.gecti), neden: liste.map((x) => (x.gecti ? 'ok ' : 'FAIL ') + x.neden).join(' | ') });

await kapiKos(['DZ-D1a', 'DZ-D1b', 'DZ-D1c', 'DZ-D1d'], async ({ sunucu, tarayici, rapor }) => {
  // ---- a + b: Okuma (geçmiş 8 kayıt, 12 metin; iki bölüm de açık, sayfa uzun)
  const kayitlar = []; for (let i = 1; i <= 8; i++) kayitlar.push(okumaKayit(i));
  const tohumOkuma = () => okumaTohum({ okuma: kayitlar.map((k) => ({ ...k })), metinSayisi: 12, tema: 'acik' });
  let s = await sayfaHazirla(tarayici, sunucu, tohumOkuma(), { hash: '#okuma' });
  await s.bekle(`q('#ok-gecmis')&&q('#ok-metinler')`, { ad: 'Okuma ekranı' });
  const okumaAc = async () => { await s.calistir(`q('#ok-gecmis').open=true; q('#ok-metinler').open=true; return 1`); await sleep(150); };
  await okumaAc();
  const a = await silDene(s, 'Okuma geçmişi', '#ok-gecmis button.tehlike', 2);
  rapor('DZ-D1a', a.gecti, a.neden);
  // yeniden çizim sonrası bölümler kapanmış olabilir: b için yeniden aç (a'nın sonucu b'yi etkilemesin)
  await s.bekle(`q('#ok-gecmis')&&q('#ok-metinler')`, { ad: 'Okuma ekranı (b)' });
  await okumaAc();
  const b = await silDene(s, 'Okuma metin listesi', '#ok-metinler button.tehlike', 5);
  rapor('DZ-D1b', b.gecti, b.neden);

  // ---- c: Çalışma, Soru geçmişi, Hata defteri
  const tohumC = () => okumaTohum({ calisma: 40, soruKayit: 40, hata: 25, metinSayisi: 1 });
  s = await sayfaHazirla(tarayici, sunucu, tohumC(), { hash: '#calis' });
  await s.bekle(`q('#zamanlayici')&&qa('table button.tehlike').length>5`, { ad: 'Çalışma ekranı' });
  const c1 = await silDene(s, 'Çalışma son kayıtlar', 'table button.tehlike', 12);
  await s.git(sunucu.url + 'index.html#soru?ac=gecmis');
  await s.bekle(`qa('table button[aria-label="Kaydı sil"]').length>5`, { ad: 'Soru geçmişi' });
  const c2 = await silDene(s, 'Soru geçmişi', 'table button[aria-label="Kaydı sil"]', 12);
  await s.git(sunucu.url + 'index.html#hata');
  await s.bekle(`qa('.hk-kayit button[aria-label="Kaydı sil"]').length>5`, { ad: 'Hata defteri' });
  const c3 = await silDene(s, 'Hata defteri', '.hk-kayit button[aria-label="Kaydı sil"]', 8);
  s = await sayfaHazirla(tarayici, sunucu, okumaTohum({ deneme: 20, alesSonuc: 8, metinSayisi: 1 }), { hash: '#deneme' });
  await s.bekle(`q('#deneme-ales')&&qa('.dn-sil').length>5`, { ad: 'Deneme ekranı' });
  await s.calistir(`q('#deneme-ales').open=true; return 1`); await sleep(150);
  const c4 = await silDene(s, 'Deneme: ALES sonuçları (katlı bölüm)', '#deneme-ales button.tehlike', 3);
  const c = bilesik([c1, c2, c3, c4]);
  rapor('DZ-D1c', c.gecti, c.neden);

  // ---- d: sekme değişimi başa gider (kaydırma koruması yalnız aynı ekran + aynı sekme yeniden çiziminde)
  s = await sayfaHazirla(tarayici, sunucu, tohumC(), { hash: '#calis' });
  await s.bekle(`q('#zamanlayici')&&qa('table button.tehlike').length>5`, { ad: 'Çalışma ekranı (d)' });
  await s.calistir(`window.scrollTo(0, 700); return 1`); await sleep(250);
  const y0 = (await s.calistir(KAYDIRMA_JS)).y;
  await s.calistir(`q('#nav a[href="#okuma"]').click(); return 1`);
  await s.bekle(`q('#okuma')`, { ad: 'Okuma sekmesi açıldı' });
  await sleep(500);
  const y1 = (await s.calistir(KAYDIRMA_JS)).y;
  // geri: Okuma → Çalışma da başa gider
  await s.calistir(`window.scrollTo(0, 300); return 1`); await sleep(150);
  await s.calistir(`q('#nav a[href="#calis"]').click(); return 1`);
  await s.bekle(`q('#zamanlayici')`, { ad: 'Çalışma sekmesi geri' });
  await sleep(500);
  const y2 = (await s.calistir(KAYDIRMA_JS)).y;
  const dOk = y0 >= 600 && y1 <= TOL && y2 <= TOL;
  rapor('DZ-D1d', dOk, y0 < 600 ? `ölçüm geçersiz: ilk scrollY=${y0}` : `Çalışma ${y0}→Okuma sekmesi ${y1}, Okuma 300→Çalışma sekmesi ${y2} (her ikisi ≤ ${TOL} beklenir: sekme değişimi başa gider)`);
});
