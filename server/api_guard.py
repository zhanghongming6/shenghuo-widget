#!/usr/bin/env python3
"""
API Access Guard for 生活晴雨表 (/oil/api/*)
Zero third-party dependencies (Python 3.11 stdlib only).

Multi-layer defense against copied sites & unauthorized API leeching:
1. No wildcard CORS (Access-Control-Allow-Origin is never '*' on /oil/api/).
2. Strict Same-Origin verification on Origin, Referer, and Sec-Fetch-Site against allowlisted hosts.
3. Short-lived (2h) HttpOnly + SameSite=Strict signed session cookie bound to client IP prefix + UA hash.
4. Per-request HMAC-SHA256 signature (X-Hub-Token + X-Hub-Ts + X-Hub-Sig) with ±120s anti-replay window.
5. Per-IP sliding-window rate limits for session minting & API calls.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import http.cookies
import logging
import os
import secrets
import threading
import time
import urllib.parse
from collections import deque
from pathlib import Path
from typing import Any

log = logging.getLogger("oil-price")

BASE_DIR = Path(__file__).resolve().parent
SECRET_PATH = Path(os.environ.get("OIL_GUARD_SECRET", str(BASE_DIR / ".api_guard_secret")))

# Allowlisted production hosts (IP + pending domain)
ALLOWED_HOSTS = frozenset({
    "47.104.172.244",
    "cyagent.bond",
    "www.cyagent.bond",
})

SESSION_COOKIE_NAME = "lh_sid"
SESSION_TTL_SEC = 7200          # 2 hours (frontend auto-refreshes transparently)
TIMESTAMP_SKEW_SEC = 180        # ±3 minutes clock drift tolerance
SESSION_RATE_LIMIT = 20         # max 20 session handshakes / 60s per IP
API_RATE_LIMIT = 180            # max 180 API requests / 60s per IP


def _load_or_create_secret() -> bytes:
    try:
        if SECRET_PATH.exists():
            raw = SECRET_PATH.read_text(encoding="utf-8").strip()
            if len(raw) >= 64:
                return bytes.fromhex(raw)
    except Exception as exc:
        log.warning("Failed reading API guard secret: %s", exc)

    key = secrets.token_bytes(32)
    try:
        SECRET_PATH.write_text(key.hex(), encoding="utf-8")
        try:
            os.chmod(SECRET_PATH, 0o600)
        except OSError:
            pass
    except Exception as exc:
        log.warning("Failed persisting API guard secret: %s", exc)
    return key


def _b64u_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64u_decode(text: str) -> bytes:
    pad = "=" * ((4 - len(text) % 4) % 4)
    return base64.urlsafe_b64decode((text + pad).encode("ascii"))


def _ip_bucket(ip: str) -> str:
    """Bind session to /24 (IPv4) or /64 (IPv6) so mobile NAT/cell hops don't break active sessions."""
    s = (ip or "").strip()
    if "." in s:
        parts = s.split(".")
        if len(parts) == 4:
            return ".".join(parts[:3])
    if ":" in s:
        parts = s.split(":")
        return ":".join(parts[:4])
    return s or "unknown"


def _ua_fingerprint(ua: str) -> str:
    return hashlib.sha256((ua or "").strip().encode("utf-8")).hexdigest()[:12]


def _extract_host(url_str: str) -> tuple[str, str]:
    """Return (lowercase_hostname, path) from Origin or Referer URL."""
    try:
        u = urllib.parse.urlparse(url_str.strip())
        if u.scheme not in ("http", "https"):
            return "", ""
        host = (u.hostname or "").lower()
        return host, u.path or ""
    except Exception:
        return "", ""


