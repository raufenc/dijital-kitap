/* DÖGEM Flipbook Fabrikası — tarayıcı sürümü, ana akış.
   M1'deki fabrika.py'nin birebir karşılığı: analiz (yön, kapak açılımı, basılı sayfa farkı, içindekiler),
   sayfa işleme (işçi havuzu), paket kurma (veri.js, icindekiler.js, index.html, imsmanifest.xml, dosyalar.js) ve zip. */
import { zipSync } from "../lib/fflate.js";
import { svgTemizle } from "./svg.js?v=14";
import { boyutu, Tembel } from "./malzeme.js?v=14";

export const SURUM = "14";   // herhangi bir js değişince artır; index.html, arayuz.js, denetim.js içindeki ?v= damgaları da aynı sayıya çekilir
const MOTOR_KOK = new URL("../motor/", import.meta.url);
const SIKISMIS = /\.(webp|png|jpg|mp3|mp4|ttf|zip)$/i;
const RAKAM = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9" };
const rakam = (s) => s.replace(/[٠-٩۰-۹]/g, (c) => RAKAM[c]);
const enc = new TextEncoder();
const KUCUK = new Set(["ve", "ile", "ya", "da", "de", "ki", "veya", "için"]);
export const no3 = (n) => String(n).padStart(3, "0");
const yuvarla = (v, b) => { const k = 10 ** b; return Math.round(v * k) / k; };

export function kisaAd(s) {
  s = s.replace(/ı/g, "i").replace(/İ/g, "I").normalize("NFKD").replace(/[^\x00-\x7f]/g, "");
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "kitap";
}

async function ozet(veri, n = 8) {
  const b = typeof veri === "string" ? enc.encode(veri) : veri;
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", b));
  return [...h].map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, n);
}
const js = (ad, veri) => `window.${ad}=` + JSON.stringify(veri) + ";\n";

/* ------------------------------------------------------------ işçi havuzu */
/* işçi sayısı: çekirdek sayısı ve PDF boyu (her işçi PDF'i kendi belleğine açar) */
export function isciSayisi(bayt) {
  const cekirdek = Math.max(1, (navigator.hardwareConcurrency || 4) - 1);
  const bellek = Math.max(1, Math.floor(1200e6 / Math.max(1, bayt * 2.5)));
  return Math.max(1, Math.min(4, cekirdek, bellek));
}

export class Havuz {
  constructor(adet) {
    this.isciler = []; this.bos = []; this.sira = []; this.no = 0; this.bekleyen = new Map(); this.hazir = [];
    for (let k = 0; k < adet; k++) {
      const w = new Worker(new URL("./isci.js?v=" + SURUM, import.meta.url), { type: "module" });
      let hazirOl; this.hazir.push(new Promise((ok) => (hazirOl = ok)));
      w.onmessage = (e) => {
        if (e.data.hazir) { hazirOl(); return; }   // işçi modülü yüklendi (öncesinde gelen mesaj kaybolur)
        const b = this.bekleyen.get(e.data.no); this.bekleyen.delete(e.data.no);
        this.bos.push(w); this.devam();
        e.data.hata ? b.red(new Error(e.data.hata)) : b.ok(e.data);
      };
      w.onerror = (e) => { console.error(e); };
      this.isciler.push(w);
    }
  }
  /* her işçi PDF'in kendi kopyasını açar */
  async ac(pdf) {
    await Promise.all(this.hazir);
    const ilk = await Promise.all(this.isciler.map((w, k) => new Promise((ok, red) => {
      const no = ++this.no; this.bekleyen.set(no, { ok, red });
      w.postMessage({ tur: "ac", no, pdf: pdf instanceof Blob ? pdf : pdf.slice(), ozet: k === 0 });
    })));
    this.bos = [...this.isciler];
    return ilk[0];
  }
  is(m, aktar = []) {
    return new Promise((ok, red) => { this.sira.push({ m, aktar, ok, red }); this.devam(); });
  }
  devam() {
    while (this.bos.length && this.sira.length) {
      const w = this.bos.shift(), g = this.sira.shift();
      const no = ++this.no; this.bekleyen.set(no, g); g.m.no = no;
      w.postMessage(g.m, g.aktar);
    }
  }
  kapat() { this.isciler.forEach((w) => w.terminate()); }
}

/* ------------------------------------------------------------ 1. analiz */
function enSik(dizi) {
  const say = new Map(); let en = null, n = 0;
  for (const d of dizi) { const k = JSON.stringify(d); const v = (say.get(k) || 0) + 1; say.set(k, v); if (v > n) { n = v; en = d; } }
  return [en, n];
}

/* satırları 2 pt'lik şeritlerde birleştir (fabrika.py'deki kelime şeritleri) */
function seritler(satirlar) {
  const s = new Map();
  for (const l of satirlar) {
    const k = Math.round((l.y0 + l.y1) / 4);
    if (!s.has(k)) s.set(k, []);
    s.get(k).push(l);
  }
  return [...s.keys()].sort((a, b) => a - b).map((k) => s.get(k).sort((a, b) => a.x0 - b.x0));
}

function basiliFark(sayfaSatir) {
  const say = new Map(); let bakilan = 0;
  sayfaSatir.forEach((L, i) => {
    const h = L.h, aday = new Set();
    for (const l of L.satirlar) {
      if (l.y1 < h * 0.09 || l.y0 > h * 0.91) {
        for (let w of l.t.split(/\s+/)) {
          w = rakam(w.replace(/\p{M}/gu, "")).replace(/^[.\-–— ]+|[.\-–— ]+$/g, "");
          if (/^\d+$/.test(w) && +w > 0 && +w < 2000) aday.add(i + 1 - +w);
        }
      }
    }
    bakilan++;
    aday.forEach((f) => say.set(f, (say.get(f) || 0) + 1));
  });
  let en = null, n = 0;
  for (const [f, v] of say) if (v > n) { n = v; en = f; }
  return en !== null && n >= 0.3 * bakilan ? en : null;
}

function icindekilerOku(sayfaSatir, fark, N) {
  const sonuc = {}, konular = [];
  for (let i = 0; i < Math.min(16, sayfaSatir.length); i++) {
    const { w: W, h: H, satirlar } = sayfaSatir[i];
    const girdiler = [];
    for (const ws of seritler(satirlar)) {
      const metin = ws.map((w) => w.t.trim()).filter(Boolean).join(" ");
      const m = rakam(metin).match(/^(.*?[^.\s])\s*[.…·]{4,}\s*(\d{1,4})$/);
      if (!m) continue;
      const ad = m[1].replace(/[.…·]{2,}.*$/, "").trim();
      if (!ad) continue;
      const x0 = Math.min(...ws.map((w) => w.x0));
      girdiler.push({ x1: yuvarla(100 * x0 / W, 1), y1: yuvarla(100 * Math.min(...ws.map((w) => w.y0)) / H, 1),
        x2: yuvarla(100 * Math.max(...ws.map((w) => w.x1)) / W, 1), y2: yuvarla(100 * Math.max(...ws.map((w) => w.y1)) / H, 1),
        s: +m[2], ad, _x: x0 });
    }
    if (girdiler.length >= 4) {
      const sol = Math.min(...girdiler.map((g) => g._x));
      for (const g of girdiler) {
        if (g._x - sol < 6 && g.s + fark > 0 && g.s + fark <= N && g.s + fark > i + 1) konular.push({ ad: g.ad, s: g.s });
        delete g._x;
      }
      sonuc[i + 1] = girdiler;
    }
  }
  return { sonuc, konular };
}

/* ünite önerisi: önce PDF'in yer imleri, yoksa içindekiler sayfasında "ÜNİTE" geçen ya da
   numarası 1'e dönen başlıklar. Kullanıcı arayüzde düzeltir. */
