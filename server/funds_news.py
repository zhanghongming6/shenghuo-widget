#!/usr/bin/env python3
"""
Fund Search, High-Accuracy Real-Time Valuation Prediction (09:30 Open -> 15:00 Close Lock),
Full-Cycle NAV, and Live 7x24 Stock Market Hot News module.
Zero third-party dependencies (Python 3.11 stdlib only).
"""

from __future__ import annotations

import nav_shadow

from concurrent.futures import ThreadPoolExecutor
import json
import logging
import os
import re
import sqlite3
import threading
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any

log = logging.getLogger("oil-price")
CN_TZ = timezone(timedelta(hours=8))
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
)

BASE_DIR = Path(__file__).resolve().parent
LOCK_DB_PATH = Path(os.environ.get("OIL_FUND_LOCK_DB", str(BASE_DIR / "fund_locks.db")))

FUND_META_TTL = 1800   # 30m cache for pingzhongdata + exact quarterly weights
NEWS_TTL = 60          # 60s cache for 7x24 financial news

# Fallback rank-decay weights ONLY if quarterly exact percentages fail to load
TOP10_DECAY_WEIGHTS = [10.0, 9.0, 8.1, 7.3, 6.5, 5.8, 5.1, 4.5, 3.9, 3.4]

# China A-share statutory closed dates (weekdays that are public holidays) for 2026 & 2027
CN_MARKET_HOLIDAYS = frozenset({
    # 2026
    "2026-01-01", "2026-01-02",
    "2026-02-16", "2026-02-17", "2026-02-18", "2026-02-19", "2026-02-20", "2026-02-23",
    "2026-04-06",
    "2026-05-01", "2026-05-04", "2026-05-05",
    "2026-06-19",
    "2026-09-25",
    "2026-10-01", "2026-10-02", "2026-10-05", "2026-10-06", "2026-10-07",
    # 2027
    "2027-01-01",
    "2027-02-05", "2027-02-08", "2027-02-09", "2027-02-10", "2027-02-11", "2027-02-12",
    "2027-04-05",
    "2027-05-03", "2027-05-04", "2027-05-05",
    "2027-06-09",
    "2027-09-15",
    "2027-10-01", "2027-10-04", "2027-10-05", "2027-10-06", "2027-10-07",
})

# High-precision index & on-exchange ETF proxies (all trade strictly 09:30-15:00 on SSE/SZSE!)
# Ordered from most specific to most general.
INDEX_ETF_PROXIES: list[tuple[tuple[str, ...], str, float, str]] = [
    (("中证白酒", "白酒"), "sz399997", 0.94, "中证白酒指数精准跟踪"),
    (("黄金", "上海金", "金ETF"), "sh518880", 0.95, "场内黄金ETF(518880)实时跟踪"),
    (("半导体", "芯片"), "sh512480", 0.95, "场内半导体ETF(512480)实时跟踪"),
    (("纳斯达克", "纳指"), "sh513100", 0.95, "纳指ETF(513100)盘中实时跟踪"),
    (("标普500", "标普"), "sh513500", 0.95, "标普500ETF(513500)盘中实时跟踪"),
    (("日经",), "sh513520", 0.95, "日经ETF(513520)盘中实时跟踪"),
    (("恒生科技",), "sh513180", 0.95, "恒生科技ETF(513180)实时跟踪"),
    (("中概互联", "中国互联", "恒生互联"), "sh513050", 0.95, "中概互联ETF(513050)实时跟踪"),
    (("恒生医疗", "恒生医药", "港股创新药"), "sh513120", 0.95, "港股创新药ETF(513120)实时跟踪"),
    (("恒生", "港股通"), "sh513660", 0.95, "恒生ETF(513660)实时跟踪"),
    (("科创50", "科创板50"), "sh000688", 0.95, "科创50指数精准跟踪"),
    (("创业板50", "创业板"), "sz399006", 0.95, "创业板指精准跟踪"),
    (("沪深300",), "sh000300", 0.95, "沪深300指数精准跟踪"),
    (("中证A500",), "sh512050", 0.95, "中证A500ETF(512050)实时跟踪"),
    (("中证500",), "sh000905", 0.95, "中证500指数精准跟踪"),
    (("中证1000",), "sh000852", 0.95, "中证1000指数精准跟踪"),
    (("上证50",), "sh000016", 0.95, "上证50指数精准跟踪"),
    (("红利低波", "中证红利", "红利"), "sh000922", 0.95, "中证红利指数精准跟踪"),
    (("医疗",), "sh512170", 0.95, "医疗ETF(512170)实时跟踪"),
    (("创新药", "生物医药", "医药"), "sh512010", 0.95, "医药ETF(512010)实时跟踪"),
    (("新能源车", "智能汽车", "新能源汽车"), "sh515030", 0.95, "新能源车ETF(515030)实时跟踪"),
    (("光伏",), "sh515790", 0.95, "光伏ETF(515790)实时跟踪"),
    (("军工", "国防"), "sh512660", 0.95, "军工ETF(512660)实时跟踪"),
    (("证券", "券商"), "sh512000", 0.95, "券商ETF(512000)实时跟踪"),
    (("银行",), "sh512800", 0.95, "银行ETF(512800)实时跟踪"),
    (("食品饮料",), "sh515170", 0.95, "食品饮料ETF(515170)实时跟踪"),
    (("主要消费", "中证消费", "消费"), "sz159928", 0.95, "消费ETF(159928)实时跟踪"),
    (("人工智能", "AI"), "sh515070", 0.95, "人工智能ETF(515070)实时跟踪"),
    (("机器人",), "sh562500", 0.95, "机器人ETF(562500)实时跟踪"),
    (("传媒", "游戏", "动漫"), "sh512980", 0.95, "传媒ETF(512980)实时跟踪"),
    (("通信", "5G"), "sh515880", 0.95, "通信ETF(515880)实时跟踪"),
    (("计算机", "软件", "信创"), "sh512720", 0.95, "计算机ETF(512720)实时跟踪"),
    (("煤炭",), "sh515220", 0.95, "煤炭ETF(515220)实时跟踪"),
    (("有色", "稀土"), "sh512400", 0.95, "有色ETF(512400)实时跟踪"),
    (("电力",), "sz159611", 0.95, "电力ETF(159611)实时跟踪"),
]


