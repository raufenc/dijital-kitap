/* ============================================================
   Öğretmenin kendi dosyaları: klasörü okuma, karekodlarla eşleştirme,
   pakete koyma ve büyük paketi diske akıtarak zip yazma.
   ------------------------------------------------------------
   - Ses / video / PDF / resim olduğu gibi "kaynak/…" altına girer ve kitabın
     kendi oynatıcısında açılır.
   - Etkinlik klasörü (index.html / story.html / imsmanifest.xml olan) ya da
     SCORM zip'i "kaynak/etkinlik/<ad>/" altına açılır; her HTML sayfasına
     sahte bir LMS arayüzü konur: etkinlik kendi puanını ona yazar, kitabın
     DÖGEM kaydına (asıl API) dokunamaz.
   - Bu dosyalar bellekte tutulmaz: F içinde {boyut, veri()} olarak durur,
     zip yazılırken tek tek okunur.
   ============================================================ */
import { unzipSync, deflateSync } from "../lib/fflate.js";
import { esle, adayListesi, siraliAday, dosyaSinifi, etiketOku } from "./esle.js?v=16";

export class Tembel {
  constructor(boyut, veri) { this.boyut = boyut; this.veri = veri; }   // veri(): Promise<Uint8Array|Blob>
}
export const boyutu = (v) => (v instanceof Tembel ? v.boyut : v.byteLength ?? v.size ?? v.length);

/* ---------------------------------------------------------- klasörü okuma */
// <input webkitdirectory> FileList'i ya da bırakılan DataTransferItemList → Map(yol → File)
export async function klasorOku(kaynak) {
  const M = new Map();
  const ogeler = [...kaynak];
  // bırakılan öğeler (DataTransferItem) olay bitmeden okunmalı: webkitGetAsEntry beklemeden çağrılır
  if (!ogeler.length || typeof ogeler[0].webkitGetAsEntry !== "function") {
    for (const f of ogeler) M.set(f.webkitRelativePath || f.name, f);
  } else {
    const girdiler = ogeler.map((it) => it.webkitGetAsEntry()).filter(Boolean);
    const gez = async (g, yol) => {
      if (g.isFile) { M.set(yol + g.name, await new Promise((ok, red) => g.file(ok, red))); return; }
      const okuyucu = g.createReader();
      for (;;) {
        const L = await new Promise((ok, red) => okuyucu.readEntries(ok, red));
        if (!L.length) break;
        for (const a of L) await gez(a, yol + g.name + "/");
      }
    };
    for (const g of girdiler) await gez(g, "");
  }
  // tek kök klasör bırakıldıysa adını at
  const ilk = new Set([...M.keys()].map((y) => y.split("/")[0]));
  const L = new Map();
  for (const [y, f] of M) {
    if (/(^|\/)(\.|__MACOSX\/|Thumbs\.db$|desktop\.ini$)/i.test(y)) continue;
    L.set(ilk.size === 1 && y.includes("/") ? y.slice(y.indexOf("/") + 1) : y, f);
  }
  return L;
}

