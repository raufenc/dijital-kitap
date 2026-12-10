/* DÖGEM Flipbook Fabrikası — sayfa işçisi (Web Worker).
   M1'deki fabrika.py'nin sayfa_isle() karşılığı: aynı MuPDF motoru (mupdf.js), aynı karekod okuyucu (zxing).
   Bir sanal sayfa = PDF'te bir sayfa + isteğe bağlı kırpma (açılım kapağın ön ya da arka yarısı).
   Çıktı: sayfa resmi 1152, küçük 240, (kapak 300), 2K zemin, yazı SVG'si (ham), karekodlar, bağlantılar, harf sayıları. */
import * as mupdf from "../lib/mupdf/mupdf.js";
import { readBarcodes, prepareZXingModule } from "../lib/zxing/es/reader/index.js";

prepareZXingModule({
  overrides: { locateFile: (yol, onek) => (yol.endsWith(".wasm") ? new URL("../lib/zxing/zxing_reader.wasm", import.meta.url).href : onek + yol) },
});

const BELGE_EN = 1400, SAYFA_EN = 1152, ZEMIN2K_EN = 2048, KUCUK_EN = 240, KAPAK_EN = 300, KALITE = 0.8;
let doc = null;

function cizimMatrisi(kirp, olcek) {
  return mupdf.Matrix.concat(mupdf.Matrix.translate(-kirp[0], -kirp[1]), mupdf.Matrix.scale(olcek, olcek));
}

/* sayfayı (kırpılmış) beyaz zemine çiz → RGBA ImageData */
function ciz(sf, kirp, en) {
  const W = kirp[2] - kirp[0], H = kirp[3] - kirp[1];
  // MuPDF / PyMuPDF gibi yuvarla (fz_round_rect): kenar yukarı; M1 çıktısıyla aynı boy
  const s = en / W, w = Math.ceil(W * s - 0.001), h = Math.ceil(H * s - 0.001);
  const pm = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, w, h], false);
  pm.clear(255);
  const dev = new mupdf.DrawDevice(mupdf.Matrix.identity, pm);
  sf.run(dev, cizimMatrisi(kirp, s));
  dev.close();
  const rgb = pm.getPixels(), n = pm.getNumberOfComponents(), adim = pm.getStride();
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    let k = y * adim, t = y * w * 4;
    for (let x = 0; x < w; x++, k += n, t += 4) { rgba[t] = rgb[k]; rgba[t + 1] = rgb[k + 1]; rgba[t + 2] = rgb[k + 2]; rgba[t + 3] = 255; }
  }
  dev.destroy?.(); pm.destroy?.();
  return new ImageData(rgba, w, h);
}

async function webp(kaynak, en) {
  const h = Math.round(kaynak.height * en / kaynak.width);
  const c = new OffscreenCanvas(en, h), g = c.getContext("2d");
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
  if (kaynak instanceof ImageData) {
    if (kaynak.width === en) g.putImageData(kaynak, 0, 0);
    else g.drawImage(await createImageBitmap(kaynak), 0, 0, en, h);
  } else g.drawImage(kaynak, 0, 0, en, h);
  const b = await c.convertToBlob({ type: "image/webp", quality: KALITE });
  if (b.type !== "image/webp") throw new Error("Bu tarayıcı WebP üretemiyor. Lütfen Chrome ya da Edge kullanın.");
  return new Uint8Array(await b.arrayBuffer());
}