/* Arapça kitaplarda içindekiler okunamaz (harekeler, ters glifler): her ünite "مدخل الوحدة" (ünite girişi) sayfasıyla açılır */
const harekesiz = (t) => t.normalize("NFKC").replace(/[\p{M}\u0640\uFFFD]/gu, "");
/* PDF'ten çıkan Arapça yazının iki bilinen bozukluğu: "لأ" bağlı harfi "أل" diye ters çıkar ("األماكن" → "الأماكن"),
   kelime sonundaki "ية / ة" ayrı kelime gibi boşlukla düşer ("التاريخ ية" → "التاريخية") */
export const arapcaOnar = (t) => t.replace(/ا([أإآ])ل/g, "ال$1").replace(/(\p{L}) (ية|ة|يه)(?=\s|$)/gu, "$1$2").replace(/(\p{L}) (ياح|يا)(?=ية)/gu, "$1$2");
export function arapcaUnite(A, ozetSatir, N) {
  const sat = (k) => (ozetSatir[k] ? ozetSatir[k].satirlar.map((l) => harekesiz(l.t).trim()).filter(Boolean) : []);
  const bitisik = (t) => t.replace(/\s+/g, "");           // PDF'te bölünmüş kelimeler: "ا لوحدة"
  const var_ = (k, re) => sat(k).some((t) => re.test(bitisik(t)));
  // ünite girişi: "مدخل الوحدة" sayfası, ardından "N الوحدة" başlıklı sayfa
  const aday = [];
  for (let k = 0; k < N; k++) {
    if (!var_(k, /مدخلالوحدة/) || !var_(k + 1, /الوحدة/)) continue;
    const no = (sat(k + 1).map((t) => rakam(bitisik(t)).match(/^(\d{1,2})الوحدة$|^الوحدة(\d{1,2})$/)).find(Boolean) || [])
      .slice(1).find(Boolean);
    aday.push({ k, no: no ? +no : null });
  }
  // "kitap nasıl kullanılır" sayfasındaki örnek giriş: aynı ünite numarasının SON girişi geçerli
  const giris = aday.filter((g, i) => g.no == null || !aday.slice(i + 1).some((h) => h.no === g.no)).map((g) => g.k);
  if (giris.length < 2) return null;
  const U = giris.map((k, j) => {
    const bas0 = k > 0 && sat(k - 1).some((t) => /المفاهيم|الدرس|موقعالوحدة/.test(bitisik(t))) ? k - 1 : k;
    // ünite adı hem giriş sayfasında hem ünitenin ilk sayfasında yazar: ikisinde ortak olan kısa satır
    const uygun = (t) => /\p{L}{2}/u.test(t) && t.length <= 40 && !/الوحدة|^\d+$|الدرس|الاستماع|االستماع|المشاهدة|مختصر|مدخل|التقويم/.test(bitisik(t));
    const girisSat = new Set(sat(k).map(bitisik));
    const ad = (sat(k + 1).find((t) => uygun(t) && girisSat.has(bitisik(t))) || sat(k + 1).find(uygun) || "").replace(/\s+/g, " ").trim();
    return { no: j + 1, ad: arapcaOnar(ad) || `${j + 1}. Ünite`, bas: bas0 + 1 - A.fark };
  });
  let son = N;
  for (let k = giris[giris.length - 1] + 1; k < N; k++)
    if (sat(k).slice(0, 4).some((t) => /^(القاموس|المعجم|المراجع|مفتاحالأجوبة|مفتاحاألجوبة)$/.test(bitisik(t)))) { son = k; break; }
  U.forEach((u, j) => (u.son = j + 1 < U.length ? U[j + 1].bas - 1 : son - A.fark));
  return U;
}

