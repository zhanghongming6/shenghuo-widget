"use strict";
/**
 * 生活晴雨表挂件 v1.1 · Electron 主进程
 * 顶部吸附 + 5秒自动收起与鼠标移入丝滑展出（带开关与延迟可调）
 * 全屏自动避让 / 老板键(Alt+Shift+B) / 灵动岛紧凑态 / 游戏低耗模式
 * 系统通知 / 多屏选择 / 托盘实时硬件提示 / 开机自启
 */
const { app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage, shell, globalShortcut, Notification, dialog } = require("electron");
const path = require("path");
const fs = require("fs");
const os = require("os");
const https = require("https");
const crypto = require("crypto");
const { spawn, execFile } = require("child_process");
const { HardwareMonitor } = require("./hardware");
const { ActivityTracker } = require("./activity");
const { WallpaperEngine } = require("./wallpaper");
const { PetManager } = require("./pet/pet-manager");
const { HTTPS_ORIGIN, LEGACY_DEFAULT, migrationTarget, migrateStorage } = require("./origin-migration");

// Disable GPU hardware compositing for transparent frameless overlay window:
// prevents AMD/Intel iGPU MPO & dxgkrnl KERNEL_MODE_HEAP_CORRUPTION (0x13A) on HiDPI laptops
app.disableHardwareAcceleration();
// Prevent Win11 occlusion throttling on desktop-layer widget & cap V8 heap for low memory footprint
app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion,HardwareMediaKeyHandling");
app.commandLine.appendSwitch("js-flags", "--max-old-space-size=192");

// Global crash shields: log diagnostics (capped) & never silently crash tray app on transient errors
function logFatal(tag, err) {
  try {
    const p = path.join(app.getPath("userData"), "crash.log");
    const msg = `[${new Date().toISOString()}] ${tag}: ${err && err.stack ? err.stack : String(err)}\n`;
    let prev = "";
    try { prev = fs.readFileSync(p, "utf8").slice(-45000); } catch {}
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, prev + msg, "utf8");
  } catch {}
}
process.on("uncaughtException", (err) => logFatal("uncaughtException", err));
process.on("unhandledRejection", (err) => logFatal("unhandledRejection", err));

const BAR_H = 46;
const ISLAND_H = 38;
const ISLAND_W = 420;
const PEEK_W = 116;
const PEEK_H = 38;
const PEEK_VISIBLE = 3;
const SNAP_PX = 36;
const DEFAULT_URL = HTTPS_ORIGIN + "/oil/widget.html";
const ALLOWED_ORIGINS = ["https://cyagent.bond", HTTPS_ORIGIN];

const DEFAULT_CFG = {
  serverUrl: DEFAULT_URL,
  width: 1180,
  x: null,
  y: null,
  dock: "top", // top | free
  align: "center", // left | center | right | full | custom
  autoHide: false,
  autoHideDelay: 5, // seconds (3 / 5 / 10 / 15)
  autoHideAnim: true,
  autoHideFullscreen: false,
  compactMode: false,
  bossMode: false,
  gameMode: false,
  alwaysOnTop: true,
  opacity: 0.96,
  clickThrough: false,
  autoStart: false,
  displayId: null,
  widgetStyle: "bar", // bar | card
  cardCorner: "top-right", // top-right | bottom-right | top-left | bottom-left | free
  cardSize: "md", // sm | md | lg
  cardDesktopLayer: true, // keep behind normal windows in card mode
  cardX: null,
  cardY: null,
  activityEnabled: true,
  activityPaused: false,
  activityReturnRemind: true,
  activityIdleMin: 5,
  activityBlacklist: "",
  daysEnabled: true,
  daysSnap: "top-right", // top-right | bottom-right | top-left | bottom-left | left | right | top | bottom | free
  daysX: null,
  daysY: null,
  daysW: 640,
  daysH: 516,
  daysOpacity: 0.96,
  daysDesktopLayer: true, // true = keep below other apps; false = always on top
  daysClickThrough: false,
};

const CARD_DIMS = {
  sm: { w: 236, h: 256 },
  md: { w: 272, h: 294 },
  lg: { w: 312, h: 336 },
};

let cfg = { ...DEFAULT_CFG };
let win = null;
let daysWin = null;
let fullWin = null;
let scratchWin = null;
let wallpaperWin = null;
let alarmsWin = null;
let alarmRingWin = null;
let tray = null;
let hw = null;
let activity = null;
let wpEngine = null;
let pet = null;
let expanded = false;
let expandedH = BAR_H;
let hiddenUp = false;
let manualCollapsed = false;
let collapseWaitLeave = false;
let collapseCooldownUntil = 0;
let compactCollapsed = false;
let fsHidden = false;
let userHidden = false;
let lastInside = Date.now();
let animTimer = null;
let suppressMoved = 0;
let suppressDaysMoved = 0;
let daysGuardProc = null;
let daysGuardHwnd = "";
const DAYS_SNAP_PX = 28;
const DAYS_MARGIN = 12;
let pollTimer = null;
let hwTimer = null;
let tipTimer = null;
let quitting = false;

const IS_PORTABLE = Boolean(process.env.PORTABLE_EXECUTABLE_FILE);
let activeDownloadReq = null;
let updateState = {
  status: "idle", // idle | checking | available | latest | downloading | ready | installing | error
  currentVersion: "",
  version: "",
  releasedAt: "",
  notes: "",
  downloadUrl: "",
  sha256: "",
  size: 0,
  transferred: 0,
  total: 0,
  percent: 0,
  filePath: "",
  isPortable: IS_PORTABLE,
  error: "",
};

const cfgPath = () => path.join(app.getPath("userData"), "widget-config.json");

function loadCfg() {
  try {
    const raw = JSON.parse(fs.readFileSync(cfgPath(), "utf8"));
    cfg = { ...DEFAULT_CFG, ...raw };
    return raw.serverUrl || LEGACY_DEFAULT + "/oil/widget.html";
  } catch {
    cfg = { ...DEFAULT_CFG };
    return LEGACY_DEFAULT + "/oil/widget.html";
  }
}

