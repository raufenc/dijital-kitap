/* MuPDF SVG'sinden yalnız yazı glifleri kalsın (fabrika.py metin_svg temizle() karşılığı). */
const AT = new Set(["image", "clipPath", "mask", "pattern", "linearGradient", "radialGradient", "rect",
                    "circle", "ellipse", "line", "polyline", "polygon"]);

function temizle(el) {
  for (const c of [...el.children]) {
    const ad = c.localName;
    const id = c.getAttribute("id") || "";
    if (AT.has(ad)) { c.remove(); continue; }
    if (ad === "g" && (id.startsWith("mask_") || id.startsWith("clip_"))) { c.remove(); continue; }
    if (ad === "path" && el.localName !== "defs" && !id.startsWith("font_")) { c.remove(); continue; }
    if (ad === "use") {
      const h = c.getAttribute("xlink:href") || c.getAttributeNS("http://www.w3.org/1999/xlink", "href") || c.getAttribute("href") || "";
      if (!h.startsWith("#font_")) { c.remove(); continue; }
    }
    c.removeAttribute("clip-path"); c.removeAttribute("mask");
    temizle(c);
  }
}

export function svgTemizle(ham) {
  if (!ham) return null;
  const d = new DOMParser().parseFromString(ham, "image/svg+xml");
  const kok = d.documentElement;
  if (kok.localName !== "svg") return null;
  temizle(kok);
  if (!kok.getElementsByTagName("use").length) return null;
  return new XMLSerializer().serializeToString(kok);
}