/* "1. ÜNİTE", "ÜNİTE 1", "BİRİNCİ ÜNİTE", "1. TEMA", "الوحدة الأولى" … yazılışlarından ünite numarası */
const SIRA_TR = { "BİRİNCİ": 1, "İKİNCİ": 2, "ÜÇÜNCÜ": 3, "DÖRDÜNCÜ": 4, "BEŞİNCİ": 5, "ALTINCI": 6, "YEDİNCİ": 7, "SEKİZİNCİ": 8, "DOKUZUNCU": 9, "ONUNCU": 10 };
const SIRA_AR = [["(ال|ا|)(أ|ا|إ|)ولى", 1], ["الثانية", 2], ["الثالثة", 3], ["الرابعة", 4], ["الخامسة", 5], ["السادسة", 6], ["السابعة", 7], ["الثامنة", 8], ["التاسعة", 9], ["العاشرة", 10]];
const ANAHTAR = "(?:ÜN[İI]TE|UN[İI]TE|TEMA|MODÜL)";
function uniteNo(t) {
  // t: boşluksuz, büyük harf (tr), harekesiz
  let m = t.match(new RegExp("^(\\d{1,2})\\.?" + ANAHTAR)) || t.match(new RegExp("^" + ANAHTAR + "[:.\\-]?(\\d{1,2})(?!\\d)"));
  if (m) return { no: +m[1], boy: m[0].length };
  m = t.match(new RegExp("^(" + Object.keys(SIRA_TR).join("|") + ")" + ANAHTAR));
  if (m) return { no: SIRA_TR[m[1]], boy: m[0].length };
  m = t.match(/^(\d{1,2})?الوحدة(\d{1,2})?/);
  if (m) {
    if (m[1] || m[2]) return { no: +(m[1] || m[2]), boy: m[0].length };
    const kalan = t.slice(m[0].length);
    for (const [re, n] of SIRA_AR) { const r = kalan.match(new RegExp("^" + re)); if (r) return { no: n, boy: m[0].length + r[0].length }; }
  }
  return null;
}
const buyukHarf = (t) => harekesiz(rakam(t)).toLocaleUpperCase("tr");
function guzelAd(t) {
  t = t.replace(/[.…·_]{2,}.*$/, "").replace(/^[\s:.\-–—|]+|[\s:.\-–—|\d]+$/g, "").replace(/\s+/g, " ").trim();
  if (t && t === t.toLocaleUpperCase("tr") && /\p{Ll}/u.test(t.toLocaleLowerCase("tr")) && /[A-ZÇĞİÖŞÜ]/.test(t))
    t = t.toLocaleLowerCase("tr").replace(/(^|\s)(\p{L}+)/gu, (m, a, w) => a + (KUCUK.has(w) && a ? w : w[0].toLocaleUpperCase("tr") + w.slice(1)));
  return t.slice(0, 70);
}
/* satırın yazısı ve satırdan çıkan ünite işareti */
function satirUnite(ws) {
  const metin = ws.map((w) => w.t.trim()).filter(Boolean).join(" ");
  const ust = buyukHarf(metin), bit = ust.replace(/\s+/g, "");
  const u = uniteNo(bit);
  if (!u || u.no < 1 || u.no > 30) return null;
  // işaretten sonra kalan yazı: yaklaşık olarak aynı sayıda boşluksuz harfi atla
  let k = 0, i = 0; while (i < ust.length && k < u.boy) { if (!/\s/.test(ust[i])) k++; i++; }
  return { no: u.no, metin, kalan: metin.slice(i), bit };
}
const SON_SAYFA = /^(CEVAPANAHTARI|CEVAPLAR|SÖZLÜK|KAYNAKÇA|KAYNAKLAR|YARARLANILANKAYNAKLAR|GÖRSELKAYNAKÇA|GENELAĞKAYNAKÇASI|القاموس|المعجم|المراجع|مفتاحالأجوبة|مفتاحاألجوبة)/;
function sonuBul(U, sayfaSatir, A, N) {
  const son = U[U.length - 1];
  let bitis = A.sonBasili;
  for (let k = son.bas + A.fark + 2; k < N; k++) {
    const ilk = seritler(sayfaSatir[k].satirlar).slice(0, 4).map((ws) => buyukHarf(ws.map((w) => w.t).join("")).replace(/\s+/g, ""));
    if (ilk.some((t) => SON_SAYFA.test(t))) { bitis = k - A.fark; break; }
  }
  U.forEach((u, j) => (u.son = j + 1 < U.length ? U[j + 1].bas - 1 : bitis));
  return U;
}
/* sıralı numaralar: 1, 2, 3 … (her numaranın ilk geçtiği yer), sayfalar artan */
function sirala(L) {
  const U = []; let bekle = 1;
  for (const g of L) {
    if (g.no === bekle && (!U.length || g.bas > U[U.length - 1].bas)) { U.push(g); bekle++; }
    else if (U.length && g.no === bekle - 1 && !U[U.length - 1].ad && g.ad) U[U.length - 1].ad = g.ad;
  }
  return U.length >= 2 ? U : null;
}
/* 1) içindekiler sayfalarında ünite satırları ve sayfa numaraları */
const SAYILI = /[.…·_]{3,}\s*\d{1,4}\s*$|^\s*\d{1,4}\s*[.…·_]{3,}/;
export function icindekilerUnite(A, sayfaSatir, N) {
  const L = [];
  const say = (t) => { const r = rakam(t).replace(/[.…·_]{2,}/g, " ").trim(); const m = r.match(/(?:^|\s)(\d{1,4})$/) || (A.yon === "rtl" ? r.match(/^(\d{1,4})(?:\s|$)/) : null); return m ? +m[1] : null; };
  for (let i = 0; i < Math.min(24, N); i++) {
    const S = seritler(sayfaSatir[i].satirlar);
    const T = S.map((ws) => ws.map((w) => w.t.trim()).filter(Boolean).join(" "));
    const B = T.map((t) => buyukHarf(t).replace(/\s+/g, ""));
    // içindekiler sayfası mı: başlığı ya da en az 4 noktalı/sayılı satırı var
    const ic = B.some((t) => /^(İÇİNDEKİLER|ICINDEKILER|المحتويات|الفهرس|فهرسالمحتويات)$/.test(t)) || T.filter((t) => SAYILI.test(rakam(t))).length >= 4;
    if (!ic) continue;
    const anahtarYalniz = (t) => /^(ÜN[İI]TE|UN[İI]TE|TEMA|MODÜL)$/.test(t);
    S.forEach((ws, j) => {
      let u = satirUnite(ws);
      // yan sütunda ayrı ayrı yazılmış "1." ve "ÜNİTE"
      // ("3. | DİNİN ANLAŞILMASI…" gibi: numara ve ad bir satırda, sayfa numarası yok, "ÜNİTE" yanda)
      const yan = !u && B[j].match(/^(\d{1,2})\.?(?!\d)/);
      if (yan && say(T[j]) == null) {
        for (let d = -3; d <= 3; d++) if (d && B[j + d] && anahtarYalniz(B[j + d])) { u = { no: +yan[1], kalan: T[j].replace(/^\s*\d{1,2}\s*\.?\s*\|?/, "") }; break; }
      }
      if (!u || u.no < 1) return;
      let s = say(u.kalan), ad = guzelAd(u.kalan);
      for (let d = 1; d <= 6 && s == null; d++) {
        if (!S[j + d] || satirUnite(S[j + d])) break;
        if (/^\d{1,2}\.?$/.test(B[j + d]) || anahtarYalniz(B[j + d])) continue;
        s = say(T[j + d]);
      }
      if (!/\p{L}{3}/u.test(ad)) {
        // ünite adı: yakındaki sayısız, büyük harfli satır
        for (const d of [-1, -2, 1, 2, -3, 3]) {
          const t = T[j + d]; if (!t || /\d/.test(t) || anahtarYalniz(B[j + d]) || !/\p{L}{3}/u.test(t)) continue;
          if (t === t.toLocaleUpperCase("tr") || A.yon === "rtl") { ad = guzelAd(t); break; }
        }
      }
      if (s != null && s + A.fark > i + 1 && s + A.fark <= N) L.push({ no: u.no, ad: /\p{L}{3}/u.test(ad) ? ad : "", bas: s, sayfa: i });
    });
  }
  L.sort((a, b) => a.bas - b.bas || a.no - b.no);
  return sirala(L);
}
/* 2) kitabın içinde: ünite kapağı ya da sayfa başlığında "1. ÜNİTE" — her numaranın ilk geçtiği sayfa */
export function sayfaUnite(A, sayfaSatir, N, bas) {
  const L = [];
  for (let k = bas; k < N; k++) {
    const S = seritler(sayfaSatir[k].satirlar), bu = [];
    S.forEach((ws, j) => {
      // şerit bütün olarak ya da içindeki tek bir satır ("Ünite Pdf | 2. ÜNİTE" yan yana düşebilir)
      const u = [ws, ...ws.map((w) => [w])].map(satirUnite).find((x) => x && x.bit.length <= 48);
      if (!u) return;                                      // kısa satır: kapak ya da sayfa başlığı (metin içi "2. ünitede" değil)
      let ad = guzelAd(u.kalan);
      if (!/\p{L}{3}/u.test(ad) && S[j + 1]) ad = guzelAd(S[j + 1].map((w) => w.t.trim()).join(" "));
      bu.push({ no: u.no, ad: /\p{L}{3}/u.test(ad) && ad.length <= 60 ? ad : "", bas: k + 1 - A.fark });
    });
    if (new Set(bu.map((g) => g.no)).size === 1) L.push(bu[0]);   // iki ayrı numara: içindekiler ya da tanıtım sayfası
  }
  return sirala(L);
}

function uniteOner(A, ozetSatir, icindekiler, N, cikis) {
  const adla = (U) => U.map((u, k) => ({ no: k + 1, ad: u.ad || `${k + 1}. Ünite`, bas: Math.max(1, u.bas) }));
  // 0) PDF yer imleri: yalnız düzgünse (en az 2, artan sayfa); ünite adı geçenler varsa yalnız onlar
  if (cikis && cikis.length >= 2) {
    let bir = cikis.filter((o) => o.page >= 0);
    const un = bir.filter((o) => satirUnite([{ t: o.title }]));
    if (un.length >= 2) bir = un;
    const artan = bir.every((o, k) => k === 0 || o.page > bir[k - 1].page);
    if (bir.length >= 2 && bir.length <= 30 && artan)
      return sonuBul(adla(bir.map((o) => ({ ad: guzelAd((satirUnite([{ t: o.title }]) || {}).kalan || o.title), bas: o.page + 1 - A.fark }))), ozetSatir, A, N);
  }
  // Arapça kitaplarda "مدخل الوحدة" (ünite girişi) sayfaları en sağlamı
  if (A.yon === "rtl") { const ar = arapcaUnite(A, ozetSatir, N); if (ar) return ar; }
  // içindekilerdeki "ÜNİTE / TEMA" satırları ve kitabın içindeki ünite kapakları / sayfa başlıkları
  const ic = icindekilerUnite(A, ozetSatir, N);
  const sy = sayfaUnite(A, ozetSatir, N, Math.min(N - 1, 2));
  if (ic && sy && ic.slice(0, sy.length).every((u, k) => Math.abs(u.bas - sy[k].bas) <= 3)) {
    // ikisi tutuyor: kapak sayfasından başla, adı içindekilerden al; hangisi daha çok ünite bulduysa onun sayısı
    const U = (sy.length >= ic.length ? sy : ic).map((u, k) => ({ ...u, bas: sy[k] ? sy[k].bas : u.bas, ad: (ic[k] && ic[k].ad) || (sy[k] && sy[k].ad) || u.ad }));
    return sonuBul(adla(U), ozetSatir, A, N);
  }
  if (ic) return sonuBul(adla(ic), ozetSatir, A, N);
  if (sy) return sonuBul(adla(sy), ozetSatir, A, N);
  return eskiUniteOner(A, ozetSatir, icindekiler, N);
}

