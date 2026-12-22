"use strict";
/**
 * 噜噜桌宠 · 本地素材探测、清单解析与安全白名单读取
 * 严格遵守版权规范：不内置、不下载任何第三方角色素材；
 * 支持自动检测本机已安装的 LuluPet、手动选择目录，以及无素材时的几何占位降级。
 */
const fs = require("fs");
const path = require("path");
const os = require("os");

const MAX_CLIP_BYTES = 12 * 1024 * 1024; // 12 MB safety ceiling
const BUNDLED_ASSETS_DIR = path.join(__dirname, "assets");
const CANONICAL_ACTIONS = ["idle", "sleep", "quiet", "happy", "react", "wave", "fidget", "run"];
const CHARACTER_LABELS = {
  lulu: "噜噜",
  lumei: "噜妹",
  lulu_winter: "噜噜·冬日",
  lumei_winter: "噜妹·冬日",
  lulu_duo: "噜噜&噜妹",
};
const DEFAULT_MODES = {
  idle: "loop",
  sleep: "loop",
  run: "loop",
  quiet: "still",
  happy: "once",
  react: "once",
  wave: "once",
  fidget: "once",
};

function getCandidateDirs(env = process.env, homedir = os.homedir()) {
  const dirs = [
    "D:\\LuluPet",
    "C:\\LuluPet",
    "E:\\LuluPet",
    env.LOCALAPPDATA ? path.join(env.LOCALAPPDATA, "Programs", "LuluPet") : "",
    env.LOCALAPPDATA ? path.join(env.LOCALAPPDATA, "LuluPet") : "",
    env.ProgramFiles ? path.join(env.ProgramFiles, "LuluPet") : "",
    env["ProgramFiles(x86)"] ? path.join(env["ProgramFiles(x86)"], "LuluPet") : "",
    homedir ? path.join(homedir, "LuluPet") : "",
    homedir ? path.join(homedir, "Desktop", "LuluPet") : "",
  ];
  return Array.from(new Set(dirs.filter(Boolean)));
}

function isPathInside(parentDir, targetPath) {
  if (!parentDir || !targetPath) return false;
  const resolvedParent = path.resolve(parentDir);
  const resolvedTarget = path.resolve(targetPath);
  const rel = path.relative(resolvedParent, resolvedTarget);
  return Boolean(rel && !rel.startsWith("..") && !path.isAbsolute(rel));
}

function resolveAssetsDir(inputPath) {
  if (!inputPath || typeof inputPath !== "string") return null;
  const base = path.resolve(inputPath.trim());
  try {
    if (!fs.existsSync(base) || !fs.statSync(base).isDirectory()) return null;
  } catch {
    return null;
  }
  const subPaths = [
    "",
    path.join("resources", "web", "assets"),
    path.join("web", "assets"),
    "assets",
    "resources",
  ];
  for (const sub of subPaths) {
    const candidate = sub ? path.join(base, sub) : base;
    const manifestPath = path.join(candidate, "manifest.json");
    try {
      if (fs.existsSync(manifestPath) && fs.statSync(manifestPath).isFile()) {
        return { rootDir: base, assetsDir: candidate, manifestPath };
      }
    } catch {}
  }
  return null;
}

function mimeForExt(filePath) {
  const ext = path.extname(String(filePath || "")).toLowerCase();
  if (ext === ".webp") return "image/webp";
  if (ext === ".png") return "image/png";
  if (ext === ".gif") return "image/gif";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  return "";
}

function pickNamedClip(namedObj, patterns) {
  if (!namedObj || typeof namedObj !== "object") return "";
  const keys = Object.keys(namedObj);
  for (const re of patterns) {
    const hit = keys.find((k) => re.test(k) && typeof namedObj[k] === "string");
    if (hit) return namedObj[hit];
  }
  return "";
}

