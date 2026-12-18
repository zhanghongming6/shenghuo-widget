(() => {
  "use strict";

  const API_BASE = window.AppShell?.API_BASE || "./api";
  const showToast = (...args) => window.AppShell?.showToast?.(...args);
  const $ = (id) => document.getElementById(id);

  // Meta keys kept strictly on this browser (never uploaded into vault payload)
  const META_PASS_KEY = "life_hub_sync_pass_v1";
  const META_VER_KEY = "life_hub_sync_ver_v1";
  const META_AT_KEY = "life_hub_sync_at_v1";

  // Allowlisted user-data keys synced to cloud & exported to JSON backup
  const SYNC_KEYS = [
    "life_hub_work_cfg_v1",
    "life_hub_memos_v1",
    "life_hub_funds_watchlist_v1",
    "life_hub_theme_v1",
    "life_hub_widget_cfg_v1",
    "life_hub_days_matter_v1",
    "life_hub_days_cats_v1",
    "life_hub_days_pref_v1",
    "life_hub_scratch_stats_v1",
    "life_hub_lottery_picks_v1", "life_hub_lottery_tickets_v1",
    "life_hub_alarms_v1",
    "oil_app_city_v1",
    "oil_app_grade_v1",
    "oil_app_brand_v1",
    "oil_app_custom_discounts_v1",
    "oil_app_tank_size_v1",
    "oil_app_mpg_v1",
  ];

  const syncState = {
    passphrase: "",
    version: 0,
    updatedAt: "",
    status: "off", // 'off' | 'synced' | 'syncing' | 'dirty' | 'conflict' | 'error'
    lastError: "",
    pushTimer: null,
    isApplyingRemote: false,
    pendingChoice: null, // { mode: 'connect'|'conflict', serverVersion, serverUpdatedAt, serverData, serverSummary }
  };

  function escHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function loadMeta() {
    try {
      syncState.passphrase = localStorage.getItem(META_PASS_KEY) || "";
      syncState.version = Number(localStorage.getItem(META_VER_KEY)) || 0;
      syncState.updatedAt = localStorage.getItem(META_AT_KEY) || "";
      if (syncState.passphrase) {
        syncState.status = "synced";
      }
    } catch { /* ignore */ }
  }

  function saveMeta(passphrase, version, updatedAt, remember = true) {
    syncState.passphrase = passphrase || "";
    syncState.version = Number(version) || 0;
    syncState.updatedAt = updatedAt || "";
    try {
      if (remember && syncState.passphrase) {
        localStorage.setItem(META_PASS_KEY, syncState.passphrase);
        localStorage.setItem(META_VER_KEY, String(syncState.version));
        localStorage.setItem(META_AT_KEY, syncState.updatedAt);
      } else if (!remember) {
        localStorage.removeItem(META_PASS_KEY);
        localStorage.removeItem(META_VER_KEY);
        localStorage.removeItem(META_AT_KEY);
      }
    } catch { /* ignore */ }
  }

  function clearMeta() {
    localStorage.removeItem("life_hub_ticket_pending");
    syncState.passphrase = "";
    syncState.version = 0;
    syncState.updatedAt = "";
    syncState.status = "off";
    syncState.lastError = "";
    syncState.pendingChoice = null;
    clearTimeout(syncState.pushTimer);
    try {
      localStorage.removeItem(META_PASS_KEY);
      localStorage.removeItem(META_VER_KEY);
      localStorage.removeItem(META_AT_KEY);
    } catch { /* ignore */ }
  }

  function collectLocalData() {
    const data = {};
    for (const k of SYNC_KEYS) {
      try {
        const v = localStorage.getItem(k);
        if (v !== null) data[k] = v;
      } catch { /* ignore */ }
    }
    return data;
  }

  function summarizeData(data) {
    let ticketCount = 0;
    try {
      const tickets = JSON.parse(data.life_hub_lottery_tickets_v1 || "[]");
      if (Array.isArray(tickets)) ticketCount = tickets.length;
    } catch {}
    let memoCount = 0;
    let fundCount = 0;
    let daysCount = 0;
    let workSummary = "默认配置";
    try {
      const m = JSON.parse(data.life_hub_memos_v1 || "[]");
      if (Array.isArray(m)) memoCount = m.length;
    } catch { /* ignore */ }
    try {
      const f = JSON.parse(data.life_hub_funds_watchlist_v1 || "[]");
      if (Array.isArray(f)) fundCount = f.length;
    } catch { /* ignore */ }
    try {
      const d = JSON.parse(data.life_hub_days_matter_v1 || "[]");
      if (Array.isArray(d)) daysCount = d.filter((x) => x && !x.completed).length;
    } catch { /* ignore */ }
    try {
      const w = JSON.parse(data.life_hub_work_cfg_v1 || "null");
      if (w && typeof w === "object" && w.salary) {
        workSummary = `月薪 ¥${Number(w.salary).toLocaleString("zh-CN")} · ${w.payday || 15}日发薪`;
      }
    } catch { /* ignore */ }
    return {
      ticketCount,
      memoCount,
      fundCount,
      daysCount,
      hasWorkCfg: Boolean(data.life_hub_work_cfg_v1),
      workSummary,
      keyCount: Object.keys(data).length,
    };
  }

  function applyDataToLocal(data) {
    if (!data || typeof data !== "object") return;
    syncState.isApplyingRemote = true;
    try {
      for (const k of SYNC_KEYS) {
        if (Object.prototype.hasOwnProperty.call(data, k) && data[k] !== null && data[k] !== undefined) {
          const val = typeof data[k] === "string" ? data[k] : JSON.stringify(data[k]);
          localStorage.setItem(k, val);
          if (k === "life_hub_lottery_tickets_v1") localStorage.removeItem("life_hub_ticket_pending");
        }
      }
    } finally {
      syncState.isApplyingRemote = false;
    }
    reloadAllModulesFromStorage();
  }

  function reloadAllModulesFromStorage() {
    window.LotteryModule?.reloadSavedPicks?.();
    window.TicketBook?.refresh();
    try {
      window.AppShell?.reloadOilPrefs?.();
    } catch { /* ignore */ }
    try {
      window.AppShell?.reloadFundsFromStorage?.();
    } catch { /* ignore */ }
    try {
      window.AppShell?.reloadLifeMemoFromStorage?.();
    } catch { /* ignore */ }
    try {
      window.dispatchEvent(new Event("daysmatter:changed"));
    } catch { /* ignore */ }
  }

  // =========================================================================
  // API Helpers
  // =========================================================================
  async function apiPost(endpoint, payload) {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  }

  async function pullFromCloud(passphrase, { silent = false } = {}) {
    return apiPost("/sync/pull", { passphrase });
  }

  async function pushToCloud(passphrase, { force = false, silent = false } = {}) {
    if (!passphrase) return { ok: false };
    setStatus("syncing");
    const data = collectLocalData();
    try {
      const { status, data: resp } = await apiPost("/sync/push", {
        passphrase,
        data,
        baseVersion: syncState.version || null,
        force,
      });

      if (status === 409 && resp.conflict) {
        syncState.pendingChoice = {
          mode: "conflict",
          serverVersion: resp.serverVersion,
          serverUpdatedAt: resp.serverUpdatedAt,
          serverData: resp.serverData || {},
          serverSummary: resp.serverSummary || summarizeData(resp.serverData || {}),
        };
        setStatus("conflict", resp.error || "云端有其他设备保存的新版本");
        if (!silent) {
          showToast("检测到云端新版本冲突，请点顶部云同步选择合并方式");
        }
        renderSyncModal();
        return { ok: false, conflict: true };
      }

      if (status !== 200 || !resp.ok) {
        setStatus("error", resp.error || "云端上传失败");
        if (!silent) showToast(resp.error || "云端同步失败");
        renderSyncModal();
        return { ok: false };
      }

      if (data.life_hub_lottery_tickets_v1 === localStorage.getItem("life_hub_lottery_tickets_v1")) {
        localStorage.removeItem("life_hub_ticket_pending");
      }
      const remember = $("syncRememberCheck") ? $("syncRememberCheck").checked : Boolean(localStorage.getItem(META_PASS_KEY));
      saveMeta(passphrase, resp.version, resp.updatedAt, remember);
      syncState.pendingChoice = null;
      setStatus("synced");
      renderSyncModal();
      if (!silent) {
        showToast(`☁️ 已永久同步至云端（版本 v${resp.version}）`);
      }
      return { ok: true, version: resp.version, updatedAt: resp.updatedAt };
    } catch {
      setStatus("error", "网络连接异常，当前修改已暂存本机");
      if (!silent) showToast("网络异常，暂时保存在本机浏览器");
      renderSyncModal();
      return { ok: false };
    }
  }

  function schedulePush() {
    if (syncState.isApplyingRemote) return;
    if (!syncState.passphrase) return;
    if (syncState.status === "conflict") return;

    setStatus("dirty");
    clearTimeout(syncState.pushTimer);
    syncState.pushTimer = setTimeout(() => {
      if (syncState.passphrase && !syncState.isApplyingRemote) {
        pushToCloud(syncState.passphrase, { force: false, silent: true });
      }
    }, 1800);
  }

  async function autoPullOnBoot() {
    if (!syncState.passphrase || syncState.status === "dirty") return;
    if (localStorage.getItem("life_hub_ticket_pending") === "1") {
      await pushToCloud(syncState.passphrase, { silent: true });
      return;
    }
    setStatus("syncing");
    try {
      const { status, data: resp } = await pullFromCloud(syncState.passphrase, { silent: true });
      if (status === 200 && resp.ok) {
        if (syncState.status !== "syncing") return;
        if (resp.exists) {
          const picksKey = "life_hub_lottery_picks_v1";
          const localPicks = localStorage.getItem(picksKey);
          // Older clients saved picks without scheduling a push. Never undo a synced deletion ([]).
          const missingPicks = resp.data && !(picksKey in resp.data) && localPicks && localPicks !== "[]";
          if (resp.version > syncState.version) {
            applyDataToLocal(resp.data);
            saveMeta(syncState.passphrase, resp.version, resp.updatedAt, true);
            setStatus("synced");
            showToast(`☁️ 已自动拉取云端最新数据（v${resp.version}）`);
          } else {
            saveMeta(syncState.passphrase, resp.version, resp.updatedAt, true);
            setStatus("synced");
          }
          if (missingPicks) schedulePush();
        } else {
          // Vault not created on server yet -> push local to create it
          await pushToCloud(syncState.passphrase, { force: true, silent: true });
        }
      } else {
        setStatus("error", resp.error || "自动同步检查失败");
      }
    } catch {
      setStatus("error", "网络异常，已使用本机缓存");
    }
    renderSyncModal();
  }

  // =========================================================================
  // Status & UI Rendering
  // =========================================================================
  function setStatus(status, errMsg = "") {
    syncState.status = status;
    syncState.lastError = errMsg;
    updateTopbarIndicator();
  }

  function updateTopbarIndicator() {
    const btn = $("syncTrigger");
    const dot = $("syncStatusDot");
    const label = $("syncTriggerLabel");
    if (!btn || !dot) return;

    dot.className = "sync-status-dot";
    if (syncState.status === "synced") {
      dot.classList.add("is-synced");
      btn.title = `云端永久同步已开启（v${syncState.version} · ${syncState.updatedAt || "已同步"}）`;
      if (label) label.textContent = "已同步";
    } else if (syncState.status === "syncing" || syncState.status === "dirty") {
      dot.classList.add("is-syncing");
      btn.title = "正在同步到云端…";
      if (label) label.textContent = "同步中";
    } else if (syncState.status === "conflict" || syncState.status === "error") {
      dot.classList.add("is-warn");
      btn.title = syncState.lastError || "云同步需要处理";
      if (label) label.textContent = "待处理";
    } else {
      btn.title = "云端永久保存与数据备份（换设备/切域名不丢失）";
      if (label) label.textContent = "云同步";
    }
  }

  function generatePassphrase() {
    const words = ["qingyu", "sunny", "lucky", "cloud", "star", "mint", "gold", "breeze"];
    const chars = "abcdefghjkmnpqrstuvwxyz23456789";
    const pick = (n) => {
      let out = "";
      const arr = new Uint32Array(n);
      if (window.crypto?.getRandomValues) {
        window.crypto.getRandomValues(arr);
      } else {
        for (let i = 0; i < n; i++) arr[i] = Math.floor(Math.random() * 1e9);
      }
      for (let i = 0; i < n; i++) out += chars[arr[i] % chars.length];
      return out;
    };
    const w = words[Math.floor(Math.random() * words.length)];
    return `${w}-${pick(4)}-${pick(4)}`;
  }

  function renderSyncModal() {
    const banner = $("syncStatusBanner");
    const summaryEl = $("syncScopePills");
    const input = $("syncPassInput");
    const rememberWrap = $("syncRememberWrap");
    const connectActions = $("syncConnectActions");
    const activeActions = $("syncActiveActions");
    const conflictBox = $("syncConflictBox");
    if (!banner) return;

    const localData = collectLocalData();
    const localSum = summarizeData(localData);

    // 1. Status Banner
    let icon = "☁️";
    let title = "当前仅保存在本机浏览器";
    let desc = "设置一个专属同步口令，薪资、备忘录和基金盈亏将永久存入云端，换手机/电脑/新域名输入同一口令即可恢复。";
    let cls = "is-off";

    if (syncState.status === "synced" && syncState.passphrase) {
      icon = "✅";
      title = `云端永久同步已开启 · 版本 v${syncState.version || 1}`;
      desc = `最近同步：${syncState.updatedAt || "刚刚"} · 修改薪资、备忘录或基金持仓后 2 秒内自动存入服务器。`;
      cls = "is-synced";
    } else if (syncState.status === "syncing" || syncState.status === "dirty") {
      icon = "🔄";
      title = "正在同步到云端…";
      desc = "正在将最新改动安全写入服务器持久化数据库。";
      cls = "is-syncing";
    } else if (syncState.status === "conflict") {
      icon = "⚠️";
      title = "检测到其他设备更新了云端数据";
      desc = syncState.lastError || "请在下方选择保留云端版本还是以本机覆盖。";
      cls = "is-warn";
    } else if (syncState.status === "error") {
      icon = "⚠️";
      title = "云端同步暂未完成";
      desc = syncState.lastError || "网络异常，数据已安全保存在本机，可稍后重试。";
      cls = "is-warn";
    }

    banner.className = `sync-status-banner ${cls}`;
    banner.innerHTML = `
      <span class="sync-banner-ico">${icon}</span>
      <div class="sync-banner-text">
        <div class="sync-banner-title">${escHtml(title)}</div>
        <div class="sync-banner-desc">${escHtml(desc)}</div>
      </div>
    `;

    // 2. Scope Summary Pills
    if (summaryEl) {
      summaryEl.innerHTML = `
        <span class="sync-scope-pill">💼 ${escHtml(localSum.workSummary)}</span>
        <span class="sync-scope-pill">📅 倒数日 <b>${localSum.daysCount}</b> 项</span>
        <span class="sync-scope-pill">📝 备忘录 <b>${localSum.memoCount}</b> 篇</span>
        <span class="sync-scope-pill">💰 自选基金 <b>${localSum.fundCount}</b> 只</span>
        <span class="sync-scope-pill">购票记录 <b>${localSum.ticketCount}</b> 张</span>
        <span class="sync-scope-pill">⛽ 油价与挂件外观</span>
      `;
    }

    // 3. Connected vs Disconnected Controls
    const isConnected = Boolean(syncState.passphrase);
    if (input && isConnected && !input.value) {
      input.value = syncState.passphrase;
    }
    if (input) {
      input.readOnly = isConnected;
    }
    if ($("syncGenPassBtn")) {
      $("syncGenPassBtn").hidden = isConnected;
    }
    if (rememberWrap) {
      rememberWrap.hidden = isConnected;
    }
    if (connectActions) connectActions.hidden = isConnected;
    if (activeActions) activeActions.hidden = !isConnected;

    // 4. Conflict / Connect Merge Choice Box
    if (conflictBox) {
      if (syncState.pendingChoice) {
        const pc = syncState.pendingChoice;
        const cs = pc.serverSummary || { memoCount: 0, fundCount: 0, workSummary: "已有配置" };
        conflictBox.hidden = false;
        conflictBox.innerHTML = `
          <div class="sync-choice-head">
            ${pc.mode === "connect" ? "☁️ 该口令在云端已有永久档案，请选择同步方向：" : "⚠️ 发现云端新版本冲突，请选择保留哪一份："}
          </div>
          <div class="sync-choice-compare">
            <div class="sync-compare-col">
              <div class="sync-compare-lbl">☁️ 云端档案（v${pc.serverVersion}）</div>
              <div class="sync-compare-meta">更新于 ${escHtml(pc.serverUpdatedAt || "--")}</div>
              <div class="sync-compare-items">购票 ${summarizeData(pc.serverData || {}).ticketCount} 张 · 备忘录 ${cs.memoCount} 篇 · 自选基金 ${cs.fundCount} 只</div>
            </div>
            <div class="sync-compare-col">
              <div class="sync-compare-lbl">💻 当前本机</div>
              <div class="sync-compare-meta">当前浏览器内数据</div>
              <div class="sync-compare-items">购票 ${localSum.ticketCount} 张 · 备忘录 ${localSum.memoCount} 篇 · 自选基金 ${localSum.fundCount} 只</div>
            </div>
          </div>
          <div class="sync-choice-btns">
            <button type="button" class="btn-primary-sm" id="syncUseCloudBtn">⬇️ 拉取云端覆盖本机（换设备推荐）</button>
            <button type="button" class="btn-outline-sm" id="syncUseLocalBtn">⬆️ 用本机覆盖云端</button>
            <button type="button" class="btn-outline-sm" id="syncCancelChoiceBtn">取消</button>
          </div>
        `;
      } else {
        conflictBox.hidden = true;
        conflictBox.innerHTML = "";
      }
    }
  }

  function openSyncModal() {
    const modal = $("cloudSyncModal");
    if (!modal) return;
    if ($("syncPassInput")) {
      $("syncPassInput").value = syncState.passphrase || "";
    }
    renderSyncModal();
    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeSyncModal() {
    const modal = $("cloudSyncModal");
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    modal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  // =========================================================================
  // Local JSON Backup Export / Import (Offline Fallback)
  // =========================================================================
  function exportBackupJson() {
    const data = collectLocalData();
    const sum = summarizeData(data);
    const payload = {
      app: "生活晴雨表",
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      summary: { memoCount: sum.memoCount, fundCount: sum.fundCount },
      data,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const d = new Date();
    const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    a.href = url;
    a.download = `生活晴雨表备份_${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`已导出完整备份（备忘录 ${sum.memoCount} 篇 · 自选基金 ${sum.fundCount} 只）`);
  }

  function importBackupFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result || ""));
        const data = parsed && typeof parsed.data === "object" ? parsed.data : parsed;
        if (!data || typeof data !== "object") {
          throw new Error("备份文件格式不正确");
        }
        const matchedKeys = SYNC_KEYS.filter((k) => Object.prototype.hasOwnProperty.call(data, k));
        if (!matchedKeys.length) {
          throw new Error("文件中未检测到生活晴雨表有效数据");
        }
        applyDataToLocal(data);
        const sum = summarizeData(collectLocalData());
        renderSyncModal();
        showToast(`✅ 已恢复备份（备忘录 ${sum.memoCount} 篇 · 自选基金 ${sum.fundCount} 只）`);
        if (syncState.passphrase) {
          await pushToCloud(syncState.passphrase, { force: true, silent: true });
        }
      } catch (err) {
        showToast(err?.message || "导入失败：请选择有效的 JSON 备份文件");
      }
    };
    reader.readAsText(file, "utf-8");
  }

  // =========================================================================
  // Event Binding
  // =========================================================================
  function bindSyncEvents() {
    $("syncTrigger")?.addEventListener("click", openSyncModal);
    $("closeCloudSyncModal")?.addEventListener("click", closeSyncModal);
    $("cloudSyncModal")?.addEventListener("click", (e) => {
      if (e.target === $("cloudSyncModal")) closeSyncModal();
    });

    // Show/hide passphrase
    $("syncPassToggle")?.addEventListener("click", () => {
      const inp = $("syncPassInput");
      const btn = $("syncPassToggle");
      if (!inp || !btn) return;
      const show = inp.type === "password";
      inp.type = show ? "text" : "password";
      btn.textContent = show ? "🙈" : "👁️";
    });

    // Generate strong passphrase
    $("syncGenPassBtn")?.addEventListener("click", () => {
      const inp = $("syncPassInput");
      if (!inp) return;
      inp.value = generatePassphrase();
      inp.type = "text";
      if ($("syncPassToggle")) $("syncPassToggle").textContent = "🙈";
      inp.focus();
      inp.select();
      showToast("已生成高强度随机口令，请妥善记住或截图保存");
    });

    // Connect & Sync button (Smart pull-or-push)
    $("syncConnectBtn")?.addEventListener("click", async () => {
      const pass = ($("syncPassInput")?.value || "").trim();
      if (pass.length < 6) {
        showToast("同步口令至少需要 6 位字符（建议字母+数字）");
        $("syncPassInput")?.focus();
        return;
      }
      const btn = $("syncConnectBtn");
      const orig = btn.textContent;
      btn.disabled = true;
      btn.textContent = "正在连接云端…";
      try {
        const { status, data: resp } = await pullFromCloud(pass);
        if (status !== 200 || !resp.ok) {
          setStatus("error", resp.error || "连接云端失败");
          showToast(resp.error || "连接云端失败");
          renderSyncModal();
          return;
        }
        if (resp.exists) {
          // Existing cloud vault found -> let user confirm direction cleanly
          syncState.pendingChoice = {
            mode: "connect",
            passphrase: pass,
            serverVersion: resp.version,
            serverUpdatedAt: resp.updatedAt,
            serverData: resp.data || {},
            serverSummary: resp.summary || summarizeData(resp.data || {}),
          };
          renderSyncModal();
        } else {
          // New vault -> upload current local data immediately
          const remember = $("syncRememberCheck")?.checked ?? true;
          saveMeta(pass, 0, "", remember);
          await pushToCloud(pass, { force: true, silent: false });
        }
      } catch {
        showToast("无法连接云端同步服务，请检查网络");
      } finally {
        btn.disabled = false;
        btn.textContent = orig;
      }
    });

    // Manual Push / Pull / Disconnect when connected
    $("syncPushNowBtn")?.addEventListener("click", async () => {
      if (!syncState.passphrase) return;
      await pushToCloud(syncState.passphrase, { force: false, silent: false });
    });

    $("syncPullNowBtn")?.addEventListener("click", async () => {
      if (!syncState.passphrase) return;
      setStatus("syncing");
      try {
        const { status, data: resp } = await pullFromCloud(syncState.passphrase);
        if (status !== 200 || !resp.ok) {
          setStatus("error", resp.error || "拉取失败");
          showToast(resp.error || "云端拉取失败");
          renderSyncModal();
          return;
        }
        if (!resp.exists) {
          setStatus("dirty");
          showToast("云端尚未有存档，请先点击「立即上传同步」");
          renderSyncModal();
          return;
        }
        applyDataToLocal(resp.data);
        const remember = Boolean(localStorage.getItem(META_PASS_KEY));
        saveMeta(syncState.passphrase, resp.version, resp.updatedAt, remember);
        syncState.pendingChoice = null;
        setStatus("synced");
        renderSyncModal();
        showToast(`⬇️ 已从云端恢复最新数据（版本 v${resp.version}）`);
      } catch {
        setStatus("error", "网络异常，拉取失败");
        showToast("网络异常，拉取失败");
        renderSyncModal();
      }
    });

    $("syncDisconnectBtn")?.addEventListener("click", () => {
      clearMeta();
      if ($("syncPassInput")) {
        $("syncPassInput").value = "";
        $("syncPassInput").readOnly = false;
      }
      updateTopbarIndicator();
      renderSyncModal();
      showToast("已断开本机同步口令（云端存档仍安全保留）");
    });

    // Delegate clicks inside Conflict / Connect Merge Choice Box
    $("syncConflictBox")?.addEventListener("click", async (e) => {
      const pc = syncState.pendingChoice;
      if (!pc) return;
      const pass = pc.passphrase || syncState.passphrase;
      const remember = $("syncRememberCheck") ? $("syncRememberCheck").checked : true;

      if (e.target.closest("#syncUseCloudBtn")) {
        applyDataToLocal(pc.serverData);
        saveMeta(pass, pc.serverVersion, pc.serverUpdatedAt, remember);
        syncState.pendingChoice = null;
        setStatus("synced");
        renderSyncModal();
        showToast(`✅ 已拉取云端档案（v${pc.serverVersion}）并开启自动同步`);
      } else if (e.target.closest("#syncUseLocalBtn")) {
        saveMeta(pass, pc.serverVersion, pc.serverUpdatedAt, remember);
        syncState.pendingChoice = null;
        await pushToCloud(pass, { force: true, silent: false });
      } else if (e.target.closest("#syncCancelChoiceBtn")) {
        syncState.pendingChoice = null;
        if (!syncState.passphrase) setStatus("off");
        renderSyncModal();
      }
    });

    // Local JSON export / import
    $("syncExportJsonBtn")?.addEventListener("click", exportBackupJson);
    $("syncImportJsonBtn")?.addEventListener("click", () => {
      $("syncImportFileInput")?.click();
    });
    $("syncImportFileInput")?.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (file) importBackupFile(file);
      e.target.value = "";
    });

    // ESC closes sync modal
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && $("cloudSyncModal") && !$("cloudSyncModal").hidden) {
        closeSyncModal();
      }
    });
  }

  // Expose global AppSync API
  window.AppSync = {
    openModal: openSyncModal,
    closeModal: closeSyncModal,
    schedulePush,
    exportBackupJson,
    isConnected: () => Boolean(syncState.passphrase),
  };

  // Boot
  loadMeta();
  updateTopbarIndicator();
  bindSyncEvents();
  if (syncState.passphrase) {
    // Delay slightly so main UI renders first, then quietly verify/pull cloud latest
    setTimeout(autoPullOnBoot, 650);
  }
})();
