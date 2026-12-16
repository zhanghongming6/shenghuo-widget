#!/usr/bin/env python3
"""
High-definition wallpaper aggregation service (Python 3.11 stdlib only).
Sources (mainland China direct, fast & reliable):
  - Bing Daily 4K UHD Archive (16 days of curated 4K UHD wallpapers)
  - 360 Wallpaper HD/4K Categories (4K / Scenic / Anime / Cyber / Game / Fresh / Cars / Pets / Hot)
"""

from __future__ import annotations

import json
import random
import threading
import time
import urllib.parse
import urllib.request
from typing import Any

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"

CATEGORIES = [
    {"id": "36", "name": "4K 精选", "icon": "✨", "source": "360"},
    {"id": "bing", "name": "每日必应", "icon": "🌄", "source": "bing"},
    {"id": "9", "name": "风景大片", "icon": "🏔️", "source": "360"},
    {"id": "26", "name": "动漫二次元", "icon": "🌸", "source": "360"},
    {"id": "10", "name": "炫酷赛博", "icon": "🌌", "source": "360"},
    {"id": "5", "name": "游戏原画", "icon": "🎮", "source": "360"},
    {"id": "15", "name": "治愈清新", "icon": "🍃", "source": "360"},
    {"id": "12", "name": "名车超跑", "icon": "🏎️", "source": "360"},
    {"id": "14", "name": "萌宠动物", "icon": "🐱", "source": "360"},
    {"id": "hot", "name": "最新热门", "icon": "🔥", "source": "360"},
]

VALID_CIDS = {c["id"] for c in CATEGORIES}


