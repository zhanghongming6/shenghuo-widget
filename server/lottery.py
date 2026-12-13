#!/usr/bin/env python3
"""
China Lottery Real-Time Draw & History Store (Python 3.11 stdlib only)

Sources:
  - Super Lotto (超级大乐透 / dlt): China Sports Lottery official gateway (webapi.sporttery.cn)
  - Double Color Ball (双色球 / ssq): China Welfare Lottery official API (cwl.gov.cn)

Features:
  - Latest draw + 30-draw recent list + on-demand paginated history & issue/date lookup
  - Real-time frequency / hot-cold / odd-even / sum analytics over recent 30 draws
  - Official next-draw schedule & countdown calculation (Asia/Shanghai)
  - Smart draw-window TTL (60s during 21:10-22:30 CN draw window, 15m otherwise)
  - Atomic JSON snapshot fallback on disk so transient upstream errors never blank the UI
"""

from __future__ import annotations

import http.cookiejar
import json
import logging
import re
import threading
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

log = logging.getLogger("oil-price")

CN_TZ = timezone(timedelta(hours=8))
BASE_DIR = Path(__file__).resolve().parent
SNAPSHOT_FILE = BASE_DIR / "lottery_snapshot.json"

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
)

WEEKDAY_CN = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"]


def now_cn() -> datetime:
    return datetime.now(CN_TZ)


def _clean_money_num(raw: Any) -> float | None:
    if raw is None:
        return None
    s = str(raw).replace(",", "").replace("元", "").strip()
    if not s or s in ("--", "-"):
        return None
    try:
        return float(s)
    except ValueError:
        return None


def _fmt_yi_or_wan(val: float | None) -> str:
    if val is None or val <= 0:
        return "--"
    if val >= 1e8:
        return f"{val / 1e8:.2f}亿"
    if val >= 1e4:
        return f"{val / 1e4:.1f}万"
    return f"{val:,.0f}元"


def _compute_next_draw(game: str, ref: datetime | None = None) -> dict[str, Any]:
    """
    Compute next official draw datetime in Asia/Shanghai:
      - dlt (大乐透): Mon (0), Wed (2), Sat (5) at 21:25
      - ssq (双色球): Tue (1), Thu (3), Sun (6) at 21:15
    """
    now = ref or now_cn()
    if game == "dlt":
        draw_days = {0, 2, 5}
        hour, minute = 21, 25
        schedule_label = "每周一、三、六 21:25 开奖"
    else:
        draw_days = {1, 3, 6}
        hour, minute = 21, 15
        schedule_label = "每周二、四、日 21:15 开奖"

    cand = now.replace(hour=hour, minute=minute, second=0, microsecond=0)
    for delta in range(8):
        dt = cand + timedelta(days=delta)
        if dt.weekday() in draw_days and dt > now:
            return {
                "targetIso": dt.isoformat(),
                "dateLabel": f"{dt.month}月{dt.day}日 ({WEEKDAY_CN[dt.weekday()]}) {hour:02d}:{minute:02d}",
                "weekday": WEEKDAY_CN[dt.weekday()],
                "scheduleLabel": schedule_label,
                "isToday": dt.date() == now.date(),
            }
    return {
        "targetIso": cand.isoformat(),
        "dateLabel": f"{cand.month}月{cand.day}日 {hour:02d}:{minute:02d}",
        "weekday": WEEKDAY_CN[cand.weekday()],
        "scheduleLabel": schedule_label,
        "isToday": False,
    }


