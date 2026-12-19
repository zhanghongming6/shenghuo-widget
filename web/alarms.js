/* 生活晴雨表 · 闹钟与周期提醒管理逻辑 */
(() => {
  "use strict";

  const E = window.AlarmEngine;
  const DW = window.desktopWidget || null;
  const IS_DESKTOP = Boolean(DW && DW.isDesktop);
  const $ = (id) => document.getElementById(id);
  const icon = window.studioIcon || ((_, original) => original);

  let alarms = E.loadAlarms();
  let selectedWeekdays = [5];
  let activeFilter = "all"; // all | today | done | off
  let lastFlashId = "";

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  let toastTimer = null;
  function toast(msg) {
    const el = $("almToast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
  }

  function updateClock() {
    const el = $("almLiveClock");
    if (!el) return;
    const d = new Date();
    const p2 = (n) => String(n).padStart(2, "0");
    el.textContent = `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
  }

  function renderTemplates() {
    const titles = new Set(alarms.map((a) => a.title));
    $("almTplList").innerHTML = E.TEMPLATES.map((t, i) => {
      const added = titles.has(t.title);
      return `<button type="button" class="alm-tpl-pill ${added ? "is-added" : ""}" data-tpl="${i}">${added ? icon("check", "✓") : icon("add", "＋")} ${esc(t.icon)} ${esc(t.title)} (${esc(t.time)})</button>`;
    }).join("");
  }

  function renderBanner() {
    const now = new Date();
    const next = E.getNextUpcomingAlarm(now);
    const onList = alarms.filter((a) => a.enabled);
    const doneList = alarms.filter((a) => E.isDoneToday(a.id, now));
    const todayPending = onList.filter((a) => E.matchesDate(a, now) && !E.isDoneToday(a.id, now));
    if ($("almStatOn")) $("almStatOn").textContent = String(onList.length);
    if ($("almStatToday")) $("almStatToday").textContent = String(todayPending.length);
    if ($("almStatDone")) $("almStatDone").textContent = String(doneList.length);

    if (!next) {
      $("almNextBanner").textContent = "暂无开启中的周期闹钟 · 点下方模板一键添加日报/周报/月报";
      if ($("almHeroNext")) {
        $("almHeroNext").innerHTML = `
          <span class="hn-lbl">下一次响铃</span>
          <span class="hn-val">暂无待响闹钟 · 点击「＋ 新建闹钟」或一键模板添加</span>`;
      }
      return;
    }
    $("almNextBanner").textContent = `下一次提醒：${next.alarm.icon} ${next.alarm.title}（${next.alarm.time} · ${next.text}）`;
    if ($("almHeroNext")) {
      $("almHeroNext").innerHTML = `
        <span class="hn-lbl">下一次响铃 · ${esc(E.repeatSummary(next.alarm))}</span>
        <span class="hn-val">${esc(next.alarm.icon)} ${esc(next.alarm.title)} · ${esc(next.alarm.time)}<span class="hn-cd">${esc(next.text)}</span></span>`;
    }
  }

  function renderFilters(now) {
    const allN = alarms.length;
    const todayN = alarms.filter((a) => a.enabled && E.matchesDate(a, now) && !E.isDoneToday(a.id, now)).length;
    const doneN = alarms.filter((a) => E.isDoneToday(a.id, now)).length;
    const offN = alarms.filter((a) => !a.enabled).length;
    const tabs = [
      { id: "all", label: `全部 (${allN})` },
      { id: "today", label: `今日待响 (${todayN})` },
      { id: "done", label: `今日完成 (${doneN})` },
      { id: "off", label: `已暂停 (${offN})` },
    ];
    if ($("almFilters")) {
      $("almFilters").innerHTML = tabs.map((t) =>
        `<button type="button" class="alm-ftab ${activeFilter === t.id ? "active" : ""}" data-filter="${t.id}">${t.label}</button>`
      ).join("");
    }
  }

  function renderList(flashId = "") {
    alarms = E.loadAlarms();
    const now = new Date();
    renderTemplates();
    renderBanner();
    renderFilters(now);
    const count = alarms.filter((a) => !a.strong).length;
    $("almAllPopup").hidden = !count;
    $("almAllPopup").textContent = `全部改为右下角弹窗（${count}）`;
    const nonPetCount = alarms.filter((a) => a.remindMode !== "pet").length;
    const petCount = alarms.filter((a) => a.remindMode === "pet").length;
    if ($("almAllPet")) {
      $("almAllPet").hidden = !IS_DESKTOP || !nonPetCount;
      $("almAllPet").textContent = `🐾 一键切桌宠（${nonPetCount}）`;
    }
    if ($("almRestoreMode")) {
      $("almRestoreMode").hidden = !IS_DESKTOP || !petCount;
      $("almRestoreMode").textContent = `↩ 恢复原提醒（${petCount}）`;
    }

    let list = alarms.map((a) => {
      const nextDt = E.getNextTrigger(a, now);
      const done = E.isDoneToday(a.id, now);
      const diffMs = nextDt ? nextDt.getTime() - now.getTime() : Infinity;
      return { a, nextDt, done, diffMs };
    });

    if (activeFilter === "today") list = list.filter((x) => x.a.enabled && E.matchesDate(x.a, now) && !x.done);
    else if (activeFilter === "done") list = list.filter((x) => x.done);
    else if (activeFilter === "off") list = list.filter((x) => !x.a.enabled);

    list.sort((x, y) => {
      const rank = (it) => (!it.a.enabled ? 3 : it.done ? 2 : 1);
      const rDiff = rank(x) - rank(y);
      if (rDiff !== 0) return rDiff;
      return x.diffMs - y.diffMs;
    });

    if (!list.length) {
      const emptyMsg = activeFilter === "all"
        ? `<div>还没有周期闹钟</div><div style="font-size:12px;opacity:.8">点击上方「⚡ 一键模板」快速添加 <b>日报 / 周报 / 月报</b>，或点右上角「＋ 新建闹钟」</div>`
        : `<div>当前筛选下暂无闹钟</div><div style="font-size:12px;opacity:.8">切换到「全部」查看已创建的闹钟</div>`;
      $("almList").innerHTML = `<div class="alm-empty"><div style="font-size:28px;margin-bottom:6px">⏰</div>${emptyMsg}</div>`;
      return;
    }

    $("almList").innerHTML = list.map(({ a, nextDt, done, diffMs }) => {
      const cd = !a.enabled ? "已暂停" : done ? "✓ 今日完成" : E.formatCountdown(nextDt, now);
      const urgent = a.enabled && !done && diffMs <= 3600000;
      const soundLbl = (E.SOUND_OPTIONS.find((x) => x.id === a.sound) || {}).label || "风铃";
      return `
        <div class="alm-card ${a.enabled ? "" : "is-off"} ${done ? "is-done" : ""} ${urgent ? "is-urgent" : ""} ${flashId && a.id === flashId ? "is-flash" : ""}" data-id="${esc(a.id)}">
          <div class="alm-time-box">
            <div class="alm-time">${esc(a.time)}</div>
            <div class="alm-countdown">${esc(cd)}</div>
          </div>
          <div class="alm-mid">
            <div class="alm-title-row">
              <span>${esc(a.icon)}</span>
              <span class="alm-title">${esc(a.title)}</span>
              ${done ? `<span class="alm-tag is-done">${icon("check", "✓")} 今日已完成</span>` : ""}
            </div>
            ${a.note ? `<div class="alm-note">${esc(a.note)}</div>` : ""}
            <div class="alm-tags">
              <span class="alm-tag">${icon("repeat", "🔁")} ${esc(E.repeatSummary(a))}</span>
              <span class="alm-tag ${a.strong ? "is-strong" : ""}">${a.remindMode === "pet" ? `🐾 噜噜桌宠` : a.strong ? `${icon("bell", "🔔")} 右下角弹窗` : `${icon("chat", "💬")} 系统通知`}</span>
              <span class="alm-tag">${esc(soundLbl)}</span>
              ${a.aheadMin > 0 ? `<span class="alm-tag">${icon("timer", "⏳")} 提前${a.aheadMin}分</span>` : ""}
              ${a.catchUp ? `<span class="alm-tag">${icon("shield", "🛡")} 漏响补提</span>` : ""}
              ${a.url ? `<button type="button" class="alm-tag is-link" data-open-url="${esc(a.url)}">${icon("link", "🔗")} 打开填报页 ↗</button>` : ""}
            </div>
          </div>
          <div class="alm-ops">
            ${!done && a.enabled ? `<button type="button" class="alm-icon-btn ok" data-act="done" title="标记今日已完成">${icon("check", "✓")} 打卡</button>` : ""}
            <button type="button" class="alm-icon-btn" data-act="ring" title="立即预览响铃">${icon("play", "")}试响</button>
            <button type="button" class="alm-icon-btn" data-act="edit">${icon("edit", "")}编辑</button>
            <button type="button" class="alm-icon-btn danger" data-act="del">${icon("trash", "")}删</button>
            <label class="alm-sw" title="${a.enabled ? "已开启" : "已关闭"}">
              <input type="checkbox" data-act="toggle" ${a.enabled ? "checked" : ""} />
              <span></span>
            </label>
          </div>
        </div>`;
    }).join("");

    if (flashId) {
      const targetEl = $("almList").querySelector(`[data-id="${CSS.escape(flashId)}"]`);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
        setTimeout(() => targetEl.classList.remove("is-flash"), 2200);
      }
    }
  }

  function syncRepeatFields(rep) {
    $("almWeekdaysWrap").hidden = rep !== "weekly";
    $("almMonthDayWrap").hidden = rep !== "monthly";
    $("almOnceDateWrap").hidden = rep !== "once";
  }

  function renderWeekdayButtons() {
    $("almWeekdays").innerHTML = E.WEEK_NAMES.map((nm, idx) =>
      `<button type="button" class="alm-wk-btn ${selectedWeekdays.includes(idx) ? "active" : ""}" data-wd="${idx}">${nm}</button>`
    ).join("");
  }

  function openModal(alarm = null) {
    const f = $("almForm");
    const isEdit = Boolean(alarm && alarm.id);
    $("almModalTitle").textContent = isEdit ? "编辑闹钟" : "新建周期闹钟";
    const a = E.normalizeAlarm(alarm || {
      id: "",
      icon: "⏰",
      title: "",
      note: "",
      url: "",
      time: "16:45",
      repeat: "workday",
      weekdays: [5],
      monthDay: 28,
      strong: true,
      sound: "chime",
      aheadMin: 5,
      catchUp: true,
    });
    f.elements.id.value = isEdit ? a.id : "";
    f.elements.icon.value = a.icon;
    f.elements.title.value = alarm ? a.title : "";
    f.elements.time.value = a.time;
    f.elements.repeat.value = a.repeat;
    f.elements.monthDay.value = String(a.monthDay);
    f.elements.onceDate.value = a.onceDate;
    if (f.elements.remindMode) f.elements.remindMode.value = a.remindMode || (a.strong ? "popup" : "system");
    f.elements.sound.value = a.sound;
    f.elements.aheadMin.value = String(a.aheadMin);
    f.elements.catchUp.checked = a.catchUp;
    f.elements.url.value = a.url;
    f.elements.note.value = a.note;
    selectedWeekdays = [...a.weekdays];
    renderWeekdayButtons();
    syncRepeatFields(a.repeat);
    $("almModal").hidden = false;
    f.querySelector(".alm-sheet-b").scrollTop = 0;
    setTimeout(() => f.elements.title.focus(), 40);
  }

  function closeModal() {
    $("almModal").hidden = true;
  }

  function triggerPreviewRing(alarm) {
    const target = alarm || alarms[0] || E.normalizeAlarm(E.TEMPLATES[0]);
    if (target.remindMode === "pet" && IS_DESKTOP && typeof DW.petRemind === "function") {
      DW.petRemind({
        type: "alarm",
        stage: "preview",
        taskId: "",
        title: target.title,
        note: target.note,
        icon: target.icon,
        time: target.time,
        sound: target.sound,
        url: target.url,
        label: "预览测试响铃",
        strong: true,
      }).catch(() => {});
      return;
    }
    if (!target.strong) {
      const title = `测试提醒：${target.title}`;
      const body = target.note || target.time;
      E.playSound(target.sound);
      if (IS_DESKTOP && DW.notify) DW.notify(title, body);
      else if (window.Notification?.permission === "granted") new Notification(title, { body });
      else toast(title);
      return;
    }
    if (IS_DESKTOP && typeof DW.ringAlarm === "function") {
      DW.ringAlarm({ id: "", title: target.title, note: target.note, icon: target.icon, time: target.time, sound: target.sound, url: target.url, stage: "preview", label: "预览测试响铃" });
      return;
    }
    const qs = new URLSearchParams({
      preview: "1",
      title: target.title,
      note: target.note,
      icon: target.icon,
      time: target.time,
      sound: target.sound,
      url: target.url || "",
      label: "预览测试响铃",
    });
    window.open(`./alarm_ring.html?${qs.toString()}`, "_blank", "width=440,height=320");
  }

  function bindEvents() {
    $("almRepeatSel").innerHTML = E.REPEAT_OPTIONS.map((o) => `<option value="${o.id}">${esc(o.label)}</option>`).join("");
    $("almSoundSel").innerHTML = E.SOUND_OPTIONS.map((o) => `<option value="${o.id}">${esc(o.label)}</option>`).join("");

    $("almAddBtn").addEventListener("click", () => openModal(null));
    $("almAllPopup").addEventListener("click", () => {
      const list = E.loadAlarms();
      if (!list.some((a) => !a.strong)) return;
      E.saveAlarms(list.map((a) => ({ ...a, strong: true, remindMode: a.remindMode === "pet" ? "pet" : "popup" })));
      toast("已全部切换为右下角弹窗，提前提醒也会弹窗");
    });
    $("almAllPet")?.addEventListener("click", () => {
      const list = E.loadAlarms();
      if (!list.some((a) => a.remindMode !== "pet")) return;
      E.saveAlarms(list.map((a) => (a.remindMode === "pet" ? a : {
        ...a,
        prevRemindMode: a.remindMode || (a.strong ? "popup" : "system"),
        remindMode: "pet",
        strong: true,
      })));
      toast("🐾 已全部切换为噜噜桌宠提醒（已保存原提醒方式，可一键恢复）");
    });
    $("almRestoreMode")?.addEventListener("click", () => {
      const list = E.loadAlarms();
      if (!list.some((a) => a.remindMode === "pet")) return;
      E.saveAlarms(list.map((a) => {
        if (a.remindMode !== "pet") return a;
        const prev = ["popup", "system"].includes(a.prevRemindMode) ? a.prevRemindMode : "popup";
        return { ...a, remindMode: prev, strong: prev !== "system" };
      }));
      toast("↩ 已全部恢复为原提醒方式");
    });
    $("almTestBtn").addEventListener("click", () => triggerPreviewRing(alarms.find((a) => a.enabled) || alarms[0]));
    $("almCloseBtn").addEventListener("click", closeModal);
    $("almCancelBtn").addEventListener("click", closeModal);
    $("almModal").addEventListener("click", (e) => { if (e.target === $("almModal")) closeModal(); });
    $("almRepeatSel").addEventListener("change", (e) => syncRepeatFields(e.target.value));
    $("almPreviewSoundBtn").addEventListener("click", () => E.playSound($("almSoundSel").value));

    $("almWeekdays").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-wd]");
      if (!btn) return;
      const idx = Number(btn.dataset.wd);
      if (selectedWeekdays.includes(idx)) {
        if (selectedWeekdays.length > 1) selectedWeekdays = selectedWeekdays.filter((x) => x !== idx);
      } else {
        selectedWeekdays = [...selectedWeekdays, idx].sort((a, b) => a - b);
      }
      renderWeekdayButtons();
    });

    $("almFilters")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-filter]");
      if (!btn) return;
      activeFilter = btn.dataset.filter;
      renderList();
    });

    $("almTplList").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-tpl]");
      if (!btn) return;
      const tpl = E.TEMPLATES[Number(btn.dataset.tpl)];
      if (!tpl) return;
      const next = E.normalizeAlarm({ ...tpl, id: `alm-${Date.now()}` });
      activeFilter = "all";
      alarms = E.saveAlarms([next, ...alarms]);
      renderList(next.id);
      toast(`✅ 已添加模板闹钟「${next.title}」(${next.time})`);
    });

    $("almForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const id = String(fd.get("id") || "").trim();
      alarms = E.loadAlarms();
      const existing = id && alarms.find((a) => a.id === id);
      if (id && !existing) {
        closeModal();
        renderList();
        toast("此闹钟已在其他窗口删除，未保存");
        return;
      }
      const rMode = String(fd.get("remindMode") || "popup");
      const item = E.normalizeAlarm({
        id: id || `alm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        icon: fd.get("icon"),
        title: fd.get("title"),
        time: fd.get("time"),
        repeat: fd.get("repeat"),
        weekdays: selectedWeekdays,
        monthDay: Number(fd.get("monthDay")) || 28,
        onceDate: fd.get("onceDate"),
        remindMode: rMode,
        prevRemindMode: existing ? (existing.prevRemindMode || "") : "",
        strong: rMode !== "system",
        sound: fd.get("sound"),
        aheadMin: Number(fd.get("aheadMin")) || 0,
        catchUp: Boolean(fd.get("catchUp")),
        url: fd.get("url"),
        note: fd.get("note"),
        enabled: existing ? existing.enabled : true,
      });
      activeFilter = "all";
      if (id) {
        alarms = E.saveAlarms(alarms.map((x) => (x.id === id ? { ...x, ...item } : x)));
        toast(`✅ 已更新「${item.title}」`);
      } else {
        alarms = E.saveAlarms([item, ...alarms]);
        toast(`✅ 已创建闹钟「${item.title}」`);
      }
      closeModal();
      renderList(item.id);
    });

    $("almList").addEventListener("click", (e) => {
      const urlBtn = e.target.closest("[data-open-url]");
      if (urlBtn) {
        const u = urlBtn.dataset.openUrl;
        if (IS_DESKTOP && DW?.openExternal) DW.openExternal(u);
        else window.open(u, "_blank", "noopener");
        return;
      }
      const card = e.target.closest(".alm-card");
      if (!card) return;
      const id = card.dataset.id;
      const item = alarms.find((a) => a.id === id);
      const actEl = e.target.closest("[data-act]");
      if (!actEl || !item) return;
      const act = actEl.dataset.act;
      if (act === "edit") openModal(item);
      if (act === "ring") triggerPreviewRing(item);
      if (act === "done") {
        E.markDone(id);
        if (IS_DESKTOP && typeof DW.petCelebrate === "function") {
          DW.petCelebrate({ text: `完成「${item.title}」` }).catch(() => {});
        }
        renderList();
        toast(`✓ 已打卡完成今日「${item.title}」`);
      }
      if (act === "del") {
        alarms = E.saveAlarms(alarms.filter((x) => x.id !== id));
        renderList();
        toast(`已删除「${item.title}」`);
      }
    });

    $("almList").addEventListener("change", (e) => {
      const t = e.target;
      if (t.dataset.act !== "toggle") return;
      const card = t.closest(".alm-card");
      if (!card) return;
      const id = card.dataset.id;
      alarms = E.saveAlarms(alarms.map((x) => (x.id === id ? { ...x, enabled: t.checked } : x)));
      renderList();
    });

    window.addEventListener("storage", (e) => {
      if (e.key === E.ALARMS_KEY || e.key === "life_hub_alarms_runtime_v1") renderList();
    });
    window.addEventListener("alarms:changed", renderList);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("almModal").hidden) closeModal(); });
  }

  renderTemplates();
  bindEvents();
  updateClock();
  renderList();
  setInterval(updateClock, 1000);
  setInterval(() => renderList(), 30000);
})();

// Native reminder windows follow the device-local calendar palette only.
(() => {
  if (!window.desktopWidget?.isDesktop) return;
  const root = document.documentElement;
  const key = "life_hub_days_edition_v1";
  function paint() {
    let value;
    try { value = localStorage.getItem(key); } catch {}
    if (value === "classic" || (!value && root.dataset.uiVersion === "classic")) {
      delete root.dataset.calendarEdition;
    } else {
      root.dataset.calendarEdition = ["B","C"].includes(value) ? value : "A";
    }
  }
  const field = document.querySelector('#almForm [name="icon"]');
  const preview = () => field.classList.toggle("ca-default",field.value === "⏰");
  field.addEventListener("input",preview);
  new MutationObserver(preview).observe(document.getElementById("almModal"),{attributes:true,attributeFilter:["hidden"]});
  preview();
  paint();
  window.addEventListener("storage", event => {
    if (!event.key || event.key === key || event.key === "life_hub_ui_version_v1") paint();
  });
})();
