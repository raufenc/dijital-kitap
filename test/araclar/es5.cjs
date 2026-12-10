// ES5 denetimi: eski akıllı tahtaların tarayıcısı (Chrome 49 vb.) için motor dosyaları ES5 olmalı.
// node --expose-internals test/araclar/es5.cjs dosya.js ...   → JSON: [{dosya, es5, hata}]
const acorn = require("internal/deps/acorn/acorn/dist/acorn");
const fs = require("fs");
const sonuc = [];
for (const f of process.argv.slice(2)) {
  const src = fs.readFileSync(f, "utf8");
  try { acorn.parse(src, { ecmaVersion: 5, sourceType: "script", allowReturnOutsideFunction: true }); sonuc.push({ dosya: f, es5: true }); }
  catch (e) { sonuc.push({ dosya: f, es5: false, hata: e.message + " · " + JSON.stringify(src.slice(Math.max(0, e.pos - 40), e.pos + 30)) }); }
}
process.stdout.write(JSON.stringify(sonuc));