def get_fund_market_phase(now_dt: datetime | None = None) -> dict[str, Any]:
    """
    Determine exact A-share fund valuation window:
    - Non-trading day (weekend or statutory holiday): 'holiday'
    - 00:00:00 ~ 09:29:59: 'pre_open' (wait for 09:30 open, never show stale yesterday %)
    - 09:30:00 ~ 11:29:59 & 13:00:00 ~ 14:59:59: 'trading' (live intraday estimation)
    - 11:30:00 ~ 12:59:59: 'lunch_break' (midday pause)
    - 15:00:00 ~ 23:59:59: 'locked' (15:00 closing estimate permanently locked for the day)
    """
    dt = now_dt.astimezone(CN_TZ) if now_dt else datetime.now(CN_TZ)
    trade_date = dt.strftime("%Y-%m-%d")
    hhmm = dt.hour * 100 + dt.minute

    is_weekend = dt.weekday() >= 5
    is_holiday = is_weekend or (trade_date in CN_MARKET_HOLIDAYS)
    if is_holiday:
        return {
            "tradeDate": trade_date,
            "isTradingDay": False,
            "phase": "holiday",
            "phaseBadge": "休市",
            "phaseLabel": "非交易日休市中（下个交易日 09:30 启动预估）",
            "nowTime": dt.strftime("%H:%M:%S"),
        }

    if hhmm < 930:
        return {
            "tradeDate": trade_date,
            "isTradingDay": True,
            "phase": "pre_open",
            "phaseBadge": "待开盘",
            "phaseLabel": "盘前未开盘 · 09:30 开盘自动启动预估，15:00 收盘锁定",
            "nowTime": dt.strftime("%H:%M:%S"),
        }
    if 930 <= hhmm < 1130 or 1300 <= hhmm < 1500:
        return {
            "tradeDate": trade_date,
            "isTradingDay": True,
            "phase": "trading",
            "phaseBadge": "盘中预估",
            "phaseLabel": "09:30–15:00 盘中实时预估中（每 20 秒同步，15:00 收盘自动锁定）",
            "nowTime": dt.strftime("%H:%M:%S"),
        }
    if 1130 <= hhmm < 1300:
        return {
            "tradeDate": trade_date,
            "isTradingDay": True,
            "phase": "lunch_break",
            "phaseBadge": "午间休市",
            "phaseLabel": "午间休市（13:00 恢复实时预估，15:00 收盘自动锁定）",
            "nowTime": dt.strftime("%H:%M:%S"),
        }
    return {
        "tradeDate": trade_date,
        "isTradingDay": True,
        "phase": "locked",
        "phaseBadge": "15:00已锁定",
        "phaseLabel": "15:00 收盘已锁定今日预估涨跌（静候晚间官方确认净值）",
        "nowTime": dt.strftime("%H:%M:%S"),
    }


def _http_get(url: str, headers: dict[str, str] | None = None, timeout: int = 8) -> bytes:
    h = {"User-Agent": USER_AGENT}
    if headers:
        h.update(headers)
    req = urllib.request.Request(url, headers=h)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def _parse_float(val: Any) -> float | None:
    if val is None or val == "" or val == "--":
        return None
    try:
        return float(val)
    except (TypeError, ValueError):
        return None


def _em_secid_to_tencent(secid: str) -> str | None:
    """Convert Eastmoney stockCodesNew item like '1.600519', '0.000858', '116.00700', '105.NVDA' to Tencent code."""
    s = str(secid or "").strip()
    if "." not in s:
        return None
    mkt, code = s.split(".", 1)
    code = code.strip()
    if not code:
        return None
    if mkt == "1":
        return f"sh{code}"
    if mkt == "0":
        return f"sz{code}"
    if mkt == "116":
        return f"hk{code.zfill(5)}"
    if mkt in ("105", "106", "107"):
        return f"us{code}"
    return None


def _stock_code_to_tencent(code: str) -> str | None:
    """Convert plain stock code from jjcc table ('600519', '000858', '00700', '300750') to Tencent qcode."""
    c = re.sub(r"[^A-Za-z0-9]", "", str(code or "").strip())
    if not c:
        return None
    if c.isdigit():
        if len(c) == 5:
            return f"hk{c}"
        if len(c) == 6:
            if c.startswith(("5", "6", "9")):
                return f"sh{c}"
            return f"sz{c}"
    if c.isalpha() and 1 <= len(c) <= 6:
        return f"us{c.upper()}"
    return None


def _extract_quote_date(raw_ts: str) -> tuple[str, str]:
    """Parse Tencent p[30] ('20261208161447' or '2026/12/08 16:08:17' or '2026-12-08 15:00:00') -> (YYYY-MM-DD, HH:MM:SS)."""
    s = (raw_ts or "").strip()
    m14 = re.match(r"^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$", s)
    if m14:
        y, mo, d, hh, mm, ss = m14.groups()
        return f"{y}-{mo}-{d}", f"{hh}:{mm}:{ss}"
    m_sep = re.match(r"^(\d{4})[/-](\d{2})[/-](\d{2})\s+(\d{2}:\d{2}:\d{2})", s)
    if m_sep:
        y, mo, d, t = m_sep.groups()
        return f"{y}-{mo}-{d}", t
    return "", ""


def _extract_js_json(text: str, var_name: str, open_ch: str, close_ch: str) -> Any:
    """Safely extract a balanced JSON array/object assigned to `var <var_name> = ...`."""
    m = re.search(rf"var\s+{re.escape(var_name)}\s*=\s*", text)
    if not m:
        return None
    start = text.find(open_ch, m.end())
    if start == -1:
        return None
    depth = 0
    in_str = False
    esc = False
    for idx in range(start, len(text)):
        ch = text[idx]
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
            continue
        if ch == '"':
            in_str = True
        elif ch == open_ch:
            depth += 1
        elif ch == close_ch:
            depth -= 1
            if depth == 0:
                raw = text[start : idx + 1]
                try:
                    return json.loads(raw)
                except Exception:
                    return None
    return None


def _extract_js_str(text: str, var_name: str) -> str:
    m = re.search(rf'var\s+{re.escape(var_name)}\s*=\s*"([^"]*)"', text)
    return m.group(1).strip() if m else ""


def _fetch_exact_holdings_jjcc(code: str) -> tuple[list[dict[str, Any]], str]:
    """
    Fetch exact latest quarterly Top-10 stock holdings & exact % weights from Eastmoney F10 jjcc.
    Returns (list of {qcode, code, name, weight}, quarterLabel).
    """
    url = f"https://fundf10.eastmoney.com/FundArchivesDatas.aspx?type=jjcc&code={code}&topline=10"
    try:
        txt = _http_get(url, {"Referer": "https://fundf10.eastmoney.com/"}, timeout=7).decode("utf-8", errors="replace")
    except Exception as exc:
        log.debug("jjcc fetch failed [%s]: %s", code, exc)
        return [], ""

    if not txt or "<table" not in txt:
        return [], ""

    # Only inspect the first (latest quarter) table
    first_block = txt.split("</table>")[0]
    qm = re.search(r"(\d{4}年\d季度)", first_block)
    quarter_label = qm.group(1) if qm else ""

    rows = re.findall(r"<tr>(.*?)</tr>", first_block, re.S)
    out: list[dict[str, Any]] = []
    seen = set()
    for row in rows[1:]:
        tds = [re.sub(r"<[^>]+>", "", x).strip() for x in re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)]
        if len(tds) < 7:
            continue
        scode = tds[1].strip()
        sname = tds[2].strip()
        # Find the percentage cell (typically index 6 like '18.54%')
        weight: float | None = None
        for cell in tds[3:]:
            pm = re.match(r"^(\d+(?:\.\d+)?)%$", cell)
            if pm:
                weight = float(pm.group(1))
                break
        qc = _stock_code_to_tencent(scode)
        if not qc or qc in seen or weight is None or weight <= 0:
            continue
        seen.add(qc)
        out.append({
            "qcode": qc,
            "code": scode,
            "name": sname,
            "weight": round(weight, 2),
        })
        if len(out) >= 10:
            break
    return out, quarter_label


