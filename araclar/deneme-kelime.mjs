#!/usr/bin/env node
/* Deneme PDF'inden "listede olmayan" kelimeleri çıkarır.
   Kullanım:
     node araclar/deneme-kelime.mjs <deneme.pdf> <TUMU-6K.txt> <cikti.md> [--baslik "2021-YDS/1"]

   Ne yapar: PDF'i uygulamanın kendi okuyucusuyla (vendor/pdf.js + soru.js ayrıştırıcısı) sorulara böler;
   soru köklerindeki, paragraflardaki ve şıklardaki bütün benzersiz İngilizce kelimeleri kök biçimine indirir
   (çoğul, -ed, -ing, -ly ...); kelime listesindeki ve çok yaygın işlev kelimeleri taban sözlüğündeki
   kelimeleri eler; kalanı "listeye eklenecek adaylar" olarak soru numarası ve bağlamıyla yazar.
   Yapay zekâ/ağ çağrısı yok; aynı girdi aynı çıktıyı verir.

   Veri kuralı: sınav PDF'i (ÖSYM telifi) ve kelime listesi (CC BY-SA, kişisel kullanım) bu depoya girmez;
   yollar argümandır, çıktı vault'ta durur. Cevap anahtarlı PDF verme (anahtar sayfası ayrıştırıcıda atlanır ama baz çözülmeden bakılmamalı). */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const Soru = require(path.join(KOK, 'soru.js'));

const TABAN = new Set(`a about above across after again against all almost alone along already also although always am among an and
another any anyone anything are around as at away back be became because become becomes been before behind being below
between both but by can cannot could did do does doing done down during each either else enough even ever every
everyone everything few for from further get gets given gives go goes going gone got had has have having he her here hers
herself him himself his how however if in into is it its itself just last least less let like many may me might more
most much must my myself neither never no nobody none nor not nothing now of off often on once one only onto or other
others otherwise our ours ourselves out over own per perhaps quite rather same shall she should since so some someone
something sometimes still such than that the their theirs them themselves then there therefore these they this those
though through thus to together too toward towards under unless until up upon us very was we well were what whatever
when whenever where whereas whether which while who whom whose why will with within without would yes yet you your yours
yourself first second third four five six seven eight nine ten hundred thousand million`.split(/\s+/));

const KELIME = /[A-Za-z]+(?:[-'][A-Za-z]+)*/g;

function argumanlar() {
  const a = process.argv.slice(2), poz = [];
  let baslik = 'Deneme';
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '--baslik') baslik = a[++i]; else poz.push(a[i]);
  }
  if (poz.length !== 3) { console.error('Kullanım: node araclar/deneme-kelime.mjs <deneme.pdf> <TUMU-6K.txt> <cikti.md> [--baslik "..."]'); process.exit(2); }
  return { pdf: poz[0], liste: poz[1], cikti: poz[2], baslik };
}

function listeOku(yol) {
  const k = new Set();
  for (const s of fs.readFileSync(yol, 'utf8').split(/\r?\n/)) {
    const b = s.split(' - ')[0].trim().toLowerCase();
    if (b) k.add(b);
  }
  return k;
}

/* Düzensiz çekimler (en yaygınlar). */
const DUZENSIZ = Object.fromEntries(`was:be were:be been:be am:be is:be are:be had:have has:have did:do done:do does:do went:go gone:go goes:go made:make
said:say saw:see seen:see took:take taken:take came:come gave:give given:give got:get gotten:get knew:know known:know thought:think found:find told:tell
felt:feel kept:keep left:leave brought:bring began:begin begun:begin held:hold stood:stand heard:hear ran:run wrote:write written:write bought:buy
built:build caught:catch chose:choose chosen:choose drew:draw drawn:draw drove:drive driven:drive ate:eat eaten:eat fell:fall fallen:fall flew:fly flown:fly
forgot:forget forgotten:forget grew:grow grown:grow hid:hide hidden:hide lost:lose met:meet paid:pay read:read rose:rise risen:rise sold:sell sent:send
set:set sat:sit spoke:speak spoken:speak spent:spend taught:teach threw:throw thrown:throw understood:understand woke:wake won:win wore:wear worn:wear
broke:break broken:break children:child men:man women:woman people:person feet:foot teeth:tooth mice:mouse lives:life wives:wife better:good best:good
worse:bad worst:bad led:lead`.split(/\s+/).map((p) => p.split(':')));

