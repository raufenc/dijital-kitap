// Deneme sunucusu (bağımlılıksız): fabrika sitesini, üretilen zip'leri ve paketleri DÖGEM koşullarıyla sunar.
//   /                    depo kökü (fabrika: index.html)
//   /__liste?kok=YOL     YOL altındaki dosyaların listesi (malzeme klasörünü sayfaya vermek için)
//   PUT /__al/AD         fabrikanın ürettiği zip → cikti/AD
//   /dogem/KİMLİK/       DÖGEM içerik sayfasının aynısı: sandbox="allow-scripts allow-downloads" çerçeve
//   /paket/KİMLİK/...    açılmış paket, dogem.info'nun 10.12.2026'da ölçülen başlıklarıyla
//                        (CSP sandbox, ACAO *, Expose-Headers yok, Range → 206, OPTIONS → ACAO'suz 200,
//                        frame-ancestors yalnız kök index.html'de)
//   /lms/KİMLİK/         sıradan LMS: sandbox'sız çerçeve + SCORM 1.2 API taklidi (window.API)
//   /acik/KİMLİK/...     açılmış paket, sıradan başlıklarla
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const TUR = { html: "text/html; charset=utf-8", htm: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8", json: "application/json", wasm: "application/wasm", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
  webp: "image/webp", gif: "image/gif", mp3: "audio/mpeg", mp4: "video/mp4", pdf: "application/pdf", ttf: "font/ttf", woff: "font/woff", woff2: "font/woff2",
  xml: "application/xml", tsv: "text/plain; charset=utf-8", zip: "application/zip", pak: "application/octet-stream" };
const CSP = "sandbox allow-scripts allow-downloads; base-uri 'none'; default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; " +
  "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data: blob:; connect-src 'self' data: blob:; " +
  "frame-src 'self'; object-src 'none'; form-action 'none'";
// dogem.info (10.12.2026 ölçümü): frame-ancestors 'self' YALNIZ paketin kök index.html'inde; içteki dosyalarda yok
const KOK_EK = "; frame-ancestors 'self'";

const sarmal = (baslik, src, sandbox, ek = "") => `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>${baslik}</title>
<style>body{margin:0;font:14px sans-serif}header{padding:6px 10px;background:#123;color:#fff;height:20px}iframe{display:block;width:100%;height:calc(100vh - 32px);border:0}</style>${ek}</head>
<body><header>${baslik}</header><iframe id="cerceve" src="${src}" title="paket"${sandbox ? ` sandbox="${sandbox}"` : ""} referrerpolicy="no-referrer" allow="fullscreen"></iframe></body></html>`;
const SCORM = `<script>window.__scorm={cagri:[],veri:{"cmi.core.lesson_status":"not attempted","cmi.core.lesson_location":"","cmi.suspend_data":""}};
window.API={LMSInitialize:function(){__scorm.cagri.push("init");return "true"},LMSFinish:function(){__scorm.cagri.push("finish");return "true"},
LMSGetValue:function(k){return __scorm.veri[k]||""},LMSSetValue:function(k,v){__scorm.cagri.push("set "+k);__scorm.veri[k]=String(v);return "true"},
LMSCommit:function(){__scorm.cagri.push("commit");return "true"},LMSGetLastError:function(){return "0"},LMSGetErrorString:function(){return ""},LMSGetDiagnostic:function(){return ""}};</script>`;

