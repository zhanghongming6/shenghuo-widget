/* ==========================================================================
   生活晴雨表 · 高拟真中国刮刮乐体验引擎 (8款主流真票 · 65%法定返奖率)
   包含：实体纸票印刷纹理 + 金属拉丝覆膜 + 锯齿硬币笔刷 + 银屑物理粒子 +
         Web Audio 实时刮擦/撕票/中奖音效 + 整本连刮 + 战绩账本 + 官方奖级公示
   ========================================================================== */
(() => {
  "use strict";

  const STATS_KEY = "life_hub_scratch_stats_v1";
  const POOL_SIZE = 1000000;

  // =========================================================================
  // 1. 8 Mainstream Real Chinese Scratch-Off Tickets (Exact 65.00% RTP)
  // =========================================================================
  const TICKETS = [
    {
      id: "xixiangfeng-10",
      name: "喜相逢",
      shortName: "喜相逢 10元",
      org: "中国福利彩票 · 刮刮乐",
      orgShort: "福彩",
      isTc: false,
      price: 10,
      maxPrize: 300000,
      maxLabel: "30万元",
      accent: "#dc2626",
      bgA: "#fff5f5",
      bgB: "#fffbeb",
      grad: "linear-gradient(135deg, #e11d48, #991b1b)",
      foilTone: "silver",
      foilLabel: "刮开区 · 祝您喜相逢",
      ruleShort: "刮出「喜」中下方奖金 · 刮出「囍」中奖金×2 · 兼中兼得",
      type: "symbol-grid",
      cols: 5,
      cells: 10,
      compact: false,
      winSymbols: [
        { sym: "喜", mult: 1 },
        { sym: "囍", mult: 2 },
      ],
      decoySymbols: ["福", "禄", "寿", "安", "康", "顺", "发", "吉", "祥", "瑞", "旺", "财", "和", "美"],
      baitAmounts: [10, 20, 30, 50, 100, 200, 500, 1000, 10000, 300000],
      // Exact sum = 6,500,000 / 10,000,000 = 65.00%
      tiers: [
        { level: "一等奖", prize: 300000, count: 1 },
        { level: "二等奖", prize: 10000, count: 15 },
        { level: "三等奖", prize: 1000, count: 150 },
        { level: "四等奖", prize: 500, count: 400 },
        { level: "五等奖", prize: 200, count: 1500 },
        { level: "六等奖", prize: 100, count: 4500 },
        { level: "七等奖", prize: 50, count: 14000 },
        { level: "八等奖", prize: 30, count: 25000 },
        { level: "九等奖", prize: 20, count: 75000 },
        { level: "十等奖", prize: 10, count: 200000 },
      ],
    },
    {
      id: "xixiangfeng-20",
      name: "喜相逢·豪装",
      shortName: "喜相逢 20元",
      org: "中国福利彩票 · 刮刮乐",
      orgShort: "福彩",
      isTc: false,
      price: 20,
      maxPrize: 800000,
      maxLabel: "80万元",
      accent: "#be123c",
      bgA: "#fff1f2",
      bgB: "#fef3c7",
      grad: "linear-gradient(135deg, #be123c, #7f1d1d)",
      foilTone: "gold",
      foilLabel: "刮开区 · 20次中奖机会",
      ruleShort: "刮出「喜」中下方奖金 · 刮出「囍」中奖金×2 · 20格兼中兼得",
      type: "symbol-grid",
      cols: 5,
      cells: 20,
      compact: true,
      winSymbols: [
        { sym: "喜", mult: 1 },
        { sym: "囍", mult: 2 },
      ],
      decoySymbols: ["福", "禄", "寿", "安", "康", "顺", "发", "吉", "祥", "瑞", "旺", "财", "鹤", "莲"],
      baitAmounts: [20, 40, 60, 100, 200, 500, 1000, 10000, 50000, 800000],
      // Exact sum = 13,000,000 / 20,000,000 = 65.00%
      tiers: [
        { level: "一等奖", prize: 800000, count: 1 },
        { level: "二等奖", prize: 50000, count: 6 },
        { level: "三等奖", prize: 10000, count: 20 },
        { level: "四等奖", prize: 1000, count: 300 },
        { level: "五等奖", prize: 500, count: 800 },
        { level: "六等奖", prize: 200, count: 3500 },
        { level: "七等奖", prize: 100, count: 12000 },
        { level: "八等奖", prize: 60, count: 25000 },
        { level: "九等奖", prize: 40, count: 85000 },
        { level: "十等奖", prize: 20, count: 210000 },
      ],
    },
    {
      id: "xixiangfeng-30",
      name: "喜相逢·百万",
      shortName: "喜相逢 30元",
      org: "中国福利彩票 · 刮刮乐",
      orgShort: "福彩",
      isTc: false,
      price: 30,
      maxPrize: 1000000,
      maxLabel: "100万元",
      accent: "#9f1239",
      bgA: "#fff1f2",
      bgB: "#fde68a",
      grad: "linear-gradient(135deg, #9f1239, #4c0519)",
      foilTone: "gold",
      foilLabel: "百万尊享 · 30次中奖机会",
      ruleShort: "刮出「喜」中下方奖金 · 刮出「囍」中奖金×2 · 最高100万",
      type: "symbol-grid",
      cols: 6,
      cells: 30,
      compact: true,
      winSymbols: [
        { sym: "喜", mult: 1 },
        { sym: "囍", mult: 2 },
      ],
      decoySymbols: ["福", "禄", "寿", "安", "康", "顺", "发", "吉", "祥", "瑞", "旺", "财", "尊", "荣"],
      baitAmounts: [30, 50, 60, 100, 200, 500, 1000, 10000, 100000, 1000000],
      // Exact sum = 19,500,000 / 30,000,000 = 65.00%
      tiers: [
        { level: "一等奖", prize: 1000000, count: 1 },
        { level: "二等奖", prize: 100000, count: 4 },
        { level: "三等奖", prize: 10000, count: 40 },
        { level: "四等奖", prize: 1000, count: 500 },
        { level: "五等奖", prize: 500, count: 1400 },
        { level: "六等奖", prize: 200, count: 6000 },
        { level: "七等奖", prize: 100, count: 20000 },
        { level: "八等奖", prize: 60, count: 70000 },
        { level: "九等奖", prize: 50, count: 44000 },
        { level: "十等奖", prize: 30, count: 230000 },
      ],
    },
    {
      id: "haoyun-10",
      name: "好运十倍",
      shortName: "好运十倍 10元",
      org: "中国福利彩票 · 刮刮乐",
      orgShort: "福彩",
      isTc: false,
      price: 10,
      maxPrize: 400000,
      maxLabel: "40万元",
      accent: "#a21caf",
      bgA: "#fdf4ff",
      bgB: "#fffbeb",
      grad: "linear-gradient(135deg, #c026d3, #701a75)",
      foilTone: "silver",
      foilLabel: "刮开中奖号码与5局我的号码",
      ruleShort: "「我的号码」与「中奖号码」相同即中该局奖金 · 刮出「10」中10倍！",
      type: "match-rows",
      winNumCount: 1,
      rowCount: 5,
      numsPerRow: 4,
      specialToken: "10",
      specialMult: 10,
      zoneTagClass: "",
      baitAmounts: [10, 20, 50, 100, 200, 500, 1000, 10000, 400000],
      // Exact sum = 6,500,000 / 10,000,000 = 65.00%
      tiers: [
        { level: "一等奖", prize: 400000, count: 1 },
        { level: "二等奖", prize: 10000, count: 15 },
        { level: "三等奖", prize: 1000, count: 150 },
        { level: "四等奖", prize: 500, count: 400 },
        { level: "五等奖", prize: 200, count: 1500 },
        { level: "六等奖", prize: 100, count: 6000 },
        { level: "七等奖", prize: 50, count: 16000 },
        { level: "八等奖", prize: 20, count: 105000 },
        { level: "九等奖", prize: 10, count: 180000 },
      ],
    },
    {
      id: "shibei-10",
      name: "十倍幸运",
      shortName: "十倍幸运 10元",
      org: "中国体育彩票 · 顶呱刮",
      orgShort: "体彩",
      isTc: true,
      price: 10,
      maxPrize: 250000,
      maxLabel: "25万元",
      accent: "#059669",
      bgA: "#ecfdf5",
      bgB: "#fefce8",
      grad: "linear-gradient(135deg, #10b981, #065f46)",
      foilTone: "silver",
      foilLabel: "顶呱刮 · 刮出相同号或双鱼×10",
      ruleShort: "「我的号码」与「中奖号码」相同即中 · 刮出「🐟双鱼」中该行×10倍！",
      type: "match-rows",
      winNumCount: 2,
      rowCount: 6,
      numsPerRow: 3,
      specialToken: "🐟双鱼",
      specialMult: 10,
      zoneTagClass: "is-green",
      baitAmounts: [10, 20, 30, 50, 100, 500, 1000, 10000, 250000],
      // Exact sum = 6,500,000 / 10,000,000 = 65.00%
      tiers: [
        { level: "一等奖", prize: 250000, count: 1 },
        { level: "二等奖", prize: 10000, count: 20 },
        { level: "三等奖", prize: 1000, count: 200 },
        { level: "四等奖", prize: 500, count: 500 },
        { level: "五等奖", prize: 100, count: 8000 },
        { level: "六等奖", prize: 50, count: 18000 },
        { level: "七等奖", prize: 30, count: 30000 },
        { level: "八等奖", prize: 20, count: 60000 },
        { level: "九等奖", prize: 10, count: 180000 },
      ],
    },
    {
      id: "fajiangjin-2",
      name: "发奖金",
      shortName: "发奖金 2元",
      org: "中国福利彩票 · 刮刮乐",
      orgShort: "福彩",
      isTc: false,
      price: 2,
      maxPrize: 30000,
      maxLabel: "3万元",
      accent: "#ea580c",
      bgA: "#fff7ed",
      bgB: "#fefce8",
      grad: "linear-gradient(135deg, #f97316, #c2410c)",
      foilTone: "silver",
      foilLabel: "刮开九宫格 · 3个相同金额即中",
      ruleShort: "刮开覆盖膜，出现 3 个相同金额即中得该金额！国民解压神票",
      type: "match-3",
      cols: 3,
      cells: 9,
      baitAmounts: [2, 4, 10, 20, 50, 100, 200, 1000, 30000],
      // Exact sum = 1,300,000 / 2,000,000 = 65.00%
      tiers: [
        { level: "一等奖", prize: 30000, count: 1 },
        { level: "二等奖", prize: 1000, count: 30 },
        { level: "三等奖", prize: 200, count: 200 },
        { level: "四等奖", prize: 100, count: 500 },
        { level: "五等奖", prize: 50, count: 1200 },
        { level: "六等奖", prize: 20, count: 4500 },
        { level: "七等奖", prize: 10, count: 16000 },
        { level: "八等奖", prize: 4, count: 100000 },
        { level: "九等奖", prize: 2, count: 220000 },
      ],
    },
    {
      id: "dajidali-10",
      name: "大吉大利",
      shortName: "大吉大利 10元",
      org: "中国体育彩票 · 顶呱刮",
      orgShort: "体彩",
      isTc: true,
      price: 10,
      maxPrize: 250000,
      maxLabel: "25万元",
      accent: "#dc2626",
      bgA: "#fef2f2",
      bgB: "#fef3c7",
      grad: "linear-gradient(135deg, #ef4444, #b91c1c)",
      foilTone: "gold",
      foilLabel: "刮出「吉」×1 ·「大吉」×2 ·「大利」×5",
      ruleShort: "刮出「吉」单倍、「大吉」×2、「大利」×5！红金爆款兼中兼得",
      type: "symbol-grid",
      cols: 4,
      cells: 12,
      compact: false,
      winSymbols: [
        { sym: "吉", mult: 1 },
        { sym: "大吉", mult: 2 },
        { sym: "大利", mult: 5 },
      ],
      decoySymbols: ["🏮", "🪙", "🧨", "🧧", "🍊", "🎐", "平安", "如意", "兴旺", "顺遂", "元宝", "团圆"],
      baitAmounts: [10, 20, 50, 100, 200, 500, 1000, 10000, 250000],
      // Exact sum = 6,500,000 / 10,000,000 = 65.00%
      tiers: [
        { level: "一等奖", prize: 250000, count: 1 },
        { level: "二等奖", prize: 10000, count: 20 },
        { level: "三等奖", prize: 1000, count: 250 },
        { level: "四等奖", prize: 500, count: 400 },
        { level: "五等奖", prize: 200, count: 1500 },
        { level: "六等奖", prize: 100, count: 6000 },
        { level: "七等奖", prize: 50, count: 16000 },
        { level: "八等奖", prize: 20, count: 95000 },
        { level: "九等奖", prize: 10, count: 200000 },
      ],
    },
    {
      id: "horse-50",
      name: "骏马迎春·丙午",
      shortName: "丙午马 50元",
      org: "2026丙午生肖 · 典藏黑金",
      orgShort: "生肖",
      isTc: false,
      price: 50,
      maxPrize: 1000000,
      maxLabel: "100万元",
      accent: "#b45309",
      bgA: "#fffbeb",
      bgB: "#fef2f2",
      grad: "linear-gradient(135deg, #d97706, #451a03)",
      foilTone: "gold",
      foilLabel: "2026丙午黑金典藏 · 双玩法最高100万",
      ruleShort: "玩法1：对中奖号码 · 玩法2：刮出「🐎」×1 /「👑」×5 /「🏆」×10",
      type: "dual-horse",
      baitAmounts: [50, 100, 200, 500, 1000, 5000, 10000, 100000, 1000000],
      // Exact sum = 32,500,000 / 50,000,000 = 65.00%
      tiers: [
        { level: "一等奖", prize: 1000000, count: 1 },
        { level: "二等奖", prize: 100000, count: 10 },
        { level: "三等奖", prize: 10000, count: 100 },
        { level: "四等奖", prize: 5000, count: 200 },
        { level: "五等奖", prize: 1000, count: 1500 },
        { level: "六等奖", prize: 500, count: 4000 },
        { level: "七等奖", prize: 200, count: 15000 },
        { level: "八等奖", prize: 100, count: 90000 },
        { level: "九等奖", prize: 50, count: 260000 },
      ],
    },
  ];

  // =========================================================================
  // 2. Utilities: Uppercase RMB, Verification Codes, Secure Random
  // =========================================================================
  const CN_MONEY_MAP = {
    2: "贰元", 4: "肆元", 5: "伍元", 10: "壹拾元", 15: "壹拾伍元",
    20: "贰拾元", 25: "贰拾伍元", 30: "叁拾元", 40: "肆拾元", 50: "伍拾元",
    60: "陆拾元", 100: "壹佰元", 200: "贰佰元", 250: "贰佰伍", 500: "伍佰元",
    1000: "壹仟元", 5000: "伍仟元", 10000: "壹万元", 30000: "叁万元",
    50000: "伍万元", 100000: "壹拾万元", 250000: "贰拾伍万", 300000: "叁拾万元",
    400000: "肆拾万元", 800000: "捌拾万元", 1000000: "壹佰万元",
  };

  function cnMoney(n) {
    if (CN_MONEY_MAP[n]) return CN_MONEY_MAP[n];
    if (n >= 10000) return `${Math.round(n / 10000)}万元`;
    return `${n}元`;
  }

  function fmtPrize(n) {
    return "¥" + Number(n || 0).toLocaleString("en-US");
  }

  // Authentic Chinese lottery 3-letter secret code style printed subtly under foil
  function secretCodeFor(prize) {
    if (!prize) return ["V00", "NUL", "ZRO", "K00"][randInt(0, 3)];
    if (prize === 2) return "TWO";
    if (prize === 4) return "FOR";
    if (prize === 10) return "TEN";
    if (prize === 20) return "TWY";
    if (prize === 30) return "THY";
    if (prize === 40) return "FRY";
    if (prize === 50) return "FIF";
    if (prize === 60) return "SIX";
    if (prize === 100) return "OHD";
    if (prize === 200) return "THD";
    if (prize === 500) return "FHD";
    if (prize === 1000) return "OTS";
    if (prize >= 10000) return "BIG";
    return "WIN";
  }

  function secureRand() {
    if (window.crypto && window.crypto.getRandomValues) {
      const a = new Uint32Array(1);
      window.crypto.getRandomValues(a);
      return a[0] / 4294967296;
    }
    return Math.random();
  }

  function randInt(min, max) {
    return Math.floor(secureRand() * (max - min + 1)) + min;
  }

  function pick(arr) {
    return arr[randInt(0, arr.length - 1)];
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = randInt(0, i);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function genSerial(ticket) {
    const p1 = ticket.isTc ? "TC" : "FC";
    const batch = String(randInt(2601, 2699));
    const mid = String(randInt(100000, 999999));
    const idx = String(randInt(1, 50)).padStart(3, "0");
    return `${p1}-${batch}-${mid}-${idx}`;
  }

  // =========================================================================
  // 3. Exact 65% RTP Ticket Prize Sampler & Realistic Face Generator
  // =========================================================================
  function drawPrizeTier(ticket) {
    const r = Math.floor(secureRand() * POOL_SIZE);
    let acc = 0;
    for (const t of ticket.tiers) {
      acc += t.count;
      if (r < acc) return { prize: t.prize, level: t.level };
    }
    return { prize: 0, level: "未中奖" };
  }

  function splitPrizeIntoHits(totalPrize, ticket, maxHits = 3) {
    if (totalPrize <= 0) return [];
    const base = ticket.price;
    const winSyms = ticket.winSymbols || [{ sym: "喜", mult: 1 }];
    const doubleSym = winSyms.find((s) => s.mult === 2);
    const fiveSym = winSyms.find((s) => s.mult === 5);

    // Try authentic multiplier hits or multi-cell split!
    const roll = secureRand();
    // Single 5x hit when divisible
    if (fiveSym && totalPrize >= base * 5 && totalPrize % 5 === 0 && roll < 0.35) {
      return [{ sym: fiveSym.sym, mult: 5, shownAmt: totalPrize / 5, realAmt: totalPrize }];
    }
    // Single 2x hit (like 囍!) when divisible and sensible
    if (doubleSym && totalPrize >= base && totalPrize % 2 === 0 && roll < 0.42) {
      const half = totalPrize / 2;
      if (half >= Math.max(5, base / 2)) {
        return [{ sym: doubleSym.sym, mult: 2, shownAmt: half, realAmt: totalPrize }];
      }
    }
    // Multi-cell split (2~3 hits summing to exact totalPrize, very realistic!)
    if (maxHits >= 2 && totalPrize >= base * 2 && totalPrize <= 1000 && roll > 0.55) {
      const parts = [];
      let rem = totalPrize;
      const numHits = Math.min(maxHits, totalPrize >= base * 3 ? randInt(2, 3) : 2);
      for (let i = 0; i < numHits - 1; i++) {
        const halfUnit = Math.max(base, Math.floor(rem / (numHits - i) / base) * base);
        if (halfUnit > 0 && rem - halfUnit >= base) {
          parts.push(halfUnit);
          rem -= halfUnit;
        }
      }
      if (rem > 0) parts.push(rem);
      return parts.map((p) => {
        if (doubleSym && p % 2 === 0 && p / 2 >= base / 2 && secureRand() < 0.35) {
          return { sym: doubleSym.sym, mult: 2, shownAmt: p / 2, realAmt: p };
        }
        return { sym: winSyms[0].sym, mult: 1, shownAmt: p, realAmt: p };
      });
    }
    return [{ sym: winSyms[0].sym, mult: 1, shownAmt: totalPrize, realAmt: totalPrize }];
  }

  function generateTicketFace(ticket) {
    const drawn = drawPrizeTier(ticket);
    const totalPrize = drawn.prize;
    const serial = genSerial(ticket);
    const secret = secretCodeFor(totalPrize);

    if (ticket.type === "symbol-grid") {
      const hits = splitPrizeIntoHits(totalPrize, ticket, Math.min(4, Math.floor(ticket.cells / 4)));
      const cells = [];
      for (const h of hits) {
        cells.push({
          sym: h.sym,
          mult: h.mult,
          amt: h.shownAmt,
          winAmt: h.realAmt,
          isWin: true,
        });
      }
      while (cells.length < ticket.cells) {
        // Put tempting high amounts on decoy cells just like real tickets!
        const decoyAmt = pick(ticket.baitAmounts);
        cells.push({
          sym: pick(ticket.decoySymbols),
          mult: 1,
          amt: decoyAmt,
          winAmt: 0,
          isWin: false,
        });
      }
      return {
        ticket,
        serial,
        secret,
        totalPrize,
        level: drawn.level,
        cells: shuffle(cells),
      };
    }

    if (ticket.type === "match-3") {
      // 9 cells: if winning, EXACTLY 3 cells show totalPrize, other 6 cells show at most 2 of any other amount!
      const cells = [];
      const others = ticket.baitAmounts.filter((a) => a !== totalPrize);
      if (totalPrize > 0) {
        for (let i = 0; i < 3; i++) {
          cells.push({ amt: totalPrize, isWin: true, winAmt: i === 0 ? totalPrize : 0 });
        }
      }
      const counts = {};
      while (cells.length < 9) {
        const cand = pick(others);
        if ((counts[cand] || 0) < 2) {
          counts[cand] = (counts[cand] || 0) + 1;
          cells.push({ amt: cand, isWin: false, winAmt: 0 });
        }
      }
      return {
        ticket,
        serial,
        secret,
        totalPrize,
        level: drawn.level,
        cells: shuffle(cells),
      };
    }

    if (ticket.type === "match-rows") {
      // Pick distinct winning numbers 01..39 (avoid 10 if specialToken is "10")
      const poolNums = [];
      for (let n = 1; n <= 39; n++) {
        if (ticket.specialToken === "10" && n === 10) continue;
        poolNums.push(String(n).padStart(2, "0"));
      }
      const shuffledPool = shuffle(poolNums);
      const winNums = shuffledPool.slice(0, ticket.winNumCount);
      const nonWinPool = shuffledPool.slice(ticket.winNumCount);

      // Distribute totalPrize across 1..2 rows
      const rowWins = new Array(ticket.rowCount).fill(null);
      if (totalPrize > 0) {
        const useSpecial = totalPrize >= ticket.price * 10 && totalPrize % 10 === 0 && secureRand() < 0.45;
        if (useSpecial) {
          const rIdx = randInt(0, ticket.rowCount - 1);
          rowWins[rIdx] = { shownAmt: totalPrize / 10, mult: 10, special: true, realAmt: totalPrize };
        } else if (totalPrize >= ticket.price * 2 && totalPrize <= 500 && secureRand() < 0.35) {
          const idxs = shuffle([...Array(ticket.rowCount).keys()]).slice(0, 2);
          const p1 = ticket.price;
          const p2 = totalPrize - p1;
          rowWins[idxs[0]] = { shownAmt: p1, mult: 1, special: false, realAmt: p1 };
          rowWins[idxs[1]] = { shownAmt: p2, mult: 1, special: false, realAmt: p2 };
        } else {
          const rIdx = randInt(0, ticket.rowCount - 1);
          rowWins[rIdx] = { shownAmt: totalPrize, mult: 1, special: false, realAmt: totalPrize };
        }
      }

      const rows = [];
      for (let r = 0; r < ticket.rowCount; r++) {
        const rw = rowWins[r];
        const rowNums = shuffle(nonWinPool).slice(0, ticket.numsPerRow).map((n) => ({ text: n, isHit: false, isSpecial: false }));
        if (rw) {
          const slot = randInt(0, rowNums.length - 1);
          if (rw.special) {
            rowNums[slot] = { text: ticket.specialToken, isHit: true, isSpecial: true };
          } else {
            rowNums[slot] = { text: pick(winNums), isHit: true, isSpecial: false };
          }
          rows.push({ idx: r + 1, nums: rowNums, amt: rw.shownAmt, mult: rw.mult, isWin: true, winAmt: rw.realAmt });
        } else {
          rows.push({ idx: r + 1, nums: rowNums, amt: pick(ticket.baitAmounts), mult: 1, isWin: false, winAmt: 0 });
        }
      }
      return {
        ticket,
        serial,
        secret,
        totalPrize,
        level: drawn.level,
        winNums,
        rows,
      };
    }

    // Dual-mode 2026 Horse Zodiac ¥50 ticket
    const poolNums = shuffle(Array.from({ length: 45 }, (_, i) => String(i + 1).padStart(2, "0")));
    const winNums = poolNums.slice(0, 3);
    const nonWin = poolNums.slice(3);
    const horseDecoys = ["福", "旺", "禄", "财", "顺", "吉", "祥", "瑞", "兴", "发"];

    let z1Prize = 0;
    let z2Prize = 0;
    if (totalPrize > 0) {
      if (totalPrize >= 100 && secureRand() < 0.4) {
        z1Prize = 50;
        z2Prize = totalPrize - 50;
      } else if (secureRand() < 0.5) {
        z1Prize = totalPrize;
      } else {
        z2Prize = totalPrize;
      }
    }

    // Zone 1: 4 rows x 3 nums
    const rows = [];
    const winRowIdx = z1Prize > 0 ? randInt(0, 3) : -1;
    for (let r = 0; r < 4; r++) {
      const nums = shuffle(nonWin).slice(0, 3).map((n) => ({ text: n, isHit: false, isSpecial: false }));
      if (r === winRowIdx) {
        nums[randInt(0, 2)] = { text: pick(winNums), isHit: true, isSpecial: false };
        rows.push({ idx: r + 1, nums, amt: z1Prize, mult: 1, isWin: true, winAmt: z1Prize });
      } else {
        rows.push({ idx: r + 1, nums, amt: pick(ticket.baitAmounts), mult: 1, isWin: false, winAmt: 0 });
      }
    }

    // Zone 2: 6 symbol cells (🐎 x1, 👑 x5, 🏆 x10)
    const z2Cells = [];
    if (z2Prize > 0) {
      if (z2Prize >= 500 && z2Prize % 10 === 0 && secureRand() < 0.45) {
        z2Cells.push({ sym: "🏆", mult: 10, amt: z2Prize / 10, winAmt: z2Prize, isWin: true });
      } else if (z2Prize >= 250 && z2Prize % 5 === 0 && secureRand() < 0.45) {
        z2Cells.push({ sym: "👑", mult: 5, amt: z2Prize / 5, winAmt: z2Prize, isWin: true });
      } else {
        z2Cells.push({ sym: "🐎", mult: 1, amt: z2Prize, winAmt: z2Prize, isWin: true });
      }
    }
    while (z2Cells.length < 6) {
      z2Cells.push({ sym: pick(horseDecoys), mult: 1, amt: pick(ticket.baitAmounts), winAmt: 0, isWin: false });
    }

    return {
      ticket,
      serial,
      secret,
      totalPrize,
      level: drawn.level,
      winNums,
      rows,
      z2Cells: shuffle(z2Cells),
    };
  }

  // =========================================================================
  // 4. Web Audio Procedural Sound Engine (Zero external assets, ultra crisp!)
  // =========================================================================
  class ScratchAudio {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.noiseBuf = null;
      this.scrapeNode = null;
      this.scrapeGain = null;
      this.scrapeFilter = null;
      this.stopTimer = null;
    }

    ensure() {
      if (this.muted) return null;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!this.ctx) {
        this.ctx = new AC();
        // Pre-bake 1.5s textured scraping noise buffer
        const len = Math.floor(this.ctx.sampleRate * 1.5);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          // Slight metallic grit + pink tilt
          last = (last + 0.08 * white) / 1.08;
          const grit = Math.random() < 0.04 ? (Math.random() * 2 - 1) * 0.9 : 0;
          data[i] = (white * 0.45 + last * 0.8 + grit) * 0.6;
        }
        this.noiseBuf = buf;
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    pulseScrape(speedPx) {
      const ctx = this.ensure();
      if (!ctx || !this.noiseBuf) return;
      const now = ctx.currentTime;
      if (!this.scrapeNode) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        src.loop = true;

        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 2400;
        bp.Q.value = 1.6;

        const hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 1100;

        const gain = ctx.createGain();
        gain.gain.value = 0.0001;

        src.connect(bp);
        bp.connect(hp);
        hp.connect(gain);
        gain.connect(ctx.destination);
        src.start();

        this.scrapeNode = src;
        this.scrapeFilter = bp;
        this.scrapeGain = gain;
      }

      const norm = Math.min(1, Math.max(0.08, speedPx / 38));
      const targetVol = 0.04 + norm * 0.14;
      const targetFreq = 1800 + norm * 2400 + (Math.random() - 0.5) * 350;
      this.scrapeGain.gain.cancelScheduledValues(now);
      this.scrapeGain.gain.setTargetAtTime(targetVol, now, 0.02);
      this.scrapeFilter.frequency.setTargetAtTime(targetFreq, now, 0.025);

      clearTimeout(this.stopTimer);
      this.stopTimer = setTimeout(() => this.stopScrape(), 65);
    }

    stopScrape() {
      if (!this.ctx || !this.scrapeGain) return;
      const now = this.ctx.currentTime;
      this.scrapeGain.gain.cancelScheduledValues(now);
      this.scrapeGain.gain.setTargetAtTime(0.0001, now, 0.03);
    }

    playTear() {
      const ctx = this.ensure();
      if (!ctx || !this.noiseBuf) return;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(1400, now);
      bp.frequency.exponentialRampToValueAtTime(3800, now + 0.16);
      bp.Q.value = 1.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.16, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      src.connect(bp); bp.connect(g); g.connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.21);
    }

    playWinFanfare(isBig = false) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = isBig
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98]
        : [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = isBig ? "triangle" : "sine";
        const t0 = now + i * 0.075;
        osc.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(isBig ? 0.16 : 0.12, t0 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + (isBig ? 0.5 : 0.34));
        osc.connect(g); g.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + (isBig ? 0.52 : 0.36));
      });
    }

    playLoseSoft() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      [330, 261.6].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        const t0 = now + i * 0.09;
        osc.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.06, t0 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.24);
      });
    }
  }

  // =========================================================================
  // 5. Persistent Experience Wallet & Stats
  // =========================================================================
  function defaultStats() {
    return {
      balance: 1000,
      bought: 0,
      spent: 0,
      won: 0,
      winCount: 0,
      bestWin: 0,
      bestTicket: "",
      history: [],
    };
  }

  function loadStats() {
    try {
      const raw = JSON.parse(localStorage.getItem(STATS_KEY) || "null");
      if (raw && typeof raw === "object") {
        return { ...defaultStats(), ...raw, history: Array.isArray(raw.history) ? raw.history.slice(0, 60) : [] };
      }
    } catch {}
    return defaultStats();
  }

  function saveStats(st) {
    try {
      localStorage.setItem(STATS_KEY, JSON.stringify(st));
      if (window.desktopWidget && window.desktopWidget.broadcastStorage) {
        window.desktopWidget.broadcastStorage();
      }
    } catch {}
  }

  // =========================================================================
  // 6. Tool Cursor SVG (1元硬币 / 塑料刮片 / 指尖)
  // =========================================================================
  const TOOL_SVGS = {
    coin: `<svg viewBox="0 0 64 64" width="44" height="44">
      <defs>
        <radialGradient id="sgCoinG" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stop-color="#f8fafc"/>
          <stop offset="45%" stop-color="#cbd5e1"/>
          <stop offset="82%" stop-color="#94a3b8"/>
          <stop offset="100%" stop-color="#64748b"/>
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="29" fill="url(#sgCoinG)" stroke="#475569" stroke-width="2.5"/>
      <circle cx="32" cy="32" r="24" fill="none" stroke="#f1f5f9" stroke-width="1.5" stroke-dasharray="3 2"/>
      <text x="32" y="38" text-anchor="middle" font-size="22" font-weight="900" fill="#334155" font-family="serif">1元</text>
      <text x="32" y="51" text-anchor="middle" font-size="7.5" font-weight="700" fill="#475569">YI YUAN</text>
    </svg>`,
    scraper: `<svg viewBox="0 0 64 64" width="48" height="48">
      <defs>
        <linearGradient id="sgScrG" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#ef4444"/>
          <stop offset="100%" stop-color="#991b1b"/>
        </linearGradient>
      </defs>
      <path d="M12 10 L52 10 Q56 10 56 15 L50 48 Q49 54 42 54 L22 54 Q15 54 14 48 L8 15 Q8 10 12 10 Z" fill="url(#sgScrG)" stroke="#fde047" stroke-width="2.5"/>
      <rect x="15" y="45" width="34" height="6" rx="2" fill="#e2e8f0"/>
      <text x="32" y="33" text-anchor="middle" font-size="11" font-weight="900" fill="#fef08a">刮片</text>
    </svg>`,
    finger: `<svg viewBox="0 0 64 64" width="40" height="40">
      <circle cx="32" cy="32" r="16" fill="rgba(254,215,170,0.9)" stroke="#9a3412" stroke-width="2.5"/>
      <path d="M22 25 Q32 16 42 25 L41 31 Q32 25 23 31 Z" fill="#fff7ed" stroke="#fdba74" stroke-width="1.2"/>
    </svg>`,
  };

  // =========================================================================
  // 7. Mountable Interactive Scratch Hall Component
  // =========================================================================
  function mount(container, opts = {}) {
    if (!container) return null;
    const standalone = Boolean(opts.standalone);
    const audio = new ScratchAudio();
    let stats = loadStats();
    let activeTicketId = opts.ticketId || TICKETS[0].id;
    let currentFace = null;
    let revealed = false;
    let scratchedRatio = 0;
    let tool = "coin"; // coin | scraper | finger
    let sideTab = "tiers"; // tiers | ledger
    let bookState = null; // { total, idx, spent, won }
    let particles = [];
    let confetti = [];
    let rafId = null;
    let isPointerDown = false;
    let lastPt = null;
    let checkCounter = 0;
    let foilCtx = null;
    let fxCtx = null;
    let foilW = 0;
    let foilH = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let securityScratched = false;
    let sweepRaf = null;
    let toastTimer = null;

    const getTicket = () => TICKETS.find((t) => t.id === activeTicketId) || TICKETS[0];

    container.innerHTML = `
      <div class="sg-root ${standalone ? "sg-standalone" : ""}" id="sgRoot">
        <div class="sg-topbar">
          <div class="sg-brand">
            <div class="sg-brand-badge">刮</div>
            <div>
              <div class="sg-brand-title">
                <span>真实刮刮乐体验厅</span>
                <span class="sg-rtp-pill">法定 65% 真实返奖率</span>
              </div>
              <div class="sg-brand-sub">8款福彩/体彩主流真票 · 金属拉丝覆膜 · 实时刮擦音效与银屑物理粒子</div>
            </div>
          </div>
          <div class="sg-wallet-bar">
            <div class="sg-stat-chip"><span class="lb">体验金</span><span class="vl" data-sg="balance">¥1,000</span></div>
            <div class="sg-stat-chip"><span class="lb">净盈亏</span><span class="vl" data-sg="net">¥0</span></div>
            <div class="sg-stat-chip"><span class="lb">实测返奖</span><span class="vl" data-sg="rtp">--</span></div>
            <button type="button" class="sg-top-btn" data-sg-act="refill" title="免费补充体验金至 ¥1,000">💰 免费补金</button>
            <button type="button" class="sg-top-btn" data-sg-act="mute" title="开关刮擦与中奖音效">🔊 音效开</button>
          </div>
        </div>

        <div class="sg-shelf-wrap">
          <div class="sg-shelf" data-sg="shelf"></div>
        </div>

        <div class="sg-stage-grid">
          <div class="sg-counter-mat">
            <div class="sg-counter-toolbar">
              <div class="sg-tools-group" role="radiogroup" aria-label="选择刮票工具">
                <button type="button" class="sg-tool-btn active" data-sg-tool="coin">🪙 1元硬币</button>
                <button type="button" class="sg-tool-btn" data-sg-tool="scraper">💳 刮片(快)</button>
                <button type="button" class="sg-tool-btn" data-sg-tool="finger">💅 指尖</button>
              </div>
              <div class="sg-action-group">
                <button type="button" class="sg-btn sg-btn-ghost" data-sg-act="reveal-all">✨ 一键全刮</button>
                <button type="button" class="sg-btn sg-btn-primary" data-sg-act="new-ticket">🎟️ 撕一张新票</button>
                <button type="button" class="sg-btn sg-btn-danger" data-sg-act="buy-book">📦 整本10张</button>
              </div>
            </div>

            <div class="sg-book-banner" data-sg="bookBanner" hidden></div>

            <div class="sg-ticket-stage" data-sg="ticketStage"></div>

            <div class="sg-progress-hint">
              <span>刮开进度</span>
              <div class="sg-progress-track"><div class="sg-progress-fill" data-sg="progFill"></div></div>
              <span data-sg="progText">0%</span>
            </div>

            <div class="sg-result-ribbon is-lose" data-sg="resultRibbon" hidden></div>
          </div>

          <div class="sg-side-col">
            <div class="sg-panel-card">
              <div class="sg-card-head">
                <div>
                  <div class="sg-card-title" data-sg="sideTitle">官方真实奖级表</div>
                  <div class="sg-card-sub" data-sg="sideSub">100万张标准奖组 · 理论返奖率 65.00%</div>
                </div>
                <div class="sg-mini-tabs">
                  <button type="button" class="sg-mini-tab active" data-sg-stab="tiers">奖级表</button>
                  <button type="button" class="sg-mini-tab" data-sg-stab="ledger">战绩账本</button>
                </div>
              </div>
              <div data-sg="sideBody"></div>
            </div>

            <div class="sg-panel-card">
              <div class="sg-card-head">
                <div class="sg-card-title">📊 个人体验战绩</div>
                <button type="button" class="sg-mini-tab" data-sg-act="reset-stats" title="清零战绩重新开始">重置</button>
              </div>
              <div class="sg-kpi-grid" data-sg="kpiGrid"></div>
              <div class="sg-notice-tip">
                💡 <b>真实概率提示：</b>国内即开票法定返奖率为 <b>65%</b>（约每 3 张中 1 张小奖，头奖概率约百万分之一；单注超 1 万元依法代扣 20% 偶然所得税）。本模拟器 100% 还原真实数学期望，娱乐解压，理性购彩！
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const root = container.querySelector("#sgRoot");
    const q = (sel) => root.querySelector(`[data-sg="${sel}"]`);

    function showToast(msg) {
      if (!standalone && window.AppShell && window.AppShell.showToast) {
        window.AppShell.showToast(msg);
        return;
      }
      let el = document.querySelector(".sg-toast");
      if (!el) {
        el = document.createElement("div");
        el.className = "sg-toast";
        document.body.appendChild(el);
      }
      el.textContent = msg;
      el.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
    }

    function renderShelf() {
      const shelf = q("shelf");
      shelf.innerHTML = TICKETS.map((t) => `
        <button type="button" class="sg-ticket-tab ${t.id === activeTicketId ? "active" : ""}"
          data-sg-pick="${t.id}"
          style="--tab-accent:${t.accent};--tab-bg-a:${t.bgA};--tab-bg-b:${t.bgB};--tab-grad:${t.grad}">
          <div class="sg-tab-badge"><span>¥${t.price}</span><small>${t.orgShort}</small></div>
          <div class="sg-tab-info">
            <div class="sg-tab-name">${t.name}</div>
            <div class="sg-tab-meta">
              <span class="sg-tab-org ${t.isTc ? "is-tc" : ""}">${t.orgShort}</span>
              <span>最高${t.maxLabel}</span>
            </div>
          </div>
        </button>
      `).join("");
    }

    function renderTopStats() {
      q("balance").textContent = fmtPrize(stats.balance);
      const net = stats.won - stats.spent;
      const netEl = q("net");
      netEl.textContent = `${net >= 0 ? "+" : "-"}${fmtPrize(Math.abs(net))}`;
      netEl.className = `vl ${net > 0 ? "pos" : net < 0 ? "neg" : ""}`;
      const rtpEl = q("rtp");
      if (stats.spent > 0) {
        const pct = (stats.won / stats.spent) * 100;
        rtpEl.textContent = `${pct.toFixed(1)}%`;
        rtpEl.className = `vl ${pct >= 100 ? "pos" : ""}`;
      } else {
        rtpEl.textContent = "65.0%";
        rtpEl.className = "vl";
      }

      const hitRate = stats.bought > 0 ? ((stats.winCount / stats.bought) * 100).toFixed(1) + "%" : "--";
      q("kpiGrid").innerHTML = `
        <div class="sg-kpi"><div class="sg-kpi-lb">累计刮票</div><div class="sg-kpi-vl">${stats.bought} 张</div></div>
        <div class="sg-kpi"><div class="sg-kpi-lb">实测中奖面</div><div class="sg-kpi-vl">${hitRate}</div></div>
        <div class="sg-kpi"><div class="sg-kpi-lb">累计投入 / 回血</div><div class="sg-kpi-vl">¥${stats.spent} / ¥${stats.won}</div></div>
        <div class="sg-kpi"><div class="sg-kpi-lb">单张最高纪录</div><div class="sg-kpi-vl ${stats.bestWin > 0 ? "pos" : ""}">${stats.bestWin > 0 ? fmtPrize(stats.bestWin) : "--"}</div></div>
      `;
    }

    function renderSidePanel() {
      const t = getTicket();
      const titleEl = q("sideTitle");
      const subEl = q("sideSub");
      const bodyEl = q("sideBody");

      root.querySelectorAll("[data-sg-stab]").forEach((b) => {
        b.classList.toggle("active", b.dataset.sgStab === sideTab);
      });

      if (sideTab === "tiers") {
        const totalWin = t.tiers.reduce((a, b) => a + b.count, 0);
        const hitPct = ((totalWin / POOL_SIZE) * 100).toFixed(2);
        titleEl.textContent = `《${t.name}》真实奖级表`;
        subEl.textContent = `面值 ¥${t.price} · 中奖面 ${hitPct}% · 返奖率 65.00%`;
        bodyEl.innerHTML = `
          <table class="sg-tier-table">
            <thead>
              <tr><th>奖级</th><th>单注奖金</th><th style="text-align:right">中奖概率</th></tr>
            </thead>
            <tbody>
              ${t.tiers.map((tr) => {
                const odds = Math.round(POOL_SIZE / tr.count);
                const pct = ((tr.count / POOL_SIZE) * 100).toFixed(tr.count < 100 ? 4 : 2);
                return `<tr>
                  <td>${tr.level}</td>
                  <td class="sg-tier-prize">${fmtPrize(tr.prize)}</td>
                  <td class="sg-tier-prob">${tr.count < 500 ? `1 / ${odds.toLocaleString()}` : `${pct}%`}</td>
                </tr>`;
              }).join("")}
            </tbody>
          </table>
        `;
      } else {
        titleEl.textContent = "最近刮票历史记录";
        subEl.textContent = `共记录最近 ${stats.history.length} 张（自动保存）`;
        if (!stats.history.length) {
          bodyEl.innerHTML = `<div style="padding:24px 0;text-align:center;color:#94a3b8;font-size:12px;">还没有刮票记录，快用硬币刮开第一张吧！</div>`;
        } else {
          bodyEl.innerHTML = `
            <div class="sg-hist-list">
              ${stats.history.map((h) => `
                <div class="sg-hist-item ${h.prize > 0 ? "is-win" : ""}">
                  <div class="sg-hist-left">
                    <div class="sg-hist-name">${h.name} · ¥${h.price}</div>
                    <div class="sg-hist-meta">${h.time} · ${h.level}${h.tax > 0 ? ` · 扣税¥${h.tax}` : ""}</div>
                  </div>
                  <div class="sg-hist-amt ${h.prize > 0 ? "win" : "lose"}">
                    ${h.prize > 0 ? `+${fmtPrize(h.prize)}` : "未中奖"}
                  </div>
                </div>
              `).join("")}
            </div>
          `;
        }
      }
    }

    function renderBookBanner() {
      const el = q("bookBanner");
      if (!bookState) {
        el.hidden = true;
        return;
      }
      el.hidden = false;
      const net = bookState.won - bookState.spent;
      el.innerHTML = `
        <span>📦 整本连刮模式：第 <b>${bookState.idx} / ${bookState.total}</b> 张</span>
        <span>本本投入 ¥${bookState.spent} · 已中 <b>¥${bookState.won}</b> (${net >= 0 ? "+" : ""}${net})</span>
      `;
    }

    // Build authentic printed paper HTML under the foil
    function buildUnderlayHtml(face) {
      const t = face.ticket;
      if (t.type === "symbol-grid") {
        return `
          <div class="sg-cell-grid cols-${t.cols}">
            ${face.cells.map((c) => `
              <div class="sg-cell ${t.compact ? "is-compact" : ""}" data-win-cell="${c.isWin ? "1" : "0"}">
                ${c.mult > 1 ? `<span class="sg-cell-mult">×${c.mult}</span>` : ""}
                <div class="sg-cell-sym">${c.sym}</div>
                <div class="sg-cell-amt">${fmtPrize(c.amt)}</div>
                <div class="sg-cell-amt-cn">${cnMoney(c.amt)}</div>
              </div>
            `).join("")}
          </div>
          <div class="sg-secret-code">${face.secret}</div>
        `;
      }
      if (t.type === "match-3") {
        return `
          <div class="sg-cell-grid cols-3">
            ${face.cells.map((c) => `
              <div class="sg-cell is-match3" data-win-cell="${c.isWin ? "1" : "0"}">
                <div class="sg-cell-sym">${fmtPrize(c.amt)}</div>
                <div class="sg-cell-amt-cn" style="margin-top:4px;font-size:10.5px;">${cnMoney(c.amt)}</div>
              </div>
            `).join("")}
          </div>
          <div class="sg-secret-code">${face.secret}</div>
        `;
      }
      if (t.type === "match-rows") {
        return `
          <div class="sg-zone-header"><span class="sg-zone-tag ${t.zoneTagClass}">中奖号码</span></div>
          <div class="sg-win-nums-bar">
            ${face.winNums.map((n) => `<div class="sg-win-ball">${n}</div>`).join("")}
          </div>
          <div class="sg-zone-header"><span class="sg-zone-tag ${t.zoneTagClass}">我的号码（每局独立对奖）</span></div>
          <div class="sg-rows-list">
            ${face.rows.map((r) => `
              <div class="sg-num-row" data-win-cell="${r.isWin ? "1" : "0"}">
                <span class="sg-row-idx">第${r.idx}局</span>
                <div class="sg-row-nums">
                  ${r.nums.map((n) => `<span class="sg-num-tok" data-hit-tok="${n.isHit ? "1" : "0"}" data-sp-tok="${n.isSpecial ? "1" : "0"}">${n.text}</span>`).join("")}
                </div>
                <span class="sg-row-prize">${fmtPrize(r.amt)}${r.mult > 1 ? "×10" : ""}</span>
              </div>
            `).join("")}
          </div>
          <div class="sg-secret-code">${face.secret}</div>
        `;
      }
      // Dual horse 50
      return `
        <div class="sg-zone-header"><span class="sg-zone-tag is-gold">玩法一 · 幸运马蹄（中奖号码）</span></div>
        <div class="sg-win-nums-bar">
          ${face.winNums.map((n) => `<div class="sg-win-ball">${n}</div>`).join("")}
        </div>
        <div class="sg-rows-list">
          ${face.rows.map((r) => `
            <div class="sg-num-row" data-win-cell="${r.isWin ? "1" : "0"}">
              <span class="sg-row-idx">马蹄${r.idx}</span>
              <div class="sg-row-nums">
                ${r.nums.map((n) => `<span class="sg-num-tok" data-hit-tok="${n.isHit ? "1" : "0"}">${n.text}</span>`).join("")}
              </div>
              <span class="sg-row-prize">${fmtPrize(r.amt)}</span>
            </div>
          `).join("")}
        </div>
        <div class="sg-dual-divider">
          <div class="sg-zone-header"><span class="sg-zone-tag is-gold">玩法二 · 马到成功（🐎×1 · 👑×5 · 🏆×10）</span></div>
          <div class="sg-cell-grid cols-3">
            ${face.z2Cells.map((c) => `
              <div class="sg-cell is-compact" data-win-cell="${c.isWin ? "1" : "0"}">
                ${c.mult > 1 ? `<span class="sg-cell-mult">×${c.mult}</span>` : ""}
                <div class="sg-cell-sym">${c.sym}</div>
                <div class="sg-cell-amt">${fmtPrize(c.amt)}</div>
              </div>
            `).join("")}
          </div>
        </div>
        <div class="sg-secret-code">${face.secret}</div>
      `;
    }

    // Paint Hyper-Realistic Brushed Metallic Foil onto Canvas
    function paintFoil(canvas, ticket) {
      const rect = canvas.getBoundingClientRect();
      foilW = Math.max(200, Math.round(rect.width));
      foilH = Math.max(150, Math.round(rect.height));
      canvas.width = Math.round(foilW * dpr);
      canvas.height = Math.round(foilH * dpr);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = "source-over";

      // 1. Metallic base gradient (Silver or Champagne Gold latex foil)
      const g = ctx.createLinearGradient(0, 0, foilW, foilH);
      if (ticket.foilTone === "gold") {
        g.addColorStop(0, "#d6b97a");
        g.addColorStop(0.28, "#f0dc9c");
        g.addColorStop(0.52, "#c6a35c");
        g.addColorStop(0.76, "#ead391");
        g.addColorStop(1, "#b48d44");
      } else {
        g.addColorStop(0, "#aeb6c2");
        g.addColorStop(0.25, "#dce2ea");
        g.addColorStop(0.5, "#9ca5b3");
        g.addColorStop(0.78, "#d4dbe4");
        g.addColorStop(1, "#8d97a6");
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, foilW, foilH);

      // 2. Brushed diagonal micro-sheen streaks
      ctx.save();
      ctx.strokeStyle = ticket.foilTone === "gold" ? "rgba(255,250,230,0.22)" : "rgba(255,255,255,0.22)";
      ctx.lineWidth = 1;
      for (let x = -foilH; x < foilW + foilH; x += 6) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + foilH * 0.45, foilH);
        ctx.stroke();
      }
      ctx.restore();

      // 3. Fine metallic latex speckle grain
      ctx.save();
      for (let i = 0; i < 650; i++) {
        const px = Math.random() * foilW;
        const py = Math.random() * foilH;
        const bright = Math.random() > 0.5;
        ctx.fillStyle = bright ? "rgba(255,255,255,0.18)" : "rgba(15,23,42,0.10)";
        ctx.fillRect(px, py, 1.4, 1.4);
      }
      ctx.restore();

      // 4. Printed official lottery security guilloché pattern on top of coating
      ctx.save();
      ctx.strokeStyle = ticket.foilTone === "gold" ? "rgba(120, 53, 15, 0.16)" : "rgba(51, 65, 85, 0.14)";
      ctx.lineWidth = 1;
      const step = 28;
      for (let y = 14; y < foilH; y += step) {
        for (let x = 14; x < foilW; x += step) {
          ctx.beginPath();
          ctx.arc(x, y, 8, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();

      // 5. Crisp printed foil overlay watermark text
      ctx.save();
      ctx.fillStyle = ticket.foilTone === "gold" ? "rgba(92, 38, 12, 0.52)" : "rgba(30, 41, 59, 0.5)";
      ctx.font = "900 18px 'PingFang SC', 'Microsoft YaHei', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(ticket.foilLabel, foilW / 2, foilH / 2 - 12);
      ctx.font = "700 12px 'PingFang SC', 'Microsoft YaHei', sans-serif";
      ctx.fillStyle = ticket.foilTone === "gold" ? "rgba(92, 38, 12, 0.38)" : "rgba(30, 41, 59, 0.38)";
      ctx.fillText("按住鼠标 / 手指拖动硬币刮开覆膜", foilW / 2, foilH / 2 + 14);
      ctx.restore();

      foilCtx = ctx;
    }

    // Jagged physical coin-edge brush stamp
    function scratchStroke(x0, y0, x1, y1) {
      if (!foilCtx || revealed) return;
      const radius = tool === "scraper" ? 26 : tool === "finger" ? 13 : 19;
      const dx = x1 - x0;
      const dy = y1 - y0;
      const dist = Math.hypot(dx, dy);
      const steps = Math.max(1, Math.ceil(dist / 3.5));

      foilCtx.save();
      foilCtx.globalCompositeOperation = "destination-out";

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = x0 + dx * t;
        const py = y0 + dy * t;

        // Core coin contact ellipse + organic jagged micro-lobes around rim
        foilCtx.beginPath();
        foilCtx.arc(px, py, radius * 0.86, 0, Math.PI * 2);
        foilCtx.fill();

        const lobes = tool === "scraper" ? 5 : 4;
        for (let k = 0; k < lobes; k++) {
          const ang = Math.random() * Math.PI * 2;
          const off = radius * (0.28 + Math.random() * 0.42);
          const r2 = radius * (0.22 + Math.random() * 0.25);
          foilCtx.beginPath();
          foilCtx.arc(px + Math.cos(ang) * off, py + Math.sin(ang) * off, r2, 0, Math.PI * 2);
          foilCtx.fill();
        }
      }
      foilCtx.restore();

      // Spawn metallic foil curl shavings!
      const tone = currentFace && currentFace.ticket.foilTone === "gold" ? "gold" : "silver";
      const flakeCount = Math.min(8, Math.max(2, Math.round(dist / 4)));
      for (let i = 0; i < flakeCount; i++) {
        const ang = Math.atan2(dy, dx) + (Math.random() - 0.5) * 2.4;
        const spd = 1.2 + Math.random() * 3.8;
        particles.push({
          x: x1 + (Math.random() - 0.5) * radius,
          y: y1 + (Math.random() - 0.5) * radius,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 1.4,
          w: 2.2 + Math.random() * 4.5,
          h: 1.4 + Math.random() * 2.4,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.32,
          life: 1,
          tone,
        });
      }

      audio.pulseScrape(dist);
      startFxLoop();

      checkCounter++;
      if (checkCounter % 7 === 0) {
        updateScratchedProgress();
      }
    }

    function updateScratchedProgress() {
      if (!foilCtx || !foilW || !foilH || revealed) return;
      const img = foilCtx.getImageData(0, 0, Math.round(foilW * dpr), Math.round(foilH * dpr)).data;
      // Sample every 16th pixel for instant zero-jank measurement
      const stride = 16 * 4;
      let cleared = 0;
      let total = 0;
      for (let i = 3; i < img.length; i += stride) {
        total++;
        if (img[i] < 96) cleared++;
      }
      scratchedRatio = total ? cleared / total : 0;
      const pct = Math.min(100, Math.round((scratchedRatio / 0.68) * 100));
      q("progFill").style.width = `${pct}%`;
      q("progText").textContent = `${pct}%`;

      if (scratchedRatio >= 0.66) {
        finalizeReveal();
      }
    }

    function spawnConfetti(big) {
      const count = big ? 110 : 52;
      const colors = ["#fde047", "#ef4444", "#fb923c", "#34d399", "#60a5fa", "#f472b6", "#fffbeb"];
      for (let i = 0; i < count; i++) {
        confetti.push({
          x: foilW * (0.15 + Math.random() * 0.7),
          y: foilH * 0.35,
          vx: (Math.random() - 0.5) * (big ? 9 : 6),
          vy: -3 - Math.random() * (big ? 8 : 5),
          w: 4 + Math.random() * 5,
          h: 3 + Math.random() * 4,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.28,
          color: pick(colors),
          life: 1,
        });
      }
      startFxLoop();
    }

    function startFxLoop() {
      if (rafId) return;
      const step = () => {
        if (!fxCtx) { rafId = null; return; }
        fxCtx.clearRect(0, 0, foilW, foilH);

        // Metallic foil shavings
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.24; // gravity
          p.vx *= 0.97;
          p.rot += p.vrot;
          p.life -= 0.032;
          if (p.life <= 0 || p.y > foilH + 16) {
            particles.splice(i, 1);
            continue;
          }
          fxCtx.save();
          fxCtx.translate(p.x, p.y);
          fxCtx.rotate(p.rot);
          fxCtx.globalAlpha = Math.max(0, p.life);
          fxCtx.fillStyle = p.tone === "gold"
            ? (i % 2 === 0 ? "#f0dc9c" : "#b48d44")
            : (i % 2 === 0 ? "#e2e8f0" : "#64748b");
          fxCtx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          fxCtx.restore();
        }

        // Win confetti
        for (let i = confetti.length - 1; i >= 0; i--) {
          const c = confetti[i];
          c.x += c.vx;
          c.y += c.vy;
          c.vy += 0.2;
          c.vx *= 0.99;
          c.rot += c.vrot;
          c.life -= 0.012;
          if (c.life <= 0 || c.y > foilH + 24) {
            confetti.splice(i, 1);
            continue;
          }
          fxCtx.save();
          fxCtx.translate(c.x, c.y);
          fxCtx.rotate(c.rot);
          fxCtx.globalAlpha = Math.min(1, c.life * 1.4);
          fxCtx.fillStyle = c.color;
          fxCtx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
          fxCtx.restore();
        }

        if (particles.length || confetti.length) {
          rafId = requestAnimationFrame(step);
        } else {
          rafId = null;
        }
      };
      rafId = requestAnimationFrame(step);
    }

    function finalizeReveal() {
      if (revealed || !currentFace) return;
      revealed = true;
      audio.stopScrape();
      clearTimeout(sweepRaf);

      const stage = q("ticketStage");
      const playShell = stage.querySelector(".sg-play-shell");
      const foilCanvas = stage.querySelector(".sg-foil-canvas");
      const coinEl = stage.querySelector(".sg-coin-cursor");
      if (playShell) playShell.classList.add("is-revealed");
      if (foilCanvas) {
        foilCanvas.style.opacity = "0";
        foilCanvas.style.pointerEvents = "none";
      }
      if (coinEl) coinEl.classList.remove("is-visible");

      q("progFill").style.width = "100%";
      q("progText").textContent = "已全部刮开";

      // Highlight winning cells & numbers
      stage.querySelectorAll('[data-win-cell="1"]').forEach((el) => el.classList.add("is-win-hit"));
      stage.querySelectorAll('[data-hit-tok="1"]').forEach((el) => el.classList.add("is-hit"));
      stage.querySelectorAll('[data-sp-tok="1"]').forEach((el) => el.classList.add("is-special"));

      const prize = currentFace.totalPrize;
      const t = currentFace.ticket;
      // Statutory 20% personal income tax on single-ticket wins > ¥10,000
      const tax = prize > 10000 ? Math.round(prize * 0.2) : 0;
      const netPrize = prize - tax;

      stats.bought += 1;
      stats.won += netPrize;
      stats.balance += netPrize;
      if (prize > 0) {
        stats.winCount += 1;
        if (prize > stats.bestWin) {
          stats.bestWin = prize;
          stats.bestTicket = t.name;
        }
      }
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;
      stats.history.unshift({
        name: t.name,
        price: t.price,
        prize,
        tax,
        level: currentFace.level,
        time: timeStr,
      });
      if (stats.history.length > 60) stats.history.length = 60;
      saveStats(stats);

      if (bookState) {
        bookState.won += netPrize;
        renderBookBanner();
      }

      const rib = q("resultRibbon");
      rib.hidden = false;
      const isBig = prize >= t.price * 5;
      if (prize > 0) {
        rib.className = `sg-result-ribbon ${isBig ? "is-jackpot" : "is-win"}`;
        rib.innerHTML = `
          <div>
            <div>${isBig ? "🎆 爆出大奖！！" : "🎉 恭喜中奖！"} · ${currentFace.level}${tax > 0 ? `（税后实得 ${fmtPrize(netPrize)}，已依法代扣20%偶然所得税 ${fmtPrize(tax)}）` : ""}</div>
          </div>
          <div class="sg-res-amt">+${fmtPrize(prize)}</div>
        `;
        audio.playWinFanfare(isBig);
        spawnConfetti(isBig);
      } else {
        rib.className = "sg-result-ribbon is-lose";
        rib.innerHTML = `
          <div>😅 差一点点！感谢您为社会公益贡献了 ¥${(t.price * 0.2).toFixed(1)} 公益金</div>
          <div style="font-size:12px;opacity:.8">暗码 ${currentFace.secret}</div>
        `;
        audio.playLoseSoft();
      }

      // If in book mode and finished last ticket, show summary toast
      if (bookState && bookState.idx >= bookState.total) {
        const bNet = bookState.won - bookState.spent;
        const bRtp = ((bookState.won / bookState.spent) * 100).toFixed(1);
        showToast(`📦 整本${bookState.total}张刮完！投入¥${bookState.spent} 回血¥${bookState.won} (${bNet >= 0 ? "+" : ""}${bNet}，实测返奖${bRtp}%)`);
      }

      renderTopStats();
      renderSidePanel();
    }

    // Animated fast sweep for "一键全刮" (timer-driven so background/hidden tabs never stall)
    function animateSweepReveal() {
      if (revealed || !foilCtx) return;
      clearTimeout(sweepRaf);
      let y = 18;
      let dir = 1;
      const step = () => {
        if (revealed) return;
        const xStart = dir > 0 ? 12 : foilW - 12;
        const xEnd = dir > 0 ? foilW - 12 : 12;
        scratchStroke(xStart, y, xEnd, y + 6);
        y += 28;
        dir *= -1;
        if (y < foilH + 10) {
          sweepRaf = setTimeout(step, 22);
        } else {
          finalizeReveal();
        }
      };
      step();
    }

    function issueNewTicket(isBookNext = false) {
      const t = getTicket();
      if (!isBookNext) {
        if (bookState && bookState.idx < bookState.total) {
          // Continue book!
          isBookNext = true;
        } else {
          bookState = null;
          renderBookBanner();
        }
      }

      if (isBookNext && bookState) {
        bookState.idx += 1;
        renderBookBanner();
      } else {
        if (stats.balance < t.price) {
          showToast("体验金不足！已为您免费补满至 ¥1,000 继续畅玩~");
          stats.balance = 1000;
        }
        stats.balance -= t.price;
        stats.spent += t.price;
        saveStats(stats);
      }

      revealed = false;
      scratchedRatio = 0;
      securityScratched = false;
      checkCounter = 0;
      particles = [];
      confetti = [];
      clearTimeout(sweepRaf);

      currentFace = generateTicketFace(t);
      audio.playTear();

      const rib = q("resultRibbon");
      rib.hidden = true;
      q("progFill").style.width = "0%";
      q("progText").textContent = "0%";

      const stage = q("ticketStage");
      stage.innerHTML = `
        <div class="sg-ticket" data-skin="${t.id}">
          <div class="sg-ticket-pattern" aria-hidden="true"></div>
          <div class="sg-t-head">
            <div class="sg-t-org"><span>${t.isTc ? "🏅" : "🧧"}</span><span>${t.org}</span></div>
            <div class="sg-t-price-stamp">
              <span class="sg-t-price-pill">面值 ¥${t.price}</span>
              <span class="sg-t-max">最高奖金 ${t.maxLabel}</span>
            </div>
          </div>
          <div class="sg-t-banner">
            <div class="sg-t-title">${t.name}</div>
            <div class="sg-t-subtitle">${t.ruleShort}</div>
          </div>

          <div class="sg-play-shell" data-sg="playShell">
            <div class="sg-underlay">${buildUnderlayHtml(currentFace)}</div>
            <canvas class="sg-foil-canvas" data-sg="foilCanvas"></canvas>
            <canvas class="sg-fx-canvas" data-sg="fxCanvas"></canvas>
            <div class="sg-coin-cursor" data-sg="coinCursor">
              <div class="sg-coin-inner" data-sg="coinInner">${TOOL_SVGS[tool]}</div>
            </div>
          </div>

          <div class="sg-t-footer">
            <div>
              <div class="sg-t-serial">NO.${currentFace.serial}</div>
              <div class="sg-t-rules-mini">本票仅供娱乐体验 · 数学返奖率严格还原 65%</div>
            </div>
            <div class="sg-security-box" data-sg-act="security-scratch" title="实体店验奖保安区（好奇点点看）">
              保安区<br/>刮开无效
            </div>
          </div>
        </div>
      `;

      // Init canvases right after layout paint (setTimeout avoids RAF throttling in hidden tabs)
      setTimeout(() => {
        const foilCanvas = stage.querySelector('[data-sg="foilCanvas"]');
        const fxCanvas = stage.querySelector('[data-sg="fxCanvas"]');
        if (!foilCanvas || !fxCanvas) return;
        paintFoil(foilCanvas, t);
        fxCanvas.width = Math.round(foilW * dpr);
        fxCanvas.height = Math.round(foilH * dpr);
        fxCtx = fxCanvas.getContext("2d");
        fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        bindScratchPointer(stage);
      }, 0);

      renderTopStats();
      renderSidePanel();
    }

    function startBookMode() {
      const t = getTicket();
      const total = 10;
      const cost = t.price * total;
      if (stats.balance < cost) {
        stats.balance += cost;
        showToast(`体验金不足，已自动赠送 ¥${cost} 体验金开启整本连刮！`);
      }
      stats.balance -= cost;
      stats.spent += cost;
      saveStats(stats);
      bookState = { total, idx: 0, spent: cost, won: 0 };
      showToast(`📦 已拆开一整本《${t.name}》（共10张 · ¥${cost}），开刮！`);
      issueNewTicket(true);
    }

    function bindScratchPointer(stage) {
      const playShell = stage.querySelector('[data-sg="playShell"]');
      const foilCanvas = stage.querySelector('[data-sg="foilCanvas"]');
      const coinEl = stage.querySelector('[data-sg="coinCursor"]');
      const coinInner = stage.querySelector('[data-sg="coinInner"]');
      if (!playShell || !foilCanvas) return;

      const getPos = (e) => {
        const rect = foilCanvas.getBoundingClientRect();
        return {
          x: Math.max(0, Math.min(rect.width, e.clientX - rect.left)),
          y: Math.max(0, Math.min(rect.height, e.clientY - rect.top)),
        };
      };

      const updateCoin = (x, y, dx, dy, pressing) => {
        if (!coinEl || revealed) return;
        coinEl.style.left = `${x}px`;
        coinEl.style.top = `${y}px`;
        coinEl.classList.add("is-visible");
        const tilt = Math.max(-28, Math.min(28, dx * 1.4));
        const sc = pressing ? 0.9 : 1;
        const rotX = pressing ? 22 : 0;
        coinInner.style.transform = `rotate(${tilt - 14}deg) scale(${sc}) translateY(${pressing ? 2 : -2}px) skewX(${rotX * 0.2}deg)`;
      };

      foilCanvas.addEventListener("pointerdown", (e) => {
        if (revealed) return;
        e.preventDefault();
        foilCanvas.setPointerCapture(e.pointerId);
        isPointerDown = true;
        const pt = getPos(e);
        lastPt = pt;
        updateCoin(pt.x, pt.y, 0, 0, true);
        scratchStroke(pt.x, pt.y, pt.x + 0.5, pt.y + 0.5);
      });

      foilCanvas.addEventListener("pointermove", (e) => {
        if (revealed) return;
        const pt = getPos(e);
        const dx = lastPt ? pt.x - lastPt.x : 0;
        const dy = lastPt ? pt.y - lastPt.y : 0;
        updateCoin(pt.x, pt.y, dx, dy, isPointerDown);
        if (isPointerDown && lastPt) {
          scratchStroke(lastPt.x, lastPt.y, pt.x, pt.y);
        }
        lastPt = pt;
      });

      const endDrag = () => {
        if (!isPointerDown) return;
        isPointerDown = false;
        audio.stopScrape();
        if (lastPt) updateCoin(lastPt.x, lastPt.y, 0, 0, false);
        updateScratchedProgress();
      };

      foilCanvas.addEventListener("pointerup", endDrag);
      foilCanvas.addEventListener("pointercancel", endDrag);
      foilCanvas.addEventListener("pointerleave", () => {
        if (!isPointerDown && coinEl) coinEl.classList.remove("is-visible");
      });
    }

    // Event Delegation on Root
    root.addEventListener("click", (e) => {
      const pickBtn = e.target.closest("[data-sg-pick]");
      if (pickBtn) {
        activeTicketId = pickBtn.dataset.sgPick;
        bookState = null;
        renderBookBanner();
        renderShelf();
        issueNewTicket(false);
        return;
      }

      const toolBtn = e.target.closest("[data-sg-tool]");
      if (toolBtn) {
        tool = toolBtn.dataset.sgTool;
        root.querySelectorAll("[data-sg-tool]").forEach((b) => b.classList.toggle("active", b.dataset.sgTool === tool));
        const coinInner = root.querySelector('[data-sg="coinInner"]');
        if (coinInner) coinInner.innerHTML = TOOL_SVGS[tool];
        return;
      }

      const stabBtn = e.target.closest("[data-sg-stab]");
      if (stabBtn) {
        sideTab = stabBtn.dataset.sgStab;
        renderSidePanel();
        return;
      }

      const actBtn = e.target.closest("[data-sg-act]");
      if (!actBtn) return;
      const act = actBtn.dataset.sgAct;
      if (act === "new-ticket") {
        issueNewTicket(false);
      } else if (act === "buy-book") {
        startBookMode();
      } else if (act === "reveal-all") {
        animateSweepReveal();
      } else if (act === "refill") {
        stats.balance += 1000;
        saveStats(stats);
        renderTopStats();
        showToast("💰 已免费补充 +¥1,000 虚拟体验金！");
      } else if (act === "mute") {
        audio.muted = !audio.muted;
        if (audio.muted) audio.stopScrape();
        actBtn.textContent = audio.muted ? "🔇 音效关" : "🔊 音效开";
        actBtn.classList.toggle("is-muted", audio.muted);
      } else if (act === "reset-stats") {
        stats = defaultStats();
        saveStats(stats);
        renderTopStats();
        renderSidePanel();
        showToast("已重置战绩与体验金（¥1,000）");
      } else if (act === "security-scratch") {
        if (!securityScratched) {
          securityScratched = true;
          actBtn.classList.add("is-scratched");
          actBtn.innerHTML = "已刮开<br/>无效⚠️";
          showToast("⚠️ 保安区刮开无效！实体店验奖机会拒兑哦（本模拟器已宽大放行~）");
        }
      }
    });

    // Initial render
    renderShelf();
    renderTopStats();
    renderSidePanel();
    issueNewTicket(false);

    return {
      selectTicket(id) {
        if (TICKETS.some((t) => t.id === id)) {
          activeTicketId = id;
          renderShelf();
          issueNewTicket(false);
        }
      },
      getTickets: () => TICKETS,
    };
  }

  window.ScratchGame = {
    mount,
    TICKETS,
    POOL_SIZE,
    generateTicketFace,
    drawPrizeTier,
  };
})();