def _compute_stats(game: str, draws: list[dict[str, Any]]) -> dict[str, Any]:
    """Compute hot/cold balls, recent frequency, odd/even, and sum stats over draws."""
    if not draws:
        return {}
    if game == "dlt":
        front_max, back_max = 35, 12
        front_key, back_key = "front", "back"
    else:
        front_max, back_max = 33, 16
        front_key, back_key = "red", "blue"

    f_counts = {f"{i:02d}": 0 for i in range(1, front_max + 1)}
    b_counts = {f"{i:02d}": 0 for i in range(1, back_max + 1)}
    f_miss = {f"{i:02d}": len(draws) for i in range(1, front_max + 1)}
    b_miss = {f"{i:02d}": len(draws) for i in range(1, back_max + 1)}

    sums = []
    odd_total = 0
    ball_total = 0

    for idx, d in enumerate(draws):
        fb = d.get(front_key) or []
        bb = d.get(back_key) or []
        s = 0
        for b in fb:
            k = f"{int(b):02d}"
            if k in f_counts:
                f_counts[k] += 1
                if f_miss[k] == len(draws):
                    f_miss[k] = idx
            iv = int(b)
            s += iv
            if iv % 2 == 1:
                odd_total += 1
            ball_total += 1
        if fb:
            sums.append(s)
        for b in bb:
            k = f"{int(b):02d}"
            if k in b_counts:
                b_counts[k] += 1
                if b_miss[k] == len(draws):
                    b_miss[k] = idx

    f_sorted_hot = sorted(f_counts.items(), key=lambda kv: (-kv[1], kv[0]))
    f_sorted_cold = sorted(f_counts.items(), key=lambda kv: (kv[1], -f_miss[kv[0]], kv[0]))
    b_sorted_hot = sorted(b_counts.items(), key=lambda kv: (-kv[1], kv[0]))
    b_sorted_cold = sorted(b_counts.items(), key=lambda kv: (kv[1], -b_miss[kv[0]], kv[0]))

    return {
        "sampleSize": len(draws),
        "frontCounts": f_counts,
        "backCounts": b_counts,
        "frontMiss": f_miss,
        "backMiss": b_miss,
        "frontHot": [{"ball": k, "count": v, "miss": f_miss[k]} for k, v in f_sorted_hot[:8]],
        "frontCold": [{"ball": k, "count": v, "miss": f_miss[k]} for k, v in f_sorted_cold[:8]],
        "backHot": [{"ball": k, "count": v, "miss": b_miss[k]} for k, v in b_sorted_hot[:5]],
        "backCold": [{"ball": k, "count": v, "miss": b_miss[k]} for k, v in b_sorted_cold[:5]],
        "avgSum": round(sum(sums) / len(sums), 1) if sums else 0,
        "oddRatio": round(odd_total * 100.0 / ball_total, 1) if ball_total else 50.0,
    }


def _parse_dlt_item(it: dict[str, Any]) -> dict[str, Any] | None:
    raw_res = str(it.get("lotteryDrawResult") or "").strip()
    parts = [p.zfill(2) for p in re.findall(r"\d+", raw_res)]
    if len(parts) < 7:
        return None
    front = parts[:5]
    back = parts[5:7]
    date_str = str(it.get("lotteryDrawTime") or "").strip()[:10]
    weekday = ""
    try:
        dt = datetime.strptime(date_str, "%Y-%m-%d")
        weekday = WEEKDAY_CN[dt.weekday()]
    except Exception:
        pass
    pool_num = _clean_money_num(it.get("poolBalanceAfterdraw"))
    sales_num = _clean_money_num(it.get("totalSaleAmount"))

    prizes = []
    for p in (it.get("prizeLevelList") or []):
        lvl = str(p.get("prizeLevel") or "").strip()
        if not lvl:
            continue
        prizes.append({
            "level": lvl,
            "count": str(p.get("stakeCount") or "0").strip(),
            "amount": str(p.get("stakeAmount") or "0").strip(),
            "total": str(p.get("totalPrizeamount") or "").strip(),
        })

    # Extract 1st prize summary
    first_cnt = "0"
    first_amt = "--"
    for p in prizes:
        if p["level"] == "一等奖":
            first_cnt = p["count"]
            first_amt = p["amount"]
            break

    front_sum = sum(int(x) for x in front)
    odd_cnt = sum(1 for x in front if int(x) % 2 == 1)
    return {
        "game": "dlt",
        "issue": str(it.get("lotteryDrawNum") or "").strip(),
        "date": date_str,
        "weekday": weekday,
        "front": front,
        "back": back,
        "red": front,
        "blue": back,
        "pool": pool_num,
        "poolLabel": _fmt_yi_or_wan(pool_num),
        "sales": sales_num,
        "salesLabel": _fmt_yi_or_wan(sales_num),
        "firstCount": first_cnt,
        "firstAmount": first_amt,
        "content": "",
        "sum": front_sum,
        "oddEven": f"{odd_cnt}:{5 - odd_cnt}",
        "prizes": prizes,
    }