/* boş sayfa: 240 px'e küçültülmüş sayfanın en koyu noktası bile açık (fabrika.py bos_sayfa) */
function bosMu(tam) {
  const w = KUCUK_EN, h = Math.round(tam.height * w / tam.width);
  const c = new OffscreenCanvas(tam.width, tam.height); c.getContext("2d").putImageData(tam, 0, 0);
  const k = new OffscreenCanvas(w, h), g = k.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(c, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data; let en = 255;
  for (let i = 0; i < d.length; i += 4) { const L = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; if (L < en) en = L; }
  return en > 235;
}

/* tek sayfalık kopya + bütün sayfayı kaplayan redaksiyon (PyMuPDF tek_sayfa + apply_redactions) */
function redakteSayfa(i, resim, cizgi, yazi) {
  const t = new mupdf.PDFDocument();
  t.graftPage(-1, doc, i);
  const p = t.loadPage(0);
  const a = p.createAnnotation("Redact");
  a.setRect(p.getBounds());
  p.applyRedactions(false, resim, cizgi, yazi);
  return [t, p];
}

function svgYaz(sf, kirp) {
  const W = kirp[2] - kirp[0], H = kirp[3] - kirp[1];
  const buf = new mupdf.Buffer();
  const yz = new mupdf.DocumentWriter(buf, "svg", "text=path");
  const dev = yz.beginPage([0, 0, W, H]);
  sf.run(dev, cizimMatrisi(kirp, 1));
  yz.endPage(); yz.close();
  return buf.asString();
}

async function karekod(img, kayip) {
  try {
    const r = await readBarcodes(img, { formats: ["QRCode"], tryHarder: true, maxNumberOfSymbols: 16, returnErrors: true });
    if (kayip) {   // yeri bulunup okunamayan karekod: kare ve karekod boyunda olanlar (süs desenleri sayılmasın)
      const kutu = (b) => { const P = b.position, xs = [P.topLeft.x, P.topRight.x, P.bottomRight.x, P.bottomLeft.x], ys = [P.topLeft.y, P.topRight.y, P.bottomRight.y, P.bottomLeft.y];
        return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]; };
      const iyi = r.filter((b) => b.isValid && b.text).map(kutu);
      kayip.ham = r.length - iyi.length;
      kayip.n = r.filter((b) => !b.isValid || !b.text).map(kutu).filter(([x, y, w, h]) =>
        w > 0.04 * img.width && w < 0.35 * img.width && h / w > 0.85 && h / w < 1.18 &&
        !iyi.some(([X, Y, W, H]) => x + w / 2 > X && x + w / 2 < X + W && y + h / 2 > Y && y + h / 2 < Y + H)).length;
    }
    return r.filter((b) => b.isValid && b.text).map((b) => {
      const P = b.position, xs = [P.topLeft.x, P.topRight.x, P.bottomRight.x, P.bottomLeft.x], ys = [P.topLeft.y, P.topRight.y, P.bottomRight.y, P.bottomLeft.y];
      const x0 = Math.min(...xs), y0 = Math.min(...ys);
      return { url: b.text, x: x0 / img.width * 100, y: y0 / img.height * 100,
               w: (Math.max(...xs) - x0) / img.width * 100, h: (Math.max(...ys) - y0) / img.height * 100 };
    });
  } catch (e) { return []; }
}

/* yazı satırları (kırpmaya göre, pt) — sayfa numarası, içindekiler ve yön için */
function satirlar(sf, kirp) {
  const j = JSON.parse(sf.toStructuredText("preserve-whitespace").asJSON());
  const L = [];
  for (const b of j.blocks || []) for (const l of b.lines || []) {
    const x = l.bbox.x - kirp[0], y = l.bbox.y - kirp[1];
    if (x + l.bbox.w < 0 || x > kirp[2] - kirp[0]) continue;     // kırpmanın dışında
    L.push({ x0: x, y0: y, x1: x + l.bbox.w, y1: y + l.bbox.h, t: l.text });
  }
  return L;
}

