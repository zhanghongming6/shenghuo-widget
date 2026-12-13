(() => {
  "use strict";

  // Pure-JS SHA-256 + HMAC-SHA256 (works identically on both HTTP IP and HTTPS domain)
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  function utf8Bytes(str) {
    if (typeof TextEncoder !== "undefined") {
      return new TextEncoder().encode(str);
    }
    const enc = unescape(encodeURIComponent(str));
    const out = new Uint8Array(enc.length);
    for (let i = 0; i < enc.length; i++) out[i] = enc.charCodeAt(i);
    return out;
  }

  function sha256Bytes(bytes) {
    const len = bytes.length;
    const bitLenHi = Math.floor((len * 8) / 0x100000000);
    const bitLenLo = (len * 8) >>> 0;
    const paddedLen = (((len + 9) + 63) & ~63);
    const buf = new Uint8Array(paddedLen);
    buf.set(bytes);
    buf[len] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(paddedLen - 8, bitLenHi, false);
    dv.setUint32(paddedLen - 4, bitLenLo, false);

    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    const w = new Uint32Array(64);

    for (let off = 0; off < paddedLen; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
        const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }

      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;

        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }

      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }

    const out = new Uint8Array(32);
    const odv = new DataView(out.buffer);
    odv.setUint32(0, h0, false); odv.setUint32(4, h1, false);
    odv.setUint32(8, h2, false); odv.setUint32(12, h3, false);
    odv.setUint32(16, h4, false); odv.setUint32(20, h5, false);
    odv.setUint32(24, h6, false); odv.setUint32(28, h7, false);
    return out;
  }

  function hmacSha256Hex(keyStr, msgStr) {
    let keyBytes = utf8Bytes(keyStr);
    if (keyBytes.length > 64) keyBytes = sha256Bytes(keyBytes);
    const ipad = new Uint8Array(64);
    const opad = new Uint8Array(64);
    ipad.fill(0x36);
    opad.fill(0x5c);
    for (let i = 0; i < keyBytes.length; i++) {
      ipad[i] ^= keyBytes[i];
      opad[i] ^= keyBytes[i];
    }
    const msgBytes = utf8Bytes(msgStr);
    const inner = new Uint8Array(64 + msgBytes.length);
    inner.set(ipad, 0);
    inner.set(msgBytes, 64);
    const innerHash = sha256Bytes(inner);

    const outer = new Uint8Array(64 + 32);
    outer.set(opad, 0);
    outer.set(innerHash, 64);
    const finalHash = sha256Bytes(outer);

    let hex = "";
    for (let i = 0; i < finalHash.length; i++) {
      hex += finalHash[i].toString(16).padStart(2, "0");
    }
    return hex;
  }

  // Expose minimal self-test hook only when running outside browser (Node check)
  if (typeof window === "undefined") {
    if (typeof module !== "undefined") module.exports = { hmacSha256Hex };
    return;
  }

  const SESS_STORAGE_KEY = "life_hub_api_sess_v1";
  const nativeFetch = window.fetch.bind(window);
  const state = {
    token: "",
    key: "",
    clockOffset: 0,
    expiresAt: 0,
    updatedAt: 0,
    inflight: null,
  };

  function readSharedSession() {
    try {
      const raw = localStorage.getItem(SESS_STORAGE_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      const now = Math.floor(Date.now() / 1000);
      if (obj && obj.token && obj.key && Number(obj.expiresAt) > now + 90) {
        return {
          token: String(obj.token),
          key: String(obj.key),
          clockOffset: Number(obj.clockOffset) || 0,
          expiresAt: Number(obj.expiresAt) || 0,
          updatedAt: Number(obj.updatedAt) || 0,
        };
      }
    } catch {}
    return null;
  }

  function applySessionObj(obj) {
    if (!obj || !obj.token || !obj.key) return false;
    state.token = obj.token;
    state.key = obj.key;
    state.clockOffset = Number(obj.clockOffset) || 0;
    state.expiresAt = Number(obj.expiresAt) || 0;
    state.updatedAt = Number(obj.updatedAt) || Date.now();
    return true;
  }

  function writeSharedSession() {
    try {
      localStorage.setItem(SESS_STORAGE_KEY, JSON.stringify({
        token: state.token,
        key: state.key,
        clockOffset: state.clockOffset,
        expiresAt: state.expiresAt,
        updatedAt: state.updatedAt,
      }));
    } catch {}
  }

  // Hydrate immediately & keep all sibling windows (top widget, calendar widget, main tab) in lockstep
  const bootShared = readSharedSession();
  if (bootShared) applySessionObj(bootShared);
  window.addEventListener("storage", (e) => {
    if (e.key !== SESS_STORAGE_KEY) return;
    const shared = readSharedSession();
    if (shared && shared.updatedAt >= state.updatedAt) {
      applySessionObj(shared);
    }
  });

  function normalizeApiPath(urlObj) {
    return urlObj.pathname.replace(/^\/oil(?=\/api\/)/, "").replace(/\/+$/, "");
  }

  function isProtectedApiUrl(urlObj) {
    if (urlObj.origin !== window.location.origin) return false;
    const p = normalizeApiPath(urlObj);
    return p.startsWith("/api/") && p !== "/api/session";
  }

  async function ensureSession(force = false) {
    const now = Math.floor(Date.now() / 1000);
    if (!force) {
      // Check if another window (e.g. sibling desktop widget) updated the shared session cookie
      const shared = readSharedSession();
      if (shared && shared.updatedAt > state.updatedAt) {
        applySessionObj(shared);
      }
      if (state.token && state.key && now < state.expiresAt - 90) {
        return { ...state };
      }
    }
    if (state.inflight) return state.inflight;

    state.inflight = (async () => {
      const hdrs = { "X-Hub-Boot": "1" };
      if (force) hdrs["X-Hub-Refresh"] = "1";
      const res = await nativeFetch("./api/session", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        headers: hdrs,
      });
      if (!res.ok) {
        throw new Error(`Session handshake failed: HTTP ${res.status}`);
      }
      const data = await res.json();
      if (!data.ok || !data.token || !data.key) {
        throw new Error("Invalid session payload");
      }
      const localNow = Math.floor(Date.now() / 1000);
      applySessionObj({
        token: data.token,
        key: data.key,
        clockOffset: Number(data.serverTs || localNow) - localNow,
        expiresAt: localNow + Number(data.expiresIn || 7200),
        updatedAt: Date.now(),
      });
      writeSharedSession();
      return { ...state };
    })();

    try {
      return await state.inflight;
    } finally {
      state.inflight = null;
    }
  }

  function buildSignedInit(urlObj, init, sess) {
    const method = ((init && init.method) || "GET").toUpperCase();
    const normPath = normalizeApiPath(urlObj);
    const ts = Math.floor(Date.now() / 1000) + sess.clockOffset;
    const sig = hmacSha256Hex(sess.key, `${method}\n${normPath}\n${ts}\n${sess.token}`);

    const headers = new Headers((init && init.headers) || undefined);
    headers.set("X-Hub-Token", sess.token);
    headers.set("X-Hub-Ts", String(ts));
    headers.set("X-Hub-Sig", sig);

    return Object.assign({}, init || {}, {
      credentials: "same-origin",
      headers,
    });
  }

  function isRecoverableAuthFailure(status, body) {
    if (status === 401) return true;
    if (status !== 403 || !body || typeof body !== "object") return false;
    const code = String(body.code || "");
    const err = String(body.error || "");
    return code === "TOKEN_MISMATCH" || code === "SESSION_EXPIRED"
      || /令牌|会话|签名|时间戳/.test(err);
  }

  window.fetch = async function guardedFetch(input, init) {
    let urlStr = "";
    if (typeof input === "string") {
      urlStr = input;
    } else if (input && typeof input.url === "string") {
      urlStr = input.url;
    } else {
      return nativeFetch(input, init);
    }

    let urlObj;
    try {
      urlObj = new URL(urlStr, window.location.href);
    } catch {
      return nativeFetch(input, init);
    }

    if (!isProtectedApiUrl(urlObj)) {
      return nativeFetch(input, init);
    }

    let sess = await ensureSession(false);
    let res = await nativeFetch(input, buildSignedInit(urlObj, init, sess));

    // Transparent recovery if session expired OR sibling window rotated the HttpOnly cookie
    if (res.status === 401 || res.status === 403) {
      const body = await res.clone().json().catch(() => ({}));
      if (isRecoverableAuthFailure(res.status, body)) {
        // Attempt 1: if sibling window already wrote a newer session token, reuse it first without rotating cookie again
        const shared = readSharedSession();
        if (shared && shared.token && shared.token !== sess.token) {
          applySessionObj(shared);
          sess = { ...state };
          res = await nativeFetch(input, buildSignedInit(urlObj, init, sess));
        }
        // Attempt 2: if still rejected, force a fresh handshake (with X-Hub-Refresh) and retry once
        if (res.status === 401 || res.status === 403) {
          const body2 = await res.clone().json().catch(() => ({}));
          if (isRecoverableAuthFailure(res.status, body2)) {
            const freshSess = await ensureSession(true);
            res = await nativeFetch(input, buildSignedInit(urlObj, init, freshSess));
          }
        }
      }
    }
    return res;
  };

  // Pre-warm session immediately on script load (reuses shared session when available)
  ensureSession(false).catch(() => { /* individual fetch will retry if needed */ });
})();