function dosyaVer(req, res, yol, dogem, kokSayfa = false) {
  let st; try { st = fs.statSync(yol); } catch { res.writeHead(404); return res.end("yok"); }
  if (st.isDirectory()) return dosyaVer(req, res, path.join(yol, "index.html"), dogem, kokSayfa);
  const bas = { "Content-Type": TUR[path.extname(yol).slice(1).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-store, private" };
  if (dogem) Object.assign(bas, { "Access-Control-Allow-Origin": "*", "Cross-Origin-Resource-Policy": "cross-origin", "Content-Security-Policy": CSP + (kokSayfa ? KOK_EK : ""), "Referrer-Policy": "no-referrer" });
  const r = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
  if (r) {
    const s = r[1] ? +r[1] : st.size - +r[2], t = Math.min(r[1] && r[2] ? +r[2] : st.size - 1, st.size - 1);
    if (!(s >= 0 && s <= t)) { res.writeHead(416, { ...bas, "Content-Range": `bytes */${st.size}` }); return res.end(); }
    res.writeHead(206, { ...bas, "Content-Range": `bytes ${s}-${t}/${st.size}`, "Content-Length": t - s + 1, "Accept-Ranges": "bytes" });
    return fs.createReadStream(yol, { start: s, end: t }).pipe(res);
  }
  res.writeHead(200, { ...bas, "Content-Length": st.size });
  if (req.method === "HEAD") return res.end();
  fs.createReadStream(yol).pipe(res);
}

export function sunucuAc({ kok, cikti, port = 0 }) {
  const guvenli = (taban, alt) => { const y = path.resolve(taban, "." + path.posix.normalize("/" + alt)); return y.startsWith(path.resolve(taban)) ? y : null; };
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, "http://x");
    const p = decodeURIComponent(u.pathname);
    let m;
    if (req.method === "OPTIONS") { res.writeHead(200, { Allow: "GET,HEAD", "Content-Length": 0 }); return res.end(); }   // DÖGEM gibi: ACAO yok
    if (req.method === "PUT" && (m = /^\/__al\/([\w.-]+)$/.exec(p))) {
      fs.mkdirSync(cikti, { recursive: true });
      const w = fs.createWriteStream(path.join(cikti, m[1]));
      req.pipe(w); w.on("finish", () => { res.writeHead(200); res.end("tamam"); });
      return;
    }
    if (p === "/__liste") {
      const taban = guvenli(kok, u.searchParams.get("kok") || ""); const L = [];
      const gez = (d, on) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const y = path.join(d, e.name); e.isDirectory() ? gez(y, on + e.name + "/") : L.push([on + e.name, fs.statSync(y).size]); } };
      gez(taban, ""); res.writeHead(200, { "Content-Type": "application/json" }); return res.end(JSON.stringify(L));
    }
    if ((m = /^\/dogem\/([\w-]+)\/?$/.exec(p))) { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); return res.end(sarmal("DÖGEM benzeri çerçeve", `/paket/${m[1]}/index.html`, "allow-scripts allow-downloads")); }
    if ((m = /^\/lms\/([\w-]+)\/?$/.exec(p))) { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); return res.end(sarmal("Sıradan LMS (SCORM 1.2)", `/acik/${m[1]}/index.html`, "", SCORM)); }
    if ((m = /^\/(paket|acik)\/([\w-]+)\/(.*)$/.exec(p))) { const y = guvenli(path.join(cikti, m[2]), m[3]); return y ? dosyaVer(req, res, y, m[1] === "paket", /^(index\.html)?$/.test(m[3])) : (res.writeHead(403), res.end()); }
    const y = guvenli(kok, p); if (!y) { res.writeHead(403); return res.end(); }
    dosyaVer(req, res, y, false);
  });
  return new Promise((r) => srv.listen(port, "127.0.0.1", () => r({ port: srv.address().port, kapat: () => new Promise((k) => { srv.closeAllConnections?.(); srv.close(k); }) })));
}

if (import.meta.url === `file://${process.argv[1]}`) {          // elle: node test/araclar/sunucu.mjs PORT ÇIKTI_KLASÖRÜ
  const kok = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
  const { port } = await sunucuAc({ kok, cikti: path.resolve(process.argv[3] || "test/cikti"), port: +process.argv[2] || 8230 });
  console.log(`http://127.0.0.1:${port}/  ·  DÖGEM: /dogem/KİMLİK/  ·  LMS: /lms/KİMLİK/`);
}
