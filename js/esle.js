/* ============================================================
   Karekod ↔ öğretmen dosyası eşleştirme (tarayıcıda ve node'da çalışır)
   ------------------------------------------------------------
   Öğretmenler dosyalarına farklı adlar verir: "IHL10_S012_E3_SES01.mp3",
   "iar10_s034_a08_EBA.mp4", "Ihl10_U1_Syf27_Olcek.pdf", "arp1001_s16_e3_…/".
   Karekodun yanındaki basılı etiket ("صوت 12", "Ses 12", "نشاط 3") ve sayfası
   ile dosya yolundaki sayfa / tür / numara / ünite ipuçları puanlanır; her dosya
   en çok bir karekoda verilir. Emin olunamayan karekodlar boş kalır (Claude'a
   ya da öğretmene sorulur).
   ============================================================ */

export const harekesiz = (t) => String(t || "").normalize("NFKC").replace(/[\p{M}ـ�]/gu, "");
const ARAP_RAKAM = /[٠-٩۰-۹]/g;
const rakam = (t) => t.replace(ARAP_RAKAM, (d) => String((d.charCodeAt(0) & 0xf) % 10));
const tr = (t) => t.toLocaleLowerCase("tr").replace(/ı/g, "i").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ö/g, "o").replace(/ç/g, "c").normalize("NFD").replace(/\p{M}/gu, "");

/* ---------- türler ---------- */
// karekod etiketi → tür (Arapça ve Türkçe). Sıra önemli: özelden genele.
const ETIKET_TUR = [
  [/موقع|eba|alan(i)? linki|unite (alan|sayfa)/, "dis"],
  [/مفتاح|cevap anahtar/, "cevap"],
  [/مراجع|kaynakca/, "kaynakca"],
  [/ستماع|dinleme metin/, "dinleme"],
  [/ذاكرة|hafiza/, "hafiza"],
  [/تقييمي|unite sonu|degerlendirme/, "degerlendirme"],
  [/تقييم|واجب|olcek|odev/, "olcek"],
  [/قائمة|متابعة|kontrol/, "liste"],
  [/مختصر|ozet/, "ozet"],
  [/لعبة|oyun/, "oyun"],
  [/فيديو|رسوم|متحرك|video|animasyon|canlandirma/, "video"],
  [/عرض|sunu|arz/, "sunu"],
  [/صوت|ses|dinle/, "ses"],
  [/نشاط|etkinlik|alistirma/, "etkinlik"],
];
export function etiketOku(etiket) {
  const ham = rakam(harekesiz(etiket));
  const duz = tr(ham).replace(/\s+/g, " ");
  const bitisik = duz.replace(/\s+/g, "");
  let tur = null;
  for (const [re, t] of ETIKET_TUR) if (re.test(bitisik) || re.test(duz)) { tur = t; break; }
  const n = (duz.match(/\d{1,3}/) || [])[0];
  return { tur, no: n ? +n : null };
}

const UZ = (y) => (y.match(/\.([a-z0-9]{1,5})$/i) || [, ""])[1].toLowerCase();
const SINIF = {
  ses: ["mp3", "wav", "m4a", "ogg", "aac", "oga", "opus"],
  video: ["mp4", "webm", "m4v", "mov", "ogv"],
  belge: ["pdf", "docx", "doc", "pptx", "ppt", "xlsx", "odt"],
  resim: ["png", "jpg", "jpeg", "webp", "gif", "svg"],
  paket: ["zip"],
};
export function dosyaSinifi(yol) {
  if (yol.endsWith("/")) return "klasor";
  const u = UZ(yol);
  for (const [k, L] of Object.entries(SINIF)) if (L.includes(u)) return k;
  return null;
}
// karekod türü hangi dosya sınıflarıyla uyuşur
const UYAR = {
  ses: ["ses"], dinleme: ["belge", "ses"], video: ["video"],
  etkinlik: ["klasor", "paket", "belge"], oyun: ["klasor", "paket", "belge"], hafiza: ["klasor", "paket"],
  sunu: ["klasor", "paket", "belge", "video"], ozet: ["klasor", "paket", "belge", "video"],
  degerlendirme: ["klasor", "paket", "belge"], olcek: ["belge", "resim"], liste: ["belge", "resim"],
  cevap: ["belge"], kaynakca: ["belge"], dis: [],
};
// yoldaki türü ele veren sözcükler
const YOL_TUR = [
  [/hafiza/, "hafiza"], [/olcek|odev/, "olcek"], [/kontrol|kntrl/, "liste"], [/oyun/, "oyun"],
  [/dinleme/, "dinleme"], [/unite ?sonu|degerlendirme/, "degerlendirme"], [/ozet|sunu(?!s)|unite sunu/, "ozet"],
  [/(^|[^a-z])arz/, "sunu"], [/video|_a\d/, "video"], [/(^|[^a-z])ses|sesler/, "ses"],
  [/etkinlik|eicerik|_e\d/, "etkinlik"], [/cevap[ _-]?anahtar/, "cevap"],
];

