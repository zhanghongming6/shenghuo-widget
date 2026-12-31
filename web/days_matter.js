/* 生活晴雨表 · Days Matter 深空玻璃日历 & 霓虹时间轴桌面挂件引擎 */
(() => {
  "use strict";

  const DAYS_KEY = "life_hub_days_matter_v1";
  const CATS_KEY = "life_hub_days_cats_v1";
  const PREF_KEY = "life_hub_days_pref_v1";
  const BG_LOCAL_KEY = "life_hub_days_bg_v1";
  const CFG_KEY = "life_hub_widget_cfg_v1";
  const CITY_KEY = "oil_app_city_v1";
  const SYNC_PASS_KEY = "life_hub_sync_pass_v1";
  const SYNC_VER_KEY = "life_hub_sync_ver_v1";
  const ALL_SYNC_KEYS = [
    "life_hub_work_cfg_v1", "life_hub_memos_v1", "life_hub_funds_watchlist_v1",
    "life_hub_theme_v1", "life_hub_widget_cfg_v1", DAYS_KEY, CATS_KEY, PREF_KEY,
    "life_hub_scratch_stats_v1", "life_hub_lottery_picks_v1", "life_hub_lottery_tickets_v1", "life_hub_alarms_v1",
    "oil_app_city_v1", "oil_app_grade_v1", "oil_app_brand_v1",
    "oil_app_custom_discounts_v1", "oil_app_tank_size_v1", "oil_app_mpg_v1",
  ];
  const HISTORY_MAX_MS = 180 * 24 * 60 * 60 * 1000; // 已完成历史保存半年（180天），可挂日历回顾
  const UNIFIED_SIZE = { daysW: 640, daysH: 516 };
  const LAYOUTS = [
    { id: "split", label: "双区平分（推荐）" },
    { id: "side", label: "右列长清单" },
    { id: "classic", label: "经典左日期" },
  ];
  const CAL_DOCKS = [
    { id: "day", label: "选中日速览+快记" },
    { id: "alarm", label: "闹钟与周期提醒" },
    { id: "moyu", label: "摸鱼与假日进度" },
    { id: "year", label: "年度进度与调休" },
    { id: "none", label: "保持留白" },
  ];

  // 中国大陆国务院办公厅放假与调休安排（2025-2028）
  const CN_OFF_RANGES = [
    // 2025
    ["2025-01-01", "2025-01-01"], ["2025-01-28", "2025-02-04"], ["2025-04-04", "2025-04-06"],
    ["2025-05-01", "2025-05-05"], ["2025-05-31", "2025-06-02"], ["2025-10-01", "2025-10-08"],
    // 2026
    ["2026-01-01", "2026-01-03"], ["2026-02-15", "2026-02-23"], ["2026-04-04", "2026-04-06"],
    ["2026-05-01", "2026-05-05"], ["2026-06-19", "2026-06-21"], ["2026-09-25", "2026-09-27"],
    ["2026-10-01", "2026-10-07"],
    // 2027（春节 2/5除夕~2/13初八，2/14补班）
    ["2027-01-01", "2027-01-03"], ["2027-02-05", "2027-02-13"], ["2027-04-03", "2027-04-05"],
    ["2027-05-01", "2027-05-05"], ["2027-06-09", "2027-06-09"], ["2027-09-15", "2027-09-15"],
    ["2027-10-01", "2027-10-07"],
    // 2028
    ["2028-01-01", "2028-01-03"], ["2028-01-25", "2028-02-02"], ["2028-04-02", "2028-04-04"],
    ["2028-05-01", "2028-05-05"], ["2028-05-27", "2028-05-29"], ["2028-10-01", "2028-10-08"],
  ];
  const CN_WORK_DAYS = new Set([
    // 2025
    "2025-01-26", "2025-02-08", "2025-04-27", "2025-09-28", "2025-10-11",
    // 2026
    "2026-01-04", "2026-02-14", "2026-02-28", "2026-05-09", "2026-09-20", "2026-10-10",
    // 2027
    "2027-01-31", "2027-02-14", "2027-05-08", "2027-09-26", "2027-10-09",
    // 2028
    "2028-01-22", "2028-02-05", "2028-04-01", "2028-04-29", "2028-09-30", "2028-10-14",
  ]);
  const CN_OFF_DAYS = new Set();
  (() => {
    const p2 = (n) => String(n).padStart(2, "0");
    for (const [s, e] of CN_OFF_RANGES) {
      const [sy, sm, sd] = s.split("-").map(Number);
      const [ey, em, ed] = e.split("-").map(Number);
      const cur = new Date(sy, sm - 1, sd);
      const end = new Date(ey, em - 1, ed);
      while (cur <= end) {
        CN_OFF_DAYS.add(`${cur.getFullYear()}-${p2(cur.getMonth() + 1)}-${p2(cur.getDate())}`);
        cur.setDate(cur.getDate() + 1);
      }
    }
  })();

  const SOLAR_FESTS = {
    "01-01": "元旦", "02-14": "情人节", "03-08": "妇女节", "03-12": "植树节",
    "04-01": "愚人节", "05-01": "劳动节", "05-04": "青年节", "06-01": "儿童节",
    "07-01": "建党节", "08-01": "建军节", "09-10": "教师节", "10-01": "国庆节",
    "12-24": "平安夜", "12-25": "圣诞节",
  };
  const SOLAR_TERMS_MAP = {
    // 精确覆盖 2025-2028 关键节气（立春/雨水/清明/夏至/秋分/冬至等）
    "2026-01-05": "小寒", "2026-01-20": "大寒", "2026-02-04": "立春", "2026-02-18": "雨水",
    "2026-03-05": "惊蛰", "2026-03-20": "春分", "2026-04-05": "清明", "2026-04-20": "谷雨",
    "2026-05-05": "立夏", "2026-05-21": "小满", "2026-06-05": "芒种", "2026-06-21": "夏至",
    "2026-07-07": "小暑", "2026-07-23": "大暑", "2026-08-07": "立秋", "2026-08-23": "处暑",
    "2026-09-07": "白露", "2026-09-23": "秋分", "2026-10-08": "寒露", "2026-10-23": "霜降",
    "2026-11-07": "立冬", "2026-11-22": "小雪", "2026-12-07": "大雪", "2026-12-22": "冬至",
    "2027-01-05": "小寒", "2027-01-20": "大寒", "2027-02-04": "立春", "2027-02-19": "雨水",
    "2027-03-06": "惊蛰", "2027-03-21": "春分", "2027-04-05": "清明", "2027-04-20": "谷雨",
    "2027-05-06": "立夏", "2027-05-21": "小满", "2027-06-06": "芒种", "2027-06-21": "夏至",
    "2027-07-07": "小暑", "2027-07-23": "大暑", "2027-08-08": "立秋", "2027-08-23": "处暑",
    "2027-09-08": "白露", "2027-09-23": "秋分", "2027-10-08": "寒露", "2027-10-23": "霜降",
    "2027-11-07": "立冬", "2027-11-22": "小雪", "2027-12-07": "大雪", "2027-12-22": "冬至",
    "2028-01-06": "小寒", "2028-01-20": "大寒", "2028-02-04": "立春", "2028-02-19": "雨水",
    "2028-04-04": "清明", "2028-06-21": "夏至", "2028-09-22": "秋分", "2028-12-21": "冬至",
  };
  const LUNAR_DAYS = ["", "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
    "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
    "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十"];
  const LUNAR_MONTHS = ["", "正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "冬月", "腊月"];
  const LUNAR_FESTS = { "1-1": "春节", "1-15": "元宵节", "5-5": "端午节", "7-7": "七夕", "8-15": "中秋节", "9-9": "重阳节", "12-8": "腊八" };
  // 中国紫金山天文台 GB/T 33661-2017 精确传统节日日期（避免 ICU 2027 年正月初一 4 分钟临界偏移）
  const EXACT_FESTS = {
    "2026-02-16": "除夕", "2026-02-17": "春节", "2026-03-03": "元宵节", "2026-06-19": "端午节", "2026-08-19": "七夕", "2026-09-25": "中秋节", "2026-10-18": "重阳节",
    "2027-02-05": "除夕", "2027-02-06": "春节", "2027-02-20": "元宵节", "2027-06-09": "端午节", "2027-08-08": "七夕", "2027-09-15": "中秋节", "2027-10-08": "重阳节",
    "2028-01-25": "除夕", "2028-01-26": "春节", "2028-02-09": "元宵节", "2028-05-28": "端午节", "2028-08-26": "七夕", "2028-10-03": "中秋节", "2028-10-26": "重阳节",
  };
  let lunarFmt = null;
  try { lunarFmt = new Intl.DateTimeFormat("zh-CN-u-ca-chinese", { timeZone: "Asia/Shanghai", month: "numeric", day: "numeric" }); } catch {}
  const lunarCache = new Map();

  function getLunarParts(y, m, d) {
    const key = `${y}-${m}-${d}`;
    if (lunarCache.has(key)) return lunarCache.get(key);
    // GB/T 33661-2017：2027 年春节临界朔时的 ICU 误差会影响重复事件与提醒。
    // 香港天文台已更新 2027 对照表：2/5 腊月廿九，2/6 至 3/7 正月初一至三十。
    if (y === 2027 && ((m === 2 && d >= 5 && d <= 28) || (m === 3 && d >= 1 && d <= 7))) {
      const lm = m === 2 && d === 5 ? 12 : 1;
      const ld = lm === 12 ? 29 : (m === 2 ? d - 5 : d + 23);
      const res = { lm, ld, full: `${LUNAR_MONTHS[lm]}${LUNAR_DAYS[ld]}` };
      lunarCache.set(key, res);
      return res;
    }
    let lm = 0, ld = 0, full = "";
    if (lunarFmt) {
      try {
        const parts = lunarFmt.formatToParts(new Date(y, m - 1, d, 12, 0, 0));
        const mPart = parts.find((p) => p.type === "month")?.value || "";
        const dPart = parts.find((p) => p.type === "day")?.value || "";
        const isLeap = mPart.includes("闰");
        const mMap = { "正": 1, "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9, "十": 10, "冬": 11, "十一": 11, "腊": 12, "十二": 12 };
        const cleanM = mPart.replace(/[闰月]/g, "");
        lm = parseInt(cleanM, 10) || mMap[cleanM] || 0;
        ld = parseInt(dPart, 10) || 0;
        full = `${isLeap ? "闰" : ""}${LUNAR_MONTHS[lm] || ""}${LUNAR_DAYS[ld] || ""}`;
      } catch {}
    }
    const res = { lm, ld, full };
    lunarCache.set(key, res);
    return res;
  }

  function getCnDayMeta(y, m, d) {
    const ds = `${y}-${pad2(m)}-${pad2(d)}`;
    const md = `${pad2(m)}-${pad2(d)}`;
    const isOff = CN_OFF_DAYS.has(ds);
    const isWork = CN_WORK_DAYS.has(ds);
    const dow = new Date(y, m - 1, d).getDay();
    const isWknd = (dow === 0 || dow === 6) && !isWork;
    const lp = getLunarParts(y, m, d);
    // Check 除夕 (next day is 正月初一)
    const nxt = new Date(y, m - 1, d + 1);
    const nLp = getLunarParts(nxt.getFullYear(), nxt.getMonth() + 1, nxt.getDate());
    const isChuxi = nLp.lm === 1 && nLp.ld === 1;
    let sub = "";
    let subKind = "lunar"; // fest | term | lunar
    if (EXACT_FESTS[ds]) { sub = EXACT_FESTS[ds]; subKind = "fest"; }
    else if (SOLAR_TERMS_MAP[ds]) { sub = SOLAR_TERMS_MAP[ds]; subKind = "term"; }
    else if (isChuxi && y !== 2027) { sub = "除夕"; subKind = "fest"; }
    else if (LUNAR_FESTS[`${lp.lm}-${lp.ld}`] && !(y === 2027 && m === 2)) { sub = LUNAR_FESTS[`${lp.lm}-${lp.ld}`]; subKind = "fest"; }
    else if (SOLAR_FESTS[md]) { sub = SOLAR_FESTS[md]; subKind = "fest"; }
    else if (y === 2027 && m === 2 && d >= 6) {
      // 2027年正月正月初一为2月6日，校准初二~廿三
      const adj = d - 5;
      sub = LUNAR_DAYS[adj] || "";
      subKind = "lunar";
    }
    else if (lp.ld === 1 && lp.lm) { sub = LUNAR_MONTHS[lp.lm] || ""; subKind = "lunar"; }
    else if (lp.ld) { sub = LUNAR_DAYS[lp.ld] || ""; subKind = "lunar"; }
    return { ds, isOff, isWork, isWknd, sub, subKind, lunarFull: lp.full };
  }

  const PALETTE = [
    { id: "blue", name: "星海蓝", hex: "#4f9cff", grad: "linear-gradient(135deg, #4fa8ff, #6b63ff)" },
    { id: "teal", name: "极光青", hex: "#2cd4bf", grad: "linear-gradient(135deg, #2dd4bf, #38bdf8)" },
    { id: "rose", name: "霓虹粉", hex: "#f472b6", grad: "linear-gradient(135deg, #f472b6, #a855f7)" },
    { id: "orange", name: "暖阳橙", hex: "#fb923c", grad: "linear-gradient(135deg, #fb923c, #f43f5e)" },
    { id: "purple", name: "星云紫", hex: "#a78bfa", grad: "linear-gradient(135deg, #8b5cf6, #ec4899)" },
    { id: "emerald", name: "翡翠绿", hex: "#34d399", grad: "linear-gradient(135deg, #34d399, #0ea5e9)" },
    { id: "crimson", name: "珊瑚红", hex: "#f87171", grad: "linear-gradient(135deg, #fb7185, #f97316)" },
    { id: "graphite", name: "深空灰", hex: "#64748b", grad: "linear-gradient(135deg, #64748b, #475569)" },
  ];
  const COLOR_MAP = Object.fromEntries(PALETTE.map((p) => [p.id, p]));

  const BUILTIN_CATS = [
    { id: "life", name: "生活", icon: "🏡", color: "teal", builtin: true },
    { id: "work", name: "工作", icon: "💼", color: "blue", builtin: true },
    { id: "anniversary", name: "纪念日", icon: "🎁", color: "purple", builtin: true },
  ];

  const ICON_GROUPS = [
    { id: "hot", label: "常用", icons: ["📅", "🎯", "⭐", "🔔", "🔥", "⚡", "📝", "📌"] },
    { id: "work", label: "工作学习", icons: ["💼", "💻", "📊", "🤝", "📄", "🎓", "📚", "🏆"] },
    { id: "life", label: "生活日常", icons: ["🏡", "🧺", "🛒", "🍽️", "☕", "🐾", "🚗", "🔧"] },
    { id: "fest", label: "纪念节日", icons: ["🎂", "🎁", "❤️", "💍", "🎉", "🎆", "🌸", "💐"] },
    { id: "trip", label: "出行娱乐", icons: ["✈️", "🚄", "🏖️", "🏕️", "🎬", "🎵", "🎮", "📷"] },
    { id: "health", label: "健康财务", icons: ["💰", "💳", "📈", "🏥", "💊", "🏃", "🧘", "😴"] },
  ];
  const KEYWORD_ICONS = [
    [/生日|寿|蛋糕|party|派对/i, "🎂"],
    [/结婚|婚礼|纪念|恋爱|周年|领证|七夕|情人/i, "❤️"],
    [/礼物|送礼|惊喜/i, "🎁"],
    [/元旦|跨年|春节|过年|除夕|烟花/i, "🎆"],
    [/会议|周会|例会|评审|对齐|沟通|面试|答辩/i, "🤝"],
    [/截止|ddl|提交|报告|文档|合同|上线|发布|版本/i, "📄"],
    [/工作|加班|项目|代码|开发|需求|出差/i, "💼"],
    [/考试|雅思|考研|考公|四六级|答卷|证书|测验/i, "🎓"],
    [/学习|读书|看书|复习|课程|培训/i, "📚"],
    [/工资|发薪|奖金|报销|理财|基金|股票|分红/i, "💰"],
    [/还款|信用卡|房租|房贷|水电|缴费|账单/i, "💳"],
    [/飞机|航班|机场|出国|飞行/i, "✈️"],
    [/高铁|火车|动车|车票/i, "🚄"],
    [/旅游|旅行|度假|海边|出游|游玩/i, "🏖️"],
    [/洗衣|晒被|打扫|家务|保洁|整理/i, "🧺"],
    [/买|购物|快递|取件|超市|抢购/i, "🛒"],
    [/聚餐|吃饭|火锅|烧烤|饭局|约饭|晚饭/i, "🍽️"],
    [/咖啡|下午茶|约会|奶茶/i, "☕"],
    [/体检|医院|看病|牙医|挂号|疫苗|复查/i, "🏥"],
    [/吃药|用药|保健/i, "💊"],
    [/健身|跑步|运动|打球|游泳|锻炼/i, "🏃"],
    [/电影|演出|演唱会|音乐会|话剧|看展/i, "🎬"],
    [/车|保养|年检|洗车|加油|驾照/i, "🚗"],
    [/猫|狗|宠物|驱虫|洗澡/i, "🐾"],
  ];

  function guessEventIcon(title, catId, cats) {
    const t = String(title || "").trim();
    if (t) {
      for (const [re, ic] of KEYWORD_ICONS) {
        if (re.test(t)) return ic;
      }
    }
    const cat = (cats || BUILTIN_CATS).find((c) => c.id === catId);
    if (cat && cat.icon) return cat.icon;
    return "📅";
  }

  function findIconGroupId(icon) {
    for (const g of ICON_GROUPS) {
      if (g.icons.includes(icon)) return g.id;
    }
    return ICON_GROUPS[0].id;
  }

  function renderIconStudioHtml(selectedIcon, activeGrad, fieldName = "emoji") {
    const cur = String(selectedIcon || "📅").trim() || "📅";
    const activeGroup = findIconGroupId(cur);
    const tabs = ICON_GROUPS.map((g) => `<button type="button" class="dm-icon-tab ${g.id === activeGroup ? "active" : ""}" data-icon-tab="${g.id}">${g.label}</button>`).join("");
    const grp = ICON_GROUPS.find((g) => g.id === activeGroup) || ICON_GROUPS[0];
    const grid = grp.icons.map((ic) => `<button type="button" class="dm-icon-btn ${ic === cur ? "active" : ""}" data-pick-icon="${esc(ic)}" title="选择 ${esc(ic)}">${esc(ic)}</button>`).join("");
    return `
      <div class="dm-icon-studio" data-icon-studio="1">
        <div class="dm-icon-head">
          <span class="dm-icon-prev" data-icon-prev="1" style="background:${activeGrad}">${esc(cur)}</span>
          <div class="dm-icon-tabs">${tabs}</div>
          <input type="text" name="${esc(fieldName)}" value="${esc(cur)}" maxlength="4" data-icon-custom="1" title="也可直接粘贴自定义 Emoji" style="width:42px;text-align:center;padding:4px 4px;font-size:14px" />
        </div>
        <div class="dm-icon-grid" data-icon-grid="1">${grid}</div>
      </div>`;
  }

  function sanitizeBgUrl(url) {
    const v = String(url || "").trim();
    if (!v) return "";
    if (!/^(https?:\/\/|data:image\/)/i.test(v)) return "";
    return v.replace(/["'\\\r\n()]/g, "");
  }

  const WEEK = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pad2 = (n) => String(n).padStart(2, "0");

  function loadJSON(key, fallback) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch { return fallback; }
  }
  function saveJSON(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  }

  function loadCats() {
    const custom = loadJSON(CATS_KEY, []);
    const valid = Array.isArray(custom) ? custom.filter((c) => c && c.id && c.name) : [];
    return [...BUILTIN_CATS, ...valid];
  }
  function saveCustomCats(allCats) {
    saveJSON(CATS_KEY, allCats.filter((c) => !c.builtin));
  }

  function defaultEvents() {
    const nextYear = new Date().getFullYear() + 1;
    return [
      { id: "dm-newyear", title: `${nextYear} 元旦`, desc: "迎接全新的一年", time: "00:00", emoji: "🎆", date: `${nextYear}-01-01`, cat: "anniversary", repeat: "yearly", color: "", pinned: true, remind: true },
    ];
  }
  function pruneExpiredHistory(list) {
    const now = Date.now();
    let changed = false;
    const kept = [];
    for (const ev of list) {
      if (ev.completed) {
        const ts = Number(ev.completedAt) || now;
        if (!ev.completedAt) { ev.completedAt = ts; changed = true; }
        if (now - ts >= HISTORY_MAX_MS) { changed = true; continue; }
      }
      kept.push(ev);
    }
    return { list: kept, changed };
  }

  function loadEvents() {
    const raw = loadJSON(DAYS_KEY, null);
    if (!Array.isArray(raw) || !raw.length) return defaultEvents();
    const mapped = raw.filter((e) => e && e.id && e.title && e.date).map((e) => ({
      emoji: "📌", desc: "", time: "", cat: "life", repeat: "none", color: "", pinned: false, remind: true, completed: false, completedAt: null, ...e,
    }));
    const { list, changed } = pruneExpiredHistory(mapped);
    if (changed) saveJSON(DAYS_KEY, list);
    return list;
  }

  function fmtHistoryRemain(completedAt) {
    const leftMs = Math.max(0, HISTORY_MAX_MS - (Date.now() - (Number(completedAt) || Date.now())));
    const hrs = Math.ceil(leftMs / 3600000);
    if (hrs >= 24) return `约 ${Math.floor(hrs / 24)}天${hrs % 24}小时后清理`;
    return `约 ${Math.max(1, hrs)}小时后清理`;
  }

  function fmtDoneTime(ts) {
    const d = new Date(Number(ts) || Date.now());
    return `${d.getMonth() + 1}/${d.getDate()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  const REPEAT_LABELS = {
    none: "单次",
    weekly: "每周",
    monthly: "每月",
    yearly: "每年",
    "lunar-yearly": "每年农历",
  };
  const lunarNextCache = new Map();

  function addDaysDate(d, n) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  }

  function addMonthsClamped(y, m, d, addM, anchorDay) {
    const totalM = (y * 12 + (m - 1)) + addM;
    const ny = Math.floor(totalM / 12);
    const nm = (totalM % 12) + 1;
    const maxD = new Date(ny, nm, 0).getDate();
    return new Date(ny, nm - 1, Math.min(anchorDay || d, maxD));
  }

  function nextLunarOccurrence(targetLm, targetLd, fromDate) {
    if (!targetLm || !targetLd) return null;
    const key = `${targetLm}-${targetLd}-${fromDate.getFullYear()}-${fromDate.getMonth() + 1}-${fromDate.getDate()}`;
    if (lunarNextCache.has(key)) return new Date(lunarNextCache.get(key));
    let fallback29 = null;
    for (let i = 0; i <= 420; i++) {
      const cand = addDaysDate(fromDate, i);
      const lp = getLunarParts(cand.getFullYear(), cand.getMonth() + 1, cand.getDate());
      if (lp.lm === targetLm && lp.ld === targetLd) {
        lunarNextCache.set(key, cand.getTime());
        return cand;
      }
      if (targetLd === 30 && lp.lm === targetLm && lp.ld === 29 && !fallback29) {
        // Check if next day is NOT day 30 (meaning this lunar month only has 29 days)
        const nxt = addDaysDate(cand, 1);
        const nlp = getLunarParts(nxt.getFullYear(), nxt.getMonth() + 1, nxt.getDate());
        if (!(nlp.lm === targetLm && nlp.ld === 30)) fallback29 = cand;
      }
    }
    if (fallback29) {
      lunarNextCache.set(key, fallback29.getTime());
      return fallback29;
    }
    return null;
  }

  function evLunarPair(ev) {
    if (Number(ev.lunarMonth) > 0 && Number(ev.lunarDay) > 0) {
      return { lm: Number(ev.lunarMonth), ld: Number(ev.lunarDay) };
    }
    const p = String(ev.date || "").split("-").map((n) => parseInt(n, 10));
    if (p.length === 3 && p.every(Number.isFinite)) {
      const lp = getLunarParts(p[0], p[1], p[2]);
      if (lp.lm && lp.ld) return { lm: lp.lm, ld: lp.ld };
    }
    return { lm: 0, ld: 0 };
  }

  function fmtRepeatBadge(ev) {
    if (!ev || !ev.repeat || ev.repeat === "none") return "";
    if (ev.repeat === "lunar-yearly") {
      const { lm, ld } = evLunarPair(ev);
      return lm && ld ? `每年农历 ${LUNAR_MONTHS[lm] || ""}${LUNAR_DAYS[ld] || ""}` : "每年农历";
    }
    return REPEAT_LABELS[ev.repeat] || "";
  }

  function advanceRepeatDateStr(ev, curTargetStr) {
    const p = String(curTargetStr || ev.date || "").split("-").map((n) => parseInt(n, 10));
    if (p.length !== 3 || p.some((n) => !Number.isFinite(n))) return ev.date;
    const origP = String(ev.date || "").split("-").map((n) => parseInt(n, 10));
    const anchorDay = Number(ev.anchorDay) || (origP.length === 3 && Number.isFinite(origP[2]) ? origP[2] : p[2]);
    let nxt = null;
    if (ev.repeat === "weekly") {
      nxt = new Date(p[0], p[1] - 1, p[2] + 7);
    } else if (ev.repeat === "monthly") {
      nxt = addMonthsClamped(p[0], p[1], p[2], 1, anchorDay);
    } else if (ev.repeat === "yearly") {
      const maxD = new Date(p[0] + 1, p[1], 0).getDate();
      nxt = new Date(p[0] + 1, p[1] - 1, Math.min(anchorDay, maxD));
    } else if (ev.repeat === "lunar-yearly") {
      const { lm, ld } = evLunarPair(ev);
      nxt = nextLunarOccurrence(lm, ld, new Date(p[0], p[1] - 1, p[2] + 1));
    }
    if (!nxt) return ev.date;
    return `${nxt.getFullYear()}-${pad2(nxt.getMonth() + 1)}-${pad2(nxt.getDate())}`;
  }

  function calcEvent(ev) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const parts = String(ev.date || "").split("-").map((n) => parseInt(n, 10));
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
      return { days: 0, absDays: 0, isPast: false, isToday: false, isDue: false, rel: "倒计时", targetStr: ev.date || "--", dotDate: "--", shortTop: "--", shortVal: "--", weekStr: "", pct: 50, repeatBadge: "" };
    }
    let target = new Date(parts[0], parts[1] - 1, parts[2]);
    if (!ev.completed) {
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
          target = addMonthsClamped(today.getFullYear(), today.getMonth() + 1, anchorDay, 1, anchorDay);
        }
      } else if (ev.repeat === "weekly") {
        const wantDow = target.getDay();
        const delta = (wantDow - today.getDay() + 7) % 7;
        target = addDaysDate(today, delta);
      } else if (ev.repeat === "lunar-yearly") {
        const { lm, ld } = evLunarPair(ev);
        const nxt = nextLunarOccurrence(lm, ld, today);
        if (nxt) target = nxt;
      }
    }
    const diff = Math.round((target.getTime() - today.getTime()) / 86400000);
    const y = target.getFullYear(), m = target.getMonth() + 1, d = target.getDate();
    const isDue = !ev.completed && diff <= 0;
    const pct = diff <= 0 ? 100 : Math.max(12, Math.min(94, Math.round(100 - Math.min(diff, 30) * 2.8)));
    return {
      days: diff,
      absDays: Math.abs(diff),
      isPast: diff < 0,
      isToday: diff === 0,
      isDue,
      rel: diff === 0 ? "今天到期" : diff > 0 ? "倒计时" : "已逾期",
      targetStr: `${y}-${pad2(m)}-${pad2(d)}`,
      dotDate: `${y}.${pad2(m)}.${pad2(d)}`,
      shortTop: diff === 0 ? "今天" : diff < 0 ? "已到期" : `${m}月`,
      shortVal: diff === 0 && ev.time ? ev.time : `${d}日`,
      weekStr: WEEK[target.getDay()],
      pct,
      repeatBadge: fmtRepeatBadge(ev),
    };
  }

  function resolveColorObj(ev, calc, cats) {
    if (ev.color && Object.hasOwn(COLOR_MAP, ev.color)) return COLOR_MAP[ev.color];
    if (calc && calc.isPast) return COLOR_MAP.orange;
    const cat = cats.find((c) => c.id === ev.cat);
    if (cat && Object.hasOwn(COLOR_MAP, cat.color)) return COLOR_MAP[cat.color];
    return COLOR_MAP.blue;
  }

  function eventMatchesDate(ev, y, m, d) {
    const ds = `${y}-${pad2(m)}-${pad2(d)}`;
    if (ev.date === ds) return true;
    const rep = ev.repeat || "none";
    if (rep === "none") return false;
    const p = String(ev.date || "").split("-").map((n) => parseInt(n, 10));
    if (p.length !== 3 || p.some((n) => !Number.isFinite(n))) return false;
    const anchorDay = Number(ev.anchorDay) || p[2];
    if (rep === "yearly") {
      const maxD = new Date(y, m, 0).getDate();
      return p[1] === m && Math.min(anchorDay, maxD) === d;
    }
    if (rep === "monthly") {
      const maxD = new Date(y, m, 0).getDate();
      return Math.min(anchorDay, maxD) === d;
    }
    if (rep === "weekly") {
      return new Date(p[0], p[1] - 1, p[2]).getDay() === new Date(y, m - 1, d).getDay();
    }
    if (rep === "lunar-yearly") {
      const { lm, ld } = evLunarPair(ev);
      if (!lm || !ld) return false;
      const lp = getLunarParts(y, m, d);
      if (lp.lm === lm && lp.ld === ld) return true;
      if (ld === 30 && lp.lm === lm && lp.ld === 29) {
        const nxt = new Date(y, m - 1, d + 1);
        const nlp = getLunarParts(nxt.getFullYear(), nxt.getMonth() + 1, nxt.getDate());
        return !(nlp.lm === lm && nlp.ld === 30);
      }
      return false;
    }
    return false;
  }

  function eventsOnDate(events, y, m, d) {
    return events.filter((ev) => !ev.completed && eventMatchesDate(ev, y, m, d));
  }

  function doneEventsOnDate(events, y, m, d) {
    const ds = `${y}-${pad2(m)}-${pad2(d)}`;
    const now = Date.now();
    return events.filter((ev) => {
      if (!ev.completed) return false;
      if (ev.completedAt && (now - Number(ev.completedAt) >= HISTORY_MAX_MS)) return false;
      return ev.date === ds || eventMatchesDate(ev, y, m, d);
    });
  }

  function playReminderChime() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const now = ctx.currentTime;
      [[1046.5, 0, 0.16], [1318.5, 0.14, 0.24]].forEach(([freq, offset, dur]) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + offset);
        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.11, now + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + dur + 0.02);
      });
      setTimeout(() => { try { ctx.close(); } catch {} }, 600);
    } catch {}
  }

  function weatherEmoji(icon, txt) {
    const k = `${icon || ""} ${txt || ""}`;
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

  function resolveCity() {
    try {
      const cfg = loadJSON(CFG_KEY, null);
      if (cfg && typeof cfg.city === "string" && cfg.city.trim()) return cfg.city.trim();
    } catch {}
    try {
      const raw = localStorage.getItem(CITY_KEY);
      if (raw) {
        let s = raw.trim();
        if (s.startsWith('"') || s.startsWith("{")) {
          const parsed = JSON.parse(s);
          if (typeof parsed === "string" && parsed.trim()) return parsed.trim();
          if (parsed && typeof parsed.city === "string" && parsed.city.trim()) return parsed.city.trim();
        }
        if (s) return s;
      }
    } catch {}
    return "济南";
  }

  const BASE_THEMES = [
    { id: "dark", label: "🌌 深空玻璃" },
    { id: "light", label: "☀️ 浅色磨砂" },
    { id: "aurora", label: "🌿 翡翠极光" },
    { id: "sunset", label: "🌇 暖暮晚霞" },
    { id: "oled", label: "🖤 纯黑极简" },
  ];
  const FONTS = [
    { id: "apple", label: "苹果苹方", stack: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei UI", sans-serif' },
    { id: "rounded", label: "苹果圆体", stack: '"SF Pro Rounded", "PingFang SC", "YouYuan", "Microsoft YaHei UI", sans-serif' },
    { id: "songti", label: "宋体", stack: '"Songti SC", "STSong", "SimSun", "NSimSun", "Noto Serif CJK SC", serif' },
    { id: "kaiti", label: "楷体", stack: '"Kaiti SC", "STKaiti", "KaiTi", "FangSong", serif' },
    { id: "yahei", label: "微软雅黑", stack: '"Microsoft YaHei UI", "Microsoft YaHei", sans-serif' },
    { id: "mono", label: "等宽字体", stack: '"JetBrains Mono", "Cascadia Code", "Consolas", "PingFang SC", monospace' },
  ];
  const FONT_MAP = Object.fromEntries(FONTS.map((f) => [f.id, f]));
  const TEXT_SWATCHES = [
    { val: "", label: "随主题" },
    { val: "#ffffff", label: "纯白" },
    { val: "#e2e8f0", label: "银白" },
    { val: "#fef3c7", label: "暖白" },
    { val: "#111827", label: "深黑" },
    { val: "#1e293b", label: "墨灰" },
  ];

  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("读取图片失败"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("图片格式不支持"));
        img.onload = () => {
          const maxSide = 1080;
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

  const DM_LINE = Object.freeze({
    "calendar": "<rect x=\"4\" y=\"6\" width=\"16\" height=\"14\" rx=\"3\"/><path d=\"M8 4v4m8-4v4M4 11h16m-12 4h.01m4 0h.01m4 0h.01\"/>",
    "search": "<circle cx=\"10.5\" cy=\"10.5\" r=\"5.5\"/><path d=\"m15 15 4 4\"/>",
    "settings": "<path d=\"M4 7h6m4 0h6M4 17h10m4 0h2\"/><circle cx=\"12\" cy=\"7\" r=\"2\"/><circle cx=\"16\" cy=\"17\" r=\"2\"/>",
    "minus": "<path d=\"M5 12h14\"/>",
    "plus": "<path d=\"M5 12h14m-7-7v14\"/>",
    "check": "<path d=\"m6 12 4 4 8-8\"/>",
    "tag": "<path d=\"M4 5h8l7 7-7 7-8-8V5Z\"/><circle cx=\"8\" cy=\"9\" r=\"1\"/>",
    "cloud": "<path d=\"M7 18a4 4 0 1 1 1-8 5 5 0 0 1 9 2 3 3 0 1 1 1 6Z\"/>",
    "bell": "<path d=\"M6 16h12l-1.5-2.5V9a4.5 4.5 0 0 0-9 0v4.5L6 16Zm4 3h4\"/>",
    "swap": "<path d=\"M4 8h15m-3-3 3 3-3 3M20 16H5m3-3-3 3 3 3\"/>",
    "pencil": "<path d=\"m4 16 11-11 4 4-11 11H4zM13 7l4 4\"/>",
    "refresh": "<path d=\"M19 8a8 8 0 1 0 1 7m-1-11v4h-4\"/>",
    "left": "<path d=\"m14 6-6 6 6 6\"/>",
    "right": "<path d=\"m10 6 6 6-6 6\"/>",
    "close": "<path d=\"m6 6 12 12M18 6 6 18\"/>",
    "clock": "<circle cx=\"12\" cy=\"12\" r=\"8\"/><path d=\"M12 7v5l3 2\"/>",
    "fire": "<path d=\"M12 3c2 4 6 7 6 12a6 6 0 0 1-12 0c0-3 2-5 4-7 0 2 1 3 2 3s2-3 0-8Z\"/>",
    "pin": "<path d=\"m8 5 11 4-5 3-2 6-5-5 5-2 2-4M7 15l-3 5\"/>",
    "sun": "<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19\"/>",
    "rain": "<path d=\"M6 15a4 4 0 1 1 2-7 4.5 4.5 0 0 1 8.5 2A2.5 2.5 0 1 1 17 15H6Zm2 3-1 2m6-2-1 2m6-2-1 2\"/>",
    "file": "<path d=\"M6 3h8l4 4v14H6zM14 3v5h4m-9 5h6m-6 4h6\"/>",
  });
  const DM_LINE_GLYPHS = Object.freeze({
    "📅": "calendar",
    "📆": "calendar",
    "📌": "pin",
    "🔍": "search",
    "🔎": "search",
    "⚙": "settings",
    "☁": "cloud",
    "🔔": "bell",
    "⏰": "bell",
    "✓": "check",
    "✔": "check",
    "×": "close",
    "−": "minus",
    "–": "minus",
    "—": "minus",
    "＋": "plus",
    "⊕": "plus",
    "↻": "refresh",
    "⇄": "swap",
    "⇆": "swap",
    "⇌": "swap",
    "‹": "left",
    "›": "right",
    "✎": "pencil",
    "📁": "tag",
    "🗂": "tag",
    "▱": "tag",
    "🔥": "fire",
    "★": "pin",
    "🌤": "cloud",
    "☀": "sun",
    "☀️": "sun",
    "🌧": "rain",
    "🌧️": "rain",
    "⛅": "cloud",
    "☁️": "cloud",
    "📄": "file",
    "📋": "file",
    "🗓": "calendar",
    "🗓️": "calendar",
    "⏱": "clock",
    "⏱️": "clock",
    "🔁": "swap",
    "🗂️": "tag",
  });
  function dmLine(name) {
    const body = Object.hasOwn(DM_LINE, name) ? DM_LINE[name] : "";
    return body ? `<svg class="dm-inline-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>` : "";
  }
  function dmDisplayIcon(glyph, fallback) {
    if (!glyph) return dmLine(fallback);
    if (document.documentElement.dataset.calendarEdition) {
      const svg = window.CalendarEditions?.icon(glyph);
      if (svg) return svg;
    }
    return Object.hasOwn(DM_LINE_GLYPHS, glyph) ? dmLine(DM_LINE_GLYPHS[glyph]) : esc(glyph);
  }
  function dmWeather(glyph) {
    return dmLine(DM_LINE_GLYPHS[glyph] || "cloud");
  }

  function mount(container, opts = {}) {
    const standalone = Boolean(opts.standalone);
    const journal = standalone && document.documentElement.dataset.uiVersion === "modern";
    const THEMES = journal ? [
      { id: "paper", label: "米白手账" },
      { id: "mist", label: "湖蓝薄雾" },
      { id: "night", label: "墨绿夜读" },
      ...BASE_THEMES,
    ] : BASE_THEMES;
    const DW = window.desktopWidget || null;
    const IS_DESKTOP = Boolean(standalone && DW && DW.isDesktop);
    if (standalone && !IS_DESKTOP) document.body.classList.add("dm-browser-preview");
    const rawPref = loadJSON(PREF_KEY, {}) || {};
    // Migrate legacy inline base64 bgImage out of synced pref into local-only key
    if (typeof rawPref.bgImage === "string" && rawPref.bgImage.startsWith("data:image/")) {
      try {
        localStorage.setItem(BG_LOCAL_KEY, rawPref.bgImage);
        rawPref.bgImage = "local";
        saveJSON(PREF_KEY, rawPref);
      } catch {}
    }
    const pref = {
      view: "calendar",
      theme: journal ? "paper" : "dark",
      font: "apple",
      bgImage: "",
      bgAlpha: 0.94,
      bgOverlay: "dark",
      bgOverlayAlpha: 0.42,
      bgBlur: 2,
      textColor: "",
      scale: 1,
      autoSync: true,
      alertSound: true,
      remindAheadMin: 15,
      ...rawPref,
    };
    const now = new Date();
    const localTodayStr = () => {
      const d = new Date();
      return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    };
    const state = {
      events: loadEvents(),
      cats: loadCats(),
      filter: "all",
      query: "",
      searchOpen: false,
      view: opts.defaultView || (["calendar", "timeline", "card"].includes(pref.view) ? pref.view : "calendar"),
      layout: LAYOUTS.some((l) => l.id === pref.layout) ? pref.layout : "split",
      calDock: CAL_DOCKS.some((d) => d.id === pref.calDock) ? pref.calDock : "day",
      theme: THEMES.some((t) => t.id === pref.theme) ? pref.theme : "dark",
      font: FONT_MAP[pref.font] ? pref.font : "apple",
      bgImage: typeof pref.bgImage === "string" ? pref.bgImage : "",
      bgAlpha: Math.min(1, Math.max(0.15, Number(pref.bgAlpha) || 0.94)),
      bgOverlay: pref.bgOverlay === "light" ? "light" : "dark",
      bgOverlayAlpha: Math.min(0.92, Math.max(0, Number.isFinite(Number(pref.bgOverlayAlpha)) ? Number(pref.bgOverlayAlpha) : 0.42)),
      bgBlur: Math.min(16, Math.max(0, Number.isFinite(Number(pref.bgBlur)) ? Number(pref.bgBlur) : 2)),
      textColor: /^#[0-9a-fA-F]{6}$/.test(String(pref.textColor || "")) ? String(pref.textColor) : "",
      scale: Math.min(1.55, Math.max(0.72, Number(pref.scale) || 1)),
      autoSync: pref.autoSync !== false,
      alertSound: pref.alertSound !== false,
      remindAheadMin: [0, 5, 15, 30].includes(Number(pref.remindAheadMin)) ? Number(pref.remindAheadMin) : 15,
      syncStatus: (localStorage.getItem(SYNC_PASS_KEY) || "").trim().length >= 6 ? "synced" : "off",
      cardIdx: 0,
      calYear: now.getFullYear(),
      calMonth: now.getMonth() + 1,
      selDate: localTodayStr(),
      lastRenderedDay: localTodayStr(),
      weather: null,
      quote: "把握今天，为更好的明天努力。",
      desk: null,
      modalStack: [],
    };

    function resolveBgImageSrc() {
      const v = String(state.bgImage || "").trim();
      if (!v) return "";
      if (v === "local") {
        try { return sanitizeBgUrl(localStorage.getItem(BG_LOCAL_KEY) || ""); } catch { return ""; }
      }
      return sanitizeBgUrl(v);
    }

    const root = document.createElement("div");
    root.className = `dm-root ${standalone ? "" : "dm-embedded"}`;
    container.innerHTML = "";
    container.appendChild(root);

    // Keep desktop view choices independent from synced event and preference data.
    const editions = IS_DESKTOP && window.CalendarEditions?.mount(root, state, {
      esc, line: dmLine, taskIcon: dmDisplayIcon, color: resolveColorObj, meta: getCnDayMeta,
      events: eventsOnDate, done: doneEventsOnDate, week: WEEK, rerender: render,
    });

    function currentModal() {
      return state.modalStack.length ? state.modalStack[state.modalStack.length - 1] : null;
    }
    function pushModal(m) {
      if (!m) return;
      state.modalStack.push(m);
    }
    function popModal() {
      if (state.modalStack.length) state.modalStack.pop();
    }
    function closeAllModals() {
      state.modalStack = [];
    }

    function savePref(skipSync = false) {
      saveJSON(PREF_KEY, {
        view: state.view,
        layout: state.layout,
        calDock: state.calDock,
        theme: state.theme,
        font: state.font,
        bgImage: state.bgImage,
        bgAlpha: state.bgAlpha,
        bgOverlay: state.bgOverlay,
        bgOverlayAlpha: state.bgOverlayAlpha,
        bgBlur: state.bgBlur,
        textColor: state.textColor,
        scale: state.scale,
        autoSync: state.autoSync,
        alertSound: state.alertSound,
        remindAheadMin: state.remindAheadMin,
      });
      if (!skipSync) scheduleAutoSync();
    }

    function applyProportionalZoom() {
      if (!standalone || editions?.active) { root.style.zoom = ""; return; }
      const z = Math.min(1.55, Math.max(0.7, Math.min(window.innerWidth / UNIFIED_SIZE.daysW, window.innerHeight / UNIFIED_SIZE.daysH)));
      root.style.zoom = Math.abs(z - 1) < 0.01 ? "" : z.toFixed(4);
    }

    function applyAppearance() {
      if (standalone) document.documentElement.dataset.dmtheme = state.theme;
      else root.dataset.dmtheme = state.theme;
      root.dataset.dmtheme = state.theme;
      if (!standalone) root.dataset.bgShade = state.bgOverlay;
      const fontObj = FONT_MAP[state.font] || FONT_MAP.apple;
      const bgSrc = resolveBgImageSrc();
      root.style.setProperty("--g-font", fontObj.stack);
      root.style.setProperty("--g-num", fontObj.stack);
      root.style.setProperty("--dm-bg-alpha", String(state.bgAlpha));
      root.style.setProperty("--dm-bg-blur", `${state.bgBlur}px`);
      if (!standalone) {
        const scrimRgb = state.bgOverlay === "light" ? "255, 255, 255" : "8, 13, 28";
        root.style.setProperty("--dm-scrim", bgSrc ? `rgba(${scrimRgb}, ${state.bgOverlayAlpha})` : "transparent");
      }
      if (state.textColor) {
        root.style.setProperty("--g-ink", state.textColor);
        root.style.setProperty("--g-sub", `color-mix(in srgb, ${state.textColor} 84%, transparent)`);
        root.style.setProperty("--g-muted", `color-mix(in srgb, ${state.textColor} 66%, transparent)`);
      } else {
        root.style.removeProperty("--g-ink");
        root.style.removeProperty("--g-sub");
        root.style.removeProperty("--g-muted");
      }
      applyProportionalZoom();
    }

    function showToast(msg) {
      let t = document.querySelector(".dm-toast");
      if (!t) { t = document.createElement("div"); t.className = "dm-toast"; document.body.appendChild(t); }
      t.textContent = msg;
      clearTimeout(t._tm);
      t._tm = setTimeout(() => t.remove(), 2200);
    }

    let autoSyncTimer = null;
    function updateSyncDotDom() {
      const dot = root.querySelector(".dm-sync-dot");
      if (!dot) return;
      dot.className = "dm-sync-dot" + (state.syncStatus === "synced" ? " is-synced" : state.syncStatus === "syncing" ? " is-syncing" : state.syncStatus === "error" ? " is-error" : "");
      const btn = dot.closest("button");
      if (btn) {
        btn.title = state.syncStatus === "synced" ? "云同步已开启（修改自动同步，点击立即推送）"
          : state.syncStatus === "syncing" ? "正在静默同步至云端…"
          : state.syncStatus === "error" ? "上次云同步异常，点击重试"
          : "点击推送到云端（需先设置口令）";
      }
    }

    function scheduleAutoSync() {
      if (!standalone) {
        try { window.AppSync?.schedulePush?.(); } catch {}
        return;
      }
      const pass = (localStorage.getItem(SYNC_PASS_KEY) || "").trim();
      if (!state.autoSync || pass.length < 6) {
        state.syncStatus = pass.length >= 6 ? "synced" : "off";
        updateSyncDotDom();
        return;
      }
      state.syncStatus = "syncing";
      updateSyncDotDom();
      clearTimeout(autoSyncTimer);
      autoSyncTimer = setTimeout(() => {
        quickCloudSync({ silent: true });
      }, 2000);
    }

    function notifyChanged() {
      try { window.dispatchEvent(new Event("daysmatter:changed")); } catch {}
      scheduleAutoSync();
      if (IS_DESKTOP && DW.broadcastStorage) DW.broadcastStorage();
    }

    function persistEvents() {
      const { list } = pruneExpiredHistory(state.events);
      state.events = list;
      saveJSON(DAYS_KEY, state.events);
      notifyChanged();
      render();
    }

    function markEventDone(id, done) {
      const target = state.events.find((ev) => ev.id === id);
      if (!target) return;
      const targetTitle = target.title;
      const isRepeat = target.repeat && target.repeat !== "none";
      let toastMsg = "";
      if (done && isRepeat) {
        const c = calcEvent(target);
        const nextDate = advanceRepeatDateStr(target, c.targetStr);
        const snap = {
          ...target,
          id: `${target.id}-done-${c.targetStr}-${Date.now().toString(36).slice(-3)}`,
          date: c.targetStr,
          repeat: "none",
          pinned: false,
          completed: true,
          completedAt: Date.now(),
          sourceRepeatId: target.id,
          sourceYearlyId: target.id,
          sourcePrevDate: target.date,
        };
        state.events = state.events.map((ev) => (ev.id === id ? { ...ev, date: nextDate } : ev));
        state.events.push(snap);
        const repLbl = REPEAT_LABELS[target.repeat] || "重复";
        toastMsg = `✓ 已完成本次「${targetTitle}」（已存日历历史，${repLbl}周期自动顺延至 ${nextDate}）`;
      } else if (!done && (target.sourceRepeatId || target.sourceYearlyId)) {
        const srcId = target.sourceRepeatId || target.sourceYearlyId;
        const srcExists = state.events.some((ev) => ev.id === srcId);
        if (srcExists && target.sourcePrevDate) {
          state.events = state.events
            .filter((ev) => ev.id !== id)
            .map((ev) => (ev.id === srcId ? { ...ev, date: target.sourcePrevDate } : ev));
        } else {
          state.events = state.events.map((ev) => (ev.id === id ? { ...ev, completed: false, completedAt: null } : ev));
        }
        toastMsg = `↩ 已恢复「${targetTitle}」`;
      } else {
        state.events = state.events.map((ev) => (ev.id === id ? { ...ev, completed: Boolean(done), completedAt: done ? Date.now() : null } : ev));
        toastMsg = done ? `✓ 已完成「${targetTitle}」（已存至日历，保留半年）` : `↩ 已恢复「${targetTitle}」`;
      }
      const top = currentModal();
      if (top && top.type === "flip" && top.id === id) popModal();
      persistEvents();
      if (done && IS_DESKTOP && typeof DW.petCelebrate === "function") {
        const remainingToday = state.events.filter((ev) => !ev.completed && calcEvent(ev).days <= 0).length;
        DW.petCelebrate({ text: `完成「${targetTitle}」`, allDone: remainingToday === 0 }).catch(() => {});
      }
      if (toastMsg) showToast(toastMsg);
    }

    let weatherRetryTm = null;
    let weatherRetryCount = 0;
    const WEATHER_CACHE_KEY = "life_hub_weather_cache_v1";
    try {
      const cachedW = loadJSON(WEATHER_CACHE_KEY, null);
      if (cachedW && cachedW.current && (!cachedW.city || cachedW.city === resolveCity())) {
        state.weather = cachedW;
      }
    } catch {}

    async function fetchWeather(manual = false) {
      clearTimeout(weatherRetryTm);
      const city = resolveCity();
      let errMsg = "";
      try {
        const r = await fetch(`./api/weather?city=${encodeURIComponent(city)}`, { cache: "no-store" });
        const j = await r.json().catch(() => null);
        if (r.ok && j && j.current) {
          weatherRetryCount = 0;
          state.weather = j;
          saveJSON(WEATHER_CACHE_KEY, j);
          renderAfterBackgroundChange();
          if (manual) showToast(`🌤 ${j.city || city}天气已刷新`);
          return;
        }
        errMsg = (j && j.error) ? j.error : `HTTP ${r.status}`;
      } catch (err) {
        errMsg = err?.message || "网络异常";
      }
      if (manual) showToast(`天气刷新失败：${errMsg || "请稍后重试"}`);
      const delay = weatherRetryCount === 0 ? 3000 : weatherRetryCount === 1 ? 8000 : 15000;
      weatherRetryCount = Math.min(weatherRetryCount + 1, 5);
      weatherRetryTm = setTimeout(() => fetchWeather(false), delay);
    }

    async function fetchMeta() {
      fetchWeather(false);
      try {
        const r2 = await fetch("./api/quote", { cache: "no-store" });
        if (r2.ok) {
          const q = await r2.json();
          if (q && q.text) { state.quote = q.text; renderAfterBackgroundChange(); }
        }
      } catch {}
    }

    function activeEnriched() {
      return state.events.filter((ev) => !ev.completed).map((ev) => ({ ev, c: calcEvent(ev) }));
    }

    function doneEnriched() {
      const now = Date.now();
      return state.events
        .filter((ev) => ev.completed && ev.completedAt && (now - Number(ev.completedAt) < HISTORY_MAX_MS))
        .map((ev) => ({ ev, c: calcEvent(ev) }))
        .sort((a, b) => (Number(b.ev.completedAt) || 0) - (Number(a.ev.completedAt) || 0));
    }

    function sortActive(list) {
      return list.sort((a, b) => {
        // 到期未完成事件始终自动置顶（逾期越久越靠前）
        if (a.c.isDue !== b.c.isDue) return a.c.isDue ? -1 : 1;
        if (a.c.isDue && b.c.isDue) return a.c.days - b.c.days;
        if (Boolean(a.ev.pinned) !== Boolean(b.ev.pinned)) return a.ev.pinned ? -1 : 1;
        return a.c.days - b.c.days;
      });
    }

    function filteredEvents(forceActive = false) {
      const q = state.query.trim().toLowerCase();
      const filter = forceActive && state.filter === "done" ? "all" : state.filter;
      if (filter === "done") {
        return doneEnriched().filter(({ ev }) => !q || `${ev.title} ${ev.desc || ""}`.toLowerCase().includes(q));
      }
      const list = activeEnriched().filter(({ ev, c }) => {
        if (q && !`${ev.title} ${ev.desc || ""}`.toLowerCase().includes(q)) return false;
        if (filter === "all") return true;
        if (filter === "due") return c.isDue;
        if (filter === "7d") return c.isDue || (c.days >= 0 && c.days <= 7);
        if (filter === "30d") return c.isDue || (c.days >= 0 && c.days <= 30);
        if (filter === "countdown") return c.days >= 0;
        if (filter === "pinned") return Boolean(ev.pinned) || c.isDue;
        return ev.cat === filter;
      });
      return sortActive(list);
    }

    async function quickCloudSync({ silent = false } = {}) {
      const pass = (localStorage.getItem(SYNC_PASS_KEY) || "").trim();
      if (pass.length < 6) {
        state.syncStatus = "off";
        updateSyncDotDom();
        if (!silent) showToast("请先在主站或顶部挂件设置「云同步口令」");
        return;
      }
      state.syncStatus = "syncing";
      updateSyncDotDom();
      try {
        const data = {};
        ALL_SYNC_KEYS.forEach((k) => { const v = localStorage.getItem(k); if (v !== null) data[k] = v; });
        const ver = Number(localStorage.getItem(SYNC_VER_KEY) || "0") || 0;
        const r = await fetch("./api/sync/push", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ passphrase: pass, baseVersion: ver, force: true, data }),
        });
        const j = await r.json();
        if (j && j.ok) {
          if (j.version) localStorage.setItem(SYNC_VER_KEY, String(j.version));
          state.syncStatus = "synced";
          updateSyncDotDom();
          if (!silent) showToast(`☁️ 已同步至云端（v${j.version || 1}）`);
        } else {
          state.syncStatus = "error";
          updateSyncDotDom();
          if (!silent) showToast(j?.error || "同步失败");
        }
      } catch {
        state.syncStatus = "error";
        updateSyncDotDom();
        if (!silent) showToast("云同步失败，请检查网络");
      }
    }

    async function autoPullCloudOnBoot() {
      if (!standalone || !state.autoSync) return;
      const pass = (localStorage.getItem(SYNC_PASS_KEY) || "").trim();
      if (pass.length < 6) return;
      try {
        const r = await fetch("./api/sync/pull", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ passphrase: pass }),
        });
        const j = await r.json().catch(() => null);
        const localVer = Number(localStorage.getItem(SYNC_VER_KEY) || "0") || 0;
        if (localStorage.getItem("life_hub_ticket_pending") === "1") return;
        if (r.ok && j && j.ok && j.exists && j.data && Number(j.version || 0) > localVer) {
          let changed = false;
          ALL_SYNC_KEYS.forEach((k) => {
            if (typeof j.data[k] === "string") {
              localStorage.setItem(k, j.data[k]);
              changed = true;
            }
          });
          if (j.version) localStorage.setItem(SYNC_VER_KEY, String(j.version));
          state.syncStatus = "synced";
          if (changed) {
            reloadFromStorage();
            if (IS_DESKTOP && DW.broadcastStorage) DW.broadcastStorage();
          }
          updateSyncDotDom();
        }
      } catch {}
    }

    const NOTIFIED_KEY = "life_hub_dm_notified_v1";
    function checkTimedReminders() {
      const now = new Date();
      const nowMin = now.getHours() * 60 + now.getMinutes();
      const todayStr = localTodayStr();
      let rec = loadJSON(NOTIFIED_KEY, {}) || {};
      // Clean stale notification records from previous days
      let cleaned = false;
      for (const k of Object.keys(rec)) {
        if (!k.includes(`|${todayStr}|`)) { delete rec[k]; cleaned = true; }
      }
      if (cleaned) saveJSON(NOTIFIED_KEY, rec);

      const ahead = Number(state.remindAheadMin) || 0;
      for (const ev of state.events) {
        if (ev.completed || ev.remind === false || !ev.time) continue;
        const tm = String(ev.time).match(/^(\d{1,2}):(\d{2})$/);
        if (!tm) continue;
        const c = calcEvent(ev);
        if (!c.isToday) continue;
        const evMin = parseInt(tm[1], 10) * 60 + parseInt(tm[2], 10);
        const diffMin = evMin - nowMin;
        let stage = "";
        let title = "";
        let body = "";
        if (diffMin <= 0 && diffMin >= -2) {
          stage = "ontime";
          title = `🔔 到点提醒 · ${ev.emoji || "📅"} ${ev.title}`;
          body = `${ev.time}${ev.desc ? ` · ${ev.desc}` : " · 时间到了！"}`;
        } else if (ahead > 0 && diffMin > 0 && diffMin <= ahead) {
          stage = `ahead${ahead}`;
          title = `⏰ ${diffMin}分钟后 · ${ev.emoji || "📅"} ${ev.title}`;
          body = `预定 ${ev.time}${ev.desc ? ` · ${ev.desc}` : ""}`;
        }
        if (!stage) continue;
        const dedupKey = `${ev.id}|${todayStr}|${stage}`;
        if (rec[dedupKey]) continue;
        rec[dedupKey] = Date.now();
        saveJSON(NOTIFIED_KEY, rec);
        const petEnabled = Boolean(state.petState?.cfg?.enabled && state.petState?.cfg?.calendarRemindMode === "pet");
        if (IS_DESKTOP && petEnabled && typeof DW.petRemind === "function") {
          const isAheadStage = stage.startsWith("ahead");
          if (isAheadStage && state.petState?.cfg?.aheadRemind === false) continue;
          DW.petRemind({
            type: "calendar",
            stage: isAheadStage ? "ahead" : "due",
            taskId: ev.id,
            icon: ev.emoji || "📅",
            title: ev.title,
            note: ev.desc || (isAheadStage ? `预定 ${ev.time}` : "时间到了！"),
            time: ev.time,
            label: isAheadStage ? `还有 ${diffMin} 分钟` : `${ev.time} 日历事件`,
            sound: (isAheadStage || !state.alertSound) ? "mute" : "chime",
            strong: false,
            autoCloseSec: isAheadStage ? 15 : 0,
          }).catch(() => {});
          continue;
        }
        if (state.alertSound) playReminderChime();
        if (IS_DESKTOP && DW?.notify) {
          DW.notify(title, body);
        } else if ("Notification" in window && Notification.permission === "granted") {
          try { new Notification(title, { body }); } catch {}
        } else {
          showToast(`${title} ${body}`);
        }
      }
    }

    function isCalendarOnToday() {
      const t = new Date();
      const todayStr = `${t.getFullYear()}-${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}`;
      return state.calYear === t.getFullYear() && state.calMonth === (t.getMonth() + 1) && state.selDate === todayStr;
    }

    function resetCalendarToToday(shouldRender = true) {
      const t = new Date();
      const todayStr = `${t.getFullYear()}-${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}`;
      const changed = !isCalendarOnToday();
      state.calYear = t.getFullYear();
      state.calMonth = t.getMonth() + 1;
      state.selDate = todayStr;
      if (changed && shouldRender) renderAfterBackgroundChange();
      return changed;
    }

    // The label color is independent of due/completed status styling.
    const eventAccentStyle = (ev) => `--dm-event-accent:${resolveColorObj(ev, null, state.cats).hex}`;

    function renderCalDockHtml() {
      if (state.calDock === "none") return "";
      const now = new Date();
      const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const switchBtn = `<button type="button" class="dm-dock-sw" data-dock-cycle="1" title="切换下方拓展卡片">${dmLine("swap")}</button>`;

      // Helper: next upcoming statutory holidays from CN_OFF_RANGES
      const getUpcomingHols = (limit = 2) => {
        const res = [];
        for (const [s, e] of CN_OFF_RANGES) {
          const [sy, sm, sd] = s.split("-").map(Number);
          const dt = new Date(sy, sm - 1, sd);
          const diff = Math.round((dt - today0) / 86400000);
          if (diff >= 0) {
            const [ey, em, ed] = e.split("-").map(Number);
            const len = Math.round((new Date(ey, em - 1, ed) - dt) / 86400000) + 1;
            const meta = getCnDayMeta(sy, sm, sd);
            const nm = (meta.subKind === "fest" ? meta.sub : "") || `${sm}/${sd}假`;
            res.push({ name: nm, range: `${sm}/${sd}~${em}/${ed}`, len, diff });
            if (res.length >= limit) break;
          }
        }
        return res;
      };

      if (state.calDock === "alarm") {
        const AE = window.AlarmEngine || null;
        const rawList = AE ? AE.loadAlarms() : (loadJSON("life_hub_alarms_v1", []) || []);
        const enriched = rawList.map((a) => {
          const nextDt = AE ? AE.getNextTrigger(a, now) : null;
          const done = AE ? AE.isDoneToday(a.id, now) : false;
          const diffMs = nextDt ? nextDt.getTime() - now.getTime() : Infinity;
          const cd = !a.enabled ? "已暂停" : done ? "✓ 已完成" : (AE ? AE.formatCountdown(nextDt, now) : a.time);
          const rep = AE ? AE.repeatSummary(a) : (a.repeat || "定时");
          return { a, done, diffMs, cd, rep };
        }).sort((x, y) => {
          const r = (it) => (!it.a.enabled ? 3 : it.done ? 2 : 1);
          return r(x) - r(y) || x.diffMs - y.diffMs;
        });
        const onCnt = enriched.filter((x) => x.a.enabled).length;
        const doneCnt = enriched.filter((x) => x.done).length;
        const manageBtn = `<button type="button" class="dm-dock-act" data-dock-open-alarms="1" title="打开闹钟与周期提醒管理">管理</button>`;

        if (!enriched.length) {
          return `
            <div class="dm-cal-dock is-alarm">
              <div class="dm-dock-h">
                <span class="dm-dock-title">${dmLine("bell")} <b>闹钟提醒</b></span>
                ${manageBtn}
                ${switchBtn}
              </div>
              <div class="dm-dock-note">暂无闹钟 · 点下方一键添加日报 / 周报 / 月报</div>
              <div class="dm-dock-alm-tpls">
                <button type="button" class="dm-dock-alm-tpl" data-dock-alm-tpl="0">＋ 📝 日报 16:45</button>
                <button type="button" class="dm-dock-alm-tpl" data-dock-alm-tpl="1">＋ 📊 周报 周五</button>
                <button type="button" class="dm-dock-alm-tpl" data-dock-alm-tpl="2">＋ 📑 月报 月末</button>
              </div>
            </div>`;
        }

        const rowsHtml = enriched.slice(0, 6).map(({ a, done, diffMs, cd, rep }) => {
          const urgent = a.enabled && !done && diffMs <= 3600000;
          const shortCd = String(cd).replace("小时", "时").replace("分钟", "分").replace(/后$/, "");
          return `
            <div class="dm-dock-alm-row ${!a.enabled ? "is-off" : ""} ${done ? "is-done" : ""} ${urgent ? "is-urgent" : ""}" title="${esc(a.title)} · ${esc(rep)} (${esc(cd)})">
              <div class="dm-dock-alm-top">
                <span class="dm-dock-alm-tm">${esc(a.time)}</span>
                <span class="dm-dock-alm-cd">${esc(shortCd)}</span>
                ${a.enabled && !done ? `<button type="button" class="dm-dock-alm-ok" data-dock-alm-done="${esc(a.id)}" title="打卡完成今日提醒">${dmLine("check")}</button>` : ""}
              </div>
              <div class="dm-dock-alm-title">${dmDisplayIcon(a.icon, "bell")} ${esc(a.title)}</div>
            </div>`;
        }).join("");

        return `
          <div class="dm-cal-dock is-alarm">
            <div class="dm-dock-h">
              <span class="dm-dock-title">${dmLine("bell")} <b>闹钟提醒</b></span>
              ${manageBtn}
              ${switchBtn}
            </div>
            <div class="dm-dock-alm-list">${rowsHtml}</div>
            <div class="dm-dock-foot">
              <span>开启${onCnt}/${enriched.length} · 已完${doneCnt}</span>
              <button type="button" class="dm-dock-link" data-dock-open-alarms="1">全部 ↗</button>
            </div>
          </div>`;
      }

      if (state.calDock === "moyu") {
        const wk = loadJSON("life_hub_work_cfg_v1", null) || {};
        const startStr = typeof wk.start === "string" && /^\d{1,2}:\d{2}$/.test(wk.start) ? wk.start : "09:00";
        const endStr = typeof wk.end === "string" && /^\d{1,2}:\d{2}$/.test(wk.end) ? wk.end : "18:00";
        const salary = Math.max(0, Number(wk.salary) || 10000);
        const workDays = Math.max(1, Number(wk.workDays) || 21.75);
        const lunch = Number.isFinite(Number(wk.lunch)) ? Number(wk.lunch) : 1.5;
        const pd = Math.min(31, Math.max(1, Number(wk.payday) || 15));

        const [sh, sm] = startStr.split(":").map(Number);
        const [eh, em] = endStr.split(":").map(Number);
        const startSec = sh * 3600 + sm * 60;
        const endSec = Math.max(startSec + 3600, eh * 3600 + em * 60);
        const totalSec = endSec - startSec;
        const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
        const daily = salary / workDays;
        const perSec = daily / totalSec;

        const dow = now.getDay();
        const todayDs = localTodayStr();
        const isRest = CN_OFF_DAYS.has(todayDs) || ((dow === 0 || dow === 6) && !CN_WORK_DAYS.has(todayDs));
        let topTxt = "";
        let pct = 0;
        let earned = 0;
        if (isRest) {
          topTxt = "🎉 今日休息 · 惬意躺平";
          pct = 100;
          earned = 0;
        } else if (nowSec < startSec) {
          const leftM = Math.ceil((startSec - nowSec) / 60);
          topTxt = `☕ 距上班 <b>${Math.floor(leftM / 60)}时${pad2(leftM % 60)}分</b>`;
          pct = 0;
          earned = 0;
        } else if (nowSec >= endSec) {
          topTxt = "🥂 下班快乐 · 自由时间";
          pct = 100;
          earned = daily;
        } else {
          const leftM = Math.ceil((endSec - nowSec) / 60);
          const ratio = (nowSec - startSec) / totalSec;
          pct = Math.min(100, Math.max(0, ratio * 100));
          earned = daily * ratio;
          topTxt = `🐟 距下班 <b>${Math.floor(leftM / 60)}时${pad2(leftM % 60)}分</b>`;
        }

        // Exact payday calculation matching widget.js (with month-end clamping)
        const lastThis = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        let pay = new Date(now.getFullYear(), now.getMonth(), Math.min(pd, lastThis));
        if (pay < today0) {
          const lastNext = new Date(now.getFullYear(), now.getMonth() + 2, 0).getDate();
          pay = new Date(now.getFullYear(), now.getMonth() + 1, Math.min(pd, lastNext));
        }
        const toPay = Math.round((pay - today0) / 86400000);
        const toFri = dow === 0 || dow === 6 ? null : (5 - dow);
        const nextHol = getUpcomingHols(1)[0];

        return `
          <div class="dm-cal-dock">
            <div class="dm-dock-h">
              <span class="dm-dock-title">${topTxt}</span>
              <span class="dm-dock-pct">${pct.toFixed(1)}%</span>
              ${switchBtn}
            </div>
            <div class="dm-dock-bar"><div class="dm-dock-fill" style="width:${pct.toFixed(1)}%"></div></div>
            <div class="dm-dock-kpis">
              <div class="dm-dock-kpi"><small>今日已赚</small><b class="is-money">¥${earned.toFixed(1)}</b></div>
              <div class="dm-dock-kpi"><small>发薪(${pd}号)</small><b>${toPay === 0 ? "今天!" : `${toPay}天`}</b></div>
              <div class="dm-dock-kpi"><small>${nextHol ? nextHol.name : "距周五"}</small><b>${nextHol ? `${nextHol.diff}天` : (toFri === null ? "周末" : `${toFri}天`)}</b></div>
            </div>
            <div class="dm-dock-foot">
              <span>${esc(startStr)}~${esc(endStr)} · 午休${lunch}h</span>
              <span>距周五 ${toFri === null ? "周末" : toFri === 0 ? "今天" : `${toFri}天`} · ¥${perSec.toFixed(3)}/秒</span>
            </div>
          </div>`;
      }

      if (state.calDock === "year") {
        const y = now.getFullYear();
        const yStart = new Date(y, 0, 1);
        const yEnd = new Date(y + 1, 0, 1);
        const totalDays = Math.round((yEnd - yStart) / 86400000);
        const passed = Math.floor((today0 - yStart) / 86400000) + 1;
        const leftDays = Math.max(0, totalDays - passed);
        const pct = Math.min(100, Math.max(0, (passed / totalDays) * 100));
        const mDays = new Date(y, now.getMonth() + 1, 0).getDate();
        const mPct = Math.round((now.getDate() / mDays) * 100);
        const hols = getUpcomingHols(2);
        let nextWork = "";
        for (const wd of Array.from(CN_WORK_DAYS).sort()) {
          const [wy, wm, wday] = wd.split("-").map(Number);
          const wdt = new Date(wy, wm - 1, wday);
          if (wdt >= today0) { nextWork = `${wy}-${pad2(wm)}-${pad2(wday)} (${WEEK[wdt.getDay()]})`; break; }
        }
        return `
          <div class="dm-cal-dock">
            <div class="dm-dock-h">
              <span class="dm-dock-title">📊 ${y}年已过 <b>${pct.toFixed(1)}%</b> · 剩 <b>${leftDays}</b> 天</span>
              <span class="dm-dock-pct">本月 ${mPct}%</span>
              ${switchBtn}
            </div>
            <div class="dm-dock-bar"><div class="dm-dock-fill" style="width:${pct.toFixed(1)}%"></div></div>
            <div class="dm-dock-kpis two">
              ${hols.map((h) => `<div class="dm-dock-kpi"><small>🎉 ${esc(h.name)} (${esc(h.range)})</small><b>剩 ${h.diff} 天 · 放${h.len}天</b></div>`).join("")}
            </div>
            <div class="dm-dock-foot">
              <span>${nextWork ? `📌 下次调休补班：${nextWork}` : "📌 近期无调休补班安排"}</span>
            </div>
          </div>`;
      }

      // Default: "day" — Selected Day Overview + Event Preview + Inline Quick-Add
      const parts = String(state.selDate || localTodayStr()).split("-").map(Number);
      const sy = parts[0] || now.getFullYear(), sm = parts[1] || (now.getMonth() + 1), sd = parts[2] || now.getDate();
      const meta = getCnDayMeta(sy, sm, sd);
      const dow = new Date(sy, sm - 1, sd).getDay();
      const evs = eventsOnDate(state.events, sy, sm, sd);
      const badge = meta.isOff
        ? `<em class="dm-dock-tag is-off">法定假</em>`
        : meta.isWork
        ? `<em class="dm-dock-tag is-work">补班</em>`
        : meta.subKind !== "lunar" && meta.sub
        ? `<em class="dm-dock-tag is-fest">${esc(meta.sub)}</em>`
        : "";
      const nextHol = getUpcomingHols(1)[0];
      const dayPreviewHtml = evs.length
        ? `<div class="dm-dock-evs">${evs.slice(0, 2).map((ev) => `<button type="button" class="dm-dock-ev" style="${eventAccentStyle(ev)}" data-open-id="${esc(ev.id)}">${editions?.active ? dmDisplayIcon(ev.emoji, "pin") : esc(ev.emoji || "📌")} ${esc(ev.title)}${ev.time ? ` <em>${esc(ev.time)}</em>` : ""}</button>`).join("")}</div>`
        : `<div class="dm-dock-note">当日暂无待办${nextHol ? ` · 下个法定假「<b>${esc(nextHol.name)}</b>」剩 <b>${nextHol.diff}</b> 天` : ""}</div>`;
      return `
        <div class="dm-cal-dock">
          <div class="dm-dock-h">
            <span class="dm-dock-title">${dmLine("pin")} <b>${sm}月${sd}日</b> ${WEEK[dow]} · 农历${esc(meta.lunarFull || meta.sub)}${badge}</span>
            ${evs.length ? `<span class="dm-dock-cnt">${evs.length}项</span>` : ""}
            ${switchBtn}
          </div>
          ${dayPreviewHtml}
          <form class="dm-dock-qadd" data-qadd-form="1">
            <input type="text" name="title" placeholder="+ 随手记一条到 ${sm}/${sd}，回车添加…" maxlength="48" autocomplete="off" />
            <button type="submit">添加</button>
          </form>
        </div>`;
    }

    function renderCalendarBoardHtml() {
      const t = new Date();
      const todayStr = `${t.getFullYear()}-${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}`;
      const y = state.calYear, m = state.calMonth;
      const startDow = new Date(y, m - 1, 1).getDay();
      const daysInMonth = new Date(y, m, 0).getDate();
      const prevDays = new Date(y, m - 1, 0).getDate();
      const cells = [];
      for (let i = 0; i < startDow; i++) {
        const pm = m === 1 ? 12 : m - 1, py = m === 1 ? y - 1 : y;
        cells.push({ y: py, m: pm, d: prevDays - startDow + 1 + i, out: true });
      }
      for (let d = 1; d <= daysInMonth; d++) cells.push({ y, m, d, out: false });
      while (cells.length % 7 !== 0) {
        const nm = m === 12 ? 1 : m + 1, ny = m === 12 ? y + 1 : y;
        cells.push({ y: ny, m: nm, d: cells.length - (startDow + daysInMonth) + 1, out: true });
      }

      const grid = cells.map((cell) => {
        const meta = getCnDayMeta(cell.y, cell.m, cell.d);
        const ds = meta.ds;
        const evs = eventsOnDate(state.events, cell.y, cell.m, cell.d);
        const dones = doneEventsOnDate(state.events, cell.y, cell.m, cell.d);
        const activeDots = evs.slice(0, 2).map((ev) => {
          const col = resolveColorObj(ev, null, state.cats);
          return `<span class="dm-ddot" style="background:${col.hex};color:${col.hex}"></span>`;
        }).join("");
        const doneDot = dones.length ? `<span class="dm-ddot is-done-dot" title="当日已完成 ${dones.length} 项"></span>` : "";
        const cnTag = meta.isOff
          ? `<span class="dm-cn-tag is-off">假</span>`
          : meta.isWork
          ? `<span class="dm-cn-tag is-work">班</span>`
          : "";
        const subCls = meta.subKind === "fest" ? "is-fest" : meta.subKind === "term" ? "is-term" : "";
        const tipParts = [ds, meta.lunarFull, meta.isOff ? "法定假日" : meta.isWork ? "调休补班" : "", evs.length ? `${evs.length}项待办` : "", dones.length ? `${dones.length}项已完成` : ""].filter(Boolean);
        return `<button type="button" class="dm-dcell ${cell.out ? "is-out" : ""} ${meta.isOff ? "is-off" : ""} ${meta.isWork ? "is-work" : ""} ${meta.isWknd ? "is-wknd" : ""} ${ds === todayStr ? "is-today" : ""} ${ds === state.selDate ? "is-sel" : ""}" data-cal-date="${ds}" title="${esc(tipParts.join(" · "))}">${cnTag}<span class="dm-dnum">${cell.d}</span><span class="dm-dsub ${subCls}">${esc(meta.sub)}</span><span class="dm-ddots">${activeDots}${doneDot}</span></button>`;
      }).join("");

      const upcoming = filteredEvents(true);
      const upHtml = upcoming.length
        ? upcoming.map(({ ev, c }) => {
            const col = resolveColorObj(ev, c, state.cats);
            const urgencyCls = c.isDue ? "is-due" : c.absDays <= 3 ? "is-soon" : c.absDays <= 7 ? "is-near" : "is-calm";
            const pillHtml = c.isToday
              ? `<b class="dm-up-num">今天</b><small>到期</small>`
              : c.isPast
              ? `<small>逾期</small><b class="dm-up-num">${c.absDays}</b><small>天</small>`
              : `<small>剩</small><b class="dm-up-num">${c.absDays}</b><small>天</small>`;
            return `
              <div class="dm-up-item ${c.isDue ? "is-due" : ""}" style="${eventAccentStyle(ev)}" data-open-id="${esc(ev.id)}">
                <div class="dm-up-ic" style="background:${col.grad}">${dmDisplayIcon(ev.emoji, "calendar")}</div>
                <div class="dm-up-mid">
                  <div class="dm-up-title">${esc(ev.title)}${ev.time ? `<span>${esc(ev.time)}</span>` : ""}${c.isDue ? `<span class="dm-due-tag">置顶</span>` : ""}</div>
                  <div class="dm-up-desc">${esc(ev.desc || `${c.targetStr} ${c.weekStr}`)}</div>
                </div>
                <span class="dm-up-pill ${urgencyCls}" style="border-color:${col.hex}66">${pillHtml}</span>
                <button type="button" class="dm-chk-btn" data-ev-done="${esc(ev.id)}" title="标记已完成（存至日历保留半年）">${dmLine("check")}</button>
              </div>`;
          }).join("")
        : `<div class="dm-empty" style="padding:10px">暂无待办事件，点下方「新建事件」添加</div>`;

      const w = state.weather?.current;
      const wCity = state.weather?.city || resolveCity();
      const wUpd = state.weather?.updatedAt ? String(state.weather.updatedAt).slice(11, 16) : "";
      const hiLo = w && w.high != null && w.low != null ? `${Math.round(w.low)}°/${Math.round(w.high)}°` : "";
      const aqiTxt = w ? (w.aqiLabel ? `${w.aqiLabel}${w.aqi != null ? ` ${w.aqi}` : ""}` : (w.aqi != null ? `AQI ${w.aqi}` : "--")) : "--";
      const weatherHtml = `
        <div class="dm-weather-box">
          <div class="dm-weather-top">
            <div class="dm-weather-left">
              <div class="dm-weather-ic">${dmWeather(w ? weatherEmoji(w.icon, w.text) : "🌤")}</div>
              <div class="dm-weather-txt">${esc(w ? w.text : "加载中")}</div>
              <div class="dm-weather-temp">${w && w.temp != null ? `${Math.round(w.temp)}°C` : "--"}</div>
            </div>
            <div class="dm-weather-meta">
              <div>${esc(wCity)}${hiLo ? ` · ${hiLo}` : ""}</div>
              <div>空气：${esc(aqiTxt)}</div>
              <div>湿度：${w && w.humidity != null ? `${w.humidity}%` : "--"}</div>
              <div>风向：${esc(w && w.windDir ? w.windDir : "--")}</div>
            </div>
          </div>
          <div class="dm-weather-foot">
            <span>${wUpd ? `${wUpd} 实时` : "自动更新"}</span>
            <button type="button" class="dm-weather-ref" data-act="refresh-weather" title="立即刷新天气">${dmLine("refresh")} 刷新</button>
          </div>
        </div>`;

      const todayMeta = getCnDayMeta(t.getFullYear(), t.getMonth() + 1, t.getDate());
      const todayBadge = todayMeta.isOff ? " · 休" : todayMeta.isWork ? " · 班" : "";
      const calBlockHtml = `
        <div class="dm-cal-block">
          <div class="dm-cal-top">
            <span class="dm-cal-label">${y}年 ${m}月</span>
            <div class="dm-cal-nav">
              <button type="button" class="dm-ibtn" data-cal-nav="-1" title="上个月">${dmLine("left")}</button>
              <button type="button" class="dm-ibtn" data-cal-nav="0" title="回到今天" style="width:auto;padding:0 7px;font-size:11px">今</button>
              <button type="button" class="dm-ibtn" data-cal-nav="1" title="下个月">${dmLine("right")}</button>
            </div>
          </div>
          <div class="dm-cal-wk"><span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span></div>
          <div class="dm-cal-grid">${grid}</div>
        </div>`;
      const upBlockHtml = `
        <div class="dm-up-wrap">
          <div class="dm-sec-h">
            <span>即将到来的事件 <em class="dm-sec-cnt">${upcoming.length}</em></span>
            <button type="button" class="dm-sec-link" data-view="timeline">查看全部 ›</button>
          </div>
          <div class="dm-up-list">${upHtml}</div>
        </div>`;
      const compactWeatherHtml = `
        <div class="dm-mini-weather">
          <span class="dm-mw-ic">${dmWeather(w ? weatherEmoji(w.icon, w.text) : "🌤")}</span>
          <span class="dm-mw-temp">${w && w.temp != null ? `${Math.round(w.temp)}°` : "--"}</span>
          <span class="dm-mw-meta">${esc(wCity)} · ${esc(w ? w.text : "加载中")}${hiLo ? ` ${hiLo}` : ""}${aqiTxt !== "--" ? ` · ${esc(aqiTxt)}` : ""}</span>
          <button type="button" class="dm-weather-ref" data-act="refresh-weather" title="立即刷新天气">${dmLine("refresh")}</button>
        </div>`;

      const calDockHtml = renderCalDockHtml();
      if (editions?.active) {
        return editions.board({ t, todayMeta, todayBadge, calBlockHtml, calDockHtml, upcoming, wCity,
          weatherSymbol: dmWeather(w ? weatherEmoji(w.icon, w.text) : "🌤"), weatherHtml });
      }

      if (state.layout === "split") {
        return `
          <div class="dm-board is-layout-split">
            <div class="dm-top-banner">
              <div class="dm-tb-left">
                <div class="dm-tb-day"><span>${t.getDate()}</span><em>日</em></div>
                <div class="dm-tb-info">
                  <div class="dm-tb-wk">${WEEK[t.getDay()]} · ${t.getMonth() + 1}月${todayBadge}${todayMeta.lunarFull ? ` · 农历${esc(todayMeta.lunarFull)}` : ""}</div>
                  <div class="dm-tb-quote" title="${esc(state.quote)}">“${esc(state.quote.slice(0, 26))}”</div>
                </div>
              </div>
              ${compactWeatherHtml}
            </div>
            <div class="dm-split-cols">
              <div class="dm-split-left">${calBlockHtml}${calDockHtml}</div>
              <div class="dm-split-right">${upBlockHtml}</div>
            </div>
          </div>`;
      }

      if (state.layout === "side") {
        return `
          <div class="dm-board is-layout-side">
            <div class="dm-side-left">
              <div class="dm-side-head">
                <div class="dm-tb-day is-sm"><span>${t.getDate()}</span><em>日</em></div>
                <div class="dm-tb-info">
                  <div class="dm-tb-wk">${WEEK[t.getDay()]} · ${t.getMonth() + 1}月${todayBadge}</div>
                  <div class="dm-tb-quote">${todayMeta.lunarFull ? `农历${esc(todayMeta.lunarFull)}` : ""}${w && w.temp != null ? ` · ${dmWeather(weatherEmoji(w.icon, w.text))} ${Math.round(w.temp)}° ${esc(wCity)}` : ""}</div>
                </div>
                <button type="button" class="dm-weather-ref" data-act="refresh-weather" title="刷新天气">${dmLine("refresh")}</button>
              </div>
              ${calBlockHtml}
              ${calDockHtml}
            </div>
            <div class="dm-side-right">${upBlockHtml}</div>
          </div>`;
      }

      return `
        <div class="dm-board is-layout-classic">
          <div class="dm-hero-col">
            <div>
              <div class="dm-bigday-row"><span class="dm-bigday">${t.getDate()}</span><span class="dm-bigday-unit">日</span></div>
              <div class="dm-hero-week">${WEEK[t.getDay()]}<span>${t.getMonth() + 1}月${todayBadge}</span></div>
              ${todayMeta.lunarFull ? `<div class="dm-hero-lunar">农历 ${esc(todayMeta.lunarFull)}${todayMeta.subKind !== "lunar" ? ` · ${esc(todayMeta.sub)}` : ""}</div>` : ""}
              <div class="dm-hero-quote">“${esc(state.quote.slice(0, 32))}”</div>
            </div>
            ${weatherHtml}
          </div>
          <div class="dm-right-col">
            ${calBlockHtml}
            ${upBlockHtml}
          </div>
        </div>`;
    }

    function renderCatsHtml() {
      const dueCount = activeEnriched().filter(({ c }) => c.isDue).length;
      const doneCount = doneEnriched().length;
      const built = [
        { id: "all", label: "全部" },
        ...(dueCount ? [{ id: "due", label: `🔥已到期(${dueCount})` }] : []),
        { id: "7d", label: "7天" },
        { id: "30d", label: "30天" },
        { id: "pinned", label: "★置顶" },
        { id: "done", label: `✓已完成(${doneCount})` },
      ];
      const catPills = state.cats.map((cat) => {
        const col = COLOR_MAP[cat.color] || COLOR_MAP.blue;
        const del = !cat.builtin ? `<span class="dm-cat-del" data-del-cat="${esc(cat.id)}" title="删除分类">×</span>` : "";
        return `<button type="button" class="dm-cat ${state.filter === cat.id ? "active" : ""}" data-filter="${esc(cat.id)}"><span class="dm-cat-dot" style="background:${col.hex}"></span>${esc(cat.name)}${del}</button>`;
      }).join("");
      return built.map((b) => `<button type="button" class="dm-cat ${state.filter === b.id ? "active" : ""}" data-filter="${b.id}">${b.label}</button>`).join("") +
        catPills +
        `<button type="button" class="dm-cat" data-act="add-cat">+分类</button>`;
    }

    function renderTimelineHtml() {
      const isHistory = state.filter === "done";
      const list = filteredEvents();
      const histBanner = isHistory
        ? `<div class="dm-hist-note"><span>🗂 已完成历史（保存半年，也可直接在日历点击对应日期回顾）</span><button type="button" class="dm-mini-act" data-filter="all">返回待办</button></div>`
        : "";
      const rows = list.length
        ? `<div class="dm-tl">${list.map(({ ev, c }) => {
            const col = resolveColorObj(ev, c, state.cats);
            if (isHistory) {
              return `
                <div class="dm-tl-row is-done" style="${eventAccentStyle(ev)}" data-open-id="${esc(ev.id)}">
                  <span class="dm-tl-node" style="background:#10b981;color:#10b981"></span>
                  <div class="dm-tl-time" style="background:linear-gradient(135deg,#10b981,#059669)">
                    <span class="dm-tl-time-top">已完成</span>
                    <span class="dm-tl-time-val">${esc(c.shortVal)}</span>
                  </div>
                  <div class="dm-tl-card">
                    <div class="dm-tl-ic" style="background:${col.grad}">${dmDisplayIcon(ev.emoji, "calendar")}</div>
                    <div class="dm-tl-mid">
                      <div class="dm-tl-title">${esc(ev.title)}</div>
                      <div class="dm-tl-desc">完成于 ${fmtDoneTime(ev.completedAt)} · ${fmtHistoryRemain(ev.completedAt)}</div>
                      <div class="dm-tl-date">${dmLine("calendar")} 原定 ${esc(c.dotDate)}</div>
                    </div>
                    <div class="dm-tl-right" style="gap:5px">
                      <button type="button" class="dm-mini-act ok" data-ev-undone="${esc(ev.id)}">↩ 恢复</button>
                      <button type="button" class="dm-mini-act danger" data-ev-del="${esc(ev.id)}">删除</button>
                    </div>
                  </div>
                </div>`;
            }
            return `
              <div class="dm-tl-row ${c.isDue ? "is-due" : ""}" style="${eventAccentStyle(ev)}" data-open-id="${esc(ev.id)}">
                <span class="dm-tl-node" style="background:${c.isDue ? "#fb923c" : col.hex};color:${c.isDue ? "#fb923c" : col.hex}"></span>
                <div class="dm-tl-time" style="background:${c.isDue ? "linear-gradient(135deg,#fb923c,#f43f5e)" : col.grad}">
                  <span class="dm-tl-time-top">${esc(c.shortTop)}</span>
                  <span class="dm-tl-time-val">${esc(c.shortVal)}</span>
                </div>
                <div class="dm-tl-card">
                  <div class="dm-tl-ic" style="background:${col.grad}">${dmDisplayIcon(ev.emoji, "calendar")}</div>
                  <div class="dm-tl-mid">
                    <div class="dm-tl-title">${esc(ev.title)}${c.isDue ? `<span class="dm-due-tag">🔥 已到期</span>` : ev.pinned ? `<span class="dm-pin-tag">★ 置顶</span>` : ""}</div>
                    <div class="dm-tl-desc${!standalone && !ev.desc ? " dm-fallback-date" : ""}">${esc(ev.desc || `${c.targetStr} ${c.weekStr}`)}</div>
                    <div class="dm-tl-date">${dmLine("calendar")} ${esc(c.dotDate)}${!standalone && !ev.desc ? `<span class="dm-inline-week"> ${esc(c.weekStr)}</span>` : ""}${c.repeatBadge ? ` · ${esc(c.repeatBadge)}` : ""}</div>
                  </div>
                  <div class="dm-tl-right">
                    <span class="dm-tl-lbl">${c.rel}</span>
                    <div class="dm-tl-num ${c.isDue ? "is-due" : c.absDays <= 3 ? "is-soon" : c.absDays <= 7 ? "is-near" : "is-calm"}">${c.isToday ? "今天" : `${c.absDays}<small>天</small>`}</div>
                    <div class="dm-tl-bar"><div class="dm-tl-fill" style="width:${c.pct}%;background:${c.isDue ? "linear-gradient(135deg,#fb923c,#f43f5e)" : col.grad}"></div></div>
                  </div>
                  <button type="button" class="dm-chk-btn" data-ev-done="${esc(ev.id)}" title="标记已完成">${dmLine("check")}</button>
                </div>
              </div>`;
          }).join("")}</div>`
        : `<div class="dm-empty">${isHistory ? "近半年内暂无已完成记录" : "当前分类下暂无待办事件，直接在下方输入添加"}</div>`;

      const motto = isHistory ? "" : `<div class="dm-tl-motto">✦ 每一个截止日期，都是成长的刻度<small>到期未勾选完成的事件会自动置顶提醒</small></div>`;
      const timeline = standalone
        ? `<div class="dm-tl-scroll" role="region" aria-label="事件列表" tabindex="0" data-timeline-key="${esc(JSON.stringify([state.filter, state.query]))}">${rows}${motto}</div>`
        : rows + motto;
      return `
        <div class="dm-cats">${renderCatsHtml()}</div>
        ${histBanner}
        ${timeline}
        ${!isHistory ? `
        <form class="dm-qadd" data-qadd-form="1">
          <span style="opacity:.7">${dmLine("plus")}</span>
          <input type="text" name="title" placeholder="${standalone ? "添加新事件（回车快速创建到当前选中日期）…" : "输入事件，回车添加"}" aria-label="快速添加到当前选中日期" maxlength="28" />
          <button type="button" class="dm-ibtn" data-act="add" title="详细新建" style="width:22px;height:22px;font-size:11px">${dmLine("pencil")}</button>
        </form>` : ""}`;
    }

    function renderSquareCardHtml() {
      const list = filteredEvents(true);
      if (!list.length) {
        return `<div class="dm-sq"><span class="dm-sq-tag" style="background:linear-gradient(135deg,#4fa8ff,#6b63ff)">Days Matter</span><div class="dm-sq-num" data-act="add">+</div><div style="font-size:12px;color:var(--g-muted)">当前无待办事件，点击添加</div></div>`;
      }
      if (state.cardIdx >= list.length) state.cardIdx = 0;
      const { ev, c } = list[state.cardIdx];
      const col = resolveColorObj(ev, c, state.cats);
      const dots = list.slice(0, 8).map((_, i) => `<button type="button" class="dm-dot ${i === state.cardIdx ? "active" : ""}" data-card-idx="${i}"></button>`).join("");
      const tagBg = c.isDue ? "linear-gradient(135deg,#fb923c,#f43f5e)" : col.grad;
      const numTxt = c.isToday ? "今天" : c.absDays;
      const subTxt = c.isToday
        ? `⏰ 今天到期 · ${c.targetStr} ${c.weekStr}`
        : c.isPast
        ? `⏰ 已逾期 ${c.absDays} 天（未完成已置顶）· ${c.targetStr}`
        : `天 · ${c.targetStr} ${c.weekStr}`;
      return `
        <div class="dm-sq" style="${eventAccentStyle(ev)}">
          <span class="dm-sq-tag" style="background:${tagBg}">${dmDisplayIcon(ev.emoji, "calendar")} ${esc(ev.title)} · ${c.isDue ? "🔥 " : ""}${c.rel}</span>
          <div class="dm-sq-num" data-open-id="${esc(ev.id)}" title="点击查看/编辑">${numTxt}</div>
          <div style="font-size:12.5px;color:var(--g-sub);font-family:var(--g-num)">${subTxt}</div>
          ${ev.desc ? `<div style="font-size:11.5px;color:var(--g-muted)">${esc(ev.desc)}</div>` : ""}
          <div class="dm-sq-actions">
            <button type="button" class="dm-btn success" data-ev-done="${esc(ev.id)}" style="padding:5px 14px;border-radius:99px">${dmLine("check")} 标记已完成</button>
            <button type="button" class="dm-btn" data-open-id="${esc(ev.id)}" style="padding:5px 12px;border-radius:99px">详情 / 编辑</button>
          </div>
          <div class="dm-dots">${dots}</div>
        </div>`;
    }

    function renderModalHtml() {
      const m = currentModal();
      if (!m) return "";
      const hasBack = state.modalStack.length > 1;
      const closeLbl = hasBack ? "← 返回" : "关闭";
      const closeIcon = dmLine(hasBack ? "left" : "close");
      const dialogLabels = { day: "日历详情", flip: "事件详情", edit: m.ev?.id ? "编辑事件" : "新建事件", cat: "分类管理", settings: "外观与挂件设置", continue: "已保存日程" };
      const label = dialogLabels[m.type] || "日历挂件";
      const dialogAttrs = `role="dialog" aria-modal="true" aria-label="${label}" data-dm-modal="${m.type}"`;
      const contentAttrs = `class="dm-sheet-b" tabindex="0" role="region" aria-label="${label}内容"`;
      const head = (icon, title, sub, background, closeAction = 'data-modal-close="1"') => `
        <div class="dm-sheet-h" style="background:${background}">
          <span class="dm-sheet-badge">${dmLine(icon)}</span>
          <div class="dm-sheet-heading"><b>${title}</b><small>${sub}</small></div>
          <button type="button" class="dm-sheet-x" ${closeAction} title="${m.type === "continue" ? "回到今天" : closeLbl}">${closeIcon}</button>
        </div>`;
      if (m.type === "day") {
        const [cy, cm, cd] = String(m.date || state.selDate).split("-").map(Number);
        const meta = getCnDayMeta(cy, cm, cd);
        const activeList = eventsOnDate(state.events, cy, cm, cd);
        const doneList = doneEventsOnDate(state.events, cy, cm, cd);
        const tag = meta.isOff ? " · 法定假日" : meta.isWork ? " · 调休补班" : "";
        const actHtml = activeList.length
          ? `<div class="dm-day-sec">📌 待办事件 (${activeList.length})</div>` + activeList.map((ev) => {
              return `<div class="dm-day-row" style="${eventAccentStyle(ev)}">
                <span class="dm-cat-dot" style="background:var(--dm-event-accent);width:8px;height:8px;flex-shrink:0"></span>
                <div class="dm-day-mid" data-open-id="${esc(ev.id)}">
                  <div class="dm-day-title">${editions?.active ? dmDisplayIcon(ev.emoji, "pin") : esc(ev.emoji || "📌")} ${esc(ev.title)}${ev.time ? ` ${esc(ev.time)}` : ""}</div>
                  ${ev.desc ? `<div class="dm-day-sub">${esc(ev.desc)}</div>` : ""}
                </div>
                <button type="button" class="dm-chk-btn" data-ev-done="${esc(ev.id)}" title="标记已完成">${dmLine("check")}</button>
              </div>`;
            }).join("")
          : "";
        const doneHtml = doneList.length
          ? `<div class="dm-day-sec">✓ 已完成历史回顾 (${doneList.length} · 保留半年)</div>` + doneList.map((ev) => `
              <div class="dm-day-row is-done">
                <span class="dm-cat-dot" style="background:#10b981;width:8px;height:8px;flex-shrink:0"></span>
                <div class="dm-day-mid" data-open-id="${esc(ev.id)}">
                  <div class="dm-day-title">${editions?.active ? dmDisplayIcon(ev.emoji, "calendar") + " " : ""}${esc(ev.title)}</div>
                  <div class="dm-day-sub">${ev.desc ? `${esc(ev.desc)} · ` : ""}完成于 ${fmtDoneTime(ev.completedAt)}</div>
                </div>
                <button type="button" class="dm-mini-act ok" data-ev-undone="${esc(ev.id)}">↩ 恢复</button>
              </div>`).join("")
          : "";
        return `
          <div class="dm-sheet-mask" data-mask="1">
            <div class="dm-sheet" ${dialogAttrs}>
              ${head("calendar", `${esc(m.date)} ${WEEK[new Date(cy, cm - 1, cd).getDay()]}${tag}`, "当日事件与历史记录", "linear-gradient(135deg,#4fa8ff,#6b63ff)")}
              <div ${contentAttrs}>
                <div style="font-size:11px;opacity:.75">农历 ${esc(meta.lunarFull || "--")}${meta.subKind !== "lunar" ? ` · ${esc(meta.sub)}` : ""}</div>
                ${actHtml}
                ${doneHtml}
                ${!activeList.length && !doneList.length ? `<div class="dm-empty" style="padding:10px">当日暂无记录</div>` : ""}
              </div>
              <div class="dm-sheet-f">
                <button type="button" class="dm-btn" data-modal-close="1">${closeLbl}</button>
                <button type="button" class="dm-btn primary" data-add-on-date="${esc(m.date)}">＋ 在此日新建</button>
              </div>
            </div>
          </div>`;
      }
      if (m.type === "flip") {
        const ev = state.events.find((x) => x.id === m.id);
        if (!ev) { popModal(); return renderModalHtml(); }
        const c = calcEvent(ev), col = resolveColorObj(ev, c, state.cats);
        return `
          <div class="dm-sheet-mask" data-mask="1">
            <div class="dm-sheet" ${dialogAttrs} style="${eventAccentStyle(ev)}">
              ${head("clock", `${dmDisplayIcon(ev.emoji, "pin")} ${esc(ev.title)}`, "倒计时与事件记录", col.grad)}
              <div ${contentAttrs} style="align-items:center;text-align:center;padding:18px 14px 14px">
                <div style="font-size:11.5px;opacity:.75">${c.rel}</div>
                <div class="dm-sq-num" style="font-size:56px">${c.isToday ? "今天" : c.absDays}</div>
                <div style="font-size:12px;opacity:.8;font-family:var(--g-num)">${esc(c.targetStr)} ${esc(c.weekStr)}${ev.time ? ` ${esc(ev.time)}` : ""}</div>
                ${ev.desc ? `<div style="font-size:11.5px;opacity:.72;margin-top:2px">${esc(ev.desc)}</div>` : ""}
              </div>
              <div class="dm-sheet-f">
                ${ev.completed
                  ? `<button type="button" class="dm-btn success" data-ev-undone="${esc(ev.id)}">↩ 恢复为未完成</button>`
                  : `<button type="button" class="dm-btn success" data-ev-done="${esc(ev.id)}">${dmLine("check")} 标记已完成</button>`}
                ${!ev.completed ? `<button type="button" class="dm-btn" data-ev-pin="${esc(ev.id)}">${ev.pinned ? "★ 已置顶" : "☆ 置顶"}</button>` : ""}
                <button type="button" class="dm-btn" data-ev-edit="${esc(ev.id)}">编辑</button>
                <button type="button" class="dm-btn danger" data-ev-del="${esc(ev.id)}">删除</button>
              </div>
            </div>
          </div>`;
      }
      if (m.type === "edit") {
        const defaultCat = state.cats.some((c) => c.id === state.filter) ? state.filter : "work";
        const defaultIc = guessEventIcon("", defaultCat, state.cats);
        const ev = m.ev || { id: "", title: "", desc: "", time: "", emoji: defaultIc, date: m.date || state.selDate, cat: defaultCat, repeat: "none", color: "", pinned: false, remind: true };
        const curCol = resolveColorObj(ev, null, state.cats);
        const catOpts = state.cats.map((c) => `<option value="${esc(c.id)}" ${ev.cat === c.id ? "selected" : ""}>${esc(c.icon ? `${c.icon} ${c.name}` : c.name)}</option>`).join("");
        const dots = `<button type="button" class="dm-btn" style="padding:2px 8px;font-size:11px;${!ev.color ? "border-color:var(--g-accent);color:var(--g-accent)" : ""}" data-pick-color="">随分类</button>` +
          PALETTE.map((p) => `<button type="button" class="dm-cbtn ${ev.color === p.id ? "active" : ""}" style="background:${p.hex}" data-pick-color="${p.id}" title="${p.name}"></button>`).join("");
        return `
          <div class="dm-sheet-mask" data-mask="1">
            <div class="dm-sheet" ${dialogAttrs}>
              ${head("pencil", label, ev.id ? "更新已有日程" : "记下一个值得等的日子", "linear-gradient(135deg,#4fa8ff,#7a6cff)")}
              <form class="dm-sheet-form" data-ev-form="1" data-icon-manual="${ev.id ? "1" : "0"}">
                <div ${contentAttrs}>
                  <input type="hidden" name="id" value="${esc(ev.id)}" />
                  <input type="hidden" name="color" value="${esc(ev.color || "")}" />
                  <div class="dm-f"><label>事件名称</label><input type="text" name="title" value="${esc(ev.title)}" maxlength="28" placeholder="如：产品评审 / 妈妈生日 / 体检" required /></div>
                  <div class="dm-f"><label>备注说明（可选）</label><input type="text" name="desc" value="${esc(ev.desc || "")}" maxlength="48" placeholder="如：讨论项目进度与下一步计划" /></div>
                  <div class="dm-f2">
                    <div class="dm-f"><label>目标日期</label><input type="date" name="date" value="${esc(ev.date)}" required /></div>
                    <div class="dm-f"><label>时间（可选）</label><input type="time" name="time" value="${esc(ev.time || "")}" /></div>
                  </div>
                  <div class="dm-f2">
                    <div class="dm-f"><label>分类</label><select name="cat">${catOpts}</select></div>
                    <div class="dm-f"><label>重复周期</label><select name="repeat"><option value="none" ${!ev.repeat || ev.repeat === "none" ? "selected" : ""}>单次</option><option value="weekly" ${ev.repeat === "weekly" ? "selected" : ""}>每周重复</option><option value="monthly" ${ev.repeat === "monthly" ? "selected" : ""}>每月重复</option><option value="yearly" ${ev.repeat === "yearly" ? "selected" : ""}>每年重复（公历）</option><option value="lunar-yearly" ${ev.repeat === "lunar-yearly" ? "selected" : ""}>每年重复（农历）</option></select></div>
                  </div>
                  <div class="dm-rep-hint" data-lunar-hint="1">${ev.repeat === "lunar-yearly" ? (() => { const p = String(ev.date || "").split("-").map(Number); const lp = p.length === 3 ? getLunarParts(p[0], p[1], p[2]) : null; return lp && lp.full ? `🌙 农历重复基准：每年农历 ${esc(lp.full)}` : ""; })() : ""}</div>
                  <div class="dm-f"><label>事件图标（点选或右侧自定义）</label>${renderIconStudioHtml(ev.emoji || defaultIc, curCol.grad, "emoji")}</div>
                  <div class="dm-f"><label>颜色区分</label><div class="dm-palette">${dots}</div></div>
                  <div style="display:flex;gap:14px;font-size:11.5px">
                    <label><input type="checkbox" name="pinned" ${ev.pinned ? "checked" : ""} /> 置顶</label>
                    <label><input type="checkbox" name="remind" ${ev.remind !== false ? "checked" : ""} /> 到期提醒</label>
                  </div>
                </div>
                <div class="dm-sheet-f">
                  <button type="button" class="dm-btn" data-modal-close="1">${hasBack ? "← 返回" : "取消"}</button>
                  <button type="submit" class="dm-btn primary">保存</button>
                </div>
              </form>
            </div>
          </div>`;
      }
      if (m.type === "cat") {
        const dots = PALETTE.map((p, i) => `<button type="button" class="dm-cbtn ${i === 0 ? "active" : ""}" style="background:${p.hex}" data-pick-color="${p.id}" title="${p.name}"></button>`).join("");
        const customList = state.cats.filter((c) => !c.builtin);
        const existingHtml = customList.length
          ? `<div class="dm-f"><label>已有自定义分类（点击 × 删除）</label><div style="display:flex;gap:5px;flex-wrap:wrap">${customList.map((c) => `<span class="dm-cat"><span class="dm-cat-dot" style="background:${(COLOR_MAP[c.color] || COLOR_MAP.blue).hex}"></span>${esc(c.icon || "")} ${esc(c.name)}<span class="dm-cat-del" data-del-cat="${esc(c.id)}">×</span></span>`).join("")}</div></div>`
          : "";
        return `
          <div class="dm-sheet-mask" data-mask="1">
            <div class="dm-sheet" ${dialogAttrs}>
              ${head("tag", label, "管理默认图标和颜色", "linear-gradient(135deg,#2dd4bf,#38bdf8)")}
              <form class="dm-sheet-form" data-cat-form="1">
                <div ${contentAttrs}>
                  <input type="hidden" name="color" value="blue" />
                  ${existingHtml}
                  <div class="dm-f"><label>新建分类名称</label><input type="text" name="name" maxlength="10" placeholder="如：旅行 / 考试 / 健身" required /></div>
                  <div class="dm-f"><label>分类默认图标</label>${renderIconStudioHtml("🎯", COLOR_MAP.blue.grad, "icon")}</div>
                  <div class="dm-f"><label>分类默认颜色</label><div class="dm-palette">${dots}</div></div>
                </div>
                <div class="dm-sheet-f">
                  <button type="button" class="dm-btn" data-modal-close="1">${closeLbl}</button>
                  <button type="submit" class="dm-btn primary">添加分类</button>
                </div>
              </form>
            </div>
          </div>`;
      }
      if (m.type === "settings") {
        const d = state.desk || {};
        const op = Math.round((d.daysOpacity ?? 0.96) * 100);
        const bgA = Math.round(state.bgAlpha * 100);
        const scrimA = Math.round(state.bgOverlayAlpha * 100);
        const scalePct = Math.round(state.scale * 100);
        const bgSrc = resolveBgImageSrc();
        const layoutBtns = LAYOUTS.map((l) => `<button type="button" class="dm-set-pill ${state.layout === l.id ? "active" : ""}" data-dm-layout="${l.id}">${l.label}</button>`).join("");
        const dockBtns = CAL_DOCKS.map((dk) => `<button type="button" class="dm-set-pill ${state.calDock === dk.id ? "active" : ""}" data-dm-dock="${dk.id}">${dk.label}</button>`).join("");
        const themeBtns = THEMES.map((t) => `<button type="button" class="dm-set-pill ${state.theme === t.id ? "active" : ""}" data-dm-theme="${t.id}">${t.label}</button>`).join("");
        const fontBtns = FONTS.map((f) => `<button type="button" class="dm-set-pill ${state.font === f.id ? "active" : ""}" data-dm-font="${f.id}" aria-pressed="${state.font === f.id}" style="font-family:${esc(f.stack)}">${f.label}</button>`).join("");
        const textBtns = TEXT_SWATCHES.map((s) => s.val
          ? `<button type="button" class="dm-swatch ${state.textColor.toLowerCase() === s.val ? "active" : ""}" style="background:${s.val}" data-dm-tcolor="${s.val}" title="${s.label}"></button>`
          : `<button type="button" class="dm-set-pill ${!state.textColor ? "active" : ""}" data-dm-tcolor="" style="padding:2px 7px;font-size:10.5px">随主题</button>`
        ).join("") + `<input type="color" value="${state.textColor || "#ffffff"}" data-dm-tcolor-pick="1" title="自定义文字颜色" style="width:24px;height:22px;padding:0;border:none;background:transparent;cursor:pointer" />`;
        return `
          <div class="dm-sheet-mask is-settings" data-mask="1">
            <div class="dm-sheet" ${dialogAttrs}>
              ${head("settings", label, "主题、挂件与提醒选项", "linear-gradient(135deg,#475569,#334155)")}
              <div ${contentAttrs}>
                <div class="dm-f"><label>日历页布局（双区平分 / 长清单可一次显示 7~9 条事件）</label><div class="dm-set-grid">${layoutBtns}</div></div>
                <div class="dm-f"><label>日历下方拓展卡（填补双区/长清单左侧留白）</label><div class="dm-set-grid">${dockBtns}</div></div>
                <div class="dm-f"><label>主题风格</label><div class="dm-set-grid">${themeBtns}</div></div>
                <div class="dm-f"><label>字体选择（整个日历挂件）</label><div class="dm-set-grid">${fontBtns}</div></div>
                <div class="dm-f"><label>文字颜色（搭配背景图手动可调）</label><div class="dm-swatch-row">${textBtns}</div></div>
                <div class="dm-f">
                  <label>自定义背景图（本地上传或图片 URL）</label>
                  ${bgSrc ? `<div class="dm-bg-prev"><span class="dm-bg-thumb" style="background-image:url('${esc(bgSrc)}')"></span><span style="flex:1;font-size:11px;opacity:.8">已启用自定义背景图</span><button type="button" class="dm-mini-act danger" data-bg-clear="1">清除</button></div>` : ""}
                  <div style="display:flex;gap:6px;align-items:center">
                    <label class="dm-btn" style="margin:0;cursor:pointer;display:inline-flex;align-items:center;gap:4px;font-size:11px;padding:4px 9px">🖼 上传本地图片<input type="file" accept="image/*" data-bg-file="1" style="display:none" /></label>
                    <input type="text" data-bg-url-inp="1" value="${state.bgImage.startsWith("http") ? esc(state.bgImage) : ""}" placeholder="或粘贴 https:// 图片网址" style="flex:1;padding:4px 8px;font-size:11px" />
                    <button type="button" class="dm-btn" data-bg-url-apply="1" style="padding:4px 8px;font-size:11px">应用</button>
                  </div>
                </div>
                ${bgSrc && !standalone ? `
                <div class="dm-f"><label>背景图遮罩深浅（提升文字对比度）</label>
                  <div style="display:flex;gap:6px">
                    <button type="button" class="dm-set-pill ${state.bgOverlay === "dark" ? "active" : ""}" data-bg-shade="dark">🌙 暗色遮罩（配浅字）</button>
                    <button type="button" class="dm-set-pill ${state.bgOverlay === "light" ? "active" : ""}" data-bg-shade="light">☀️ 亮色遮罩（配深字）</button>
                  </div>
                </div>
                <div class="dm-f2">
                  <div class="dm-f"><label>遮罩浓度：<span id="dmScrimVal">${scrimA}%</span></label><input type="range" min="0" max="0.92" step="0.04" value="${state.bgOverlayAlpha}" data-bg-scrim-a="1" /></div>
                </div>` : ""}
                ${bgSrc ? `<div class="dm-f"><label>背景模糊：<span id="dmBlurVal">${state.bgBlur}px</span></label><input type="range" min="0" max="16" step="1" value="${state.bgBlur}" data-bg-blur="1" /></div>` : ""}
                <div class="dm-f2">
                  <div class="dm-f"><label>背景透明度：<span id="dmBgAVal">${bgA}%</span></label><input type="range" min="0.15" max="1" step="0.05" value="${state.bgAlpha}" data-bg-alpha="1" /></div>
                  ${IS_DESKTOP ? `<div class="dm-f"><label>整体不透明：<span id="dmOpVal">${op}%</span></label><input type="range" min="0.4" max="1" step="0.05" value="${d.daysOpacity ?? 0.96}" data-desk-op="1" /></div>` : `<div></div>`}
                </div>
                ${IS_DESKTOP ? `
                <div class="dm-f">
                  <label>窗口等比缩放：<span id="dmScaleVal">${scalePct}%</span>（也可拖动右下角自由缩放）</label>
                  <div style="display:flex;gap:6px;align-items:center">
                    <input type="range" min="0.75" max="1.5" step="0.05" value="${state.scale}" data-desk-scale="1" style="flex:1" />
                    <button type="button" class="dm-mini-act" data-scale-reset="1">重置 100%</button>
                  </div>
                </div>
                <div class="dm-f"><label>桌面吸附位置（拖顶栏贴边也可自动磁吸）</label><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:5px">
                  <button type="button" class="dm-set-pill ${d.daysSnap === "top-right" ? "active" : ""}" data-desk-snap="top-right">右上角</button>
                  <button type="button" class="dm-set-pill ${d.daysSnap === "bottom-right" ? "active" : ""}" data-desk-snap="bottom-right">右下角</button>
                  <button type="button" class="dm-set-pill ${d.daysSnap === "top-left" ? "active" : ""}" data-desk-snap="top-left">左上角</button>
                  <button type="button" class="dm-set-pill ${d.daysSnap === "bottom-left" ? "active" : ""}" data-desk-snap="bottom-left">左下角</button>
                </div></div>
                <div class="dm-f"><label>桌面层级</label><div style="display:flex;gap:6px"><button type="button" class="dm-set-pill ${d.daysDesktopLayer !== false ? "active" : ""}" data-desk-layer="1">桌面常驻层（不挡软件/抗Win+D）</button><button type="button" class="dm-set-pill ${d.daysDesktopLayer === false ? "active" : ""}" data-desk-layer="0">始终置顶</button></div></div>` : ""}
                <div class="dm-f">
                  <label>自动同步与准点提醒</label>
                  <div class="dm-set-grid">
                    <button type="button" class="dm-set-pill ${state.autoSync ? "active" : ""}" data-dm-autosync="1">${state.autoSync ? "☁️ 自动云同步：开" : "☁️ 自动云同步：关"}</button>
                    <button type="button" class="dm-set-pill ${state.alertSound ? "active" : ""}" data-dm-sound="1">${state.alertSound ? "🔔 提醒提示音：开" : "🔕 提醒提示音：关"}</button>
                  </div>
                  <div class="dm-set-grid" style="margin-top:4px">
                    <span style="font-size:10.5px;opacity:.75;align-self:center">提前提醒：</span>
                    ${[0, 5, 15, 30].map((m) => `<button type="button" class="dm-set-pill ${state.remindAheadMin === m ? "active" : ""}" data-dm-ahead="${m}">${m === 0 ? "仅准点" : `提前${m}分`}</button>`).join("")}
                  </div>
                </div>
              </div>
              <div class="dm-sheet-f"><button type="button" class="dm-btn primary" data-modal-close="1">完成</button></div>
            </div>
          </div>`;
      }
      if (m.type === "continue") {
        return `
          <div class="dm-sheet-mask" data-mask="1">
            <div class="dm-sheet is-mini" ${dialogAttrs}>
              ${head("check", label, "选择接下来要做什么", "linear-gradient(135deg,#0ea5e9,#2563eb)", 'data-continue-today="1"')}
              <div ${contentAttrs}>
                <div class="dm-cont-msg">已保存「<b>${esc(m.title)}</b>」（${esc(m.date)}），是否继续在 <b>${esc(m.ymLabel)}</b> 添加其他事件？</div>
              </div>
              <div class="dm-sheet-f">
                <button type="button" class="dm-btn" data-continue-today="1">完成并回到今天</button>
                <button type="button" class="dm-btn primary" data-continue-add="1">继续在本月添加</button>
              </div>
            </div>
          </div>`;
      }
      return "";
    }


    const displayPage = Object.create(null);
    function fitStandaloneLists() {
      if (editions?.active) return;
      if (!standalone) return;
      const specs = [[".dm-up-list", ".dm-up-item"], [".dm-dock-alm-list", ".dm-dock-alm-row"]];
      for (const [selector, rowSelector] of specs) {
        const list = root.querySelector(selector);
        if (!list) continue;
        const rows = Array.from(list.querySelectorAll(":scope > " + rowSelector));
        if (!rows.length) continue;
        let pager = list.nextElementSibling;
        if (!pager?.classList.contains("dm-fit-pager")) {
          pager = document.createElement("div");
          pager.className = "dm-fit-pager";
          list.after(pager);
        }
        pager.hidden = true;
        rows.forEach((row) => { row.hidden = false; });
        const rects = rows.map((row) => row.getBoundingClientRect());
        const sizes = rects.map((rect) => rect.height);
        const gaps = rects.map((rect, i) => i ? Math.max(0, rect.top - rects[i - 1].bottom) : 0);
        function pagesFor(height) {
          const pages = [[]];
          let used = 0;
          rows.forEach((row, i) => {
            let page = pages.at(-1);
            if (page.length && used + gaps[i] + sizes[i] > height + 0.05) {
              page = [];
              pages.push(page);
              used = 0;
            }
            used += sizes[i] + (page.length ? gaps[i] : 0);
            page.push(row);
          });
          return pages;
        }
        if (pagesFor(list.getBoundingClientRect().height).length < 2) continue;
        pager.hidden = false;
        pager.innerHTML = `<button type="button" class="dm-ibtn" aria-label="上一页" title="上一页">${dmLine("left")}</button><span aria-live="polite"></span><button type="button" class="dm-ibtn" aria-label="下一页" title="下一页">${dmLine("right")}</button>`;
        const pages = pagesFor(list.getBoundingClientRect().height);
        const [prev, label, next] = pager.children;
        let page = Math.min(displayPage[selector] || 0, pages.length - 1);
        function show() {
          const visible = new Set(pages[page]);
          rows.forEach((row) => { row.hidden = !visible.has(row); });
          label.textContent = (page + 1) + " / " + pages.length;
          prev.disabled = page === 0;
          next.disabled = page === pages.length - 1;
          displayPage[selector] = page;
        }
        prev.onclick = () => { if (page > 0) { page--; show(); } };
        next.onclick = () => { if (page < pages.length - 1) { page++; show(); } };
        show();
      }
    }
    const listResizeObserver = standalone && typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(fitStandaloneLists) : null;
    listResizeObserver?.observe(root);

    function renderCurrentMainHtml() {
      if (state.view === "timeline") return renderTimelineHtml();
      if (state.view === "card") return renderSquareCardHtml();
      return renderCalendarBoardHtml();
    }

    function timelineScrollSnapshot() {
      const list = root.querySelector(".dm-tl-scroll");
      return list && { key: list.dataset.timelineKey, top: list.scrollTop };
    }

    function restoreTimelineScroll(snapshot) {
      const list = root.querySelector(".dm-tl-scroll");
      if (list && snapshot && list.dataset.timelineKey === snapshot.key) list.scrollTop = snapshot.top;
    }

    function renderBodyOnly() {
      const bodyEl = root.querySelector(".dm-body");
      if (!bodyEl) { render(); return; }
      const timelineScroll = timelineScrollSnapshot();
      bodyEl.className = `dm-body ${state.view === "calendar" ? "is-cal-view" : ""}`;
      bodyEl.innerHTML = renderCurrentMainHtml();
      if (editions) editions.decorate(bodyEl);
      restoreTimelineScroll(timelineScroll);
      fitStandaloneLists();
    }

    // Timers and cross-window updates must not recreate a form the user is editing.
    function renderAfterBackgroundChange() {
      const type = currentModal()?.type;
      if ((type === "edit" || type === "cat") && root.querySelector(".dm-sheet-form")) {
        applyAppearance();
        renderBodyOnly();
        return;
      }
      render();
    }

    function render() {
      const timelineScroll = timelineScrollSnapshot();
      const oldDialog = root.querySelector("[data-dm-modal]");
      const dialogScroll = oldDialog?.querySelector(".dm-sheet-b")?.scrollTop || 0;
      applyAppearance();
      const bgSrc = resolveBgImageSrc();
      root.className = `dm-root ${standalone ? "" : "dm-embedded"} ${state.view === "card" ? "is-card" : ""} ${bgSrc ? "has-bg-img" : ""}`;
      if (IS_DESKTOP && state.desk && Number.isFinite(Number(state.desk.daysOpacity))) {
        root.style.opacity = String(Math.min(1, Math.max(0.25, Number(state.desk.daysOpacity))));
      } else {
        root.style.opacity = "";
      }
      const titleText = state.view === "timeline" ? "事件" : "日历";
      const subText = state.view === "timeline" ? "计划 · 倒计时 · 前行" : "";
      const mainHtml = renderCurrentMainHtml();

      const doneCnt = doneEnriched().length;
      const syncDotCls = state.syncStatus === "synced" ? "is-synced" : state.syncStatus === "syncing" ? "is-syncing" : state.syncStatus === "error" ? "is-error" : "";
      const footHtml = `<div class="dm-foot">
            <button type="button" class="dm-fbtn" data-act="add" title="新建事件 (快捷键 N)">${dmLine("plus")} 新建事件</button>
            <button type="button" class="dm-fbtn" data-act="open-history">${dmLine("check")} 已完成(${doneCnt})</button>
            <button type="button" class="dm-fbtn" data-act="add-cat">🏷 分类管理</button>
            <button type="button" class="dm-fbtn" data-act="sync" title="点击立即同步至云端">${dmLine("cloud")} 云同步<span class="dm-sync-dot ${syncDotCls}"></span></button>
          </div>`;
      const bgLayerHtml = `<div class="dm-bg-layer">
            <div class="dm-bg-grad"></div>
            ${bgSrc ? `<div class="dm-bg-img" style="background-image:url('${esc(bgSrc)}')"></div>${standalone ? "" : '<div class="dm-bg-scrim"></div>'}` : ""}
          </div>`;

      root.innerHTML = `
        ${bgLayerHtml}
        <div class="dm-head" title="${IS_DESKTOP ? "按住拖动挂件，靠近屏幕边缘自动吸附" : ""}">
          <span class="dm-logo">${dmLine("calendar")}</span>
          <div class="dm-head-title-wrap">
            <div class="dm-head-title">${titleText}</div>
            ${subText ? `<div class="dm-head-sub">${subText}</div>` : ""}
          </div>
          <div class="dm-seg">
            <button type="button" class="${state.view === "calendar" ? "active" : ""}" data-view="calendar">日历</button>
            <button type="button" class="${state.view === "timeline" ? "active" : ""}" data-view="timeline">事件</button>
            ${standalone ? `<button type="button" class="${state.view === "card" ? "active" : ""}" data-view="card">方块</button>` : ""}
          </div>
          <span class="dm-spacer"></span>
          <button type="button" class="dm-ibtn ${state.searchOpen ? "on" : ""}" data-act="toggle-search" title="搜索事件">${dmLine("search")}</button>
          <button type="button" class="dm-ibtn" data-act="settings" title="外观、背景图、字体与缩放设置">${dmLine("settings")}</button>
          ${IS_DESKTOP ? `<button type="button" class="dm-ibtn" data-act="hide" title="隐藏挂件 (Alt+Shift+D)">${dmLine("minus")}</button>` : ""}
        </div>
        ${state.searchOpen ? `<div class="dm-search-row"><input type="text" data-search-inp="1" value="${esc(state.query)}" placeholder="搜索事件名称或备注…" /><button type="button" class="dm-ibtn" data-act="clear-search">✕</button></div>` : ""}
        <div class="dm-body ${state.view === "calendar" ? "is-cal-view" : ""}">${mainHtml}</div>
        ${footHtml}
        ${IS_DESKTOP ? `<div class="dm-resize-grip" data-resize-grip="1" title="按住拖动等比缩放窗口大小"></div>` : ""}
        ${renderModalHtml()}`;
      if (editions) editions.decorate(root);
      const nextDialog = root.querySelector("[data-dm-modal]");
      if (dialogScroll && nextDialog && nextDialog.dataset.dmModal === oldDialog?.dataset.dmModal) {
        nextDialog.querySelector(".dm-sheet-b").scrollTop = dialogScroll;
      }
      restoreTimelineScroll(timelineScroll);
      fitStandaloneLists();
    }

    root.addEventListener("click", (e) => {
      if (e.target.closest("[data-modal-close]") || e.target.dataset.mask === "1") {
        popModal();
        render();
        return;
      }
      const delCat = e.target.closest("[data-del-cat]");
      if (delCat) {
        e.stopPropagation();
        const cid = delCat.dataset.delCat;
        state.cats = state.cats.filter((c) => c.id !== cid || c.builtin);
        saveCustomCats(state.cats);
        state.events = state.events.map((ev) => (ev.cat === cid ? { ...ev, cat: "life" } : ev));
        if (state.filter === cid) state.filter = "all";
        persistEvents();
        showToast("已删除分类（原事件归入生活）");
        return;
      }
      const doneBtn = e.target.closest("[data-ev-done]");
      if (doneBtn) {
        e.stopPropagation();
        markEventDone(doneBtn.dataset.evDone, true);
        return;
      }
      const undoneBtn = e.target.closest("[data-ev-undone]");
      if (undoneBtn) {
        e.stopPropagation();
        markEventDone(undoneBtn.dataset.evUndone, false);
        return;
      }
      const viewBtn = e.target.closest("[data-view]");
      if (viewBtn) {
        state.view = viewBtn.dataset.view;
        if (state.view !== "timeline" && state.filter === "done") state.filter = "all";
        savePref();
        render();
        return;
      }
      const fBtn = e.target.closest("[data-filter]");
      if (fBtn) { state.filter = fBtn.dataset.filter; state.cardIdx = 0; render(); return; }
      const cIdx = e.target.closest("[data-card-idx]");
      if (cIdx) { state.cardIdx = Number(cIdx.dataset.cardIdx) || 0; render(); return; }
      const navBtn = e.target.closest("[data-cal-nav]");
      if (navBtn) {
        const delta = Number(navBtn.dataset.calNav);
        if (delta === 0) {
          const t = new Date();
          state.calYear = t.getFullYear(); state.calMonth = t.getMonth() + 1;
          state.selDate = `${t.getFullYear()}-${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}`;
        } else {
          state.calMonth += delta;
          if (state.calMonth < 1) { state.calMonth = 12; state.calYear--; }
          if (state.calMonth > 12) { state.calMonth = 1; state.calYear++; }
        }
        render();
        return;
      }
      const calCell = e.target.closest("[data-cal-date]");
      if (calCell) {
        state.selDate = calCell.dataset.calDate;
        const [cy, cm, cd] = state.selDate.split("-").map(Number);
        if (cy && cm) { state.calYear = cy; state.calMonth = cm; }
        const evs = eventsOnDate(state.events, cy, cm, cd);
        const dones = doneEventsOnDate(state.events, cy, cm, cd);
        if (evs.length || dones.length) pushModal({ type: "day", date: state.selDate });
        else pushModal({ type: "edit", date: state.selDate });
        render();
        return;
      }
      const addOnDate = e.target.closest("[data-add-on-date]");
      if (addOnDate) {
        pushModal({ type: "edit", date: addOnDate.dataset.addOnDate });
        render();
        return;
      }
      const delBtnEarly = e.target.closest("[data-ev-del]");
      if (delBtnEarly) {
        e.stopPropagation();
        const delId = delBtnEarly.dataset.evDel;
        state.events = state.events.filter((ev) => ev.id !== delId);
        state.modalStack = state.modalStack.filter((m) => !(m.type === "flip" && m.id === delId));
        persistEvents();
        showToast("已删除事件");
        return;
      }
      const pinBtnEarly = e.target.closest("[data-ev-pin]");
      if (pinBtnEarly) {
        e.stopPropagation();
        const id = pinBtnEarly.dataset.evPin;
        state.events = state.events.map((ev) => (ev.id === id ? { ...ev, pinned: !ev.pinned } : ev));
        persistEvents();
        return;
      }
      const editBtnEarly = e.target.closest("[data-ev-edit]");
      if (editBtnEarly) {
        e.stopPropagation();
        const ev = state.events.find((x) => x.id === editBtnEarly.dataset.evEdit);
        if (ev) { pushModal({ type: "edit", ev }); render(); }
        return;
      }
      const iconTab = e.target.closest("[data-icon-tab]");
      if (iconTab) {
        const studio = iconTab.closest("[data-icon-studio]");
        if (studio) {
          const gid = iconTab.dataset.iconTab;
          const grp = ICON_GROUPS.find((g) => g.id === gid) || ICON_GROUPS[0];
          const curVal = studio.querySelector("[data-icon-custom]")?.value || "";
          studio.querySelectorAll("[data-icon-tab]").forEach((b) => b.classList.toggle("active", b === iconTab));
          const grid = studio.querySelector("[data-icon-grid]");
          if (grid) {
            grid.innerHTML = grp.icons.map((ic) => `<button type="button" class="dm-icon-btn ${ic === curVal ? "active" : ""}" data-pick-icon="${esc(ic)}" title="选择 ${esc(ic)}">${esc(ic)}</button>`).join("");
          }
        }
        return;
      }
      const pickIcon = e.target.closest("[data-pick-icon]");
      if (pickIcon) {
        const studio = pickIcon.closest("[data-icon-studio]");
        const form = pickIcon.closest("form");
        if (studio) {
          const ic = pickIcon.dataset.pickIcon;
          const inp = studio.querySelector("[data-icon-custom]");
          const prev = studio.querySelector("[data-icon-prev]");
          if (inp) inp.value = ic;
          if (prev) prev.textContent = ic;
          studio.querySelectorAll("[data-pick-icon]").forEach((b) => b.classList.toggle("active", b === pickIcon));
        }
        if (form) form.dataset.iconManual = "1";
        return;
      }
      const row = e.target.closest("[data-open-id]");
      if (row) { pushModal({ type: "flip", id: row.dataset.openId }); render(); return; }
      const act = e.target.closest("[data-act]");
      if (act) {
        const a = act.dataset.act;
        if (a === "add") { pushModal({ type: "edit", date: state.selDate }); render(); }
        if (a === "open-history") { state.view = "timeline"; state.filter = "done"; savePref(); render(); }
        if (a === "add-cat") { pushModal({ type: "cat" }); render(); }
        if (a === "settings") { pushModal({ type: "settings" }); render(); }
        if (a === "sync") quickCloudSync();
        if (a === "refresh-weather") fetchWeather(true);
        if (a === "toggle-search") {
          state.searchOpen = !state.searchOpen;
          if (!state.searchOpen) state.query = "";
          render();
          if (state.searchOpen) root.querySelector("[data-search-inp]")?.focus();
        }
        if (a === "clear-search") { state.query = ""; state.searchOpen = false; render(); }
        if (a === "hide" && IS_DESKTOP) DW.hideDays();
        return;
      }
      const pickCol = e.target.closest("[data-pick-color]");
      if (pickCol) {
        const form = pickCol.closest("form");
        if (form) {
          const cid = pickCol.dataset.pickColor;
          form.querySelector('input[name="color"]').value = cid;
          form.querySelectorAll(".dm-cbtn").forEach((b) => b.classList.remove("active"));
          if (pickCol.classList.contains("dm-cbtn")) pickCol.classList.add("active");
          const autoBtn = form.querySelector('button[data-pick-color=""]');
          if (autoBtn) {
            autoBtn.style.borderColor = !cid ? "var(--g-accent)" : "";
            autoBtn.style.color = !cid ? "var(--g-accent)" : "";
          }
          const prev = form.querySelector("[data-icon-prev]");
          if (prev) {
            const selCat = form.querySelector('select[name="cat"]')?.value || "work";
            const colObj = cid && COLOR_MAP[cid] ? COLOR_MAP[cid] : resolveColorObj({ color: "", cat: selCat }, null, state.cats);
            prev.style.background = colObj.grad;
          }
        }
        return;
      }
      const lyPick = e.target.closest("button[data-dm-layout]");
      if (lyPick) { state.layout = lyPick.dataset.dmLayout; savePref(); render(); return; }
      const dkPick = e.target.closest("button[data-dm-dock]");
      if (dkPick) { state.calDock = dkPick.dataset.dmDock; savePref(); render(); return; }
      if (e.target.closest("button[data-dock-cycle]")) {
        const order = ["day", "alarm", "moyu", "year"];
        const idx = order.indexOf(state.calDock);
        state.calDock = order[(idx + 1) % order.length];
        savePref();
        render();
        return;
      }
      if (e.target.closest("button[data-dock-open-alarms]")) {
        if (IS_DESKTOP && typeof DW.openAlarms === "function") DW.openAlarms();
        else window.open("./alarms.html", "_blank", "noopener");
        return;
      }
      const almDoneBtn = e.target.closest("button[data-dock-alm-done]");
      if (almDoneBtn && window.AlarmEngine) {
        window.AlarmEngine.markDone(almDoneBtn.dataset.dockAlmDone);
        render();
        showToast("✓ 已打卡完成今日闹钟");
        return;
      }
      const almTplBtn = e.target.closest("button[data-dock-alm-tpl]");
      if (almTplBtn && window.AlarmEngine) {
        const tpl = window.AlarmEngine.TEMPLATES[Number(almTplBtn.dataset.dockAlmTpl)];
        if (tpl) {
          const list = window.AlarmEngine.loadAlarms();
          const next = window.AlarmEngine.normalizeAlarm({ ...tpl, id: `alm-${Date.now()}` });
          window.AlarmEngine.saveAlarms([next, ...list]);
          render();
          showToast(`✅ 已添加闹钟「${next.title}」(${next.time})`);
        }
        return;
      }
      if (e.target.closest("button[data-continue-add]")) {
        popModal();
        render();
        showToast(`留在 ${state.calYear}年${state.calMonth}月，点选日期可继续添加`);
        return;
      }
      if (e.target.closest("button[data-continue-today]")) {
        closeAllModals();
        resetCalendarToToday(true);
        return;
      }
      const thBtn = e.target.closest("button[data-dm-theme]");
      if (thBtn) { state.theme = thBtn.dataset.dmTheme; savePref(); render(); return; }
      const fnBtn = e.target.closest("button[data-dm-font]");
      if (fnBtn) {
        const content = fnBtn.closest(".dm-sheet-b");
        const scrollTop = content?.scrollTop;
        state.font = fnBtn.dataset.dmFont;
        savePref();
        applyAppearance();
        root.querySelectorAll("[data-dm-font]").forEach((button) => {
          const active = button.dataset.dmFont === state.font;
          button.classList.toggle("active", active);
          button.setAttribute("aria-pressed", active);
        });
        if (content) content.scrollTop = scrollTop;
        fitStandaloneLists();
        return;
      }
      const tcBtn = e.target.closest("button[data-dm-tcolor]");
      if (tcBtn) { state.textColor = tcBtn.dataset.dmTcolor || ""; savePref(); render(); return; }
      const shadeBtn = e.target.closest("button[data-bg-shade]");
      if (shadeBtn) { state.bgOverlay = shadeBtn.dataset.bgShade === "light" ? "light" : "dark"; savePref(); render(); return; }
      if (e.target.closest("button[data-bg-clear]")) {
        try { localStorage.removeItem(BG_LOCAL_KEY); } catch {}
        state.bgImage = "";
        savePref();
        render();
        showToast("已清除自定义背景图");
        return;
      }
      if (e.target.closest("button[data-bg-url-apply]")) {
        const inp = root.querySelector("[data-bg-url-inp]");
        const url = sanitizeBgUrl(inp?.value || "");
        if (!url || !/^https?:\/\//i.test(url)) { showToast("请输入有效的 http(s) 图片链接"); return; }
        try { localStorage.removeItem(BG_LOCAL_KEY); } catch {}
        state.bgImage = url;
        savePref();
        render();
        showToast("已应用网络背景图");
        return;
      }
      if (e.target.closest("button[data-scale-reset]") && IS_DESKTOP) {
        state.scale = 1;
        savePref();
        DW.resizeDays?.(UNIFIED_SIZE.daysW, UNIFIED_SIZE.daysH, true).then((st) => { state.desk = st; render(); });
        return;
      }
      const lyBtn = e.target.closest("button[data-desk-layer]");
      if (lyBtn && IS_DESKTOP) {
        DW.setDaysCfg({ daysDesktopLayer: lyBtn.dataset.deskLayer === "1" }).then((st) => { state.desk = st; render(); });
        return;
      }
      const snapBtn = e.target.closest("button[data-desk-snap]");
      if (snapBtn && IS_DESKTOP) {
        DW.setDaysCfg({ daysSnap: snapBtn.dataset.deskSnap }).then((st) => { state.desk = st; render(); });
        return;
      }
      if (e.target.closest("button[data-dm-autosync]")) {
        state.autoSync = !state.autoSync;
        savePref(true);
        render();
        showToast(state.autoSync ? "☁️ 已开启修改后自动静默云同步" : "已关闭自动云同步（仍可手动点击同步）");
        return;
      }
      if (e.target.closest("button[data-dm-sound]")) {
        state.alertSound = !state.alertSound;
        savePref(true);
        if (state.alertSound) playReminderChime();
        render();
        showToast(state.alertSound ? "🔔 已开启准点提醒提示音" : "🔕 已关闭提醒提示音");
        return;
      }
      const aheadBtn = e.target.closest("button[data-dm-ahead]");
      if (aheadBtn) {
        state.remindAheadMin = Number(aheadBtn.dataset.dmAhead) || 0;
        savePref(true);
        render();
        return;
      }
    });

    // Double-click any calendar day cell to directly create a new event on that date
    root.addEventListener("dblclick", (e) => {
      const calCell = e.target.closest("[data-cal-date]");
      if (!calCell) return;
      state.selDate = calCell.dataset.calDate;
      state.modalStack = [{ type: "edit", date: state.selDate }];
      render();
    });

    root.addEventListener("change", async (e) => {
      const repOrDate = e.target.closest('form[data-ev-form] select[name="repeat"], form[data-ev-form] input[name="date"]');
      if (repOrDate) {
        const form = repOrDate.closest("form");
        const hint = form?.querySelector("[data-lunar-hint]");
        if (hint) {
          const repVal = form.querySelector('select[name="repeat"]')?.value || "none";
          const dtVal = form.querySelector('input[name="date"]')?.value || "";
          if (repVal === "lunar-yearly" && dtVal) {
            const p = dtVal.split("-").map(Number);
            const lp = p.length === 3 ? getLunarParts(p[0], p[1], p[2]) : null;
            hint.textContent = lp && lp.full ? `🌙 农历重复基准：每年农历 ${lp.full}` : "";
          } else {
            hint.textContent = "";
          }
        }
        if (repOrDate.name === "repeat" || repOrDate.name === "date") return;
      }
      const catSel = e.target.closest('form[data-ev-form] select[name="cat"]');
      if (catSel) {
        const form = catSel.closest("form");
        if (form) {
          const cid = form.querySelector('input[name="color"]')?.value || "";
          const prev = form.querySelector("[data-icon-prev]");
          if (prev && !cid) {
            prev.style.background = resolveColorObj({ color: "", cat: catSel.value }, null, state.cats).grad;
          }
          if (form.dataset.iconManual !== "1") {
            const titleVal = form.querySelector('input[name="title"]')?.value || "";
            const suggested = guessEventIcon(titleVal, catSel.value, state.cats);
            const inp = form.querySelector("[data-icon-custom]");
            if (inp) inp.value = suggested;
            if (prev) prev.textContent = suggested;
          }
        }
        return;
      }
      const fileInp = e.target.closest("[data-bg-file]");
      if (fileInp && fileInp.files && fileInp.files[0]) {
        try {
          const dataUrl = await compressImageFile(fileInp.files[0]);
          localStorage.setItem(BG_LOCAL_KEY, dataUrl);
          state.bgImage = "local";
          savePref();
          render();
          showToast("🖼 已更新自定义背景图");
        } catch (err) {
          showToast(err?.message || "背景图加载失败");
        }
      }
    });

    let imeComposing = false;
    root.addEventListener("compositionstart", (e) => {
      if (e.target.closest("[data-search-inp]")) imeComposing = true;
    });
    root.addEventListener("compositionend", (e) => {
      const sInp = e.target.closest("[data-search-inp]");
      if (sInp) {
        imeComposing = false;
        state.query = sInp.value;
        state.cardIdx = 0;
        renderBodyOnly();
      }
    });

    root.addEventListener("input", (e) => {
      const sInp = e.target.closest("[data-search-inp]");
      if (sInp) {
        if (imeComposing || e.isComposing) return;
        state.query = sInp.value;
        state.cardIdx = 0;
        renderBodyOnly();
        return;
      }
      const icCustom = e.target.closest("[data-icon-custom]");
      if (icCustom) {
        const studio = icCustom.closest("[data-icon-studio]");
        const form = icCustom.closest("form");
        const val = String(icCustom.value || "").trim();
        if (studio) {
          const prev = studio.querySelector("[data-icon-prev]");
          if (prev && val) prev.textContent = val;
          studio.querySelectorAll("[data-pick-icon]").forEach((b) => b.classList.toggle("active", b.dataset.pickIcon === val));
        }
        if (form && val) form.dataset.iconManual = "1";
        return;
      }
      const titleInp = e.target.closest('form[data-ev-form] input[name="title"]');
      if (titleInp) {
        const form = titleInp.closest("form");
        if (form && form.dataset.iconManual !== "1") {
          const catId = form.querySelector('select[name="cat"]')?.value || "work";
          const suggested = guessEventIcon(titleInp.value, catId, state.cats);
          const inp = form.querySelector("[data-icon-custom]");
          const prev = form.querySelector("[data-icon-prev]");
          if (inp && inp.value !== suggested) {
            inp.value = suggested;
            if (prev) prev.textContent = suggested;
            form.querySelectorAll("[data-pick-icon]").forEach((b) => b.classList.toggle("active", b.dataset.pickIcon === suggested));
          }
        }
        return;
      }
      const tcPick = e.target.closest("[data-dm-tcolor-pick]");
      if (tcPick) {
        state.textColor = tcPick.value;
        applyAppearance();
        savePref();
        return;
      }
      const bgA = e.target.closest("[data-bg-alpha]");
      if (bgA) {
        state.bgAlpha = Math.min(1, Math.max(0.15, Number(bgA.value) || 0.94));
        const lbl = document.getElementById("dmBgAVal");
        if (lbl) lbl.textContent = `${Math.round(state.bgAlpha * 100)}%`;
        applyAppearance();
        savePref();
        return;
      }
      const scA = e.target.closest("[data-bg-scrim-a]");
      if (scA) {
        state.bgOverlayAlpha = Math.min(0.92, Math.max(0, Number(scA.value) || 0));
        const lbl = document.getElementById("dmScrimVal");
        if (lbl) lbl.textContent = `${Math.round(state.bgOverlayAlpha * 100)}%`;
        applyAppearance();
        savePref();
        return;
      }
      const bl = e.target.closest("[data-bg-blur]");
      if (bl) {
        state.bgBlur = Math.min(16, Math.max(0, Number(bl.value) || 0));
        const lbl = document.getElementById("dmBlurVal");
        if (lbl) lbl.textContent = `${state.bgBlur}px`;
        applyAppearance();
        savePref();
        return;
      }
      const sc = e.target.closest("[data-desk-scale]");
      if (sc && IS_DESKTOP) {
        state.scale = Math.min(1.5, Math.max(0.75, Number(sc.value) || 1));
        const lbl = document.getElementById("dmScaleVal");
        if (lbl) lbl.textContent = `${Math.round(state.scale * 100)}%`;
        savePref();
        const w = Math.round(UNIFIED_SIZE.daysW * state.scale);
        const h = Math.round(UNIFIED_SIZE.daysH * state.scale);
        DW.resizeDays?.(w, h, true);
        return;
      }
      const op = e.target.closest("[data-desk-op]");
      if (op && IS_DESKTOP) {
        const v = Number(op.value);
        root.style.opacity = String(Math.min(1, Math.max(0.25, v || 0.96)));
        const lbl = document.getElementById("dmOpVal");
        if (lbl) lbl.textContent = `${Math.round(v * 100)}%`;
        DW.setDaysCfg({ daysOpacity: v }).then((st) => { state.desk = st; });
      }
    });

    // Bottom-right corner drag-to-resize (proportional scaling with zero Windows border artifacts)
    if (IS_DESKTOP) {
      let resizing = null;
      let rafId = 0;
      root.addEventListener("pointerdown", (e) => {
        const grip = e.target.closest("[data-resize-grip]");
        if (!grip) return;
        e.preventDefault();
        resizing = {
          startX: e.screenX,
          startY: e.screenY,
          startW: window.outerWidth || UNIFIED_SIZE.daysW,
          startH: window.outerHeight || UNIFIED_SIZE.daysH,
          lastW: window.outerWidth || UNIFIED_SIZE.daysW,
          lastH: window.outerHeight || UNIFIED_SIZE.daysH,
        };
        try { grip.setPointerCapture(e.pointerId); } catch {}
      });
      window.addEventListener("pointermove", (e) => {
        if (!resizing) return;
        const dx = e.screenX - resizing.startX;
        const dy = e.screenY - resizing.startY;
        const nextScale = Math.min(1.55, Math.max(0.72, Math.max((resizing.startW + dx) / UNIFIED_SIZE.daysW, (resizing.startH + dy) / UNIFIED_SIZE.daysH)));
        const nw = Math.round(UNIFIED_SIZE.daysW * nextScale);
        const nh = Math.round(UNIFIED_SIZE.daysH * nextScale);
        if (Math.abs(nw - resizing.lastW) < 3 && Math.abs(nh - resizing.lastH) < 3) return;
        resizing.lastW = nw;
        resizing.lastH = nh;
        state.scale = nextScale;
        if (!rafId) {
          rafId = requestAnimationFrame(() => {
            rafId = 0;
            if (resizing) DW.resizeDays?.(resizing.lastW, resizing.lastH, false);
          });
        }
      });
      const finishResize = () => {
        if (!resizing) return;
        const { lastW, lastH } = resizing;
        resizing = null;
        savePref();
        DW.resizeDays?.(lastW, lastH, true);
      };
      window.addEventListener("pointerup", finishResize);
      window.addEventListener("pointercancel", finishResize);
    }
    if (standalone) window.addEventListener("resize", applyProportionalZoom);

    root.addEventListener("submit", (e) => {
      const qForm = e.target.closest("[data-qadd-form]");
      if (qForm) {
        e.preventDefault();
        const inp = qForm.querySelector('input[name="title"]');
        const title = String(inp?.value || "").trim();
        if (!title) return;
        const catId = state.cats.some((c) => c.id === state.filter) ? state.filter : "work";
        state.events.push({
          id: `dm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          title, desc: "", time: "", emoji: guessEventIcon(title, catId, state.cats), date: state.selDate,
          cat: catId,
          repeat: "none", color: "", pinned: false, remind: true,
        });
        persistEvents();
        showToast(`已添加「${title}」`);
        return;
      }
      const evForm = e.target.closest("[data-ev-form]");
      if (evForm) {
        e.preventDefault();
        const fd = new FormData(evForm);
        const id = String(fd.get("id") || "").trim();
        const evTitle = String(fd.get("title") || "").trim();
        const evCat = String(fd.get("cat") || "work");
        const evDate = String(fd.get("date") || "").trim();
        const evRepeat = String(fd.get("repeat") || "none");
        const dParts = evDate.split("-").map((n) => parseInt(n, 10));
        const anchorDay = dParts.length === 3 && Number.isFinite(dParts[2]) ? dParts[2] : undefined;
        let lunarMonth = null;
        let lunarDay = null;
        if (evRepeat === "lunar-yearly" && dParts.length === 3 && dParts.every(Number.isFinite)) {
          const lp = getLunarParts(dParts[0], dParts[1], dParts[2]);
          if (lp.lm && lp.ld) { lunarMonth = lp.lm; lunarDay = lp.ld; }
        }
        const item = {
          id: id || `dm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          title: evTitle,
          desc: String(fd.get("desc") || "").trim(),
          time: String(fd.get("time") || "").trim(),
          emoji: String(fd.get("emoji") || "").trim() || guessEventIcon(evTitle, evCat, state.cats),
          date: evDate,
          cat: evCat,
          repeat: evRepeat,
          anchorDay,
          lunarMonth,
          lunarDay,
          color: String(fd.get("color") || ""),
          pinned: Boolean(fd.get("pinned")),
          remind: Boolean(fd.get("remind")),
        };
        if (!item.title || !item.date) return;
        if (id) {
          state.events = state.events.map((x) => (x.id === id ? { ...x, ...item } : x));
        } else {
          state.events.push({ ...item, completed: false, completedAt: null });
        }
        popModal();
        persistEvents();
        const tNow = new Date();
        const isOtherMonth = dParts.length === 3 && (dParts[0] !== tNow.getFullYear() || dParts[1] !== (tNow.getMonth() + 1));
        if (state.view === "calendar" && (isOtherMonth || state.calYear !== tNow.getFullYear() || state.calMonth !== (tNow.getMonth() + 1))) {
          if (dParts.length === 3 && Number.isFinite(dParts[0]) && Number.isFinite(dParts[1])) {
            state.calYear = dParts[0];
            state.calMonth = dParts[1];
            state.selDate = item.date;
          }
          pushModal({
            type: "continue",
            title: item.title,
            date: item.date,
            ymLabel: `${state.calYear}年${state.calMonth}月`,
          });
          render();
        } else {
          showToast(id ? "已更新事件" : `已添加「${item.title}」`);
        }
        return;
      }
      const catForm = e.target.closest("[data-cat-form]");
      if (catForm) {
        e.preventDefault();
        const fd = new FormData(catForm);
        const name = String(fd.get("name") || "").trim();
        if (!name) return;
        const cat = { id: `cat-${Date.now()}`, name, icon: String(fd.get("icon") || "🎯").trim() || "🎯", color: String(fd.get("color") || "blue"), builtin: false };
        state.cats.push(cat);
        saveCustomCats(state.cats);
        notifyChanged();
        state.filter = cat.id;
        popModal();
        render();
        showToast(`已创建分类「${name}」`);
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (standalone && e.key === "Escape" && state.searchOpen && !state.modalStack.length) {
        state.query = "";
        state.searchOpen = false;
        render();
        root.querySelector('[data-act="toggle-search"]')?.focus({ preventScroll: true });
        return;
      }
      if (e.key === "Escape" && state.modalStack.length) { popModal(); render(); return; }
      const ae = document.activeElement;
      const inInput = ae && ["INPUT", "TEXTAREA", "SELECT"].includes(ae.tagName);
      if (inInput || state.modalStack.length || e.ctrlKey || e.metaKey || e.altKey) return;
      if (standalone || root.contains(ae)) {
        if (e.key === "n" || e.key === "N") {
          e.preventDefault();
          pushModal({ type: "edit", date: state.selDate });
          render();
        } else if (e.key === "/") {
          e.preventDefault();
          state.searchOpen = true;
          render();
          root.querySelector("[data-search-inp]")?.focus();
        }
      }
    });

    function reloadFromStorage() {
      state.events = loadEvents();
      state.cats = loadCats();
      const p = loadJSON(PREF_KEY, null);
      if (p && typeof p === "object") {
        if (LAYOUTS.some((l) => l.id === p.layout)) state.layout = p.layout;
        if (CAL_DOCKS.some((dk) => dk.id === p.calDock)) state.calDock = p.calDock;
        if (THEMES.some((t) => t.id === p.theme)) state.theme = p.theme;
        if (FONT_MAP[p.font]) state.font = p.font;
        if (typeof p.bgImage === "string") state.bgImage = p.bgImage;
        if (Number.isFinite(Number(p.bgAlpha))) state.bgAlpha = Math.min(1, Math.max(0.15, Number(p.bgAlpha)));
        if (p.bgOverlay === "light" || p.bgOverlay === "dark") state.bgOverlay = p.bgOverlay;
        if (Number.isFinite(Number(p.bgOverlayAlpha))) state.bgOverlayAlpha = Math.min(0.92, Math.max(0, Number(p.bgOverlayAlpha)));
        if (Number.isFinite(Number(p.bgBlur))) state.bgBlur = Math.min(16, Math.max(0, Number(p.bgBlur)));
        if (typeof p.textColor === "string" && (!p.textColor || /^#[0-9a-fA-F]{6}$/.test(p.textColor))) state.textColor = p.textColor;
        if (typeof p.autoSync === "boolean") state.autoSync = p.autoSync;
        if (typeof p.alertSound === "boolean") state.alertSound = p.alertSound;
        if ([0, 5, 15, 30].includes(Number(p.remindAheadMin))) state.remindAheadMin = Number(p.remindAheadMin);
      }
      renderAfterBackgroundChange();
    }
    window.addEventListener("storage", (e) => {
      if (e.key === DAYS_KEY || e.key === CATS_KEY || e.key === PREF_KEY || e.key === BG_LOCAL_KEY || e.key === "life_hub_work_cfg_v1" || e.key === "life_hub_alarms_v1" || e.key === "life_hub_alarms_runtime_v1") reloadFromStorage();
      if (e.key === CFG_KEY || e.key === CITY_KEY) fetchWeather(false);
    });
    window.addEventListener("daysmatter:changed", reloadFromStorage);
    window.addEventListener("alarms:changed", () => { if (state.calDock === "alarm") renderAfterBackgroundChange(); });

    if (IS_DESKTOP) {
      DW.getDaysState?.().then((st) => {
        state.desk = st;
        if (st && Number(st.daysW) > 0) {
          const migratedW = localStorage.getItem("dm_migrated_w640_v1");
          if (!migratedW && state.layout !== "classic" && Math.abs(Number(st.daysW) - 560) <= 4 && Math.abs(Number(st.daysH) - 516) <= 4) {
            try { localStorage.setItem("dm_migrated_w640_v1", "1"); } catch {}
            state.scale = 1;
            DW.resizeDays?.(UNIFIED_SIZE.daysW, UNIFIED_SIZE.daysH, true).then((nst) => { state.desk = nst; renderAfterBackgroundChange(); });
            return;
          }
          const detectedScale = Math.min(1.55, Math.max(0.72, Number(st.daysW) / UNIFIED_SIZE.daysW));
          if (Math.abs(detectedScale - state.scale) > 0.03) state.scale = detectedScale;
        }
        renderAfterBackgroundChange();
      });
      DW.onDaysState?.((st) => { state.desk = st; renderAfterBackgroundChange(); });
      DW.onStorageMaybeChanged?.(() => { reloadFromStorage(); fetchWeather(false); });
      DW.petGetSettings?.().then((pst) => { state.petState = pst; }).catch(() => {});
      DW.onPetState?.((pst) => { state.petState = pst; });
      DW.onDaysCommand?.((cmd) => {
        if (!cmd || typeof cmd !== "object") return;
        if (cmd.createNew) {
          closeAllModals();
          pushModal({ type: "edit", date: state.selDate || localTodayStr() });
          render();
          return;
        }
        if (cmd.eventId) {
          const hit = state.events.find((ev) => ev.id === cmd.eventId);
          if (hit) {
            closeAllModals();
            pushModal({ type: "flip", id: hit.id });
            render();
          }
        }
      });
    }

    // Auto-snap calendar back to today when user switches to another app (blur) or hides tab while not editing
    if (standalone) {
      const autoReturnToday = () => {
        const top = currentModal();
        if (top && top.type !== "continue") return;
        if (top && top.type === "continue") closeAllModals();
        if (state.view === "calendar" && !isCalendarOnToday()) {
          resetCalendarToToday(true);
        } else if (top && top.type === "continue") {
          render();
        }
      };
      window.addEventListener("blur", autoReturnToday);
      document.addEventListener("visibilitychange", () => { if (document.hidden) autoReturnToday(); });
    }

    render();
    fetchMeta();
    setTimeout(autoPullCloudOnBoot, 1200);
    setTimeout(checkTimedReminders, 2500);
    setInterval(checkTimedReminders, 30 * 1000);
    setInterval(() => fetchWeather(false), 10 * 60 * 1000);
    // Auto-rollover at midnight so today highlight, big day number & countdowns never go stale overnight
    setInterval(() => {
      const todayNow = localTodayStr();
      if (todayNow !== state.lastRenderedDay) {
        const prevToday = state.lastRenderedDay;
        state.lastRenderedDay = todayNow;
        if (state.selDate === prevToday) {
          const d = new Date();
          state.selDate = todayNow;
          state.calYear = d.getFullYear();
          state.calMonth = d.getMonth() + 1;
        }
        if (!state.modalStack.length) render();
      }
    }, 60 * 1000);
    return { reload: reloadFromStorage };
  }

  window.DaysMatterApp = { mount, DAYS_KEY, CATS_KEY };
})();

/* Desktop calendar presentation. No event writes, sync calls or scheduling here. */
(() => {
  "use strict";
  if (!window.desktopWidget?.isDesktop || document.documentElement.dataset.surface !== "days") return;
  const html = document.documentElement;
  const key = "life_hub_days_edition_v1"; // Device-local, not a synced preference.
  const labels = { A: "森间 · 月历", B: "笺页 · 今日", C: "星轨 · 周程", classic: "经典版" };

  // Stored emoji are stable identifiers. Unknown (user-supplied) glyphs stay as text.
  const paths = {
    "🎯":"M20 12a8 8 0 1 1-8-8M16 12a4 4 0 1 1-4-4m0 4 9-9m-4 4V3m0 4h4",
    "⭐":"m12 2 3 6.5 7 1-5 5 1 7-6-3.5-6 3.5 1-7-5-5 7-1z",
    "⚡":"m13 2-10 12h8l-1 8 11-13h-9z",
    "📝":"M12 4H4v16h16v-8M9 15l1-4 8-8 3 3-8 8zM16 5l3 3",
    "💼":"M4 7h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2ZM8 7V4h8v3M7 11v5m10-5v5",
    "💻":"M4 16V5h16v11M3 16h18l1 3H2Z",
    "📊":"M4 3v17h17M8 16v-5m5 5V5m5 11V8",
    "🤝":"m2 10 5-5 5 1 5-1 5 5-3 4-6-5-3 2c-3 1-4-1-2-3l3-2m8 8-5 5q-2 2-4 0l-8-9m10 7-2-2m5-1-2-2",
    "📄":"M5 3h10l4 4v14H5zM14 3v6h5M9 17v-3m3 3v-6m3 6v-2",
    "🎓":"m2 9 10-5 10 5-10 5zM6 12v5q6 4 12 0v-5m4-3v7",
    "📚":"M3 4h4v16H3zM9 4h4v16H9zm6 2 3-1 4 14-3 1z",
    "🏆":"M7 3h10v5q0 6-5 7-5-1-5-7zM7 5H3q0 6 5 6M17 5h4q0 6-5 6m-4 4v5m-4 1h8",
    "🏡":"m2 11 10-9 10 9m-17-2v11h5v-6h4v6h5V9",
    "🧺":"M2 10h20l-3 10H5zM6 10l4-7m8 7-4-7m-6 11v2m4-2v2m4-2v2",
    "🛒":"M2 4h3l3 12h11l3-9H6M9 20h1m7 0h1",
    "🍽":"M3 4v5q2 3 4 0V4m-2 0v16M21 4q-5 4-3 10h3m0-10v16M15 12a2.5 4 0 1 1-5 0 2.5 4 0 1 1 5 0",
    "☕":"M3 8h14v5q0 5-5 5H8q-5 0-5-5zM17 9h2a3 3 0 0 1 0 6h-2M2 21h17M8 3v2m4-2v2",
    "🐾":"M12 10c-3 0-8 7-6 9s5 0 6 0 4 2 6 0-3-9-6-9zM3 10v1m6-7v2m6-2v2m6 4v1",
    "🚗":"M3 10l3-6h12l3 6v8H3ZM3 10h18M6 14h2m8 0h2M6 18v2m12-2v2",
    "🔧":"M21 7a6 6 0 0 1-8 7l-7 7-3-3 7-7a6 6 0 0 1 7-8l-4 4 4 4z",
    "🎂":"M3 20v-9h18v9ZM3 15q2 3 5 0 4 3 8 0 3 3 5 0M7 8V6m5 2V3m5 5V6",
    "🎁":"M2 8h20v4H2zm2 4v9h16v-9M12 8v13M12 8c-11 0-4-11 0 0 4-11 11 0 0 0Z",
    "❤":"M12 21C-8 8 6-2 12 7c6-9 20 1 0 14Z",
    "💍":"M18 15a6 6 0 1 1-12 0 6 6 0 1 1 12 0m-6-6-4-4 2-2h4l2 2z",
    "🎉":"M3 21 7 8l9 9zM6 13l5 5m1-12 1-3m3 6 5-5m-2 9 3-1",
    "🎆":"M12 3v4m0 5v9m-9-9h4m10 0h4M5 5l3 3m8 8 3 3M5 19l3-3m8-8 3-3",
    "🌸":"M12 8c-6-10-15 5-4 4-10 7 6 14 4 4 6 10 15-5 4-4 10-7-6-14-4-4Zm0 4h.1",
    "💐":"M6 6q-4-4-4 1t5 3q4-5-1-4ZM16 5q-4-4-4 1t5 3q4-5-1-4ZM6 10l8 11m2-12-5 12m-1-5q-6 0-7-3 5 0 7 3Zm4 0q6 0 7-4-5 0-7 4Z",
    "✈":"m2 13 8-4 1-6q1-2 2 0l1 6 8 4v2l-8-2-1 5 3 2v1l-4-1-4 1v-1l3-2-1-5-8 2z",
    "🚄":"M5 5q0-2 7-2t7 2v11l-2 2H7l-2-2Zm0 6h14M9 14h.1m6 0h.1M8 18l-3 3m11-3 3 3",
    "🏖":"M3 9q5-12 17 4Zm10 2-3 9M5 21q8-4 16 0M14 5q-4 0-5 5",
    "🏕":"M2 20 13 3m9 17L11 3m-8 17h18m-13 0 4-7 4 7",
    "🎬":"M3 9h18v12H3zM3 9 2 5l18-3 1 4zM7 4l3 3m3-4 3 3",
    "🎵":"M8 18V6l12-3v12M8 18a3 2.5 0 1 1-6 0 3 2.5 0 1 1 6 0m12-3a3 2.5 0 1 1-6 0 3 2.5 0 1 1 6 0M8 10l12-3",
    "🎮":"M7 6h10q4 0 5 11-1 4-6-2H8q-5 6-6 2Q3 6 7 6ZM6 11h4m-2-2v4m7-2h.1m2-2h.1",
    "📷":"M3 7h5l2-3h4l2 3h5v13H3zm13 6a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
    "💰":"M8 3h8l-2 4c12 10 5 14-2 14S-7 17 10 7L8 3zm1 4h6m-5 4 2 2 2-2m-4 3h4m-2-1v4",
    "💳":"M2 5h20v14H2zm0 5h20M6 15h3",
    "📈":"m2 17 7-7 5 5 8-9m-6 0h6v6",
    "🏥":"M8 3h8v5h5v8h-5v5H8v-5H3V8h5z",
    "💊":"M4 12 12 4a5.7 5.7 0 0 1 8 8l-8 8a5.7 5.7 0 0 1-8-8Zm4-4 8 8",
    "🏃":"M16 4a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0ZM5 11l4-4 5 1 2 4h5m-9-4-3 6 5 2 2 5m-7-7-3 5H2",
    "🧘":"M14 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM3 15l5-5h8l5 5M9 11v5l-5 4h16l-5-4v-5",
    "😴":"M12 4a9 9 0 1 0 8 12A9 9 0 0 1 12 4ZM16 4h5l-5 6h5",
    "🏸":"M20 4c5 5-5 16-10 11S15-1 20 4ZM10 15l-7 7m13-16 2 2m-6 2 2 2",
    "🖼":"M3 4h18v16H3zm0 12 6-6 5 5 3-3 4 4M16 8h.1",
    "🔕":"M3 3l18 18M7 7q-2 2-2 7l-2 3h13M10 4q8-2 8 9M10 20h4",
  };
  const lineNames = {"🎯":"目标","⭐":"收藏","🔔":"提醒","🔥":"到期","⚡":"闪电","📝":"记录","📌":"置顶","📅":"日历",
    "💼":"工作","💻":"电脑","📊":"统计","🤝":"会面","📄":"文件","🎓":"毕业","📚":"读书","🏆":"奖杯",
    "🏡":"居家","🧺":"家务","🛒":"购物","🍽":"用餐","☕":"咖啡","🐾":"宠物","🚗":"汽车","🔧":"维修",
    "🎂":"生日","🎁":"礼物","❤":"爱心","💍":"婚戒","🎉":"庆祝","🎆":"烟花","🌸":"花朵","💐":"花束",
    "✈":"飞机","🚄":"列车","🏖":"海边","🏕":"露营","🎬":"电影","🎵":"音乐","🎮":"游戏","📷":"相机",
    "💰":"收入","💳":"银行卡","📈":"趋势","🏥":"医疗","💊":"用药","🏃":"运动","🧘":"瑜伽","😴":"睡眠"};
  const normalize = value => String(value || "").replace(/\ufe0f/g, "");
  function icon(value) {
    const glyph = normalize(value);
    return Object.hasOwn(paths, glyph)
      ? `<svg class="dm-inline-icon" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[glyph]}"/></svg>`
      : "";
  }

  const landscape = `<svg viewBox="0 0 360 94" preserveAspectRatio="none" aria-hidden="true" class="ce-landscape">
    <circle cx="228" cy="31" r="18" fill="#ffca6e"/>
    <path d="M177 20q5-1 7 3 3-5 7-4m7-7q3-1 5 2 2-3 4-3" fill="none" stroke="#306654" stroke-width="1.4" stroke-linecap="round"/>
    <path d="M0 94 131 60l37 6 69-34 43 14 80-29v77Z" fill="#bedac3"/>
    <path d="M20 94 131 69l31 1 67-15 22 3 109-34v70Z" fill="#8ab8a6"/>
    <path d="M70 94 212 64l50 4 98-29v55Z" fill="#57947e"/>
    <path d="M122 94 193 78l85-10 82-21v47Z" fill="#235b4b"/>
    <path d="M252 63q61 12 16 31h14q33-21-30-31Z" fill="#f4f7e7"/>
    ${Array.from({length:31}, (_, i) => {
      const x = 152 + i * 6.8;
      if (x > 249 && x < 288) return "";
      return `<path transform="translate(${x} ${89-i*.94}) scale(${.62+i%5*.17})" fill="${i%3 ? "#174c41" : "#397461"}" d="M0 0v-3h-6l4-6h-3l4-6h-2l4-8 4 8H3l4 6H4l4 6H2v3Z"/>`;
    }).join("")}
  </svg>`;

  function mount(root, state, api) {
    if (!getComputedStyle(html).getPropertyValue("--ce-ready").trim()) return;
    const {esc, line, taskIcon, color, meta, events, done, week, rerender} = api;
    const el = (selector, node = root) => node.querySelector(selector);
    const all = (selector, node = root) => [...node.querySelectorAll(selector)];
    const category = ev => state.cats.find(cat => cat.id === ev.cat);
    const eventIcon = ev => taskIcon(ev.emoji || category(ev)?.icon, "calendar");
    const colorOf = ev => color(ev, null, state.cats).hex;
    let edition, fullMonth = false, tab = "布局";
    function apply(value) {
      const modern = html.dataset.uiVersion === "modern";
      edition = modern && Object.hasOwn(labels, value) ? value : modern ? "A" : "classic";
      if (edition === "classic") delete html.dataset.calendarEdition;
      else html.dataset.calendarEdition = edition;
      fullMonth = false;
      tab = "布局";
    }
    function read() { try { return localStorage.getItem(key); } catch { return null; } }
    function restore() {
      const saved = read();
      if (saved && saved !== "classic" && Object.hasOwn(labels,saved) && elSheetReady()) html.dataset.uiVersion = "modern";
      apply(saved);
    }
    restore();
    window.addEventListener("storage", e => {
      if (e.key === key || e.key === "life_hub_ui_version_v1" || !e.key) {
        // A concurrent preference change must never destroy an open draft.
        if (!el(".dm-sheet-form")) { restore(); rerender(); }
      }
    });

    function entry(ev, c) {
      const id = esc(ev.id);
      const stamp = ev.time || c?.targetStr?.slice(5).replace("-", ".") || "全天";
      const note = [category(ev)?.name, ev.desc].filter(Boolean).join(" · ");
      const when = !c || c.isToday ? "今天" : (c.isPast ? "逾期 " : "") + c.absDays + "天";
      return `<div class="ce-row ${ev.completed ? "ce-done" : ""}" style="--dm-event-accent:${colorOf(ev)}">
        <button type="button" data-open-id="${id}" title="${esc([ev.title, c?.targetStr, ev.time, note].filter(Boolean).join(" · "))}">
          <time>${esc(stamp)}</time><span class="ce-icon">${eventIcon(ev)}</span>
          <span class="ce-main"><b>${esc(ev.title)} ${ev.pinned ? line("pin") : ""}</b>
            <small>${edition === "A" ? esc(stamp) + "  ·  " : ""}${esc(note)}</small></span>
          <span class="ce-when ${c?.isDue ? "ce-urgent" : ""}">${ev.completed ? "已完成" : c ? when : ""}</span>
        </button>
        <button type="button" class="dm-chk-btn" ${ev.completed ? "data-ev-undone" : "data-ev-done"}="${id}" title="${ev.completed ? "恢复为未完成" : "标记已完成"}">${line("check")}</button>
      </div>`;
    }

    function weekStrip() {
      const [y,m,d] = state.selDate.split("-").map(Number);
      const monday = d - (new Date(y,m-1,d).getDay()+6)%7;
      return `<div class="ce-week">${Array.from({length:7}, (_, i) => {
        const day = new Date(y,m-1,monday+i);
        const parts = [day.getFullYear(), day.getMonth()+1, day.getDate()];
        const info = meta(...parts);
        const marks = events(state.events, ...parts).slice(0,3).map(ev => `<i style="background:${colorOf(ev)}"></i>`).join("");
        return `<button type="button" data-cal-date="${info.ds}" title="${esc(info.ds + " · " + info.lunarFull)}" aria-pressed="${info.ds === state.selDate}">${"一二三四五六日"[i]}<b>${parts[2]}</b><span>${marks}</span></button>`;
      }).join("")}</div>`;
    }

    function board({t, todayMeta, todayBadge, calBlockHtml, calDockHtml, upcoming, wCity, weatherSymbol, weatherHtml}) {
      const {layout, calDock, selDate} = state;
      const split = layout === "split";
      const planner = ((split && edition === "B") || layout === "classic") && !state.searchOpen;
      const weekly = split && edition === "C" && !fullMonth;
      const w = state.weather?.current;
      const lunar = todayMeta.lunarFull ? "农历" + esc(todayMeta.lunarFull) : "";
      const weekday = week[t.getDay()] + todayBadge;
      const weather = `<button type="button" class="ce-weather" data-ce-weather title="天气详情">${weatherSymbol} ${esc(wCity)} ${w?.temp != null ? Math.round(w.temp) + "°" : "--"}</button>`;
      const hero = `<section class="ce-hero">
        ${edition === "A" ? landscape : ""}
        <strong>${t.getDate()}</strong>
        <div class="ce-date">
          <b>${edition === "A" ? weekday+"　·　"+(t.getMonth()+1)+" 月" : (t.getMonth()+1)+" 月 "+t.getDate()+" 日　"+weekday}</b>
          <small>${lunar}</small>
        </div>
        <span class="ce-quote" title="${esc(state.quote)}">${esc(state.quote)}</span>
        ${weather}
        ${split && edition === "C" ? `<button type="button" class="ce-month" data-ce-month>${line("calendar")} ${fullMonth ? "返回首页" : "完整月历"}</button>` : ""}
      </section>`;
      let rows = upcoming.map(({ev, c}) => entry(ev,c)).join("");
      let heading = `<b>即将到来 <small>${upcoming.length}</small></b><button type="button" data-view="timeline">全部 ${line("right")}</button>`;
      if (planner) {
        const parts = selDate.split("-").map(Number);
        const selected = [...events(state.events,...parts),...done(state.events,...parts)];
        rows = selected.map(ev => entry(ev)).join("");
        heading = `<b>${selDate === todayMeta.ds ? "当天计划" : esc(selDate.slice(5))+" 计划"}</b><button type="button" data-act="add">${line("plus")} 添加</button>`;
      }
      const quick = ((split && edition !== "A") || layout === "classic") && calDock !== "day";
      const list = `<section class="ce-agenda"><div class="ce-heading">${heading}</div>
        <div class="ce-list" role="region" tabindex="0" aria-label="事件清单">${rows || `<div class="ce-empty">${line("calendar")} ${state.query ? "没有匹配的事件" : "今天没有待办，享受空闲时光。"}<button type="button" data-act="add">新建事件</button></div>`}</div>
        ${quick ? `<form data-qadd-form="1" class="dm-qadd">${line("plus")}<input name="title" maxlength="28" placeholder="快速记录，回车添加" title="添加到 ${esc(selDate)}"><button type="button" data-act="add" title="详细新建">${line("pencil")}</button></form>` : ""}
      </section>`;
      return `<div class="ce-board ce-${layout} ${weekly ? "ce-weekly" : ""}" data-ce-dock="${esc(calDock)}">
        ${hero} ${weekly ? weekStrip() : calBlockHtml} ${list} ${calDockHtml}
        <template id="ceWeather">${weatherHtml}</template>
      </div>`;
    }

    function settings(body) {
      const chooser = `<div class="dm-f ce-editions"><label>设计风格 · 仅此日历</label><div class="dm-set-grid">${Object.entries(labels).map(([id, name]) =>
        `<button type="button" class="dm-set-pill ${id === edition ? "active" : ""}" data-ce-edition="${id}" aria-pressed="${id === edition}">${id === "classic" ? "" : id + " "}${name}</button>`
      ).join("")}</div></div>`;
      body.insertAdjacentHTML("afterbegin", chooser);
      if (edition === "classic") return;
      // Preserve original controls/handlers and all values. Only group them by tab.
      const groups = {"字体":"[data-dm-font],[data-dm-tcolor]", "背景":"[data-bg-url-inp],[data-bg-blur],[data-bg-alpha]",
        "窗口":"[data-desk-scale],[data-desk-snap],[data-desk-layer]", "同步与提醒":"[data-dm-autosync]"};
      for (const section of body.children) {
        if (el("[data-dm-theme]", section)) { section.hidden = true; continue; }
        const group = Object.entries(groups).find(([,selector]) => el(selector,section))?.[0] || "布局";
        section.dataset.ceGroup = group;
        section.hidden = group !== tab;
      }
      body.insertAdjacentHTML("beforebegin", `<nav class="ce-tabs" aria-label="设置分区">${["布局", ...Object.keys(groups)].map(name =>
        `<button type="button" data-ce-tab="${name}" aria-pressed="${name === tab}">${name}</button>`).join("")}</nav>`);
      el("[data-dm-layout]").closest(".dm-f").querySelector("label").textContent = "日历布局";
      el("[data-dm-dock]").closest(".dm-f").querySelector("label").textContent = "扩展卡";
      all("[data-dm-dock]").forEach(b => b.textContent = ({day:"快记",alarm:"周期提醒",moyu:"工作进度",year:"年度进度",none:"留白"})[b.dataset.dmDock]);
      for (const b of all("[data-dm-autosync],[data-dm-sound],[data-dm-font],label:has([data-bg-file])",body)) {
        const text = b.firstChild;
        if (text.nodeType === 3) text.nodeValue = text.nodeValue.replace(/^[☁🔔🔕🖼]\ufe0f?\s*/u,"");
      }
    }

    function studio(form) {
      const input = el("[data-icon-custom]",form);
      const value = input.value.trim();
      const col = colorOf({cat:form.elements.cat?.value, color:form.elements.color.value});
      form.style.setProperty("--dm-event-accent",col);
      for (const box of all("[data-icon-prev], [data-ce-preview]",form)) box.innerHTML = taskIcon(value,"calendar");
      for (const button of all("[data-pick-icon]",form)) {
        const glyph = button.dataset.pickIcon;
        button.innerHTML = taskIcon(glyph,"calendar");
        button.title = lineNames[normalize(glyph)] || glyph;
        button.classList.toggle("active",value === glyph);
        button.setAttribute("aria-pressed", String(value === glyph));
      }
      for (const button of all("[data-ce-cat]",form)) button.setAttribute("aria-pressed", String(form.elements.cat.value === button.dataset.ceCat));
      const repeat = form.elements.repeat;
      if (repeat) el("[data-ce-repeat]",form).textContent = repeat.selectedOptions[0]?.textContent || "";
    }

    function editor(form) {
      const body = el(".dm-sheet-b",form);
      const cat = form.elements.cat;
      const title = form.elements.title.closest(".dm-f");
      title.classList.add("ce-title");
      title.insertAdjacentHTML("afterbegin",`<button type="button" class="ce-icon" data-ce-preview title="更换事件图标"></button>`);
      form.elements.date.closest(".dm-f2").after(form.elements.desc.closest(".dm-f"));
      const categoryBox = cat.closest(".dm-f");
      const group = categoryBox.parentElement;
      cat.hidden = true;
      categoryBox.insertAdjacentHTML("beforeend",`<div class="ce-options">${state.cats.map(c =>
        `<button type="button" data-ce-cat="${esc(c.id)}">${taskIcon(c.icon,"tag")} ${esc(c.name)}</button>`).join("")}</div>`);
      group.before(categoryBox);
      const folds = document.createElement("div");
      folds.className = "ce-folds";
      folds.innerHTML = `<details><summary>图标与颜色</summary></details><details><summary>重复与提醒 <span data-ce-repeat></span></summary></details>`;
      group.before(folds);
      folds.firstChild.append(el(".dm-icon-studio",form).closest(".dm-f"),el(".dm-palette",form).closest(".dm-f"));
      folds.lastChild.append(form.elements.repeat.closest(".dm-f"),el(".dm-rep-hint",form));
      group.remove();
      body.lastElementChild.classList.add("ce-checks");
    }

    function categories(form) {
      const body = el(".dm-sheet-b", form);
      el("[data-del-cat]",form)?.closest(".dm-f")?.remove();
      const items = state.cats.map(cat =>
        `<div class="ce-category" style="--dm-event-accent:${colorOf({cat:cat.id})}"><span class="ce-icon">${taskIcon(cat.icon,"tag")}</span><b>${esc(cat.name)}</b>
          <small>${state.events.filter(ev => ev.cat === cat.id).length} 件</small>
          ${cat.builtin ? "内置" : `<button type="button" class="dm-mini-act danger" data-del-cat="${esc(cat.id)}">删除</button>`}</div>`).join("");
      const details = document.createElement("details");
      details.innerHTML = "<summary>＋ 新建分类</summary>";
      details.append(...all(":scope > .dm-f",body));
      body.insertAdjacentHTML("afterbegin", items);
      body.append(details);
      const submit = el('[type="submit"]',form);
      submit.hidden = true;
      details.addEventListener("toggle", () => {
        submit.hidden = !details.open;
        if (details.open) form.elements.name.focus();
      });
      form.elements.name.addEventListener("invalid", () => { details.open = true; });
    }

    function decorate(scope) {
      const body = el('[data-dm-modal="settings"] .dm-sheet-b',scope);
      if (body) settings(body);
      else if (scope === root) tab = "布局";
      if (edition === "classic") return;
      const form = el(".dm-sheet-form",scope);
      if (form) {
        if (form.hasAttribute("data-ev-form")) editor(form);
        else categories(form);
        studio(form);
      }
      if (scope === root) {
        const tags = el(".dm-foot [data-act='add-cat']");
        tags.innerHTML = line("tag")+" 分类管理";
        for (const button of all(".dm-fbtn")) button.setAttribute("aria-label",button.textContent.trim());
        for (const element of all(":scope > :not(.dm-sheet-mask)")) element.inert = !!el(".dm-sheet-mask");
        const dialog = el(".dm-sheet");
        if (dialog) {
          for (const field of all(".dm-f > :is(input,select)",dialog)) {
            const label = el("label",field.parentElement);
            if (label && !field.hasAttribute("aria-label")) field.setAttribute("aria-label",label.textContent);
          }
          const focus = el('[name="title"]',dialog) || el(".dm-sheet-x",dialog);
          focus?.focus({preventScroll:true});
        }
      }
      const weather = el(".ce-side .ce-weather",scope);
      if (weather) el(".ce-side .dm-cal-label",scope)?.after(weather);
      const dock = el(".dm-cal-dock",scope);
      if (dock) {
        const percentage = el(".dm-dock-pct",dock);
        if (percentage && el(".ce-weekly",scope) && state.calDock === "moyu") {
          const ring = el(".dm-dock-bar",dock);
          ring.classList.add("ce-ring");
          ring.style.setProperty("--ce-value", percentage.textContent);
          ring.replaceChildren(percentage);
        }
        const heading = el(".dm-dock-title",dock);
        if (heading && heading.firstChild?.nodeType === 3) {
          heading.firstChild.nodeValue = heading.firstChild.nodeValue.replace(/^\p{Extended_Pictographic}\ufe0f?\s*/u,"");
          heading.insertAdjacentHTML("afterbegin",line("clock")+" ");
        }
        for (const button of all("[data-dock-alm-tpl]",dock)) {
          button.textContent = button.textContent.replace(/[📝📊📑]/gu,"");
          button.insertAdjacentHTML("afterbegin",line("bell")+" ");
        }
      }
      for (const row of all(".dm-tl-row,.dm-day-mid,.dm-sq-num[data-open-id]",scope)) {
        row.tabIndex = 0;
        if (!row.classList.contains("dm-tl-row")) row.setAttribute("role","button");
        const ev = state.events.find(item => item.id === row.dataset.openId);
        const desc = el(".dm-tl-desc",row);
        if (desc && ev && !ev.completed) desc.textContent = [ev.time, category(ev)?.name, desc.textContent].filter(Boolean).join(" · ");
      }
      for (const node of all(".dm-due-tag,.dm-hist-note span,.dm-day-sec,.dm-tl-motto,.dm-sq-tag,.dm-sq-num + div,.dm-cat[data-filter='due']",scope)) {
        for (const child of node.childNodes) if (child.nodeType === 3) child.nodeValue = child.nodeValue.replace(/[🔥🗂📌⏰]\ufe0f?/gu,"");
      }
      if (edition === "A") el(".dm-sq",scope)?.insertAdjacentHTML("afterbegin",landscape);
    }

    // Additional previews/confirmations delegate back to the original controls.
    let confirmed = null;
    function prompt(button, title, content, action, danger = false) {
      const dialog = document.createElement("dialog");
      dialog.className = "ce-prompt";
      dialog.setAttribute("aria-label", title);
      dialog.innerHTML = `<div class="dm-sheet-h"><b>${esc(title)}</b><button type="button" class="dm-sheet-x" title="关闭" data-ce-close>${line("close")}</button></div>
        <div class="dm-sheet-b">${content}</div><div class="dm-sheet-f">
        <button type="button" class="dm-btn" data-ce-close>${action ? "取消" : "关闭"}</button>
        ${action ? `<button type="button" class="dm-btn ${danger ? "danger" : "primary"}" data-ce-ok>${action}</button>` : ""}</div>`;
      root.append(dialog);
      dialog.addEventListener("close", () => dialog.remove());
      dialog.addEventListener("click", e => {
        if (e.target.closest("[data-ce-close]")) dialog.close();
        if (e.target.closest("[data-ce-ok]")) {
          dialog.close();
          if (!button.isConnected) return;
          confirmed = button;
          try { button.click(); } finally { confirmed = null; }
        }
      });
      dialog.showModal();
    }
    document.addEventListener("keydown", e => {
      if (edition === "classic") return;
      if (e.isComposing || e.keyCode === 229) return;
      if (el(".ce-prompt[open]")) {
        if (e.key === "Escape") { e.preventDefault(); el(".ce-prompt[open]").close(); }
        e.stopPropagation();
        return;
      }
      if (e.target.matches(".dm-tl-row,.dm-day-mid,.dm-sq-num[data-open-id]") && ["Enter"," "].includes(e.key)) {
        e.preventDefault();
        e.target.click();
      }
    },true);

    root.addEventListener("click", e => {
      const target = e.target;
      const choice = target.closest("[data-ce-edition]");
      if (choice) {
        if (html.dataset.uiVersion === "classic" && choice.dataset.ceEdition !== "classic" && elSheetReady()) {
          // Local opt-in only: don't write the global hub's view setting.
          html.dataset.uiVersion = "modern";
        }
        apply(choice.dataset.ceEdition);
        try { localStorage.setItem(key,edition); } catch {}
        rerender();
        el("[data-ce-edition].active")?.focus({preventScroll:true});
        return;
      }
      if (edition === "classic") return;
      const tabButton = target.closest("[data-ce-tab]");
      if (tabButton) {
        tab = tabButton.dataset.ceTab;
        all("[data-ce-group]").forEach(section => section.hidden = section.dataset.ceGroup !== tab);
        all("[data-ce-tab]").forEach(b => b.setAttribute("aria-pressed",String(b === tabButton)));
        el(".dm-sheet-b").scrollTop = 0;
      }
      if (target.closest("[data-ce-month]")) { fullMonth = !fullMonth; rerender(); return; }
      if (target.closest("[data-ce-weather]")) prompt(null,"天气详情",el("#ceWeather").innerHTML);
      const cat = target.closest("[data-ce-cat]");
      if (cat) {
        const select = el('select[name="cat"]');
        select.value = cat.dataset.ceCat;
        select.dispatchEvent(new Event("change",{bubbles:true}));
      }
      if (target.closest("[data-ce-preview]")) {
        const first = el(".ce-folds details");
        first.open = true;
        first.scrollIntoView({block:"nearest"});
      }
      const destroy = target.closest("[data-del-cat],[data-ev-del]");
      if (!confirmed && destroy) {
        e.stopImmediatePropagation();
        const item = destroy.hasAttribute("data-del-cat")
          ? state.cats.find(c => c.id === destroy.dataset.delCat)
          : state.events.find(ev => ev.id === destroy.dataset.evDel);
        if (item) prompt(destroy, destroy.hasAttribute("data-del-cat") ? "删除分类" : "删除事件",
          `<p>确认删除「${esc(item.name || item.title)}」？</p>${destroy.hasAttribute("data-del-cat") ? "原事件将归入「生活」。" : "删除后无法恢复。" }`, "删除", true);
      }
      const hide = target.closest('[data-act="hide"]');
      if (!confirmed && hide) {
        e.stopImmediatePropagation();
        prompt(hide,"隐藏挂件","隐藏后可通过 Alt + Shift + D 再次显示日历。","隐藏挂件");
      }
      const sync = target.closest('[data-act="sync"]');
      if (!confirmed && sync) {
        e.stopImmediatePropagation();
        const msg = ({off:"需先在主站或顶部挂件设置同步口令。",error:"上次同步失败，请检查网络后重试。",syncing:"正在同步…",synced:"已配置云同步。"})[state.syncStatus];
        prompt(sync,"云同步",`<p>${msg}</p>自动同步：${state.autoSync ? "开" : "关"}。立即同步会将本机数据推送到云端。`, state.syncStatus === "syncing" ? "" : "立即同步");
      }
    },true);
    for (const type of ["click","input","change"]) {
      // Run after the original form handlers have resolved colors, icons and suggested values.
      document.addEventListener(type, e => {
        const form = e.target.closest(".dm-sheet-form");
        if (edition !== "classic" && form && root.contains(form) && e.target.closest("[data-icon-tab],[data-pick-icon],[data-pick-color],input,select")) {
          studio(form);
        }
      });
    }
    return { get active() {return edition !== "classic";}, board, decorate };
  }
  function elSheetReady() {return !!document.querySelector("#ui-v2-css")?.sheet?.cssRules.length;}
  window.CalendarEditions = {mount,icon};
})();