/* ---------------------------------------------------------- karekod listesi */
// paketKur'un düğme kurallarıyla aynı: sayfa başına adres bir kez, üst üste binen kutu bir kez
export function karekodListesi(islenmis, A) {
  const K = [];
  islenmis.forEach((s, k) => {
    const n = k + 1, goruldu = new Set(), kutular = [];
    for (const h of [...s.qr, ...s.baglanti]) {
      if (goruldu.has(h.url) || !/^https?:\/\//.test(h.url)) continue;
      const ust = kutular.some((q) => {
        const ox = Math.max(0, Math.min(h.x + h.w, q.x + q.w) - Math.max(h.x, q.x));
        const oy = Math.max(0, Math.min(h.y + h.h, q.y + q.h) - Math.max(h.y, q.y));
        return ox * oy > 0.4 * Math.min(h.w * h.h, q.w * q.h);
      });
      if (ust) continue;
      goruldu.add(h.url); kutular.push(h);
      const sayfa = n - A.fark;
      const u = (A.uniteler.find((x) => x.no > 0 && x.bas <= sayfa && sayfa <= x.son) || {}).no ?? null;
      K.push({ id: anahtar(n, h.url), n, sayfa, unite: u, etiket: h.etiket || "", adres: h.url, kutu: h });
    }
  });
  return K;
}
export const anahtar = (n, url) => n + "|" + url;

/* ---------------------------------------------------------- eşleştirme */
export function eslestir(K, dosyalar) {
  const yollar = [...dosyalar.keys()];
  const aday = adayListesi(yollar);
  const boyut = new Map();
  for (const y of yollar) boyut.set(y, dosyalar.get(y).size);
  for (const k of aday.filter((a) => a.endsWith("/"))) {
    let t = 0; for (const [y, s] of boyut) if (y.startsWith(k)) t += s;
    boyut.set(k, t);
  }
  const R = esle(K, aday, boyut);
  const secenek = (k) => siraliAday(k, aday).slice(0, 40).map((a) => a.yol);
  return { R, aday, boyut, secenek };
}

/* Claude'a yalnız eşleşmeyen karekodlar ve henüz kullanılmayan adaylar gider (yazı, dosya değil) */
export async function claudeSor({ adres, sifre, kitap, yon, karekodlar, dosyalar, cihaz, oturum }) {
  const r = await fetch(adres, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sifre, kitap, yon, cihaz, oturum, karekodlar: karekodlar.map((k) => ({ id: k.id, sayfa: k.sayfa, etiket: k.etiket, adres: k.adres, aday: k.aday || "" })), dosyalar }),
  });
  const t = (await r.text()).trim();
  let j; try { j = JSON.parse(t); } catch (_) { throw new Error("yanıt okunamadı"); }
  if (!r.ok || j.hata) throw Object.assign(new Error(j.hata || "hata " + r.status), { kod: j.hata, durum: r.status });
  return j;
}

/* ---------------------------------------------------------- pakete koyma */
const KALKAN = '<script>/* kitap: bu etkinliğin LMS kaydı kendi içinde kalır, DÖGEM kaydına dokunmaz */(function(){var k={},t=function(){return"true"},b=function(){return""},z=function(){return"0"},g=function(n){return k[n]||""},s=function(n,v){k[n]=String(v);return"true"};window.API={LMSInitialize:t,LMSFinish:t,LMSGetValue:g,LMSSetValue:s,LMSCommit:t,LMSGetLastError:z,LMSGetErrorString:b,LMSGetDiagnostic:b};window.API_1484_11={Initialize:t,Terminate:t,GetValue:g,SetValue:s,Commit:t,GetLastError:z,GetErrorString:b,GetDiagnostic:b};/* v16: DÖGEM çerçevesinde (köken null) localStorage hata atar; etkinlik çökmesin diye oturum belleği */["localStorage","sessionStorage"].forEach(function(a){try{window[a].setItem("_d","1");window[a].removeItem("_d")}catch(e){var m={};try{Object.defineProperty(window,a,{configurable:true,value:{getItem:function(n){return Object.prototype.hasOwnProperty.call(m,n)?m[n]:null},setItem:function(n,v){m[n]=String(v)},removeItem:function(n){delete m[n]},clear:function(){m={}},key:function(i){return Object.keys(m)[i]||null},get length(){return Object.keys(m).length}}})}catch(x){}}});/* v16: Storyline vb. SCORM sürücüsü önce üst pencerelerde LMS arar; DÖGEM çerçevesinde üste dokunmak hata atar (etkinlik kararır), sıradan LMS içinde kitabın kaydına yazar. Üst pencere yerine yalnız bu sahte LMS ile postMessage gösteren bir vekil konur. */var u=window.parent;if(u&&u!==window){var v={API:window.API,API_1484_11:window.API_1484_11,postMessage:function(){return u.postMessage.apply(u,arguments)}};v.parent=v;try{window.parent=v}catch(e){}}})();</script>';
const KALKAN_B = new TextEncoder().encode(KALKAN);
function kalkanla(bayt) {
  // kodlamaya dokunmadan bayt düzeyinde <head …> arkasına ekle
  const n = Math.min(bayt.length, 200000);
  let s = ""; for (let i = 0; i < n; i++) s += String.fromCharCode(bayt[i]);
  if (s.includes("kitap: bu etkinliğin LMS") || s.includes("kitap: bu etkinli")) return bayt;
  const m = /<head[^>]*>/i.exec(s) || /<html[^>]*>/i.exec(s);
  const i = m ? m.index + m[0].length : 0;
  const o = new Uint8Array(bayt.length + KALKAN_B.length);
  o.set(bayt.subarray(0, i)); o.set(KALKAN_B, i); o.set(bayt.subarray(i), i + KALKAN_B.length);
  return o;
}
const HTML = /\.html?$/i;
const GIRIS = /^(index_lms_html5|index_lms|story_html5|story|index|default|start|launch)\.html?$/i;
const sade = (t) => t.toLocaleLowerCase("tr").replace(/ı/g, "i").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ö/g, "o").replace(/ç/g, "c")
  .normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9._-]+/g, "-").replace(/-+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 60) || "dosya";

