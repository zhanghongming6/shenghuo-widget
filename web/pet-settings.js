/* 生活晴雨表 · 噜噜桌宠设置、今日事项聚合、日历后台提醒与生活联动模块 (v1.5.0)
 * 遵循 docs/ui-guidelines.md UI 2.1 规范：兼容现代版与经典版，复用 .set-sec / .set-row / .seg / .switch
 */
(() => {
  "use strict";

  const DAYS_KEY = "life_hub_days_matter_v1";
  const DAYS_PREF_KEY = "life_hub_days_pref_v1";
  const DM_NOTIFIED_KEY = "life_hub_dm_notified_v1";
  const LIFE_FIRED_KEY = "life_hub_pet_life_fired_v1";
  const HISTORY_MAX_MS = 183 * 86400000;

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
  const pad2 = (n) => String(n).padStart(2, "0");
  const todayStrOf = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJSON(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  }

  function parseYMD(str) {
    const m = String(str || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
  }

  function daysDiffFromToday(ymd, now = new Date()) {
    const p = parseYMD(ymd);
    if (!p) return null;
    const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const t1 = new Date(p.y, p.m - 1, p.d).getTime();
    return Math.round((t1 - t0) / 86400000);
  }

  function advanceRepeatDateStr(ev, baseStr) {
    const p = parseYMD(baseStr || ev.date);
    if (!p) return baseStr || todayStrOf();
    const dt = new Date(p.y, p.m - 1, p.d);
    if (ev.repeat === "weekly") {
      dt.setDate(dt.getDate() + 7);
    } else if (ev.repeat === "monthly") {
      const nextM = p.m; // 0-based next month
      const lastDay = new Date(p.y, nextM + 1, 0).getDate();
      return `${new Date(p.y, nextM, 1).getFullYear()}-${pad2(new Date(p.y, nextM, 1).getMonth() + 1)}-${pad2(Math.min(p.d, lastDay))}`;
    } else if (ev.repeat === "yearly") {
      const lastDay = new Date(p.y + 1, p.m, 0).getDate();
      return `${p.y + 1}-${pad2(p.m)}-${pad2(Math.min(p.d, lastDay))}`;
    } else if (ev.repeat === "lunar-yearly") {
      dt.setDate(dt.getDate() + 354);
    }
    return todayStrOf(dt);
  }

  // Build unified today's agenda (overdue calendar events + today's calendar events + today's pending alarms)
  function buildTodayAgenda(now = new Date()) {
    const items = [];
    const today = todayStrOf(now);
    const events = loadJSON(DAYS_KEY, []);

    if (Array.isArray(events)) {
      for (const ev of events) {
        if (!ev || ev.completed) continue;
        const diff = daysDiffFromToday(ev.date, now);
        if (diff === null) continue;
        if (diff < 0) {
          items.push({
            kind: "calendar",
            id: String(ev.id || ""),
            icon: String(ev.emoji || "📌"),
            title: String(ev.title || "未命名事件"),
            time: String(ev.time || ""),
            overdue: true,
            sortMin: -10000 + diff,
          });
        } else if (diff === 0) {
          const tm = String(ev.time || "").match(/^(\d{1,2}):(\d{2})$/);
          const sortMin = tm ? Number(tm[1]) * 60 + Number(tm[2]) : 23 * 60 + 59;
          items.push({
            kind: "calendar",
            id: String(ev.id || ""),
            icon: String(ev.emoji || "📅"),
            title: String(ev.title || "未命名事件"),
            time: String(ev.time || "全天"),
            overdue: false,
            sortMin,
          });
        }
      }
    }

    if (window.AlarmEngine) {
      const alarms = window.AlarmEngine.loadAlarms();
      for (const a of alarms) {
        if (!a || !a.enabled) continue;
        if (!window.AlarmEngine.matchesDate(a, now)) continue;
        if (window.AlarmEngine.isDoneToday(a.id, now)) continue;
        const tm = String(a.time || "").match(/^(\d{1,2}):(\d{2})$/);
        const sortMin = tm ? Number(tm[1]) * 60 + Number(tm[2]) : 9 * 60;
        const nowMin = now.getHours() * 60 + now.getMinutes();
        items.push({
          kind: "alarm",
          id: String(a.id),
          icon: String(a.icon || "⏰"),
          title: String(a.title || "定时提醒"),
          time: String(a.time || ""),
          overdue: sortMin < nowMin - 2,
          sortMin,
        });
      }
    }

    items.sort((a, b) => {
      if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
      return a.sortMin - b.sortMin;
    });

    return {
      items: items.slice(0, 12),
      totalCount: items.length,
      overdueCount: items.filter((x) => x.overdue).length,
      today,
    };
  }

  // Complete a calendar event identically to days_matter.js (reuse same ID, repeat advancement & 6-month history)
  function completeCalendarEvent(eventId) {
    const list = loadJSON(DAYS_KEY, []);
    if (!Array.isArray(list)) return { ok: false };
    const target = list.find((ev) => ev && ev.id === eventId);
    if (!target || target.completed) return { ok: false };
    const isRepeat = target.repeat && target.repeat !== "none";
    const nowMs = Date.now();
    let nextList;

    if (isRepeat) {
      const nextDate = advanceRepeatDateStr(target, target.date);
      const snap = {
        ...target,
        id: `${target.id}-done-${target.date}-${nowMs.toString(36).slice(-3)}`,
        repeat: "none",
        pinned: false,
        completed: true,
        completedAt: nowMs,
        sourceRepeatId: target.id,
        sourceYearlyId: target.id,
        sourcePrevDate: target.date,
      };
      nextList = list.map((ev) => (ev.id === eventId ? { ...ev, date: nextDate } : ev));
      nextList.push(snap);
    } else {
      nextList = list.map((ev) => (ev.id === eventId ? { ...ev, completed: true, completedAt: nowMs } : ev));
    }

    // Prune completed history older than 6 months (consistent with days_matter.js)
    const pruned = nextList.filter((ev) => !(ev.completed && ev.completedAt && (nowMs - ev.completedAt > HISTORY_MAX_MS)));
    saveJSON(DAYS_KEY, pruned);
    try { window.dispatchEvent(new Event("daysmatter:changed")); } catch {}
    try { window.desktopWidget?.broadcastStorage?.(); } catch {}

    const agenda = buildTodayAgenda();
    return { ok: true, title: target.title, allDone: agenda.totalCount === 0 };
  }

  // Background calendar reminder check (guarantees delivery even when standalone Days Matter window is hidden/closed)
  function checkCalendarReminders(petState, { onFallbackNotice } = {}) {
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const todayStr = todayStrOf(now);
    const events = loadJSON(DAYS_KEY, []);
    if (!Array.isArray(events) || !events.length) return;

    const pref = loadJSON(DAYS_PREF_KEY, {}) || {};
    const ahead = [0, 5, 15, 30].includes(Number(pref.remindAheadMin)) ? Number(pref.remindAheadMin) : 15;
    let rec = loadJSON(DM_NOTIFIED_KEY, {}) || {};
    let dirty = false;
    for (const k of Object.keys(rec)) {
      if (!k.includes(`|${todayStr}|`)) { delete rec[k]; dirty = true; }
    }

    const pCfg = petState?.cfg || {};
    const usePet = Boolean(pCfg.enabled && pCfg.calendarRemindMode === "pet" && window.desktopWidget?.petRemind);

    for (const ev of events) {
      if (!ev || ev.completed || ev.remind === false) continue;
      const diffDay = daysDiffFromToday(ev.date, now);
      if (diffDay !== 0) continue;

      const isBirthday = /生日|birthday/i.test(String(ev.title || "")) || ev.emoji === "🎂";
      const isAnniv = ev.cat === "anniversary" || /纪念日|周年/i.test(String(ev.title || ""));
      // Special birthday / anniversary greeting once per day for all-day events when pet is enabled
      if (usePet && !ev.time && now.getHours() >= 9 && (isBirthday || isAnniv)) {
        const bk = `${ev.id}|${todayStr}|special`;
        if (!rec[bk]) {
          rec[bk] = Date.now();
          dirty = true;
          window.desktopWidget.petRemind({
            type: "calendar",
            stage: isBirthday ? "birthday" : "anniversary",
            taskId: ev.id,
            icon: ev.emoji || (isBirthday ? "🎂" : "💐"),
            title: ev.title,
            note: ev.desc || (isBirthday ? "祝生日快乐，万事顺意！" : "值得纪念的美好一天～"),
            time: "今天",
            label: isBirthday ? "生日快乐" : "纪念日快乐",
            sound: pref.alertSound === false ? "mute" : "chime",
            strong: false,
          }).catch(() => {});
        }
      }

      if (!ev.time) continue;
      const tm = String(ev.time).match(/^(\d{1,2}):(\d{2})$/);
      if (!tm) continue;
      const evMin = parseInt(tm[1], 10) * 60 + parseInt(tm[2], 10);
      const diffMin = evMin - nowMin;

      let stage = "";
      let petStage = "due";
      let label = "";
      if (diffMin <= 0 && diffMin >= -2) {
        stage = "ontime";
        petStage = isBirthday ? "birthday" : isAnniv ? "anniversary" : "due";
        label = isBirthday ? "生日快乐" : isAnniv ? "纪念日快乐" : `${ev.time} 日历事件到点`;
      } else if (ahead > 0 && diffMin > 0 && diffMin <= ahead) {
        if (usePet && pCfg.aheadRemind === false) continue;
        stage = `ahead${ahead}`;
        petStage = "ahead";
        label = `还有 ${diffMin} 分钟`;
      }
      if (!stage) continue;

      const dedupKey = `${ev.id}|${todayStr}|${stage}`;
      if (rec[dedupKey]) continue;
      rec[dedupKey] = Date.now();
      dirty = true;

      if (usePet) {
        window.desktopWidget.petRemind({
          type: "calendar",
          stage: petStage,
          taskId: ev.id,
          icon: ev.emoji || "📅",
          title: ev.title,
          note: ev.desc || (petStage === "ahead" ? `预定 ${ev.time}` : "时间到了，记得处理哦～"),
          time: ev.time,
          label,
          sound: (petStage === "ahead" || pref.alertSound === false) ? "mute" : "chime",
          strong: false,
          autoCloseSec: petStage === "ahead" ? 15 : 0,
        }).catch(() => {});
      } else if (typeof onFallbackNotice === "function") {
        const prefix = petStage === "ahead" ? `⏰ ${diffMin}分钟后` : "🔔 到点提醒";
        onFallbackNotice(
          `${prefix} · ${ev.emoji || "📅"} ${ev.title}`,
          `${ev.time}${ev.desc ? ` · ${ev.desc}` : ""}`
        );
      }
    }

    if (dirty) saveJSON(DM_NOTIFIED_KEY, rec);
  }

  // Derive continuous active seconds from app/activity.js snapshot ({ current, recent, wasAway })
  function calcContinuousActiveSec(activity, gapMs = 5 * 60 * 1000, nowMs = Date.now()) {
    if (!activity || activity.wasAway) return 0;
    const direct = Number(activity.continuousActiveSec || 0);
    if (direct > 0) return direct;
    const segs = [];
    if (Array.isArray(activity.recent)) {
      for (const r of activity.recent) {
        if (r && Number.isFinite(Number(r.start)) && Number.isFinite(Number(r.end))) {
          segs.push({ start: Number(r.start), end: Number(r.end) });
        }
      }
    }
    if (activity.current && Number.isFinite(Number(activity.current.start)) && Number.isFinite(Number(activity.current.end))) {
      segs.push({ start: Number(activity.current.start), end: Number(activity.current.end) });
    }
    if (!segs.length) return 0;
    segs.sort((a, b) => a.start - b.start);
    const last = segs[segs.length - 1];
    if (nowMs - last.end > gapMs) return 0;
    let streakStart = last.start;
    let streakEnd = last.end;
    for (let i = segs.length - 2; i >= 0; i--) {
      const s = segs[i];
      if (streakStart - s.end <= gapMs) {
        streakStart = Math.min(streakStart, s.start);
        streakEnd = Math.max(streakEnd, s.end);
      } else {
        break;
      }
    }
    return Math.max(0, Math.round((streakEnd - streakStart) / 1000));
  }

  // Phase 5: Life linkage proactive tips (all default OFF, max 1 per category per day)
  function tickLifeLinkage(petState, ctx = {}) {
    const pCfg = petState?.cfg;
    if (!pCfg || !pCfg.enabled || !window.desktopWidget?.petRemind) return;

    const now = new Date();
    const today = todayStrOf(now);
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const fired = loadJSON(LIFE_FIRED_KEY, {}) || {};
    let dirty = false;
    for (const k of Object.keys(fired)) {
      if (!k.startsWith(`${today}|`)) { delete fired[k]; dirty = true; }
    }

    const fireOnce = (cat, payload) => {
      const k = `${today}|${cat}`;
      if (fired[k]) return false;
      fired[k] = Date.now();
      dirty = true;
      window.desktopWidget.petRemind({
        type: "life",
        stage: "life",
        sound: "mute",
        strong: false,
        autoCloseSec: 16,
        ...payload,
      }).catch(() => {});
      return true;
    };

    const isWorkday = window.AlarmEngine ? window.AlarmEngine.isLegalWorkday(now) : (now.getDay() >= 1 && now.getDay() <= 5);
    const work = ctx.work || {};
    const parseHM = (s, def) => {
      const m = String(s || def).match(/^(\d{1,2}):(\d{2})$/);
      return m ? Number(m[1]) * 60 + Number(m[2]) : 540;
    };
    const startMin = parseHM(work.start, "09:00");
    const endMin = parseHM(work.end, "18:00");

    if (pCfg.lifeWorkStart && isWorkday && Math.abs(nowMin - startMin) <= 2) {
      fireOnce("work_start", {
        icon: "☀️",
        label: "上班提醒",
        title: "早上好，别忘了打卡哦～",
        note: `今日上班时间 ${work.start || "09:00"}，祝工作顺利！`,
        time: work.start || "09:00",
      });
    }

    if (pCfg.lifeLunch && isWorkday && nowMin >= 12 * 60 && nowMin <= 12 * 60 + 3) {
      fireOnce("lunch", {
        icon: "🍱",
        label: "午休提醒",
        title: "忙了一上午，休息一下吧。",
        note: "吃顿好饭、小憩一会儿，下午更有精神～",
        time: "12:00",
      });
    }

    if (pCfg.lifeOffWork && isWorkday) {
      if (endMin - nowMin <= 10 && endMin - nowMin >= 7) {
        fireOnce("offwork_10", {
          icon: "⏳",
          label: "下班倒计时",
          title: "还有 10 分钟下班，准备收尾啦！",
          note: "检查一下今日待办与日报，准备准点下班～",
          time: work.end || "18:00",
        });
      } else if (nowMin >= endMin && nowMin <= endMin + 3) {
        fireOnce("offwork_now", {
          icon: "🎉",
          label: "下班提醒",
          title: "今天辛苦啦，记得打卡。",
          note: "收拾心情，好好享受下班时光！",
          time: work.end || "18:00",
        });
      }
    }

    if (pCfg.lifeFriday && now.getDay() === 5 && nowMin >= 10 * 60 && nowMin <= 10 * 60 + 30) {
      fireOnce("friday", {
        icon: "🎊",
        label: "周五快乐",
        title: "今天周五，周末就要到了！",
        note: "坚持完今天就可以痛快过周末啦～",
        time: "周五",
      });
    }

    if (pCfg.lifePayday && Number(work.payday) === now.getDate() && nowMin >= 9 * 60 + 30) {
      fireOnce("payday", {
        icon: "💰",
        label: "发薪日提醒",
        title: "今天发工资啦！",
        note: "辛苦一个月，记得查收工资条、犒劳一下自己～",
        time: `${now.getDate()}日`,
      });
    }

    if (pCfg.lifeHoliday && ctx.nextHoliday && ctx.nextHoliday.days >= 1 && ctx.nextHoliday.days <= 3 && nowMin >= 10 * 60 + 30) {
      fireOnce(`holiday_${ctx.nextHoliday.name}`, {
        icon: "🏮",
        label: "节假日临近",
        title: `距离${ctx.nextHoliday.name}还有 ${ctx.nextHoliday.days} 天`,
        note: "提前安排好假期计划吧～",
        time: `${ctx.nextHoliday.days}天`,
      });
    }

    if (pCfg.lifeWeather && ctx.weather && ctx.weather.current) {
      const desc = String(ctx.weather.current.desc || ctx.weather.current.text || "");
      const temp = Number(ctx.weather.current.temp);
      if (/雨|雷|雪|暴/.test(desc)) {
        fireOnce("weather_rain", {
          icon: "☔",
          label: "天气出行提醒",
          title: `今日${desc}，出门记得带伞！`,
          note: Number.isFinite(temp) ? `当前气温 ${temp}℃，注意防滑保暖～` : "注意出行安全～",
          time: Number.isFinite(temp) ? `${temp}°C` : "天气",
        });
      } else if (Number.isFinite(temp) && (temp >= 35 || temp <= 0)) {
        fireOnce("weather_temp", {
          icon: temp >= 35 ? "🥵" : "🥶",
          label: "气温提醒",
          title: temp >= 35 ? `今日高温 ${temp}℃，注意防暑补水` : `今日低温 ${temp}℃，出门多穿点`,
          note: desc || "注意适时增减衣物",
          time: `${temp}°C`,
        });
      }
    }

    if (pCfg.lifeSedentary && ctx.activity) {
      const continuousSec = calcContinuousActiveSec(ctx.activity);
      if (continuousSec >= 3600) {
        fireOnce("sedentary", {
          icon: "💧",
          label: "久坐提醒",
          title: "起来活动一下，喝口水吧。",
          note: "连续专注很久啦，伸个懒腰、远眺 2 分钟护眼～",
          time: "活动",
        });
      }
    }

    if (dirty) saveJSON(LIFE_FIRED_KEY, fired);
  }

  // Batch switch all existing alarms to/from Lulu Pet while preserving previous remindMode for lossless restore
  function batchSwitchAlarmsToPet() {
    if (!window.AlarmEngine) return { ok: false, count: 0 };
    const list = window.AlarmEngine.loadAlarms();
    if (!list.length) return { ok: true, count: 0 };
    let changed = 0;
    const next = list.map((a) => {
      if (a.remindMode === "pet") return a;
      changed++;
      return {
        ...a,
        prevRemindMode: a.remindMode || (a.strong ? "popup" : "system"),
        remindMode: "pet",
        strong: true,
      };
    });
    if (changed > 0) window.AlarmEngine.saveAlarms(next);
    return { ok: true, count: changed };
  }

  function batchRestoreAlarmsFromPet() {
    if (!window.AlarmEngine) return { ok: false, count: 0 };
    const list = window.AlarmEngine.loadAlarms();
    let changed = 0;
    const next = list.map((a) => {
      if (a.remindMode !== "pet") return a;
      const prev = ["popup", "system"].includes(a.prevRemindMode) ? a.prevRemindMode : "popup";
      changed++;
      return {
        ...a,
        remindMode: prev,
        strong: prev !== "system",
      };
    });
    if (changed > 0) window.AlarmEngine.saveAlarms(next);
    return { ok: true, count: changed };
  }

  // Render 「桌宠助手」 settings section (UI 2.1 compliant, classic + modern compatible)
  function renderSection(petState, { moduleIcon } = {}) {
    const iconFn = typeof moduleIcon === "function" ? moduleIcon : (_id, em) => em;
    const st = petState || {};
    const c = st.cfg || {};
    const assets = st.assets || {};
    const hasNativePet = Boolean(window.desktopWidget && typeof window.desktopWidget.petGetSettings === "function");

    const sw = (k, on) => `<label class="switch"><input type="checkbox" data-pet-sw="${k}" ${on ? "checked" : ""}/><span></span></label>`;
    const seg = (k, opts, cur) => `<div class="seg" data-pet-seg="${k}">${opts.map(([v, l]) => `<button type="button" data-v="${esc(v)}" class="${String(cur) === String(v) ? "active" : ""}">${l}</button>`).join("")}</div>`;

    if (!hasNativePet) {
      return `
        <div class="set-sec" id="wgPetSection" style="margin-top:10px">
          <h4>${iconFn("pet", "🐾")} 桌宠助手 <span class="hint" style="font-weight:400;font-size:.78em;color:var(--ink-muted)">桌面版 v1.5.2 专属</span></h4>
          <div class="hw-tip">噜噜 / 噜妹桌宠需要在 Windows 桌面挂件 v1.5.2 中运行，支持一键切换形象、透明悬浮、闹钟/日历气泡提醒与本地素材目录加载。</div>
        </div>`;
    }

    const CHAR_LABEL_MAP = {
      lulu: "噜噜",
      lumei: "噜妹",
      lulu_winter: "噜噜·冬日暖装",
      lumei_winter: "噜妹·冬日暖装",
      lulu_duo: "噜噜&噜妹（双人）",
    };
    const charLabel = CHAR_LABEL_MAP[assets.character || c.character] || "噜噜";
    const assetStatusText = assets.mode === "lulu"
      ? (assets.source === "bundled"
        ? `内置${charLabel} (${assets.clipCount || 0} 组动作)`
        : `本地 LuluPet · ${charLabel} (${assets.clipCount || 0} 组动作)`)
      : "内置占位模式";
    const assetStatusColor = assets.mode === "lulu" ? "var(--drop)" : "var(--ink-sub)";
    const alarmsList = window.AlarmEngine ? window.AlarmEngine.loadAlarms() : [];
    const petAlarmCount = alarmsList.filter((a) => a.remindMode === "pet").length;
    const nonPetAlarmCount = alarmsList.length - petAlarmCount;
    const focusActive = Boolean(st.focusActive);

    return `
      <div class="set-sec" id="wgPetSection" style="margin-top:10px">
        <h4>${iconFn("pet", "🐾")} 桌宠助手 <span class="hint" style="font-weight:400;font-size:.78em;color:var(--ink-muted)">Alt+Shift+L 显隐</span></h4>
        <div class="set-row"><span class="lbl">启用桌宠 <span class="hint">关闭后不影响任何现有功能</span></span>${sw("enabled", c.enabled !== false)}</div>

        <div class="hw-tip" style="margin:6px 0 4px;font-weight:600;color:var(--ink-sub)">素材管理</div>
        <div class="set-row">
          <span class="lbl">素材状态 <span class="hint" style="color:${assetStatusColor}">${esc(assetStatusText)}</span></span>
          <span style="display:inline-flex;gap:4px">
            <button type="button" class="wg-mini-act" data-pet-act="select-assets">选择目录</button>
            <button type="button" class="wg-mini-act" data-pet-act="reload-assets">重新加载</button>
          </span>
        </div>
        ${assets.rootDir ? `<div class="hw-tip" style="word-break:break-all;margin-top:0">当前目录：${esc(assets.rootDir)}</div>` : ""}

        <div class="hw-tip" style="margin:6px 0 4px;font-weight:600;color:var(--ink-sub)">外观设置</div>
        <div class="set-row"><span class="lbl">形象选择</span>${seg("character", [["lulu", "噜噜"], ["lumei", "噜妹"], ["lulu_winter", "噜噜冬装"], ["lumei_winter", "噜妹冬装"], ["lulu_duo", "双人同框"]], c.character || "lulu")}</div>
        <div class="set-row"><span class="lbl">桌宠大小</span>${seg("size", [["sm", "小"], ["md", "标准"], ["lg", "大"], ["xl", "超大"]], c.size || "md")}</div>
        <div class="set-row"><label>透明度</label><input type="range" min="0.3" max="1" step="0.02" value="${c.opacity ?? 0.94}" data-pet-range="opacity"/><span class="val-tag" id="v-pet-opacity">${Math.round((c.opacity ?? 0.94) * 100)}%</span></div>
        <div class="set-row"><span class="lbl">始终置顶</span>${sw("alwaysOnTop", Boolean(c.alwaysOnTop))}</div>
        <div class="set-row"><span class="lbl">屏幕边缘吸附</span>${sw("edgeSnap", c.edgeSnap !== false)}</div>

        <div class="hw-tip" style="margin:6px 0 4px;font-weight:600;color:var(--ink-sub)">提醒融合</div>
        <div class="set-row">
          <label>闹钟提醒</label>
          <select data-pet-sel="alarmRemindMode" style="width:176px">
            <option value="pet" ${(c.alarmRemindMode || "pet") === "pet" ? "selected" : ""}>桌宠气泡（自动回退）</option>
            <option value="popup" ${c.alarmRemindMode === "popup" ? "selected" : ""}>右下角弹窗</option>
            <option value="system" ${c.alarmRemindMode === "system" ? "selected" : ""}>系统通知</option>
          </select>
        </div>
        <div class="set-row">
          <label>日历提醒</label>
          <select data-pet-sel="calendarRemindMode" style="width:176px">
            <option value="pet" ${(c.calendarRemindMode || "pet") === "pet" ? "selected" : ""}>桌宠气泡</option>
            <option value="system" ${c.calendarRemindMode === "system" ? "selected" : ""}>系统通知</option>
          </select>
        </div>
        <div class="pet-sw-grid">
          <div class="set-row"><span class="lbl">提前提醒</span>${sw("aheadRemind", c.aheadRemind !== false)}</div>
          <div class="set-row"><span class="lbl">完成庆祝</span>${sw("celebrateOnDone", c.celebrateOnDone !== false)}</div>
        </div>
        ${alarmsList.length ? `
        <div class="set-row">
          <span class="lbl">批量切换已有闹钟 <span class="hint">桌宠 ${petAlarmCount}/${alarmsList.length}</span></span>
          <span style="display:inline-flex;gap:4px">
            ${nonPetAlarmCount > 0 ? `<button type="button" class="wg-mini-act" data-pet-act="batch-pet">一键切桌宠</button>` : ""}
            ${petAlarmCount > 0 ? `<button type="button" class="wg-mini-act" data-pet-act="batch-restore">恢复原方式</button>` : ""}
          </span>
        </div>` : ""}

        <div class="hw-tip" style="margin:6px 0 4px;font-weight:600;color:var(--ink-sub)">行为设置</div>
        <div class="set-row"><span class="lbl">待机状态 <span class="hint">安静待机仅互动/提醒时活动</span></span>${seg("standbyMode", [["quiet", "安静待机"], ["active", "活跃常动"]], c.standbyMode || "quiet")}</div>
        <div class="pet-sw-grid">
          <div class="set-row"><span class="lbl">全屏隐藏</span>${sw("autoHideFullscreen", c.autoHideFullscreen !== false)}</div>
          <div class="set-row"><span class="lbl">自动睡眠</span>${sw("autoSleep", c.autoSleep !== false)}</div>
          <div class="set-row"><span class="lbl">允许互动</span>${sw("allowInteract", c.allowInteract !== false)}</div>
          <div class="set-row"><span class="lbl">随机走动</span>${sw("randomWalk", Boolean(c.randomWalk))}</div>
        </div>

        <div class="hw-tip" style="margin:6px 0 4px;font-weight:600;color:var(--ink-sub)">生活联动（每日最多一次）</div>
        <div class="pet-sw-grid">
          <div class="set-row"><span class="lbl">上班提醒</span>${sw("lifeWorkStart", Boolean(c.lifeWorkStart))}</div>
          <div class="set-row"><span class="lbl">午休提醒</span>${sw("lifeLunch", Boolean(c.lifeLunch))}</div>
          <div class="set-row"><span class="lbl">下班打卡</span>${sw("lifeOffWork", Boolean(c.lifeOffWork))}</div>
          <div class="set-row"><span class="lbl">周五提醒</span>${sw("lifeFriday", Boolean(c.lifeFriday))}</div>
          <div class="set-row"><span class="lbl">节假日提醒</span>${sw("lifeHoliday", Boolean(c.lifeHoliday))}</div>
          <div class="set-row"><span class="lbl">发薪日提醒</span>${sw("lifePayday", Boolean(c.lifePayday))}</div>
          <div class="set-row"><span class="lbl">天气出行</span>${sw("lifeWeather", Boolean(c.lifeWeather))}</div>
          <div class="set-row"><span class="lbl">久坐提醒</span>${sw("lifeSedentary", Boolean(c.lifeSedentary))}</div>
        </div>
        <div class="set-row">
          <span class="lbl">番茄专注（25 分钟）</span>
          <button type="button" class="wg-mini-act" data-pet-act="toggle-focus">${focusActive ? "⏹ 停止专注" : "🍅 开启专注"}</button>
        </div>

        <div class="set-actions" style="margin-top:8px">
          <button type="button" class="btn" data-pet-act="preview">测试提醒</button>
          <button type="button" class="btn" data-pet-act="reset-pos">恢复位置</button>
          <button type="button" class="btn" data-pet-act="reset-def">恢复默认</button>
        </div>
      </div>`;
  }

  // Event handler delegation for #wgPetSection inside widget settings
  function handleSettingsInteraction(e, { toast, rerender, onStateUpdate } = {}) {
    const DW = window.desktopWidget;
    if (!DW || typeof DW.petUpdateSettings !== "function") return false;
    const target = e.target;

    if (e.type === "click") {
      const segBtn = target.closest("[data-pet-seg] button");
      if (segBtn) {
        const key = segBtn.parentElement.dataset.petSeg;
        const val = segBtn.dataset.v;
        segBtn.parentElement.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b === segBtn));
        DW.petUpdateSettings({ [key]: val }).then((st) => {
          onStateUpdate?.(st);
          if (key === "character") {
            const toastMap = {
              lulu: "🐾 已切换为「噜噜（经典）」",
              lumei: "🎀 已切换为「噜妹（蕾丝帽）」",
              lulu_winter: "🧣 已切换为「噜噜（冬日暖装）」",
              lumei_winter: "❄️ 已切换为「噜妹（冬日暖装）」",
              lulu_duo: "💞 已切换为「噜噜&噜妹（双人同框）」",
            };
            toast?.(toastMap[val] || "🐾 已切换桌宠形象");
            rerender?.();
          }
        }).catch(() => {});
        return true;
      }
      const actBtn = target.closest("[data-pet-act]");
      if (actBtn) {
        const act = actBtn.dataset.petAct;
        if (act === "select-assets") {
          DW.petSelectAssets().then((res) => {
            if (res?.state) onStateUpdate?.(res.state);
            if (res && !res.canceled) {
              toast?.(res.ok ? "✅ 已加载本地 LuluPet 素材" : "⚠️ 所选目录未找到有效 manifest.json，已保持占位模式");
              rerender?.();
            }
          }).catch(() => {});
        } else if (act === "reload-assets") {
          DW.petReloadAssets().then((st) => {
            onStateUpdate?.(st);
            toast?.(st?.assets?.mode === "lulu" ? "✅ 素材重新检测成功" : "当前未检测到本地 LuluPet，使用内置占位模式");
            rerender?.();
          }).catch(() => {});
        } else if (act === "preview") {
          DW.petPreview("alarm").then((res) => {
            toast?.(res?.delivered === "pet" ? "🐾 已发送测试提醒到噜噜桌宠" : "桌宠未开启，已回退原提醒方式");
          }).catch(() => {});
        } else if (act === "reset-pos") {
          DW.petResetPosition().then((st) => { onStateUpdate?.(st); toast?.("🐾 已恢复桌宠默认位置"); }).catch(() => {});
        } else if (act === "reset-def") {
          DW.petResetDefaults().then((st) => { onStateUpdate?.(st); toast?.("🐾 已恢复桌宠默认设置"); rerender?.(); }).catch(() => {});
        } else if (act === "batch-pet") {
          const r = batchSwitchAlarmsToPet();
          toast?.(r.count ? `🐾 已将 ${r.count} 个闹钟切换为桌宠提醒（已备份原方式）` : "全部闹钟已是桌宠提醒");
          rerender?.();
        } else if (act === "batch-restore") {
          const r = batchRestoreAlarmsFromPet();
          toast?.(r.count ? `↩ 已将 ${r.count} 个闹钟恢复为原提醒方式` : "没有需要恢复的闹钟");
          rerender?.();
        } else if (act === "toggle-focus") {
          DW.petToggleFocus(25).then((r) => {
            toast?.(r?.focusActive ? "🍅 已开启 25 分钟番茄专注" : "已结束本次专注");
            DW.petGetSettings().then((st) => { onStateUpdate?.(st); rerender?.(); });
          }).catch(() => {});
        }
        return true;
      }
      return false;
    }

    if (e.type === "input") {
      const rangeEl = target.closest("[data-pet-range]");
      if (rangeEl) {
        const key = rangeEl.dataset.petRange;
        const val = Number(rangeEl.value);
        const tag = document.getElementById(`v-pet-${key}`);
        if (tag && key === "opacity") tag.textContent = `${Math.round(val * 100)}%`;
        DW.petUpdateSettings({ [key]: val }).then((st) => onStateUpdate?.(st)).catch(() => {});
        return true;
      }
      return false;
    }

    if (e.type === "change") {
      if (target.dataset.petSw) {
        const key = target.dataset.petSw;
        DW.petUpdateSettings({ [key]: target.checked }).then((st) => {
          onStateUpdate?.(st);
          if (key === "enabled") rerender?.();
        }).catch(() => {});
        return true;
      }
      if (target.dataset.petSel) {
        const key = target.dataset.petSel;
        DW.petUpdateSettings({ [key]: target.value }).then((st) => onStateUpdate?.(st)).catch(() => {});
        return true;
      }
      return false;
    }

    return false;
  }

  window.PetSettingsBridge = {
    DAYS_KEY,
    DM_NOTIFIED_KEY,
    LIFE_FIRED_KEY,
    buildTodayAgenda,
    completeCalendarEvent,
    checkCalendarReminders,
    calcContinuousActiveSec,
    tickLifeLinkage,
    batchSwitchAlarmsToPet,
    batchRestoreAlarmsFromPet,
    renderSection,
    handleSettingsInteraction,
  };
})();
