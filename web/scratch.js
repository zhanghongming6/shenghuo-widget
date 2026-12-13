/* ==========================================================================
   生活晴雨表 · 高拟真中国刮刮乐体验引擎 v2 (10款1:1真票 · 含幸运7全系 · 3D官方背面)
   严格 65.00% 法定返奖率 · 定制真票覆膜图纹 · 水波纹/蓝白等高线防伪底纸 ·
   锯齿硬币笔刷 · 银屑粒子 · Web Audio 实时刮擦/撕票/中奖音效 · 整本连刮
   ========================================================================== */
(() => {
  "use strict";

  const STATS_KEY = "life_hub_scratch_stats_v1";
  const POOL_SIZE = 1000000;

  // =========================================================================
  // 1. 10 Authentic Mainstream Real Chinese Scratch-Off Tickets (Exact 65.00% RTP)
  // =========================================================================
  const TICKETS = [
    {
      id: "xixiangfeng-10",
      name: "喜相逢",
      org: "中国福利彩票 · 刮刮乐",
      orgShort: "福彩",
      isTc: false,
      price: 10,
      maxPrize: 300000,
      maxLabel: "30万元",
      accent: "#dc2626",
      bgA: "#fff5f5",
      bgB: "#eff6ff",
      grad: "linear-gradient(135deg, #dc2626, #1d4ed8)",
      foilTone: "silver",
      foilStyle: "xi-coins",
      foilLabel: "刮开圆形喜字覆膜 · 10次机会",
      idioms: ["心想事成", "一帆风顺", "万事顺遂", "吉祥如意"],
      ruleShort: "刮出「喜」中下方奖金 · 刮出「囍」中奖金×2 · 10次中奖机会兼中兼得",
      type: "symbol-grid",
      cols: 5,
      cells: 10,
      sizeClass: "",
      winSymbols: [{ sym: "喜", mult: 1 }, { sym: "囍", mult: 2 }],
      decoySymbols: ["福", "禄", "寿", "安", "康", "顺", "发", "吉", "祥", "瑞", "旺", "财", "和", "美"],
      baitAmounts: [10, 20, 30, 50, 100, 200, 500, 1000, 10000, 300000],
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
      name: "喜相逢·20元",
      org: "中国福利彩票 · 刮刮乐",
      orgShort: "福彩",
      isTc: false,
      price: 20,
      maxPrize: 800000,
      maxLabel: "80万元",
      accent: "#be123c",
      bgA: "#fff1f2",
      bgB: "#eff6ff",
      grad: "linear-gradient(135deg, #be123c, #1e40af)",
      foilTone: "silver",
      foilStyle: "xi-coins",
      foilLabel: "25枚喜字覆膜 · 25次中奖机会",
      idioms: ["财运亨通", "鹏程万里", "鸿运千秋", "金玉满堂"],
      ruleShort: "真实 5×5=25 格！刮出「喜」中单倍 · 刮出「囍」×2 · 最高80万",
      type: "symbol-grid",
      cols: 5,
      cells: 25,
      sizeClass: "is-compact",
      winSymbols: [{ sym: "喜", mult: 1 }, { sym: "囍", mult: 2 }],
      decoySymbols: ["福", "禄", "寿", "安", "康", "顺", "发", "吉", "祥", "瑞", "旺", "财", "鹤", "莲"],
      baitAmounts: [20, 40, 60, 100, 200, 500, 1000, 10000, 50000, 800000],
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
      name: "喜相逢·30元",
      org: "中国福利彩票 · 刮刮乐",
      orgShort: "福彩",
      isTc: false,
      price: 30,
      maxPrize: 1000000,
      maxLabel: "100万元",
      accent: "#9f1239",
      bgA: "#fff1f2",
      bgB: "#fef3c7",
      grad: "linear-gradient(135deg, #9f1239, #1e3a8a)",
      foilTone: "gold",
      foilStyle: "xi-coins",
      foilLabel: "40枚喜字覆膜 · 最高100万元",
      idioms: ["紫气东来", "花开富贵", "鸿福齐天", "吉星高照"],
      ruleShort: "真实 5×8=40 格百万顶流！刮出「喜」单倍 ·「囍」×2 · 兼中兼得",
      type: "symbol-grid",
      cols: 8,
      cells: 40,
      sizeClass: "is-micro",
      winSymbols: [{ sym: "喜", mult: 1 }, { sym: "囍", mult: 2 }],
      decoySymbols: ["福", "禄", "寿", "安", "康", "顺", "发", "吉", "祥", "瑞", "旺", "财", "尊", "荣"],
      baitAmounts: [30, 50, 60, 100, 200, 500, 1000, 10000, 100000, 1000000],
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
      id: "lucky7-10",
      name: "7乐无穷·宝石",
      org: "中国福利彩票 · 刮刮乐",
      orgShort: "福彩",
      isTc: false,
      isNew: true,
      price: 10,
      maxPrize: 250000,
      maxLabel: "25万元",
      accent: "#2563eb",
      bgA: "#eff6ff",
      bgB: "#fff1f2",
      grad: "linear-gradient(135deg, #2563eb, #e11d48)",
      foilTone: "silver",
      foilStyle: "gem7",
      foilLabel: "16局三同图符 · 刮出「7」百搭",
      ruleShort: "每局刮出 3 个相同图符即中奖金 ·「7」可百搭任意图符 · 3个「7」双倍！",
      type: "lucky7-rows",
      rowsCount: 16,
      twoCols: true,
      symbols: ["💎", "👑", "🍒", "🔔", "🍀", "⭐", "🪙", "🎁", "🎲"],
      baitAmounts: [10, 20, 50, 100, 200, 500, 1000, 10000, 250000],
      // Exact sum = 6,500,000 / 10,000,000 = 65.00%
      tiers: [
        { level: "一等奖", prize: 250000, count: 1 },
        { level: "二等奖", prize: 10000, count: 20 },
        { level: "三等奖", prize: 1000, count: 200 },
        { level: "四等奖", prize: 500, count: 500 },
        { level: "五等奖", prize: 200, count: 1500 },
        { level: "六等奖", prize: 100, count: 6000 },
        { level: "七等奖", prize: 50, count: 16000 },
        { level: "八等奖", prize: 20, count: 105000 },
        { level: "九等奖", prize: 10, count: 180000 },
      ],
    },
    {
      id: "lucky7-20",
      name: "幸运大7·草坪",
      org: "中国体育彩票 · 顶呱刮",
      orgShort: "体彩",
      isTc: true,
      isNew: true,
      price: 20,
      maxPrize: 1000000,
      maxLabel: "100万元",
      accent: "#16a34a",
      bgA: "#f0fdf4",
      bgB: "#ffffff",
      grad: "linear-gradient(135deg, #22c55e, #15803d)",
      foilTone: "silver",
      foilStyle: "turf7",
      foilLabel: "刮出「7」×1 ·「77」×2 ·「777」×3",
      ruleShort: "白底绿草坪 20 格！刮出「7」中1倍、「77」中2倍、「777」中3倍！",
      type: "symbol-grid",
      cols: 5,
      cells: 20,
      sizeClass: "is-compact is-num7",
      winSymbols: [
        { sym: "7", mult: 1 },
        { sym: "77", mult: 2 },
        { sym: "777", mult: 3 },
      ],
      decoySymbols: ["01", "03", "05", "08", "09", "11", "12", "14", "16", "18", "19", "21", "23", "25", "28", "31", "36", "42"],
      baitAmounts: [20, 40, 60, 100, 200, 500, 1000, 10000, 50000, 1000000],
      // Exact sum = 13,000,000 / 20,000,000 = 65.00%
      tiers: [
        { level: "一等奖", prize: 1000000, count: 1 },
        { level: "二等奖", prize: 50000, count: 4 },
        { level: "三等奖", prize: 10000, count: 20 },
        { level: "四等奖", prize: 1000, count: 300 },
        { level: "五等奖", prize: 500, count: 800 },
        { level: "六等奖", prize: 200, count: 3500 },
        { level: "七等奖", prize: 100, count: 12000 },
        { level: "八等奖", prize: 60, count: 30000 },
        { level: "九等奖", prize: 40, count: 80000 },
        { level: "十等奖", prize: 20, count: 200000 },
      ],
    },
    {
      id: "lucky7-5",
      name: "7乐无穷·紫钻",
      org: "中国福利彩票 · 刮刮乐",
      orgShort: "福彩",
      isTc: false,
      isNew: true,
      price: 5,
      maxPrize: 100000,
      maxLabel: "10万元",
      accent: "#9333ea",
      bgA: "#faf5ff",
      bgB: "#fefce8",
      grad: "linear-gradient(135deg, #a855f7, #6b21a8)",
      foilTone: "silver",
      foilStyle: "gem7",
      foilLabel: "紫钻 7 局 · 三同即中 · 7百搭",
      ruleShort: "5元经典紫钻款！7 局三同图符即中，「7」百搭，3个「7」双倍",
      type: "lucky7-rows",
      rowsCount: 7,
      twoCols: false,
      symbols: ["💎", "👑", "🍒", "🔔", "🍀", "⭐", "🪙"],
      baitAmounts: [5, 10, 20, 50, 100, 500, 1000, 10000, 100000],
      // Exact sum = 3,250,000 / 5,000,000 = 65.00%
      tiers: [
        { level: "一等奖", prize: 100000, count: 1 },
        { level: "二等奖", prize: 10000, count: 10 },
        { level: "三等奖", prize: 1000, count: 100 },
        { level: "四等奖", prize: 500, count: 200 },
        { level: "五等奖", prize: 100, count: 3000 },
        { level: "六等奖", prize: 50, count: 7000 },
        { level: "七等奖", prize: 20, count: 25000 },
        { level: "八等奖", prize: 10, count: 70000 },
        { level: "九等奖", prize: 5, count: 200000 },
      ],
    },
    {
      id: "haoyun-10",
      name: "好运十倍",
      org: "中国福利彩票 · 刮刮乐",
      orgShort: "福彩",
      isTc: false,
      price: 10,
      maxPrize: 400000,
      maxLabel: "40万元",
      accent: "#b91c1c",
      bgA: "#fef2f2",
      bgB: "#fffbeb",
      grad: "linear-gradient(135deg, #ef4444, #991b1b)",
      foilTone: "gold",
      foilStyle: "gold-ingot",
      foilLabel: "倒三角10行我的号码 + 左下中奖号码",
      ruleShort: "1:1 真实倒三角 10 行！对中左下角「中奖号码」即中，刮出「10」×10倍！",
      type: "step-rows",
      shape: "inverted", // 8,7,6,5,4,3,2,2,1,1
      rowSizes: [8, 7, 6, 5, 4, 3, 2, 2, 1, 1],
      winPos: "bottom-left",
      specialToken: "10",
      specialMult: 10,
      baitAmounts: [10, 20, 50, 100, 200, 500, 1000, 10000, 400000],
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
      org: "中国体育彩票 · 顶呱刮",
      orgShort: "体彩",
      isTc: true,
      price: 10,
      maxPrize: 250000,
      maxLabel: "25万元",
      accent: "#059669",
      bgA: "#ecfdf5",
      bgB: "#fefce8",
      grad: "linear-gradient(135deg, #16a34a, #065f46)",
      foilTone: "silver",
      foilStyle: "clover",
      foilLabel: "正阶梯10场游戏 · 刮出相同号或🐟×10",
      ruleShort: "1:1 真实正阶梯 10 场 + 右上中奖号码！刮出「🐟双鱼」中该场 ×10倍！",
      type: "step-rows",
      shape: "stair", // 1..8
      rowSizes: [1, 2, 3, 4, 5, 6, 7, 8],
      winPos: "top-right",
      specialToken: "🐟",
      specialMult: 10,
      baitAmounts: [10, 20, 30, 50, 100, 500, 1000, 10000, 250000],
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
      foilStyle: "classic",
      foilLabel: "九宫格 · 3个相同金额即中",
      ruleShort: "刮开覆盖膜，出现 3 个相同金额即中得该金额！国民 2 元解压神票",
      type: "match-3",
      cols: 3,
      cells: 9,
      baitAmounts: [2, 4, 10, 20, 50, 100, 200, 1000, 30000],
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
      id: "horse-50",
      name: "骏马迎春·丙午",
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
      foilStyle: "gold-ingot",
      foilLabel: "2026丙午黑金典藏 · 双玩法最高100万",
      ruleShort: "玩法1：对中奖号码 · 玩法2：刮出「🐎」×1 /「👑」×5 /「🏆」×10",
      type: "dual-horse",
      baitAmounts: [50, 100, 200, 500, 1000, 5000, 10000, 100000, 1000000],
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
  // 2. Utilities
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

  function secretCodeFor(prize) {
    if (!prize) return ["V00", "NUL", "ZRO", "K00"][randInt(0, 3)];
    if (prize === 2) return "TWO";
    if (prize === 4) return "FOR";
    if (prize === 5) return "FIV";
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
  function pick(arr) { return arr[randInt(0, arr.length - 1)]; }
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
  // 3. Exact 65% RTP Prize Sampler & 1:1 Ticket Face Generators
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
    const tripleSym = winSyms.find((s) => s.mult === 3);
    const doubleSym = winSyms.find((s) => s.mult === 2);

    const roll = secureRand();
    if (tripleSym && totalPrize >= base * 3 && totalPrize % 3 === 0 && roll < 0.28) {
      const u = totalPrize / 3;
      if (u >= 10) return [{ sym: tripleSym.sym, mult: 3, shownAmt: u, realAmt: totalPrize }];
    }
    if (doubleSym && totalPrize >= base && totalPrize % 2 === 0 && roll < 0.45) {
      const half = totalPrize / 2;
      if (half >= Math.max(5, base / 2)) {
        return [{ sym: doubleSym.sym, mult: 2, shownAmt: half, realAmt: totalPrize }];
      }
    }
    if (maxHits >= 2 && totalPrize >= base * 2 && totalPrize <= 1000 && roll > 0.58) {
      const parts = [];
      let rem = totalPrize;
      const numHits = Math.min(maxHits, totalPrize >= base * 3 ? randInt(2, 3) : 2);
      for (let i = 0; i < numHits - 1; i++) {
        const unit = Math.max(base, Math.floor(rem / (numHits - i) / base) * base);
        if (unit > 0 && rem - unit >= base) {
          parts.push(unit);
          rem -= unit;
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
      const cells = hits.map((h) => ({ sym: h.sym, mult: h.mult, amt: h.shownAmt, winAmt: h.realAmt, isWin: true }));
      while (cells.length < ticket.cells) {
        cells.push({ sym: pick(ticket.decoySymbols), mult: 1, amt: pick(ticket.baitAmounts), winAmt: 0, isWin: false });
      }
      return { ticket, serial, secret, totalPrize, level: drawn.level, cells: shuffle(cells) };
    }

    // 福彩《7乐无穷》16局 / 7局：3同图符即中，7百搭任意图符，3个7双倍！
    if (ticket.type === "lucky7-rows") {
      const rows = [];
      const winRowMap = {};
      if (totalPrize > 0) {
        // Decide single or 2-row split
        if (totalPrize >= ticket.price * 2 && totalPrize <= 200 && secureRand() < 0.32) {
          const idxs = shuffle([...Array(ticket.rowsCount).keys()]).slice(0, 2);
          winRowMap[idxs[0]] = ticket.price;
          winRowMap[idxs[1]] = totalPrize - ticket.price;
        } else {
          winRowMap[randInt(0, ticket.rowsCount - 1)] = totalPrize;
        }
      }

      for (let i = 0; i < ticket.rowsCount; i++) {
        const wPrize = winRowMap[i] || 0;
        if (wPrize > 0) {
          // Can we show triple 7 (×2)?
          if (wPrize >= ticket.price * 2 && wPrize % 2 === 0 && secureRand() < 0.35) {
            rows.push({ idx: i + 1, syms: ["7", "7", "7"], amt: wPrize / 2, mult: 2, isWin: true, winAmt: wPrize });
          } else {
            const sym = pick(ticket.symbols);
            // 45% chance to use wild "7" for thrilling authentic 7乐无穷 experience!
            const useWild = secureRand() < 0.48;
            const syms = useWild ? shuffle([sym, sym, "7"]) : [sym, sym, sym];
            rows.push({ idx: i + 1, syms, amt: wPrize, mult: 1, isWin: true, winAmt: wPrize });
          }
        } else {
          // Non-winning triple: MUST NOT be 3-of-a-kind even with "7" wildcard!
          // (Safe rule: if includes one "7", other two MUST be distinct non-7 symbols; never include two "7"s!)
          const pool = shuffle(ticket.symbols);
          let syms;
          if (secureRand() < 0.25) {
            // Near-miss with one "7" and two different symbols
            syms = shuffle(["7", pool[0], pool[1]]);
          } else if (secureRand() < 0.55) {
            // Near-miss pair + third different symbol
            syms = shuffle([pool[0], pool[0], pool[1]]);
          } else {
            syms = [pool[0], pool[1], pool[2]];
          }
          rows.push({ idx: i + 1, syms, amt: pick(ticket.baitAmounts), mult: 1, isWin: false, winAmt: 0 });
        }
      }
      return { ticket, serial, secret, totalPrize, level: drawn.level, rows };
    }

    if (ticket.type === "match-3") {
      const cells = [];
      const others = ticket.baitAmounts.filter((a) => a !== totalPrize);
      if (totalPrize > 0) {
        for (let i = 0; i < 3; i++) cells.push({ amt: totalPrize, isWin: true, winAmt: i === 0 ? totalPrize : 0 });
      }
      const counts = {};
      while (cells.length < 9) {
        const cand = pick(others);
        if ((counts[cand] || 0) < 2) {
          counts[cand] = (counts[cand] || 0) + 1;
          cells.push({ amt: cand, isWin: false, winAmt: 0 });
        }
      }
      return { ticket, serial, secret, totalPrize, level: drawn.level, cells: shuffle(cells) };
    }

    // 1:1 Stepped Triangle rows: 好运十倍 (inverted 8..1) & 十倍幸运 (stair 1..8)
    if (ticket.type === "step-rows") {
      const poolNums = [];
      for (let n = 1; n <= 69; n++) {
        if (ticket.specialToken === "10" && n === 10) continue;
        poolNums.push(String(n).padStart(2, "0"));
      }
      const shuffled = shuffle(poolNums);
      const winNum = shuffled[0];
      const nonWin = shuffled.slice(1);
      const rowSizes = ticket.rowSizes;
      const rowWins = new Array(rowSizes.length).fill(null);

      if (totalPrize > 0) {
        const useSpecial = totalPrize >= ticket.price * 10 && totalPrize % 10 === 0 && secureRand() < 0.45;
        if (useSpecial) {
          const rIdx = randInt(0, rowSizes.length - 1);
          rowWins[rIdx] = { shownAmt: totalPrize / 10, mult: 10, special: true, realAmt: totalPrize };
        } else if (totalPrize >= ticket.price * 2 && totalPrize <= 500 && secureRand() < 0.35) {
          const idxs = shuffle([...Array(rowSizes.length).keys()]).slice(0, 2);
          rowWins[idxs[0]] = { shownAmt: ticket.price, mult: 1, special: false, realAmt: ticket.price };
          rowWins[idxs[1]] = { shownAmt: totalPrize - ticket.price, mult: 1, special: false, realAmt: totalPrize - ticket.price };
        } else {
          const rIdx = randInt(0, rowSizes.length - 1);
          rowWins[rIdx] = { shownAmt: totalPrize, mult: 1, special: false, realAmt: totalPrize };
        }
      }

      const rows = rowSizes.map((sz, r) => {
        const rw = rowWins[r];
        const nums = shuffle(nonWin).slice(0, sz).map((n) => ({ text: n, isHit: false, isSpecial: false }));
        if (rw) {
          const slot = randInt(0, nums.length - 1);
          nums[slot] = rw.special
            ? { text: ticket.specialToken, isHit: true, isSpecial: true }
            : { text: winNum, isHit: true, isSpecial: false };
          return { idx: r + 1, nums, amt: rw.shownAmt, mult: rw.mult, isWin: true, winAmt: rw.realAmt };
        }
        return { idx: r + 1, nums, amt: pick(ticket.baitAmounts), mult: 1, isWin: false, winAmt: 0 };
      });
      return { ticket, serial, secret, totalPrize, level: drawn.level, winNums: [winNum], rows };
    }

    // Dual-mode 2026 Horse Zodiac ¥50
    const poolNums = shuffle(Array.from({ length: 45 }, (_, i) => String(i + 1).padStart(2, "0")));
    const winNums = poolNums.slice(0, 3);
    const nonWin = poolNums.slice(3);
    const horseDecoys = ["福", "旺", "禄", "财", "顺", "吉", "祥", "瑞", "兴", "发"];
    let z1Prize = 0;
    let z2Prize = 0;
    if (totalPrize > 0) {
      if (totalPrize >= 100 && secureRand() < 0.4) { z1Prize = 50; z2Prize = totalPrize - 50; }
      else if (secureRand() < 0.5) z1Prize = totalPrize;
      else z2Prize = totalPrize;
    }
    const winRowIdx = z1Prize > 0 ? randInt(0, 3) : -1;
    const rows = Array.from({ length: 4 }, (_, r) => {
      const nums = shuffle(nonWin).slice(0, 3).map((n) => ({ text: n, isHit: false, isSpecial: false }));
      if (r === winRowIdx) {
        nums[randInt(0, 2)] = { text: pick(winNums), isHit: true, isSpecial: false };
        return { idx: r + 1, nums, amt: z1Prize, mult: 1, isWin: true, winAmt: z1Prize };
      }
      return { idx: r + 1, nums, amt: pick(ticket.baitAmounts), mult: 1, isWin: false, winAmt: 0 };
    });
    const z2Cells = [];
    if (z2Prize > 0) {
      if (z2Prize >= 500 && z2Prize % 10 === 0 && secureRand() < 0.45) z2Cells.push({ sym: "🏆", mult: 10, amt: z2Prize / 10, winAmt: z2Prize, isWin: true });
      else if (z2Prize >= 250 && z2Prize % 5 === 0 && secureRand() < 0.45) z2Cells.push({ sym: "👑", mult: 5, amt: z2Prize / 5, winAmt: z2Prize, isWin: true });
      else z2Cells.push({ sym: "🐎", mult: 1, amt: z2Prize, winAmt: z2Prize, isWin: true });
    }
    while (z2Cells.length < 6) {
      z2Cells.push({ sym: pick(horseDecoys), mult: 1, amt: pick(ticket.baitAmounts), winAmt: 0, isWin: false });
    }
    return { ticket, serial, secret, totalPrize, level: drawn.level, winNums, rows, z2Cells: shuffle(z2Cells) };
  }

  // =========================================================================
  // 4. Web Audio Real-Time Sound Engine
  // =========================================================================
  class ScratchAudio {
    constructor() {
      this.ctx = null; this.muted = false; this.noiseBuf = null;
      this.scrapeNode = null; this.scrapeGain = null; this.scrapeFilter = null; this.stopTimer = null;
    }
    ensure() {
      if (this.muted) return null;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!this.ctx) {
        this.ctx = new AC();
        const len = Math.floor(this.ctx.sampleRate * 1.5);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.08 * white) / 1.08;
          const grit = Math.random() < 0.04 ? (Math.random() * 2 - 1) * 0.9 : 0;
          data[i] = (white * 0.45 + last * 0.8 + grit) * 0.6;
        }
        this.noiseBuf = buf;
      }
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      return this.ctx;
    }
    pulseScrape(speedPx) {
      const ctx = this.ensure();
      if (!ctx || !this.noiseBuf) return;
      const now = ctx.currentTime;
      if (!this.scrapeNode) {
        const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
        const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 2400; bp.Q.value = 1.6;
        const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 1100;
        const gain = ctx.createGain(); gain.gain.value = 0.0001;
        src.connect(bp); bp.connect(hp); hp.connect(gain); gain.connect(ctx.destination);
        src.start();
        this.scrapeNode = src; this.scrapeFilter = bp; this.scrapeGain = gain;
      }
      const norm = Math.min(1, Math.max(0.08, speedPx / 38));
      this.scrapeGain.gain.cancelScheduledValues(now);
      this.scrapeGain.gain.setTargetAtTime(0.04 + norm * 0.14, now, 0.02);
      this.scrapeFilter.frequency.setTargetAtTime(1800 + norm * 2400 + (Math.random() - 0.5) * 350, now, 0.025);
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
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass";
      bp.frequency.setValueAtTime(1400, now); bp.frequency.exponentialRampToValueAtTime(3800, now + 0.16); bp.Q.value = 1.2;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.001, now); g.gain.linearRampToValueAtTime(0.16, now + 0.03); g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      src.connect(bp); bp.connect(g); g.connect(ctx.destination); src.start(now); src.stop(now + 0.21);
    }
    playFlip() {
      const ctx = this.ensure();
      if (!ctx || !this.noiseBuf) return;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.setValueAtTime(900, now); bp.frequency.exponentialRampToValueAtTime(2200, now + 0.12);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.001, now); g.gain.linearRampToValueAtTime(0.09, now + 0.03); g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      src.connect(bp); bp.connect(g); g.connect(ctx.destination); src.start(now); src.stop(now + 0.15);
    }
    playWinFanfare(isBig = false) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = isBig ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98] : [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator(); const g = ctx.createGain();
        osc.type = isBig ? "triangle" : "sine"; const t0 = now + i * 0.075;
        osc.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(0.001, t0); g.gain.linearRampToValueAtTime(isBig ? 0.16 : 0.12, t0 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + (isBig ? 0.5 : 0.34));
        osc.connect(g); g.connect(ctx.destination); osc.start(t0); osc.stop(t0 + (isBig ? 0.52 : 0.36));
      });
    }
    playLoseSoft() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      [330, 261.6].forEach((freq, i) => {
        const osc = ctx.createOscillator(); const g = ctx.createGain();
        osc.type = "sine"; const t0 = now + i * 0.09; osc.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(0.001, t0); g.gain.linearRampToValueAtTime(0.06, t0 + 0.015); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
        osc.connect(g); g.connect(ctx.destination); osc.start(t0); osc.stop(t0 + 0.24);
      });
    }
  }

  // =========================================================================
  // 5. Persistent Experience Wallet & Tool SVGs
  // =========================================================================
  function defaultStats() {
    return { balance: 1000, bought: 0, spent: 0, won: 0, winCount: 0, bestWin: 0, bestTicket: "", history: [] };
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
      if (window.desktopWidget && window.desktopWidget.broadcastStorage) window.desktopWidget.broadcastStorage();
    } catch {}
  }

  const TOOL_SVGS = {
    coin: `<svg viewBox="0 0 64 64" width="44" height="44"><defs><radialGradient id="sgCoinG" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#f8fafc"/><stop offset="45%" stop-color="#cbd5e1"/><stop offset="82%" stop-color="#94a3b8"/><stop offset="100%" stop-color="#64748b"/></radialGradient></defs><circle cx="32" cy="32" r="29" fill="url(#sgCoinG)" stroke="#475569" stroke-width="2.5"/><circle cx="32" cy="32" r="24" fill="none" stroke="#f1f5f9" stroke-width="1.5" stroke-dasharray="3 2"/><text x="32" y="38" text-anchor="middle" font-size="22" font-weight="900" fill="#334155" font-family="serif">1元</text><text x="32" y="51" text-anchor="middle" font-size="7.5" font-weight="700" fill="#475569">YI YUAN</text></svg>`,
    scraper: `<svg viewBox="0 0 64 64" width="48" height="48"><defs><linearGradient id="sgScrG" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ef4444"/><stop offset="100%" stop-color="#991b1b"/></linearGradient></defs><path d="M12 10 L52 10 Q56 10 56 15 L50 48 Q49 54 42 54 L22 54 Q15 54 14 48 L8 15 Q8 10 12 10 Z" fill="url(#sgScrG)" stroke="#fde047" stroke-width="2.5"/><rect x="15" y="45" width="34" height="6" rx="2" fill="#e2e8f0"/><text x="32" y="33" text-anchor="middle" font-size="11" font-weight="900" fill="#fef08a">刮片</text></svg>`,
    finger: `<svg viewBox="0 0 64 64" width="40" height="40"><circle cx="32" cy="32" r="16" fill="rgba(254,215,170,0.9)" stroke="#9a3412" stroke-width="2.5"/><path d="M22 25 Q32 16 42 25 L41 31 Q32 25 23 31 Z" fill="#fff7ed" stroke="#fdba74" stroke-width="1.2"/></svg>`,
  };

  // =========================================================================
  // 6. Mountable 1:1 Scratch Hall Component
  // =========================================================================
  function mount(container, opts = {}) {
    if (!container) return null;
    const standalone = Boolean(opts.standalone);
    const audio = new ScratchAudio();
    let stats = loadStats();
    let activeTicketId = opts.ticketId || TICKETS[0].id;
    let gemVariant = "sapphire"; // sapphire | ruby for lucky7-10
    let currentFace = null;
    let revealed = false;
    let isFlipped = false;
    let scratchedRatio = 0;
    let tool = "coin";
    let sideTab = "tiers";
    let bookState = null;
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
    let sweepTimer = null;
    let toastTimer = null;

    const getTicket = () => TICKETS.find((t) => t.id === activeTicketId) || TICKETS[0];

    container.innerHTML = `
      <div class="sg-root ${standalone ? "sg-standalone" : ""}" id="sgRoot">
        <div class="sg-topbar">
          <div class="sg-brand">
            <div class="sg-brand-badge">刮</div>
            <div>
              <div class="sg-brand-title">
                <span>1:1 真实刮刮乐体验厅</span>
                <span class="sg-rtp-pill">10款真票 · 含幸运7全系 · 65%返奖率</span>
              </div>
              <div class="sg-brand-sub">还原真实正反面票样 · 喜字/四叶草/宝石定制覆膜 · 水波纹防伪底纸 · 3D翻看背面</div>
            </div>
          </div>
          <div class="sg-wallet-bar">
            <div class="sg-stat-chip"><span class="lb">体验金</span><span class="vl" data-sg="balance">¥1,000</span></div>
            <div class="sg-stat-chip"><span class="lb">净盈亏</span><span class="vl" data-sg="net">¥0</span></div>
            <div class="sg-stat-chip"><span class="lb">实测返奖</span><span class="vl" data-sg="rtp">--</span></div>
            <button type="button" class="sg-top-btn" data-sg-act="refill">💰 免费补金</button>
            <button type="button" class="sg-top-btn" data-sg-act="mute">🔊 音效开</button>
          </div>
        </div>

        <div class="sg-shelf-wrap"><div class="sg-shelf" data-sg="shelf"></div></div>

        <div class="sg-stage-grid">
          <div class="sg-counter-mat">
            <div class="sg-counter-toolbar">
              <div class="sg-tools-group" role="radiogroup">
                <button type="button" class="sg-tool-btn active" data-sg-tool="coin">🪙 1元硬币</button>
                <button type="button" class="sg-tool-btn" data-sg-tool="scraper">💳 刮片</button>
                <button type="button" class="sg-tool-btn" data-sg-tool="finger">💅 指尖</button>
              </div>
              <div class="sg-action-group">
                <button type="button" class="sg-btn sg-btn-flip" data-sg-act="flip-card">🔄 翻看背面</button>
                <button type="button" class="sg-btn sg-btn-ghost" data-sg-act="reveal-all">✨ 一键全刮</button>
                <button type="button" class="sg-btn sg-btn-primary" data-sg-act="new-ticket">🎟️ 撕一张</button>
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
                  <div class="sg-card-sub" data-sg="sideSub">100万张标准奖组 · 返奖率 65.00%</div>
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
                <button type="button" class="sg-mini-tab" data-sg-act="reset-stats">重置</button>
              </div>
              <div class="sg-kpi-grid" data-sg="kpiGrid"></div>
              <div class="sg-notice-tip">
                💡 <b>1:1 真实还原提示：</b>点击上方 <b>「🔄 翻看背面」</b> 可翻转查看与实体店一致的白底黑字官方背面（含完整奖级表、购票须知、可填写兑奖签名栏与条形码）。所有票种严格按法定 <b>65.00% 返奖率</b> 随机出票！
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const root = container.querySelector("#sgRoot");
    const q = (sel) => root.querySelector(`[data-sg="${sel}"]`);

    function showToast(msg) {
      if (!standalone && window.AppShell && window.AppShell.showToast) { window.AppShell.showToast(msg); return; }
      let el = document.querySelector(".sg-toast");
      if (!el) { el = document.createElement("div"); el.className = "sg-toast"; document.body.appendChild(el); }
      el.textContent = msg; el.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
    }

    function renderShelf() {
      q("shelf").innerHTML = TICKETS.map((t) => `
        <button type="button" class="sg-ticket-tab ${t.id === activeTicketId ? "active" : ""}"
          data-sg-pick="${t.id}"
          style="--tab-accent:${t.accent};--tab-bg-a:${t.bgA};--tab-bg-b:${t.bgB};--tab-grad:${t.grad}">
          <div class="sg-tab-badge"><span>¥${t.price}</span><small>${t.orgShort}</small></div>
          <div class="sg-tab-info">
            <div class="sg-tab-name">${t.name}</div>
            <div class="sg-tab-meta">
              <span class="sg-tab-org ${t.isTc ? "is-tc" : ""}">${t.orgShort}</span>
              ${t.isNew ? '<span class="sg-tab-new">新</span>' : ""}
              <span>${t.maxLabel}</span>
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
        rtpEl.textContent = "65.0%"; rtpEl.className = "vl";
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
      root.querySelectorAll("[data-sg-stab]").forEach((b) => b.classList.toggle("active", b.dataset.sgStab === sideTab));
      if (sideTab === "tiers") {
        const totalWin = t.tiers.reduce((a, b) => a + b.count, 0);
        q("sideTitle").textContent = `《${t.name}》真实奖级表`;
        q("sideSub").textContent = `面值 ¥${t.price} · 中奖面 ${((totalWin / POOL_SIZE) * 100).toFixed(2)}% · 返奖率 65.00%`;
        q("sideBody").innerHTML = `
          <table class="sg-tier-table">
            <thead><tr><th>奖级</th><th>单注奖金</th><th style="text-align:right">中奖概率</th></tr></thead>
            <tbody>
              ${t.tiers.map((tr) => {
                const odds = Math.round(POOL_SIZE / tr.count);
                const pct = ((tr.count / POOL_SIZE) * 100).toFixed(tr.count < 100 ? 4 : 2);
                return `<tr><td>${tr.level}</td><td class="sg-tier-prize">${fmtPrize(tr.prize)}</td><td class="sg-tier-prob">${tr.count < 500 ? `1 / ${odds.toLocaleString()}` : `${pct}%`}</td></tr>`;
              }).join("")}
            </tbody>
          </table>`;
      } else {
        q("sideTitle").textContent = "最近刮票历史记录";
        q("sideSub").textContent = `共记录最近 ${stats.history.length} 张（自动保存）`;
        q("sideBody").innerHTML = !stats.history.length
          ? `<div style="padding:24px 0;text-align:center;color:#94a3b8;font-size:12px;">还没有刮票记录，快用硬币刮开第一张吧！</div>`
          : `<div class="sg-hist-list">${stats.history.map((h) => `
              <div class="sg-hist-item ${h.prize > 0 ? "is-win" : ""}">
                <div class="sg-hist-left"><div class="sg-hist-name">${h.name} · ¥${h.price}</div><div class="sg-hist-meta">${h.time} · ${h.level}${h.tax > 0 ? ` · 扣税¥${h.tax}` : ""}</div></div>
                <div class="sg-hist-amt ${h.prize > 0 ? "win" : "lose"}">${h.prize > 0 ? `+${fmtPrize(h.prize)}` : "未中奖"}</div>
              </div>`).join("")}</div>`;
      }
    }

    function renderBookBanner() {
      const el = q("bookBanner");
      if (!bookState) { el.hidden = true; return; }
      el.hidden = false;
      const net = bookState.won - bookState.spent;
      el.innerHTML = `<span>📦 整本连刮：第 <b>${bookState.idx} / ${bookState.total}</b> 张</span><span>投入 ¥${bookState.spent} · 已中 <b>¥${bookState.won}</b> (${net >= 0 ? "+" : ""}${net})</span>`;
    }

    function buildBannerHtml(t) {
      if (t.id === "lucky7-20") {
        return `
          <div class="sg-turf7-hero">
            <div class="sg-turf7-glyph">7</div>
            <div class="sg-turf7-side">
              <div class="sg-turf7-name">幸运大 7 · 草坪版</div>
              <div class="sg-turf7-sub">刮出「7」×1 ·「77」×2 ·「777」×3</div>
            </div>
          </div>`;
      }
      if (t.id === "lucky7-10" || t.id === "lucky7-5") {
        return `
          <div class="sg-gem7-hero">
            <span style="font-size:20px;">💎</span>
            <span class="sg-gem7-num">7</span>
            <span class="sg-t-title" style="font-size:25px;letter-spacing:3px;">乐无穷</span>
            <span style="font-size:20px;">💎</span>
          </div>
          <div class="sg-t-subtitle">${t.ruleShort}</div>`;
      }
      return `
        ${t.idioms ? `<div class="sg-xxf-idioms">${t.idioms.map((w) => `<span class="sg-xxf-idiom-tag">${w}</span>`).join("")}</div>` : ""}
        <div class="sg-t-title">${t.name}</div>
        <div class="sg-t-subtitle">${t.ruleShort}</div>`;
    }

    function buildUnderlayHtml(face) {
      const t = face.ticket;
      if (t.type === "symbol-grid") {
        return `
          <div class="sg-cell-grid cols-${t.cols}">
            ${face.cells.map((c) => `
              <div class="sg-cell ${t.sizeClass || ""}" data-win-cell="${c.isWin ? "1" : "0"}">
                ${c.mult > 1 ? `<span class="sg-cell-mult">×${c.mult}</span>` : ""}
                <div class="sg-cell-sym">${c.sym}</div>
                <div class="sg-cell-amt">${fmtPrize(c.amt)}</div>
                ${t.cols <= 5 ? `<div class="sg-cell-amt-cn">${cnMoney(c.amt)}</div>` : ""}
              </div>`).join("")}
          </div>
          <div class="sg-secret-code">${face.secret}</div>`;
      }

      if (t.type === "lucky7-rows") {
        return `
          <div class="sg-l7-grid ${t.twoCols ? "" : "cols-1"}">
            ${face.rows.map((r) => `
              <div class="sg-l7-row" data-win-cell="${r.isWin ? "1" : "0"}">
                <span class="sg-l7-idx">${String(r.idx).padStart(2, "0")}</span>
                <div class="sg-l7-syms">
                  ${r.syms.map((s) => `<span class="sg-l7-tok ${s === "7" ? "is-7" : ""}">${s}</span>`).join("")}
                </div>
                <span class="sg-l7-prize">${fmtPrize(r.amt)}${r.mult > 1 ? "×2" : ""}</span>
              </div>`).join("")}
          </div>
          <div class="sg-secret-code">${face.secret}</div>`;
      }

      if (t.type === "match-3") {
        return `
          <div class="sg-cell-grid cols-3">
            ${face.cells.map((c) => `
              <div class="sg-cell is-match3" data-win-cell="${c.isWin ? "1" : "0"}">
                <div class="sg-cell-sym">${fmtPrize(c.amt)}</div>
                <div class="sg-cell-amt-cn" style="margin-top:4px;font-size:10px;">${cnMoney(c.amt)}</div>
              </div>`).join("")}
          </div>
          <div class="sg-secret-code">${face.secret}</div>`;
      }

      if (t.type === "step-rows") {
        const winBadge = `
          <div class="sg-win-badge-box ${t.isTc ? "is-tc" : ""}">
            <span class="sg-win-badge-lb">中奖号码</span>
            <span class="sg-win-ball">${face.winNums[0]}</span>
          </div>`;
        const rowsHtml = face.rows.map((r) => `
          <div class="sg-step-row" data-win-cell="${r.isWin ? "1" : "0"}">
            <span class="sg-row-idx">${t.isTc ? `游戏${r.idx}` : `第${r.idx}行`}</span>
            <div class="sg-row-nums ${t.shape === "stair" ? "is-right" : ""}">
              ${r.nums.map((n) => `<span class="sg-num-tok" data-hit-tok="${n.isHit ? "1" : "0"}" data-sp-tok="${n.isSpecial ? "1" : "0"}">${n.text}</span>`).join("")}
            </div>
            <span class="sg-row-prize">${fmtPrize(r.amt)}${r.mult > 1 ? "×10" : ""}</span>
          </div>`).join("");

        return `
          ${t.winPos === "top-right" ? `<div class="sg-step-top"><span style="font-size:10px;font-weight:800;color:#065f46;">我的号码（正阶梯 8 场）</span>${winBadge}</div>` : ""}
          <div class="sg-step-rows">${rowsHtml}</div>
          ${t.winPos === "bottom-left" ? `<div class="sg-step-bottom">${winBadge}<span style="font-size:10px;font-weight:800;color:#991b1b;">🏺 聚宝盆 · 刮出「10」中十倍</span></div>` : ""}
          <div class="sg-secret-code">${face.secret}</div>`;
      }

      // Dual horse 50
      return `
        <div class="sg-zone-header"><span class="sg-zone-tag">玩法一 · 幸运马蹄（中奖号码）</span></div>
        <div class="sg-win-nums-bar">${face.winNums.map((n) => `<div class="sg-win-ball">${n}</div>`).join("")}</div>
        <div class="sg-step-rows">
          ${face.rows.map((r) => `
            <div class="sg-step-row" data-win-cell="${r.isWin ? "1" : "0"}">
              <span class="sg-row-idx">马蹄${r.idx}</span>
              <div class="sg-row-nums">${r.nums.map((n) => `<span class="sg-num-tok" data-hit-tok="${n.isHit ? "1" : "0"}">${n.text}</span>`).join("")}</div>
              <span class="sg-row-prize">${fmtPrize(r.amt)}</span>
            </div>`).join("")}
        </div>
        <div class="sg-dual-divider">
          <div class="sg-zone-header"><span class="sg-zone-tag">玩法二 · 马到成功（🐎×1 · 👑×5 · 🏆×10）</span></div>
          <div class="sg-cell-grid cols-3">
            ${face.z2Cells.map((c) => `
              <div class="sg-cell is-compact" data-win-cell="${c.isWin ? "1" : "0"}">
                ${c.mult > 1 ? `<span class="sg-cell-mult">×${c.mult}</span>` : ""}
                <div class="sg-cell-sym">${c.sym}</div>
                <div class="sg-cell-amt">${fmtPrize(c.amt)}</div>
              </div>`).join("")}
          </div>
        </div>
        <div class="sg-secret-code">${face.secret}</div>`;
    }

    // 1:1 Authentic Official White-Paper Back Side (福彩 vs 体彩)
    function buildBackHtml(face) {
      const t = face.ticket;
      const charity = (t.price * 0.2).toFixed(1);
      const notices = t.isTc
        ? [
            "本彩票为即开型体育彩票，不记名、不挂失，为兑奖唯一凭证。",
            "未满 18 周岁未成年人不得购买彩票及兑奖。",
            "保安区覆盖膜刮开无效，兑奖前请勿损毁或私自刮开保安区。",
            "兑奖期限为本款彩票停止销售之日起 60 个自然日内，逾期作弃奖处理。",
            "单注中奖金额超过 10,000 元须依法缴纳 20% 个人偶然所得税。",
            "彩票销售资金中 65% 返奖、20% 为体育彩票公益金、15% 为发行费。",
          ]
        : [
            "本彩票为中国福利彩票即开型彩票，妥善保管，因污损无法识别不予兑奖。",
            "严禁向未满 18 周岁未成年人销售彩票和兑奖。",
            "保安区印有验奖二维码及验证码，刮开无效，网点有权拒绝兑付。",
            "自停止销售公告之日起 60 个自然日内凭原票兑奖，逾期视为弃奖。",
            "中奖金额 10,000 元及以下可在任意福彩网点通兑；超万元须依法纳税 20%。",
            "本票法定返奖率 65%，其中 20% 筹集为社会福利公益金。",
          ];

      return `
        <div class="sg-back-card ${t.isTc ? "is-tc" : ""}">
          <div class="sg-back-corner-cut">${t.isTc ? "🔞 禁止未成年人购彩" : "✂ 剪角作废"}</div>
          <div class="sg-back-watermark">¥${t.price}</div>

          <div class="sg-back-head">
            <div class="sg-back-org">${t.isTc ? "中国体育彩票 · 顶呱刮" : "中国福利彩票 · 刮刮乐"}《${t.name}》</div>
            <div class="sg-back-charity">❤️ 感谢您为公益事业贡献 ¥${charity} 元</div>
          </div>

          <div class="sg-back-grid">
            <div>
              <div class="sg-back-sec-title">${t.isTc ? "购彩须知" : "购票须知"}</div>
              <ol class="sg-back-list">${notices.map((n) => `<li>${n}</li>`).join("")}</ol>
              <div class="sg-back-sec-title" style="margin-top:6px;">游戏规则</div>
              <div style="font-size:9.5px;color:#334155;">${t.ruleShort}。本游戏共设 ${t.tiers.length} 个奖级，最高奖金 ${t.maxLabel}。</div>
            </div>
            <div>
              <div class="sg-back-sec-title">奖级构成表（100万张/组）</div>
              <table class="sg-back-table">
                <thead><tr><th>奖级</th><th style="text-align:right">奖金(元)</th><th style="text-align:right">注数</th></tr></thead>
                <tbody>
                  ${t.tiers.map((tr) => `<tr><td>${tr.level}</td><td class="r">${tr.prize.toLocaleString()}</td><td class="r">${tr.count.toLocaleString()}</td></tr>`).join("")}
                </tbody>
              </table>
            </div>
          </div>

          <div class="sg-back-sign">
            <label>兑奖人姓名：<input type="text" placeholder="中奖可在此签名" /></label>
            <label>联系电话：<input type="text" placeholder="选填" /></label>
            <label style="grid-column:1 / -1;">身份证号码：<input type="text" placeholder="单票超万元凭有效身份证件至中心兑奖" /></label>
          </div>

          <div class="sg-back-foot">
            <div>
              <div class="sg-back-slogan">${t.isTc ? "公益体彩 乐善人生 · 相信自己 顶呱刮" : "扶老 · 助残 · 救孤 · 济困"}</div>
              <div style="font-size:9px;color:#94a3b8;margin-top:2px;">${t.isTc ? "国家体育总局体育彩票管理中心监制" : "中国福利彩票发行管理中心监制"} · 仅供模拟娱乐</div>
            </div>
            <div>
              <div class="sg-barcode-bars"></div>
              <div class="sg-barcode-num">${face.serial}</div>
            </div>
          </div>
        </div>`;
    }

    // Paint 1:1 Authentic Custom Foil Coating per Ticket on Canvas!
    function paintFoil(canvas, ticket) {
      const rect = canvas.getBoundingClientRect();
      foilW = Math.max(200, Math.round(rect.width));
      foilH = Math.max(150, Math.round(rect.height));
      canvas.width = Math.round(foilW * dpr);
      canvas.height = Math.round(foilH * dpr);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = "source-over";

      // 1. Metallic latex foil base
      const g = ctx.createLinearGradient(0, 0, foilW, foilH);
      if (ticket.foilTone === "gold") {
        g.addColorStop(0, "#d8bc7c"); g.addColorStop(0.28, "#f3df9e");
        g.addColorStop(0.52, "#c6a35c"); g.addColorStop(0.76, "#ecd694"); g.addColorStop(1, "#b48d44");
      } else {
        g.addColorStop(0, "#aeb6c2"); g.addColorStop(0.25, "#dfe5ed");
        g.addColorStop(0.5, "#9ca5b3"); g.addColorStop(0.78, "#d4dbe4"); g.addColorStop(1, "#8d97a6");
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, foilW, foilH);

      // 2. Brushed diagonal sheen + micro metallic grain
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 1;
      for (let x = -foilH; x < foilW + foilH; x += 6) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + foilH * 0.45, foilH); ctx.stroke();
      }
      for (let i = 0; i < 600; i++) {
        ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.18)" : "rgba(15,23,42,0.09)";
        ctx.fillRect(Math.random() * foilW, Math.random() * foilH, 1.4, 1.4);
      }

      // 3. Custom 1:1 Authentic Printed Foil Medallions per Real Ticket!
      if (ticket.foilStyle === "xi-coins") {
        // Real 喜相逢: circular royal-blue-rimmed red-gold "喜" medallions!
        const cols = ticket.cols;
        const rows = Math.ceil(ticket.cells / cols);
        const cw = foilW / cols;
        const ch = foilH / rows;
        const rad = Math.min(cw, ch) * 0.37;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const cx = c * cw + cw / 2;
            const cy = r * ch + ch / 2;
            ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2);
            ctx.fillStyle = "#b91c1c"; ctx.fill();
            ctx.lineWidth = Math.max(1.5, rad * 0.13); ctx.strokeStyle = "#1d4ed8"; ctx.stroke();
            ctx.beginPath(); ctx.arc(cx, cy, rad * 0.82, 0, Math.PI * 2);
            ctx.lineWidth = 1; ctx.strokeStyle = "#fde047"; ctx.stroke();
            ctx.fillStyle = "#fef08a";
            ctx.font = `900 ${Math.max(10, Math.round(rad * 1.05))}px "STKaiti", "KaiTi", serif`;
            ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillText("喜", cx, cy + 1);
          }
        }
      } else if (ticket.foilStyle === "gem7") {
        // Real 7乐无穷: sapphire/ruby/purple gem tokens printed on foil
        const isRuby = ticket.id === "lucky7-10" && gemVariant === "ruby";
        const isPurp = ticket.id === "lucky7-5";
        const fillC = isPurp ? "rgba(107,33,168,0.68)" : isRuby ? "rgba(159,18,57,0.72)" : "rgba(30,58,138,0.72)";
        const cols = ticket.twoCols ? 6 : 4;
        const rows = ticket.twoCols ? 8 : 7;
        const cw = foilW / cols;
        const ch = foilH / rows;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const x = c * cw + 3; const y = r * ch + 2;
            ctx.fillStyle = fillC;
            ctx.fillRect(x, y, cw - 6, ch - 4);
            ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1;
            ctx.strokeRect(x, y, cw - 6, ch - 4);
            ctx.fillStyle = "#fef08a";
            ctx.font = "900 11px sans-serif";
            ctx.textAlign = "center"; ctx.textBaseline = "middle";
            const isPrizeCol = (ticket.twoCols && (c === 2 || c === 5)) || (!ticket.twoCols && c === 3);
            ctx.fillText(isPrizeCol ? "奖金" : "7", x + (cw - 6) / 2, y + (ch - 4) / 2);
          }
        }
      } else if (ticket.foilStyle === "turf7") {
        // Real 体彩《7》草坪版: crisp silver-emerald embossed "7" grid
        const cols = 5, rows = 4;
        const cw = foilW / cols, ch = foilH / rows;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const cx = c * cw + cw / 2, cy = r * ch + ch / 2;
            ctx.strokeStyle = "rgba(21,128,61,0.28)"; ctx.lineWidth = 1.2;
            ctx.strokeRect(c * cw + 4, r * ch + 4, cw - 8, ch - 8);
            ctx.fillStyle = "rgba(21,128,61,0.52)";
            ctx.font = "900 22px 'Arial Black', sans-serif";
            ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillText("7", cx, cy);
          }
        }
      } else if (ticket.foilStyle === "clover") {
        // Real 十倍幸运: golden stars + green four-leaf clover foil stamps
        ctx.fillStyle = "rgba(21,128,61,0.22)";
        ctx.font = "700 16px sans-serif";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        for (let y = 18; y < foilH; y += 28) {
          for (let x = 22; x < foilW; x += 34) {
            ctx.fillText((x + y) % 2 === 0 ? "🍀" : "★", x, y);
          }
        }
      } else {
        ctx.strokeStyle = "rgba(51,65,85,0.14)"; ctx.lineWidth = 1;
        for (let y = 14; y < foilH; y += 28) {
          for (let x = 14; x < foilW; x += 28) {
            ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.stroke();
          }
        }
      }

      // 4. Subtle translucent center instruction pill on foil
      ctx.save();
      const pillW = Math.min(foilW - 24, 290);
      const pillH = 34;
      const px = (foilW - pillW) / 2;
      const py = (foilH - pillH) / 2;
      ctx.fillStyle = "rgba(15, 23, 42, 0.56)";
      ctx.beginPath();
      ctx.roundRect(px, py, pillW, pillH, 17);
      ctx.fill();
      ctx.strokeStyle = "rgba(253, 224, 71, 0.65)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "#fef3c7";
      ctx.font = "800 12px 'PingFang SC', 'Microsoft YaHei', sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(ticket.foilLabel, foilW / 2, foilH / 2);
      ctx.restore();

      foilCtx = ctx;
    }

    function scratchStroke(x0, y0, x1, y1) {
      if (!foilCtx || revealed || isFlipped) return;
      const radius = tool === "scraper" ? 26 : tool === "finger" ? 13 : 19;
      const dx = x1 - x0, dy = y1 - y0;
      const dist = Math.hypot(dx, dy);
      const steps = Math.max(1, Math.ceil(dist / 3.5));

      foilCtx.save();
      foilCtx.globalCompositeOperation = "destination-out";
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = x0 + dx * t, py = y0 + dy * t;
        foilCtx.beginPath(); foilCtx.arc(px, py, radius * 0.86, 0, Math.PI * 2); foilCtx.fill();
        const lobes = tool === "scraper" ? 5 : 4;
        for (let k = 0; k < lobes; k++) {
          const ang = Math.random() * Math.PI * 2;
          const off = radius * (0.28 + Math.random() * 0.42);
          foilCtx.beginPath();
          foilCtx.arc(px + Math.cos(ang) * off, py + Math.sin(ang) * off, radius * (0.22 + Math.random() * 0.25), 0, Math.PI * 2);
          foilCtx.fill();
        }
      }
      foilCtx.restore();

      const tone = currentFace && currentFace.ticket.foilTone === "gold" ? "gold" : "silver";
      const flakeCount = Math.min(8, Math.max(2, Math.round(dist / 4)));
      for (let i = 0; i < flakeCount; i++) {
        const ang = Math.atan2(dy, dx) + (Math.random() - 0.5) * 2.4;
        const spd = 1.2 + Math.random() * 3.8;
        particles.push({
          x: x1 + (Math.random() - 0.5) * radius, y: y1 + (Math.random() - 0.5) * radius,
          vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 1.4,
          w: 2.2 + Math.random() * 4.5, h: 1.4 + Math.random() * 2.4,
          rot: Math.random() * Math.PI * 2, vrot: (Math.random() - 0.5) * 0.32, life: 1, tone,
        });
      }
      audio.pulseScrape(dist);
      startFxLoop();
      checkCounter++;
      if (checkCounter % 7 === 0) updateScratchedProgress();
    }

    function updateScratchedProgress() {
      if (!foilCtx || !foilW || !foilH || revealed) return;
      const img = foilCtx.getImageData(0, 0, Math.round(foilW * dpr), Math.round(foilH * dpr)).data;
      const stride = 16 * 4;
      let cleared = 0, total = 0;
      for (let i = 3; i < img.length; i += stride) { total++; if (img[i] < 96) cleared++; }
      scratchedRatio = total ? cleared / total : 0;
      const pct = Math.min(100, Math.round((scratchedRatio / 0.68) * 100));
      q("progFill").style.width = `${pct}%`;
      q("progText").textContent = `${pct}%`;
      if (scratchedRatio >= 0.66) finalizeReveal();
    }

    function spawnConfetti(big) {
      const colors = ["#fde047", "#ef4444", "#fb923c", "#34d399", "#60a5fa", "#f472b6", "#fffbeb"];
      for (let i = 0; i < (big ? 110 : 52); i++) {
        confetti.push({
          x: foilW * (0.15 + Math.random() * 0.7), y: foilH * 0.35,
          vx: (Math.random() - 0.5) * (big ? 9 : 6), vy: -3 - Math.random() * (big ? 8 : 5),
          w: 4 + Math.random() * 5, h: 3 + Math.random() * 4,
          rot: Math.random() * Math.PI * 2, vrot: (Math.random() - 0.5) * 0.28, color: pick(colors), life: 1,
        });
      }
      startFxLoop();
    }

    function startFxLoop() {
      if (rafId) return;
      const step = () => {
        if (!fxCtx) { rafId = null; return; }
        fxCtx.clearRect(0, 0, foilW, foilH);
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i]; p.x += p.vx; p.y += p.vy; p.vy += 0.24; p.vx *= 0.97; p.rot += p.vrot; p.life -= 0.032;
          if (p.life <= 0 || p.y > foilH + 16) { particles.splice(i, 1); continue; }
          fxCtx.save(); fxCtx.translate(p.x, p.y); fxCtx.rotate(p.rot); fxCtx.globalAlpha = Math.max(0, p.life);
          fxCtx.fillStyle = p.tone === "gold" ? (i % 2 === 0 ? "#f0dc9c" : "#b48d44") : (i % 2 === 0 ? "#e2e8f0" : "#64748b");
          fxCtx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); fxCtx.restore();
        }
        for (let i = confetti.length - 1; i >= 0; i--) {
          const c = confetti[i]; c.x += c.vx; c.y += c.vy; c.vy += 0.2; c.vx *= 0.99; c.rot += c.vrot; c.life -= 0.012;
          if (c.life <= 0 || c.y > foilH + 24) { confetti.splice(i, 1); continue; }
          fxCtx.save(); fxCtx.translate(c.x, c.y); fxCtx.rotate(c.rot); fxCtx.globalAlpha = Math.min(1, c.life * 1.4);
          fxCtx.fillStyle = c.color; fxCtx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h); fxCtx.restore();
        }
        if (particles.length || confetti.length) rafId = requestAnimationFrame(step);
        else rafId = null;
      };
      rafId = requestAnimationFrame(step);
    }

    function finalizeReveal() {
      if (revealed || !currentFace) return;
      revealed = true;
      audio.stopScrape();
      clearTimeout(sweepTimer);

      const stage = q("ticketStage");
      const playShell = stage.querySelector(".sg-play-shell");
      const foilCanvas = stage.querySelector(".sg-foil-canvas");
      const coinEl = stage.querySelector(".sg-coin-cursor");
      if (playShell) playShell.classList.add("is-revealed");
      if (foilCanvas) { foilCanvas.style.opacity = "0"; foilCanvas.style.pointerEvents = "none"; }
      if (coinEl) coinEl.classList.remove("is-visible");

      q("progFill").style.width = "100%";
      q("progText").textContent = "已全部刮开";

      stage.querySelectorAll('[data-win-cell="1"]').forEach((el) => el.classList.add("is-win-hit"));
      stage.querySelectorAll('[data-hit-tok="1"]').forEach((el) => el.classList.add("is-hit"));
      stage.querySelectorAll('[data-sp-tok="1"]').forEach((el) => el.classList.add("is-special"));

      const prize = currentFace.totalPrize;
      const t = currentFace.ticket;
      const tax = prize > 10000 ? Math.round(prize * 0.2) : 0;
      const netPrize = prize - tax;

      stats.bought += 1; stats.won += netPrize; stats.balance += netPrize;
      if (prize > 0) {
        stats.winCount += 1;
        if (prize > stats.bestWin) { stats.bestWin = prize; stats.bestTicket = t.name; }
      }
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;
      stats.history.unshift({ name: t.name, price: t.price, prize, tax, level: currentFace.level, time: timeStr });
      if (stats.history.length > 60) stats.history.length = 60;
      saveStats(stats);

      if (bookState) { bookState.won += netPrize; renderBookBanner(); }

      const rib = q("resultRibbon");
      rib.hidden = false;
      const isBig = prize >= t.price * 5;
      if (prize > 0) {
        rib.className = `sg-result-ribbon ${isBig ? "is-jackpot" : "is-win"}`;
        rib.innerHTML = `<div><div>${isBig ? "🎆 爆出大奖！！" : "🎉 恭喜中奖！"} · ${currentFace.level}${tax > 0 ? `（税后实得 ${fmtPrize(netPrize)}，代扣20%个税 ${fmtPrize(tax)}）` : ""}</div></div><div class="sg-res-amt">+${fmtPrize(prize)}</div>`;
        audio.playWinFanfare(isBig); spawnConfetti(isBig);
      } else {
        rib.className = "sg-result-ribbon is-lose";
        rib.innerHTML = `<div>😅 差一点点！感谢您为社会公益贡献了 ¥${(t.price * 0.2).toFixed(1)} 公益金</div><div style="font-size:12px;opacity:.8">暗码 ${currentFace.secret}</div>`;
        audio.playLoseSoft();
      }
      if (bookState && bookState.idx >= bookState.total) {
        const bNet = bookState.won - bookState.spent;
        const bRtp = ((bookState.won / bookState.spent) * 100).toFixed(1);
        showToast(`📦 整本${bookState.total}张刮完！投入¥${bookState.spent} 回血¥${bookState.won} (${bNet >= 0 ? "+" : ""}${bNet}，实测返奖${bRtp}%)`);
      }
      renderTopStats();
      renderSidePanel();
    }

    function animateSweepReveal() {
      if (revealed || !foilCtx) return;
      if (isFlipped) toggleFlip(false);
      clearTimeout(sweepTimer);
      let y = 18, dir = 1;
      const step = () => {
        if (revealed) return;
        scratchStroke(dir > 0 ? 12 : foilW - 12, y, dir > 0 ? foilW - 12 : 12, y + 6);
        y += 28; dir *= -1;
        if (y < foilH + 10) sweepTimer = setTimeout(step, 20);
        else finalizeReveal();
      };
      step();
    }

    function toggleFlip(force) {
      isFlipped = typeof force === "boolean" ? force : !isFlipped;
      const flipper = root.querySelector('[data-sg="flipper"]');
      if (flipper) flipper.classList.toggle("is-flipped", isFlipped);
      const flipBtn = root.querySelector('[data-sg-act="flip-card"]');
      if (flipBtn) flipBtn.textContent = isFlipped ? "🔄 翻回正面" : "🔄 翻看背面";
      audio.playFlip();
    }

    function issueNewTicket(isBookNext = false) {
      const t = getTicket();
      if (!isBookNext) {
        if (bookState && bookState.idx < bookState.total) isBookNext = true;
        else { bookState = null; renderBookBanner(); }
      }
      if (isBookNext && bookState) {
        bookState.idx += 1; renderBookBanner();
      } else {
        if (stats.balance < t.price) { showToast("体验金不足！已为您免费补满至 ¥1,000 继续畅玩~"); stats.balance = 1000; }
        stats.balance -= t.price; stats.spent += t.price; saveStats(stats);
      }

      revealed = false; isFlipped = false; scratchedRatio = 0; securityScratched = false;
      checkCounter = 0; particles = []; confetti = []; clearTimeout(sweepTimer);

      const flipBtn = root.querySelector('[data-sg-act="flip-card"]');
      if (flipBtn) flipBtn.textContent = "🔄 翻看背面";

      currentFace = generateTicketFace(t);
      audio.playTear();

      q("resultRibbon").hidden = true;
      q("progFill").style.width = "0%";
      q("progText").textContent = "0%";

      const variantAttr = t.id === "lucky7-10" ? `data-variant="${gemVariant}"` : "";
      const variantSwitch = t.id === "lucky7-10"
        ? `<button type="button" class="sg-variant-btn" data-sg-act="toggle-gem">${gemVariant === "sapphire" ? "💎 切换红宝石版" : "💎 切换蓝宝石版"}</button>`
        : "";

      const stage = q("ticketStage");
      stage.innerHTML = `
        <div class="sg-flipper" data-sg="flipper">
          <div class="sg-face-front">
            <div class="sg-ticket" data-skin="${t.id}" ${variantAttr}>
              <div class="sg-ticket-pattern" aria-hidden="true"></div>
              <div class="sg-t-head">
                <div style="display:flex;align-items:center;flex-wrap:wrap;gap:4px;">
                  <div class="sg-t-org"><span>${t.isTc ? "🏅" : "🧧"}</span><span>${t.org}</span></div>
                  ${variantSwitch}
                </div>
                <div class="sg-t-price-stamp">
                  <span class="sg-t-price-pill">面值 ¥${t.price}</span>
                  <span class="sg-t-max">最高奖金 ${t.maxLabel}</span>
                </div>
              </div>
              <div class="sg-t-banner">${buildBannerHtml(t)}</div>

              <div class="sg-play-shell ${t.isTc ? "is-tc-paper" : ""}" data-sg="playShell">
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
                  <div class="sg-t-rules-mini">1:1 实体票工艺复刻 · 点击上方「🔄 翻看背面」查看官方背面</div>
                </div>
                <div class="sg-security-box" data-sg-act="security-scratch" title="实体店验奖保安区（好奇点点看）">保安区<br/>刮开无效</div>
              </div>
            </div>
          </div>

          <div class="sg-face-back">
            ${buildBackHtml(currentFace)}
          </div>
        </div>
      `;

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
      const total = 10, cost = t.price * total;
      if (stats.balance < cost) { stats.balance += cost; showToast(`体验金不足，已自动赠送 ¥${cost} 体验金开启整本连刮！`); }
      stats.balance -= cost; stats.spent += cost; saveStats(stats);
      bookState = { total, idx: 0, spent: cost, won: 0 };
      showToast(`📦 已拆开一整本《${t.name}》（共10张 · ¥${cost}），开刮！`);
      issueNewTicket(true);
    }

    function bindScratchPointer(stage) {
      const foilCanvas = stage.querySelector('[data-sg="foilCanvas"]');
      const coinEl = stage.querySelector('[data-sg="coinCursor"]');
      const coinInner = stage.querySelector('[data-sg="coinInner"]');
      if (!foilCanvas) return;

      const getPos = (e) => {
        const rect = foilCanvas.getBoundingClientRect();
        return { x: Math.max(0, Math.min(rect.width, e.clientX - rect.left)), y: Math.max(0, Math.min(rect.height, e.clientY - rect.top)) };
      };
      const updateCoin = (x, y, dx, dy, pressing) => {
        if (!coinEl || revealed || isFlipped) return;
        coinEl.style.left = `${x}px`; coinEl.style.top = `${y}px`; coinEl.classList.add("is-visible");
        const tilt = Math.max(-28, Math.min(28, dx * 1.4));
        coinInner.style.transform = `rotate(${tilt - 14}deg) scale(${pressing ? 0.9 : 1}) translateY(${pressing ? 2 : -2}px)`;
      };

      foilCanvas.addEventListener("pointerdown", (e) => {
        if (revealed || isFlipped) return;
        e.preventDefault();
        foilCanvas.setPointerCapture(e.pointerId);
        isPointerDown = true;
        const pt = getPos(e); lastPt = pt;
        updateCoin(pt.x, pt.y, 0, 0, true);
        scratchStroke(pt.x, pt.y, pt.x + 0.5, pt.y + 0.5);
      });
      foilCanvas.addEventListener("pointermove", (e) => {
        if (revealed || isFlipped) return;
        const pt = getPos(e);
        const dx = lastPt ? pt.x - lastPt.x : 0, dy = lastPt ? pt.y - lastPt.y : 0;
        updateCoin(pt.x, pt.y, dx, dy, isPointerDown);
        if (isPointerDown && lastPt) scratchStroke(lastPt.x, lastPt.y, pt.x, pt.y);
        lastPt = pt;
      });
      const endDrag = () => {
        if (!isPointerDown) return;
        isPointerDown = false; audio.stopScrape();
        if (lastPt) updateCoin(lastPt.x, lastPt.y, 0, 0, false);
        updateScratchedProgress();
      };
      foilCanvas.addEventListener("pointerup", endDrag);
      foilCanvas.addEventListener("pointercancel", endDrag);
      foilCanvas.addEventListener("pointerleave", () => { if (!isPointerDown && coinEl) coinEl.classList.remove("is-visible"); });
    }

    root.addEventListener("click", (e) => {
      const pickBtn = e.target.closest("[data-sg-pick]");
      if (pickBtn) {
        activeTicketId = pickBtn.dataset.sgPick;
        bookState = null; renderBookBanner(); renderShelf(); issueNewTicket(false);
        return;
      }
      const toolBtn = e.target.closest("[data-sg-tool]");
      if (toolBtn) {
        tool = toolBtn.dataset.sgTool;
        root.querySelectorAll("[data-sg-tool]").forEach((b) => b.classList.toggle("active", b.dataset.sgTool === tool));
        const ci = root.querySelector('[data-sg="coinInner"]');
        if (ci) ci.innerHTML = TOOL_SVGS[tool];
        return;
      }
      const stabBtn = e.target.closest("[data-sg-stab]");
      if (stabBtn) { sideTab = stabBtn.dataset.sgStab; renderSidePanel(); return; }

      const actBtn = e.target.closest("[data-sg-act]");
      if (!actBtn) return;
      const act = actBtn.dataset.sgAct;
      if (act === "new-ticket") issueNewTicket(false);
      else if (act === "buy-book") startBookMode();
      else if (act === "reveal-all") animateSweepReveal();
      else if (act === "flip-card") toggleFlip();
      else if (act === "toggle-gem") {
        gemVariant = gemVariant === "sapphire" ? "ruby" : "sapphire";
        const tk = root.querySelector(".sg-ticket[data-skin='lucky7-10']");
        if (tk) tk.dataset.variant = gemVariant;
        actBtn.textContent = gemVariant === "sapphire" ? "💎 切换红宝石版" : "💎 切换蓝宝石版";
        if (!revealed) {
          const fc = root.querySelector('[data-sg="foilCanvas"]');
          if (fc) paintFoil(fc, getTicket());
        }
      } else if (act === "refill") {
        stats.balance += 1000; saveStats(stats); renderTopStats();
        showToast("💰 已免费补充 +¥1,000 虚拟体验金！");
      } else if (act === "mute") {
        audio.muted = !audio.muted; if (audio.muted) audio.stopScrape();
        actBtn.textContent = audio.muted ? "🔇 音效关" : "🔊 音效开";
        actBtn.classList.toggle("is-muted", audio.muted);
      } else if (act === "reset-stats") {
        stats = defaultStats(); saveStats(stats); renderTopStats(); renderSidePanel();
        showToast("已重置战绩与体验金（¥1,000）");
      } else if (act === "security-scratch") {
        if (!securityScratched) {
          securityScratched = true; actBtn.classList.add("is-scratched"); actBtn.innerHTML = "已刮开<br/>无效⚠️";
          showToast("⚠️ 保安区刮开无效！实体店验奖机会拒兑哦（本模拟器已宽大放行~）");
        }
      }
    });

    renderShelf();
    renderTopStats();
    renderSidePanel();
    issueNewTicket(false);

    return { selectTicket(id) { if (TICKETS.some((t) => t.id === id)) { activeTicketId = id; renderShelf(); issueNewTicket(false); } }, getTickets: () => TICKETS };
  }

  window.ScratchGame = { mount, TICKETS, POOL_SIZE, generateTicketFace, drawPrizeTier };
})();