SSQ_LEVEL_NAMES = {
    "1": "一等奖",
    "2": "二等奖",
    "3": "三等奖",
    "4": "四等奖",
    "5": "五等奖",
    "6": "六等奖",
    "7": "七等奖",
}


def _parse_ssq_item(it: dict[str, Any]) -> dict[str, Any] | None:
    red_raw = str(it.get("red") or "").strip()
    blue_raw = str(it.get("blue") or "").strip()
    red = [p.zfill(2) for p in re.findall(r"\d+", red_raw)]
    blue = [p.zfill(2) for p in re.findall(r"\d+", blue_raw)]
    if len(red) < 6 or len(blue) < 1:
        return None
    red = red[:6]
    blue = blue[:1]

    raw_date = str(it.get("date") or "").strip()
    date_str = raw_date[:10]
    weekday = ""
    try:
        dt = datetime.strptime(date_str, "%Y-%m-%d")
        weekday = WEEKDAY_CN[dt.weekday()]
    except Exception:
        m = re.search(r"\(([^)]+)\)", raw_date)
        if m:
            weekday = f"周{m.group(1)}"

    pool_num = _clean_money_num(it.get("poolmoney"))
    sales_num = _clean_money_num(it.get("sales"))

    prizes = []
    for p in (it.get("prizegrades") or []):
        t = str(p.get("type") or "").strip()
        lvl = SSQ_LEVEL_NAMES.get(t, f"{t}等奖" if t else "")
        if not lvl:
            continue
        cnt = str(p.get("typenum") or "0").strip()
        amt_raw = str(p.get("typemoney") or "0").strip()
        # Format numeric money cleanly
        amt_num = _clean_money_num(amt_raw)
        amt_fmt = f"{amt_num:,.0f}" if (amt_num is not None and amt_num > 0) else (amt_raw or "--")
        if cnt in ("", "-") and amt_raw in ("", "-"):
            continue
        prizes.append({
            "level": lvl,
            "count": cnt or "0",
            "amount": amt_fmt,
            "total": "",
        })

    first_cnt = "0"
    first_amt = "--"
    if prizes:
        first_cnt = prizes[0]["count"]
        first_amt = prizes[0]["amount"]

    red_sum = sum(int(x) for x in red)
    odd_cnt = sum(1 for x in red if int(x) % 2 == 1)
    return {
        "game": "ssq",
        "issue": str(it.get("code") or "").strip(),
        "date": date_str,
        "weekday": weekday,
        "red": red,
        "blue": blue,
        "front": red,
        "back": blue,
        "pool": pool_num,
        "poolLabel": _fmt_yi_or_wan(pool_num),
        "sales": sales_num,
        "salesLabel": _fmt_yi_or_wan(sales_num),
        "firstCount": first_cnt,
        "firstAmount": first_amt,
        "content": str(it.get("content") or "").strip(),
        "sum": red_sum,
        "oddEven": f"{odd_cnt}:{6 - odd_cnt}",
        "prizes": prizes,
    }


def fetch_dlt_page(page: int = 1, size: int = 30) -> tuple[list[dict[str, Any]], int]:
    page = max(1, min(int(page), 100))
    size = max(1, min(int(size), 100))
    url = (
        "https://webapi.sporttery.cn/gateway/lottery/getHistoryPageListV1.qry"
        f"?gameNo=85&provinceId=0&pageSize={size}&isVerify=1&pageNo={page}"
    )
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Referer": "https://static.sporttery.cn/",
            "Origin": "https://static.sporttery.cn",
            "Accept": "application/json, text/plain, */*",
        },
    )
    with urllib.request.urlopen(req, timeout=12) as resp:
        data = json.loads(resp.read().decode("utf-8", "ignore"))
    val = data.get("value") or {}
    raw_list = val.get("list") or []
    total = int(val.get("total") or len(raw_list))
    items = []
    for it in raw_list:
        parsed = _parse_dlt_item(it)
        if parsed:
            items.append(parsed)
    return items, total


