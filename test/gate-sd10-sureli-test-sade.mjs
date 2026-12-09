// KAPI SD10 Süreli test sade (Paket F 2. tur, madde 3), gerçek headless Chrome, GERÇEK dokunuşlar (CDP), 390×844 ve 360×640.
// Kural: `#soru?ac=test` ekranında "Testi başlat"tan önce GÖRÜNÜR form alanı (input/select/textarea, checkbox dahil, kapalı <details> içindekiler sayılmaz) en çok 4 ve tam olarak
//   #sbf-sinav, #sbf-konu, #sbf-sayi, #sbf-sure. Gerisi (#sbf-cozulmemis, #sbf-yanlis, #sbf-taslaksiz, #sbf-tohum, #sbf-kip) DOM'da kalır (kimlik korunur) ama TEK kapalı katın (<details>, iç içe değil) içindedir;
//   kat başlığı "daha fazla" der; açılınca beş alan da görünür. "Tohum" jargonu etikette yok ("kod" der); Kip alanının yanında açıklama var. "Testi başlat" kaydırmadan ekranda (390×844 ve 360×640).
//   `?konu=Soru bankası` (hata kayıtlı, konusuz banka) #sbf-yanlis'ı işaretler ve o durumda kat AÇIK gelir (#sbf-yanlis görünür). "Süre" varsayılanı SINANMAZ (değişmez; Emre'ye soru).
// İhlalde gözlenen: Paket F'te 9 görünür form alanı (3 onay kutusu, Tohum, Kip dahil) ve "Testi başlat" ilk ekranda değil.
// Çalıştır: node test/gate-sd10-sureli-test-sade.mjs
// VARSAYIM: "Testi başlat" 360×640'ta da kaydırmadan görünmeli (sözleşme "ekranda" der, iki boyut istendi); fazla sıkı bulunursa yalnız o satır gevşetilir.
// VARSAYIM: "Kip açıklamalı" = #sbf-kip'in kap öğesinde (etiket dahil) etiketten en az 30 karakter uzun görünür bir açıklama metni vardır (metin sabitlenmez).
// VARSAYIM: "Daha fazla" bağı regex /daha fazla/i (sözleşme metni); "Tohum" yerine etikette /kod/i aranır.
import { kur, NF, ac, pencerede } from './netlik2-yardimci.mjs';
import { kontrolYarat } from './chrome-yardimci.mjs';
import { ALANLAR_JS, acDolu, dokun, dolu } from './sd-yardimci.mjs';

const K = kontrolYarat('SD10 Süreli test sade: en çok 4 alan, gerisi tek kat');
let o = null, o2 = null;
const DORT = ['sbf-sinav', 'sbf-konu', 'sbf-sayi', 'sbf-sure'];
const GERI = ['sbf-cozulmemis', 'sbf-yanlis', 'sbf-taslaksiz', 'sbf-tohum', 'sbf-kip'];
/* Kat bilgisi: gerisi alanlarının en yakın <details>'i, hepsi aynı mı, iç içe details var mı, özet metni, açık mı. */
const KAT_JS = NF.ARAC + `
const k=q('#sd-test'); if(!k) return null;
const ids=${JSON.stringify(GERI)}; const det=ids.map(i=>{ const e=q('#'+i); return e?e.closest('details'):null; });
const ayni=det.every(d=>d&&d===det[0]);
const d0=det[0];
const ic=!!(d0&&d0.parentElement&&d0.parentElement.closest('details'))||qa('details details',k).some(x=>x.contains(q('#sbf-tohum'))&&x!==d0);
const sm=d0?d0.querySelector(':scope > summary'):null;
const var_=ids.map(i=>!!q('#'+i));
const lb=(i)=>{ const e=q('#'+i); if(!e) return ''; const l=q('label[for='+i+']')||e.closest('label'); return norm((l||e.parentElement).textContent); };
const kipKap=q('#sbf-kip')?(q('#sbf-kip').closest('.alan')||q('#sbf-kip').parentElement.parentElement||q('#sbf-kip').parentElement):null;
return {hepsiVar:var_.every(Boolean), ayniKat:ayni, icIce:ic, ozet:sm?norm(sm.textContent):null, acik:d0?d0.open:null, tohumEtiket:lb('sbf-tohum'), kipEtiket:lb('sbf-kip'), kipKapMetin:kipKap?norm(kipKap.innerText):''};`;

