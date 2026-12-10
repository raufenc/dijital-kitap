/* Kalıcı kayıt: ne zaman, hangi bilgisayarda, hangi kitap, hangi dosyalar, hangi zip — hata ayıklamak için.
   Dosyaların kendisi, şifre ve kişisel bilgi gönderilmez; yalnız ad, sayı, süre ve hata. */
const ADRES = "https://raufenc.com/api/kitap-kayit/";
const rastgele = () => Math.random().toString(36).slice(2, 10);
export const cihaz = (() => { try { let c = localStorage.getItem("kitapCihaz"); if (!c) { c = "c-" + rastgele(); localStorage.setItem("kitapCihaz", c); } return c; } catch (_) { return "c-yok"; } })();
export const oturum = "o-" + new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "") + "-" + rastgele().slice(0, 4);
let surum = "";
export function surumAyarla(s) { surum = s; }

const DENEME = /[?&]deneme=1/.test(location.search);   // test/denetim.mjs: kayıt gönderilmez
export function kaydet(olay, veri = {}) {
  if (DENEME) return;
  try {
    let govde = JSON.stringify({ olay, cihaz, oturum, surum, site: location.host, ...veri });
    if (govde.length > 23000) govde = JSON.stringify({ olay, cihaz, oturum, surum, site: location.host, kirpildi: true, ozet: JSON.stringify(veri).slice(0, 20000) });
    // text/plain: ön istek (OPTIONS) gerekmez, sayfa kapanırken de gider
    fetch(ADRES, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: govde, keepalive: govde.length < 60000 }).catch(() => {});
  } catch (_) {}
}

export function hataYakala() {
  addEventListener("error", (e) => kaydet("hata", { yer: "pencere", mesaj: String(e.message).slice(0, 300), dosya: String(e.filename || "").split("/").pop(), satir: e.lineno }));
  addEventListener("unhandledrejection", (e) => kaydet("hata", { yer: "söz", mesaj: String(e.reason && (e.reason.stack || e.reason.message) || e.reason).slice(0, 600) }));
}
