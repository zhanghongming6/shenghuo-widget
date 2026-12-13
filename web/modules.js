(() => {
  "use strict";

  const API_BASE = window.AppShell?.API_BASE || "./api";
  const showToast = window.AppShell?.showToast || (() => {});
  const fmt = window.AppShell?.fmt || ((n, d = 2) => Number(n || 0).toFixed(d));
  const $ = (id) => document.getElementById(id);

  const OZ_IN_GRAMS = 31.1034768;
  const LIANG_IN_GRAMS = 50.0;

  const modState = {
    activeModule: "oil",
    // Gold
    goldData: null,
    goldChannelId: "sge",
    goldSelectedBrand: null,
    goldPriceOverride: null,
    goldTab: "money2gold",
    goldWeightUnit: "g", // 'g' | 'liang' | 'oz'
    goldPollTimer: null,
    // Stocks
    stocksData: null,
    stockRegion: "all",
    stockSort: "default",
    majorMarket: "featured",
    majorSearch: "",
    majorSort: "default",
    stockModal: null,
    stocksPollTimer: null,
    // Hot
    hotData: null,
    hotTab: window.innerWidth <= 1080 ? "baidu" : "all",
    hotSearch: "",
  };

  // =========================================================================
  // 1. Top-Level 7-Module Router
  // =========================================================================
  const VALID_MODULES = ["oil", "gold", "stocks", "hot", "life", "memo", "lottery"];

  function switchModule(mod, updateHash = true) {
    let lotterySub = null;
    if (mod === "scratch") {
      mod = "lottery";
      lotterySub = "scratch";
    }
    if (!VALID_MODULES.includes(mod)) mod = "oil";
    modState.activeModule = mod;
    window.__activeModule = mod;

    // Update desktop & mobile nav pills
    document.querySelectorAll("[data-module]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.module === mod);
    });

    // Show/hide views
    document.querySelectorAll(".module-view").forEach((view) => {
      view.classList.toggle("active", view.id === `view-${mod}`);
    });

    // Keep city picker visible (drives both Oil & Live Weather)
    const cityBtn = $("cityTrigger");
    if (cityBtn) cityBtn.style.display = "";

    // Update footer data attribution per module
    const footerSourceMap = {
      oil: "东方财富数据中心 · 国内成品油实时行情 · Open-Meteo 实时气象",
      gold: "东方财富贵金属 · 新浪财经沪金日线 · 主流金店实时挂牌",
      stocks: "腾讯财经全球指数 · 东方财富实时行情（每20秒自动同步）",
      hot: "百度热搜 · 抖音热榜 · 微博热搜官方实时接口（每3分钟同步）",
      life: "节日实时倒计时 · 影史高分影单 · 本地考勤薪资实时计算",
      memo: "本地浏览器离线持久化存储 · 支持标准 Markdown 与文件导入导出",
      lottery: "中国福利彩票网(双色球) · 中国体育彩票网(大乐透) 官方实时开奖 · 65%真实返奖率刮刮乐",
    };
    const footerEl = $("dataSourceText");
    if (footerEl && footerSourceMap[mod]) {
      footerEl.textContent = footerSourceMap[mod];
    }

    if (updateHash) {
      window.scrollTo({ top: 0, behavior: "instant" });
      if (window.location.hash !== `#${mod}`) {
        history.replaceState(null, "", `#${mod}`);
      }
    }

    // Manage polling timers cleanly
    clearInterval(modState.goldPollTimer);
    clearInterval(modState.stocksPollTimer);

    if (mod === "gold") {
      loadGold();
      modState.goldPollTimer = setInterval(() => loadGold(true), 30000);
    } else if (mod === "stocks") {
      loadStocks();
      modState.stocksPollTimer = setInterval(() => loadStocks(true), 20000);
    } else if (mod === "hot") {
      loadHot();
    } else if (mod === "life") {
      window.AppShell?.onEnterLife?.();
    } else if (mod === "memo") {
      window.AppShell?.onEnterMemo?.();
    } else if (mod === "lottery") {
      window.LotteryModule?.onEnter?.({ subTab: lotterySub || undefined });
    }
  }

  if (window.AppShell) {
    window.AppShell.getLatestGold = () => modState.goldData;
    window.AppShell.getLatestStocks = () => ({ data: modState.stocksData, majorMarket: modState.majorMarket });
    window.AppShell.getLatestHot = () => modState.hotData;
    window.AppShell.openStockDetail = (qcode) => openStockDetailModal(qcode, null, false);
    window.AppShell.refreshModule = async (mod) => {
      if (mod === "gold") await loadGold(false);
      else if (mod === "stocks") {
        await loadStocks(false);
        await window.AppShell?.refreshFundsAndNews?.();
      }
      else if (mod === "hot") await loadHot(false);
      else if (mod === "life") await window.AppShell?.refreshLife?.();
      else if (mod === "memo") showToast("备忘录内容已保存在本地浏览器");
      else if (mod === "lottery") await window.LotteryModule?.refresh?.();
    };
  }

  // =========================================================================
  // 2. Gold Module (Live Prices + Money<->Gold Simulator + 18d Chart)
  // =========================================================================
  async function loadGold(silent = false) {
    try {
      const res = await fetch(`${API_BASE}/gold`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      modState.goldData = await res.json();
      renderGoldAll();
    } catch (err) {
      console.error(err);
      if (!silent) showToast("金价数据拉取失败，请稍后重试");
    }
  }

  function getActiveGoldUnitPrice() {
    if (Number.isFinite(modState.goldPriceOverride) && modState.goldPriceOverride > 0) {
      return modState.goldPriceOverride;
    }
    const d = modState.goldData;
    if (!d) return 780;
    if (modState.goldSelectedBrand) {
      const jb = d.jewelryBrands.find((b) => b.id === modState.goldSelectedBrand);
      if (jb && jb.price > 0) return jb.price;
    }
    const ch = d.channels.find((c) => c.id === modState.goldChannelId) || d.channels[0];
    return Number(ch?.price || d.benchmarks?.au9999?.price || 780);
  }

  function renderGoldAll() {
    const d = modState.goldData;
    if (!d) return;

    $("goldUpdatedAt").textContent = `同步：${(d.updatedAt || "").slice(5, 19)}`;
    const fx = d.benchmarks.usdcnh;
    $("goldFxBadge").textContent = `离岸 USD/CNH：${fmt(fx.price, 4)} (${fx.pct >= 0 ? "+" : ""}${fmt(fx.pct)}%)`;

    renderGoldBenchmarks();
    renderGoldChannelPills();
    renderGoldCalcHeader();
    recalculateGold();
    renderJewelryBrands();
    renderGoldChart();
  }

  function renderGoldBenchmarks() {
    const d = modState.goldData;
    const au = d.benchmarks.au9999;
    const xau = d.benchmarks.xau;
    const bank = d.channels.find((c) => c.id === "bank");
    const recycle = d.channels.find((c) => c.id === "recycle");

    const cards = [
      {
        id: "sge",
        name: "上海金 Au99.99",
        tag: "国内大盘",
        priceHtml: `¥${fmt(au.price)}<small>/克</small>`,
        pct: au.pct,
        subLeft: `日内 ${fmt(au.low)}~${fmt(au.high)}`,
      },
      {
        id: "intl_gram",
        name: "实时国际金价",
        tag: "按克换算",
        featured: true,
        priceHtml: `¥${fmt(xau.rmbPerGram)}<small>/克</small>`,
        pct: xau.pct,
        subLeft: `XAU $${fmt(xau.price, 0)}/盎司`,
      },
      {
        id: "xau",
        name: "国际伦敦金 XAU",
        tag: "美元现货",
        priceHtml: `$${fmt(xau.price)}<small>/盎司</small>`,
        pct: xau.pct,
        subLeft: `折合 ≈ ¥${fmt(xau.rmbPerGram)}/克`,
        mapChannel: "intl_gram",
      },
      {
        id: "bank",
        name: "银行投资金条",
        tag: "理财攒金",
        priceHtml: `¥${fmt(bank.price)}<small>/克</small>`,
        pct: au.pct,
        subLeft: "大盘 + 约 ¥14/克溢价",
      },
      {
        id: "recycle",
        name: "黄金回收参考",
        tag: "变现估价",
        priceHtml: `¥${fmt(recycle.price)}<small>/克</small>`,
        pct: au.pct,
        subLeft: "大盘 - 约 ¥12/克损耗",
      },
    ];

    const grid = $("goldBenchGrid");
    grid.innerHTML = cards.map((c) => {
      const targetCh = c.mapChannel || c.id;
      const isActive = !modState.goldSelectedBrand && modState.goldChannelId === targetCh && c.id !== "xau";
      const cls = c.pct > 0 ? "up" : c.pct < 0 ? "down" : "flat";
      const sign = c.pct > 0 ? "+" : "";
      return `
        <button type="button" class="gold-bench-card ${c.featured ? "featured-intl" : ""} ${isActive ? "active" : ""}" data-gold-bench="${targetCh}">
          <div class="gold-bench-top">
            <span class="gold-bench-name">${c.name}</span>
            <span class="gold-bench-tag">${c.tag}</span>
          </div>
          <div class="gold-bench-price">${c.priceHtml}</div>
          <div class="gold-bench-sub">
            <span>${c.subLeft}</span>
            <span class="delta-pill ${cls}">${sign}${fmt(c.pct)}%</span>
          </div>
        </button>
      `;
    }).join("");

    grid.querySelectorAll("[data-gold-bench]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectGoldChannel(btn.dataset.goldBench);
      });
    });
  }

  function renderGoldChannelPills() {
    const d = modState.goldData;
    const wrap = $("goldChannelPills");
    wrap.innerHTML = d.channels.map((ch) => {
      const active = !modState.goldSelectedBrand && modState.goldChannelId === ch.id;
      return `<button type="button" class="filter-pill ${active ? "active" : ""}" data-gch="${ch.id}">${ch.name} ¥${fmt(ch.price, 1)}</button>`;
    }).join("");

    wrap.querySelectorAll("[data-gch]").forEach((btn) => {
      btn.addEventListener("click", () => selectGoldChannel(btn.dataset.gch));
    });
  }

  function selectGoldChannel(chId) {
    modState.goldChannelId = chId;
    modState.goldSelectedBrand = null;
    modState.goldPriceOverride = null;
    const ch = modState.goldData?.channels?.find((c) => c.id === chId);
    if (ch) {
      $("goldCraftFeeInput").value = String(ch.defaultCraftFee || 0);
      syncCraftPresets(ch.defaultCraftFee || 0);
    }
    renderGoldBenchmarks();
    renderGoldChannelPills();
    renderJewelryBrands();
    renderGoldCalcHeader();
    recalculateGold();
  }

  function renderGoldCalcHeader() {
    const d = modState.goldData;
    if (!d) return;
    const price = getActiveGoldUnitPrice();

    if (Number.isFinite(modState.goldPriceOverride) && modState.goldPriceOverride > 0) {
      $("goldCalcTitle").textContent = "手动自定义金价";
      $("goldCalcSub").textContent = `对比上海金大盘 ¥${fmt(d.benchmarks.au9999.price)}/克`;
    } else if (modState.goldSelectedBrand) {
      const jb = d.jewelryBrands.find((b) => b.id === modState.goldSelectedBrand);
      $("goldCalcTitle").textContent = `${jb?.name || "品牌金店"} · 足金999挂牌价`;
      $("goldCalcSub").textContent = "金店零售挂牌价，下方可叠加克工费模拟总价";
    } else {
      const ch = d.channels.find((c) => c.id === modState.goldChannelId) || d.channels[0];
      $("goldCalcTitle").textContent = `${ch.name} · ${ch.tag}`;
      $("goldCalcSub").textContent = ch.desc;
    }

    const inputEl = $("goldUnitPriceInput");
    if (document.activeElement !== inputEl) {
      inputEl.value = fmt(price);
    }
  }

  function describeGoldObject(grams) {
    if (grams < 1) return `约 ${(grams * 1000).toFixed(0)} 毫克金箔`;
    if (grams < 5) return `约 ${Math.floor(grams)} 颗 1g 小金豆`;
    if (grams < 15) return `约 1 条 ${grams.toFixed(1)}g 黄金项链`;
    if (grams < 45) return `约 1 只 ${grams.toFixed(1)}g 实心金镯`;
    if (grams < 95) return `约 ${(grams / 50).toFixed(1)} 根 50g 金条`;
    return `约 ${(grams / 100).toFixed(1)} 块 100g 金砖`;
  }

  function recalculateGold() {
    const d = modState.goldData;
    if (!d) return;
    const unitPrice = Math.max(10, getActiveGoldUnitPrice());
    const spotPrice = Number(d.benchmarks?.au9999?.price || unitPrice);
    const recyclePrice = Number(d.channels?.find((c) => c.id === "recycle")?.price || (spotPrice - 12));

    // --- Money -> Gold ---
    const budget = Math.max(0, Number($("goldBudgetInput").value) || 0);
    const craftFee = Math.max(0, Number($("goldCraftFeeInput").value) || 0);
    const totalPerGram = unitPrice + craftFee;
    const grams = totalPerGram > 0 ? budget / totalPerGram : 0;
    const oz = grams / OZ_IN_GRAMS;
    const liang = grams / LIANG_IN_GRAMS;
    const instantRecycle = grams * recyclePrice;

    $("m2gGrams").textContent = fmt(grams, 2);
    $("m2gAltUnits").textContent = `≈ ${fmt(oz, 3)} 盎司 · ${fmt(liang, 2)} 两（含工费单价 ¥${fmt(totalPerGram)}/克）`;
    $("m2gObjectHint").textContent = describeGoldObject(grams);
    $("m2gRecycleVal").textContent = `¥${Math.round(instantRecycle).toLocaleString("zh-CN")}`;
    $("m2gVisualLabel").textContent = grams >= 50 ? "投资金条" : grams >= 15 ? "黄金手镯" : "小金豆";

    // --- Gold -> Money ---
    const rawWeight = Math.max(0, Number($("goldWeightInput").value) || 0);
    let weightGrams = rawWeight;
    if (modState.goldWeightUnit === "liang") weightGrams = rawWeight * LIANG_IN_GRAMS;
    else if (modState.goldWeightUnit === "oz") weightGrams = rawWeight * OZ_IN_GRAMS;

    const purity = Number($("goldPuritySelect").value) || 1.0;
    const pureGrams = weightGrams * purity;
    const totalMoney = pureGrams * unitPrice;
    const spotVal = pureGrams * spotPrice;
    const recycleEst = pureGrams * recyclePrice;
    const perLiang = unitPrice * LIANG_IN_GRAMS;

    $("g2mTotal").textContent = Number(totalMoney.toFixed(2)).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    $("g2mSpotVal").textContent = `¥${Number(spotVal.toFixed(2)).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    $("g2mPureGrams").textContent = `${fmt(pureGrams, 2)} g`;
    $("g2mRecycleEst").textContent = `¥${Math.round(recycleEst).toLocaleString("zh-CN")}`;
    $("g2mPerLiang").textContent = `¥${Math.round(perLiang).toLocaleString("zh-CN")}`;

    const buyCost = Number($("goldBuyCostInput").value);
    const badge = $("g2mProfitBadge");
    if (Number.isFinite(buyCost) && buyCost > 0 && pureGrams > 0) {
      const costTotal = pureGrams * buyCost;
      const profit = totalMoney - costTotal;
      const roi = (profit / costTotal) * 100;
      const sign = profit >= 0 ? "+" : "";
      badge.textContent = `${profit >= 0 ? "预计浮盈" : "预计浮亏"} ${sign}¥${fmt(profit, 0)} (${sign}${fmt(roi, 1)}%)`;
      badge.style.color = profit >= 0 ? "var(--rise)" : "var(--drop)";
      badge.style.background = profit >= 0 ? "var(--rise-soft)" : "var(--drop-soft)";
      badge.style.borderColor = profit >= 0 ? "var(--rise-border)" : "var(--drop-border)";
    } else {
      badge.textContent = "输入买入均价可自动算盈亏";
      badge.style.color = "var(--gold-accent)";
      badge.style.background = "var(--gold-soft)";
      badge.style.borderColor = "var(--gold-border)";
    }
  }

  function renderJewelryBrands() {
    const d = modState.goldData;
    const grid = $("jewelryGrid");
    const brands = d.jewelryBrands || [];
    grid.innerHTML = brands.map((b) => {
      const selected = modState.goldSelectedBrand === b.id;
      return `
        <button type="button" class="jewelry-card ${selected ? "selected" : ""}" data-jbrand="${b.id}">
          <div>
            <div class="jewelry-brand-name">${b.name}</div>
            <div class="jewelry-purity">${b.purity} · 零售挂牌</div>
          </div>
          <div class="jewelry-price">¥${Math.round(b.price)}<small>/克</small></div>
        </button>
      `;
    }).join("");

    grid.querySelectorAll("[data-jbrand]").forEach((btn) => {
      btn.addEventListener("click", () => {
        modState.goldSelectedBrand = btn.dataset.jbrand;
        modState.goldChannelId = "jewelry";
        modState.goldPriceOverride = null;
        $("goldCraftFeeInput").value = "35";
        syncCraftPresets(35);
        renderGoldBenchmarks();
        renderGoldChannelPills();
        renderJewelryBrands();
        renderGoldCalcHeader();
        recalculateGold();
        showToast(`已切换为 ${btn.querySelector(".jewelry-brand-name").textContent} 实时金价`);
      });
    });
  }

  function renderGoldChart() {
    const hist = modState.goldData?.history || [];
    const wrap = $("goldChartWrap");
    const statsEl = $("goldChartStats");
    if (hist.length < 2) {
      wrap.innerHTML = `<div style="color:var(--ink-muted);padding:28px;text-align:center;width:100%;">暂无近期金价走势</div>`;
      return;
    }

    const vals = hist.map((p) => p.close);
    const minVal = Math.min(...vals);
    const maxVal = Math.max(...vals);
    const span = Math.max(5, maxVal - minVal);

    statsEl.innerHTML = `
      <span class="stat-chip">近${hist.length}日最低<strong>¥${fmt(minVal)}</strong></span>
      <span class="stat-chip">最高<strong>¥${fmt(maxVal)}</strong></span>
    `;

    const W = 560;
    const H = 210;
    const pad = { top: 22, right: 16, bottom: 30, left: 48 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const yMin = minVal - span * 0.14;
    const yMax = maxVal + span * 0.14;
    const xAt = (i) => pad.left + (i / (hist.length - 1)) * plotW;
    const yAt = (v) => pad.top + ((yMax - v) / (yMax - yMin)) * plotH;
    const coords = hist.map((p, i) => ({ ...p, x: xAt(i), y: yAt(p.close) }));

    let linePath = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    for (let i = 1; i < coords.length; i++) {
      const prev = coords[i - 1];
      const curr = coords[i];
      const cx = ((prev.x + curr.x) / 2).toFixed(1);
      linePath += ` C ${cx} ${prev.y.toFixed(1)}, ${cx} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
    }
    const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(H - pad.bottom).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(H - pad.bottom).toFixed(1)} Z`;

    const yTicks = [0, 1, 2, 3].map((idx) => {
      const v = yMin + ((yMax - yMin) * idx) / 3;
      const y = yAt(v);
      return `
        <line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="#EDE6D5" stroke-dasharray="3 4" />
        <text x="${pad.left - 7}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#868D9B" font-family="var(--font-num)">¥${v.toFixed(0)}</text>
      `;
    }).join("");

    const stepX = Math.max(2, Math.floor(hist.length / 5));
    const xTicks = coords.map((c, i) => {
      if (i !== 0 && i !== coords.length - 1 && i % stepX !== 0) return "";
      return `<text x="${c.x.toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#868D9B" font-family="var(--font-num)">${c.date.slice(5)}</text>`;
    }).join("");

    const nodes = coords.map((c, i) => {
      const isLast = i === coords.length - 1;
      return `
        <g class="gold-point-group" data-idx="${i}">
          <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="12" fill="transparent" style="cursor:pointer" />
          <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${isLast ? 5 : 3.5}"
            fill="${isLast ? "#CA8A04" : "#FFFFFF"}" stroke="#CA8A04" stroke-width="2.2" />
        </g>
      `;
    }).join("");

    wrap.innerHTML = `
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="上海金Au99.99近18日走势">
        <defs>
          <linearGradient id="goldAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#CA8A04" stop-opacity="0.24" />
            <stop offset="100%" stop-color="#CA8A04" stop-opacity="0.01" />
          </linearGradient>
        </defs>
        ${yTicks}
        <path d="${areaPath}" fill="url(#goldAreaGrad)" />
        <path d="${linePath}" fill="none" stroke="#CA8A04" stroke-width="2.5" stroke-linecap="round" />
        ${xTicks}
        ${nodes}
      </svg>
    `;

    const tooltip = $("goldChartTooltip");
    wrap.querySelectorAll(".gold-point-group").forEach((g) => {
      const pt = coords[Number(g.dataset.idx)];
      const show = () => {
        const sign = pt.delta > 0 ? `+${fmt(pt.delta)}` : fmt(pt.delta);
        const col = pt.delta > 0 ? "#FCA5A5" : pt.delta < 0 ? "#86EFAC" : "#CBD5E1";
        tooltip.innerHTML = `
          <div class="tt-date">${pt.date} 收盘</div>
          <div class="tt-val">¥${fmt(pt.close)}/克 <span style="color:${col};font-size:12px">(${sign})</span></div>
        `;
        tooltip.hidden = false;
        const pRect = $("goldChartCard").getBoundingClientRect();
        const svgRect = wrap.querySelector("svg").getBoundingClientRect();
        const leftPx = svgRect.left - pRect.left + (pt.x / W) * svgRect.width;
        const topPx = svgRect.top - pRect.top + (pt.y / H) * svgRect.height;
        tooltip.style.left = `${Math.max(12, Math.min(pRect.width - tooltip.offsetWidth - 12, leftPx - tooltip.offsetWidth / 2))}px`;
        tooltip.style.top = `${Math.max(8, topPx - tooltip.offsetHeight - 12)}px`;
      };
      g.addEventListener("mouseenter", show);
      g.addEventListener("click", show);
    });

    wrap.addEventListener("mouseleave", () => { tooltip.hidden = true; });
  }

  function syncCraftPresets(val) {
    $("craftFeePresets").querySelectorAll(".chip").forEach((c) => {
      c.classList.toggle("active", Number(c.dataset.craft) === Number(val));
    });
  }

  // =========================================================================
  // 3. Global Stocks & Major Listed Equities Module
  // =========================================================================
  function escHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtNumPrice(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return "--";
    return n >= 1000
      ? n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : n.toFixed(2);
  }

  function fmtCapYi(yi, cur = "") {
    if (yi === null || yi === undefined || !Number.isFinite(Number(yi)) || Number(yi) <= 0) return "--";
    const v = Number(yi);
    if (v >= 10000) return `${cur}${(v / 10000).toFixed(2)}万亿`;
    return `${cur}${v.toFixed(0)}亿`;
  }

  function fmtTurnYi(yi, cur = "") {
    if (yi === null || yi === undefined || !Number.isFinite(Number(yi)) || Number(yi) <= 0) return "--";
    const v = Number(yi);
    if (v >= 100) return `${cur}${v.toFixed(1)}亿`;
    return `${cur}${v.toFixed(2)}亿`;
  }

  function findMajorStock(qcode) {
    return (modState.stocksData?.majorStocks || []).find((s) => s.qcode === qcode) || null;
  }

  function findIndexBySecid(secid) {
    return (modState.stocksData?.indices || []).find((i) => i.secid === secid) || null;
  }

  async function loadStocks(silent = false) {
    try {
      const res = await fetch(`${API_BASE}/stocks`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      modState.stocksData = await res.json();
      renderStocks();
      // Keep open modal synced with fresh 20s prices if open
      const modalEl = $("stockDetailModal");
      if (modalEl && !modalEl.hidden && modState.stockModal && !modState.stockModal.loading) {
        if (modState.stockModal.mode === "index") {
          renderStockDetailModalContent();
        }
      }
    } catch (err) {
      console.error(err);
      if (!silent) showToast("全球股市数据拉取失败");
    }
  }

  function renderStocks() {
    const d = modState.stocksData;
    if (!d) return;

    $("stocksUpdatedAt").textContent = `同步：${(d.updatedAt || "").slice(5, 19)}`;
    const s = d.summary || {};
    $("stocksUpCount").textContent = `${s.up ?? 0} 家`;
    $("stocksDownCount").textContent = `${s.down ?? 0} 家`;
    $("stocksBest").textContent = s.best ? `${s.best.name} ${s.best.pct >= 0 ? "+" : ""}${fmt(s.best.pct)}%` : "--";
    $("stocksWorst").textContent = s.worst ? `${s.worst.name} ${s.worst.pct >= 0 ? "+" : ""}${fmt(s.worst.pct)}%` : "--";
    $("stocksBreadthBadge").textContent = `追踪 ${s.total || 0} 大指数 + ${(d.majorStocks || []).length} 只主流上市股 · 点击卡片看详情`;

    const total = Math.max(1, (s.up || 0) + (s.down || 0));
    $("breadthUpBar").style.width = `${Math.round(((s.up || 0) / total) * 100)}%`;
    $("breadthDownBar").style.width = `${Math.round(((s.down || 0) / total) * 100)}%`;

    let list = [...(d.indices || [])];
    if (modState.stockRegion !== "all") {
      list = list.filter((x) => x.region === modState.stockRegion);
    }
    if (modState.stockSort === "pct_desc") {
      list.sort((a, b) => b.pct - a.pct);
    } else if (modState.stockSort === "pct_asc") {
      list.sort((a, b) => a.pct - b.pct);
    }

    const majorByCode = new Map((d.majorStocks || []).map((st) => [st.qcode, st]));

    const grid = $("stocksGrid");
    grid.innerHTML = list.map((item) => {
      const dir = item.pct > 0 ? "up" : item.pct < 0 ? "down" : "flat";
      const sign = item.pct > 0 ? "+" : "";
      const chgSign = item.change > 0 ? "+" : "";
      const colorClass = dir === "up" ? "text-rise" : dir === "down" ? "text-drop" : "";
      const markerColor = dir === "up" ? "var(--rise)" : dir === "down" ? "var(--drop)" : "var(--ink-muted)";

      const low = item.low || item.price;
      const high = item.high || item.price;
      const range = Math.max(0.01, high - low);
      const posPct = Math.max(4, Math.min(96, Math.round(((item.price - low) / range) * 100)));

      const relCodes = item.relatedStocks || [];
      const relPreview = relCodes
        .map((c) => majorByCode.get(c))
        .filter(Boolean)
        .slice(0, 2);

      const teaserHtml = relPreview.length
        ? relPreview.map((st) => {
            const sDir = st.pct > 0 ? "up" : st.pct < 0 ? "down" : "flat";
            const sSign = st.pct > 0 ? "+" : "";
            return `<span class="idx-stock-pill ${sDir}">${escHtml(st.name)} <b>${sSign}${fmt(st.pct)}%</b></span>`;
          }).join("")
        : "";

      return `
        <article class="stock-card stock-card-clickable is-${dir}" data-secid="${escHtml(item.secid)}" role="button" tabindex="0" aria-label="查看${escHtml(item.name)}详情与核心上市股">
          <div class="stock-head">
            <div class="stock-title-group">
              <div class="stock-flag">${escHtml(item.flag)}</div>
              <div>
                <div class="stock-name">${escHtml(item.name)}</div>
                <div class="stock-code">${escHtml(item.regionLabel)} · ${escHtml(item.code)}</div>
              </div>
            </div>
            <span class="session-pill ${item.isOpen ? "open" : ""}">${escHtml(item.statusLabel)}</span>
          </div>

          <div class="stock-price-row">
            <div class="stock-price ${colorClass}">${fmtNumPrice(item.price)}</div>
            <div class="stock-change-col">
              <span class="stock-pct-badge ${dir}">${sign}${fmt(item.pct)}%</span>
              <span class="stock-chg-pts ${colorClass}">${chgSign}${fmt(item.change)}</span>
            </div>
          </div>

          <div class="stock-range-wrap">
            <div class="stock-range-labels">
              <span>低 ${fmt(low)}</span>
              <span>开 ${fmt(item.open)}</span>
              <span>高 ${fmt(high)}</span>
            </div>
            <div class="stock-range-track">
              <div class="stock-range-marker" style="left:${posPct}%;background:${markerColor}"></div>
            </div>
          </div>

          <div class="stock-card-foot">
            <div class="idx-stock-teasers">${teaserHtml}</div>
            <span class="stock-card-cta">主流股(${relCodes.length}) ›</span>
          </div>
        </article>
      `;
    }).join("");

    grid.querySelectorAll("[data-secid]").forEach((card) => {
      const openFn = () => openIndexDetailModal(card.dataset.secid);
      card.addEventListener("click", openFn);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openFn();
        }
      });
    });

    renderMajorStocks();
  }

  function renderMajorStocks() {
    const d = modState.stocksData;
    const grid = $("majorStocksGrid");
    if (!d || !grid) return;

    const allStocks = d.majorStocks || [];
    const ms = d.majorSummary || {};
    const sumEl = $("majorStocksSummary");
    if (sumEl) {
      const bestTxt = ms.best ? ` · 领涨 ${ms.best.name} ${ms.best.pct >= 0 ? "+" : ""}${fmt(ms.best.pct)}%` : "";
      sumEl.textContent = `${ms.up || 0} 涨 ${ms.down || 0} 跌${bestTxt}`;
    }

    const q = modState.majorSearch.trim().toLowerCase();
    let list = allStocks.filter((st) => {
      if (q) {
        const hay = `${st.name} ${st.code} ${st.qcode} ${st.sector || ""} ${st.marketLabel || ""} ${st.enName || ""}`.toLowerCase();
        return hay.includes(q);
      }
      if (modState.majorMarket === "all") return true;
      if (modState.majorMarket === "featured") return Boolean(st.featured);
      return st.market === modState.majorMarket;
    });

    if (modState.majorSort === "pct_desc") {
      list.sort((a, b) => b.pct - a.pct);
    } else if (modState.majorSort === "pct_asc") {
      list.sort((a, b) => a.pct - b.pct);
    } else if (modState.majorSort === "cap_desc") {
      list.sort((a, b) => (b.marketCapYi || 0) - (a.marketCapYi || 0));
    } else if (modState.majorSort === "turn_desc") {
      list.sort((a, b) => (b.turnoverYi || 0) - (a.turnoverYi || 0));
    }

    if (!list.length) {
      grid.innerHTML = `<div class="major-empty">未找到匹配的主流上市股，可尝试清空关键词或切换到“全部 58 只”</div>`;
      return;
    }

    grid.innerHTML = list.map((st) => {
      const dir = st.pct > 0 ? "up" : st.pct < 0 ? "down" : "flat";
      const sign = st.pct > 0 ? "+" : "";
      const chgSign = st.change > 0 ? "+" : "";
      const colorClass = dir === "up" ? "text-rise" : dir === "down" ? "text-drop" : "";
      const low = st.low || st.price;
      const high = st.high || st.price;
      const posPct = Math.max(4, Math.min(96, Math.round(((st.price - low) / Math.max(0.001, high - low)) * 100)));
      const markerColor = dir === "up" ? "var(--rise)" : dir === "down" ? "var(--drop)" : "var(--ink-muted)";

      return `
        <button type="button" class="equity-card is-${dir}" data-qcode="${escHtml(st.qcode)}">
          <div class="eq-top">
            <div class="eq-id-col">
              <div class="eq-name-row">
                <span class="eq-name">${escHtml(st.name)}</span>
                <span class="eq-mkt-tag mkt-${escHtml(st.market)}">${escHtml(st.marketLabel)}</span>
              </div>
              <div class="eq-sub">${escHtml(st.code)}${st.sector ? ` · ${escHtml(st.sector)}` : ""}</div>
            </div>
            <div class="eq-price-col">
              <div class="eq-price ${colorClass}">${escHtml(st.currency)}${fmtNumPrice(st.price)}</div>
              <div class="eq-chg-row">
                <span class="eq-pct-badge ${dir}">${sign}${fmt(st.pct)}%</span>
                <span class="eq-chg-amt ${colorClass}">${chgSign}${fmt(st.change)}</span>
              </div>
            </div>
          </div>

          <div class="eq-mini-bar">
            <div class="stock-range-track eq-track">
              <div class="stock-range-marker" style="left:${posPct}%;background:${markerColor}"></div>
            </div>
          </div>

          <div class="eq-foot">
            <span>市值 <b>${fmtCapYi(st.marketCapYi, st.currency)}</b></span>
            <span>成交 <b>${fmtTurnYi(st.turnoverYi, st.currency)}</b></span>
            <span>PE <b>${st.pe ? fmt(st.pe, 1) : "--"}</b></span>
            <span class="eq-detail-link">详情 ›</span>
          </div>
        </button>
      `;
    }).join("");

    grid.querySelectorAll("[data-qcode]").forEach((btn) => {
      btn.addEventListener("click", () => openStockDetailModal(btn.dataset.qcode, null));
    });
  }

  // --- Stock & Index Real-Time Detail Modal ---
  function closeStockDetailModal() {
    const modal = $("stockDetailModal");
    if (modal) {
      modal.hidden = true;
      modal.setAttribute("aria-hidden", "true");
    }
    modState.stockModal = null;
  }

  async function fetchSymbolDetail(qcode, force = false) {
    if (!qcode) return null;
    const url = `${API_BASE}/stocks/detail?code=${encodeURIComponent(qcode)}${force ? "&force=1" : ""}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function openIndexDetailModal(secid, force = false) {
    const idx = findIndexBySecid(secid);
    if (!idx) return;
    modState.stockModal = {
      mode: "index",
      secid,
      qcode: idx.qcode || "",
      fromIndexSecid: null,
      chartTab: "auto",
      detail: null,
      loading: Boolean(idx.qcode && !idx.qcode.startsWith("gz")),
    };

    const modal = $("stockDetailModal");
    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");
    $("stockModalBackBtn").hidden = true;
    $("stockDetailModalTitle").textContent = `${idx.name} (${idx.code}) · 指数与核心上市股`;
    renderStockDetailModalContent();

    if (idx.qcode && !idx.qcode.startsWith("gz")) {
      try {
        const detail = await fetchSymbolDetail(idx.qcode, force);
        if (modState.stockModal && modState.stockModal.mode === "index" && modState.stockModal.secid === secid) {
          modState.stockModal.detail = detail;
          modState.stockModal.loading = false;
          renderStockDetailModalContent();
        }
      } catch (err) {
        console.warn("Index detail fetch error:", err);
        if (modState.stockModal && modState.stockModal.secid === secid) {
          modState.stockModal.loading = false;
          renderStockDetailModalContent();
        }
      }
    }
  }

  async function openStockDetailModal(qcode, fromIndexSecid = null, force = false) {
    const base = findMajorStock(qcode);
    modState.stockModal = {
      mode: "stock",
      secid: null,
      qcode,
      fromIndexSecid,
      chartTab: "auto",
      detail: null,
      loading: true,
    };

    const modal = $("stockDetailModal");
    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");
    const backBtn = $("stockModalBackBtn");
    if (fromIndexSecid) {
      const parentIdx = findIndexBySecid(fromIndexSecid);
      backBtn.textContent = `← 返回${parentIdx ? parentIdx.name : "指数"}`;
      backBtn.hidden = false;
    } else {
      backBtn.hidden = true;
    }
    $("stockDetailModalTitle").textContent = base ? `${base.name} (${base.code}) · 实时详情` : `${qcode} · 实时详情`;
    renderStockDetailModalContent();

    try {
      const detail = await fetchSymbolDetail(qcode, force);
      if (modState.stockModal && modState.stockModal.mode === "stock" && modState.stockModal.qcode === qcode) {
        modState.stockModal.detail = detail;
        modState.stockModal.loading = false;
        const q = detail?.quote;
        if (q) {
          $("stockDetailModalTitle").textContent = `${q.name} (${q.code}) · 实时行情详情`;
        }
        renderStockDetailModalContent();
      }
    } catch (err) {
      console.warn("Stock detail fetch error:", err);
      if (modState.stockModal && modState.stockModal.qcode === qcode) {
        modState.stockModal.loading = false;
        renderStockDetailModalContent();
      }
    }
  }

  function renderEquityChartBlock(detail, loading, preferredTab) {
    if (loading) {
      return `
        <div class="sd-chart-card">
          <div class="sd-chart-head">
            <span class="sd-chart-title">行情走势图</span>
            <span class="sd-chart-sub">正在同步实时分时与近30日K线…</span>
          </div>
          <div class="sd-chart-skeleton">正在拉取走势数据…</div>
        </div>
      `;
    }

    const minutes = detail?.minutes || [];
    const kline = detail?.kline || [];
    const hasMin = minutes.length >= 3;
    const hasKl = kline.length >= 2;

    if (!hasMin && !hasKl) {
      return `
        <div class="sd-chart-card sd-chart-empty">
          <span>该跨境指数暂仅提供实时点位报价，下方已为您汇总该市场核心上市巨头实时涨跌（点击任意个股可查看完整30日走势）</span>
        </div>
      `;
    }

    let activeTab = preferredTab;
    if (activeTab === "auto" || (activeTab === "minute" && !hasMin) || (activeTab === "kline" && !hasKl)) {
      activeTab = hasMin ? "minute" : "kline";
    }
    if (modState.stockModal) modState.stockModal.chartTab = activeTab;

    const tabsHtml = `
      <div class="sd-chart-tabs" role="tablist">
        ${hasMin ? `<button type="button" class="filter-pill ${activeTab === "minute" ? "active" : ""}" data-chart-tab="minute">当日分时</button>` : ""}
        ${hasKl ? `<button type="button" class="filter-pill ${activeTab === "kline" ? "active" : ""}" data-chart-tab="kline">近${kline.length}日走势</button>` : ""}
      </div>
    `;

    return `
      <div class="sd-chart-card" id="sdChartCard">
        <div class="sd-chart-head">
          <div>
            <span class="sd-chart-title">${activeTab === "minute" ? "当日实时分时走势" : `近 ${kline.length} 个交易日收盘走势`}</span>
            <span class="sd-chart-sub">${activeTab === "minute" ? "虚线为昨收参考位 · 悬停查看分时价" : "悬停或点击节点查看开/高/低/收"}</span>
          </div>
          ${tabsHtml}
        </div>
        <div class="sd-chart-wrap" id="sdChartWrap"></div>
        <div class="chart-tooltip" id="sdChartTooltip" hidden></div>
      </div>
    `;
  }

  function hydrateEquitySvgChart(detail, activeTab) {
    const wrap = $("sdChartWrap");
    const card = $("sdChartCard");
    const tooltip = $("sdChartTooltip");
    if (!wrap || !detail) return;

    const q = detail.quote || {};
    const cur = q.currency || "";
    const isMinute = activeTab === "minute" && (detail.minutes || []).length >= 3;
    const rawPts = isMinute ? detail.minutes : (detail.kline || []);
    if (rawPts.length < 2) return;

    const values = rawPts.map((p) => (isMinute ? p.price : p.close));
    const prevClose = Number(q.prevClose) || values[0];
    if (isMinute && Number.isFinite(prevClose)) values.push(prevClose);

    const minV = Math.min(...values);
    const maxV = Math.max(...values);
    const pad = Math.max((maxV - minV) * 0.14, maxV * 0.002, 0.01);
    const yMin = minV - pad;
    const yMax = maxV + pad;

    const W = 720;
    const H = 215;
    const padL = 56;
    const padR = 18;
    const padT = 16;
    const padB = 30;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const coords = rawPts.map((pt, i) => {
      const val = isMinute ? pt.price : pt.close;
      const x = padL + (i / (rawPts.length - 1)) * plotW;
      const y = padT + (1 - (val - yMin) / (yMax - yMin)) * plotH;
      return { ...pt, val, x, y };
    });

    const isUpTrend = isMinute
      ? coords[coords.length - 1].val >= prevClose
      : coords[coords.length - 1].val >= coords[0].val;
    const strokeCol = isUpTrend ? "var(--rise)" : "var(--drop)";
    const fillId = isUpTrend ? "sdAreaUp" : "sdAreaDown";
    const fillHex = isUpTrend ? "#DC2626" : "#15803D";

    const linePath = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
    const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} L${coords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

    const gridYs = [0, 0.33, 0.67, 1].map((t) => {
      const v = yMax - t * (yMax - yMin);
      const y = padT + t * plotH;
      return { v, y };
    });

    const refLineY = isMinute ? padT + (1 - (prevClose - yMin) / (yMax - yMin)) * plotH : null;

    const labelStep = Math.max(1, Math.floor(coords.length / 5));
    const xLabels = coords
      .filter((_, i) => i === 0 || i === coords.length - 1 || (i % labelStep === 0 && (coords.length - 1 - i) >= Math.ceil(labelStep * 0.6)))
      .map((c) => {
        const lbl = isMinute ? c.time : String(c.date || "").slice(5);
        return `<text x="${c.x.toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="var(--ink-muted)" font-size="11">${lbl}</text>`;
      }).join("");

    wrap.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" class="sd-svg-chart" role="img" aria-label="行情走势图">
        <defs>
          <linearGradient id="${fillId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${fillHex}" stop-opacity="0.22"></stop>
            <stop offset="100%" stop-color="${fillHex}" stop-opacity="0.01"></stop>
          </linearGradient>
        </defs>
        ${gridYs.map((g) => `
          <line x1="${padL}" y1="${g.y.toFixed(1)}" x2="${W - padR}" y2="${g.y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3 4" />
          <text x="${padL - 8}" y="${(g.y + 4).toFixed(1)}" text-anchor="end" fill="var(--ink-muted)" font-size="11" font-family="var(--font-num)">${fmtNumPrice(g.v)}</text>
        `).join("")}
        ${refLineY !== null ? `<line x1="${padL}" y1="${refLineY.toFixed(1)}" x2="${W - padR}" y2="${refLineY.toFixed(1)}" stroke="var(--ink-muted)" stroke-width="1" stroke-dasharray="5 4" opacity="0.7" />` : ""}
        <path d="${areaPath}" fill="url(#${fillId})"></path>
        <path d="${linePath}" fill="none" stroke="${strokeCol}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"></path>
        ${xLabels}
        ${coords.map((c, idx) => `
          <g class="sd-pt-group" data-pt-idx="${idx}" style="cursor:pointer">
            <rect x="${(c.x - Math.max(4, plotW / coords.length / 2)).toFixed(1)}" y="${padT}" width="${Math.max(8, plotW / coords.length).toFixed(1)}" height="${plotH}" fill="transparent"></rect>
            ${!isMinute ? `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="3" fill="var(--surface)" stroke="${strokeCol}" stroke-width="1.8" opacity="${idx === coords.length - 1 ? 1 : 0.72}"></circle>` : ""}
          </g>
        `).join("")}
        <circle cx="${coords[coords.length - 1].x.toFixed(1)}" cy="${coords[coords.length - 1].y.toFixed(1)}" r="4.5" fill="${strokeCol}"></circle>
      </svg>
    `;

    wrap.querySelectorAll(".sd-pt-group").forEach((g) => {
      const pt = coords[Number(g.dataset.ptIdx)];
      const showTip = () => {
        if (!tooltip || !card) return;
        if (isMinute) {
          const dPct = prevClose ? ((pt.val - prevClose) / prevClose) * 100 : 0;
          const col = dPct > 0 ? "#FCA5A5" : dPct < 0 ? "#86EFAC" : "#CBD5E1";
          tooltip.innerHTML = `
            <div class="tt-date">分时 ${pt.time}</div>
            <div class="tt-val">${escHtml(cur)}${fmtNumPrice(pt.val)} <span style="color:${col};font-size:12px">(${dPct >= 0 ? "+" : ""}${fmt(dPct)}%)</span></div>
          `;
        } else {
          const col = pt.pct > 0 ? "#FCA5A5" : pt.pct < 0 ? "#86EFAC" : "#CBD5E1";
          tooltip.innerHTML = `
            <div class="tt-date">${pt.date}</div>
            <div class="tt-val">收 ${escHtml(cur)}${fmtNumPrice(pt.close)} <span style="color:${col};font-size:12px">(${pt.pct >= 0 ? "+" : ""}${fmt(pt.pct)}%)</span></div>
            <div class="tt-sub">开 ${fmtNumPrice(pt.open)} · 高 ${fmtNumPrice(pt.high)} · 低 ${fmtNumPrice(pt.low)}</div>
          `;
        }
        tooltip.hidden = false;
        const cRect = card.getBoundingClientRect();
        const sRect = wrap.querySelector("svg").getBoundingClientRect();
        const leftPx = sRect.left - cRect.left + (pt.x / W) * sRect.width;
        const topPx = sRect.top - cRect.top + (pt.y / H) * sRect.height;
        tooltip.style.left = `${Math.max(10, Math.min(cRect.width - tooltip.offsetWidth - 10, leftPx - tooltip.offsetWidth / 2))}px`;
        tooltip.style.top = `${Math.max(8, topPx - tooltip.offsetHeight - 12)}px`;
      };
      g.addEventListener("mouseenter", showTip);
      g.addEventListener("click", showTip);
    });
    wrap.addEventListener("mouseleave", () => { if (tooltip) tooltip.hidden = true; });
  }

  function renderStockDetailModalContent() {
    const body = $("stockDetailModalBody");
    const st = modState.stockModal;
    if (!body || !st) return;

    if (st.mode === "index") {
      const idx = findIndexBySecid(st.secid);
      if (!idx) return;
      const liveQ = st.detail?.quote || idx;
      const dir = liveQ.pct > 0 ? "up" : liveQ.pct < 0 ? "down" : "flat";
      const sign = liveQ.pct > 0 ? "+" : "";
      const chgSign = liveQ.change > 0 ? "+" : "";
      const colorClass = dir === "up" ? "text-rise" : dir === "down" ? "text-drop" : "";

      const majorMap = new Map((modState.stocksData?.majorStocks || []).map((m) => [m.qcode, m]));
      const relList = (idx.relatedStocks || []).map((c) => majorMap.get(c)).filter(Boolean);

      body.innerHTML = `
        <div class="sd-hero is-${dir}">
          <div class="sd-hero-left">
            <div class="sd-badges">
              <span class="stock-flag">${escHtml(idx.flag)}</span>
              <span class="sd-mkt-pill">${escHtml(idx.regionLabel)}核心指数</span>
              <span class="session-pill ${idx.isOpen ? "open" : ""}">${escHtml(idx.statusLabel)}</span>
            </div>
            <div class="sd-price-line">
              <strong class="sd-price-big ${colorClass}">${fmtNumPrice(liveQ.price)}</strong>
              <span class="stock-pct-badge ${dir}">${sign}${fmt(liveQ.pct)}%</span>
              <span class="sd-chg-pts ${colorClass}">${chgSign}${fmt(liveQ.change)}</span>
            </div>
            <div class="sd-desc">${escHtml(idx.desc || idx.en)}</div>
          </div>
          <div class="sd-mini-stats">
            <div><span>今开</span><b>${fmtNumPrice(liveQ.open)}</b></div>
            <div><span>昨收</span><b>${fmtNumPrice(liveQ.prevClose)}</b></div>
            <div><span>最高</span><b class="text-rise">${fmtNumPrice(liveQ.high)}</b></div>
            <div><span>最低</span><b class="text-drop">${fmtNumPrice(liveQ.low)}</b></div>
          </div>
        </div>

        ${renderEquityChartBlock(st.detail, st.loading, st.chartTab)}

        <div class="sd-rel-section">
          <div class="sd-rel-head">
            <h4>该市场主流上市股 · 实时涨跌（共 ${relList.length} 只）</h4>
            <span>点击任意股票查看实时分时/30日K线与估值详情</span>
          </div>
          <div class="sd-rel-list">
            ${relList.map((s) => {
              const sDir = s.pct > 0 ? "up" : s.pct < 0 ? "down" : "flat";
              const sSign = s.pct > 0 ? "+" : "";
              const sCol = sDir === "up" ? "text-rise" : sDir === "down" ? "text-drop" : "";
              return `
                <button type="button" class="sd-rel-row" data-drill-qcode="${escHtml(s.qcode)}">
                  <div class="sdr-name-col">
                    <div class="sdr-name">${escHtml(s.name)} <span class="sdr-code">${escHtml(s.code)}</span></div>
                    <div class="sdr-sector">${escHtml(s.sector || s.marketLabel)}</div>
                  </div>
                  <div class="sdr-meta-col">
                    <span>市值 ${fmtCapYi(s.marketCapYi, s.currency)}</span>
                    <span>PE ${s.pe ? fmt(s.pe, 1) : "--"}</span>
                  </div>
                  <div class="sdr-price-col">
                    <strong class="${sCol}">${escHtml(s.currency)}${fmtNumPrice(s.price)}</strong>
                    <span class="eq-pct-badge ${sDir}">${sSign}${fmt(s.pct)}%</span>
                  </div>
                </button>
              `;
            }).join("")}
          </div>
        </div>
      `;

      if (st.detail) {
        hydrateEquitySvgChart(st.detail, st.chartTab);
      }
      body.querySelectorAll("[data-chart-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          st.chartTab = btn.dataset.chartTab;
          renderStockDetailModalContent();
        });
      });
      body.querySelectorAll("[data-drill-qcode]").forEach((row) => {
        row.addEventListener("click", () => openStockDetailModal(row.dataset.drillQcode, idx.secid));
      });
      return;
    }

    // Individual Stock Mode
    const fallback = findMajorStock(st.qcode) || {};
    const q = st.detail?.quote ? { ...fallback, ...st.detail.quote } : fallback;
    if (!q.price) {
      body.innerHTML = `<div style="padding:36px;text-align:center;color:var(--ink-muted)">正在获取 ${escHtml(st.qcode)} 实时行情…</div>`;
      return;
    }

    const dir = q.pct > 0 ? "up" : q.pct < 0 ? "down" : "flat";
    const sign = q.pct > 0 ? "+" : "";
    const chgSign = q.change > 0 ? "+" : "";
    const colorClass = dir === "up" ? "text-rise" : dir === "down" ? "text-drop" : "";
    const cur = q.currency || "";

    const extraMetric1 = q.limitUp
      ? { label: "涨停 / 跌停", val: `${fmtNumPrice(q.limitUp)} / ${fmtNumPrice(q.limitDown)}` }
      : { label: "52周高 / 低", val: q.high52w ? `${fmtNumPrice(q.high52w)} / ${fmtNumPrice(q.low52w)}` : "--" };
    const extraMetric2 = q.pb
      ? { label: "市净率 (PB)", val: fmt(q.pb, 2) }
      : { label: "当日振幅", val: q.amplitude != null ? `${fmt(q.amplitude)}%` : "--" };

    const peers = (modState.stocksData?.majorStocks || [])
      .filter((p) => p.market === q.market && p.qcode !== q.qcode)
      .slice(0, 8);

    const fmtQuoteTime = (t) => {
      const s = String(t || "").trim();
      if (/^\d{14}$/.test(s)) {
        return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)} ${s.slice(8, 10)}:${s.slice(10, 12)}:${s.slice(12, 14)}`;
      }
      return s;
    };
    const formattedQT = fmtQuoteTime(q.quoteTime);

    body.innerHTML = `
      <div class="sd-hero is-${dir}">
        <div class="sd-hero-left">
          <div class="sd-badges">
            <span class="eq-mkt-tag mkt-${escHtml(q.market || "cn")}">${escHtml(q.marketLabel || "股票")}</span>
            ${q.sector ? `<span class="sd-mkt-pill">${escHtml(q.sector)}</span>` : ""}
            <span class="session-pill ${q.isOpen ? "open" : ""}">${escHtml(q.statusLabel || "实时行情")}</span>
          </div>
          <div class="sd-price-line">
            <strong class="sd-price-big ${colorClass}">${escHtml(cur)}${fmtNumPrice(q.price)}</strong>
            <span class="stock-pct-badge ${dir}">${sign}${fmt(q.pct)}%</span>
            <span class="sd-chg-pts ${colorClass}">${chgSign}${fmt(q.change)}</span>
          </div>
          <div class="sd-desc">代码：${escHtml(q.fullCode || q.code)}${q.enName ? ` · ${escHtml(q.enName)}` : ""}${formattedQT ? ` · 行情时间 ${escHtml(formattedQT)}` : ""}</div>
        </div>
      </div>

      ${renderEquityChartBlock(st.detail, st.loading, st.chartTab)}

      <div class="sd-metrics-grid">
        <div class="sd-metric"><span>今开</span><strong>${escHtml(cur)}${fmtNumPrice(q.open)}</strong></div>
        <div class="sd-metric"><span>昨收</span><strong>${escHtml(cur)}${fmtNumPrice(q.prevClose)}</strong></div>
        <div class="sd-metric"><span>最高</span><strong class="text-rise">${escHtml(cur)}${fmtNumPrice(q.high)}</strong></div>
        <div class="sd-metric"><span>最低</span><strong class="text-drop">${escHtml(cur)}${fmtNumPrice(q.low)}</strong></div>
        <div class="sd-metric"><span>总市值</span><strong>${fmtCapYi(q.marketCapYi, cur)}</strong></div>
        <div class="sd-metric"><span>成交额</span><strong>${fmtTurnYi(q.turnoverYi, cur)}</strong></div>
        <div class="sd-metric"><span>市盈率 (PE)</span><strong>${q.pe ? fmt(q.pe, 2) : "--"}</strong></div>
        <div class="sd-metric"><span>换手率 / 振幅</span><strong>${q.turnoverRate ? `${fmt(q.turnoverRate)}%` : (q.amplitude ? `${fmt(q.amplitude)}%` : "--")}</strong></div>
        <div class="sd-metric"><span>${extraMetric1.label}</span><strong>${extraMetric1.val}</strong></div>
        <div class="sd-metric"><span>${extraMetric2.label}</span><strong>${extraMetric2.val}</strong></div>
      </div>

      ${peers.length ? `
        <div class="sd-peers-block">
          <div class="sd-peers-label">同市场主流股快速切换</div>
          <div class="sd-peers-strip">
            ${peers.map((p) => {
              const pDir = p.pct > 0 ? "up" : p.pct < 0 ? "down" : "flat";
              return `
                <button type="button" class="sd-peer-chip" data-peer-qcode="${escHtml(p.qcode)}">
                  <span>${escHtml(p.name)}</span>
                  <b class="${pDir === "up" ? "text-rise" : pDir === "down" ? "text-drop" : ""}">${p.pct >= 0 ? "+" : ""}${fmt(p.pct)}%</b>
                </button>
              `;
            }).join("")}
          </div>
        </div>
      ` : ""}
    `;

    if (st.detail) {
      hydrateEquitySvgChart(st.detail, st.chartTab);
    }
    body.querySelectorAll("[data-chart-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        st.chartTab = btn.dataset.chartTab;
        renderStockDetailModalContent();
      });
    });
    body.querySelectorAll("[data-peer-qcode]").forEach((btn) => {
      btn.addEventListener("click", () => openStockDetailModal(btn.dataset.peerQcode, st.fromIndexSecid));
    });
  }

  // =========================================================================
  // 4. Hot Search Module (Baidu / Douyin / Weibo)
  // =========================================================================
  const HOT_PLATFORMS = [
    { key: "baidu", name: "百度热搜", badge: "百" },
    { key: "douyin", name: "抖音热榜", badge: "抖" },
    { key: "weibo", name: "微博热搜", badge: "微" },
  ];

  async function loadHot(silent = false) {
    try {
      const res = await fetch(`${API_BASE}/hot`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      modState.hotData = await res.json();
      renderHot();
    } catch (err) {
      console.error(err);
      if (!silent) showToast("热搜榜拉取失败");
    }
  }

  function tagClass(tag) {
    if (!tag) return "";
    if (tag.includes("爆")) return "bao";
    if (tag.includes("沸")) return "fei";
    if (tag.includes("热")) return "re";
    if (tag.includes("新") || tag.includes("首发")) return "xin";
    if (tag.includes("置顶")) return "top";
    return "";
  }

  function isMobileClient() {
    const uaMobile = /Android|iPhone|iPad|iPod|Mobile|HarmonyOS|MicroMessenger/i.test(navigator.userAgent || "");
    const narrowTouch = window.matchMedia && window.matchMedia("(max-width: 768px)").matches && ("ontouchstart" in window || navigator.maxTouchPoints > 0);
    return uaMobile || narrowTouch;
  }

  function resolveHotLink(item, platformKey) {
    const mobile = isMobileClient();
    if (platformKey === "baidu") {
      if (mobile) {
        return item.mobileUrl || `https://m.baidu.com/s?word=${encodeURIComponent(item.title)}&sa=fyb_news`;
      }
      return item.url || `https://www.baidu.com/s?wd=${encodeURIComponent(item.title)}&sa=fyb_news`;
    }
    return (mobile && item.mobileUrl) ? item.mobileUrl : item.url;
  }

  function renderHot() {
    const d = modState.hotData;
    if (!d) return;

    $("hotUpdatedAt").textContent = `同步：${(d.updatedAt || "").slice(5, 19)}`;
    const q = modState.hotSearch.trim().toLowerCase();
    const grid = $("hotBoardsGrid");

    const platformsToShow = modState.hotTab === "all"
      ? HOT_PLATFORMS
      : HOT_PLATFORMS.filter((p) => p.key === modState.hotTab);

    grid.classList.toggle("single-col", platformsToShow.length === 1);

    grid.innerHTML = platformsToShow.map((pf) => {
      const rawItems = d.platforms?.[pf.key] || [];
      const items = q
        ? rawItems.filter((it) => it.title.toLowerCase().includes(q) || (it.desc || "").toLowerCase().includes(q))
        : rawItems;

      const rowsHtml = items.length
        ? items.map((it) => {
            const rankCls = it.isTop ? "top" : it.rank === 1 ? "r1" : it.rank === 2 ? "r2" : it.rank === 3 ? "r3" : "";
            const rankTxt = it.isTop ? "顶" : String(it.rank);
            const tCls = tagClass(it.tag);
            const targetHref = resolveHotLink(it, pf.key);
            return `
              <a class="hot-item" href="${targetHref}" target="_blank" rel="noopener noreferrer">
                <span class="hot-rank ${rankCls}">${rankTxt}</span>
                <span class="hot-title-wrap">
                  <span class="hot-title-text" title="${it.title.replace(/"/g, "&quot;")}">${it.title}</span>
                  ${it.tag && !it.isTop ? `<span class="hot-tag ${tCls}">${it.tag}</span>` : ""}
                </span>
                <span class="hot-heat">${it.heat || ""}</span>
              </a>
            `;
          }).join("")
        : `<div style="padding:36px 16px;text-align:center;color:var(--ink-muted);font-size:13.5px;">暂无匹配词条</div>`;

      return `
        <section class="hot-board-card">
          <div class="hot-board-head">
            <div class="hot-board-brand">
              <div class="hot-logo-badge ${pf.key}">${pf.badge}</div>
              <div>
                <div class="hot-board-name">${pf.name}</div>
                <div class="hot-board-count">实时共 ${items.length} 条</div>
              </div>
            </div>
            <span class="live-dot" aria-hidden="true"></span>
          </div>
          <div class="hot-list">${rowsHtml}</div>
        </section>
      `;
    }).join("");
  }

  // =========================================================================
  // 5. Event Binding for All New Modules
  // =========================================================================
  function bindModuleEvents() {
    // Module nav pills (both desktop & mobile)
    document.querySelectorAll("[data-module]").forEach((btn) => {
      btn.addEventListener("click", () => switchModule(btn.dataset.module, true));
    });

    window.addEventListener("hashchange", () => {
      const h = (window.location.hash || "#oil").replace("#", "");
      if (VALID_MODULES.includes(h) && h !== modState.activeModule) {
        switchModule(h, false);
      }
    });

    // Gold simulator tabs
    document.querySelectorAll("[data-gold-tab]").forEach((tab) => {
      tab.addEventListener("click", () => {
        modState.goldTab = tab.dataset.goldTab;
        document.querySelectorAll("[data-gold-tab]").forEach((t) => {
          const act = t.dataset.goldTab === modState.goldTab;
          t.classList.toggle("active", act);
          t.setAttribute("aria-selected", String(act));
        });
        document.querySelectorAll(".gold-pane").forEach((p) => {
          p.classList.toggle("active", p.id === `gold-pane-${modState.goldTab}`);
        });
        // Convenience: when switching to 金换钱, gently hint recycle channel if user is still on jewelry
        recalculateGold();
      });
    });

    // Gold unit price manual override
    $("goldUnitPriceInput").addEventListener("input", (e) => {
      const v = Number(e.target.value);
      if (Number.isFinite(v) && v >= 50) {
        modState.goldPriceOverride = v;
        renderGoldCalcHeader();
        recalculateGold();
      }
    });

    // Money -> Gold inputs
    $("goldBudgetInput").addEventListener("input", () => {
      $("goldBudgetPresets").querySelectorAll(".chip").forEach((c) => {
        c.classList.toggle("active", Number(c.dataset.gbudget) === Number($("goldBudgetInput").value));
      });
      recalculateGold();
    });
    $("goldBudgetPresets").querySelectorAll(".chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        $("goldBudgetInput").value = chip.dataset.gbudget;
        $("goldBudgetPresets").querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
        chip.classList.add("active");
        recalculateGold();
      });
    });

    $("craftFeePresets").querySelectorAll(".chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        $("goldCraftFeeInput").value = chip.dataset.craft;
        syncCraftPresets(chip.dataset.craft);
        recalculateGold();
      });
    });
    $("goldCraftFeeInput").addEventListener("input", (e) => {
      syncCraftPresets(e.target.value);
      recalculateGold();
    });

    // Gold -> Money inputs
    $("goldUnitToggle").querySelectorAll("[data-wunit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        modState.goldWeightUnit = btn.dataset.wunit;
        $("goldUnitToggle").querySelectorAll("[data-wunit]").forEach((b) => {
          b.classList.toggle("active", b.dataset.wunit === modState.goldWeightUnit);
        });
        const suffixMap = { g: "克 (g)", liang: "两 (50g)", oz: "盎司" };
        $("goldWeightUnitSuffix").textContent = suffixMap[modState.goldWeightUnit] || "克 (g)";
        recalculateGold();
      });
    });

    $("goldWeightInput").addEventListener("input", () => {
      $("goldWeightPresets").querySelectorAll(".chip").forEach((c) => {
        c.classList.toggle("active", Number(c.dataset.gweight) === Number($("goldWeightInput").value));
      });
      recalculateGold();
    });
    $("goldWeightPresets").querySelectorAll(".chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        modState.goldWeightUnit = "g";
        $("goldUnitToggle").querySelectorAll("[data-wunit]").forEach((b) => {
          b.classList.toggle("active", b.dataset.wunit === "g");
        });
        $("goldWeightUnitSuffix").textContent = "克 (g)";
        $("goldWeightInput").value = chip.dataset.gweight;
        $("goldWeightPresets").querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
        chip.classList.add("active");
        recalculateGold();
      });
    });

    $("goldPuritySelect").addEventListener("change", recalculateGold);
    $("goldBuyCostInput").addEventListener("input", recalculateGold);

    // Stocks filters
    $("stockRegionFilters").querySelectorAll("[data-region]").forEach((btn) => {
      btn.addEventListener("click", () => {
        modState.stockRegion = btn.dataset.region;
        $("stockRegionFilters").querySelectorAll("[data-region]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        renderStocks();
      });
    });
    $("stockSortSelect").addEventListener("change", (e) => {
      modState.stockSort = e.target.value;
      renderStocks();
    });

    // Major stocks filters & search
    $("majorMarketTabs")?.querySelectorAll("[data-market]").forEach((btn) => {
      btn.addEventListener("click", () => {
        modState.majorMarket = btn.dataset.market;
        $("majorMarketTabs").querySelectorAll("[data-market]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        renderMajorStocks();
      });
    });
    $("majorStockSearch")?.addEventListener("input", (e) => {
      modState.majorSearch = e.target.value;
      renderMajorStocks();
    });
    $("majorStockSort")?.addEventListener("change", (e) => {
      modState.majorSort = e.target.value;
      renderMajorStocks();
    });

    // Stock detail modal controls
    $("closeStockDetailModal")?.addEventListener("click", closeStockDetailModal);
    $("stockDetailModal")?.addEventListener("click", (e) => {
      if (e.target === $("stockDetailModal")) closeStockDetailModal();
    });
    $("stockModalBackBtn")?.addEventListener("click", () => {
      if (modState.stockModal?.fromIndexSecid) {
        openIndexDetailModal(modState.stockModal.fromIndexSecid, false);
      }
    });
    $("stockModalRefreshBtn")?.addEventListener("click", () => {
      const st = modState.stockModal;
      if (!st) return;
      if (st.mode === "index") openIndexDetailModal(st.secid, true);
      else openStockDetailModal(st.qcode, st.fromIndexSecid, true);
      showToast("已刷新当前标的实时行情");
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && $("stockDetailModal") && !$("stockDetailModal").hidden) {
        closeStockDetailModal();
      }
    });

    // Hot search platform tabs & filter
    $("hotPlatformTabs").querySelectorAll("[data-hot-tab]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.hotTab === modState.hotTab);
      btn.addEventListener("click", () => {
        modState.hotTab = btn.dataset.hotTab;
        $("hotPlatformTabs").querySelectorAll("[data-hot-tab]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        renderHot();
      });
    });
    $("hotSearchInput").addEventListener("input", (e) => {
      modState.hotSearch = e.target.value;
      renderHot();
    });
  }

  // Boot router
  bindModuleEvents();
  const initialHash = (window.location.hash || "#oil").replace("#", "");
  switchModule((VALID_MODULES.includes(initialHash) || initialHash === "scratch") ? initialHash : "oil", false);
})();
