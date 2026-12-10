/* DÖGEM Flipbook Fabrikası — tarayıcı içi denetim (eski M1 dogrula.py'nin karşılığı; artık tek kaynak bu depo).
   Paketi teslimden önce PDF'e karşı sınar: dosyalar, sayfa görüntüsü, yazı katmanı, basılı sayfa no,
   karekod düğmeleri, içindekiler bağlantıları. Sonuç: {ozet, sorun[], sayfalar[], kontrol (canvas)} */
import { no3 } from "./fabrika.js?v=16";

export const SINIR = 480;   // DÖGEM paket başına dosya (300 MB sınırı fabrika.js BOYUT_SINIRI; 10.12.2026)
const dec = new TextDecoder();
const RAKAM = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9" };
const rakam = (s) => s.replace(/[٠-٩۰-۹]/g, (c) => RAKAM[c]);
const jsOku = (b) => { const s = dec.decode(b); return JSON.parse(s.slice(s.indexOf("=") + 1).trim().replace(/;$/, "")); };

const resim = (bayt, tur) => createImageBitmap(new Blob([bayt], { type: tur }));
async function svgResim(bayt) {
  const u = URL.createObjectURL(new Blob([bayt], { type: "image/svg+xml" }));
  try { const i = new Image(); i.src = u; await i.decode(); return i; } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); }
}
function tuval(w, h) { const c = new OffscreenCanvas(w, h); const g = c.getContext("2d", { willReadFrequently: true }); return [c, g]; }

/* sıkıştırma tozunu saymayan fark: yarı boyuta küçültüp kanal farkı > 70 olan noktalar (%) */
function fark(a, b, K = 2) {
  // dogrula.py ile aynı ölçü (K=2): iki resim KxK kutu ortalamasıyla küçültülür, kanal farkı > 70 olan noktalar (%)
  const W = a.width, H = a.height, w = Math.floor(W / K), h = Math.floor(H / K);
  const oku = (im) => { if (im instanceof ImageData) return im.data; const [c, g] = tuval(W, H); g.drawImage(im, 0, 0, W, H); return g.getImageData(0, 0, W, H).data; };
  const A = oku(a), B = oku(b); let n = 0;
  const KK = K * K;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let m = 0;
    for (let c = 0; c < 3; c++) {
      let t = 0;
      for (let j = 0; j < K; j++) { let i = ((K * y + j) * W + K * x) * 4 + c; for (let q = 0; q < K; q++, i += 4) t += A[i] - B[i]; }
      const d = Math.abs(t) / KK;
      if (d > m) m = d;
    }
    if (m > 70) n++;
  }
  return Math.round(10000 * n / (w * h)) / 100;
}

function kenarNumara(L) {
  const c = new Set();
  for (const l of L.satirlar) if (l.y1 < L.h * 0.09 || l.y0 > L.h * 0.91)
    for (let w of l.t.split(/\s+/)) { w = rakam(w.replace(/\p{M}/gu, "")).replace(/^[.\-–— ]+|[.\-–— ]+$/g, ""); if (/^\d+$/.test(w) && +w < 1000) c.add(+w); }  // 1000 ve üstü (yıl) sayfa numarası sayılmaz
  return c;
}

