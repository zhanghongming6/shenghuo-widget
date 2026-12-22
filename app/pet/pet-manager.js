"use strict";
/**
 * 噜噜桌宠 · 主进程管理器
 * 职责：透明无边框窗口生命周期、透明区域穿透、拖动与边缘吸附、多显示器恢复、
 * 全屏自动避让、1 秒 ACK 提醒确认与异常回退、提醒优先级队列、右键快捷菜单与番茄专注。
 */
const fs = require("fs");
const path = require("path");
const {
  loadAssetCatalog,
  summarizeCatalog,
  readClipAsset,
} = require("./pet-assets");

const WIN_W = 356;
const WIN_H = 420;
const EDGE_SNAP_PX = 28;
const EDGE_MARGIN = 10;
const REMIND_ACK_TIMEOUT_MS = 1000;

const SIZE_MAP = {
  sm: 80,
  md: 100,
  lg: 128,
  xl: 156,
};

const PRIORITY_RANK = {
  formal: 100,
  alarm: 100,
  calendar: 90,
  ahead: 70,
  life: 50,
  celebrate: 40,
  preview: 85,
};

const DEFAULT_PET_CFG = {
  enabled: true,
  character: "lulu", // lulu | lumei
  assetsPath: "",
  size: "md", // sm | md | lg | xl
  opacity: 0.94, // 0.30..1.00 (CSS opacity only, never win.setOpacity on transparent window)
  alwaysOnTop: false,
  edgeSnap: true,
  alarmRemindMode: "pet", // pet | popup | system
  calendarRemindMode: "pet", // pet | system
  aheadRemind: true,
  celebrateOnDone: true,
  autoHideFullscreen: true,
  standbyMode: "quiet", // quiet (still standby) | active (animated idle)
  autoSleep: true,
  allowInteract: true,
  randomWalk: false,
  // Phase 5: 生活晴雨表特色联动（默认关闭，可独立开关）
  lifeWorkStart: false,
  lifeLunch: false,
  lifeOffWork: false,
  lifeFriday: false,
  lifePayday: false,
  lifeSedentary: false,
  lifeWeather: false,
  lifeHoliday: false,
  lifeFocus: false,
  // Position persistence (local userData only, never cloud-synced)
  x: null,
  y: null,
  displayId: null,
  anchorSide: "right", // left | right
};

function sanitizePetCfg(raw = {}, base = DEFAULT_PET_CFG) {
  const next = { ...base };
  const allowed = Object.keys(DEFAULT_PET_CFG);
  for (const k of Object.keys(raw || {})) {
    if (allowed.includes(k)) next[k] = raw[k];
  }
  next.enabled = Boolean(next.enabled);
  if (!["lulu", "lumei", "lulu_winter", "lumei_winter", "lulu_duo"].includes(next.character)) next.character = "lulu";
  next.assetsPath = typeof next.assetsPath === "string" ? next.assetsPath.trim().slice(0, 500) : "";
  if (!Object.prototype.hasOwnProperty.call(SIZE_MAP, next.size)) next.size = "md";
  const op = Number(next.opacity);
  next.opacity = Number.isFinite(op) ? Math.min(1, Math.max(0.3, Math.round(op * 100) / 100)) : 0.94;
  if (!["pet", "popup", "system"].includes(next.alarmRemindMode)) next.alarmRemindMode = "pet";
  if (!["pet", "system"].includes(next.calendarRemindMode)) next.calendarRemindMode = "pet";
  if (!["quiet", "active"].includes(next.standbyMode)) next.standbyMode = "quiet";
  for (const bk of [
    "alwaysOnTop", "edgeSnap", "aheadRemind", "celebrateOnDone",
    "autoHideFullscreen", "autoSleep", "allowInteract", "randomWalk",
    "lifeWorkStart", "lifeLunch", "lifeOffWork", "lifeFriday",
    "lifePayday", "lifeSedentary", "lifeWeather", "lifeHoliday", "lifeFocus",
  ]) {
    next[bk] = Boolean(next[bk]);
  }
  next.x = Number.isFinite(Number(next.x)) && next.x !== null ? Math.round(Number(next.x)) : null;
  next.y = Number.isFinite(Number(next.y)) && next.y !== null ? Math.round(Number(next.y)) : null;
  next.displayId = Number.isFinite(Number(next.displayId)) && next.displayId !== null ? Number(next.displayId) : null;
  if (!["left", "right"].includes(next.anchorSide)) next.anchorSide = "right";
  return next;
}

function clampToWorkArea(x, y, wa, w = WIN_W, h = WIN_H) {
  const minX = wa.x - Math.round(w * 0.45);
  const maxX = wa.x + wa.width - Math.round(w * 0.55);
  const minY = wa.y - Math.round(h * 0.55);
  const maxY = wa.y + wa.height - h + 6;
  const cx = Math.min(Math.max(Math.round(x), minX), Math.max(minX, maxX));
  const cy = Math.min(Math.max(Math.round(y), minY), Math.max(minY, maxY));
  return { x: cx, y: cy, width: w, height: h };
}