const SONEKLER = [['ies', 'y'], ['ied', 'y'], ['ier', 'y'], ['iest', 'y'], ['ily', 'y'], ['ves', 'f'], ['ves', 'fe'], ['es', ''], ['s', ''],
  ['ed', ''], ['ed', 'e'], ['ing', ''], ['ing', 'e'], ['ly', ''], ['er', ''], ['er', 'e'], ['est', ''], ['est', 'e'], ['ness', ''], ['ment', ''],
  ['ally', ''], ['ically', 'ic']];

/* Tek adım: bir sözcüğün olası kökleri. Kök (yeni ek dahil) en az 3 harf olmalı ('used' -> 'use'). */
function birAdim(k) {
  const a = new Set();
  if (k.endsWith("'s")) a.add(k.slice(0, -2));
  if (DUZENSIZ[k]) a.add(DUZENSIZ[k]);
  for (const [son, yeni] of SONEKLER) if (k.endsWith(son) && k.length - son.length + yeni.length >= 3) a.add(k.slice(0, -son.length) + yeni);
  for (const son of ['ed', 'ing', 'er', 'est']) {
    if (k.endsWith(son) && k.length - son.length >= 4 && k[k.length - son.length - 1] === k[k.length - son.length - 2]) a.add(k.slice(0, -son.length - 1));
  }
  return a;
}

/* İngiliz yazımı -> Amerikan (liste Amerikan yazımlı): behaviour -> behavior, organise -> organize, centre -> center. */
function amerikan(k) {
  const a = new Set();
  const b = k.replace(/our(s|ed|ing|able)?$/, 'or$1').replace(/is(e|es|ed|ing|ation|ations)$/, 'iz$1').replace(/yse(s|d)?$/, 'yze$1').replace(/tre(s)?$/, 'ter$1');
  if (b !== k) a.add(b);
  return a;
}

/* Kök adayları: iki adım (feelings -> feeling -> feel), düzensiz biçimler ve İngiliz yazımı dahil. */
function kokAdaylari(k) {
  const a = new Set([k]);
  for (const x of [...amerikan(k)]) a.add(x);
  for (let tur = 0; tur < 2; tur++) {
    for (const x of [...a]) { for (const y of birAdim(x)) a.add(y); for (const y of amerikan(x)) a.add(y); }
  }
  return a;
}
const bilinenMi = (k, liste) => [...kokAdaylari(k)].some((a) => liste.has(a) || TABAN.has(a));

async function pdfSayfalari(yol) {
  const pdfjs = await import(pathToFileURL(path.join(KOK, 'vendor/pdfjs-6.5.438/pdf.min.mjs')).href);
  pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(path.join(KOK, 'vendor/pdfjs-6.5.438/pdf.worker.min.mjs')).href;
  const veri = new Uint8Array(fs.readFileSync(yol));
  const doc = await pdfjs.getDocument({ data: veri, isEvalSupported: false }).promise;
  const sayfalar = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i), vp = p.getViewport({ scale: 1 }), tc = await p.getTextContent();
    const ogeler = tc.items.filter((it) => typeof it.str === 'string').map((it) => ({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: it.height || Math.abs(it.transform[3]) }));
    const t = Soru.sayfaMetni(ogeler, { genislik: vp.width });
    sayfalar.push({ no: i, metin: t.metin, guven: 1 });
  }
  try { if (typeof doc.destroy === 'function') await doc.destroy(); } catch (e) { /* kapanış hatası önemsiz */ }
  return sayfalar;
}

/* Daha önce karar verilmiş / listeye eklenmiş kelimeler tekrar aday çıkmasın:
   1) liste klasöründeki D*.txt (denemelerden listeye eklenenler),
   2) başka denemelerin Kelimeler tablolarında Karar sütunu "+" ya da "-" olan satırlar (çıktı dosyasının kendisi hariç). */
