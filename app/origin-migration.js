"use strict";

const HTTPS_ORIGIN = "https://www.cyagent.bond";
const LEGACY_DEFAULT = "http://47.104.172.244";
const LEGACY_ORIGINS = new Set([LEGACY_DEFAULT, "http://cyagent.bond", "http://www.cyagent.bond"]);

function migrationTarget(value) {
  try {
    const url = new URL(value);
    if (!LEGACY_ORIGINS.has(url.origin) || url.username || url.password) return null;
    const next = new URL(HTTPS_ORIGIN);
    next.pathname = url.pathname;
    next.search = url.search;
    next.hash = url.hash;
    return next.href;
  } catch { return null; }
}

// Supply an entirely local, inert document at each exact origin. No old HTTP
// request or server code is needed to access the app's own existing storage.
async function withStorage(BrowserWindow, origin, operation) {
  const url = origin + "/oil/__local_origin_migration__";
  const win = new BrowserWindow({
    show: false,
    webPreferences: { sandbox: true, nodeIntegration: false, contextIsolation: true },
  });
  const wc = win.webContents;
  const dbg = wc.debugger;
  let timer;
  try {
    dbg.attach("1.3");
    dbg.on("message", (_event, method, params) => {
      if (method !== "Fetch.requestPaused") return;
      const { requestId, request } = params;
      if (request.url !== url || params.resourceType !== "Document") {
        void dbg.sendCommand("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" }).catch(() => {});
        return;
      }
      void dbg.sendCommand("Fetch.fulfillRequest", {
        requestId, responseCode: 200,
        responseHeaders: [
          { name: "Content-Type", value: "text/html; charset=utf-8" },
          { name: "Content-Security-Policy", value: "default-src 'none'; base-uri 'none'; form-action 'none'" },
        ],
        body: Buffer.from("<!doctype html><title>Local migration</title>").toString("base64"),
      }).catch(() => {});
    });
    await dbg.sendCommand("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
    await Promise.race([
      win.loadURL(url),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Origin migration timed out")), 3500); }),
    ]);
    if (wc.getURL() !== url) throw new Error("Origin did not match");
    return await operation(wc);
  } finally {
    clearTimeout(timer);
    if (dbg.isAttached()) dbg.detach();
    win.destroy();
  }
}

async function migrateStorage(BrowserWindow, oldUrl, newUrl) {
  const oldOrigin = new URL(oldUrl).origin;
  if (!LEGACY_ORIGINS.has(oldOrigin) || new URL(newUrl).origin !== HTTPS_ORIGIN) throw new Error("Unexpected origin");
  const values = await withStorage(BrowserWindow, oldOrigin,
    wc => wc.executeJavaScript("Object.entries(localStorage)"));
  if (!values.length) return;
  await withStorage(BrowserWindow, HTTPS_ORIGIN, wc => wc.executeJavaScript(`
    (() => {
      for (const [key, value] of ${JSON.stringify(values)}) {
        if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
      }
    })()
  `));
}

module.exports = { HTTPS_ORIGIN, LEGACY_DEFAULT, migrationTarget, migrateStorage };