function computeSnappedBounds(x, y, wa, { edgeSnap = true, w = WIN_W, h = WIN_H, petH = 100 } = {}) {
  const clamped = clampToWorkArea(x, y, wa, w, h);
  let nx = clamped.x;
  let ny = clamped.y;
  let snappedEdge = "free";
  const petW = Math.round(petH * 0.95);
  const rightPetRight = nx + w - EDGE_MARGIN;
  const leftPetLeft = nx + EDGE_MARGIN;
  const centerScreenX = wa.x + wa.width / 2;
  const approxPetCenter = nx + w / 2;
  let anchorSide = approxPetCenter < centerScreenX ? "left" : "right";

  if (edgeSnap) {
    const distRight = Math.abs((wa.x + wa.width - EDGE_MARGIN) - rightPetRight);
    const distLeft = Math.abs((wa.x + EDGE_MARGIN) - leftPetLeft);
    const distBottom = Math.abs((wa.y + wa.height) - (ny + h));
    const distTop = Math.abs((wa.y + EDGE_MARGIN) - (ny + h - petH - EDGE_MARGIN));

    if (distRight <= EDGE_SNAP_PX) {
      nx = wa.x + wa.width - w;
      anchorSide = "right";
      snappedEdge = "right";
    } else if (distLeft <= EDGE_SNAP_PX) {
      nx = wa.x;
      anchorSide = "left";
      snappedEdge = "left";
    }

    if (distBottom <= EDGE_SNAP_PX) {
      ny = wa.y + wa.height - h;
      snappedEdge = snappedEdge === "free" ? "bottom" : `bottom-${snappedEdge}`;
    } else if (distTop <= EDGE_SNAP_PX) {
      ny = wa.y - (h - petH - EDGE_MARGIN * 2);
      snappedEdge = snappedEdge === "free" ? "top" : `top-${snappedEdge}`;
    }
  }

  // Keep pet figure completely inside screen even after edge snap
  const minX = anchorSide === "left" ? wa.x : wa.x - (w - petW - EDGE_MARGIN * 2);
  const maxX = anchorSide === "right" ? wa.x + wa.width - w : wa.x + wa.width - petW - EDGE_MARGIN * 2;
  nx = Math.min(Math.max(Math.round(nx), Math.round(minX)), Math.round(maxX));
  const minY = wa.y - (h - petH - EDGE_MARGIN * 2);
  const maxY = wa.y + wa.height - h;
  ny = Math.min(Math.max(Math.round(ny), Math.round(minY)), Math.round(maxY));

  return { x: nx, y: ny, width: w, height: h, anchorSide, snappedEdge };
}

function defaultBoundsForWorkArea(wa, w = WIN_W, h = WIN_H) {
  return {
    x: Math.round(wa.x + wa.width - w - 8),
    y: Math.round(wa.y + wa.height - h),
    width: w,
    height: h,
    anchorSide: "right",
  };
}

function reminderPriority(item) {
  if (!item) return 0;
  if (item.stage === "ahead") return PRIORITY_RANK.ahead;
  if (item.stage === "preview") return PRIORITY_RANK.preview;
  return PRIORITY_RANK[item.type] || 50;
}

function sortReminderQueue(queue) {
  return [...queue].sort((a, b) => {
    const pDiff = reminderPriority(b) - reminderPriority(a);
    if (pDiff !== 0) return pDiff;
    return (a.createdAt || 0) - (b.createdAt || 0);
  });
}

class PetManager {
  constructor(userDataDir, deps = {}) {
    this.userDataDir = userDataDir;
    this.cfgFile = path.join(userDataDir, "pet-config.json");
    this.electron = deps.electron || null;
    this.onStateChange = deps.onStateChange || (() => {});
    this.onAction = deps.onAction || (() => {});
    this.onFallbackAlarm = deps.onFallbackAlarm || (() => {});
    this.onFallbackNotice = deps.onFallbackNotice || (() => {});
    this.onOpenCalendar = deps.onOpenCalendar || (() => {});
    this.onOpenAlarms = deps.onOpenAlarms || (() => {});
    this.onOpenSettings = deps.onOpenSettings || (() => {});
    this.onRequestAgenda = deps.onRequestAgenda || (() => {});
    this.onDesktopGuard = deps.onDesktopGuard || (() => {});

    this.cfg = this.loadCfg();
    this.catalog = loadAssetCatalog(this.cfg.assetsPath, { character: this.cfg.character });
    this.win = null;
    this.rendererReady = false;
    this.fsHidden = false;
    this.userHidden = false;
    this.activeReminder = null;
    this.reminderQueue = [];
    this.pendingAcks = new Map(); // reminderId -> { timer, resolve, payload, sentAt, onFallback }
    this.reminderSeq = 0;
    this.agenda = { items: [], totalCount: 0, overdueCount: 0, updatedAt: 0 };
    this.themeInfo = { theme: "light", uiVersion: "modern", accent: "teal" };
    this.focusTimer = null;
    this.focusEndsAt = 0;
  }

