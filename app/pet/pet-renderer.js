"use strict";
/**
 * 噜噜桌宠 · 离线渲染器（Canvas 2D 精灵播放 / 几何占位 / 状态机 / 气泡交互）
 * 性能约束：
 *  - 默认高度 100px，最大帧率 <= 12 FPS（帧间隔 >= 84ms）
 *  - 静止或隐藏时彻底停止定时器绘制
 *  - 精灵图 LRU 缓存 <= 3 组
 *  - 提醒渲染完成立即回传 ACK（目标 < 50ms，远低于 500ms 指标与 1s 回退阈值）
 */
(() => {
  const B = window.luluPetBridge;
  if (!B) return;

  const MAX_FPS = 12;
  const MIN_FRAME_MS = Math.ceil(1000 / MAX_FPS); // 84ms
  const MAX_CLIP_CACHE = 3;
  const IDLE_SLEEP_MS = 180000; // 3 minutes idle -> sleep

  const STATE_PRIORITY = {
    formal_remind: 6,
    ahead_remind: 5,
    react: 4,
    happy: 3,
    fidget: 2,
    run: 2,
    idle: 1,
    quiet: 1,
    sleep: 0,
  };

  const SIZE_MAP = { sm: 80, md: 100, lg: 128, xl: 156 };

  const $ = (id) => document.getElementById(id);
  const canvas = $("petCanvas");
  const ctx = canvas.getContext("2d");
  const petHit = $("petHit");
  const bubbleEl = $("petBubble");
  const hoverPillEl = $("petHoverPill");
  const toastEl = $("petToastBadge");
  const focusPillEl = $("petFocusPill");

  const S = {
    cfg: {
      size: "md",
      opacity: 0.94,
      standbyMode: "quiet",
      autoSleep: true,
      allowInteract: true,
      randomWalk: false,
      anchorSide: "right",
    },
    assets: { mode: "placeholder", actions: {}, clips: {}, fidgets: [], modes: {} },
    agenda: { items: [], totalCount: 0, overdueCount: 0 },
    focusEndsAt: 0,
    state: "idle",
    activeReminder: null, // current reminder payload
    agendaOpen: false,
    lastInteractAt: Date.now(),
    mouseIgnored: true,
    dragging: false,
    dragStartX: 0,
    dragStartY: 0,
    dragMoved: false,
    clickTimer: null,
    // Playback
    curClipId: "",
    curFrameIdx: 0,
    frameTimer: null,
    returnTimer: null,
    autoCloseTimer: null,
    ringTimer: null,
    ringMuted: false,
    ringCount: 0,
    toastTimer: null,
    walkTimer: null,
    walkDir: -1,
    fidgetTimer: null,
    sleepCheckTimer: null,
    reducedMotion: window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    // LRU clip cache: Map<clipId, { img, meta, lastUsed }> (max 3!)
    clipCache: new Map(),
    loadingClips: new Map(),
    // Metrics
    drawnFrames: 0,
  };

  function esc(str) {
    return String(str ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  // ---------------------------------------------------------------------------
  // WebAudio synthesis (reuses AlarmEngine tones offline inside pet window)
  // ---------------------------------------------------------------------------
  function playToneSound(kind = "chime") {
    if (kind === "mute") return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ac = new Ctx();
      const now = ac.currentTime;
      const tone = (freq, start, dur, vol = 0.12, type = "sine") => {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now + start);
        g.gain.setValueAtTime(0.0001, now + start);
        g.gain.exponentialRampToValueAtTime(vol, now + start + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
        osc.connect(g);
        g.connect(ac.destination);
        osc.start(now + start);
        osc.stop(now + start + dur + 0.03);
      };
      if (kind === "melody") {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.12, 0.26, 0.12, "triangle"));
      } else if (kind === "urgent") {
        tone(880, 0, 0.15, 0.14, "square");
        tone(1174.66, 0.2, 0.17, 0.14, "square");
        tone(880, 0.5, 0.15, 0.14, "square");
        tone(1174.66, 0.7, 0.2, 0.14, "square");
      } else {
        tone(783.99, 0, 0.42, 0.12, "sine");
        tone(1046.5, 0.15, 0.5, 0.12, "sine");
        tone(1318.5, 0.32, 0.62, 0.1, "sine");
      }
      setTimeout(() => { try { ac.close(); } catch {} }, 1500);
    } catch {}
  }

  function stopRingLoop() {
    clearInterval(S.ringTimer);
    S.ringTimer = null;
  }

  // ---------------------------------------------------------------------------
  // Transparent click-through hit testing
  // ---------------------------------------------------------------------------
  function setIgnoreMouse(ignore) {
    const next = Boolean(ignore);
    if (S.mouseIgnored === next) return;
    S.mouseIgnored = next;
    B.setIgnoreMouse(next);
  }

  function isPointInteractive(x, y) {
    if (S.dragging) return true;
    const hitEls = [petHit];
    if (!bubbleEl.hidden) hitEls.push(bubbleEl);
    for (const el of hitEls) {
      const r = el.getBoundingClientRect();
      if (x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 4 && y <= r.bottom + 4) {
        return true;
      }
    }
    return false;
  }

  window.addEventListener("mousemove", (e) => {
    if (S.dragging) {
      const dx = e.screenX - S.dragStartX;
      const dy = e.screenY - S.dragStartY;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) S.dragMoved = true;
      S.dragStartX = e.screenX;
      S.dragStartY = e.screenY;
      B.dragMove(dx, dy);
      return;
    }
    setIgnoreMouse(!isPointInteractive(e.clientX, e.clientY));
  });

  window.addEventListener("mouseup", () => {
    if (!S.dragging) return;
    S.dragging = false;
    petHit.classList.remove("is-dragging");
    if (S.dragMoved) {
      B.dragEnd().catch(() => {});
    }
  });

  window.addEventListener("mouseleave", () => {
    if (!S.dragging && bubbleEl.hidden) {
      hoverPillEl.hidden = true;
      setIgnoreMouse(true);
    }
  });

  // ---------------------------------------------------------------------------
  // Canvas sizing & LRU sprite cache (<= 3 clips)
  // ---------------------------------------------------------------------------
  function applyLook() {
    const hPx = SIZE_MAP[S.cfg.size] || 100;
    const isDuo = (S.assets.character || S.cfg.character) === "lulu_duo";
    const wPx = isDuo ? Math.min(260, Math.round(hPx * 1.18)) : Math.round(hPx * 0.96);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.style.width = `${wPx}px`;
    canvas.style.height = `${hPx}px`;
    if (canvas.width !== Math.round(wPx * dpr) || canvas.height !== Math.round(hPx * dpr)) {
      canvas.width = Math.round(wPx * dpr);
      canvas.height = Math.round(hPx * dpr);
    }
    document.documentElement.style.setProperty("--pet-opacity", String(S.cfg.opacity ?? 0.94));
    document.documentElement.dataset.anchor = S.cfg.anchorSide === "left" ? "left" : "right";
    drawCurrentFrame();
  }

  function evictClipCacheIfNeeded() {
    while (S.clipCache.size > MAX_CLIP_CACHE) {
      let oldestKey = null;
      let oldestTime = Infinity;
      for (const [k, v] of S.clipCache.entries()) {
        if (k === S.curClipId) continue;
        if (v.lastUsed < oldestTime) {
          oldestTime = v.lastUsed;
          oldestKey = k;
        }
      }
      if (!oldestKey) break;
      const victim = S.clipCache.get(oldestKey);
      if (victim && victim.img) victim.img.src = "";
      S.clipCache.delete(oldestKey);
    }
  }

  function ensureClipLoaded(clipId) {
    if (!clipId || clipId.startsWith("placeholder:")) return Promise.resolve(null);
    const cached = S.clipCache.get(clipId);
    if (cached) {
      cached.lastUsed = Date.now();
      return Promise.resolve(cached);
    }
    if (S.loadingClips.has(clipId)) return S.loadingClips.get(clipId);

    const p = B.loadClip(clipId)
      .then((res) => {
        if (!res || !res.ok || !res.dataUrl) return null;
        return new Promise((resolve) => {
          const img = new Image();
          img.onload = () => {
            const entry = { img, meta: res.meta, lastUsed: Date.now() };
            S.clipCache.set(clipId, entry);
            evictClipCacheIfNeeded();
            resolve(entry);
          };
          img.onerror = () => resolve(null);
          img.src = res.dataUrl;
        });
      })
      .catch(() => null)
      .finally(() => {
        S.loadingClips.delete(clipId);
      });

    S.loadingClips.set(clipId, p);
    return p;
  }

  // ---------------------------------------------------------------------------
  // Built-in geometric procedural placeholder character (100% original Canvas 2D)
  // ---------------------------------------------------------------------------
  function drawPlaceholderFrame(action, tick) {
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.save();

    const s = Math.min(w, h) / 100;
    ctx.scale(s, s);
    const cx = (w / s) / 2;
    const cy = (h / s) * 0.58;

    const bob = action === "quiet"
      ? 0
      : action === "happy"
        ? -Math.abs(Math.sin(tick * 0.7)) * 7
        : action === "run"
          ? -Math.abs(Math.sin(tick * 0.85)) * 4
          : action === "sleep"
            ? Math.sin(tick * 0.25) * 1.2
            : Math.sin(tick * 0.35) * 1.8;

    // Ground shadow
    ctx.fillStyle = "rgba(15, 23, 42, 0.16)";
    ctx.beginPath();
    ctx.ellipse(cx, cy + 31, 28 - Math.abs(bob) * 0.5, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(cx, cy + bob);

    // Ears
    const earWiggle = action === "react" || action === "happy" ? Math.sin(tick * 1.1) * 2.5 : 0;
    ctx.fillStyle = "#b5835a";
    ctx.beginPath();
    ctx.ellipse(-20, -24 + earWiggle * 0.4, 7, 8, -0.3, 0, Math.PI * 2);
    ctx.ellipse(20, -24 - earWiggle * 0.4, 7, 8, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e8c4a2";
    ctx.beginPath();
    ctx.ellipse(-20, -24 + earWiggle * 0.4, 3.5, 4.5, -0.3, 0, Math.PI * 2);
    ctx.ellipse(20, -24 - earWiggle * 0.4, 3.5, 4.5, 0.3, 0, Math.PI * 2);
    ctx.fill();

    // Plump rounded body
    const bodyGrad = ctx.createRadialGradient(-8, -14, 6, 0, 4, 38);
    bodyGrad.addColorStop(0, "#dfba93");
    bodyGrad.addColorStop(1, "#b88459");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(0, 2, 31, 29, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#7c5334";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Soft belly
    ctx.fillStyle = "#f4dfc6";
    ctx.beginPath();
    ctx.ellipse(0, 12, 19, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    // Little tangerine on head (classic capybara zen touch)
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.arc(0, -28, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#b45309";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = "#22c55e";
    ctx.beginPath();
    ctx.ellipse(4, -34, 4, 2, -0.4, 0, Math.PI * 2);
    ctx.fill();

    // Snout
    ctx.fillStyle = "#a37049";
    ctx.beginPath();
    ctx.ellipse(0, -2, 11, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#4b2e19";
    ctx.beginPath();
    ctx.ellipse(0, -4, 3.5, 2.3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Mouth
    ctx.strokeStyle = "#4b2e19";
    ctx.lineWidth = 1.8;
    ctx.lineCap = "round";
    ctx.beginPath();
    if (action === "happy" || action === "react") {
      ctx.arc(0, 0, 5, 0.15 * Math.PI, 0.85 * Math.PI);
    } else {
      ctx.moveTo(-4, 1);
      ctx.quadraticCurveTo(0, 3.5, 4, 1);
    }
    ctx.stroke();

    // Eyes
    const blink = action === "idle" && (tick % 24 === 0);
    ctx.strokeStyle = "#3b2313";
    ctx.fillStyle = "#3b2313";
    ctx.lineWidth = 2.1;
    if (action === "sleep" || blink) {
      ctx.beginPath();
      ctx.moveTo(-17, -9);
      ctx.quadraticCurveTo(-13, -6, -9, -9);
      ctx.moveTo(9, -9);
      ctx.quadraticCurveTo(13, -6, 17, -9);
      ctx.stroke();
    } else if (action === "happy") {
      ctx.beginPath();
      ctx.moveTo(-17, -8);
      ctx.quadraticCurveTo(-13, -13, -9, -8);
      ctx.moveTo(9, -8);
      ctx.quadraticCurveTo(13, -13, 17, -8);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(-13, -9, 2.8, 0, Math.PI * 2);
      ctx.arc(13, -9, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(-14, -10, 1, 0, Math.PI * 2);
      ctx.arc(12, -10, 1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rosy cheeks
    ctx.fillStyle = action === "react" || action === "happy" ? "rgba(244, 114, 182, 0.55)" : "rgba(244, 114, 182, 0.28)";
    ctx.beginPath();
    ctx.ellipse(-20, -2, 4.5, 2.8, 0, 0, Math.PI * 2);
    ctx.ellipse(20, -2, 4.5, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Waving paw when wave / formal_remind / ahead_remind
    if (action === "wave") {
      const waveAng = Math.sin(tick * 1.1) * 0.45 - 0.5;
      ctx.save();
      ctx.translate(27, 2);
      ctx.rotate(waveAng);
      ctx.fillStyle = "#c9966a";
      ctx.beginPath();
      ctx.ellipse(6, -6, 6, 9, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#7c5334";
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }

    // Sleeping Zzz
    if (action === "sleep") {
      const rise = (tick % 12) * 1.2;
      ctx.fillStyle = "rgba(100, 116, 139, 0.85)";
      ctx.font = "bold 9px Segoe UI, sans-serif";
      ctx.fillText("z", 22, -18 - rise * 0.4);
      ctx.font = "bold 11px Segoe UI, sans-serif";
      ctx.fillText("Z", 28, -26 - rise * 0.7);
    }

    // Sparkles on happy / heart on react
    if (action === "happy") {
      ctx.fillStyle = "#f59e0b";
      const sp = Math.sin(tick * 0.9) * 3;
      ctx.font = "bold 12px Segoe UI, sans-serif";
      ctx.fillText("✦", -34, -22 + sp);
      ctx.fillText("✦", 26, -24 - sp);
    } else if (action === "react") {
      ctx.fillStyle = "#f43f5e";
      ctx.font = "bold 12px Segoe UI, sans-serif";
      ctx.fillText("♥", 23, -22 - (tick % 6) * 1.2);
    }

    ctx.restore();
    S.drawnFrames++;
  }

  function restingState() {
    return S.cfg.standbyMode === "active" ? "idle" : "quiet";
  }

  function actionForState(st) {
    if (st === "formal_remind" || st === "ahead_remind") return "wave";
    if (st === "happy") return "happy";
    if (st === "react") return "react";
    if (st === "sleep") return "sleep";
    if (st === "quiet") return "quiet";
    if (st === "fidget") return "fidget";
    if (st === "run") return "run";
    return "idle";
  }

  function resolveClipForAction(act) {
    if (S.assets.mode !== "lulu") return `placeholder:${act}`;
    if (act === "fidget" && Array.isArray(S.assets.fidgets) && S.assets.fidgets.length) {
      return S.assets.fidgets[Math.floor(Math.random() * S.assets.fidgets.length)];
    }
    return S.assets.actions[act] || S.assets.actions.idle || `placeholder:${act}`;
  }

  function drawCurrentFrame() {
    const act = actionForState(S.state);
    if (!S.curClipId || S.curClipId.startsWith("placeholder:")) {
      drawPlaceholderFrame(act, S.curFrameIdx);
      return;
    }
    const cached = S.clipCache.get(S.curClipId);
    if (!cached || !cached.img || !cached.meta) {
      drawPlaceholderFrame(act, S.curFrameIdx);
      return;
    }
    const { img, meta } = cached;
    const seqIdx = S.curFrameIdx % meta.seq.length;
    const cellIdx = meta.seq[seqIdx] || 0;
    const col = cellIdx % meta.cols;
    const row = Math.floor(cellIdx / meta.cols);
    const sx = col * meta.w;
    const sy = row * meta.h;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const scale = Math.min(canvas.width / meta.w, canvas.height / meta.h);
    const dw = Math.round(meta.w * scale);
    const dh = Math.round(meta.h * scale);
    const dx = Math.round((canvas.width - dw) / 2);
    const dy = Math.round(canvas.height - dh);
    ctx.drawImage(img, sx, sy, meta.w, meta.h, dx, dy, dw, dh);
    S.drawnFrames++;
  }

  function stopAnimLoop() {
    clearTimeout(S.frameTimer);
    S.frameTimer = null;
  }

  function scheduleNextFrame() {
    stopAnimLoop();
    if (document.hidden) return; // Zero CPU when hidden

    const act = actionForState(S.state);
    const mode = S.assets.modes?.[act] || (act === "quiet" ? "still" : "loop");
    if (S.reducedMotion && (act === "idle" || act === "sleep" || act === "quiet")) {
      drawCurrentFrame();
      return; // Stationary: stop redrawing
    }

    // Real sprite playback
    if (S.curClipId && !S.curClipId.startsWith("placeholder:")) {
      const cached = S.clipCache.get(S.curClipId);
      if (!cached || !cached.meta) {
        ensureClipLoaded(S.curClipId).then(() => {
          drawCurrentFrame();
          scheduleNextFrame();
        });
        return;
      }
      if (mode === "still" || cached.meta.frames <= 1) {
        drawCurrentFrame();
        return; // Stationary: stop redrawing
      }
      const rawDelayMs = Math.round((cached.meta.delays[S.curFrameIdx % cached.meta.delays.length] || 0.1) * 1000);
      const waitMs = Math.max(MIN_FRAME_MS, rawDelayMs);
      S.frameTimer = setTimeout(() => {
        S.curFrameIdx++;
        if (S.curFrameIdx >= cached.meta.frames) {
          if (mode === "once" && S.state !== "formal_remind" && S.state !== "ahead_remind") {
            setState(restingState(), { force: true });
            return;
          }
          S.curFrameIdx = 0;
        }
        drawCurrentFrame();
        scheduleNextFrame();
      }, waitMs);
      return;
    }

    // Built-in placeholder cadence (strictly <= 12 FPS; quiet standby is completely still)
    if (mode === "still" || act === "quiet") {
      drawCurrentFrame();
      return;
    }
    const stepMs = act === "sleep" ? 280 : act === "idle" ? 180 : 100;
    S.frameTimer = setTimeout(() => {
      S.curFrameIdx = (S.curFrameIdx + 1) % 240;
      drawCurrentFrame();
      scheduleNextFrame();
    }, Math.max(MIN_FRAME_MS, stepMs));
  }

  // ---------------------------------------------------------------------------
  // State Machine (Priority: formal > ahead > react > happy > fidget/run > idle > sleep)
  // ---------------------------------------------------------------------------
  function setState(nextState, { force = false, durationMs = 0 } = {}) {
    const curP = STATE_PRIORITY[S.state] ?? 1;
    const nextP = STATE_PRIORITY[nextState] ?? 1;
    if (!force && S.state === "formal_remind" && nextState !== "formal_remind") {
      return false; // Formal reminder cannot be interrupted by random animations
    }
    if (!force && nextP < curP && S.state !== "idle" && S.state !== "quiet" && S.state !== "sleep") {
      return false;
    }

    clearTimeout(S.returnTimer);
    S.returnTimer = null;
    S.state = nextState;
    S.curFrameIdx = 0;
    const act = actionForState(nextState);
    S.curClipId = resolveClipForAction(act);
    drawCurrentFrame();
    if (!S.curClipId.startsWith("placeholder:")) {
      ensureClipLoaded(S.curClipId).then(() => drawCurrentFrame());
    }
    scheduleNextFrame();

    if (durationMs > 0) {
      S.returnTimer = setTimeout(() => {
        if (S.state === nextState && !S.activeReminder) {
          setState(restingState(), { force: true });
        }
      }, durationMs);
    }
    return true;
  }

  function touchInteraction() {
    S.lastInteractAt = Date.now();
    if (S.state === "sleep") setState(restingState(), { force: true });
  }

  function showToast(text, ms = 2600) {
    toastEl.textContent = text;
    toastEl.hidden = false;
    clearTimeout(S.toastTimer);
    S.toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, ms);
  }

  // ---------------------------------------------------------------------------
  // Bubble Renderers (Agenda / Advance / Formal Alarm / Calendar / Life)
  // ---------------------------------------------------------------------------
  function greetingText() {
    const h = new Date().getHours();
    if (h < 6) return "夜深了";
    if (h < 11) return "早上好";
    if (h < 14) return "中午好";
    if (h < 18) return "下午好";
    return "晚上好";
  }

  function closeBubble() {
    stopRingLoop();
    clearTimeout(S.autoCloseTimer);
    S.autoCloseTimer = null;
    S.activeReminder = null;
    S.agendaOpen = false;
    bubbleEl.hidden = true;
    bubbleEl.innerHTML = "";
    bubbleEl.className = "pet-bubble";
    if (S.state === "formal_remind" || S.state === "ahead_remind") {
      setState(restingState(), { force: true });
    }
    setIgnoreMouse(true);
  }

  function renderAgendaBubble() {
    if (S.activeReminder) return; // Don't overwrite active formal/ahead reminder
    S.agendaOpen = true;
    hoverPillEl.hidden = true;
    const items = (S.agenda.items || []).slice(0, 5);
    const total = Number(S.agenda.totalCount ?? items.length) || 0;
    const headMsg = total > 0 ? `${greetingText()}，今天还有 ${total} 件事` : `${greetingText()}，今日事项已清空 ✨`;

    const listHtml = items.length
      ? items.map((it) => `
          <div class="pb-item ${it.overdue ? "is-overdue" : ""}" data-kind="${esc(it.kind)}" data-id="${esc(it.id)}">
            <span class="pb-item-ic">${esc(it.icon || "📌")}</span>
            <span class="pb-item-time">${esc(it.overdue ? "逾期" : (it.time || "全天"))}</span>
            <span class="pb-item-title" data-act="open-item" title="${esc(it.title)}">${esc(it.title)}</span>
            <button type="button" class="pb-item-done" data-act="quick-done" title="标记已完成">✓</button>
          </div>`).join("")
      : `<div class="pb-empty">今天没有待办或闹钟，享受轻松时光吧～</div>`;

    bubbleEl.className = "pet-bubble";
    bubbleEl.innerHTML = `
      <div class="pb-head">
        <span class="pb-badge">🐾 ${esc(headMsg)}</span>
        <div class="pb-head-acts">
          <button type="button" class="pb-icon-btn" data-act="close" title="关闭">✕</button>
        </div>
      </div>
      <div class="pb-list">${listHtml}</div>
      <div class="pb-foot">
        <button type="button" class="pb-link-btn" data-act="new-event">＋ 新建事件</button>
        <button type="button" class="pb-link-btn" data-act="open-all">查看全部 →</button>
      </div>`;
    bubbleEl.hidden = false;
  }

  function renderReminderBubble(rem) {
    stopRingLoop();
    clearTimeout(S.autoCloseTimer);
    S.agendaOpen = false;
    hoverPillEl.hidden = true;
    S.activeReminder = rem;

    const isAhead = rem.stage === "ahead";
    const isCalendar = rem.type === "calendar";
    const isLife = rem.type === "life";
    const isPreview = rem.stage === "preview";
    const isFormalAlarm = rem.type === "alarm" && !isAhead;

    S.ringMuted = isAhead || isLife || rem.sound === "mute";
    S.ringCount = 0;

    let badgeText = "🔔 到时间啦！";
    let badgeCls = "is-accent";
    let bubbleCls = "pet-bubble is-formal";

    if (isAhead) {
      badgeText = `⏰ ${rem.label || "即将提醒"}`;
      badgeCls = "is-warn";
      bubbleCls = "pet-bubble is-ahead";
    } else if (isCalendar) {
      if (rem.stage === "birthday") badgeText = "🎂 生日祝福";
      else if (rem.stage === "anniversary") badgeText = "💐 纪念日祝福";
      else badgeText = "📅 日历事件";
    } else if (isLife) {
      badgeText = `${rem.icon || "🌿"} ${rem.label || "生活提醒"}`;
      bubbleCls = "pet-bubble";
    } else if (isPreview) {
      badgeText = "🧪 测试提醒预览";
    } else if (rem.stage === "catchup") {
      badgeText = "🔔 漏响补提";
    } else if (rem.stage === "snooze") {
      badgeText = "⏰ 贪睡后再提醒";
    }

    let actsHtml = "";
    if (isAhead) {
      actsHtml = `
        <div class="pb-btn-row">
          <button type="button" class="pb-btn primary" data-act="dismiss">知道了</button>
          <button type="button" class="pb-btn" data-act="view-detail">查看详情</button>
        </div>`;
    } else if (isLife) {
      actsHtml = `
        <div class="pb-btn-row">
          <button type="button" class="pb-btn primary" data-act="dismiss">知道了</button>
        </div>`;
    } else if (isCalendar) {
      actsHtml = `
        <div class="pb-btn-row">
          ${rem.taskId ? `<button type="button" class="pb-btn ok" data-act="done">✓ 已完成</button>` : ""}
          <button type="button" class="pb-btn" data-act="view-detail">查看</button>
          <button type="button" class="pb-btn" data-act="dismiss">关闭</button>
        </div>`;
    } else {
      // Formal alarm or preview
      actsHtml = `
        <div class="pb-btn-row">
          <button type="button" class="pb-btn ok" data-act="done">${isPreview ? "✓ 关闭试听" : "✓ 已完成"}</button>
          ${rem.url ? `<button type="button" class="pb-btn primary" data-act="open-url">🔗 填报 ↗</button>` : ""}
          <button type="button" class="pb-btn" data-act="dismiss">关闭</button>
        </div>
        ${!isPreview ? `
        <div class="pb-snooze-row">
          <button type="button" class="pb-btn sm" data-act="snooze" data-min="5">5分钟后</button>
          <button type="button" class="pb-btn sm" data-act="snooze" data-min="10">10分钟后</button>
          <button type="button" class="pb-btn sm" data-act="snooze" data-min="15">15分钟后</button>
        </div>` : ""}`;
    }

    const showMuteBtn = isFormalAlarm || isCalendar || isPreview;
    bubbleEl.className = bubbleCls;
    bubbleEl.innerHTML = `
      <div class="pb-head">
        <span class="pb-badge ${badgeCls}">${esc(badgeText)}</span>
        <div class="pb-head-acts">
          ${showMuteBtn ? `<button type="button" class="pb-icon-btn" id="pbMuteBtn" data-act="toggle-mute" title="静音">${S.ringMuted ? "🔇" : "🔊"}</button>` : ""}
          <button type="button" class="pb-icon-btn" data-act="dismiss" title="关闭">✕</button>
        </div>
      </div>
      <div class="pb-rem-body">
        ${rem.time ? `<div class="pb-rem-time">${esc(rem.time)}</div>` : ""}
        <div class="pb-rem-title">${esc(rem.icon ? `${rem.icon} ` : "")}${esc(rem.title)}</div>
        ${rem.note ? `<div class="pb-rem-note">${esc(rem.note)}</div>` : ""}
      </div>
      ${actsHtml}`;
    bubbleEl.hidden = false;

    // Trigger pet animation by priority
    if (isAhead || isLife) {
      setState("ahead_remind", { force: true });
    } else {
      setState("formal_remind", { force: true });
    }

    // Play sound for formal reminders when unmuted
    if (!S.ringMuted) {
      const fireSound = () => {
        if (S.ringMuted || S.ringCount >= 3 || !S.activeReminder) {
          stopRingLoop();
          return;
        }
        S.ringCount++;
        playToneSound(rem.sound || "chime");
      };
      fireSound();
      if (isFormalAlarm) {
        S.ringTimer = setInterval(fireSound, 8000);
      }
    }

    // Auto-close for ahead (15s) / life reminders
    if (rem.autoCloseSec > 0) {
      S.autoCloseTimer = setTimeout(() => {
        if (S.activeReminder && S.activeReminder.reminderId === rem.reminderId) {
          const rid = rem.reminderId;
          closeBubble();
          B.userAction({ action: "ack-close", reminderId: rid, type: rem.type, taskId: rem.taskId }).catch(() => {});
        }
      }, rem.autoCloseSec * 1000);
    }

    // Immediately ACK delivery back to main process (<20ms)
    B.ackReminder(rem.reminderId).catch(() => {});
  }

  // ---------------------------------------------------------------------------
  // User interactions on Pet Figure & Bubble
  // ---------------------------------------------------------------------------
  petHit.addEventListener("mouseenter", () => {
    setIgnoreMouse(false);
    if (!S.activeReminder && !S.agendaOpen && S.cfg.allowInteract) {
      const next = (S.agenda.items || [])[0];
      if (next) {
        hoverPillEl.innerHTML = `<span class="hl-time">${esc(next.overdue ? "逾期" : (next.time || "今日"))}</span>${esc(next.icon || "📌")} ${esc(next.title)}`;
        hoverPillEl.hidden = false;
      }
    }
  });

  petHit.addEventListener("mouseleave", () => {
    hoverPillEl.hidden = true;
  });

  petHit.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    touchInteraction();
    S.dragging = true;
    S.dragMoved = false;
    S.dragStartX = e.screenX;
    S.dragStartY = e.screenY;
    petHit.classList.add("is-dragging");
    setIgnoreMouse(false);
  });

  petHit.addEventListener("click", () => {
    if (S.dragMoved) { S.dragMoved = false; return; }
    touchInteraction();
    if (!S.cfg.allowInteract) return;
    clearTimeout(S.clickTimer);
    S.clickTimer = setTimeout(() => {
      if (S.activeReminder) return;
      if (S.agendaOpen) {
        closeBubble();
      } else {
        setState("react", { durationMs: 1400 });
        B.requestAgenda().catch(() => {});
        renderAgendaBubble();
      }
    }, 210);
  });

  petHit.addEventListener("dblclick", () => {
    clearTimeout(S.clickTimer);
    touchInteraction();
    B.userAction({ action: "open-calendar" }).catch(() => {});
  });

  petHit.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    touchInteraction();
    B.openMenu();
  });

  bubbleEl.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    touchInteraction();
    const act = btn.dataset.act;

    if (act === "close") {
      closeBubble();
      return;
    }
    if (act === "new-event") {
      closeBubble();
      B.userAction({ action: "new-calendar-event" }).catch(() => {});
      return;
    }
    if (act === "open-all") {
      closeBubble();
      B.userAction({ action: "open-calendar" }).catch(() => {});
      return;
    }
    if (act === "open-item") {
      const row = btn.closest(".pb-item");
      if (!row) return;
      closeBubble();
      if (row.dataset.kind === "alarm") {
        B.userAction({ action: "open-alarms" }).catch(() => {});
      } else {
        B.userAction({ action: "open-calendar", eventId: row.dataset.id }).catch(() => {});
      }
      return;
    }
    if (act === "quick-done") {
      const row = btn.closest(".pb-item");
      if (!row) return;
      B.userAction({
        action: "done",
        type: row.dataset.kind,
        taskId: row.dataset.id,
      }).catch(() => {});
      // Optimistically remove item so UI feels instant
      S.agenda.items = (S.agenda.items || []).filter((x) => !(x.id === row.dataset.id && x.kind === row.dataset.kind));
      S.agenda.totalCount = Math.max(0, (S.agenda.totalCount || 1) - 1);
      renderAgendaBubble();
      return;
    }

    // Reminder actions
    const rem = S.activeReminder;
    if (!rem) return;

    if (act === "toggle-mute") {
      S.ringMuted = !S.ringMuted;
      if (S.ringMuted) stopRingLoop();
      const mb = $("pbMuteBtn");
      if (mb) mb.textContent = S.ringMuted ? "🔇" : "🔊";
      return;
    }
    if (act === "open-url" && rem.url) {
      B.userAction({ action: "open-url", url: rem.url, reminderId: rem.reminderId }).catch(() => {});
      return;
    }
    if (act === "view-detail") {
      const targetAct = rem.type === "alarm" ? "open-alarms" : "open-calendar";
      const payload = { action: targetAct, eventId: rem.taskId, reminderId: rem.reminderId };
      closeBubble();
      B.userAction(payload).catch(() => {});
      return;
    }
    if (act === "dismiss") {
      const payload = { action: "dismiss", reminderId: rem.reminderId, type: rem.type, taskId: rem.taskId };
      closeBubble();
      B.userAction(payload).catch(() => {});
      return;
    }
    if (act === "done") {
      const payload = { action: "done", reminderId: rem.reminderId, type: rem.type, taskId: rem.taskId, stage: rem.stage };
      closeBubble();
      B.userAction(payload).catch(() => {});
      return;
    }
    if (act === "snooze") {
      const minutes = Number(btn.dataset.min) || 10;
      const payload = { action: "snooze", reminderId: rem.reminderId, type: rem.type, taskId: rem.taskId, minutes };
      closeBubble();
      showToast(`⏰ ${minutes} 分钟后再提醒你`);
      B.userAction(payload).catch(() => {});
    }
  });

  // ---------------------------------------------------------------------------
  // Periodic background timers (auto-sleep, optional random walk, focus pill)
  // ---------------------------------------------------------------------------
  function startLifecycleTimers() {
    clearInterval(S.sleepCheckTimer);
    S.sleepCheckTimer = setInterval(() => {
      // Focus countdown badge
      if (S.focusEndsAt > Date.now()) {
        const sec = Math.max(0, Math.ceil((S.focusEndsAt - Date.now()) / 1000));
        const mm = String(Math.floor(sec / 60)).padStart(2, "0");
        const ss = String(sec % 60).padStart(2, "0");
        focusPillEl.textContent = `🍅 ${mm}:${ss}`;
        focusPillEl.hidden = false;
      } else if (!focusPillEl.hidden) {
        focusPillEl.hidden = true;
      }

      // Auto sleep after 3 min idle (only in active mode; quiet standby is already still & resting)
      if (S.cfg.autoSleep && S.cfg.standbyMode === "active" && !S.activeReminder && !S.agendaOpen && S.state === "idle") {
        if (Date.now() - S.lastInteractAt >= IDLE_SLEEP_MS) {
          setState("sleep");
        }
      }
    }, 1000);

    // Gentle random walk when user enables it (default OFF)
    clearInterval(S.walkTimer);
    S.walkTimer = setInterval(() => {
      if (!S.cfg.randomWalk || S.activeReminder || S.agendaOpen || S.dragging || S.state === "sleep") return;
      if (S.state !== "idle" && S.state !== "quiet") return;
      if (Math.random() < 0.35) {
        S.walkDir = Math.random() < 0.5 ? -1 : 1;
        setState("run", { durationMs: 2600 });
        let steps = 0;
        const iv = setInterval(() => {
          steps++;
          if (steps > 10 || S.dragging || S.activeReminder || !S.cfg.randomWalk) {
            clearInterval(iv);
            return;
          }
          B.dragMove(S.walkDir * 5, 0);
        }, 220);
      } else if (Math.random() < 0.3) {
        setState("fidget", { durationMs: 2200 });
      }
    }, 18000);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopAnimLoop();
    else scheduleNextFrame();
  });

  // ---------------------------------------------------------------------------
  // Main process IPC event handlers
  // ---------------------------------------------------------------------------
  function applySettingsPayload(payload) {
    if (!payload) return;
    const prevStandby = S.cfg.standbyMode;
    if (payload.cfg) S.cfg = { ...S.cfg, ...payload.cfg };
    if (payload.assets) S.assets = payload.assets;
    S.focusEndsAt = Number(payload.focusEndsAt || 0);
    applyLook();
    if (prevStandby !== S.cfg.standbyMode && !S.activeReminder && ["idle", "quiet", "sleep"].includes(S.state)) {
      setState(restingState(), { force: true });
    }
  }

  B.onInit((data) => {
    if (data?.assets) S.assets = data.assets;
    if (data?.settings) applySettingsPayload(data.settings);
    if (data?.agenda) S.agenda = data.agenda;
    if (data?.theme) applyTheme(data.theme);
    setState(restingState(), { force: true });
    startLifecycleTimers();
  });

  B.onSettings((payload) => {
    applySettingsPayload(payload);
  });

  B.onAssets((assets) => {
    S.assets = assets || S.assets;
    // Clear old sprite cache when asset folder changes
    for (const entry of S.clipCache.values()) {
      if (entry.img) entry.img.src = "";
    }
    S.clipCache.clear();
    setState(S.state, { force: true });
  });

  B.onAgenda((agenda) => {
    S.agenda = agenda || { items: [], totalCount: 0, overdueCount: 0 };
    if (S.agendaOpen && !S.activeReminder) renderAgendaBubble();
  });

  B.onReminder((rem) => {
    if (!rem || !rem.reminderId) return;
    touchInteraction();
    renderReminderBubble(rem);
  });

  B.onRevoke((info) => {
    if (S.activeReminder && info && S.activeReminder.reminderId === info.reminderId) {
      closeBubble();
    }
  });

  B.onCelebrate((info) => {
    touchInteraction();
    if (!S.activeReminder) {
      setState("happy", { force: false, durationMs: info?.allDone ? 4200 : 2600 });
      showToast(info?.allDone ? "🏆 今日事项全部完成，太棒啦！" : `🎉 ${info?.text || "干得漂亮！"}`, info?.allDone ? 3800 : 2400);
    }
  });

  function applyTheme(themeInfo = {}) {
    const t = String(themeInfo.theme || "light");
    const isDark = ["dark", "glass", "aurora", "sunset", "island"].includes(t);
    document.documentElement.dataset.petTheme = isDark ? "dark" : "light";
  }

  B.onTheme((themeInfo) => applyTheme(themeInfo));

  B.onCommand((cmd) => {
    if (cmd === "toggle-agenda") {
      touchInteraction();
      if (S.agendaOpen) closeBubble();
      else {
        B.requestAgenda().catch(() => {});
        renderAgendaBubble();
      }
    } else if (cmd === "play-fidget") {
      touchInteraction();
      if (!S.activeReminder) {
        const pool = ["fidget", "happy", "wave", "react"];
        const pick = pool[Math.floor(Math.random() * pool.length)];
        setState(pick, { force: true });
      }
    } else if (cmd === "play-dance") {
      touchInteraction();
      if (!S.activeReminder) {
        const firstFidget = Array.isArray(S.assets.fidgets) && S.assets.fidgets[0];
        if (firstFidget && S.assets.mode === "lulu") {
          clearTimeout(S.returnTimer);
          S.returnTimer = null;
          S.state = "fidget";
          S.curFrameIdx = 0;
          S.curClipId = firstFidget;
          drawCurrentFrame();
          ensureClipLoaded(firstFidget).then(() => {
            drawCurrentFrame();
            scheduleNextFrame();
          });
        } else {
          setState("happy", { force: true, durationMs: 2800 });
        }
      }
    }
  });

  // Boot handshake
  B.ready().then((initData) => {
    if (initData?.assets) S.assets = initData.assets;
    if (initData?.settings) applySettingsPayload(initData.settings);
    if (initData?.agenda) S.agenda = initData.agenda;
    if (initData?.theme) applyTheme(initData.theme);
    setState(restingState(), { force: true });
    startLifecycleTimers();
  }).catch(() => {
    applyLook();
    setState(restingState(), { force: true });
    startLifecycleTimers();
  });
})();