def _http_json(url: str, timeout: float = 8.0) -> dict[str, Any]:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json,text/plain,*/*"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read(2 * 1024 * 1024).decode("utf-8", "ignore")
    return json.loads(raw)


def _to_https(u: str) -> str:
    s = str(u or "").strip()
    if s.startswith("http://"):
        return "https://" + s[7:]
    return s


def _fetch_bing_archive() -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    seen: set[str] = set()
    for idx in (0, 8):
        try:
            url = f"https://cn.bing.com/HPImageArchive.aspx?format=js&idx={idx}&n=8&mkt=zh-CN"
            data = _http_json(url, timeout=6.0)
            for img in data.get("images") or []:
                base = str(img.get("urlbase") or "").strip()
                if not base or base in seen:
                    continue
                seen.add(base)
                full_url = f"https://cn.bing.com{base}_UHD.jpg"
                thumb_url = f"https://cn.bing.com{base}_800x480.jpg"
                title = str(img.get("title") or "").strip()
                copy_txt = str(img.get("copyright") or "").strip()
                if not title and copy_txt:
                    title = copy_txt.split("(")[0].strip()
                enddate = str(img.get("enddate") or "")
                date_lbl = f"{enddate[:4]}-{enddate[4:6]}-{enddate[6:8]}" if len(enddate) == 8 else ""
                items.append({
                    "id": f"bing-{enddate or len(items)}",
                    "title": title or "必应每日精选",
                    "subtitle": copy_txt or date_lbl,
                    "source": "bing",
                    "category": "每日必应",
                    "resolution": "4K UHD",
                    "thumb": thumb_url,
                    "url": full_url,
                    "date": date_lbl,
                })
        except Exception:
            continue
    return items


def _normalize_360_item(it: dict[str, Any], cat_name: str) -> dict[str, Any] | None:
    if not isinstance(it, dict):
        return None
    if it.get("ad_id"):
        return None
    full_url = _to_https(it.get("url") or it.get("url_mid") or "")
    if not full_url:
        return None
    thumb_url = _to_https(it.get("img_1024_768") or it.get("img_1280_800") or it.get("url_thumb") or full_url)
    utag = str(it.get("utag") or "").strip()
    tag_clean = " · ".join([x for x in utag.split() if x][:3]) if utag else cat_name
    res = str(it.get("resolution") or "HD").strip()
    return {
        "id": f"360-{it.get('id') or abs(hash(full_url)) % 10**9}",
        "title": tag_clean or cat_name,
        "subtitle": f"{cat_name} · {res}",
        "source": "360",
        "category": cat_name,
        "resolution": res,
        "thumb": thumb_url,
        "url": full_url,
        "date": str(it.get("create_time") or "")[:10],
    }


def _fetch_360_category(cid: str, start: int = 0, count: int = 24) -> list[dict[str, Any]]:
    cat_name = next((c["name"] for c in CATEGORIES if c["id"] == cid), "精选壁纸")
    if cid == "hot":
        url = f"http://wallpaper.apc.360.cn/index.php?c=WallPaper&a=getAppsByOrder&order=create_time&start={start}&count={count}&from=360chrome"
    else:
        url = f"http://wallpaper.apc.360.cn/index.php?c=WallPaper&a=getAppsByCategory&cid={urllib.parse.quote(cid)}&start={start}&count={count}&from=360chrome"
    data = _http_json(url, timeout=8.0)
    out: list[dict[str, Any]] = []
    for raw in data.get("data") or []:
        norm = _normalize_360_item(raw, cat_name)
        if norm:
            out.append(norm)
    return out


class WallpaperStore:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._cache: dict[str, tuple[float, list[dict[str, Any]]]] = {}
        self._recent_random: list[str] = []

    def _get_cached(self, key: str, ttl: float, loader) -> list[dict[str, Any]]:
        now = time.time()
        with self._lock:
            hit = self._cache.get(key)
            if hit and (now - hit[0]) < ttl and hit[1]:
                return list(hit[1])
        items = loader()
        if items:
            with self._lock:
                self._cache[key] = (now, items)
                if len(self._cache) > 64:
                    oldest = sorted(self._cache.items(), key=lambda kv: kv[1][0])[:16]
                    for k, _ in oldest:
                        self._cache.pop(k, None)
        return items

    def list_wallpapers(self, cid: str = "36", page: int = 1, count: int = 24, q: str = "") -> dict[str, Any]:
        cid = cid if cid in VALID_CIDS else "36"
        page = max(1, min(20, int(page or 1)))
        count = max(6, min(36, int(count or 24)))
        query = (q or "").strip().lower()

        if query:
            pool: list[dict[str, Any]] = []
            try:
                pool.extend(self._get_cached("bing", 3600, _fetch_bing_archive))
            except Exception:
                pass
            for scid in ("36", "9", "26", "10", "5", "15", "12", "14"):
                try:
                    pool.extend(self._get_cached(f"360:{scid}:0:36", 1800, lambda c=scid: _fetch_360_category(c, 0, 36)))
                except Exception:
                    continue
            matched = [
                it for it in pool
                if query in it["title"].lower() or query in it["subtitle"].lower() or query in it["category"].lower()
            ]
            seen: set[str] = set()
            uniq: list[dict[str, Any]] = []
            for it in matched:
                if it["url"] not in seen:
                    seen.add(it["url"])
                    uniq.append(it)
            start = (page - 1) * count
            slice_items = uniq[start:start + count]
            return {
                "cid": cid,
                "query": query,
                "page": page,
                "hasMore": (start + count) < len(uniq),
                "total": len(uniq),
                "categories": CATEGORIES,
                "items": slice_items,
            }

        if cid == "bing":
            items = self._get_cached("bing", 3600, _fetch_bing_archive)
            return {
                "cid": "bing",
                "query": "",
                "page": 1,
                "hasMore": False,
                "total": len(items),
                "categories": CATEGORIES,
                "items": items,
            }

        start = (page - 1) * count
        items = self._get_cached(f"360:{cid}:{start}:{count}", 900, lambda: _fetch_360_category(cid, start, count))
        return {
            "cid": cid,
            "query": "",
            "page": page,
            "hasMore": len(items) >= count and page < 20,
            "total": len(items),
            "categories": CATEGORIES,
            "items": items,
        }

    def random_wallpaper(self, cid: str = "all") -> dict[str, Any]:
        pool: list[dict[str, Any]] = []
        if cid in ("all", "bing"):
            try:
                pool.extend(self._get_cached("bing", 3600, _fetch_bing_archive))
            except Exception:
                pass
        cids_to_pull = ["36", "9", "10", "26"] if cid == "all" else ([cid] if cid in VALID_CIDS and cid != "bing" else ["36"])
        for scid in cids_to_pull:
            try:
                pool.extend(self._get_cached(f"360:{scid}:0:36", 1800, lambda c=scid: _fetch_360_category(c, 0, 36)))
            except Exception:
                continue
        if not pool:
            raise RuntimeError("暂时无法拉取壁纸源，请稍后重试")
        with self._lock:
            fresh = [it for it in pool if it["id"] not in self._recent_random]
            pick = random.choice(fresh or pool)
            self._recent_random.append(pick["id"])
            if len(self._recent_random) > 30:
                self._recent_random = self._recent_random[-30:]
        return {"item": pick, "poolSize": len(pool)}


wallpaper_store = WallpaperStore()
