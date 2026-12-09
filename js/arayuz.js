/* Dijital Kitap Hazırlayıcı — arayüz (öğretmen için üç adım: PDF → kontrol → indir) */
import { Havuz, analiz, isle, motorYukle, paketKur, zipYap, paketler, kisaAd, isciSayisi } from "./fabrika.js?v=4";
import { denetle, SINIR } from "./denetim.js?v=4";

const $ = (id) => document.getElementById(id);
const KASA = "dogem-onizleme";
const TUR = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", svg: "image/svg+xml",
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
  let U = an.uniteOner($("ad").value).filter((u) => u.no > 0), parca = false;
  if (!U.length && tahminiDosya({ ilk: 1, son: an.N }) > SINIR) { U = esitParca(); parca = true; }
  uniteleriYaz(U);
  if (parca) {
    const li = document.createElement("li"); li.className = "ince bilgi";
    li.textContent = "Kitapta ünite bulunamadı. DÖGEM sınırına sığsın diye kitap eşit parçalara bölündü; isterseniz sayfaları ünitelere göre düzeltin.";
    $("uniteler").prepend(li);
  }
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
const tahminiDosya = (P) => 4 * (P.son - P.ilk + 2) + 26;
function esitParca() {
  const S = an.A.sonBasili, k = Math.ceil(tahminiDosya({ ilk: 1, son: an.N }) / (SINIR - 30)), adet = Math.ceil(S / k);
  return Array.from({ length: k }, (_, j) => ({ no: j + 1, ad: `${j + 1}. Kısım`, bas: j * adet + 1, son: Math.min(S, (j + 1) * adet) }));
}
function paketSecenekleri(ilk = false) {
  if (!an) return;
  const A = ayarlar();
  const butun = paketler(A, an.N, { butun: true })[0];
  const uL = paketler(A, an.N, { uniteler: true, kapaktan: $("pKapak").checked });
  const bd = tahminiDosya(butun), sigmaz = bd > SINIR;
  const rb = document.querySelector("input[name=paket][value=butun]"), ru = document.querySelector("input[name=paket][value=unite]");
  rb.disabled = sigmaz; ru.disabled = !uL.length;
  $("butunNot").textContent = sigmaz ? `Bu kitap DÖGEM'in dosya sınırını aşar (${sayi(bd)} / ${SINIR}). Üniteleri ayrı hazırlayın.` : `Tek zip dosyası · DÖGEM sınırına uygun`;
  $("butunNot").className = sigmaz ? "kotu" : "";
  const enCok = Math.max(0, ...uL.map(tahminiDosya));
  $("uniteNot").textContent = uL.length ? `${uL.length} ayrı zip dosyası${enCok > SINIR ? " · bazı üniteler sınırı aşıyor" : ""}` : "Önce ünite ekleyin";
  $("uniteNot").className = enCok > SINIR ? "kotu" : "";
  if (ilk || (rb.checked && rb.disabled) || (ru.checked && ru.disabled) || (!rb.checked && !ru.checked)) {
    (sigmaz && uL.length ? ru : rb).checked = true;
  }
}

/* ------------------------------------------------------------ 3. hazırlama */
async function kur() {
  const A = ayarlar();
  const secim = document.querySelector("input[name=paket]:checked").value;
  const L = secim === "unite" ? paketler(A, an.N, { uniteler: true, kapaktan: $("pKapak").checked }) : paketler(A, an.N, { butun: true });
  if (!L.length) return;
  calisiyor = true; $("kur").disabled = true;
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
    const motor = await motorYukle();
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
      let { F, rapor } = await paketKur(A, { sayfalar: islenmis }, P, motor);
      let d = await denetle({ F, rapor, an, havuz, haber });
      // yazı katmanı PDF'ten ayrılan sayfa (ör. renkli yüz işaretleri yola dönmez): o sayfa yalnız resimle kurulur
      const bozuk = d.sayfalar.filter((r) => r.pdf && (r.katman_fark || 0) > 0.3).map((r) => islenmis[r.pdf - 1]);
      if (bozuk.length) {
        for (const s of bozuk) { s.katman = false; s.svg = null; delete s.dosya.zemin2k; }
        durum(ek + "birkaç sayfa onarılıyor");
        ({ F, rapor } = await paketKur(A, { sayfalar: islenmis }, P, motor));
        d = await denetle({ F, rapor, an, havuz, haber });
      }
      const zip = zipYap(F);
      await onizlemeYaz(P.kimlik, F);
      sonucKarti(P, rapor, zip, d, A);
    }
    cubuk(1);
    $("calisiyor").hidden = true;
    $("sonEylem").hidden = false;
  } catch (h) {
    console.error(h);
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
  await Promise.all([...F].map(([ad, v]) => k.put(kok + ad,
    new Response(v, { headers: { "Content-Type": TUR[ad.split(".").pop().toLowerCase()] || "application/octet-stream" } }))));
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
  if (/dosya var, DÖGEM sınırı/.test(s)) return [true, `Dosya sayısı DÖGEM'in sınırını (${SINIR}) aşıyor. Geri dönüp "Her ünite ayrı dosya"yı seçin.`];
  return [true, "Dosya kurulurken bir aksaklık oldu (" + s + "). Sayfayı yenileyip yeniden deneyin."];
}

function sonucKarti(P, rapor, zip, d, A) {
  const o = d.ozet;
  const bul = d.sorun.map((s) => sade(s, rapor.fark));
  const agir = bul.filter((b) => b[0]), hafif = bul.filter((b) => !b[0]);
  const kayip = Object.keys(rapor.okunamayan_karekod || {}).map((y) => +y - rapor.fark);
  if (kayip.length) hafif.push([false, `Şu sayfalarda karekoda benzeyen ama okunamayan bir şey var: ${kayip.join(", ")}. Bakmanızı öneririz.`]);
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
  const ozet = [`${sayi(o.sayfa)} sayfa`, `${sayi(o.karekod_dogru)} karekod düğmesi`, o.icindekiler_dogru ? `${sayi(o.icindekiler_dogru)} içindekiler bağlantısı` : null,
    A.uniteler.filter((u) => u.no > 0 && u.son >= P.ilk - A.fark && u.bas <= P.son - A.fark).length ? `${A.uniteler.filter((u) => u.no > 0 && u.son >= P.ilk - A.fark && u.bas <= P.son - A.fark).length} ünite` : null,
    `${sayi(o.dosya)} dosya (sınır ${SINIR})`, mb(zip.length)].filter(Boolean);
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
  const indir = document.createElement("a"); indir.className = "dugme ana buyuk"; indir.download = P.kimlik + ".zip";
  indir.href = URL.createObjectURL(new Blob([zip], { type: "application/zip" }));
  indir.textContent = "Zip dosyasını indir";
  if (agir.length) indir.classList.remove("ana");
  const ac = document.createElement("a"); ac.className = "dugme buyuk"; ac.target = "_blank"; ac.rel = "noopener";
  ac.href = `onizleme/${P.kimlik}/index.html`; ac.textContent = "Kitabı aç ve bak";
  e.append(indir, ac);
  $("sonuclar").appendChild(div);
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
$("geri").onclick = () => adim(2);
$("yeni").onclick = () => location.reload();
window.addEventListener("beforeunload", (e) => { if (calisiyor) { e.preventDefault(); e.returnValue = ""; } });
tarayiciUygun();