function saveCfg() {
  try {
    const p = cfgPath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    const tmp = `${p}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2), "utf8");
    fs.renameSync(tmp, p);
  } catch {}
}

function originOf(url) {
  try { return new URL(url).origin; } catch { return ""; }
}

function isAllowedUrl(url) {
  return ALLOWED_ORIGINS.includes(originOf(url));
}

function getDisplaysList() {
  const pri = screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map((d, idx) => ({
    id: d.id,
    label: `显示器 ${idx + 1}${d.id === pri ? " (主屏)" : ""} · ${d.bounds.width}×${d.bounds.height}`,
  }));
}

function currentDisplay() {
  if (cfg.displayId) {
    const d = screen.getAllDisplays().find((x) => x.id === cfg.displayId);
    if (d) return d;
  }
  if (win) return screen.getDisplayMatching(win.getBounds());
  return screen.getPrimaryDisplay();
}

function syncDisplayInfo() {
  if (!hw) return;
  try {
    const d = currentDisplay();
    if (d) {
      hw.setDisplayInfo({
        hz: d.displayFrequency || null,
        width: d.bounds?.width || null,
        height: d.bounds?.height || null,
      });
    }
  } catch {}
}

function curHeight() {
  if (expanded) return expandedH;
  if (cfg.compactMode && compactCollapsed) return ISLAND_H;
  return BAR_H;
}

function targetWidth(wa) {
  if (cfg.compactMode && compactCollapsed && !expanded) {
    return Math.min(ISLAND_W, wa.width - 16);
  }
  return cfg.align === "full" ? wa.width : Math.min(Math.max(520, cfg.width), wa.width);
}

function computePeekBounds(display) {
  const wa = display.workArea;
  const full = computeDockedBounds(display);
  const cx = full.x + Math.round(full.width / 2);
  const x = Math.min(Math.max(wa.x + 12, cx - Math.round(PEEK_W / 2)), wa.x + wa.width - PEEK_W - 12);
  // Keep window >=38px tall so Windows never clamps it, and tuck 35px above top edge -> only 3px hairline visible
  return { x, y: wa.y - (PEEK_H - PEEK_VISIBLE), width: PEEK_W, height: PEEK_H };
}

function computeDockedBounds(display) {
  const wa = display.workArea;
  const width = targetWidth(wa);
  let x = wa.x + Math.round((wa.width - width) / 2);
  if (cfg.align === "left") x = wa.x + 8;
  if (cfg.align === "right") x = wa.x + wa.width - width - 8;
  if (cfg.align === "full" && !(cfg.compactMode && compactCollapsed && !expanded)) x = wa.x;
  if (cfg.align === "custom" && Number.isFinite(cfg.x)) x = Math.min(Math.max(wa.x, cfg.x), wa.x + wa.width - width);
  x = Math.min(Math.max(wa.x, x), wa.x + wa.width - width);
  return { x, y: wa.y, width, height: curHeight() };
}

function setBoundsQuiet(b) {
  if (!win || win.isDestroyed()) return;
  suppressMoved = Date.now();
  win.setBounds({ x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) });
}

function deskHelperPath() {
  const raw = path.join(__dirname, "assets", "desk-helper.exe");
  const unpacked = raw.replace("app.asar", "app.asar.unpacked");
  return fs.existsSync(unpacked) ? unpacked : raw;
}

function hwndOf(targetWin) {
  if (!targetWin || targetWin.isDestroyed()) return "";
  try {
    const buf = targetWin.getNativeWindowHandle();
    return buf.length >= 8 ? buf.readBigInt64LE(0).toString() : String(buf.readInt32LE(0));
  } catch {
    return "";
  }
}

function ensureDeskHelper() {
  if (process.platform !== "win32" || quitting) return null;
  if (daysGuardProc && !daysGuardProc.killed && daysGuardProc.stdin && !daysGuardProc.stdin.destroyed) {
    return daysGuardProc;
  }
  const helperExe = deskHelperPath();
  if (!fs.existsSync(helperExe)) return null;
  try {
    const child = spawn(helperExe, [String(process.pid)], {
      windowsHide: true,
      stdio: ["pipe", "ignore", "ignore"],
    });
    child.on("exit", () => {
      if (daysGuardProc === child) {
        daysGuardProc = null;
        daysGuardHwnd = "";
      }
    });
    daysGuardProc = child;
    return child;
  } catch {
    return null;
  }
}

function sendDeskHelperCmd(cmd) {
  try {
    const p = ensureDeskHelper();
    if (p && p.stdin && !p.stdin.destroyed) {
      p.stdin.write(`${cmd}\n`);
      return true;
    }
  } catch {}
  return false;
}

function applyDesktopWidgetWin32(targetWin, toBottom = true, applyStyle = true) {
  if (process.platform !== "win32" || !targetWin || targetWin.isDestroyed()) return;
  const h = hwndOf(targetWin);
  if (!h) return;
  if (toBottom) sendDeskHelperCmd(`BOTTOM ${h}`);
  else if (applyStyle) sendDeskHelperCmd(`TOOLWIN ${h}`);
}

function stopDaysDesktopGuard() {
  const prev = daysGuardHwnd;
  daysGuardHwnd = "";
  if (daysGuardProc && !daysGuardProc.killed) {
    try {
      if (daysGuardProc.stdin && !daysGuardProc.stdin.destroyed) {
        daysGuardProc.stdin.write(prev ? `UNPIN ${prev}\n` : "UNPIN\n");
      }
    } catch {}
  }
}

function shutdownDeskHelper() {
  daysGuardHwnd = "";
  if (daysGuardProc) {
    try { daysGuardProc.stdin && !daysGuardProc.stdin.destroyed && daysGuardProc.stdin.write("QUIT\n"); } catch {}
    try { daysGuardProc.kill(); } catch {}
    daysGuardProc = null;
  }
}

function startDaysDesktopGuard() {
  if (process.platform !== "win32" || !daysWin || daysWin.isDestroyed()) return;
  if (!cfg.daysEnabled || cfg.daysDesktopLayer === false) {
    stopDaysDesktopGuard();
    return;
  }
  const h = hwndOf(daysWin);
  if (!h) return;
  daysGuardHwnd = h;
  sendDeskHelperCmd(`PIN ${h}`);
}

function sendWindowToBottom(targetWin = win) {
  applyDesktopWidgetWin32(targetWin, true, false);
}

function daysWidgetUrl() {
  return `${baseWidgetUrl()}days.html`;
}

function getDaysStatePayload() {
  return {
    visible: Boolean(daysWin && !daysWin.isDestroyed() && daysWin.isVisible()),
    daysEnabled: Boolean(cfg.daysEnabled),
    daysSnap: cfg.daysSnap || "top-right",
    daysW: cfg.daysW,
    daysH: cfg.daysH,
    daysOpacity: cfg.daysOpacity,
    daysDesktopLayer: cfg.daysDesktopLayer !== false,
    daysClickThrough: Boolean(cfg.daysClickThrough),
    version: app.getVersion(),
  };
}

function sendDaysState() {
  const payload = getDaysStatePayload();
  if (daysWin && !daysWin.isDestroyed()) daysWin.webContents.send("days:state", payload);
  if (win && !win.isDestroyed()) win.webContents.send("days:state", payload);
}

function applyDaysFlags() {
  if (!daysWin || daysWin.isDestroyed()) return;
  daysWin.setSkipTaskbar(true);
  if (cfg.daysDesktopLayer !== false) {
    daysWin.setAlwaysOnTop(false);
    // Apply WS_EX_TOOLWINDOW without blind HWND_BOTTOM (DeskPinGuard places strictly above desktop wallpaper)
    applyDesktopWidgetWin32(daysWin, false, true);
    if (cfg.daysEnabled) startDaysDesktopGuard();
    else stopDaysDesktopGuard();
  } else {
    stopDaysDesktopGuard();
    daysWin.setAlwaysOnTop(true, "floating");
    applyDesktopWidgetWin32(daysWin, false, true);
  }
  daysWin.setIgnoreMouseEvents(Boolean(cfg.daysClickThrough), { forward: true });
}

function setDaysBoundsQuiet(b) {
  if (!daysWin || daysWin.isDestroyed()) return;
  suppressDaysMoved = Date.now();
  const wasRes = daysWin.isResizable();
  if (!wasRes) daysWin.setResizable(true);
  daysWin.setBounds({
    x: Math.round(b.x),
    y: Math.round(b.y),
    width: Math.round(b.width),
    height: Math.round(b.height),
  });
  if (!wasRes) daysWin.setResizable(false);
}

function computeDaysBounds(display = null, forceSnap = false) {
  const d = display || (daysWin && !daysWin.isDestroyed() ? screen.getDisplayMatching(daysWin.getBounds()) : currentDisplay());
  const wa = d.workArea;
  const w = Math.min(Math.max(240, Number(cfg.daysW) || 640), wa.width - 24);
  const h = Math.min(Math.max(260, Number(cfg.daysH) || 516), wa.height - 64);
  const snap = cfg.daysSnap || "top-right";
  let x;
  let y;
  if (forceSnap || !Number.isFinite(cfg.daysX) || !Number.isFinite(cfg.daysY)) {
    if (snap === "top-left") { x = wa.x + DAYS_MARGIN; y = wa.y + 56; }
    else if (snap === "bottom-left") { x = wa.x + DAYS_MARGIN; y = wa.y + wa.height - h - DAYS_MARGIN; }
    else if (snap === "bottom-right") { x = wa.x + wa.width - w - DAYS_MARGIN; y = wa.y + wa.height - h - DAYS_MARGIN; }
    else { x = wa.x + wa.width - w - DAYS_MARGIN; y = wa.y + 56; }
  } else {
    x = cfg.daysX;
    y = cfg.daysY;
  }
  x = Math.min(Math.max(wa.x + 4, x), wa.x + wa.width - w - 4);
  y = Math.min(Math.max(wa.y + 4, y), wa.y + wa.height - h - 4);
  return { x: Math.round(x), y: Math.round(y), width: Math.round(w), height: Math.round(h) };
}

function createDaysWidget() {
  if (daysWin && !daysWin.isDestroyed()) return;
  const b = computeDaysBounds(currentDisplay(), false);
  daysWin = new BrowserWindow({
    x: b.x,
    y: b.y,
    width: b.width,
    height: b.height,
    minWidth: 240,
    minHeight: 260,
    frame: false,
    transparent: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    show: false,
    backgroundColor: "#00000000",
    title: "生活晴雨表 · 日历与事件挂件",
    icon: path.join(__dirname, "assets", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      spellcheck: false,
    },
  });
  daysWin.loadURL(daysWidgetUrl()).catch(() => {});
  daysWin.once("ready-to-show", () => {
    applyDaysFlags();
    if (cfg.daysEnabled) daysWin.showInactive();
    sendDaysState();
  });
  daysWin.on("moved", () => {
    if (!daysWin || daysWin.isDestroyed()) return;
    if (Date.now() - suppressDaysMoved < 350) return;
    const nb = daysWin.getBounds();
    const wa = screen.getDisplayMatching(nb).workArea;
    const nearL = Math.abs(nb.x - wa.x) <= DAYS_SNAP_PX;
    const nearR = Math.abs((wa.x + wa.width) - (nb.x + nb.width)) <= DAYS_SNAP_PX;
    const nearT = Math.abs(nb.y - wa.y) <= DAYS_SNAP_PX;
    const nearB = Math.abs((wa.y + wa.height) - (nb.y + nb.height)) <= DAYS_SNAP_PX;

    let sx = nb.x;
    let sy = nb.y;
    if (nearL) sx = wa.x + DAYS_MARGIN;
    else if (nearR) sx = wa.x + wa.width - nb.width - DAYS_MARGIN;
    else sx = Math.min(Math.max(wa.x + 4, nb.x), wa.x + wa.width - nb.width - 4);

    if (nearT) sy = wa.y + DAYS_MARGIN;
    else if (nearB) sy = wa.y + wa.height - nb.height - DAYS_MARGIN;
    else sy = Math.min(Math.max(wa.y + 4, nb.y), wa.y + wa.height - nb.height - 4);

    let snap = "free";
    if (nearR && nearT) snap = "top-right";
    else if (nearR && nearB) snap = "bottom-right";
    else if (nearL && nearT) snap = "top-left";
    else if (nearL && nearB) snap = "bottom-left";
    else if (nearR) snap = "right";
    else if (nearL) snap = "left";
    else if (nearT) snap = "top";
    else if (nearB) snap = "bottom";

    cfg.daysX = Math.round(sx);
    cfg.daysY = Math.round(sy);
    cfg.daysSnap = snap;
    saveCfg();
    if (Math.abs(sx - nb.x) > 1 || Math.abs(sy - nb.y) > 1) {
      setDaysBoundsQuiet({ x: sx, y: sy, width: nb.width, height: nb.height });
    }
    sendDaysState();
  });
  daysWin.on("minimize", (e) => {
    if (!quitting && cfg.daysEnabled) {
      e.preventDefault();
      daysWin.restore();
      daysWin.showInactive();
    }
  });
  daysWin.on("blur", () => {
    // Do NOT blindly call HWND_BOTTOM here; DeskPinGuard manages Z-order so clicking desktop never hides the widget
    if (cfg.daysDesktopLayer !== false && cfg.daysEnabled && !daysGuardProc) startDaysDesktopGuard();
  });
  daysWin.on("close", (e) => {
    if (!quitting) {
      e.preventDefault();
      cfg.daysEnabled = false;
      saveCfg();
      stopDaysDesktopGuard();
      daysWin.hide();
      buildTrayMenu();
      sendDaysState();
    }
  });
  daysWin.webContents.on("render-process-gone", () => {
    if (!quitting && daysWin && !daysWin.isDestroyed()) {
      setTimeout(() => { if (!quitting && daysWin && !daysWin.isDestroyed()) daysWin.loadURL(daysWidgetUrl()).catch(() => {}); }, 1500);
    }
  });
  daysWin.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedUrl(url)) openFull(url);
    else if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
}

function toggleDaysWidget(force) {
  if (!daysWin || daysWin.isDestroyed()) createDaysWidget();
  const want = typeof force === "boolean" ? force : !(daysWin && daysWin.isVisible());
  cfg.daysEnabled = want;
  saveCfg();
  if (want) {
    // Show and surface briefly on explicit toggle so user immediately sees it;
    // blur / guard keeps it pinned to desktop layer (surviving Win+D) when user clicks another app.
    daysWin.setSkipTaskbar(true);
    applyDesktopWidgetWin32(daysWin, false, true);
    if (cfg.daysDesktopLayer === false) {
      stopDaysDesktopGuard();
      daysWin.setAlwaysOnTop(true, "floating");
    } else {
      daysWin.setAlwaysOnTop(false);
      startDaysDesktopGuard();
    }
    daysWin.setIgnoreMouseEvents(Boolean(cfg.daysClickThrough), { forward: true });
    daysWin.show();
    daysWin.focus();
  } else if (daysWin && !daysWin.isDestroyed()) {
    stopDaysDesktopGuard();
    daysWin.hide();
  }
  buildTrayMenu();
  sendDaysState();
  return getDaysStatePayload();
}

function resizeDaysBounds(w, h, commit = false) {
  if (!daysWin || daysWin.isDestroyed()) return getDaysStatePayload();
  const cur = daysWin.getBounds();
  const wa = screen.getDisplayMatching(cur).workArea;
  const newW = Math.round(Math.min(Math.max(400, Number(w) || 560), Math.min(920, wa.width - 24)));
  const newH = Math.round(Math.min(Math.max(368, Number(h) || 516), Math.min(860, wa.height - 48)));
  const nx = Math.min(Math.max(wa.x + 4, cur.x), wa.x + wa.width - newW - 4);
  const ny = Math.min(Math.max(wa.y + 4, cur.y), wa.y + wa.height - newH - 4);
  setDaysBoundsQuiet({ x: nx, y: ny, width: newW, height: newH });
  cfg.daysX = Math.round(nx);
  cfg.daysY = Math.round(ny);
  cfg.daysW = newW;
  cfg.daysH = newH;
  if (commit) {
    saveCfg();
    sendDaysState();
  }
  return getDaysStatePayload();
}

function patchDaysCfg(patch) {
  if (!patch || typeof patch !== "object") return getDaysStatePayload();
  const prevSnap = cfg.daysSnap || "top-right";
  if ("daysOpacity" in patch) cfg.daysOpacity = Math.min(1, Math.max(0.25, Number(patch.daysOpacity) || 0.96));
  if ("daysDesktopLayer" in patch) cfg.daysDesktopLayer = Boolean(patch.daysDesktopLayer);
  if ("daysClickThrough" in patch) cfg.daysClickThrough = Boolean(patch.daysClickThrough);
  if ("daysW" in patch) cfg.daysW = Math.min(960, Math.max(240, Number(patch.daysW) || 520));
  if ("daysH" in patch) cfg.daysH = Math.min(1080, Math.max(260, Number(patch.daysH) || 460));
  const explicitSnap = "daysSnap" in patch && ["top-right", "bottom-right", "top-left", "bottom-left", "free"].includes(patch.daysSnap);
  if (explicitSnap) cfg.daysSnap = patch.daysSnap;

  if (daysWin && !daysWin.isDestroyed()) {
    if (explicitSnap && patch.daysSnap !== "free") {
      const nb = computeDaysBounds(null, true);
      cfg.daysX = nb.x;
      cfg.daysY = nb.y;
      setDaysBoundsQuiet(nb);
    } else if ("daysW" in patch || "daysH" in patch) {
      const cur = daysWin.getBounds();
      const wa = screen.getDisplayMatching(cur).workArea;
      const newW = Math.round(cfg.daysW);
      const newH = Math.round(cfg.daysH);
      const anchorRight = prevSnap.includes("right") || Math.abs((wa.x + wa.width) - (cur.x + cur.width)) <= 40;
      const anchorBottom = prevSnap.includes("bottom") || Math.abs((wa.y + wa.height) - (cur.y + cur.height)) <= 40;
      let nx = anchorRight ? (cur.x + cur.width - newW) : cur.x;
      let ny = anchorBottom ? (cur.y + cur.height - newH) : cur.y;
      nx = Math.min(Math.max(wa.x + DAYS_MARGIN, nx), wa.x + wa.width - newW - DAYS_MARGIN);
      ny = Math.min(Math.max(wa.y + DAYS_MARGIN, ny), wa.y + wa.height - newH - DAYS_MARGIN);
      cfg.daysX = Math.round(nx);
      cfg.daysY = Math.round(ny);
      setDaysBoundsQuiet({ x: nx, y: ny, width: newW, height: newH });
    }
    applyDaysFlags();
  }
  saveCfg();
  buildTrayMenu();
  sendDaysState();
  return getDaysStatePayload();
}

function computeCardBounds(display) {
  const wa = display.workArea;
  const dim = CARD_DIMS[cfg.cardSize] || CARD_DIMS.md;
  const pad = 18;
  if (expanded) {
    const w = Math.min(780, wa.width - 24);
    const h = Math.min(Math.max(360, expandedH), wa.height - 24);
    let x = wa.x + wa.width - w - pad;
    let y = wa.y + pad;
    if (cfg.cardCorner === "top-left") { x = wa.x + pad; y = wa.y + pad; }
    else if (cfg.cardCorner === "bottom-left") { x = wa.x + pad; y = wa.y + wa.height - h - pad; }
    else if (cfg.cardCorner === "bottom-right") { x = wa.x + wa.width - w - pad; y = wa.y + wa.height - h - pad; }
    else if (cfg.cardCorner === "free" && Number.isFinite(cfg.cardX) && Number.isFinite(cfg.cardY)) {
      x = Math.min(Math.max(wa.x + 8, cfg.cardX), wa.x + wa.width - w - 8);
      y = Math.min(Math.max(wa.y + 8, cfg.cardY), wa.y + wa.height - h - 8);
    }
    return { x, y, width: w, height: h };
  }
  let x = wa.x + wa.width - dim.w - pad;
  let y = wa.y + pad;
  if (cfg.cardCorner === "top-left") { x = wa.x + pad; y = wa.y + pad; }
  else if (cfg.cardCorner === "bottom-left") { x = wa.x + pad; y = wa.y + wa.height - dim.h - pad; }
  else if (cfg.cardCorner === "bottom-right") { x = wa.x + wa.width - dim.w - pad; y = wa.y + wa.height - dim.h - pad; }
  else if (cfg.cardCorner === "free" && Number.isFinite(cfg.cardX) && Number.isFinite(cfg.cardY)) {
    x = Math.min(Math.max(wa.x + 4, cfg.cardX), wa.x + wa.width - dim.w - 4);
    y = Math.min(Math.max(wa.y + 4, cfg.cardY), wa.y + wa.height - dim.h - 4);
  }
  return { x, y, width: dim.w, height: dim.h };
}

function applyLayout() {
  if (!win || win.isDestroyed()) return;
  const display = currentDisplay();
  syncDisplayInfo();
  hiddenUp = false;
  manualCollapsed = false;
  collapseWaitLeave = false;
  let target;
  if (cfg.widgetStyle === "card") {
    compactCollapsed = false;
    target = computeCardBounds(display);
  } else if (cfg.dock === "top") {
    target = computeDockedBounds(display);
  } else {
    const wa = display.workArea;
    const width = targetWidth(wa);
    let x = Number.isFinite(cfg.x) ? cfg.x : wa.x + Math.round((wa.width - width) / 2);
    let y = Number.isFinite(cfg.y) ? cfg.y : wa.y + 80;
    x = Math.min(Math.max(wa.x - width + 120, x), wa.x + wa.width - 120);
    y = Math.min(Math.max(wa.y, y), wa.y + wa.height - BAR_H);
    const h = curHeight();
    if (y + h > wa.y + wa.height) y = Math.max(wa.y, wa.y + wa.height - h);
    target = { x, y, width, height: h };
  }
  setBoundsQuiet(target);
  applyWindowFlags();
  sendState();
}

function animateY(targetY, done) {
  if (!win || win.isDestroyed()) return;
  clearInterval(animTimer);
  const b = win.getBounds();
  if (!cfg.autoHideAnim) {
    setBoundsQuiet({ ...b, y: targetY });
    done && done();
    return;
  }
  const startY = b.y;
  const steps = 8;
  let i = 0;
  animTimer = setInterval(() => {
    if (!win || win.isDestroyed()) return clearInterval(animTimer);
    i++;
    const t = i / steps;
    const ease = 1 - Math.pow(1 - t, 3);
    const cur = win.getBounds();
    setBoundsQuiet({ ...cur, y: startY + (targetY - startY) * ease });
    if (i >= steps) {
      clearInterval(animTimer);
      setBoundsQuiet({ ...cur, y: targetY });
      done && done();
    }
  }, 24);
}

function hideUp() {
  if (!win || hiddenUp || expanded) return;
  const display = currentDisplay();
  const wa = display.workArea;
  const peek = computePeekBounds(display);
  hiddenUp = true;
  sendState();
  const finishPeek = () => {
    if (!win || win.isDestroyed() || !hiddenUp) return;
    setBoundsQuiet(peek);
    sendState();
  };
  if (!cfg.autoHideAnim) {
    finishPeek();
    return;
  }
  animateY(wa.y - curHeight() + PEEK_VISIBLE, finishPeek);
}

function showDown() {
  if (!win || !hiddenUp) return;
  const display = currentDisplay();
  const wa = display.workArea;
  hiddenUp = false;
  manualCollapsed = false;
  collapseWaitLeave = false;
  lastInside = Date.now();
  const full = computeDockedBounds(display);
  sendState();
  if (!cfg.autoHideAnim) {
    setBoundsQuiet(full);
    sendState();
    return;
  }
  setBoundsQuiet({ x: full.x, y: wa.y - full.height + PEEK_VISIBLE, width: full.width, height: full.height });
  animateY(wa.y, sendState);
}

function collapseUp() {
  if (!win || win.isDestroyed()) return;
  if (expanded) {
    expanded = false;
  }
  compactCollapsed = false;
  if (cfg.dock !== "top") {
    cfg.dock = "top";
    saveCfg();
    buildTrayMenu();
  }
  manualCollapsed = true;
  collapseWaitLeave = true;
  collapseCooldownUntil = Date.now() + 750;
  if (hiddenUp) {
    sendState();
    return;
  }
  hideUp();
}

function toggleCollapse() {
  if (!win || win.isDestroyed()) return;
  if (!win.isVisible()) {
    toggleWidget(true);
    return;
  }
  if (hiddenUp) showDown();
  else collapseUp();
}

function setCompactState(collapsed) {
  if (!cfg.compactMode || expanded) collapsed = false;
  if (compactCollapsed === collapsed) return;
  compactCollapsed = collapsed;
  applyLayout(true);
}

function startMousePoll() {
  clearInterval(pollTimer);
  pollTimer = setInterval(() => {
    if (!win || win.isDestroyed() || !win.isVisible()) return;
    if (cfg.widgetStyle === "card") return;
    const p = screen.getCursorScreenPoint();
    const b = win.getBounds();
    const inside = p.x >= b.x - 6 && p.x <= b.x + b.width + 6 && p.y >= b.y - 4 && p.y <= b.y + b.height + 6;
    if (inside) lastInside = Date.now();

    // 1. Auto-hide or manual collapse when docked to top
    if (hiddenUp) {
      const wa = currentDisplay().workArea;
      const inPeek = p.y <= wa.y + PEEK_VISIBLE + 4 && p.x >= b.x - 10 && p.x <= b.x + b.width + 10;
      if (collapseWaitLeave) {
        // Wait until pointer leaves the former bar region so clicking collapse never immediately bounces back
        if (p.y > wa.y + BAR_H + 8 || p.x < b.x - 120 || p.x > b.x + b.width + 120) {
          collapseWaitLeave = false;
        }
        return;
      }
      if (!cfg.autoHide && !manualCollapsed) {
        showDown();
        return;
      }
      if (Date.now() >= collapseCooldownUntil && inPeek) {
        compactCollapsed = false;
        showDown();
      }
      return;
    }

    if (cfg.dock === "top" && cfg.autoHide) {
      const delayMs = Math.max(1000, (Number(cfg.autoHideDelay) || 5) * 1000);
      if (!expanded && !inside && Date.now() - lastInside >= delayMs) {
        hideUp();
      }
      return;
    }

    // 2. Dynamic-Island compact mode (when not auto-hidden)
    if (cfg.compactMode && !expanded) {
      const delayMs = Math.max(1500, (Number(cfg.autoHideDelay) || 5) * 1000);
      if (inside) {
        if (compactCollapsed) setCompactState(false);
      } else if (!compactCollapsed && Date.now() - lastInside >= delayMs) {
        setCompactState(true);
      }
    } else if (compactCollapsed) {
      setCompactState(false);
    }
  }, 100);
}

function handleFullscreen(isFs) {
  if (wpEngine) wpEngine.onFullscreenChange(isFs);
  if (pet) pet.onFullscreenChange(isFs);
  if (!win || win.isDestroyed()) return;
  if (!cfg.autoHideFullscreen) {
    if (fsHidden) {
      fsHidden = false;
      if (!userHidden) win.showInactive();
    }
    return;
  }
  if (isFs && !fsHidden && win.isVisible()) {
    fsHidden = true;
    win.hide();
  } else if (!isFs && fsHidden) {
    fsHidden = false;
    if (!userHidden) {
      win.showInactive();
      lastInside = Date.now();
    }
  }
}

function sendState() {
  if (!win || win.isDestroyed()) return;
  win.webContents.send("widget:state", {
    cfg,
    expanded,
    hiddenUp,
    compactCollapsed,
    barHeight: BAR_H,
    version: app.getVersion(),
    isPortable: IS_PORTABLE,
    displays: getDisplaysList(),
  });
}

// ---------------------------------------------------------------------------
// In-App Updater (works for both NSIS Setup & Portable builds)
// ---------------------------------------------------------------------------
function compareSemver(a, b) {
  const pa = String(a || "0.0.0").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = String(b || "0.0.0").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length, 3); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

function baseWidgetUrl() {
  return (isAllowedUrl(cfg.serverUrl) ? cfg.serverUrl : DEFAULT_URL).replace(/widget\.html.*$/, "");
}

function emitUpdateState() {
  updateState.currentVersion = app.getVersion();
  updateState.isPortable = IS_PORTABLE;
  if (win && !win.isDestroyed()) {
    win.webContents.send("update:state", { ...updateState });
  }
}

function setUpdateState(patch) {
  Object.assign(updateState, patch);
  emitUpdateState();
  return { ...updateState };
}

function httpGetText(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 5) return reject(new Error("重定向次数过多"));
    if (!isAllowedUrl(url)) return reject(new Error("更新地址必须使用受信任的 HTTPS 域名"));
    const req = https.get(url, { timeout: 15000, headers: { "Cache-Control": "no-cache" } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        const nextUrl = new URL(res.headers.location, url).toString();
        res.resume();
        return resolve(httpGetText(nextUrl, redirects + 1));
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode}`));
      }
      let data = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => { data += chunk; });
      res.on("end", () => resolve(data));
    });
    req.on("timeout", () => { req.destroy(new Error("请求超时")); });
    req.on("error", reject);
  });
}

