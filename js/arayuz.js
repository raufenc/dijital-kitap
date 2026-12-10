/* Dijital Kitap Hazırlayıcı — arayüz (öğretmen için üç adım: PDF → kontrol → indir) */
import { Havuz, analiz, isle, motorYukle, paketKur, zipYap, paketler, kisaAd, isciSayisi, paketle, belgeSayfala, bol, BOYUT_SINIRI, DOSYA_SINIRI } from "./fabrika.js?v=16";
import { denetle } from "./denetim.js?v=16";
import { klasorOku, karekodListesi, eslestir, claudeSor, kaynakHazirla, kaynakAdi, zipAkit, Tembel, boyutu } from "./malzeme.js?v=16";
import { etiketOku } from "./esle.js?v=16";
import { kaydet, hataYakala, cihaz, oturum, surumAyarla } from "./kayit.js?v=16";
import { SURUM } from "./fabrika.js?v=16";
surumAyarla(SURUM); hataYakala();
kaydet("acilis", { ekran: `${screen.width}x${screen.height}`, dil: navigator.language, cekirdek: navigator.hardwareConcurrency || 0, bellek: navigator.deviceMemory || 0 });

const CLAUDE_ADRES = "https://raufenc.com/api/kitap-esle/";
let malzeme = null, secimler = null;   // öğretmenin klasörü: Map(yol → File); son onaylanan eşleşme: Map(karekod → yol)

const $ = (id) => document.getElementById(id);
const KASA = "dogem-onizleme";
const TUR = { htm: "text/html; charset=utf-8", mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", mp4: "video/mp4", webm: "video/webm", pdf: "application/pdf", jpeg: "image/jpeg", gif: "image/gif", woff: "font/woff", woff2: "font/woff2", json: "application/json", html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", svg: "image/svg+xml",
  webp: "image/webp", ttf: "font/ttf", xml: "application/xml", json: "application/json", png: "image/png", jpg: "image/jpeg" };

let pdf = null, pdfAd = "", havuz = null, an = null, islenmis = null, islenmisAnahtar = "", calisiyor = false;
const resimler = new Map();

/* ------------------------------------------------------------ genel */
function adim(n) {
  for (const k of [1, 2, 3]) $("ekran" + k).hidden = k !== n;
  document.querySelectorAll(".adimlar li").forEach((li) => {
    const k = +li.dataset.adim;
    li.classList.toggle("etkin", k === n); li.classList.toggle("bitti", k < n);
  });
  window.scrollTo({ top: 0, behavior: "smooth" });
}
const sayi = (n) => n.toLocaleString("tr-TR");
const mb = (b) => (b / 1e6).toLocaleString("tr-TR", { maximumFractionDigits: 1 }) + " MB";

async function tarayiciUygun() {
  let tamam = typeof OffscreenCanvas !== "undefined" && typeof WebAssembly !== "undefined" && window.isSecureContext;
  if (tamam) {
    try {
      const c = new OffscreenCanvas(2, 2); c.getContext("2d").fillRect(0, 0, 1, 1);
      tamam = (await c.convertToBlob({ type: "image/webp" })).type === "image/webp";
    } catch { tamam = false; }
  }
  if (!tamam) {
    $("uyari").hidden = false;
    $("uyari").innerHTML = "<b>Bu tarayıcıda çalışmıyor.</b> Lütfen bilgisayarda <b>Google Chrome</b> ya da <b>Microsoft Edge</b> ile açın. Telefon ve tablette çalışmaz.";
    $("birak").style.display = "none";
    return;
  }
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}

/* PDF'ten küçük sayfa resmi (sanal sayfa n, 1'den) */
async function kucukResim(n, en = 200) {
  if (!an || n < 1 || n > an.N) return "";
  const k = n + ":" + en;
  if (resimler.has(k)) return resimler.get(k);
  const v = an.sanal[n - 1];
  const p = havuz.is({ tur: "asil", gorev: { i: v.i, kirp: v.kirp, en } }).then(async (r) => {
    const im = r.sonuc, c = new OffscreenCanvas(im.width, im.height);
    c.getContext("2d").putImageData(im, 0, 0);
    return URL.createObjectURL(await c.convertToBlob({ type: "image/webp", quality: 0.85 }));
  });
  resimler.set(k, p);
  return p;
}

/* ------------------------------------------------------------ 1. PDF */
/* kayıt: PDF'in künyesi, bulunan üniteler ve ünite bulmaya yarayacak satırlar (içindekiler, "ÜNİTE" geçen satırlar) */
function pdfKaydet(dosya, U) {
  const ipucu = [];
  const re = /ÜN[İI]TE|ünite|Ünite|UNITE|TEMA|Tema|BÖLÜM|İÇİNDEKİLER|İçindekiler|الوحدة|الفهرس|المحتويات/;
  an.sayfaSatir.forEach((S, k) => {
    for (const l of S.satirlar) if (ipucu.length < 80 && re.test(l.t.replace(/[\p{M}\u0640]/gu, "").replace(/\s+/g, " "))) ipucu.push([k + 1, Math.round(l.y0), l.t.trim().slice(0, 90)]);
  });
  const icindekiler = Object.entries(an.A._icindekiler || {}).map(([s, g]) => [+s, g.length, g.slice(0, 12).map((x) => [x.ad.slice(0, 50), x.s])]);
  kaydet("pdf", {
    pdf: dosya.name, boyut: dosya.size, sayfa: an.N, fark: an.A.fark, yon: an.A.yon, bolundu: an.bolundu, yerImi: (an.cikis || []).slice(0, 30).map((o) => [o.title.slice(0, 60), o.page]),
    uniteler: U.map((u) => [u.no, u.bas, u.son, u.ad]), icindekiler, ipucu,
  });
}
function dosyaAl(f) {
  if (!f || calisiyor) return;
  if (!/\.pdf$/i.test(f.name) && f.type !== "application/pdf") {
    $("inceleniyor").hidden = false; $("inceleniyor").querySelector(".donen").hidden = true;
    $("analizDurum").textContent = "Bu dosya PDF değil. Kitabın PDF dosyasını seçin.";
    return;
  }
  pdfAd = f.name.replace(/\.pdf$/i, "");
  analizEt(f);
}