function normalizeClipMeta(clipId, raw, assetsDir, modeHint) {
  if (!raw || typeof raw !== "object" || typeof raw.file !== "string") return null;
  const relFile = raw.file.replace(/\\/g, "/").replace(/^\/+/, "");
  const absFile = path.resolve(assetsDir, relFile);
  if (!isPathInside(assetsDir, absFile)) return null;
  const mime = mimeForExt(absFile);
  if (!mime) return null;
  try {
    const st = fs.statSync(absFile);
    if (!st.isFile() || st.size <= 0 || st.size > MAX_CLIP_BYTES) return null;
  } catch {
    return null;
  }
  const frames = Math.max(1, Number(raw.frames) || (Array.isArray(raw.seq) ? raw.seq.length : 1));
  const cells = Math.max(1, Number(raw.cells) || frames);
  const cols = Math.max(1, Number(raw.cols) || cells);
  const w = Math.max(16, Number(raw.w) || 200);
  const h = Math.max(16, Number(raw.h) || 240);
  const seq = Array.isArray(raw.seq) && raw.seq.length
    ? raw.seq.map((n) => Math.max(0, Math.min(cells - 1, Number(n) || 0)))
    : Array.from({ length: frames }, (_, i) => i % cells);
  const delays = Array.isArray(raw.delays) && raw.delays.length
    ? raw.delays.map((s) => Math.max(0.05, Math.min(2.0, Number(s) || 0.1)))
    : Array.from({ length: seq.length }, () => 0.1);
  return {
    id: String(clipId),
    file: relFile,
    absFile,
    mime,
    frames: seq.length,
    cells,
    cols,
    w,
    h,
    seq,
    delays,
    mode: modeHint || "loop",
  };
}

