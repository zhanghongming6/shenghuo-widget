/* ==========================================================================
   Shenghuo Widget · 1:1 真实刮刮乐体验厅 v3 (方案A · 6款高清真票切图 + 坐标锁死套印)
   ========================================================================== */
(function () {
  "use strict";

  const STORAGE_KEY = "life_hub_scratch_stats_v1";
  const POOL_SIZE = 1000000;

  // --------------------------------------------------------------------------
  // Crisp Monochrome Black Line-Art Print SVGs (Authentic Lottery Ink Style)
  // --------------------------------------------------------------------------
  const PRINT_ICONS = {
    xi: `<svg viewBox="0 0 28 26"><path d="M7 4.5h14M14 2v7M5 9h18M8 13h12v4H8zM5 19.5h18M8 21.5h12v3.5H8z" stroke-width="2.2"/></svg>`,
    xixi: `<svg viewBox="0 0 34 26"><path d="M4 5h10M9 2v6M3 9h12M5 13h8v3.5H5zM3 18.5h12M5 20.5h8v3.5H5zM20 5h10M25 2v6M19 9h12M21 13h8v3.5h-8zM19 18.5h12M21 20.5h8v3.5h-8z" stroke-width="1.75"/></svg>`,
    cloud: `<svg viewBox="0 0 28 24"><path d="M7 18h14a4.5 4.5 0 0 0 .5-9 5.5 5.5 0 0 0-10.5-1.5A4 4 0 0 0 7 18z"/><path d="M10 14c1-2 3-2 4 0s3 2 4 0"/></svg>`,
    diamond: `<svg viewBox="0 0 28 24"><polygon points="8,4 20,4 25,10 14,21 3,10"/><path d="M3 10h22M8 4l3 6 3 11 3-11 3-6"/></svg>`,
    smile: `<svg viewBox="0 0 28 24"><circle cx="14" cy="12" r="8.8"/><circle cx="11" cy="10" r="1.1" fill="#111827"/><circle cx="17" cy="10" r="1.1" fill="#111827"/><path d="M10 14.5c1.2 2.2 6.8 2.2 8 0"/></svg>`,
    rainbow: `<svg viewBox="0 0 28 24"><path d="M4 19a10 10 0 0 1 20 0"/><path d="M7.5 19a6.5 6.5 0 0 1 13 0"/><path d="M11 19a3 3 0 0 1 6 0"/></svg>`,
    gem: `<svg viewBox="0 0 28 24"><path d="M14 3l8 9-8 9-8-9z"/><path d="M14 3v18M6 12h16"/></svg>`,
    heart: `<svg viewBox="0 0 28 24"><path d="M14 21s-9-5.6-9-11.5A5 5 0 0 1 14 6.8 5 5 0 0 1 23 9.5C23 15.4 14 21 14 21z"/><path d="M10 9.5l4 4 4-4"/></svg>`,
    knot: `<svg viewBox="0 0 28 24"><rect x="10" y="7" width="8" height="8" transform="rotate(45 14 11)"/><circle cx="14" cy="4" r="2"/><circle cx="7" cy="11" r="2"/><circle cx="21" cy="11" r="2"/><path d="M12 17v5M16 17v5"/></svg>`,
    lantern: `<svg viewBox="0 0 28 24"><ellipse cx="14" cy="12" rx="7" ry="6.5"/><path d="M11 5.5h6M11 18.5h6M14 5.5v13M10 6.5c-1.5 3.5-1.5 7.5 0 11M18 6.5c1.5 3.5 1.5 7.5 0 11M14 18.5v4"/></svg>`,
    clover: `<svg viewBox="0 0 28 24"><circle cx="11" cy="9" r="3.5"/><circle cx="17" cy="9" r="3.5"/><circle cx="11" cy="15" r="3.5"/><circle cx="17" cy="15" r="3.5"/><path d="M14 15v7"/></svg>`,
    crown: `<svg viewBox="0 0 28 24"><path d="M4 18l2-11 5 5 3-7 3 7 5-5 2 11z"/><path d="M4 21h20"/></svg>`,
    bell: `<svg viewBox="0 0 28 24"><path d="M14 4a6 6 0 0 0-6 6v5l-2 2h16l-2-2v-5a6 6 0 0 0-6-6z"/><path d="M12 19a2 2 0 0 0 4 0"/></svg>`,
    star: `<svg viewBox="0 0 28 24"><polygon points="14,3 17,9.5 24,10.2 18.8,14.8 20.3,21.5 14,18 7.7,21.5 9.2,14.8 4,10.2 11,9.5"/></svg>`,
    ingot: `<svg viewBox="0 0 28 24"><path d="M4 14c2 4 6 6 10 6s8-2 10-6l-2-4c-2 2-5 3-8 3s-6-1-8-3z"/><path d="M9 12a5 4 0 0 1 10 0"/></svg>`,
    coin: `<svg viewBox="0 0 28 24"><circle cx="14" cy="12" r="8.5"/><rect x="11" y="9" width="6" height="6"/></svg>`,
    fish: `<svg viewBox="0 0 32 24"><path d="M4 12c4-5 10-6 16-3 3-2 6-3 8-4-1 3-1 5 0 7-1 2-1 4 0 7-2-1-5-2-8-4-6 3-12 2-16-3z"/><circle cx="10" cy="11" r="1.2" fill="#111827"/></svg>`,
  };

  const XXF_DECOY_ICONS = ["cloud", "diamond", "smile", "rainbow", "gem", "heart", "knot", "lantern", "clover", "ingot"];
  const L7_DECOY_ICONS = ["diamond", "crown", "bell", "star", "clover", "coin", "ingot", "heart"];

  // Exact Official Lottery Pinyin Strings
  const PRIZE_PINYIN = {
    10: "YISHI", 20: "ERSHI", 30: "SANSHI", 40: "SISHI", 50: "WUSHI",
    60: "LIUSHI", 70: "QISHI", 80: "BASHI", 100: "YIBAI", 200: "ERBAI",
    300: "SANBAI", 400: "SIBAI", 500: "WUBAI", 1000: "YIQIAN", 2000: "ERQIAN",
    5000: "WUQIAN", 10000: "YIWAN", 20000: "ERWAN", 25000: "ERWANWU",
    50000: "WUWAN", 100000: "SHIWAN", 250000: "ERSHIWUWAN", 300000: "SANSHIWAN",
    400000: "SISHIWAN", 800000: "BASHIWAN", 1000000: "YIBAIWAN",
  };
  const DIG_PY = ["LING", "YI", "ER", "SAN", "SI", "WU", "LIU", "QI", "BA", "JIU"];

  function numPinyin(n) {
    if (n === 7) return "QI";
    if (n === 77) return "QIQI";
    if (n === 777) return "QIQIQI";
    const s = String(n).padStart(2, "0");
    if (s === "10") return "SHI";
    const a = Number(s[0]), b = Number(s[1]);
    if (a === 0) return "LING" + DIG_PY[b];
    if (a === 1) return "SHI" + (b ? DIG_PY[b] : "");
    return DIG_PY[a] + (b ? DIG_PY[b] : "SHI");
  }

  function prizePinyin(v) {
    if (PRIZE_PINYIN[v]) return PRIZE_PINYIN[v];
    if (v >= 10000) return `${Math.round(v / 10000)}WAN`;
    if (v >= 1000) return `${Math.round(v / 1000)}QIAN`;
    return `${v}YUAN`;
  }

  // Haoyun-10 exact measured per-row normalized rects [left%, right%, numCount] matching haoyun_front_0.jpg
  const HAOYUN_ROWS = [
    { l: 0.082, r: 0.895, n: 8 },
    { l: 0.082, r: 0.880, n: 8 },
    { l: 0.082, r: 0.862, n: 8 },
    { l: 0.120, r: 0.840, n: 7 },
    { l: 0.160, r: 0.815, n: 6 },
    { l: 0.200, r: 0.780, n: 5 },
    { l: 0.245, r: 0.735, n: 4 },
    { l: 0.285, r: 0.695, n: 3 },
    { l: 0.325, r: 0.655, n: 2 },
    { l: 0.365, r: 0.615, n: 1 },
  ];

  // --------------------------------------------------------------------------
  // Scheme A — 6 Authentic Photo-Sliced Hero Tickets (EXACT 65.00% Statutory RTP)
  // --------------------------------------------------------------------------
  const TICKETS = [
    {
      id: "xixiangfeng-10",
      name: "喜相逢",
      org: "中国福利彩票 · 刮刮乐",
      orgShort: "福彩",
      isTc: false,
      price: 10,
      maxPrize: 300000,
      maxLabel: "最高 30万",
      type: "xxf",
      rows: 2,
      cols: 5,
      cells: 10,
      img: "tickets/xixiangfeng-10.webp",
      ratio: "800 / 1200",
      widthPx: 368,
      foilMode: "image",
      foilTone: "silver",
      zones: [{ id: "main", x: 0.160, y: 0.4867, w: 0.6783, h: 0.2000 }],
      security: { x: 0.033, y: 0.878, w: 0.458, h: 0.105 },
      ruleShort: "刮出「喜」图符得下方奖金；刮出「囍」图符得下方奖金两倍，兼中兼得",
      decoyPrizes: [10, 20, 30, 40, 50, 100, 200, 500, 1000, 10000, 300000],
      tiers: [
        { level: "一等奖", prize: 300000, count: 1 },
        { level: "二等奖", prize: 10000, count: 5 },
        { level: "三等奖", prize: 1000, count: 60 },
        { level: "四等奖", prize: 500, count: 200 },
        { level: "五等奖", prize: 200, count: 800 },
        { level: "六等奖", prize: 100, count: 3000 },
        { level: "七等奖", prize: 50, count: 14000 },
        { level: "八等奖", prize: 30, count: 35000 },
        { level: "九等奖", prize: 20, count: 116000 },
        { level: "十等奖", prize: 10, count: 146000 },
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
      maxLabel: "最高 80万",
      type: "xxf",
      rows: 5,
      cols: 5,
      cells: 25,
      img: "tickets/xixiangfeng-20.webp",
      ratio: "760 / 1520",
      widthPx: 306,
      foilMode: "image",
      foilTone: "silver",
      zones: [{ id: "main", x: 0.1621, y: 0.3932, w: 0.6774, h: 0.3492 }],
      security: { x: 0.04, y: 0.885, w: 0.45, h: 0.095 },
      ruleShort: "25次中奖机会！刮出「喜」得下方奖金，刮出「囍」得两倍，兼中兼得",
      decoyPrizes: [20, 30, 50, 100, 200, 500, 1000, 2000, 10000, 800000],
      tiers: [
        { level: "一等奖", prize: 800000, count: 1 },
        { level: "二等奖", prize: 10000, count: 8 },
        { level: "三等奖", prize: 2000, count: 50 },
        { level: "四等奖", prize: 1000, count: 150 },
        { level: "五等奖", prize: 500, count: 500 },
        { level: "六等奖", prize: 200, count: 2400 },
        { level: "七等奖", prize: 100, count: 12000 },
        { level: "八等奖", prize: 50, count: 48000 },
        { level: "九等奖", prize: 30, count: 118000 },
        { level: "十等奖", prize: 20, count: 200000 },
      ],
    },
    {
      id: "lucky7-10",
      name: "7乐无穷·宝石",
      org: "中国福利彩票 · 刮刮乐",
      orgShort: "福彩",
      isTc: false,
      price: 10,
      maxPrize: 250000,
      maxLabel: "最高 25万",
      type: "lucky7-10",
      img: "tickets/lucky7-10-sapphire.webp",
      imgRuby: "tickets/lucky7-10-ruby.webp",
      ratio: "660 / 994",
      widthPx: 368,
      foilMode: "image",
      foilTone: "gold",
      zones: [
        { id: "left", x: 0.129, y: 0.313, w: 0.365, h: 0.482 },
        { id: "right", x: 0.572, y: 0.313, w: 0.365, h: 0.482 },
      ],
      security: { x: 0.048, y: 0.896, w: 0.425, h: 0.082 },
      ruleShort: "16局游戏！同局刮出3个相同图符即中奖（「7」可百搭任意图符，3个「7」得两倍）",
      decoyPrizes: [10, 20, 30, 50, 100, 200, 500, 1000, 10000, 250000],
      tiers: [
        { level: "一等奖", prize: 250000, count: 1 },
        { level: "二等奖", prize: 10000, count: 6 },
        { level: "三等奖", prize: 1000, count: 70 },
        { level: "四等奖", prize: 500, count: 240 },
        { level: "五等奖", prize: 200, count: 1000 },
        { level: "六等奖", prize: 100, count: 4000 },
        { level: "七等奖", prize: 50, count: 16000 },
        { level: "八等奖", prize: 30, count: 40000 },
        { level: "九等奖", prize: 20, count: 100000 },
        { level: "十等奖", prize: 10, count: 140000 },
      ],
    },
    {
      id: "lucky7-20",
      name: "幸运大7·草坪",
      org: "中国体育彩票 · 顶呱刮",
      orgShort: "体彩",
      isTc: true,
      price: 20,
      maxPrize: 1000000,
      maxLabel: "最高 100万",
      type: "turf7",
      rows: 4,
      cols: 5,
      cells: 20,
      img: "tickets/lucky7-20.webp",
      ratio: "640 / 1266",
      widthPx: 310,
      foilMode: "turf7-coins",
      foilTone: "silver",
      zones: [{ id: "main", x: 0.025, y: 0.5435, w: 0.950, h: 0.3128 }],
      security: { x: 0.028, y: 0.929, w: 0.319, h: 0.052 },
      ruleShort: "20次中奖机会！刮出「7」得下方金额，「77」得2倍，「777」得3倍，兼中兼得",
      decoyPrizes: [20, 30, 50, 70, 100, 200, 500, 1000, 10000, 1000000],
      tiers: [
        { level: "一等奖", prize: 1000000, count: 1 },
        { level: "二等奖", prize: 10000, count: 10 },
        { level: "三等奖", prize: 1000, count: 200 },
        { level: "四等奖", prize: 500, count: 600 },
        { level: "五等奖", prize: 200, count: 2500 },
        { level: "六等奖", prize: 100, count: 13000 },
        { level: "七等奖", prize: 70, count: 20000 },
        { level: "八等奖", prize: 50, count: 40000 },
        { level: "九等奖", prize: 30, count: 100000 },
        { level: "十等奖", prize: 20, count: 160000 },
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
      maxLabel: "最高 40万",
      type: "haoyun",
      img: "tickets/haoyun-10.webp",
      ratio: "660 / 1000",
      widthPx: 368,
      foilMode: "haoyun-emboss",
      foilTone: "gold",
      zones: [
        {
          id: "main",
          x: 0.075, y: 0.200, w: 0.830, h: 0.598,
          poly: [[0.075, 0.200], [0.905, 0.200], [0.898, 0.382], [0.625, 0.798], [0.355, 0.798], [0.075, 0.382]],
        },
        { id: "winbox", x: 0.088, y: 0.635, w: 0.165, h: 0.130 },
      ],
      security: { x: 0.095, y: 0.895, w: 0.435, h: 0.082 },
      ruleShort: "任意「我的号码」与左下角「中奖号码」相同即中该行奖金；刮出「10」中该行10倍",
      decoyPrizes: [10, 20, 40, 50, 60, 100, 200, 500, 1000, 10000, 400000],
      tiers: [
        { level: "一等奖", prize: 400000, count: 1 },
        { level: "二等奖", prize: 10000, count: 5 },
        { level: "三等奖", prize: 1000, count: 60 },
        { level: "四等奖", prize: 500, count: 200 },
        { level: "五等奖", prize: 200, count: 900 },
        { level: "六等奖", prize: 100, count: 4000 },
        { level: "七等奖", prize: 60, count: 10000 },
        { level: "八等奖", prize: 40, count: 25000 },
        { level: "九等奖", prize: 20, count: 110000 },
        { level: "十等奖", prize: 10, count: 151000 },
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
      maxLabel: "最高 25万",
      type: "shibei",
      img: "tickets/shibei-10.webp",
      ratio: "675 / 1020",
      widthPx: 368,
      foilMode: "image",
      foilTone: "gold",
      zones: [
        { id: "winbox", x: 0.7956, y: 0.054, w: 0.1733, h: 0.1092 },
        {
          id: "main",
          x: 0.025, y: 0.185, w: 0.945, h: 0.631,
          poly: [[0.595, 0.185], [0.970, 0.185], [0.970, 0.816], [0.025, 0.816], [0.025, 0.720]],
        },
      ],
      security: { x: 0.02, y: 0.86, w: 0.42, h: 0.115 },
      ruleShort: "正阶梯10场游戏！任意号码与右上角「中奖号码」相同即中该场奖金；出现「双鱼」中10倍",
      decoyPrizes: [10, 20, 30, 50, 100, 200, 500, 1000, 10000, 250000],
      tiers: [
        { level: "一等奖", prize: 250000, count: 1 },
        { level: "二等奖", prize: 10000, count: 6 },
        { level: "三等奖", prize: 1000, count: 70 },
        { level: "四等奖", prize: 500, count: 240 },
        { level: "五等奖", prize: 200, count: 1000 },
        { level: "六等奖", prize: 100, count: 4000 },
        { level: "七等奖", prize: 50, count: 16000 },
        { level: "八等奖", prize: 30, count: 40000 },
        { level: "九等奖", prize: 20, count: 100000 },
        { level: "十等奖", prize: 10, count: 140000 },
      ],
    },
  ];

  // --------------------------------------------------------------------------
  // Cryptographically Fair RNG + Exact Statutory Pool Draw
  // --------------------------------------------------------------------------
  function randInt(max) {
    if (window.crypto && window.crypto.getRandomValues) {
      const a = new Uint32Array(1);
      window.crypto.getRandomValues(a);
      return a[0] % max;
    }
    return Math.floor(Math.random() * max);
  }
  function pick(arr) { return arr[randInt(arr.length)]; }
  function fmtPrize(n) { return `¥${Number(n).toLocaleString("en-US")}`; }

  function drawPrizeTier(ticket) {
    const r = randInt(POOL_SIZE);
    let acc = 0;
    for (const tier of ticket.tiers) {
      acc += tier.count;
      if (r < acc) return { prize: tier.prize, level: tier.level };
    }
    return { prize: 0, level: "未中奖" };
  }

  function secretCodeFor(prize) {
    if (prize === 0) return pick(["V00", "N0W", "ZRO", "NIL"]);
    const map = { 10: "TEN", 20: "TWY", 30: "THY", 40: "FRT", 50: "FTY", 60: "SXY", 70: "SVY", 100: "HUN", 200: "THD", 500: "FHD", 1000: "ONE" };
    return map[prize] || (prize >= 100000 ? "TOP" : "BIG");
  }

  function makeSerial(ticket) {
    const prefix = ticket.isTc ? "20-0777" : "J0790";
    const seg = () => String(randInt(90000) + 10000);
    return `${prefix}-${seg()}-${seg()}-${String(randInt(900) + 100)}`;
  }

  function splitPrize(total, maxSlots, mults) {
    if (total <= 0) return [];
    for (const m of mults) {
      if (m > 1 && total % m === 0 && total / m >= 10 && randInt(100) < 34) {
        return [{ base: total / m, mult: m }];
      }
    }
    if (maxSlots >= 2 && total >= 20 && total <= 500 && randInt(100) < 30) {
      const halves = [
        [total / 2, total / 2],
        [Math.floor(total * 0.4 / 10) * 10, total - Math.floor(total * 0.4 / 10) * 10],
      ].filter((p) => p[0] >= 10 && p[1] >= 10 && p[0] % 10 === 0 && p[1] % 10 === 0);
      if (halves.length) {
        const pair = pick(halves);
        return [{ base: pair[0], mult: 1 }, { base: pair[1], mult: 1 }];
      }
    }
    return [{ base: total, mult: 1 }];
  }

  function generateTicketFace(ticket) {
    const draw = drawPrizeTier(ticket);
    const totalPrize = draw.prize;
    const serial = makeSerial(ticket);
    const secret = secretCodeFor(totalPrize);

    // 1. 喜相逢 10 / 20
    if (ticket.type === "xxf") {
      const wins = splitPrize(totalPrize, 2, [2]);
      const winIdxs = new Set();
      while (winIdxs.size < wins.length) winIdxs.add(randInt(ticket.cells));
      const idxList = [...winIdxs];
      const cells = [];
      for (let i = 0; i < ticket.cells; i++) {
        const wi = idxList.indexOf(i);
        if (wi >= 0) {
          const w = wins[wi];
          cells.push({ icon: w.mult === 2 ? "xixi" : "xi", amt: w.base, mult: w.mult, isWin: true });
        } else {
          cells.push({ icon: pick(XXF_DECOY_ICONS), amt: pick(ticket.decoyPrizes), mult: 1, isWin: false });
        }
      }
      return { ticket, totalPrize, level: draw.level, serial, secret, cells };
    }

    // 2. 福彩《7乐无穷》10元 (16 rows: 3 symbols + prize; 7 wildcard; 3×7 = ×2)
    if (ticket.type === "lucky7-10") {
      const wins = splitPrize(totalPrize, 2, [2]);
      const winRows = new Set();
      while (winRows.size < wins.length) winRows.add(randInt(16));
      const winList = [...winRows];
      const rows = [];
      for (let r = 0; r < 16; r++) {
        const wi = winList.indexOf(r);
        if (wi >= 0) {
          const w = wins[wi];
          let syms;
          if (w.mult === 2) syms = ["7", "7", "7"];
          else {
            const sym = pick(L7_DECOY_ICONS);
            syms = randInt(100) < 42 ? [sym, "7", sym] : [sym, sym, sym];
          }
          rows.push({ idx: r + 1, syms, amt: w.base, mult: w.mult, isWin: true });
        } else {
          const a = pick(L7_DECOY_ICONS);
          let b = pick(L7_DECOY_ICONS);
          while (b === a) b = pick(L7_DECOY_ICONS);
          const c = pick(L7_DECOY_ICONS);
          rows.push({ idx: r + 1, syms: [a, b, c], amt: pick(ticket.decoyPrizes), mult: 1, isWin: false });
        }
      }
      return { ticket, totalPrize, level: draw.level, serial, secret, rows };
    }

    // 3. 体彩《幸运大7·草坪版》20元 (4×5=20 cells, 7/77/777 = 1×/2×/3×)
    if (ticket.type === "turf7") {
      const wins = splitPrize(totalPrize, 2, [3, 2]);
      const winIdxs = new Set();
      while (winIdxs.size < wins.length) winIdxs.add(randInt(20));
      const idxList = [...winIdxs];
      const cells = [];
      for (let i = 0; i < 20; i++) {
        const wi = idxList.indexOf(i);
        if (wi >= 0) {
          const w = wins[wi];
          const num = w.mult === 3 ? 777 : w.mult === 2 ? 77 : 7;
          cells.push({ num, text: String(num), amt: w.base, mult: w.mult, isWin: true });
        } else {
          let n = randInt(49) + 1;
          while (n === 7 || n === 17 || n === 27 || n === 37 || n === 47) n = randInt(49) + 1;
          cells.push({ num: n, text: String(n).padStart(2, "0"), amt: pick(ticket.decoyPrizes), mult: 1, isWin: false });
        }
      }
      return { ticket, totalPrize, level: draw.level, serial, secret, cells };
    }

    // 4. 好运十倍 (Inverted trapezoid 10 rows, 10=×10) & 十倍幸运 (Staircase 10 rows, fish=×10)
    const isHaoyun = ticket.type === "haoyun";
    const rowCounts = isHaoyun ? HAOYUN_ROWS.map((x) => x.n) : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    let winNum = randInt(58) + 1;
    while (isHaoyun && winNum === 10) winNum = randInt(58) + 1;
    const winStr = String(winNum).padStart(2, "0");

    const wins = splitPrize(totalPrize, 2, [10]);
    const winRows = new Set();
    while (winRows.size < wins.length) winRows.add(randInt(10));
    const winList = [...winRows];

    const rows = [];
    for (let r = 0; r < 10; r++) {
      const cnt = rowCounts[r];
      const wi = winList.indexOf(r);
      const used = new Set();
      const nums = [];
      for (let k = 0; k < cnt; k++) {
        let n = randInt(58) + 1;
        while (n === winNum || (isHaoyun && n === 10) || used.has(n)) n = randInt(58) + 1;
        used.add(n);
        nums.push({ n, text: String(n).padStart(2, "0"), isHit: false, isSpecial: false });
      }
      if (wi >= 0) {
        const w = wins[wi];
        const pos = randInt(cnt);
        if (w.mult === 10) {
          nums[pos] = isHaoyun
            ? { n: 10, text: "10", isHit: true, isSpecial: true }
            : { n: -1, text: "FISH", isHit: true, isSpecial: true };
        } else {
          nums[pos] = { n: winNum, text: winStr, isHit: true, isSpecial: false };
        }
        rows.push({ idx: r + 1, nums, amt: w.base, mult: w.mult, isWin: true });
      } else {
        rows.push({ idx: r + 1, nums, amt: pick(ticket.decoyPrizes), mult: 1, isWin: false });
      }
    }
    return { ticket, totalPrize, level: draw.level, serial, secret, winNum, winStr, rows };
  }

  // --------------------------------------------------------------------------
  // Procedural Web Audio Engine (Velocity-Reactive Scraping, Tear, Flip, Win)
  // --------------------------------------------------------------------------
  class ScratchAudio {
    constructor() { this.ctx = null; this.muted = false; this.noiseBuf = null; this.scrapeNode = null; this.scrapeGain = null; this.stopTimer = null; }
    ensure() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
      }
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      if (!this.noiseBuf) {
        const len = Math.floor(this.ctx.sampleRate * 1.2);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;
      }
      return this.ctx;
    }
    pulseScrape(speed = 10) {
      const ctx = this.ensure();
      if (!ctx) return;
      if (!this.scrapeNode) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf; src.loop = true;
        const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 3400; bp.Q.value = 1.6;
        const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 1500;
        const g = ctx.createGain(); g.gain.value = 0.0001;
        src.connect(bp); bp.connect(hp); hp.connect(g); g.connect(ctx.destination);
        src.start();
        this.scrapeNode = src; this.scrapeGain = g; this.scrapeFilter = bp;
      }
      const now = ctx.currentTime;
      const level = Math.min(0.11, 0.025 + speed * 0.0028);
      this.scrapeFilter.frequency.setTargetAtTime(2600 + Math.min(2600, speed * 55), now, 0.03);
      this.scrapeGain.gain.setTargetAtTime(level, now, 0.015);
      clearTimeout(this.stopTimer);
      this.stopTimer = setTimeout(() => this.stopScrape(), 95);
    }
    stopScrape() {
      if (this.scrapeGain && this.ctx) this.scrapeGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.03);
    }
    playTear() {
      const ctx = this.ensure(); if (!ctx) return;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.setValueAtTime(1600, now); bp.frequency.exponentialRampToValueAtTime(5200, now + 0.14);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.08, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      src.connect(bp); bp.connect(g); g.connect(ctx.destination);
      src.start(now); src.stop(now + 0.17);
    }
    playFlip() {
      const ctx = this.ensure(); if (!ctx) return;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(1400, now); lp.frequency.exponentialRampToValueAtTime(420, now + 0.14);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.06, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      src.connect(lp); lp.connect(g); g.connect(ctx.destination);
      src.start(now); src.stop(now + 0.16);
    }
    playWinFanfare(isBig) {
      const ctx = this.ensure(); if (!ctx) return;
      const now = ctx.currentTime;
      const notes = isBig ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98] : [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator(); const g = ctx.createGain();
        osc.type = isBig ? "triangle" : "sine";
        osc.frequency.setValueAtTime(freq, now + i * 0.085);
        g.gain.setValueAtTime(0.001, now + i * 0.085);
        g.gain.linearRampToValueAtTime(isBig ? 0.14 : 0.1, now + i * 0.085 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.085 + 0.36);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(now + i * 0.085); osc.stop(now + i * 0.085 + 0.38);
      });
    }
    playLoseSoft() {
      const ctx = this.ensure(); if (!ctx) return;
      const now = ctx.currentTime;
      [330, 277].forEach((freq, i) => {
        const osc = ctx.createOscillator(); const g = ctx.createGain();
        osc.type = "sine"; osc.frequency.setValueAtTime(freq, now + i * 0.12);
        g.gain.setValueAtTime(0.055, now + i * 0.12); g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.2);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(now + i * 0.12); osc.stop(now + i * 0.12 + 0.22);
      });
    }
  }

  // --------------------------------------------------------------------------
  // Persistent Wallet & History
  // --------------------------------------------------------------------------
  function defaultStats() { return { balance: 1000, spent: 0, won: 0, bought: 0, winCount: 0, bestWin: 0, bestTicket: "", history: [] }; }
  function loadStats() {
    try { const raw = localStorage.getItem(STORAGE_KEY); if (!raw) return defaultStats(); return Object.assign(defaultStats(), JSON.parse(raw)); }
    catch { return defaultStats(); }
  }
  function saveStats(st) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(st)); if (window.CloudSync && typeof window.CloudSync.markDirty === "function") window.CloudSync.markDirty(); }
    catch {}
  }

  const TOOL_SVGS = {
    coin: `<svg viewBox="0 0 44 44" width="44" height="44"><defs><radialGradient id="sgC" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#f8fafc"/><stop offset="45%" stop-color="#cbd5e1"/><stop offset="85%" stop-color="#94a3b8"/><stop offset="100%" stop-color="#64748b"/></radialGradient></defs><circle cx="22" cy="22" r="19.5" fill="url(#sgC)" stroke="#e2e8f0" stroke-width="2"/><circle cx="22" cy="22" r="15.5" fill="none" stroke="#64748b" stroke-width="1" stroke-dasharray="2 2"/><text x="22" y="27" text-anchor="middle" font-size="14" font-weight="900" fill="#334155">1元</text></svg>`,
    scraper: `<svg viewBox="0 0 44 44" width="44" height="44"><rect x="6" y="10" width="32" height="24" rx="4" fill="#f59e0b" stroke="#fef08a" stroke-width="2"/><rect x="6" y="15" width="32" height="5" fill="#78350f"/><text x="22" y="30" text-anchor="middle" font-size="9" font-weight="900" fill="#fffbeb">刮卡器</text></svg>`,
    finger: `<svg viewBox="0 0 44 44" width="44" height="44"><circle cx="22" cy="22" r="13" fill="rgba(253,186,116,0.9)" stroke="#fff7ed" stroke-width="2"/><circle cx="22" cy="18" r="6" fill="rgba(255,255,255,0.45)"/></svg>`,
  };

  // Image preload cache for zero-flicker foil painting
  const IMG_CACHE = new Map();
  function loadImg(src) {
    if (IMG_CACHE.has(src)) return IMG_CACHE.get(src);
    const p = new Promise((resolve) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = src;
    });
    IMG_CACHE.set(src, p);
    return p;
  }

  // --------------------------------------------------------------------------
  // Mount Controller
  // --------------------------------------------------------------------------
  function mount(container, opts = {}) {
    if (!container) return null;
    const standalone = !!opts.standalone;
    const audio = new ScratchAudio();
    let stats = loadStats();
    let activeTicketId = (opts.ticketId && TICKETS.some((t) => t.id === opts.ticketId)) ? opts.ticketId : TICKETS[0].id;
    let gemVariant = "sapphire";
    let currentFace = null;
    let revealed = false;
    let isFlipped = false;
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
    let initialOpaque = 1;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let securityScratched = false;
    let sweepTimer = null;
    let toastTimer = null;
    let resizeObs = null;

    const getTicket = () => TICKETS.find((t) => t.id === activeTicketId) || TICKETS[0];
    const getTicketImgSrc = (t) => (t.id === "lucky7-10" && gemVariant === "ruby" ? t.imgRuby : t.img);

    container.innerHTML = `
      <div class="sg-root ${standalone ? "sg-standalone" : ""}" id="sgRoot">
        <div class="sg-topbar">
          <div class="sg-brand">
            <div class="sg-brand-badge">刮</div>
            <div>
              <div class="sg-brand-title">
                <span>1:1 真票切图刮刮乐体验厅</span>
                <span class="sg-rtp-pill">6款王牌真票 · 0px精准套印 · 65%返奖率</span>
              </div>
              <div class="sg-brand-sub">高清真票原图切图 · 真实防伪水波纹/等高线底纸 · 黑线描图符与拼音喷码 · 3D翻看官方背面</div>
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
            <div class="sg-ticket-subbar" data-sg="ticketSubbar"></div>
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
                💡 <b>实体票工艺提示：</b>按住硬币只在覆膜区刮开，票面外框/插画区不会误伤；点击票面下方<b>「保安区」</b>有实体店彩蛋，点击<b>「🔄 翻看背面」</b>可查看 1:1 白底黑字官方背面并签名留念！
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
        <button type="button" class="sg-ticket-tab ${t.id === activeTicketId ? "active" : ""}" data-sg-pick="${t.id}">
          <div class="sg-tab-thumb"><img src="${getTicketImgSrc(t)}" alt="${t.name}" loading="lazy" /></div>
          <div class="sg-tab-info">
            <div class="sg-tab-name">${t.name}</div>
            <div class="sg-tab-meta">
              <span class="sg-tab-price">¥${t.price}</span>
              <span class="sg-tab-org ${t.isTc ? "is-tc" : ""}">${t.orgShort}</span>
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
        q("sideTitle").textContent = `《${t.name}》官方奖级表`;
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
        q("sideSub").textContent = `共记录最近 ${stats.history.length} 张（支持口令云同步）`;
        q("sideBody").innerHTML = !stats.history.length
          ? `<div style="padding:24px 0;text-align:center;color:#94a3b8;font-size:12px;">还没有刮票记录，快用硬币刮开第一张吧！</div>`
          : `<div class="sg-hist-list">${stats.history.map((h) => `
              <div class="sg-hist-item ${h.prize > 0 ? "is-win" : ""}">
                <div><div class="sg-hist-name">${h.name} · ¥${h.price}</div><div class="sg-hist-meta">${h.time} · ${h.level}${h.tax > 0 ? ` · 扣税¥${h.tax}` : ""}</div></div>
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

    function renderSubbar() {
      const t = getTicket();
      const gemBtn = t.id === "lucky7-10"
        ? `<button type="button" class="sg-variant-btn" data-sg-act="toggle-gem">${gemVariant === "sapphire" ? "💎 切换红宝石版" : "💎 切换蓝宝石版"}</button>`
        : "";
      q("ticketSubbar").innerHTML = `<span>🎯 ${t.ruleShort}</span>${gemBtn}`;
    }

    function zoneStyle(z) {
      const base = `left:${(z.x * 100).toFixed(3)}%;top:${(z.y * 100).toFixed(3)}%;width:${(z.w * 100).toFixed(3)}%;height:${(z.h * 100).toFixed(3)}%;`;
      if (!z.poly) return base;
      const pts = z.poly.map(([px, py]) => `${(((px - z.x) / z.w) * 100).toFixed(2)}% ${(((py - z.y) / z.h) * 100).toFixed(2)}%`).join(", ");
      return `${base}clip-path:polygon(${pts});`;
    }

    function scatterSecretHtml(secret) {
      const ch = secret.split("");
      return `
        <span class="sg-sec-ch" style="left:19%;top:45%">${ch[0] || "V"}</span>
        <span class="sg-sec-ch" style="left:53%;top:38%">${ch[1] || "0"}</span>
        <span class="sg-sec-ch" style="left:77%;top:53%">${ch[2] || "0"}</span>`;
    }

    function buildZonesHtml(face) {
      const t = face.ticket;
      const paperCls = t.isTc ? "sg-paper-tc" : "sg-paper-fc";

      // 1. 喜相逢 10 / 20
      if (t.type === "xxf") {
        const z = t.zones[0];
        return `
          <div class="sg-zone-underlay ${paperCls}" style="${zoneStyle(z)}">
            <div class="sg-grid-xxf ${t.rows === 5 ? "r5c5" : "r2c5"}">
              ${face.cells.map((c) => `
                <div class="sg-p-cell" data-win-cell="${c.isWin ? "1" : "0"}">
                  ${PRINT_ICONS[c.icon]}
                  <div class="sg-p-amt">${fmtPrize(c.amt)}</div>
                  <div class="sg-p-py">${prizePinyin(c.amt)}</div>
                </div>`).join("")}
            </div>
            ${scatterSecretHtml(face.secret)}
          </div>`;
      }

      // 2. 福彩《7乐无穷》10元 (2 separate column zones keeping real 01..16 numbers on ticket!)
      if (t.type === "lucky7-10") {
        const renderCol = (z, slice, showSec) => `
          <div class="sg-zone-underlay ${paperCls}" style="${zoneStyle(z)}">
            <div class="sg-l7-col">
              ${slice.map((r) => `
                <div class="sg-l7-r" data-win-cell="${r.isWin ? "1" : "0"}">
                  <div class="sg-l7-syms">
                    ${r.syms.map((s) => s === "7"
                      ? `<div class="sg-l7-sym is-7">7</div>`
                      : `<div class="sg-l7-sym">${PRINT_ICONS[s]}</div>`).join("")}
                  </div>
                  <div class="sg-l7-pr">
                    <div class="sg-p-amt">${fmtPrize(r.amt)}</div>
                    <div class="sg-p-py">${prizePinyin(r.amt)}</div>
                  </div>
                </div>`).join("")}
            </div>
            ${showSec ? scatterSecretHtml(face.secret) : ""}
          </div>`;
        return renderCol(t.zones[0], face.rows.slice(0, 8), true) + renderCol(t.zones[1], face.rows.slice(8, 16), false);
      }

      // 3. 体彩《幸运大7》20元草坪版 (4×5 Grid)
      if (t.type === "turf7") {
        const z = t.zones[0];
        return `
          <div class="sg-zone-underlay ${paperCls}" style="${zoneStyle(z)}">
            <div class="sg-grid-t7">
              ${face.cells.map((c) => `
                <div class="sg-t7-cell" data-win-cell="${c.isWin ? "1" : "0"}">
                  <div class="sg-t7-num ${c.mult > 1 ? "is-777" : ""}">${c.text}</div>
                  <div class="sg-t7-num-py">${numPinyin(c.num)}</div>
                  <div class="sg-t7-amt">${fmtPrize(c.amt)}</div>
                  <div class="sg-p-py">${prizePinyin(c.amt)}</div>
                </div>`).join("")}
            </div>
            ${scatterSecretHtml(face.secret)}
          </div>`;
      }

      // 4. 福彩《好运十倍》10元 (Inverted trapezoid 10 rows + Bottom-left 中奖号码)
      if (t.type === "haoyun") {
        const zm = t.zones[0], zw = t.zones[1];
        const rowsHtml = face.rows.map((r, i) => {
          const spec = HAOYUN_ROWS[i];
          const topPct = i * 10;
          const leftPct = ((spec.l - zm.x) / zm.w) * 100;
          const widthPct = ((spec.r - spec.l) / zm.w) * 100;
          return `
            <div class="sg-hy-row" data-win-cell="${r.isWin ? "1" : "0"}"
                 style="top:${topPct}%;height:10%;left:${leftPct.toFixed(2)}%;width:${widthPct.toFixed(2)}%;">
              <div class="sg-hy-nums">
                ${r.nums.map((nm) => `
                  <div class="sg-hy-tok" data-hit-tok="${nm.isHit ? "1" : "0"}" data-sp-tok="${nm.isSpecial ? "1" : "0"}">
                    <b>${nm.text}</b><small>${numPinyin(nm.n)}</small>
                  </div>`).join("")}
              </div>
              <div class="sg-hy-pr">
                <div class="sg-p-amt">${fmtPrize(r.amt)}</div>
                <div class="sg-p-py">${prizePinyin(r.amt)}</div>
              </div>
            </div>`;
        }).join("");
        return `
          <div class="sg-zone-underlay ${paperCls}" style="${zoneStyle(zm)}">
            ${rowsHtml}
            ${scatterSecretHtml(face.secret)}
          </div>
          <div class="sg-zone-underlay ${paperCls}" style="${zoneStyle(zw)}">
            <div class="sg-winbox-inner"><b>${face.winStr}</b><small>${numPinyin(face.winNum)}</small></div>
          </div>`;
      }

      // 5. 体彩《十倍幸运》10元 (Top-right 中奖号码 + 10-row staircase)
      const zw = t.zones[0], zm = t.zones[1];
      return `
        <div class="sg-zone-underlay ${paperCls}" style="${zoneStyle(zw)}">
          <div class="sg-winbox-inner"><b>${face.winStr}</b><small>${numPinyin(face.winNum)}</small></div>
        </div>
        <div class="sg-zone-underlay ${paperCls}" style="${zoneStyle(zm)}">
          <div class="sg-sb-rows">
            ${face.rows.map((r) => `
              <div class="sg-sb-row" data-win-cell="${r.isWin ? "1" : "0"}">
                <div class="sg-sb-nums">
                  ${r.nums.map((nm) => `
                    <div class="sg-sb-tok" data-hit-tok="${nm.isHit ? "1" : "0"}" data-sp-tok="${nm.isSpecial ? "1" : "0"}">
                      ${nm.text === "FISH" ? PRINT_ICONS.fish : `<b>${nm.text}</b><small>${numPinyin(nm.n)}</small>`}
                    </div>`).join("")}
                </div>
                <div class="sg-sb-pr">
                  <div class="sg-p-amt">${fmtPrize(r.amt)}</div>
                  <div class="sg-p-py">${prizePinyin(r.amt)}</div>
                </div>
              </div>`).join("")}
          </div>
          ${scatterSecretHtml(face.secret)}
        </div>`;
    }

    // 1:1 Official White-Paper Back Face (Matching Real 福彩/体彩 Back Specification)
    function buildBackHtml(face) {
      const t = face.ticket;
      const notices = t.isTc
        ? [
            "本彩票为即开型体育彩票，凡购票者即视为同意并遵守本彩票游戏规则及本须知全部内容。",
            "保安区是验奖专用区域，供验奖时刮开使用，购票者不得刮开。",
            "非因购票者原因造成覆膜撕不开或符码残缺，由销售网点确认后收回并退换等值彩票。",
            "彩票是兑奖唯一凭证，因污损无法识别或保安区裸露的不予兑奖。",
            "严禁向未满 18 周岁未成年人销售彩票和兑奖。",
            "兑奖期自停售公告之日起 60 个自然日内；单注超 10,000 元依法纳税 20%。",
            "本票法定返奖率 65%，其中 20% 筹集为国家体育彩票公益金。",
          ]
        : [
            "本彩票为即开型福利彩票，凡购票者即视为同意并遵守本彩票游戏规则及本须知全部内容。",
            "保安区是验奖专用区域，供验奖时刮开使用，购票者不得刮开。",
            "非因购票者原因造成刮开区覆盖膜撕不开、兑奖符号残缺不清的，由销售单位确认退换。",
            "彩票是兑奖的唯一凭证，因污损无法识别或保安区裸露的，不予兑奖。",
            "未成年人不得购买彩票、不得参与兑奖。",
            "中奖金额以保安区内二维条形码验证为准；单注超 10,000 元依法缴纳 20% 个税。",
            "中国福利彩票发行管理中心为本彩票发行机构，法定返奖率 65%，公益金 20%。",
          ];

      return `
        <div class="sg-back-card">
          <div class="sg-back-cut">${t.isTc ? "🔞 未成年禁购" : "✂ 剪角作废"}</div>
          <div class="sg-back-watermark">¥${t.price}</div>

          <div class="sg-back-top">
            <div>
              <div class="sg-back-h">${t.isTc ? "购 彩 须 知" : "购 票 须 知"}</div>
              <ol class="sg-back-ol">${notices.map((n) => `<li>${n}</li>`).join("")}</ol>
            </div>
            <div>
              <div class="sg-back-h">奖级构成表</div>
              <table class="sg-back-tbl">
                <thead><tr><th>奖级</th><th>中奖金额</th></tr></thead>
                <tbody>
                  ${t.tiers.map((tr, i) => `<tr><td>${i + 1}</td><td class="r">${tr.prize.toLocaleString()}元</td></tr>`).join("")}
                </tbody>
              </table>
              <div style="text-align:right;font-size:10px;font-weight:800;margin-top:3px;">${t.name}</div>
            </div>
          </div>

          <div class="sg-back-mid">
            <div>
              <div class="sg-back-h">游 戏 规 则</div>
              <div class="sg-back-rules">刮开覆盖膜，${t.ruleShort}。本游戏共设 ${t.tiers.length} 个奖级，最高奖金 ${t.maxLabel}。</div>
            </div>
            <div class="sg-back-barcode-wrap">
              <div class="sg-back-barcode"></div>
              <div class="sg-back-bnum">${face.serial}</div>
            </div>
          </div>

          <div class="sg-back-sign">
            <label>兑奖人姓名：<input type="text" placeholder="中奖可在此签名留念" /></label>
            <label>身份证号码：<input type="text" placeholder="单票超万元凭有效身份证件至中心兑奖" /></label>
          </div>

          <div class="sg-back-foot">
            <div class="sg-back-slogan">${t.isTc ? "公益体彩 乐善人生" : "扶老 助残 救孤 济困"}</div>
            <div class="sg-back-orgfoot">
              <span>${t.isTc ? "国家体育总局体育彩票管理中心发行" : "中国福利彩票发行管理中心发行"}</span>
              <span>模拟体验</span>
            </div>
          </div>
        </div>`;
    }

    // Clip Helper for Rectangle or Polygon Zone
    function clipZone(ctx, z, w, h) {
      ctx.beginPath();
      if (z.poly) {
        z.poly.forEach(([px, py], i) => {
          if (i === 0) ctx.moveTo(px * w, py * h);
          else ctx.lineTo(px * w, py * h);
        });
        ctx.closePath();
      } else {
        ctx.rect(z.x * w, z.y * h, z.w * w, z.h * h);
      }
      ctx.clip();
    }

    // Paint 0px Coordinate-Locked Authentic Foil Coating!
    async function paintFoil(canvas, ticket) {
      const rect = canvas.getBoundingClientRect();
      foilW = Math.max(200, Math.round(rect.width));
      foilH = Math.max(260, Math.round(rect.height));
      canvas.width = Math.round(foilW * dpr);
      canvas.height = Math.round(foilH * dpr);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, foilW, foilH);
      ctx.globalCompositeOperation = "source-over";

      const img = ticket.foilMode === "image" ? await loadImg(getTicketImgSrc(ticket)) : null;

      for (const z of ticket.zones) {
        ctx.save();
        clipZone(ctx, z, foilW, foilH);
        const zx = z.x * foilW, zy = z.y * foilH, zw = z.w * foilW, zh = z.h * foilH;

        if (ticket.foilMode === "image" && img) {
          // 100% REAL ORIGINAL PRINTED FOIL FROM OFFICIAL PHOTO — 0px SEAM!
          ctx.drawImage(
            img,
            z.x * img.naturalWidth, z.y * img.naturalHeight,
            z.w * img.naturalWidth, z.h * img.naturalHeight,
            zx, zy, zw, zh
          );
          // Subtle metallic latex micro-sheen
          const sheen = ctx.createLinearGradient(zx, zy, zx + zw, zy + zh);
          sheen.addColorStop(0, "rgba(255,255,255,0.08)");
          sheen.addColorStop(0.5, "rgba(255,255,255,0)");
          sheen.addColorStop(1, "rgba(0,0,0,0.06)");
          ctx.fillStyle = sheen;
          ctx.fillRect(zx, zy, zw, zh);
        } else if (ticket.foilMode === "turf7-coins") {
          // Authentic 体彩《7》20元 silver-white metallic latex with 4×5 bold dark-ink "¥" circles!
          const g = ctx.createLinearGradient(zx, zy, zx + zw, zy + zh);
          g.addColorStop(0, "#cfd6de"); g.addColorStop(0.35, "#e7ecf1");
          g.addColorStop(0.65, "#bfc8d2"); g.addColorStop(1, "#dce3ea");
          ctx.fillStyle = g;
          ctx.fillRect(zx, zy, zw, zh);
          // Subtle diagonal brushed silver texture
          ctx.strokeStyle = "rgba(255,255,255,0.32)"; ctx.lineWidth = 1;
          for (let x = zx - zh; x < zx + zw + zh; x += 6) {
            ctx.beginPath(); ctx.moveTo(x, zy); ctx.lineTo(x + zh * 0.4, zy + zh); ctx.stroke();
          }
          // 4×5 crisp black circular "¥" medallions dead-center over every cell!
          const cw = zw / 5, ch = zh / 4, rad = Math.min(cw, ch) * 0.36;
          for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 5; c++) {
              const cx = zx + c * cw + cw / 2, cy = zy + r * ch + ch / 2;
              ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2);
              ctx.fillStyle = "#18202c"; ctx.fill();
              ctx.lineWidth = 1.4; ctx.strokeStyle = "#f1f5f9"; ctx.stroke();
              ctx.fillStyle = "#e2e8f0";
              ctx.font = `900 ${Math.round(rad * 1.15)}px Arial, sans-serif`;
              ctx.textAlign = "center"; ctx.textBaseline = "middle";
              ctx.fillText("¥", cx, cy + 1);
            }
          }
        } else {
          // Authentic 福彩《好运十倍》brushed gold-silver embossed foil clipped to exact trapezoid & winbox!
          const g = ctx.createLinearGradient(zx, zy, zx + zw, zy + zh);
          g.addColorStop(0, "#d9bf7a"); g.addColorStop(0.3, "#f5e3a8");
          g.addColorStop(0.55, "#c5a154"); g.addColorStop(0.82, "#ebd48e"); g.addColorStop(1, "#b1893e");
          ctx.fillStyle = g;
          ctx.fillRect(zx, zy, zw, zh);
          ctx.strokeStyle = "rgba(255,255,255,0.28)"; ctx.lineWidth = 1;
          for (let x = zx - zh; x < zx + zw + zh; x += 5) {
            ctx.beginPath(); ctx.moveTo(x, zy); ctx.lineTo(x + zh * 0.45, zy + zh); ctx.stroke();
          }
          if (z.id === "winbox") {
            ctx.strokeStyle = "#991b1b"; ctx.lineWidth = 2;
            ctx.strokeRect(zx + 3, zy + 3, zw - 6, zh - 6);
            ctx.fillStyle = "#7f1d1d";
            ctx.font = `900 ${Math.max(11, Math.round(zw * 0.24))}px "Microsoft YaHei", sans-serif`;
            ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillText("中奖", zx + zw / 2, zy + zh * 0.36);
            ctx.fillText("号码", zx + zw / 2, zy + zh * 0.66);
          } else {
            // Embossed golden "¥" coins along each of the 10 rows
            const rowH = zh / 10;
            for (let i = 0; i < 10; i++) {
              const spec = HAOYUN_ROWS[i];
              const rx0 = spec.l * foilW, rx1 = spec.r * foilW, ry = zy + i * rowH + rowH / 2;
              const slots = spec.n + 1;
              const sw = (rx1 - rx0) / slots;
              for (let k = 0; k < slots; k++) {
                const cx = rx0 + k * sw + sw / 2;
                ctx.beginPath(); ctx.arc(cx, ry, Math.min(sw, rowH) * 0.34, 0, Math.PI * 2);
                ctx.fillStyle = k === slots - 1 ? "rgba(185,28,28,0.58)" : "rgba(120,53,15,0.26)";
                ctx.fill();
                ctx.fillStyle = "#fffbeb";
                ctx.font = `900 ${Math.max(8, Math.round(rowH * 0.42))}px sans-serif`;
                ctx.textAlign = "center"; ctx.textBaseline = "middle";
                ctx.fillText(k === slots - 1 ? "奖" : "¥", cx, ry + 0.5);
              }
            }
          }
        }
        ctx.restore();
      }

      // Measure initial opaque foil pixels for accurate % progress across ANY zone shape!
      const raw = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let op = 0;
      for (let i = 3; i < raw.length; i += 64) { if (raw[i] > 128) op++; }
      initialOpaque = Math.max(1, op);
      foilCtx = ctx;
    }

    function scratchStroke(x0, y0, x1, y1) {
      if (!foilCtx || revealed || isFlipped) return;
      const radius = tool === "scraper" ? 24 : tool === "finger" ? 12 : 17;
      const dx = x1 - x0, dy = y1 - y0;
      const dist = Math.hypot(dx, dy);
      const steps = Math.max(1, Math.ceil(dist / 3.2));

      foilCtx.save();
      foilCtx.globalCompositeOperation = "destination-out";
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = x0 + dx * t, py = y0 + dy * t;
        foilCtx.beginPath(); foilCtx.arc(px, py, radius * 0.85, 0, Math.PI * 2); foilCtx.fill();
        const lobes = tool === "scraper" ? 5 : 4;
        for (let k = 0; k < lobes; k++) {
          const ang = Math.random() * Math.PI * 2;
          const off = radius * (0.26 + Math.random() * 0.42);
          foilCtx.beginPath();
          foilCtx.arc(px + Math.cos(ang) * off, py + Math.sin(ang) * off, radius * (0.2 + Math.random() * 0.24), 0, Math.PI * 2);
          foilCtx.fill();
        }
      }
      foilCtx.restore();

      const tone = currentFace && currentFace.ticket.foilTone === "gold" ? "gold" : "silver";
      const flakeCount = Math.min(7, Math.max(2, Math.round(dist / 4.5)));
      for (let i = 0; i < flakeCount; i++) {
        const ang = Math.atan2(dy, dx) + (Math.random() - 0.5) * 2.4;
        const spd = 1.1 + Math.random() * 3.4;
        particles.push({
          x: x1 + (Math.random() - 0.5) * radius, y: y1 + (Math.random() - 0.5) * radius,
          vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 1.3,
          w: 2 + Math.random() * 4, h: 1.3 + Math.random() * 2.2,
          rot: Math.random() * Math.PI * 2, vrot: (Math.random() - 0.5) * 0.3, life: 1, tone,
        });
      }
      audio.pulseScrape(dist);
      startFxLoop();
      checkCounter++;
      if (checkCounter % 7 === 0) updateScratchedProgress();
    }

    function updateScratchedProgress() {
      if (!foilCtx || !foilW || !foilH || revealed) return;
      const data = foilCtx.getImageData(0, 0, Math.round(foilW * dpr), Math.round(foilH * dpr)).data;
      let remain = 0;
      for (let i = 3; i < data.length; i += 64) { if (data[i] > 128) remain++; }
      const ratio = Math.max(0, Math.min(1, 1 - remain / initialOpaque));
      const pct = Math.min(100, Math.round((ratio / 0.68) * 100));
      q("progFill").style.width = `${pct}%`;
      q("progText").textContent = `${pct}%`;
      if (ratio >= 0.66) finalizeReveal();
    }

    function spawnConfetti(big) {
      const colors = ["#fde047", "#ef4444", "#fb923c", "#34d399", "#60a5fa", "#f472b6", "#fffbeb"];
      for (let i = 0; i < (big ? 110 : 52); i++) {
        confetti.push({
          x: foilW * (0.15 + Math.random() * 0.7), y: foilH * 0.45,
          vx: (Math.random() - 0.5) * (big ? 9 : 6), vy: -3.5 - Math.random() * (big ? 8 : 5),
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
          const p = particles[i]; p.x += p.vx; p.y += p.vy; p.vy += 0.24; p.vx *= 0.97; p.rot += p.vrot; p.life -= 0.034;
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
      const tk = stage.querySelector(".sg-real-ticket");
      const foilCanvas = stage.querySelector('[data-sg="foilCanvas"]');
      const coinEl = stage.querySelector('[data-sg="coinCursor"]');
      if (tk) tk.classList.add("is-revealed");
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
        rib.innerHTML = `<div>${isBig ? "🎆 爆出大奖！！" : "🎉 恭喜中奖！"} · ${currentFace.level}${tax > 0 ? `（税后实得 ${fmtPrize(netPrize)}，代扣20%个税 ${fmtPrize(tax)}）` : ""}</div><div class="sg-res-amt">+${fmtPrize(prize)}</div>`;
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
      if (revealed || !foilCtx || !currentFace) return;
      if (isFlipped) toggleFlip(false);
      clearTimeout(sweepTimer);
      const zones = currentFace.ticket.zones;
      const strokes = [];
      for (const z of zones) {
        const x0 = z.x * foilW + 8, x1 = (z.x + z.w) * foilW - 8;
        const y0 = z.y * foilH + 10, y1 = (z.y + z.h) * foilH - 6;
        let dir = 1;
        for (let y = y0; y <= y1 + 10; y += 22) {
          strokes.push(dir > 0 ? [x0, y, x1, y + 4] : [x1, y, x0, y + 4]);
          dir *= -1;
        }
      }
      let idx = 0;
      const step = () => {
        if (revealed) return;
        if (idx < strokes.length) {
          const s = strokes[idx++];
          scratchStroke(s[0], s[1], s[2], s[3]);
          sweepTimer = setTimeout(step, 18);
        } else {
          finalizeReveal();
        }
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

      revealed = false; isFlipped = false; securityScratched = false;
      checkCounter = 0; particles = []; confetti = []; clearTimeout(sweepTimer);
      if (resizeObs) { resizeObs.disconnect(); resizeObs = null; }

      const flipBtn = root.querySelector('[data-sg-act="flip-card"]');
      if (flipBtn) flipBtn.textContent = "🔄 翻看背面";

      currentFace = generateTicketFace(t);
      audio.playTear();
      renderSubbar();

      q("resultRibbon").hidden = true;
      q("progFill").style.width = "0%";
      q("progText").textContent = "0%";

      const sec = t.security;
      const secStyle = `left:${(sec.x * 100).toFixed(2)}%;top:${(sec.y * 100).toFixed(2)}%;width:${(sec.w * 100).toFixed(2)}%;height:${(sec.h * 100).toFixed(2)}%;`;

      const stage = q("ticketStage");
      stage.innerHTML = `
        <div class="sg-flipper" data-sg="flipper" style="--tk-width:${t.widthPx}px;--tk-ratio:${t.ratio};">
          <div class="sg-face-front">
            <div class="sg-real-ticket" data-skin="${t.id}" ${t.id === "lucky7-10" ? `data-variant="${gemVariant}"` : ""}>
              <img class="sg-ticket-img" data-sg="ticketImg" src="${getTicketImgSrc(t)}" alt="${t.name}" draggable="false" />
              ${buildZonesHtml(currentFace)}
              <canvas class="sg-foil-canvas" data-sg="foilCanvas"></canvas>
              <canvas class="sg-fx-canvas" data-sg="fxCanvas"></canvas>
              <div class="sg-sec-hotspot" data-sg-act="security-scratch" style="${secStyle}" title="实体店验奖保安区（好奇点点看）"></div>
              <div class="sg-coin-cursor" data-sg="coinCursor">
                <div class="sg-coin-inner" data-sg="coinInner">${TOOL_SVGS[tool]}</div>
              </div>
            </div>
          </div>
          <div class="sg-face-back">${buildBackHtml(currentFace)}</div>
        </div>
      `;

      setTimeout(async () => {
        const foilCanvas = stage.querySelector('[data-sg="foilCanvas"]');
        const fxCanvas = stage.querySelector('[data-sg="fxCanvas"]');
        const realTk = stage.querySelector(".sg-real-ticket");
        if (!foilCanvas || !fxCanvas || !realTk) return;
        await paintFoil(foilCanvas, t);
        fxCanvas.width = Math.round(foilW * dpr);
        fxCanvas.height = Math.round(foilH * dpr);
        fxCtx = fxCanvas.getContext("2d");
        fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        bindScratchPointer(stage);

        // Keep Canvas 0px coordinate-locked across any window resize!
        if (window.ResizeObserver) {
          resizeObs = new ResizeObserver(() => {
            if (revealed) return;
            const r = foilCanvas.getBoundingClientRect();
            const nw = Math.round(r.width), nh = Math.round(r.height);
            if (nw > 120 && nh > 120 && (Math.abs(nw - foilW) > 3 || Math.abs(nh - foilH) > 3)) {
              // Preserve current scratched state cleanly on resize
              const snap = document.createElement("canvas");
              snap.width = foilCanvas.width; snap.height = foilCanvas.height;
              snap.getContext("2d").drawImage(foilCanvas, 0, 0);
              foilW = nw; foilH = nh;
              foilCanvas.width = Math.round(nw * dpr); foilCanvas.height = Math.round(nh * dpr);
              foilCtx = foilCanvas.getContext("2d", { willReadFrequently: true });
              foilCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
              foilCtx.drawImage(snap, 0, 0, nw, nh);
              fxCanvas.width = Math.round(nw * dpr); fxCanvas.height = Math.round(nh * dpr);
              fxCtx = fxCanvas.getContext("2d");
              fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
            }
          });
          resizeObs.observe(realTk);
        }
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
        return {
          x: Math.max(0, Math.min(rect.width, e.clientX - rect.left)),
          y: Math.max(0, Math.min(rect.height, e.clientY - rect.top)),
        };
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
        renderShelf(); renderSubbar();
        const t = getTicket();
        const imgEl = root.querySelector('[data-sg="ticketImg"]');
        const realTk = root.querySelector(".sg-real-ticket");
        if (imgEl) imgEl.src = getTicketImgSrc(t);
        if (realTk) realTk.dataset.variant = gemVariant;
        if (!revealed) {
          const fc = root.querySelector('[data-sg="foilCanvas"]');
          if (fc) paintFoil(fc, t);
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
          securityScratched = true; actBtn.classList.add("is-scratched"); actBtn.innerHTML = "保安区已刮开 · 实体店无效⚠️";
          showToast("⚠️ 保安区刮开无效！实体店验奖机会拒兑哦（本模拟器已宽大放行~）");
        }
      }
    });

    // Preload all 7 real ticket images in background for instant switching
    TICKETS.forEach((t) => { loadImg(t.img); if (t.imgRuby) loadImg(t.imgRuby); });

    renderShelf();
    renderTopStats();
    renderSidePanel();
    issueNewTicket(false);

    return {
      selectTicket(id) { if (TICKETS.some((t) => t.id === id)) { activeTicketId = id; renderShelf(); issueNewTicket(false); } },
      getTickets: () => TICKETS,
    };
  }

  window.ScratchGame = { mount, TICKETS, POOL_SIZE, generateTicketFace, drawPrizeTier };
})();