function oncekiKararlar(listeYolu, ciktiYolu) {
  const ekli = new Set(), karar = new Set();
  const listeKlasor = path.dirname(path.resolve(listeYolu));
  for (const ad of fs.readdirSync(listeKlasor)) {
    if (/^D\d+.*\.txt$/i.test(ad)) for (const k of listeOku(path.join(listeKlasor, ad))) ekli.add(k);
  }
  const kelimeKlasor = path.resolve(listeKlasor, '..', 'Deneme-Kelimeleri');
  if (fs.existsSync(kelimeKlasor)) {
    for (const ad of fs.readdirSync(kelimeKlasor)) {
      const yol = path.join(kelimeKlasor, ad);
      if (!ad.endsWith('.md') || ad === 'Index.md' || path.resolve(yol) === path.resolve(ciktiYolu)) continue;
      for (const satir of fs.readFileSync(yol, 'utf8').split(/\r?\n/)) {
        const m = /^\|\s*([+-])\s*\|\s*([^|\s]+)\s*\|/.exec(satir);
        if (m) karar.add(m[2].toLowerCase());
      }
    }
  }
  return { ekli, karar };
}

const { pdf, liste: listeYolu, cikti, baslik } = argumanlar();
const liste = listeOku(listeYolu);
/* Koruma: çıktı dosyasında Emre'nin yazdığı Karar işaretleri varsa üzerine yazma (başka ad ver ya da dosyayı sil). */
if (fs.existsSync(cikti) && /^\|\s*[+-]\s*\|/m.test(fs.readFileSync(cikti, 'utf8'))) {
  console.error(`Durdu: ${cikti} içinde Karar işaretleri (+/-) var, üzerine yazılmaz. Farklı bir çıktı adı ver.`);
  process.exit(3);
}
const { ekli, karar } = oncekiKararlar(listeYolu, cikti);
for (const k of ekli) liste.add(k);
const sayfalar = await pdfSayfalari(pdf);
const sonuc = Soru.ayristir(sayfalar, {});

/* Metin parçaları: [{ kaynak: 'soru N' | 'paragraf a-b', sik: bool, metin }] */
const parcalar = [];
for (const p of sonuc.paragraflar) parcalar.push({ kaynak: `paragraf ${p.aralik[0]}-${p.aralik[1]}`, sik: false, metin: p.metin });
for (const s of sonuc.sorular) {
  parcalar.push({ kaynak: `soru ${s.no}`, sik: false, metin: s.metin });
  for (const [h, t] of Object.entries(s.sik)) parcalar.push({ kaynak: `soru ${s.no}`, sik: true, harf: h, metin: t });
}

/* Türkçe parça (çeviri soruları): harflerin %3'ünden fazlası Türkçeye özgü, ya da sözcüklerin %5'inden fazlası yaygın Türkçe sözcük.
   Oran eşiği: İngilizce paragrafta tek "ü" (Tübingen) paragrafı elemesin. Bu parçalar taranmaz. */
const TR_HARF = /[çğıöşüÇĞİÖŞÜ]/g;
const TR_SOZ = new Set('bir ve bu ile için olarak daha çok gibi ancak fakat veya ama de da ki ne mi'.split(' '));
const turkceMi = (m) => {
  const harf = (m.match(/\p{L}/gu) || []).length || 1, tr = (m.match(TR_HARF) || []).length;
  const soz = m.toLowerCase().match(/\p{L}+/gu) || [];
  const trSoz = soz.filter((w) => TR_SOZ.has(w)).length;
  return tr / harf > 0.03 || (trSoz >= 2 && trSoz / Math.max(1, soz.length) > 0.05);
};
const ROMEN = /^(i{1,3}|iv|v|vi{0,3}|ix|x)$/;

