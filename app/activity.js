"use strict";
/**
 * 生活晴雨表挂件 · 纯本机活动时间线 & 离开归来提醒
 * - 仅保存在本机 userData/activity-log.json，绝不上传服务器
 * - 自动保留最近 7 天，自动过滤锁屏 / 无痕浏览器 / 常见密码管理器
 */
const fs = require("fs");
const path = require("path");

const RETENTION_MS = 7 * 24 * 3600 * 1000;
const MAX_ENTRIES = 800;

const FRIENDLY_NAMES = {
  code: "VS Code",
  cursor: "Cursor",
  antigravity: "Antigravity",
  chrome: "Chrome",
  msedge: "Edge",
  firefox: "Firefox",
  brave: "Brave",
  wechat: "微信",
  weixin: "微信",
  qq: "QQ",
  tim: "TIM",
  dingtalk: "钉钉",
  feishu: "飞书",
  lark: "飞书",
  wxwork: "企业微信",
  winword: "Word",
  excel: "Excel",
  powerpnt: "PowerPoint",
  wps: "WPS",
  notepad: "记事本",
  "notepad++": "Notepad++",
  obsidian: "Obsidian",
  typora: "Typora",
  notion: "Notion",
  explorer: "资源管理器",
  windowsterminal: "终端",
  powershell: "PowerShell",
  pwsh: "PowerShell",
  cmd: "命令提示符",
  idea64: "IntelliJ IDEA",
  webstorm64: "WebStorm",
  pycharm64: "PyCharm",
  devenv: "Visual Studio",
  steam: "Steam",
  cloudmusic: "网易云音乐",
  qqmusic: "QQ音乐",
  bilibili: "哔哩哔哩",
  potplayer64: "PotPlayer",
  vlc: "VLC",
  photoshop: "Photoshop",
  figma: "Figma",
  postman: "Postman",
  navicat: "Navicat",
  datagrip64: "DataGrip",
  mstsc: "远程桌面",
};

const IGNORED_PROCS = new Set([
  "idle", "dwm", "lockapp", "logonui", "searchhost", "searchui", "searchapp",
  "startmenuexperiencehost", "shellexperiencehost", "taskhostw", "textinputhost",
  "sihost", "ctfmon", "systemsettings", "applicationframehost", "pickerhost",
  "1password", "bitwarden", "keepass", "keepassxc", "enpass", "lastpass",
  "生活晴雨表挂件", "shenghuo-widget",
]);

const PRIVATE_TITLE_RE = /(InPrivate|Incognito|Private Browsing|无痕|隐身模式|隐私窗口|密码|Password Manager|Bitwarden|1Password|KeePass)/i;

function friendlyApp(proc) {
  const raw = String(proc || "").trim();
  if (!raw) return "";
  const lower = raw.toLowerCase().replace(/\.exe$/i, "");
  return FRIENDLY_NAMES[lower] || raw.replace(/\.exe$/i, "");
}