async function checkAppUpdate() {
  if (updateState.status === "downloading" || updateState.status === "installing") {
    return { ...updateState };
  }
  setUpdateState({ status: "checking", error: "" });
  try {
    const base = baseWidgetUrl();
    const raw = await httpGetText(`${base}install/version.json?t=${Date.now()}`);
    const info = JSON.parse(raw);
    if (!info || !info.version) throw new Error("版本清单格式无效");
    const relUrl = IS_PORTABLE ? (info.portableUrl || info.setupUrl) : (info.setupUrl || info.portableUrl);
    const resolvedUrl = relUrl ? new URL(relUrl, base).toString() : "";
    // 已发布的旧清单可能仍包含本站的 HTTP 安装包链接。
    const fullUrl = migrationTarget(resolvedUrl) || resolvedUrl;
    if (fullUrl && !isAllowedUrl(fullUrl)) throw new Error("更新下载地址不在信任域名内");
    const sha256 = IS_PORTABLE ? (info.portableSha256 || "") : (info.setupSha256 || "");
    const size = Number(IS_PORTABLE ? (info.portableSize || 0) : (info.setupSize || 0)) || 0;
    const hasNew = compareSemver(info.version, app.getVersion()) > 0;
    return setUpdateState({
      status: hasNew ? "available" : "latest",
      version: String(info.version),
      releasedAt: String(info.releasedAt || ""),
      notes: String(info.notes || ""),
      downloadUrl: fullUrl,
      sha256: String(sha256 || "").toLowerCase(),
      size,
      transferred: 0,
      total: size,
      percent: 0,
      filePath: "",
      error: "",
    });
  } catch (err) {
    return setUpdateState({ status: "error", error: err?.message || "检查更新失败" });
  }
}

