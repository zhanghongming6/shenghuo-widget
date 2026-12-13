(() => {
  "use strict";

  const API_BASE = "./api";
  const STORAGE_KEYS = {
    city: "oil_app_city_v1",
    grade: "oil_app_grade_v1",
    brand: "oil_app_brand_v1",
    customDiscounts: "oil_app_custom_discounts_v1",
    tankSize: "oil_app_tank_size_v1",
    mpg: "oil_app_mpg_v1",
  };

  const GRADE_META = [
    { key: "92", label: "92#", name: "92号汽油" },
    { key: "95", label: "95#", name: "95号汽油" },
    { key: "98", label: "98#", name: "98号汽油" },
    { key: "0", label: "0#", name: "0号柴油" },
  ];

  // Contextual popular driving route presets for cities
  const CITY_TRIP_PRESETS = {
    "济南": [
      { label: "市区通勤 30km", km: 30 },
      { label: "济南→泰安 75km", km: 75 },
      { label: "济南→淄博 110km", km: 110 },
      { label: "济南→青岛 360km", km: 360 },
    ],
    "青岛": [
      { label: "市区通勤 35km", km: 35 },
      { label: "青岛→烟台 220km", km: 220 },
      { label: "青岛→日照 155km", km: 155 },
      { label: "青岛→济南 360km", km: 360 },
    ],
    "北京": [
      { label: "城区通勤 40km", km: 40 },
      { label: "北京→天津 135km", km: 135 },
      { label: "北京→张家口 190km", km: 190 },
      { label: "北京→秦皇岛 300km", km: 300 },
    ],
    "上海": [
      { label: "城区通勤 35km", km: 35 },
      { label: "上海→苏州 100km", km: 100 },
      { label: "上海→杭州 175km", km: 175 },
      { label: "上海→南京 300km", km: 300 },
    ],
    "广州": [
      { label: "广佛通勤 45km", km: 45 },
      { label: "广州→深圳 135km", km: 135 },
      { label: "广州→珠海 125km", km: 125 },
      { label: "广州→惠州 150km", km: 150 },
    ],
  };

  const DEFAULT_TRIP_PRESETS = [
    { label: "日常通勤 30km", km: 30 },
    { label: "周边自驾 80km", km: 80 },
    { label: "跨城短途 160km", km: 160 },
    { label: "长途高速 350km", km: 350 },
  ];

  // Application state
  const state = {
    city: localStorage.getItem(STORAGE_KEYS.city) || "济南",
    grade: localStorage.getItem(STORAGE_KEYS.grade) || "92",
    selectedBrandId: localStorage.getItem(STORAGE_KEYS.brand) || "shell",
    priceSource: "brand", // 'brand' | 'guide' | 'custom'
    customPriceOverride: null,
    calcTab: "money2liter",
    showDiscount: true,
    brandCategory: "all",
    brandSort: "default",
    rankView: "low",
    tankSize: Number(localStorage.getItem(STORAGE_KEYS.tankSize)) || 50,
    mpg: Number(localStorage.getItem(STORAGE_KEYS.mpg)) || 7.5,
    aaPeople: 2,
    customDiscounts: loadJsonStorage(STORAGE_KEYS.customDiscounts, {}),
    payload: null,
    citiesData: null,
    countdownTimer: null,
    editingBrandId: null,
  };

  function loadJsonStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJsonStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      window.AppSync?.schedulePush?.();
    } catch {
      // Ignore storage quota errors
    }
  }

  // DOM helper
  const $ = (id) => document.getElementById(id);

  let toastTimer = null;
  function showToast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 2600);
  }

  function fmt(num, digits = 2) {
    if (!Number.isFinite(num)) return "0.00";
    return Number(num).toFixed(digits);
  }

  // =========================================================================
  // Data Fetching
  // =========================================================================
  async function fetchCityPrices(city) {
    const res = await fetch(`${API_BASE}/prices?city=${encodeURIComponent(city)}`, {
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function fetchCitiesDirectory() {
    const res = await fetch(`${API_BASE}/cities`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function loadCity(city, silent = false) {
    try {
      const data = await fetchCityPrices(city);
      state.payload = data;
      state.city = data.city;
      state.customPriceOverride = null;
      localStorage.setItem(STORAGE_KEYS.city, data.city);

      // Ensure selectedBrandId exists
      if (!data.brands.some((b) => b.id === state.selectedBrandId)) {
        state.selectedBrandId = data.brands[0]?.id || "sinopec";
      }

      renderAll();
      window.dispatchEvent(new CustomEvent("cityChanged", { detail: { city: data.city, payload: data } }));
      if (!silent) {
        window.AppSync?.schedulePush?.();
        showToast(`已切换至 ${data.city}（${data.province}）实时油价`);
      }
    } catch (err) {
      console.error(err);
      showToast("获取油价失败，请稍后重试");
    }
  }

  // =========================================================================
  // Pricing Helpers
  // =========================================================================
  function getGuidePrice(grade = state.grade) {
    return Number(state.payload?.prices?.[grade] ?? 0);
  }

  function getBrandDiscountKey(brandId, grade = state.grade) {
    return `${brandId}_${grade}`;
  }

  function getEffectiveBrandDiscount(brand, grade = state.grade) {
    const key = getBrandDiscountKey(brand.id, grade);
    if (Object.prototype.hasOwnProperty.call(state.customDiscounts, key)) {
      return Number(state.customDiscounts[key]);
    }
    return Number(brand.discounts?.[grade] ?? 0);
  }

  function isCustomDiscount(brandId, grade = state.grade) {
    return Object.prototype.hasOwnProperty.call(
      state.customDiscounts,
      getBrandDiscountKey(brandId, grade)
    );
  }

  function getBrandNetPrice(brand, grade = state.grade) {
    const guide = getGuidePrice(grade);
    const disc = getEffectiveBrandDiscount(brand, grade);
    return Math.max(1, Number((guide - disc).toFixed(2)));
  }

  function getSelectedBrand() {
    if (!state.payload?.brands?.length) return null;
    return (
      state.payload.brands.find((b) => b.id === state.selectedBrandId) ||
      state.payload.brands[0]
    );
  }

  function getActiveCalcPrice() {
    if (state.priceSource === "custom" && Number.isFinite(state.customPriceOverride) && state.customPriceOverride > 0) {
      return state.customPriceOverride;
    }
    if (state.priceSource === "guide") {
      return getGuidePrice();
    }
    const brand = getSelectedBrand();
    if (!brand) return getGuidePrice();
    return state.showDiscount ? getBrandNetPrice(brand) : getGuidePrice();
  }

  // =========================================================================
  // Rendering
  // =========================================================================
  function renderAll() {
    if (!state.payload) return;
    renderHeaderAndStatus();
    renderGradeCards();
    renderForecast();
    renderBrands();
    renderCalculatorHeader();
    renderTripPresets();
    recalculateAll();
    renderHistoryChart();
    renderNationalRanking();
  }

  function renderHeaderAndStatus() {
    const d = state.payload;
    $("currentCityLabel").textContent = d.city;
    $("currentProvinceLabel").textContent = d.province;
    $("heroCityTitle").textContent = d.city;
    $("adjustDateText").textContent = `最近调价：${d.adjustDate || "--"}`;
    $("updatedAtText").textContent = `同步：${(d.updatedAt || "").slice(5, 16)}`;
    $("dataSourceText").textContent = (d.sources || []).join(" · ");

    const diffAvg = Number((d.prices["92"] - d.nationalAvg92).toFixed(2));
    let avgNote = "与全国均价持平";
    if (diffAvg < 0) avgNote = `低于全国均价 ¥${Math.abs(diffAvg).toFixed(2)}`;
    else if (diffAvg > 0) avgNote = `高于全国均价 ¥${diffAvg.toFixed(2)}`;

    const rankText = d.rank92
      ? `${d.province} 92# 全国第 ${d.rank92}/${d.totalProvinces} 低 · ${avgNote}`
      : `全国 92# 均价 ¥${fmt(d.nationalAvg92)}`;
    $("nationalRankBadge").textContent = rankText;
  }

  function renderGradeCards() {
    const d = state.payload;
    const grid = $("gradeGrid");
    grid.innerHTML = GRADE_META.map((g) => {
      const price = Number(d.prices[g.key] ?? 0);
      const change = Number(d.changes[g.key] ?? 0);
      const isActive = state.grade === g.key;

      let deltaClass = "flat";
      let deltaText = "持平 0.00";
      if (change > 0) {
        deltaClass = "up";
        deltaText = `↑ +${fmt(change)}`;
      } else if (change < 0) {
        deltaClass = "down";
        deltaText = `↓ ${fmt(change)}`;
      }

      const fullTank = Math.round(price * state.tankSize);
      return `
        <button type="button" class="grade-card ${isActive ? "active" : ""}" data-grade="${g.key}" role="radio" aria-checked="${isActive}">
          <div class="grade-head">
            <span class="grade-code">${g.label}</span>
            <span class="grade-name">${g.name.replace(/^\d+号/, "")}</span>
          </div>
          <div class="grade-price-row">
            <span class="grade-yen">¥</span>
            <span class="grade-price">${fmt(price)}</span>
          </div>
          <div class="grade-meta">
            <span class="delta-pill ${deltaClass}">${deltaText}</span>
            <span class="grade-tank-hint">${state.tankSize}L≈¥${fullTank}</span>
          </div>
        </button>
      `;
    }).join("");

    grid.querySelectorAll(".grade-card").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.grade = btn.dataset.grade;
        state.customPriceOverride = null;
        localStorage.setItem(STORAGE_KEYS.grade, state.grade);
        renderGradeCards();
        renderBrands();
        renderCalculatorHeader();
        recalculateAll();
        renderHistoryChart();
        renderNationalRanking();
      });
    });
  }

  function renderForecast() {
    const adj = state.payload.nextAdjustment || {};
    const badge = $("forecastBadge");
    const adviceBox = $("adviceBox");

    badge.className = `forecast-badge ${adj.direction || "flat"}`;
    badge.textContent = adj.directionLabel || "监测中";
    $("forecastDate").textContent = adj.dateLabel || "待发改委公布";
    $("forecastSummary").textContent = adj.summary || "暂未获取到最新调价预测。";

    const midLiter = ((Number(adj.literMin || 0) + Number(adj.literMax || 0)) / 2);
    const tankDelta = midLiter * state.tankSize;

    adviceBox.className = `advice-box ${adj.direction || "flat"}`;
    if (adj.direction === "up") {
      $("adviceTitle").textContent = "建议：调价窗口前提前加满";
      $("adviceDesc").textContent = tankDelta >= 0.5
        ? `按 ${state.tankSize}L 油箱估算，赶在 ${adj.dateLabel || "调价"} 前加满可少花约 ¥${fmt(tankDelta)}。`
        : "预计本轮小幅上涨，油量不足半箱建议择机在调价前加满。";
    } else if (adj.direction === "down") {
      $("adviceTitle").textContent = "建议：暂缓加满，等降价后再加";
      $("adviceDesc").textContent = tankDelta >= 0.5
        ? `按 ${state.tankSize}L 油箱估算，等到 ${adj.dateLabel || "调价"} 后加满可省约 ¥${fmt(tankDelta)}。`
        : "预计本轮油价下调，当前仅需补足日常通勤油量即可。";
    } else {
      $("adviceTitle").textContent = "建议：按需加油，优先选品牌会员日";
      $("adviceDesc").textContent = "当前预计调价幅度较小或搁浅，结合下方壳牌/中石化/中石油会员日直降更划算。";
    }

    startCountdown(adj.targetIso);
  }

  function startCountdown(targetIso) {
    clearInterval(state.countdownTimer);
    const updateTick = () => {
      if (!targetIso) {
        $("cdDays").textContent = "--";
        $("cdHours").textContent = "--";
        $("cdMins").textContent = "--";
        $("cdSecs").textContent = "--";
        return;
      }
      const diff = new Date(targetIso).getTime() - Date.now();
      if (diff <= 0) {
        $("cdDays").textContent = "00";
        $("cdHours").textContent = "00";
        $("cdMins").textContent = "00";
        $("cdSecs").textContent = "00";
        return;
      }
      const totalSec = Math.floor(diff / 1000);
      const days = Math.floor(totalSec / 86400);
      const hours = Math.floor((totalSec % 86400) / 3600);
      const mins = Math.floor((totalSec % 3600) / 60);
      const secs = totalSec % 60;
      $("cdDays").textContent = String(days).padStart(2, "0");
      $("cdHours").textContent = String(hours).padStart(2, "0");
      $("cdMins").textContent = String(mins).padStart(2, "0");
      $("cdSecs").textContent = String(secs).padStart(2, "0");
    };
    updateTick();
    state.countdownTimer = setInterval(updateTick, 1000);
  }

  function renderBrands() {
    const d = state.payload;
    const guide = getGuidePrice();
    const listEl = $("brandList");

    let brands = [...(d.brands || [])];
    if (state.brandCategory !== "all") {
      brands = brands.filter((b) => b.category === state.brandCategory);
    }

    if (state.brandSort === "price_asc") {
      brands.sort((a, b) => getBrandNetPrice(a) - getBrandNetPrice(b));
    } else if (state.brandSort === "discount_desc") {
      brands.sort((a, b) => getEffectiveBrandDiscount(b) - getEffectiveBrandDiscount(a));
    }

    const gradeLabel = GRADE_META.find((g) => g.key === state.grade)?.label || `${state.grade}#`;
    $("brandSubtitle").textContent = d.isHighCompetition
      ? `${d.city}（${d.province}）油站优惠活跃 · 点击任一品牌即可联动算油`
      : `展示 ${d.city} ${gradeLabel} 各品牌挂牌与常见优惠价 · 点击即联动算油`;

    const AVATAR_LABELS = {
      sinopec: "石化",
      petrochina: "石油",
      shell: "壳牌",
      cnooc: "海油",
      sinochem: "中化",
      total: "道达",
      sinoil_xiaoju: "平台",
      local_private: "民营",
    };

    listEl.innerHTML = brands.map((b) => {
      const disc = getEffectiveBrandDiscount(b);
      const net = state.showDiscount ? getBrandNetPrice(b) : guide;
      const isSelected = b.id === state.selectedBrandId;
      const isCustom = isCustomDiscount(b.id);
      const tankSave = disc * state.tankSize;
      const avatarText = AVATAR_LABELS[b.id] || b.short.slice(0, 2);

      return `
        <div class="brand-card ${isSelected ? "selected" : ""}" data-brand-id="${b.id}" role="button" tabindex="0">
          <div class="brand-avatar" style="background: ${b.accent}">${avatarText}</div>

          <div class="brand-body">
            <div class="brand-title-row">
              <span class="brand-name">${b.name}</span>
              <span class="brand-cat-tag">${b.categoryLabel}</span>
              ${isSelected ? '<span class="brand-selected-tag">算油中</span>' : ""}
            </div>
            <div class="brand-promo-line" title="${b.couponHint}">${b.memberDay} · ${b.couponHint}</div>
            <div class="brand-tags-row">
              ${b.promoTags.slice(0, 2).map((t) => `<span class="brand-mini-tag">${t}</span>`).join("")}
              <button type="button" class="brand-edit-btn" data-edit-brand="${b.id}">
                ${isCustom ? "已自定义优惠 ✎" : "自定义优惠 ✎"}
              </button>
            </div>
          </div>

          <div class="brand-price-col">
            <div class="brand-net-wrap">
              <span class="brand-price-unit">¥</span>
              <span class="brand-net-price">${fmt(net)}</span>
              <span class="brand-price-unit">/L</span>
            </div>
            ${state.showDiscount && disc > 0 ? `
              <div class="brand-discount-row">
                <span class="brand-strike">¥${fmt(guide)}</span>
                <span class="brand-off-pill ${isCustom ? "custom" : ""}">${isCustom ? "自设" : "省"} ¥${fmt(disc)}</span>
              </div>
              <div class="brand-tank-save">${state.tankSize}L满箱省 ¥${fmt(tankSave, 1)}</div>
            ` : `
              <div class="brand-discount-row">
                <span class="brand-off-pill" style="background:var(--bg-subtle);color:var(--ink-muted);border-color:var(--border)">发改委挂牌价</span>
              </div>
            `}
          </div>
        </div>
      `;
    }).join("");

    listEl.querySelectorAll(".brand-card").forEach((card) => {
      card.addEventListener("click", (e) => {
        if (e.target.closest("[data-edit-brand]")) return;
        state.selectedBrandId = card.dataset.brandId;
        state.priceSource = "brand";
        state.customPriceOverride = null;
        localStorage.setItem(STORAGE_KEYS.brand, state.selectedBrandId);
        syncPriceSourceButtons();
        renderBrands();
        renderCalculatorHeader();
        recalculateAll();
      });
    });

    listEl.querySelectorAll("[data-edit-brand]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        openDiscountModal(btn.dataset.editBrand);
      });
    });
  }

  function syncPriceSourceButtons() {
    document.querySelectorAll("[data-price-source]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.priceSource === state.priceSource);
    });
  }

  function renderCalculatorHeader() {
    const d = state.payload;
    const brand = getSelectedBrand();
    const guide = getGuidePrice();
    const activePrice = getActiveCalcPrice();
    const gradeMeta = GRADE_META.find((g) => g.key === state.grade);

    if (state.priceSource === "custom") {
      $("calcBrandDot").style.background = "var(--amber)";
      $("calcContextTitle").textContent = `${d.city} · ${gradeMeta.name} · 手动自定义单价`;
      $("calcContextSub").textContent = `发改委指导价 ¥${fmt(guide)}/L`;
    } else if (state.priceSource === "guide" || !brand) {
      $("calcBrandDot").style.background = "var(--primary)";
      $("calcContextTitle").textContent = `${d.city} · ${gradeMeta.name} · 发改委指导价`;
      $("calcContextSub").textContent = "未叠加品牌优惠，可在右侧选择品牌";
    } else {
      const disc = state.showDiscount ? getEffectiveBrandDiscount(brand) : 0;
      $("calcBrandDot").style.background = brand.accent;
      $("calcContextTitle").textContent = `${d.city} · ${gradeMeta.name} · ${brand.short}`;
      $("calcContextSub").textContent = disc > 0
        ? `挂牌 ¥${fmt(guide)} · 优惠 -¥${fmt(disc)}/L（点击右方单价可微调）`
        : `当前按挂牌价 ¥${fmt(guide)}/L 计算`;
    }

    const inputEl = $("customUnitPrice");
    if (document.activeElement !== inputEl) {
      inputEl.value = fmt(activePrice);
    }
  }

  function renderTripPresets() {
    const presets = CITY_TRIP_PRESETS[state.city] || DEFAULT_TRIP_PRESETS;
    const wrap = $("tripPresets");
    wrap.innerHTML = presets.map((p) => (
      `<button type="button" class="chip" data-trip-km="${p.km}">${p.label}</button>`
    )).join("");
    wrap.querySelectorAll("[data-trip-km]").forEach((btn) => {
      btn.addEventListener("click", () => {
        $("tripKmInput").value = btn.dataset.tripKm;
        wrap.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
        btn.classList.add("active");
        recalculateTrip();
      });
    });
  }

  // =========================================================================
  // Calculator Logic
  // =========================================================================
  function recalculateAll() {
    recalculateMoneyToLiter();
    recalculateLiterToMoney();
    recalculateTrip();
  }

  function recalculateMoneyToLiter() {
    const unitPrice = Math.max(0.5, getActiveCalcPrice());
    const guidePrice = Math.max(0.5, getGuidePrice());
    const nominalMoney = Math.max(0, Number($("moneyInput").value) || 0);
    const coupon = Math.max(0, Math.min(nominalMoney, Number($("couponInput").value) || 0));

    // In Chinese gas stations, "加200元叠满200减15券" delivers ¥200 worth of fuel at station price while paying ¥185
    const liters = nominalMoney / unitPrice;
    const actualPay = Math.max(0, nominalMoney - coupon);
    const effectiveUnit = liters > 0 ? actualPay / liters : unitPrice;
    const guideCostSameLiters = liters * guidePrice;
    const saved = Math.max(0, guideCostSameLiters - actualPay);
    const estRange = state.mpg > 0 ? (liters / state.mpg) * 100 : 0;

    const pct = Math.min(100, Math.round((liters / state.tankSize) * 100));
    $("tankLiquid").style.height = `${Math.max(4, pct)}%`;
    $("tankPctText").textContent = `${pct}%`;
    $("m2lLiters").textContent = fmt(liters, 2);
    $("m2lEffective").textContent = `折合实际 ¥${fmt(effectiveUnit)}/L · 实付 ¥${fmt(actualPay)}`;
    $("m2lSaved").textContent = saved >= 0.01 ? `¥${fmt(saved)}` : "¥0.00";
    $("m2lRange").textContent = `${Math.round(estRange)} km`;
  }

  function recalculateLiterToMoney() {
    const unitPrice = Math.max(0.5, getActiveCalcPrice());
    const guidePrice = Math.max(0.5, getGuidePrice());
    const liters = Math.max(0, Number($("literInput").value) || 0);

    const total = liters * unitPrice;
    const guideTotal = liters * guidePrice;
    const saved = Math.max(0, guideTotal - total);
    const estRange = state.mpg > 0 ? (liters / state.mpg) * 100 : 0;
    const perKm = (unitPrice * state.mpg) / 100;

    $("l2mTotal").textContent = fmt(total);
    $("l2mGuideTotal").textContent = `¥${fmt(guideTotal)}`;
    $("l2mSavedBadge").textContent = saved >= 0.01 ? `立省 ¥${fmt(saved)}` : "当前按指导价";
    $("l2mRange").textContent = `${Math.round(estRange)} km`;
    $("l2mPerKm").textContent = `¥${fmt(perKm)}/km`;

    const adj = state.payload?.nextAdjustment || {};
    const mid = ((Number(adj.literMin || 0) + Number(adj.literMax || 0)) / 2) * liters;
    const diffEl = $("l2mNextDiff");
    if (adj.direction === "up" && mid >= 0.05) {
      diffEl.textContent = `调价后多花 ¥${fmt(mid)}`;
      diffEl.style.color = "var(--rise)";
    } else if (adj.direction === "down" && mid >= 0.05) {
      diffEl.textContent = `调价后少花 ¥${fmt(mid)}`;
      diffEl.style.color = "var(--drop)";
    } else {
      diffEl.textContent = "基本持平";
      diffEl.style.color = "var(--ink-secondary)";
    }
  }

  function recalculateTrip() {
    const unitPrice = Math.max(0.5, getActiveCalcPrice());
    const oneWayKm = Math.max(0, Number($("tripKmInput").value) || 0);
    const isRound = $("roundTripCheck").checked;
    const totalKm = isRound ? oneWayKm * 2 : oneWayKm;
    const mpg = Math.max(1, Number($("mpgInput").value) || 7.5);
    state.mpg = mpg;

    const liters = (totalKm * mpg) / 100;
    const totalCost = liters * unitPrice;
    const perPerson = totalCost / Math.max(1, state.aaPeople);

    $("tripDistanceFuel").textContent = `${Math.round(totalKm)} km · ${fmt(liters, 1)} L`;
    $("tripCostAA").textContent = `¥${fmt(totalCost)} · ¥${fmt(perPerson)}/人`;

    // EV comparison: 16 kWh / 100km, home ¥0.55/kWh, fast charger ¥1.35/kWh
    const kwh = (totalKm * 16) / 100;
    const evHome = kwh * 0.55;
    const evFast = kwh * 1.35;
    const diffFast = totalCost - evFast;

    $("evHomeCost").textContent = `¥${fmt(evHome, 1)}`;
    $("evFastCost").textContent = `¥${fmt(evFast, 1)}`;
    $("evDiffText").textContent = diffFast >= 0
      ? `比快充多 ¥${fmt(diffFast, 1)}`
      : `比快充省 ¥${fmt(Math.abs(diffFast), 1)}`;
  }

  // =========================================================================
  // Real Historical SVG Chart
  // =========================================================================
  function renderHistoryChart() {
    const d = state.payload;
    const wrap = $("chartWrap");
    const statsEl = $("chartStatsPills");
    $("chartProvinceTitle").textContent = d.province;

    // Eastmoney history tracks 92, 95, 0 (for 98# we synthesize delta on top of 95# with exact current spread)
    const hist = d.history || [];
    if (!hist.length) {
      wrap.innerHTML = `<div style="color:var(--ink-muted);padding:32px;text-align:center;width:100%;">暂无该省历史调价数据</div>`;
      statsEl.innerHTML = "";
      return;
    }

    const spread98 = Number((d.prices["98"] - d.prices["95"]).toFixed(2));
    const points = hist
      .map((item) => {
        let val = item[state.grade];
        let delta = item[`change${state.grade}`];
        if (state.grade === "98" && item["95"]) {
          val = Number((item["95"] + spread98).toFixed(2));
          delta = item.change95;
        }
        return { date: item.date, value: val, delta: Number(delta || 0) };
      })
      .filter((p) => Number.isFinite(p.value));

    if (points.length < 2) {
      wrap.innerHTML = `<div style="color:var(--ink-muted);padding:32px;text-align:center;width:100%;">历史节点不足</div>`;
      return;
    }

    const vals = points.map((p) => p.value);
    const minVal = Math.min(...vals);
    const maxVal = Math.max(...vals);
    const latest = vals[vals.length - 1];
    const span = Math.max(0.2, maxVal - minVal);
    const pctPos = Math.round(((latest - minVal) / span) * 100);

    let levelLabel = "中位区间";
    if (pctPos <= 25) levelLabel = "近12轮低位";
    else if (pctPos >= 75) levelLabel = "近12轮高位";

    statsEl.innerHTML = `
      <span class="stat-chip">最低<strong>¥${fmt(minVal)}</strong></span>
      <span class="stat-chip">最高<strong>¥${fmt(maxVal)}</strong></span>
      <span class="stat-chip" style="color:var(--primary);background:var(--primary-soft)">${levelLabel}</span>
    `;

    const W = 620;
    const H = 230;
    const pad = { top: 24, right: 20, bottom: 34, left: 46 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const yMin = minVal - span * 0.16;
    const yMax = maxVal + span * 0.16;
    const xAt = (i) => pad.left + (i / (points.length - 1)) * plotW;
    const yAt = (v) => pad.top + ((yMax - v) / (yMax - yMin)) * plotH;

    const coords = points.map((p, i) => ({ ...p, x: xAt(i), y: yAt(p.value) }));

    // Build smooth cubic path
    let linePath = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    for (let i = 1; i < coords.length; i++) {
      const prev = coords[i - 1];
      const curr = coords[i];
      const cx = ((prev.x + curr.x) / 2).toFixed(1);
      linePath += ` C ${cx} ${prev.y.toFixed(1)}, ${cx} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
    }
    const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(H - pad.bottom).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(H - pad.bottom).toFixed(1)} Z`;

    // Y-axis grid ticks (4 ticks)
    const yTicks = [0, 1, 2, 3].map((idx) => {
      const v = yMin + ((yMax - yMin) * idx) / 3;
      const y = yAt(v);
      return `
        <line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="#E8E4DA" stroke-dasharray="3 4" />
        <text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#868D9B" font-family="var(--font-num)">¥${v.toFixed(2)}</text>
      `;
    }).join("");

    // X-axis date labels (pick evenly spaced dates)
    const stepX = points.length > 8 ? 2 : 1;
    const xTicks = coords
      .map((c, i) => {
        if (i !== 0 && i !== coords.length - 1 && i % stepX !== 0) return "";
        return `<text x="${c.x.toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="11" fill="#868D9B" font-family="var(--font-num)">${c.date.slice(5)}</text>`;
      })
      .join("");

    const nodes = coords
      .map((c, i) => {
        const isLast = i === coords.length - 1;
        return `
          <g class="chart-point-group" data-idx="${i}">
            <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="14" fill="transparent" style="cursor:pointer" />
            <circle class="chart-node" cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${isLast ? 5.5 : 4}"
              fill="${isLast ? "#0D6E6E" : "#FFFFFF"}" stroke="#0D6E6E" stroke-width="2.5" />
          </g>
        `;
      })
      .join("");

    wrap.innerHTML = `
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${d.province}近12轮油价走势图">
        <defs>
          <linearGradient id="oilAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#0D6E6E" stop-opacity="0.22" />
            <stop offset="100%" stop-color="#0D6E6E" stop-opacity="0.01" />
          </linearGradient>
        </defs>
        ${yTicks}
        <path d="${areaPath}" fill="url(#oilAreaGrad)" />
        <path d="${linePath}" fill="none" stroke="#0D6E6E" stroke-width="2.6" stroke-linecap="round" />
        ${xTicks}
        ${nodes}
      </svg>
    `;

    const tooltip = $("chartTooltip");
    const panelRect = () => wrap.closest(".chart-panel").getBoundingClientRect();

    wrap.querySelectorAll(".chart-point-group").forEach((g) => {
      const idx = Number(g.dataset.idx);
      const pt = coords[idx];
      const showTip = (ev) => {
        const sign = pt.delta > 0 ? `+${fmt(pt.delta)}` : pt.delta < 0 ? fmt(pt.delta) : "0.00";
        const color = pt.delta > 0 ? "#FCA5A5" : pt.delta < 0 ? "#86EFAC" : "#CBD5E1";
        tooltip.innerHTML = `
          <div class="tt-date">${pt.date} 调价</div>
          <div class="tt-val">¥${fmt(pt.value)}/L <span style="color:${color};font-size:12px;margin-left:4px">(${sign})</span></div>
        `;
        tooltip.hidden = false;
        const pRect = panelRect();
        const svgRect = wrap.querySelector("svg").getBoundingClientRect();
        const leftPx = svgRect.left - pRect.left + (pt.x / W) * svgRect.width;
        const topPx = svgRect.top - pRect.top + (pt.y / H) * svgRect.height;
        const clampedLeft = Math.max(12, Math.min(pRect.width - tooltip.offsetWidth - 12, leftPx - tooltip.offsetWidth / 2));
        tooltip.style.left = `${clampedLeft}px`;
        tooltip.style.top = `${Math.max(8, topPx - tooltip.offsetHeight - 14)}px`;
      };
      g.addEventListener("mouseenter", showTip);
      g.addEventListener("click", showTip);
    });

    wrap.addEventListener("mouseleave", () => {
      tooltip.hidden = true;
    });
  }

  // =========================================================================
  // National 31-Province Comparison
  // =========================================================================
  function renderNationalRanking() {
    const d = state.payload;
    const gradeKey = `p${state.grade}`;
    const gradeLabel = GRADE_META.find((g) => g.key === state.grade)?.label || `${state.grade}#`;
    $("rankGradeTitle").textContent = gradeLabel;

    const all = [...(d.provinces || [])].sort((a, b) => (a[gradeKey] || 0) - (b[gradeKey] || 0));
    if (!all.length) return;

    const minP = all[0][gradeKey];
    const maxP = all[all.length - 1][gradeKey];
    const span = Math.max(0.1, maxP - minP);

    let list = all.map((item, idx) => ({ ...item, rank: idx + 1 }));
    if (state.rankView === "low") {
      list = list.slice(0, 10);
      // Always include current province if not in top 10
      const currIdx = all.findIndex((x) => x.province === d.province);
      if (currIdx >= 10) {
        list.push({ ...all[currIdx], rank: currIdx + 1 });
      }
    } else if (state.rankView === "high") {
      list = list.slice(-10).reverse();
    }

    const container = $("rankingList");
    container.innerHTML = list.map((item) => {
      const p = Number(item[gradeKey] || 0);
      const widthPct = Math.max(14, Math.min(100, Math.round(((p - minP) / span) * 82 + 18)));
      const isCurrent = item.province === d.province;
      return `
        <div class="rank-row ${isCurrent ? "current" : ""}" data-switch-city="${item.capital}" role="button" tabindex="0">
          <span class="rank-num">#${item.rank}</span>
          <span class="rank-prov">${item.province}</span>
          <div class="rank-bar-track">
            <div class="rank-bar-fill" style="width:${widthPct}%"></div>
          </div>
          <span class="rank-price">¥${fmt(p)}</span>
        </div>
      `;
    }).join("");

    container.querySelectorAll("[data-switch-city]").forEach((row) => {
      row.addEventListener("click", () => {
        loadCity(row.dataset.switchCity);
      });
    });
  }

  // =========================================================================
  // Modals: City Selector & Custom Brand Discount
  // =========================================================================
  async function openCityModal() {
    const modal = $("cityModal");
    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");
    $("citySearchInput").value = "";

    if (!state.citiesData) {
      try {
        state.citiesData = await fetchCitiesDirectory();
      } catch {
        showToast("城市列表加载失败");
        return;
      }
    }
    renderCityModalList("");
    setTimeout(() => $("citySearchInput").focus(), 60);
  }

  function closeCityModal() {
    const modal = $("cityModal");
    modal.hidden = true;
    modal.setAttribute("aria-hidden", "true");
  }

  function renderCityModalList(query) {
    if (!state.citiesData) return;
    const q = query.trim();

    $("hotCitiesSection").hidden = Boolean(q);
    $("hotCityTags").innerHTML = state.citiesData.hotCities
      .map((c) => `<button type="button" class="city-tag ${c === state.city ? "active" : ""}" data-pick-city="${c}">${c}</button>`)
      .join("");

    const groupsHtml = state.citiesData.groups
      .map((g) => {
        const provMatch = q && g.province.includes(q);
        const matchedCities = q
          ? (provMatch ? g.cities : g.cities.filter((c) => c.includes(q)))
          : g.cities;
        if (!matchedCities.length) return "";
        return `
          <div class="city-group">
            <div class="city-group-prov">${g.province}</div>
            <div class="city-tags">
              ${matchedCities.map((c) => `<button type="button" class="city-tag ${c === state.city ? "active" : ""}" data-pick-city="${c}">${c}</button>`).join("")}
            </div>
          </div>
        `;
      })
      .filter(Boolean)
      .join("");

    $("cityGroupsContainer").innerHTML = groupsHtml || `<div style="padding:28px;text-align:center;color:var(--ink-muted)">未找到匹配“${q}”的城市</div>`;

    $("cityModalBody").querySelectorAll("[data-pick-city]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = btn.dataset.pickCity;
        closeCityModal();
        loadCity(chosen);
      });
    });
  }

  function openDiscountModal(brandId) {
    const brand = state.payload?.brands?.find((b) => b.id === brandId);
    if (!brand) return;
    state.editingBrandId = brandId;

    const gradeLabel = GRADE_META.find((g) => g.key === state.grade)?.name || `${state.grade}#`;
    const currDisc = getEffectiveBrandDiscount(brand);

    $("discountModalTitle").textContent = `自定义 ${brand.short}（${gradeLabel}）优惠`;
    $("discountModalDesc").textContent = `参考常见直降约 ¥${fmt(brand.discounts[state.grade])}/L，你可按常去油站的实际立减额微调并永久保存。`;
    $("customDiscountRange").value = currDisc.toFixed(2);
    updateDiscountModalPreview();

    const modal = $("discountModal");
    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");
  }

  function updateDiscountModalPreview() {
    const disc = Number($("customDiscountRange").value) || 0;
    const guide = getGuidePrice();
    const preview = Math.max(1, guide - disc);
    $("customDiscountVal").textContent = `-¥${fmt(disc)} / L`;
    $("customDiscountPreview").textContent = `¥${fmt(preview)} / L`;
  }

  function closeDiscountModal() {
    const modal = $("discountModal");
    modal.hidden = true;
    modal.setAttribute("aria-hidden", "true");
    state.editingBrandId = null;
  }

  // =========================================================================
  // Event Binding
  // =========================================================================
  function bindEvents() {
    // City modal
    $("cityTrigger").addEventListener("click", openCityModal);
    $("closeCityModal").addEventListener("click", closeCityModal);
    $("cityModal").addEventListener("click", (e) => {
      if (e.target === $("cityModal")) closeCityModal();
    });
    $("citySearchInput").addEventListener("input", (e) => {
      renderCityModalList(e.target.value);
    });

    // Manual refresh (delegates to active module if modules.js is active)
    $("refreshBtn").addEventListener("click", async () => {
      const btn = $("refreshBtn");
      btn.classList.add("spinning");
      try {
        const activeMod = window.AppShell?.getActiveModule?.() || "oil";
        const res = await fetch(`${API_BASE}/refresh?scope=${encodeURIComponent(activeMod)}`, { method: "POST" });
        const body = await res.json();
        if (activeMod === "oil") {
          await loadCity(state.city, true);
        } else if (window.AppShell?.refreshModule) {
          await window.AppShell.refreshModule(activeMod);
        }
        showToast(body.message || "实时数据已同步");
      } catch {
        showToast("刷新失败，请稍后重试");
      } finally {
        setTimeout(() => btn.classList.remove("spinning"), 500);
      }
    });

    // Price source toggle (Brand vs Guide)
    document.querySelectorAll("[data-price-source]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.priceSource = btn.dataset.priceSource;
        state.customPriceOverride = null;
        syncPriceSourceButtons();
        renderCalculatorHeader();
        recalculateAll();
      });
    });

    // Manual unit price override
    $("customUnitPrice").addEventListener("input", (e) => {
      const v = Number(e.target.value);
      if (Number.isFinite(v) && v >= 1 && v <= 30) {
        state.priceSource = "custom";
        state.customPriceOverride = v;
        syncPriceSourceButtons();
        renderCalculatorHeader();
        recalculateAll();
      }
    });

    // Calculator tabs
    document.querySelectorAll("[data-calc-tab]").forEach((tab) => {
      tab.addEventListener("click", () => {
        state.calcTab = tab.dataset.calcTab;
        document.querySelectorAll("[data-calc-tab]").forEach((t) => {
          const active = t.dataset.calcTab === state.calcTab;
          t.classList.toggle("active", active);
          t.setAttribute("aria-selected", String(active));
        });
        document.querySelectorAll(".calc-pane").forEach((p) => {
          p.classList.toggle("active", p.id === `pane-${state.calcTab}`);
        });
        recalculateAll();
      });
    });

    // Money -> Liter controls
    $("moneyInput").addEventListener("input", () => {
      $("moneyPresets").querySelectorAll(".chip").forEach((c) => {
        c.classList.toggle("active", Number(c.dataset.money) === Number($("moneyInput").value));
      });
      recalculateMoneyToLiter();
    });

    $("moneyPresets").querySelectorAll(".chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        $("moneyInput").value = chip.dataset.money;
        $("moneyPresets").querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
        chip.classList.add("active");
        recalculateMoneyToLiter();
      });
    });

    $("fillTankByMoneyBtn").addEventListener("click", () => {
      const fullCost = Math.round(state.tankSize * getActiveCalcPrice());
      $("moneyInput").value = fullCost;
      $("moneyPresets").querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
      recalculateMoneyToLiter();
      showToast(`已按 ${state.tankSize}L 满箱填入 ¥${fullCost}`);
    });

    $("couponPresets").querySelectorAll(".chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        $("couponInput").value = chip.dataset.coupon;
        $("couponPresets").querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
        chip.classList.add("active");
        recalculateMoneyToLiter();
      });
    });

    $("couponInput").addEventListener("input", () => {
      $("couponPresets").querySelectorAll(".chip").forEach((c) => {
        c.classList.toggle("active", Number(c.dataset.coupon) === Number($("couponInput").value));
      });
      recalculateMoneyToLiter();
    });

    $("tankSizeSelect").value = String(state.tankSize);
    $("tankSizeSelect").addEventListener("change", (e) => {
      state.tankSize = Number(e.target.value) || 50;
      localStorage.setItem(STORAGE_KEYS.tankSize, String(state.tankSize));
      renderGradeCards();
      renderForecast();
      renderBrands();
      recalculateAll();
    });

    // Liter -> Money controls
    $("literInput").addEventListener("input", () => {
      $("literPresets").querySelectorAll(".chip").forEach((c) => {
        c.classList.toggle("active", Number(c.dataset.liter) === Number($("literInput").value));
      });
      recalculateLiterToMoney();
    });

    $("literPresets").querySelectorAll(".chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        $("literInput").value = chip.dataset.liter;
        $("literPresets").querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
        chip.classList.add("active");
        recalculateLiterToMoney();
      });
    });

    $("remainSlider").addEventListener("input", (e) => {
      const pct = Number(e.target.value);
      $("remainPctDisplay").textContent = `${pct}%`;
      const needLiters = Math.max(1, Math.round(state.tankSize * (1 - pct / 100)));
      $("applyRemainBtn").textContent = `套用 ${needLiters}L`;
    });

    $("applyRemainBtn").addEventListener("click", () => {
      const pct = Number($("remainSlider").value);
      const needLiters = Math.max(1, Math.round(state.tankSize * (1 - pct / 100)));
      $("literInput").value = needLiters;
      $("literPresets").querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
      recalculateLiterToMoney();
    });

    // Trip & AA controls
    $("tripKmInput").addEventListener("input", recalculateTrip);
    $("roundTripCheck").addEventListener("change", recalculateTrip);
    $("mpgInput").value = String(state.mpg);
    $("mpgInput").addEventListener("input", () => {
      const v = Number($("mpgInput").value);
      if (v > 0) {
        state.mpg = v;
        localStorage.setItem(STORAGE_KEYS.mpg, String(v));
      }
      $("mpgPresets").querySelectorAll(".mini-chip").forEach((c) => {
        c.classList.toggle("active", Number(c.dataset.mpg) === v);
      });
      recalculateAll();
    });

    $("mpgPresets").querySelectorAll(".mini-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        $("mpgInput").value = chip.dataset.mpg;
        state.mpg = Number(chip.dataset.mpg);
        localStorage.setItem(STORAGE_KEYS.mpg, String(state.mpg));
        $("mpgPresets").querySelectorAll(".mini-chip").forEach((c) => c.classList.remove("active"));
        chip.classList.add("active");
        recalculateAll();
      });
    });

    $("aaMinus").addEventListener("click", () => {
      state.aaPeople = Math.max(1, state.aaPeople - 1);
      $("aaPeople").textContent = `${state.aaPeople} 人`;
      recalculateTrip();
    });

    $("aaPlus").addEventListener("click", () => {
      state.aaPeople = Math.min(7, state.aaPeople + 1);
      $("aaPeople").textContent = `${state.aaPeople} 人`;
      recalculateTrip();
    });

    // Brand filters & sort & discount toggle
    $("showDiscountToggle").addEventListener("change", (e) => {
      state.showDiscount = e.target.checked;
      renderBrands();
      renderCalculatorHeader();
      recalculateAll();
    });

    $("brandFilters").querySelectorAll(".filter-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        state.brandCategory = pill.dataset.cat;
        $("brandFilters").querySelectorAll(".filter-pill").forEach((p) => p.classList.remove("active"));
        pill.classList.add("active");
        renderBrands();
      });
    });

    $("brandSortSelect").addEventListener("change", (e) => {
      state.brandSort = e.target.value;
      renderBrands();
    });

    // Ranking view toggle
    $("rankFilterGroup").querySelectorAll("[data-rank-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.rankView = btn.dataset.rankView;
        $("rankFilterGroup").querySelectorAll("[data-rank-view]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        renderNationalRanking();
      });
    });

    // Custom discount modal
    $("closeDiscountModal").addEventListener("click", closeDiscountModal);
    $("discountModal").addEventListener("click", (e) => {
      if (e.target === $("discountModal")) closeDiscountModal();
    });
    $("customDiscountRange").addEventListener("input", updateDiscountModalPreview);

    $("saveDiscountBtn").addEventListener("click", () => {
      if (!state.editingBrandId) return;
      const val = Number(Number($("customDiscountRange").value).toFixed(2));
      state.customDiscounts[getBrandDiscountKey(state.editingBrandId)] = val;
      saveJsonStorage(STORAGE_KEYS.customDiscounts, state.customDiscounts);
      state.selectedBrandId = state.editingBrandId;
      state.priceSource = "brand";
      state.showDiscount = true;
      $("showDiscountToggle").checked = true;
      closeDiscountModal();
      syncPriceSourceButtons();
      renderBrands();
      renderCalculatorHeader();
      recalculateAll();
      showToast(`已保存自定义优惠 -¥${fmt(val)}/L`);
    });

    $("resetDiscountBtn").addEventListener("click", () => {
      if (!state.editingBrandId) return;
      delete state.customDiscounts[getBrandDiscountKey(state.editingBrandId)];
      saveJsonStorage(STORAGE_KEYS.customDiscounts, state.customDiscounts);
      closeDiscountModal();
      renderBrands();
      renderCalculatorHeader();
      recalculateAll();
      showToast("已恢复系统参考优惠");
    });

    // Keyboard ESC to close modals
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeCityModal();
        closeDiscountModal();
      }
    });
  }

  // Expose minimal shared helpers for modules.js & life_memo.js
  window.AppShell = {
    API_BASE,
    showToast,
    fmt,
    getActiveModule: () => window.__activeModule || "oil",
    getCurrentCity: () => state.city || "济南",
    getLatestOil: () => state.payload,
    reloadOilPrefs: () => {
      state.city = localStorage.getItem(STORAGE_KEYS.city) || "济南";
      state.grade = localStorage.getItem(STORAGE_KEYS.grade) || "92";
      state.selectedBrandId = localStorage.getItem(STORAGE_KEYS.brand) || "shell";
      state.tankSize = Number(localStorage.getItem(STORAGE_KEYS.tankSize)) || 50;
      state.mpg = Number(localStorage.getItem(STORAGE_KEYS.mpg)) || 7.5;
      state.customDiscounts = loadJsonStorage(STORAGE_KEYS.customDiscounts, {});
      loadCity(state.city, true);
    },
    refreshModule: null,
  };

  // Boot
  bindEvents();
  loadCity(state.city, true);
})();
