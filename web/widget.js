/* 生活晴雨表 · 桌面挂件 v1.1（服务器热更新 + 桌面硬件采集/通知/动画收起） */
(() => {
  "use strict";

  const API = "./api";
  const DW = window.desktopWidget || null;
  const IS_DESKTOP = Boolean(DW && DW.isDesktop);
  const CFG_KEY = "life_hub_widget_cfg_v1";
  const BG_LOCAL_KEY = "life_hub_widget_bg_v1";
  const WORK_KEY = "life_hub_work_cfg_v1";
  const WATCH_KEY = "life_hub_funds_watchlist_v1";
  const MEMO_KEY = "life_hub_memos_v1";
  const DAYS_KEY = "life_hub_days_matter_v1";
  const SYNC_PASS_KEY = "life_hub_sync_pass_v1";
  const SYNC_VER_KEY = "life_hub_sync_ver_v1";
  const CITY_KEY = "oil_app_city_v1";
  const $ = (id) => document.getElementById(id);

  // ---------------------------------------------------------------------------
  // Modules & Config
  // ---------------------------------------------------------------------------
  const HW_MODS = new Set(["cpu", "mem", "gpu", "fps", "net", "disk", "battery"]);
  const MODULES = {
    weather: { icon: "🌤", name: "天气", card: "weather" },
    oil: { icon: "⛽", name: "今日油价", card: "oil" },
    gold: { icon: "🥇", name: "今日金价", card: "gold" },
    stocks: { icon: "📈", name: "股市指数（轮播）", card: "stocks" },
    funds: { icon: "💰", name: "自选基金今日盈亏", card: "funds" },
    moyu: { icon: "🐟", name: "下班倒计时 / 今日已赚", card: "moyu" },
    payday: { icon: "💵", name: "发薪日 / 距周五", card: "moyu" },
    holiday: { icon: "🎉", name: "节日倒计时", card: "holiday" },
    daysmatter: { icon: "📅", name: "重要事件倒计时 (Days Matter)", card: "daysmatter" },
    activity: { icon: "🧭", name: "刚刚在做 (活动时间线)", card: "activity" },
    cpu: { icon: "🧠", name: "CPU 占用 / 温度", card: "hwcore" },
    mem: { icon: "🧮", name: "内存占用", card: "hwcore" },
    gpu: { icon: "🎮", name: "GPU 占用 / 温度 / 显存", card: "hwgpu" },
    fps: { icon: "⚡", name: "屏幕帧数 (FPS / Hz)", card: "hwgpu" },
    net: { icon: "📶", name: "实时网速", card: "hwgpu" },
    disk: { icon: "💽", name: "磁盘空间", card: "hwgpu" },
    battery: { icon: "🔋", name: "电池电量", card: "hwgpu" },
    memo: { icon: "📝", name: "随手记 & 专注番茄钟", card: "memo" },
    lottery: { icon: "🎱", name: "双色球 / 大乐透开奖", card: "lottery" },
    quote: { icon: "💬", name: "每日一句", card: "weather" },
  };
  const DEFAULT_ORDER = [
    ["weather", true], ["oil", true], ["gold", true], ["stocks", true], ["funds", true],
    ["lottery", true], ["moyu", true], ["holiday", true], ["daysmatter", true], ["activity", true], ["payday", false],
    ["cpu", true], ["mem", true], ["gpu", true], ["fps", true], ["net", true], ["disk", false], ["battery", false],
    ["memo", true], ["quote", false],
  ];
  const DEFAULT_CFG = {
    modules: DEFAULT_ORDER.map(([id, on]) => ({ id, on })),
    theme: "light",
    accent: "teal",
    font: "apple",
    textColor: "",
    bgImage: "",
    bgOverlay: "dark",
    bgOverlayAlpha: 0.42,
    bgBlur: 2,
    bgAlpha: 0.92,
    fontSize: 13,
    city: "",
    goldMode: "au",
    holidayMode: "statutory",
    stockPicks: ["1.000001", "0.399001", "0.399006", "100.HSI", "100.NDX", "100.SPX"],
    stockShow: 2,
    stockRotate: 5,
    clockSeconds: true,
    autoCollapse: true,
    collapseOnLeave: false,
    // Auto-hide (synced to desktop cfg & also previewable in browser)
    autoHide: false,
    autoHideDelay: 5,
    autoHideAnim: true,
    compactMode: false,
    bossMode: false,
    gameMode: false,
    widgetStyle: "bar",
    // Alerts
    tempWarn: 75,
    tempHot: 85,
    notifyEnabled: true,
    hwAlertNotify: true,
    goldAlertLow: "",
    goldAlertHigh: "",
    fundAlertPct: "",
  };
  const DEFAULT_WORK = { salary: 10000, workDays: 21.75, start: "09:00", end: "18:00", payday: 15, lunch: 1.5 };

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function loadCfg() {
    const raw = loadJSON(CFG_KEY, {}) || {};
    const cfg = { ...DEFAULT_CFG, ...raw };
    const known = new Set(Object.keys(MODULES));
    const seen = new Set();
    const mods = [];
    (Array.isArray(raw.modules) ? raw.modules : DEFAULT_CFG.modules).forEach((m) => {
      if (m && known.has(m.id) && !seen.has(m.id)) { seen.add(m.id); mods.push({ id: m.id, on: Boolean(m.on) }); }
    });
    DEFAULT_ORDER.forEach(([id, on]) => { if (!seen.has(id)) mods.push({ id, on }); });
    cfg.modules = mods;
    return cfg;
  }

  let cfg = loadCfg();
  let work = { ...DEFAULT_WORK, ...(loadJSON(WORK_KEY, {}) || {}) };
  let watchlist = loadJSON(WATCH_KEY, []) || [];

  function saveCfg() {
    try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch {}
  }

  const city = () => cfg.city || localStorage.getItem(CITY_KEY) || "济南";

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------
  const S = {
    oil: null, gold: null, stocks: null, funds: null, weather: null, quote: null, cities: null, lottery: null,
    hw: null,
    activity: null,
    cardIdx: 0,
    fps: { cur: null, low1: null, frameMs: null, hz: null },
    hist: { cpu: [], mem: [], gpu: [], fps: [], rx: [], tx: [] },
    stockOffset: 0,
    panelOpen: false,
    view: "detail",
    desk: null,
    petState: null,
    lastOk: 0,
    updateInfo: null,
    updateState: null,
    alertCooldown: {},
    pomo: { running: false, remain: 0, total: 0, label: "" },
    browserHover: true,
    browserManualCollapsed: false,
    browserHideTimer: null,
  };

  // ---------------------------------------------------------------------------
  // Utils
  // ---------------------------------------------------------------------------
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
  function fmt(v, d = 2) {
    const n = num(v);
    if (n === null) return "--";
    return n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  const sign = (v, d = 2) => { const n = num(v); return n === null ? "--" : `${n > 0 ? "+" : ""}${fmt(n, d)}`; };
  const dirCls = (v) => { const n = num(v); return n === null ? "" : n > 0 ? "up" : n < 0 ? "down" : ""; };
  function money(v, d = 2) {
    const n = num(v);
    if (n === null) return "--";
    return `${n > 0 ? "+" : n < 0 ? "-" : ""}¥${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}`;
  }
  function gb(bytes, d = 1) {
    const n = num(bytes);
    if (n === null) return "--";
    return `${(n / 1073741824).toFixed(d)}G`;
  }
  function rate(bps) {
    const n = num(bps) || 0;
    if (n >= 1048576) return `${(n / 1048576).toFixed(n >= 10485760 ? 0 : 1)}M/s`;
    if (n >= 1024) return `${Math.round(n / 1024)}K/s`;
    return `${Math.round(n)}B/s`;
  }
  const pad2 = (n) => String(n).padStart(2, "0");
  function localDateStr(d = new Date()) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }
  const WG_QUICK_ICONS = ["📅", "🎯", "💼", "🎂", "❤️", "✈️", "🎓", "💰", "🏥", "🏃", "🧺", "🍽️"];
  function guessQuickIcon(title) {
    const t = String(title || "");
    if (/生日|蛋糕|派对/i.test(t)) return "🎂";
    if (/结婚|纪念|周年|恋爱/i.test(t)) return "❤️";
    if (/会议|评审|周会|工作|项目/i.test(t)) return "💼";
    if (/考试|雅思|考研|学习/i.test(t)) return "🎓";
    if (/工资|发薪|还款|房租|理财/i.test(t)) return "💰";
    if (/航班|飞机|出差|旅游|旅行/i.test(t)) return "✈️";
    if (/体检|医院|牙医|吃药/i.test(t)) return "🏥";
    if (/健身|跑步|运动/i.test(t)) return "🏃";
    if (/洗衣|家务|打扫/i.test(t)) return "🧺";
    if (/聚餐|吃饭|火锅|约饭/i.test(t)) return "🍽️";
    return "📅";
  }
  function hms(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${pad2(Math.floor(s / 3600))}:${pad2(Math.floor((s % 3600) / 60))}:${pad2(s % 60)}`;
  }
  function ms(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`;
  }
  const parseHM = (s) => { const [h, m] = String(s || "0:0").split(":").map(Number); return (h || 0) * 3600 + (m || 0) * 60; };
  const lvPct = (p) => (p >= 90 ? "lv-hot" : p >= 75 ? "lv-warn" : "");
  const lvTemp = (t) => (t === null || t === undefined ? "" : t >= cfg.tempHot ? "lv-hot" : t >= cfg.tempWarn ? "lv-warn" : "");
  function weatherEmoji(icon, text) {
    const k = `${icon || ""} ${text || ""}`;
    if (/thunder|storm|雷/.test(k)) return "⛈️";
    if (/snow|雪/.test(k)) return "❄️";
    if (/sleet|冻/.test(k)) return "🌨️";
    if (/rain|drizzle|雨/.test(k)) return "🌧️";
    if (/fog|雾|霾/.test(k)) return "🌫️";
    if (/cloud-sun|多云/.test(k)) return "⛅";
    if (/cloud|阴/.test(k)) return "☁️";
    if (/sun|晴/.test(k)) return new Date().getHours() >= 19 || new Date().getHours() < 6 ? "🌙" : "☀️";
    return "🌤";
  }

  let toastTimer = null;
  function toast(msg) {
    let el = document.querySelector(".toast");
    if (!el) { el = document.createElement("div"); el.className = "toast"; document.body.appendChild(el); }
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2200);
  }

  function sendNotice(key, title, body, cooldownMs = 300000) {
    if (!cfg.notifyEnabled) return;
    const now = Date.now();
    if (key && S.alertCooldown[key] && now - S.alertCooldown[key] < cooldownMs) return;
    if (key) S.alertCooldown[key] = now;
    if (IS_DESKTOP && DW.notify) {
      DW.notify(title, body);
    } else if ("Notification" in window && Notification.permission === "granted") {
      try { new Notification(title, { body }); } catch {}
    } else {
      toast(`${title}：${body}`);
    }
  }

  async function getJSON(path) {
    const res = await fetch(`${API}${path}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    S.lastOk = Date.now();
    return data;
  }

  function openFull(hash) {
    if (IS_DESKTOP) DW.openFull(hash || "");
    else window.open(`./${hash || ""}`, "_blank", "noopener");
  }

  function openScratchPopup() {
    if (IS_DESKTOP) {
      if (typeof DW.openScratch === "function") {
        DW.openScratch();
        return;
      }
      // Seamless fallback on v1.3.11 shells before user updates to v1.3.12
      const base = location.href.replace(/widget\.html.*$/, "");
      DW.openFull(`${base}scratch.html`);
      return;
    }
    const w = 960;
    const h = 760;
    const left = Math.max(0, Math.round((window.screen.width - w) / 2));
    const top = Math.max(0, Math.round((window.screen.height - h) / 2));
    window.open("./scratch.html", "shenghuo_scratch_popup", `width=${w},height=${h},left=${left},top=${top},resizable=yes,scrollbars=yes`);
  }

  function isBoss() { return Boolean((IS_DESKTOP && S.desk?.cfg?.bossMode) || (!IS_DESKTOP && cfg.bossMode)); }
  function isGame() { return Boolean((IS_DESKTOP && S.desk?.cfg?.gameMode) || (!IS_DESKTOP && cfg.gameMode)); }
  function isCardStyle() { return ((IS_DESKTOP && S.desk?.cfg?.widgetStyle) || cfg.widgetStyle) === "card"; }

  // ---------------------------------------------------------------------------
  // Days Matter (Important Events Countdown)
  // ---------------------------------------------------------------------------
  const DM_COLORS = {
    blue: "#2f6fd6",
    teal: "#2c7a6b",
    rose: "#cf4f78",
    orange: "#d97a1e",
    purple: "#7656c9",
    graphite: "#374151",
  };
  const DM_WEEK = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

  function defaultDaysEvents() {
    const nextYear = new Date().getFullYear() + 1;
    return [
      { id: "dm-newyear", title: `${nextYear} 元旦`, date: `${nextYear}-01-01`, repeat: "yearly", color: "blue", pinned: true, remind: true },
    ];
  }

  const DM_HISTORY_MS = 180 * 24 * 60 * 60 * 1000;

  function loadDaysEvents() {
    const raw = loadJSON(DAYS_KEY, null);
    if (!Array.isArray(raw) || !raw.length) return defaultDaysEvents();
    const now = Date.now();
    return raw.filter((e) => {
      if (!e || !e.id || !e.title || !e.date) return false;
      if (e.completed && e.completedAt && (now - Number(e.completedAt) >= DM_HISTORY_MS)) return false;
      return true;
    });
  }

  let daysEvents = loadDaysEvents();
  function saveDaysEvents() {
    try { localStorage.setItem(DAYS_KEY, JSON.stringify(daysEvents)); } catch {}
  }

  let wgLunarFmt = null;
  try { wgLunarFmt = new Intl.DateTimeFormat("zh-CN-u-ca-chinese", { timeZone: "Asia/Shanghai", month: "numeric", day: "numeric" }); } catch {}
  function wgLunarParts(y, m, d) {
    if (!wgLunarFmt) return { lm: 0, ld: 0 };
    try {
      const parts = wgLunarFmt.formatToParts(new Date(y, m - 1, d, 12, 0, 0));
      const mPart = (parts.find((p) => p.type === "month")?.value || "").replace(/[闰月]/g, "");
      const dPart = parts.find((p) => p.type === "day")?.value || "";
      const mMap = { "正": 1, "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9, "十": 10, "冬": 11, "十一": 11, "腊": 12, "十二": 12 };
      return { lm: parseInt(mPart, 10) || mMap[mPart] || 0, ld: parseInt(dPart, 10) || 0 };
    } catch { return { lm: 0, ld: 0 }; }
  }
  const WG_REPEAT_LABELS = { weekly: "每周", monthly: "每月", yearly: "每年", "lunar-yearly": "每年农历" };

  function calcDaysEvent(ev) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const parts = String(ev.date || "").split("-").map((n) => parseInt(n, 10));
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
      return { days: 0, absDays: 0, isPast: false, isToday: false, prefix: "还有", targetStr: ev.date || "--", weekStr: "" };
    }
    let target = new Date(parts[0], parts[1] - 1, parts[2]);
    const anchorDay = Number(ev.anchorDay) || parts[2];
    if (ev.repeat === "yearly") {
      const maxCur = new Date(today.getFullYear(), parts[1], 0).getDate();
      target = new Date(today.getFullYear(), parts[1] - 1, Math.min(anchorDay, maxCur));
      if (target < today) {
        const maxNxt = new Date(today.getFullYear() + 1, parts[1], 0).getDate();
        target = new Date(today.getFullYear() + 1, parts[1] - 1, Math.min(anchorDay, maxNxt));
      }
    } else if (ev.repeat === "monthly") {
      const maxCur = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
      target = new Date(today.getFullYear(), today.getMonth(), Math.min(anchorDay, maxCur));
      if (target < today) {
        const totalM = today.getFullYear() * 12 + today.getMonth() + 1;
        const ny = Math.floor(totalM / 12), nm = (totalM % 12) + 1;
        target = new Date(ny, nm - 1, Math.min(anchorDay, new Date(ny, nm, 0).getDate()));
      }
    } else if (ev.repeat === "weekly") {
      const delta = (target.getDay() - today.getDay() + 7) % 7;
      target = new Date(today.getFullYear(), today.getMonth(), today.getDate() + delta);
    } else if (ev.repeat === "lunar-yearly") {
      const lm = Number(ev.lunarMonth) || wgLunarParts(parts[0], parts[1], parts[2]).lm;
      const ld = Number(ev.lunarDay) || wgLunarParts(parts[0], parts[1], parts[2]).ld;
      if (lm && ld) {
        for (let i = 0; i <= 420; i++) {
          const cand = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
          const lp = wgLunarParts(cand.getFullYear(), cand.getMonth() + 1, cand.getDate());
          if (lp.lm === lm && lp.ld === ld) { target = cand; break; }
        }
      }
    }
    const diff = Math.round((target.getTime() - today.getTime()) / 86400000);
    const targetStr = `${target.getFullYear()}-${pad2(target.getMonth() + 1)}-${pad2(target.getDate())}`;
    const weekStr = DM_WEEK[target.getDay()];
    return {
      days: diff,
      absDays: Math.abs(diff),
      isPast: diff < 0,
      isToday: diff === 0,
      prefix: diff === 0 ? "就是今天" : diff > 0 ? "还有" : "已经",
      targetStr,
      weekStr,
    };
  }

  function sortedDaysEvents() {
    return daysEvents.filter((e) => !e.completed).sort((a, b) => {
      const ca = calcDaysEvent(a);
      const cb = calcDaysEvent(b);
      const aDue = ca.days <= 0;
      const bDue = cb.days <= 0;
      if (aDue !== bDue) return aDue ? -1 : 1;
      if (aDue && bDue) return ca.days - cb.days;
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return ca.days - cb.days;
    });
  }

  function checkDaysMatterAlerts() {
    if (!cfg.notifyEnabled) return;
    const todayKey = localDateStr();
    for (const ev of daysEvents) {
      if (!ev.remind || ev.completed) continue;
      const c = calcDaysEvent(ev);
      if (c.days <= 0 || c.days === 1 || c.days === 3) {
        const msg = c.days < 0
          ? `「${ev.title}」已逾期 ${c.absDays} 天，尚未标记完成！`
          : c.days === 0
          ? `今天就是「${ev.title}」！`
          : `距离「${ev.title}」还有 ${c.days} 天（${c.targetStr} ${c.weekStr}）`;
        sendNotice(`dm-${ev.id}-${todayKey}`, "📅 重要事件提醒", msg, 86400000);
      }
    }
  }

  function fmtDurShort(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s < 60) return `${s}s`;
    const m = Math.floor(s / 60);
    if (m < 60) return `${m}m`;
    const h = Math.floor(m / 60);
    const rm = m % 60;
    return rm ? `${h}h${rm}m` : `${h}h`;
  }

  function fmtHHMM(ts) {
    if (!ts) return "--:--";
    const d = new Date(ts);
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  // ---------------------------------------------------------------------------
  // Holidays (official 2026 / 2027 State Council schedules)
  // ---------------------------------------------------------------------------
  const HOLIDAYS = [
    { name: "元旦", st: true, dates: ["2026-01-01", "2027-01-01", "2028-01-01"], sch: { 2026: { off: 3, range: "1/1~1/3", work: ["1月4日(周日)"] }, 2027: { off: 3, range: "1/1~1/3", work: [] } } },
    { name: "腊八节", st: false, dates: ["2026-01-26", "2027-01-15", "2028-01-04"] },
    { name: "北方小年", st: false, dates: ["2026-02-10", "2027-01-30", "2028-01-19"] },
    { name: "除夕", st: false, dates: ["2026-02-16", "2027-02-05", "2028-01-25"], note: "并入春节连休" },
    { name: "春节", st: true, dates: ["2026-02-17", "2027-02-06", "2028-01-26"], sch: { 2026: { off: 9, range: "2/15~2/23", work: ["2月14日(周六)", "2月28日(周六)"] }, 2027: { off: 9, range: "2/5~2/13", work: ["1月31日(周日)", "2月14日(周日)"] } } },
    { name: "元宵节", st: false, dates: ["2026-03-03", "2027-02-20", "2028-02-09"] },
    { name: "清明节", st: true, dates: ["2026-04-05", "2027-04-05", "2028-04-04"], sch: { 2026: { off: 3, range: "4/4~4/6", work: [] }, 2027: { off: 3, range: "4/3~4/5", work: [] } } },
    { name: "劳动节", st: true, dates: ["2026-05-01", "2027-05-01", "2028-05-01"], sch: { 2026: { off: 5, range: "5/1~5/5", work: ["5月9日(周六)"] }, 2027: { off: 5, range: "5/1~5/5", work: ["5月8日(周六)"] } } },
    { name: "端午节", st: true, dates: ["2026-06-19", "2027-06-09", "2028-05-28"], sch: { 2026: { off: 3, range: "6/19~6/21", work: [] }, 2027: { off: 1, range: "6/9当天", work: [] } } },
    { name: "七夕节", st: false, dates: ["2026-08-19", "2027-08-08", "2028-08-26"] },
    { name: "中秋节", st: true, dates: ["2026-09-25", "2027-09-15", "2028-10-03"], sch: { 2026: { off: 3, range: "9/25~9/27", work: [] }, 2027: { off: 1, range: "9/15当天", work: [] } } },
    { name: "国庆节", st: true, dates: ["2026-10-01", "2027-10-01", "2028-10-01"], sch: { 2026: { off: 7, range: "10/1~10/7", work: ["9月20日(周日)", "10月10日(周六)"] }, 2027: { off: 7, range: "10/1~10/7", work: ["9月26日(周日)", "10月9日(周六)"] } } },
    { name: "重阳节", st: false, dates: ["2026-10-18", "2027-10-08", "2028-10-26"] },
    { name: "冬至", st: false, dates: ["2026-12-22", "2027-12-22", "2028-12-21"] },
  ];

  function upcomingHolidays(onlyStatutory) {
    const now = new Date();
    const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const list = [];
    HOLIDAYS.forEach((h) => {
      if (onlyStatutory && !h.st) return;
      for (const ds of h.dates) {
        const [y, m, d] = ds.split("-").map(Number);
        const t = new Date(y, m - 1, d).getTime();
        if (t >= today0) {
          const sch = h.sch ? h.sch[y] : null;
          list.push({ ...h, y, m, d, t, sch, isToday: t === today0 });
          break;
        }
      }
    });
    return list.sort((a, b) => a.t - b.t);
  }

  function countdown(t) {
    const diff = Math.max(0, Math.floor((t - Date.now()) / 1000));
    return { days: Math.floor(diff / 86400), clock: hms(diff % 86400) };
  }

  // ---------------------------------------------------------------------------
  // Work pulse & Funds summary
  // ---------------------------------------------------------------------------
  // Reuse the statutory holiday table above instead of treating every
  // Saturday/Sunday as a day off. Unpublished years keep weekday defaults.
  function workDayKind(date) {
    const year = date.getFullYear();
    const month = date.getMonth() + 1, day = date.getDate();
    const key = month * 100 + day;
    let makeup = false;
    for (const holiday of HOLIDAYS) {
      const sch = holiday.st && holiday.sch?.[year];
      if (!sch) continue;
      const range = /^(\d+)\/(\d+)(?:~(\d+)\/(\d+)|当天)$/.exec(sch.range || "");
      if (range) {
        const from = +range[1] * 100 + +range[2];
        const to = range[3] ? +range[3] * 100 + +range[4] : from;
        if (key >= from && key <= to) return "holiday";
      }
      makeup ||= (sch.work || []).some((label) => {
        const m = /^(\d+)月(\d+)日/.exec(label);
        return m && +m[1] === month && +m[2] === day;
      });
    }
    if (makeup) return "work";
    return [0, 6].includes(date.getDay()) ? "weekend" : "work";
  }

  function workPulse() {
    const now = new Date();
    const wd = now.getDay();
    const dayKind = workDayKind(now);
    const weekend = dayKind === "weekend";
    const startSec = parseHM(work.start);
    const endSec = Math.max(startSec + 3600, parseHM(work.end));
    const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    const total = endSec - startSec;
    const daily = Number(work.salary || 0) / Math.max(1, Number(work.workDays) || 21.75);
    const effSec = Math.max(3600, total - (Number(work.lunch) || 0) * 3600);
    const perSec = daily / effSec;
    let state = "work", label = "距下班", clock = "", earned = 0, ratio = 0;
    if (dayKind === "holiday") { state = "holiday"; label = "假期"; clock = "休息中"; ratio = 1; }
    else if (weekend) { state = "weekend"; label = "周末"; clock = "躺平中"; ratio = 1; }
    else if (nowSec < startSec) { state = "before"; label = "距上班"; clock = hms(startSec - nowSec); }
    else if (nowSec >= endSec) { state = "after"; label = "已下班"; clock = "下班快乐"; earned = daily; ratio = 1; }
    else { ratio = (nowSec - startSec) / total; earned = daily * ratio; clock = hms(endSec - nowSec); }

    const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const pd = Math.min(31, Math.max(1, Number(work.payday) || 15));
    const lastThis = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    let pay = new Date(now.getFullYear(), now.getMonth(), Math.min(pd, lastThis));
    if (pay < today0) {
      const lastNext = new Date(now.getFullYear(), now.getMonth() + 2, 0).getDate();
      pay = new Date(now.getFullYear(), now.getMonth() + 1, Math.min(pd, lastNext));
    }
    const payDays = Math.round((pay - today0) / 86400000);
    const toFri = weekend ? null : (5 - wd + 7) % 7;
    return { state, label, clock, earned, ratio, daily, perSec, payDays, pay, toFri };
  }

  function fundsSummary() {
    const map = new Map(((S.funds && S.funds.funds) || []).map((f) => [f.code, f]));
    let hold = 0, cum = 0, today = 0, ready = 0, up = 0, down = 0;
    const rows = [];
    watchlist.forEach((w) => {
      const live = map.get(w.code);
      const amt = Number(w.amount || 0);
      hold += amt;
      cum += Number(w.cumPnl || 0);
      let pct = null, est = null;
      if (live && live.estReady && live.estPct !== null && live.estPct !== undefined) {
        ready++;
        pct = Number(live.estPct);
        if (pct > 0) up++; else if (pct < 0) down++;
        const settled = Boolean(live.confirmed && w.settledNavDate && live.navDate && w.settledNavDate >= live.navDate);
        est = settled
          ? Number((w.lastSettled && w.lastSettled.date === live.navDate ? (w.lastSettled.dayDelta ?? w.lastSettled.delta) : 0) || 0)
          : amt * (pct / 100);
        today += est;
      }
      rows.push({ code: w.code, name: (live && live.name) || w.name || w.code, amt, pct, est, live });
    });
    const mp = (S.funds && S.funds.marketPhase) || null;
    return { hold, cum, today, ready, up, down, rows, mp, pct: hold > 0 ? (today / hold) * 100 : 0 };
  }

  // ---------------------------------------------------------------------------
  // Market Alerts & Hardware Alerts
  // ---------------------------------------------------------------------------
  function checkMarketAlerts() {
    if (!cfg.notifyEnabled) return;
    // Gold alert
    const bm = (S.gold && S.gold.benchmarks) || {};
    const gPrice = cfg.goldMode === "intl" ? num(bm.xau?.rmbPerGram) : num(bm.au9999?.price);
    const gLow = num(cfg.goldAlertLow);
    const gHigh = num(cfg.goldAlertHigh);
    if (gPrice !== null) {
      if (gLow !== null && gLow > 0 && gPrice <= gLow) {
        sendNotice(`gold-low-${gLow}`, "🥇 金价低位提醒", `当前金价 ¥${fmt(gPrice)}/克，已低于设定值 ¥${gLow}`, 3600000);
      }
      if (gHigh !== null && gHigh > 0 && gPrice >= gHigh) {
        sendNotice(`gold-high-${gHigh}`, "🥇 金价高位提醒", `当前金价 ¥${fmt(gPrice)}/克，已高于设定值 ¥${gHigh}`, 3600000);
      }
    }
    // Fund alert
    const fThr = num(cfg.fundAlertPct);
    if (fThr !== null && fThr > 0) {
      const f = fundsSummary();
      if (f.ready && f.hold > 0 && Math.abs(f.pct) >= fThr) {
        sendNotice(`fund-${new Date().toDateString()}`, "💰 自选基金波动提醒", `今日估算 ${sign(f.pct)}%（${money(f.today)}），已达设定阈值 ±${fThr}%`, 3600000);
      }
    }
  }

  function checkHardwareAlerts(hw) {
    if (!hw || !cfg.hwAlertNotify || !cfg.notifyEnabled) return;
    const cpuT = num(hw.cpu?.temp);
    const gpuT = num(hw.gpu?.temp);
    if (cpuT !== null && cpuT >= cfg.tempHot) {
      sendNotice("hw-cpu-temp", "🔥 CPU 高温预警", `当前 CPU 温度 ${Math.round(cpuT)}℃，请注意散热！`, 300000);
    }
    if (gpuT !== null && gpuT >= cfg.tempHot) {
      sendNotice("hw-gpu-temp", "🔥 GPU 高温预警", `当前显卡温度 ${Math.round(gpuT)}℃，请注意散热！`, 300000);
    }
    if (hw.mem && hw.mem.pct >= 92) {
      sendNotice("hw-mem-high", "⚠️ 内存占用过高", `当前内存占用 ${Math.round(hw.mem.pct)}%（${gb(hw.mem.used)}/${gb(hw.mem.total, 0)}）`, 300000);
    }
  }

  // ---------------------------------------------------------------------------
  // Quick Memo & Pomodoro
  // ---------------------------------------------------------------------------
  function getMemos() {
    const arr = loadJSON(MEMO_KEY, []);
    return Array.isArray(arr) ? arr : [];
  }

  function addQuickMemo(text) {
    const clean = String(text || "").trim();
    if (!clean) return;
    const list = getMemos();
    const nowStr = new Date().toISOString();
    const title = clean.length > 24 ? clean.slice(0, 24) : clean;
    list.unshift({
      id: `memo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      content: clean,
      tags: ["挂件速记"],
      pinned: false,
      createdAt: nowStr,
      updatedAt: nowStr,
    });
    try { localStorage.setItem(MEMO_KEY, JSON.stringify(list)); } catch {}
    toast("📝 已保存到备忘录");
    renderDetail();
  }

  function startPomo(minutes, label) {
    S.pomo = { running: true, remain: minutes * 60, total: minutes * 60, label };
    toast(`已开始：${label}（${minutes}分钟）`);
    renderChips();
    renderDetail();
  }

  function tickPomo() {
    if (!S.pomo.running) return;
    S.pomo.remain = Math.max(0, S.pomo.remain - 1);
    if (S.pomo.remain === 0) {
      S.pomo.running = false;
      sendNotice("", `⏰ ${S.pomo.label} 时间到！`, "起来活动一下、喝口水、远眺放松眼睛吧 👀", 0);
      toast(`⏰ ${S.pomo.label} 完成！`);
    }
  }

  // ---------------------------------------------------------------------------
  // Cloud Sync Direct (Pull / Push from Widget Settings)
  // ---------------------------------------------------------------------------
  const SYNC_KEYS = [
    "life_hub_work_cfg_v1", "life_hub_memos_v1", "life_hub_funds_watchlist_v1",
    "life_hub_theme_v1", "life_hub_widget_cfg_v1", "life_hub_days_matter_v1", "life_hub_days_cats_v1",
    "life_hub_days_pref_v1", "life_hub_scratch_stats_v1", "life_hub_lottery_picks_v1", "life_hub_lottery_tickets_v1", "life_hub_alarms_v1",
    "oil_app_city_v1", "oil_app_grade_v1", "oil_app_brand_v1", "oil_app_custom_discounts_v1",
    "oil_app_tank_size_v1", "oil_app_mpg_v1",
  ];

  async function widgetSyncPull(pass) {
    const p = String(pass || "").trim();
    if (p.length < 6) { toast("口令至少 6 位"); return; }
    localStorage.setItem(SYNC_PASS_KEY, p);
    try {
      const res = await fetch(`${API}/sync/pull`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passphrase: p }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || `HTTP ${res.status}`);
      if (!j.exists || !j.data) { toast("云端尚无此口令存档，可点「推送」首次备份"); return; }
      if (localStorage.getItem("life_hub_ticket_pending") === "1") { toast("购票记录尚未上传，请先在完整版完成同步"); return; }
      Object.entries(j.data).forEach(([k, v]) => {
        if (SYNC_KEYS.includes(k) && typeof v === "string") localStorage.setItem(k, v);
      });
      if (j.version) localStorage.setItem(SYNC_VER_KEY, String(j.version));
      cfg = loadCfg();
      work = { ...DEFAULT_WORK, ...(loadJSON(WORK_KEY, {}) || {}) };
      watchlist = loadJSON(WATCH_KEY, []) || [];
      daysEvents = loadDaysEvents();
      if (IS_DESKTOP && DW?.broadcastStorage) DW.broadcastStorage();
      applyLook();
      renderChips();
      renderSettings();
      pollData(true);
      toast(`✅ 已从云端同步 (v${j.version || 1})`);
    } catch (err) {
      toast(`拉取失败：${err.message}`);
    }
  }

  async function widgetSyncPush(pass) {
    const p = String(pass || "").trim();
    if (p.length < 6) { toast("口令至少 6 位"); return; }
    localStorage.setItem(SYNC_PASS_KEY, p);
    const data = {};
    SYNC_KEYS.forEach((k) => { const v = localStorage.getItem(k); if (v !== null) data[k] = v; });
    try {
      const res = await fetch(`${API}/sync/push`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passphrase: p, data, baseVersion: Number(localStorage.getItem(SYNC_VER_KEY)) || null, force: true }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || `HTTP ${res.status}`);
      if (j.version) localStorage.setItem(SYNC_VER_KEY, String(j.version));
      toast(`☁️ 已推送至云端 (v${j.version || 1})`);
    } catch (err) {
      toast(`推送失败：${err.message}`);
    }
  }

  // ---------------------------------------------------------------------------
  // Data loaders
  // ---------------------------------------------------------------------------
  const loaders = {
    async oil() { S.oil = await getJSON(`/prices?city=${encodeURIComponent(city())}`); },
    async gold() { S.gold = await getJSON("/gold"); checkMarketAlerts(); },
    async stocks() { S.stocks = await getJSON("/stocks"); },
    async weather() { S.weather = await getJSON(`/weather?city=${encodeURIComponent(city())}`); },
    async quote() { S.quote = await getJSON("/quote"); },
    async lottery() { S.lottery = await getJSON("/lottery"); },
    async funds() {
      const codes = watchlist.map((w) => w.code).filter(Boolean);
      if (!codes.length) { S.funds = { funds: [] }; return; }
      S.funds = await getJSON(`/funds/batch?codes=${encodeURIComponent(codes.join(","))}`);
      checkMarketAlerts();
    },
  };
  const INTERVALS = { oil: 30 * 60e3, gold: 60e3, stocks: 30e3, funds: 30e3, weather: 20 * 60e3, quote: 6 * 3600e3, lottery: 10 * 60e3 };
  const lastLoad = {};
  const loading = {};

  async function load(name, force) {
    if (loading[name]) return;
    if (!force && lastLoad[name] && Date.now() - lastLoad[name] < INTERVALS[name]) return;
    loading[name] = true;
    try {
      await loaders[name]();
      lastLoad[name] = Date.now();
    } catch {
      lastLoad[name] = Date.now() - INTERVALS[name] + 15e3;
    } finally {
      loading[name] = false;
      renderChips();
      if (S.panelOpen && S.view === "detail") renderDetail();
    }
  }

  function neededLoaders() {
    if (isGame() || isBoss()) return [];
    const need = new Set();
    cfg.modules.forEach((m) => {
      if (!m.on) return;
      if (["oil", "gold", "stocks", "funds", "weather", "quote", "lottery"].includes(m.id)) need.add(m.id);
    });
    if (need.has("weather")) need.add("quote");
    return [...need];
  }

  function pollData(force) {
    if (document.hidden && !force) return;
    neededLoaders().forEach((n) => load(n, force));
  }

  function hasNativeUpdater() {
    return Boolean(IS_DESKTOP && DW && typeof DW.checkUpdate === "function" && typeof DW.downloadUpdate === "function");
  }

  function fmtMb(bytes) {
    const n = Number(bytes) || 0;
    return `${(n / 1048576).toFixed(1)} MB`;
  }

  function applyUpdateState(st) {
    if (!st) return;
    S.updateState = st;
    const btn = $("wgUpdateBtn");
    if (btn) {
      btn.classList.remove("is-downloading", "is-ready");
      if (st.status === "available") {
        btn.hidden = false;
        btn.textContent = `v${st.version}`;
        btn.title = `发现新版本 v${st.version}：${st.notes || "点击在软件内更新"}`;
      } else if (st.status === "downloading") {
        btn.hidden = false;
        btn.classList.add("is-downloading");
        btn.textContent = `${st.percent || 0}%`;
        btn.title = `正在下载 v${st.version} (${st.percent || 0}%)`;
      } else if (st.status === "ready") {
        btn.hidden = false;
        btn.classList.add("is-ready");
        btn.textContent = "重启更新";
        btn.title = `v${st.version} 已下载完成，点击立即重启安装`;
      } else if (st.status === "installing") {
        btn.hidden = false;
        btn.classList.add("is-ready");
        btn.textContent = "安装中…";
      } else {
        btn.hidden = true;
      }
    }
    const sec = $("wgUpdateSection");
    if (sec) sec.innerHTML = renderUpdateSectionInner();
  }

  function renderUpdateSectionInner() {
    const curVer = S.desk?.version || "--";
    const modeTag = S.desk?.isPortable ? "便携版" : "安装版";
    if (!hasNativeUpdater()) {
      const hasLegacy = S.updateInfo && S.updateInfo.version && S.updateInfo.version !== curVer;
      return `
        <h4>${moduleIcon("sync", "🔄")} 软件内更新</h4>
        <div class="wg-upd-box">
          <div class="wg-upd-ver"><span>当前桌面壳 <b>v${esc(curVer)}</b></span><span class="wg-upd-badge">旧版壳</span></div>
          <div class="wg-upd-notes">${hasLegacy ? `发现新版本 v${esc(S.updateInfo.version)}：${esc(S.updateInfo.notes || "")}（升级到 v1.2.0+ 后即可支持软件内一键自动下载安装）` : "当前桌面壳版本不支持软件内自动安装，请先手动升级到 v1.2.0+。"}</div>
          <div class="set-actions" style="margin-top:2px"><button class="btn primary" type="button" data-act="upd-open-page">前往下载页 ↗</button></div>
        </div>`;
    }
    const st = S.updateState || { status: "idle", currentVersion: curVer };
    let statusLine = "点击「检查更新」查看桌面壳新版本";
    if (st.status === "checking") statusLine = "正在检查服务器最新版本…";
    else if (st.status === "latest") statusLine = `已是最新版本（v${esc(st.version || curVer)}）`;
    else if (st.status === "available") statusLine = `发现新版本 v${esc(st.version)}${st.releasedAt ? ` · ${esc(st.releasedAt)}` : ""}`;
    else if (st.status === "downloading") statusLine = `正在下载 v${esc(st.version)}…`;
    else if (st.status === "ready") statusLine = `v${esc(st.version)} 已下载并校验通过，可立即重启安装`;
    else if (st.status === "installing") statusLine = "正在启动安装程序，即将自动重启…";
    else if (st.status === "error") statusLine = "更新遇到问题，可稍后重试";

    const progHtml = st.status === "downloading" || st.status === "ready"
      ? `<div class="wg-upd-prog">
          <div class="wg-upd-bar"><div class="wg-upd-fill" style="width:${Math.min(100, Math.max(0, st.percent || 0))}%"></div></div>
          <div class="wg-upd-meta"><span>${st.percent || 0}%</span><span>${fmtMb(st.transferred)}${st.total ? ` / ${fmtMb(st.total)}` : ""}</span></div>
        </div>`
      : "";

    let btns = `<button class="btn" type="button" data-act="upd-check" ${st.status === "checking" || st.status === "downloading" || st.status === "installing" ? "disabled" : ""}>检查更新</button>`;
    if (st.status === "available" || (st.status === "error" && st.downloadUrl)) {
      btns += `<button class="btn primary" type="button" data-act="upd-download">⬇️ 立即下载更新</button>`;
      btns += `<button class="btn" type="button" data-act="upd-open-page" title="使用浏览器手动下载安装包">浏览器下载</button>`;
    } else if (st.status === "ready") {
      btns += `<button class="btn primary" type="button" data-act="upd-install">🚀 立即重启安装</button>`;
    }

    return `
      <h4>${moduleIcon("sync", "🔄")} 软件内更新</h4>
      <div class="wg-upd-box">
        <div class="wg-upd-ver"><span>当前版本 <b>v${esc(curVer)}</b></span><span class="wg-upd-badge">${modeTag}</span></div>
        <div class="hw-tip" style="margin:0">${statusLine}</div>
        ${st.notes && (st.status === "available" || st.status === "downloading" || st.status === "ready") ? `<div class="wg-upd-notes">${esc(st.notes)}</div>` : ""}
        ${progHtml}
        ${st.error ? `<div class="wg-upd-err">⚠️ ${esc(st.error)}</div>` : ""}
        <div class="set-actions" style="margin-top:2px">${btns}</div>
      </div>`;
  }

  async function checkShellUpdate() {
    if (!IS_DESKTOP || !S.desk?.version) return;
    if (hasNativeUpdater()) {
      const st = await DW.checkUpdate();
      applyUpdateState(st);
      return;
    }
    try {
      const r = await fetch("./install/version.json", { cache: "no-store" });
      if (!r.ok) return;
      const info = await r.json();
      if (info && info.version && info.version !== S.desk.version) {
        S.updateInfo = info;
        const btn = $("wgUpdateBtn");
        if (btn) {
          btn.hidden = false;
          btn.textContent = `v${info.version}`;
          btn.title = `发现桌面壳新版本 v${info.version}：${info.notes || "点击前往下载"}`;
        }
      }
    } catch {}
  }

  // ---------------------------------------------------------------------------
  // Screen FPS Monitor (lightweight rAF cadence + desktop display refresh Hz)
  // ---------------------------------------------------------------------------
  function startFpsMonitor() {
    let lastTs = 0;
    let winStart = 0;
    let frames = 0;
    const deltas = [];
    function step(ts) {
      requestAnimationFrame(step);
      if (document.hidden || S.desk?.hiddenUp || document.body.classList.contains("is-browser-hidden")) {
        lastTs = 0;
        winStart = 0;
        frames = 0;
        deltas.length = 0;
        return;
      }
      if (!lastTs) {
        lastTs = ts;
        winStart = ts;
        return;
      }
      const dt = ts - lastTs;
      lastTs = ts;
      if (dt > 0 && dt < 1000) {
        frames++;
        deltas.push(dt);
      }
      const elapsed = ts - winStart;
      if (elapsed >= 1000) {
        const fpsVal = Math.round((frames * 1000) / elapsed);
        const avgMs = frames > 0 ? elapsed / frames : 0;
        let low1 = fpsVal;
        if (deltas.length >= 5) {
          const sorted = [...deltas].sort((a, b) => b - a);
          const idx = Math.max(0, Math.min(sorted.length - 1, Math.floor(sorted.length * 0.05)));
          const slowDt = sorted[idx];
          if (slowDt > 0) low1 = Math.min(fpsVal, Math.round(1000 / slowDt));
        }
        const hz = num(S.hw?.display?.hz);
        S.fps = {
          cur: fpsVal,
          low1,
          frameMs: Math.round(avgMs * 10) / 10,
          hz,
        };
        pushHist("fps", fpsVal);
        winStart = ts;
        frames = 0;
        deltas.length = 0;
      }
    }
    requestAnimationFrame(step);
  }

  // ---------------------------------------------------------------------------
  // Hardware
  // ---------------------------------------------------------------------------
  function pushHist(key, val, max = 60) {
    const arr = S.hist[key];
    arr.push(num(val) ?? 0);
    if (arr.length > max) arr.shift();
  }

  function onHardware(hw) {
    if (!hw) return;
    S.hw = hw;
    pushHist("cpu", hw.cpu && hw.cpu.load);
    pushHist("mem", hw.mem && hw.mem.pct);
    pushHist("gpu", hw.gpu && hw.gpu.util);
    pushHist("rx", hw.net && hw.net.rxRate);
    pushHist("tx", hw.net && hw.net.txRate);
    checkHardwareAlerts(hw);
    renderChips();
    if (S.panelOpen && S.view === "detail") renderDetail();
  }

  function browserHardware() {
    let gpuName = "";
    try {
      const c = document.createElement("canvas");
      const gl = c.getContext("webgl") || c.getContext("experimental-webgl");
      const ext = gl && gl.getExtension("WEBGL_debug_renderer_info");
      if (ext) gpuName = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || "";
      gpuName = gpuName.replace(/^ANGLE \((.*)\)$/, "$1").split(",").slice(0, 2).join(" ").trim();
    } catch {}
    return { cores: navigator.hardwareConcurrency || null, memGb: navigator.deviceMemory || null, gpuName };
  }
  const BROWSER_HW = IS_DESKTOP ? null : browserHardware();

  // ---------------------------------------------------------------------------
  // Chips (top bar)
  // ---------------------------------------------------------------------------
  function stockPicked() {
    const list = (S.stocks && S.stocks.indices) || [];
    const byId = new Map(list.map((x) => [x.secid, x]));
    const picked = (cfg.stockPicks || []).map((id) => byId.get(id)).filter(Boolean);
    return picked.length ? picked : list.slice(0, 4);
  }

  const L = (t) => `<span class="lb">${esc(t)}</span>`;
  const V = (t, cls = "") => `<b class="v ${cls}">${esc(t)}</b>`;
  const D = (t, cls = "") => `<span class="d ${cls}">${esc(t)}</span>`;
  const SEP = '<span class="sep"></span>';
  const moduleIcon = (id, original) => `<svg class="ui-glyph" style="display:none" aria-hidden="true"><use href="ui-v2/icons.svg?v=22#${id}"/></svg><span class="ui-original">${original}</span>`;

  function chipAlertState(id) {
    const hw = S.hw;
    if (!hw) return false;
    if (id === "cpu") return (num(hw.cpu?.temp) !== null && hw.cpu.temp >= cfg.tempHot) || (hw.cpu?.load >= 95);
    if (id === "mem") return hw.mem?.pct >= 90;
    if (id === "gpu") return num(hw.gpu?.temp) !== null && hw.gpu.temp >= cfg.tempHot;
    return false;
  }

  function chipHtml(id) {
    const IC = (t) => {
      const fixed = id !== "weather" && id !== "daysmatter" && t === MODULES[id]?.icon;
      return `<span class="ic">${fixed ? moduleIcon(id, t) : t}</span>`;
    };
    const hw = S.hw;
    switch (id) {
      case "weather": {
        const w = S.weather && S.weather.current;
        if (!w) return IC("🌤") + L(city()) + V("--");
        return IC(weatherEmoji(w.icon, w.text)) + L(S.weather.city || city()) + V(`${Math.round(w.temp)}°`) + L(w.text || "");
      }
      case "oil": {
        const o = S.oil;
        if (!o || !o.prices) return IC("⛽") + L("92#") + V("--");
        const c = num(o.changes && o.changes["92"]);
        const na = o.nextAdjustment || {};
        let tail = c ? D(sign(c), dirCls(c)) : "";
        if (na.direction === "up" || na.direction === "down") tail += L(na.direction === "up" ? "下轮↑" : "下轮↓");
        return IC("⛽") + L(`${o.city || city()} 92#`) + V(fmt(o.prices["92"])) + tail;
      }
      case "gold": {
        const bm = (S.gold && S.gold.benchmarks) || {};
        if (cfg.goldMode === "intl") {
          const x = bm.xau || {};
          return IC("🥇") + L("国际金") + V(x.rmbPerGram ? `¥${fmt(x.rmbPerGram, 1)}` : "--") + (num(x.pct) !== null ? D(`${sign(x.pct)}%`, dirCls(x.pct)) : "");
        }
        const au = bm.au9999 || {};
        return IC("🥇") + L("金价") + V(au.price ? `¥${fmt(au.price)}` : "--") + (num(au.pct) !== null ? D(`${sign(au.pct)}%`, dirCls(au.pct)) : "");
      }
      case "stocks": {
        const picked = stockPicked();
        if (!picked.length) return IC("📈") + L("股市") + V("--");
        const n = Math.min(Math.max(1, cfg.stockShow), picked.length);
        const parts = [];
        for (let i = 0; i < n; i++) {
          const it = picked[(S.stockOffset + i) % picked.length];
          parts.push(L(it.name) + V(fmt(it.price)) + D(`${sign(it.pct)}%`, dirCls(it.pct)));
        }
        return IC("📈") + parts.join(SEP);
      }
      case "funds": {
        if (!watchlist.length) return IC("💰") + L("自选基金") + V("未添加");
        const f = fundsSummary();
        if (!f.ready) {
          const ph = f.mp && f.mp.phase;
          return IC("💰") + L("基金") + V(ph === "holiday" ? "休市中" : ph === "pre_open" ? "待开盘" : "估值中");
        }
        if (f.hold <= 0) return IC("💰") + L("基金") + V(`${f.up}涨 ${f.down}跌`);
        return IC("💰") + L("基金今日") + V(money(f.today), dirCls(f.today)) + D(`${sign(f.pct)}%`, dirCls(f.pct));
      }
      case "moyu": {
        const p = workPulse();
        if (p.state === "work") return IC("🐟") + L("下班") + V(p.clock) + SEP + L("已赚") + V(`¥${fmt(p.earned)}`, "up");
        if (p.state === "after") return IC("🐟") + L("已下班") + SEP + L("今日赚") + V(`¥${fmt(p.daily)}`, "up");
        return IC("🐟") + L(p.label) + V(p.clock);
      }
      case "payday": {
        const p = workPulse();
        return IC("💵") + L("发薪") + V(p.payDays === 0 ? "今天!" : `${p.payDays}天`) + SEP + L("周五") + V(p.toFri === null ? "周末" : p.toFri === 0 ? "今天!" : `${p.toFri}天`);
      }
      case "holiday": {
        const h = upcomingHolidays(cfg.holidayMode === "statutory")[0];
        if (!h) return IC("🎉") + L("节日") + V("--");
        if (h.isToday) return IC("🎉") + L(h.name) + V("就是今天");
        const c = countdown(h.t);
        return IC("🎉") + L(h.name) + V(`${c.days}天 ${c.clock}`);
      }
      case "daysmatter": {
        const list = sortedDaysEvents();
        const ev = list[0];
        if (!ev) return IC("📅") + L("倒数日") + V("添加");
        const c = calcDaysEvent(ev);
        const ic = esc(ev.emoji || "📅");
        if (c.isToday) return IC(ic) + L(ev.title) + V("就是今天", "up");
        return IC(ic) + L(ev.title) + V(`${c.prefix}${c.absDays}天`);
      }
      case "activity": {
        const act = S.activity;
        if (!IS_DESKTOP) return IC("🧭") + L("刚刚") + V("桌面版可见");
        if (!act || !act.enabled) return IC("🧭") + L("刚刚") + V("已关闭");
        if (act.paused) return IC("🧭") + L("刚刚") + V("已暂停");
        if (act.returnNotice) {
          const rn = act.returnNotice;
          const shortT = rn.title ? `·${rn.title.slice(0, 12)}` : "";
          return IC("👋") + L("刚回来") + V(`${rn.app}${shortT}`);
        }
        const cur = act.current || act.lastActive || (act.recent && act.recent[0]);
        if (!cur) return IC("🧭") + L("刚刚") + V("记录中");
        const t = cur.title ? `·${cur.title.slice(0, 12)}` : "";
        return IC("🧭") + L("刚刚") + V(`${cur.app}${t}`) + L(fmtDurShort(cur.dur));
      }
      case "memo": {
        if (S.pomo.running) return IC("🍅") + L(S.pomo.label || "专注") + V(ms(S.pomo.remain), "up");
        const cnt = getMemos().length;
        return IC("📝") + L("随手记") + V(`${cnt}条`);
      }
      case "lottery": {
        const lot = S.lottery;
        const ssq = lot && lot.ssq && lot.ssq.latest;
        const dlt = lot && lot.dlt && lot.dlt.latest;
        if (!ssq && !dlt) return IC("🎱") + L("开奖") + V("同步中");
        const showDlt = Boolean(dlt && (!ssq || (Math.floor(Date.now() / 8000) % 2 === 1)));
        const it = showDlt ? dlt : ssq;
        const balls = (it.front || []).slice(0, 6).join(" ") + " + " + (it.back || []).join(" ");
        return IC(showDlt ? "🏆" : "🔴") + L(showDlt ? `大乐透 ${it.issue}` : `双色球 ${it.issue.slice(-3)}期`) + V(balls);
      }
      case "cpu": {
        if (!hw) return IC("🧠") + L("CPU") + V(BROWSER_HW && BROWSER_HW.cores ? `${BROWSER_HW.cores}线程` : "--");
        const load = num(hw.cpu.load);
        const t = num(hw.cpu.temp);
        return IC("🧠") + L("CPU") + V(load === null ? "--" : `${Math.round(load)}%`, lvPct(load || 0)) + (t !== null ? V(`${Math.round(t)}°`, lvTemp(t)) : "");
      }
      case "mem": {
        if (!hw) return IC("🧮") + L("内存") + V(BROWSER_HW && BROWSER_HW.memGb ? `≥${BROWSER_HW.memGb}G` : "--");
        return IC("🧮") + L("内存") + V(`${Math.round(hw.mem.pct)}%`, lvPct(hw.mem.pct)) + L(`${gb(hw.mem.used)}/${gb(hw.mem.total, 0)}`);
      }
      case "gpu": {
        if (!hw) return IC("🎮") + L("GPU") + V("桌面版可见");
        const g = hw.gpu || {};
        if (!g.available) return IC("🎮") + L("GPU") + V("--");
        let s = IC("🎮") + L("GPU") + V(g.util === null ? "--" : `${Math.round(g.util)}%`, lvPct(g.util || 0));
        if (num(g.temp) !== null) s += V(`${Math.round(g.temp)}°`, lvTemp(g.temp));
        if (num(g.memUsed) !== null) s += SEP + L("显存") + V(g.memTotal ? `${gb(g.memUsed)}/${gb(g.memTotal, 0)}` : gb(g.memUsed));
        return s;
      }
      case "fps": {
        const f = S.fps || {};
        const hz = num(hw?.display?.hz) ?? num(f.hz);
        const cur = num(f.cur);
        if (cur === null && hz === null) return IC("⚡") + L("帧数") + V("--");
        const refHz = hz || 60;
        let cls = "";
        if (cur !== null) {
          if (cur < Math.min(30, refHz * 0.45)) cls = "lv-hot";
          else if (cur < refHz * 0.72) cls = "lv-warn";
        }
        return IC("⚡") + L("帧数") + V(cur !== null ? `${cur} FPS` : "--", cls) + (hz ? L(`${Math.round(hz)}Hz`) : "");
      }
      case "net": {
        if (!hw) return IC("📶") + L("网速") + V("桌面版可见");
        return IC("📶") + V(`↓${rate(hw.net.rxRate)}`) + V(`↑${rate(hw.net.txRate)}`);
      }
      case "disk": {
        const d = hw && hw.disk && hw.disk[0];
        if (!d) return IC("💽") + L("磁盘") + V("--");
        return IC("💽") + L(d.mount) + V(`${Math.round(d.pct)}%`, lvPct(d.pct)) + L(`剩${gb(d.size - d.used, 0)}`);
      }
      case "battery": {
        const b = hw && hw.battery;
        if (!b) return IC("🔋") + L("电池") + V(hw ? "台式机" : "--");
        return IC(b.ac ? "⚡" : "🔋") + L("电量") + V(`${b.pct}%`, b.pct <= 20 && !b.ac ? "lv-hot" : "");
      }
      case "quote": {
        const q = S.quote && S.quote.text;
        if (!q) return IC("💬") + L("每日一句") + V("--");
        return IC("💬") + `<span class="lb" style="color:var(--ink-sub)">${esc(q.length > 30 ? `${q.slice(0, 30)}…` : q)}</span>`;
      }
      default:
        return "";
    }
  }

  const chipEls = new Map();
  function renderChips() {
    const wrap = $("wgChips");
    const boss = isBoss();
    const game = isGame();
    let order = cfg.modules.filter((m) => m.on).map((m) => m.id);
    if (boss || game) {
      const hwOnly = order.filter((id) => HW_MODS.has(id));
      order = hwOnly.length ? hwOnly : ["cpu", "mem", "gpu", "net"];
    }
    const isCompactNow = Boolean((IS_DESKTOP && S.desk?.compactCollapsed) || (!IS_DESKTOP && document.body.classList.contains("is-compact-preview")));
    if (isCompactNow) order = order.slice(0, 2);

    const sig = order.join(",");
    if (wrap.dataset.sig !== sig) {
      wrap.innerHTML = "";
      chipEls.clear();
      order.forEach((id) => {
        const el = document.createElement("button");
        el.type = "button";
        el.className = `chip ${id}`;
        el.dataset.mod = id;
        el.setAttribute("role", "listitem");
        el.title = `${MODULES[id].name} · 点击查看详情`;
        wrap.appendChild(el);
        chipEls.set(id, el);
      });
      wrap.dataset.sig = sig;
      if (!order.length) wrap.innerHTML = '<span class="lb" style="padding:0 6px">在 ⚙ 设置中勾选要显示的内容</span>';
    }
    chipEls.forEach((el, id) => {
      const html = chipHtml(id);
      if (el._html !== html) { el.innerHTML = html; el._html = html; }
      el.classList.toggle("is-alert", chipAlertState(id));
      el.classList.toggle("is-return-hl", id === "activity" && Boolean(S.activity?.returnNotice));
    });

    $("wgBossBtn")?.classList.toggle("on", boss);
    const pill = $("wgModePill");
    if (pill) {
      const badges = [];
      if (boss) badges.push("🕶️ 老板模式");
      if (game) badges.push("🎮 低耗模式");
      pill.hidden = !badges.length;
      pill.textContent = badges.join(" · ");
    }
  }

  // ---------------------------------------------------------------------------
  // Detail panel cards
  // ---------------------------------------------------------------------------
  function spark(arr, max, color = "var(--accent)") {
    const data = arr.length ? arr : [0];
    const mx = max || Math.max(1, ...data);
    const w = 200, h = 32;
    const step = data.length > 1 ? w / (data.length - 1) : w;
    const pts = data.map((v, i) => `${(i * step).toFixed(1)},${(h - 2 - (Math.min(v, mx) / mx) * (h - 4)).toFixed(1)}`);
    const line = pts.join(" ");
    const area = `0,${h} ${line} ${((data.length - 1) * step).toFixed(1)},${h}`;
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polygon points="${area}" fill="${color}" opacity="0.12"/><polyline points="${line}" fill="none" stroke="${color}" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
  }

  function meter(name, valueText, pct, cls) {
    const p = Math.max(0, Math.min(100, num(pct) || 0));
    return `<div class="meter"><div class="meter-h"><span class="name">${name}</span><b class="${cls || ""}">${valueText}</b></div><div class="bar-track"><div class="bar-fill ${cls || ""}" style="width:${p.toFixed(1)}%"></div></div></div>`;
  }

  function card(id, title, sub, go, body) {
    const heading = title.replace(/^(\S+) /, `<span class="ui-old-icon">$1</span><svg class="ui-line-icon" style="display:none" width="16" height="16" aria-hidden="true"><use href="ui-v2/icons.svg?v=22#${id}"/></svg>`);
    return `<div class="card-h"><div class="card-t">${heading}${sub ? `<span class="card-sub">${sub}</span>` : ""}</div>${go ? `<button class="card-go" data-go="${go}" type="button">完整版 ↗</button>` : ""}</div>${body}`;
  }

  const cardRenderers = {
    weather() {
      const w = S.weather && S.weather.current;
      const q = S.quote;
      let body = '<div class="empty">天气加载中…</div>';
      if (w) {
        body = `<div class="hero"><span class="big">${weatherEmoji(w.icon, w.text)} ${fmt(w.temp, 0)}°</span><span class="unit">${esc(w.text || "")} · 体感 ${fmt(w.feelsLike, 0)}°</span></div>
          <div class="kv"><div><div class="k">湿度</div><div class="val">${w.humidity ?? "--"}%</div></div><div><div class="k">空气 AQI</div><div class="val">${w.aqi ?? "--"}</div></div><div><div class="k">紫外线</div><div class="val">${w.uv ?? "--"}</div></div></div>`;
      }
      if (q && q.text) body += `<div class="hw-tip" style="margin-top:8px;font-size:.84em;color:var(--ink-sub)">💬 ${esc(q.text)}${q.author ? ` —— ${esc(q.author)}` : ""}</div>`;
      return card("weather", "🌤 天气", esc((S.weather && S.weather.city) || city()), "#life", body);
    },
    oil() {
      const o = S.oil;
      if (!o || !o.prices) return card("oil", "⛽ 今日油价", "", "#oil", '<div class="empty">油价加载中…</div>');
      const ch = o.changes || {};
      const na = o.nextAdjustment || {};
      let naText = na.dateLabel && na.dateLabel !== "待公布" ? `下轮调价 ${esc(na.dateLabel)}` : "下轮调价 待公布";
      if (na.targetIso) {
        const c = countdown(new Date(na.targetIso).getTime());
        naText += ` · 剩 ${c.days}天 ${c.clock}`;
      }
      const dirTag = na.direction === "up" ? `<span class="tag" style="color:var(--rise);background:var(--rise-soft)">${esc(na.directionLabel || "预计上调")}${na.tonChange ? ` ${na.tonChange}元/吨` : ""}</span>`
        : na.direction === "down" ? `<span class="tag" style="color:var(--drop);background:var(--drop-soft)">${esc(na.directionLabel || "预计下调")}${na.tonChange ? ` ${na.tonChange}元/吨` : ""}</span>`
        : `<span class="tag">${esc(na.directionLabel || "观望")}</span>`;
      const cell = (k, lbl) => `<div><div class="k">${lbl}</div><div class="val">¥${fmt(o.prices[k])} <span class="${dirCls(ch[k])}" style="font-size:.8em">${num(ch[k]) ? sign(ch[k]) : ""}</span></div></div>`;
      return card("oil", "⛽ 今日油价", `${esc(o.city || city())} · ${o.rank92 ? `全国第${o.rank92}低` : ""}`, "#oil",
        `<div class="hero"><span class="big">¥${fmt(o.prices["92"])}</span><span class="unit">92# / 升</span>${num(ch["92"]) ? `<span class="d ${dirCls(ch["92"])}" style="font-weight:700">上轮 ${sign(ch["92"])}</span>` : ""}</div>
        <div class="kv">${cell("95", "95# 汽油")}${cell("98", "98# 汽油")}${cell("0", "0# 柴油")}</div>
        <div class="progress-line" style="margin-top:8px"><span>${naText}</span>${dirTag}</div>`);
    },
    gold() {
      const g = S.gold;
      const bm = (g && g.benchmarks) || {};
      if (!bm.au9999 && !bm.xau) return card("gold", "🥇 今日金价", "", "#gold", '<div class="empty">金价加载中…</div>');
      const au = bm.au9999 || {};
      const x = bm.xau || {};
      const ch = new Map(((g && g.channels) || []).map((c) => [c.id, c]));
      const cell = (lbl, v) => `<div><div class="k">${lbl}</div><div class="val">${v}</div></div>`;
      return card("gold", "🥇 今日金价", "上海金 Au99.99", "#gold",
        `<div class="hero"><span class="big" style="color:#b8860b">¥${fmt(au.price)}</span><span class="unit">/ 克</span><span class="d ${dirCls(au.pct)}" style="font-weight:700">${sign(au.pct)}%</span></div>
        <div class="kv two">${cell("国际克金价", x.rmbPerGram ? `¥${fmt(x.rmbPerGram, 2)} <span class="${dirCls(x.pct)}" style="font-size:.8em">${sign(x.pct)}%</span>` : "--")}${cell("伦敦金 XAU", x.price ? `$${fmt(x.price, 1)}` : "--")}${cell("品牌首饰均价", ch.get("jewelry") ? `¥${fmt(ch.get("jewelry").price, 0)}` : "--")}${cell("黄金回收", ch.get("recycle") ? `¥${fmt(ch.get("recycle").price, 0)}` : "--")}</div>`);
    },
    stocks() {
      const picked = stockPicked();
      const sum = (S.stocks && S.stocks.summary) || {};
      if (!picked.length) return card("stocks", "📈 股市", "", "#stocks", '<div class="empty">行情加载中…</div>');
      const rows = picked.map((it) => `<div class="row clickable" data-go="#stocks"><span class="n">${esc(it.name)}</span><span class="p">${fmt(it.price)}</span><span class="c ${dirCls(it.pct)}">${sign(it.pct)}%</span></div>`).join("");
      return card("stocks", "📈 股市指数", sum.total ? `全球 <span class="up">${sum.up || 0}涨</span> <span class="down">${sum.down || 0}跌</span>` : "", "#stocks", `<div class="rows">${rows}</div>`);
    },
    funds() {
      if (!watchlist.length) return card("funds", "💰 自选基金", "", "#stocks", '<div class="empty">还没有自选基金<br/>在完整版「股市 → 基金与自选」中添加后，这里会自动同步</div>');
      const f = fundsSummary();
      const phMap = { trading: "盘中实时预估", lunch_break: "午间休市", locked: "15:00已锁定", confirmed: "官方已确认", pre_open: "待开盘", holiday: "休市中" };
      const phase = (f.mp && (phMap[f.mp.phase] || f.mp.phaseLabel)) || "";
      const rows = f.rows.slice(0, 8).map((r) => `<div class="row clickable" data-go="#stocks" title="${esc(r.live?.analysis?.reason || (r.live?.analysis ? '校准可信度：'+r.live.analysis.confidence+' · 对照 '+r.live.analysis.samples+' 期' : ''))}"><span class="n">${r.live?.analysis?.active ? '校准 · ' : ''}${esc(r.name)}</span><span class="c ${dirCls(r.pct)}">${r.pct === null ? (r.live?.analysis?.unavailable ? "待确认" : r.live && r.live.phase === "holiday" ? "休市" : "待开盘") : `${sign(r.pct)}%`}</span><span class="c ${dirCls(r.est)}">${r.est === null || !r.amt ? "--" : money(r.est)}</span></div>`).join("");
      return card("funds", "💰 自选基金", esc(phase), "#stocks",
        `<div class="kv"><div><div class="k">今日估算</div><div class="val ${dirCls(f.today)}">${f.ready ? money(f.today, 0) : "--"}</div></div><div><div class="k">累计盈亏</div><div class="val ${dirCls(f.cum)}">${money(f.cum, 0)}</div></div><div><div class="k">持仓</div><div class="val">¥${fmt(f.hold, 0)}</div></div></div>
        <div class="rows" style="margin-top:6px">${rows}</div>`);
    },
    moyu() {
      const p = workPulse();
      const h = upcomingHolidays(true)[0];
      const hc = h ? countdown(h.t) : null;
      const big = p.state === "work" ? p.clock : p.state === "after" ? "下班快乐 🥂" : p.state === "weekend" ? "周末躺平 🎉" : p.state === "holiday" ? "假期休息 🎉" : p.clock;
      return card("moyu", "🐟 摸鱼日历", `${esc(work.start)}~${esc(work.end)} · 午休${esc(work.lunch)}h`, "#life",
        `<div class="hero"><span class="unit">${p.label}</span><span class="big">${big}</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${(p.ratio * 100).toFixed(2)}%"></div></div>
        <div class="progress-line"><span>今日进度 ${(p.ratio * 100).toFixed(1)}%</span><span>每秒 ¥${p.perSec.toFixed(3)}</span></div>
        <div class="kv" style="margin-top:8px"><div><div class="k">今日已赚</div><div class="val up">¥${fmt(p.earned)}</div></div><div><div class="k">发薪日</div><div class="val">${p.payDays === 0 ? "今天!" : `${p.payDays} 天`}</div></div><div><div class="k">距周五</div><div class="val">${p.toFri === null ? "周末中" : p.toFri === 0 ? "就是今天" : `${p.toFri} 天`}</div></div></div>
        ${h ? `<div class="progress-line" style="margin-top:8px"><span>下个假期 <b style="color:var(--accent)">${esc(h.name)}</b> ${h.sch ? `放${h.sch.off}天` : ""}</span><span style="font-family:var(--num);font-weight:700">${hc.days}天 ${hc.clock}</span></div>` : ""}`);
    },
    holiday() {
      const list = upcomingHolidays(cfg.holidayMode === "statutory").slice(0, 6);
      const rows = list.map((h, i) => {
        const c = countdown(h.t);
        const tags = h.sch
          ? `<span class="tag acc">放${h.sch.off}天</span> ${h.sch.work.length ? `<span class="tag warn" title="调休补班">补班 ${esc(h.sch.work.join("、"))}</span>` : '<span class="tag ok">不调休</span>'}`
          : h.note ? `<span class="tag">${esc(h.note)}</span>` : "";
        return `<div class="hol"><span class="hn">${esc(h.name)}</span><span class="hd">${h.m}/${h.d} ${tags}</span><span class="hc">${h.isToday ? "今天" : i === 0 ? `${c.days}天 ${c.clock}` : `${c.days}天`}</span></div>`;
      }).join("");
      return card("holiday", "🎉 节日倒计时", cfg.holidayMode === "statutory" ? "法定假日 · 含调休" : "全部节日", "#life", rows || '<div class="empty">暂无</div>');
    },
    memo() {
      const memos = getMemos().slice(0, 3);
      const pTime = S.pomo.running ? ms(S.pomo.remain) : (S.pomo.remain > 0 ? ms(S.pomo.remain) : "25:00");
      const rows = memos.length
        ? memos.map((m) => `<div class="row clickable" data-go="#memo"><span class="n">· ${esc(m.title || m.content || "无标题")}</span></div>`).join("")
        : '<div class="hw-tip">暂无便签，在上方输入内容敲回车即可存入主站备忘录。</div>';
      return card("memo", "📝 随手记 & 提醒", S.pomo.running ? esc(S.pomo.label) : "与备忘录互通", "#memo",
        `<div class="pomo-bar">
          <span class="pomo-time">${pTime}</span>
          <button type="button" class="pomo-btn" data-pomo="25:番茄专注">🍅 25分</button>
          <button type="button" class="pomo-btn" data-pomo="45:喝水护眼">💧 45分</button>
          ${S.pomo.running ? '<button type="button" class="pomo-btn" data-pomo="stop">⏹ 停止</button>' : ""}
        </div>
        <form class="qm-form" data-qm-form="1">
          <input type="text" placeholder="速记灵感/待办，回车存入备忘录…" maxlength="200" />
          <button type="submit" class="qm-btn">记</button>
        </form>
        <div class="rows">${rows}</div>`);
    },
    lottery() {
      const lot = S.lottery;
      const ssq = lot && lot.ssq && lot.ssq.latest;
      const dlt = lot && lot.dlt && lot.dlt.latest;
      const renderLine = (label, it, isDlt) => {
        if (!it) return `<div class="hw-tip">${label} 数据同步中…</div>`;
        const fs = (it.front || []).map((n) => `<span class="wg-lot-ball ${isDlt ? "front" : "red"}">${esc(n)}</span>`).join("");
        const bs = (it.back || []).map((n) => `<span class="wg-lot-ball blue">${esc(n)}</span>`).join("");
        return `
          <div class="wg-lot-block">
            <div class="wg-lot-head">
              <b>${label}</b>
              <span>第${esc(it.issue)}期 · ${esc(it.date)} · 奖池 ${esc(it.poolLabel)}</span>
            </div>
            <div class="wg-lot-balls">${fs}<span class="wg-lot-plus">+</span>${bs}</div>
          </div>`;
      };
      return card("lottery", "🎱 实时开奖 & 刮刮乐", "双色球 · 大乐透", "#lottery",
        `${renderLine("🔴 双色球", ssq, false)}
         ${renderLine("🏆 超级大乐透", dlt, true)}
         <div class="wg-lot-acts">
           <button type="button" class="pomo-btn wg-lot-scratch-cta" data-open-scratch="1">🎟️ 一键刮刮乐弹窗（65%真实返奖）</button>
           <button type="button" class="pomo-btn" data-go="#lottery">📜 历史查询/对奖 ↗</button>
         </div>`);
    },
    hwcore() {
      const hw = S.hw;
      if (!hw) return card("hwcore", "🧠 处理器与内存", "", "", browserHwBody());
      const c = hw.cpu;
      const t = num(c.temp);
      const cores = (c.perCore || []).map((v) => `<i style="height:${Math.max(6, v)}%"></i>`).join("");
      const topCpu = (hw.topCpu || []).map((p) => `<div class="proc-row"><span>${esc(p.name)}</span><b>${fmt(p.pct, 1)}%</b></div>`).join("") || '<div class="proc-row"><span>采集中…</span><b>--</b></div>';
      const topMem = (hw.topMem || []).map((p) => `<div class="proc-row"><span>${esc(p.name)}</span><b>${p.mb >= 1024 ? `${(p.mb / 1024).toFixed(1)}G` : `${p.mb}M`}</b></div>`).join("") || '<div class="proc-row"><span>采集中…</span><b>--</b></div>';
      const tempTip = t === null
        ? `<div class="hw-tip">CPU 温度：后台运行 <a href="#" data-ext="https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/releases">LibreHardwareMonitor</a> 后自动显示。</div>`
        : "";
      return card("hwcore", "🧠 处理器与内存", esc(c.model), "",
        `${meter(`CPU 占用 · ${c.cores} 线程${c.curGhz ? ` · ${c.curGhz.toFixed(2)}GHz` : ""}`, `${fmt(c.load, 1)}%`, c.load, lvPct(c.load || 0))}
        ${spark(S.hist.cpu, 100)}
        <div class="cores" title="各核心占用">${cores}</div>
        <div class="kv two" style="margin-top:8px"><div><div class="k">CPU 温度${c.tempSrc ? ` · ${esc(c.tempSrc)}` : ""}</div><div class="val ${lvTemp(t)}">${t === null ? "--" : `${fmt(t, 1)}℃`}</div></div><div><div class="k">开机时长</div><div class="val">${Math.floor(hw.uptime / 86400)}天 ${hms(hw.uptime % 86400)}</div></div></div>
        ${meter(`内存 ${gb(hw.mem.used)} / ${gb(hw.mem.total)}`, `${fmt(hw.mem.pct, 1)}%`, hw.mem.pct, lvPct(hw.mem.pct))}
        ${spark(S.hist.mem, 100, "#7656c9")}
        <div class="top-procs">
          <div class="proc-box"><div class="proc-title">CPU 占用 Top 3</div>${topCpu}</div>
          <div class="proc-box"><div class="proc-title">内存占用 Top 3</div>${topMem}</div>
        </div>
        ${tempTip}`);
    },
    hwgpu() {
      const hw = S.hw;
      if (!hw) return card("hwgpu", "🎮 显卡与网络", "", "", '<div class="empty">GPU 温度 / 显存 / 网速 / 磁盘需在 Windows 桌面版中查看</div>');
      const g = hw.gpu || {};
      const memPct = g.memTotal && g.memUsed !== null ? (g.memUsed / g.memTotal) * 100 : null;
      const maxNet = Math.max(1, ...S.hist.rx, ...S.hist.tx);
      const disp = hw.display || {};
      const f = S.fps || {};
      const dispHz = num(disp.hz) ?? num(f.hz);
      const maxFps = Math.max(dispHz || 60, ...S.hist.fps, 60);
      const disks = (hw.disk || []).map((d) => meter(`磁盘 ${esc(d.mount)} · 剩 ${gb(d.size - d.used, 0)}`, `${fmt(d.pct, 0)}%`, d.pct, lvPct(d.pct))).join("");
      const extra = [];
      if (num(g.power) !== null) extra.push(`<div><div class="k">功耗</div><div class="val">${fmt(g.power, 0)}W</div></div>`);
      if (num(g.fan) !== null) extra.push(`<div><div class="k">风扇</div><div class="val">${fmt(g.fan, 0)}%</div></div>`);
      if (num(g.clock) !== null) extra.push(`<div><div class="k">核心频率</div><div class="val">${fmt(g.clock, 0)}MHz</div></div>`);
      return card("hwgpu", "🎮 显卡、帧数与网络", esc(g.name || "GPU"), "",
        `${meter("GPU 占用", g.util === null ? "--" : `${fmt(g.util, 0)}%`, g.util, lvPct(g.util || 0))}
        ${spark(S.hist.gpu, 100, "#d97a1e")}
        <div class="kv" style="margin-top:6px"><div><div class="k">GPU 温度</div><div class="val ${lvTemp(g.temp)}">${num(g.temp) === null ? "--" : `${fmt(g.temp, 0)}℃`}</div></div>${extra.slice(0, 2).join("")}${extra.length < 2 ? `<div><div class="k">厂商</div><div class="val">${esc(g.vendor || "--")}</div></div>` : ""}</div>
        ${g.memUsed !== null && g.memUsed !== undefined ? meter(`显存 ${gb(g.memUsed)}${g.memTotal ? ` / ${gb(g.memTotal)}` : ""}`, memPct === null ? gb(g.memUsed) : `${fmt(memPct, 0)}%`, memPct, lvPct(memPct || 0)) : ""}
        <div class="meter-h" style="margin-top:8px"><span>⚡ 屏幕帧数 <b>${f.cur !== null ? `${f.cur} FPS` : "--"}</b>${dispHz ? ` / ${Math.round(dispHz)}Hz` : ""}</span><span>${f.frameMs !== null ? `${f.frameMs}ms` : ""}${f.low1 !== null ? ` · Low ${f.low1}` : ""}${disp.width && disp.height ? ` · ${disp.width}×${disp.height}` : ""}</span></div>
        ${spark(S.hist.fps, maxFps, "#2c7a6b")}
        <div class="meter-h" style="margin-top:8px"><span>网速 <b style="color:var(--drop)">↓${rate(hw.net.rxRate)}</b>  <b style="color:var(--rise)">↑${rate(hw.net.txRate)}</b></span></div>
        <div style="position:relative">${spark(S.hist.rx, maxNet, "var(--drop)")}<div style="position:absolute;inset:0">${spark(S.hist.tx, maxNet, "var(--rise)")}</div></div>
        ${disks}
        ${hw.battery ? meter(`电池 ${hw.battery.ac ? "⚡ 充电中" : ""}`, `${hw.battery.pct}%`, hw.battery.pct, hw.battery.pct <= 20 ? "lv-hot" : "") : ""}`);
    },
    daysmatter() {
      const list = sortedDaysEvents();
      const rows = list.length
        ? list.map((ev) => {
            const c = calcDaysEvent(ev);
            const col = DM_COLORS[ev.color] || DM_COLORS.blue;
            return `<div class="dm-item" style="border-left-color:${col}">
              <div class="dm-item-body">
                <div class="dm-item-title">${esc(ev.emoji || "📅")} ${esc(ev.title)}${WG_REPEAT_LABELS[ev.repeat] ? ` <span class="hint">· ${WG_REPEAT_LABELS[ev.repeat]}</span>` : ""}</div>
                <div class="dm-item-sub">${esc(c.targetStr)} ${esc(c.weekStr)}</div>
              </div>
              <div class="dm-item-days">${c.isToday ? "今天" : `${c.absDays}<small>${c.prefix}</small>`}</div>
              <div class="dm-item-acts">
                <button type="button" class="dm-mini-btn ${ev.pinned ? "on" : ""}" data-dm-pin="${esc(ev.id)}" title="置顶到挂件卡片">顶</button>
                <button type="button" class="dm-mini-btn" data-dm-del="${esc(ev.id)}" title="删除">✕</button>
              </div>
            </div>`;
          }).join("")
        : '<div class="hw-tip">还没有重要事件，在下方添加一个（如纪念日、考试、发薪、旅行）。</div>';
      const defaultDate = localDateStr(new Date(Date.now() + 7 * 86400000));
      const iconBtns = WG_QUICK_ICONS.map((ic, i) => `<button type="button" class="dm-qic ${i === 0 ? "active" : ""}" data-dm-qic="${esc(ic)}" title="图标 ${esc(ic)}">${esc(ic)}</button>`).join("");
      return card("daysmatter", "📅 Days Matter 重要事件", `${list.length} 个事件`, "",
        `<div class="dm-list">${rows}</div>
        <form class="dm-form" data-dm-form="1">
          <input type="hidden" name="emoji" value="" />
          <input type="text" name="title" maxlength="28" placeholder="事件名称（如 结婚纪念日 / 产品评审）" required />
          <button class="btn primary" type="submit">+ 添加</button>
          <div class="dm-qic-row">${iconBtns}</div>
          <div class="dm-form-row">
            <input type="date" name="date" value="${defaultDate}" required />
            <select name="repeat"><option value="none">单次</option><option value="weekly">每周</option><option value="monthly">每月</option><option value="yearly">每年(公历)</option><option value="lunar-yearly">每年(农历)</option></select>
            <select name="color"><option value="blue">海蓝</option><option value="teal">青翠</option><option value="rose">玫红</option><option value="orange">暖橙</option><option value="purple">紫罗兰</option><option value="graphite">石墨黑</option></select>
            <label class="chk"><input type="checkbox" name="remind" checked />提醒</label>
          </div>
        </form>
        <div class="hw-tip" style="margin-top:6px">更多 48 款分类图标、调休整月日历与自定义外观，点击顶栏 📅 按钮打开独立日历事件挂件。</div>`);
    },
    activity() {
      if (!IS_DESKTOP) {
        return card("activity", "🧭 最近活动时间线", "仅桌面版", "", '<div class="empty">自动记录本机打开的软件、窗口标题与离开归来提醒需在 Windows 桌面版 v1.2.1+ 中使用（纯本机保存，绝不上传）。</div>');
      }
      const act = S.activity;
      if (!act) return card("activity", "🧭 最近活动时间线", "初始化…", "", '<div class="empty">正在等待活动数据…</div>');
      const banner = act.returnNotice
        ? `<div class="act-return-banner">👋 <b>欢迎回来</b>（离开约 ${Math.max(1, Math.round((act.returnNotice.awaySec || 0) / 60))} 分钟）<br/>离开前你在：<b>${esc(act.returnNotice.app)}</b>${act.returnNotice.title ? ` · ${esc(act.returnNotice.title)}` : ""}（持续 ${fmtDurShort(act.returnNotice.dur)}）</div>`
        : "";
      const topApps = act.topApps || [];
      const maxDur = Math.max(1, ...topApps.map((x) => x.dur || 0));
      const topHtml = topApps.length
        ? `<div class="act-top">${topApps.map((x) => `<div class="act-top-row"><span class="act-top-name">${esc(x.app)}</span><div class="act-top-bar"><div class="act-top-fill" style="width:${Math.max(4, Math.round((x.dur / maxDur) * 100))}%"></div></div><span class="act-top-dur">${fmtDurShort(x.dur)}</span></div>`).join("")}</div>`
        : "";
      const list = act.recent || [];
      const listHtml = list.length
        ? `<div class="act-list">${list.slice(0, 20).map((it) => `<div class="act-item ${it.active ? "is-now" : ""}"><span class="act-time">${fmtHHMM(it.start)}</span><div class="act-main"><span class="act-app">${esc(it.app)}</span><span class="act-title">${esc(it.title || "（无标题窗口）")}</span></div><span class="act-dur">${fmtDurShort(it.dur)}</span></div>`).join("")}</div>`
        : '<div class="hw-tip">暂无活动记录，切换软件后将自动记录。</div>';
      const paused = Boolean(act.paused);
      return card("activity", "🧭 最近活动时间线", paused ? "已暂停" : "记录中", "",
        `${banner}
        <div class="act-toolbar">
          <span class="hint" style="font-size:.8em">纯本机保留 7 天 · 老板键自动隐藏</span>
          <span style="display:flex;gap:5px">
            <button type="button" class="dm-mini-btn" data-act-toggle="1">${paused ? "▶ 继续" : "⏸ 暂停"}</button>
            <button type="button" class="dm-mini-btn" data-act-clear="1">清空</button>
          </span>
        </div>
        ${topHtml}${listHtml}`);
    },
  };

  function browserHwBody() {
    const b = BROWSER_HW || {};
    return `<div class="kv two"><div><div class="k">CPU 线程</div><div class="val">${b.cores || "--"}</div></div><div><div class="k">内存（浏览器估计）</div><div class="val">${b.memGb ? `≥${b.memGb}GB` : "--"}</div></div></div>
      <div class="kv" style="grid-template-columns:1fr;margin-top:6px"><div><div class="k">显卡</div><div class="val" style="white-space:normal">${esc(b.gpuName || "--")}</div></div></div>
      <div class="hw-tip">网页受浏览器安全限制，无法读取实时占用、温度与 Top 3 进程。安装 <a href="./#install-widget" target="_blank">Windows 桌面版挂件</a> 即可解锁全部硬件监控。</div>`;
  }

  const cardEls = new Map();
  function renderDetail() {
    const view = $("wgDetailView");
    const boss = isBoss();
    const order = [];
    cfg.modules.forEach((m) => {
      if (!m.on) return;
      if (boss && !HW_MODS.has(m.id)) return;
      const c = MODULES[m.id].card;
      if (!order.includes(c)) order.push(c);
    });
    if (boss && !order.length) order.push("hwcore", "hwgpu");
    const sig = order.join(",");
    if (view.dataset.sig !== sig) {
      view.innerHTML = order.length ? '<div class="wg-grid"></div>' : '<div class="empty">还没有选择任何显示内容，去「设置」勾选吧</div>';
      cardEls.clear();
      const grid = view.querySelector(".wg-grid");
      order.forEach((c) => {
        const el = document.createElement("div");
        el.className = "card";
        el.dataset.card = c;
        grid.appendChild(el);
        cardEls.set(c, el);
      });
      view.dataset.sig = sig;
    }
    cardEls.forEach((el, c) => {
      // Avoid overwriting focused quick-memo or daysmatter input while user is actively typing
      const ae = document.activeElement;
      if ((c === "memo" || c === "daysmatter") && ae && ["INPUT", "SELECT"].includes(ae.tagName) && el.contains(ae)) return;
      const html = cardRenderers[c] ? cardRenderers[c]() : "";
      if (el._html !== html) { el.innerHTML = html; el._html = html; }
    });
    const upd = $("wgUpdated");
    if (upd) upd.textContent = S.lastOk ? `数据更新 ${new Date(S.lastOk).toTimeString().slice(0, 8)}` : "连接中…";
  }

  function renderCardView() {
    const el = $("wgCardView");
    if (!el) return;
    const cardOn = isCardStyle();
    document.documentElement.classList.toggle("is-card-mode", IS_DESKTOP && cardOn);
    document.documentElement.classList.toggle("is-card-expanded", IS_DESKTOP && cardOn && S.panelOpen);
    document.body.classList.toggle("is-card-preview", !IS_DESKTOP && cardOn);
    document.body.classList.toggle("is-card-expanded", !IS_DESKTOP && cardOn && S.panelOpen);
    el.hidden = !cardOn || S.panelOpen;
    if (!cardOn || S.panelOpen) return;

    const list = sortedDaysEvents();
    if (S.cardIdx >= list.length) S.cardIdx = 0;
    const ev = list[S.cardIdx] || null;
    const c = ev ? calcDaysEvent(ev) : null;
    const headCol = ev ? (DM_COLORS[ev.color] || DM_COLORS.blue) : DM_COLORS.blue;
    const evIc = ev ? `${ev.emoji || "📅"} ` : "";
    const headTitle = ev ? (c.isToday ? `${evIc}${ev.title}` : (c.isPast ? `${evIc}${ev.title} 已经` : `${evIc}${ev.title} 还有`)) : "Days Matter 倒数日";

    const now = new Date();
    const clockStr = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
    let footLeft = `🕒 ${clockStr}`;
    if (!isBoss() && S.activity && S.activity.enabled && !S.activity.paused) {
      const cur = S.activity.returnNotice || S.activity.current || S.activity.lastActive;
      if (cur) footLeft = `🧭 ${cur.app}${cur.title ? `·${cur.title.slice(0, 10)}` : ""}`;
    } else if (S.fps?.cur) {
      footLeft = `🕒 ${clockStr} · ⚡${S.fps.cur} FPS`;
    }

    const dots = list.length > 1
      ? `<div class="dmc-dots">${list.slice(0, 6).map((_, i) => `<button type="button" class="dmc-dot ${i === S.cardIdx ? "active" : ""}" data-card-idx="${i}" aria-label="切换事件 ${i + 1}"></button>`).join("")}</div>`
      : "";

    el.innerHTML = `
      <div class="dmc-head" style="background:${headCol}">
        <span class="dmc-head-title" title="${esc(headTitle)}">${esc(headTitle)}</span>
        <span class="dmc-head-btns">
          <button type="button" class="dmc-hbtn" data-card-act="bar" title="切换回顶部信息条">▬</button>
          <button type="button" class="dmc-hbtn" data-card-act="settings" title="挂件设置">⚙</button>
        </span>
      </div>
      <div class="dmc-body" data-card-act="manage" title="点击管理重要事件与详情">
        <div class="dmc-prefix">${ev ? (c.isToday ? "🎉 重要日子就在今天" : (c.isPast ? "已过去" : "距离目标日")) : "点击添加重要事件"}</div>
        <div class="dmc-num-row"><span class="dmc-num">${ev ? (c.isToday ? "今天" : c.absDays) : "+"}</span>${ev && !c.isToday ? '<span class="dmc-unit">天</span>' : ""}</div>
        <div class="dmc-date">${ev ? `${c.targetStr} ${c.weekStr}` : "Days Matter"}</div>
      </div>
      ${dots}
      <div class="dmc-foot">
        <span class="dmc-foot-left" title="${esc(footLeft)}">${esc(footLeft)}</span>
        <span class="dmc-foot-right">
          ${list.length > 1 ? '<button type="button" class="dm-mini-btn" data-card-act="next" title="下一个事件">›</button>' : ""}
          <button type="button" class="dm-mini-btn" data-card-act="detail" title="展开详情">详情</button>
        </span>
      </div>`;
  }

  // ---------------------------------------------------------------------------
  // Settings
  // ---------------------------------------------------------------------------
  const WG_THEMES = [
    { id: "light", label: "☀️ 浅色" },
    { id: "dark", label: "🌙 深色" },
    { id: "glass", label: "🌌 深空玻璃" },
    { id: "aurora", label: "🌿 翡翠极光" },
    { id: "sunset", label: "🌇 暖暮晚霞" },
    { id: "island", label: "🖤 灵动岛黑" },
  ];
  const WG_FONTS = [
    { id: "apple", label: "苹果苹方", stack: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei UI", sans-serif', numStack: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "DIN Alternate", "Segoe UI", "PingFang SC", sans-serif' },
    { id: "rounded", label: "苹果圆体", stack: '"SF Pro Rounded", "PingFang SC", "YouYuan", "Microsoft YaHei UI", sans-serif', numStack: '"SF Pro Rounded", "YouYuan", "Segoe UI", sans-serif' },
    { id: "songti", label: "宋体", stack: '"Songti SC", "STSong", "SimSun", "NSimSun", "Noto Serif CJK SC", serif', numStack: '"Songti SC", "STSong", "SimSun", Georgia, serif' },
    { id: "kaiti", label: "楷体", stack: '"Kaiti SC", "STKaiti", "KaiTi", "FangSong", serif', numStack: '"Kaiti SC", "STKaiti", "KaiTi", Georgia, serif' },
    { id: "yahei", label: "微软雅黑", stack: '"Microsoft YaHei UI", "Microsoft YaHei", "Segoe UI", sans-serif', numStack: '"Segoe UI", "DIN Alternate", "Microsoft YaHei UI", sans-serif' },
    { id: "mono", label: "等宽数字", stack: '"JetBrains Mono", "Cascadia Code", "Consolas", "PingFang SC", monospace', numStack: '"JetBrains Mono", "Cascadia Code", "Consolas", monospace' },
  ];
  const WG_FONT_MAP = Object.fromEntries(WG_FONTS.map((f) => [f.id, f]));
  const WG_TEXT_SWATCHES = [
    { val: "", label: "随主题" },
    { val: "#ffffff", label: "纯白" },
    { val: "#e2e8f0", label: "银白" },
    { val: "#fef3c7", label: "暖白" },
    { val: "#111827", label: "深黑" },
    { val: "#1e293b", label: "墨灰" },
  ];

  function resolveBgImageSrc() {
    const v = String(cfg.bgImage || "").trim();
    if (!v) return "";
    if (v === "local") {
      try { return localStorage.getItem(BG_LOCAL_KEY) || ""; } catch { return ""; }
    }
    if (/^(https?:\/\/|data:image\/)/i.test(v)) return v;
    return "";
  }

  function compressBgImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("读取图片失败"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("图片格式不支持"));
        img.onload = () => {
          const maxSide = 1280;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > maxSide || h > maxSide) {
            const ratio = Math.min(maxSide / w, maxSide / h);
            w = Math.max(1, Math.round(w * ratio));
            h = Math.max(1, Math.round(h * ratio));
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          try {
            resolve(canvas.toDataURL("image/jpeg", 0.84));
          } catch (err) {
            reject(err);
          }
        };
        img.src = String(reader.result || "");
      };
      reader.readAsDataURL(file);
    });
  }

  const seg = (key, opts, cur) => `<div class="seg" data-seg="${key}">${opts.map(([v, l]) => `<button type="button" data-v="${esc(v)}" class="${String(cur) === String(v) ? "active" : ""}">${l}</button>`).join("")}</div>`;
  const sw = (key, on, extra = "") => `<label class="switch"><input type="checkbox" data-sw="${key}" ${on ? "checked" : ""} ${extra}/><span></span></label>`;

  function renderSettings(force = false) {
    const viewEl = $("wgSettingsView");
    const ae = document.activeElement;
    if (!force && viewEl && ae && viewEl.contains(ae) && ["INPUT", "TEXTAREA", "SELECT"].includes(ae.tagName)) {
      return;
    }
    const d = (S.desk && S.desk.cfg) || {};
    const autoHideOn = IS_DESKTOP ? Boolean(d.autoHide) : Boolean(cfg.autoHide);
    const autoHideDelay = IS_DESKTOP ? (d.autoHideDelay ?? 5) : (cfg.autoHideDelay ?? 5);
    const autoHideAnim = IS_DESKTOP ? (d.autoHideAnim !== false) : (cfg.autoHideAnim !== false);
    const compactOn = IS_DESKTOP ? Boolean(d.compactMode) : Boolean(cfg.compactMode);
    const bossOn = isBoss();
    const gameOn = isGame();
    const idxList = (S.stocks && S.stocks.indices) || [];
    const mods = cfg.modules.map((m, i) => `
      <div class="mod-item ${m.on ? "" : "off"}" data-mid="${m.id}">
        <span class="mi">${moduleIcon(m.id, MODULES[m.id].icon)}</span><span class="mn">${MODULES[m.id].name}</span>
        <span class="mv"><button type="button" data-move="-1" title="上移" ${i === 0 ? "disabled" : ""}>↑</button><button type="button" data-move="1" title="下移" ${i === cfg.modules.length - 1 ? "disabled" : ""}>↓</button></span>
        ${sw(`mod:${m.id}`, m.on)}
      </div>`).join("");
    const accents = [["teal", "#2c7a6b"], ["blue", "#2f6fd6"], ["purple", "#7656c9"], ["orange", "#d97a1e"], ["rose", "#cf4f78"], ["graphite", "#4b5563"]];
    const cityOpts = (S.cities && S.cities.groups ? S.cities.groups.flatMap((g) => g.cities) : []).map((c) => `<option value="${esc(c)}"></option>`).join("");
    const displays = (S.desk && S.desk.displays) || [];
    const savedPass = localStorage.getItem(SYNC_PASS_KEY) || "";
    const curFont = WG_FONT_MAP[cfg.font] ? cfg.font : "apple";
    const curTextColor = /^#[0-9a-fA-F]{6}$/.test(String(cfg.textColor || "")) ? String(cfg.textColor) : "";
    const bgSrc = resolveBgImageSrc();
    const bgOverlay = cfg.bgOverlay === "light" ? "light" : "dark";
    const bgOverlayAlpha = Math.min(0.92, Math.max(0, Number.isFinite(Number(cfg.bgOverlayAlpha)) ? Number(cfg.bgOverlayAlpha) : 0.42));
    const bgBlur = Math.min(16, Math.max(0, Number.isFinite(Number(cfg.bgBlur)) ? Number(cfg.bgBlur) : 2));
    const themeBtns = WG_THEMES.map((t) => `<button type="button" class="wg-pill-btn ${cfg.theme === t.id ? "active" : ""}" data-wg-theme="${t.id}">${t.label}</button>`).join("");
    const fontBtns = WG_FONTS.map((f) => `<button type="button" class="wg-pill-btn ${curFont === f.id ? "active" : ""}" data-wg-font="${f.id}" style="font-family:${esc(f.stack)}">${f.label}</button>`).join("");
    const textBtns = WG_TEXT_SWATCHES.map((s) => s.val
      ? `<button type="button" class="wg-swatch ${curTextColor.toLowerCase() === s.val ? "active" : ""}" style="background:${s.val}" data-wg-tcolor="${s.val}" title="${s.label}"></button>`
      : `<button type="button" class="wg-pill-btn ${!curTextColor ? "active" : ""}" data-wg-tcolor="" style="padding:3px 9px;font-size:0.8em">随主题</button>`
    ).join("") + `<input type="color" value="${curTextColor || "#ffffff"}" data-wg-tcolor-pick="1" title="自定义文字颜色" style="width:24px;height:22px;padding:0;border:none;background:transparent;cursor:pointer" />`;

    $("wgSettingsView").innerHTML = `
      <div class="set-grid">
        <div>
          <div class="set-sec">
            <h4>${moduleIcon("detail", "🧩")} 显示内容 <span class="hint" style="font-weight:400;font-size:.78em;color:var(--ink-muted)">开关 + 排序</span></h4>
            <div class="mod-list">${mods}</div>
          </div>
          ${window.PetSettingsBridge ? window.PetSettingsBridge.renderSection(S.petState, { moduleIcon }) : ""}
        </div>
        <div>
          <div class="set-sec">
            <h4>${moduleIcon("palette", "🎨")} 外观、字体与背景</h4>
            <div class="ui-version-picker" role="group" aria-label="界面版本">界面版本<button type="button" data-ui-choice="modern">新版</button><button type="button" data-ui-choice="classic">经典版</button></div>
            <div class="wg-set-block"><span class="lbl">主题风格</span><div class="wg-pill-grid">${themeBtns}</div></div>
            <div class="set-row"><span class="lbl">强调色</span><div class="dots">${accents.map(([k, c]) => `<button type="button" data-accent="${k}" style="background:${c}" class="${cfg.accent === k ? "active" : ""}" title="${k}"></button>`).join("")}</div></div>
            <div class="wg-set-block"><span class="lbl">字体选择</span><div class="wg-pill-grid">${fontBtns}</div></div>
            <div class="set-row"><span class="lbl">字号</span>${seg("fontSize", [[12, "小"], [13, "标准"], [14, "大"], [15, "特大"]], cfg.fontSize)}</div>
            <div class="wg-set-block"><span class="lbl">文字颜色 <span class="hint">搭配背景图可手动微调</span></span><div class="wg-swatch-row">${textBtns}</div></div>
            <div class="wg-set-block">
              <span class="lbl">自定义背景图 <span class="hint">本地上传或图片 URL</span></span>
              ${bgSrc ? `<div class="wg-bg-prev"><span class="wg-bg-thumb" style="background-image:url('${esc(bgSrc)}')"></span><span style="flex:1;font-size:0.82em;color:var(--ink-sub)">已启用自定义背景图</span><button type="button" class="wg-mini-act danger" data-wg-bg-clear="1">清除</button></div>` : ""}
              <div class="wg-bg-url-row">
                <label class="wg-mini-act" style="margin:0;cursor:pointer">🖼 本地图片<input type="file" accept="image/*" data-wg-bg-file="1" style="display:none" /></label>
                <input type="text" data-wg-bg-url="1" value="${String(cfg.bgImage || "").startsWith("http") ? esc(cfg.bgImage) : ""}" placeholder="或粘贴 https:// 图片网址" />
                <button type="button" class="wg-mini-act" data-wg-bg-apply="1">应用</button>
              </div>
            </div>
            ${bgSrc ? `
            <div class="wg-set-block">
              <span class="lbl">背景遮罩深浅 <span class="hint">提升文字清晰度</span></span>
              <div class="wg-pill-grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">
                <button type="button" class="wg-pill-btn ${bgOverlay === "dark" ? "active" : ""}" data-wg-bg-shade="dark">🌙 暗色遮罩（配浅字）</button>
                <button type="button" class="wg-pill-btn ${bgOverlay === "light" ? "active" : ""}" data-wg-bg-shade="light">☀️ 亮色遮罩（配深字）</button>
              </div>
            </div>
            <div class="set-row"><label>遮罩浓度</label><input type="range" min="0" max="0.92" step="0.04" value="${bgOverlayAlpha}" data-range="bgOverlayAlpha"/><span class="val-tag" id="v-bgOverlayAlpha">${Math.round(bgOverlayAlpha * 100)}%</span></div>
            <div class="set-row"><label>背景模糊</label><input type="range" min="0" max="16" step="1" value="${bgBlur}" data-range="bgBlur"/><span class="val-tag" id="v-bgBlur">${bgBlur}px</span></div>` : ""}
            <div class="set-row"><label>背景不透明度</label><input type="range" min="0.2" max="1" step="0.02" value="${cfg.bgAlpha}" data-range="bgAlpha"/><span class="val-tag" id="v-bgAlpha">${Math.round(cfg.bgAlpha * 100)}%</span></div>
            ${IS_DESKTOP ? `<div class="set-row"><label>整体透明度</label><input type="range" min="0.15" max="1" step="0.05" value="${d.opacity ?? 1}" data-range="opacity"/><span class="val-tag" id="v-opacity">${Math.round((d.opacity ?? 1) * 100)}%</span></div>` : ""}
          </div>

          <div class="set-sec" style="margin-top:10px">
            <h4>${moduleIcon("pin", "📌")} 独立挂件、自动收起与位置</h4>
            ${IS_DESKTOP ? `<div class="set-row"><span class="lbl">Days Matter 独立挂件 <span class="hint">贴底不挡窗口 · Alt+Shift+D</span></span>${sw("daysEnabled", d.daysEnabled !== false)}</div>` : ""}
            <div class="set-row"><span class="lbl">无操作自动收起 <span class="hint">移入顶端自动展出</span></span>${sw("autoHide", autoHideOn)}</div>
            ${IS_DESKTOP && typeof DW.collapse === "function" ? `<div class="set-row"><span class="lbl">鼠标移出立即收回 <span class="hint">仅贴顶时生效</span></span>${sw("collapseOnLeave", cfg.collapseOnLeave)}</div>` : ""}
            <div class="set-row"><span class="lbl">自动收起延迟</span>${seg("autoHideDelay", [[3, "3秒"], [5, "5秒"], [10, "10秒"], [15, "15秒"]], autoHideDelay)}</div>
            <div class="set-row"><span class="lbl">收起/展出丝滑动画</span>${sw("autoHideAnim", autoHideAnim)}</div>
            <div class="set-row"><span class="lbl">灵动岛紧凑态 <span class="hint">移开变苹果风胶囊</span></span>${sw("compactMode", compactOn)}</div>
            <div class="set-row"><span class="lbl">老板键纯净模式 <span class="hint">仅显示硬件监控</span></span>${sw("bossMode", bossOn)}</div>
            <div class="set-row"><span class="lbl">游戏/低耗模式 <span class="hint">暂停行情轮询</span></span>${sw("gameMode", gameOn)}</div>
            ${IS_DESKTOP ? `
            <div class="set-row"><span class="lbl">位置</span>${seg("align", [["left", "靠左"], ["center", "居中"], ["right", "靠右"], ["full", "通栏"], ["free", "自由"]], d.dock === "free" ? "free" : d.align)}</div>
            ${displays.length > 1 ? `<div class="set-row"><label>显示器</label><select data-desk-sel="displayId">${displays.map((x) => `<option value="${x.id}" ${Number(d.displayId) === x.id ? "selected" : ""}>${esc(x.label)}</option>`).join("")}</select></div>` : ""}
            <div class="set-row"><label>挂件宽度</label><input type="range" min="600" max="2400" step="20" value="${d.width || 1180}" data-range="width"/><span class="val-tag" id="v-width">${d.width || 1180}px</span></div>
            <div class="set-row"><span class="lbl">全屏游戏/视频自动避让</span>${sw("autoHideFullscreen", d.autoHideFullscreen !== false)}</div>
            <div class="set-row"><span class="lbl">始终置顶</span>${sw("alwaysOnTop", d.alwaysOnTop)}</div>
            <div class="set-row"><span class="lbl">点击别处自动收起详情</span>${sw("autoCollapse", cfg.autoCollapse)}</div>
            <div class="set-row"><span class="lbl">开机自启</span>${sw("autoStart", d.autoStart)}</div>
            <div class="set-row"><span class="lbl">鼠标穿透 <span class="hint">托盘右键关闭</span></span>${sw("clickThrough", d.clickThrough)}</div>
            <div class="hw-tip">快捷键：<span class="kbd">Alt+Shift+W</span> 显隐 · <span class="kbd">Alt+Shift+C</span> 一键收起 · <span class="kbd">Alt+Shift+E</span> 详情 · <span class="kbd">Alt+Shift+B</span> 老板键</div>` : ""}
          </div>
        </div>
        <div>
          ${IS_DESKTOP ? `<div class="set-sec" id="wgUpdateSection" style="margin-bottom:10px">${renderUpdateSectionInner()}</div>` : ""}
          <div class="set-sec">
            <h4>${moduleIcon("bell", "🔔")} 智能告警与活动提醒</h4>
            ${IS_DESKTOP ? `
            <div class="set-row"><span class="lbl">记录最近活动 <span class="hint">纯本机存7天</span></span>${sw("activityEnabled", d.activityEnabled !== false)}</div>
            <div class="set-row"><span class="lbl">离开归来防失忆提醒</span>${sw("activityReturnRemind", d.activityReturnRemind !== false)}</div>
            <div class="set-row"><span class="lbl">离开判定时长</span>${seg("activityIdleMin", [[3, "3分"], [5, "5分"], [10, "10分"], [15, "15分"]], d.activityIdleMin ?? 5)}</div>
            <div class="set-row"><label>隐私黑名单</label><input type="text" value="${esc(d.activityBlacklist || "")}" data-desk-input="activityBlacklist" placeholder="逗号分隔进程或关键词" style="width:148px"/></div>` : ""}
            <div class="set-row"><span class="lbl">系统桌面通知总开关</span>${sw("notifyEnabled", cfg.notifyEnabled)}</div>
            <div class="set-row"><span class="lbl">高温 / 高载系统通知</span>${sw("hwAlertNotify", cfg.hwAlertNotify)}</div>
            <div class="set-row"><label>温度告警 黄/红 ℃</label><span><input type="number" min="40" max="110" value="${cfg.tempWarn}" data-input="tempWarn" style="width:60px"/> <input type="number" min="50" max="120" value="${cfg.tempHot}" data-input="tempHot" style="width:60px"/></span></div>
            <div class="set-row"><label>金价提醒 低/高 ¥</label><span><input type="number" step="1" placeholder="低位" value="${esc(cfg.goldAlertLow)}" data-input="goldAlertLow" style="width:62px"/> <input type="number" step="1" placeholder="高位" value="${esc(cfg.goldAlertHigh)}" data-input="goldAlertHigh" style="width:62px"/></span></div>
            <div class="set-row"><label>基金单日波动告警 ±%</label><input type="number" step="0.5" min="0" placeholder="如 2" value="${esc(cfg.fundAlertPct)}" data-input="fundAlertPct" style="width:90px"/></div>
          </div>

          <div class="set-sec" style="margin-top:10px">
            <h4>${moduleIcon("weather", "☁️")} 云同步直连 <span class="hint" style="font-weight:400;font-size:.78em">与手机/主站互通</span></h4>
            <div class="set-row"><label>同步口令</label><span style="display:inline-flex;align-items:center;gap:4px"><input type="password" id="wgSyncPassInput" value="${esc(savedPass)}" placeholder="6-64位口令" style="width:132px"/><button type="button" class="wg-mini-act" data-act="toggle-sync-pass" title="显示/隐藏口令" style="padding:3px 6px">👁</button></span></div>
            <div class="set-actions" style="margin-top:4px">
              <button class="btn" type="button" data-act="sync-pull">⬇️ 从云端拉取</button>
              <button class="btn" type="button" data-act="sync-push">⬆️ 推送至云端</button>
            </div>
          </div>

          <div class="set-sec" style="margin-top:10px">
            <h4>${moduleIcon("net", "📡")} 数据偏好 & 摸鱼参数</h4>
            <div class="set-row"><label>城市（油价/天气）</label><input type="text" list="wgCityList" value="${esc(cfg.city || city())}" data-input="city" placeholder="济南"/><datalist id="wgCityList">${cityOpts}</datalist></div>
            <div class="set-row"><span class="lbl">金价口径</span>${seg("goldMode", [["au", "上海金"], ["intl", "国际克金"]], cfg.goldMode)}</div>
            <div class="set-row"><span class="lbl">节日倒计时</span>${seg("holidayMode", [["statutory", "法定"], ["all", "全部"]], cfg.holidayMode)}</div>
            <div class="set-row"><span class="lbl">指数同时显示</span>${seg("stockShow", [[1, "1个"], [2, "2个"], [3, "3个"]], cfg.stockShow)}</div>
            <div class="set-row"><span class="lbl">指数轮播</span>${seg("stockRotate", [[3, "3秒"], [5, "5秒"], [8, "8秒"], [0, "停"]], cfg.stockRotate)}</div>
            <div class="set-row" style="align-items:flex-start"><span class="lbl">自选指数</span><div class="chk-wrap" style="justify-content:flex-end">${idxList.length ? idxList.map((it) => `<label class="chk"><input type="checkbox" data-pick="${esc(it.secid)}" ${cfg.stockPicks.includes(it.secid) ? "checked" : ""}/>${esc(it.name)}</label>`).join("") : '<span class="hint">行情加载后可选</span>'}</div></div>
            <div class="set-row"><span class="lbl">时钟显示秒</span>${sw("clockSeconds", cfg.clockSeconds)}</div>
            <div class="set-row"><label>月薪 / 计薪天</label><span><input type="number" step="100" value="${work.salary}" data-work="salary" style="width:74px"/> <input type="number" step="0.25" value="${work.workDays}" data-work="workDays" style="width:56px"/></span></div>
            <div class="set-row"><label>上下班 / 发薪日</label><span><input type="text" inputmode="numeric" maxlength="5" placeholder="08:30" value="${esc(work.start)}" data-work="start" style="width:62px;text-align:center"/> <input type="text" inputmode="numeric" maxlength="5" placeholder="17:00" value="${esc(work.end)}" data-work="end" style="width:62px;text-align:center"/> <input type="number" min="1" max="31" value="${work.payday}" data-work="payday" style="width:46px;text-align:center"/></span></div>
          </div>

          <div class="set-actions">
            <button class="btn" type="button" data-act="reset">恢复默认</button>
            ${IS_DESKTOP ? '<button class="btn" type="button" data-act="quit">退出挂件</button>' : ""}
            <button class="btn primary" type="button" data-act="done">完成</button>
          </div>
          <div class="hw-tip" style="text-align:right">生活晴雨表挂件 ${IS_DESKTOP && S.desk ? `v${esc(S.desk.version)}` : "网页预览"} · 服务器热更新</div>
        </div>
      </div>`;
  }

  const ACCENT_HEX = { teal: "#2c7a6b", blue: "#2f6fd6", purple: "#7656c9", orange: "#d97a1e", rose: "#cf4f78", graphite: "#4b5563" };
  function syncWindowBg() {
    if (!IS_DESKTOP || !DW?.setBg) return;
    if (S.desk?.hiddenUp) {
      DW.setBg(cfg.theme === "island" ? "#30d158" : (ACCENT_HEX[cfg.accent] || "#2c7a6b"));
      return;
    }
    if (S.desk?.compactCollapsed || cfg.theme === "island") {
      DW.setBg("#090a0e");
      return;
    }
    if (cfg.theme === "dark") DW.setBg("#181a1e");
    else if (cfg.theme === "glass") DW.setBg("#10172a");
    else if (cfg.theme === "aurora") DW.setBg("#091c22");
    else if (cfg.theme === "sunset") DW.setBg("#261222");
    else DW.setBg("#faf9f5");
  }

  function applyLook() {
    const root = document.documentElement;
    const theme = WG_THEMES.some((t) => t.id === cfg.theme) ? cfg.theme : "light";
    const fontObj = WG_FONT_MAP[cfg.font] || WG_FONT_MAP.apple;
    const bgSrc = resolveBgImageSrc();
    const bgOverlay = cfg.bgOverlay === "light" ? "light" : "dark";
    const bgOverlayAlpha = Math.min(0.92, Math.max(0, Number.isFinite(Number(cfg.bgOverlayAlpha)) ? Number(cfg.bgOverlayAlpha) : 0.42));
    const bgBlur = Math.min(16, Math.max(0, Number.isFinite(Number(cfg.bgBlur)) ? Number(cfg.bgBlur) : 2));
    const textColor = /^#[0-9a-fA-F]{6}$/.test(String(cfg.textColor || "")) ? String(cfg.textColor) : "";

    root.dataset.wtheme = theme;
    root.dataset.accent = cfg.accent;
    root.dataset.bgShade = bgOverlay;
    root.style.setProperty("--bg-alpha", String(cfg.bgAlpha));
    root.style.setProperty("--fs", `${cfg.fontSize}px`);
    root.style.setProperty("--font", fontObj.stack);
    root.style.setProperty("--num", fontObj.numStack);
    root.style.setProperty("--wg-bg-blur", `${bgBlur}px`);
    const scrimRgb = bgOverlay === "light" ? "255, 255, 255" : "8, 13, 28";
    root.style.setProperty("--wg-scrim", bgSrc ? `rgba(${scrimRgb}, ${bgOverlayAlpha})` : "transparent");
    if (textColor) {
      root.style.setProperty("--ink", textColor);
      root.style.setProperty("--ink-sub", `color-mix(in srgb, ${textColor} 82%, transparent)`);
      root.style.setProperty("--ink-muted", `color-mix(in srgb, ${textColor} 64%, transparent)`);
    } else {
      root.style.removeProperty("--ink");
      root.style.removeProperty("--ink-sub");
      root.style.removeProperty("--ink-muted");
    }
    root.classList.toggle("has-wg-bg-img", Boolean(bgSrc));
    const bgImgEl = $("wgBgImg");
    if (bgImgEl) {
      bgImgEl.style.backgroundImage = bgSrc ? `url("${bgSrc.replace(/"/g, '\\"')}")` : "";
    }
    const animOn = IS_DESKTOP ? (S.desk?.cfg?.autoHideAnim !== false) : (cfg.autoHideAnim !== false);
    root.classList.toggle("no-anim", !animOn);
    syncWindowBg();
    if (IS_DESKTOP && typeof DW.petSyncTheme === "function") {
      DW.petSyncTheme({ theme, accent: cfg.accent, uiVersion: document.documentElement.dataset.uiVersion || "modern" }).catch(() => {});
    }
  }

  function setCfg(patch, rerenderSettings = false) {
    cfg = { ...cfg, ...patch };
    saveCfg();
    applyLook();
    renderChips();
    if (rerenderSettings && S.view === "settings") renderSettings();
    syncHeight();
  }

  async function setDesk(patch) {
    if (!IS_DESKTOP) return;
    const res = await DW.setCfg(patch);
    if (res && S.desk) S.desk.cfg = res;
  }

  function scheduleBrowserAutoHide() {
    if (IS_DESKTOP) return;
    clearTimeout(S.browserHideTimer);
    if (!cfg.autoHide && !cfg.compactMode) {
      document.body.classList.remove("is-browser-hidden", "is-compact-preview");
      return;
    }
    if (S.panelOpen || S.browserHover) {
      document.body.classList.remove("is-browser-hidden", "is-compact-preview");
      renderChips();
      return;
    }
    const msDelay = Math.max(1000, (Number(cfg.autoHideDelay) || 5) * 1000);
    S.browserHideTimer = setTimeout(() => {
      if (S.panelOpen || S.browserHover) return;
      if (cfg.autoHide) document.body.classList.add("is-browser-hidden");
      else if (cfg.compactMode) { document.body.classList.add("is-compact-preview"); renderChips(); }
    }, msDelay);
  }

  function bindSettings() {
    const view = $("wgSettingsView");
    const petOpts = {
      toast,
      rerender: () => renderSettings(true),
      onStateUpdate: (st) => { if (st) S.petState = st; },
    };
    view.addEventListener("click", (e) => {
      if (window.PetSettingsBridge?.handleSettingsInteraction(e, petOpts)) return;
      const segBtn = e.target.closest(".seg button");
      if (segBtn) {
        const key = segBtn.parentElement.dataset.seg;
        const raw = segBtn.dataset.v;
        segBtn.parentElement.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b === segBtn));
        if (key === "align") {
          if (raw === "free") setDesk({ dock: "free" });
          else setDesk({ dock: "top", align: raw });
          return;
        }
        if (key === "widgetStyle") {
          setCfg({ widgetStyle: raw });
          if (IS_DESKTOP) setDesk({ widgetStyle: raw });
          renderCardView();
          renderSettings(true);
          return;
        }
        if (key === "cardCorner" || key === "cardSize") {
          setDesk({ [key]: raw });
          return;
        }
        if (key === "activityIdleMin") {
          setDesk({ activityIdleMin: Number(raw) });
          return;
        }
        if (key === "autoHideDelay") {
          const sec = Number(raw);
          setCfg({ autoHideDelay: sec });
          setDesk({ autoHideDelay: sec });
          scheduleBrowserAutoHide();
          return;
        }
        const v = ["fontSize", "stockShow", "stockRotate"].includes(key) ? Number(raw) : raw;
        setCfg({ [key]: v });
        if (key === "stockRotate") restartRotate();
        return;
      }
      const acc = e.target.closest("button[data-accent]");
      if (acc) {
        view.querySelectorAll("button[data-accent]").forEach((b) => b.classList.toggle("active", b === acc));
        setCfg({ accent: acc.dataset.accent });
        return;
      }
      const wgTh = e.target.closest("button[data-wg-theme]");
      if (wgTh) {
        view.querySelectorAll("button[data-wg-theme]").forEach((b) => b.classList.toggle("active", b === wgTh));
        setCfg({ theme: wgTh.dataset.wgTheme });
        return;
      }
      const wgFn = e.target.closest("button[data-wg-font]");
      if (wgFn) {
        view.querySelectorAll("button[data-wg-font]").forEach((b) => b.classList.toggle("active", b === wgFn));
        setCfg({ font: wgFn.dataset.wgFont });
        return;
      }
      const wgTc = e.target.closest("button[data-wg-tcolor]");
      if (wgTc) {
        setCfg({ textColor: wgTc.dataset.wgTcolor || "" });
        renderSettings(true);
        return;
      }
      const wgShade = e.target.closest("button[data-wg-bg-shade]");
      if (wgShade) {
        view.querySelectorAll("button[data-wg-bg-shade]").forEach((b) => b.classList.toggle("active", b === wgShade));
        setCfg({ bgOverlay: wgShade.dataset.wgBgShade === "light" ? "light" : "dark" });
        return;
      }
      if (e.target.closest("button[data-wg-bg-clear]")) {
        try { localStorage.removeItem(BG_LOCAL_KEY); } catch {}
        setCfg({ bgImage: "" });
        renderSettings(true);
        toast("已清除自定义背景图");
        return;
      }
      if (e.target.closest("button[data-wg-bg-apply]")) {
        const inp = view.querySelector("[data-wg-bg-url]");
        const url = String(inp?.value || "").trim();
        if (!url || !/^https?:\/\//i.test(url)) { toast("请输入有效的 http(s) 图片链接"); return; }
        try { localStorage.removeItem(BG_LOCAL_KEY); } catch {}
        setCfg({ bgImage: url });
        renderSettings(true);
        toast("🖼 已应用网络背景图");
        return;
      }
      const mv = e.target.closest("[data-move]");
      if (mv) {
        const id = mv.closest(".mod-item").dataset.mid;
        const i = cfg.modules.findIndex((m) => m.id === id);
        const j = i + Number(mv.dataset.move);
        if (j < 0 || j >= cfg.modules.length) return;
        const mods = [...cfg.modules];
        [mods[i], mods[j]] = [mods[j], mods[i]];
        setCfg({ modules: mods }, true);
        return;
      }
      const act = e.target.closest("[data-act]");
      if (act) {
        const a = act.dataset.act;
        if (a === "done") switchView("detail");
        if (a === "quit" && IS_DESKTOP) DW.quit();
        if (a === "upd-open-page") {
          const dlUrl = S.updateState?.downloadUrl || "https://www.cyagent.bond/oil/#install-widget";
          if (IS_DESKTOP && typeof DW.openExternal === "function") {
            DW.openExternal(dlUrl);
            toast("🌐 已在默认浏览器打开下载链接");
          } else {
            openFull("#install-widget");
          }
        }
        if (a === "upd-check" && hasNativeUpdater()) {
          toast("🔍 正在检查最新版本…");
          applyUpdateState({ ...(S.updateState || {}), status: "checking", error: "" });
          DW.checkUpdate()
            .then((st) => {
              applyUpdateState(st);
              if (st?.status === "available") toast(`发现新版本 v${st.version}`);
              else if (st?.status === "latest") toast(`当前已是最新版本 (v${st.version || S.desk?.version || ""})`);
              else if (st?.status === "error") toast(`检查更新失败：${st.error || "网络异常"}`);
            })
            .catch((err) => {
              const msg = err?.message || "检查更新调用失败";
              applyUpdateState({ ...(S.updateState || {}), status: "error", error: msg });
              toast(`检查更新失败：${msg}`);
            });
        }
        if (a === "upd-download" && hasNativeUpdater()) {
          toast("⬇️ 开始下载更新包…");
          applyUpdateState({ ...(S.updateState || {}), status: "downloading", percent: 0, transferred: 0, error: "" });
          DW.downloadUpdate()
            .then((st) => {
              applyUpdateState(st);
              if (st?.status === "ready") toast(`✅ v${st.version} 下载完成，点击「立即重启安装」`);
              else if (st?.status === "error") toast(`下载失败：${st.error || "请重试"}`);
            })
            .catch((err) => {
              const msg = err?.message || "下载调用失败";
              applyUpdateState({ ...(S.updateState || {}), status: "error", error: msg });
              toast(`下载失败：${msg}`);
            });
        }
        if (a === "upd-install" && hasNativeUpdater()) {
          toast("🚀 正在启动安装程序…");
          DW.installUpdate()
            .then(applyUpdateState)
            .catch((err) => toast(`启动安装失败：${err?.message || err}`));
        }
        if (a === "toggle-sync-pass") {
          const inp = $("wgSyncPassInput");
          if (inp) {
            const show = inp.type === "password";
            inp.type = show ? "text" : "password";
            act.textContent = show ? "🙈" : "👁";
          }
        }
        if (a === "sync-pull") widgetSyncPull($("wgSyncPassInput")?.value);
        if (a === "sync-push") widgetSyncPush($("wgSyncPassInput")?.value);
        if (a === "reset") {
          cfg = JSON.parse(JSON.stringify(DEFAULT_CFG));
          try { localStorage.removeItem(BG_LOCAL_KEY); } catch {}
          saveCfg();
          applyLook();
          if (IS_DESKTOP) setDesk({ opacity: 0.96, dock: "top", align: "center", width: 1180, autoHide: false, autoHideDelay: 5, autoHideAnim: true, autoHideFullscreen: false, compactMode: false, bossMode: false, gameMode: false, alwaysOnTop: true, clickThrough: false });
          renderChips();
          renderSettings(true);
          toast("已恢复默认设置");
        }
      }
    });

    view.addEventListener("input", (e) => {
      if (window.PetSettingsBridge?.handleSettingsInteraction(e, petOpts)) return;
      const tcPick = e.target.closest("[data-wg-tcolor-pick]");
      if (tcPick) {
        setCfg({ textColor: tcPick.value });
        view.querySelectorAll("button[data-wg-tcolor]").forEach((b) => b.classList.toggle("active", (b.dataset.wgTcolor || "").toLowerCase() === tcPick.value.toLowerCase()));
        return;
      }
      const r = e.target.closest("[data-range]");
      if (!r) return;
      const key = r.dataset.range;
      const v = Number(r.value);
      const tag = $(`v-${key}`);
      if (key === "bgAlpha") { if (tag) tag.textContent = `${Math.round(v * 100)}%`; setCfg({ bgAlpha: v }); }
      if (key === "bgOverlayAlpha") { if (tag) tag.textContent = `${Math.round(v * 100)}%`; setCfg({ bgOverlayAlpha: v }); }
      if (key === "bgBlur") { if (tag) tag.textContent = `${v}px`; setCfg({ bgBlur: v }); }
      if (key === "opacity") { if (tag) tag.textContent = `${Math.round(v * 100)}%`; setDesk({ opacity: v }); }
      if (key === "width") { if (tag) tag.textContent = `${v}px`; clearTimeout(r._t); r._t = setTimeout(() => setDesk({ width: v }), 120); }
    });

    view.addEventListener("change", async (e) => {
      if (window.PetSettingsBridge?.handleSettingsInteraction(e, petOpts)) return;
      const t = e.target;
      if (t.dataset.wgBgFile) {
        if (t.files && t.files[0]) {
          try {
            const dataUrl = await compressBgImageFile(t.files[0]);
            localStorage.setItem(BG_LOCAL_KEY, dataUrl);
            setCfg({ bgImage: "local" });
            renderSettings(true);
            toast("🖼 已更新自定义背景图");
          } catch (err) {
            toast(err?.message || "背景图加载失败");
          }
        }
        return;
      }
      if (t.dataset.deskSel) {
        setDesk({ [t.dataset.deskSel]: Number(t.value), dock: "top" });
        return;
      }
      if (t.dataset.deskInput) {
        setDesk({ [t.dataset.deskInput]: t.value });
        return;
      }
      if (t.dataset.sw) {
        const key = t.dataset.sw;
        if (key.startsWith("mod:")) {
          const id = key.slice(4);
          setCfg({ modules: cfg.modules.map((m) => (m.id === id ? { ...m, on: t.checked } : m)) });
          t.closest(".mod-item").classList.toggle("off", !t.checked);
          pollData(true);
          return;
        }
        if (["autoHide", "autoHideAnim", "compactMode", "bossMode", "gameMode"].includes(key)) {
          setCfg({ [key]: t.checked });
          setDesk({ [key]: t.checked });
          scheduleBrowserAutoHide();
          if (key === "bossMode" || key === "gameMode") { renderChips(); pollData(false); }
          return;
        }
        if (["autoCollapse", "collapseOnLeave", "clockSeconds", "notifyEnabled", "hwAlertNotify"].includes(key)) {
          setCfg({ [key]: t.checked });
          if (key === "clockSeconds") tickClock();
          if (key === "notifyEnabled" && t.checked && !IS_DESKTOP && "Notification" in window && Notification.permission === "default") {
            Notification.requestPermission().catch(() => {});
          }
          return;
        }
        if (key === "daysEnabled" && IS_DESKTOP && typeof DW.toggleDaysWidget === "function") {
          DW.toggleDaysWidget(t.checked);
          return;
        }
        if (key === "clickThrough" && t.checked) toast("已开启鼠标穿透，右键托盘图标可关闭");
        setDesk({ [key]: t.checked });
        return;
      }
      if (t.dataset.pick) {
        const id = t.dataset.pick;
        const picks = cfg.stockPicks.filter((x) => x !== id);
        if (t.checked) {
          const all = ((S.stocks && S.stocks.indices) || []).map((x) => x.secid);
          picks.push(id);
          picks.sort((a, b) => all.indexOf(a) - all.indexOf(b));
        }
        S.stockOffset = 0;
        setCfg({ stockPicks: picks });
        return;
      }
      if (t.dataset.input) {
        const key = t.dataset.input;
        if (key === "city") {
          setCfg({ city: t.value.trim() });
          load("oil", true);
          load("weather", true);
        } else if (["goldAlertLow", "goldAlertHigh", "fundAlertPct"].includes(key)) {
          setCfg({ [key]: t.value.trim() });
          checkMarketAlerts();
        } else {
          const n = Number(t.value);
          if (Number.isFinite(n)) setCfg({ [key]: n });
        }
        return;
      }
      if (t.dataset.work) {
        const k = t.dataset.work;
        let v;
        if (["start", "end"].includes(k)) {
          const raw = String(t.value || "").trim().replace("：", ":");
          const m = raw.match(/^(\d{1,2}):?(\d{2})$/);
          if (!m) { toast("时间格式如 08:30 或 17:00"); t.value = work[k]; return; }
          const hh = Math.min(23, Math.max(0, Number(m[1])));
          const mm = Math.min(59, Math.max(0, Number(m[2])));
          v = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
          t.value = v;
        } else {
          v = Number(t.value);
        }
        work = { ...work, [k]: v };
        try { localStorage.setItem(WORK_KEY, JSON.stringify(work)); } catch {}
        renderChips();
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Panel / height sync
  // ---------------------------------------------------------------------------
  let heightRaf = 0;
  let lastExpandedH = 0;
  function syncHeight(force = false) {
    if (!IS_DESKTOP) return;
    cancelAnimationFrame(heightRaf);
    heightRaf = requestAnimationFrame(() => {
      if (!S.panelOpen) return;
      const h = Math.ceil(isCardStyle()
        ? Math.min(620, Math.max(380, $("wgPanel").scrollHeight + 20))
        : $("wgShell").getBoundingClientRect().height + 14);
      if (!force && Math.abs(h - lastExpandedH) < 3) return;
      lastExpandedH = h;
      DW.expand(true, h);
    });
  }

  function switchView(view) {
    S.view = view;
    document.querySelectorAll(".wg-tab").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
    $("wgDetailView").hidden = view !== "detail";
    $("wgSettingsView").hidden = view !== "settings";
    if (view === "settings") {
      renderSettings(true);
      if (!S.cities) getJSON("/cities").then((c) => { S.cities = c; if (S.view === "settings") renderSettings(false); }).catch(() => {});
    } else {
      renderDetail();
    }
    $("wgSettingsBtn").classList.toggle("on", S.panelOpen && view === "settings");
    syncHeight();
  }

  function togglePanel(open, view, focusCard) {
    const want = typeof open === "boolean" ? open : !S.panelOpen;
    S.panelOpen = want;
    $("wgPanel").hidden = !want;
    $("wgExpandBtn").classList.toggle("on", want);
    renderCardView();
    if (want) {
      document.body.classList.remove("is-browser-hidden", "is-compact-preview");
      switchView(view || S.view || "detail");
      pollData(true);
      if (focusCard) {
        requestAnimationFrame(() => {
          const el = document.querySelector(`.card[data-card="${focusCard}"]`);
          if (el) {
            el.scrollIntoView({ block: "nearest", behavior: "smooth" });
            el.animate([{ boxShadow: "0 0 0 2px var(--accent)" }, { boxShadow: "0 0 0 0 transparent" }], { duration: 1200 });
          }
        });
      }
    } else {
      $("wgSettingsBtn").classList.remove("on");
      lastExpandedH = 0;
      if (IS_DESKTOP) DW.expand(false, 0);
      scheduleBrowserAutoHide();
    }
  }

  // ---------------------------------------------------------------------------
  // Clock & tickers
  // ---------------------------------------------------------------------------
  const WEEK = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  function tickClock() {
    const n = new Date();
    $("wgClockTime").textContent = cfg.clockSeconds ? `${pad2(n.getHours())}:${pad2(n.getMinutes())}:${pad2(n.getSeconds())}` : `${pad2(n.getHours())}:${pad2(n.getMinutes())}`;
    $("wgClockDate").textContent = `${n.getMonth() + 1}月${n.getDate()}日 ${WEEK[n.getDay()]}`;
  }

  let rotateTimer = null;
  function restartRotate() {
    clearInterval(rotateTimer);
    if (!cfg.stockRotate) { S.stockOffset = 0; renderChips(); return; }
    rotateTimer = setInterval(() => {
      const picked = stockPicked();
      const n = Math.min(Math.max(1, cfg.stockShow), picked.length);
      if (picked.length <= n) return;
      const chip = chipEls.get("stocks");
      if (chip) chip.classList.add("fade");
      setTimeout(() => {
        S.stockOffset = (S.stockOffset + n) % picked.length;
        renderChips();
        if (chip) chip.classList.remove("fade");
      }, 220);
    }, cfg.stockRotate * 1000);
  }

  // ---------------------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------------------
  function bindUI() {
    $("wgChips").addEventListener("click", (e) => {
      const chip = e.target.closest(".chip");
      if (!chip) return;
      const c = MODULES[chip.dataset.mod] && MODULES[chip.dataset.mod].card;
      if (S.panelOpen && S.view === "detail" && chip.classList.contains("is-focus")) { togglePanel(false); chip.classList.remove("is-focus"); return; }
      document.querySelectorAll(".chip.is-focus").forEach((x) => x.classList.remove("is-focus"));
      chip.classList.add("is-focus");
      togglePanel(true, "detail", c);
    });
    $("wgChips").addEventListener("wheel", (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { $("wgChips").scrollLeft += e.deltaY; e.preventDefault(); }
    }, { passive: false });
    $("wgBossBtn").addEventListener("click", () => {
      const next = !isBoss();
      setCfg({ bossMode: next });
      setDesk({ bossMode: next });
      toast(next ? "🕶️ 已切换纯硬件监控模式" : "已恢复完整生活晴雨表");
      if (S.panelOpen && S.view === "detail") renderDetail();
      if (S.panelOpen && S.view === "settings") renderSettings();
    });
    document.addEventListener("pointerdown", (e) => {
      if (IS_DESKTOP && e.target && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) {
        DW.focus?.();
      }
    }, true);
    document.addEventListener("focusin", (e) => {
      if (IS_DESKTOP && e.target && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) {
        DW.focus?.();
      }
    }, true);

    $("wgUpdateBtn")?.addEventListener("click", () => {
      if (hasNativeUpdater()) {
        if (S.updateState?.status === "ready") {
          DW.installUpdate().then(applyUpdateState);
        } else {
          togglePanel(true, "settings");
          setTimeout(() => $("wgUpdateSection")?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 60);
        }
        return;
      }
      openFull("#install-widget");
    });
    $("wgExpandBtn").addEventListener("click", () => togglePanel(undefined, "detail"));
    $("wgStyleBtn")?.addEventListener("click", () => {
      if (IS_DESKTOP && typeof DW.toggleDaysWidget === "function") {
        DW.toggleDaysWidget().then((st) => {
          toast(st && st.visible ? "📅 已开启独立 Days Matter 桌面挂件（可拖动贴边吸附）" : "已隐藏 Days Matter 独立挂件");
        });
        return;
      }
      if (IS_DESKTOP) {
        toast(`当前桌面壳 v${S.desk?.version || "1.2.1"} 需升级至最新版才支持独立透明桌面挂件`);
        togglePanel(true, "settings");
        return;
      }
      window.open("./days.html", "_blank", "noopener");
    });
    $("wgScratchBtn")?.addEventListener("click", () => {
      openScratchPopup();
    });
    $("wgWallpaperBtn")?.addEventListener("click", async (e) => {
      if (e.ctrlKey || e.shiftKey) {
        if (IS_DESKTOP && typeof DW.openWallpaper === "function") DW.openWallpaper();
        else window.open("./wallpaper.html", "_blank", "noopener");
        return;
      }
      if (IS_DESKTOP && typeof DW.randomWallpaper === "function") {
        toast("🎲 正在一键切换 4K 桌面壁纸…");
        try {
          const res = await DW.randomWallpaper("all");
          if (res && res.ok) toast(`🖼️ 壁纸已切换：${res.item?.title || "随机高清壁纸"}（右键按钮打开壁纸工坊）`);
          else toast(`切换失败：${res?.error || "请稍后重试"}`);
        } catch (err) {
          toast(`切换失败：${err.message}`);
        }
        return;
      }
      window.open("./wallpaper.html", "_blank", "noopener");
    });
    $("wgWallpaperBtn")?.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      if (IS_DESKTOP && typeof DW.openWallpaper === "function") DW.openWallpaper();
      else window.open("./wallpaper.html", "_blank", "noopener");
    });
    const refreshAlarmBtnTip = () => {
      const btn = $("wgAlarmBtn");
      if (!btn || !window.AlarmEngine) return;
      const next = window.AlarmEngine.getNextUpcomingAlarm();
      btn.title = next
        ? `下次提醒：${next.alarm.icon} ${next.alarm.title} (${next.alarm.time} · ${next.text})｜点击管理 (Alt+Shift+A)`
        : "闹钟与周期提醒（日报/周报/月报 · Alt+Shift+A）";
      btn.classList.toggle("on", Boolean(next));
    };
    $("wgAlarmBtn")?.addEventListener("click", () => {
      if (IS_DESKTOP && typeof DW.openAlarms === "function") DW.openAlarms();
      else window.open("./alarms.html", "_blank", "noopener");
    });
    if (window.AlarmEngine) {
      const runAlarmTick = () => {
        refreshAlarmBtnTip();
        window.AlarmEngine.tick(({ alarm, stage, label }) => {
          const ahead = stage === "ahead";
          const pCfg = S.petState?.cfg || {};
          const wantPet = Boolean(
            IS_DESKTOP &&
            typeof DW.petRemind === "function" &&
            pCfg.enabled &&
            alarm.remindMode === "pet"
          );
          if (wantPet) {
            if (ahead && pCfg.aheadRemind === false) return;
            DW.petRemind({
              type: "alarm",
              stage,
              taskId: ahead ? "" : alarm.id,
              title: alarm.title,
              note: alarm.note,
              icon: alarm.icon,
              time: alarm.time,
              sound: ahead ? "mute" : alarm.sound,
              url: alarm.url,
              label: ahead ? `提前提醒 · ${label}` : label,
              strong: alarm.strong !== false,
              autoCloseSec: ahead ? 15 : 0,
            }).catch(() => {
              if (alarm.strong && typeof DW.ringAlarm === "function") {
                DW.ringAlarm({
                  id: ahead ? "" : alarm.id, title: alarm.title, note: alarm.note, icon: alarm.icon,
                  time: alarm.time, sound: ahead ? "mute" : alarm.sound, url: alarm.url, stage,
                  label: ahead ? `提前提醒 · ${label}` : label,
                });
              }
            });
            return;
          }
          if (alarm.strong && IS_DESKTOP && typeof DW.ringAlarm === "function") {
            // Older shells forward label but not stage. Never grant an early notice a real alarm ID.
            DW.ringAlarm({
              id: ahead ? "" : alarm.id, title: alarm.title, note: alarm.note, icon: alarm.icon,
              time: alarm.time, sound: ahead ? "mute" : alarm.sound, url: alarm.url, stage,
              label: ahead ? `提前提醒 · ${label}` : label,
            });
            return;
          }
          if (ahead) {
            sendNotice(`alm-ahead-${alarm.id}`, `⏳ 即将提醒：${alarm.title}`, `${label}${alarm.note ? ` · ${alarm.note}` : ""}`, 60000);
            return;
          }
          window.AlarmEngine.playSound(alarm.sound);
          if (alarm.strong) toast(`⏰ ${alarm.title}（${label}）`);
          sendNotice(`alm-${alarm.id}-${stage}`, `⏰ ${alarm.title}`, `${label}${alarm.note ? ` · ${alarm.note}` : ""}`, 10000);
        });
      };
      setTimeout(runAlarmTick, 3500);
      setInterval(runAlarmTick, 10000);
      window.addEventListener("alarms:changed", () => { refreshAlarmBtnTip(); syncPetAgenda(); });
      window.addEventListener("storage", (e) => { if (e.key === window.AlarmEngine.ALARMS_KEY || e.key === "life_hub_alarms_runtime_v1") { refreshAlarmBtnTip(); syncPetAgenda(); } });
    }
    $("wgCardView")?.addEventListener("click", (e) => {
      const dot = e.target.closest("[data-card-idx]");
      if (dot) {
        S.cardIdx = Number(dot.dataset.cardIdx) || 0;
        renderCardView();
        return;
      }
      const actEl = e.target.closest("[data-card-act]");
      if (!actEl) return;
      const a = actEl.dataset.cardAct;
      if (a === "bar") {
        setCfg({ widgetStyle: "bar" });
        if (IS_DESKTOP) setDesk({ widgetStyle: "bar" });
        renderCardView();
      } else if (a === "settings") {
        togglePanel(true, "settings");
      } else if (a === "manage") {
        togglePanel(true, "detail", "daysmatter");
      } else if (a === "detail") {
        togglePanel(true, "detail");
      } else if (a === "next") {
        const len = sortedDaysEvents().length;
        if (len > 1) { S.cardIdx = (S.cardIdx + 1) % len; renderCardView(); }
      }
    });
    $("wgCollapseBtn")?.addEventListener("click", () => {
      if (S.panelOpen) togglePanel(false);
      if (IS_DESKTOP) {
        if (typeof DW.collapse === "function") DW.collapse();
        else toast("请先更新桌面壳到 v1.2.0+ 以支持一键收起");
      } else {
        clearTimeout(S.browserHideTimer);
        S.browserManualCollapsed = true;
        document.body.classList.remove("is-compact-preview");
        document.body.classList.add("is-browser-hidden");
      }
    });
    $("wgSettingsBtn").addEventListener("click", () => {
      if (S.panelOpen && S.view === "settings") togglePanel(false);
      else togglePanel(true, "settings");
    });
    $("wgHideBtn").addEventListener("click", () => IS_DESKTOP && DW.hide());
    $("wgClock").addEventListener("click", () => openFull(""));
    $("wgOpenFull").addEventListener("click", () => openFull(""));
    $("wgPanelClose")?.addEventListener("click", () => togglePanel(false));
    document.querySelectorAll(".wg-tab").forEach((b) => b.addEventListener("click", () => switchView(b.dataset.view)));

    $("wgDetailView").addEventListener("click", (e) => {
      const ext = e.target.closest("[data-ext]");
      if (ext) {
        e.preventDefault();
        if (IS_DESKTOP) DW.openExternal(ext.dataset.ext);
        else window.open(ext.dataset.ext, "_blank", "noopener");
        return;
      }
      const pomo = e.target.closest("[data-pomo]");
      if (pomo) {
        const val = pomo.dataset.pomo;
        if (val === "stop") { S.pomo = { running: false, remain: 0, total: 0, label: "" }; renderChips(); renderDetail(); }
        else { const [m, lbl] = val.split(":"); startPomo(Number(m) || 25, lbl || "专注"); }
        return;
      }
      const openScr = e.target.closest("[data-open-scratch]");
      if (openScr) { openScratchPopup(); return; }
      const go = e.target.closest("[data-go]");
      if (go) openFull(go.dataset.go);
      const qic = e.target.closest("[data-dm-qic]");
      if (qic) {
        const form = qic.closest("form");
        if (form) {
          const inp = form.querySelector('input[name="emoji"]');
          if (inp) inp.value = qic.dataset.dmQic || "";
          form.querySelectorAll("[data-dm-qic]").forEach((b) => b.classList.toggle("active", b === qic));
        }
        return;
      }
      const dmPin = e.target.closest("[data-dm-pin]");
      if (dmPin) {
        const id = dmPin.dataset.dmPin;
        daysEvents = daysEvents.map((ev) => (ev.id === id ? { ...ev, pinned: !ev.pinned } : ev));
        saveDaysEvents();
        if (IS_DESKTOP && DW?.broadcastStorage) DW.broadcastStorage();
        renderChips();
        renderDetail();
        renderCardView();
        return;
      }
      const dmDel = e.target.closest("[data-dm-del]");
      if (dmDel) {
        const id = dmDel.dataset.dmDel;
        daysEvents = daysEvents.filter((ev) => ev.id !== id);
        saveDaysEvents();
        if (IS_DESKTOP && DW?.broadcastStorage) DW.broadcastStorage();
        renderChips();
        renderDetail();
        renderCardView();
        return;
      }
      if (e.target.closest("[data-act-toggle]") && IS_DESKTOP) {
        const nextPaused = !Boolean(S.activity?.paused);
        setDesk({ activityPaused: nextPaused });
        toast(nextPaused ? "⏸ 已暂停记录本机活动" : "▶ 已恢复记录本机活动");
        return;
      }
      if (e.target.closest("[data-act-clear]") && IS_DESKTOP && DW.clearActivity) {
        DW.clearActivity().then(() => { toast("已清空本机活动记录"); });
        return;
      }
    });

    $("wgDetailView").addEventListener("submit", (e) => {
      const dmForm = e.target.closest("[data-dm-form]");
      if (dmForm) {
        e.preventDefault();
        const fd = new FormData(dmForm);
        const title = String(fd.get("title") || "").trim();
        const date = String(fd.get("date") || "").trim();
        if (!title || !date) return;
        const pickedEmoji = String(fd.get("emoji") || "").trim() || guessQuickIcon(title);
        const ev = {
          id: `dm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          title,
          desc: "",
          time: "",
          emoji: pickedEmoji,
          cat: "life",
          date,
          repeat: String(fd.get("repeat") || "none"),
          color: String(fd.get("color") || "blue"),
          pinned: daysEvents.length === 0,
          remind: Boolean(fd.get("remind")),
          completed: false,
          completedAt: null,
        };
        daysEvents.push(ev);
        saveDaysEvents();
        if (IS_DESKTOP && DW?.broadcastStorage) DW.broadcastStorage();
        renderChips();
        renderDetail();
        renderCardView();
        toast(`📅 已添加「${title}」`);
        return;
      }
      const form = e.target.closest("[data-qm-form]");
      if (!form) return;
      e.preventDefault();
      const inp = form.querySelector("input");
      if (inp && inp.value.trim()) {
        const val = inp.value;
        inp.value = "";
        inp.blur();
        addQuickMemo(val);
      }
    });

    // Browser-mode smooth auto-hide hover listeners
    if (!IS_DESKTOP) {
      const shell = $("wgShell");
      shell.addEventListener("mouseenter", () => {
        if (S.browserManualCollapsed) return;
        S.browserHover = true;
        clearTimeout(S.browserHideTimer);
        document.body.classList.remove("is-browser-hidden", "is-compact-preview");
        renderChips();
      });
      shell.addEventListener("mouseleave", () => {
        S.browserManualCollapsed = false;
        S.browserHover = false;
        scheduleBrowserAutoHide();
      });
      S.browserHover = false;
      scheduleBrowserAutoHide();
    }

    bindSettings();

    if ("ResizeObserver" in window) new ResizeObserver(() => syncHeight()).observe($("wgShell"));

    window.addEventListener("storage", (e) => {
      if (e.key === WORK_KEY) work = { ...DEFAULT_WORK, ...(loadJSON(WORK_KEY, {}) || {}) };
      if (e.key === WATCH_KEY) { watchlist = loadJSON(WATCH_KEY, []) || []; load("funds", true); }
      if (e.key === DAYS_KEY) { daysEvents = loadDaysEvents(); syncPetAgenda(); if (S.panelOpen && S.view === "detail") renderDetail(); }
      if (e.key === CFG_KEY || e.key === BG_LOCAL_KEY) { cfg = loadCfg(); applyLook(); }
      renderChips();
    });
    window.addEventListener("daysmatter:changed", () => { daysEvents = loadDaysEvents(); syncPetAgenda(); });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) pollData(false); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && S.panelOpen) togglePanel(false); });
  }

  function syncPetAgenda() {
    if (!IS_DESKTOP || !window.PetSettingsBridge || typeof DW.petSyncAgenda !== "function") return;
    const agenda = window.PetSettingsBridge.buildTodayAgenda();
    DW.petSyncAgenda(agenda).catch(() => {});
  }

  function runPetBackgroundChecks() {
    if (!IS_DESKTOP || !window.PetSettingsBridge) return;
    window.PetSettingsBridge.checkCalendarReminders(S.petState, {
      onFallbackNotice: (t, b) => sendNotice(`dm-bg-${t}`, t, b, 60000),
    });
    const nextHols = upcomingHolidays(cfg.holidayMode === "statutory");
    let nextHoliday = null;
    if (nextHols.length) {
      const now0 = new Date();
      const t0 = new Date(now0.getFullYear(), now0.getMonth(), now0.getDate()).getTime();
      nextHoliday = { name: nextHols[0].name, days: Math.round((nextHols[0].t - t0) / 86400000) };
    }
    window.PetSettingsBridge.tickLifeLinkage(S.petState, {
      work,
      weather: S.weather,
      activity: S.activity,
      nextHoliday,
    });
  }

  function bindDesktop() {
    document.body.classList.remove("is-browser");
    DW.getState().then((st) => {
      if (st) {
        applyDeskState(st);
        if (hasNativeUpdater()) {
          DW.getUpdateState().then(applyUpdateState);
          DW.onUpdateState(applyUpdateState);
          setTimeout(() => checkShellUpdate(), 2000);
        } else {
          checkShellUpdate();
        }
      }
    });
    DW.onState(applyDeskState);
    DW.onHardware(onHardware);
    DW.getHardware().then(onHardware);
    if (DW.getActivity && DW.onActivity) {
      const onAct = (act) => {
        S.activity = act;
        renderChips();
        renderCardView();
        if (S.panelOpen && S.view === "detail") renderDetail();
      };
      DW.getActivity().then(onAct);
      DW.onActivity(onAct);
    }
    // Prevent OS native dialogs (<input type="file">, <input type="color">, <select>) from triggering blur auto-collapse
    let suppressAutoCollapseUntil = 0;
    document.addEventListener("pointerdown", (e) => {
      const t = e.target;
      if (t && ((t.tagName === "INPUT" && (t.type === "file" || t.type === "color")) || t.tagName === "SELECT" || t.closest?.("label:has(input[type='file'])"))) {
        suppressAutoCollapseUntil = Date.now() + 60000;
      }
    }, true);
    document.addEventListener("change", (e) => {
      const t = e.target;
      if (t && (t.type === "file" || t.type === "color" || t.tagName === "SELECT")) {
        suppressAutoCollapseUntil = Date.now() + 1200;
      }
    }, true);
    window.addEventListener("focus", () => {
      if (suppressAutoCollapseUntil > Date.now() + 1500) suppressAutoCollapseUntil = Date.now() + 800;
    });
    $("wgShell").addEventListener("mouseleave", (event) => {
      if (!cfg.collapseOnLeave || event.buttons || Date.now() < suppressAutoCollapseUntil) return;
      if (S.desk?.cfg?.dock !== "top" || typeof DW.collapse !== "function") return;
      // Reuse the manual collapse path, including panel state and the anti-bounce delay.
      $("wgCollapseBtn")?.click();
    });
    DW.onBlur(() => {
      if (Date.now() < suppressAutoCollapseUntil) return;
      if (cfg.autoCollapse && S.panelOpen) togglePanel(false);
    });
    DW.onCommand((cmd) => {
      if (cmd === "expand") togglePanel(true, "detail");
      if (cmd === "settings") togglePanel(true, "settings");
      if (cmd === "activity") togglePanel(true, "detail", "activity");
      if (cmd === "update") {
        togglePanel(true, "settings");
        setTimeout(() => $("wgUpdateSection")?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 60);
      }
      if (cmd === "pet-settings") {
        togglePanel(true, "settings");
        setTimeout(() => $("wgPetSection")?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 60);
      }
    });
    if (typeof DW.petGetSettings === "function") {
      DW.petGetSettings().then((st) => {
        S.petState = st;
        syncPetAgenda();
        DW.petSyncTheme?.({ theme: cfg.theme, accent: cfg.accent, uiVersion: document.documentElement.dataset.uiVersion || "modern" }).catch(() => {});
        if (S.panelOpen && S.view === "settings") renderSettings();
      }).catch(() => {});
      DW.onPetState?.((st) => {
        S.petState = st;
        if (S.panelOpen && S.view === "settings") renderSettings();
      });
      DW.onPetRequestAgenda?.(() => syncPetAgenda());
      DW.onPetAction?.((act) => {
        if (!act || typeof act !== "object") return;
        if (act.action === "done" && act.type === "alarm" && act.taskId && window.AlarmEngine) {
          window.AlarmEngine.markDone(act.taskId);
          syncPetAgenda();
          const ag = window.PetSettingsBridge?.buildTodayAgenda();
          DW.petCelebrate?.({ text: "闹钟打卡完成！", allDone: Boolean(ag && ag.totalCount === 0) }).catch(() => {});
          return;
        }
        if (act.action === "snooze" && act.type === "alarm" && act.taskId && window.AlarmEngine) {
          const alm = window.AlarmEngine.loadAlarms().find((a) => a.id === act.taskId);
          if (alm) window.AlarmEngine.snooze(alm, Number(act.minutes) || 10);
          syncPetAgenda();
          return;
        }
        if (act.action === "done" && act.type === "calendar" && act.taskId && window.PetSettingsBridge) {
          const res = window.PetSettingsBridge.completeCalendarEvent(act.taskId);
          if (res?.ok) {
            daysEvents = loadDaysEvents();
            syncPetAgenda();
            renderChips();
            renderCardView();
            DW.petCelebrate?.({ text: `完成「${res.title}」`, allDone: Boolean(res.allDone) }).catch(() => {});
          }
        }
      });
    }
    DW.onStorageMaybeChanged(() => {
      cfg = loadCfg();
      work = { ...DEFAULT_WORK, ...(loadJSON(WORK_KEY, {}) || {}) };
      watchlist = loadJSON(WATCH_KEY, []) || [];
      daysEvents = loadDaysEvents();
      syncPetAgenda();
      applyLook();
      load("funds", true);
      renderChips();
      renderCardView();
      if (S.panelOpen && S.view === "detail") renderDetail();
      if (S.panelOpen && S.view === "settings") renderSettings();
    });
  }

  let lastDeskSettingsSig = "";
  function applyDeskState(st) {
    S.desk = st;
    const root = document.documentElement;
    root.classList.toggle("is-free", st.cfg && st.cfg.dock === "free");
    root.classList.toggle("is-hidden-up", Boolean(st.hiddenUp));
    root.classList.toggle("is-compact", Boolean(st.compactCollapsed));
    root.classList.toggle("no-anim", st.cfg && st.cfg.autoHideAnim === false);
    syncWindowBg();
    renderChips();
    renderCardView();
    if (!st.expanded && S.panelOpen) {
      S.panelOpen = false;
      lastExpandedH = 0;
      $("wgPanel").hidden = true;
      $("wgExpandBtn").classList.remove("on");
      $("wgSettingsBtn").classList.remove("on");
      renderCardView();
    }
    const sig = JSON.stringify({ cfg: st.cfg || {}, displays: (st.displays || []).length, version: st.version });
    if (sig !== lastDeskSettingsSig) {
      lastDeskSettingsSig = sig;
      if (S.panelOpen && S.view === "settings") renderSettings();
    }
  }

  function boot() {
    applyLook();
    bindUI();
    if (IS_DESKTOP) bindDesktop();
    else document.body.classList.add("is-browser");
    startFpsMonitor();
    tickClock();
    renderChips();
    renderCardView();
    pollData(true);
    checkDaysMatterAlerts();
    restartRotate();
    setInterval(() => {
      tickClock();
      tickPomo();
      renderChips();
      renderCardView();
      if (S.panelOpen && S.view === "detail") renderDetail();
    }, 1000);
    setInterval(() => { pollData(false); checkDaysMatterAlerts(); runPetBackgroundChecks(); }, 10e3);
    if (location.hash === "#settings") togglePanel(true, "settings");
    else if (location.hash === "#detail") togglePanel(true, "detail");
  }

  boot();
})();