/* ---------- dosya yolundan ipuçları ---------- */
const sayi1 = (re, t) => { const m = t.match(re); return m ? +m[m.length - 1] : null; };
export function yolOku(yol) {
  const parca = yol.replace(/\/$/, "").split("/");
  const ad = tr(parca[parca.length - 1]).replace(/\.[a-z0-9]{1,5}$/, "");
  const ust = tr(parca.slice(0, -1).join("/"));
  const ikisi = ust + "/" + ad;
  const sayfaRe = /(?:^|[^a-z0-9])(?:s|sy|syf|sf|sayfa|sayfa_|p|page|pg)[ ._-]*0*(\d{1,3})(?![0-9])/;
  const sayfa = sayi1(sayfaRe, ad) ?? sayi1(sayfaRe, ust.split("/").pop() || "");
  let unite = sayi1(/(?:^|[^a-z0-9])(?:u|unite|unit)[ ._-]*0*(\d{1,2})(?![0-9])/, ad)
    ?? sayi1(/(?:^|[^0-9])(\d{1,2})[ .]*unite/, ad)
    ?? sayi1(/[a-z]+(?:9|10|11|12)0(\d)(?![0-9])/, ad)                   // arp1001 → 10. sınıf 1. ünite
    ?? sayi1(/(?:^|[^0-9])(?:9|10|11|12)\.(\d)\.\d{1,2}(?![0-9])/, ad)   // 10.1.2_hafiza
    ?? sayi1(/(?:^|[^a-z0-9])(?:u|unite|unit)[ ._-]*0*(\d{1,2})(?![0-9])/, ust)
    ?? sayi1(/(?:^|[^0-9])(\d{1,2})[ .]*unite/, ust)
    ?? sayi1(/[a-z]+(?:9|10|11|12)0(\d)(?![0-9])/, ust);
  const no = {
    ses: sayi1(/ses[ ._-]*0*(\d{1,3})(?![0-9])/, ad),
    etkinlik: sayi1(/(?:^|[^a-z0-9])(?:e|etk|etkinlik)[ ._-]*0*(\d{1,3})(?![0-9])/, ad),
    video: sayi1(/(?:^|[^a-z0-9])(?:a|v|video|anim)[ ._-]*0*(\d{1,3})(?![0-9])/, ad),
    sunu: sayi1(/(?:arz|sunu)[ ._-]*0*(\d{1,2})(?![0-9])/, ad),
    oyun: sayi1(/oyun[ ._a-z-]*?0*(\d{1,2})(?![0-9])/, ad),
    hafiza: sayi1(/(?:^|[^0-9])(?:9|10|11|12)\.\d\.(\d{1,2})(?![0-9])/, ad) ?? sayi1(/(?:^|[^0-9])0*(\d{1,2})[ ._-]*hafiza/, ad) ?? sayi1(/hafiza[ ._a-z-]*?0*(\d{1,2})(?![0-9])/, ad),
  };
  let tur = null;
  for (const [re, t] of YOL_TUR) if (re.test(ad)) { tur = t; break; }
  if (!tur) for (const [re, t] of YOL_TUR) if (re.test(ust)) { tur = t; break; }
  const eski = /(^|\/)(eski|eskiler|old|yedek|arsiv|backup)(\/|$)|[ _-](eski|old)$/.test(ikisi);
  const yeni = /revize|rev[-_ ]?\d|guncel|son ?hali|final/.test(ad);
  return { yol, ad, sinif: dosyaSinifi(yol), sayfa, unite, no, tur, eski, yeni };
}