function eskiUniteOner(A, ozetSatir, icindekiler, N) {
  // içindekiler girdileri basılı sayfa sırasıyla; "1." ile başlayan her girdi yeni ünitenin ilk dersi
  const girdi = Object.values(icindekiler).flat().sort((a, b) => a.s - b.s);
  const baslar = [];
  for (const g of girdi) if (/^1\s*[.)]\s/.test(g.ad)) baslar.push(g);
  if (baslar.length < 2) return arapcaUnite(A, ozetSatir, N) || [{ no: 0, ad: A.ad, bas: 1, son: A.sonBasili }];
  const U = baslar.map((g, k) => {
    // ünite kapağı çoğu kitapta ilk dersin bir önceki sayfasında: orada "ÜNİTE" yazıyorsa oradan başla
    const onceki = ozetSatir[g.s + A.fark - 2];
    const kapak = onceki && /Ü\s*N\s*İ\s*T\s*E|ÜNİTE|Ünite|الوحدة/.test(onceki.satirlar.map((l) => l.t).join(" "));
    const bas = kapak ? g.s - 1 : g.s;
    let ad = "";
    if (kapak) {
      const buyuk = onceki.satirlar.map((l) => l.t.trim())
        .filter((t) => t.length > 3 && t === t.toLocaleUpperCase("tr") && /\p{L}{3}/u.test(t) && !/ÜNİTE/.test(t));
      if (buyuk.length) ad = buyuk.slice(0, 2).join(" ").toLocaleLowerCase("tr").replace(/(^|\s)(\p{L}+)/gu, (m, a, w) => a + (KUCUK.has(w) && a ? w : w[0].toLocaleUpperCase("tr") + w.slice(1)));
    }
    return { no: k + 1, ad: ad || `${k + 1}. Ünite`, bas };
  });
  // ünitenin sonu: bir sonrakinin başından bir önce; sonuncu için ölçme-değerlendirme sonrası içindekilerdeki son girdi
  const sonGirdi = girdi.filter((g) => g.s >= U[U.length - 1].bas);
  U.forEach((u, k) => {
    if (k + 1 < U.length) u.son = U[k + 1].bas - 1;
    else {
      const sonraki = sonGirdi.find((g, j) => j > 0 && !/^\d/.test(g.ad) && !/Ölçme|Değerlendirme|تقويم|اختبار/i.test(g.ad) && g.s > u.bas + 2);
      u.son = sonraki ? sonraki.s - 1 : A.sonBasili;
    }
  });
  return U;
}

export async function analiz(pdf, havuz, haber = () => {}, yonZorla = null) {
  haber("PDF açılıyor");
  const ac = await havuz.ac(pdf);
  const N0 = ac.N, sf = ac.sayfalar;
  const [[W, H]] = enSik(sf.map((s) => [yuvarla(s.olcu[0], 1), yuvarla(s.olcu[1], 1)]));
  // yön: örnek sayfalardaki Arapça / Latin harfler
  haber("Yön bulunuyor");
  let ar = 0, lat = 0;
  const adim = Math.max(1, Math.floor(N0 / 30)), ornek = [];
  for (let i = 0; i < N0; i += adim) ornek.push(i);
  const ornekSatir = await Promise.all(ornek.map((i) => havuz.is({ tur: "satir", i, kirp: bounds(sf[i]) })));
  for (const r of ornekSatir) {
    const t = r.sonuc.map((l) => l.t).join("");
    ar += (t.match(/[؀-ۿ]/g) || []).length;
    lat += (t.match(/[A-Za-zÇĞİÖŞÜçğıöşü]/g) || []).length;
  }
  const yon = yonZorla || (ar > lat ? "rtl" : "ltr");
  // açılım kapak: ön kapak başa, arka kapak sona
  const sanal = [], arka = [];
  let bolundu = false;
  sf.forEach((s, i) => {
    const b = bounds(s);
    if (s.olcu[0] > 1.6 * W && (i === 0 || i === N0 - 1)) {
      const sag = [b[2] - W, b[1], b[2], b[3]], sol = [b[0], b[1], b[0] + W, b[3]];
      const [on, ark] = yon !== "rtl" ? [sag, sol] : [sol, sag];
      if (i === 0) { sanal.push({ i, kirp: on }); arka.push({ i, kirp: ark }); }
      else sanal.push({ i, kirp: ark });
      bolundu = true;
    } else sanal.push({ i, kirp: b });
  });
  sanal.push(...arka);
  const N = sanal.length;
  haber("Sayfa numaraları ve içindekiler okunuyor");
  const satirlar = await Promise.all(sanal.map((v) => havuz.is({ tur: "satir", i: v.i, kirp: v.kirp })));
  const sayfaSatir = satirlar.map((r, k) => ({ w: sanal[k].kirp[2] - sanal[k].kirp[0], h: sanal[k].kirp[3] - sanal[k].kirp[1], satirlar: r.sonuc }));
  let fark = null;
  if (!bolundu) { const k = sf.findIndex((s) => (s.etiket || "").trim() === "1"); if (k >= 0) fark = k; }
  if (fark === null) fark = basiliFark(sayfaSatir);
  fark = fark || 0;
  const A = { ad: "", alt: "", yon, fark, sonBasili: N - fark, en: W, boy: H, harf: { ar, lat } };
  const ic = icindekilerOku(sayfaSatir, fark, N);
  A._icindekiler = ic.sonuc; A.konular = ic.konular;
  return { A, sanal, N, sayfaSatir, bolundu, cikis: ac.cikis || [], uniteOner: (ad) => uniteOner({ ...A, ad }, sayfaSatir, ic.sonuc, N, ac.cikis) };
}
function bounds(s) { return [s.kok[0], s.kok[1], s.kok[0] + s.olcu[0], s.kok[1] + s.olcu[1]]; }

/* KİTAPTA ARA (v12): bir sayfanın yazı satırları → [[yazı, x%, y%, en%, boy%], …] */
function araSatir(satirlar, olcu) {
  if (!satirlar || !olcu) return null;
  const [W, H] = olcu, L = [], r1 = (v) => Math.round(v * 10) / 10;
  for (const l of satirlar) {
    let t = String(l.t || "").normalize("NFKC").replace(/\s+/g, " ").trim();
    if (t.replace(/[\s\d.\-–_•·]/g, "").length < 2) continue;
    if (/[\u0600-\u06FF]/.test(t)) t = arapcaOnar(t);
    L.push([t, r1(l.x0 / W * 100), r1(l.y0 / H * 100), r1((l.x1 - l.x0) / W * 100), r1((l.y1 - l.y0) / H * 100)]);
  }
  return L.length ? L : null;
}

/* ------------------------------------------------------------ 2. sayfa işleme */
export async function isle(an, havuz, ilerle = () => {}) {
  let bitti = 0;
  const sayfalar = await Promise.all(an.sanal.map((v, k) => havuz.is({ tur: "sayfa", gorev: { i: v.i, kirp: v.kirp, kapak: k === 0 } }).then((r) => {
    const s = r.sonuc;
    s.svg = svgTemizle(s.svg);
    s.katman = !!s.svg;
    if (!s.katman) delete s.dosya.zemin2k;
    for (const h of [...s.qr, ...s.baglanti]) h.etiket = yakinYazi(h, s.satirlar || [], s.olcu);
    s.ara = araSatir(s.satirlar, s.olcu);   // v12: kitapta ara için yazı + yer (%), satırların kendisi bellekte kalmasın
    delete s.satirlar;
    ilerle(++bitti, an.N, k, s);
    return s;
  })));
  return sayfalar;
}