const eskiKarar = new Set();
const sayac = new Map(), sikta = new Set(), ornek = new Map(), benzersiz = new Set(), kaynaklar = new Map();
for (const pr of parcalar) {
  if (turkceMi(pr.metin)) continue;
  for (const m of pr.metin.matchAll(KELIME)) {
    const ham = m[0], k = ham.toLowerCase();
    if (k.length < 3 || TABAN.has(k) || ROMEN.test(k)) continue;
    benzersiz.add(k);
    if (bilinenMi(k, liste)) continue;
    if ([...kokAdaylari(k)].some((a) => karar.has(a))) { eskiKarar.add(k); continue; }
    const onceki = pr.metin.slice(0, m.index).trimEnd();
    const cumleBasi = m.index === 0 || /[.!?:]$/.test(onceki);
    if (/^[A-Z]/.test(ham) && !cumleBasi && ham !== ham.toUpperCase()) continue;   // özel ad sezgisi
    sayac.set(k, (sayac.get(k) || 0) + 1);
    if (pr.sik) sikta.add(k);
    if (!kaynaklar.has(k)) kaynaklar.set(k, new Set());
    kaynaklar.get(k).add(pr.kaynak.replace(/^(soru|paragraf) /, ''));
    if (!ornek.has(k)) {
      const b = Math.max(0, m.index - 55);
      const ek = pr.sik ? ` [şık ${pr.harf}]` : '';
      ornek.set(k, { kaynak: pr.kaynak, baglam: (b ? '…' : '') + pr.metin.slice(b, m.index + ham.length + 55).trim() + '…' + ek });
    }
  }
}

const adaylar = [...sayac.keys()].sort((x, y) => (sikta.has(y) - sikta.has(x)) || (sayac.get(y) - sayac.get(x)) || (x < y ? -1 : 1));
const esc = (s) => s.replace(/\|/g, '/');
let md = `# Kelimeler: ${baslik}\n\n`;
md += `- Ayrıştırıcı: ${sonuc.rapor.ozet}\n`;
md += `- Sınavda geçen benzersiz kelime (≥3 harf, işlev kelimeleri hariç): **${benzersiz.size}**\n`;
md += `- Listede (ya da kök biçimiyle) bulunan: **${benzersiz.size - adaylar.length - eskiKarar.size}** (denemelerden eklenen D*.txt dahil: ${ekli.size} kelime)\n`;
md += `- Başka denemelerde \`+\`/\`-\` kararı verilmiş, tekrar sorulmayan: **${eskiKarar.size}**\n`;
md += `- **Listede olmayan aday: ${adaylar.length}** (şıkta geçen: ${adaylar.filter((k) => sikta.has(k)).length})\n\n`;
md += 'Sütunlar: `şık` = bir şıkta geçiyor (sorulan kelime olma ihtimali yüksek, üstte); `sayı` = sınavda kaç kez; `nerede` = soru no / paragraf aralığı. ';
md += "**Karar sütunu Emre'nin:** `+` listeye ekle, `-` gereksiz / özel ad / liste zaten kapsıyor, boş = bakılmadı. Eklenecekse Türkçe karşılığı son sütuna.\n\n";
md += '| Karar | Kelime | şık | sayı | nerede | İlk bağlam | Türkçe (eklenecekse) |\n| --- | --- | --- | --- | --- | --- | --- |\n';
for (const k of adaylar) {
  const o = ornek.get(k);
  md += `| | ${k} | ${sikta.has(k) ? '✓' : ''} | ${sayac.get(k)} | ${[...kaynaklar.get(k)].slice(0, 4).join(', ')} | ${esc(o.baglam)} | |\n`;
}
md += '\n## Sınırlar\n\n';
md += '- Kök indirgeme sezgiseldir: listede olan bir kelimenin çekimi aday çıkabilir; `-` ile geç.\n';
md += '- Özel adlar büyük harf sezgisiyle ayıklanır; cümle başındaki özel adlar aday görünebilir.\n';
md += '- "Listede" yalnız `TUMU-6K.txt`\'te geçmek demektir; Emre\'nin uygulamaya yüklediği kısım ayrıdır.\n';
md += '- Ayrıştırılamayan ya da eksik soru varsa yukarıdaki ayrıştırıcı satırında yazar; o sorulardaki kelimeler eksik kalır.\n';
fs.writeFileSync(cikti, md, 'utf8');
console.log(`${sonuc.rapor.ozet} | benzersiz=${benzersiz.size} kapsanan=${benzersiz.size - adaylar.length - eskiKarar.size} aday=${adaylar.length} sikta=${adaylar.filter((k) => sikta.has(k)).length}`);