/* ---------- puan ---------- */
function puanla(q, d) {
  const neden = [];
  let p = 0;
  const kt = q.tur;
  if (kt && UYAR[kt] && !UYAR[kt].includes(d.sinif)) return null;          // ses karekoduna pdf olmaz
  if (q.sayfa != null && d.sayfa != null) {
    if (q.sayfa === d.sayfa) { p += 4; neden.push("sayfa"); } else p -= 6;
  }
  if (q.unite != null && d.unite != null) { if (q.unite === d.unite) { p += 1; neden.push("ünite"); } else p -= 3; }
  if (kt && d.tur) {
    const tekil = ["cevap", "kaynakca", "ozet", "degerlendirme", "dinleme"].includes(kt);
    const ayni = kt === d.tur || (kt === "ozet" && d.tur === "sunu") || (kt === "oyun" && d.tur === "hafiza") || (kt === "etkinlik" && d.tur === "oyun");
    if (ayni) { p += tekil ? 3 : 2; neden.push("tür"); } else p -= 1.5;
  } else if (kt && UYAR[kt]?.[0] === d.sinif) p += 1;
  const anahtar = kt === "dinleme" ? "ses" : kt === "ozet" ? "sunu" : kt;
  const dn = d.no[anahtar];
  if (q.no != null && dn != null) {
    if (q.no === dn) { p += 3; neden.push("numara"); }
    // kitap boyunca sayılan etiket ("hafıza oyunu 3") ↔ ünite içinde sayılan dosya ("10.2.1"): ünitedeki sırası
    else if (q.sira != null && q.sira === dn && q.unite != null && q.unite === d.unite) { p += 2.5; neden.push("ünite içi sıra"); }
    else p -= 3;
  }
  if (q.kuyruk && d.ad.includes(q.kuyruk)) { p += 6; neden.push("adres"); }
  if (d.eski) p -= 2;
  if (d.yeni) p += 0.3;
  return { p, neden };
}

function karekodOku(k) {
  const e = etiketOku(k.etiket);
  let kuyruk = null;
  try {
    const u = new URL(k.adres);
    if (!/eba\.gov\.tr/.test(u.host)) {
      const s = tr(decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() || "")).replace(/\.[a-z0-9]{1,5}$/, "");
      if (s.length >= 5) kuyruk = s;
    }
  } catch (_) {}
  return { id: k.id, sayfa: k.sayfa ?? null, unite: k.unite ?? null, tur: e.tur, no: e.no, kuyruk };
}

/* bir karekod için öğretmenin seçebileceği adaylar (uyumlu türde), puana göre */
export function siraliAday(k, dosyalar) {
  const q = karekodOku(k);
  return dosyalar.map(yolOku).filter((d) => d.sinif && (!q.tur || !UYAR[q.tur] || !UYAR[q.tur].length || UYAR[q.tur].includes(d.sinif)))
    .map((d) => ({ yol: d.yol, p: (puanla(q, d) || { p: -99 }).p })).sort((a, b) => b.p - a.p || a.yol.localeCompare(b.yol));
}

/*  karekodlar: [{id, sayfa (basılı), etiket, adres, unite?}]
    dosyalar:   ["klasör/alt/dosya.mp3", "klasör/etkinlik/" (etkinlik klasörü), …]
    boyut:      isteğe bağlı Map(yol → bayt): eş puanda küçük dosya seçilir
    Dönüş: Map(id → {dosya, puan, guven: "yesil"|"sari", neden}) — eşleşmeyen karekod yok */
