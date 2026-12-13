(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const showToast = (...args) => window.AppShell?.showToast?.(...args);
  const fmt = (n, d = 2) => {
    const v = Number(n);
    return Number.isFinite(v) ? v.toFixed(d) : "--";
  };

  const FONT_SANS = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", system-ui, -apple-system, sans-serif';
  const FONT_NUM = '"SF Pro Display", "Segoe UI", "Roboto", "PingFang SC", "Microsoft YaHei", sans-serif';

  // State for active preview modal
  let activeShotType = null; // 'oil' | 'gold' | 'stocks' | 'holidays' | 'digest'
  let activeShotStyle = "auto"; // 'auto' | 'light' | 'dark'
  let activeBlob = null;
  let activeDataUrl = "";
  let activeFilename = "snapshot.png";
  let cachedDigestBundle = null;

  // =========================================================================
  // Theme Palette Resolver (Matches active CSS theme or Light/Dark override)
  // =========================================================================
  function getPalette(styleMode = "auto") {
    const htmlTheme = document.documentElement.getAttribute("data-theme") || "teal";
    const isDark = styleMode === "dark" || (styleMode === "auto" && htmlTheme === "dark");

    const accentByTheme = {
      teal: { primary: "#0F766E", primarySoft: "#CCFBF1", primaryDark: "#115E59" },
      ocean: { primary: "#1D4ED8", primarySoft: "#DBEAFE", primaryDark: "#1E40AF" },
      amber: { primary: "#B45309", primarySoft: "#FEF3C7", primaryDark: "#92400E" },
      crimson: { primary: "#BE123C", primarySoft: "#FFE4E6", primaryDark: "#9F1239" },
      violet: { primary: "#6D28D9", primarySoft: "#EDE9FE", primaryDark: "#5B21B6" },
      dark: { primary: "#2DD4BF", primarySoft: "rgba(45, 212, 191, 0.16)", primaryDark: "#14B8A6" },
    };
    const acc = accentByTheme[htmlTheme] || accentByTheme.teal;

    if (isDark) {
      return {
        isDark: true,
        bg: "#0B1117",
        card: "#131C26",
        cardTint: "#182330",
        border: "#253344",
        ink: "#F1F5F9",
        inkSub: "#CBD5E1",
        inkMuted: "#8B9CB0",
        primary: htmlTheme === "dark" ? "#2DD4BF" : acc.primary,
        primarySoft: "rgba(45, 212, 191, 0.15)",
        primaryText: htmlTheme === "dark" ? "#5EEAD4" : "#93C5FD",
        rise: "#F87171",
        riseBg: "rgba(248, 113, 113, 0.16)",
        drop: "#4ADE80",
        dropBg: "rgba(74, 222, 128, 0.15)",
        amber: "#FCD34D",
        amberBg: "rgba(251, 191, 36, 0.16)",
        gold: "#FBBF24",
        goldBg: "rgba(251, 191, 36, 0.14)",
        headerBg1: "#111B26",
        headerBg2: "#172536",
      };
    }

    return {
      isDark: false,
      bg: "#F3F5F8",
      card: "#FFFFFF",
      cardTint: "#F8FAFC",
      border: "#E2E8F0",
      ink: "#0F172A",
      inkSub: "#334155",
      inkMuted: "#64748B",
      primary: htmlTheme === "dark" ? "#0F766E" : acc.primary,
      primarySoft: htmlTheme === "dark" ? "#CCFBF1" : acc.primarySoft,
      primaryText: htmlTheme === "dark" ? "#0F766E" : acc.primary,
      rise: "#DC2626",
      riseBg: "#FEE2E2",
      drop: "#15803D",
      dropBg: "#DCFCE7",
      amber: "#B45309",
      amberBg: "#FEF3C7",
      gold: "#B45309",
      goldBg: "#FEF3C7",
      headerBg1: "#FFFFFF",
      headerBg2: "#F8FAFC",
    };
  }

  // =========================================================================
  // Canvas 2D Drawing Primitives
  // =========================================================================
  function rr(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function fillCard(ctx, x, y, w, h, r, fill, stroke) {
    rr(ctx, x, y, w, h, r);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  function drawPill(ctx, x, y, text, opts = {}) {
    const {
      bg = "#E2E8F0",
      color = "#0F172A",
      fontSize = 15,
      weight = "700",
      padX = 12,
      height = 28,
      radius = 14,
      alignRight = false,
      border = null,
    } = opts;
    ctx.font = `${weight} ${fontSize}px ${FONT_SANS}`;
    const tw = ctx.measureText(text).width;
    const w = Math.ceil(tw + padX * 2);
    const drawX = alignRight ? x - w : x;
    fillCard(ctx, drawX, y, w, height, radius, bg, border);
    ctx.fillStyle = color;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText(text, drawX + padX, y + height / 2 + 0.5);
    return { x: drawX, w, h: height };
  }

  function fitText(ctx, text, maxWidth) {
    const str = String(text ?? "");
    if (ctx.measureText(str).width <= maxWidth) return str;
    let out = str;
    while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
      out = out.slice(0, -1);
    }
    return `${out}…`;
  }

  function wrapLines(ctx, text, maxWidth, maxLines = 2) {
    const chars = Array.from(String(text ?? ""));
    const lines = [];
    let cur = "";
    for (const ch of chars) {
      const test = cur + ch;
      if (ctx.measureText(test).width > maxWidth && cur) {
        lines.push(cur);
        cur = ch;
        if (lines.length >= maxLines) break;
      } else {
        cur = test;
      }
    }
    if (cur && lines.length < maxLines) {
      lines.push(cur);
    } else if (lines.length === maxLines && chars.join("").length > lines.join("").length) {
      lines[maxLines - 1] = fitText(ctx, lines[maxLines - 1], maxWidth);
    }
    return lines;
  }

  function nowDateStr() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }

  function fileDateStamp() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
  }

  function createHiDpiCanvas(logicalW, logicalH) {
    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(logicalW * scale);
    canvas.height = Math.round(logicalH * scale);
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);
    return { canvas, ctx, W: logicalW, H: logicalH };
  }

  function drawPosterFrame(ctx, W, H, pal, meta) {
    // Background
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, W, H);

    // Outer container card
    const pad = 24;
    fillCard(ctx, pad, pad, W - pad * 2, H - pad * 2, 24, pal.card, pal.border);

    // Top accent bar clipped inside rounded top
    ctx.save();
    rr(ctx, pad, pad, W - pad * 2, H - pad * 2, 24);
    ctx.clip();
    const grad = ctx.createLinearGradient(pad, pad, W - pad, pad);
    grad.addColorStop(0, pal.primary);
    grad.addColorStop(1, pal.isDark ? "#38BDF8" : pal.amber);
    ctx.fillStyle = grad;
    ctx.fillRect(pad, pad, W - pad * 2, 6);

    // Subtle header surface tint
    ctx.fillStyle = pal.cardTint;
    ctx.fillRect(pad, pad + 6, W - pad * 2, 108);
    ctx.restore();

    // Header divider line
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad, pad + 114);
    ctx.lineTo(W - pad, pad + 114);
    ctx.stroke();

    // Brand badge + title + timestamp
    const innerX = pad + 28;
    const rightX = W - pad - 28;

    drawPill(ctx, innerX, pad + 24, `生活晴雨表 · ${meta.kicker}`, {
      bg: pal.primarySoft,
      color: pal.primaryText,
      fontSize: 13,
      height: 26,
      padX: 11,
    });

    ctx.fillStyle = pal.inkMuted;
    ctx.font = `500 13.5px ${FONT_NUM}`;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(meta.timeText || nowDateStr(), rightX, pad + 37);

    ctx.fillStyle = pal.ink;
    ctx.font = `800 28px ${FONT_SANS}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(fitText(ctx, meta.title, rightX - innerX - 180), innerX, pad + 82);

    if (meta.rightBadge) {
      drawPill(ctx, rightX, pad + 68, meta.rightBadge, {
        bg: meta.rightBadgeBg || pal.primarySoft,
        color: meta.rightBadgeColor || pal.primaryText,
        fontSize: 13.5,
        height: 28,
        padX: 12,
        alignRight: true,
      });
    }

    // Footer bar
    const footY = H - pad - 48;
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad + 24, footY);
    ctx.lineTo(W - pad - 24, footY);
    ctx.stroke();

    ctx.fillStyle = pal.inkMuted;
    ctx.font = `500 12.5px ${FONT_SANS}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(meta.footerLeft || "实时同步数据 · 仅供参考", innerX, footY + 24);

    ctx.textAlign = "right";
    ctx.font = `600 12.5px ${FONT_NUM}`;
    ctx.fillText("生活晴雨表 · 47.104.172.244/oil", rightX, footY + 24);
    ctx.textAlign = "left";
  }

  // =========================================================================
  // 1. Oil Price Poster Renderer
  // =========================================================================
  function renderOilPoster(pal) {
    const d = window.AppShell?.getLatestOil?.();
    if (!d || !d.prices) throw new Error("油价数据尚未加载完成，请稍候再试");

    const brands = (d.brands || []).slice(0, 6);
    const W = 900;
    const H = brands.length ? 780 : 540;
    const { canvas, ctx } = createHiDpiCanvas(W, H);

    const rankText = d.rank92 ? `全国第 ${d.rank92} 低（共${d.totalProvinces || 31}省区）` : "国内成品油指导价";
    drawPosterFrame(ctx, W, H, pal, {
      kicker: "今日油价速览",
      title: `${d.city}（${d.province}）今日实时油价`,
      timeText: `调价日 ${d.adjustDate || "--"} · 同步 ${String(d.updatedAt || "").slice(5, 16)}`,
      rightBadge: rankText,
      footerLeft: "数据来源：东方财富数据中心 · 各油站优惠以现场挂牌为准",
    });

    const x0 = 52;
    const innerW = W - 104;
    let y = 160;

    // 4 Grades grid (4 columns)
    const grades = [
      { key: "92", label: "92# 汽油", sub: "家用主力标号" },
      { key: "95", label: "95# 汽油", sub: "涡轮/中高端" },
      { key: "98", label: "98# 汽油", sub: "高压缩比性能" },
      { key: "0", label: "0# 柴油", sub: "货运/柴油车型" },
    ];
    const gap = 14;
    const colW = (innerW - gap * 3) / 4;
    const cardH = 146;

    grades.forEach((g, idx) => {
      const cx = x0 + idx * (colW + gap);
      const price = d.prices?.[g.key];
      const delta = d.changes?.[g.key] ?? d.deltas?.[g.key] ?? 0;
      const isUp = delta > 0;
      const isDown = delta < 0;
      fillCard(ctx, cx, y, colW, cardH, 16, pal.cardTint, idx === 0 ? pal.primary : pal.border);

      ctx.fillStyle = pal.ink;
      ctx.font = `800 18px ${FONT_SANS}`;
      ctx.textBaseline = "middle";
      ctx.fillText(g.label, cx + 16, y + 28);

      ctx.fillStyle = pal.inkMuted;
      ctx.font = `500 12px ${FONT_SANS}`;
      ctx.fillText(g.sub, cx + 16, y + 50);

      ctx.fillStyle = pal.primaryText;
      ctx.font = `800 32px ${FONT_NUM}`;
      ctx.fillText(price ? `¥${fmt(price)}` : "--", cx + 16, y + 92);

      const dText = delta === 0 ? "上轮持平" : `上轮 ${isUp ? "+" : ""}${fmt(delta)} 元/升`;
      drawPill(ctx, cx + 16, y + 112, dText, {
        bg: isUp ? pal.riseBg : isDown ? pal.dropBg : pal.card,
        color: isUp ? pal.rise : isDown ? pal.drop : pal.inkMuted,
        fontSize: 12,
        height: 22,
        padX: 8,
      });
    });

    y += cardH + 20;

    // Next Adjustment Forecast Banner
    const na = d.nextAdjustment || {};
    const bannerH = 112;
    fillCard(ctx, x0, y, innerW, bannerH, 16, pal.cardTint, pal.border);

    const trend = na.direction || na.trend || "flat";
    const tLabel = trend === "up" ? "预计上调" : trend === "down" ? "预计下调" : "预计搁浅/监测中";
    drawPill(ctx, x0 + 18, y + 16, `下轮调价窗口 · ${tLabel}`, {
      bg: trend === "up" ? pal.riseBg : trend === "down" ? pal.dropBg : pal.primarySoft,
      color: trend === "up" ? pal.rise : trend === "down" ? pal.drop : pal.primaryText,
      fontSize: 13,
      height: 26,
      padX: 11,
    });

    ctx.fillStyle = pal.ink;
    ctx.font = `700 15.5px ${FONT_SANS}`;
    const winTxt = na.dateText || na.windowText || (na.date ? `${na.date} 24:00 开启` : "下次调价窗口监测中");
    ctx.fillText(winTxt, x0 + 230, y + 29);

    ctx.fillStyle = pal.inkSub;
    ctx.font = `500 14px ${FONT_SANS}`;
    const sumLines = wrapLines(ctx, na.summary || "当前国际原油变化率监测中，建议结合日常行程合理安排加油时机。", innerW - 36, 2);
    sumLines.forEach((ln, li) => {
      ctx.fillText(ln, x0 + 18, y + 62 + li * 23);
    });

    y += bannerH + 22;

    // Brand Reference Prices (92# with discounts)
    if (brands.length) {
      ctx.fillStyle = pal.ink;
      ctx.font = `800 17px ${FONT_SANS}`;
      ctx.fillText("主流加油站 92# 参考优惠价", x0, y + 10);
      ctx.fillStyle = pal.inkMuted;
      ctx.font = `500 12.5px ${FONT_SANS}`;
      ctx.textAlign = "right";
      ctx.fillText("含会员日 / App 常规参考优惠", x0 + innerW, y + 10);
      ctx.textAlign = "left";
      y += 28;

      const bCols = 3;
      const bGap = 12;
      const bW = (innerW - bGap * (bCols - 1)) / bCols;
      const bH = 100;
      const base92 = Number(d.prices?.["92"] || 0);

      brands.forEach((b, idx) => {
        const col = idx % bCols;
        const row = Math.floor(idx / bCols);
        const bx = x0 + col * (bW + bGap);
        const by = y + row * (bH + bGap);
        fillCard(ctx, bx, by, bW, bH, 14, pal.cardTint, pal.border);

        const disc = Number(b.discounts?.["92"] ?? 0);
        const eff = Number(b.netPrices?.["92"] ?? Math.max(0, base92 - disc));

        ctx.fillStyle = pal.ink;
        ctx.font = `700 15.5px ${FONT_SANS}`;
        ctx.fillText(fitText(ctx, b.name, bW - 108), bx + 14, by + 26);

        if (disc > 0) {
          drawPill(ctx, bx + bW - 12, by + 14, `省¥${fmt(disc)}/L`, {
            bg: pal.dropBg,
            color: pal.drop,
            fontSize: 11.5,
            height: 22,
            padX: 8,
            alignRight: true,
          });
        }

        ctx.fillStyle = pal.primaryText;
        ctx.font = `800 24px ${FONT_NUM}`;
        const priceTxt = `¥${fmt(eff)}`;
        ctx.fillText(priceTxt, bx + 14, by + 62);
        const pw = ctx.measureText(priceTxt).width;
        ctx.fillStyle = pal.inkMuted;
        ctx.font = `500 12px ${FONT_SANS}`;
        ctx.fillText("/ 升", bx + 18 + pw, by + 64);

        const tagStr = (b.promoTags || []).slice(0, 2).join(" · ") || b.memberDay || "";
        ctx.fillStyle = pal.inkMuted;
        ctx.font = `500 11.5px ${FONT_SANS}`;
        ctx.fillText(fitText(ctx, tagStr, bW - 28), bx + 14, by + 84);
      });
    }

    return {
      canvas,
      filename: `今日油价_${d.city}_${fileDateStamp()}.png`,
      title: `${d.city}今日油价`,
    };
  }

  // =========================================================================
  // 2. Gold Price Poster Renderer
  // =========================================================================
  function renderGoldPoster(pal) {
    const d = window.AppShell?.getLatestGold?.();
    if (!d || !d.benchmarks) throw new Error("金价数据尚未加载完成，请稍候再试");

    const bm = d.benchmarks || {};
    const au = bm.au9999 || {};
    const xau = bm.xau || {};
    const fx = bm.usdcnh || {};
    const chMap = new Map((d.channels || []).map((c) => [c.id, c]));

    const cards = [
      {
        name: "上海金 Au99.99",
        price: au.price || chMap.get("sge")?.price,
        pct: au.pct ?? 0,
        cur: "¥",
        unit: "元/克",
        desc: "上金所现货基准价",
      },
      {
        name: "实时国际金价(克)",
        price: xau.rmbPerGram || chMap.get("intl_gram")?.price,
        pct: xau.pct ?? 0,
        cur: "¥",
        unit: "元/克",
        desc: `伦敦金折算 (汇率 ${fmt(fx.price, 4)})`,
      },
      {
        name: "国际伦敦金 XAU",
        price: xau.price,
        pct: xau.pct ?? 0,
        cur: "$",
        unit: "美元/盎司",
        desc: "1 盎司 ≈ 31.1035 克",
      },
      {
        name: "银行投资金条",
        price: chMap.get("bank")?.price,
        pct: au.pct ?? 0,
        cur: "¥",
        unit: "元/克",
        desc: "主流银行投资金条参考价",
      },
      {
        name: "黄金回收参考价",
        price: chMap.get("recycle")?.price,
        pct: au.pct ?? 0,
        cur: "¥",
        unit: "元/克",
        desc: "足金999主流变现参考",
      },
    ];

    const jewelry = (d.jewelryBrands || []).slice(0, 8);
    const W = 900;
    const rowsJewel = Math.ceil(jewelry.length / 4);
    const H = 440 + (rowsJewel > 0 ? 48 + rowsJewel * 96 + (rowsJewel - 1) * 12 : 0) + 60;
    const { canvas, ctx } = createHiDpiCanvas(W, H);

    const fxText = fx.price ? `离岸汇率 1 USD = ¥${fmt(fx.price, 4)}` : "1 盎司 ≈ 31.1035 克";
    drawPosterFrame(ctx, W, H, pal, {
      kicker: "今日金价行情",
      title: "今日实时黄金基准 & 金店挂牌价",
      timeText: `同步 ${String(d.updatedAt || nowDateStr()).slice(0, 19)}`,
      rightBadge: fxText,
      rightBadgeBg: pal.goldBg,
      rightBadgeColor: pal.gold,
      footerLeft: "数据来源：东方财富贵金属 · 主流品牌金店实时挂牌",
    });

    const x0 = 52;
    const innerW = W - 104;
    let y = 158;

    const row1 = cards.slice(0, 3);
    const row2 = cards.slice(3, 5);

    const drawBenchRow = (list, ry, cardH) => {
      const gap = 14;
      const cw = (innerW - gap * (list.length - 1)) / list.length;
      list.forEach((ch, idx) => {
        const cx = x0 + idx * (cw + gap);
        const pct = Number(ch.pct || 0);
        const isUp = pct > 0;
        const isDown = pct < 0;
        fillCard(ctx, cx, ry, cw, cardH, 16, pal.cardTint, idx === 0 && ry < 200 ? pal.gold : pal.border);

        ctx.fillStyle = pal.ink;
        ctx.font = `700 15.5px ${FONT_SANS}`;
        ctx.textBaseline = "middle";
        ctx.fillText(fitText(ctx, ch.name, cw - 92), cx + 16, ry + 26);

        drawPill(ctx, cx + cw - 12, ry + 14, `${isUp ? "+" : ""}${fmt(pct)}%`, {
          bg: isUp ? pal.riseBg : isDown ? pal.dropBg : pal.card,
          color: isUp ? pal.rise : isDown ? pal.drop : pal.inkMuted,
          fontSize: 12,
          height: 22,
          padX: 8,
          alignRight: true,
        });

        ctx.fillStyle = isUp ? pal.rise : isDown ? pal.drop : pal.ink;
        ctx.font = `800 30px ${FONT_NUM}`;
        ctx.fillText(`${ch.cur}${fmt(ch.price)}`, cx + 16, ry + 70);

        ctx.fillStyle = pal.inkMuted;
        ctx.font = `500 12px ${FONT_SANS}`;
        ctx.fillText(fitText(ctx, `${ch.unit} · ${ch.desc}`, cw - 32), cx + 16, ry + 102);
      });
    };

    if (row1.length) {
      drawBenchRow(row1, y, 122);
      y += 136;
    }
    if (row2.length) {
      drawBenchRow(row2, y, 118);
      y += 138;
    }

    // Jewelry Brand Quotes
    if (jewelry.length) {
      ctx.fillStyle = pal.ink;
      ctx.font = `800 17px ${FONT_SANS}`;
      ctx.fillText("主流品牌金店 · 今日足金饰品挂牌价", x0, y + 8);
      ctx.fillStyle = pal.inkMuted;
      ctx.font = `500 12.5px ${FONT_SANS}`;
      ctx.textAlign = "right";
      ctx.fillText("不含工艺费 · 单位：元/克", x0 + innerW, y + 8);
      ctx.textAlign = "left";
      y += 28;

      const cols = 4;
      const gap = 12;
      const jw = (innerW - gap * (cols - 1)) / cols;
      const jh = 92;

      jewelry.forEach((jb, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const jx = x0 + col * (jw + gap);
        const jy = y + row * (jh + gap);
        fillCard(ctx, jx, jy, jw, jh, 14, pal.cardTint, pal.border);

        ctx.fillStyle = pal.ink;
        ctx.font = `700 15px ${FONT_SANS}`;
        ctx.fillText(fitText(ctx, jb.name, jw - 28), jx + 14, jy + 25);

        ctx.fillStyle = pal.gold;
        ctx.font = `800 24px ${FONT_NUM}`;
        ctx.fillText(`¥${fmt(jb.price, 0)}`, jx + 14, jy + 58);

        ctx.fillStyle = pal.inkMuted;
        ctx.font = `500 11.5px ${FONT_SANS}`;
        ctx.fillText(fitText(ctx, jb.en || "足金首饰参考", jw - 28), jx + 14, jy + 78);
      });
    }

    return {
      canvas,
      filename: `今日金价_${fileDateStamp()}.png`,
      title: "今日实时金价",
    };
  }

  // =========================================================================
  // 3. Global Stocks Poster Renderer (15 Indices + Flagship Listed Stocks)
  // =========================================================================
  function renderStocksPoster(pal) {
    const snap = window.AppShell?.getLatestStocks?.();
    const d = snap?.data;
    if (!d || !d.indices?.length) throw new Error("全球股市数据尚未加载完成，请稍候再试");

    const indices = d.indices || [];
    const majorAll = d.majorStocks || [];
    const activeMarket = snap?.majorMarket || "featured";
    const marketLabels = {
      featured: "全球热门龙头股",
      cn: "A股核心龙头",
      hk: "港股核心龙头",
      us: "美股科技巨头",
      cn_us: "热门中概股",
      intl: "亚太与欧洲旗舰",
      all: "全球主流上市股精选",
    };
    let majorList = majorAll.filter((st) => {
      if (activeMarket === "featured") return Boolean(st.featured);
      if (activeMarket === "all") return true;
      return st.market === activeMarket;
    });
    if (!majorList.length) majorList = majorAll;
    majorList = majorList.slice(0, 9);

    const idxRows = Math.ceil(indices.length / 3);
    const majRows = Math.ceil(majorList.length / 3);
    const W = 940;
    const H = 250 + idxRows * 86 + (idxRows - 1) * 10 + 54 + majRows * 78 + (majRows - 1) * 10 + 64;
    const { canvas, ctx } = createHiDpiCanvas(W, H);

    const s = d.summary || {};
    drawPosterFrame(ctx, W, H, pal, {
      kicker: "全球股市快报",
      title: "全球核心股指 & 主流上市股实时行情",
      timeText: `同步 ${String(d.updatedAt || nowDateStr()).slice(0, 19)}`,
      rightBadge: `${s.up || 0} 涨 ${s.down || 0} 跌 · 红涨绿跌`,
      rightBadgeBg: (s.up || 0) >= (s.down || 0) ? pal.riseBg : pal.dropBg,
      rightBadgeColor: (s.up || 0) >= (s.down || 0) ? pal.rise : pal.drop,
      footerLeft: "数据来源：腾讯财经实时行情 · 市场有风险，投资需谨慎",
    });

    const x0 = 52;
    const innerW = W - 104;
    let y = 156;

    // Summary Breadth Strip
    fillCard(ctx, x0, y, innerW, 66, 14, pal.cardTint, pal.border);
    const bestTxt = s.best ? `${s.best.name} ${s.best.pct >= 0 ? "+" : ""}${fmt(s.best.pct)}%` : "--";
    const worstTxt = s.worst ? `${s.worst.name} ${s.worst.pct >= 0 ? "+" : ""}${fmt(s.worst.pct)}%` : "--";
    const kpis = [
      { label: "上涨指数", val: `${s.up ?? 0} 家`, col: pal.rise },
      { label: "下跌指数", val: `${s.down ?? 0} 家`, col: pal.drop },
      { label: "今日领涨", val: bestTxt, col: pal.rise },
      { label: "今日领跌", val: worstTxt, col: pal.drop },
    ];
    const kw = innerW / 4;
    kpis.forEach((k, i) => {
      const kx = x0 + i * kw + 16;
      ctx.fillStyle = pal.inkMuted;
      ctx.font = `500 12px ${FONT_SANS}`;
      ctx.textBaseline = "middle";
      ctx.fillText(k.label, kx, y + 21);
      ctx.fillStyle = k.col;
      ctx.font = `800 15.5px ${FONT_NUM}`;
      ctx.fillText(fitText(ctx, k.val, kw - 24), kx, y + 45);
    });
    y += 82;

    // 15 Global Indices (3-column compact grid)
    const gap = 10;
    const colW = (innerW - gap * 2) / 3;
    const iH = 86;
    indices.forEach((item, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const ix = x0 + col * (colW + gap);
      const iy = y + row * (iH + gap);
      const isUp = item.pct > 0;
      const isDown = item.pct < 0;
      fillCard(ctx, ix, iy, colW, iH, 13, pal.cardTint, pal.border);

      // Left color accent bar
      rr(ctx, ix, iy + 10, 4, iH - 20, 2);
      ctx.fillStyle = isUp ? pal.rise : isDown ? pal.drop : pal.inkMuted;
      ctx.fill();

      ctx.fillStyle = pal.ink;
      ctx.font = `700 15px ${FONT_SANS}`;
      ctx.textBaseline = "middle";
      ctx.fillText(fitText(ctx, `${item.name}`, colW - 110), ix + 14, iy + 24);

      ctx.fillStyle = pal.inkMuted;
      ctx.font = `500 11.5px ${FONT_NUM}`;
      ctx.fillText(`${item.regionLabel} · ${item.code}`, ix + 14, iy + 43);

      const priceStr = Number(item.price).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      ctx.fillStyle = isUp ? pal.rise : isDown ? pal.drop : pal.ink;
      ctx.font = `800 20px ${FONT_NUM}`;
      ctx.fillText(priceStr, ix + 14, iy + 67);

      drawPill(ctx, ix + colW - 12, iy + 14, `${isUp ? "+" : ""}${fmt(item.pct)}%`, {
        bg: isUp ? pal.riseBg : isDown ? pal.dropBg : pal.card,
        color: isUp ? pal.rise : isDown ? pal.drop : pal.inkMuted,
        fontSize: 12.5,
        height: 24,
        padX: 8,
        alignRight: true,
      });

      ctx.fillStyle = isUp ? pal.rise : isDown ? pal.drop : pal.inkMuted;
      ctx.font = `600 12px ${FONT_NUM}`;
      ctx.textAlign = "right";
      ctx.fillText(`${item.change > 0 ? "+" : ""}${fmt(item.change)}`, ix + colW - 14, iy + 67);
      ctx.textAlign = "left";
    });

    y += idxRows * iH + (idxRows - 1) * gap + 24;

    // Major Listed Stocks section (3x3)
    ctx.fillStyle = pal.ink;
    ctx.font = `800 16.5px ${FONT_SANS}`;
    ctx.fillText(`${marketLabels[activeMarket] || "全球热门上市股"} · 实时涨跌`, x0, y + 6);
    const ms = d.majorSummary || {};
    ctx.fillStyle = pal.inkMuted;
    ctx.font = `500 12.5px ${FONT_SANS}`;
    ctx.textAlign = "right";
    ctx.fillText(`共追踪 ${ms.total || majorAll.length} 只 · ${ms.up || 0} 涨 ${ms.down || 0} 跌`, x0 + innerW, y + 6);
    ctx.textAlign = "left";
    y += 26;

    const mH = 78;
    majorList.forEach((st, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const mx = x0 + col * (colW + gap);
      const my = y + row * (mH + gap);
      const isUp = st.pct > 0;
      const isDown = st.pct < 0;
      fillCard(ctx, mx, my, colW, mH, 12, pal.cardTint, pal.border);

      ctx.fillStyle = pal.ink;
      ctx.font = `700 14.5px ${FONT_SANS}`;
      ctx.textBaseline = "middle";
      ctx.fillText(fitText(ctx, st.name, colW - 108), mx + 14, my + 24);

      ctx.fillStyle = pal.inkMuted;
      ctx.font = `500 11.5px ${FONT_SANS}`;
      ctx.fillText(fitText(ctx, `${st.marketLabel} · ${st.code}${st.sector ? ` · ${st.sector}` : ""}`, colW - 104), mx + 14, my + 46);

      ctx.fillStyle = pal.inkMuted;
      ctx.font = `500 11px ${FONT_NUM}`;
      ctx.fillText(st.pe ? `PE ${fmt(st.pe, 1)}` : "", mx + 14, my + 64);

      ctx.fillStyle = isUp ? pal.rise : isDown ? pal.drop : pal.ink;
      ctx.font = `800 17.5px ${FONT_NUM}`;
      ctx.textAlign = "right";
      ctx.fillText(`${st.currency || ""}${fmt(st.price)}`, mx + colW - 12, my + 25);
      ctx.textAlign = "left";

      drawPill(ctx, mx + colW - 12, my + 44, `${isUp ? "+" : ""}${fmt(st.pct)}%`, {
        bg: isUp ? pal.riseBg : isDown ? pal.dropBg : pal.card,
        color: isUp ? pal.rise : isDown ? pal.drop : pal.inkMuted,
        fontSize: 12,
        height: 22,
        padX: 8,
        alignRight: true,
      });
    });

    return {
      canvas,
      filename: `全球股市行情_${fileDateStamp()}.png`,
      title: "全球股市实时行情",
    };
  }

  // =========================================================================
  // 4. Holidays Countdown Poster Renderer (Live DHMS + Official 调休 Dates)
  // =========================================================================
  function renderHolidaysPoster(pal) {
    const snap = window.AppShell?.getHolidaysSnapshot?.();
    if (!snap || !snap.list?.length) throw new Error("节日倒计时数据尚未就绪");

    const filter = snap.filter || "all";
    const all = snap.list;
    const list = filter === "all" ? all : all.filter((h) => h.type === filter);
    const filterTitleMap = { all: "全年节日倒计时", statutory: "法定节假日倒计时（7大假期）", traditional: "传统佳节倒计时" };

    const nextStat = all.find((h) => h.type === "statutory");
    const targetYear = nextStat ? nextStat.year : new Date().getFullYear();
    const workdaysBar = (snap.workdaysSummary || {})[targetYear] || [];

    const cols = list.length <= 8 ? 2 : 3;
    const rows = Math.ceil(list.length / cols);
    const cardH = cols === 3 ? 168 : 154;
    const gap = 14;
    const W = cols === 2 ? 860 : 1060;
    const barH = workdaysBar.length ? 76 : 0;
    const H = 160 + (barH ? barH + 16 : 0) + rows * cardH + (rows - 1) * gap + 76;
    const { canvas, ctx } = createHiDpiCanvas(W, H);

    const nowMs = Date.now();
    const nearest = list[0];
    const rightBadge = nearest
      ? (nearest.isToday ? `今天是${nearest.name} 🎉` : `最近：${nearest.name}（${nearest.daysLeft}天后）`)
      : `${targetYear}年节假日`;

    drawPosterFrame(ctx, W, H, pal, {
      kicker: "节日倒计时",
      title: filterTitleMap[filter] || "节日倒计时",
      timeText: `快照 ${nowDateStr()}`,
      rightBadge,
      footerLeft: "放假及调休安排依据国务院办公厅官方通知 · 精准到时分秒",
    });

    const x0 = 52;
    const innerW = W - 104;
    let y = 156;

    // Compensatory Workdays Overview Bar
    if (workdaysBar.length) {
      fillCard(ctx, x0, y, innerW, barH, 14, pal.cardTint, pal.border);
      ctx.fillStyle = pal.inkSub;
      ctx.font = `700 13.5px ${FONT_SANS}`;
      ctx.textBaseline = "middle";
      ctx.fillText(`📌 ${targetYear}年调休补班日（共 ${workdaysBar.length} 天）`, x0 + 16, y + 22);

      let cx = x0 + 16;
      const cy = y + 38;
      workdaysBar.forEach((w) => {
        const res = drawPill(ctx, cx, cy, `${w.date} ${w.holiday}`, {
          bg: pal.amberBg,
          color: pal.amber,
          fontSize: 12,
          height: 25,
          padX: 10,
        });
        cx += res.w + 8;
      });
      y += barH + 16;
    }

    // Holiday Cards Grid
    const colW = (innerW - gap * (cols - 1)) / cols;
    list.forEach((h, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const hx = x0 + col * (colW + gap);
      const hy = y + row * (cardH + gap);
      const isNearest = idx === 0;

      fillCard(ctx, hx, hy, colW, cardH, 16, pal.cardTint, isNearest ? pal.primary : pal.border);

      // Top row: Name + Badge
      ctx.fillStyle = pal.ink;
      ctx.font = `800 17px ${FONT_SANS}`;
      ctx.textBaseline = "middle";
      ctx.fillText(fitText(ctx, h.name, colW - 105), hx + 16, hy + 26);

      const badgeText = h.daysOff > 0 ? `放假${h.daysOff}天` : (h.lunar || "传统佳节");
      drawPill(ctx, hx + colW - 14, hy + 14, badgeText, {
        bg: h.type === "statutory" ? pal.riseBg : pal.card,
        color: h.type === "statutory" ? pal.rise : pal.inkMuted,
        fontSize: 11.5,
        height: 23,
        padX: 9,
        alignRight: true,
      });

      // Countdown DHMS
      const diffSec = Math.max(0, Math.floor((h.targetMs - nowMs) / 1000));
      const dNum = Math.floor(diffSec / 86400);
      const hh = String(Math.floor((diffSec % 86400) / 3600)).padStart(2, "0");
      const mm = String(Math.floor((diffSec % 3600) / 60)).padStart(2, "0");
      const ss = String(diffSec % 60).padStart(2, "0");

      if (h.isToday) {
        ctx.fillStyle = pal.primaryText;
        ctx.font = `800 24px ${FONT_SANS}`;
        ctx.fillText("就是今天 🎉", hx + 16, hy + 64);
      } else {
        ctx.fillStyle = pal.primaryText;
        ctx.font = `800 30px ${FONT_NUM}`;
        const dStr = String(dNum);
        ctx.fillText(dStr, hx + 16, hy + 63);
        const dw = ctx.measureText(dStr).width;
        ctx.fillStyle = pal.inkMuted;
        ctx.font = `600 13.5px ${FONT_SANS}`;
        ctx.fillText("天", hx + 20 + dw, hy + 67);

        drawPill(ctx, hx + 46 + dw, hy + 51, `${hh}时 ${mm}分 ${ss}秒`, {
          bg: pal.card,
          color: isNearest ? pal.primaryText : pal.inkSub,
          fontSize: 12.5,
          height: 25,
          padX: 9,
          radius: 8,
          border: isNearest ? pal.primary : pal.border,
        });
      }

      // Date + Range
      const dateStr = `${h.dateLabel}${h.range ? ` · 放假 ${h.range}` : ""}`;
      ctx.fillStyle = pal.inkMuted;
      ctx.font = `500 12px ${FONT_SANS}`;
      ctx.fillText(fitText(ctx, dateStr, colW - 32), hx + 16, hy + 96);

      // Dashed separator
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = pal.border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx + 16, hy + 112);
      ctx.lineTo(hx + colW - 16, hy + 112);
      ctx.stroke();
      ctx.restore();

      // Adjust / Workdays footer
      let tagLabel = "不调休";
      let tagBg = pal.card;
      let tagCol = pal.inkMuted;
      let bodyText = "传统佳节 · 正常作息";
      let bodyCol = pal.inkMuted;

      if (h.type === "statutory") {
        if (h.adjust === true) {
          tagLabel = "需调休";
          tagBg = pal.amberBg;
          tagCol = pal.amber;
          bodyText = `补班：${(h.workdays || []).join("、")}`;
          bodyCol = pal.amber;
        } else if (h.adjust === false) {
          tagLabel = "不调休";
          tagBg = pal.dropBg;
          tagCol = pal.drop;
          bodyText = h.adjustNote || "无需补班";
          bodyCol = pal.drop;
        } else {
          tagLabel = "待公布";
          bodyText = `${h.year}年调休待官方发布`;
        }
      } else if (h.tradNote) {
        tagLabel = "连休首日";
        bodyText = h.tradNote;
      }

      const tagBox = drawPill(ctx, hx + 16, hy + 121, tagLabel, {
        bg: tagBg,
        color: tagCol,
        fontSize: 11,
        height: 22,
        padX: 7,
        radius: 6,
      });

      ctx.fillStyle = bodyCol;
      ctx.font = `600 11.8px ${FONT_SANS}`;
      const bodyMaxW = colW - 38 - tagBox.w;
      const bodyLines = wrapLines(ctx, bodyText, bodyMaxW, cols === 3 ? 2 : 1);
      bodyLines.forEach((ln, li) => {
        ctx.fillText(ln, hx + 22 + tagBox.w, hy + 132 + li * 16);
      });
    });

    return {
      canvas,
      filename: `节日倒计时_${fileDateStamp()}.png`,
      title: filterTitleMap[filter] || "节日倒计时",
    };
  }

  // =========================================================================
  // 5. All-in-One Editorial Daily Digest Poster (Airy, Eye-Comfort, Focused)
  // =========================================================================
  async function fetchDigestBundle() {
    const apiBase = window.AppShell?.API_BASE || "./api";
    const city = window.AppShell?.getCurrentCity?.() || "济南";
    const oil = window.AppShell?.getLatestOil?.();
    const gold = window.AppShell?.getLatestGold?.();
    const stocksSnap = window.AppShell?.getLatestStocks?.();
    const hot = window.AppShell?.getLatestHot?.();
    const extras = window.AppShell?.getDigestExtras?.() || {};
    const holidays = window.AppShell?.getHolidaysSnapshot?.() || { list: [] };

    const safeJson = async (url) => {
      try {
        const r = await fetch(url, { cache: "no-store" });
        return r.ok ? await r.json() : null;
      } catch {
        return null;
      }
    };

    const [oilRes, goldRes, stocksRes, hotRes, weatherRes, quoteRes] = await Promise.all([
      oil ? Promise.resolve(oil) : safeJson(`${apiBase}/prices?city=${encodeURIComponent(city)}`),
      gold ? Promise.resolve(gold) : safeJson(`${apiBase}/gold`),
      stocksSnap?.data?.indices?.length ? Promise.resolve(stocksSnap.data) : safeJson(`${apiBase}/stocks`),
      hot?.platforms ? Promise.resolve(hot) : safeJson(`${apiBase}/hot`),
      extras.weather ? Promise.resolve(extras.weather) : safeJson(`${apiBase}/weather?city=${encodeURIComponent(city)}`),
      extras.quote ? Promise.resolve(extras.quote) : safeJson(`${apiBase}/quote`),
    ]);

    return {
      city: oilRes?.city || city,
      oil: oilRes,
      gold: goldRes,
      stocks: stocksRes,
      hot: hotRes,
      weather: weatherRes,
      quote: quoteRes,
      holidays,
      workCfg: extras.workCfg || { payday: 15 },
    };
  }

  function renderDailyDigestPoster(pal, bundle) {
    if (!bundle) throw new Error("今日速览数据尚未准备就绪");

    // Eye-comfort editorial surface tokens (warmer paper in light mode, softer slate in dark)
    const ep = pal.isDark
      ? {
          bg: "#0D131A",
          card: "#141D27",
          subCard: "#1A2532",
          border: "#233142",
          hairline: "rgba(148, 163, 184, 0.14)",
          ink: "#F1F5F9",
          inkSub: "#CBD5E1",
          inkMuted: "#8B9CB0",
          primary: pal.primary,
          primarySoft: "rgba(45, 212, 191, 0.14)",
          primaryText: pal.primaryText,
          rise: "#F87171",
          riseBg: "rgba(248, 113, 113, 0.15)",
          drop: "#4ADE80",
          dropBg: "rgba(74, 222, 128, 0.14)",
          amber: "#FCD34D",
          amberBg: "rgba(251, 191, 36, 0.15)",
          gold: "#FBBF24",
          goldBg: "rgba(251, 191, 36, 0.14)",
          quoteBg: "#17222E",
        }
      : {
          bg: "#F6F5F1",
          card: "#FFFFFF",
          subCard: "#F9FAF8",
          border: "#E7E8E4",
          hairline: "#ECEEE9",
          ink: "#18202A",
          inkSub: "#475569",
          inkMuted: "#7C8797",
          primary: pal.primary,
          primarySoft: pal.primarySoft,
          primaryText: pal.primaryText,
          rise: "#D63638",
          riseBg: "#FDF0F0",
          drop: "#16804A",
          dropBg: "#ECF9F2",
          amber: "#B45309",
          amberBg: "#FEF7E6",
          gold: "#A86408",
          goldBg: "#FDF6E4",
          quoteBg: "#FAF9F5",
        };

    const W = 860;
    const H = 1196;
    const { canvas, ctx } = createHiDpiCanvas(W, H);

    // Calm paper canvas background
    ctx.fillStyle = ep.bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle top accent line
    const topGrad = ctx.createLinearGradient(44, 0, W - 44, 0);
    topGrad.addColorStop(0, ep.primary);
    topGrad.addColorStop(1, ep.gold);
    rr(ctx, 44, 26, W - 88, 4, 2);
    ctx.fillStyle = topGrad;
    ctx.fill();

    const padX = 44;
    const innerW = W - padX * 2;
    const now = new Date();
    const wkNames = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

    // -----------------------------------------------------------------------
    // 1. Calm Editorial Header (Date + City Weather Pill)
    // -----------------------------------------------------------------------
    let y = 56;
    ctx.fillStyle = ep.ink;
    ctx.font = `800 44px ${FONT_NUM}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    const dateHero = `${mm}.${dd}`;
    ctx.fillText(dateHero, padX, y + 26);
    const dateHeroW = ctx.measureText(dateHero).width;

    // Vertical hairline divider next to date
    ctx.strokeStyle = ep.border;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padX + dateHeroW + 18, y + 6);
    ctx.lineTo(padX + dateHeroW + 18, y + 48);
    ctx.stroke();

    const metaX = padX + dateHeroW + 34;
    ctx.fillStyle = ep.ink;
    ctx.font = `700 18px ${FONT_SANS}`;
    ctx.fillText(`生活晴雨表 · 今日速览`, metaX, y + 16);

    ctx.fillStyle = ep.inkMuted;
    ctx.font = `500 13.5px ${FONT_SANS}`;
    ctx.fillText(`${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日 ${wkNames[now.getDay()]} · ${hhmm} 同步`, metaX, y + 40);

    // Right: Calm Live Weather Capsule
    const wc = bundle.weather?.current;
    const wDaily0 = bundle.weather?.daily?.[0];
    const wEmojiMap = {
      sun: "☀", "cloud-sun": "⛅", cloud: "☁", fog: "🌫",
      drizzle: "🌦", rain: "🌧", "rain-heavy": "⛈", sleet: "🌨", snow: "❄", storm: "⛈",
    };
    const wPillW = 248;
    const wPillH = 62;
    const wPillX = W - padX - wPillW;
    fillCard(ctx, wPillX, y - 4, wPillW, wPillH, 16, ep.card, ep.border);
    if (wc) {
      const wIco = wEmojiMap[wc.icon] || "⛅";
      ctx.fillStyle = ep.ink;
      ctx.font = `800 22px ${FONT_NUM}`;
      ctx.fillText(`${wIco} ${Math.round(wc.temp)}°C`, wPillX + 16, y + 18);

      drawPill(ctx, wPillX + wPillW - 14, y + 6, `${bundle.city} · 空气${wc.aqiLabel || "良"}`, {
        bg: ep.primarySoft,
        color: ep.primaryText,
        fontSize: 11.5,
        height: 22,
        padX: 8,
        alignRight: true,
      });

      const tMin = wDaily0?.min ?? wDaily0?.tMin;
      const tMax = wDaily0?.max ?? wDaily0?.tMax;
      const rangeTxt = (Number.isFinite(Number(tMin)) && Number.isFinite(Number(tMax)))
        ? `${Math.round(Number(tMin))}°~${Math.round(Number(tMax))}°`
        : "";
      ctx.fillStyle = ep.inkMuted;
      ctx.font = `500 12px ${FONT_SANS}`;
      ctx.fillText(fitText(ctx, `${wc.text || "晴"}${rangeTxt ? ` ${rangeTxt}` : ""} · 湿度${wc.humidity ?? "--"}%`, wPillW - 32), wPillX + 16, y + 44);
    } else {
      ctx.fillStyle = ep.ink;
      ctx.font = `700 16px ${FONT_SANS}`;
      ctx.fillText(`${bundle.city} · 实时看板`, wPillX + 18, y + 27);
    }

    // -----------------------------------------------------------------------
    // 2. Row 1: Two Airy Hero Cards (今日油价 + 今日金价)
    // -----------------------------------------------------------------------
    y = 144;
    const gap = 20;
    const halfW = (innerW - gap) / 2;
    const heroH = 208;

    // --- Left Hero: 今日油价 ---
    const oil = bundle.oil || {};
    const oilPrices = oil.prices || {};
    const oilChg = oil.changes || {};
    const na = oil.nextAdjustment || {};
    fillCard(ctx, padX, y, halfW, heroH, 20, ep.card, ep.border);

    ctx.fillStyle = ep.inkMuted;
    ctx.font = `700 13.5px ${FONT_SANS}`;
    ctx.fillText(`今日油价 · ${oil.city || bundle.city} 92#`, padX + 24, y + 30);

    const oDir = na.direction || na.trend || "flat";
    const oBadge = oDir === "up" ? "下轮预计上调" : oDir === "down" ? "下轮预计下调" : (oil.rank92 ? `全国第${oil.rank92}低` : "指导参考价");
    drawPill(ctx, padX + halfW - 22, y + 18, oBadge, {
      bg: oDir === "up" ? ep.riseBg : oDir === "down" ? ep.dropBg : ep.primarySoft,
      color: oDir === "up" ? ep.rise : oDir === "down" ? ep.drop : ep.primaryText,
      fontSize: 12,
      height: 24,
      padX: 10,
      alignRight: true,
    });

    // Huge focal 92# price
    const p92 = oilPrices["92"];
    const d92 = Number(oilChg["92"] || 0);
    ctx.fillStyle = ep.ink;
    ctx.font = `800 44px ${FONT_NUM}`;
    const p92Str = p92 ? `¥${fmt(p92)}` : "--";
    ctx.fillText(p92Str, padX + 24, y + 84);
    const p92W = ctx.measureText(p92Str).width;

    ctx.fillStyle = ep.inkMuted;
    ctx.font = `600 14px ${FONT_SANS}`;
    ctx.fillText("/ 升", padX + 30 + p92W, y + 92);

    if (d92 !== 0) {
      drawPill(ctx, padX + 68 + p92W, y + 73, `上轮 ${d92 > 0 ? "+" : ""}${fmt(d92)}`, {
        bg: d92 > 0 ? ep.riseBg : ep.dropBg,
        color: d92 > 0 ? ep.rise : ep.drop,
        fontSize: 12,
        height: 23,
        padX: 8,
      });
    }

    // Whisper-light 3-column sub strip (95# / 98# / 0#)
    const subY = y + 132;
    fillCard(ctx, padX + 20, subY, halfW - 40, 56, 12, ep.subCard, ep.hairline);
    const oilSubs = [
      { lbl: "95# 汽油", val: oilPrices["95"] ? `¥${fmt(oilPrices["95"])}` : "--" },
      { lbl: "98# 汽油", val: oilPrices["98"] ? `¥${fmt(oilPrices["98"])}` : "--" },
      { lbl: "0# 柴油", val: oilPrices["0"] ? `¥${fmt(oilPrices["0"])}` : "--" },
    ];
    const osW = (halfW - 40) / 3;
    oilSubs.forEach((it, idx) => {
      const ox = padX + 20 + idx * osW + 14;
      if (idx > 0) {
        ctx.strokeStyle = ep.hairline;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padX + 20 + idx * osW, subY + 12);
        ctx.lineTo(padX + 20 + idx * osW, subY + 44);
        ctx.stroke();
      }
      ctx.fillStyle = ep.inkMuted;
      ctx.font = `500 11.5px ${FONT_SANS}`;
      ctx.fillText(it.lbl, ox, subY + 19);
      ctx.fillStyle = ep.ink;
      ctx.font = `700 16px ${FONT_NUM}`;
      ctx.fillText(it.val, ox, subY + 40);
    });

    // --- Right Hero: 今日金价 ---
    const gx = padX + halfW + gap;
    const gold = bundle.gold || {};
    const bm = gold.benchmarks || {};
    const au = bm.au9999 || {};
    const xau = bm.xau || {};
    const chMap = new Map((gold.channels || []).map((c) => [c.id, c]));
    fillCard(ctx, gx, y, halfW, heroH, 20, ep.card, ep.border);

    ctx.fillStyle = ep.inkMuted;
    ctx.font = `700 13.5px ${FONT_SANS}`;
    ctx.fillText("今日金价 · 上海金 Au99.99", gx + 24, y + 30);

    const auPct = Number(au.pct || 0);
    drawPill(ctx, gx + halfW - 22, y + 18, `${auPct >= 0 ? "+" : ""}${fmt(auPct)}%`, {
      bg: auPct > 0 ? ep.riseBg : auPct < 0 ? ep.dropBg : ep.goldBg,
      color: auPct > 0 ? ep.rise : auPct < 0 ? ep.drop : ep.gold,
      fontSize: 12.5,
      height: 24,
      padX: 10,
      alignRight: true,
    });

    const auVal = au.price || chMap.get("sge")?.price;
    ctx.fillStyle = ep.gold;
    ctx.font = `800 44px ${FONT_NUM}`;
    const auStr = auVal ? `¥${fmt(auVal)}` : "--";
    ctx.fillText(auStr, gx + 24, y + 84);
    const auW = ctx.measureText(auStr).width;

    ctx.fillStyle = ep.inkMuted;
    ctx.font = `600 14px ${FONT_SANS}`;
    ctx.fillText("/ 克", gx + 30 + auW, y + 92);

    // Whisper-light 3-column gold sub strip
    fillCard(ctx, gx + 20, subY, halfW - 40, 56, 12, ep.subCard, ep.hairline);
    const goldSubs = [
      { lbl: "国际克金", val: xau.rmbPerGram ? `¥${fmt(xau.rmbPerGram, 1)}` : "--" },
      { lbl: "品牌首饰均价", val: chMap.get("jewelry")?.price ? `¥${fmt(chMap.get("jewelry").price, 0)}` : "--" },
      { lbl: "回收参考", val: chMap.get("recycle")?.price ? `¥${fmt(chMap.get("recycle").price, 0)}` : "--" },
    ];
    goldSubs.forEach((it, idx) => {
      const ox = gx + 20 + idx * osW + 14;
      if (idx > 0) {
        ctx.strokeStyle = ep.hairline;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(gx + 20 + idx * osW, subY + 12);
        ctx.lineTo(gx + 20 + idx * osW, subY + 44);
        ctx.stroke();
      }
      ctx.fillStyle = ep.inkMuted;
      ctx.font = `500 11.5px ${FONT_SANS}`;
      ctx.fillText(it.lbl, ox, subY + 19);
      ctx.fillStyle = ep.ink;
      ctx.font = `700 16px ${FONT_NUM}`;
      ctx.fillText(it.val, ox, subY + 40);
    });

    // -----------------------------------------------------------------------
    // 3. Row 2: Curated Global Markets Card (6 Iconic Indices + 3 Leaders)
    // -----------------------------------------------------------------------
    y += heroH + 20;
    const stockH = 248;
    const stocks = bundle.stocks || {};
    const sSum = stocks.summary || {};
    fillCard(ctx, padX, y, innerW, stockH, 20, ep.card, ep.border);

    ctx.fillStyle = ep.ink;
    ctx.font = `800 17px ${FONT_SANS}`;
    ctx.fillText("今日股市速览", padX + 24, y + 30);

    ctx.fillStyle = ep.inkMuted;
    ctx.font = `500 12.5px ${FONT_SANS}`;
    ctx.fillText("精选 6 大核心市场 · 红涨绿跌", padX + 138, y + 31);

    if (sSum.total) {
      const upDom = (sSum.up || 0) >= (sSum.down || 0);
      drawPill(ctx, padX + innerW - 24, y + 18, `全球 ${sSum.up || 0} 涨 ${sSum.down || 0} 跌`, {
        bg: upDom ? ep.riseBg : ep.dropBg,
        color: upDom ? ep.rise : ep.drop,
        fontSize: 12,
        height: 24,
        padX: 10,
        alignRight: true,
      });
    }

    // Pick 6 clean flagship indices
    const wantedIdx = ["1.000001", "0.399006", "100.HSI", "100.NDX", "100.SPX", "100.N225"];
    const idxById = new Map((stocks.indices || []).map((it) => [it.secid, it]));
    const pickedIdx = wantedIdx.map((id) => idxById.get(id)).filter(Boolean);
    const displayIdx = pickedIdx.length >= 6 ? pickedIdx : (stocks.indices || []).slice(0, 6);

    const sGap = 12;
    const sColW = (innerW - 48 - sGap * 2) / 3;
    const sCellH = 66;
    displayIdx.forEach((item, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const sx = padX + 24 + col * (sColW + sGap);
      const sy = y + 54 + row * (sCellH + 10);
      const isUp = item.pct > 0;
      const isDown = item.pct < 0;

      fillCard(ctx, sx, sy, sColW, sCellH, 12, ep.subCard, ep.hairline);

      ctx.fillStyle = ep.ink;
      ctx.font = `700 14px ${FONT_SANS}`;
      ctx.fillText(fitText(ctx, item.name, sColW - 92), sx + 14, sy + 23);

      const pts = Number(item.price).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      ctx.fillStyle = ep.inkSub;
      ctx.font = `700 16.5px ${FONT_NUM}`;
      ctx.fillText(pts, sx + 14, sy + 47);

      drawPill(ctx, sx + sColW - 12, sy + 20, `${isUp ? "+" : ""}${fmt(item.pct)}%`, {
        bg: isUp ? ep.riseBg : isDown ? ep.dropBg : ep.card,
        color: isUp ? ep.rise : isDown ? ep.drop : ep.inkMuted,
        fontSize: 13,
        height: 26,
        padX: 9,
        alignRight: true,
      });
    });

    // Quiet 1-line headline stocks footer inside Markets Card
    const leaderY = y + 208;
    ctx.strokeStyle = ep.hairline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX + 24, leaderY - 10);
    ctx.lineTo(padX + innerW - 24, leaderY - 10);
    ctx.stroke();

    const majMap = new Map((stocks.majorStocks || []).map((m) => [m.qcode, m]));
    const leaders = ["sh600519", "hk00700", "usNVDA", "usAAPL"].map((c) => majMap.get(c)).filter(Boolean).slice(0, 4);
    ctx.fillStyle = ep.inkMuted;
    ctx.font = `600 12.5px ${FONT_SANS}`;
    ctx.fillText("焦点龙头", padX + 24, leaderY + 12);

    let lx = padX + 94;
    leaders.forEach((st) => {
      const up = st.pct > 0;
      const dn = st.pct < 0;
      const label = `${st.name} ${up ? "+" : ""}${fmt(st.pct)}%`;
      const res = drawPill(ctx, lx, leaderY, label, {
        bg: up ? ep.riseBg : dn ? ep.dropBg : ep.subCard,
        color: up ? ep.rise : dn ? ep.drop : ep.inkSub,
        fontSize: 12,
        height: 24,
        padX: 10,
      });
      lx += res.w + 10;
    });

    // -----------------------------------------------------------------------
    // 4. Row 3: Two Balanced Life Cards (节假日倒计时 + 今日焦点与摸鱼节奏)
    // -----------------------------------------------------------------------
    y += stockH + 20;
    const lifeH = 304;

    // --- Left: 节假日倒计时 (Hero Next Statutory + Next 2) ---
    fillCard(ctx, padX, y, halfW, lifeH, 20, ep.card, ep.border);
    const statList = (bundle.holidays?.list || []).filter((h) => h.type === "statutory");
    const h0 = statList[0] || (bundle.holidays?.list || [])[0];
    const hNext = statList.slice(1, 3);

    ctx.fillStyle = ep.inkMuted;
    ctx.font = `700 13.5px ${FONT_SANS}`;
    ctx.fillText("下个法定假期", padX + 24, y + 30);

    if (h0) {
      const isAdj0 = h0.adjust === true;
      drawPill(ctx, padX + halfW - 22, y + 18, isAdj0 ? "需调休" : "不调休", {
        bg: isAdj0 ? ep.amberBg : ep.dropBg,
        color: isAdj0 ? ep.amber : ep.drop,
        fontSize: 12,
        height: 24,
        padX: 10,
        alignRight: true,
      });

      ctx.fillStyle = ep.ink;
      ctx.font = `800 24px ${FONT_SANS}`;
      ctx.fillText(h0.name, padX + 24, y + 76);

      ctx.fillStyle = ep.primaryText;
      ctx.font = `800 42px ${FONT_NUM}`;
      ctx.textAlign = "right";
      const dTxt = h0.isToday ? "今天" : `${h0.daysLeft}`;
      ctx.fillText(dTxt, padX + halfW - (h0.isToday ? 24 : 46), y + 78);
      if (!h0.isToday) {
        ctx.fillStyle = ep.inkMuted;
        ctx.font = `600 14px ${FONT_SANS}`;
        ctx.fillText("天", padX + halfW - 24, y + 86);
      }
      ctx.textAlign = "left";

      const sub0 = `${h0.range ? `放假 ${h0.range}（${h0.daysOff}天）` : h0.dateLabel}${isAdj0 && h0.workdays?.length ? ` · 补班 ${h0.workdays.join("、")}` : (h0.adjustNote ? ` · ${h0.adjustNote}` : "")}`;
      ctx.fillStyle = ep.inkSub;
      ctx.font = `500 12.5px ${FONT_SANS}`;
      ctx.fillText(fitText(ctx, sub0, halfW - 48), padX + 24, y + 116);
    }

    // Hairline + Next 2 Statutory Holidays
    ctx.strokeStyle = ep.hairline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX + 24, y + 140);
    ctx.lineTo(padX + halfW - 24, y + 140);
    ctx.stroke();

    hNext.forEach((item, idx) => {
      const ry = y + 156 + idx * 66;
      fillCard(ctx, padX + 20, ry, halfW - 40, 56, 12, ep.subCard, ep.hairline);

      ctx.fillStyle = ep.ink;
      ctx.font = `700 14.5px ${FONT_SANS}`;
      ctx.fillText(fitText(ctx, item.name, halfW - 150), padX + 34, ry + 20);

      const adjDesc = item.adjust === true
        ? `放假${item.daysOff}天 · 补班 ${(item.workdays || []).join("、")}`
        : `放假${item.daysOff}天 · 不调休`;
      ctx.fillStyle = item.adjust === true ? ep.amber : ep.inkMuted;
      ctx.font = `500 11.5px ${FONT_SANS}`;
      ctx.fillText(fitText(ctx, adjDesc, halfW - 125), padX + 34, ry + 41);

      ctx.fillStyle = ep.primaryText;
      ctx.font = `800 18px ${FONT_NUM}`;
      ctx.textAlign = "right";
      ctx.fillText(`${item.daysLeft}天`, padX + halfW - 34, ry + 29);
      ctx.textAlign = "left";
    });

    // --- Right: 今日热搜焦点 & 摸鱼节奏 ---
    fillCard(ctx, gx, y, halfW, lifeH, 20, ep.card, ep.border);
    ctx.fillStyle = ep.inkMuted;
    ctx.font = `700 13.5px ${FONT_SANS}`;
    ctx.fillText("今日热搜焦点", gx + 24, y + 30);

    drawPill(ctx, gx + halfW - 22, y + 18, "Top 3 速览", {
      bg: ep.primarySoft,
      color: ep.primaryText,
      fontSize: 11.5,
      height: 23,
      padX: 9,
      alignRight: true,
    });

    // Pick 3 clean diverse hot topics (1 Baidu, 1 Douyin, 1 Weibo or top 3 available)
    const pf = bundle.hot?.platforms || {};
    const topHot = [];
    const pickFirst = (arr, src) => {
      const found = (arr || []).find((it) => !it.isTop && it.title && !topHot.some((x) => x.title === it.title));
      if (found) topHot.push({ title: found.title, src });
    };
    pickFirst(pf.baidu, "百度");
    pickFirst(pf.douyin, "抖音");
    pickFirst(pf.weibo, "微博");
    // Fill up to 3 if any platform empty
    for (const srcList of [pf.baidu, pf.douyin, pf.weibo]) {
      for (const it of (srcList || [])) {
        if (topHot.length >= 3) break;
        if (!it.isTop && it.title && !topHot.some((x) => x.title === it.title)) {
          topHot.push({ title: it.title, src: "热榜" });
        }
      }
    }

    topHot.slice(0, 3).forEach((item, idx) => {
      const hy = y + 58 + idx * 46;
      const numCol = idx === 0 ? ep.rise : idx === 1 ? ep.amber : ep.primaryText;
      ctx.fillStyle = numCol;
      ctx.font = `800 15px ${FONT_NUM}`;
      ctx.fillText(`0${idx + 1}`, gx + 24, hy + 16);

      ctx.fillStyle = ep.ink;
      ctx.font = `600 14.5px ${FONT_SANS}`;
      ctx.fillText(fitText(ctx, item.title, halfW - 110), gx + 54, hy + 16);

      drawPill(ctx, gx + halfW - 22, hy + 5, item.src, {
        bg: ep.subCard,
        color: ep.inkMuted,
        fontSize: 11,
        height: 21,
        padX: 7,
        alignRight: true,
        border: ep.hairline,
      });
    });

    // Hairline + Calm Workday Rhythm (Friday + Payday)
    ctx.strokeStyle = ep.hairline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(gx + 24, y + 206);
    ctx.lineTo(gx + halfW - 24, y + 206);
    ctx.stroke();

    const wd = now.getDay();
    const friVal = wd === 5 ? "就是今天!" : (wd === 0 || wd === 6 ? "周末中" : `${5 - wd} 天`);
    const todayZero = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const pd = Math.min(31, Math.max(1, Number(bundle.workCfg?.payday) || 15));
    const lastDayThis = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    let targetPay = new Date(now.getFullYear(), now.getMonth(), Math.min(pd, lastDayThis));
    if (targetPay < todayZero) {
      const lastDayNext = new Date(now.getFullYear(), now.getMonth() + 2, 0).getDate();
      targetPay = new Date(now.getFullYear(), now.getMonth() + 1, Math.min(pd, lastDayNext));
    }
    const payDiff = Math.round((targetPay - todayZero) / 86400000);
    const payVal = payDiff === 0 ? "今天发薪!" : `${payDiff} 天`;

    const rBoxW = (halfW - 40 - 12) / 2;
    const rBoxY = y + 222;
    [
      { label: "距离周五", val: friVal, sub: wd === 5 ? "准备开启周末" : "稳步推进中" },
      { label: "下个发薪日", val: payVal, sub: `每月 ${pd} 日发薪` },
    ].forEach((rc, idx) => {
      const rx = gx + 20 + idx * (rBoxW + 12);
      fillCard(ctx, rx, rBoxY, rBoxW, 64, 12, ep.subCard, ep.hairline);
      ctx.fillStyle = ep.inkMuted;
      ctx.font = `500 11.5px ${FONT_SANS}`;
      ctx.fillText(rc.label, rx + 14, rBoxY + 19);
      ctx.fillStyle = ep.ink;
      ctx.font = `800 18px ${FONT_NUM}`;
      ctx.fillText(rc.val, rx + 14, rBoxY + 44);
    });

    // -----------------------------------------------------------------------
    // 5. Row 4: Serene Daily Quote Card
    // -----------------------------------------------------------------------
    y += lifeH + 20;
    const quoteH = 118;
    fillCard(ctx, padX, y, innerW, quoteH, 20, ep.quoteBg, ep.border);

    ctx.fillStyle = ep.primarySoft;
    ctx.font = `800 58px Georgia, serif`;
    ctx.textBaseline = "top";
    ctx.fillText("“", padX + 22, y + 8);

    const qText = bundle.quote?.text || $("dailyQuoteText")?.textContent || "慢一点没有关系，只要方向对了，每一步都算数。";
    const qAuthor = bundle.quote?.author ? `—— ${bundle.quote.author}${bundle.quote.source && bundle.quote.source !== "每日一句" ? ` · ${bundle.quote.source}` : ""}` : "—— 每日一言";

    ctx.fillStyle = ep.ink;
    ctx.font = `600 16.5px ${FONT_SANS}`;
    ctx.textBaseline = "middle";
    const qLines = wrapLines(ctx, qText, innerW - 110, 2);
    qLines.forEach((ln, li) => {
      ctx.fillText(ln, padX + 64, y + (qLines.length === 1 ? 46 : 36 + li * 27));
    });

    ctx.fillStyle = ep.inkMuted;
    ctx.font = `500 12.5px ${FONT_SANS}`;
    ctx.textAlign = "right";
    ctx.fillText(fitText(ctx, qAuthor, innerW - 88), padX + innerW - 24, y + 92);
    ctx.textAlign = "left";

    // -----------------------------------------------------------------------
    // 6. Minimal Editorial Footer
    // -----------------------------------------------------------------------
    const footY = H - 34;
    ctx.fillStyle = ep.inkMuted;
    ctx.font = `500 12px ${FONT_SANS}`;
    ctx.fillText("生活晴雨表 · 今日一图速览（实时同步 · 仅供参考）", padX + 4, footY);
    ctx.textAlign = "right";
    ctx.font = `600 12px ${FONT_NUM}`;
    ctx.fillText("47.104.172.244/oil", W - padX - 4, footY);
    ctx.textAlign = "left";

    return {
      canvas,
      filename: `今日速览_${bundle.city}_${fileDateStamp()}.png`,
      title: "今日一图速览",
    };
  }

  // =========================================================================
  // Preview Modal Controller & Export Actions
  // =========================================================================
  function generateCurrentShot() {
    if (!activeShotType) return;
    const pal = getPalette(activeShotStyle);
    let result;
    if (activeShotType === "digest") result = renderDailyDigestPoster(pal, cachedDigestBundle);
    else if (activeShotType === "oil") result = renderOilPoster(pal);
    else if (activeShotType === "gold") result = renderGoldPoster(pal);
    else if (activeShotType === "stocks") result = renderStocksPoster(pal);
    else if (activeShotType === "holidays") result = renderHolidaysPoster(pal);
    else return;

    activeFilename = result.filename;
    activeDataUrl = result.canvas.toDataURL("image/png");
    $("shareShotTitle").textContent = `${result.title} · 一键截图`;
    const img = $("shareShotPreviewImg");
    img.src = activeDataUrl;
    img.alt = result.title;

    result.canvas.toBlob((blob) => {
      activeBlob = blob;
    }, "image/png");
  }

  async function openShareShot(type) {
    activeShotType = type;
    if (type === "digest") {
      showToast("正在汇聚今日油价、金价、股市与节日数据…");
      try {
        cachedDigestBundle = await fetchDigestBundle();
        generateCurrentShot();
      } catch (err) {
        showToast(err.message || "生成今日一图失败，请稍后重试");
        return;
      }
    } else {
      try {
        generateCurrentShot();
      } catch (err) {
        if ((type === "gold" || type === "stocks") && window.AppShell?.refreshModule) {
          showToast("正在同步最新行情，即将生成截图…");
          try {
            await window.AppShell.refreshModule(type);
            generateCurrentShot();
          } catch (err2) {
            showToast(err2.message || "当前数据加载中，请稍后再试");
            return;
          }
        } else {
          showToast(err.message || "当前数据加载中，请稍后再试");
          return;
        }
      }
    }

    const modal = $("shareShotModal");
    if (modal) {
      modal.hidden = false;
      modal.setAttribute("aria-hidden", "false");
    }
    syncStyleButtons();
  }

  function closeShareShot() {
    const modal = $("shareShotModal");
    if (modal) {
      modal.hidden = true;
      modal.setAttribute("aria-hidden", "true");
    }
  }

  function syncStyleButtons() {
    $("shareShotStyleGroup")?.querySelectorAll("[data-shot-style]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.shotStyle === activeShotStyle);
    });
  }

  function downloadShotPng() {
    if (!activeDataUrl) return;
    const a = document.createElement("a");
    a.href = activeDataUrl;
    a.download = activeFilename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast(`已保存高清图片：${activeFilename}`);
  }

  async function copyShotPng() {
    if (!activeBlob) {
      showToast("图片准备中，请再点一次");
      return;
    }
    try {
      if (navigator.clipboard && window.ClipboardItem && window.isSecureContext) {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": activeBlob })]);
        showToast("高清截图已复制到剪贴板，可直接粘贴发送");
        return;
      }
      throw new Error("INSECURE_CONTEXT");
    } catch {
      showToast("当前页面非 HTTPS，请点「保存高清 PNG」或右键/长按图片复制");
    }
  }

  function bindShotEvents() {
    document.querySelectorAll("[data-shot-type]").forEach((btn) => {
      btn.addEventListener("click", () => openShareShot(btn.dataset.shotType));
    });

    $("closeShareShotModal")?.addEventListener("click", closeShareShot);
    $("shareShotModal")?.addEventListener("click", (e) => {
      if (e.target === $("shareShotModal")) closeShareShot();
    });
    $("shareShotDownloadBtn")?.addEventListener("click", downloadShotPng);
    $("shareShotCopyBtn")?.addEventListener("click", copyShotPng);

    $("shareShotStyleGroup")?.querySelectorAll("[data-shot-style]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeShotStyle = btn.dataset.shotStyle;
        syncStyleButtons();
        try {
          generateCurrentShot();
        } catch (err) {
          showToast(err.message || "生成失败");
        }
      });
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && $("shareShotModal") && !$("shareShotModal").hidden) {
        closeShareShot();
      }
    });
  }

  bindShotEvents();
})();