async function analizEt(dosya, yonZorla = null) {
  pdf = dosya; islenmis = null; resimler.clear();
  $("inceleniyor").hidden = false; $("inceleniyor").querySelector(".donen").hidden = false;
  $("analizDurum").textContent = "Kitabınız inceleniyor…";
  if (havuz) havuz.kapat();
  havuz = new Havuz(isciSayisi(pdf.size));
  try {
    an = await analiz(pdf, havuz, () => {}, yonZorla);
  } catch (h) {
    console.error(h);
    kaydet("hata", { yer: "pdf", pdf: dosya.name, boyut: dosya.size, mesaj: String(h && h.message).slice(0, 400) });
    $("inceleniyor").querySelector(".donen").hidden = true;
    $("analizDurum").textContent = "Bu PDF açılamadı. Dosya bozuk ya da parolalı olabilir.";
    return;
  }
  $("inceleniyor").hidden = true;
  const A = an.A;
  if (!yonZorla) { $("ad").value = temizAd(pdfAd); $("alt").value = ""; }
  document.querySelector(`input[name=yon][value=${A.yon}]`).checked = true;
  $("bir").value = A.fark + 1;
  $("kapakResim").src = await kucukResim(1, 600);
  ozetYaz();
  const bulunan = an.uniteOner($("ad").value).filter((u) => u.no > 0);
  uniteleriYaz(bulunan);
  pdfKaydet(dosya, bulunan);
  birResim();
  paketSecenekleri(true);
  adim(2);
}

function temizAd(s) {
  return s.replace(/[_]+/g, " ").replace(/\s*\d{6,}\s*$/, "").replace(/[\s_-]+(19|20)\d\d\s*$/, "").replace(/(\p{L})(\d)/u, "$1 $2").replace(/\s+/g, " ").trim() || "Kitap";
}
function ozetYaz() {
  const A = an.A;
  $("kitapOzet").innerHTML = "";
  const b = document.createElement("b"); b.textContent = $("ad").value || "Kitap";
  $("kitapOzet").append(b, `${sayi(an.N)} sayfa · ${A.yon === "rtl" ? "Arapça" : "Türkçe"}`);
}

/* ------------------------------------------------------------ 2. kontrol */
function uniteleriYaz(L) {
  $("uniteler").innerHTML = "";
  L.filter((u) => u.no > 0).forEach((u) => uniteSatiri(u));
  if (!$("uniteler").children.length) {
    const li = document.createElement("li"); li.className = "ince bos"; li.textContent = "Ünite bulunamadı. Kitap tek parça hazırlanır; isterseniz ünite ekleyin.";
    $("uniteler").appendChild(li);
  }
}
function uniteSatiri(u) {
  $("uniteler").querySelector(".bos")?.remove();
  const li = document.createElement("li"); li.className = "unite";
  li.innerHTML = `<img alt="">
    <div class="ad-g"><span class="no"></span><input type="text" class="uAd" aria-label="Ünite adı"></div>
    <div class="sayfa">Sayfa <input type="number" class="uBas" min="1" aria-label="İlk sayfa"> – <input type="number" class="uSon" min="1" aria-label="Son sayfa"></div>
    <button class="sil" type="button" title="Üniteyi sil" aria-label="Üniteyi sil">×</button>`;
  li.querySelector(".uAd").value = u.ad; li.querySelector(".uBas").value = u.bas; li.querySelector(".uSon").value = u.son;
  li.querySelector(".sil").onclick = () => { li.remove(); numaralar(); paketSecenekleri(); };
  li.querySelector(".uBas").addEventListener("change", () => uniteResmi(li));
  $("uniteler").appendChild(li);
  numaralar(); uniteResmi(li);
}
function numaralar() { [...$("uniteler").querySelectorAll(".unite")].forEach((li, k) => (li.querySelector(".no").textContent = `${k + 1}. ünite`)); }
async function uniteResmi(li) {
  const n = +li.querySelector(".uBas").value + farkOku();
  li.querySelector("img").src = await kucukResim(n, 160);
}
function uniteleriOku() {
  return [...$("uniteler").querySelectorAll(".unite")].map((li, k) => ({
    no: k + 1, ad: li.querySelector(".uAd").value.trim() || `${k + 1}. Ünite`,
    bas: +li.querySelector(".uBas").value, son: +li.querySelector(".uSon").value,
  })).filter((u) => u.bas >= 1 && u.son >= u.bas);
}
const farkOku = () => Math.max(0, Math.round(+$("bir").value || 1) - 1);
async function birResim() { $("birResim").src = await kucukResim(farkOku() + 1, 240); }