function manifestGiris(xml) {
  const r = /<resource\b[^>]*>/gi; let m;
  while ((m = r.exec(xml))) { const h = /\bhref\s*=\s*"([^"]+)"/i.exec(m[0]); if (h) return decodeURIComponent(h[1].split("#")[0]); }
  return null;
}
function girisBul(adlar, manifest) {
  if (manifest && adlar.includes(manifest)) return manifest;
  const kok = adlar.filter((a) => !a.includes("/"));
  for (const re of [/^index_lms_html5\.html?$/i, /^story_html5\.html?$/i, /^story\.html?$/i, /^index_lms\.html?$/i, /^index\.html?$/i, GIRIS])
    { const a = kok.find((x) => re.test(x)); if (a) return a; }
  return kok.find((a) => HTML.test(a)) || adlar.find((a) => HTML.test(a)) || null;
}

// bir zip'i aynı anda bir kez aç (paket dosyaları sırayla yazıldığından aynı zip'in parçaları art arda gelir)
let acikZip = { dosya: null, icerik: null };
async function zipIci(dosya) {
  if (acikZip.dosya !== dosya) acikZip = { dosya, icerik: unzipSync(new Uint8Array(await dosya.arrayBuffer())) };
  return acikZip.icerik;
}
export function zipBirak() { acikZip = { dosya: null, icerik: null }; }

/* seçilen dosya yolu → {tur, yol (paket içi giriş), dosyalar: [[paketYolu, Tembel|File]]}
   kullanilan: aynı kitapta aynı klasör adını iki kez vermemek için */
// etkinliğin kendi SCORM künyesi ve çöp dosyalar pakete girmez (DÖGEM tek künye görmeli)
const ATLA = (a) => /^imsmanifest\.xml$|^[^/]+\.(xsd|dtd)$|(^|\/)(__MACOSX|\.[^/]*)(\/|$)|(^|\/)(Thumbs\.db|desktop\.ini)$/i.test(a);

