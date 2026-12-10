// TESLİM DENETİMİ (v16, 10.12.2026) — tek komut:  node --expose-internals test/denetim.mjs
// Mini deneme kitabını (test/mini) fabrikada öğretmenin yolundan kurar, zip'i alır, açar ve denetler:
//   1. fabrika: PDF + malzeme klasörü → eşleştirme onayı → zip (bir kez bütün, bir kez de bölünerek)
//   2. paket: dosya sayısı ≤ 480, boyut ≤ 300 MB, imsmanifest, motor JS'si ES5 (eski akıllı tahtalar)
//   3. DÖGEM çerçevesi (sandbox, CSP, Range): açılış hatasız, net katman, gezinme, kalem, arama,
//      ses, video, etkinlik, belge okuyucu, EBA paneli, tanı paneli
//   4. sıradan LMS (SCORM 1.2 API'li): açılış, kayıt, konum yazımı
// Biri bile düşerse çıkış kodu 1. Ayrıntı test/cikti/rapor.json'da, ekran görüntüleri test/cikti/*.png.
// Ortam: CHROME_YOLU (yoksa bilinen yerler), Node 22+.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromeAc, bekle } from "./araclar/cdp.mjs";
import { sunucuAc } from "./araclar/sunucu.mjs";

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CIKTI = path.join(KOK, "test/cikti");
const SINIR = { dosya: 480, bayt: 300e6 };
fs.rmSync(CIKTI, { recursive: true, force: true }); fs.mkdirSync(CIKTI, { recursive: true });

const sonuc = [];
const yaz = (ad, tamam, ayrinti = "") => { sonuc.push({ ad, tamam: !!tamam, ayrinti }); console.log(`${tamam ? "  ✓" : "  ✗"} ${ad}${ayrinti ? " — " + ayrinti : ""}`); };
const bolum = (t) => console.log("\n■ " + t);