class ApiGuard:
    def __init__(self) -> None:
        self._secret = _load_or_create_secret()
        self._lock = threading.Lock()
        self._session_hits: dict[str, deque[float]] = {}
        self._api_hits: dict[str, deque[float]] = {}

    def _rate_ok(self, buckets: dict[str, deque[float]], ip: str, limit: int, window: float = 60.0) -> bool:
        now = time.time()
        key = (ip or "unknown").strip()[:64]
        with self._lock:
            q = buckets.setdefault(key, deque())
            while q and now - q[0] > window:
                q.popleft()
            if len(q) >= limit:
                return False
            q.append(now)
            if len(buckets) > 4000:
                # Lightweight stale bucket cleanup
                stale = [k for k, dq in buckets.items() if not dq or (now - dq[-1]) > window * 2]
                for k in stale[:1000]:
                    buckets.pop(k, None)
        return True

    def _derive_client_key(self, token: str) -> str:
        """Per-session HMAC signing key delivered to the legitimate page during handshake."""
        mac = hmac.new(self._secret, f"client_key:{token}".encode("utf-8"), hashlib.sha256).digest()
        return mac.hex()[:32]

    def _sign_cookie_payload(self, payload_str: str) -> str:
        mac = hmac.new(self._secret, f"cookie:{payload_str}".encode("utf-8"), hashlib.sha256).digest()
        return _b64u_encode(mac[:20])

    def _check_origin_headers(self, headers: Any, require_oil_referer: bool = True) -> tuple[bool, str]:
        origin = (headers.get("Origin") or "").strip()
        referer = (headers.get("Referer") or "").strip()
        sfs = (headers.get("Sec-Fetch-Site") or "").strip().lower()

        # 1. Cross-site Fetch Metadata is an instant reject
        if sfs and sfs not in ("same-origin",):
            return False, "访问受限：禁止跨站或直接调用本站接口"

        # 2. If Origin is present, it must match our allowlisted host
        if origin:
            ohost, _ = _extract_host(origin)
            if ohost not in ALLOWED_HOSTS:
                return False, "访问受限：来源域名未授权"

        # 3. Referer validation (must belong to our host + /oil path)
        if referer:
            rhost, rpath = _extract_host(referer)
            if rhost not in ALLOWED_HOSTS:
                return False, "访问受限：引用来源未授权"
            if require_oil_referer and not (rpath == "/oil" or rpath.startswith("/oil/")):
                return False, "访问受限：仅允许生活晴雨表页面调用"
        elif require_oil_referer and sfs != "same-origin":
            # Neither valid same-origin Sec-Fetch-Site nor valid /oil/ Referer -> likely curl/script/copied file://
            return False, "访问受限：仅允许本站页面正常访问"

        return True, ""

    def issue_session(self, headers: Any, client_ip: str) -> tuple[int, dict[str, Any], str | None]:
        """
        Handle GET /api/session handshake from the legitimate /oil/ frontend.
        Returns (http_status, json_body, set_cookie_header_or_None).
        """
        if not self._rate_ok(self._session_hits, client_ip, SESSION_RATE_LIMIT):
            return 429, {"ok": False, "error": "会话请求过于频繁，请稍后再试"}, None

        # Require custom boot header so cross-site simple requests / HTML tags cannot mint sessions
        if (headers.get("X-Hub-Boot") or "").strip() != "1":
            return 403, {"ok": False, "error": "访问受限：缺少合法页面标识"}, None

        ok, err = self._check_origin_headers(headers, require_oil_referer=True)
        if not ok:
            return 403, {"ok": False, "error": err}, None

        now = int(time.time())
        ip_b = _ip_bucket(client_ip)
        ua_fp = _ua_fingerprint(headers.get("User-Agent") or "")

        # Reuse valid existing HttpOnly session cookie across sibling tabs/Electron windows
        # so opening a second window never invalidates the first window's X-Hub-Token.
        if (headers.get("X-Hub-Refresh") or "").strip() != "1":
            raw_cookie = headers.get("Cookie") or ""
            jar = http.cookies.SimpleCookie()
            try:
                jar.load(raw_cookie)
            except Exception:
                pass
            morsel = jar.get(SESSION_COOKIE_NAME)
            if morsel and "." in morsel.value:
                p_b64_old, sig_old = morsel.value.rsplit(".", 1)
                if hmac.compare_digest(sig_old, self._sign_cookie_payload(p_b64_old)):
                    try:
                        dec = _b64u_decode(p_b64_old).decode("utf-8")
                        c_token, c_exp_s, c_ip_b, c_ua_fp = dec.split("|", 3)
                        c_exp = int(c_exp_s)
                        rem = c_exp - now
                        if rem > 600 and c_ip_b == ip_b and c_ua_fp == ua_fp:
                            return 200, {
                                "ok": True,
                                "token": c_token,
                                "key": self._derive_client_key(c_token),
                                "serverTs": now,
                                "expiresIn": rem,
                            }, None
                    except Exception:
                        pass

        exp = now + SESSION_TTL_SEC
        token = secrets.token_hex(16)

        # Cookie value format: base64url(token|exp|ip_bucket|ua_fp).sig
        raw_payload = f"{token}|{exp}|{ip_b}|{ua_fp}"
        p_b64 = _b64u_encode(raw_payload.encode("utf-8"))
        sig = self._sign_cookie_payload(p_b64)
        cookie_val = f"{p_b64}.{sig}"

        is_https = (headers.get("X-Forwarded-Proto") or "").strip().lower() == "https"
        cookie_parts = [
            f"{SESSION_COOKIE_NAME}={cookie_val}",
            "Path=/oil/api",
            f"Max-Age={SESSION_TTL_SEC}",
            "HttpOnly",
            "SameSite=Strict",
        ]
        if is_https:
            cookie_parts.append("Secure")
        set_cookie = "; ".join(cookie_parts)

        client_key = self._derive_client_key(token)
        return 200, {
            "ok": True,
            "token": token,
            "key": client_key,
            "serverTs": now,
            "expiresIn": SESSION_TTL_SEC,
        }, set_cookie

    def verify_request(
        self,
        method: str,
        norm_path: str,
        headers: Any,
        client_ip: str,
    ) -> tuple[bool, int, dict[str, Any]]:
        """
        Verify every protected /api/* request:
        1. Per-IP rate limit
        2. Same-origin Origin / Referer / Sec-Fetch-Site check
        3. Valid HttpOnly SameSite=Strict signed session cookie bound to IP bucket + UA
        4. Matching X-Hub-Token, fresh X-Hub-Ts, and valid HMAC-SHA256 X-Hub-Sig
        """
        if not self._rate_ok(self._api_hits, client_ip, API_RATE_LIMIT):
            return False, 429, {"ok": False, "error": "接口访问频率过高，请稍后再试"}

        ok, err = self._check_origin_headers(headers, require_oil_referer=True)
        if not ok:
            return False, 403, {"ok": False, "error": err}

        # Parse HttpOnly session cookie
        raw_cookie = headers.get("Cookie") or ""
        jar = http.cookies.SimpleCookie()
        try:
            jar.load(raw_cookie)
        except Exception:
            pass
        morsel = jar.get(SESSION_COOKIE_NAME)
        if not morsel or "." not in morsel.value:
            return False, 401, {"ok": False, "code": "SESSION_EXPIRED", "error": "页面会话已失效，请刷新页面"}

        p_b64, sig = morsel.value.rsplit(".", 1)
        expected_sig = self._sign_cookie_payload(p_b64)
        if not hmac.compare_digest(sig, expected_sig):
            return False, 403, {"ok": False, "error": "访问受限：无效会话签名"}

        try:
            decoded = _b64u_decode(p_b64).decode("utf-8")
            c_token, c_exp_s, c_ip_b, c_ua_fp = decoded.split("|", 3)
            c_exp = int(c_exp_s)
        except Exception:
            return False, 403, {"ok": False, "error": "访问受限：会话格式无效"}

        now = int(time.time())
        if now > c_exp:
            return False, 401, {"ok": False, "code": "SESSION_EXPIRED", "error": "页面会话已过期，正在自动续期"}

        # Check IP bucket & UA binding
        if c_ip_b != _ip_bucket(client_ip) or c_ua_fp != _ua_fingerprint(headers.get("User-Agent") or ""):
            return False, 401, {"ok": False, "code": "SESSION_EXPIRED", "error": "网络环境变化，正在重新验证"}

        # Check custom request headers & per-request HMAC-SHA256 signature
        req_token = (headers.get("X-Hub-Token") or "").strip()
        req_ts_s = (headers.get("X-Hub-Ts") or "").strip()
        req_sig = (headers.get("X-Hub-Sig") or "").strip().lower()

        if not req_token or not hmac.compare_digest(req_token, c_token):
            return False, 403, {"ok": False, "code": "TOKEN_MISMATCH", "error": "访问受限：请求令牌不匹配"}

        try:
            req_ts = int(req_ts_s)
        except ValueError:
            return False, 403, {"ok": False, "error": "访问受限：缺少有效时间戳"}

        if abs(now - req_ts) > TIMESTAMP_SKEW_SEC:
            return False, 401, {"ok": False, "code": "SESSION_EXPIRED", "error": "请求时间已过期，正在自动校时"}

        client_key = self._derive_client_key(c_token)
        msg = f"{method.upper()}\n{norm_path}\n{req_ts}\n{c_token}".encode("utf-8")
        expected_req_sig = hmac.new(client_key.encode("utf-8"), msg, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(req_sig, expected_req_sig):
            return False, 403, {"ok": False, "error": "访问受限：接口签名校验未通过"}

        return True, 200, {}


api_guard = ApiGuard()