/* karekodun yanındaki basılı etiket ("صوت 12", "Ses 12"): kutuya en yakın kısa satırlar */
function yakinYazi(h, satirlar, olcu) {
  if (!olcu) return "";
  const [W, H] = olcu, m = Math.max(h.w * W / 100, h.h * H / 100);
  const x0 = h.x * W / 100, y0 = h.y * H / 100, x1 = x0 + h.w * W / 100, y1 = y0 + h.h * H / 100;
  const L = [];
  for (const l of satirlar) {
    const t = (l.t || "").trim();
    if (!t || t.length > 45) continue;
    const dx = Math.max(0, x0 - l.x1, l.x0 - x1), dy = Math.max(0, y0 - l.y1, l.y0 - y1);
    const d = Math.hypot(dx, dy);
    if (d <= 0.9 * m) L.push([d, t, l]);
  }
  L.sort((a, b) => a[0] - b[0]);
  if (!L.length) return "";
  // en yakın satır + onunla aynı yazı öbeğinden olanlar (iki satıra bölünmüş etiket: "رسوم / متحركة");
  // yan taraftaki başka etiket alınmaz: üst üste duran ve yatayda örtüşen satırlar
  const ob = [L[0]];
  for (const c of L.slice(1)) {
    if (ob.length >= 3) break;
    const yakin = ob.some(([, , a]) => {
      const sh = Math.min(a.y1 - a.y0, c[2].y1 - c[2].y0) || 1;
      const ust = Math.max(0, c[2].y0 - a.y1, a.y0 - c[2].y1) <= 0.8 * sh;
      const ort = Math.min(a.x1, c[2].x1) - Math.max(a.x0, c[2].x0) > 0.3 * Math.min(a.x1 - a.x0, c[2].x1 - c[2].x0);
      return ust && ort;
    });
    if (yakin) ob.push(c);
  }
  ob.sort((a, b) => a[2].y0 - b[2].y0);
  const t = ob.map((x) => x[1]).join(" ");
  if (/\p{L}/u.test(t)) return t;
  const ek = L.find((x) => !ob.includes(x));          // yalnız numaraysa ("12") en yakın yazılı satırla
  return ek ? t + " " + ek[1] : t;
}

/* ------------------------------------------------------------ 3. paket kurma */
let motorOnbellek = null;
export async function motorYukle() {
  if (motorOnbellek) return motorOnbellek;
  const liste = (await (await fetch(new URL("liste.txt?v=" + SURUM, MOTOR_KOK))).text()).split("\n").map((s) => s.trim()).filter(Boolean);
  const dosya = new Map();
  await Promise.all(liste.map(async (ad) => dosya.set(ad, new Uint8Array(await (await fetch(new URL("ortak/" + ad + "?v=" + SURUM, MOTOR_KOK))).arrayBuffer()))));
  const sablon = await (await fetch(new URL("sablon.html?v=" + SURUM, MOTOR_KOK))).text();
  return (motorOnbellek = { dosya, sablon });
}

const kac = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