def _match_index_etf_proxy(fname: str, is_index_like: bool) -> tuple[str, float, str] | None:
    """
    Match index / ETF-feeder funds to an exact A-share index or on-exchange ETF trading 09:30-15:00.
    """
    if not fname:
        return None
    for kws, qcode, beta, label in INDEX_ETF_PROXIES:
        if any(kw in fname for kw in kws):
            if is_index_like:
                return qcode, beta, label
    return None


def _is_index_or_feeder_fund(fname: str) -> bool:
    return any(k in (fname or "") for k in ("指数", "ETF", "联接", "LOF", "沪深300", "中证", "科创", "创业板", "纳斯达克", "纳指", "标普", "恒生", "日经", "黄金"))


def _fetch_tencent_quotes(qcodes: list[str]) -> dict[str, dict[str, Any]]:
    unique = []
    seen = set()
    for c in qcodes:
        if c and c not in seen:
            seen.add(c)
            unique.append(c)
    if not unique:
        return {}

    out: dict[str, dict[str, Any]] = {}
    for i in range(0, len(unique), 40):
        chunk = unique[i : i + 40]
        try:
            raw = _http_get("https://qt.gtimg.cn/q=" + ",".join(chunk), timeout=7).decode("gbk", errors="replace")
        except Exception as exc:
            log.warning("Tencent holdings quote batch failed: %s", exc)
            continue
        for line in raw.strip().splitlines():
            if "~" not in line or "=" not in line:
                continue
            lhs = line.split("=", 1)[0].strip()
            qcode = lhs[2:] if lhs.startswith("v_") else lhs
            p = line.split("~")
            if qcode.startswith("gz"):
                if len(p) >= 6:
                    price = _parse_float(p[3])
                    pct = _parse_float(p[5])
                    if price is not None and pct is not None:
                        out[qcode] = {
                            "qcode": qcode,
                            "code": qcode[2:],
                            "name": p[1],
                            "price": price,
                            "pct": pct,
                            "quoteDate": "",
                            "quoteTime": "",
                        }
            elif len(p) >= 35:
                price = _parse_float(p[3])
                pct = _parse_float(p[32])
                q_date, q_time = _extract_quote_date(p[30] if len(p) > 30 else "")
                if price is not None and pct is not None:
                    out[qcode] = {
                        "qcode": qcode,
                        "code": p[2].split(".")[0] if len(p) > 2 else qcode,
                        "name": p[1],
                        "price": price,
                        "pct": pct,
                        "quoteDate": q_date,
                        "quoteTime": q_time,
                    }
    return out