export async function kaynakHazirla(yol, dosyalar, kullanilan) {
  const sinif = dosyaSinifi(yol);
  const ad = yol.replace(/\/$/, "").split("/").pop();
  const essiz = (onek, a) => { let b = a, i = 2; while (kullanilan.has(onek + b)) b = a.replace(/(\.[a-z0-9]+)?$/i, `-${i++}$1`); kullanilan.add(onek + b); return onek + b; };
  if (sinif === "ses" || sinif === "video" || sinif === "belge" || sinif === "resim") {
    const f = dosyalar.get(yol);
    const klasor = sinif === "ses" ? "kaynak/ses/" : sinif === "video" ? "kaynak/video/" : "kaynak/belge/";
    const p = essiz(klasor, sade(ad));
    /* v12 (9.12.2026): PDF → "belge" (kitabın içindeki okuyucuda sayfa sayfa), resim → "resim", öbürü → "dosya" (önce tanıtılır, istenirse iner) */
    const tur = sinif === "ses" ? "ses" : sinif === "video" ? "video" : /\.pdf$/i.test(ad) ? "belge" : /\.(png|jpe?g|webp|gif|svg)$/i.test(ad) ? "resim" : "dosya";
    return { tur, yol: p, boyut: f.size, dosyalar: [[p, f]] };
  }
  if (sinif === "klasor") {
    const L = [...dosyalar.keys()].filter((y) => y.startsWith(yol)).map((y) => y.slice(yol.length));
    const man = L.includes("imsmanifest.xml") ? manifestGiris(await dosyalar.get(yol + "imsmanifest.xml").text()) : null;
    const giris = girisBul(L, man);
    if (!giris) return null;
    const kok = essiz("kaynak/etkinlik/", sade(ad)) + "/";
    let boyut = 0;
    const D = L.filter((a) => !ATLA(a)).map((a) => {
      const f = dosyalar.get(yol + a); boyut += f.size;
      return [kok + a, HTML.test(a) ? new Tembel(f.size + KALKAN_B.length, async () => kalkanla(new Uint8Array(await f.arrayBuffer()))) : f];
    });
    return { tur: "etkinlik", yol: kok + giris, boyut, dosyalar: D };
  }
  if (sinif === "paket") {
    const f = dosyalar.get(yol);
    const liste = [];
    unzipSync(new Uint8Array(await f.arrayBuffer()), { filter: (x) => { if (!x.name.endsWith("/")) liste.push(x); return false; } });
    const adlar = liste.map((x) => x.name);
    const manYol = adlar.filter((a) => /(^|\/)imsmanifest\.xml$/i.test(a)).sort((a, b) => a.length - b.length)[0];
    let taban = manYol ? manYol.slice(0, manYol.lastIndexOf("/") + 1) : "";
    if (!manYol) {
      const g = adlar.filter((a) => GIRIS.test(a.split("/").pop())).sort((a, b) => a.split("/").length - b.split("/").length)[0];
      if (!g) { // etkinlik değil: zip olduğu gibi indirilir
        const p = essiz("kaynak/belge/", sade(ad));
        return { tur: "dosya", yol: p, boyut: f.size, dosyalar: [[p, f]] };
      }
      taban = g.slice(0, g.lastIndexOf("/") + 1);
    }
    const ic = liste.filter((x) => x.name.startsWith(taban));
    let man = null;
    if (manYol) { const z = unzipSync(new Uint8Array(await f.arrayBuffer()), { filter: (x) => x.name === manYol }); man = manifestGiris(new TextDecoder().decode(z[manYol])); }
    const giris = girisBul(ic.map((x) => x.name.slice(taban.length)), man);
    if (!giris) return null;
    const kok = essiz("kaynak/etkinlik/", sade(ad.replace(/\.zip$/i, ""))) + "/";
    let boyut = 0;
    const D = ic.filter((x) => !ATLA(x.name.slice(taban.length))).map((x) => {
      const a = x.name.slice(taban.length), html = HTML.test(a);
      boyut += x.originalSize;
      return [kok + a, new Tembel(x.originalSize + (html ? KALKAN_B.length : 0), async () => { const b = (await zipIci(f))[x.name]; return html ? kalkanla(b) : b; })];
    });
    return { tur: "etkinlik", yol: kok + giris, boyut, dosyalar: D };
  }
  return null;
}

// engine'de görünen ad: "Ses 3 (s. 14)"
const TUR_AD = { ses: "Ses", video: "Video", etkinlik: "Etkinlik", oyun: "Oyun", hafiza: "Hafıza kartı", sunu: "Sunu", ozet: "Ünite özeti",
  degerlendirme: "Değerlendirme", olcek: "Ölçek", liste: "Kontrol listesi", cevap: "Cevap anahtarı", kaynakca: "Kaynakça", dinleme: "Dinleme metni" };
export function kaynakAdi(k, kaynakTur) {
  const e = etiketOku(k.etiket);
  const t = TUR_AD[e.tur] || (kaynakTur === "ses" ? "Ses" : kaynakTur === "video" ? "Video" : kaynakTur === "etkinlik" ? "Etkinlik" : kaynakTur === "resim" ? "Resim" : kaynakTur === "dosya" ? "Dosya" : "Belge");
  return `${t}${e.no != null ? " " + e.no : ""} (s. ${k.sayfa})`;
}