await K.calistir(async () => {
  o = await kur(390, 844);
  const s = o.s;
  await acDolu(o, '#soru?ac=test');
  let alan = await s.calistir(ALANLAR_JS('#sd-test'));
  K.ok(`"Testi başlat"tan önce görünür form alanı en çok 4 (şimdi ${alan.length}: ${alan.join(', ')})`, alan.length <= 4, alan);
  K.ok('görünür dört alan: Sınav, Konu, Soru sayısı, Süre', DORT.every((i) => alan.includes(i)) && alan.length === 4, alan);
  const kat = await s.calistir(KAT_JS);
  K.ok('gerisi (#sbf-cozulmemis/-yanlis/-taslaksiz/-tohum/-kip) DOM\'da korunur (kimlik)', kat.hepsiVar, kat);
  K.ok('gerisi TEK ve aynı katın (<details>) içinde, iç içe kat yok', kat.ayniKat && !kat.icIce, kat);
  K.ok(`kat kapalı gelir ve başlığı "daha fazla" der (başlık: ${kat.ozet})`, kat.acik === false && /daha fazla/i.test(kat.ozet || ''), kat);
  K.ok('"Testi başlat" (#sb-test-baslat) kaydırmadan ekranda (390×844)', await pencerede(s, '#sb-test-baslat'));
  // kat açılınca beş alan görünür
  if (kat.ayniKat) {
    await s.calistir(NF.ARAC + `const d=q('#sbf-tohum').closest('details'); const sm=d.querySelector(':scope > summary'); sm.setAttribute('data-kapi-ozet','1'); return true;`);
    try { await dokun(s, '[data-kapi-ozet]'); } catch (e) { K.ok('"Daha fazla seçenek" özetine dokunulabilir', false, String(e.message)); }
    alan = await s.calistir(ALANLAR_JS('#sd-test'));
    K.ok(`kat açılınca gerisi görünür (şimdi ${alan.length} alan)`, GERI.every((i) => alan.includes(i)), alan);
    const k2 = await s.calistir(KAT_JS);
    K.ok(`"Tohum" jargonu etikette yok, düz Türkçe kod der (etiket: ${k2.tohumEtiket})`, !/tohum/i.test(k2.tohumEtiket) && /kod/i.test(k2.tohumEtiket), k2.tohumEtiket);
    K.ok(`Kip açıklamalı (kap metni ${k2.kipKapMetin.length} karakter, etiket ${k2.kipEtiket.length})`, k2.kipKapMetin.length >= k2.kipEtiket.length + 30, k2.kipKapMetin);
  } else { K.ok('"Tohum" jargonu etikette yok (kat olmadığı için sınanamadı)', false); K.ok('Kip açıklamalı (kat olmadığı için sınanamadı)', false); K.ok('kat açılınca gerisi görünür (kat yok)', false); }

  // ?konu=Tenses: yine en çok 4 alan, kat kapalı
  await acDolu(o, '#soru?konu=Tenses');
  alan = await s.calistir(ALANLAR_JS('#sd-test'));
  K.ok(`?konu=Tenses: görünür form alanı en çok 4 (şimdi ${alan.length})`, alan.length <= 4, alan);
  K.ok('?konu=Tenses: "Testi başlat" ekranda', await pencerede(s, '#sb-test-baslat'));

  // ?konu=Soru bankası: yanlış işaretli ve kat açık
  const konusuz = NF.bankaDolu({ konulu: false });
  const hata = ['S1:5', 'S1:9', 'S2:14', 'S2:20'].map((id, i) => ({ id: 'sbh-' + id, tarih: '2026-12-0' + (3 + i), sinav: 'yds', konu: 'Soru bankası', neden: 'Bilgi eksiği', not: 'Sentetik ' + id, cozuldu: false }));
  await ac(o, { durum: NF.durumIskelet({ hata }), banka: konusuz, hash: '#soru?konu=' + encodeURIComponent('Soru bankası') });
  const yan = await s.calistir(NF.ARAC + `const e=q('#sbf-yanlis'); return {var:!!e, isaret:!!(e&&e.checked), gorunur:gor(e)};`);
  K.ok('?konu=Soru bankası: #sbf-yanlis işaretli', yan.var && yan.isaret, yan);
  K.ok('?konu=Soru bankası: kat AÇIK gelir (#sbf-yanlis görünür)', yan.gorunur === true, yan);
  const k3 = await s.calistir(KAT_JS);
  K.ok('?konu=Soru bankası: kat açık, yine de tek kat', k3.acik === true && k3.ayniKat, k3);
  K.ok('?konu=Soru bankası: "Testi başlat" ekranda', await pencerede(s, '#sb-test-baslat'));

  // 360×640
  o2 = await kur(360, 640);
  await acDolu(o2, '#soru?ac=test');
  const a2 = await o2.s.calistir(ALANLAR_JS('#sd-test'));
  K.ok(`360×640: görünür form alanı en çok 4 (şimdi ${a2.length})`, a2.length <= 4, a2);
  K.ok('360×640: "Testi başlat" kaydırmadan ekranda', await pencerede(o2.s, '#sb-test-baslat'));
  K.ok('konsol hatası/istisna yok', s.hatalar.length === 0 && o2.s.hatalar.length === 0, [...s.hatalar, ...o2.s.hatalar]);
}, async () => { if (o2) await o2.kapat(); if (o) await o.kapat(); });