async function downloadAppUpdate() {
  if (updateState.status === "downloading") return { ...updateState };
  if (updateState.status === "ready" && updateState.filePath && fs.existsSync(updateState.filePath)) {
    return { ...updateState };
  }
  if (!updateState.downloadUrl || updateState.status !== "available") {
    const st = await checkAppUpdate();
    if (st.status !== "available" || !st.downloadUrl) return st;
  }
  const url = updateState.downloadUrl;
  if (!isAllowedUrl(url)) {
    return setUpdateState({ status: "error", error: "更新下载地址不受信任" });
  }

  let updateDir;
  let destPath;
  let partPath;
  try {
    updateDir = path.join(os.tmpdir(), "shenghuo-widget-update");
    fs.mkdirSync(updateDir, { recursive: true });
    const filename = path.basename(new URL(url).pathname) || `shenghuo-widget-${updateState.version}.exe`;
    destPath = path.join(updateDir, filename);
    partPath = `${destPath}.part`;
    try { fs.unlinkSync(partPath); } catch {}
  } catch (e) {
    return setUpdateState({ status: "error", error: `准备下载目录失败: ${e?.message || e}` });
  }

  setUpdateState({ status: "downloading", transferred: 0, total: updateState.size || 0, percent: 0, error: "", filePath: "" });

  return new Promise((resolve) => {
    const startFetch = (targetUrl, redirects = 0) => {
      if (redirects > 5) {
        return resolve(setUpdateState({ status: "error", error: "下载重定向次数过多" }));
      }
      if (!isAllowedUrl(targetUrl)) {
        return resolve(setUpdateState({ status: "error", error: "下载地址必须使用受信任的 HTTPS 域名" }));
      }
      const req = https.get(targetUrl, { timeout: 30000 }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          const nextUrl = new URL(res.headers.location, targetUrl).toString();
          res.resume();
          return startFetch(nextUrl, redirects + 1);
        }
        if (res.statusCode !== 200) {
          res.resume();
          return resolve(setUpdateState({ status: "error", error: `下载失败 (HTTP ${res.statusCode})` }));
        }
        const total = Number(res.headers["content-length"]) || updateState.size || 0;
        let transferred = 0;
        let lastEmit = 0;
        const hash = crypto.createHash("sha256");
        const out = fs.createWriteStream(partPath);

        res.on("data", (chunk) => {
          transferred += chunk.length;
          hash.update(chunk);
          const now = Date.now();
          if (now - lastEmit >= 120) {
            lastEmit = now;
            const percent = total > 0 ? Math.min(99, Math.round((transferred / total) * 100)) : 0;
            setUpdateState({ status: "downloading", transferred, total, percent });
          }
        });

        res.pipe(out);

        out.on("finish", () => {
          out.close(() => {
            activeDownloadReq = null;
            const digest = hash.digest("hex").toLowerCase();
            if (updateState.sha256 && digest !== updateState.sha256) {
              try { fs.unlinkSync(partPath); } catch {}
              return resolve(setUpdateState({ status: "error", error: "安装包校验失败（SHA256 不匹配），请重试" }));
            }
            try {
              if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
              fs.renameSync(partPath, destPath);
            } catch (e) {
              return resolve(setUpdateState({ status: "error", error: `保存安装包失败: ${e.message}` }));
            }
            resolve(setUpdateState({
              status: "ready",
              transferred,
              total: total || transferred,
              percent: 100,
              filePath: destPath,
              error: "",
            }));
          });
        });

        const onErr = (err) => {
          activeDownloadReq = null;
          try { out.destroy(); } catch {}
          try { fs.unlinkSync(partPath); } catch {}
          resolve(setUpdateState({ status: "error", error: err?.message || "下载中断" }));
        };
        res.on("error", onErr);
        out.on("error", onErr);
      });
      activeDownloadReq = req;
      req.on("timeout", () => req.destroy(new Error("下载超时")));
      req.on("error", (err) => {
        activeDownloadReq = null;
        try { fs.unlinkSync(partPath); } catch {}
        resolve(setUpdateState({ status: "error", error: err?.message || "网络错误" }));
      });
    };
    startFetch(url);
  });
}