function cleanTitle(title, appName) {
  let t = String(title || "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  if (appName) {
    const suffixRe = new RegExp(`\\s[-—–|·]\\s*${appName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
    t = t.replace(suffixRe, "").trim();
  }
  t = t.replace(/\s[-—–]\s*(Google Chrome|Microsoft Edge|Mozilla Firefox|Visual Studio Code)$/i, "").trim();
  return t.slice(0, 90);
}

class ActivityTracker {
  constructor(userDataDir, opts = {}) {
    this.filePath = path.join(userDataDir, "activity-log.json");
    this.onUpdate = typeof opts.onUpdate === "function" ? opts.onUpdate : null;
    this.onReturn = typeof opts.onReturn === "function" ? opts.onReturn : null;
    this.cfg = {
      enabled: true,
      paused: false,
      returnRemind: true,
      idleMinutes: 5,
      blacklist: "",
    };
    this.entries = [];
    this.current = null;
    this.pending = null;
    this.wasAway = false;
    this.awayStart = 0;
    this.lastActive = null;
    this.lastReturnNotice = null;
    this.lastSaveAt = 0;
    this.dirty = false;
    this.load();
  }

  setConfig(patch) {
    if (!patch || typeof patch !== "object") return;
    if ("enabled" in patch) this.cfg.enabled = Boolean(patch.enabled);
    if ("paused" in patch) this.cfg.paused = Boolean(patch.paused);
    if ("returnRemind" in patch) this.cfg.returnRemind = Boolean(patch.returnRemind);
    if ("idleMinutes" in patch) this.cfg.idleMinutes = Math.max(1, Math.min(120, Number(patch.idleMinutes) || 5));
    if ("blacklist" in patch) this.cfg.blacklist = String(patch.blacklist || "");
    if (!this.cfg.enabled || this.cfg.paused) {
      this.flushCurrent();
    }
    this.emit();
  }

  load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
      if (Array.isArray(raw)) {
        const cutoff = Date.now() - RETENTION_MS;
        this.entries = raw.filter((e) => e && Number(e.end) >= cutoff).slice(-MAX_ENTRIES);
      }
    } catch {
      this.entries = [];
    }
  }

  save(force = false) {
    const now = Date.now();
    if (!force && (!this.dirty || now - this.lastSaveAt < 15000)) return;
    try {
      const cutoff = now - RETENTION_MS;
      this.entries = this.entries.filter((e) => e && Number(e.end) >= cutoff).slice(-MAX_ENTRIES);
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.entries), "utf8");
      fs.renameSync(tmp, this.filePath);
      this.lastSaveAt = now;
      this.dirty = false;
    } catch {}
  }

  clear() {
    this.entries = [];
    this.current = null;
    this.pending = null;
    this.lastActive = null;
    this.lastReturnNotice = null;
    this.dirty = true;
    this.save(true);
    this.emit();
  }

  isBlacklisted(proc, app, title) {
    const pLower = String(proc || "").toLowerCase().replace(/\.exe$/i, "");
    if (!pLower || IGNORED_PROCS.has(pLower)) return true;
    if (title && PRIVATE_TITLE_RE.test(title)) return true;
    if (title && /生活晴雨表挂件/.test(title)) return true;
    const rawBl = String(this.cfg.blacklist || "").trim();
    if (rawBl) {
      const words = rawBl.split(/[,，;\n]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
      const hay = `${pLower} ${String(app || "").toLowerCase()} ${String(title || "").toLowerCase()}`;
      if (words.some((w) => hay.includes(w))) return true;
    }
    return false;
  }

  flushCurrent() {
    if (!this.current) return;
    const dur = Math.round((this.current.end - this.current.start) / 1000);
    if (dur >= 3) {
      const last = this.entries[this.entries.length - 1];
      if (last && last.app === this.current.app && last.title === this.current.title && (this.current.start - last.end) <= 60000) {
        last.end = this.current.end;
        last.dur = Math.max(1, Math.round((last.end - last.start) / 1000));
      } else {
        this.entries.push({ ...this.current, dur });
        if (this.entries.length > MAX_ENTRIES) this.entries.shift();
      }
      this.lastActive = { ...this.entries[this.entries.length - 1] };
      this.dirty = true;
      this.save(false);
    }
    this.current = null;
  }

  onSample(fg) {
    if (!fg || !this.cfg.enabled || this.cfg.paused) return;
    const now = Date.now();
    const idleSec = Math.max(0, Number(fg.idleSec) || 0);
    const idleThreshold = Math.max(60, (Number(this.cfg.idleMinutes) || 5) * 60);

    // 1. Check away / return
    if (idleSec >= idleThreshold) {
      if (!this.wasAway) {
        this.wasAway = true;
        this.awayStart = now - idleSec * 1000;
        if (this.current) {
          this.current.end = Math.max(this.current.start, this.awayStart);
          this.flushCurrent();
        }
        this.emit();
      }
      return;
    }

    if (this.wasAway && idleSec < 15) {
      const awaySec = Math.max(idleThreshold, Math.round((now - this.awayStart) / 1000));
      this.wasAway = false;
      this.awayStart = 0;
      const prev = this.lastActive || this.entries[this.entries.length - 1] || null;
      if (prev && this.cfg.returnRemind) {
        this.lastReturnNotice = {
          ts: now,
          awaySec,
          app: prev.app,
          title: prev.title,
          dur: prev.dur,
        };
        if (this.onReturn) {
          try { this.onReturn(this.lastReturnNotice); } catch {}
        }
      }
    }

    // 2. Track foreground app + title
    const proc = String(fg.proc || "").trim();
    const app = friendlyApp(proc);
    const title = cleanTitle(fg.title || "", app);
    if (!app || this.isBlacklisted(proc, app, fg.title || "")) {
      return;
    }

    if (this.current && this.current.app === app && this.current.title === title) {
      this.current.end = now;
      this.current.dur = Math.max(1, Math.round((now - this.current.start) / 1000));
      this.pending = null;
      this.lastActive = { ...this.current };
      this.save(false);
      this.emit();
      return;
    }

    // Debounce transient window switches (< 3s)
    if (!this.pending || this.pending.app !== app || this.pending.title !== title) {
      this.pending = { app, proc, title, since: now };
      return;
    }
    if (now - this.pending.since < 2500) {
      return;
    }

    this.flushCurrent();
    this.current = {
      id: `${now}-${Math.random().toString(36).slice(2, 6)}`,
      app,
      proc,
      title,
      start: this.pending.since,
      end: now,
      dur: Math.max(3, Math.round((now - this.pending.since) / 1000)),
    };
    this.pending = null;
    this.lastActive = { ...this.current };
    this.emit();
  }

  snapshot() {
    const now = Date.now();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayMs = todayStart.getTime();

    const list = [...this.entries];
    if (this.current && this.current.dur >= 3) {
      const last = list[list.length - 1];
      if (last && last.app === this.current.app && last.title === this.current.title && (this.current.start - last.end) <= 60000) {
        list[list.length - 1] = {
          ...last,
          end: this.current.end,
          dur: Math.max(1, Math.round((this.current.end - last.start) / 1000)),
          active: true,
        };
      } else {
        list.push({ ...this.current, active: true });
      }
    }

    const appTotals = new Map();
    for (const item of list) {
      if (item.end < todayMs) continue;
      const cur = appTotals.get(item.app) || 0;
      appTotals.set(item.app, cur + (Number(item.dur) || 0));
    }
    const topApps = Array.from(appTotals.entries())
      .map(([app, dur]) => ({ app, dur }))
      .sort((a, b) => b.dur - a.dur)
      .slice(0, 5);

    const recent = list.slice(-30).reverse();
    const returnNotice = this.lastReturnNotice && (now - this.lastReturnNotice.ts) < 120000
      ? this.lastReturnNotice
      : null;

    return {
      enabled: this.cfg.enabled,
      paused: this.cfg.paused,
      wasAway: this.wasAway,
      current: this.current ? { ...this.current } : null,
      lastActive: this.lastActive ? { ...this.lastActive } : null,
      recent,
      topApps,
      returnNotice,
    };
  }

  emit() {
    if (this.onUpdate) {
      try { this.onUpdate(this.snapshot()); } catch {}
    }
  }

  stop() {
    this.flushCurrent();
    this.save(true);
  }
}

module.exports = { ActivityTracker };