/* ---------------------------------------------------------- düz zip yazıcı
   Her dosyanın CRC'si ve boyutu başlığa ÖNCEDEN yazılır (veri tanımlayıcısı yok):
   bazı LMS'lerin açıcısı (ör. Java ZipInputStream) sıkıştırılmamış dosyada
   tanımlayıcıyı okuyamaz. Büyük dosyalar bellekte toplanmaz; Blob olarak diske gider. */
const CRC = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function crcEkle(c, b) { c = ~c; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return ~c; }
async function blobCrc(blob) {
  let c = 0; const r = blob.stream().getReader();
  for (;;) { const { done, value } = await r.read(); if (done) break; c = crcEkle(c, value); }
  return c >>> 0;
}
const SIKISMIS = /\.(webp|png|jpe?g|gif|mp3|mp4|m4a|m4v|webm|ogg|oga|ogv|zip|woff2?|pdf|h5p|docx|pptx|xlsx)$/i;

export async function zipAkit(F, yaz, ilerle = () => {}) {
  const enc = new TextEncoder();
  const dt = new Date(), saat = (dt.getHours() << 11) | (dt.getMinutes() << 5) | (dt.getSeconds() >> 1), gun = ((dt.getFullYear() - 1980) << 9) | ((dt.getMonth() + 1) << 5) | dt.getDate();
  const merkez = []; let konum = 0;
  const adlar = [...F.keys()].sort();
  const toplamBoyut = adlar.reduce((t, a) => t + boyutu(F.get(a)), 0);
  if (toplamBoyut > 3.9e9) throw new Error("paket 4 GB'ı aşıyor; üniteleri ayrı dosya yapın");
  let yazilan = 0;
  for (const ad of adlar) {
    let v = F.get(ad);
    if (v instanceof Tembel) v = await v.veri();
    let crc, ham, veri, yontem = 0;
    if (v instanceof Blob) { crc = await blobCrc(v); ham = v.size; veri = v; }
    else {
      const b = v instanceof Uint8Array ? v : new Uint8Array(v);
      crc = crcEkle(0, b) >>> 0; ham = b.length; veri = b;
      if (!SIKISMIS.test(ad) && b.length > 64) { const d = deflateSync(b, { level: 6 }); if (d.length < b.length) { veri = d; yontem = 8; } }
    }
    const sikisik = veri instanceof Blob ? veri.size : veri.length;
    const isim = enc.encode(ad);
    const h = new Uint8Array(30 + isim.length), hv = new DataView(h.buffer);
    hv.setUint32(0, 0x04034b50, true); hv.setUint16(4, 20, true); hv.setUint16(6, 0x0800, true); hv.setUint16(8, yontem, true);
    hv.setUint16(10, saat, true); hv.setUint16(12, gun, true); hv.setUint32(14, crc, true); hv.setUint32(18, sikisik, true); hv.setUint32(22, ham, true);
    hv.setUint16(26, isim.length, true); hv.setUint16(28, 0, true); h.set(isim, 30);
    await yaz(h); await yaz(veri);
    merkez.push({ isim, crc, sikisik, ham, yontem, konum });
    konum += h.length + sikisik;
    yazilan += boyutu(F.get(ad));
    ilerle(yazilan / toplamBoyut);
  }
  const bas = konum;
  for (const m of merkez) {
    const c = new Uint8Array(46 + m.isim.length), cv = new DataView(c.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true); cv.setUint16(10, m.yontem, true);
    cv.setUint16(12, saat, true); cv.setUint16(14, gun, true); cv.setUint32(16, m.crc, true); cv.setUint32(20, m.sikisik, true); cv.setUint32(24, m.ham, true);
    cv.setUint16(28, m.isim.length, true); cv.setUint32(42, m.konum, true); c.set(m.isim, 46);
    await yaz(c); konum += c.length;
  }
  const son = new Uint8Array(22), sv = new DataView(son.buffer);
  sv.setUint32(0, 0x06054b50, true); sv.setUint16(8, Math.min(merkez.length, 0xffff), true); sv.setUint16(10, Math.min(merkez.length, 0xffff), true);
  sv.setUint32(12, konum - bas, true); sv.setUint32(16, bas, true);
  await yaz(son);
  zipBirak();
}