function ayarlar() {
  const A = an.A;
  A.ad = $("ad").value.trim() || "Kitap";
  A.alt = $("alt").value.trim();
  A.fark = farkOku();
  A.sonBasili = an.N - A.fark;
  A.kimlik = kisaAd(A.ad); A.baslik = A.ad;
  const U = uniteleriOku();
  A.uniteler = U.length ? U : [{ no: 0, ad: A.ad, bas: 1, son: A.sonBasili }];
  return A;
}
const tahminiDosya = (P) => { const n = P.son - P.ilk + 2; return n + Math.ceil(n / 8) + 26; };   /* sayfa + katman grupları (katmanTopla) + çekirdek */
function paketSecenekleri(ilk = false) {
  if (!an) return;
  const A = ayarlar();
  const butun = paketler(A, an.N, { butun: true })[0];
  const uL = paketler(A, an.N, { uniteler: true, kapaktan: $("pKapak").checked });
  const rb = document.querySelector("input[name=paket][value=butun]"), ru = document.querySelector("input[name=paket][value=unite]");
  ru.disabled = !uL.length;
  /* v16 (10.12.2026): DÖGEM paket başına en çok 300 MB; aşan dosya kurulurken kısımlara bölünür */
  $("butunNot").textContent = `Tek zip dosyası · yaklaşık ${sayi(tahminiDosya(butun))} dosya · 300 MB'ı aşarsa kısımlara bölünür`;
  $("butunNot").className = "";
  const bs = (n) => (n <= A.fark ? "kapak" : `s. ${n - A.fark}`);
  $("uniteNot").textContent = uL.length
    ? `${uL.length} ayrı zip dosyası: ` + uL.map((P, k) => `${k + 1}. ${bs(P.ilk)}–${k === uL.length - 1 ? "son" : P.son - A.fark}`).join(" · ")
    : "Önce ünite ekleyin";
  $("uniteNot").className = "";
  if (ilk || (ru.checked && ru.disabled) || (!rb.checked && !ru.checked)) rb.checked = true;
}

