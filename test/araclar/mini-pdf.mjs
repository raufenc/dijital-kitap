// Mini deneme kitabı: büyük PDF'ten seçilen sayfaları yeni bir PDF'e kopyalar (mupdf.js, bağımlılıksız).
// node test/araclar/mini-pdf.mjs <kaynak.pdf> <çıktı.pdf> 1,11-20
import fs from "node:fs";
import * as mupdf from "../../lib/mupdf/mupdf.js";
const [kaynak, cikti, aralik] = process.argv.slice(2);
const src = mupdf.Document.openDocument(fs.readFileSync(kaynak), "application/pdf");
const out = new mupdf.PDFDocument();
const sayfalar = aralik.split(",").flatMap((p) => { const [a, b] = p.split("-").map(Number); return Array.from({ length: (b || a) - a + 1 }, (_, i) => a + i); });
for (const n of sayfalar) out.graftPage(-1, src, n - 1);
const buf = out.saveToBuffer("garbage=4,compress=yes").asUint8Array();
fs.writeFileSync(cikti, buf);
console.log(sayfalar.length, "sayfa,", (buf.length / 1e6).toFixed(1), "MB");