function parseManifest(manifest, assetsDir, rootDir = assetsDir, opts = {}) {
  if (!manifest || typeof manifest !== "object") {
    return buildPlaceholderCatalog("清单格式无效");
  }
  const rawClips = manifest.clips && typeof manifest.clips === "object" ? manifest.clips : {};
  const modes = { ...DEFAULT_MODES, ...(manifest.modes && typeof manifest.modes === "object" ? manifest.modes : {}) };

  // Resolve requested character (lulu | lumei) and outfit
  let outfit = null;
  let resolvedChar = "lulu";
  const availableCharacters = [];
  if (manifest.characters && typeof manifest.characters === "object") {
    const charEntries = Object.entries(manifest.characters).filter(([, ch]) => ch && typeof ch === "object" && ch.outfits && typeof ch.outfits === "object");
    for (const [cid, ch] of charEntries) {
      availableCharacters.push({ id: cid, label: ch.label || CHARACTER_LABELS[cid] || cid });
    }
    const preferredChar = typeof opts.character === "string" && opts.character.trim() ? opts.character.trim() : "lulu";
    const chosenEntry = charEntries.find(([cid]) => cid === preferredChar)
      || charEntries.find(([cid]) => cid === "lulu")
      || charEntries[0];
    if (chosenEntry) {
      resolvedChar = chosenEntry[0];
      const ch = chosenEntry[1];
      const firstOrderId = Array.isArray(ch.order) && ch.order.length ? ch.order[0] : "";
      outfit = ch.outfits.classic || (firstOrderId && ch.outfits[firstOrderId]) || Object.values(ch.outfits)[0];
    }
  }
  const rawActions = (outfit && outfit.actions) || manifest.actions || {};
  const named = (outfit && outfit.named) || manifest.named || {};
  const rawFidgets = Array.isArray(outfit?.fidgets) ? outfit.fidgets : Array.isArray(manifest.fidgets) ? manifest.fidgets : [];

  const resolvedIds = {
    idle: rawActions.idle || pickNamedClip(named, [/idle/i, /blink/i]),
    sleep: rawActions.sleep || pickNamedClip(named, [/sleep/i, /nap/i]),
    quiet: rawActions.quiet || rawActions.idle || "",
    happy: rawActions.happy || pickNamedClip(named, [/celebrat/i, /happy/i, /clap/i]),
    react: rawActions.react || pickNamedClip(named, [/react/i, /shy/i, /spin/i]),
    wave: rawActions.wave || pickNamedClip(named, [/wave/i, /hi/i, /greet/i]) || rawActions.react || rawActions.happy || "",
    fidget: rawActions.fidget || rawFidgets[0] || pickNamedClip(named, [/blink/i, /think/i, /dance/i]),
    run: rawActions.run || pickNamedClip(named, [/run/i, /walk/i, /comein/i]) || rawActions.idle || "",
  };

  const clips = {};
  const ensureClip = (clipId, actionName) => {
    if (!clipId || typeof clipId !== "string") return "";
    if (clips[clipId]) return clipId;
    const raw = rawClips[clipId];
    const meta = normalizeClipMeta(clipId, raw, assetsDir, modes[actionName] || "loop");
    if (!meta) return "";
    clips[clipId] = meta;
    return clipId;
  };

  const actions = {};
  for (const act of CANONICAL_ACTIONS) {
    const cid = ensureClip(resolvedIds[act], act);
    if (cid) actions[act] = cid;
  }

  const fidgets = [];
  for (const fid of rawFidgets) {
    const cid = ensureClip(fid, "fidget");
    if (cid && !fidgets.includes(cid)) fidgets.push(cid);
  }
  if (!actions.fidget && fidgets.length) actions.fidget = fidgets[0];

  // Ensure essential fallback mappings inside real pack if any secondary action was missing
  if (!actions.idle) {
    const firstValid = Object.keys(clips)[0] || "";
    if (!firstValid) {
      return buildPlaceholderCatalog("素材清单中未找到有效的精灵图文件", rootDir);
    }
    actions.idle = firstValid;
  }
  if (!actions.quiet) actions.quiet = actions.idle;
  if (!actions.sleep) actions.sleep = actions.quiet;
  if (!actions.react) actions.react = actions.happy || actions.idle;
  if (!actions.happy) actions.happy = actions.react || actions.idle;
  if (!actions.wave) actions.wave = actions.react || actions.happy || actions.idle;
  if (!actions.run) actions.run = actions.idle;

  return {
    ok: true,
    mode: "lulu",
    character: resolvedChar,
    availableCharacters,
    source: "local",
    rootDir,
    assetsDir,
    manifestVersion: Number(manifest.version) || 1,
    frameHeight: Number(manifest.frameHeight) || 240,
    modes,
    actions,
    fidgets,
    clips,
    actionCount: Object.keys(actions).length,
    clipCount: Object.keys(clips).length,
    error: "",
  };
}

function buildPlaceholderCatalog(reason = "", attemptedPath = "") {
  const actions = {};
  for (const act of CANONICAL_ACTIONS) actions[act] = `placeholder:${act}`;
  return {
    ok: true,
    mode: "placeholder",
    character: "lulu",
    availableCharacters: [],
    source: "builtin",
    rootDir: attemptedPath || "",
    assetsDir: "",
    manifestVersion: 0,
    frameHeight: 240,
    modes: { ...DEFAULT_MODES },
    actions,
    fidgets: ["placeholder:fidget"],
    clips: {},
    actionCount: CANONICAL_ACTIONS.length,
    clipCount: 0,
    error: reason || "",
  };
}

