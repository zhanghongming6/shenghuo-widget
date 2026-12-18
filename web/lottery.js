/* ==========================================================================
   生活晴雨表 · 双色球 / 超级大乐透实时开奖 + 历史查询 + 智能对奖 + 刮刮乐大厅
   ========================================================================== */
(() => {
  "use strict";

  const API_BASE = window.AppShell?.API_BASE || "./api";
  const showToast = window.AppShell?.showToast || (() => {});
  const PICKS_KEY = "life_hub_lottery_picks_v1";

  const state = {
    mounted: false,
    subTab: "draws", // draws | scratch
    data: null,
    loading: false,
    cdTimer: null,
    pollTimer: null,
    scratchInstance: null,
    // Hero detail toggles
    openPrizes: { ssq: false, dlt: false },
    // Checker
    checkGame: "ssq",
    selFront: [],
    selBack: [],
    checkOutput: null,
    savedPicks: [],
    // Analytics game
    statGame: "ssq",
    // History query
    histGame: "ssq",
    histPage: 1,
    histIssue: "",
    histDate: "",
    histData: null,
    histLoading: false,
    expandedIssue: null,
  };

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function loadSavedPicks() {
    try {
      const arr = JSON.parse(localStorage.getItem(PICKS_KEY) || "[]");
      return Array.isArray(arr) ? arr.slice(0, 20) : [];
    } catch {
      return [];
    }
  }

  function saveSavedPicks() {
    try {
      localStorage.setItem(PICKS_KEY, JSON.stringify(state.savedPicks.slice(0, 20)));
      window.AppSync?.schedulePush();
    } catch {}
  }

  // Official Prize Evaluators (SSQ & DLT exact rules)
  function evalSSQ(myRed, myBlue, draw) {
    const rSet = new Set(draw.red || []);
    const bSet = new Set(draw.blue || []);
    const rHit = myRed.filter((n) => rSet.has(n)).length;
    const bHit = myBlue.filter((n) => bSet.has(n)).length;
    if (rHit === 6 && bHit === 1) return { level: "一等奖", prize: 5000000, label: "浮动(约500万~1000万)", rHit, bHit };
    if (rHit === 6 && bHit === 0) return { level: "二等奖", prize: 200000, label: "浮动(约15万~30万)", rHit, bHit };
    if (rHit === 5 && bHit === 1) return { level: "三等奖", prize: 3000, label: "¥3,000", rHit, bHit };
    if ((rHit === 5 && bHit === 0) || (rHit === 4 && bHit === 1)) return { level: "四等奖", prize: 200, label: "¥200", rHit, bHit };
    if ((rHit === 4 && bHit === 0) || (rHit === 3 && bHit === 1)) return { level: "五等奖", prize: 10, label: "¥10", rHit, bHit };
    if (bHit === 1) return { level: "六等奖", prize: 5, label: "¥5", rHit, bHit };
    return { level: "未中奖", prize: 0, label: "¥0", rHit, bHit };
  }

  function evalDLT(myFront, myBack, draw) {
    const fSet = new Set(draw.front || []);
    const bSet = new Set(draw.back || []);
    const fHit = myFront.filter((n) => fSet.has(n)).length;
    const bHit = myBack.filter((n) => bSet.has(n)).length;
    if (fHit === 5 && bHit === 2) return { level: "一等奖", prize: 7000000, label: "浮动(最高1000万)", rHit: fHit, bHit };
    if (fHit === 5 && bHit === 1) return { level: "二等奖", prize: 120000, label: "浮动(约10万+)", rHit: fHit, bHit };
    if (fHit === 5 && bHit === 0) return { level: "三等奖", prize: 10000, label: "¥10,000", rHit: fHit, bHit };
    if (fHit === 4 && bHit === 2) return { level: "四等奖", prize: 3000, label: "¥3,000", rHit: fHit, bHit };
    if (fHit === 4 && bHit === 1) return { level: "五等奖", prize: 300, label: "¥300", rHit: fHit, bHit };
    if (fHit === 3 && bHit === 2) return { level: "六等奖", prize: 200, label: "¥200", rHit: fHit, bHit };
    if (fHit === 4 && bHit === 0) return { level: "七等奖", prize: 100, label: "¥100", rHit: fHit, bHit };
    if ((fHit === 3 && bHit === 1) || (fHit === 2 && bHit === 2)) return { level: "八等奖", prize: 15, label: "¥15", rHit: fHit, bHit };
    if ((fHit === 3 && bHit === 0) || (fHit === 2 && bHit === 1) || (fHit === 1 && bHit === 2) || (fHit === 0 && bHit === 2)) {
      return { level: "九等奖", prize: 5, label: "¥5", rHit: fHit, bHit };
    }
    return { level: "未中奖", prize: 0, label: "¥0", rHit: fHit, bHit };
  }

  function evalDraw(game, front, back, draw) {
    return game === "dlt" ? evalDLT(front, back, draw) : evalSSQ(front, back, draw);
  }

  function fmtCountdown(targetIso) {
    if (!targetIso) return "--:--:--";
    const diff = new Date(targetIso).getTime() - Date.now();
    if (!Number.isFinite(diff) || diff <= 0) return "即将开奖";
    const s = Math.floor(diff / 1000);
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    const hms = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
    return d > 0 ? `${d}天 ${hms}` : hms;
  }

  function renderBalls(front, back, game, sm = false) {
    const fCls = game === "dlt" ? "is-front" : "is-red";
    const sz = sm ? "sm" : "";
    return `
      ${(front || []).map((n) => `<span class="lot-ball ${fCls} ${sz}">${esc(n)}</span>`).join("")}
      <span class="lot-ball-plus">+</span>
      ${(back || []).map((n) => `<span class="lot-ball is-blue ${sz}">${esc(n)}</span>`).join("")}
    `;
  }

  function getRoot() {
    return document.getElementById("lotteryModuleMount");
  }

  function renderHeroCard(game) {
    const info = state.data && state.data[game];
    const latest = info && info.latest;
    const next = info && info.nextDraw;
    const isDlt = game === "dlt";
    if (!latest) {
      return `<div class="lot-hero-card ${isDlt ? "is-dlt" : ""}"><div style="padding:32px 0;text-align:center;color:#94a3b8;">正在同步${isDlt ? "超级大乐透" : "双色球"}官方最新开奖数据…</div></div>`;
    }
    const openPr = state.openPrizes[game];
    return `
      <div class="lot-hero-card ${isDlt ? "is-dlt" : ""}">
        <div class="lot-hero-top">
          <div>
            <div class="lot-game-name">
              <span>${isDlt ? "🏆 超级大乐透" : "🔴 双色球"}</span>
              <span class="lot-org-badge">${esc(info.org)}</span>
            </div>
            <div class="lot-issue-line">第 <b>${esc(latest.issue)}</b> 期 · ${esc(latest.date)} ${esc(latest.weekday || "")} · 和值 ${latest.sum} · 奇偶 ${esc(latest.oddEven)}</div>
          </div>
          <div class="lot-countdown-box">
            <div class="lot-cd-lb">${next && next.isToday ? "🔥 今晚开奖" : "距下期开奖"}</div>
            <div class="lot-cd-val" data-lot-cd="${game}">${fmtCountdown(next && next.targetIso)}</div>
          </div>
        </div>

        <div class="lot-balls-row">${renderBalls(latest.front, latest.back, game, false)}</div>

        <div class="lot-kpi-strip">
          <div class="lot-kpi-box">
            <div class="lot-kpi-lb">奖池滚存</div>
            <div class="lot-kpi-vl is-pool">${esc(latest.poolLabel)}</div>
          </div>
          <div class="lot-kpi-box">
            <div class="lot-kpi-lb">一等奖 (${esc(latest.firstCount)}注)</div>
            <div class="lot-kpi-vl">${latest.firstAmount && latest.firstAmount !== "--" ? `¥${esc(latest.firstAmount)}` : "--"}</div>
          </div>
          <div class="lot-kpi-box">
            <div class="lot-kpi-lb">本期全国销量</div>
            <div class="lot-kpi-vl">${esc(latest.salesLabel)}</div>
          </div>
        </div>

        ${latest.content ? `<div class="lot-content-note">📍 一等奖中出地：${esc(latest.content)}</div>` : ""}

        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <span style="font-size:11.5px;color:#64748b;">${esc(next ? next.scheduleLabel : "")}</span>
          <button type="button" class="lot-prize-toggle" data-lot-toggle-prize="${game}">
            ${openPr ? "收起奖级明细 ▲" : "展开本期奖级明细 ▼"}
          </button>
        </div>

        ${openPr && latest.prizes && latest.prizes.length ? `
          <table class="lot-prize-table">
            <thead><tr><th>奖级</th><th style="text-align:right">中奖注数</th><th style="text-align:right">单注奖金 (元)</th></tr></thead>
            <tbody>
              ${latest.prizes.map((p) => `
                <tr>
                  <td>${esc(p.level)}</td>
                  <td class="num">${esc(p.count)}</td>
                  <td class="num" style="color:#b91c1c;">${esc(p.amount)}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        ` : ""}
      </div>
    `;
  }

  function renderCheckerCard() {
    const isDlt = state.checkGame === "dlt";
    const fMax = isDlt ? 35 : 33;
    const bMax = isDlt ? 12 : 16;
    const fNeed = isDlt ? 5 : 6;
    const bNeed = isDlt ? 2 : 1;

    const frontBtns = Array.from({ length: fMax }, (_, i) => {
      const code = String(i + 1).padStart(2, "0");
      const sel = state.selFront.includes(code);
      return `<button type="button" class="lot-pick-ball ${sel ? "selected" : ""}" data-lot-pick-f="${code}">${code}</button>`;
    }).join("");

    const backBtns = Array.from({ length: bMax }, (_, i) => {
      const code = String(i + 1).padStart(2, "0");
      const sel = state.selBack.includes(code);
      return `<button type="button" class="lot-pick-ball is-blue-pool ${sel ? "selected" : ""}" data-lot-pick-b="${code}">${code}</button>`;
    }).join("");

    // Render saved picks auto-checked against latest draw
    const savedHtml = state.savedPicks.length ? `
      <div style="margin-top:12px;">
        <div class="lot-pick-zone-lb"><span>📌 我的守号（自动核对最新开奖）</span><span>${state.savedPicks.length} 组</span></div>
        <div class="lot-saved-list">
          ${state.savedPicks.map((p, idx) => {
            const latest = state.data && state.data[p.game] && state.data[p.game].latest;
            const res = latest ? evalDraw(p.game, p.front, p.back, latest) : null;
            return `
              <div class="lot-saved-row">
                <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                  <span style="font-weight:800;color:${p.game === "dlt" ? "#1d4ed8" : "#b91c1c"};">${p.game === "dlt" ? "大乐透" : "双色球"}</span>
                  ${renderBalls(p.front, p.back, p.game, true)}
                </div>
                <div style="display:flex;align-items:center;gap:6px;">
                  ${res ? `<span style="font-weight:800;color:${res.prize > 0 ? "#d97706" : "#64748b"};">${res.prize > 0 ? `🎉 ${res.level} ${res.label}` : `最新期未中(${res.rHit}+${res.bHit})`}</span>` : ""}
                  <button type="button" class="lot-act-btn" data-lot-load-pick="${idx}" style="padding:3px 7px;">查30期</button>
                  <button type="button" class="lot-act-btn" data-lot-del-pick="${idx}" style="padding:3px 7px;">✕</button>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </div>
    ` : "";

    return `
      <div class="lot-card">
        <div class="lot-card-head">
          <div>
            <div class="lot-card-title">🎯 智能对奖器 & 幸运选号</div>
            <div class="lot-card-sub">选号一键核对最新开奖 + 回测近30期历史累计中奖</div>
          </div>
          <div class="sg-mini-tabs">
            <button type="button" class="sg-mini-tab ${!isDlt ? "active" : ""}" data-lot-ckgame="ssq">双色球</button>
            <button type="button" class="sg-mini-tab ${isDlt ? "active" : ""}" data-lot-ckgame="dlt">大乐透</button>
          </div>
        </div>

        <div class="lot-pick-zone-lb">
          <span>${isDlt ? "前区红球 (选 5 个)" : "红球区 (选 6 个)"}</span>
          <span>已选 ${state.selFront.length} / ${fNeed}</span>
        </div>
        <div class="lot-ball-grid">${frontBtns}</div>

        <div class="lot-pick-zone-lb">
          <span>${isDlt ? "后区蓝球 (选 2 个)" : "蓝球区 (选 1 个)"}</span>
          <span>已选 ${state.selBack.length} / ${bNeed}</span>
        </div>
        <div class="lot-ball-grid">${backBtns}</div>

        <div class="lot-checker-actions">
          <button type="button" class="lot-act-btn primary" data-lot-act="check-now">🔍 立即对奖(最新+近30期)</button>
          <button type="button" class="lot-act-btn" data-lot-act="rand-pick">🎲 机选一注</button>
          <button type="button" class="lot-act-btn" data-lot-act="hot-pick">🔥 热号机选</button>
          <button type="button" class="lot-act-btn" data-lot-act="cold-pick">❄️ 冷号机选</button>
          <button type="button" class="lot-act-btn" data-lot-act="save-pick">📌 存入守号</button>
          <button type="button" class="lot-act-btn" data-lot-act="clear-pick">清空</button>
        </div>

        ${state.checkOutput ? `
          <div class="lot-check-result ${state.checkOutput.anyHit ? "is-hit" : ""}">
            ${state.checkOutput.html}
          </div>
        ` : ""}

        ${savedHtml}
      </div>
    `;
  }

  function renderAnalyticsCard() {
    const g = state.statGame;
    const isDlt = g === "dlt";
    const info = state.data && state.data[g];
    const st = info && info.stats;
    if (!st || !st.frontHot) {
      return `<div class="lot-card"><div class="lot-card-title">📊 近30期冷热号走势分析</div><div style="padding:28px 0;text-align:center;color:#94a3b8;">正在计算冷热频次…</div></div>`;
    }
    return `
      <div class="lot-card">
        <div class="lot-card-head">
          <div>
            <div class="lot-card-title">📊 近${st.sampleSize}期冷热号走势</div>
            <div class="lot-card-sub">均和值 <b>${st.avgSum}</b> · 奇数占比 <b>${st.oddRatio}%</b></div>
          </div>
          <div class="sg-mini-tabs">
            <button type="button" class="sg-mini-tab ${!isDlt ? "active" : ""}" data-lot-stgame="ssq">双色球</button>
            <button type="button" class="sg-mini-tab ${isDlt ? "active" : ""}" data-lot-stgame="dlt">大乐透</button>
          </div>
        </div>

        <div class="lot-hc-group">
          <div class="lot-hc-title">🔥 ${isDlt ? "前区" : "红球"}高频热号 TOP 8</div>
          <div class="lot-hc-chips">
            ${st.frontHot.map((x) => `<span class="lot-hc-chip"><span class="lot-ball ${isDlt ? "is-front" : "is-red"} sm">${x.ball}</span><span>${x.count}次</span></span>`).join("")}
          </div>
        </div>

        <div class="lot-hc-group">
          <div class="lot-hc-title">❄️ ${isDlt ? "前区" : "红球"}低频冷号 / 长遗漏</div>
          <div class="lot-hc-chips">
            ${st.frontCold.map((x) => `<span class="lot-hc-chip"><span class="lot-ball ${isDlt ? "is-front" : "is-red"} sm" style="opacity:.82;">${x.ball}</span><span>${x.count}次·遗漏${x.miss}期</span></span>`).join("")}
          </div>
        </div>

        <div class="lot-hc-group">
          <div class="lot-hc-title">🔵 ${isDlt ? "后区" : "蓝球"}热门号码</div>
          <div class="lot-hc-chips">
            ${st.backHot.map((x) => `<span class="lot-hc-chip"><span class="lot-ball is-blue sm">${x.ball}</span><span>${x.count}次</span></span>`).join("")}
          </div>
        </div>

        <div class="lot-hc-group" style="margin-bottom:0;">
          <div class="lot-hc-title">🧊 ${isDlt ? "后区" : "蓝球"}冷门遗漏</div>
          <div class="lot-hc-chips">
            ${st.backCold.map((x) => `<span class="lot-hc-chip"><span class="lot-ball is-blue sm" style="opacity:.78;">${x.ball}</span><span>${x.count}次·遗漏${x.miss}期</span></span>`).join("")}
          </div>
        </div>
      </div>
    `;
  }

  function renderHistoryCard() {
    const g = state.histGame;
    const isDlt = g === "dlt";
    const items = (state.histData && state.histData.items) || (state.data && state.data[g] && state.data[g].history) || [];
    const total = (state.histData && state.histData.total) || (state.data && state.data[g] && state.data[g].total) || items.length;

    return `
      <div class="lot-card">
        <div class="lot-hist-toolbar">
          <div>
            <div class="lot-card-title">📜 历史开奖记录查询</div>
            <div class="lot-card-sub">点击任意一期展开详细奖级分配 · 支持按期号/日期精准查询</div>
          </div>
          <div class="lot-search-form">
            <div class="sg-mini-tabs">
              <button type="button" class="sg-mini-tab ${!isDlt ? "active" : ""}" data-lot-hgame="ssq">双色球</button>
              <button type="button" class="sg-mini-tab ${isDlt ? "active" : ""}" data-lot-hgame="dlt">大乐透</button>
            </div>
            <input type="text" class="lot-input" id="lotHistIssueInput" placeholder="搜期号(如 2026142)" value="${esc(state.histIssue)}" style="width:142px;" />
            <input type="date" class="lot-input" id="lotHistDateInput" value="${esc(state.histDate)}" />
            <button type="button" class="lot-act-btn primary" data-lot-act="hist-search">查询</button>
            ${(state.histIssue || state.histDate) ? `<button type="button" class="lot-act-btn" data-lot-act="hist-reset">重置</button>` : ""}
          </div>
        </div>

        <div class="lot-hist-table-wrap">
          <table class="lot-hist-table">
            <thead>
              <tr>
                <th>期号</th>
                <th>开奖日期</th>
                <th>开奖号码</th>
                <th>和值 / 奇偶</th>
                <th>一等奖</th>
                <th>奖池滚存</th>
              </tr>
            </thead>
            <tbody>
              ${state.histLoading ? `<tr><td colspan="6" style="text-align:center;padding:24px;color:#94a3b8;">正在查询历史开奖数据…</td></tr>` : (
                !items.length ? `<tr><td colspan="6" style="text-align:center;padding:24px;color:#94a3b8;">未找到匹配的历史开奖记录</td></tr>` :
                items.map((d) => {
                  const expKey = `${g}:${d.issue}`;
                  const isExp = state.expandedIssue === expKey;
                  return `
                    <tr class="lot-hist-row" data-lot-exp="${esc(expKey)}">
                      <td><b>${esc(d.issue)}</b></td>
                      <td>${esc(d.date)} <span style="color:#94a3b8;">${esc(d.weekday || "")}</span></td>
                      <td><div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">${renderBalls(d.front, d.back, g, true)}</div></td>
                      <td>${d.sum} / ${esc(d.oddEven)}</td>
                      <td>${esc(d.firstCount)}注${d.firstAmount && d.firstAmount !== "--" ? ` · <span style="color:#b91c1c;">¥${esc(d.firstAmount)}</span>` : ""}</td>
                      <td style="font-weight:700;color:#d97706;">${esc(d.poolLabel)}</td>
                    </tr>
                    ${isExp ? `
                      <tr class="lot-hist-detail-row">
                        <td colspan="6">
                          <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
                            <span><b>第 ${esc(d.issue)} 期</b> · 本期销量：${esc(d.salesLabel)} · 奖池：${esc(d.poolLabel)}</span>
                            ${d.content ? `<span style="color:#b45309;">📍 ${esc(d.content)}</span>` : ""}
                          </div>
                          ${d.prizes && d.prizes.length ? `
                            <table class="lot-prize-table" style="margin-top:0;background:#fff;border-radius:8px;">
                              <thead><tr><th>奖级</th><th style="text-align:right">中奖注数</th><th style="text-align:right">单注奖金 (元)</th></tr></thead>
                              <tbody>
                                ${d.prizes.map((p) => `<tr><td>${esc(p.level)}</td><td class="num">${esc(p.count)}</td><td class="num" style="color:#b91c1c;">${esc(p.amount)}</td></tr>`).join("")}
                              </tbody>
                            </table>
                          ` : `<div style="color:#94a3b8;">暂无详细奖级数据</div>`}
                        </td>
                      </tr>
                    ` : ""}
                  `;
                }).join("")
              )}
            </tbody>
          </table>
        </div>

        <div class="lot-pager">
          <span>共 ${total} 条记录 · 第 ${state.histPage} 页</span>
          <div style="display:flex;gap:6px;">
            <button type="button" class="lot-act-btn" data-lot-act="hist-prev" ${state.histPage <= 1 ? "disabled" : ""}>← 上一页</button>
            <button type="button" class="lot-act-btn" data-lot-act="hist-next" ${items.length < 15 ? "disabled" : ""}>下一页 →</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderAll() {
    const root = getRoot();
    if (!root) return;

    root.innerHTML = `
      <div class="lot-subnav">
        <div class="lot-mode-pills">
          <button type="button" class="lot-mode-btn ${state.subTab === "draws" ? "active" : ""}" data-lot-tab="draws">🎱 双色球 / 大乐透实时开奖</button>
          <button type="button" class="lot-mode-btn ${state.subTab === "scratch" ? "active" : ""}" data-lot-tab="scratch">🎟️ 1:1 真实刮刮乐（10款含幸运7）</button>
        </div>
        <div class="lot-meta-right">
          <span>${state.data ? `官方同步：${esc((state.data.updatedAt || "").slice(5, 19))}` : "正在同步官方开奖源…"}</span>
          <button type="button" class="lot-act-btn" data-lot-act="refresh">🔄 刷新开奖</button>
        </div>
      </div>

      <div id="lotPaneDraws" ${state.subTab === "draws" ? "" : "hidden"}>
        <div class="tk-bar"><strong>我的彩票</strong><button class="lot-act-btn" data-ticket="scan"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h4l2-3h6l2 3h4v14H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0"/></svg>拍照录入</button><button class="lot-act-btn" data-ticket="rule"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18l6-7 4 3 8-10m-7 0h7v7"/></svg>规则选号</button><button class="lot-act-btn" data-ticket="book"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h14v18l-4-2-3 2-3-2-4 2z M8 8h8M8 13h6"/></svg>购买记录</button></div>
        <div class="lot-hero-grid">
          ${renderHeroCard("ssq")}
          ${renderHeroCard("dlt")}
        </div>

        <div class="lot-scratch-banner">
          <div>
            <div class="lot-sb-title">🎟️ 手痒了？10 款 1:1 真票正反面免费畅刮！</div>
            <div class="lot-sb-sub">喜相逢(10/20/30元) · 7乐无穷宝石/紫钻 · 幸运大7草坪20元 · 好运十倍 · 十倍幸运 · 发奖金 · 2026丙午马50元 · 支持3D翻看官方背面</div>
          </div>
          <button type="button" class="lot-sb-btn" data-lot-tab="scratch">🪙 马上刮一张 →</button>
        </div>

        <div class="lot-tools-grid">
          ${renderCheckerCard()}
          ${renderAnalyticsCard()}
        </div>

        ${renderHistoryCard()}
      </div>

      <div id="lotPaneScratch" ${state.subTab === "scratch" ? "" : "hidden"}>
        <div id="lotScratchMount"></div>
      </div>
    `;

    if (state.subTab === "scratch") {
      mountScratchIfNeeded();
    }
  }

  function mountScratchIfNeeded() {
    const target = document.getElementById("lotScratchMount");
    if (!target || !window.ScratchGame) return;
    state.scratchInstance = window.ScratchGame.mount(target, { standalone: false });
  }

  function tickCountdowns() {
    if (!state.data) return;
    ["ssq", "dlt"].forEach((g) => {
      const el = document.querySelector(`[data-lot-cd="${g}"]`);
      const next = state.data[g] && state.data[g].nextDraw;
      if (el && next) el.textContent = fmtCountdown(next.targetIso);
    });
  }

  async function loadLottery(force = false, silent = false) {
    if (state.loading) return;
    state.loading = true;
    try {
      const res = await fetch(`${API_BASE}/lottery${force ? "?force=1" : ""}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.data = await res.json();
      if (!state.histData) {
        const g = state.histGame;
        state.histData = {
          game: g,
          page: 1,
          total: state.data[g]?.total || 0,
          items: state.data[g]?.history || [],
        };
      }
      if (state.subTab === "draws") renderAll();
      if (force && !silent) showToast("🎱 双色球与大乐透最新开奖已同步");
    } catch (err) {
      console.error(err);
      if (!silent) showToast("开奖数据拉取失败，请稍后重试");
    } finally {
      state.loading = false;
    }
  }

  async function loadHistory() {
    state.histLoading = true;
    renderAll();
    try {
      const qs = new URLSearchParams({
        game: state.histGame,
        page: String(state.histPage),
        size: "20",
        issue: state.histIssue,
        date: state.histDate,
      });
      const res = await fetch(`${API_BASE}/lottery/history?${qs.toString()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.histData = await res.json();
    } catch (err) {
      console.error(err);
      showToast("历史查询失败，已展示缓存记录");
    } finally {
      state.histLoading = false;
      renderAll();
    }
  }

  function randomPick(mode = "random") {
    const isDlt = state.checkGame === "dlt";
    const fMax = isDlt ? 35 : 33;
    const bMax = isDlt ? 12 : 16;
    const fNeed = isDlt ? 5 : 6;
    const bNeed = isDlt ? 2 : 1;

    const st = state.data && state.data[state.checkGame] && state.data[state.checkGame].stats;
    const pickFrom = (pool, n) => {
      const a = pool.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a.slice(0, n).sort();
    };

    if (mode === "hot" && st && st.frontHot) {
      const fPool = st.frontHot.map((x) => x.ball);
      const bPool = st.backHot.map((x) => x.ball);
      state.selFront = pickFrom(fPool, Math.min(fNeed, fPool.length));
      state.selBack = pickFrom(bPool, Math.min(bNeed, bPool.length));
    } else if (mode === "cold" && st && st.frontCold) {
      const fPool = st.frontCold.map((x) => x.ball);
      const bPool = st.backCold.map((x) => x.ball);
      state.selFront = pickFrom(fPool, Math.min(fNeed, fPool.length));
      state.selBack = pickFrom(bPool, Math.min(bNeed, bPool.length));
    } else {
      const fPool = Array.from({ length: fMax }, (_, i) => String(i + 1).padStart(2, "0"));
      const bPool = Array.from({ length: bMax }, (_, i) => String(i + 1).padStart(2, "0"));
      state.selFront = pickFrom(fPool, fNeed);
      state.selBack = pickFrom(bPool, bNeed);
    }
    runCheck();
  }

  function runCheck() {
    const isDlt = state.checkGame === "dlt";
    const fNeed = isDlt ? 5 : 6;
    const bNeed = isDlt ? 2 : 1;
    if (state.selFront.length !== fNeed || state.selBack.length !== bNeed) {
      showToast(`请先选满 ${fNeed} 个${isDlt ? "前区" : "红球"} 和 ${bNeed} 个${isDlt ? "后区" : "蓝球"}`);
      return;
    }
    const info = state.data && state.data[state.checkGame];
    const hist = (info && info.history) || [];
    if (!hist.length) {
      showToast("开奖数据尚未加载完成");
      return;
    }
    const latest = hist[0];
    const latRes = evalDraw(state.checkGame, state.selFront, state.selBack, latest);

    let winCnt = 0;
    let totalWon = 0;
    const hitLines = [];
    hist.forEach((d) => {
      const r = evalDraw(state.checkGame, state.selFront, state.selBack, d);
      if (r.prize > 0) {
        winCnt++;
        totalWon += r.prize;
        hitLines.push(`第${d.issue}期(${r.level} ${r.label})`);
      }
    });
    const cost = hist.length * 2;
    state.checkOutput = {
      anyHit: latRes.prize > 0 || winCnt > 0,
      html: `
        <div><b>最新第 ${esc(latest.issue)} 期对奖：</b>${latRes.prize > 0 ? `<span style="color:#d97706;font-weight:900;">🎉 恭喜中得 ${latRes.level} (${latRes.label})！</span>` : `未中奖（命中 ${latRes.rHit}红 + ${latRes.bHit}蓝）`}</div>
        <div style="margin-top:4px;"><b>近 ${hist.length} 期守号回测（投入 ¥${cost}）：</b>共中奖 <b>${winCnt}</b> 次，预计累计奖金 <b style="color:#b91c1c;">¥${totalWon.toLocaleString()}</b>${hitLines.length ? `<div style="font-size:11.5px;color:#64748b;margin-top:2px;">中奖期次：${esc(hitLines.slice(0, 6).join("、"))}${hitLines.length > 6 ? "…" : ""}</div>` : ""}</div>
      `,
    };
    renderAll();
  }

  function bindEvents() {
    const root = getRoot();
    if (!root || root.dataset.bound === "1") return;
    root.dataset.bound = "1";

    root.addEventListener("click", (e) => {
      const ticket = e.target.closest("[data-ticket]");
      if (ticket) {
        window.TicketBook.open(ticket.dataset.ticket, {
          api: API_BASE, game: state.checkGame, data: () => state.data,
          front: state.selFront, back: state.selBack,
          use(game, front, back) {
            state.checkGame = game;
            state.selFront = front;
            state.selBack = back;
            runCheck();
            root.querySelector("[data-lot-ckgame]")?.scrollIntoView({ block: "center" });
          },
        });
        return;
      }
      const tabBtn = e.target.closest("[data-lot-tab]");
      if (tabBtn) {
        state.subTab = tabBtn.dataset.lotTab;
        renderAll();
        return;
      }

      const prizeBtn = e.target.closest("[data-lot-toggle-prize]");
      if (prizeBtn) {
        const g = prizeBtn.dataset.lotTogglePrize;
        state.openPrizes[g] = !state.openPrizes[g];
        renderAll();
        return;
      }

      const ckGame = e.target.closest("[data-lot-ckgame]");
      if (ckGame) {
        state.checkGame = ckGame.dataset.lotCkgame;
        state.selFront = [];
        state.selBack = [];
        state.checkOutput = null;
        renderAll();
        return;
      }

      const stGame = e.target.closest("[data-lot-stgame]");
      if (stGame) {
        state.statGame = stGame.dataset.lotStgame;
        renderAll();
        return;
      }

      const hGame = e.target.closest("[data-lot-hgame]");
      if (hGame) {
        state.histGame = hGame.dataset.lotHgame;
        state.histPage = 1;
        state.histIssue = "";
        state.histDate = "";
        state.expandedIssue = null;
        loadHistory();
        return;
      }

      const pf = e.target.closest("[data-lot-pick-f]");
      if (pf) {
        const code = pf.dataset.lotPickF;
        const limit = state.checkGame === "dlt" ? 5 : 6;
        if (state.selFront.includes(code)) {
          state.selFront = state.selFront.filter((x) => x !== code);
        } else {
          if (state.selFront.length >= limit) { showToast(`最多选择 ${limit} 个号码`); return; }
          state.selFront = [...state.selFront, code].sort();
        }
        renderAll();
        return;
      }

      const pb = e.target.closest("[data-lot-pick-b]");
      if (pb) {
        const code = pb.dataset.lotPickB;
        const limit = state.checkGame === "dlt" ? 2 : 1;
        if (state.selBack.includes(code)) {
          state.selBack = state.selBack.filter((x) => x !== code);
        } else {
          if (state.selBack.length >= limit) {
            if (limit === 1) state.selBack = [code];
            else { showToast(`最多选择 ${limit} 个号码`); return; }
          } else {
            state.selBack = [...state.selBack, code].sort();
          }
        }
        renderAll();
        return;
      }

      const loadPick = e.target.closest("[data-lot-load-pick]");
      if (loadPick) {
        const p = state.savedPicks[Number(loadPick.dataset.lotLoadPick)];
        if (p) {
          state.checkGame = p.game;
          state.selFront = p.front.slice();
          state.selBack = p.back.slice();
          runCheck();
        }
        return;
      }

      const delPick = e.target.closest("[data-lot-del-pick]");
      if (delPick) {
        state.savedPicks.splice(Number(delPick.dataset.lotDelPick), 1);
        saveSavedPicks();
        renderAll();
        return;
      }

      const expRow = e.target.closest("[data-lot-exp]");
      if (expRow) {
        const key = expRow.dataset.lotExp;
        state.expandedIssue = state.expandedIssue === key ? null : key;
        renderAll();
        return;
      }

      const actBtn = e.target.closest("[data-lot-act]");
      if (!actBtn) return;
      const act = actBtn.dataset.lotAct;
      if (act === "refresh") {
        loadLottery(true, false);
      } else if (act === "check-now") {
        runCheck();
      } else if (act === "rand-pick") {
        randomPick("random");
      } else if (act === "hot-pick") {
        randomPick("hot");
      } else if (act === "cold-pick") {
        randomPick("cold");
      } else if (act === "clear-pick") {
        state.selFront = [];
        state.selBack = [];
        state.checkOutput = null;
        renderAll();
      } else if (act === "save-pick") {
        const isDlt = state.checkGame === "dlt";
        const fNeed = isDlt ? 5 : 6;
        const bNeed = isDlt ? 2 : 1;
        if (state.selFront.length !== fNeed || state.selBack.length !== bNeed) {
          showToast(`请先选满 ${fNeed}+${bNeed} 个号码再保存`);
          return;
        }
        state.savedPicks.unshift({
          game: state.checkGame,
          front: state.selFront.slice(),
          back: state.selBack.slice(),
        });
        saveSavedPicks();
        showToast("📌 已存入我的守号，每次打开自动核对最新开奖！");
        renderAll();
      } else if (act === "hist-search") {
        state.histIssue = (document.getElementById("lotHistIssueInput")?.value || "").trim();
        state.histDate = (document.getElementById("lotHistDateInput")?.value || "").trim();
        state.histPage = 1;
        loadHistory();
      } else if (act === "hist-reset") {
        state.histIssue = "";
        state.histDate = "";
        state.histPage = 1;
        loadHistory();
      } else if (act === "hist-prev" && state.histPage > 1) {
        state.histPage -= 1;
        loadHistory();
      } else if (act === "hist-next") {
        state.histPage += 1;
        loadHistory();
      }
    });
  }

  function onEnter(opts = {}) {
    state.savedPicks = loadSavedPicks();
    if (opts && opts.subTab) state.subTab = opts.subTab;
    bindEvents();
    renderAll();
    loadLottery(false, true);
    clearInterval(state.cdTimer);
    state.cdTimer = setInterval(tickCountdowns, 1000);
    clearInterval(state.pollTimer);
    state.pollTimer = setInterval(() => {
      if (window.__activeModule === "lottery") loadLottery(false, true);
    }, 60000);
  }

  window.LotteryModule = {
    onEnter,
    reloadSavedPicks() {
      state.savedPicks = loadSavedPicks();
      if (window.__activeModule === "lottery" && state.subTab === "draws") renderAll();
    },
    refresh: () => loadLottery(true, false),
    openScratchTab: () => { state.subTab = "scratch"; renderAll(); },
  };

  // If user landed directly on #lottery / #scratch before this script executed
  if (window.__activeModule === "lottery") {
    const hash = (window.location.hash || "").replace(/^#/, "");
    onEnter({ subTab: hash === "scratch" ? "scratch" : undefined });
  }
})();