/* ---------------------------------------------------------------- 1. fabrika */
// sayfada çalışır: PDF'i bırakır, klasörü verir, kurar, eşleşmeyi onaylar, zip'leri sunucuya yollar
const FABRIKA = async (paketSecimi) => {
  const $ = (id) => document.getElementById(id), bekle = (ms) => new Promise((r) => setTimeout(r, ms));
  const goster = (el) => el && !el.hidden && el.offsetParent !== null;
  const b = await (await fetch("test/mini/kitap.pdf")).blob();
  const dt = new DataTransfer(); dt.items.add(new File([b], "Deneme Kitabi.pdf", { type: "application/pdf" }));
  $("birak").dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }));
  for (let i = 0; i < 120 && $("ekran2").hidden; i++) await bekle(500);
  if ($("ekran2").hidden) return { hata: "PDF incelenemedi: " + $("analizDurum").textContent };
  const uniteler = [...document.querySelectorAll(".unite")].map((li) => [li.querySelector(".uAd").value, li.querySelector(".uBas").value, li.querySelector(".uSon").value]);
  // öğretmenin klasörü: sürükle-bırak girişleri (webkitGetAsEntry) taklit edilir
  const L = await (await fetch("__liste?kok=test/mini/malzeme")).json();
  const kok = { isFile: false, isDirectory: true, name: "malzeme", cocuk: new Map() };
  for (const [y] of L) {
    const p = y.split("/"); let d = kok;
    for (const a of p.slice(0, -1)) { if (!d.cocuk.has(a)) d.cocuk.set(a, { isFile: false, isDirectory: true, name: a, cocuk: new Map() }); d = d.cocuk.get(a); }
    const f = new File([await (await fetch("test/mini/malzeme/" + p.map(encodeURIComponent).join("/"))).blob()], p[p.length - 1]);
    d.cocuk.set(p[p.length - 1], { isFile: true, isDirectory: false, name: p[p.length - 1], file: (ok) => ok(f) });
  }
  const giris = (d) => { if (d.isFile) return d; d.createReader = () => { let bitti = false; return { readEntries: (ok) => ok(bitti ? [] : (bitti = true, [...d.cocuk.values()].map(giris))) }; }; return d; };
  giris(kok);
  const ev = new Event("drop", { bubbles: true, cancelable: true });
  Object.defineProperty(ev, "dataTransfer", { value: { items: [{ webkitGetAsEntry: () => kok }] } });
  $("malzeme").dispatchEvent(ev);
  for (let i = 0; i < 40 && /okunuyor/.test($("malzemeDurum").textContent); i++) await bekle(250);
  const malzemeDurum = $("malzemeDurum").textContent;
  const r = document.querySelector(`input[name=paket][value=${paketSecimi}]`); if (r.disabled) return { hata: paketSecimi + " seçilemiyor", uniteler };
  r.click();
  $("kur").click();
  let eslesme = null;
  for (let i = 0; i < 600 && $("sonEylem").hidden; i++) {
    await bekle(500);
    if (goster($("esOnay"))) {
      eslesme = [...document.querySelectorAll("#eslesme li, .eslesme li, [data-karekod]")].map((li) => li.textContent.replace(/\s+/g, " ").trim().slice(0, 140));
      $("esOnay").click();
    }
  }
  if ($("sonEylem").hidden) return { hata: "kurulum bitmedi: " + $("kurDurum").textContent, uniteler };
  // zip'leri sunucuya gönder
  window.showSaveFilePicker = async ({ suggestedName }) => {
    const parca = [];
    return { createWritable: async () => ({ write: async (c) => { parca.push(c instanceof Blob ? c : c.slice()); },
      close: async () => { await fetch("__al/" + suggestedName, { method: "PUT", body: new Blob(parca) }); } }) };
  };
  const kartlar = [];
  for (const k of document.querySelectorAll("#sonuclar .sonuc")) {
    const kimlik = (k.querySelector('a[href*="onizleme/"]').getAttribute("href").match(/onizleme\/([^/]+)\//) || [])[1];
    const d = k.querySelector(".eylem").firstElementChild;
    if (d.tagName === "A") await fetch("__al/" + kimlik + ".zip", { method: "PUT", body: await (await fetch(d.href)).blob() });
    else { d.click(); for (let i = 0; i < 240 && !/Kaydedildi/.test(d.textContent); i++) await bekle(250); }
    kartlar.push({ kimlik, tur: k.className, baslik: k.querySelector("h3").textContent, durum: k.querySelector(".sonuc-ust p").textContent,
      ozet: [...k.querySelectorAll(".ozet li")].map((li) => li.textContent), bulgular: [...k.querySelectorAll(".liste li")].map((li) => li.textContent), kaydedildi: d.tagName === "A" || /Kaydedildi/.test(d.textContent) });
  }
  return { uniteler, malzemeDurum, eslesme, kartlar };
};

async function fabrikaKur(B, port, { sorgu = "", paket = "butun", ad }) {
  const S = await B.sekme({ en: 1280, boy: 900 });
  await S.git(`http://127.0.0.1:${port}/index.html?deneme=1${sorgu}`, 2500);
  let r;
  try { r = await S.degerlendir(`(${FABRIKA})(${JSON.stringify(paket)})`); }
  catch (h) { r = { hata: String(h.message || h) }; }
  await S.resim(path.join(CIKTI, `fabrika-${ad}.png`));
  r.hatalar = S.iletiler.filter((m) => m.tur === "hata").map((m) => m.metin.split("\n")[0]);
  await S.kapat();
  return r;
}

/* ---------------------------------------------------------------- 2. paket */
function paketAc(zip) {
  const kimlik = path.basename(zip, ".zip"), d = path.join(CIKTI, kimlik);
  fs.mkdirSync(d, { recursive: true });
  execFileSync("unzip", ["-q", "-o", zip, "-d", d]);
  const L = [];
  const gez = (k, on) => { for (const e of fs.readdirSync(k, { withFileTypes: true })) { const y = path.join(k, e.name); e.isDirectory() ? gez(y, on + e.name + "/") : L.push([on + e.name, fs.statSync(y).size]); } };
  gez(d, "");
  return { kimlik, d, L, zipBayt: fs.statSync(zip).size };
}

function paketDenetle(P, ogretmenKlasoru) {
  yaz(`${P.kimlik}: dosya sayısı ≤ ${SINIR.dosya}`, P.L.length <= SINIR.dosya, `${P.L.length} dosya`);
  yaz(`${P.kimlik}: boyut ≤ 300 MB`, P.zipBayt <= SINIR.bayt, `${(P.zipBayt / 1e6).toFixed(1)} MB`);
  yaz(`${P.kimlik}: imsmanifest.xml ve index.html`, P.L.some(([y]) => y === "imsmanifest.xml") && P.L.some(([y]) => y === "index.html"));
  yaz(`${P.kimlik}: pak / service worker kalıntısı yok`, !P.L.some(([y]) => /(^|\/)(kitap-sw\.js|pak\/)/.test(y)), P.L.filter(([y]) => /kitap-sw|pak\//.test(y)).map(([y]) => y).join(", "));
  // ES5: motorun ve fabrikanın yazdığı her JS (öğretmen etkinlikleri hariç) + index.html'deki satır içi betikler
  const js = P.L.map(([y]) => y).filter((y) => y.endsWith(".js") && !y.startsWith(ogretmenKlasoru)).map((y) => path.join(P.d, y));
  const ic = fs.readFileSync(path.join(P.d, "index.html"), "utf8");
  [...ic.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].forEach((m, i) => { const y = path.join(CIKTI, `${P.kimlik}-satirici-${i}.js`); fs.writeFileSync(y, m[1]); js.push(y); });
  const es = JSON.parse(execFileSync(process.execPath, ["--expose-internals", path.join(KOK, "test/araclar/es5.cjs"), ...js], { maxBuffer: 1 << 24 }).toString());
  const kotu = es.filter((x) => !x.es5);
  yaz(`${P.kimlik}: ${es.length} JS dosyası ES5`, !kotu.length, kotu.map((x) => path.basename(x.dosya) + ": " + x.hata).join(" | "));
}

/* ---------------------------------------------------------------- 3. DÖGEM çerçevesi */
// paketin açıldığı çerçeve (DÖGEM'de opak kökenli; adı/kökeni ayırt etmez, adresine bakılır)
async function paketCercevesi(S) {
  for (let i = 0; i < 30; i++) {
    for (const [, v] of S.baglamlar) {
      if (!v.varsayilan) continue;
      try { const h = await S.degerlendir("location.href", { cerceve: (w) => w === v }); if (/\/(paket|acik)\/[^/]+\/index\.html/.test(h)) return v.frameId; } catch {}
    }
    await bekle(500);
  }
  throw new Error("paket çerçevesi bulunamadı");
}
const cerceveIci = async (S) => { const id = await paketCercevesi(S); return (ifade) => S.degerlendir(ifade, { cerceve: (v) => v.frameId === id }); };

async function dogemDenetle(B, port, P) {
  const S = await B.sekme({ en: 1280, boy: 860 });
  const { frameTree } = await S.S("Page.getFrameTree"); S.anaCerceve = frameTree.frame.id;
  await S.git(`http://127.0.0.1:${port}/dogem/${P.kimlik}/`, 4000);
  const pid = await paketCercevesi(S);
  const ic = (ifade) => S.degerlendir(ifade, { cerceve: (v) => v.frameId === pid });
  const dene = async (ad, ifade, sina, bekleMs = 0) => {
    try { const v = await ic(ifade); if (bekleMs) await bekle(bekleMs); const s = sina(v); yaz(`DÖGEM ${ad}`, s === true, s === true ? "" : String(s)); return v; }
    catch (h) { yaz(`DÖGEM ${ad}`, false, String(h.message || h).split("\n")[0]); return null; }
  };
  const O = await dene("açılış: kısıtlı ortam tanındı", "({k: KITAP_ORTAM.kisitli, d: KITAP_ORTAM.depo, o: self.origin, h: KITAP_ORTAM.hatalar.slice()})",
    (v) => (v.k && v.d === "bellek" && v.o === "null") || JSON.stringify(v));
  await bekle(2500);
  await dene("net katman (yazı katmanı) yüklendi", "document.querySelectorAll('.katman').length", (n) => n > 0 || `${n} katman`);
  await dene("gezinme: ileri", "(function(){var a=KitapUyg.flip.aktif; KitapUyg.git(a+2); return new Promise(function(r){setTimeout(function(){r([a,KitapUyg.flip.aktif])},900)})})()", (v) => v[1] > v[0] || JSON.stringify(v));
  // kaynaklar: türüne göre birer tane açılır
  const K = await ic("(function(){var K=KitapUyg.K.kaynak, t={}; Object.keys(K).forEach(function(i){ if(!t[K[i].tur]) t[K[i].tur]=i; }); return t;})()");
  yaz("DÖGEM kaynak türleri", K && ["ses", "video", "etkinlik", "belge", "eba"].every((t) => K[t] != null), JSON.stringify(K));
  if (K && K.ses != null) await dene("ses çalıyor", `(function(){KitapUyg.ac(${JSON.stringify(K.ses)}); return new Promise(function(r){setTimeout(function(){var a=[].slice.call(document.querySelectorAll('audio')).filter(function(x){return x.currentSrc}); r(a.map(function(x){return [x.currentSrc.split('/').pop(), x.readyState, x.error&&x.error.code]}))},2500)})})()`,
    (v) => v.some((a) => a[1] >= 2 && !a[2]) || JSON.stringify(v));
  if (K && K.video != null) await dene("video açılıyor", `(function(){KitapUyg.ac(${JSON.stringify(K.video)}); return new Promise(function(r){setTimeout(function(){var v=document.getElementById('videoOyn'); r([v.currentSrc.split('/').pop(), v.readyState, v.error&&v.error.code, document.getElementById('pVideo').classList.contains('acik')])},3000)})})()`,
    (v) => (v[1] >= 1 && !v[2] && v[3]) || JSON.stringify(v));
  if (K && K.etkinlik != null) {
    await dene("etkinlik paneli açılıyor", `(function(){KitapUyg.ac(${JSON.stringify(K.etkinlik)}); var f=document.getElementById('etkinlikCerceve'); return [f.getAttribute('src'), document.getElementById('pEtkinlik').classList.contains('acik')]})()`, (v) => (v[0] && v[1]) || JSON.stringify(v), 3500);
    // etkinliğin kendi çerçevesi: kendini yükledi mi (betik, XHR, resim)
    let hazir = null;
    for (const [id, v] of S.baglamlar) {
      if (!v.varsayilan || v.frameId === S.anaCerceve || v.frameId === pid) continue;
      try { const r = await S.degerlendir("document.body && document.body.getAttribute('data-hazir') ? document.getElementById('durum').textContent : null", { cerceve: (w) => w === v }); if (r) hazir = r; } catch {}
    }
    yaz("DÖGEM etkinlik içi yüklendi (betik + XHR + resim)", !!hazir, hazir || "etkinlik çerçevesi hazır değil");
    yaz("DÖGEM etkinlikte kayıt çökmez (localStorage yedeği + sahte LMS)", /kayıt var/.test(hazir || "") && /LMS var/.test(hazir || ""), hazir || "");
  }
  await ic("KitapUyg.kapat()");
  if (K && K.belge != null) await dene("belge okuyucu (öğretmen PDF'i sayfa sayfa)", `(function(){KitapUyg.ac(${JSON.stringify(K.belge)}); return new Promise(function(r){setTimeout(function(){var p=document.getElementById('pBelge'); var im=[].slice.call(p.querySelectorAll('img')).filter(function(i){return i.complete&&i.naturalWidth>0}); r([p.classList.contains('acik'), im.length])},2500)})})()`,
    (v) => (v[0] && v[1] > 0) || JSON.stringify(v));
  await ic("KitapUyg.kapat()");
  if (K && K.eba != null) await dene("EBA: yeni sekme yerine adres paneli", `(function(){KitapUyg.ac(${JSON.stringify(K.eba)}); var f=document.getElementById('etkinlikCerceve'); return [document.getElementById('pEtkinlik').classList.contains('acik'), /karekod/i.test(f.getAttribute('srcdoc')||'')]})()`,
    (v) => (v[0] && v[1]) || JSON.stringify(v));
  await ic("KitapUyg.kapat()");
  await dene("arama", "(function(){var b=document.getElementById('tAra'); b.click(); return new Promise(function(r){setTimeout(function(){var g=document.getElementById('araGirdi'); if(!g) return r('arama kutusu yok'); g.value='kalemlik'; g.dispatchEvent(new Event('input',{bubbles:true})); setTimeout(function(){ var s=document.getElementById('araSonuc'); r(s ? s.querySelectorAll('.kx-snc').length : -1) },2000)},800)})})()",
    (n) => n > 0 || `sonuç: ${n}`);
  await ic("KitapUyg.kapat(); document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
  await dene("kalem açılır ve kapanır", "(function(){var b=document.getElementById('tKalem')||document.querySelector('[data-kk=kalem],.kk-dugme'); if(!b) return 'kalem düğmesi yok'; b.click(); return new Promise(function(r){setTimeout(function(){var acik=document.documentElement.className+' '+document.body.className; b.click(); setTimeout(function(){r([acik, document.documentElement.className+' '+document.body.className])},500)},500)})})()",
    (v) => (Array.isArray(v) && v[0] !== v[1]) || JSON.stringify(v));
  await dene("tanı paneli", "(function(){KitapTani.ac(); var s=KitapTani.satirlar(); var p=document.querySelector('.kx-tani'); var t=p?p.textContent:''; return [s.length, !!p, /bellek|oturum/i.test(t)]})()",
    (v) => (v[0] >= 6 && v[1]) || JSON.stringify(v));
  await S.resim(path.join(CIKTI, `dogem-${P.kimlik}.png`));
  const ic2 = await ic("KITAP_ORTAM.hatalar.slice()").catch(() => []);
  const hata = S.iletiler.filter((m) => m.tur === "hata").map((m) => m.metin.split("\n")[0]).concat((ic2 || []).map((h) => typeof h === "string" ? h : JSON.stringify(h)));
  yaz("DÖGEM: yakalanmamış hata yok", !hata.length, [...new Set(hata)].slice(0, 6).join(" | "));
  await S.kapat();
  return O;
}

/* ---------------------------------------------------------------- 4. sıradan LMS */
async function lmsDenetle(B, port, P) {
  const S = await B.sekme({ en: 1280, boy: 860 });
  await S.git(`http://127.0.0.1:${port}/lms/${P.kimlik}/`, 5000);
  try {
    const ic = await cerceveIci(S);
    const o = await ic("({k: KITAP_ORTAM.kisitli, d: KITAP_ORTAM.depo})");
    yaz("LMS: sıradan ortam (yerel kayıt)", !o.k && o.d === "yerel", JSON.stringify(o));
    await ic("KitapUyg.git(KitapUyg.flip.aktif + 2)"); await bekle(1500);
    // etkinlik kendi sahte LMS'ini kullanmalı, kitabın (LMS'in) kaydına yazmamalı
    const et = await ic("(function(){var K=KitapUyg.K.kaynak;for(var i in K) if(K[i].tur==='etkinlik'){KitapUyg.ac(i);return i}})()");
    await bekle(3500);
    let durum = null;
    for (const [, v] of S.baglamlar) { if (!v.varsayilan) continue; try { const r = await S.degerlendir("document.body && document.body.getAttribute('data-hazir') ? document.getElementById('durum').textContent : null", { cerceve: (w) => w === v }); if (r) durum = r; } catch {} }
    yaz("LMS: etkinlik kendi kaydında (kitabın SCORM'una dokunmaz)", /LMS var/.test(durum || ""), `etkinlik ${et}: ${durum}`);
    await ic("KitapUyg.kapat()");
    const sc = await S.degerlendir("JSON.stringify(window.__scorm)");
    const j = JSON.parse(sc);
    yaz("LMS: SCORM başlatıldı ve konum yazıldı", j.cagri.includes("init") && !!j.veri["cmi.core.lesson_location"], `çağrı ${j.cagri.length}, konum ${j.veri["cmi.core.lesson_location"]}, durum ${j.veri["cmi.core.lesson_status"]}`);
  } catch (h) { yaz("LMS açılışı", false, String(h.message || h).split("\n")[0]); }
  const hata = S.iletiler.filter((m) => m.tur === "hata").map((m) => m.metin.split("\n")[0]);
  yaz("LMS: yakalanmamış hata yok", !hata.length, hata.slice(0, 4).join(" | "));
  await S.kapat();
}

/* ---------------------------------------------------------------- akış */
const { port, kapat: sunucuKapat } = await sunucuAc({ kok: KOK, cikti: CIKTI });
const B = await chromeAc({ en: 1280, boy: 900 });
const t0 = Date.now();
try {
  bolum("Fabrika: mini kitap, tek zip");
  const r1 = await fabrikaKur(B, port, { paket: "butun", ad: "butun" });
  fs.writeFileSync(path.join(CIKTI, "fabrika-butun.json"), JSON.stringify(r1, null, 1));
  yaz("fabrika kurdu", !r1.hata && r1.kartlar && r1.kartlar.length === 1, r1.hata || `${(r1.kartlar || []).length} zip · üniteler ${JSON.stringify(r1.uniteler)}`);
  yaz("fabrika: sayfada hata yok", !(r1.hatalar || []).length, (r1.hatalar || []).slice(0, 4).join(" | "));
  for (const k of r1.kartlar || []) yaz(`kart ${k.kimlik}: ${k.durum}`, k.tur.includes("iyi") || k.tur.includes("dikkat"), [...k.ozet, ...k.bulgular].join(" · "));

  bolum("Fabrika: bölme (deneme sınırı 46 dosya)");
  const r2 = await fabrikaKur(B, port, { paket: "butun", sorgu: "&sinirDosya=" + (process.env.BOL_DOSYA || 46), ad: "bolum" });
  fs.writeFileSync(path.join(CIKTI, "fabrika-bolum.json"), JSON.stringify(r2, null, 1));
  yaz("bölünerek kurdu (en az 2 kısım)", !r2.hata && (r2.kartlar || []).length >= 2, r2.hata || (r2.kartlar || []).map((k) => k.baslik + " [" + k.ozet[0] + "]").join(" · "));

  const ogretmen = "kaynak/";      // paket içinde öğretmen dosyalarının klasörü (ES5 denetimi dışında)
  const zipler = fs.readdirSync(CIKTI).filter((f) => f.endsWith(".zip"));
  bolum("Paketler");
  yaz("zip'ler alındı", zipler.length >= 3, zipler.join(", "));
  const paketler = zipler.map((z) => paketAc(path.join(CIKTI, z)));
  for (const P of paketler) paketDenetle(P, ogretmen);

  const ana = paketler.find((P) => P.kimlik === (r1.kartlar || [])[0]?.kimlik) || paketler[0];
  if (ana) {
    bolum(`DÖGEM çerçevesi: ${ana.kimlik}`);
    await dogemDenetle(B, port, ana);
    bolum(`Sıradan LMS: ${ana.kimlik}`);
    await lmsDenetle(B, port, ana);
  }
  const kisim = paketler.filter((P) => P !== ana);
  if (kisim.length) {
    bolum(`DÖGEM çerçevesi: bölünmüş kısım ${kisim[kisim.length - 1].kimlik}`);
    const S = await B.sekme({});
    await S.git(`http://127.0.0.1:${port}/dogem/${kisim[kisim.length - 1].kimlik}/`, 5000);
    try {
      const v = await (await cerceveIci(S))("({a: KitapUyg.flip.aktif, t: KitapUyg.TOPLAM, k: document.querySelectorAll('.katman').length, h: KITAP_ORTAM.hatalar.length})");
      yaz("kısım açılıyor", v && v.t > 1 && v.k > 0 && v.h === 0, JSON.stringify(v));
    } catch (h) { yaz("kısım açılıyor", false, String(h.message).split("\n")[0]); }
    await S.kapat();
  }
} catch (h) {
  yaz("denetim yarıda kaldı", false, String(h && (h.stack || h.message)).split("\n").slice(0, 3).join(" "));
} finally {
  await B.kapat(); await sunucuKapat();
}
const dusen = sonuc.filter((s) => !s.tamam);
fs.writeFileSync(path.join(CIKTI, "rapor.json"), JSON.stringify({ tarih: new Date().toISOString(), sure_sn: Math.round((Date.now() - t0) / 1000), dusen: dusen.length, sonuc }, null, 1));
console.log(`\n${dusen.length ? "✗ " + dusen.length + " denetim düştü" : "✓ bütün denetimler geçti"} (${sonuc.length} denetim, ${Math.round((Date.now() - t0) / 1000)} sn) · rapor test/cikti/rapor.json`);
process.exit(dusen.length ? 1 : 0);