def _downsample_nav_series(raw_points: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """
    Keep full daily resolution for the most recent 260 trading days (~1 year),
    and evenly sample older points up to ~160 points so 3Y & All-Time curves stay light & crisp.
    """
    if not raw_points:
        return []
    n = len(raw_points)
    recent_cut = max(0, n - 260)
    older = raw_points[:recent_cut]
    recent = raw_points[recent_cut:]

    sampled_older: list[dict[str, Any]] = []
    if older:
        step = max(1, len(older) // 160)
        for i in range(0, len(older), step):
            sampled_older.append(older[i])
        if sampled_older[-1] is not older[-1]:
            sampled_older.append(older[-1])

    merged = sampled_older + recent
    out: list[dict[str, Any]] = []
    for pt in merged:
        ts_ms = pt.get("x")
        val = _parse_float(pt.get("y"))
        if ts_ms is None or val is None:
            continue
        dt_str = datetime.fromtimestamp(ts_ms / 1000.0, tz=CN_TZ).strftime("%Y-%m-%d")
        eq_ret = _parse_float(pt.get("equityReturn"))
        out.append({
            "date": dt_str,
            "ts": int(ts_ms),
            "nav": round(val, 4),
            "returnKnown": eq_ret is not None,
            "dayPct": round(eq_ret, 2) if eq_ret is not None else 0.0,
        })
    return out


def _calc_period_return(points: list[dict[str, Any]], days_back: int | None) -> float | None:
    if len(points) < 2:
        return None
    last = points[-1]
    if days_back is None:
        base = points[0]
    else:
        cutoff_ms = last["ts"] - days_back * 86400 * 1000
        base = points[0]
        for pt in points:
            if pt["ts"] >= cutoff_ms:
                base = pt
                break
    if not base["nav"] or base["nav"] <= 0:
        return None
    return round((last["nav"] - base["nav"]) / base["nav"] * 100.0, 2)


def _calc_max_drawdown(points: list[dict[str, Any]]) -> float:
    if len(points) < 2:
        return 0.0
    peak = points[0]["nav"]
    max_dd = 0.0
    for pt in points:
        v = pt["nav"]
        if v > peak:
            peak = v
        elif peak > 0:
            dd = (peak - v) / peak * 100.0
            if dd > max_dd:
                max_dd = dd
    return round(max_dd, 2)


class FundAndNewsStore:
    def __init__(self, lock_db_path: Path = LOCK_DB_PATH) -> None:
        self._lock = threading.RLock()
        self._lock_db_path = lock_db_path
        self._fund_meta_cache: dict[str, tuple[float, dict[str, Any]]] = {}
        self._tracked_codes: set[str] = set()
        self._news_cache: tuple[float, list[dict[str, Any]]] = (0.0, [])
        self._close_attempts = {}
        self._init_lock_db()

    # -------------------------------------------------------------------------
    # SQLite Persistent 15:00 Closing Estimate Lock Store
    # -------------------------------------------------------------------------
    def _connect_lock_db(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self._lock_db_path), timeout=10.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA synchronous=NORMAL;")
        return conn

    def _init_lock_db(self) -> None:
        self._lock_db_path.parent.mkdir(parents=True, exist_ok=True)
        with self._lock:
            conn = self._connect_lock_db()
            try:
                conn.executescript(
                    """
                    CREATE TABLE IF NOT EXISTS fund_daily_locks (
                        trade_date TEXT NOT NULL,
                        code TEXT NOT NULL,
                        est_pct REAL NOT NULL,
                        est_nav REAL NOT NULL,
                        est_method TEXT NOT NULL,
                        locked_at TEXT NOT NULL,
                        holdings_json TEXT NOT NULL,
                        PRIMARY KEY (trade_date, code)
                    );
                    CREATE INDEX IF NOT EXISTS idx_fund_locks_date
                        ON fund_daily_locks(trade_date);
                    """ + nav_shadow.SCHEMA
                )
                conn.commit()
                # Resume recently observed funds even when the service restarts before close.
                since = (datetime.now(CN_TZ) - timedelta(days=7)).date().isoformat()
                self._tracked_codes.update(row[0] for row in conn.execute(
                    "SELECT DISTINCT code FROM fund_daily_locks WHERE trade_date >= ?", (since,)
                ))
            finally:
                conn.close()

    def _get_daily_lock(self, trade_date: str, code: str) -> dict[str, Any] | None:
        with self._lock:
            conn = self._connect_lock_db()
            try:
                row = conn.execute(
                    "SELECT est_pct, est_nav, est_method, locked_at, holdings_json "
                    "FROM fund_daily_locks WHERE trade_date = ? AND code = ?",
                    (trade_date, code),
                ).fetchone()
            finally:
                conn.close()
        if not row:
            return None
        try:
            holdings = json.loads(row["holdings_json"])
            if not isinstance(holdings, list):
                holdings = []
        except Exception:
            holdings = []
        return {
            "estPct": float(row["est_pct"]),
            "estNav": float(row["est_nav"]),
            "estMethod": str(row["est_method"]),
            "lockedAt": str(row["locked_at"]),
            "holdings": holdings,
        }

    def _save_daily_lock(
        self,
        trade_date: str,
        code: str,
        est_pct: float,
        est_nav: float,
        est_method: str,
        locked_at: str,
        holdings: list[dict[str, Any]],
    ) -> None:
        h_json = json.dumps(holdings, ensure_ascii=False, separators=(",", ":"))
        with self._lock:
            conn = self._connect_lock_db()
            try:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO fund_daily_locks
                        (trade_date, code, est_pct, est_nav, est_method, locked_at, holdings_json)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (trade_date, code, est_pct, est_nav, est_method, locked_at, h_json),
                )
                # Keep original snapshots alongside the shadow experiment
                cutoff = (datetime.now(CN_TZ) - timedelta(days=550)).strftime("%Y-%m-%d")
                conn.execute("DELETE FROM fund_daily_locks WHERE trade_date < ?", (cutoff,))
                conn.commit()
            finally:
                conn.close()

    def snapshot_close_locks_if_due(self, gold_pct: float | None = None, now_dt: datetime | None = None) -> int:
        """
        Called by background scheduler right after 15:00 on trading days to freeze all known funds
        immediately at 15:00 before post-15:00 HK/US moves occur.
        """
        phase_info = get_fund_market_phase(now_dt)
        if phase_info["phase"] != "locked":
            return 0
        with self._lock:
            codes = sorted(self._tracked_codes | set(self._fund_meta_cache.keys()))
        if not codes:
            return 0
        # Only lock codes not yet locked today
        trade_date = phase_info["tradeDate"]
        # A quote stamped 14:59 can still be returned on the first 15:00 poll.
        # Retry unscored locks without modifying the original control snapshot.
        with self._lock:
            if trade_date not in self._close_attempts:
                self._close_attempts = {trade_date: {}}
            attempts = self._close_attempts[trade_date]
            conn = self._connect_lock_db()
            try:
                captured = {row[0] for row in conn.execute(
                    "SELECT code FROM nav_shadow WHERE day=?", (trade_date,)
                )}
            finally:
                conn.close()
            pending = sorted((c for c in codes if c not in captured and attempts.get(c, 0)<4),
                             key=lambda c: attempts.get(c, 0))[:25]
            for c in pending:
                attempts[c] = attempts.get(c, 0)+1
        if not pending:
            return 0
        try:
            self.get_funds_batch(pending[:25], gold_pct=gold_pct, now_dt=now_dt)
            return len(pending[:25])
        except Exception as exc:
            log.warning("15:00 auto-lock snapshot error: %s", exc)
            return 0

    # -------------------------------------------------------------------------
    # 1. Fund Search
    # -------------------------------------------------------------------------
    def search_funds(self, query: str) -> list[dict[str, Any]]:
        q = (query or "").strip()
        if not q:
            return []
        url = (
            "https://fundsuggest.eastmoney.com/FundSearch/api/FundSearchAPI.ashx"
            f"?m=1&key={urllib.parse.quote(q)}"
        )
        raw = _http_get(url, {"Referer": "https://fund.eastmoney.com/"}, timeout=7).decode("utf-8", errors="replace")
        data = json.loads(raw)
        rows = data.get("Datas") or []
        results: list[dict[str, Any]] = []
        seen = set()
        for r in rows:
            if str(r.get("CATEGORY", "")) != "700":  # 700 = public mutual funds
                continue
            code = str(r.get("CODE") or "").strip()
            name = str(r.get("NAME") or "").strip()
            if not code or not name or code in seen:
                continue
            seen.add(code)
            base = r.get("FundBaseInfo") or {}
            results.append({
                "code": code,
                "name": name,
                "type": str(base.get("FTYPE") or r.get("CATEGORYDESC") or "基金").strip(),
                "nav": _parse_float(base.get("DWJZ")),
                "navDate": str(base.get("FSRQ") or "").strip(),
                "manager": str(base.get("JJJL") or "").strip(),
            })
            if len(results) >= 15:
                break
        return results

    # -------------------------------------------------------------------------
    # 2. Fetch & Parse Fund Metadata + Exact Quarterly Weights + Full-Cycle NAV
    # -------------------------------------------------------------------------
    def _get_fund_meta(self, code: str, force: bool = False) -> dict[str, Any]:
        code = (code or "").strip()
        if not re.match(r"^\d{6}$", code):
            raise ValueError("请输入 6 位数字基金代码")

        now = time.time()
        phase_now = get_fund_market_phase()
        now_cn = datetime.now(CN_TZ)
        in_evening_release = phase_now["isTradingDay"] and (now_cn.hour > 19 or (now_cn.hour == 19 and now_cn.minute >= 30))
        with self._lock:
            self._tracked_codes.add(code)
            cached = self._fund_meta_cache.get(code)
            if not force and cached:
                age = now - cached[0]
                cached_meta = cached[1]
                # During 19:30-23:59 on trading days, check every 5m until today's official NAV publishes
                ttl = 300 if (in_evening_release and cached_meta.get("navDate") != phase_now["tradeDate"]) else FUND_META_TTL
                if age < ttl:
                    return cached_meta

        # Fetch pingzhongdata & exact quarterly jjcc weights in parallel
        ping_url = f"https://fund.eastmoney.com/pingzhongdata/{code}.js?v={int(now)}"
        with ThreadPoolExecutor(max_workers=2) as pool:
            f_ping = pool.submit(
                lambda: _http_get(ping_url, {"Referer": "https://fund.eastmoney.com/"}, timeout=10).decode("utf-8", errors="replace")
            )
            f_jjcc = pool.submit(_fetch_exact_holdings_jjcc, code)
            txt = f_ping.result(timeout=12)
            try:
                exact_holdings, quarter_label = f_jjcc.result(timeout=9)
            except Exception:
                exact_holdings, quarter_label = [], ""

        name = _extract_js_str(txt, "fS_name")
        if not name:
            raise ValueError(f"未找到基金 {code} 的公开档案")

        nw_raw = _extract_js_json(txt, "Data_netWorthTrend", "[", "]") or []
        history = _downsample_nav_series(nw_raw)
        latest = history[-1] if history else {"date": "", "nav": 0.0, "dayPct": 0.0, "ts": 0}

        # Build holdingsMeta: prefer exact quarterly % weights from jjcc; fallback to stockCodesNew
        stock_codes_new = _extract_js_json(txt, "stockCodesNew", "[", "]") or []
        if exact_holdings:
            holdings_meta = exact_holdings
            has_exact_weights = True
        else:
            holdings_meta = []
            for idx, s in enumerate(stock_codes_new[:10]):
                qc = _em_secid_to_tencent(s)
                if qc:
                    holdings_meta.append({
                        "qcode": qc,
                        "code": qc[2:],
                        "name": "",
                        "weight": TOP10_DECAY_WEIGHTS[idx] if idx < len(TOP10_DECAY_WEIGHTS) else 3.0,
                    })
            has_exact_weights = False

        # Asset allocation (latest quarter)
        aa = _extract_js_json(txt, "Data_assetAllocation", "{", "}") or {}
        stock_ratio, bond_ratio, cash_ratio = None, None, None
        for ser in (aa.get("series") or []):
            sname = str(ser.get("name") or "")
            vals = [v for v in (ser.get("data") or []) if _parse_float(v) is not None]
            last_v = round(float(vals[-1]), 2) if vals else None
            if "股票" in sname:
                stock_ratio = last_v
            elif "债券" in sname:
                bond_ratio = last_v
            elif "现金" in sname:
                cash_ratio = last_v

        # Manager summary
        mgr_raw = _extract_js_json(txt, "Data_currentFundManager", "[", "]") or []
        managers = []
        for m in mgr_raw[:2]:
            if isinstance(m, dict) and m.get("name"):
                managers.append({
                    "name": str(m.get("name")),
                    "workTime": str(m.get("workTime") or ""),
                    "fundSize": str(m.get("fundSize") or ""),
                })

        syl_1m = _parse_float(_extract_js_str(txt, "syl_1y"))
        syl_3m = _parse_float(_extract_js_str(txt, "syl_3y"))
        syl_6m = _parse_float(_extract_js_str(txt, "syl_6y"))
        syl_1y = _parse_float(_extract_js_str(txt, "syl_1n"))
        syl_3y = _calc_period_return(history, 365 * 3)
        syl_all = _calc_period_return(history, None)

        is_index_like = _is_index_or_feeder_fund(name)
        proxy_match = _match_index_etf_proxy(name, is_index_like or not holdings_meta)

        meta = {
            "code": code,
            "name": name,
            "nav": latest["nav"],
            "navDate": latest["date"],
            "lastDayPct": latest["dayPct"],
            "holdingsMeta": holdings_meta,
            "hasExactWeights": has_exact_weights,
            "holdingsQuarter": quarter_label,
            "isIndexLike": is_index_like,
            "sectorMatch": _match_index_etf_proxy(name, True),
            "proxyMatch": proxy_match,  # (qcode, beta, label) or None
            "stockRatio": stock_ratio,
            "bondRatio": bond_ratio,
            "cashRatio": cash_ratio,
            "managers": managers,
            "sourceRate": _extract_js_str(txt, "fund_sourceRate"),
            "rate": _extract_js_str(txt, "fund_Rate"),
            "returns": {
                "1m": syl_1m if syl_1m is not None else _calc_period_return(history, 30),
                "3m": syl_3m if syl_3m is not None else _calc_period_return(history, 90),
                "6m": syl_6m if syl_6m is not None else _calc_period_return(history, 180),
                "1y": syl_1y if syl_1y is not None else _calc_period_return(history, 365),
                "3y": syl_3y,
                "all": syl_all,
            },
            "maxDrawdown1y": _calc_max_drawdown(history[-250:]) if len(history) > 10 else 0.0,
            "inceptionDate": history[0]["date"] if history else "",
            "history": history,
        }
        with self._lock:
            self._fund_meta_cache[code] = (time.time(), meta)
            if len(self._fund_meta_cache) > 80:
                oldest = sorted(self._fund_meta_cache.items(), key=lambda kv: kv[1][0])[:25]
                for k, _ in oldest:
                    self._fund_meta_cache.pop(k, None)
        return meta

    def _build_holdings_display(
        self,
        meta: dict[str, Any],
        quotes_map: dict[str, dict[str, Any]],
        trade_date: str,
        only_today_pct: bool,
    ) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        has_exact = bool(meta.get("hasExactWeights"))
        for idx, hm in enumerate(meta.get("holdingsMeta") or []):
            qc = hm["qcode"]
            q = quotes_map.get(qc)
            if not q:
                continue
            q_date = q.get("quoteDate") or ""
            is_today = (not q_date) or (q_date == trade_date)
            pct_val = q["pct"] if (not only_today_pct or is_today) else 0.0
            out.append({
                "qcode": qc,
                "code": q["code"] or hm["code"],
                "name": q["name"] or hm["name"],
                "price": q["price"],
                "pct": round(pct_val, 2),
                "weight": hm["weight"] if has_exact else None,
                "rank": idx + 1,
                "isToday": is_today,
            })
        return out

    def _calculate_intraday_estimate(
        self,
        meta: dict[str, Any],
        quotes_map: dict[str, dict[str, Any]],
        trade_date: str,
        gold_pct: float | None = None,
    ) -> tuple[float, str, list[dict[str, Any]]]:
        """
        Compute today's intraday % change strictly using TODAY's live quotes (quoteDate == trade_date):
        1) Index / ETF-feeder fund with matched on-exchange ETF or index (09:30-15:00) -> highest accuracy
        2) Active equity/hybrid fund -> exact latest quarterly Top-10 % weight weighted average * stock exposure
        3) Bond / money-market fallback
        """
        holdings_out = self._build_holdings_display(meta, quotes_map, trade_date, only_today_pct=True)
        holdings_meta = meta.get("holdingsMeta") or []
        stock_ratio = meta.get("stockRatio")
        proxy_match = meta.get("proxyMatch")
        fname = meta.get("name") or ""

        # Priority 1: Index fund / ETF-feeder fund -> use exact matched index or on-exchange ETF
        if proxy_match:
            p_qcode, p_beta, p_label = proxy_match
            pq = quotes_map.get(p_qcode)
            if pq:
                pq_date = pq.get("quoteDate") or ""
                pq_today = (not pq_date) or (pq_date == trade_date)
                raw_pct = pq["pct"] if pq_today else 0.0
                # If fund reports exact stockRatio (e.g. 93.9%), use it for index funds; ETF-feeders default ~95%
                exposure = p_beta
                if stock_ratio is not None and stock_ratio >= 50:
                    exposure = min(0.98, max(0.50, float(stock_ratio) / 100.0))
                est_pct = round(raw_pct * exposure, 2)
                method = f"{p_label}（仓位系数 {round(exposure * 100)}%）"
                return est_pct, method, holdings_out

        # Priority 2: Exact quarterly Top-10 holdings weighted calculation
        weighted_sum = 0.0
        weight_total = 0.0
        today_active_cnt = 0
        for hm in holdings_meta:
            q = quotes_map.get(hm["qcode"])
            if not q:
                continue
            q_date = q.get("quoteDate") or ""
            is_today = (not q_date) or (q_date == trade_date)
            w = float(hm.get("weight") or 0.0)
            if w <= 0:
                continue
            r = q["pct"] if is_today else 0.0
            if is_today:
                today_active_cnt += 1
            weighted_sum += r * w
            weight_total += w

        if weight_total > 0 and today_active_cnt > 0:
            avg_stock_pct = weighted_sum / weight_total
            if stock_ratio is not None:
                exposure = min(0.98, max(0.15, float(stock_ratio) / 100.0))
            else:
                exposure = 0.88
            est_pct = round(avg_stock_pct * exposure, 2)
            q_tag = f"{meta['holdingsQuarter']}" if meta.get("holdingsQuarter") else "季报"
            if meta.get("hasExactWeights"):
                method = f"{q_tag}十大重仓精确占比加权（覆盖 {round(weight_total, 1)}% · 股票仓位 {round(exposure * 100)}%）"
            else:
                method = f"十大重仓股加权测算（股票仓位约 {round(exposure * 100)}%）"
            return est_pct, method, holdings_out

        # Priority 3: Gold / Bond / Money market fallback
        if any(k in fname for k in ("黄金", "金ETF")) and gold_pct is not None:
            return round(gold_pct * 0.95, 2), "上海金 Au99.99 实时跟踪", holdings_out

        if any(k in fname for k in ("债", "货币", "存单", "短融", "现金")):
            return round(meta.get("lastDayPct") or 0.01, 2), "固收低波动参考（按近期日均节奏）", holdings_out

        return 0.0, "今日重仓行情暂未更新（按 0.00% 计）", holdings_out

    def _compute_live_prediction(
        self,
        meta: dict[str, Any],
        quotes_map: dict[str, dict[str, Any]],
        gold_pct: float | None = None,
        now_dt: datetime | None = None,
    ) -> dict[str, Any]:
        phase_info = get_fund_market_phase(now_dt)
        trade_date = phase_info["tradeDate"]
        phase = phase_info["phase"]
        nav = float(meta.get("nav") or 0.0)
        nav_date = str(meta.get("navDate") or "")

        # Check if official NAV for TODAY has already been published (typically 20:00~22:30)
        if phase_info["isTradingDay"] and nav_date == trade_date:
            lock_row = self._get_daily_lock(trade_date, meta["code"])
            holdings_disp = (
                lock_row["holdings"]
                if lock_row and lock_row["holdings"]
                else self._build_holdings_display(meta, quotes_map, trade_date, only_today_pct=False)
            )
            confirmed_pct = round(float(meta.get("lastDayPct") or 0.0), 2)
            locked_pct = lock_row["estPct"] if lock_row else None
            method = (
                f"今日官方净值已公布（15:00 收盘预估 {locked_pct:+.2f}%）"
                if locked_pct is not None
                else "今日官方确认净值已公布"
            )
            return {
                "estReady": True,
                "estPct": confirmed_pct,
                "estNav": round(nav, 4),
                "estMethod": method,
                "estTime": "已确认",
                "phase": "confirmed",
                "phaseBadge": "净值已确认",
                "locked": True,
                "lockedAt": lock_row["lockedAt"] if lock_row else "官方",
                "lockedEstPct": locked_pct,
                "confirmed": True,
                "holdings": holdings_disp,
            }

        # Case A: Pre-open (< 09:30) or Holiday/Weekend -> DO NOT show yesterday's stock move as today's estimate!
        if phase in ("pre_open", "holiday"):
            holdings_disp = self._build_holdings_display(meta, quotes_map, trade_date, only_today_pct=False)
            method = (
                "09:30 开盘后自动启动实时预估，15:00 收盘锁定"
                if phase == "pre_open"
                else "休市中 · 下个交易日 09:30 自动启动预估"
            )
            return {
                "estReady": False,
                "estPct": None,
                "estNav": None,
                "estMethod": method,
                "estTime": phase_info["nowTime"],
                "phase": phase,
                "phaseBadge": phase_info["phaseBadge"],
                "locked": False,
                "lockedAt": "",
                "lockedEstPct": None,
                "confirmed": False,
                "holdings": holdings_disp,
            }

        # Case B: Post-15:00 Locked Window -> Read or capture permanent 15:00 lock in SQLite
        if phase == "locked":
            lock_row = self._get_daily_lock(trade_date, meta["code"])
            if lock_row:
                return {
                    "estReady": True,
                    "estPct": lock_row["estPct"],
                    "estNav": lock_row["estNav"],
                    "estMethod": f"15:00 收盘已锁定 · {lock_row['estMethod']}",
                    "estTime": lock_row["lockedAt"],
                    "phase": "locked",
                    "phaseBadge": "15:00已锁定",
                    "locked": True,
                    "lockedAt": lock_row["lockedAt"],
                    "lockedEstPct": lock_row["estPct"],
                    "confirmed": False,
                    "holdings": lock_row["holdings"],
                }

            est_pct, est_method, holdings_out = self._calculate_intraday_estimate(
                meta, quotes_map, trade_date, gold_pct=gold_pct
            )
            est_nav = round(nav * (1.0 + est_pct / 100.0), 4) if nav > 0 else 0.0
            locked_at = "15:00"
            self._save_daily_lock(trade_date, meta["code"], est_pct, est_nav, est_method, locked_at, holdings_out)
            return {
                "estReady": True,
                "estPct": est_pct,
                "estNav": est_nav,
                "estMethod": f"15:00 收盘已锁定 · {est_method}",
                "estTime": locked_at,
                "phase": "locked",
                "phaseBadge": "15:00已锁定",
                "locked": True,
                "lockedAt": locked_at,
                "lockedEstPct": est_pct,
                "confirmed": False,
                "holdings": holdings_out,
            }

        # Case C: Trading (09:30~11:30, 13:00~14:59) or Lunch Break (11:30~12:59)
        est_pct, est_method, holdings_out = self._calculate_intraday_estimate(
            meta, quotes_map, trade_date, gold_pct=gold_pct
        )
        est_nav = round(nav * (1.0 + est_pct / 100.0), 4) if nav > 0 else 0.0
        return {
            "estReady": True,
            "estPct": est_pct,
            "estNav": est_nav,
            "estMethod": est_method,
            "estTime": phase_info["nowTime"],
            "phase": phase,
            "phaseBadge": phase_info["phaseBadge"],
            "locked": False,
            "lockedAt": "",
            "lockedEstPct": None,
            "confirmed": False,
            "holdings": holdings_out,
        }

    def _collect_needed_qcodes(self, metas: list[dict[str, Any]]) -> list[str]:
        needed: list[str] = []
        for meta in metas:
            for hm in (meta.get("holdingsMeta") or []):
                needed.append(hm["qcode"])
            pm = meta.get("proxyMatch") or meta.get("sectorMatch")
            if pm:
                needed.append(pm[0])
        if metas:
            needed.extend(nav_shadow.FACTORS)
        return needed

    def _with_analysis(self, meta, quotes, phase, pred, detail=False):
        conn = None
        try:
            conn = self._connect_lock_db()
            with conn:
                return nav_shadow.analyze(conn, meta, quotes, phase, pred, CN_MARKET_HOLIDAYS, detail)
        except Exception:
            log.exception("NAV comparison unavailable for %s", meta["code"])
            return dict(pred, analysis=None)
        finally:
            if conn is not None:
                conn.close()

    # -------------------------------------------------------------------------
    # 3. Batch Fund Summary (for Watchlist) & Single Fund Full Detail
    # -------------------------------------------------------------------------
    def get_funds_batch(
        self,
        codes: list[str],
        gold_pct: float | None = None,
        now_dt: datetime | None = None,
    ) -> dict[str, Any]:
        clean_codes = []
        seen = set()
        for c in codes:
            c = c.strip()
            if re.match(r"^\d{6}$", c) and c not in seen:
                seen.add(c)
                clean_codes.append(c)
            if len(clean_codes) >= 25:
                break

        metas: list[dict[str, Any]] = []
        if clean_codes:
            with ThreadPoolExecutor(max_workers=min(6, len(clean_codes))) as pool:
                futs = {c: pool.submit(self._get_fund_meta, c, False) for c in clean_codes}
                for c in clean_codes:
                    try:
                        metas.append(futs[c].result(timeout=14))
                    except Exception as exc:
                        log.warning("Fund batch meta failed [%s]: %s", c, exc)

        phase_info = get_fund_market_phase(now_dt)
        quotes_map = _fetch_tencent_quotes(self._collect_needed_qcodes(metas))
        items: list[dict[str, Any]] = []
        for meta in metas:
            pred = self._compute_live_prediction(meta, quotes_map, gold_pct=gold_pct, now_dt=now_dt)
            pred = self._with_analysis(meta, quotes_map, phase_info, pred)
            items.append({
                "analysis": pred["analysis"],
                "code": meta["code"],
                "name": meta["name"],
                "nav": meta["nav"],
                "navDate": meta["navDate"],
                "lastDayPct": meta["lastDayPct"],
                "estReady": pred["estReady"],
                "estPct": pred["estPct"],
                "estNav": pred["estNav"],
                "estMethod": pred["estMethod"],
                "estTime": pred["estTime"],
                "phase": pred["phase"],
                "phaseBadge": pred["phaseBadge"],
                "locked": pred["locked"],
                "lockedAt": pred["lockedAt"],
                "lockedEstPct": pred["lockedEstPct"],
                "confirmed": pred["confirmed"],
                "holdingsQuarter": meta["holdingsQuarter"],
                "stockRatio": meta["stockRatio"],
                "returns": meta["returns"],
                "topHoldings": pred["holdings"][:3],
                "recentOfficial": [
                    {"date": pt["date"], "nav": pt["nav"], "dayPct": pt["dayPct"]}
                    for pt in (meta.get("history") or [])[-15:]
                ],
            })

        return {
            "updatedAt": (now_dt.astimezone(CN_TZ) if now_dt else datetime.now(CN_TZ)).strftime("%Y-%m-%d %H:%M:%S"),
            "marketPhase": phase_info,
            "funds": items,
        }

    def get_fund_detail(
        self,
        code: str,
        gold_pct: float | None = None,
        force: bool = False,
        now_dt: datetime | None = None,
    ) -> dict[str, Any]:
        meta = self._get_fund_meta(code, force=force)
        phase_info = get_fund_market_phase(now_dt)
        quotes_map = _fetch_tencent_quotes(self._collect_needed_qcodes([meta]))
        pred = self._compute_live_prediction(meta, quotes_map, gold_pct=gold_pct, now_dt=now_dt)
        pred = self._with_analysis(meta, quotes_map, phase_info, pred, detail=True)
        return {
            "analysis": pred["analysis"],
            "code": meta["code"],
            "name": meta["name"],
            "nav": meta["nav"],
            "navDate": meta["navDate"],
            "lastDayPct": meta["lastDayPct"],
            "estReady": pred["estReady"],
            "estPct": pred["estPct"],
            "estNav": pred["estNav"],
            "estMethod": pred["estMethod"],
            "estTime": pred["estTime"],
            "phase": pred["phase"],
            "phaseBadge": pred["phaseBadge"],
            "locked": pred["locked"],
            "lockedAt": pred["lockedAt"],
            "lockedEstPct": pred["lockedEstPct"],
            "confirmed": pred["confirmed"],
            "marketPhase": phase_info,
            "holdingsQuarter": meta["holdingsQuarter"],
            "hasExactWeights": meta["hasExactWeights"],
            "stockRatio": meta["stockRatio"],
            "bondRatio": meta["bondRatio"],
            "cashRatio": meta["cashRatio"],
            "managers": meta["managers"],
            "sourceRate": meta["sourceRate"],
            "rate": meta["rate"],
            "returns": meta["returns"],
            "maxDrawdown1y": meta["maxDrawdown1y"],
            "inceptionDate": meta["inceptionDate"],
            "holdings": pred["holdings"],
            "history": meta["history"],
            "recentOfficial": [
                {"date": pt["date"], "nav": pt["nav"], "dayPct": pt["dayPct"]}
                for pt in (meta.get("history") or [])[-15:]
            ],
            "updatedAt": (now_dt.astimezone(CN_TZ) if now_dt else datetime.now(CN_TZ)).strftime("%Y-%m-%d %H:%M:%S"),
        }

    # -------------------------------------------------------------------------
    # 4. Live 7x24 Stock Market Hot News (Eastmoney + Sina Finance)
    # -------------------------------------------------------------------------
    def _fetch_em_news(self, limit: int = 25) -> list[dict[str, Any]]:
        url = (
            "https://np-listapi.eastmoney.com/comm/web/getFastNewsList"
            f"?client=web&biz=web_724&fastColumn=102&sortEnd=&pageSize={limit}&req_trace={int(time.time()*1000)}"
        )
        raw = _http_get(url, {"Referer": "https://kuaixun.eastmoney.com/"}, timeout=8).decode("utf-8", errors="replace")
        data = json.loads(raw)
        rows = (data.get("data") or {}).get("fastNewsList") or []
        out: list[dict[str, Any]] = []
        for r in rows:
            title = str(r.get("title") or "").strip()
            summary = str(r.get("summary") or "").strip()
            if not title and summary:
                m = re.match(r"【([^】]+)】", summary)
                title = m.group(1) if m else summary[:42]
            if not title:
                continue
            code = str(r.get("code") or "").strip()
            show_time = str(r.get("showTime") or "").strip()
            important = bool(r.get("titleColor") and int(r.get("titleColor")) > 0)
            stocks = r.get("stockList") or []

            combined = f"{title} {summary}"
            cat = "cn"
            if any(k in combined for k in ("美股", "美联储", "纳指", "标普", "道指", "原油", "黄金", "日本", "欧洲", "韩国", "英伟达", "苹果", "特斯拉")):
                cat = "global"
            elif stocks or any(k in combined for k in ("公告", "中标", "业绩", "回购", "增持", "分红", "子公司", "拟", "营收")):
                cat = "company"

            out.append({
                "id": f"em_{code or hash(title)}",
                "title": title,
                "summary": summary if summary and summary != title else "",
                "time": show_time,
                "shortTime": show_time[11:16] if len(show_time) >= 16 else show_time,
                "source": "东方财富快讯",
                "category": cat,
                "important": important,
                "tags": ["重要"] if important else [],
                "url": f"https://finance.eastmoney.com/a/{code}.html" if code else "https://kuaixun.eastmoney.com/",
            })
        return out

    def _fetch_sina_news(self, limit: int = 20) -> list[dict[str, Any]]:
        url = f"https://zhibo.sina.com.cn/api/zhibo/feed?page=1&page_size={limit}&zhibo_id=152&tag_id=0&dire=f&dpc=1"
        raw = _http_get(url, {"Referer": "https://finance.sina.com.cn/7x24/"}, timeout=8).decode("utf-8", errors="replace")
        data = json.loads(raw)
        rows = (((data.get("result") or {}).get("data") or {}).get("feed") or {}).get("list") or []
        out: list[dict[str, Any]] = []
        for r in rows:
            rich = str(r.get("rich_text") or "").strip()
            if not rich:
                continue
            m = re.match(r"【([^】]+)】(.*)$", rich, re.S)
            if m:
                title = m.group(1).strip()
                summary = m.group(2).strip()
            else:
                title = rich[:48] + ("…" if len(rich) > 48 else "")
                summary = rich if len(rich) > 48 else ""

            tags_raw = [str(t.get("name") or "") for t in (r.get("tag") or []) if isinstance(t, dict)]
            important = any(t in ("焦点", "重磅", "重要") for t in tags_raw)
            cat = "cn"
            if any(t in ("国际", "美股", "市场", "央行") for t in tags_raw) or any(k in rich for k in ("美股", "美联储", "美元", "日本", "欧洲", "国际")):
                cat = "global"
            elif any(t in ("公司",) for t in tags_raw):
                cat = "company"

            ctime = str(r.get("create_time") or "").strip()
            out.append({
                "id": f"sina_{r.get('id')}",
                "title": title,
                "summary": summary,
                "time": ctime,
                "shortTime": ctime[11:16] if len(ctime) >= 16 else ctime,
                "source": "新浪财经7×24",
                "category": cat,
                "important": important,
                "tags": [t for t in tags_raw if t and t != "其他"][:2],
                "url": str(r.get("docurl") or "https://finance.sina.com.cn/7x24/"),
            })
        return out

    def get_stock_news(self, force: bool = False) -> dict[str, Any]:
        now = time.time()
        with self._lock:
            ts, cached_items = self._news_cache
            if not force and cached_items and (now - ts) < NEWS_TTL:
                return {
                    "updatedAt": datetime.fromtimestamp(ts, tz=CN_TZ).strftime("%Y-%m-%d %H:%M:%S"),
                    "count": len(cached_items),
                    "items": cached_items,
                    "sources": ["东方财富7×24快讯", "新浪财经7×24"],
                }

        em_items: list[dict[str, Any]] = []
        sina_items: list[dict[str, Any]] = []
        with ThreadPoolExecutor(max_workers=2) as pool:
            f1 = pool.submit(self._fetch_em_news, 25)
            f2 = pool.submit(self._fetch_sina_news, 20)
            try:
                em_items = f1.result(timeout=9)
            except Exception as exc:
                log.warning("EM news fetch failed: %s", exc)
            try:
                sina_items = f2.result(timeout=9)
            except Exception as exc:
                log.warning("Sina news fetch failed: %s", exc)

        merged = em_items + sina_items
        merged.sort(key=lambda x: x.get("time") or "", reverse=True)
        deduped: list[dict[str, Any]] = []
        seen_keys: set[str] = set()
        for item in merged:
            key = re.sub(r"[\s，。！？：、“”\"'（）()【】\[\]]+", "", item["title"])[:16]
            if not key or key in seen_keys:
                continue
            seen_keys.add(key)
            deduped.append(item)
            if len(deduped) >= 40:
                break

        if deduped:
            with self._lock:
                self._news_cache = (time.time(), deduped)
            ts = time.time()
        else:
            with self._lock:
                ts, deduped = self._news_cache

        return {
            "updatedAt": datetime.fromtimestamp(ts or time.time(), tz=CN_TZ).strftime("%Y-%m-%d %H:%M:%S"),
            "count": len(deduped),
            "items": deduped,
            "sources": ["东方财富7×24快讯", "新浪财经7×24"],
        }


fund_news_store = FundAndNewsStore()
