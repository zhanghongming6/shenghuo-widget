#!/usr/bin/env python3
"""
Cloud Vault Sync Module (Python 3.11 stdlib only: sqlite3 + pbkdf2_hmac)

Provides passphrase-isolated persistent cloud storage for personal dashboard data:
- Workday config (salary, payday, shift hours)
- Markdown memos
- Fund watchlist, holding amounts, cumulative P/L & notes
- Theme & oil preferences

Security guarantees:
- Plaintext passphrase is NEVER stored on disk or logged.
- Vault key is derived via PBKDF2-HMAC-SHA256 (120,000 iterations) + server pepper (chmod 600).
- Passphrase is sent only via POST JSON body (never URL query string).
- Strict key allowlist & 512 KB payload limit.
- Sliding-window per-IP rate limiting + anti-enumeration probe throttle.
- Optimistic version locking (409 conflict detection) + automatic 5-revision history table.
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
import secrets
import sqlite3
import threading
import time
from collections import deque
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

log = logging.getLogger("oil-server")

TZ_CN = timezone(timedelta(hours=8))

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = Path(os.environ.get("OIL_VAULT_DB", str(BASE_DIR / "user_vault.db")))
PEPPER_PATH = Path(os.environ.get("OIL_VAULT_PEPPER", str(BASE_DIR / ".vault_pepper")))

MAX_PAYLOAD_BYTES = 512 * 1024  # 512 KB max per vault
MIN_PASSPHRASE_LEN = 6
MAX_PASSPHRASE_LEN = 64
HISTORY_KEEP = 5

ALLOWED_STORAGE_KEYS = frozenset({
    "life_hub_work_cfg_v1",
    "life_hub_memos_v1",
    "life_hub_funds_watchlist_v1",
    "life_hub_theme_v1",
    "life_hub_widget_cfg_v1",
    "life_hub_days_matter_v1",
    "life_hub_days_cats_v1",
    "life_hub_days_pref_v1",
    "life_hub_scratch_stats_v1",
    "life_hub_lottery_picks_v1", "life_hub_lottery_tickets_v1",
    "life_hub_alarms_v1",
    "oil_app_city_v1",
    "oil_app_grade_v1",
    "oil_app_brand_v1",
    "oil_app_custom_discounts_v1",
    "oil_app_tank_size_v1",
    "oil_app_mpg_v1",
})


def now_cn_str() -> str:
    return datetime.now(TZ_CN).strftime("%Y-%m-%d %H:%M:%S")


def _load_or_create_pepper() -> bytes:
    """Load or generate a persistent 32-byte server pepper (chmod 600)."""
    try:
        if PEPPER_PATH.exists():
            raw = PEPPER_PATH.read_text(encoding="utf-8").strip()
            if len(raw) >= 32:
                return bytes.fromhex(raw)
    except Exception as exc:
        log.warning("Failed reading vault pepper: %s", exc)

    pepper = secrets.token_bytes(32)
    try:
        PEPPER_PATH.write_text(pepper.hex(), encoding="utf-8")
        try:
            os.chmod(PEPPER_PATH, 0o600)
        except OSError:
            pass
    except Exception as exc:
        log.warning("Failed persisting vault pepper: %s", exc)
    return pepper


def _summarize_data(data: dict[str, Any]) -> dict[str, Any]:
    memos_raw = data.get("life_hub_memos_v1")
    memo_count = 0
    if isinstance(memos_raw, str):
        try:
            parsed = json.loads(memos_raw)
            if isinstance(parsed, list):
                memo_count = len(parsed)
        except Exception:
            pass
    elif isinstance(memos_raw, list):
        memo_count = len(memos_raw)

    funds_raw = data.get("life_hub_funds_watchlist_v1")
    fund_count = 0
    if isinstance(funds_raw, str):
        try:
            parsed = json.loads(funds_raw)
            if isinstance(parsed, list):
                fund_count = len(parsed)
        except Exception:
            pass
    elif isinstance(funds_raw, list):
        fund_count = len(funds_raw)

    days_raw = data.get("life_hub_days_matter_v1")
    days_count = 0
    if isinstance(days_raw, str):
        try:
            parsed = json.loads(days_raw)
            if isinstance(parsed, list):
                days_count = sum(1 for x in parsed if isinstance(x, dict) and not x.get("completed"))
        except Exception:
            pass
    elif isinstance(days_raw, list):
        days_count = sum(1 for x in days_raw if isinstance(x, dict) and not x.get("completed"))

    return {
        "memoCount": memo_count,
        "fundCount": fund_count,
        "daysCount": days_count,
        "hasWorkCfg": bool(data.get("life_hub_work_cfg_v1")),
        "keyCount": len(data),
    }


def _sanitize_data(raw_data: Any) -> dict[str, str]:
    """Validate and keep only allowlisted stringified localStorage entries."""
    if not isinstance(raw_data, dict):
        raise ValueError("数据格式无效，必须为对象")
    cleaned: dict[str, str] = {}
    for k, v in raw_data.items():
        if k not in ALLOWED_STORAGE_KEYS:
            continue
        if v is None:
            continue
        if isinstance(v, str):
            cleaned[k] = v
        else:
            cleaned[k] = json.dumps(v, ensure_ascii=False)
    return cleaned


class CloudSyncStore:
    def __init__(self, db_path: Path = DB_PATH) -> None:
        self._db_path = db_path
        self._pepper = _load_or_create_pepper()
        self._lock = threading.Lock()
        # Rate-limit buckets keyed by client IP
        self._req_hits: dict[str, deque[float]] = {}
        self._miss_hits: dict[str, deque[float]] = {}
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self._db_path), timeout=10.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA synchronous=NORMAL;")
        return conn

    def _init_db(self) -> None:
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        with self._lock:
            conn = self._connect()
            try:
                conn.executescript(
                    """
                    CREATE TABLE IF NOT EXISTS vaults (
                        vault_id TEXT PRIMARY KEY,
                        payload_json TEXT NOT NULL,
                        version INTEGER NOT NULL DEFAULT 1,
                        updated_at TEXT NOT NULL,
                        created_at TEXT NOT NULL,
                        payload_bytes INTEGER NOT NULL DEFAULT 0
                    );
                    CREATE TABLE IF NOT EXISTS vault_history (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        vault_id TEXT NOT NULL,
                        version INTEGER NOT NULL,
                        payload_json TEXT NOT NULL,
                        updated_at TEXT NOT NULL
                    );
                    CREATE INDEX IF NOT EXISTS idx_vault_history_vid
                        ON vault_history(vault_id, version DESC);
                    """
                )
                conn.commit()
            finally:
                conn.close()
        try:
            os.chmod(self._db_path, 0o600)
        except OSError:
            pass

    def _check_rate_limit(self, client_ip: str, is_miss_check: bool = False) -> tuple[bool, str]:
        now = time.time()
        ip = (client_ip or "unknown").strip()[:64]
        with self._lock:
            # General limit: 30 req / 60s
            q = self._req_hits.setdefault(ip, deque())
            while q and now - q[0] > 60.0:
                q.popleft()
            if len(q) >= 30:
                return False, "同步请求过于频繁，请 1 分钟后再试"
            if not is_miss_check:
                q.append(now)

            # Anti-probe limit: max 10 non-existent vault lookups per 5 minutes
            mq = self._miss_hits.setdefault(ip, deque())
            while mq and now - mq[0] > 300.0:
                mq.popleft()
            if len(mq) >= 10:
                return False, "口令尝试次数过多，请 5 分钟后再试"
        return True, ""

    def _record_miss(self, client_ip: str) -> None:
        now = time.time()
        ip = (client_ip or "unknown").strip()[:64]
        with self._lock:
            mq = self._miss_hits.setdefault(ip, deque())
            mq.append(now)

    def _validate_passphrase(self, passphrase: Any) -> str:
        if not isinstance(passphrase, str):
            raise ValueError("请输入同步口令")
        p = passphrase.strip()
        if len(p) < MIN_PASSPHRASE_LEN:
            raise ValueError(f"同步口令至少需要 {MIN_PASSPHRASE_LEN} 位字符，建议包含字母和数字")
        if len(p) > MAX_PASSPHRASE_LEN:
            raise ValueError(f"同步口令长度不能超过 {MAX_PASSPHRASE_LEN} 位")
        return p

    def _derive_vault_id(self, passphrase: str) -> str:
        dk = hashlib.pbkdf2_hmac(
            "sha256",
            passphrase.encode("utf-8"),
            self._pepper,
            120_000,
            dklen=32,
        )
        return dk.hex()

    def pull(self, passphrase: Any, client_ip: str = "") -> tuple[int, dict[str, Any]]:
        ok, err = self._check_rate_limit(client_ip)
        if not ok:
            return 429, {"ok": False, "error": err}

        try:
            p = self._validate_passphrase(passphrase)
        except ValueError as exc:
            return 400, {"ok": False, "error": str(exc)}

        vault_id = self._derive_vault_id(p)

        with self._lock:
            conn = self._connect()
            try:
                row = conn.execute(
                    "SELECT payload_json, version, updated_at, created_at, payload_bytes "
                    "FROM vaults WHERE vault_id = ?",
                    (vault_id,),
                ).fetchone()
            finally:
                conn.close()

        if not row:
            self._record_miss(client_ip)
            return 200, {
                "ok": True,
                "exists": False,
                "version": 0,
                "updatedAt": "",
                "data": {},
                "summary": {"memoCount": 0, "fundCount": 0, "hasWorkCfg": False, "keyCount": 0},
            }

        try:
            data = json.loads(row["payload_json"])
            if not isinstance(data, dict):
                data = {}
        except Exception:
            data = {}

        return 200, {
            "ok": True,
            "exists": True,
            "version": int(row["version"]),
            "updatedAt": row["updated_at"],
            "createdAt": row["created_at"],
            "bytes": int(row["payload_bytes"]),
            "data": data,
            "summary": _summarize_data(data),
        }

    def push(
        self,
        passphrase: Any,
        raw_data: Any,
        base_version: Any = None,
        force: bool = False,
        client_ip: str = "",
    ) -> tuple[int, dict[str, Any]]:
        ok, err = self._check_rate_limit(client_ip)
        if not ok:
            return 429, {"ok": False, "error": err}

        try:
            p = self._validate_passphrase(passphrase)
            data = _sanitize_data(raw_data)
        except ValueError as exc:
            return 400, {"ok": False, "error": str(exc)}

        payload_json = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
        payload_bytes = len(payload_json.encode("utf-8"))
        if payload_bytes > MAX_PAYLOAD_BYTES:
            return 413, {
                "ok": False,
                "error": f"数据体积超出限制（最大 {MAX_PAYLOAD_BYTES // 1024} KB）",
            }

        vault_id = self._derive_vault_id(p)
        ts = now_cn_str()

        base_ver_int: int | None = None
        if base_version is not None and base_version != "":
            try:
                base_ver_int = int(base_version)
            except (TypeError, ValueError):
                base_ver_int = None

        with self._lock:
            conn = self._connect()
            try:
                row = conn.execute(
                    "SELECT payload_json, version, updated_at FROM vaults WHERE vault_id = ?",
                    (vault_id,),
                ).fetchone()

                if row:
                    cur_ver = int(row["version"])
                    tickets = "life_hub_lottery_tickets_v1"
                    previous = json.loads(row["payload_json"])
                    # Older widget and calendar clients force-push whole snapshots.
                    stale_tickets = (tickets in data and tickets in previous
                                     and data[tickets] != previous[tickets]
                                     and base_ver_int != cur_ver)
                    if stale_tickets or (not force and base_ver_int is not None and cur_ver > base_ver_int):
                        server_data = previous
                        return 409, {
                            "ok": False,
                            "conflict": True,
                            "error": "云端有其他设备更新的新版本，请选择合并方式",
                            "serverVersion": cur_ver,
                            "serverUpdatedAt": row["updated_at"],
                            "serverData": server_data,
                            "serverSummary": _summarize_data(server_data),
                        }

                    # A pre-ledger client cannot distinguish an absent field from a deletion.
                    # An explicit empty list from a current client is a real deletion.
                    if tickets in previous and tickets not in data:
                        data[tickets] = previous[tickets]
                        payload_json = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
                        payload_bytes = len(payload_json.encode("utf-8"))
                        if payload_bytes > MAX_PAYLOAD_BYTES:
                            return 413, {"ok": False, "error": "同步容量不足，请先导出备份"}

                    # Save previous version into rolling history
                    conn.execute(
                        "INSERT INTO vault_history(vault_id, version, payload_json, updated_at) "
                        "VALUES (?, ?, ?, ?)",
                        (vault_id, cur_ver, row["payload_json"], row["updated_at"]),
                    )
                    conn.execute(
                        """
                        DELETE FROM vault_history
                        WHERE vault_id = ? AND id NOT IN (
                            SELECT id FROM vault_history
                            WHERE vault_id = ?
                            ORDER BY version DESC, id DESC
                            LIMIT ?
                        )
                        """,
                        (vault_id, vault_id, HISTORY_KEEP),
                    )
                    new_ver = cur_ver + 1
                    conn.execute(
                        "UPDATE vaults SET payload_json = ?, version = ?, updated_at = ?, payload_bytes = ? "
                        "WHERE vault_id = ?",
                        (payload_json, new_ver, ts, payload_bytes, vault_id),
                    )
                else:
                    new_ver = 1
                    conn.execute(
                        "INSERT INTO vaults(vault_id, payload_json, version, updated_at, created_at, payload_bytes) "
                        "VALUES (?, ?, ?, ?, ?, ?)",
                        (vault_id, payload_json, new_ver, ts, ts, payload_bytes),
                    )

                conn.commit()
            finally:
                conn.close()

        return 200, {
            "ok": True,
            "version": new_ver,
            "updatedAt": ts,
            "bytes": payload_bytes,
            "summary": _summarize_data(data),
        }

    def history(self, passphrase: Any, client_ip: str = "") -> tuple[int, dict[str, Any]]:
        ok, err = self._check_rate_limit(client_ip)
        if not ok:
            return 429, {"ok": False, "error": err}

        try:
            p = self._validate_passphrase(passphrase)
        except ValueError as exc:
            return 400, {"ok": False, "error": str(exc)}

        vault_id = self._derive_vault_id(p)
        with self._lock:
            conn = self._connect()
            try:
                rows = conn.execute(
                    "SELECT version, updated_at, payload_json FROM vault_history "
                    "WHERE vault_id = ? ORDER BY version DESC LIMIT ?",
                    (vault_id, HISTORY_KEEP),
                ).fetchall()
            finally:
                conn.close()

        items = []
        for r in rows:
            try:
                d = json.loads(r["payload_json"])
            except Exception:
                d = {}
            items.append({
                "version": int(r["version"]),
                "updatedAt": r["updated_at"],
                "summary": _summarize_data(d),
            })
        return 200, {"ok": True, "items": items}
