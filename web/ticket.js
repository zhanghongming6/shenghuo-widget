/* Ticket ledger: only normalized, confirmed bets enter storage. */
(() => {
  const KEY = "life_hub_lottery_tickets_v1";
  const games = { ssq: "双色球", dlt: "大乐透" };
  const pad = (n) => String(n).padStart(2, "0");
  const today = () => {
    const d = new Date();
    return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
  };
  const money = (cents) => "¥" + (cents / 100).toFixed(2);
  const sizes = (g) => (g === "ssq" ? [6, 33, 16] : [5, 35, 12]);
  function parse(line, game) {
    if (/[^0-9\s+＋|,，]/.test(line)) return null;
    const [n, max, end] = sizes(game);
    const parts = line.trim().split(/[+＋|]/);
    if (parts.length > 2) return null;
    const groups = parts.map((part) =>
      (part.match(/\d+/g) || []).flatMap((x) => (x.length > 2 && !(x.length % 2) ? x.match(/../g) : [x])),
    );
    if (groups.flat().some((x) => x.length > 2)) return null;
    const nums = groups.flat().map(Number);
    if (nums.length !== 7 || (parts.length === 2 && groups[0].length !== n)) return null;
    const front = nums.slice(0, n),
      back = nums.slice(n);
    const valid = (a, m) => new Set(a).size === a.length && a.every((x) => x >= 1 && x <= m);
    if (!valid(front, max) || !valid(back, end)) return null;
    return [front.map(pad).sort(), back.map(pad).sort()];
  }
  const format = ([f, b]) => f.join(" ") + " + " + b.join(" ");
  function read() {
    const rows = JSON.parse(localStorage.getItem(KEY) || "[]");
    if (!Array.isArray(rows)) throw Error("记录格式异常，请先导出云备份");
    return rows;
  }
  function write(rows) {
    localStorage.setItem(KEY, JSON.stringify(rows));
    if (window.AppSync?.isConnected()) {
      localStorage.setItem("life_hub_ticket_pending", "1");
      window.AppSync.schedulePush();
    }
  }
  function generate(game, draws, rule, count) {
    const [n, max, end] = sizes(game);
    const trend = rule === "mix" || rule === "rise";
    if (trend && draws.length < 4) throw Error("至少需要 4 期数据，请刷新开奖或改用均衡规则");
    function pool(zone, limit) {
      const all = Array.from({ length: limit }, (_, i) => pad(i + 1));
      const hits = (ball, sample) => sample.filter((d) => d[zone].includes(ball)).length;
      const split = Math.floor(draws.length / 2);
      const score = (x) =>
        rule === "rise"
          ? hits(x, draws.slice(0, split)) / split - hits(x, draws.slice(split)) / (draws.length - split)
          : hits(x, draws);
      return all
        .map((x) => ({ x, score: score(x), tie: Math.random() }))
        .sort((a, b) => b.score - a.score || a.tie - b.tie)
        .map((o) => o.x);
    }
    const f = pool("front", max),
      b = pool("back", end);
    function take(a, k) {
      const arr = a.slice();
      return Array.from({ length: k }, () => arr.splice(Math.floor(Math.random() * arr.length), 1)[0]);
    }
    function choose(a, k) {
      const third = Math.floor(a.length / 3);
      if (rule === "mix") {
        const hot = Math.floor(k / 2) + (k % 2 && Math.random() < 0.5 ? 1 : 0);
        return [...take(a.slice(0, third), hot), ...take(a.slice(-third), k - hot)].sort();
      }
      return take(rule === "rise" ? a.slice(0, third) : a, k).sort();
    }
    const lines = new Set();
    for (let i = 0; i < 500 && lines.size < count; i++) {
      const front = choose(f, n);
      if (rule === "odd" && Math.abs(2 * front.filter((x) => +x % 2).length - n) > 1) continue;
      if (
        rule === "area" &&
        [0, 1, 2].some((j) => front.filter((x) => Math.floor(((+x - 1) * 3) / max) === j).length > 2)
      )
        continue;
      lines.add(format([front, choose(b, 7 - n)]));
    }
    return [...lines].join("\n");
  }
  const base = new URL("./vendor/ticket/", document.currentScript.src).href;
  let loading;
  async function recognize(file, preview, status) {
    if (file.size > 20 * 1024 * 1024) throw Error("请选择 20 MB 以内的照片");
    const url = URL.createObjectURL(file);
    const photo = new Image();
    try {
      photo.src = url;
      await photo.decode();
    } finally {
      URL.revokeObjectURL(url);
    }
    const scale = Math.min(2100 / Math.max(photo.width, photo.height), 2);
    preview.width = Math.round(photo.width * scale);
    preview.height = Math.round(photo.height * scale);
    const ctx = preview.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, preview.width, preview.height);
    ctx.drawImage(photo, 0, 0, preview.width, preview.height);
    preview.hidden = false;
    if (!loading)
      loading = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = base + "tesseract.min.js";
        script.onload = () => {
          const model = document.createElement("script");
          model.src = base + "english.js";
          model.onload = resolve;
          model.onerror = script.onerror;
          document.head.append(model);
        };
        script.onerror = () => {
          loading = null;
          reject(Error("识别组件加载失败，请手动录入"));
        };
        document.head.append(script);
      });
    await loading;
    const data = Uint8Array.from(atob(window.ticketEnglish), (c) => c.charCodeAt(0));
    const worker = await Tesseract.createWorker([{ code: "eng", data }], 1, {
      workerPath: base + "worker.min.js",
      corePath: base + "tesseract-core-lstm.wasm.js",
      cacheMethod: "none",
      workerBlobURL: false,
      logger: (m) => {
        if (m.status === "recognizing text") status.textContent = "正在识别 " + Math.round(m.progress * 100) + "%";
      },
    });
    try {
      await worker.setParameters({
        tessedit_pageseg_mode: "6",
        tessedit_char_whitelist: "0123456789+ ABCDE",
        preserve_interword_spaces: "1",
      });
      return (await worker.recognize(preview)).data.text;
    } finally {
      await worker.terminate();
    }
  }
  const dialog = document.createElement("dialog");
  dialog.className = "ticket";
  dialog.setAttribute("aria-labelledby", "ticket-title");
  document.body.append(dialog);
  const $ = (id) => dialog.querySelector("#tk-" + id);
  let current;
  function open(tab, api) {
    current = api;
    dialog.innerHTML = `
      <header><strong id="ticket-title">我的彩票</strong><button aria-label="关闭" data-close>×</button></header>
      <nav><button data-view="scan">拍照录入</button><button data-view="rule">规则选号</button><button data-view="book">购买记录</button></nav>
      <section id="tk-body"></section><p role="status" id="tk-msg"></p>`;
    dialog.querySelector("[data-close]").onclick = () => dialog.close();
    dialog.querySelectorAll("[data-view]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.view === tab));
      btn.onclick = () => open(btn.dataset.view, api);
    });
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    try {
      if (tab === "book") book();
      else editor(tab);
    } catch (e) {
      $("msg").textContent = e.message;
    }
  }
  function editor(tab) {
    const scan = tab === "scan";
    $("body").innerHTML = `
      <label>彩种<select id="tk-game"><option value="ssq">双色球</option><option value="dlt">大乐透</option></select></label>
      ${
        scan
          ? `<div class="tk-tools"><button id="tk-camera">拍照识别</button><button id="tk-file">选择照片</button></div>
        <small>请拍清号码区域，遮住条码和个人信息。照片仅在本机识别。</small>
        <canvas hidden id="tk-photo"></canvas>`
          : `<div class="tk-tools"><label>选号规则<select id="tk-rule"><option value="mix">冷热搭配</option><option value="rise">近期升温</option><option value="odd">奇偶均衡</option><option value="area">三区均衡</option></select></label>
        <label>生成注数<select id="tk-count"><option>1</option><option>3</option><option>5</option></select></label></div>
        <small id="tk-explain"></small><button id="tk-gen">生成自选号</button>`
      }
      <label>核对号码 · 每行一注单式<textarea id="tk-lines" rows="4" spellcheck="false"></textarea></label>
      <small id="tk-guide"></small>
      <button id="tk-use">带入首注到对奖器</button>
      <div class="tk-tools"><label>开奖期号<input inputmode="numeric" id="tk-issue" maxlength="7"></label>
      <label>购买日期<input type="date" id="tk-date" value="${today()}" max="${today()}"></label></div>
      <label>实际支付（元）<input inputmode="decimal" id="tk-cost" placeholder="填写整张票的实付金额"></label>
      <button class="tk-main" id="tk-save">已购买，确认记账</button>`;
    const game = $("game"),
      lines = $("lines"),
      issue = $("issue"),
      msg = $("msg");
    game.value = current.game;
    const sample = () =>
      Array.from(new Map((current.data()?.[game.value]?.history || []).map((d) => [d.issue, d])).values()).slice(
        0,
        30,
      );
    function describe() {
      const ssq = game.value === "ssq";
      issue.placeholder = ssq ? "如 2026123" : "如 26123";
      lines.placeholder = ssq ? "01 08 12 16 18 33 + 03" : "01 08 12 16 33 + 03 09";
      $("guide").textContent = ssq ? "红球 01–33 选 6，蓝球 01–16 选 1" : "前区 01–35 选 5，后区 01–12 选 2";
      if (!scan) {
        const tips = {
          mix: "从出现次数最高和最低的各三分之一中搭配",
          rise: "比较前后两段出现率，从升幅排名前 1/3 中抽取",
          odd: "前区奇偶数量相差不超过 1",
          area: "前区分为三段，每段最多 2 个号码",
        };
        $("explain").textContent = `近 ${sample().length} 期 · ${tips[$("rule").value]}。历史频率不预测开奖结果。`;
      }
    }
    describe();
    game.onchange = () => {
      describe();
      msg.textContent = "请重新核对彩种、期号和号码";
    };
    if (current.front.length + current.back.length === 7) lines.value = format([current.front, current.back]);
    if (!scan) {
      $("rule").onchange = describe;
      $("gen").onclick = () => {
        try {
          lines.value = generate(game.value, sample(), $("rule").value, +$("count").value);
          msg.textContent = "已生成，未记入购买记录";
        } catch (e) {
          msg.textContent = e.message;
        }
      };
    } else {
      for (const action of ["file", "camera"])
        $(action).onclick = () => {
          const input = document.createElement("input");
          input.type = "file";
          input.accept = "image/*";
          if (action === "camera") input.setAttribute("capture", "environment");
          input.onchange = async () => {
            if (!input.files[0] || !lines.isConnected) return;
            const controls = dialog.querySelectorAll("button:not([data-close]),input,textarea,select");
            controls.forEach((el) => (el.disabled = true));
            msg.textContent = "正在加载本地识别组件，请稍候…";
            try {
              const raw = await recognize(input.files[0], $("photo"), msg);
              if (!lines.isConnected) return;
              const found = raw
                .split(/\n/)
                .map((s) => parse(s.replace(/^\s*[A-E]\s*/, ""), game.value))
                .filter(Boolean);
              const code = raw.match(game.value === "ssq" ? /\b20\d{5}\b/ : /\b\d{5}\b/);
              issue.value = code?.[0] || "";
              lines.value = found.map(format).join("\n");
              msg.textContent = found.length
                ? `识别到 ${found.length} 注，可能有漏行或错号，请逐行核对并确认期号。`
                : "没有识别到完整单式号码，请裁剪后重试或手动录入。";
            } catch {
              msg.textContent = "识别失败，请使用清晰的 JPG、PNG 或手动录入";
            } finally {
              controls.forEach((el) => (el.disabled = false));
            }
          };
          input.click();
        };
    }
    function bets() {
      const result = lines.value
        .trim()
        .split(/\n/)
        .map((line) => parse(line, game.value));
      const bad = result.indexOf(null);
      if (bad !== -1) {
        msg.textContent = `第 ${bad + 1} 行号码不完整、重复或超出范围`;
        return;
      }
      return result;
    }
    $("use").onclick = () => {
      const rows = bets();
      if (!rows) return;
      current.use(game.value, ...rows[0]);
      dialog.close();
    };
    $("save").onclick = () => {
      const rows = bets();
      if (!rows) return;
      const g = game.value,
        date = $("date").value,
        amount = $("cost").value.trim();
      if (!(g === "ssq" ? /^20\d{5}$/ : /^\d{5}$/).test(issue.value)) return (msg.textContent = "请核对开奖期号");
      if (!date || date > today()) return (msg.textContent = "请检查购买日期");
      if (!/^\d{1,7}(\.\d{1,2})?$/.test(amount) || +amount <= 0) return (msg.textContent = "请输入正确的实付金额");
      try {
        const ledger = read(),
          numbers = rows.map(format);
        if (
          ledger.some((t) => t.game === g && t.issue === issue.value && String(t.numbers) === String(numbers)) &&
          !confirm("同一期已记录相同号码，仍要新增一张吗？")
        )
          return;
        ledger.unshift({
          id: crypto.randomUUID(),
          game: g,
          issue: issue.value,
          date,
          cents: Math.round(+amount * 100),
          numbers,
        });
        write(ledger);
        open("book", current);
      } catch {
        msg.textContent = "保存失败，请检查本地存储空间与记录格式";
      }
    };
  }
  function book() {
    const rows = read().sort((a, b) => b.date.localeCompare(a.date));
    const total = rows.reduce((sum, t) => sum + (t.date.startsWith(today().slice(0, 7)) ? t.cents : 0), 0);
    $("body").innerHTML =
      `<div class="tk-total">本月支出 <strong>${money(total)}</strong> · 共 ${rows.length} 张</div>
      <small>${window.AppSync?.isConnected() ? "已连接云同步" : "仅保存在本机，请连接云同步"} · 只同步购票记录，不含照片。命中数仅供核对，兑奖以官方结果为准。</small>
      <div class="tk-tools"><button id="tk-sync">云同步与备份</button><button id="tk-export">导出记录</button></div>`;
    $("sync").onclick = () => {
      dialog.close();
      window.AppSync.openModal();
    };
    $("export").onclick = () => {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([JSON.stringify(rows, null, 2)], { type: "application/json" }));
      link.download = "购票记录-" + today() + ".json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    };
    if (!rows.length) $("msg").textContent = "暂无购买记录，可拍照或手动录入。";
    for (const t of rows) {
      const card = document.createElement("article");
      card.innerHTML =
        '<strong></strong><small></small><div></div><div class="tk-tools"><button>按期核对</button><button>删除</button></div>';
      $("body").append(card);
      card.children[0].textContent = `${games[t.game]} · 第 ${t.issue} 期`;
      card.children[1].textContent = `${t.date} · ${t.numbers.length} 注 · ${money(t.cents)}`;
      function show(draw) {
        card.children[2].replaceChildren();
        for (const line of t.numbers) {
          const p = document.createElement("p");
          p.textContent = line;
          card.children[2].append(p);
          if (!draw) continue;
          const bet = parse(line, t.game);
          if (!bet) continue;
          const result = document.createElement("small");
          result.textContent = `命中 · ${bet[0].filter((x) => draw.front.includes(x)).length} + ${bet[1].filter((x) => draw.back.includes(x)).length}`;
          p.append(result);
        }
      }
      const match = (d) => String(d.issue) === t.issue;
      const cached = current.data()?.[t.game]?.history?.find(match);
      show(cached);
      const [check, del] = card.querySelectorAll("button");
      check.onclick = async () => {
        check.disabled = true;
        try {
          const q = new URLSearchParams({ game: t.game, issue: t.issue, page: 1, size: 20 });
          const res = await fetch(current.api + "/lottery/history?" + q, { cache: "no-store" });
          if (!res.ok) throw Error();
          const draw = (await res.json()).items.find(match);
          if (draw) show(draw);
          check.textContent = draw ? "已核对" : "未查到该期，重试";
        } catch {
          check.textContent = "查询失败，重试";
        } finally {
          check.disabled = false;
        }
      };
      del.onclick = () => {
        if (confirm("删除这张购票记录？同步后其他设备也会删除。")) {
          try {
            write(read().filter((r) => r.id !== t.id));
            open("book", current);
          } catch {
            $("msg").textContent = "删除失败，请检查本机存储";
          }
        }
      };
    }
  }
  function refresh() {
    if (dialog.open && dialog.querySelector('[data-view="book"][aria-pressed="true"]')) open("book", current);
  }
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) refresh();
  });
  dialog.onclose = () => {
    if (!dialog.open) dialog.replaceChildren();
  };
  window.TicketBook = { open, refresh };
})();
