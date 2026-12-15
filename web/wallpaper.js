/* 生活晴雨表 · 壁纸工坊逻辑 (Wallpaper Engine Studio) */
(() => {
  "use strict";

  const DW = window.desktopWidget || null;
  const IS_DESKTOP = Boolean(DW && DW.isDesktop && DW.setWallpaper);
  const FAV_KEY = "life_hub_wp_favs_v1";
  const $ = (id) => document.getElementById(id);

  const LIVE_SCENES = [
    { id: "live-nebula", scene: "nebula", title: "深空星河 · Starfield", subtitle: "流动星云 + 视差星空 + 流星雨", icon: "🌌", grad: "linear-gradient(135deg,#0f172a 0%,#312e81 55%,#701a75 100%)" },
    { id: "live-cyber-rain", scene: "cyber-rain", title: "赛博雨夜 · Cyberpunk", subtitle: "霓虹雨丝 + 玻璃光斑 + 天际线", icon: "🌃", grad: "linear-gradient(135deg,#1e1b4b 0%,#4c1d95 50%,#0e7490 100%)" },
    { id: "live-aurora", scene: "aurora", title: "极光幻境 · Aurora", subtitle: "多层北极光幕 + 静谧雪山剪影", icon: "🌊", grad: "linear-gradient(135deg,#042f2e 0%,#065f46 50%,#1e3a8a 100%)" },
    { id: "live-sakura", scene: "sakura", title: "樱吹雪 · Sakura Drift", subtitle: "3D 旋转飘落樱花瓣 + 柔光月影", icon: "🌸", grad: "linear-gradient(135deg,#3b0764 0%,#831843 55%,#be185d 100%)" },
    { id: "live-matrix", scene: "matrix", title: "黑客代码雨 · Matrix", subtitle: "经典赛博荧光绿矩阵字符瀑布", icon: "💻", grad: "linear-gradient(135deg,#022c22 0%,#064e3b 55%,#047857 100%)" },
    { id: "live-mesh-flow", scene: "mesh-flow", title: "苹果流体光影 · Mesh", subtitle: "macOS 风格丝滑液态多色光球", icon: "🌅", grad: "linear-gradient(135deg,#1d4ed8 0%,#7e22ce 50%,#db2777 100%)" },
    { id: "live-koi", scene: "koi", title: "禅意水墨锦鲤 · Koi", subtitle: "静谧墨池涟漪 + 游动红白锦鲤", icon: "🐟", grad: "linear-gradient(135deg,#082f49 0%,#134e4a 55%,#9a3412 100%)" },
    { id: "live-clock-matrix", scene: "clock-matrix", title: "极简赛博时钟 · Clock", subtitle: "桌面超清大时钟 + 律动频谱波纹", icon: "⏰", grad: "linear-gradient(135deg,#090d1e 0%,#1e3a8a 55%,#0284c7 100%)" },
  ];

  const S = {
    tab: "live",
    categories: [],
    items: [],
    page: 1,
    hasMore: false,
    query: "",
    loading: false,
    favs: loadFavs(),
    wpState: { mode: "none", currentId: "", currentTitle: "", liveScene: "", fit: "fill", autoMin: 0, liveSpeed: 1, autoPauseFs: true },
    previewItem: null,
  };

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function loadFavs() {
    try {
      const arr = JSON.parse(localStorage.getItem(FAV_KEY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }

  function saveFavs() {
    try { localStorage.setItem(FAV_KEY, JSON.stringify(S.favs.slice(0, 120))); } catch {}
  }

  function isFav(id) {
    return S.favs.some((x) => x.id === id);
  }

  function toggleFav(item) {
    if (!item) return;
    if (isFav(item.id)) {
      S.favs = S.favs.filter((x) => x.id !== item.id);
      toast("已取消收藏");
    } else {
      S.favs.unshift(item);
      toast("❤️ 已加入我的收藏");
    }
    saveFavs();
    renderTabs();
    if (S.tab === "fav") renderGrid();
    else {
      document.querySelectorAll(`[data-fav-id="${CSS.escape(item.id)}"]`).forEach((b) => {
        b.classList.toggle("on", isFav(item.id));
        b.textContent = isFav(item.id) ? "❤️" : "🤍";
      });
    }
    if (S.previewItem && S.previewItem.id === item.id) {
      $("wpPrevFav").textContent = isFav(item.id) ? "💔 取消收藏" : "❤️ 收藏";
    }
  }

  let toastTimer = null;
  function toast(msg) {
    const el = $("wpToast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
  }

  async function apiGet(path) {
    const r = await fetch(`/oil/api${path}`, { credentials: "same-origin" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  }

  function renderTabs() {
    const baseTabs = [
      { id: "live", label: "🎬 动态壁纸 (8)" },
      ...(S.categories.length
        ? S.categories.map((c) => ({ id: c.id, label: `${c.icon} ${c.name}` }))
        : [
            { id: "36", label: "✨ 4K 精选" },
            { id: "bing", label: "🌄 每日必应" },
            { id: "9", label: "🏔️ 风景大片" },
            { id: "26", label: "🌸 动漫二次元" },
            { id: "10", label: "🌌 炫酷赛博" },
            { id: "5", label: "🎮 游戏原画" },
            { id: "15", label: "🍃 治愈清新" },
            { id: "12", label: "🏎️ 名车超跑" },
            { id: "14", label: "🐱 萌宠动物" },
            { id: "hot", label: "🔥 最新热门" },
          ]),
      { id: "fav", label: `❤️ 我的收藏 (${S.favs.length})` },
    ];
    $("wpTabs").innerHTML = baseTabs.map((t) =>
      `<button type="button" class="wp-tab ${S.tab === t.id ? "active" : ""}" data-tab="${esc(t.id)}">${esc(t.label)}</button>`
    ).join("");
  }

  function renderStatus() {
    const st = S.wpState || {};
    $("wpStopLiveBtn").hidden = st.mode !== "live";
    if (st.mode === "live") {
      $("wpStatusText").textContent = `🎬 动态壁纸运行中：${st.currentTitle || st.liveScene || "自定义视频"}`;
    } else if (st.currentTitle) {
      $("wpStatusText").textContent = `🖼️ 当前壁纸：${st.currentTitle}`;
    } else {
      $("wpStatusText").textContent = "4K 高清静态壁纸 + 实时动态桌面引擎";
    }
    if ($("wpAutoMin")) $("wpAutoMin").value = String(st.autoMin || 0);
    if ($("wpFitMode")) $("wpFitMode").value = st.fit || "fill";
    if ($("wpLiveSpeed")) $("wpLiveSpeed").value = String(st.liveSpeed || 1);
    if ($("wpAutoPauseFs")) $("wpAutoPauseFs").checked = st.autoPauseFs !== false;
    $("wpEnvTip").textContent = IS_DESKTOP ? "✅ 桌面原生引擎已连接" : "🌐 网页预览模式（下载桌面挂件 v1.4 可一键设为系统桌面壁纸）";
  }

  function cardHtml(item) {
    const isLive = Boolean(item.scene);
    const active = isLive
      ? (S.wpState.mode === "live" && S.wpState.liveScene === item.scene)
      : (S.wpState.mode === "static" && S.wpState.currentId === item.id);
    const fav = isFav(item.id);
    const thumbBlock = isLive
      ? `<div class="wp-live-art" style="background:${item.grad}">
           <span class="ic">${item.icon}</span>
           <span class="nm">${esc(item.title)}</span>
         </div>`
      : `<img src="${esc(item.thumb || item.url)}" alt="${esc(item.title)}" loading="lazy" referrerpolicy="no-referrer" />`;
    return `
      <div class="wp-card ${active ? "is-active" : ""}" data-card-id="${esc(item.id)}">
        <div class="wp-thumb-wrap" data-preview-id="${esc(item.id)}">
          ${thumbBlock}
          <span class="wp-res-tag ${isLive ? "is-live" : ""}">${isLive ? "LIVE 实时动态" : esc(item.resolution || "HD")}</span>
          <button type="button" class="wp-fav-btn ${fav ? "on" : ""}" data-fav-id="${esc(item.id)}" title="收藏">${fav ? "❤️" : "🤍"}</button>
        </div>
        <div class="wp-card-foot">
          <div class="wp-card-meta">
            <div class="wp-card-title">${esc(item.title)}</div>
            <div class="wp-card-sub">${esc(item.subtitle || item.category || "")}</div>
          </div>
          <button type="button" class="wp-apply-btn" data-apply-id="${esc(item.id)}">${active ? "✓ 使用中" : (isLive ? "启用动态" : "设为壁纸")}</button>
        </div>
      </div>`;
  }

  function currentList() {
    if (S.tab === "live" && !S.query) return LIVE_SCENES;
    if (S.tab === "fav" && !S.query) return S.favs;
    return S.items;
  }

  function renderGrid() {
    const list = currentList();
    if (S.loading && !list.length) {
      $("wpGrid").innerHTML = `<div class="wp-empty">正在加载高清壁纸库…</div>`;
      $("wpMoreWrap").hidden = true;
      return;
    }
    if (!list.length) {
      $("wpGrid").innerHTML = `<div class="wp-empty">${S.tab === "fav" ? "还没有收藏的壁纸，点卡片右上角 🤍 即可收藏" : "未找到匹配的壁纸，换个关键词试试"}</div>`;
      $("wpMoreWrap").hidden = true;
      return;
    }
    $("wpGrid").innerHTML = list.map(cardHtml).join("");
    $("wpMoreWrap").hidden = !S.hasMore || S.tab === "live" || S.tab === "fav";
    $("wpLoadMoreBtn").textContent = S.loading ? "加载中…" : "加载更多高清壁纸";
    $("wpLoadMoreBtn").disabled = S.loading;
  }

  async function loadCategory(tabId, reset = true) {
    S.tab = tabId;
    if (reset) {
      S.page = 1;
      S.items = [];
      S.hasMore = false;
    }
    renderTabs();
    if (tabId === "live" && !S.query) { renderGrid(); return; }
    if (tabId === "fav" && !S.query) { renderGrid(); return; }

    S.loading = true;
    renderGrid();
    try {
      const qs = new URLSearchParams({
        cid: (tabId === "live" || tabId === "fav") ? "36" : tabId,
        page: String(S.page),
        count: "24",
      });
      if (S.query) qs.set("q", S.query);
      const data = await apiGet(`/wallpapers?${qs.toString()}`);
      if (Array.isArray(data.categories) && data.categories.length) S.categories = data.categories;
      const incoming = Array.isArray(data.items) ? data.items : [];
      S.items = reset ? incoming : [...S.items, ...incoming];
      S.hasMore = Boolean(data.hasMore);
      renderTabs();
    } catch (err) {
      toast(`加载壁纸失败：${err.message}`);
    } finally {
      S.loading = false;
      renderGrid();
    }
  }

  async function applyItem(item) {
    if (!item) return;
    if (item.scene) {
      if (!IS_DESKTOP) {
        openPreview(item);
        toast("网页版已打开实时预览；安装桌面挂件 v1.4 可直接设为动态桌面壁纸");
        return;
      }
      toast(`🎬 正在启动动态壁纸「${item.title}」…`);
      try {
        const res = await DW.setLiveWallpaper({
          scene: item.scene,
          title: item.title,
          speed: Number($("wpLiveSpeed").value) || 1,
          autoPauseFs: $("wpAutoPauseFs").checked,
        });
        if (res && res.ok) {
          S.wpState = res.state || S.wpState;
          renderStatus();
          renderGrid();
          toast(`✨ 动态壁纸已生效：${item.title}`);
        } else {
          toast(`启动失败：${res?.error || "未知错误"}`);
        }
      } catch (err) {
        toast(`启动失败：${err.message}`);
      }
      return;
    }

    if (!IS_DESKTOP) {
      window.open(item.url, "_blank", "noopener");
      toast("已在新标签页打开 4K 原图（桌面挂件内可一键设为桌面壁纸）");
      return;
    }
    toast(`⬇️ 正在下载并应用「${item.title}」…`);
    try {
      const res = await DW.setWallpaper({
        id: item.id,
        url: item.url,
        title: item.title,
        fit: $("wpFitMode").value || "fill",
      });
      if (res && res.ok) {
        S.wpState = res.state || S.wpState;
        renderStatus();
        renderGrid();
        toast(`✅ 桌面壁纸已切换：${item.title}`);
      } else {
        toast(`切换失败：${res?.error || "下载超时"}`);
      }
    } catch (err) {
      toast(`切换失败：${err.message}`);
    }
  }

  async function triggerRandom() {
    const cid = (S.tab === "live" || S.tab === "fav") ? "all" : S.tab;
    if (IS_DESKTOP && DW.randomWallpaper) {
      toast("🎲 正在随机抽取 4K 高清壁纸…");
      try {
        const res = await DW.randomWallpaper(cid);
        if (res && res.ok) {
          S.wpState = res.state || S.wpState;
          renderStatus();
          renderGrid();
          toast(`✅ 已切换壁纸：${res.item?.title || "随机高清壁纸"}`);
        } else {
          toast(`切换失败：${res?.error || "请稍后再试"}`);
        }
      } catch (err) {
        toast(`切换失败：${err.message}`);
      }
      return;
    }
    try {
      const data = await apiGet(`/wallpapers/random?cid=${encodeURIComponent(cid)}`);
      if (data.item) openPreview(data.item);
    } catch (err) {
      toast(`获取失败：${err.message}`);
    }
  }

  function openPreview(item) {
    S.previewItem = item;
    $("wpPrevTitle").textContent = `${item.title} ${item.resolution ? `· ${item.resolution}` : ""}`;
    $("wpPrevApply").textContent = item.scene ? "🎬 设为动态桌面壁纸" : (IS_DESKTOP ? "🖼️ 设为桌面壁纸" : "⬇️ 打开 4K 原图");
    $("wpPrevFav").textContent = isFav(item.id) ? "💔 取消收藏" : "❤️ 收藏";
    const stage = $("wpPrevStage");
    if (item.scene) {
      const spd = Number($("wpLiveSpeed").value) || 1;
      stage.innerHTML = `<iframe src="live_wallpaper.html?scene=${encodeURIComponent(item.scene)}&speed=${spd}" allow="autoplay"></iframe>`;
    } else {
      stage.innerHTML = `<img src="${esc(item.url)}" alt="${esc(item.title)}" referrerpolicy="no-referrer" />`;
    }
    $("wpPreviewModal").hidden = false;
  }

  function closePreview() {
    $("wpPreviewModal").hidden = true;
    $("wpPrevStage").innerHTML = "";
    S.previewItem = null;
  }

  function bindEvents() {
    $("wpTabs").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-tab]");
      if (!btn) return;
      S.query = "";
      $("wpSearchInp").value = "";
      loadCategory(btn.dataset.tab, true);
    });

    $("wpGrid").addEventListener("click", (e) => {
      const favBtn = e.target.closest("[data-fav-id]");
      if (favBtn) {
        e.stopPropagation();
        const item = currentList().find((x) => x.id === favBtn.dataset.favId);
        toggleFav(item);
        return;
      }
      const applyBtn = e.target.closest("[data-apply-id]");
      if (applyBtn) {
        e.stopPropagation();
        const item = currentList().find((x) => x.id === applyBtn.dataset.applyId);
        applyItem(item);
        return;
      }
      const prevEl = e.target.closest("[data-preview-id]");
      if (prevEl) {
        const item = currentList().find((x) => x.id === prevEl.dataset.previewId);
        if (item) openPreview(item);
      }
    });

    $("wpLoadMoreBtn").addEventListener("click", () => {
      if (S.loading || !S.hasMore) return;
      S.page += 1;
      loadCategory(S.tab, false);
    });

    const doSearch = () => {
      S.query = $("wpSearchInp").value.trim();
      loadCategory(S.tab === "live" || S.tab === "fav" ? "36" : S.tab, true);
    };
    $("wpSearchBtn").addEventListener("click", doSearch);
    $("wpSearchInp").addEventListener("keydown", (e) => { if (e.key === "Enter") doSearch(); });

    $("wpRandomBtn").addEventListener("click", triggerRandom);

    $("wpLocalBtn").addEventListener("click", async () => {
      if (!IS_DESKTOP || !DW.pickLocalWallpaper) {
        toast("本地图片/视频壁纸需在 Windows 桌面挂件 v1.4 中使用");
        return;
      }
      try {
        const res = await DW.pickLocalWallpaper({
          fit: $("wpFitMode").value || "fill",
          speed: Number($("wpLiveSpeed").value) || 1,
          autoPauseFs: $("wpAutoPauseFs").checked,
        });
        if (res && res.canceled) return;
        if (res && res.ok) {
          S.wpState = res.state || S.wpState;
          renderStatus();
          renderGrid();
          toast(`✅ 已应用本地壁纸：${res.title || ""}`);
        } else {
          toast(`应用失败：${res?.error || "格式不支持"}`);
        }
      } catch (err) {
        toast(`打开失败：${err.message}`);
      }
    });

    $("wpStopLiveBtn").addEventListener("click", async () => {
      if (!IS_DESKTOP || !DW.stopLiveWallpaper) return;
      const res = await DW.stopLiveWallpaper();
      if (res && res.ok) {
        S.wpState = res.state || S.wpState;
        renderStatus();
        renderGrid();
        toast("⏹ 已关闭动态壁纸，还原静态桌面");
      }
    });

    const syncCfg = () => {
      const patch = {
        autoMin: Number($("wpAutoMin").value) || 0,
        fit: $("wpFitMode").value || "fill",
        liveSpeed: Number($("wpLiveSpeed").value) || 1,
        autoPauseFs: $("wpAutoPauseFs").checked,
      };
      S.wpState = { ...S.wpState, ...patch };
      if (IS_DESKTOP && DW.setWallpaperCfg) {
        DW.setWallpaperCfg(patch).then((st) => {
          if (st) S.wpState = st;
          renderStatus();
        });
      }
      toast("壁纸引擎设置已更新");
    };
    $("wpAutoMin").addEventListener("change", syncCfg);
    $("wpFitMode").addEventListener("change", syncCfg);
    $("wpLiveSpeed").addEventListener("change", syncCfg);
    $("wpAutoPauseFs").addEventListener("change", syncCfg);

    $("wpPrevClose").addEventListener("click", closePreview);
    $("wpPreviewModal").addEventListener("click", (e) => { if (e.target === $("wpPreviewModal")) closePreview(); });
    $("wpPrevApply").addEventListener("click", () => { if (S.previewItem) applyItem(S.previewItem); });
    $("wpPrevFav").addEventListener("click", () => { if (S.previewItem) toggleFav(S.previewItem); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("wpPreviewModal").hidden) closePreview(); });
  }

  async function boot() {
    bindEvents();
    renderTabs();
    renderStatus();
    if (IS_DESKTOP && DW.getWallpaperState) {
      try {
        const st = await DW.getWallpaperState();
        if (st) S.wpState = st;
        renderStatus();
      } catch {}
      DW.onWallpaperState?.((st) => {
        if (st) { S.wpState = st; renderStatus(); renderGrid(); }
      });
    }
    // Preload 4K categories in background so tabs are live; start on Live Wallpapers or hash tab
    const initTab = (location.hash || "").replace(/^#/, "") || "live";
    loadCategory(initTab, true);
  }

  boot();
})();