/* ------------------------------------------------------------ 3. hazırlama */
async function kur() {
  const A = ayarlar();
  const secim = document.querySelector("input[name=paket]:checked").value;
  let L = secim === "unite" ? paketler(A, an.N, { uniteler: true, kapaktan: $("pKapak").checked }) : paketler(A, an.N, { butun: true });
  if (!L.length) return;
  calisiyor = true; $("kur").disabled = true;
  kaydet("kur", { kitap: A.ad, secim, kapaktan: $("pKapak").checked, malzeme: malzeme ? malzeme.size : 0,
    uniteler: A.uniteler.map((u) => [u.no, u.bas, u.son, u.ad]), paketler: L.map((P) => [P.kimlik + ".zip", P.ilk, P.son, !!P.kapak]) });
  adim(3);
  $("calisiyor").hidden = false; $("sonuclar").innerHTML = ""; $("sonEylem").hidden = true;
  $("kurBaslik").textContent = "Kitabınız hazırlanıyor";
  const cubuk = (v) => ($("cubuk").style.width = Math.round(v * 100) + "%");
  const durum = (s) => ($("kurDurum").textContent = s);
  const t0 = performance.now();
  try {
    const anahtar = JSON.stringify(an.sanal);
    if (!islenmis || islenmisAnahtar !== anahtar) {
      sayfaIzgarasi(an.N);
      cubuk(0);
      islenmis = await isle(an, havuz, (b, N, k, s) => {
        cubuk(0.65 * b / N);
        durum(`Sayfalar hazırlanıyor: ${sayi(b)} / ${sayi(N)}`);
        if (s) sayfaKoy(k, s);
        if (b >= 4) kalanYaz(((performance.now() - t0) / b) * (N - b) * 1.5);
      });
      islenmisAnahtar = anahtar;
      an.baglantilar = islenmis.map((s) => s.baglanti.map((b) => b.url));
    }
    // öğretmenin dosyaları: karekodlarla eşleştir, onay al, pakete koyulacak hale getir
    let malzemeKaynak = null;
    if (malzeme) {
      const K = karekodListesi(islenmis, A);
      $("calisiyor").hidden = true;
      const secim = await eslesmeSor(K);
      $("calisiyor").hidden = false;
      durum("Dosyalarınız hazırlanıyor");
      malzemeKaynak = new Map();
      const kullanilan = new Set(), onbellek = new Map();
      const kapsar = (n) => L.some((P) => (P.ilk - 1 <= n && n <= P.son) || (P.kapak && n === 1));   // hazırlanacak paketlerin sayfaları (çift sayfa için bir önceki de)
      for (const k of K) {
        const y = secim.get(k.id); if (!y || !kapsar(k.n)) continue;
        if (!onbellek.has(y)) onbellek.set(y, await kaynakHazirla(y, malzeme, kullanilan).catch((h) => { console.warn(y, h); return null; }));
        const kz = onbellek.get(y); if (!kz) continue;
        malzemeKaynak.set(k.id, { ...kz, ad: kaynakAdi(k, kz.tur) });
      }
      // öğretmenin PDF'leri sayfa sayfa resme (kitabın içindeki okuyucu için)
      const belgeler = [...new Map([...malzemeKaynak.values()].filter((x) => x.tur === "belge").map((x) => [x.yol, x])).values()];
      if (belgeler.length) {
        const S = await belgeSayfala(belgeler, (i, n) => durum(`Öğretmen PDF'leri hazırlanıyor: ${i} / ${n}`));
        for (const [id, kz] of malzemeKaynak) if (S.has(kz.yol)) malzemeKaynak.set(id, { ...kz, ...S.get(kz.yol) });
      }
    }
    const motor = await motorYukle();
    /* v16: DÖGEM sınırı (300 MB, ~500 dosya): aşan dosya sayfa aralıklarına bölünür */
    {
      const q = new URLSearchParams(location.search);          // deneme: ?sinirDosya=40&sinirMB=5 (test/denetim.mjs)
      const sinir = { b: q.has("sinirMB") ? +q.get("sinirMB") * 1e6 : BOYUT_SINIRI, f: q.has("sinirDosya") ? +q.get("sinirDosya") : DOSYA_SINIRI };
      const L2 = L.flatMap((P) => bol(A, { sayfalar: islenmis, malzeme: malzemeKaynak }, P, motor, sinir));
      if (L2.length > L.length) {
        kaydet("bol", { kitap: A.ad, once: L.length, sonra: L2.length, kisim: L2.map((P) => [P.kimlik, P.ilk, P.son, Math.round((P.tahmin || {}).b / 1e6), (P.tahmin || {}).f]) });
        durum(`DÖGEM'e sığsın diye ${sayi(L2.length)} zip dosyasına bölünüyor`);
      }
      L = L2;
    }
    const tDen = performance.now();
    for (let k = 0; k < L.length; k++) {
      const P = L[k], pay = 0.35 / L.length, bas = 0.65 + k * pay;
      const ek = L.length > 1 ? `${P.baslik}: ` : "";
      durum(ek + "dosya kuruluyor"); cubuk(bas);
      const haber = (s) => {
        const m = s.match(/(\d+)\/(\d+)/);
        durum(ek + (m ? `son denetim: ${m[1]} / ${m[2]} sayfa` : "karekodlar ve içindekiler denetleniyor"));
        if (m) { cubuk(bas + pay * 0.9 * (+m[1] / +m[2])); kalanYaz(((performance.now() - tDen) / (+m[1] + k * +m[2])) * ((L.length - k) * +m[2] - +m[1])); }
      };
      let { F, rapor } = await paketKur(A, { sayfalar: islenmis, malzeme: malzemeKaynak }, P, motor);
      let d = await denetle({ F, rapor, an, havuz, haber });
      // yazı katmanı PDF'ten ayrılan sayfa (ör. renkli yüz işaretleri yola dönmez): o sayfa yalnız resimle kurulur
      const bozuk = d.sayfalar.filter((r) => r.pdf && (r.katman_fark || 0) > 0.3).map((r) => islenmis[r.pdf - 1]);
      if (bozuk.length) {
        for (const s of bozuk) { s.katman = false; s.svg = null; delete s.dosya.zemin2k; }
        durum(ek + "birkaç sayfa onarılıyor");
        ({ F, rapor } = await paketKur(A, { sayfalar: islenmis, malzeme: malzemeKaynak }, P, motor));
        d = await denetle({ F, rapor, an, havuz, haber });
      }
      // sayfa katmanları gruplara (katman/p); etkinlikler olduğu gibi (v16: pak + service worker kalktı)
      const pk = paketle(F, P);
      const Fz = pk.F;
      rapor.dosya = Fz.size; if (pk.paketlenen.length) rapor.paketlenen = pk.paketlenen;
      // öğretmen dosyası olan paket bellekte toplanmaz: kaydederken diske akıtılır
      const akisli = [...Fz.values()].some((v) => !(v instanceof Uint8Array));
      const zip = akisli ? null : zipYap(Fz);
      { let bayt = 0, ogretmen = 0; for (const v of F.values()) { const b = v instanceof Uint8Array ? v.length : (v.size || 0); bayt += b; if (!(v instanceof Uint8Array)) ogretmen++; }
        kaydet("paket", { kitap: A.ad, zip: P.kimlik + ".zip", ilk: P.ilk, son: P.son, kapak: !!P.kapak, dosya: Fz.size, paketsiz: F.size, paketlenen: pk.paketlenen.length, ogretmenDosyasi: ogretmen, boyut: bayt, akisli,
          sure: Math.round((performance.now() - t0) / 1000), sorun: (d.sorun || []).slice(0, 20).map((x) => String(x).slice(0, 160)), karekod: [d.ozet.karekod_dogru, d.ozet.karekod_hatali] }); }
      durum(ek + "önizleme hazırlanıyor");
      await onizlemeYaz(P.kimlik, F);
      sonucKarti(P, rapor, zip, d, A, Fz);
    }
    cubuk(1);
    $("calisiyor").hidden = true;
    $("sonEylem").hidden = false;
  } catch (h) {
    console.error(h);
    kaydet("hata", { yer: "kur", kitap: A.ad, mesaj: String(h && (h.stack || h.message)).slice(0, 800) });
    $("kurBaslik").textContent = "Bir sorun çıktı";
    durum("Kitap hazırlanamadı: " + h.message + ". Sayfayı yenileyip yeniden deneyin.");
    $("sonEylem").hidden = false;
  } finally {
    calisiyor = false; $("kur").disabled = false; $("kalan").textContent = "";
  }
}
function kalanYaz(ms) {
  const dk = Math.round(ms / 60000);
  $("kalan").textContent = ms < 60000 ? "1 dakikadan az kaldı" : `yaklaşık ${dk} dakika kaldı`;
}
function sayfaIzgarasi(N) {
  const g = $("sayfalar"); g.innerHTML = "";
  g.style.setProperty("--oran", String(an.A.en / an.A.boy));
  for (let k = 0; k < N; k++) { const d = document.createElement("div"); d.className = "yer"; g.appendChild(d); }
}
function sayfaKoy(k, s) {
  const yer = $("sayfalar").children[k]; if (!yer || !s.dosya.k) return;
  const im = document.createElement("img"); im.alt = ""; im.src = URL.createObjectURL(new Blob([s.dosya.k], { type: "image/webp" }));
  yer.replaceWith(im);
}

async function onizlemeYaz(kimlik, F) {
  if (!("caches" in window)) return;
  const kok = new URL(`onizleme/${kimlik}/`, location.href).href;
  const k = await caches.open(KASA);
  for (const r of await k.keys()) if (r.url.startsWith(kok)) await k.delete(r);
  const yanit = (ad, v) => new Response(v, { headers: { "Content-Type": TUR[ad.split(".").pop().toLowerCase()] || "application/octet-stream" } });
  await Promise.all([...F].filter(([, v]) => v instanceof Uint8Array).map(([ad, v]) => k.put(kok + ad, yanit(ad, v))));
  for (const [ad, v] of F) {             // öğretmen dosyaları tek tek (bellek şişmesin)
    if (v instanceof Uint8Array) continue;
    await k.put(kok + ad, yanit(ad, v instanceof Tembel ? await v.veri() : v));
  }
}

