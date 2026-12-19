/* 生活晴雨表 · 闹钟与周期提醒核心引擎 (v1.4.1)
 * 共享给 widget.html（常驻后台监测）、alarms.html（管理窗口）与 alarm_ring.html（强提醒置顶弹窗）
 */
(() => {
  "use strict";

  const ALARMS_KEY = "life_hub_alarms_v1";
  const RUNTIME_KEY = "life_hub_alarms_runtime_v1";
  const WEEK_NAMES = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

  // 中国大陆国务院办公厅放假与调休安排（2025-2028）
  const CN_OFF_RANGES = [
    ["2025-01-01", "2025-01-01"], ["2025-01-28", "2025-02-04"], ["2025-04-04", "2025-04-06"],
    ["2025-05-01", "2025-05-05"], ["2025-05-31", "2025-06-02"], ["2025-10-01", "2025-10-08"],
    ["2026-01-01", "2026-01-03"], ["2026-02-15", "2026-02-23"], ["2026-04-04", "2026-04-06"],
    ["2026-05-01", "2026-05-05"], ["2026-06-19", "2026-06-21"], ["2026-09-25", "2026-09-27"],
    ["2026-10-01", "2026-10-07"],
    ["2027-01-01", "2027-01-03"], ["2027-02-05", "2027-02-13"], ["2027-04-03", "2027-04-05"],
    ["2027-05-01", "2027-05-05"], ["2027-06-09", "2027-06-09"], ["2027-09-15", "2027-09-15"],
    ["2027-10-01", "2027-10-07"],
    ["2028-01-01", "2028-01-03"], ["2028-01-25", "2028-02-02"], ["2028-04-02", "2028-04-04"],
    ["2028-05-01", "2028-05-05"], ["2028-05-27", "2028-05-29"], ["2028-10-01", "2028-10-08"],
  ];
  const CN_WORK_DAYS = new Set([
    "2025-01-26", "2025-02-08", "2025-04-27", "2025-09-28", "2025-10-11",
    "2026-01-04", "2026-02-14", "2026-02-28", "2026-05-09", "2026-09-20", "2026-10-10",
    "2027-01-31", "2027-02-14", "2027-05-08", "2027-09-26", "2027-10-09",
    "2028-01-22", "2028-02-05", "2028-04-01", "2028-04-29", "2028-09-30", "2028-10-14",
  ]);
  const CN_OFF_DAYS = new Set();
  const pad2 = (n) => String(n).padStart(2, "0");
  const dateStr = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

  (() => {
    for (const [s, e] of CN_OFF_RANGES) {
      const [sy, sm, sd] = s.split("-").map(Number);
      const [ey, em, ed] = e.split("-").map(Number);
      const cur = new Date(sy, sm - 1, sd);
      const end = new Date(ey, em - 1, ed);
      while (cur <= end) {
        CN_OFF_DAYS.add(dateStr(cur));
        cur.setDate(cur.getDate() + 1);
      }
    }
  })();

  const REPEAT_OPTIONS = [
    { id: "workday", label: "法定工作日（含调休）" },
    { id: "daily", label: "每天" },
    { id: "weekly", label: "每周指定天" },
    { id: "monthly", label: "每月指定日" },
    { id: "month_last_workday", label: "每月最后工作日" },
    { id: "once", label: "单次提醒" },
  ];

  const SOUND_OPTIONS = [
    { id: "chime", label: "🎐 清脆风铃" },
    { id: "melody", label: "🎵 轻快提醒" },
    { id: "urgent", label: "⏰ 紧急双响" },
    { id: "mute", label: "🔕 静音" },
  ];

  const REMIND_MODE_OPTIONS = [
    { id: "pet", label: "🐾 噜噜桌宠提醒（异常自动回退弹窗）" },
    { id: "popup", label: "🔔 右下角自定义弹窗（提前提醒也弹窗，到点可贪睡）" },
    { id: "system", label: "💬 Windows 系统通知" },
  ];

  const TEMPLATES = [
    { icon: "📝", title: "填写每日日报", note: "总结今日进展与明日工作计划", time: "16:45", repeat: "workday", weekdays: [1, 2, 3, 4, 5], monthDay: 28, strong: true, sound: "chime", aheadMin: 5, catchUp: true, url: "" },
    { icon: "📊", title: "提交本周周报", note: "整理本周成果、问题与下周排期", time: "16:30", repeat: "weekly", weekdays: [5], monthDay: 28, strong: true, sound: "melody", aheadMin: 15, catchUp: true, url: "" },
    { icon: "📑", title: "提交月度总结/月报", note: "月末最后工作日汇总本月指标与复盘", time: "16:00", repeat: "month_last_workday", weekdays: [5], monthDay: 28, strong: true, sound: "urgent", aheadMin: 15, catchUp: true, url: "" },
    { icon: "🏢", title: "上班 / 下班考勤打卡", note: "别忘了手机或门禁打卡！", time: "17:02", repeat: "workday", weekdays: [1, 2, 3, 4, 5], monthDay: 1, strong: true, sound: "chime", aheadMin: 0, catchUp: false, url: "" },
    { icon: "💧", title: "起来喝水 · 远眺护眼", note: "补充水分、活动肩颈 2 分钟", time: "15:00", repeat: "workday", weekdays: [1, 2, 3, 4, 5], monthDay: 1, strong: true, sound: "chime", aheadMin: 0, catchUp: false, url: "" },
  ];

  function isLegalWorkday(d) {
    const ds = dateStr(d);
    if (CN_OFF_DAYS.has(ds)) return false;
    if (CN_WORK_DAYS.has(ds)) return true;
    const dow = d.getDay();
    return dow >= 1 && dow <= 5;
  }

  function lastWorkdayOfMonth(year, month1) {
    const lastDay = new Date(year, month1, 0).getDate();
    for (let day = lastDay; day >= 1; day--) {
      const dt = new Date(year, month1 - 1, day);
      if (isLegalWorkday(dt)) return day;
    }
    return lastDay;
  }

  function parseTimeHM(str) {
    const m = String(str || "09:00").trim().replace("：", ":").match(/^(\d{1,2}):?(\d{2})$/);
    if (!m) return { h: 9, m: 0, mins: 540, text: "09:00" };
    const h = Math.min(23, Math.max(0, Number(m[1])));
    const min = Math.min(59, Math.max(0, Number(m[2])));
    return { h, m: min, mins: h * 60 + min, text: `${pad2(h)}:${pad2(min)}` };
  }

  function normalizeAlarm(raw = {}) {
    const hm = parseTimeHM(raw.time || "16:45");
    const repeat = REPEAT_OPTIONS.some((x) => x.id === raw.repeat) ? raw.repeat : "workday";
    const weekdays = Array.isArray(raw.weekdays) && raw.weekdays.length
      ? Array.from(new Set(raw.weekdays.map(Number).filter((x) => x >= 0 && x <= 6))).sort((a, b) => a - b)
      : [5];
    const monthDay = Math.min(31, Math.max(1, Number(raw.monthDay) || 28));
    const sound = SOUND_OPTIONS.some((x) => x.id === raw.sound) ? raw.sound : "chime";
    const aheadMin = [0, 5, 10, 15].includes(Number(raw.aheadMin)) ? Number(raw.aheadMin) : 0;
    const url = /^https?:\/\//i.test(String(raw.url || "").trim()) ? String(raw.url).trim() : "";
    const remindMode = ["pet", "popup", "system"].includes(raw.remindMode)
      ? raw.remindMode
      : (raw.strong === false ? "system" : "popup");
    const prevRemindMode = ["pet", "popup", "system"].includes(raw.prevRemindMode) ? raw.prevRemindMode : "";
    const strong = remindMode !== "system";
    return {
      id: String(raw.id || `alm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
      icon: String(raw.icon || "⏰").trim().slice(0, 4) || "⏰",
      title: String(raw.title || "定时提醒").trim().slice(0, 60) || "定时提醒",
      note: String(raw.note || "").trim().slice(0, 160),
      url,
      time: hm.text,
      repeat,
      weekdays,
      monthDay,
      onceDate: String(raw.onceDate || dateStr(new Date())).slice(0, 10),
      strong,
      remindMode,
      prevRemindMode,
      sound,
      aheadMin,
      catchUp: raw.catchUp !== false,
      enabled: raw.enabled !== false,
    };
  }

  function loadAlarms() {
    try {
      const raw = JSON.parse(localStorage.getItem(ALARMS_KEY) || "[]");
      if (!Array.isArray(raw)) return [];
      return raw.map(normalizeAlarm);
    } catch {
      return [];
    }
  }

  function saveAlarms(list) {
    const clean = (Array.isArray(list) ? list : []).map(normalizeAlarm);
    try { localStorage.setItem(ALARMS_KEY, JSON.stringify(clean)); } catch {}
    try { window.dispatchEvent(new CustomEvent("alarms:changed")); } catch {}
    try { window.desktopWidget?.broadcastStorage?.(); } catch {}
    return clean;
  }

  function loadRuntime() {
    try {
      const r = JSON.parse(localStorage.getItem(RUNTIME_KEY) || "{}");
      return {
        fired: r.fired && typeof r.fired === "object" ? r.fired : {},
        done: r.done && typeof r.done === "object" ? r.done : {},
        snoozes: Array.isArray(r.snoozes) ? r.snoozes : [],
      };
    } catch {
      return { fired: {}, done: {}, snoozes: [] };
    }
  }

  function saveRuntime(rt) {
    // Prune fired/done keys older than 2 days
    const today = dateStr(new Date());
    const yest = dateStr(new Date(Date.now() - 86400000));
    for (const map of [rt.fired, rt.done]) {
      for (const k of Object.keys(map)) {
        if (!k.includes(today) && !k.includes(yest)) delete map[k];
      }
    }
    try { localStorage.setItem(RUNTIME_KEY, JSON.stringify(rt)); } catch {}
  }

  function matchesDate(alarm, d) {
    const ds = dateStr(d);
    if (alarm.repeat === "daily") return true;
    if (alarm.repeat === "workday") return isLegalWorkday(d);
    if (alarm.repeat === "weekly") return (alarm.weekdays || [5]).includes(d.getDay());
    if (alarm.repeat === "monthly") {
      const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      return d.getDate() === Math.min(alarm.monthDay || 1, last);
    }
    if (alarm.repeat === "month_last_workday") {
      return d.getDate() === lastWorkdayOfMonth(d.getFullYear(), d.getMonth() + 1);
    }
    if (alarm.repeat === "once") return ds === alarm.onceDate;
    return false;
  }

  function repeatSummary(alarm) {
    if (alarm.repeat === "daily") return "每天";
    if (alarm.repeat === "workday") return "法定工作日";
    if (alarm.repeat === "weekly") {
      const days = (alarm.weekdays || [5]).map((i) => WEEK_NAMES[i]).join("、");
      return `每${days}`;
    }
    if (alarm.repeat === "monthly") return `每月 ${alarm.monthDay} 日`;
    if (alarm.repeat === "month_last_workday") return "每月最后工作日";
    if (alarm.repeat === "once") return `单次 ${alarm.onceDate}`;
    return "定时";
  }

  function getNextTrigger(alarm, now = new Date()) {
    if (!alarm || !alarm.enabled) return null;
    const hm = parseTimeHM(alarm.time);
    const rt = loadRuntime();
    const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    for (let offset = 0; offset <= 370; offset++) {
      const d = new Date(base.getTime() + offset * 86400000);
      if (!matchesDate(alarm, d)) continue;
      const ds = dateStr(d);
      if (offset === 0 && rt.done[`${alarm.id}|${ds}`]) continue;
      const fireDt = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hm.h, hm.m, 0, 0);
      if (fireDt.getTime() > now.getTime() - 30000) {
        return fireDt;
      }
    }
    return null;
  }

  function formatCountdown(targetDate, now = new Date()) {
    if (!targetDate) return "未开启";
    const diffMs = targetDate.getTime() - now.getTime();
    if (diffMs <= 0) return "即将响铃";
    const totalMin = Math.ceil(diffMs / 60000);
    if (totalMin < 60) return `${totalMin} 分钟后`;
    const hours = Math.floor(totalMin / 60);
    const mins = totalMin % 60;
    if (hours < 24) return mins ? `${hours}小时${mins}分后` : `${hours}小时后`;
    const days = Math.floor(hours / 24);
    const remH = hours % 24;
    return remH ? `${days}天${remH}小时后` : `${days}天后`;
  }

  function getNextUpcomingAlarm(now = new Date()) {
    const alarms = loadAlarms().filter((a) => a.enabled);
    let best = null;
    for (const a of alarms) {
      const dt = getNextTrigger(a, now);
      if (!dt) continue;
      if (!best || dt.getTime() < best.at.getTime()) {
        best = { alarm: a, at: dt, text: formatCountdown(dt, now) };
      }
    }
    return best;
  }

  function isDoneToday(alarmId, now = new Date()) {
    const rt = loadRuntime();
    return Boolean(rt.done[`${alarmId}|${dateStr(now)}`]);
  }

  function markDone(alarmId, now = new Date()) {
    const rt = loadRuntime();
    const ds = dateStr(now);
    rt.done[`${alarmId}|${ds}`] = Date.now();
    rt.fired[`${alarmId}|${ds}|due`] = Date.now();
    rt.fired[`${alarmId}|${ds}|catchup`] = Date.now();
    rt.snoozes = rt.snoozes.filter((s) => s.alarmId !== alarmId);
    saveRuntime(rt);
    // Disable one-time alarms once marked done
    const list = loadAlarms();
    const target = list.find((a) => a.id === alarmId);
    if (target && target.repeat === "once" && target.enabled) {
      saveAlarms(list.map((a) => (a.id === alarmId ? { ...a, enabled: false } : a)));
    } else {
      try { window.dispatchEvent(new CustomEvent("alarms:changed")); } catch {}
    }
  }

  function snooze(alarm, minutes = 10) {
    if (!alarm?.enabled) return;
    if (!alarm || !alarm.id) return;
    const rt = loadRuntime();
    rt.snoozes = rt.snoozes.filter((s) => s.alarmId !== alarm.id);
    rt.snoozes.push({
      alarmId: alarm.id,
      triggerAt: Date.now() + Math.max(1, Number(minutes) || 10) * 60000,
      minutes: Number(minutes) || 10,
    });
    saveRuntime(rt);
    try { window.dispatchEvent(new CustomEvent("alarms:changed")); } catch {}
  }

  function playSound(kind = "chime") {
    if (kind === "mute") return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const now = ctx.currentTime;
      const playTone = (freq, start, dur, vol = 0.14, type = "sine") => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now + start);
        gain.gain.setValueAtTime(0.0001, now + start);
        gain.gain.exponentialRampToValueAtTime(vol, now + start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + start);
        osc.stop(now + start + dur + 0.03);
      };

      if (kind === "melody") {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => playTone(f, i * 0.12, 0.28, 0.14, "triangle"));
      } else if (kind === "urgent") {
        playTone(880, 0, 0.16, 0.16, "square");
        playTone(1174.66, 0.2, 0.18, 0.16, "square");
        playTone(880, 0.52, 0.16, 0.16, "square");
        playTone(1174.66, 0.72, 0.22, 0.16, "square");
      } else {
        // chime
        playTone(783.99, 0, 0.45, 0.14, "sine");
        playTone(1046.5, 0.16, 0.55, 0.14, "sine");
        playTone(1318.5, 0.34, 0.7, 0.12, "sine");
      }
      setTimeout(() => { try { ctx.close(); } catch {} }, 1600);
    } catch {}
  }

  function tick(onTrigger) {
    if (typeof onTrigger !== "function") return;
    const now = new Date();
    const nowMs = now.getTime();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const today = dateStr(now);
    const alarms = loadAlarms();
    const rt = loadRuntime();
    let rtDirty = false;

    // 1. Check snoozed alarms
    const dueSnoozes = [];
    const remainSnoozes = [];
    for (const s of rt.snoozes) {
      if (nowMs >= Number(s.triggerAt || 0)) dueSnoozes.push(s);
      else remainSnoozes.push(s);
    }
    if (dueSnoozes.length) {
      rt.snoozes = remainSnoozes;
      rtDirty = true;
      for (const s of dueSnoozes) {
        const alarm = alarms.find((a) => a.id === s.alarmId);
        if (alarm?.enabled && !rt.done[`${alarm.id}|${today}`]) {
          onTrigger({ alarm, stage: "snooze", label: `贪睡 ${s.minutes || 10} 分钟后再提醒` });
        }
      }
    }

    // 2. Check scheduled alarms matching today
    for (const alarm of alarms) {
      if (!alarm.enabled) continue;
      if (!matchesDate(alarm, now)) continue;
      if (rt.done[`${alarm.id}|${today}`]) continue;

      const hm = parseTimeHM(alarm.time);
      const diff = hm.mins - nowMin; // >0 before, 0 exact, <0 past

      // Advance preview notice
      if (alarm.aheadMin > 0 && diff > 0 && diff <= alarm.aheadMin) {
        const k = `${alarm.id}|${today}|ahead`;
        if (!rt.fired[k]) {
          rt.fired[k] = nowMs;
          rtDirty = true;
          onTrigger({ alarm, stage: "ahead", label: `还有 ${diff} 分钟（${alarm.time}）` });
        }
        continue;
      }

      // Exact due window (0..2 mins after target time)
      if (diff <= 0 && diff >= -2) {
        const k = `${alarm.id}|${today}|due`;
        if (!rt.fired[k]) {
          rt.fired[k] = nowMs;
          rtDirty = true;
          onTrigger({ alarm, stage: "due", label: `${alarm.time} 到点提醒` });
        }
        continue;
      }

      // Missed catch-up after sleep/reboot (only if never fired due today and catchUp enabled)
      if (diff < -2 && alarm.catchUp) {
        const kDue = `${alarm.id}|${today}|due`;
        const kCatch = `${alarm.id}|${today}|catchup`;
        if (!rt.fired[kDue] && !rt.fired[kCatch]) {
          rt.fired[kCatch] = nowMs;
          rtDirty = true;
          onTrigger({ alarm, stage: "catchup", label: `原定 ${alarm.time} · 漏响补提` });
        }
      }
    }

    if (rtDirty) saveRuntime(rt);
  }

  window.AlarmEngine = {
    ALARMS_KEY,
    REPEAT_OPTIONS,
    SOUND_OPTIONS,
    REMIND_MODE_OPTIONS,
    TEMPLATES,
    WEEK_NAMES,
    isLegalWorkday,
    lastWorkdayOfMonth,
    loadAlarms,
    saveAlarms,
    normalizeAlarm,
    matchesDate,
    repeatSummary,
    getNextTrigger,
    formatCountdown,
    getNextUpcomingAlarm,
    isDoneToday,
    markDone,
    snooze,
    playSound,
    tick,
  };
})();