def fetch_ssq_page(
    page: int = 1,
    size: int = 30,
    issue_start: str = "",
    issue_end: str = "",
    day_start: str = "",
    day_end: str = "",
) -> tuple[list[dict[str, Any]], int]:
    page = max(1, min(int(page), 100))
    size = max(1, min(int(size), 100))
    cj = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
    # Warm cookie once from CWL page (fast, small read)
    try:
        req0 = urllib.request.Request(
            "https://www.cwl.gov.cn/ygkj/wqkjgg/ssq/",
            headers={"User-Agent": USER_AGENT},
        )
        with opener.open(req0, timeout=6) as r0:
            r0.read(512)
    except Exception:
        pass

    params = {
        "name": "ssq",
        "issueCount": "" if (issue_start or day_start or page > 1) else str(size),
        "issueStart": issue_start,
        "issueEnd": issue_end,
        "dayStart": day_start,
        "dayEnd": day_end,
        "pageNo": str(page),
        "pageSize": str(size),
        "week": "",
        "systemType": "PC",
    }
    url = (
        "https://www.cwl.gov.cn/cwl_admin/front/cwlkj/search/kjxx/findDrawNotice?"
        + urllib.parse.urlencode(params)
    )
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Referer": "https://www.cwl.gov.cn/ygkj/wqkjgg/ssq/",
            "Accept": "application/json, text/javascript, */*; q=0.01",
            "X-Requested-With": "XMLHttpRequest",
        },
    )
    with opener.open(req, timeout=12) as resp:
        data = json.loads(resp.read().decode("utf-8", "ignore"))
    raw_list = data.get("result") or []
    total = int(data.get("total") or len(raw_list))
    items = []
    for it in raw_list:
        parsed = _parse_ssq_item(it)
        if parsed:
            items.append(parsed)
    return items, total