/* denetim bulgularını öğretmenin anlayacağı dile çevir: [ağır mı, cümle] */
function sade(s, fark) {
  let m;
  const sf = (y) => +y - fark;
  if ((m = s.match(/^yaprak (\d+): (?:zemin\+yazı|sayfa resmi) PDF'ten/))) return [false, `${sf(m[1])}. sayfanın görüntüsü PDF'tekinden biraz farklı. Kitabı açıp bu sayfaya bakın.`];
  if ((m = s.match(/^yaprak (\d+): flipbook s\. (\d+) diyor, sayfada (.+) yazıyor/))) return [false, `${m[2]}. sayfada sayfa numarası tutmuyor (sayfada ${m[3]} yazıyor).`];
  if ((m = s.match(/^yaprak (\d+): düğmenin altındaki karekod/))) return [false, `${sf(m[1])}. sayfadaki bir karekod düğmesi doğrulanamadı.`];
  if ((m = s.match(/^içindekiler '(.+)' → s\. (\d+): başlık/))) return [false, `İçindekilerdeki "${m[1]}" satırı ${m[2]}. sayfaya gidiyor ama başlık orada görünmüyor.`];
  if ((m = s.match(/^içindekiler '(.+)' → s\. (\d+) kitap dışında/))) return [false, `İçindekilerdeki "${m[1]}" satırı bu dosyada olmayan bir sayfaya (${m[2]}) gidiyor.`];
  return [true, "Dosya kurulurken bir aksaklık oldu (" + s + "). Sayfayı yenileyip yeniden deneyin."];
}

function sonucKarti(P, rapor, zip, d, A, F) {
  const o = d.ozet;
  const bul = d.sorun.map((s) => sade(s, rapor.fark));
  const agir = bul.filter((b) => b[0]), hafif = bul.filter((b) => !b[0]);
  const kayip = Object.keys(rapor.okunamayan_karekod || {}).map((y) => +y - rapor.fark);
  if (kayip.length) hafif.push([false, `Şu sayfalarda karekoda benzeyen ama okunamayan bir şey var: ${kayip.join(", ")}. Bakmanızı öneririz.`]);
  { const bayt = zip ? zip.length : [...F.values()].reduce((t, v) => t + boyutu(v), 0);
    if (bayt > 300e6) agir.unshift([true, `Bu zip ${mb(bayt)}; DÖGEM en çok 300 MB kabul ediyor. Bu kısımdaki öğretmen dosyalarından bazılarını çıkarıp yeniden hazırlayın.`]);
    if (F.size > DOSYA_SINIRI + 20) hafif.push([false, `Bu zip'te ${sayi(F.size)} dosya var; DÖGEM 500'den fazla dosyalı paketi kabul etmeyebilir.`]); }
  const tur = agir.length ? "kotu" : hafif.length ? "dikkat" : "iyi";
  const div = document.createElement("article"); div.className = "sonuc " + tur;
  const ikon = tur === "kotu" ? "!" : tur === "dikkat" ? "i" : "";
  div.innerHTML = `<div class="sonuc-ust"><span class="isaret" aria-hidden="true">${ikon || '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'}</span>
      <div><h3></h3><p></p></div></div>
    <ul class="ozet"></ul>
    <div class="liste"></div>
    <div class="eylem"></div>
    <p class="yukle">DÖGEM'e yüklerken zip dosyasını açmayın; olduğu gibi SCORM paketi olarak yükleyin.</p>`;
  div.querySelector("h3").textContent = P.baslik;
  div.querySelector(".sonuc-ust p").textContent = tur === "iyi" ? "Hazır. Bütün denetimlerden geçti." : tur === "dikkat" ? "Hazır. Birkaç yere bakmanızı öneririz." : "Bu dosya henüz yüklenmeye hazır değil.";
  const ozet = [P.kisim ? `${P.kisim[0]}. kısım / ${P.kisim[1]} · ${P.ilk <= A.fark ? "kapak" : "s. " + (P.ilk - A.fark)}${P.son > A.fark && P.son > P.ilk ? "–" + (P.son - A.fark) : ""}` : null, `${sayi(o.sayfa)} sayfa`, `${sayi(o.karekod_dogru)} karekod düğmesi`, o.icindekiler_dogru ? `${sayi(o.icindekiler_dogru)} içindekiler bağlantısı` : null,
    A.uniteler.filter((u) => u.no > 0 && u.son >= P.ilk - A.fark && u.bas <= P.son - A.fark).length ? `${A.uniteler.filter((u) => u.no > 0 && u.son >= P.ilk - A.fark && u.bas <= P.son - A.fark).length} ünite` : null,
    `${sayi(F.size)} dosya` + (rapor.paketlenen ? ` (${rapor.paketlenen.length} etkinlik tek dosyada)` : ""), mb(zip ? zip.length : [...F.values()].reduce((t, v) => t + boyutu(v), 0))].filter(Boolean);
  for (const t of ozet) { const li = document.createElement("li"); li.textContent = t; div.querySelector(".ozet").appendChild(li); }
  for (const [baslik, L] of [["Düzeltilmesi gerekenler", agir], ["Bakmanızı öneririz", hafif]]) {
    if (!L.length) continue;
    const k = document.createElement("div"); k.className = "bakilacak";
    const b = document.createElement("b"); b.textContent = baslik; k.appendChild(b);
    const ul = document.createElement("ul");
    for (const [, t] of L.slice(0, 12)) { const li = document.createElement("li"); li.textContent = t; ul.appendChild(li); }
    if (L.length > 12) { const li = document.createElement("li"); li.textContent = `ve ${L.length - 12} yer daha`; ul.appendChild(li); }
    k.appendChild(ul); div.querySelector(".liste").appendChild(k);
  }
  const e = div.querySelector(".eylem");
  let indir;
  if (zip) {
    indir = document.createElement("a"); indir.className = "dugme ana buyuk"; indir.download = P.kimlik + ".zip";
    indir.href = URL.createObjectURL(new Blob([zip], { type: "application/zip" }));
    indir.textContent = "Zip dosyasını indir";
    indir.addEventListener("click", () => kaydet("kaydet", { zip: P.kimlik + ".zip", yol: "indir", boyut: zip.length }));
  } else {
    indir = document.createElement("button"); indir.type = "button"; indir.className = "dugme ana buyuk";
    indir.textContent = "Zip dosyasını kaydet";
    indir.onclick = () => buyukKaydet(P, F, indir);
  }
  if (agir.length) indir.classList.remove("ana");
  const ac = document.createElement("a"); ac.className = "dugme buyuk"; ac.target = "_blank"; ac.rel = "noopener";
  ac.href = `onizleme/${P.kimlik}/index.html`; ac.textContent = "Kitabı aç ve bak";
  e.append(indir, ac);
  $("sonuclar").appendChild(div);
}

/* büyük paket: tarayıcı "Farklı kaydet" penceresi açar, zip parça parça diske yazılır */
async function buyukKaydet(P, F, btn) {
  if (btn.disabled) return;
  const ad = P.kimlik + ".zip";
  let yaz, kapat;
  try {
    if (window.showSaveFilePicker) {
      const h = await window.showSaveFilePicker({ suggestedName: ad, types: [{ description: "Zip dosyası", accept: { "application/zip": [".zip"] } }] });
      const w = await h.createWritable();
      yaz = (c) => w.write(c); kapat = () => w.close();
    } else {
      const parca = [];
      yaz = async (c) => { parca.push(c); };
      kapat = async () => { const a = document.createElement("a"); a.download = ad; a.href = URL.createObjectURL(new Blob(parca, { type: "application/zip" })); a.click(); };
    }
  } catch (h) { if (h && h.name === "AbortError") return; throw h; }
  btn.disabled = true; calisiyor = true;
  try {
    const t0 = performance.now(); let bayt = 0; const yaz0 = yaz; yaz = (c) => { bayt += c.length || c.size || 0; return yaz0(c); };
    await zipAkit(F, yaz, (p) => (btn.textContent = `Kaydediliyor… %${Math.floor(p * 100)}`));
    await kapat();
    btn.textContent = "Kaydedildi ✓";
    kaydet("kaydet", { zip: ad, yol: window.showSaveFilePicker ? "pencere" : "bellek", boyut: bayt, sure: Math.round((performance.now() - t0) / 1000) });
  } catch (h) {
    console.error(h);
    kaydet("hata", { yer: "kaydet", zip: ad, mesaj: String(h && (h.stack || h.message)).slice(0, 600) });
    btn.disabled = false; btn.textContent = "Kaydedilemedi, yeniden deneyin";
  } finally { calisiyor = false; }
}

/* ------------------------------------------------------------ öğretmen dosyaları */
async function malzemeAl(kaynak) {
  $("malzemeDurum").textContent = "Klasör okunuyor…";
  try {
    const M = await klasorOku(kaynak);
    if (!M.size) throw new Error("boş");
    malzeme = M; secimler = null;
    let t = 0; for (const f of M.values()) t += f.size;
    $("malzemeDurum").textContent = `${sayi(M.size)} dosya · ${mb(t)} · karekodlarla kitap hazırlanırken eşleştirilecek`;
    { const ust = new Map(); for (const y of M.keys()) { const a = y.split("/").slice(0, 2).join("/"); ust.set(a, (ust.get(a) || 0) + 1); }
      kaydet("malzeme", { dosya: M.size, boyut: t, klasorler: [...ust].slice(0, 60), ornek: [...M.keys()].slice(0, 60) }); }
    $("malzeme").classList.add("dolu"); $("malzemeSil").hidden = false; $("malzemeSec").textContent = "Başka klasör";
  } catch (h) {
    console.warn(h);
    kaydet("hata", { yer: "malzeme", mesaj: String(h && h.message).slice(0, 300) });
    $("malzemeDurum").textContent = "Klasör okunamadı. Yeniden deneyin.";
  }
}
function malzemeKaldir() {
  malzeme = null; secimler = null;
  $("malzeme").classList.remove("dolu"); $("malzemeSil").hidden = true; $("malzemeSec").textContent = "Klasör seçin";
  $("malzemeDurum").textContent = "ya da klasörü buraya sürükleyin";
}

const kisaYol = (y) => { const p = y.replace(/\/$/, "").split("/"); return (p.length > 1 ? "…/" + p.slice(-2).join("/") : p[0]) + (y.endsWith("/") ? "/" : ""); };

/* karekod ↔ dosya onay listesi. Öğretmen "Onayla" deyince Map(karekod → yol) döner */
function eslesmeSor(K) {
  return new Promise((bitti) => {
    const { R, aday, boyut, secenek } = eslestir(K, malzeme);
    const sec = new Map(), renk = new Map();
    for (const k of K) {
      const r = R.get(k.id);
      if (secimler && secimler.has(k.id)) { sec.set(k.id, secimler.get(k.id)); renk.set(k.id, secimler.get(k.id) ? "yesil" : "bos"); }
      else { sec.set(k.id, r ? r.dosya : ""); renk.set(k.id, r ? r.guven : "bos"); }
    }
    const liste = $("esListe"); liste.innerHTML = "";
    const satir = new Map();
    for (const k of K) {
      const li = document.createElement("li");
      li.innerHTML = `<span class="nokta" aria-hidden="true"></span><img alt=""><span class="sf"></span><span class="et" dir="auto"></span><select aria-label="Bu karekoda gidecek dosya"></select>`;
      li.querySelector(".sf").textContent = `s. ${k.sayfa}`;
      li.querySelector(".et").textContent = k.etiket || "karekod";
      li.querySelector(".et").title = k.adres;
      const se = li.querySelector("select");
      const L = secenek(k); const cur = sec.get(k.id);
      if (cur && !L.includes(cur)) L.unshift(cur);
      se.append(new Option("İnternet adresinde kalsın", ""));
      for (const y of L) { const o = new Option(kisaYol(y), y); o.title = y; se.append(o); }
      se.value = cur;
      se.onchange = () => { sec.set(k.id, se.value); renk.set(k.id, se.value ? "yesil" : "elle"); boya(k.id); ozet(); };
      liste.appendChild(li); satir.set(k.id, li);
    }
    const boya = (id) => { const li = satir.get(id); li.className = renk.get(id); li.classList.toggle("gizli", $("esSuz").checked && (renk.get(id) === "yesil" || renk.get(id) === "elle")); };
    const bosSorulacak = () => K.filter((k) => !sec.get(k.id) && renk.get(k.id) === "bos" && etiketOku(k.etiket).tur !== "dis");
    function ozet() {
      const say = { yesil: 0, sari: 0, claude: 0, bos: 0 };
      for (const k of K) { const r = renk.get(k.id); if (sec.get(k.id)) say[r === "elle" ? "yesil" : r]++; else say.bos++; }
      $("esOzet").textContent = `${sayi(K.length)} karekod · ${sayi(say.yesil)} eşleşti · ${sayi(say.sari + say.claude)} bakmanızı öneririz · ${sayi(say.bos)} internet adresinde kalacak`;
      let t = 0; const g = new Set(); for (const y of sec.values()) if (y && !g.has(y)) { g.add(y); t += boyut.get(y) || 0; }
      $("esBoyut").textContent = g.size ? `Kitaba ${sayi(g.size)} dosya ya da etkinlik eklenecek (${mb(t)}).` : "Kitaba dosya eklenmeyecek.";
      const b = bosSorulacak();
      $("esClaude").hidden = !b.length;
      $("esClaudeSay").textContent = `Eşleşmeyen ${sayi(b.length)} karekod var.`;
    }
    K.forEach((k) => boya(k.id)); ozet();
    $("esSuz").onchange = () => K.forEach((k) => boya(k.id));
    try { $("esSifre").value = localStorage.getItem("kitapClaudeSifre") || ""; } catch (_) {}
    $("esClaudeDurum").textContent = "";
    $("esSor").onclick = async () => {
      const b = bosSorulacak(); if (!b.length) return;
      const sifre = $("esSifre").value.trim();
      if (!sifre) { $("esClaudeDurum").textContent = "Şifreyi yazın."; $("esSifre").focus(); return; }
      // Claude'a kısa kimlik (k1, k2 …) gider; uzun karekod kimliği (sayfa|adres) yolda kırpılıyordu
      const kisa = new Map(b.map((k, i) => ["k" + (i + 1), k]));
      // yol karşılaştırması: Mac'te Türkçe harf iki biçimde yazılabilir (NFC/NFD), sondaki / ve büyük-küçük harf
      const nrm = (y) => String(y || "").normalize("NFC").trim().replace(/\/+$/, "").toLocaleLowerCase("tr");
      const yolu = new Map(aday.map((y) => [nrm(y), y]));
      const adi = new Map(); for (const y of aday) { const a = nrm(y).split("/").pop(); adi.set(a, adi.has(a) ? null : y); }
      const bul = (d) => yolu.get(nrm(d)) || adi.get(nrm(d).split("/").pop()) || null;
      $("esSor").disabled = true; $("esClaudeDurum").textContent = "Claude dosya adlarına bakıyor (yarım dakika kadar)…";
      try {
        const j = await claudeSor({
          adres: CLAUDE_ADRES, sifre, kitap: an.A.ad, yon: an.A.yon, cihaz, oturum,
          karekodlar: [...kisa].map(([id, k]) => ({ id, sayfa: k.sayfa, etiket: k.etiket, adres: k.adres, aday: secenek(k).slice(0, 3).join(" ; ") })),
          dosyalar: aday,                                    // hepsi: kuralların başka karekoda verdiği dosya da görünsün
        });
        try { localStorage.setItem("kitapClaudeSifre", sifre); } catch (_) {}
        let n = 0; const bulamadi = [];
        for (const e of j.eslesmeler || []) {
          const k = kisa.get(String(e.karekod || "").trim()); if (!k || sec.get(k.id)) continue;
          const y = e.dosya ? bul(e.dosya) : null;
          if (!y) { bulamadi.push(k); satir.get(k.id).title = "Claude: " + (e.neden || "uygun dosya yok"); continue; }
          sec.set(k.id, y); renk.set(k.id, "claude"); n++;
          const li = satir.get(k.id), se = li.querySelector("select");
          li.title = "Claude: " + (e.neden || "");
          if (![...se.options].some((o) => o.value === y)) { const o = new Option(kisaYol(y), y); o.title = y; se.add(o, 1); }
          se.value = y; boya(k.id);
        }
        $("esClaudeDurum").textContent = n
          ? `Claude ${sayi(n)} öneri yaptı (mor işaretli). Lütfen bakın.` + (bulamadi.length ? ` ${sayi(bulamadi.length)} karekod için dosya bulamadı.` : "")
          : "Claude da uygun dosya bulamadı.";
        ozet(); if (!n) $("esClaude").hidden = false;
      } catch (h) {
        if (h.kod !== "sifre") kaydet("claude", { kitap: an.A.ad, hata: h.kod || String(h.message).slice(0, 200), durum: h.durum || 0 });
        $("esClaudeDurum").textContent = h.kod === "sifre" ? "Şifre yanlış." : h.kod === "cok_sik" ? "Çok sık soruldu; bir dakika sonra yeniden deneyin." : h.kod === "kapali" ? "Claude yardımı şu an kapalı." : h.kod === "cok_buyuk" ? "Klasörde çok fazla dosya var; Claude'a sorulamadı." : "Claude'a ulaşılamadı. İnternet bağlantınızı denetleyin.";
      } finally { $("esSor").disabled = false; }
    };
    $("esOnay").onclick = () => {
      const say = {}; for (const k of K) { const r = sec.get(k.id) ? (renk.get(k.id) || "secildi") : "bos"; say[r] = (say[r] || 0) + 1; }
      kaydet("eslesme", { kitap: an.A.ad, karekod: K.length, renk: say,
        secim: K.filter((k) => sec.get(k.id)).slice(0, 400).map((k) => [k.n, (k.etiket || "").slice(0, 40), sec.get(k.id).slice(-120), renk.get(k.id) || ""]) });
      secimler = new Map(sec); $("eslesme").hidden = true; bitti(sec);
    };
    $("kurBaslik").textContent = "Karekodları kontrol edin";
    $("eslesme").hidden = false;
    kucukKarekodlar(K, satir);
  });
}
/* her satıra karekodun ve etiketinin küçük resmi (sayfa resminden kesilir) */
async function kucukKarekodlar(K, satir) {
  const sayfaya = new Map();
  for (const k of K) (sayfaya.get(k.n) || sayfaya.set(k.n, []).get(k.n)).push(k);
  for (const [n, L] of sayfaya) {
    const s = islenmis[n - 1]; if (!s || !s.dosya.sayfa) continue;
    let bm; try { bm = await createImageBitmap(new Blob([s.dosya.sayfa], { type: "image/webp" })); } catch (_) { continue; }
    for (const k of L) {
      const h = k.kutu, W = bm.width, H = bm.height;
      const x0 = Math.max(0, (h.x - h.w * 1.2) / 100 * W), x1 = Math.min(W, (h.x + h.w * 2.2) / 100 * W);
      const y0 = Math.max(0, (h.y - h.h * 0.5) / 100 * H), y1 = Math.min(H, (h.y + h.h * 1.6) / 100 * H);
      const c = document.createElement("canvas"); c.width = 176; c.height = 112;
      const g = c.getContext("2d"), o = Math.min(176 / (x1 - x0), 112 / (y1 - y0));
      g.fillStyle = "#fff"; g.fillRect(0, 0, 176, 112);
      g.drawImage(bm, x0, y0, x1 - x0, y1 - y0, (176 - (x1 - x0) * o) / 2, (112 - (y1 - y0) * o) / 2, (x1 - x0) * o, (y1 - y0) * o);
      satir.get(k.id).querySelector("img").src = c.toDataURL("image/webp", 0.8);
    }
    bm.close();
  }
}

/* ------------------------------------------------------------ olaylar */
const birak = $("birak");
$("dosya").onchange = (e) => { dosyaAl(e.target.files[0]); e.target.value = ""; };
birak.addEventListener("dragover", (e) => { e.preventDefault(); birak.classList.add("ustunde"); });
birak.addEventListener("dragleave", () => birak.classList.remove("ustunde"));
birak.addEventListener("drop", (e) => { e.preventDefault(); birak.classList.remove("ustunde"); dosyaAl(e.dataTransfer.files[0]); });
birak.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("dosya").click(); } });
window.addEventListener("dragover", (e) => e.preventDefault());
window.addEventListener("drop", (e) => { e.preventDefault(); if (!$("ekran1").hidden) dosyaAl(e.dataTransfer.files[0]); });
$("ad").addEventListener("input", () => { ozetYaz(); });
document.querySelectorAll("input[name=yon]").forEach((r) => r.addEventListener("change", () => {
  if (an.bolundu) analizEt(pdf, r.value); else { an.A.yon = r.value; ozetYaz(); }
}));
$("bir").addEventListener("change", () => { birResim(); document.querySelectorAll(".unite").forEach(uniteResmi); paketSecenekleri(); });
$("uniteler").addEventListener("change", () => paketSecenekleri());
$("pKapak").addEventListener("change", () => paketSecenekleri());
$("uniteEkle").onclick = () => {
  const L = uniteleriOku(), s = L[L.length - 1];
  uniteSatiri({ no: L.length + 1, ad: `${L.length + 1}. Ünite`, bas: s ? s.son + 1 : 1, son: an.A.sonBasili });
  paketSecenekleri();
};
$("baskaPdf").onclick = () => { adim(1); $("dosya").click(); };
$("kur").onclick = kur;
$("malzemeSec").onclick = () => $("malzemeKlasor").click();
$("malzemeKlasor").onchange = (e) => { if (e.target.files.length) malzemeAl([...e.target.files]); e.target.value = ""; };
$("malzemeSil").onclick = malzemeKaldir;
{
  const m = $("malzeme");
  m.addEventListener("dragover", (e) => { e.preventDefault(); e.stopPropagation(); m.classList.add("ustunde"); });
  m.addEventListener("dragleave", () => m.classList.remove("ustunde"));
  m.addEventListener("drop", (e) => { e.preventDefault(); e.stopPropagation(); m.classList.remove("ustunde"); malzemeAl(e.dataTransfer.items); });
}
$("geri").onclick = () => adim(2);
$("yeni").onclick = () => location.reload();
window.addEventListener("beforeunload", (e) => { if (calisiyor) { e.preventDefault(); e.returnValue = ""; } });
tarayiciUygun();
