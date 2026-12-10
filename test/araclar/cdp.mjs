// Bağımlılıksız Chrome sürücüsü (Chrome DevTools Protocol, Node 22+ yerleşik WebSocket).
// Başsız Chrome'u sesi kapalı açar; çerçeveler (iframe) dahil hata ve konsol iletilerini toplar.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// GitHub Actions'ta setup-chrome'un kurduğu "Chrome for Testing" H.264 (mp4) çözemez; tahtalardaki gibi
// gerçek Google Chrome varsa (ubuntu-latest'te hazır gelir) önce o denenir.
const ADAYLAR = [
  process.env.CI ? "/usr/bin/google-chrome" : null,
  process.env.CHROME_YOLU,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium-browser", "/usr/bin/chromium",
].filter(Boolean);

export const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

export async function chromeAc({ en = 1280, boy = 800 } = {}) {
  const yol = ADAYLAR.find((y) => existsSync(y));
  if (!yol) throw new Error("Chrome bulunamadı (CHROME_YOLU ile verin)");
  const profil = mkdtempSync(join(tmpdir(), "kitap-denetim-"));
  const ch = spawn(yol, [
    "--headless=new", "--mute-audio", "--no-first-run", "--no-default-browser-check", "--disable-gpu",
    "--autoplay-policy=no-user-gesture-required", `--window-size=${en},${boy}`,
    "--remote-debugging-port=0", `--user-data-dir=${profil}`, "--no-sandbox", "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });
  const wsAdres = await new Promise((tamam, hata) => {
    let tampon = "";
    const sure = setTimeout(() => hata(new Error("Chrome açılmadı")), 20000);
    ch.stderr.on("data", (d) => {
      tampon += d;
      const m = tampon.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(sure); tamam(m[1]); }
    });
  });
  const ws = new WebSocket(wsAdres);
  await new Promise((r, h) => { ws.onopen = r; ws.onerror = h; });
  let sira = 0;
  const bekleyen = new Map();
  const dinleyici = new Set();
  ws.onmessage = (o) => {
    const m = JSON.parse(o.data);
    if (m.id && bekleyen.has(m.id)) {
      const { tamam, hata } = bekleyen.get(m.id); bekleyen.delete(m.id);
      m.error ? hata(new Error(m.error.message)) : tamam(m.result);
    } else if (m.method) for (const f of dinleyici) f(m);
  };
  const gonder = (method, params = {}, sessionId) => new Promise((tamam, hata) => {
    const id = ++sira; bekleyen.set(id, { tamam, hata });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  const kapat = async () => {
    try { await gonder("Browser.close"); } catch {}
    try { ws.close(); } catch {}
    await bekle(300);
    try { ch.kill("SIGKILL"); } catch {}
    try { rmSync(profil, { recursive: true, force: true }); } catch {}
  };
  return { gonder, dinleyici, kapat, sekme: (o) => sekmeAc({ gonder, dinleyici }, { en, boy, ...o }) };
}

async function sekmeAc(B, { en, boy, dokunma = false } = {}) {
  const { targetId } = await B.gonder("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await B.gonder("Target.attachToTarget", { targetId, flatten: true });
  const S = (m, p) => B.gonder(m, p, sessionId);
  const iletiler = [];          // {tur, metin, cerceve}
  const baglamlar = new Map();  // "oturum:contextId" -> {id, frameId, origin, ad, varsayilan, oturum} (kimlikler oturum başına)
  const oturumlar = new Set([sessionId]);
  B.dinleyici.add((m) => {
    if (!oturumlar.has(m.sessionId)) return;
    const p = m.params || {};
    if (m.method === "Runtime.exceptionThrown") {
      const e = p.exceptionDetails; iletiler.push({ tur: "hata", metin: (e.exception && e.exception.description) || e.text, url: e.url, satir: e.lineNumber });
    } else if (m.method === "Runtime.consoleAPICalled") {
      iletiler.push({ tur: p.type, metin: (p.args || []).map((a) => a.value ?? a.description ?? "").join(" ") });
    } else if (m.method === "Log.entryAdded") {
      iletiler.push({ tur: "log-" + p.entry.level, metin: p.entry.text, url: p.entry.url });
    } else if (m.method === "Runtime.executionContextCreated") {
      const c = p.context; baglamlar.set(m.sessionId + ":" + c.id, { id: c.id, frameId: c.auxData && c.auxData.frameId, origin: c.origin, ad: c.name, varsayilan: c.auxData && c.auxData.isDefault, oturum: m.sessionId });
    } else if (m.method === "Runtime.executionContextDestroyed") {
      baglamlar.delete(m.sessionId + ":" + p.executionContextId);
    } else if (m.method === "Runtime.executionContextsCleared") {
      for (const [k, v] of baglamlar) if (v.oturum === m.sessionId) baglamlar.delete(k);
    } else if (m.method === "Target.attachedToTarget") {
      // çerçeve ayrı süreçte açıldıysa (OOPIF) onu da dinle
      const alt = p.sessionId; oturumlar.add(alt);
      for (const k of ["Runtime.enable", "Log.enable"]) B.gonder(k, {}, alt).catch(() => {});
      B.gonder("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, alt).catch(() => {});
      B.gonder("Runtime.runIfWaitingForDebugger", {}, alt).catch(() => {});
    }
  });
  await S("Runtime.enable"); await S("Log.enable"); await S("Page.enable");
  await S("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
  await S("Emulation.setDeviceMetricsOverride", { width: en, height: boy, deviceScaleFactor: 1, mobile: false });
  if (dokunma) await S("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });

  const degerlendir = async (ifade, { cerceve } = {}) => {
    let contextId;
    if (cerceve) {
      const c = [...baglamlar.entries()].reverse().find(([, v]) => v.varsayilan && cerceve(v));
      if (!c) throw new Error("çerçeve bağlamı yok");
      contextId = c[1].id;
      const r = await B.gonder("Runtime.evaluate", { expression: ifade, awaitPromise: true, returnByValue: true, contextId }, c[1].oturum);
      if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
      return r.result.value;
    }
    const r = await S("Runtime.evaluate", { expression: ifade, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
    return r.result.value;
  };
  return {
    S, iletiler, baglamlar, degerlendir,
    git: async (url, ms = 1500) => { await S("Page.navigate", { url }); await bekle(ms); },
    tikla: async (x, y) => {
      for (const type of ["mousePressed", "mouseReleased"])
        await S("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    },
    tus: async (key, code, keyCode) => {
      await S("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: keyCode });
      await S("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: keyCode });
    },
    dokun: async (noktalar) => { // [[x,y],...] tek parmak sürükleme
      await S("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: noktalar[0][0], y: noktalar[0][1] }] });
      for (const [x, y] of noktalar.slice(1)) { await S("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] }); await bekle(16); }
      await S("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    },
    resim: async (dosya) => {
      const { data } = await S("Page.captureScreenshot", { format: "png" });
      const fs = await import("node:fs"); fs.writeFileSync(dosya, Buffer.from(data, "base64"));
    },
    kapat: () => B.gonder("Target.closeTarget", { targetId }),
  };
}