  loadCfg() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.cfgFile, "utf8"));
      return sanitizePetCfg(raw, DEFAULT_PET_CFG);
    } catch {
      return { ...DEFAULT_PET_CFG };
    }
  }

  saveCfg() {
    try {
      fs.mkdirSync(path.dirname(this.cfgFile), { recursive: true });
      fs.writeFileSync(this.cfgFile, JSON.stringify(this.cfg, null, 2), "utf8");
    } catch {}
  }

  getSettingsPayload() {
    return {
      cfg: { ...this.cfg },
      assets: summarizeCatalog(this.catalog),
      visible: Boolean(this.win && !this.win.isDestroyed() && this.win.isVisible()),
      focusActive: Boolean(this.focusEndsAt > Date.now()),
      focusEndsAt: this.focusEndsAt,
      sizePx: SIZE_MAP[this.cfg.size] || 100,
    };
  }

  emitState() {
    const payload = this.getSettingsPayload();
    if (this.win && !this.win.isDestroyed() && this.rendererReady) {
      try { this.win.webContents.send("pet:settings", payload); } catch {}
    }
    try { this.onStateChange(payload); } catch {}
    return payload;
  }

  resolveDisplay() {
    const scr = this.electron?.screen;
    if (!scr) return { id: 0, workArea: { x: 0, y: 0, width: 1920, height: 1040 } };
    const displays = scr.getAllDisplays();
    if (this.cfg.displayId !== null) {
      const found = displays.find((d) => d.id === this.cfg.displayId);
      if (found) return found;
    }
    if (this.cfg.x !== null && this.cfg.y !== null) {
      const matched = scr.getDisplayMatching({ x: this.cfg.x, y: this.cfg.y, width: WIN_W, height: WIN_H });
      if (matched) return matched;
    }
    return scr.getPrimaryDisplay();
  }

  computeWindowBounds(reset = false) {
    const disp = this.resolveDisplay();
    const wa = disp.workArea;
    const petH = SIZE_MAP[this.cfg.size] || 100;
    if (reset || this.cfg.x === null || this.cfg.y === null) {
      const def = defaultBoundsForWorkArea(wa, WIN_W, WIN_H);
      return { ...def, displayId: disp.id };
    }
    const snapped = computeSnappedBounds(this.cfg.x, this.cfg.y, wa, {
      edgeSnap: this.cfg.edgeSnap,
      w: WIN_W,
      h: WIN_H,
      petH,
    });
    return { ...snapped, displayId: disp.id };
  }

  ensureWindow() {
    if (!this.cfg.enabled) return null;
    if (this.win && !this.win.isDestroyed()) return this.win;
    if (!this.electron?.BrowserWindow) return null;

    const b = this.computeWindowBounds(false);
    this.cfg.x = b.x;
    this.cfg.y = b.y;
    this.cfg.displayId = b.displayId;
    this.cfg.anchorSide = b.anchorSide || "right";
    this.rendererReady = false;

    const { BrowserWindow } = this.electron;
    this.win = new BrowserWindow({
      x: b.x,
      y: b.y,
      width: WIN_W,
      height: WIN_H,
      frame: false,
      transparent: true,
      backgroundColor: "#00000000",
      hasShadow: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      skipTaskbar: true,
      alwaysOnTop: Boolean(this.cfg.alwaysOnTop),
      show: false,
      title: "生活晴雨表 · 噜噜桌宠",
      webPreferences: {
        preload: path.join(__dirname, "pet-preload.js"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
        backgroundThrottling: true,
      },
    });

    this.win.setIgnoreMouseEvents(true, { forward: true });
    this.applyWindowFlags();

    this.win.loadFile(path.join(__dirname, "pet.html")).catch(() => {});

    this.win.once("ready-to-show", () => {
      if (!this.win || this.win.isDestroyed()) return;
      if (this.cfg.enabled && !this.userHidden && !this.fsHidden) {
        this.win.showInactive();
      }
      this.applyWindowFlags();
      this.emitState();
    });

    this.win.on("minimize", (e) => {
      if (this.cfg.enabled && !this.userHidden && !this.fsHidden && this.win && !this.win.isDestroyed()) {
        try { e.preventDefault(); } catch {}
        try {
          this.win.restore();
          this.win.showInactive();
          this.applyWindowFlags();
        } catch {}
      }
    });

    this.win.on("closed", () => {
      this.win = null;
      this.rendererReady = false;
      this.failAllPendingAcks("window_closed");
      this.emitState();
    });

    this.win.webContents.on("render-process-gone", () => {
      this.rendererReady = false;
      this.failAllPendingAcks("renderer_gone");
      try { if (this.win && !this.win.isDestroyed()) this.win.destroy(); } catch {}
      this.win = null;
      this.emitState();
    });

    return this.win;
  }

  applyWindowFlags() {
    if (!this.win || this.win.isDestroyed()) return;
    const shouldShow = Boolean(this.cfg.enabled && !this.userHidden && !this.fsHidden);
    const elevate = Boolean(this.cfg.alwaysOnTop || this.activeReminder);
    if (!shouldShow) {
      try { this.onDesktopGuard(this.win, "unpin"); } catch {}
      return;
    }
    try {
      if (elevate) {
        this.onDesktopGuard(this.win, "toolwin");
        this.win.setAlwaysOnTop(true, "floating");
      } else {
        this.win.setAlwaysOnTop(false, "normal");
        this.onDesktopGuard(this.win, "pin");
      }
    } catch {}
  }

  boot() {
    if (this.cfg.enabled) {
      this.ensureWindow();
    }
    return this.getSettingsPayload();
  }

  show() {
    this.userHidden = false;
    this.fsHidden = false;
    if (!this.cfg.enabled) {
      this.cfg.enabled = true;
      this.saveCfg();
    }
    const w = this.ensureWindow();
    if (w && !w.isDestroyed()) {
      w.showInactive();
      this.applyWindowFlags();
    }
    return this.emitState();
  }

  hide(disablePersist = false) {
    this.userHidden = true;
    if (disablePersist) {
      this.cfg.enabled = false;
      this.saveCfg();
    }
    if (this.win && !this.win.isDestroyed()) {
      try { this.onDesktopGuard(this.win, "unpin"); } catch {}
      if (disablePersist) {
        try { this.win.close(); } catch {}
      } else {
        this.win.hide();
      }
    }
    return this.emitState();
  }

  toggle(force) {
    const visible = Boolean(this.win && !this.win.isDestroyed() && this.win.isVisible());
    const next = typeof force === "boolean" ? force : !visible;
    return next ? this.show() : this.hide(false);
  }

  updateSettings(patch = {}) {
    const prev = { ...this.cfg };
    this.cfg = sanitizePetCfg(patch, this.cfg);
    this.saveCfg();

    if (prev.assetsPath !== this.cfg.assetsPath || prev.character !== this.cfg.character) {
      this.catalog = loadAssetCatalog(this.cfg.assetsPath, { character: this.cfg.character });
      if (this.win && !this.win.isDestroyed() && this.rendererReady) {
        try { this.win.webContents.send("pet:assets", summarizeCatalog(this.catalog)); } catch {}
      }
    }

    if (!this.cfg.enabled) {
      this.activeReminder = null;
      this.reminderQueue = [];
      this.failAllPendingAcks("disabled");
      if (this.win && !this.win.isDestroyed()) {
        try { this.onDesktopGuard(this.win, "unpin"); } catch {}
        try { this.win.close(); } catch {}
      }
    } else if (!prev.enabled || !this.win || this.win.isDestroyed()) {
      this.userHidden = false;
      this.ensureWindow();
    } else {
      this.applyWindowFlags();
      if (prev.edgeSnap !== this.cfg.edgeSnap || prev.size !== this.cfg.size) {
        this.clampToDisplays();
      }
      if (prev.autoHideFullscreen !== this.cfg.autoHideFullscreen && !this.cfg.autoHideFullscreen && this.fsHidden) {
        this.onFullscreenChange(false);
      }
    }

    return this.emitState();
  }

  async selectAssetsDir(parentWin = null) {
    if (!this.electron?.dialog) {
      return { ok: false, canceled: true, state: this.getSettingsPayload() };
    }
    const res = await this.electron.dialog.showOpenDialog(parentWin || undefined, {
      title: "选择 LuluPet 安装目录或素材目录（含 manifest.json）",
      properties: ["openDirectory"],
      defaultPath: this.cfg.assetsPath || undefined,
    });
    if (res.canceled || !res.filePaths || !res.filePaths[0]) {
      return { ok: false, canceled: true, state: this.getSettingsPayload() };
    }
    const chosen = res.filePaths[0];
    this.cfg.assetsPath = chosen;
    this.saveCfg();
    this.catalog = loadAssetCatalog(chosen, { character: this.cfg.character });
    if (this.win && !this.win.isDestroyed() && this.rendererReady) {
      try { this.win.webContents.send("pet:assets", summarizeCatalog(this.catalog)); } catch {}
    }
    return {
      ok: this.catalog.mode === "lulu",
      canceled: false,
      state: this.emitState(),
    };
  }

  reloadAssets() {
    this.catalog = loadAssetCatalog(this.cfg.assetsPath, { character: this.cfg.character });
    if (this.win && !this.win.isDestroyed() && this.rendererReady) {
      try { this.win.webContents.send("pet:assets", summarizeCatalog(this.catalog)); } catch {}
    }
    return this.emitState();
  }

  resetPosition() {
    const b = this.computeWindowBounds(true);
    this.cfg.x = b.x;
    this.cfg.y = b.y;
    this.cfg.displayId = b.displayId;
    this.cfg.anchorSide = b.anchorSide;
    this.saveCfg();
    if (this.win && !this.win.isDestroyed()) {
      try { this.win.setBounds({ x: b.x, y: b.y, width: WIN_W, height: WIN_H }, false); } catch {}
    }
    return this.emitState();
  }

  resetDefaults() {
    const keepAssets = this.cfg.assetsPath;
    this.cfg = { ...DEFAULT_PET_CFG, assetsPath: keepAssets };
    this.saveCfg();
    this.resetPosition();
    return this.updateSettings(this.cfg);
  }

  clampToDisplays() {
    if (!this.win || this.win.isDestroyed()) return;
    const b = this.computeWindowBounds(false);
    this.cfg.x = b.x;
    this.cfg.y = b.y;
    this.cfg.displayId = b.displayId;
    this.cfg.anchorSide = b.anchorSide;
    this.saveCfg();
    try { this.win.setBounds({ x: b.x, y: b.y, width: WIN_W, height: WIN_H }, false); } catch {}
    this.emitState();
  }

  dragMove(dx, dy) {
    if (!this.win || this.win.isDestroyed()) return;
    const b = this.win.getBounds();
    const nx = Math.round(b.x + (Number(dx) || 0));
    const ny = Math.round(b.y + (Number(dy) || 0));
    try { this.win.setPosition(nx, ny, false); } catch {}
  }

  dragEnd() {
    if (!this.win || this.win.isDestroyed()) return this.getSettingsPayload();
    const b = this.win.getBounds();
    const scr = this.electron?.screen;
    const disp = scr ? scr.getDisplayMatching(b) : this.resolveDisplay();
    const petH = SIZE_MAP[this.cfg.size] || 100;
    const snapped = computeSnappedBounds(b.x, b.y, disp.workArea, {
      edgeSnap: this.cfg.edgeSnap,
      w: WIN_W,
      h: WIN_H,
      petH,
    });
    this.cfg.x = snapped.x;
    this.cfg.y = snapped.y;
    this.cfg.displayId = disp.id;
    this.cfg.anchorSide = snapped.anchorSide;
    this.saveCfg();
    try { this.win.setBounds({ x: snapped.x, y: snapped.y, width: WIN_W, height: WIN_H }, false); } catch {}
    return this.emitState();
  }

  setIgnoreMouse(ignore) {
    if (!this.win || this.win.isDestroyed()) return;
    try {
      if (ignore) this.win.setIgnoreMouseEvents(true, { forward: true });
      else this.win.setIgnoreMouseEvents(false);
    } catch {}
  }

  onFullscreenChange(isFs) {
    if (!this.win || this.win.isDestroyed()) return;
    if (!this.cfg.autoHideFullscreen) {
      if (this.fsHidden) {
        this.fsHidden = false;
        if (this.cfg.enabled && !this.userHidden) {
          this.win.showInactive();
          this.applyWindowFlags();
        }
      }
      return;
    }
    if (isFs && !this.fsHidden) {
      this.fsHidden = true;
      try { this.onDesktopGuard(this.win, "unpin"); } catch {}
      if (this.win.isVisible()) this.win.hide();
    } else if (!isFs && this.fsHidden) {
      this.fsHidden = false;
      if (this.cfg.enabled && !this.userHidden) {
        this.win.showInactive();
        this.applyWindowFlags();
      }
    }
  }

  handleRendererReady() {
    this.rendererReady = true;
    const payload = {
      settings: this.getSettingsPayload(),
      assets: summarizeCatalog(this.catalog),
      agenda: this.agenda,
      theme: this.themeInfo,
    };
    if (this.win && !this.win.isDestroyed()) {
      try { this.win.webContents.send("pet:init", payload); } catch {}
    }
    try { this.onRequestAgenda(); } catch {}
    return payload;
  }

  readClip(clipId) {
    return readClipAsset(this.catalog, clipId);
  }

  syncAgenda(agenda = {}) {
    const items = Array.isArray(agenda.items) ? agenda.items.slice(0, 12) : [];
    this.agenda = {
      items,
      totalCount: Number(agenda.totalCount ?? items.length) || 0,
      overdueCount: Number(agenda.overdueCount || 0) || 0,
      updatedAt: Date.now(),
    };
    if (this.win && !this.win.isDestroyed() && this.rendererReady) {
      try { this.win.webContents.send("pet:agenda", this.agenda); } catch {}
    }
    return true;
  }

  syncTheme(themeInfo = {}) {
    this.themeInfo = {
      theme: String(themeInfo.theme || "light"),
      uiVersion: themeInfo.uiVersion === "classic" ? "classic" : "modern",
      accent: String(themeInfo.accent || "teal"),
    };
    if (this.win && !this.win.isDestroyed() && this.rendererReady) {
      try { this.win.webContents.send("pet:theme", this.themeInfo); } catch {}
    }
  }

  celebrate(payload = {}) {
    if (!this.cfg.enabled || !this.cfg.celebrateOnDone) return false;
    if (!this.win || this.win.isDestroyed() || !this.rendererReady) return false;
    try {
      this.win.webContents.send("pet:celebrate", {
        text: String(payload.text || "干得漂亮！"),
        allDone: Boolean(payload.allDone),
      });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * 提醒投递（含唯一 ID、优先级队列、1 秒 ACK 确认与超时自动回退）
   */
  remind(rawPayload = {}, opts = {}) {
    const timeoutMs = Math.max(100, Number(opts.timeoutMs) || REMIND_ACK_TIMEOUT_MS);
    const reminderId = `pet-rem-${Date.now()}-${++this.reminderSeq}`;
    const payload = {
      reminderId,
      type: String(rawPayload.type || "alarm"), // alarm | calendar | life | preview
      stage: String(rawPayload.stage || "due"), // due | ahead | snooze | catchup | preview | birthday | anniversary | life
      taskId: String(rawPayload.taskId || rawPayload.id || ""),
      icon: String(rawPayload.icon || "🔔").slice(0, 4),
      title: String(rawPayload.title || "定时提醒").slice(0, 80),
      note: String(rawPayload.note || "").slice(0, 200),
      time: String(rawPayload.time || "").slice(0, 24),
      label: String(rawPayload.label || "").slice(0, 60),
      sound: String(rawPayload.sound || "chime"),
      url: /^https?:\/\//i.test(String(rawPayload.url || "")) ? String(rawPayload.url) : "",
      strong: rawPayload.strong !== false,
      autoCloseSec: Number(rawPayload.autoCloseSec) || (rawPayload.stage === "ahead" ? 15 : rawPayload.type === "life" ? 16 : 0),
      createdAt: Date.now(),
    };

    const runFallback = (reason) => {
      if (typeof opts.onFallback === "function") {
        try { opts.onFallback(payload, reason); } catch {}
        return;
      }
      if (payload.type === "alarm" && payload.strong) {
        this.onFallbackAlarm(payload);
      } else {
        this.onFallbackNotice(
          `${payload.icon} ${payload.title}`,
          `${payload.label || payload.time}${payload.note ? ` · ${payload.note}` : ""}`
        );
      }
    };

    if (!this.cfg.enabled) {
      runFallback("pet_disabled");
      return Promise.resolve({ ok: false, delivered: "fallback", reminderId, reason: "pet_disabled" });
    }
    if (this.fsHidden && this.cfg.autoHideFullscreen && payload.type === "life") {
      return Promise.resolve({ ok: false, delivered: "suppressed", reminderId, reason: "fullscreen_quiet" });
    }

    if (!this.win || this.win.isDestroyed()) {
      this.ensureWindow();
    }
    if (!this.win || this.win.isDestroyed() || !this.rendererReady) {
      runFallback("pet_not_ready");
      return Promise.resolve({ ok: false, delivered: "fallback", reminderId, reason: "pet_not_ready" });
    }

    // If a reminder is already active: queue lower/equal priority; preempt only if higher priority
    if (this.activeReminder) {
      const curP = reminderPriority(this.activeReminder);
      const nextP = reminderPriority(payload);
      if (nextP <= curP) {
        this.reminderQueue = sortReminderQueue([...this.reminderQueue, payload]);
        return Promise.resolve({ ok: true, delivered: "queued", reminderId, queueLength: this.reminderQueue.length });
      }
      // Re-queue current active reminder and show higher-priority one immediately
      this.reminderQueue = sortReminderQueue([this.activeReminder, ...this.reminderQueue]);
    }

    return this._dispatchNow(payload, timeoutMs, runFallback);
  }

  _dispatchNow(payload, timeoutMs, runFallback) {
    const sentAt = Date.now();
    this.activeReminder = payload;
    this.applyWindowFlags();

    // Ensure pet is visible for formal/preview reminders even if temporarily hidden
    if (this.win && !this.win.isDestroyed() && !this.win.isVisible() && !this.fsHidden) {
      try { this.win.showInactive(); } catch {}
    }

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        const entry = this.pendingAcks.get(payload.reminderId);
        if (!entry) return;
        this.pendingAcks.delete(payload.reminderId);
        if (this.activeReminder && this.activeReminder.reminderId === payload.reminderId) {
          this.activeReminder = null;
          this.applyWindowFlags();
        }
        // Revoke any late rendering in pet window so no duplicate reminder appears
        if (this.win && !this.win.isDestroyed()) {
          try { this.win.webContents.send("pet:revoke", { reminderId: payload.reminderId }); } catch {}
        }
        runFallback("ack_timeout");
        resolve({ ok: false, delivered: "fallback", reminderId: payload.reminderId, reason: "ack_timeout" });
      }, timeoutMs);

      this.pendingAcks.set(payload.reminderId, { timer, resolve, payload, sentAt, runFallback });

      try {
        this.win.webContents.send("pet:reminder", payload);
      } catch {
        clearTimeout(timer);
        this.pendingAcks.delete(payload.reminderId);
        if (this.activeReminder && this.activeReminder.reminderId === payload.reminderId) {
          this.activeReminder = null;
          this.applyWindowFlags();
        }
        runFallback("send_failed");
        resolve({ ok: false, delivered: "fallback", reminderId: payload.reminderId, reason: "send_failed" });
      }
    });
  }

  handleAck(reminderId) {
    const entry = this.pendingAcks.get(reminderId);
    if (!entry) return { ok: false, stale: true };
    clearTimeout(entry.timer);
    this.pendingAcks.delete(reminderId);
    const latencyMs = Date.now() - entry.sentAt;
    entry.resolve({ ok: true, delivered: "pet", reminderId, latencyMs });
    return { ok: true, latencyMs };
  }

  failAllPendingAcks(reason) {
    for (const [id, entry] of this.pendingAcks.entries()) {
      clearTimeout(entry.timer);
      this.pendingAcks.delete(id);
      try { entry.runFallback(reason); } catch {}
      try { entry.resolve({ ok: false, delivered: "fallback", reminderId: id, reason }); } catch {}
    }
    this.activeReminder = null;
  }

  _pumpQueue() {
    if (this.activeReminder || !this.reminderQueue.length) {
      this.applyWindowFlags();
      return;
    }
    const next = this.reminderQueue.shift();
    if (!next) return;
    this._dispatchNow(next, REMIND_ACK_TIMEOUT_MS, (p) => {
      if (p.type === "alarm" && p.strong) this.onFallbackAlarm(p);
      else this.onFallbackNotice(`${p.icon} ${p.title}`, p.label || p.note || p.time);
    });
  }

  handleUserAction(action = {}) {
    const act = String(action.action || "");
    const reminderId = String(action.reminderId || "");

    if (reminderId && this.activeReminder && this.activeReminder.reminderId === reminderId) {
      if (["done", "dismiss", "snooze", "ack-close"].includes(act)) {
        this.activeReminder = null;
        this._pumpQueue();
      }
    }

    if (act === "open-calendar") {
      this.onOpenCalendar(action.eventId ? { eventId: String(action.eventId) } : {});
      return { ok: true };
    }
    if (act === "new-calendar-event") {
      this.onOpenCalendar({ createNew: true });
      return { ok: true };
    }
    if (act === "open-alarms") {
      this.onOpenAlarms();
      return { ok: true };
    }
    if (act === "open-settings") {
      this.onOpenSettings();
      return { ok: true };
    }
    if (act === "toggle-focus") {
      return this.toggleFocus(Number(action.minutes) || 25);
    }

    // Forward business actions (alarm done/snooze/url, calendar done) back to main widget renderer
    try { this.onAction(action); } catch {}
    return { ok: true };
  }

  previewReminder(kind = "alarm") {
    const now = new Date();
    const hm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    return this.remind({
      type: kind === "calendar" ? "calendar" : "alarm",
      stage: "preview",
      taskId: "",
      icon: kind === "calendar" ? "📅" : "🔔",
      title: kind === "calendar" ? "项目需求评审会议（测试）" : "提交本周周报（测试提醒）",
      note: "这是噜噜桌宠提醒预览，不会影响您的真实打卡记录～",
      time: hm,
      label: "测试提醒预览",
      sound: "chime",
      strong: true,
    });
  }

  toggleFocus(minutes = 25) {
    if (this.focusTimer) {
      clearTimeout(this.focusTimer);
      this.focusTimer = null;
      this.focusEndsAt = 0;
      this.emitState();
      return { ok: true, focusActive: false };
    }
    const mins = Math.min(120, Math.max(1, Number(minutes) || 25));
    this.focusEndsAt = Date.now() + mins * 60000;
    this.focusTimer = setTimeout(() => {
      this.focusTimer = null;
      this.focusEndsAt = 0;
      this.emitState();
      this.remind({
        type: "life",
        stage: "life",
        icon: "🍅",
        title: "本次专注已完成，休息一下吧！",
        note: `刚刚专注了 ${mins} 分钟，起来活动一下、喝口水～`,
        time: `${mins}分钟`,
        label: "番茄专注完成",
        sound: "chime",
        strong: false,
        autoCloseSec: 20,
      });
    }, mins * 60000);
    this.emitState();
    return { ok: true, focusActive: true, focusEndsAt: this.focusEndsAt };
  }

  showContextMenu() {
    if (!this.electron?.Menu || !this.win || this.win.isDestroyed()) return;
    const { Menu } = this.electron;
    const focusOn = Boolean(this.focusEndsAt > Date.now());
    const remMin = focusOn ? Math.max(1, Math.ceil((this.focusEndsAt - Date.now()) / 60000)) : 25;
    const menu = Menu.buildFromTemplate([
      {
        label: "📋 今日事项气泡",
        click: () => {
          if (this.win && !this.win.isDestroyed()) this.win.webContents.send("pet:command", "toggle-agenda");
        },
      },
      { label: "📅 打开日历事件挂件", click: () => this.onOpenCalendar({}) },
      { label: "⏰ 打开闹钟与周期提醒", click: () => this.onOpenAlarms() },
      { type: "separator" },
      {
        label: focusOn ? `⏹ 结束专注（剩余约 ${remMin} 分钟）` : "🍅 开启 25 分钟番茄专注",
        click: () => this.toggleFocus(25),
      },
      { label: "🔔 测试桌宠提醒", click: () => this.previewReminder("alarm") },
      {
        label: "✨ 做个小动作",
        click: () => {
          if (this.win && !this.win.isDestroyed()) this.win.webContents.send("pet:command", "play-fidget");
        },
      },
      {
        label: "💃 跳一段完整舞",
        click: () => {
          if (this.win && !this.win.isDestroyed()) this.win.webContents.send("pet:command", "play-dance");
        },
      },
      {
        label: "🎭 切换形象",
        submenu: [
          ["lulu", "噜噜（经典）"],
          ["lumei", "噜妹（蕾丝帽）"],
          ["lulu_winter", "噜噜（冬日暖装）"],
          ["lumei_winter", "噜妹（冬日暖装）"],
          ["lulu_duo", "噜噜&噜妹（双人同框）"],
        ].map(([id, label]) => ({
          label,
          type: "radio",
          checked: (this.cfg.character || "lulu") === id,
          click: () => this.updateSettings({ character: id }),
        })),
      },
      {
        label: "📐 桌宠大小",
        submenu: [
          ["sm", "小 (80px)"],
          ["md", "标准 (100px)"],
          ["lg", "大 (128px)"],
          ["xl", "超大 (156px)"],
        ].map(([id, label]) => ({
          label,
          type: "radio",
          checked: this.cfg.size === id,
          click: () => this.updateSettings({ size: id }),
        })),
      },
      {
        label: "🧘 安静待机模式（平时不动）",
        type: "checkbox",
        checked: (this.cfg.standbyMode || "quiet") === "quiet",
        click: (item) => this.updateSettings({ standbyMode: item.checked ? "quiet" : "active" }),
      },
      {
        label: "📌 始终置顶",
        type: "checkbox",
        checked: Boolean(this.cfg.alwaysOnTop),
        click: (item) => this.updateSettings({ alwaysOnTop: item.checked }),
      },
      {
        label: "🧲 屏幕边缘吸附",
        type: "checkbox",
        checked: Boolean(this.cfg.edgeSnap),
        click: (item) => this.updateSettings({ edgeSnap: item.checked }),
      },
      { type: "separator" },
      { label: "⚙️ 桌宠设置…", click: () => this.onOpenSettings() },
      { label: "🔄 恢复默认位置", click: () => this.resetPosition() },
      { label: "🙈 暂时隐藏桌宠 (Alt+Shift+L)", click: () => this.hide(false) },
    ]);
    menu.popup({ window: this.win });
  }

  destroy() {
    if (this.focusTimer) {
      clearTimeout(this.focusTimer);
      this.focusTimer = null;
    }
    this.failAllPendingAcks("app_quit");
    if (this.win && !this.win.isDestroyed()) {
      try { this.onDesktopGuard(this.win, "unpin"); } catch {}
      try { this.win.destroy(); } catch {}
    }
    this.win = null;
  }
}

module.exports = {
  WIN_W,
  WIN_H,
  EDGE_SNAP_PX,
  REMIND_ACK_TIMEOUT_MS,
  SIZE_MAP,
  DEFAULT_PET_CFG,
  sanitizePetCfg,
  clampToWorkArea,
  computeSnappedBounds,
  defaultBoundsForWorkArea,
  reminderPriority,
  sortReminderQueue,
  PetManager,
};