async function indexYaz(A, P, toplam, F, sablon) {
  let s = sablon;
  s = s.replace(/<!-- DÖGEM sürümü[\s\S]*?-->\n/g, "");
  s = s.replace(/<!-- Arapça 9 \(site\)[\s\S]*?-->\n/g, "");
  s = s.replace(/<title>[\s\S]*?<\/title>/g, `<title>${kac(P.baslik)}</title>`);
  s = s.replace(/<meta name="description" content="[^"]*">/g, `<meta name="description" content="${kac(A.aciklama || P.baslik)}">`);
  s = s.replace(/<link rel="preconnect"[^>]*>\n/g, "");
  s = s.replace(/<link href="https:\/\/fonts.googleapis.com[^>]*>\n/g, "");
  s = s.replaceAll('<div class="marka"><b>Arapça 9</b><span>2026-2027</span></div>',
    `<div class="marka"><b>${kac(A.ad)}</b><span>${kac(A.alt || "")}</span></div>`);
  s = s.replaceAll('max="78" value="1" dir="rtl"', `max="${toplam}" value="1" dir="${A.yon}"`);
  if (A.yon === "ltr") {
    s = s.replaceAll("<!-- Arapça kitap sağdan sola: sol ok İLERİ, sağ ok GERİ -->", "<!-- soldan sağa kitap: sol ok GERİ, sağ ok İLERİ -->");
    s = s.replaceAll('aria-label="Sonraki sayfa" title="Sonraki sayfa (←)"', 'aria-label="Önceki sayfa" title="Önceki sayfa (←)"');
    s = s.replaceAll('aria-label="Önceki sayfa" title="Önceki sayfa (→)"', 'aria-label="Sonraki sayfa" title="Sonraki sayfa (→)"');
  }
  if (A.dogem === false) s = s.replace(/<style id="dogemStil">[\s\S]*?<\/style>\n/g, "");
  // her dosyanın ?v= damgası kendi özetinden
  const damgalar = new Map();
  for (const [ad, v] of F) if (/^[\w.\-]+\.(js|css)$/.test(ad)) damgalar.set(ad, await ozet(v));
  s = s.replace(/(src=|href=)"([\w.\-]+\.(?:js|css))(?:\?v=\w+)?"/g, (m, a, ad) => damgalar.has(ad) ? `${a}"${ad}?v=${damgalar.get(ad)}"` : m);
  F.set("index.html", enc.encode(s));
}

function manifestYaz(kimlik, baslik, dosyalar) {
  const f = [...dosyalar, "dosyalar.js"].sort().map((d) => `      <file href="${kac(d)}"/>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${kimlik}" version="1.0"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsproject.org/xsd/imscp_rootv1p1p2 imscp_rootv1p1p2.xsd http://www.imsglobal.org/xsd/imsmd_rootv1p2p1 imsmd_rootv1p2p1.xsd http://www.adlnet.org/xsd/adlcp_rootv1p2 adlcp_rootv1p2.xsd">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>1.2</schemaversion>
  </metadata>
  <organizations default="ORG-1">
    <organization identifier="ORG-1">
      <title>${kac(baslik)}</title>
      <item identifier="ITEM-1" identifierref="RES-1" isvisible="true">
        <title>${kac(baslik)}</title>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="RES-1" type="webcontent" adlcp:scormtype="sco" href="index.html">
${f}
    </resource>
  </resources>
</manifest>
`;
}

const beyazOnbellek = new Map();
async function beyaz(ornek) {
  const bm = await createImageBitmap(new Blob([ornek], { type: "image/webp" }));
  const k = bm.width + "x" + bm.height;
  if (!beyazOnbellek.has(k)) {
    const c = new OffscreenCanvas(bm.width, bm.height), g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, bm.width, bm.height);
    beyazOnbellek.set(k, new Uint8Array(await (await c.convertToBlob({ type: "image/webp", quality: 0.8 })).arrayBuffer()));
  }
  return beyazOnbellek.get(k);
}

/* P: {kimlik, baslik, ilk, son, parca} — ilk/son sanal sayfa sırası (1'den). Dönüş: {F: Map(yol → bayt), rapor} */
export async function paketKur(A, d, P, motor) {
  let { ilk, son } = P;
  const sira = [];
  if (P.kapak && ilk > 1) sira.push(1);               // ara ünite dosyası: önce kitabın kapağı
  for (let n = ilk; n <= son; n++) sira.push(n);
  let atilan = 0;
  // çift sayfa basılı kitaptaki gibi eşleşsin: (yaprak − basılı) çift olmalı
  const n0 = sira.find((n) => n > A.fark);
  if (n0 && ((sira.indexOf(n0) + 1 - (n0 - A.fark)) % 2 + 2) % 2) {
    const bos = sira.filter((n) => n > 1 && n >= ilk && n <= Math.min(12, ilk + 11) && d.sayfalar[n - 1].bos);
    if (bos.length) { atilan = bos[bos.length - 1]; sira.splice(sira.indexOf(atilan), 1); }
    else if (P.kapak && ilk > 1) sira.splice(1, 0, 0);   // kapaktan sonra boş sayfa
    else if (ilk > 1) sira.unshift(ilk - 1);
    else sira.splice(1, 0, 0);
  }
  const yaprak = new Map(); sira.forEach((n, k) => { if (n) yaprak.set(n, k + 1); });
  let numarali = sira.filter((n) => n > Math.max(A.fark, atilan));
  if (!numarali.length) numarali = sira.filter((n) => n);
  const fark = yaprak.get(numarali[0]) - (numarali[0] - A.fark);
  if (!numarali.every((n) => yaprak.get(n) - (n - A.fark) === fark)) throw new Error("yaprak sırası kesintili");
  const toplam = sira.length;
  ilk = Math.max(numarali[0], ilk);
  const F = new Map();
  for (const [ad, v] of motor.dosya) F.set(ad, v);
  const yok = [], sayfa = {}, kaynak = [];
  const tek2k = A.tek2k !== false;
  for (let k = 0; k < sira.length; k++) {
    const n = sira[k], y = k + 1;
    if (n) {
      const s = d.sayfalar[n - 1];
      F.set(`sayfa/${no3(y)}.webp`, s.dosya.sayfa);
      F.set(`sayfa/k/${no3(y)}.webp`, s.dosya.k);
    } else {
      F.set(`sayfa/${no3(y)}.webp`, await beyaz(d.sayfalar[0].dosya.sayfa));
      F.set(`sayfa/k/${no3(y)}.webp`, await beyaz(d.sayfalar[0].dosya.k));
      yok.push(y); continue;
    }
    const s = d.sayfalar[n - 1];
    if (s.katman) {
      F.set(`katman/metin/${no3(y)}.svg`, enc.encode(s.svg));
      F.set(`katman/zemin2k/${no3(y)}.webp`, s.dosya.zemin2k);
      if (!tek2k) throw new Error("tarayıcı sürümü yalnız tek 2K zemin üretir");
    } else yok.push(y);
    // karekod ve PDF bağlantıları → sayfa üstünde şeffaf düğme
    const goruldu = new Set(), kutular = [];
    const ortusur = (h) => kutular.some((q) => {
      const ox = Math.max(0, Math.min(h.x + h.w, q.x + q.w) - Math.max(h.x, q.x));
      const oy = Math.max(0, Math.min(h.y + h.h, q.y + q.h) - Math.max(h.y, q.y));
      return ox * oy > 0.4 * Math.min(h.w * h.h, q.w * q.h);
    });
    for (const h of [...s.qr, ...s.baglanti]) {
      if (goruldu.has(h.url) || !/^https?:\/\//.test(h.url) || ortusur(h)) continue;
      goruldu.add(h.url); kutular.push(h);
      const eba = h.url.includes("eba.gov.tr");
      const pr = y - fark;
      const u = (A.uniteler.find((x) => x.bas <= pr && pr <= x.son) || { no: 0 }).no;
      const kz = d.malzeme && d.malzeme.get(n + "|" + h.url);   // öğretmenin dosyası (malzeme.js)
      if (kz) {
        for (const [ad, v] of kz.dosyalar) F.set(ad, v);
        const et = kz.tur === "ses" ? "Ses" : kz.tur === "video" ? "Video" : kz.tur === "etkinlik" ? "Etkinlik" : kz.tur === "resim" ? "Resim" : kz.tur === "dosya" ? "Dosya" : "Belge";
        const no = kaynak.filter((q) => q.et === et).length + 1;
        const kk = { tur: kz.tur, no, ad: kz.ad, et, yol: kz.yol, adres: h.url, s: pr, u };
        if (kz.sy) kk.sy = kz.sy;                                   // PDF'in sayfa resimleri (belgeSayfala)
        kaynak.push(kk);
      } else {
        const et = eba ? "EBA" : "Bağlantı";
        const no = kaynak.filter((q) => q.et === et).length + 1;
        kaynak.push({ tur: "eba", no, ad: `${et} ${no} (s. ${pr})`, et, yol: h.url, s: pr, u });
      }
      (sayfa[String(y)] ||= []).push({ x: yuvarla(h.x, 2), y: yuvarla(h.y, 2), w: yuvarla(h.w, 2), h: yuvarla(h.h, 2), k: kaynak.length - 1, q: 1 });
    }
  }
  if (d.sayfalar[0].dosya.kapak) F.set("kapak.webp", d.sayfalar[0].dosya.kapak);
  /* KİTAPTA ARA (v12, 9.12.2026): her yaprağın yazı satırları ve yerleri (% olarak) → arama.js;
     kitap ilk aramada yükler, bulunan satırı sayfada parlatır */
  {
    const arama = {};
    for (let k = 0; k < sira.length; k++) {
      const n = sira[k], s = n && d.sayfalar[n - 1];
      if (s && s.ara) arama[String(k + 1)] = s.ara;
    }
    if (Object.keys(arama).length) F.set("arama.js", enc.encode(js("KITAP_ARAMA", { v: 1, s: arama })));
  }
  const klasorOzet = async (onek) => {
    const adlar = [...F.keys()].filter((a) => a.startsWith(onek + "/") && !a.slice(onek.length + 1).includes("/")).sort();
    let t = "";
    for (const a of adlar) t += a.slice(onek.length + 1) + (await ozet(F.get(a), 32));
    return ozet(t);
  };
  let metin = null;
  if ([...F.keys()].some((a) => a.startsWith("katman/metin/"))) {
    metin = { kok: "./katman/", v: await klasorOzet("katman/metin"), yok, k2: await klasorOzet("katman/zemin2k"), yerel: 1 };
    if (tek2k) metin.tek2k = 1;
  }
  let unite = A.uniteler.filter((x) => x.son >= ilk - A.fark && x.bas <= son - A.fark).map((x) => ({ ...x }));
  if (P.parca && unite.length === 1 && unite[0].no === 0) unite = [{ no: 0, ad: P.parca, bas: Math.max(1, ilk - A.fark), son: son - A.fark }];
  const bugun = new Date().toISOString().slice(0, 10);
  const veri = { ad: P.baslik, alt: A.alt || "", yon: A.yon, toplam, fark, sonBasili: Math.min(A.sonBasili, son - A.fark),
    oran: yuvarla(A.boy / A.en, 4), uniteler: unite, sayfa, kaynak,
    anahtar: P.kimlik.replace(/-/g, "_") + "_sonSayfa", olay: P.kimlik, zipKlasor: P.baslik, zipAd: P.kimlik, pinch: "akici" };
  if (metin) veri.metin = metin;
  F.set("veri.js", enc.encode(`/* Fabrika üretti (${bugun}, tarayıcı): elle düzenleme, ayarları değiştirip yeniden kur */\n` + js("KITAP_VERI", veri)));
  const konular = (A.konular || []).filter((q) => ilk <= q.s + A.fark && q.s + A.fark <= son);
  const baglanti = {};
  for (const [n, gs] of Object.entries(A._icindekiler || {})) {
    if (yaprak.has(+n)) {
      const ic = gs.filter((g) => ilk <= g.s + A.fark && g.s + A.fark <= son);
      if (ic.length) baglanti[String(yaprak.get(+n))] = ic;
    }
  }
  F.set("icindekiler.js", enc.encode(js("KITAP_ICINDEKILER", { surum: 1, kitap: P.kimlik, guncelleme: bugun, konular, baglanti, kisim: {} })));
  F.set("ders.js", enc.encode(js("KITAP_DERS", { surum: 1, kitap: P.kimlik, guncelleme: bugun, sayfa: {} })));
  F.set("yonerge.js", enc.encode(js("KITAP_YONERGE", { kitap: P.kimlik, sayfa: {} })));
  F.set("cevapveri.js", enc.encode(js("KITAP_CEVAP", { kitap: P.kimlik, etkinlik: {} })));
  await indexYaz(A, P, toplam, F, motor.sablon);
  const dosyalar = [...F.keys()].sort();
  F.set("dosyalar.js", enc.encode(js("DOSYALAR", { dosyalar: dosyalar.map((f) => [f, boyutu(F.get(f))]) })));
  F.set("imsmanifest.xml", enc.encode(manifestYaz(P.kimlik + "-" + bugun.replace(/-/g, ""), P.baslik, dosyalar)));
  const kayip = {};
  for (const [n, y] of yaprak) { const q = d.sayfalar[n - 1].qrKayip || 0; if (q && !sayfa[String(y)]) kayip[y] = q; }
  return { F, rapor: { paket: P.kimlik, baslik: P.baslik, sayfa: toplam, katmansiz: yok, karekod: kaynak.length, sira, okunamayan_karekod: kayip, dosya: F.size, yaprak: Object.fromEntries(yaprak), fark } };
}

/* ------------------------------------------------------------ 500 dosya sınırı: etkinlik klasörlerini paketleme
   DÖGEM paket başına ~500 dosya kabul ediyor. Öğretmenin HTML etkinlikleri (Storyline vb.) klasör başına onlarca
   dosya: her biri tek bir pak/NNN.pak dosyasına art arda yazılır, yerleri pak/dizin.json'da. Kitap açılınca
   kitap-sw.js (service worker) kurulur; etkinlik çerçevesinin istediği her dosyayı pak'tan parça okuyarak verir
   (sunucu Range desteklemezse pak'ı bir kez bütün indirir). Tarayıcı izin vermezse etkinlik EBA adresinden açılır.
   Ses, video ve belgeler paketlenmez (yeni sekmede de açılabilsinler). */
export const DOSYA_SINIRI = 480;
const KITAP_SW = `/* kitap-sw.js — paketlenmiş etkinlik dosyalarını pak/ içinden verir (Dijital Kitap Hazırlayıcı) */
var TIP = { html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  json: 'application/json', xml: 'application/xml', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', mp4: 'video/mp4', webm: 'video/webm',
  woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', pdf: 'application/pdf', txt: 'text/plain; charset=utf-8', vtt: 'text/vtt' };
var dizin = null, tam = new Map();
function dizinAl() {
  if (!dizin) dizin = fetch(new URL('pak/dizin.json', self.registration.scope).href, { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(function (e) { dizin = null; throw e; });
  return dizin;
}
self.addEventListener('install', function (e) { self.skipWaiting(); e.waitUntil(dizinAl().catch(function () {})); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
function parca(pak, a, b) {
  if (tam.has(pak)) return tam.get(pak).then(function (buf) { return buf.slice(a, b + 1); });
  return fetch(pak, { headers: { Range: 'bytes=' + a + '-' + b } }).then(function (r) {
    if (r.status === 206) return r.body;
    if (!r.ok) throw new Error(r.status);
    var p = r.arrayBuffer(); tam.set(pak, p);       // sunucu parça vermiyor: pak bir kez bütün iner
    return p.then(function (buf) { return buf.slice(a, b + 1); });
  });
}
self.addEventListener('fetch', function (e) {
  var req = e.request; if (req.method !== 'GET') return;
  var kok = new URL(self.registration.scope), u = new URL(req.url);
  if (u.origin !== kok.origin || u.pathname.indexOf(kok.pathname) !== 0) return;
  var yol; try { yol = decodeURIComponent(u.pathname.slice(kok.pathname.length)); } catch (h) { return; }
  if (yol.indexOf('kaynak/') !== 0) return;
  e.respondWith(dizinAl().then(function (d) {
    var g = d.dosya[yol];
    if (!g) return fetch(req);
    var boy = g[2], s = 0, t = boy - 1, kismi = false, m = /bytes=(\\d*)-(\\d*)/.exec(req.headers.get('range') || '');
    if (m && (m[1] || m[2])) {
      kismi = true;
      if (m[1]) { s = +m[1]; if (m[2]) t = Math.min(+m[2], boy - 1); } else s = Math.max(0, boy - +m[2]);
      if (s > t) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + boy } });
    }
    var h = { 'Content-Type': TIP[(yol.split('.').pop() || '').toLowerCase()] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Content-Length': String(t - s + 1) };
    if (kismi) h['Content-Range'] = 'bytes ' + s + '-' + t + '/' + boy;
    return parca(new URL('pak/' + d.pak[g[0]], kok).href, g[1] + s, g[1] + t).then(function (govde) {
      return new Response(govde, { status: kismi ? 206 : 200, headers: h });
    });
  }).catch(function () { return fetch(req); }));
});
`;
const PAKET_BASLAT = (onekler) => `<script>/* paketlenmiş etkinlikler için service worker (kitap-sw.js) */
window.KITAP_PAKETLI=${JSON.stringify(onekler)};
window.KITAP_PAKET=(function(){try{if(!('serviceWorker' in navigator)||!window.isSecureContext)return Promise.resolve(false);
return navigator.serviceWorker.register('kitap-sw.js',{scope:'./'}).then(function(){return Promise.race([navigator.serviceWorker.ready.then(function(){return true;}),new Promise(function(ok){setTimeout(function(){ok(false);},10000);})]);}).catch(function(){return false;});}catch(h){return Promise.resolve(false);}})();
</script>
`;
/* F: paketKur'un dosyaları. Sınırın altındaysa aynen döner. */
/* ÖĞRETMENİN PDF'LERİ (v12, 9.12.2026) — Rauf: "pdf okuyucu sıkıntılı … önce açılsın, isterse indirir".
   Tabletin / akıllı tahtanın PDF göstericisine güvenilmez: her PDF'in sayfaları kurulurken WebP'ye
   çevrilir, gruplarda (kaynak/belge/sayfalar-N.pak) art arda; kitabın okuyucusu (kitapek.js) sayfa sayfa gösterir.
   PDF'in kendisi de pakette kalır (İndir / Yeni sekmede aç). Bir işçi, PDF'ler sırayla. */
export async function belgeSayfala(liste, haber = () => {}) {
  /* dosya sayısı (DÖGEM 500) için PDF'lerin sayfaları ~16 MB'lık gruplarda: kaynak/belge/sayfalar-N.pak;
     bir PDF'in sayfaları hep tek grupta (kitap Range'le okur, olmazsa grubu bir kez bütün indirir) */
  const sonuc = new Map();
  if (!liste.length) return sonuc;
  const GRUP = 16 << 20, gruplar = [];
  let g = null;
  const w = new Worker(new URL("./isci.js?v=" + SURUM, import.meta.url), { type: "module" });
  try {
    await new Promise((ok, red) => { w.onmessage = (e) => { if (e.data.hazir) ok(); }; w.onerror = red; });
    for (let i = 0; i < liste.length; i++) {
      const kz = liste[i]; haber(i + 1, liste.length);
      try {
        const f = kz.dosyalar[0][1];
        const pdf = f instanceof Blob ? f : f instanceof Tembel ? new Blob([await f.veri()]) : new Blob([f]);
        const r = await new Promise((ok, red) => {
          w.onmessage = (e) => { if (e.data.hazir) return; e.data.hata ? red(new Error(e.data.hata)) : ok(e.data.sonuc); };
          w.postMessage({ tur: "belge", no: i + 1, pdf });
        });
        if (!r.sayfa.length) continue;
        let boy = 0; for (const x of r.sayfa) boy += x.veri.length;
        if (!g || (g.boy && g.boy + boy > GRUP)) { g = { yol: `kaynak/belge/sayfalar-${gruplar.length + 1}.pak`, parca: [], boy: 0, kz: [] }; gruplar.push(g); }
        const sy = [];
        for (const x of r.sayfa) { sy.push([g.boy, x.veri.length, x.w, x.h]); g.parca.push(x.veri); g.boy += x.veri.length; }
        g.kz.push(kz); sonuc.set(kz.yol, { sy: { d: g.yol, s: sy }, grup: g });
      } catch (h) { console.warn("belge sayfaları", kz.yol, h); }
    }
  } finally { w.terminate(); }
  for (const G of gruplar) {
    const pak = new Uint8Array(G.boy); let k = 0;
    for (const p of G.parca) { pak.set(p, k); k += p.length; }
    G.pak = pak; G.parca = null;
  }
  for (const [yol, v] of sonuc) {
    const kz = liste.find((x) => x.yol === yol);
    sonuc.set(yol, { sy: v.sy, dosyalar: [...kz.dosyalar, [v.grup.yol, v.grup.pak]] });
  }
  return sonuc;
}

/* SAYFA BAŞINA 2 DOSYA (9.12.2026, Rauf: "her sayfa beş dosya zorunlu mu"):
   küçük resimler (sayfa/k) çıkar — flip.js küçük resim olmadan da çalışır (veri.kucukYok);
   her sayfanın yazı katmanı (svg) ve 2K zemini (webp) yan yana ~4 MB'lık gruplara
   (katman/p/NN.pak) yazılır, yerleri veri.js metin.paket'te. kitapzoom.js sayfanın
   parçasını Range ile alır (sunucu Range vermezse grubu bir kez bütün indirir).
   Service worker gerekmez. Denetim bu adımdan ÖNCE, sayfa sayfa dosyalarla yapılır. */
const GRUP_BOY = 4 << 20;
const asUint8 = (v, ad) => { if (v instanceof Uint8Array) return v; if (v instanceof ArrayBuffer) return new Uint8Array(v); throw new Error(ad + ": katman baytları bellekte değil"); };
function listeYaz(F, P) {
  const dosyalar = [...F.keys()].filter((a) => a !== "dosyalar.js" && a !== "imsmanifest.xml").sort();
  F.set("dosyalar.js", enc.encode(js("DOSYALAR", { dosyalar: dosyalar.map((f) => [f, boyutu(F.get(f))]) })));
  const bugun = new Date().toISOString().slice(0, 10);
  F.set("imsmanifest.xml", enc.encode(manifestYaz(P.kimlik + "-" + bugun.replace(/-/g, ""), P.baslik, dosyalar)));
}
export function katmanTopla(F, P) {
  const KAT = /^katman\/(metin|zemin2k)\/(\d{3})\.(svg|webp)$/;
  const svgler = [...F.keys()].filter((a) => /^katman\/metin\/\d{3}\.svg$/.test(a)).sort();
  const F2 = new Map([...F].filter(([a]) => !a.startsWith("sayfa/k/") && !KAT.test(a)));
  const dizin = { d: [], s: {} };
  let grup = [], boy = 0;
  const bitir = () => {
    if (!grup.length) return;
    const ad = "p/" + String(dizin.d.length + 1).padStart(2, "0") + ".pak", buf = new Uint8Array(boy);
    let k = 0;
    for (const [no, sv, zm] of grup) { buf.set(sv, k); buf.set(zm, k + sv.length); dizin.s[no] = [dizin.d.length, k, sv.length, zm.length]; k += sv.length + zm.length; }
    F2.set("katman/" + ad, buf); dizin.d.push(ad); grup = []; boy = 0;
  };
  for (const a of svgler) {
    const n = a.slice(13, 16), z = `katman/zemin2k/${n}.webp`;
    if (!F.has(z)) throw new Error(z + " yok");
    const sv = asUint8(F.get(a), a), zm = asUint8(F.get(z), z);
    grup.push([String(+n), sv, zm]); boy += sv.length + zm.length;
    if (boy >= GRUP_BOY) bitir();
  }
  bitir();
  const vt = new TextDecoder().decode(F.get("veri.js")), i = vt.indexOf("window.KITAP_VERI=");
  const veri = JSON.parse(vt.slice(i + 18, vt.lastIndexOf(";")));
  veri.kucukYok = 1;
  if (veri.metin && dizin.d.length) veri.metin.paket = dizin;
  else if (dizin.d.length) throw new Error("katman var ama veri.js'te metin yok");
  F2.set("veri.js", enc.encode(vt.slice(0, i) + js("KITAP_VERI", veri)));
  listeYaz(F2, P);
  return F2;
}

export function paketle(F0, P, sinir = DOSYA_SINIRI) {
  const F = katmanTopla(F0, P);
  if (F.size <= sinir) return { F, paketlenen: [] };
  const gruplar = new Map();
  for (const ad of F.keys()) {
    const m = ad.match(/^(kaynak\/etkinlik\/[^/]+\/)/);
    if (m) { if (!gruplar.has(m[1])) gruplar.set(m[1], []); gruplar.get(m[1]).push(ad); }
  }
  const sirali = [...gruplar].filter(([, g]) => g.length > 1).sort((a, b) => b[1].length - a[1].length);
  let sayi = F.size + 3;                         // + kitap-sw.js, pak/dizin.json, (dosyalar.js zaten var)
  const secilen = [];
  for (const [onek, g] of sirali) { if (sayi <= sinir) break; secilen.push([onek, g]); sayi -= g.length - 1; }
  if (!secilen.length) return { F, paketlenen: [] };
  const paketli = new Set(secilen.flatMap(([, g]) => g));
  const F2 = new Map([...F].filter(([ad]) => !paketli.has(ad)));
  const durum = { surum: 1, pak: [], dosya: {} };
  secilen.forEach(([onek, g], j) => {
    const ad = String(j + 1).padStart(3, "0") + ".pak";
    durum.pak.push(ad);
    const tahmin = g.reduce((t, a) => t + boyutu(F.get(a)), 0);
    F2.set("pak/" + ad, new Tembel(tahmin, async () => {
      const parcalar = []; let konum = 0;
      for (const a of g.sort()) {
        let v = F.get(a); if (v instanceof Tembel) v = await v.veri();
        const b = v instanceof Blob ? v.size : (v.byteLength ?? v.length);
        durum.dosya[a] = [j, konum, b]; konum += b; parcalar.push(v);
      }
      return new Blob(parcalar);
    }));
  });
  // dizin, paklardan SONRA yazılır ("pak/001.pak" < "pak/dizin.json"): yerler paklar okunurken dolar
  F2.set("pak/dizin.json", new Tembel(80 * paketli.size, async () => {
    if (Object.keys(durum.dosya).length !== paketli.size) throw new Error("pak dizini eksik");
    return enc.encode(JSON.stringify(durum));
  }));
  F2.set("kitap-sw.js", enc.encode(KITAP_SW));
  const idx = new TextDecoder().decode(F.get("index.html"));
  F2.set("index.html", enc.encode(idx.replace("</head>", PAKET_BASLAT(secilen.map(([o]) => o)) + "</head>")));
  listeYaz(F2, P);
  return { F: F2, paketlenen: secilen.map(([o, g]) => [o, g.length]) };
}

export function zipYap(F) {
  const g = {};
  for (const a of [...F.keys()].sort()) g[a] = [F.get(a), { level: SIKISMIS.test(a) ? 0 : 6 }];
  return zipSync(g);
}

/* bütün kitap ve/veya ünite paketlerinin listesi */
export function paketler(A, N, secim) {
  const kimlik = A.kimlik || kisaAd(A.ad);
  const baslik = A.baslik || A.ad;
  const L = [];
  if (secim.butun) L.push({ kimlik, baslik, ilk: 1, son: N });
  // ünite ünite: her sayfa bir dosyaya girer. İlk dosya kapak ve ön sayfalarla başlar, son dosya
  // kitabın sonuna (sözlük, cevap anahtarı…) kadar gider; aradakilerin başına yalnız kapak konur.
  if (secim.uniteler) {
    const U = A.uniteler.filter((u) => u.no > 0);
    U.forEach((u, k) => L.push({
      kimlik: kimlik + "-" + kisaAd(`${u.no}. Ünite`), baslik: `${baslik} — ${u.no}. Ünite`,
      ilk: k === 0 ? 1 : u.bas + A.fark,
      son: k === U.length - 1 ? N : Math.min(N, U[k + 1].bas + A.fark - 1),
      kapak: k > 0 && secim.kapaktan !== false && A.fark >= 1,   // kapak numarasız sayfaysa
      parca: `${u.no}. Ünite`,
    }));
  }
  return L;
}