export function esle(karekodlar, dosyalar, boyut = new Map()) {
  const D = dosyalar.map(yolOku).filter((d) => d.sinif);
  const Q = karekodlar.map(karekodOku);
  // her karekodun kendi ünitesinde, kendi türündeki sırası (sayfa sırasıyla)
  const grup = new Map();
  for (const q of [...Q].sort((a, b) => (a.sayfa ?? 0) - (b.sayfa ?? 0))) {
    if (q.unite == null || !q.tur || q.no == null) continue;
    const g = q.unite + "|" + q.tur; grup.set(g, (grup.get(g) || 0) + 1); q.sira = grup.get(g);
  }
  const adaylar = [];
  const enIyi = new Map();
  for (const q of Q) {
    if (q.tur === "dis") continue;
    const L = [];
    for (const d of D) {
      const r = puanla(q, d);
      if (r && r.p >= 3) L.push({ q, d, ...r });
    }
    L.sort((a, b) => b.p - a.p);
    enIyi.set(q.id, L);
    adaylar.push(...L);
  }
  // eş puanda: Word / PowerPoint / Excel en sona (aynı adlı PDF kitabın içinde okunur — v12), sonra daha küçük dosya, sonra daha kısa ad
  const ofis = (d) => (/\.(docx?|odt|rtf|pptx?|ppsx?|odp|xlsx?|ods)$/i.test(d.yol) ? 1 : 0);
  adaylar.sort((a, b) => b.p - a.p || ofis(a.d) - ofis(b.d) || (boyut.get(a.d.yol) ?? 0) - (boyut.get(b.d.yol) ?? 0) || a.d.yol.length - b.d.yol.length);
  // aynı adresli karekodlar (ör. "kitap nasıl kullanılır" sayfasındaki örnekler) aynı dosyaya gider:
  // en iyi puanlı örnek eşleşir, ötekiler ondan kopyalanır
  const adresi = new Map(karekodlar.map((k) => [k.id, k.adres]));
  const adresDosya = new Map();
  const sonuc = new Map(), kullanildi = new Set();
  for (const a of adaylar) {
    // adresi başka karekoda verilmişse yalnız kendine özgü ipucu (sayfa, numara, sıra) taşıyan aday geçer
    const kendine = a.neden.some((n) => n === "sayfa" || n === "numara" || n === "ünite içi sıra");
    if (sonuc.has(a.q.id) || kullanildi.has(a.d.yol) || (adresDosya.has(adresi.get(a.q.id)) && !kendine)) continue;
    const L = enIyi.get(a.q.id);
    // aynı karekod için aynı puanda başka TÜRDE aday varsa (ses mi video mu?) emin değiliz
    const rakip = L.find((b) => b.d.yol !== a.d.yol && !kullanildi.has(b.d.yol) && b.p >= a.p - 1 && b.d.sinif !== a.d.sinif);
    const guven = a.p >= 7 && !rakip ? "yesil" : "sari";
    sonuc.set(a.q.id, { dosya: a.d.yol, puan: a.p, guven, neden: a.neden.join(" + ") });
    kullanildi.add(a.d.yol);
    if (adresi.get(a.q.id)) adresDosya.set(adresi.get(a.q.id), { ...sonuc.get(a.q.id), tur: a.q.tur });
  }
  // kopya yalnız etiket türü aynıysa (kitapta aynı adresi taşıyan farklı içerikler de var); öğretmen baksın diye sarı
  for (const q of Q) {
    const o = adresDosya.get(adresi.get(q.id));
    if (sonuc.has(q.id) || !o || (q.tur && o.tur && q.tur !== o.tur)) continue;
    sonuc.set(q.id, { dosya: o.dosya, puan: o.puan, guven: "sari", neden: "aynı adres" });
  }
  return sonuc;
}

/* öğretmenin klasöründen aday listesi: etkinlik klasörleri tek aday olur, içleri sayılmaz */
const GIRIS = /^(index|story|index_lms|story_html5|index_lms_html5|default|start|launch)\.html?$/i;
export function adayListesi(yollar) {
  const kok = new Set();
  for (const y of yollar) {
    const p = y.split("/");
    if (GIRIS.test(p[p.length - 1]) || /^imsmanifest\.xml$/i.test(p[p.length - 1])) kok.add(p.slice(0, -1).join("/") + "/");
  }
  // iç içe köklerde en üstteki kalır
  const kokler = [...kok].filter((k) => k !== "/" && ![...kok].some((u) => u !== k && u !== "/" && k.startsWith(u)));
  const icinde = (y) => kokler.some((k) => y.startsWith(k));
  const L = yollar.filter((y) => !icinde(y) && !/(^|\/)(document fonts|links|__macosx|[^/]*(qr|karekod)[^/]*)\//i.test(y) && !/(^|\/)\./.test(y) && dosyaSinifi(y));
  return [...L, ...kokler];
}