class LotteryStore:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._dlt: list[dict[str, Any]] = []
        self._ssq: list[dict[str, Any]] = []
        self._dlt_total: int = 0
        self._ssq_total: int = 0
        self._updated_ts: float = 0.0
        self._updated_at: str = ""
        self._page_cache: dict[str, tuple[float, dict[str, Any]]] = {}
        self._load_snapshot()

    def _current_ttl(self) -> int:
        """Use faster 60s refresh during official 21:10-22:35 draw window."""
        n = now_cn()
        hm = n.hour * 100 + n.minute
        if 2110 <= hm <= 2235:
            return 60
        return 900  # 15 minutes normally

    def _load_snapshot(self) -> None:
        try:
            if not SNAPSHOT_FILE.exists():
                return
            data = json.loads(SNAPSHOT_FILE.read_text(encoding="utf-8"))
            if isinstance(data.get("dlt"), list):
                self._dlt = data["dlt"]
                self._dlt_total = int(data.get("dltTotal") or len(self._dlt))
            if isinstance(data.get("ssq"), list):
                self._ssq = data["ssq"]
                self._ssq_total = int(data.get("ssqTotal") or len(self._ssq))
            self._updated_at = str(data.get("updatedAt") or "")
        except Exception as exc:
            log.warning("Failed loading lottery snapshot: %s", exc)

    def _save_snapshot(self) -> None:
        try:
            payload = {
                "dlt": self._dlt,
                "dltTotal": self._dlt_total,
                "ssq": self._ssq,
                "ssqTotal": self._ssq_total,
                "updatedAt": self._updated_at,
            }
            tmp = SNAPSHOT_FILE.with_suffix(".tmp")
            tmp.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
            tmp.replace(SNAPSHOT_FILE)
        except Exception as exc:
            log.warning("Failed saving lottery snapshot: %s", exc)

    def refresh(self, force: bool = False) -> None:
        now_ts = time.time()
        with self._lock:
            if (
                not force
                and self._dlt
                and self._ssq
                and (now_ts - self._updated_ts) < self._current_ttl()
            ):
                return

        new_dlt, dlt_total = None, 0
        new_ssq, ssq_total = None, 0
        try:
            new_dlt, dlt_total = fetch_dlt_page(page=1, size=30)
        except Exception as exc:
            log.warning("DLT fetch failed: %s", exc)
        try:
            new_ssq, ssq_total = fetch_ssq_page(page=1, size=30)
        except Exception as exc:
            log.warning("SSQ fetch failed: %s", exc)

        with self._lock:
            changed = False
            if new_dlt:
                self._dlt = new_dlt
                self._dlt_total = max(dlt_total, len(new_dlt))
                changed = True
            if new_ssq:
                self._ssq = new_ssq
                self._ssq_total = max(ssq_total, len(new_ssq))
                changed = True
            if changed:
                self._updated_ts = time.time()
                self._updated_at = now_cn().strftime("%Y-%m-%d %H:%M:%S")
                self._save_snapshot()

    def get_payload(self, force: bool = False) -> dict[str, Any]:
        self.refresh(force=force)
        with self._lock:
            dlt_list = list(self._dlt)
            ssq_list = list(self._ssq)
            dlt_total = self._dlt_total
            ssq_total = self._ssq_total
            updated_at = self._updated_at or now_cn().strftime("%Y-%m-%d %H:%M:%S")

        return {
            "updatedAt": updated_at,
            "ssq": {
                "name": "双色球",
                "org": "中国福利彩票",
                "latest": ssq_list[0] if ssq_list else None,
                "history": ssq_list,
                "total": ssq_total,
                "nextDraw": _compute_next_draw("ssq"),
                "stats": _compute_stats("ssq", ssq_list),
            },
            "dlt": {
                "name": "超级大乐透",
                "org": "中国体育彩票",
                "latest": dlt_list[0] if dlt_list else None,
                "history": dlt_list,
                "total": dlt_total,
                "nextDraw": _compute_next_draw("dlt"),
                "stats": _compute_stats("dlt", dlt_list),
            },
        }

    def query_history(
        self,
        game: str = "ssq",
        page: int = 1,
        size: int = 20,
        issue: str = "",
        date_q: str = "",
    ) -> dict[str, Any]:
        game = "dlt" if str(game).lower() == "dlt" else "ssq"
        page = max(1, min(int(page or 1), 50))
        size = max(5, min(int(size or 20), 50))
        issue = re.sub(r"[^\d]", "", str(issue or ""))[:12]
        date_q = re.sub(r"[^\d-]", "", str(date_q or ""))[:10]

        cache_key = f"{game}:{page}:{size}:{issue}:{date_q}"
        now_ts = time.time()
        with self._lock:
            cached = self._page_cache.get(cache_key)
            if cached and (now_ts - cached[0]) < 600:
                return cached[1]

        items: list[dict[str, Any]] = []
        total = 0
        try:
            if game == "ssq":
                if issue:
                    items, total = fetch_ssq_page(page=1, size=20, issue_start=issue, issue_end=issue)
                elif date_q and len(date_q) == 10:
                    items, total = fetch_ssq_page(page=1, size=20, day_start=date_q, day_end=date_q)
                else:
                    items, total = fetch_ssq_page(page=page, size=size)
            else:
                if issue or date_q:
                    # Fetch deeper 100 draws and filter locally (fast & supports partial issue/date)
                    big, total_all = fetch_dlt_page(page=1, size=100)
                    filtered = [
                        d for d in big
                        if (not issue or issue in d["issue"])
                        and (not date_q or date_q in d["date"])
                    ]
                    items = filtered[:size]
                    total = len(filtered)
                else:
                    items, total = fetch_dlt_page(page=page, size=size)
        except Exception as exc:
            log.warning("Lottery history query failed (%s): %s", cache_key, exc)
            # Fallback to cached recent 30 draws
            with self._lock:
                src = list(self._dlt if game == "dlt" else self._ssq)
            if issue:
                src = [d for d in src if issue in d["issue"]]
            if date_q:
                src = [d for d in src if date_q in d["date"]]
            total = len(src)
            start = (page - 1) * size
            items = src[start:start + size]

        res = {
            "game": game,
            "page": page,
            "size": size,
            "total": total,
            "items": items,
            "updatedAt": now_cn().strftime("%Y-%m-%d %H:%M:%S"),
        }
        with self._lock:
            if len(self._page_cache) > 120:
                self._page_cache.clear()
            self._page_cache[cache_key] = (now_ts, res)
        return res


lottery_store = LotteryStore()
