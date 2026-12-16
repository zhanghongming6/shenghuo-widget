"use strict";
/**
 * 生活晴雨表 · 原生 Windows 壁纸引擎 (v1.4.0)
 * - 静态 4K/超清壁纸：自动缓存 + Win32 SystemParametersInfoW 秒切换（支持填充/适应/拉伸/居中）
 * - 动态壁纸引擎：媲美 Wallpaper Engine 的 WorkerW 桌面底层挂载（8 款实时场景 + 本地 MP4/WebM 视频）
 * - 全屏游戏/视频自动暂停省电（0% CPU）+ 定时自动轮换壁纸 + 一键随机切换
 */
const { app, BrowserWindow, dialog, net, screen } = require("electron");
const { execFile } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const https = require("https");
const path = require("path");

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36";

function runPsEncoded(script) {
  return new Promise((resolve, reject) => {
    const encoded = Buffer.from(script, "utf16le").toString("base64");
    execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-EncodedCommand", encoded],
      { timeout: 15000, windowsHide: true },
      (err, stdout, stderr) => {
        if (err) reject(new Error(stderr || err.message));
        else resolve(String(stdout || "").trim());
      }
    );
  });
}

async function httpGetBuffer(url, redirects = 4) {
  // Prefer Electron net.fetch so Windows system proxy / VPN works seamlessly for overseas wallpaper sources
  if (net && typeof net.fetch === "function") {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 16000);
    try {
      const resp = await net.fetch(url, {
        headers: { "User-Agent": UA },
        signal: ctrl.signal,
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const ab = await resp.arrayBuffer();
      if (ab.byteLength > 35 * 1024 * 1024) throw new Error("图片体积过大");
      return Buffer.from(ab);
    } finally {
      clearTimeout(timer);
    }
  }
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const mod = u.protocol === "https:" ? https : http;
    const req = mod.get(url, { headers: { "User-Agent": UA }, timeout: 15000 }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects > 0) {
        res.resume();
        const nextUrl = new URL(res.headers.location, url).toString();
        httpGetBuffer(nextUrl, redirects - 1).then(resolve, reject);
        return;
      }
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`HTTP ${res.statusCode}`));
        return;
      }
      const chunks = [];
      let total = 0;
      const MAX = 35 * 1024 * 1024;
      res.on("data", (c) => {
        total += c.length;
        if (total > MAX) { req.destroy(new Error("图片体积过大")); return; }
        chunks.push(c);
      });
      res.on("end", () => resolve(Buffer.concat(chunks)));
      res.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new Error("下载超时")));
    req.on("error", reject);
  });
}

const REMOTE_API_HOSTS = new Set(["wallhaven.cc", "picsum.photos", "www.reddit.com", "api.nasa.gov"]);

async function fetchRemoteWallpaperJson(url) {
  let u;
  try { u = new URL(String(url || "")); } catch { return { ok: false, error: "无效地址" }; }
  if (u.protocol !== "https:" || !REMOTE_API_HOSTS.has(u.hostname)) {
    return { ok: false, error: "不在允许的外网壁纸源列表中" };
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 11000);
  try {
    const resp = await net.fetch(u.toString(), {
      headers: { "User-Agent": UA, "Accept": "application/json,text/plain,*/*" },
      signal: ctrl.signal,
    });
    if (!resp.ok) return { ok: false, error: `HTTP ${resp.status}` };
    const data = await resp.json();
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err && err.name === "AbortError" ? "连接超时（需要代理/外网）" : (err?.message || "无法连接外网源") };
  } finally {
    clearTimeout(timer);
  }
}

async function httpGetJson(url) {
  const buf = await httpGetBuffer(url);
  return JSON.parse(buf.toString("utf8"));
}

function hwndOf(bw) {
  if (!bw || bw.isDestroyed()) return 0;
  try {
    const buf = bw.getNativeWindowHandle();
    if (!buf || buf.length < 4) return 0;
    return buf.length >= 8 ? Number(buf.readBigUInt64LE(0)) : buf.readUInt32LE(0);
  } catch {
    return 0;
  }
}