export async function denetle({ F, rapor, an, havuz, haber = () => {} }) {
  const sorun = [];
  const V = jsOku(F.get("veri.js")), I = jsOku(F.get("icindekiler.js"));
  const { toplam, fark: vfark } = V, sira = rapor.sira;
  // 1 dosyalar
  const man = new DOMParser().parseFromString(dec.decode(F.get("imsmanifest.xml")), "application/xml");
  const listede = new Set([...man.getElementsByTagName("file")].map((f) => f.getAttribute("href")));
  const klasor = new Set([...F.keys()]);
  const eksik = [...listede].filter((x) => !klasor.has(x)), fazla = [...klasor].filter((x) => !listede.has(x) && x !== "imsmanifest.xml");
  if (eksik.length) sorun.push(`manifestte var, pakette yok: ${eksik.slice(0, 5).join(", ")}`);
  if (fazla.length) sorun.push(`pakette var, manifestte yok: ${fazla.slice(0, 5).join(", ")}`);
  // 9.12.2026: dosya sayısı artık sorun değil (DÖGEM 1811 dosyalık paketi kabul etti)
  for (const alt of ["sayfa", "sayfa/k"]) {
    const n = [...F.keys()].filter((a) => a.startsWith(alt + "/") && /^\d{3}\.webp$/.test(a.slice(alt.length + 1))).length;
    if (n !== toplam) sorun.push(`${alt}: ${n} resim, veri.js toplam ${toplam}`);
  }
  const yok = new Set(V.metin ? V.metin.yok : []);
  for (let y = 1; y <= toplam; y++) if (!yok.has(y))
    for (const a of [`katman/metin/${no3(y)}.svg`, `katman/zemin2k/${no3(y)}.webp`]) if (!F.has(a)) sorun.push(`yaprak ${y}: ${a} yok`);
  if (sira.length !== toplam) sorun.push(`sıra ${sira.length} ≠ toplam ${toplam}`);

  // 2 görüntü + 3 numara
  const sayfalar = [], kucuk = [];
  const KW = 150;
  let bitti = 0;
  const tekSayfa = async (n, k) => {
    const y = k + 1, kayit = { yaprak: y, pdf: n };
    const sf = await resim(F.get(`sayfa/${no3(y)}.webp`), "image/webp");
    const W = sf.width, H = sf.height;
    let kc = sf;
    if (n) {
      const v = an.sanal[n - 1];
      const asilVeri = (await havuz.is({ tur: "asil", gorev: { i: v.i, kirp: v.kirp, en: W } })).sonuc;
      const [ac, ag] = tuval(W, H); ag.drawImage(await createImageBitmap(asilVeri), 0, 0, W, H);
      kayit.sayfa_fark = fark(sf, ac);
      if (!yok.has(y)) {
        // zemin kendi boyunda (2K), yazı katmanı onun üstünde; PDF de aynı boyda çizilir: ölçekleme farkı karışmaz
        const zb = await resim(F.get(`katman/zemin2k/${no3(y)}.webp`), "image/webp");
        const Z = zb.width, ZH = zb.height;
        const asil2 = (await havuz.is({ tur: "asil", gorev: { i: v.i, kirp: v.kirp, en: Z } })).sonuc;
        const [bc, bg] = tuval(Z, ZH);
        bg.fillStyle = "#fff"; bg.fillRect(0, 0, Z, ZH);
        bg.drawImage(zb, 0, 0);
        bg.drawImage(await svgResim(F.get(`katman/metin/${no3(y)}.svg`)), 0, 0, Z, ZH);
        // yazıyı tarayıcı çizer (okurun gördüğü), PDF'i MuPDF: harf kenarı yumuşatması farklı olduğu için
        // 2K'da 4x4 kutularla karşılaştır (1152'deki 2x2 ile aynı incelik); eksik kelime ya da resim yine görünür
        kayit.katman_fark = fark(bc, asil2, 4);
        kc = bc;
      }
      const nums = kenarNumara(an.sayfaSatir[n - 1]);
      if (nums.size) { kayit.numara = nums.has(y - vfark); if (!kayit.numara) kayit.sayfadaki = [...nums].sort((a, b) => a - b).slice(0, 4); }
    }
    const [tc, tg] = tuval(KW, Math.round(KW * H / W)); tg.drawImage(kc, 0, 0, tc.width, tc.height);
    kucuk[k] = tc;
    sayfalar[k] = kayit;
    haber(`denetim: sayfa ${++bitti}/${sira.length}`);
  };
  // aynı anda birkaç sayfa (bellek: her sayfa birkaç tam boy tuval)
  let sonraki = 0;
  const kosucu = async () => { while (sonraki < sira.length) { const k = sonraki++; await tekSayfa(sira[k], k); } };
  await Promise.all(Array.from({ length: Math.max(2, havuz.isciler.length) }, kosucu));
  for (const r of sayfalar) {
    if ((r.sayfa_fark || 0) > 0.3) sorun.push(`yaprak ${r.yaprak}: sayfa resmi PDF'ten %${r.sayfa_fark} farklı`);
    if ((r.katman_fark || 0) > 0.3) sorun.push(`yaprak ${r.yaprak}: zemin+yazı PDF'ten %${r.katman_fark} farklı`);
    if (r.numara === false) sorun.push(`yaprak ${r.yaprak}: flipbook s. ${r.yaprak - vfark} diyor, sayfada ${r.sayfadaki} yazıyor`);
  }

  // 4 karekod: düğmenin altındaki resimde aynı adres okunmalı
  haber("denetim: karekodlar");
  let qrIyi = 0, qrKotu = 0;
  for (const [ys, kutular] of Object.entries(V.sayfa || {})) {
    const y = +ys;
    const yol = F.has(`katman/zemin2k/${no3(y)}.webp`) ? `katman/zemin2k/${no3(y)}.webp` : `sayfa/${no3(y)}.webp`;
    const bm = await resim(F.get(yol), "image/webp");
    const [c, g] = tuval(bm.width, bm.height); g.drawImage(bm, 0, 0);
    let tum = (await havuz.is({ tur: "qr", img: g.getImageData(0, 0, bm.width, bm.height) })).sonuc;
    const n = sira[y - 1];
    const tutar = (kt) => { const url = V.kaynak[kt.k].adres || V.kaynak[kt.k].yol; return tum.some((t) => { const cx = t.x + t.w / 2, cy = t.y + t.h / 2;
      return t.url === url && kt.x - 1 <= cx && cx <= kt.x + kt.w + 1 && kt.y - 1 <= cy && cy <= kt.y + kt.h + 1; }); };
    // paketteki resimde okunamayan küçük karekod için PDF'i daha büyük çiz (üretimdeki 4096 denemesiyle aynı)
    for (const en of [3000, 4096]) {
      if (!n || kutular.every(tutar)) break;
      const v = an.sanal[n - 1];
      const im = (await havuz.is({ tur: "asil", gorev: { i: v.i, kirp: v.kirp, en } })).sonuc;
      tum = tum.concat((await havuz.is({ tur: "qr", img: im })).sonuc);
    }
    for (const kt of kutular) {
      const url = V.kaynak[kt.k].adres || V.kaynak[kt.k].yol;
      const ok = tutar(kt);
      if (ok) qrIyi++;
      else {
        // PDF bağlantısından gelen düğme: altında karekod olmayabilir, adres PDF'te var mı bak
        const pdfte = n && an.baglantilar && (an.baglantilar[n - 1] || []).includes(url);
        if (pdfte) qrIyi++;
        else { qrKotu++; sorun.push(`yaprak ${y}: düğmenin altındaki karekod okunamadı ya da adres farklı (${url})`); }
      }
    }
  }
  // 5 içindekiler: başlığın kelimeleri hedef sayfada ya da karşı sayfada geçmeli
  let icIyi = 0;
  const norm = (t) => t.replace(/İ/g, "i").replace(/I/g, "ı").toLowerCase();
  const metin = (n) => (n ? an.sayfaSatir[n - 1].satirlar.map((l) => l.t).join(" ") : "");
  for (const satirlar of Object.values(I.baglanti || {})) for (const gi of satirlar) {
    const hy = gi.s + vfark;
    if (hy < 1 || hy > toplam) { sorun.push(`içindekiler '${gi.ad}' → s. ${gi.s} kitap dışında`); continue; }
    const kel = (rakam(gi.ad).match(/[\p{L}\p{N}_]{4,}/gu) || []).filter((w) => !/^\d+$/.test(w));
    const n = sira[hy - 1];
    let t = metin(n);
    if (n && hy + 1 <= toplam && sira[hy]) t += " " + metin(sira[hy]);
    if (kel.length && !kel.slice(0, 3).some((w) => norm(t).includes(norm(w)))) sorun.push(`içindekiler '${gi.ad}' → s. ${gi.s}: başlık o sayfada bulunamadı`);
    else icIyi++;
  }
  // kontrol sayfası
  const sutun = 12, w0 = kucuk[0].width, h0 = kucuk[0].height;
  const [kc, kg] = tuval(sutun * (w0 + 4), Math.ceil(kucuk.length / sutun) * (h0 + 4));
  kg.fillStyle = "#fff"; kg.fillRect(0, 0, kc.width, kc.height);
  kucuk.forEach((c, i) => kg.drawImage(c, (i % sutun) * (w0 + 4), Math.floor(i / sutun) * (h0 + 4)));
  const enKotu = sayfalar.map((r) => [r.katman_fark || 0, r.yaprak]).sort((a, b) => b[0] - a[0]).slice(0, 5);
  return { ozet: { paket: rapor.paket, sayfa: toplam, dosya: F.size, karekod_dogru: qrIyi, karekod_hatali: qrKotu, icindekiler_dogru: icIyi,
    en_kotu_katman: enKotu, numara_dogrulanan: sayfalar.filter((r) => r.numara).length, sorun_sayisi: sorun.length },
    sorun, sayfalar, kontrol: kc };
}