async function sayfaIsle(g) {
  const { i, kirp, kapak } = g;
  const sf = doc.loadPage(i);
  const W = kirp[2] - kirp[0], H = kirp[3] - kirp[1];
  const sonuc = { i, kirp, dosya: {} };
  const tam = ciz(sf, kirp, ZEMIN2K_EN);
  sonuc.dosya.sayfa = await webp(ciz(sf, kirp, SAYFA_EN), SAYFA_EN);   // doğrudan 1152'de çiz: küçültme bulanıklığı yok
  sonuc.dosya.k = await webp(tam, KUCUK_EN);
  if (kapak) sonuc.dosya.kapak = await webp(tam, KAPAK_EN);
  const kayip = { n: 0, ham: 0 };
  sonuc.qr = await karekod(tam, kayip);
  {
    // küçük karekodlar (içindekiler sayfasındaki ders kodları gibi) 2048'de okunamaz: her sayfa 4096'da bir daha okunur
    const k2 = { n: 0, ham: 0 };
    const ek = await karekod(ciz(sf, kirp, 4096), k2);
    for (const q of ek) {
      const cx = q.x + q.w / 2, cy = q.y + q.h / 2;
      if (!sonuc.qr.some((o) => o.x <= cx && cx <= o.x + o.w && o.y <= cy && cy <= o.y + o.h)) sonuc.qr.push(q);
    }
    kayip.n = Math.min(kayip.n, k2.n);
  }
  sonuc.qrKayip = kayip.n;
  sonuc.bos = bosMu(tam);
  sonuc.baglanti = [];
  for (const L of sf.getLinks()) {
    const u = L.getURI();
    if (!u || !L.isExternal()) continue;
    const r = L.getBounds(), x0 = r[0] - kirp[0], y0 = r[1] - kirp[1];
    if (x0 + (r[2] - r[0]) < 0 || x0 > W) continue;
    sonuc.baglanti.push({ url: u, x: x0 / W * 100, y: y0 / H * 100, w: (r[2] - r[0]) / W * 100, h: (r[3] - r[1]) / H * 100 });
  }
  const sat = satirlar(sf, kirp);
  const yazi = sat.map((s) => s.t).join(" ");
  sonuc.ar = (yazi.match(/[؀-ۿ]/g) || []).length;
  sonuc.lat = (yazi.match(/[A-Za-zÀ-ɏ]/g) || []).length;
  sonuc.satirlar = sat;
  sonuc.olcu = [W, H];
  // net yazı katmanı: resim ve çizgiler silinmiş sayfanın SVG'si (glifler yol)
  {
    const [t, p] = redakteSayfa(i, mupdf.PDFPage.REDACT_IMAGE_REMOVE, mupdf.PDFPage.REDACT_LINE_ART_REMOVE_IF_TOUCHED, mupdf.PDFPage.REDACT_TEXT_NONE);
    sonuc.svg = svgYaz(p, kirp);
    p.destroy?.(); t.destroy?.();
  }
  if (/<use[^>]+#font_/.test(sonuc.svg)) {
    const [t, p] = redakteSayfa(i, mupdf.PDFPage.REDACT_IMAGE_NONE, mupdf.PDFPage.REDACT_LINE_ART_NONE, mupdf.PDFPage.REDACT_TEXT_REMOVE);
    sonuc.dosya.zemin2k = await webp(ciz(p, kirp, ZEMIN2K_EN), ZEMIN2K_EN);
    p.destroy?.(); t.destroy?.();
  } else sonuc.svg = null;
  sf.destroy?.();
  return sonuc;
}

/* denetim için: yazı katmanı SVG'sini MuPDF'le şeffaf zemine çiz (dogrula.py gibi) → RGBA ImageData */
function svgCiz(bayt, en) {
  const d = mupdf.Document.openDocument(bayt, "image/svg+xml");
  const sf = d.loadPage(0), b = sf.getBounds();
  const W = b[2] - b[0], H = b[3] - b[1], s = en / W;
  const w = Math.ceil(W * s - 0.001), h = Math.ceil(H * s - 0.001);
  const pm = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, w, h], true);
  pm.clear();
  const dev = new mupdf.DrawDevice(mupdf.Matrix.identity, pm);
  sf.run(dev, mupdf.Matrix.concat(mupdf.Matrix.translate(-b[0], -b[1]), mupdf.Matrix.scale(s, s)));
  dev.close();
  const p = pm.getPixels(), n = pm.getNumberOfComponents(), adim = pm.getStride();
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    let k = y * adim, t = y * w * 4;
    for (let x = 0; x < w; x++, k += n, t += 4) {
      const a = p[k + 3];
      if (a) { rgba[t] = p[k] * 255 / a; rgba[t + 1] = p[k + 1] * 255 / a; rgba[t + 2] = p[k + 2] * 255 / a; rgba[t + 3] = a; }
    }
  }
  dev.destroy?.(); pm.destroy?.(); sf.destroy?.(); d.destroy?.();
  return new ImageData(rgba, w, h);
}