async function applyWindowsStaticWallpaper(filePath, fit = "fill") {
  const absPath = path.resolve(filePath);
  const styleMap = { fill: "10", fit: "6", stretch: "2", center: "0" };
  const styleVal = styleMap[fit] || "10";
  const escaped = absPath.replace(/'/g, "''");
  const ps = `
$ErrorActionPreference = 'Stop'
Set-ItemProperty -Path 'HKCU:\\Control Panel\\Desktop' -Name WallpaperStyle -Value '${styleVal}'
Set-ItemProperty -Path 'HKCU:\\Control Panel\\Desktop' -Name TileWallpaper -Value '0'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class SHWpSetter {
  [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  public static extern bool SystemParametersInfo(int uAction, int uParam, string lpvParam, int fuWinIni);
}
"@
[SHWpSetter]::SystemParametersInfo(20, 0, '${escaped}', 3) | Out-Null
`;
  await runPsEncoded(ps);
}

async function attachWindowToDesktopWorkerW(hwnd, w, h) {
  if (!hwnd || process.platform !== "win32") return false;
  const ps = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class SHWorkerW {
  public delegate bool EnumWindowsProc(IntPtr hwnd, IntPtr lParam);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string cls, string name);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string name);
  [DllImport("user32.dll")] public static extern IntPtr SendMessageTimeout(IntPtr hwnd, uint msg, UIntPtr wParam, IntPtr lParam, uint flags, uint timeout, out UIntPtr res);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc proc, IntPtr lParam);
  [DllImport("user32.dll")] public static extern IntPtr SetParent(IntPtr child, IntPtr newParent);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hwnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr hwnd, int idx);
  [DllImport("user32.dll")] public static extern int SetWindowLong(IntPtr hwnd, int idx, int val);

  public static bool Attach(long rawHwnd, int w, int h) {
    IntPtr target = new IntPtr(rawHwnd);
    IntPtr progman = FindWindow("Progman", null);
    if (progman == IntPtr.Zero) return false;
    UIntPtr res;
    SendMessageTimeout(progman, 0x052C, new UIntPtr(0xD), new IntPtr(1), 0x0000, 1000, out res);
    IntPtr workerw = IntPtr.Zero;
    EnumWindows((top, lp) => {
      IntPtr defView = FindWindowEx(top, IntPtr.Zero, "SHELLDLL_DefView", null);
      if (defView != IntPtr.Zero) {
        workerw = FindWindowEx(IntPtr.Zero, top, "WorkerW", null);
      }
      return true;
    }, IntPtr.Zero);
    if (workerw == IntPtr.Zero) workerw = progman;
    int ex = GetWindowLong(target, -20);
    SetWindowLong(target, -20, (ex | 0x00000080 | 0x08000000) & (~0x00040000));
    SetParent(target, workerw);
    SetWindowPos(target, IntPtr.Zero, 0, 0, w, h, 0x0010 | 0x0040);
    return true;
  }
}
"@
[SHWorkerW]::Attach(${hwnd}, ${Math.round(w)}, ${Math.round(h)})
`;
  const out = await runPsEncoded(ps);
  return /True/i.test(out);
}

async function refreshDesktopWall() {
  if (process.platform !== "win32") return;
  const ps = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class SHWpRefresh {
  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern bool SystemParametersInfo(int uAction, int uParam, string lpvParam, int fuWinIni);
}
"@
$cur = (Get-ItemProperty -Path 'HKCU:\\Control Panel\\Desktop' -Name Wallpaper -ErrorAction SilentlyContinue).Wallpaper
if ($cur) { [SHWpRefresh]::SystemParametersInfo(20, 0, $cur, 3) | Out-Null }
`;
  try { await runPsEncoded(ps); } catch {}
}

class WallpaperEngine {
  constructor(userDataDir, { getBaseUrl, onStateChange, onNotice } = {}) {
    this.userDataDir = userDataDir;
    this.cacheDir = path.join(userDataDir, "wallpapers");
    this.statePath = path.join(userDataDir, "wallpaper-state.json");
    this.getBaseUrl = getBaseUrl || (() => "https://www.cyagent.bond/oil/");
    this.onStateChange = onStateChange || (() => {});
    this.onNotice = onNotice || (() => {});

    this.liveWin = null;
    this.videoServer = null;
    this.videoPort = 0;
    this.videoToken = crypto.randomBytes(12).toString("hex");
    this.videoFile = "";
    this.autoTimer = null;
    this.paused = false;
    this.recentIds = [];

    this.state = {
      mode: "none", // none | static | live
      currentId: "",
      currentTitle: "",
      currentPath: "",
      liveScene: "",
      liveLocalFile: "",
      fit: "fill",
      autoMin: 0,
      liveSpeed: 1,
      autoPauseFs: true,
    };

    this._loadState();
    this._restartAutoTimer();
  }