function launchDetachedPowershell(scriptPath, updateDir) {
  // On Windows, spawning powershell.exe directly from a GUI Electron app with detached+windowsHide
  // causes powershell.exe to abort before executing line 1 when Electron exits.
  // Launching via wscript.exe + WScript.Shell.Run(..., 0, False) cleanly breaks out of Electron's
  // console/process tree, shows zero console window, and survives app.quit()/app.exit(0) reliably.
  const sysRoot = process.env.SystemRoot || "C:\\Windows";
  const psExe = path.join(sysRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const wscriptExe = path.join(sysRoot, "System32", "wscript.exe");
  const vbsPath = path.join(updateDir, "run_update.vbs");
  const escVbs = (s) => String(s || "").replace(/"/g, '""');
  const cmdLine = `"${psExe}" -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "${scriptPath}"`;
  const vbsBody = `CreateObject("WScript.Shell").Run "${escVbs(cmdLine)}", 0, False\r\n`;
  fs.writeFileSync(vbsPath, vbsBody, "utf8");
  const child = spawn(wscriptExe, ["//B", "//Nologo", vbsPath], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  });
  child.unref();
}

function installAppUpdate() {
  if (updateState.status !== "ready" || !updateState.filePath || !fs.existsSync(updateState.filePath)) {
    return setUpdateState({ status: "error", error: "安装包尚未就绪" });
  }
  setUpdateState({ status: "installing", error: "" });
  const downloaded = updateState.filePath;
  const updateDir = path.dirname(downloaded);
  const logPath = path.join(updateDir, "update.log");
  const procName = path.basename(process.execPath, path.extname(process.execPath));
  const psEsc = (s) => String(s || "").replace(/'/g, "''");

  try {
    if (IS_PORTABLE && process.env.PORTABLE_EXECUTABLE_FILE) {
      const targetExe = process.env.PORTABLE_EXECUTABLE_FILE;
      const scriptPath = path.join(updateDir, "apply_portable_update.ps1");
      const psBody = [
        "$ErrorActionPreference = 'Continue'",
        `$log = '${psEsc(logPath)}'`,
        "function Log($m) { Add-Content -Path $log -Value ('[' + (Get-Date -Format 'HH:mm:ss') + '] ' + $m) -Encoding UTF8 -ErrorAction SilentlyContinue }",
        `Log 'Start portable update from PID ${process.pid}'`,
        `$procName = '${psEsc(procName)}'`,
        `$src = '${psEsc(downloaded)}'`,
        `$dst = '${psEsc(targetExe)}'`,
        "for ($i = 0; $i -lt 20; $i++) {",
        "  if (-not (Get-Process -Name $procName -ErrorAction SilentlyContinue)) { break }",
        "  Start-Sleep -Milliseconds 250",
        "}",
        "$still = Get-Process -Name $procName -ErrorAction SilentlyContinue",
        "if ($still) { $still | Stop-Process -Force -ErrorAction SilentlyContinue; Start-Sleep -Milliseconds 600 }",
        "Start-Sleep -Milliseconds 400",
        "$copied = $false",
        "for ($t = 0; $t -lt 10; $t++) {",
        "  try { Copy-Item -Path $src -Destination $dst -Force -ErrorAction Stop; $copied = $true; break } catch { Start-Sleep -Milliseconds 400 }",
        "}",
        "Log ('Copy portable result: ' + $copied)",
        "Start-Process -FilePath $dst",
        "Remove-Item -Path $src -Force -ErrorAction SilentlyContinue",
      ].join("\r\n");
      fs.writeFileSync(scriptPath, "\uFEFF" + psBody, "utf8");
      launchDetachedPowershell(scriptPath, updateDir);
    } else {
      const targetExe = process.execPath;
      const scriptPath = path.join(updateDir, "apply_setup_update.ps1");
      const psBody = [
        "$ErrorActionPreference = 'Continue'",
        `$log = '${psEsc(logPath)}'`,
        "function Log($m) { Add-Content -Path $log -Value ('[' + (Get-Date -Format 'HH:mm:ss') + '] ' + $m) -Encoding UTF8 -ErrorAction SilentlyContinue }",
        `Log 'Start setup update from PID ${process.pid}'`,
        `$procName = '${psEsc(procName)}'`,
        `$targetExe = '${psEsc(targetExe)}'`,
        `$installer = '${psEsc(downloaded)}'`,
        "for ($i = 0; $i -lt 16; $i++) {",
        "  if (-not (Get-Process -Name $procName -ErrorAction SilentlyContinue)) { break }",
        "  Start-Sleep -Milliseconds 250",
        "}",
        "$still = Get-Process -Name $procName -ErrorAction SilentlyContinue",
        "if ($still) {",
        "  Log ('Force stopping lingering processes: ' + (($still | ForEach-Object { $_.Id }) -join ','))",
        "  $still | Stop-Process -Force -ErrorAction SilentlyContinue",
        "  Start-Sleep -Milliseconds 700",
        "}",
        "Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object { $_.Name -eq 'powershell.exe' -and $_.CommandLine -match 'DeskPinGuard' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }",
        "Get-Process -Name 'desk-helper' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue",
        "Start-Sleep -Milliseconds 400",
        "Log ('Running silent NSIS installer: ' + $installer)",
        "$p = Start-Process -FilePath $installer -ArgumentList @('/S', '--updated', '--force-run') -PassThru -Wait",
        "$code = if ($p) { $p.ExitCode } else { -1 }",
        "Log ('Silent installer exited with code=' + $code)",
        "if ($code -ne 0) {",
        "  Log 'Silent install failed; launching interactive installer'",
        "  Start-Process -FilePath $installer -ArgumentList @('--updated', '--force-run') -Wait",
        "}",
        "Start-Sleep -Milliseconds 1500",
        "$running = Get-Process -Name $procName -ErrorAction SilentlyContinue",
        "if (-not $running -and (Test-Path $targetExe)) {",
        "  Log ('Relaunching updated app: ' + $targetExe)",
        "  Start-Process -FilePath $targetExe",
        "} else {",
        "  Log ('Updated app running: ' + (($running | ForEach-Object { $_.Id }) -join ','))",
        "}",
      ].join("\r\n");
      fs.writeFileSync(scriptPath, "\uFEFF" + psBody, "utf8");
      launchDetachedPowershell(scriptPath, updateDir);
    }
    quitting = true;
    setTimeout(() => app.quit(), 350);
    setTimeout(() => app.exit(0), 1500);
    return { ...updateState };
  } catch (err) {
    return setUpdateState({ status: "error", error: `启动更新失败: ${err?.message || err}` });
  }
}

function applyWindowFlags() {
  if (!win || win.isDestroyed()) return;
  const desktopBottom = cfg.widgetStyle === "card" && cfg.cardDesktopLayer && !expanded;
  if (desktopBottom) {
    win.setAlwaysOnTop(false);
    sendWindowToBottom();
  } else if (cfg.widgetStyle === "card" && expanded) {
    win.setAlwaysOnTop(true, "floating");
  } else {
    // Use "floating" level so native dropdown/datalist popups always render above the widget window
    win.setAlwaysOnTop(Boolean(cfg.alwaysOnTop), "floating");
  }
  win.setOpacity(Math.min(1, Math.max(0.15, Number(cfg.opacity) || 1)));
  win.setIgnoreMouseEvents(Boolean(cfg.clickThrough) && !expanded, { forward: true });
}

function applyAutoStart() {
  try {
    const exe = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
    app.setLoginItemSettings({ openAtLogin: Boolean(cfg.autoStart), path: exe, args: ["--autostart"] });
  } catch {}
}

function restartHwPush() {
  clearInterval(hwTimer);
  const interval = cfg.gameMode ? 3000 : 1500;
  hwTimer = setInterval(() => {
    if (win && !win.isDestroyed() && win.isVisible() && hw) {
      win.webContents.send("hw:update", hw.snapshot());
    }
  }, interval);
}

function updateTrayTooltip() {
  if (!tray || !hw) return;
  const s = hw.snapshot();
  const parts = ["生活晴雨表挂件"];
  if (s.cpu && s.cpu.load !== null) parts.push(`CPU ${Math.round(s.cpu.load)}%${s.cpu.temp ? ` ${Math.round(s.cpu.temp)}℃` : ""}`);
  if (s.mem && s.mem.pct) parts.push(`内存 ${Math.round(s.mem.pct)}%`);
  if (s.gpu && s.gpu.available) {
    const gStr = [`GPU ${s.gpu.util !== null ? `${Math.round(s.gpu.util)}%` : "--"}`];
    if (s.gpu.temp !== null) gStr.push(`${Math.round(s.gpu.temp)}℃`);
    if (s.gpu.memUsed !== null) gStr.push(`${(s.gpu.memUsed / 1073741824).toFixed(1)}G`);
    parts.push(gStr.join(" "));
  }
  tray.setToolTip(parts.join(" · "));
}

function loadWidget() {
  if (!win) return;
  const url = isAllowedUrl(cfg.serverUrl) ? cfg.serverUrl : DEFAULT_URL;
  win.loadURL(url).catch(() => {});
}

function createWidget() {
  win = new BrowserWindow({
    width: cfg.width,
    height: BAR_H,
    frame: false,
    transparent: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: true,
    show: false,
    backgroundColor: "#faf9f5",
    title: "生活晴雨表挂件",
    icon: path.join(__dirname, "assets", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      spellcheck: false,
    },
  });

  applyLayout();
  applyWindowFlags();
  loadWidget();

  win.once("ready-to-show", () => {
    lastInside = Date.now();
    win.showInactive();
    sendState();
  });

  win.webContents.on("render-process-gone", () => {
    if (!quitting && win && !win.isDestroyed()) setTimeout(loadWidget, 1500);
  });
  win.webContents.on("did-fail-load", (_e, code, desc, url, isMain) => {
    if (!isMain || code === -3) return;
    win.loadFile(path.join(__dirname, "offline.html"), { query: { err: `${desc || code}`, url: cfg.serverUrl } }).catch(() => {});
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedUrl(url)) openFull(url);
    else if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });

  win.webContents.on("will-navigate", (e, url) => {
    if (url.startsWith("file:")) return;
    if (!isAllowedUrl(url)) {
      e.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url);
    }
  });

  win.on("moved", () => {
    if (Date.now() - suppressMoved < 400) return;
    const b = win.getBounds();
    const display = screen.getDisplayMatching(b);
    const wa = display.workArea;
    cfg.displayId = display.id;
    if (cfg.widgetStyle === "card") {
      if (expanded) return;
      const nearL = Math.abs(b.x - wa.x) < 42;
      const nearR = Math.abs((wa.x + wa.width) - (b.x + b.width)) < 42;
      const nearT = Math.abs(b.y - wa.y) < 42;
      const nearB = Math.abs((wa.y + wa.height) - (b.y + b.height)) < 42;
      if (nearR && nearT) cfg.cardCorner = "top-right";
      else if (nearR && nearB) cfg.cardCorner = "bottom-right";
      else if (nearL && nearT) cfg.cardCorner = "top-left";
      else if (nearL && nearB) cfg.cardCorner = "bottom-left";
      else {
        cfg.cardCorner = "free";
        cfg.cardX = b.x;
        cfg.cardY = b.y;
      }
      saveCfg();
      applyLayout();
      return;
    }
    if (b.y - wa.y < SNAP_PX) {
      cfg.dock = "top";
      if (cfg.align !== "full") {
        cfg.align = "custom";
        cfg.x = b.x;
      }
    } else {
      cfg.dock = "free";
      cfg.x = b.x;
      cfg.y = b.y;
    }
    saveCfg();
    applyLayout();
  });

  win.on("blur", () => {
    if (win && !win.isDestroyed()) {
      win.webContents.send("widget:blur");
      if (cfg.widgetStyle === "card" && cfg.cardDesktopLayer && !expanded) {
        sendWindowToBottom();
      }
    }
  });

  win.on("close", (e) => {
    if (!quitting) { e.preventDefault(); userHidden = true; win.hide(); }
  });
}

