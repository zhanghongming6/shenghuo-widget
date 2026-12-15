/* 生活晴雨表 · 壁纸工坊逻辑 (Wallpaper Engine Studio) */
(() => {
  "use strict";

  const DW = window.desktopWidget || null;
  const IS_DESKTOP = Boolean(DW && DW.isDesktop && DW.setWallpaper);
  const FAV_KEY = "life_hub_wp_favs_v1";
  const $ = (id) => document.getElementById(id);
  const icon = window.studioIcon || ((_, original) => original);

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

  // Only built-in assets may be used as gallery covers. Favorites reuse the same mapping.
  const LIVE_COVERS = new Set(LIVE_SCENES.map(({ scene }) => scene));

  const OVERSEAS_TABS = [
    { id: "wh_top", label: "🌍 Wallhaven 4K", home: "https://wallhaven.cc/toplist" },
    { id: "wh_anime", label: "🌍 Wallhaven 二次元", home: "https://wallhaven.cc/search?categories=010&sorting=toplist" },
    { id: "wh_scifi", label: "🌍 Wallhaven 科幻风景", home: "https://wallhaven.cc/search?q=landscape+OR+scifi" },
    { id: "reddit_wp", label: "🌍 Reddit 4K摄影", home: "https://www.reddit.com/r/EarthPorn/" },
    { id: "picsum", label: "🌍 Picsum 摄影", home: "https://picsum.photos/" },
  ];
  const OVERSEAS_IDS = new Set(OVERSEAS_TABS.map((t) => t.id));

  const S = {
    tab: "live",
    categories: [],
    items: [],
    page: 1,
    hasMore: false,
    query: "",
    loading: false,
    overseasError: null,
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
        b.innerHTML = icon("heart", isFav(item.id) ? "❤️" : "🤍");
      });
    }
    if (S.previewItem && S.previewItem.id === item.id) {
      $("wpPrevFav").innerHTML = isFav(item.id) ? `${icon("heart", "💔")} 取消收藏` : `${icon("heart", "❤️")} 收藏`;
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

  async function copyText(txt) {
    const s = String(txt || "").trim();
    if (!s) return false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(s);
        return true;
      }
    } catch {}
    try {
      const ta = document.createElement("textarea");
      ta.value = s;
      ta.style.cssText = "position:fixed;left:-9999px;top:-9999px";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }

  async function copyItemLink(item) {
    if (!item) return;
    const link = item.scene
      ? `${location.origin}/oil/live_wallpaper.html?scene=${encodeURIComponent(item.scene)}`
      : item.url;
    const ok = await copyText(link);
    toast(ok ? "🔗 已复制高清原图链接" : "复制失败，请手动打开原图复制");
  }

  async function downloadItem(item) {
    if (!item || item.scene || !item.url) {
      toast("动态实时场景无需下载图片");
      return;
    }
    if (IS_DESKTOP && typeof DW.downloadWallpaper === "function") {
      toast(`⬇️ 正在下载「${item.title}」…`);
      try {
        const res = await DW.downloadWallpaper({ url: item.url, title: item.title });
        if (res && res.canceled) return;
        if (res && res.ok) toast(`✅ 已保存原图：${res.filePath}`);
        else toast(`下载失败：${res?.error || "请检查网络或代理"}`);
      } catch (err) {
        toast(`下载失败：${err.message}`);
      }
      return;
    }
    const safeName = String(item.title || "wallpaper").replace(/[\\/:*?"<>|]+/g, "_").slice(0, 48) || "wallpaper";
    if (item.overseas) {
      toast(`⬇️ 正在从外网拉取原图…`);
      try {
        const resp = await fetch(item.url, { mode: "cors" });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const blob = await resp.blob();
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = `${safeName}.${blob.type.includes("png") ? "png" : "jpg"}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
        toast(`✅ 已开始下载「${item.title}」`);
        return;
      } catch {
        window.open(item.url, "_blank", "noopener");
        toast("外网图片受跨域限制，已在新标签页打开原图（右键另存为即可）");
        return;
      }
    }
    const dlUrl = `/oil/api/wallpapers/download?url=${encodeURIComponent(item.url)}&name=${encodeURIComponent(safeName)}`;
    const a = document.createElement("a");
    a.href = dlUrl;
    a.download = `${safeName}.jpg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast(`⬇️ 已开始下载「${item.title}」`);
  }

  async function fetchRemoteJson(url) {
    if (IS_DESKTOP && typeof DW.fetchRemoteJson === "function") {
      const res = await DW.fetchRemoteJson(url);
      if (res && res.ok) return res.data;
      throw new Error(res?.error || "无法直连外网源");
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
    try {
      const r = await fetch(url, { signal: ctrl.signal });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (err) {
      if (err && err.name === "AbortError") throw new Error("连接超时（需要代理/外网）");
      throw new Error("当前网络无法直连外网或受跨域限制");
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchOverseasWallpapers(tabId, page, query) {
    if (tabId.startsWith("wh_")) {
      const params = new URLSearchParams({ purity: "100", atleast: "1920x1080", page: String(page) });
      if (query) {
        params.set("q", query);
        params.set("sorting", "relevance");
      } else if (tabId === "wh_anime") {
        params.set("categories", "010");
        params.set("sorting", "toplist");
      } else if (tabId === "wh_scifi") {
        params.set("q", "landscape OR scifi OR cyberpunk");
        params.set("sorting", "favorites");
      } else {
        params.set("categories", "111");
        params.set("sorting", "toplist");
      }
      const data = await fetchRemoteJson(`https://wallhaven.cc/api/v1/search?${params.toString()}`);
      const items = (data.data || []).map((w) => ({
        id: `wh-${w.id}`,
        title: `Wallhaven #${w.id}`,
        subtitle: `Wallhaven · ${w.category || "HD"} · ${w.resolution || "4K"}`,
        source: "wallhaven",
        overseas: true,
        category: "Wallhaven",
        resolution: w.resolution || "4K",
        thumb: w.thumbs?.large || w.thumbs?.original || w.path,
        url: w.path,
      }));
      const meta = data.meta || {};
      return { items, hasMore: (meta.current_page || page) < (meta.last_page || 1) };
    }

    if (tabId === "reddit_wp") {
      const data = await fetchRemoteJson(`https://www.reddit.com/r/EarthPorn/top.json?t=month&limit=30&raw_json=1`);
      const children = data?.data?.children || [];
      const items = [];
      for (const ch of children) {
        const p = ch?.data;
        if (!p || p.over_18) continue;
        const u = String(p.url_overridden_by_dest || p.url || "");
        if (!/\.(jpg|jpeg|png|webp)(\?|$)/i.test(u)) continue;
        const prev = p.preview?.images?.[0]?.resolutions || [];
        const thumb = (prev.find((r) => r.width >= 640) || prev[prev.length - 1])?.url || u;
        const src = p.preview?.images?.[0]?.source;
        const res = src ? `${src.width}x${src.height}` : "4K";
        items.push({
          id: `rd-${p.id}`,
          title: String(p.title || "Reddit EarthPorn").replace(/\[.*?\]/g, "").trim().slice(0, 42) || "Reddit 摄影",
          subtitle: `r/EarthPorn · ${res}`,
          source: "reddit",
          overseas: true,
          category: "Reddit 4K",
          resolution: res,
          thumb,
          url: u,
        });
      }
      return { items, hasMore: false };
    }

    // picsum
    const data = await fetchRemoteJson(`https://picsum.photos/v2/list?page=${page}&limit=24`);
    const items = (Array.isArray(data) ? data : []).map((p) => ({
      id: `picsum-${p.id}`,
      title: p.author ? `摄影 · ${p.author}` : `Picsum #${p.id}`,
      subtitle: `Picsum · ${p.width}x${p.height}`,
      source: "picsum",
      overseas: true,
      category: "Picsum",
      resolution: "3840x2160",
      thumb: `https://picsum.photos/id/${p.id}/640/360`,
      url: `https://picsum.photos/id/${p.id}/3840/2160`,
    }));
    return { items, hasMore: items.length >= 24 && page < 20 };
  }

  function tabLabel(t, glyph) {
    const firstSpace = t.label.indexOf(" ");
    if (firstSpace < 0 || !glyph || !/^(?:\p{Extended_Pictographic}|[\uFE0F\u200D])+$/u.test(t.label.slice(0, firstSpace))) return esc(t.label);
    return `${icon(glyph, esc(t.label.slice(0, firstSpace)))} ${esc(t.label.slice(firstSpace + 1))}`;
  }

  function renderTabs() {
    const domesticTabs = [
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
    ];
    const glyphs = { live: "video", 36: "spark", bing: "gallery", hot: "bolt" };
    const domHtml = domesticTabs.map((t) =>
      `<button type="button" class="wp-tab ${S.tab === t.id ? "active" : ""}" data-tab="${esc(t.id)}">${tabLabel(t, Object.hasOwn(glyphs, t.id) ? glyphs[t.id] : "gallery")}</button>`
    ).join("");
    const overHtml = OVERSEAS_TABS.map((t) =>
      `<button type="button" class="wp-tab is-overseas ${S.tab === t.id ? "active" : ""}" data-tab="${esc(t.id)}" title="外网高清壁纸源（需代理/科学上网）">${tabLabel(t, "globe")}</button>`
    ).join("");
    const favHtml = `<button type="button" class="wp-tab ${S.tab === "fav" ? "active" : ""}" data-tab="fav">${icon("heart", "❤️")} 我的收藏 (${S.favs.length})</button>`;
    $("wpTabs").innerHTML = `${domHtml}<span class="wp-tab-sep"></span>${overHtml}<span class="wp-tab-sep"></span>${favHtml}`;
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
    const cover = isLive && LIVE_COVERS.has(item.scene) ? ` wp-cover--${item.scene}` : "";
    const thumbBlock = isLive
      ? `<div class="wp-live-art${cover}" style="background:${item.grad}">
           <span class="ic">${item.icon}</span>
           <span class="nm">${esc(item.title)}</span>
         </div>`
      : `<img src="${esc(item.thumb || item.url)}" alt="${esc(item.title)}" loading="lazy" referrerpolicy="no-referrer" />`;
    return `
      <div class="wp-card ${active ? "is-active" : ""}" data-card-id="${esc(item.id)}">
        <div class="wp-thumb-wrap" data-preview-id="${esc(item.id)}">
          ${thumbBlock}
          <span class="wp-res-tag ${isLive ? "is-live" : ""}">${isLive ? "LIVE 实时动态" : esc(item.resolution || "HD")}</span>
          <button type="button" class="wp-fav-btn ${fav ? "on" : ""}" data-fav-id="${esc(item.id)}" title="收藏">${icon("heart", fav ? "❤️" : "🤍")}</button>
        </div>
        <div class="wp-card-foot">
          <div class="wp-card-meta">
            <div class="wp-card-title">${esc(item.title)}</div>
            <div class="wp-card-sub">${esc(item.subtitle || item.category || "")}</div>
          </div>
          <div class="wp-card-acts">
            <button type="button" class="wp-mini-btn" data-copy-id="${esc(item.id)}" title="复制原图链接">${icon("link", "🔗")}</button>
            ${isLive ? "" : `<button type="button" class="wp-mini-btn" data-dl-id="${esc(item.id)}" title="下载高清原图">${icon("download", "⬇️")}</button>`}
            <button type="button" class="wp-apply-btn" data-apply-id="${esc(item.id)}">${active ? `${icon("check", "✓")} 使用中` : (isLive ? "启用动态" : "设为壁纸")}</button>
          </div>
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
      $("wpGrid").innerHTML = `<div class="wp-empty">${OVERSEAS_IDS.has(S.tab) ? "🌍 正在连接外网高清壁纸源…" : "正在加载高清壁纸库…"}</div>`;
      $("wpMoreWrap").hidden = true;
      return;
    }
    if (S.overseasError && !list.length) {
      const err = S.overseasError;
      $("wpGrid").innerHTML = `
        <div class="wp-overseas-err">
          <div class="ic">🌍</div>
          <h3>当前网络暂时无法直连外网壁纸源</h3>
          <p>${esc(err.message)} · 开启系统代理/科学上网后即可秒开 Wallhaven / Reddit / Picsum 4K 原图；国内直连 4K 精选与必应源不受影响。</p>
          <div class="acts">
            <button type="button" class="wp-btn primary" data-retry-overseas="1">🔄 重试加载</button>
            ${err.home ? `<button type="button" class="wp-btn" data-open-home="${esc(err.home)}">↗ 浏览器访问源站</button>` : ""}
            <button type="button" class="wp-btn" data-tab-jump="36">✨ 切回国内 4K 精选</button>
          </div>
        </div>`;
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
    S.overseasError = null;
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
      if (OVERSEAS_IDS.has(tabId)) {
        const res = await fetchOverseasWallpapers(tabId, S.page, S.query);
        const incoming = Array.isArray(res.items) ? res.items : [];
        S.items = reset ? incoming : [...S.items, ...incoming];
        S.hasMore = Boolean(res.hasMore);
      } else {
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
      }
    } catch (err) {
      if (OVERSEAS_IDS.has(tabId)) {
        const meta = OVERSEAS_TABS.find((t) => t.id === tabId);
        S.overseasError = { tab: tabId, message: err.message || "无法连接", home: meta?.home || "" };
      } else {
        toast(`加载壁纸失败：${err.message}`);
      }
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
    $("wpPrevApply").textContent = item.scene ? "🎬 设为动态桌面壁纸" : (IS_DESKTOP ? "🖼️ 设为桌面壁纸" : "↗ 打开 4K 原图");
    $("wpPrevDownload").hidden = Boolean(item.scene);
    $("wpPrevFav").innerHTML = isFav(item.id) ? `${icon("heart", "💔")} 取消收藏` : `${icon("heart", "❤️")} 收藏`;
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
      const retryBtn = e.target.closest("[data-retry-overseas]");
      if (retryBtn) { loadCategory(S.tab, true); return; }
      const homeBtn = e.target.closest("[data-open-home]");
      if (homeBtn) {
        const u = homeBtn.dataset.openHome;
        if (IS_DESKTOP && DW?.openExternal) DW.openExternal(u);
        else window.open(u, "_blank", "noopener");
        return;
      }
      const jumpBtn = e.target.closest("[data-tab-jump]");
      if (jumpBtn) { loadCategory(jumpBtn.dataset.tabJump, true); return; }

      const copyBtn = e.target.closest("[data-copy-id]");
      if (copyBtn) {
        e.stopPropagation();
        const item = currentList().find((x) => x.id === copyBtn.dataset.copyId);
        copyItemLink(item);
        return;
      }
      const dlBtn = e.target.closest("[data-dl-id]");
      if (dlBtn) {
        e.stopPropagation();
        const item = currentList().find((x) => x.id === dlBtn.dataset.dlId);
        downloadItem(item);
        return;
      }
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
    $("wpPrevDownload").addEventListener("click", () => { if (S.previewItem) downloadItem(S.previewItem); });
    $("wpPrevCopy").addEventListener("click", () => { if (S.previewItem) copyItemLink(S.previewItem); });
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