  _loadState() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.statePath, "utf8"));
      if (raw && typeof raw === "object") {
        this.state = { ...this.state, ...raw };
      }
    } catch {}
  }

  _saveState() {
    try {
      fs.mkdirSync(path.dirname(this.statePath), { recursive: true });
      fs.writeFileSync(this.statePath, JSON.stringify(this.state, null, 2));
    } catch {}
  }

  _emit() {
    this._saveState();
    this.onStateChange(this.getState());
  }

  getState() {
    return {
      ...this.state,
      liveRunning: Boolean(this.liveWin && !this.liveWin.isDestroyed()),
      paused: this.paused,
    };
  }

  _cleanupCache() {
    try {
      const files = fs.readdirSync(this.cacheDir)
        .filter((f) => f.startsWith("wp-"))
        .map((f) => {
          const full = path.join(this.cacheDir, f);
          return { full, mtime: fs.statSync(full).mtimeMs };
        })
        .sort((a, b) => b.mtime - a.mtime);
      for (const old of files.slice(20)) {
        if (old.full !== this.state.currentPath) {
          try { fs.unlinkSync(old.full); } catch {}
        }
      }
    } catch {}
  }

  _restartAutoTimer() {
    clearInterval(this.autoTimer);
    this.autoTimer = null;
    const mins = Number(this.state.autoMin) || 0;
    if (mins > 0) {
      this.autoTimer = setInterval(() => {
        if (this.state.mode === "live") return;
        this.randomWallpaper("all", true).catch(() => {});
      }, mins * 60 * 1000);
    }
  }

  async _ensureVideoServer() {
    if (this.videoServer && this.videoPort) return this.videoPort;
    return new Promise((resolve, reject) => {
      const srv = http.createServer((req, res) => {
        try {
          const u = new URL(req.url, "http://127.0.0.1");
          if (u.pathname !== `/v/${this.videoToken}` || !this.videoFile || !fs.existsSync(this.videoFile)) {
            res.writeHead(404);
            res.end();
            return;
          }
          const stat = fs.statSync(this.videoFile);
          const ext = path.extname(this.videoFile).toLowerCase();
          const mime = ext === ".webm" ? "video/webm" : "video/mp4";
          const range = req.headers.range;
          if (range) {
            const m = /bytes=(\d+)-(\d*)/.exec(range);
            const start = m ? parseInt(m[1], 10) : 0;
            const end = m && m[2] ? parseInt(m[2], 10) : stat.size - 1;
            res.writeHead(206, {
              "Content-Range": `bytes ${start}-${end}/${stat.size}`,
              "Accept-Ranges": "bytes",
              "Content-Length": end - start + 1,
              "Content-Type": mime,
              "Access-Control-Allow-Origin": "*",
            });
            fs.createReadStream(this.videoFile, { start, end }).pipe(res);
          } else {
            res.writeHead(200, {
              "Content-Length": stat.size,
              "Content-Type": mime,
              "Accept-Ranges": "bytes",
              "Access-Control-Allow-Origin": "*",
            });
            fs.createReadStream(this.videoFile).pipe(res);
          }
        } catch {
          res.writeHead(500);
          res.end();
        }
      });
      srv.on("error", reject);
      srv.listen(0, "127.0.0.1", () => {
        this.videoServer = srv;
        this.videoPort = srv.address().port;
        resolve(this.videoPort);
      });
    });
  }

  async stopLiveWallpaper(silent = false) {
    if (this.liveWin && !this.liveWin.isDestroyed()) {
      try { this.liveWin.destroy(); } catch {}
    }
    this.liveWin = null;
    this.paused = false;
    if (this.state.mode === "live") {
      this.state.mode = this.state.currentPath ? "static" : "none";
      this.state.liveScene = "";
      this.state.liveLocalFile = "";
      this._emit();
    }
    await refreshDesktopWall();
    if (!silent) this.onNotice("壁纸引擎", "已关闭动态壁纸并还原静态桌面");
    return { ok: true, state: this.getState() };
  }

  async setStaticFromFile(filePath, { id = "", title = "", fit } = {}) {
    if (!filePath || !fs.existsSync(filePath)) {
      return { ok: false, error: "壁纸文件不存在" };
    }
    if (this.liveWin && !this.liveWin.isDestroyed()) {
      await this.stopLiveWallpaper(true);
    }
    const useFit = fit || this.state.fit || "fill";
    await applyWindowsStaticWallpaper(filePath, useFit);
    this.state = {
      ...this.state,
      mode: "static",
      currentId: id || `local-${path.basename(filePath)}`,
      currentTitle: title || path.basename(filePath),
      currentPath: path.resolve(filePath),
      liveScene: "",
      liveLocalFile: "",
      fit: useFit,
    };
    this._emit();
    return { ok: true, state: this.getState() };
  }

  async setStaticFromUrl({ id = "", url = "", title = "", fit } = {}) {
    if (!/^https?:\/\//i.test(String(url || ""))) {
      return { ok: false, error: "无效的壁纸地址" };
    }
    fs.mkdirSync(this.cacheDir, { recursive: true });
    const hash = crypto.createHash("md5").update(url).digest("hex").slice(0, 12);
    const extMatch = /\.(jpg|jpeg|png|webp|bmp)(?:\?|$)/i.exec(url);
    const ext = extMatch ? `.${extMatch[1].toLowerCase()}` : ".jpg";
    const dest = path.join(this.cacheDir, `wp-${hash}${ext}`);
    if (!fs.existsSync(dest) || fs.statSync(dest).size < 4096) {
      const buf = await httpGetBuffer(url);
      if (buf.length < 2048) throw new Error("图片数据不完整");
      fs.writeFileSync(dest, buf);
    }
    this._cleanupCache();
    return this.setStaticFromFile(dest, { id, title: title || "高清桌面壁纸", fit });
  }

  async setLiveWallpaper({ scene = "nebula", title = "", localFile = "", speed, autoPauseFs } = {}) {
    const useSpeed = Number.isFinite(Number(speed)) ? Number(speed) : (this.state.liveSpeed || 1);
    const useAutoPause = typeof autoPauseFs === "boolean" ? autoPauseFs : (this.state.autoPauseFs !== false);
    const isVideo = scene === "video" && localFile && fs.existsSync(localFile);
    let srcParam = "";
    if (isVideo) {
      this.videoFile = path.resolve(localFile);
      const port = await this._ensureVideoServer();
      srcParam = `&src=${encodeURIComponent(`http://127.0.0.1:${port}/v/${this.videoToken}?t=${Date.now()}`)}`;
    }
    const base = this.getBaseUrl();
    const targetUrl = `${base}live_wallpaper.html?scene=${encodeURIComponent(isVideo ? "video" : scene)}&speed=${useSpeed}&fps=30${srcParam}`;

    const disp = screen.getPrimaryDisplay();
    const { width, height } = disp.bounds;

    if (!this.liveWin || this.liveWin.isDestroyed()) {
      this.liveWin = new BrowserWindow({
        x: 0,
        y: 0,
        width,
        height,
        frame: false,
        transparent: false,
        backgroundColor: "#060913",
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        focusable: false,
        skipTaskbar: true,
        hasShadow: false,
        show: false,
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          backgroundThrottling: false,
        },
      });
      this.liveWin.setIgnoreMouseEvents(true);
      this.liveWin.once("ready-to-show", async () => {
        if (!this.liveWin || this.liveWin.isDestroyed()) return;
        this.liveWin.showInactive();
        const h = hwndOf(this.liveWin);
        try {
          await attachWindowToDesktopWorkerW(h, width, height);
        } catch {}
      });
    }
    await this.liveWin.loadURL(targetUrl).catch(() => {});

    this.state = {
      ...this.state,
      mode: "live",
      currentId: isVideo ? `video-${path.basename(localFile)}` : `live-${scene}`,
      currentTitle: title || (isVideo ? path.basename(localFile) : scene),
      liveScene: isVideo ? "video" : scene,
      liveLocalFile: isVideo ? path.resolve(localFile) : "",
      liveSpeed: useSpeed,
      autoPauseFs: useAutoPause,
    };
    this._emit();
    return { ok: true, state: this.getState() };
  }

  setPaused(flag) {
    const next = Boolean(flag);
    if (this.paused === next) return;
    this.paused = next;
    if (this.liveWin && !this.liveWin.isDestroyed()) {
      this.liveWin.webContents.executeJavaScript(`window.__wpSetPaused && window.__wpSetPaused(${next})`).catch(() => {});
    }
  }

  onFullscreenChange(isFs) {
    if (this.state.mode !== "live") return;
    if (this.state.autoPauseFs !== false) {
      this.setPaused(Boolean(isFs));
    }
  }

  async setConfig(patch = {}) {
    if (!patch || typeof patch !== "object") return this.getState();
    const prevFit = this.state.fit;
    const prevAuto = this.state.autoMin;
    const prevSpeed = this.state.liveSpeed;
    if (["fill", "fit", "stretch", "center"].includes(patch.fit)) this.state.fit = patch.fit;
    if (Number.isFinite(Number(patch.autoMin))) this.state.autoMin = Math.max(0, Math.min(1440, Number(patch.autoMin)));
    if (Number.isFinite(Number(patch.liveSpeed))) this.state.liveSpeed = Math.max(0.2, Math.min(2.5, Number(patch.liveSpeed)));
    if (typeof patch.autoPauseFs === "boolean") this.state.autoPauseFs = patch.autoPauseFs;

    if (prevAuto !== this.state.autoMin) this._restartAutoTimer();
    if (prevFit !== this.state.fit && this.state.mode === "static" && this.state.currentPath && fs.existsSync(this.state.currentPath)) {
      await applyWindowsStaticWallpaper(this.state.currentPath, this.state.fit).catch(() => {});
    }
    if (prevSpeed !== this.state.liveSpeed && this.liveWin && !this.liveWin.isDestroyed()) {
      this.liveWin.webContents.executeJavaScript(`window.__wpSetConfig && window.__wpSetConfig({ speed: ${this.state.liveSpeed} })`).catch(() => {});
    }
    this._emit();
    return this.getState();
  }

  async downloadToUserFolder({ url = "", title = "wallpaper" } = {}) {
    if (!/^https?:\/\//i.test(String(url || ""))) {
      return { ok: false, error: "无效的壁纸链接" };
    }
    const extMatch = /\.(jpg|jpeg|png|webp|bmp)(?:\?|$)/i.exec(url);
    const ext = extMatch ? `.${extMatch[1].toLowerCase()}` : ".jpg";
    const safeName = String(title || "wallpaper").replace(/[\\/:*?"<>|\r\n]+/g, "_").trim().slice(0, 48) || "wallpaper";
    const defaultDir = (() => { try { return app.getPath("downloads"); } catch { return this.cacheDir; } })();
    const res = await dialog.showSaveDialog({
      title: "保存高清原图壁纸",
      defaultPath: path.join(defaultDir, safeName.endsWith(ext) ? safeName : `${safeName}${ext}`),
      filters: [{ name: "高清图片", extensions: ["jpg", "jpeg", "png", "webp"] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    try {
      const buf = await httpGetBuffer(url);
      if (buf.length < 1024) return { ok: false, error: "下载内容为空" };
      fs.writeFileSync(res.filePath, buf);
      return { ok: true, filePath: res.filePath };
    } catch (err) {
      return { ok: false, error: err?.message || "下载失败" };
    }
  }

  async fetchRemoteJson(url) {
    return fetchRemoteWallpaperJson(url);
  }

  async pickLocalWallpaper({ fit, speed, autoPauseFs } = {}) {
    const res = await dialog.showOpenDialog({
      title: "选择本地图片或动态视频壁纸",
      properties: ["openFile"],
      filters: [
        { name: "图片与视频壁纸", extensions: ["jpg", "jpeg", "png", "webp", "bmp", "mp4", "webm"] },
        { name: "高清图片壁纸", extensions: ["jpg", "jpeg", "png", "webp", "bmp"] },
        { name: "动态视频壁纸", extensions: ["mp4", "webm"] },
      ],
    });
    if (res.canceled || !res.filePaths || !res.filePaths.length) {
      return { ok: false, canceled: true };
    }
    const file = res.filePaths[0];
    const ext = path.extname(file).toLowerCase();
    if (ext === ".mp4" || ext === ".webm") {
      const r = await this.setLiveWallpaper({ scene: "video", localFile: file, title: path.basename(file), speed, autoPauseFs });
      return { ...r, title: path.basename(file) };
    }
    const r = await this.setStaticFromFile(file, { fit });
    return { ...r, title: path.basename(file) };
  }

  async _fetchRandomPool(cid = "all") {
    const pool = [];
    if (cid === "all" || cid === "bing") {
      try {
        const d = await httpGetJson("https://cn.bing.com/HPImageArchive.aspx?format=js&idx=0&n=8&mkt=zh-CN");
        for (const img of d.images || []) {
          if (!img.urlbase) continue;
          pool.push({
            id: `bing-${img.enddate || pool.length}`,
            title: img.title || String(img.copyright || "必应每日 4K").split("(")[0].trim(),
            url: `https://cn.bing.com${img.urlbase}_UHD.jpg`,
          });
        }
      } catch {}
    }
    const cids = cid === "all" ? ["36", "9", "10", "26"] : (cid === "bing" ? [] : [cid]);
    const pickCid = cids.length ? cids[Math.floor(Math.random() * cids.length)] : null;
    if (pickCid) {
      try {
        const start = Math.floor(Math.random() * 60);
        const url = pickCid === "hot"
          ? `http://wallpaper.apc.360.cn/index.php?c=WallPaper&a=getAppsByOrder&order=create_time&start=${start}&count=20&from=360chrome`
          : `http://wallpaper.apc.360.cn/index.php?c=WallPaper&a=getAppsByCategory&cid=${encodeURIComponent(pickCid)}&start=${start}&count=20&from=360chrome`;
        const d = await httpGetJson(url);
        for (const it of d.data || []) {
          if (it.ad_id || !it.url) continue;
          const u = String(it.url).replace(/^http:\/\//i, "https://");
          const t = String(it.utag || "4K 精选壁纸").trim().split(/\s+/).slice(0, 3).join(" · ");
          pool.push({ id: `360-${it.id}`, title: t || "4K 精选壁纸", url: u });
        }
      } catch {}
    }
    return pool;
  }

  async randomWallpaper(cid = "all", silent = false) {
    const pool = await this._fetchRandomPool(cid);
    if (!pool.length) return { ok: false, error: "暂时无法连接壁纸源，请稍后重试" };
    const fresh = pool.filter((x) => !this.recentIds.includes(x.id));
    const pick = (fresh.length ? fresh : pool)[Math.floor(Math.random() * (fresh.length ? fresh.length : pool.length))];
    this.recentIds.push(pick.id);
    if (this.recentIds.length > 30) this.recentIds = this.recentIds.slice(-30);
    const res = await this.setStaticFromUrl({ id: pick.id, url: pick.url, title: pick.title });
    if (res.ok && !silent) {
      this.onNotice("壁纸已切换", pick.title);
    }
    return { ...res, item: pick };
  }

  restoreOnBoot() {
    if (this.state.mode === "live" && this.state.liveScene) {
      if (this.state.liveScene === "video" && (!this.state.liveLocalFile || !fs.existsSync(this.state.liveLocalFile))) {
        return;
      }
      setTimeout(() => {
        this.setLiveWallpaper({
          scene: this.state.liveScene,
          title: this.state.currentTitle,
          localFile: this.state.liveLocalFile,
          speed: this.state.liveSpeed,
          autoPauseFs: this.state.autoPauseFs,
        }).catch(() => {});
      }, 2500);
    }
  }

  destroy() {
    clearInterval(this.autoTimer);
    if (this.liveWin && !this.liveWin.isDestroyed()) {
      try { this.liveWin.destroy(); } catch {}
    }
    if (this.videoServer) {
      try { this.videoServer.close(); } catch {}
    }
  }
}

module.exports = { WallpaperEngine };