function openFull(target) {
  const base = (isAllowedUrl(cfg.serverUrl) ? cfg.serverUrl : DEFAULT_URL).replace(/widget\.html.*$/, "");
  let url = base;
  if (typeof target === "string" && target) {
    url = isAllowedUrl(target) ? target : base + (target.startsWith("#") ? target : `#${target}`);
  }
  if (fullWin && !fullWin.isDestroyed()) {
    fullWin.loadURL(url).catch(() => {});
    fullWin.show();
    fullWin.focus();
    return;
  }
  fullWin = new BrowserWindow({
    width: 1320,
    height: 880,
    minWidth: 380,
    minHeight: 560,
    title: "生活晴雨表",
    autoHideMenuBar: true,
    icon: path.join(__dirname, "assets", "icon.png"),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  fullWin.loadURL(url).catch(() => {});
  fullWin.webContents.setWindowOpenHandler(({ url: u }) => {
    if (/^https?:/i.test(u)) shell.openExternal(u);
    return { action: "deny" };
  });
  fullWin.on("closed", () => {
    fullWin = null;
    if (win && !win.isDestroyed()) win.webContents.send("widget:storage-maybe-changed");
  });
}

// On a small/high-DPI work area, prefer staying on-screen over nominal minimums.
function centeredPopupBounds(wa, preferredWidth, preferredHeight, minimumWidth, minimumHeight) {
  const fit = (available, preferred, minimum) => {
    const size = Math.min(preferred, Math.max(available - 40, Math.min(minimum, available)));
    return [size, Math.min(minimum, size)];
  };
  const [width, minWidth] = fit(wa.width, preferredWidth, minimumWidth);
  const [height, minHeight] = fit(wa.height, preferredHeight, minimumHeight);
  return {
    x: wa.x + Math.round((wa.width - width) / 2),
    y: wa.y + Math.round((wa.height - height) / 2),
    width, height, minWidth, minHeight,
  };
}

function openScratchPopup() {
  const url = `${baseWidgetUrl()}scratch.html`;
  if (scratchWin && !scratchWin.isDestroyed()) {
    if (scratchWin.isMinimized()) scratchWin.restore();
    scratchWin.show();
    scratchWin.focus();
    return true;
  }
  const wa = currentDisplay().workArea;
  scratchWin = new BrowserWindow({
    ...centeredPopupBounds(wa, 960, 760, 500, 540),
    title: "真实刮刮乐体验厅 · 生活晴雨表",
    autoHideMenuBar: true,
    backgroundColor: "#f5efe6",
    icon: path.join(__dirname, "assets", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  scratchWin.loadURL(url).catch(() => {});
  scratchWin.webContents.setWindowOpenHandler(({ url: u }) => {
    if (/^https?:/i.test(u)) shell.openExternal(u);
    return { action: "deny" };
  });
  scratchWin.on("closed", () => {
    scratchWin = null;
    if (win && !win.isDestroyed()) win.webContents.send("widget:storage-maybe-changed");
  });
  return true;
}

function openWallpaperStudio(tab = "") {
  const base = `${baseWidgetUrl()}wallpaper.html`;
  const url = tab ? `${base}#${encodeURIComponent(tab)}` : base;
  if (wallpaperWin && !wallpaperWin.isDestroyed()) {
    if (wallpaperWin.isMinimized()) wallpaperWin.restore();
    wallpaperWin.show();
    wallpaperWin.focus();
    return true;
  }
  const wa = currentDisplay().workArea;
  wallpaperWin = new BrowserWindow({
    ...centeredPopupBounds(wa, 1120, 760, 680, 520),
    title: "壁纸工坊 · 生活晴雨表 Wallpaper Engine",
    autoHideMenuBar: true,
    backgroundColor: "#0b0f19",
    icon: path.join(__dirname, "assets", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  wallpaperWin.loadURL(url).catch(() => {});
  wallpaperWin.webContents.setWindowOpenHandler(({ url: u }) => {
    if (/^https?:/i.test(u)) shell.openExternal(u);
    return { action: "deny" };
  });
  wallpaperWin.on("closed", () => {
    wallpaperWin = null;
  });
  return true;
}

function openAlarmsStudio() {
  const url = `${baseWidgetUrl()}alarms.html`;
  if (alarmsWin && !alarmsWin.isDestroyed()) {
    if (alarmsWin.isMinimized()) alarmsWin.restore();
    alarmsWin.show();
    alarmsWin.focus();
    return true;
  }
  const wa = currentDisplay().workArea;
  const w = Math.min(860, wa.width - 40);
  const h = Math.min(680, wa.height - 40);
  alarmsWin = new BrowserWindow({
    x: Math.round(wa.x + (wa.width - w) / 2),
    y: Math.round(wa.y + (wa.height - h) / 2),
    width: w,
    height: h,
    minWidth: 560,
    minHeight: 460,
    title: "闹钟与周期提醒 · 生活晴雨表",
    autoHideMenuBar: true,
    backgroundColor: "#0b101d",
    icon: path.join(__dirname, "assets", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  alarmsWin.loadURL(url).catch(() => {});
  alarmsWin.webContents.setWindowOpenHandler(({ url: u }) => {
    if (/^https?:/i.test(u)) shell.openExternal(u);
    return { action: "deny" };
  });
  alarmsWin.on("closed", () => {
    alarmsWin = null;
    if (win && !win.isDestroyed()) win.webContents.send("widget:storage-maybe-changed");
    if (daysWin && !daysWin.isDestroyed()) daysWin.webContents.send("widget:storage-maybe-changed");
  });
  return true;
}

function openAlarmRingPopup(payload = {}) {
  const qs = new URLSearchParams({
    id: String(payload.id || ""),
    title: String(payload.title || "定时提醒"),
    note: String(payload.note || ""),
    icon: String(payload.icon || "⏰"),
    time: String(payload.time || ""),
    sound: String(payload.sound || "chime"),
    url: String(payload.url || ""),
    label: String(payload.label || "到点提醒"),
  });
  const url = `${baseWidgetUrl()}alarm_ring.html?${qs.toString()}`;
  if (alarmRingWin && !alarmRingWin.isDestroyed()) {
    try { alarmRingWin.close(); } catch {}
  }
  const wa = currentDisplay().workArea;
  const w = 420, h = 300;
  alarmRingWin = new BrowserWindow({
    x: Math.round(wa.x + wa.width - w - 24),
    y: Math.round(wa.y + wa.height - h - 24),
    width: w,
    height: h,
    frame: false,
    transparent: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    alwaysOnTop: true,
    skipTaskbar: false,
    backgroundColor: "#0f172a",
    title: `⏰ ${payload.title || "闹钟提醒"}`,
    icon: path.join(__dirname, "assets", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  alarmRingWin.setAlwaysOnTop(true, "floating");
  alarmRingWin.loadURL(url).catch(() => {});
  alarmRingWin.once("ready-to-show", () => {
    if (alarmRingWin && !alarmRingWin.isDestroyed()) {
      alarmRingWin.show();
      alarmRingWin.focus();
    }
  });
  alarmRingWin.on("closed", () => {
    alarmRingWin = null;
    if (win && !win.isDestroyed()) win.webContents.send("widget:storage-maybe-changed");
    if (alarmsWin && !alarmsWin.isDestroyed()) alarmsWin.webContents.send("widget:storage-maybe-changed");
  });
  return true;
}

function toggleWidget(force) {
  if (!win) return;
  const show = typeof force === "boolean" ? force : !win.isVisible();
  if (show) {
    userHidden = false;
    fsHidden = false;
    hiddenUp = false;
    compactCollapsed = false;
    lastInside = Date.now();
    win.showInactive();
    applyLayout();
  } else {
    userHidden = true;
    win.hide();
  }
  buildTrayMenu();
}

function setExpanded(on, height) {
  if (!win) return;
  const nextOn = Boolean(on);
  const wa = currentDisplay().workArea;
  const nextH = nextOn ? Math.min(Math.max(BAR_H, Math.round(height || 460)), wa.height - 16) : BAR_H;
  if (expanded === nextOn && (!nextOn || Math.abs(expandedH - nextH) < 2) && !hiddenUp) {
    return;
  }
  expanded = nextOn;
  if (expanded) {
    compactCollapsed = false;
    expandedH = nextH;
  }
  if (hiddenUp) hiddenUp = false;
  if (cfg.widgetStyle === "card") {
    applyLayout();
    if (expanded) win.focus();
    return;
  }
  const width = targetWidth(wa);
  let x = cfg.dock === "top" ? computeDockedBounds(currentDisplay()).x : win.getBounds().x;
  let y = cfg.dock === "top" ? wa.y : win.getBounds().y;
  const h = curHeight();
  if (y + h > wa.y + wa.height) y = Math.max(wa.y, wa.y + wa.height - h);
  if (!expanded && cfg.dock === "free" && Number.isFinite(cfg.y)) y = cfg.y;
  setBoundsQuiet({ x, y, width, height: h });
  if (expanded) win.focus();
  lastInside = Date.now();
  sendState();
}

function patchCfg(patch) {
  if (!patch || typeof patch !== "object") return cfg;
  const allowed = Object.keys(DEFAULT_CFG);
  const prev = { ...cfg };
  for (const k of Object.keys(patch)) {
    if (allowed.includes(k)) cfg[k] = patch[k];
  }
  cfg.width = Math.round(Math.min(3840, Math.max(520, Number(cfg.width) || DEFAULT_CFG.width)));
  cfg.opacity = Math.min(1, Math.max(0.15, Number(cfg.opacity) || 1));
  cfg.autoHideDelay = Math.min(60, Math.max(1, Number(cfg.autoHideDelay) || 5));
  if (!["top", "free"].includes(cfg.dock)) cfg.dock = "top";
  if (!["left", "center", "right", "full", "custom"].includes(cfg.align)) cfg.align = "center";
  if (!["bar", "card"].includes(cfg.widgetStyle)) cfg.widgetStyle = "bar";
  if (!["top-right", "bottom-right", "top-left", "bottom-left", "free"].includes(cfg.cardCorner)) cfg.cardCorner = "top-right";
  if (!["sm", "md", "lg"].includes(cfg.cardSize)) cfg.cardSize = "md";
  cfg.activityIdleMin = Math.min(120, Math.max(1, Number(cfg.activityIdleMin) || 5));
  if (!isAllowedUrl(cfg.serverUrl)) cfg.serverUrl = DEFAULT_URL;
  saveCfg();
  if (activity) {
    activity.setConfig({
      enabled: cfg.activityEnabled,
      paused: cfg.activityPaused,
      returnRemind: cfg.activityReturnRemind,
      idleMinutes: cfg.activityIdleMin,
      blacklist: cfg.activityBlacklist,
    });
  }
  applyWindowFlags();
  if (prev.autoStart !== cfg.autoStart) applyAutoStart();
  if (prev.serverUrl !== cfg.serverUrl) loadWidget();
  if (prev.gameMode !== cfg.gameMode) restartHwPush();
  if (prev.autoHideFullscreen !== cfg.autoHideFullscreen && !cfg.autoHideFullscreen && fsHidden) handleFullscreen(false);
  if (!cfg.compactMode) compactCollapsed = false;
  if (["width", "dock", "align", "x", "y", "autoHide", "compactMode", "displayId", "widgetStyle", "cardCorner", "cardSize", "cardDesktopLayer", "cardX", "cardY"].some((k) => prev[k] !== cfg[k])) {
    lastInside = Date.now();
    applyLayout(true);
  }
  buildTrayMenu();
  sendState();
  return cfg;
}

function buildTrayMenu() {
  if (!tray) return;
  const visible = Boolean(win && win.isVisible());
  const pos = (align, label) => ({
    label,
    type: "radio",
    checked: cfg.dock === "top" && cfg.align === align,
    click: () => patchCfg({ dock: "top", align }),
  });
  const displays = getDisplaysList();
  const displaySub = displays.length > 1
    ? [{ label: "显示器", submenu: displays.map((d) => ({ label: d.label, type: "radio", checked: (cfg.displayId || screen.getPrimaryDisplay().id) === d.id, click: () => patchCfg({ displayId: d.id, dock: "top" }) })) }]
    : [];

  const menu = Menu.buildFromTemplate([
    { label: visible ? "隐藏顶部挂件  (Alt+Shift+W)" : "显示顶部挂件  (Alt+Shift+W)", click: () => toggleWidget() },
    { label: (daysWin && !daysWin.isDestroyed() && daysWin.isVisible()) ? "隐藏 Days Matter 独立挂件  (Alt+Shift+D)" : "显示 Days Matter 独立挂件  (Alt+Shift+D)", click: () => toggleDaysWidget() },
    { label: hiddenUp ? "从顶部展开挂件  (Alt+Shift+C)" : "一键收起到顶部  (Alt+Shift+C)", click: () => toggleCollapse() },
    { label: "展开详情面板  (Alt+Shift+E)", click: () => { toggleWidget(true); win.webContents.send("widget:command", "expand"); } },
    { label: "挂件设置…", click: () => { toggleWidget(true); win.webContents.send("widget:command", "settings"); } },
    { label: "检查更新…", click: () => { toggleWidget(true); win.webContents.send("widget:command", "update"); checkAppUpdate(); } },
    { label: "打开完整版生活晴雨表", click: () => openFull() },
    { label: "🎟️ 刮刮乐一键体验  (Alt+Shift+G)", click: () => openScratchPopup() },
    { label: "⏰ 闹钟与周期提醒  (Alt+Shift+A)", click: () => openAlarmsStudio() },
    {
      label: `🐾 桌宠（${({ lulu: "噜噜", lumei: "噜妹", lulu_winter: "噜噜·冬日", lumei_winter: "噜妹·冬日", lulu_duo: "噜噜&噜妹" })[pet?.cfg?.character] || "噜噜"}）`,
      submenu: [
        {
          label: pet && pet.getSettingsPayload().visible ? "隐藏桌宠  (Alt+Shift+L)" : "显示桌宠  (Alt+Shift+L)",
          click: () => pet && pet.toggle(),
        },
        {
          label: "🎭 切换形象",
          submenu: [
            ["lulu", "噜噜（经典）"],
            ["lumei", "噜妹（蕾丝帽）"],
            ["lulu_winter", "噜噜（冬日暖装）"],
            ["lumei_winter", "噜妹（冬日暖装）"],
            ["lulu_duo", "噜噜&噜妹（双人同框）"],
          ].map(([id, lbl]) => ({
            label: lbl,
            type: "radio",
            checked: Boolean(pet && (pet.cfg.character || "lulu") === id),
            click: () => pet && pet.updateSettings({ character: id }),
          })),
        },
        {
          label: "启用桌宠功能",
          type: "checkbox",
          checked: Boolean(pet && pet.cfg.enabled),
          click: (i) => pet && pet.updateSettings({ enabled: i.checked }),
        },
        {
          label: "始终置顶",
          type: "checkbox",
          checked: Boolean(pet && pet.cfg.alwaysOnTop),
          click: (i) => pet && pet.updateSettings({ alwaysOnTop: i.checked }),
        },
        {
          label: "桌宠大小",
          submenu: [
            ["sm", "小 (80px)"],
            ["md", "标准 (100px)"],
            ["lg", "大 (128px)"],
            ["xl", "超大 (156px)"],
          ].map(([id, lbl]) => ({
            label: lbl,
            type: "radio",
            checked: Boolean(pet && pet.cfg.size === id),
            click: () => pet && pet.updateSettings({ size: id }),
          })),
        },
        { type: "separator" },
        { label: "🔔 测试桌宠提醒", click: () => pet && pet.previewReminder("alarm") },
        { label: "📂 选择本地素材目录…", click: () => pet && pet.selectAssetsDir(win) },
        { label: "🔄 恢复桌宠默认位置", click: () => pet && pet.resetPosition() },
        { label: "⚙️ 桌宠设置…", click: () => { toggleWidget(true); if (win && !win.isDestroyed()) win.webContents.send("widget:command", "pet-settings"); } },
      ],
    },
    {
      label: "🎨 壁纸引擎",
      submenu: [
        { label: "🎲 一键切换随机 4K 壁纸  (Alt+Shift+P)", click: () => wpEngine && wpEngine.randomWallpaper("all").catch(() => {}) },
        { label: "🎨 打开壁纸工坊（动态 + 4K 精选）", click: () => openWallpaperStudio() },
        { label: "📁 导入本地图片 / 视频壁纸…", click: () => wpEngine && wpEngine.pickLocalWallpaper().catch(() => {}) },
        { type: "separator" },
        { label: "⏹ 关闭动态壁纸（还原静态桌面）", enabled: Boolean(wpEngine && wpEngine.getState().mode === "live"), click: () => wpEngine && wpEngine.stopLiveWallpaper().catch(() => {}) },
        {
          label: "🔄 定时自动换壁纸",
          submenu: [
            [0, "关闭"],
            [15, "每 15 分钟"],
            [30, "每 30 分钟"],
            [60, "每 1 小时"],
            [1440, "每天一次"],
          ].map(([m, lbl]) => ({
            label: lbl,
            type: "radio",
            checked: Boolean(wpEngine && Number(wpEngine.getState().autoMin || 0) === m),
            click: () => wpEngine && wpEngine.setConfig({ autoMin: m }),
          })),
        },
      ],
    },
    { type: "separator" },
    { label: "老板键：纯硬件监控模式  (Alt+Shift+B)", type: "checkbox", checked: cfg.bossMode, click: (i) => patchCfg({ bossMode: i.checked }) },
    { label: "游戏/低耗模式（暂停行情轮询）", type: "checkbox", checked: cfg.gameMode, click: (i) => patchCfg({ gameMode: i.checked }) },
    { label: "灵动岛紧凑态（移开收窄）", type: "checkbox", checked: cfg.compactMode, click: (i) => patchCfg({ compactMode: i.checked }) },
    {
      label: "挂件形态",
      submenu: [
        { label: "顶部信息条模式", type: "radio", checked: cfg.widgetStyle !== "card", click: () => patchCfg({ widgetStyle: "bar" }) },
        { label: "Days Matter 桌面方块卡片（右上角不挡窗口）", type: "radio", checked: cfg.widgetStyle === "card", click: () => patchCfg({ widgetStyle: "card", cardCorner: "top-right", cardDesktopLayer: true }) },
      ],
    },
    { type: "separator" },
    {
      label: "位置与吸附",
      submenu: [
        pos("left", "顶部 · 靠左"),
        pos("center", "顶部 · 居中"),
        pos("right", "顶部 · 靠右"),
        pos("full", "顶部 · 通栏"),
        { label: "自由悬浮（拖到任意位置）", type: "radio", checked: cfg.dock === "free", click: () => patchCfg({ dock: "free" }) },
      ],
    },
    ...displaySub,
    {
      label: "透明度",
      submenu: [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4].map((v) => ({
        label: `${Math.round(v * 100)}%`,
        type: "radio",
        checked: Math.abs(cfg.opacity - v) < 0.02,
        click: () => patchCfg({ opacity: v }),
      })),
    },
    { label: `贴顶自动收起 (${cfg.autoHideDelay}秒)`, type: "checkbox", checked: cfg.autoHide, click: (i) => patchCfg({ autoHide: i.checked, dock: "top" }) },
    { label: "全屏游戏/视频自动避让", type: "checkbox", checked: cfg.autoHideFullscreen, click: (i) => patchCfg({ autoHideFullscreen: i.checked }) },
    { label: "始终置顶", type: "checkbox", checked: cfg.alwaysOnTop, click: (i) => patchCfg({ alwaysOnTop: i.checked }) },
    { label: "鼠标穿透（锁定，不挡操作）", type: "checkbox", checked: cfg.clickThrough, click: (i) => patchCfg({ clickThrough: i.checked }) },
    { label: "开机自启", type: "checkbox", checked: cfg.autoStart, click: (i) => patchCfg({ autoStart: i.checked }) },
    { type: "separator" },
    { label: "刷新数据", click: () => { if (win && !win.isDestroyed()) win.webContents.reloadIgnoringCache(); if (daysWin && !daysWin.isDestroyed()) daysWin.webContents.reloadIgnoringCache(); } },
    { label: "恢复默认设置", click: () => { cfg = { ...DEFAULT_CFG }; saveCfg(); applyWindowFlags(); applyAutoStart(); restartHwPush(); loadWidget(); applyLayout(); if (daysWin && !daysWin.isDestroyed()) { const nb = computeDaysBounds(currentDisplay(), true); setDaysBoundsQuiet(nb); applyDaysFlags(); sendDaysState(); } buildTrayMenu(); } },
    { label: `关于 v${app.getVersion()}`, enabled: false },
    { label: "退出", click: () => { quitting = true; app.quit(); } },
  ]);
  tray.setContextMenu(menu);
}

function createTray() {
  const img = nativeImage.createFromPath(path.join(__dirname, "assets", "tray.png")).resize({ width: 16, height: 16, quality: "best" });
  tray = new Tray(img);
  tray.setToolTip("生活晴雨表挂件");
  tray.on("click", () => toggleWidget());
  tray.on("double-click", () => openFull());
  buildTrayMenu();
}

function showSystemNotice(title, body) {
  try {
    if (!Notification.isSupported()) return false;
    const n = new Notification({
      title: String(title || "生活晴雨表挂件").slice(0, 64),
      body: String(body || "").slice(0, 200),
      icon: path.join(__dirname, "assets", "icon.png"),
      silent: false,
    });
    n.on("click", () => { toggleWidget(true); });
    n.show();
    return true;
  } catch {
    return false;
  }
}

function registerIpc() {
  const fromWidget = (e) => (win && e.sender === win.webContents) || (daysWin && e.sender === daysWin.webContents) || (scratchWin && e.sender === scratchWin.webContents) || (wallpaperWin && e.sender === wallpaperWin.webContents) || (alarmsWin && e.sender === alarmsWin.webContents) || (alarmRingWin && e.sender === alarmRingWin.webContents);
  ipcMain.handle("widget:get-state", (e) => (fromWidget(e) ? { cfg, expanded, hiddenUp, compactCollapsed, barHeight: BAR_H, version: app.getVersion(), isPortable: IS_PORTABLE, displays: getDisplaysList() } : null));
  ipcMain.handle("widget:set-cfg", (e, patch) => (fromWidget(e) ? patchCfg(patch) : null));
  ipcMain.handle("widget:expand", (e, on, h) => { if (fromWidget(e)) setExpanded(on, h); return true; });
  ipcMain.handle("widget:collapse", (e) => { if (fromWidget(e)) collapseUp(); return true; });
  ipcMain.handle("widget:open-full", (e, target) => { if (fromWidget(e)) openFull(target); return true; });
  ipcMain.handle("widget:hide", (e) => { if (fromWidget(e)) toggleWidget(false); return true; });
  ipcMain.handle("widget:focus", (e) => { if (fromWidget(e) && win && !win.isDestroyed()) { win.focus(); return true; } return false; });
  ipcMain.handle("widget:set-bg", (e, hex) => {
    if (fromWidget(e) && win && !win.isDestroyed() && /^#[0-9a-fA-F]{6}$/.test(String(hex || ""))) {
      win.setBackgroundColor(String(hex));
      return true;
    }
    return false;
  });
  ipcMain.handle("widget:quit", (e) => { if (fromWidget(e)) { quitting = true; app.quit(); } return true; });
  ipcMain.handle("widget:retry", () => { loadWidget(); return true; });
  ipcMain.handle("widget:notify", (e, title, body) => (fromWidget(e) ? showSystemNotice(title, body) : false));
  ipcMain.handle("widget:open-external", (e, url) => {
    if (fromWidget(e) && /^https?:\/\//i.test(String(url))) shell.openExternal(String(url));
    return true;
  });
  ipcMain.handle("hw:get", (e) => (fromWidget(e) && hw ? hw.snapshot() : null));
  ipcMain.handle("update:get-state", (e) => (fromWidget(e) ? { ...updateState, currentVersion: app.getVersion(), isPortable: IS_PORTABLE } : null));
  ipcMain.handle("update:check", (e) => (fromWidget(e) ? checkAppUpdate() : null));
  ipcMain.handle("update:download", (e) => (fromWidget(e) ? downloadAppUpdate() : null));
  ipcMain.handle("update:install", (e) => (fromWidget(e) ? installAppUpdate() : null));
  ipcMain.handle("activity:get", (e) => (fromWidget(e) && activity ? activity.snapshot() : null));
  ipcMain.handle("activity:clear", (e) => { if (fromWidget(e) && activity) activity.clear(); return true; });
  ipcMain.handle("days:toggle", (e, force) => (fromWidget(e) ? toggleDaysWidget(force) : null));
  ipcMain.handle("days:get-state", (e) => (fromWidget(e) ? getDaysStatePayload() : null));
  ipcMain.handle("days:set-cfg", (e, patch) => (fromWidget(e) ? patchDaysCfg(patch) : null));
  ipcMain.handle("days:resize", (e, w, h, commit) => (fromWidget(e) ? resizeDaysBounds(w, h, Boolean(commit)) : null));
  ipcMain.handle("days:hide", (e) => { if (fromWidget(e)) toggleDaysWidget(false); return true; });
  ipcMain.handle("scratch:open", (e) => (fromWidget(e) ? openScratchPopup() : false));
  ipcMain.handle("alarms:open", (e) => (fromWidget(e) ? openAlarmsStudio() : false));
  ipcMain.handle("alarms:ring", (e, payload) => (fromWidget(e) ? openAlarmRingPopup(payload) : false));
  ipcMain.handle("wallpaper:open", (e, tab) => (fromWidget(e) ? openWallpaperStudio(tab) : false));
  ipcMain.handle("wallpaper:get-state", (e) => (fromWidget(e) && wpEngine ? wpEngine.getState() : null));
  ipcMain.handle("wallpaper:set-static", (e, opts) => (fromWidget(e) && wpEngine ? wpEngine.setStaticFromUrl(opts) : { ok: false }));
  ipcMain.handle("wallpaper:set-live", (e, opts) => (fromWidget(e) && wpEngine ? wpEngine.setLiveWallpaper(opts) : { ok: false }));
  ipcMain.handle("wallpaper:stop-live", (e) => (fromWidget(e) && wpEngine ? wpEngine.stopLiveWallpaper() : { ok: false }));
  ipcMain.handle("wallpaper:random", (e, cid) => (fromWidget(e) && wpEngine ? wpEngine.randomWallpaper(cid || "all") : { ok: false }));
  ipcMain.handle("wallpaper:pick-local", (e, opts) => (fromWidget(e) && wpEngine ? wpEngine.pickLocalWallpaper(opts) : { ok: false }));
  ipcMain.handle("wallpaper:download", (e, opts) => (fromWidget(e) && wpEngine ? wpEngine.downloadToUserFolder(opts) : { ok: false }));
  ipcMain.handle("wallpaper:fetch-remote", (e, url) => (fromWidget(e) && wpEngine ? wpEngine.fetchRemoteJson(url) : { ok: false }));
  ipcMain.handle("wallpaper:set-cfg", (e, patch) => (fromWidget(e) && wpEngine ? wpEngine.setConfig(patch) : null));
  ipcMain.handle("widget:broadcast-storage", (e) => {
    if (!fromWidget(e)) return false;
    if (win && !win.isDestroyed() && e.sender !== win.webContents) win.webContents.send("widget:storage-maybe-changed");
    if (daysWin && !daysWin.isDestroyed() && e.sender !== daysWin.webContents) daysWin.webContents.send("widget:storage-maybe-changed");
    return true;
  });

  // Lulu Pet IPC (strict sender allowlists: fromWidget vs fromPet)
  const fromPet = (e) => Boolean(pet && pet.win && !pet.win.isDestroyed() && e.sender === pet.win.webContents);
  ipcMain.handle("pet:getSettings", (e) => (fromWidget(e) && pet ? pet.getSettingsPayload() : null));
  ipcMain.handle("pet:updateSettings", (e, patch) => (fromWidget(e) && pet ? pet.updateSettings(patch) : null));
  ipcMain.handle("pet:selectAssets", (e) => (fromWidget(e) && pet ? pet.selectAssetsDir(win) : null));
  ipcMain.handle("pet:reloadAssets", (e) => (fromWidget(e) && pet ? pet.reloadAssets() : null));
  ipcMain.handle("pet:show", (e) => (fromWidget(e) && pet ? pet.show() : null));
  ipcMain.handle("pet:hide", (e) => (fromWidget(e) && pet ? pet.hide(false) : null));
  ipcMain.handle("pet:remind", (e, payload) => (fromWidget(e) && pet ? pet.remind(payload) : { ok: false, delivered: "fallback", reason: "unavailable" }));
  ipcMain.handle("pet:action", (e, payload) => (fromWidget(e) && pet ? pet.handleUserAction(payload) : { ok: false }));
  ipcMain.handle("pet:preview", (e, kind) => (fromWidget(e) && pet ? pet.previewReminder(kind) : { ok: false }));
  ipcMain.handle("pet:resetPosition", (e) => (fromWidget(e) && pet ? pet.resetPosition() : null));
  ipcMain.handle("pet:resetDefaults", (e) => (fromWidget(e) && pet ? pet.resetDefaults() : null));
  ipcMain.handle("pet:syncAgenda", (e, agenda) => (fromWidget(e) && pet ? pet.syncAgenda(agenda) : false));
  ipcMain.handle("pet:syncTheme", (e, themeInfo) => { if (fromWidget(e) && pet) pet.syncTheme(themeInfo); return true; });
  ipcMain.handle("pet:celebrate", (e, payload) => (fromWidget(e) && pet ? pet.celebrate(payload) : false));
  ipcMain.handle("pet:toggleFocus", (e, minutes) => (fromWidget(e) && pet ? pet.toggleFocus(minutes) : { ok: false }));

  // Internal pet renderer channels (ONLY accessible from local pet window)
  ipcMain.handle("pet:renderer-ready", (e) => (fromPet(e) ? pet.handleRendererReady() : null));
  ipcMain.handle("pet:ack", (e, reminderId) => (fromPet(e) ? pet.handleAck(String(reminderId || "")) : { ok: false }));
  ipcMain.handle("pet:load-clip", (e, clipId) => (fromPet(e) ? pet.readClip(String(clipId || "")) : { ok: false }));
  ipcMain.on("pet:set-ignore-mouse", (e, ignore) => { if (fromPet(e)) pet.setIgnoreMouse(Boolean(ignore)); });
  ipcMain.on("pet:drag-move", (e, dx, dy) => { if (fromPet(e)) pet.dragMove(dx, dy); });
  ipcMain.handle("pet:drag-end", (e) => (fromPet(e) ? pet.dragEnd() : null));
  ipcMain.on("pet:open-menu", (e) => { if (fromPet(e)) pet.showContextMenu(); });
  ipcMain.handle("pet:user-action", (e, payload) => (fromPet(e) ? pet.handleUserAction(payload) : { ok: false }));
  ipcMain.handle("pet:request-agenda", (e) => {
    if (!fromPet(e)) return false;
    if (win && !win.isDestroyed()) win.webContents.send("pet:request-agenda");
    return true;
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => toggleWidget(true));

  app.whenReady().then(async () => {
    app.setAppUserModelId("bond.cyagent.shenghuo.widget");
    const previousUrl = loadCfg();
    const targetUrl = migrationTarget(previousUrl);
    if (targetUrl) {
      try {
        await migrateStorage(BrowserWindow, previousUrl, targetUrl);
        cfg.serverUrl = targetUrl;
        saveCfg();
      } catch {
        dialog.showErrorBox("生活晴雨表挂件", "无法完成 HTTPS 本地数据迁移。原数据未删除，请重启挂件重试。");
        app.quit();
        return;
      }
    } else if (!isAllowedUrl(cfg.serverUrl)) cfg.serverUrl = DEFAULT_URL;
    activity = new ActivityTracker(app.getPath("userData"), {
      onUpdate: (snap) => {
        if (win && !win.isDestroyed()) win.webContents.send("activity:update", snap);
      },
      onReturn: (info) => {
        const mins = Math.max(1, Math.round((info.dur || 0) / 60));
        const awayMins = Math.max(1, Math.round((info.awaySec || 0) / 60));
        const desc = `${info.app}${info.title ? ` · ${info.title}` : ""}`;
        try {
          if (Notification.isSupported()) {
            const n = new Notification({
              title: `👋 欢迎回来（已离开约 ${awayMins} 分钟）`,
              body: `离开前你在：${desc}（持续 ${mins} 分钟）`,
              icon: path.join(__dirname, "assets", "icon.png"),
              silent: false,
            });
            n.on("click", () => {
              toggleWidget(true);
              if (win && !win.isDestroyed()) win.webContents.send("widget:command", "activity");
            });
            n.show();
          }
        } catch {}
      },
    });
    activity.setConfig({
      enabled: cfg.activityEnabled,
      paused: cfg.activityPaused,
      returnRemind: cfg.activityReturnRemind,
      idleMinutes: cfg.activityIdleMin,
      blacklist: cfg.activityBlacklist,
    });
    hw = new HardwareMonitor(handleFullscreen, (fg) => activity && activity.onSample(fg));
    hw.start();
    registerIpc();
    createWidget();
    createDaysWidget();
    wpEngine = new WallpaperEngine(app.getPath("userData"), {
      getBaseUrl: () => baseWidgetUrl(),
      onStateChange: (st) => {
        if (wallpaperWin && !wallpaperWin.isDestroyed()) wallpaperWin.webContents.send("wallpaper:state", st);
        if (win && !win.isDestroyed()) win.webContents.send("wallpaper:state", st);
        buildTrayMenu();
      },
      onNotice: (t, b) => showSystemNotice(t, b),
    });
    pet = new PetManager(app.getPath("userData"), {
      electron: { BrowserWindow, screen, Menu, dialog },
      onDesktopGuard: (targetWin, mode) => {
        if (process.platform !== "win32" || !targetWin || targetWin.isDestroyed()) return;
        const h = hwndOf(targetWin);
        if (!h) return;
        if (mode === "pin") {
          sendDeskHelperCmd(`PIN ${h}`);
        } else if (mode === "toolwin") {
          sendDeskHelperCmd(`UNPIN ${h}`);
          sendDeskHelperCmd(`TOOLWIN ${h}`);
        } else if (mode === "unpin") {
          sendDeskHelperCmd(`UNPIN ${h}`);
        }
      },
      onStateChange: (st) => {
        if (win && !win.isDestroyed()) win.webContents.send("pet:state", st);
        if (alarmsWin && !alarmsWin.isDestroyed()) alarmsWin.webContents.send("pet:state", st);
        if (daysWin && !daysWin.isDestroyed()) daysWin.webContents.send("pet:state", st);
        buildTrayMenu();
      },
      onAction: (act) => {
        if (act && act.action === "open-url" && /^https?:\/\//i.test(String(act.url || ""))) {
          shell.openExternal(String(act.url));
          return;
        }
        if (win && !win.isDestroyed()) win.webContents.send("pet:action", act);
      },
      onFallbackAlarm: (payload) => openAlarmRingPopup(payload),
      onFallbackNotice: (title, body) => showSystemNotice(title, body),
      onOpenCalendar: (cmd = {}) => {
        toggleDaysWidget(true);
        const sendCmd = () => {
          if (daysWin && !daysWin.isDestroyed()) daysWin.webContents.send("days:command", cmd);
        };
        if (daysWin && !daysWin.isDestroyed() && !daysWin.webContents.isLoading()) {
          setTimeout(sendCmd, 80);
        } else if (daysWin && !daysWin.isDestroyed()) {
          daysWin.webContents.once("did-finish-load", () => setTimeout(sendCmd, 120));
        }
      },
      onOpenAlarms: () => openAlarmsStudio(),
      onOpenSettings: () => {
        toggleWidget(true);
        if (win && !win.isDestroyed()) win.webContents.send("widget:command", "pet-settings");
      },
      onRequestAgenda: () => {
        if (win && !win.isDestroyed()) win.webContents.send("pet:request-agenda");
      },
    });
    createTray();
    pet.boot();
    wpEngine.restoreOnBoot();
    startMousePoll();
    applyAutoStart();
    restartHwPush();
    tipTimer = setInterval(updateTrayTooltip, 5000);

    try {
      globalShortcut.register("Alt+Shift+W", () => toggleWidget());
      globalShortcut.register("Alt+Shift+D", () => toggleDaysWidget());
      globalShortcut.register("Alt+Shift+C", () => toggleCollapse());
      globalShortcut.register("Alt+Shift+E", () => { toggleWidget(true); win.webContents.send("widget:command", "expand"); });
      globalShortcut.register("Alt+Shift+B", () => { patchCfg({ bossMode: !cfg.bossMode }); });
      globalShortcut.register("Alt+Shift+G", () => { openScratchPopup(); });
      globalShortcut.register("Alt+Shift+A", () => { openAlarmsStudio(); });
      globalShortcut.register("Alt+Shift+P", () => { wpEngine && wpEngine.randomWallpaper("all").catch(() => {}); });
      globalShortcut.register("Alt+Shift+L", () => { pet && pet.toggle(); });
    } catch {}

    const clampDaysToDisplays = () => {
      if (!daysWin || daysWin.isDestroyed()) return;
      const nb = computeDaysBounds(null, false);
      cfg.daysX = nb.x;
      cfg.daysY = nb.y;
      setDaysBoundsQuiet(nb);
      sendDaysState();
    };
    syncDisplayInfo();
    screen.on("display-metrics-changed", () => { syncDisplayInfo(); applyLayout(); clampDaysToDisplays(); if (pet) pet.clampToDisplays(); buildTrayMenu(); });
    screen.on("display-added", () => { syncDisplayInfo(); buildTrayMenu(); sendState(); });
    screen.on("display-removed", () => { syncDisplayInfo(); applyLayout(); clampDaysToDisplays(); if (pet) pet.clampToDisplays(); buildTrayMenu(); sendState(); });
  });

  app.on("before-quit", () => {
    quitting = true;
    if (activeDownloadReq) { try { activeDownloadReq.destroy(); } catch {} }
    clearInterval(pollTimer);
    clearInterval(hwTimer);
    clearInterval(tipTimer);
    clearInterval(animTimer);
    globalShortcut.unregisterAll();
    shutdownDeskHelper();
    if (pet) pet.destroy();
    if (wpEngine) wpEngine.destroy();
    if (activity) activity.stop();
    if (hw) hw.stop();
  });

  app.on("window-all-closed", (e) => e.preventDefault());
}
