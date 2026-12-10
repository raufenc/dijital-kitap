// MİNİ DENEME KİTABI ÜRETİCİSİ (v16, 10.12.2026)
// Telifsiz, küçük bir Arapça/Türkçe kitap PDF'i: kapak, iki ünite (مدخل الوحدة), basılı sayfa numaraları,
// karekodlar (etiketleriyle), bir PDF bağlantısı, aranacak sözcükler. Malzeme klasörü ayrıca (ses, video, belge,
// Storyline'a benzeyen etkinlik). Bir kez üretilir, test/mini/ altına konur; denetim (test/denetim.mjs) bunu kullanır.
//   node test/araclar/mini-kitap.mjs        (ffmpeg gerekir: ses ve video için)
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import * as mupdf from "../../lib/mupdf/mupdf.js";

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MINI = path.join(KOK, "test/mini");
const qrcode = createRequire(import.meta.url)("./qrcode.cjs");
const font = new mupdf.Font("Arakom", fs.readFileSync(path.join(KOK, "motor/ortak/arakom.ttf")));
const EN = 595, BOY = 842;

/* Arapça yazı: PDF'e glif glif konur (şekillendirme yok, çıkarılan metin doğru). Sağdan sola dizilir. */
function yaz(dev, metin, x, y, boy = 16, renk = [0.1, 0.12, 0.2], sag = false) {
  const t = new mupdf.Text();
  const arap = /[؀-ۿ]/.test(metin);
  const harfler = [...metin];
  const gen = (ch) => font.advanceGlyph(font.encodeCharacter(ch.codePointAt(0)), 0) * boy;
  const toplam = harfler.reduce((s, ch) => s + gen(ch), 0);
  let cx = sag || arap ? x - toplam : x;
  const sira = arap ? harfler.slice().reverse() : harfler;
  for (const ch of sira) {
    const gid = font.encodeCharacter(ch.codePointAt(0));
    t.showGlyph(font, [boy, 0, 0, -boy, cx, y], gid, ch.codePointAt(0));
    cx += gen(ch);
  }
  dev.fillText(t, mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, renk, 1);
}
function kare(dev, x, y, w, h, renk) {
  const p = new mupdf.Path(); p.rect(x, y, x + w, y + h);
  dev.fillPath(p, false, mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, renk, 1);
}
function karekod(dev, adres, x, y, olcu = 64) {
  const q = qrcode(0, "M"); q.addData(adres); q.make();
  const n = q.getModuleCount(), m = olcu / (n + 8);
  kare(dev, x, y, olcu, olcu, [1, 1, 1]);
  const p = new mupdf.Path();
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++)
    if (q.isDark(r, c)) p.rect(x + (c + 4) * m, y + (r + 4) * m, x + (c + 5) * m, y + (r + 5) * m);
  dev.fillPath(p, false, mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, [0, 0, 0], 1);
}

/* sayfalar: basılı numara = PDF sayfası − 1 (kapak numarasız) */
const SAYFA = [
  { tur: "kapak" },
  { basili: 1, baslik: "İÇİNDEKİLER", satir: ["1. ÜNİTE  Tanışma ........ 2", "2. ÜNİTE  Meslekler ...... 6"] },
  { basili: 2, unite: "الوحدة الأولى", alt: "مدخل الوحدة", tr: "1. ÜNİTE: TANIŞMA" },
  { basili: 3, ar: ["السلام عليكم يا صديقي", "أنا طالب في المدرسة"], qr: [["صوت 1", "https://deneme.example/kitap/ses/1"]] },
  { basili: 4, ar: ["هذا مهندس في المصنع", "المهندس يعمل كل يوم"], qr: [["فيديو 1", "https://deneme.example/kitap/video/1"]] },
  { basili: 5, ar: ["نشاط الكلمات الجديدة"], qr: [["نشاط 1", "https://deneme.example/kitap/etkinlik/1"]], bag: "https://deneme.example/kitap/baglanti/5" },
  { basili: 6, unite: "الوحدة الثانية", alt: "مدخل الوحدة", tr: "2. ÜNİTE: MESLEKLER" },
  { basili: 7, ar: ["الطبيب في المستشفى"], qr: [["تقييم 1", "https://deneme.example/kitap/olcek/1"]] },
  { basili: 8, ar: ["المعلم في الفصل"], qr: [["موقع الوحدة", "https://www.eba.gov.tr/deneme-unite-2"]] },
  { basili: 9, ar: ["المهندس والطبيب صديقان", "deneme sözcüğü: kalemlik"], qr: [["صوت 2", "https://deneme.example/kitap/ses/2"]] },
];