function loadAssetCatalog(preferredPath = "", opts = {}) {
  const candidates = [];
  if (preferredPath && typeof preferredPath === "string" && preferredPath.trim()) {
    candidates.push({ dir: preferredPath.trim(), source: "manual" });
  }
  if (opts.autoDetect !== false) {
    for (const d of getCandidateDirs(opts.env, opts.homedir)) {
      if (!candidates.some((c) => path.resolve(c.dir) === path.resolve(d))) {
        candidates.push({ dir: d, source: "auto" });
      }
    }
  }
  if (opts.allowBundled !== false) {
    const bundledDir = opts.bundledDir || BUNDLED_ASSETS_DIR;
    if (bundledDir && !candidates.some((c) => path.resolve(c.dir) === path.resolve(bundledDir))) {
      candidates.push({ dir: bundledDir, source: "bundled" });
    }
  }

  let explicitErr = "";
  for (const cand of candidates) {
    const resolved = resolveAssetsDir(cand.dir);
    if (!resolved) {
      if (cand.source === "manual") explicitErr = `目录中未找到 manifest.json：${cand.dir}`;
      continue;
    }
    try {
      const raw = JSON.parse(fs.readFileSync(resolved.manifestPath, "utf8"));
      const parsed = parseManifest(raw, resolved.assetsDir, resolved.rootDir, opts);
      if (parsed.mode === "lulu") {
        parsed.source = cand.source;
        if (cand.source === "bundled") parsed.rootDir = "";
        return parsed;
      }
      if (cand.source === "manual") explicitErr = parsed.error || "素材清单校验未通过";
    } catch (err) {
      if (cand.source === "manual") explicitErr = `清单解析失败：${err?.message || err}`;
    }
  }

  return buildPlaceholderCatalog(
    explicitErr || "未检测到本机 LuluPet 素材目录，已启用内置几何占位模式",
    preferredPath || ""
  );
}

function summarizeCatalog(catalog) {
  const c = catalog || buildPlaceholderCatalog();
  const publicClips = {};
  for (const [id, meta] of Object.entries(c.clips || {})) {
    publicClips[id] = {
      id: meta.id,
      frames: meta.frames,
      cells: meta.cells,
      cols: meta.cols,
      w: meta.w,
      h: meta.h,
      seq: meta.seq,
      delays: meta.delays,
      mode: meta.mode,
    };
  }
  return {
    ok: Boolean(c.ok),
    mode: c.mode,
    character: c.character || "lulu",
    availableCharacters: Array.isArray(c.availableCharacters) ? c.availableCharacters : [],
    source: c.source,
    rootDir: c.rootDir || "",
    assetsDir: c.assetsDir || "",
    manifestVersion: c.manifestVersion || 0,
    actionCount: c.actionCount || 0,
    clipCount: c.clipCount || 0,
    modes: c.modes || DEFAULT_MODES,
    actions: c.actions || {},
    fidgets: c.fidgets || [],
    clips: publicClips,
    error: c.error || "",
  };
}

function readClipAsset(catalog, clipId) {
  if (!catalog || catalog.mode !== "lulu" || typeof clipId !== "string") {
    return { ok: false, error: "当前为内置占位模式" };
  }
  const meta = catalog.clips && Object.prototype.hasOwnProperty.call(catalog.clips, clipId)
    ? catalog.clips[clipId]
    : null;
  if (!meta) return { ok: false, error: "未在白名单清单中找到该动作片段" };
  if (!isPathInside(catalog.assetsDir, meta.absFile)) {
    return { ok: false, error: "素材路径超出安全范围" };
  }
  try {
    const st = fs.statSync(meta.absFile);
    if (!st.isFile() || st.size > MAX_CLIP_BYTES) {
      return { ok: false, error: "素材文件大小异常" };
    }
    const buf = fs.readFileSync(meta.absFile);
    return {
      ok: true,
      clipId: meta.id,
      mime: meta.mime,
      dataUrl: `data:${meta.mime};base64,${buf.toString("base64")}`,
      meta: {
        id: meta.id,
        frames: meta.frames,
        cells: meta.cells,
        cols: meta.cols,
        w: meta.w,
        h: meta.h,
        seq: meta.seq,
        delays: meta.delays,
        mode: meta.mode,
      },
    };
  } catch (err) {
    return { ok: false, error: err?.message || "读取素材失败" };
  }
}

module.exports = {
  BUNDLED_ASSETS_DIR,
  CHARACTER_LABELS,
  CANONICAL_ACTIONS,
  DEFAULT_MODES,
  MAX_CLIP_BYTES,
  getCandidateDirs,
  isPathInside,
  resolveAssetsDir,
  parseManifest,
  buildPlaceholderCatalog,
  loadAssetCatalog,
  summarizeCatalog,
  readClipAsset,
};