/* denetim için: PDF sayfasını (kırpılmış) istenen enle çiz */
function asilCiz(g) { const sf = doc.loadPage(g.i); const im = ciz(sf, g.kirp, g.en); sf.destroy?.(); return im; }

onmessage = async (e) => {
  const { tur, no } = e.data;
  try {
    if (tur === "ac") {
      // PDF dosya (Blob) olarak gelir: her işçi kendisi okur, ana sayfada kopya tutulmaz
      const veri = e.data.pdf instanceof Blob ? new Uint8Array(await e.data.pdf.arrayBuffer()) : e.data.pdf;
      if (doc) { doc.destroy?.(); doc = null; }
      doc = mupdf.Document.openDocument(veri, "application/pdf");
      const N = doc.countPages(), sayfalar = [];
      if (e.data.ozet) {
        // v16: PageLabels yoksa mupdf "1, 2, 3…" uydurur; o zaman etiket boş kalır, fark kenardaki numaradan bulunur
        let etiketli = false;
        try { const k = doc.getTrailer().get("Root").get("PageLabels"); etiketli = !!k && !k.isNull(); } catch (h) { etiketli = false; }
        for (let i = 0; i < N; i++) {
          const sf = doc.loadPage(i), b = sf.getBounds();
          sayfalar.push({ olcu: [b[2] - b[0], b[3] - b[1]], kok: [b[0], b[1]], etiket: etiketli && sf.getLabel ? sf.getLabel() : "" });
          sf.destroy?.();
        }
      }
      let cikis = [];
      try {
        const o = doc.loadOutline() || [];
        cikis = o.map((x) => ({ title: x.title || "", page: typeof x.page === "number" ? x.page : (x.uri ? doc.resolveLink(x.uri) : -1) }));
      } catch (h) { cikis = []; }
      postMessage({ no, tamam: true, N, sayfalar, cikis });
    } else if (tur === "satir") {
      const sf = doc.loadPage(e.data.i); const r = satirlar(sf, e.data.kirp); sf.destroy?.();
      postMessage({ no, tamam: true, sonuc: r });
    } else if (tur === "sayfa") {
      const r = await sayfaIsle(e.data.gorev);
      const aktar = Object.values(r.dosya).map((d) => d.buffer);
      postMessage({ no, tamam: true, sonuc: r }, aktar);
    } else if (tur === "asil") {
      const im = asilCiz(e.data.gorev);
      postMessage({ no, tamam: true, sonuc: im }, [im.data.buffer]);
    } else if (tur === "svg") {
      const im = svgCiz(e.data.bayt, e.data.en);
      postMessage({ no, tamam: true, sonuc: im }, [im.data.buffer]);
    } else if (tur === "belge") {
      /* öğretmenin PDF'i: her sayfa BELGE_EN px enli WebP (kitabın okuyucusu sayfa sayfa gösterir; tabletin PDF göstericisi gerekmez) */
      const veri = new Uint8Array(await e.data.pdf.arrayBuffer());
      const bd = mupdf.Document.openDocument(veri, "application/pdf");
      const N = Math.min(bd.countPages(), 400), sayfa = [];
      for (let i = 0; i < N; i++) {
        const sf = bd.loadPage(i), r = sf.getBounds();
        const im = ciz(sf, r, BELGE_EN);
        sayfa.push({ veri: await webp(im, BELGE_EN), w: im.width, h: im.height });
        sf.destroy?.();
      }
      bd.destroy?.();
      postMessage({ no, tamam: true, sonuc: { N, sayfa } }, sayfa.map((x) => x.veri.buffer));
    } else if (tur === "qr") {
      postMessage({ no, tamam: true, sonuc: await karekod(e.data.img) });
    }
  } catch (h) {
    postMessage({ no, hata: String(h && h.stack || h) });
  }
};
postMessage({ hazir: true });