function kitapYaz() {
  const buf = new mupdf.Buffer();
  const w = new mupdf.DocumentWriter(buf, "pdf", "");
  const bag = [];
  SAYFA.forEach((S, i) => {
    const dev = w.beginPage([0, 0, EN, BOY]);
    kare(dev, 0, 0, EN, BOY, [1, 1, 1]);
    if (S.tur === "kapak") {
      kare(dev, 0, 0, EN, BOY, [0.13, 0.36, 0.55]);
      yaz(dev, "كتاب التجربة", EN - 60, 260, 44, [1, 1, 1]);
      yaz(dev, "DENEME KİTABI", 60, 340, 36, [1, 1, 1]);
      yaz(dev, "Dijital Kitap Hazırlayıcı · denetim için", 60, 380, 16, [0.85, 0.9, 1]);
    } else {
      kare(dev, 0, 0, EN, 6, [0.13, 0.36, 0.55]);
      const nx = S.basili % 2 ? EN - 50 : 40;
      yaz(dev, String(S.basili), nx, BOY - 30, 13, [0.3, 0.3, 0.3]);                    // kenardaki sayfa numarası
      if (S.baslik) { yaz(dev, S.baslik, 60, 110, 26); S.satir.forEach((t, k) => yaz(dev, t, 60, 170 + k * 34, 18)); }
      if (S.unite) {
        kare(dev, 0, 0, EN, BOY, [0.95, 0.97, 1]);
        yaz(dev, S.unite, EN - 60, 220, 40); yaz(dev, S.alt, EN - 60, 290, 30, [0.13, 0.36, 0.55]);
        yaz(dev, S.tr, 60, 360, 22);
        yaz(dev, String(S.basili), S.basili % 2 ? EN - 50 : 40, BOY - 30, 13, [0.3, 0.3, 0.3]);
      }
      (S.ar || []).forEach((t, k) => yaz(dev, t, EN - 60, 140 + k * 40, 22, undefined, true));   // sağa yaslı (Latin satır da)
      (S.qr || []).forEach(([etiket, adres], k) => {
        const y = 420 + k * 120;
        karekod(dev, adres, EN - 150, y, 80);
        yaz(dev, etiket, EN - 160, y + 48, 16, [0.1, 0.12, 0.2], true);
      });
      if (S.bag) { yaz(dev, "Bağlantı: deneme sayfası", 60, 640, 14, [0.1, 0.3, 0.8]); bag.push([i, [56, 624, 260, 646], S.bag]); }
    }
    w.endPage();
  });
  w.close();
  const doc = mupdf.Document.openDocument(buf.asUint8Array(), "application/pdf");
  for (const [i, r, u] of bag) doc.loadPage(i).createLink(r, u);
  return doc.saveToBuffer("garbage=4,compress=yes").asUint8Array();
}

function belgeYaz() {                                                   // öğretmenin 2 sayfalık ölçeği
  const buf = new mupdf.Buffer();
  const w = new mupdf.DocumentWriter(buf, "pdf", "");
  for (let i = 1; i <= 2; i++) {
    const dev = w.beginPage([0, 0, EN, BOY]);
    kare(dev, 0, 0, EN, BOY, [1, 1, 1]);
    yaz(dev, `Değerlendirme ölçeği · sayfa ${i}`, 60, 100, 22);
    yaz(dev, "1. Kelimeleri doğru okudum.  ( )", 60, 160, 16);
    w.endPage();
  }
  w.close();
  return buf.asUint8Array();
}

/* Storyline'a benzeyen etkinlik: index_lms.html → story.html; betik kendini sonradan yükler, XHR ile veri okur,
   localStorage ve üst pencerede LMS arar (gerçek Storyline'ın DÖGEM çerçevesinde takıldığı yerler). */
const ETKINLIK = {
  "index_lms.html": `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Deneme etkinliği</title></head>
<body><script>location.replace("story.html" + location.search);</script></body></html>`,
  "story.html": `<!DOCTYPE html><html lang="ar"><head><meta charset="utf-8"><title>Deneme etkinliği</title>
<link rel="stylesheet" href="story_content/stil.css"></head><body>
<div id="sahne"><h1 id="baslik">…</h1><img id="resim" alt=""><p id="durum">yükleniyor</p></div>
<script src="lms/scormdriver.js"></script>
<script>
  var s = document.createElement("script"); s.src = "story_content/data.js"; document.head.appendChild(s);
</script></body></html>`,
  "story_content/stil.css": `body{font:20px/1.5 system-ui,sans-serif;margin:0;background:#f4f7fb}#sahne{padding:32px;text-align:center}#resim{width:96px;height:96px}`,
  "story_content/data.js": `(function(){
  var x = new XMLHttpRequest(); x.open("GET", "story_content/veri.json"); x.onload = function(){
    var v = JSON.parse(x.responseText); document.getElementById("baslik").textContent = v.baslik;
    document.getElementById("resim").src = "story_content/" + v.resim;
    var kayit = "yok"; try { localStorage.setItem("story_resume", "1"); kayit = localStorage.getItem("story_resume") === "1" ? "var" : "yok"; } catch (e) { kayit = "hata:" + e.name; }
    document.getElementById("durum").textContent = "hazır · kayıt " + kayit + " · LMS " + (window.ScormDriver && ScormDriver.bagli ? (ScormDriver.ic ? "var" : "kitabınki") : "yok");
    document.body.setAttribute("data-hazir", "1");
  }; x.onerror = function(){ document.getElementById("durum").textContent = "veri okunamadı"; }; x.send();
})();`,
  "story_content/veri.json": JSON.stringify({ baslik: "كلمات جديدة", resim: "resim.svg" }),
  "story_content/resim.svg": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><circle cx="48" cy="48" r="40" fill="#2b6cb0"/><path d="M30 50l12 12 24-28" stroke="#fff" stroke-width="8" fill="none"/></svg>`,
  // Storyline'ın scormdriver.js'i gibi: önce üst pencerelerde try'sız arar (DÖGEM'de üste dokunmak hata atar), sonra kendinde
  "lms/scormdriver.js": `var ScormDriver = (function(){ function tara(w){ var n = 0; while ((w.API == null) && w.parent != null && w.parent != w && n < 500) { n++; w = w.parent; } return w.API; }
  var api = null; if (window.parent != null && window.parent != window) api = tara(window.parent);
  if (!api) api = window.API; if (api) api.LMSInitialize(""); return { bagli: !!api, ic: api === window.API }; })();`,
  "imsmanifest.xml": `<?xml version="1.0"?><manifest identifier="deneme"><resources><resource identifier="r1" type="webcontent" href="index_lms.html"/></resources></manifest>`,
};

function malzemeYaz(kok) {
  fs.rmSync(kok, { recursive: true, force: true });
  const ff = process.env.FFMPEG || "ffmpeg";
  const yaz1 = (y, v) => { const t = path.join(kok, y); fs.mkdirSync(path.dirname(t), { recursive: true }); fs.writeFileSync(t, v); };
  const ses = (y, hz) => { const t = path.join(kok, y); fs.mkdirSync(path.dirname(t), { recursive: true });
    execFileSync(ff, ["-loglevel", "error", "-y", "-f", "lavfi", "-i", `sine=frequency=${hz}:duration=2`, "-ac", "1", "-b:a", "32k", t]); };
  ses("05_sesler/DENEME_S003_SES01.mp3", 440);
  ses("05_sesler/DENEME_S009_SES02.mp3", 660);
  { const t = path.join(kok, "14_videolar/deneme_s004_a01.mp4"); fs.mkdirSync(path.dirname(t), { recursive: true });
    execFileSync(ff, ["-loglevel", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=320x180:rate=12:duration=2", "-f", "lavfi", "-i", "sine=frequency=550:duration=2",
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "36", "-c:a", "aac", "-b:a", "32k", "-shortest", "-movflags", "+faststart", t]); }
  for (const [ad, v] of Object.entries(ETKINLIK)) yaz1("10_e_icerikler/deneme_s005_e1_kelimeler/" + ad, v);
  yaz1("08_olcekler/Deneme_U2_Syf7_Olcek.pdf", belgeYaz());
}

fs.mkdirSync(MINI, { recursive: true });
const pdf = kitapYaz();
fs.writeFileSync(path.join(MINI, "kitap.pdf"), pdf);
malzemeYaz(path.join(MINI, "malzeme"));
console.log("mini kitap:", (pdf.length / 1e3).toFixed(0), "KB ·", SAYFA.length, "sayfa · malzeme test/mini/malzeme");
