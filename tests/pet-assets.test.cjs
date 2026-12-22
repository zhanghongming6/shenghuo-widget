"use strict";
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const {
  isPathInside,
  resolveAssetsDir,
  parseManifest,
  loadAssetCatalog,
  readClipAsset,
  summarizeCatalog,
} = require("../app/pet/pet-assets");

function run() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lulu-assets-test-"));
  try {
    // 1. Path traversal guard
    assert.strictEqual(isPathInside(tmp, path.join(tmp, "sprites", "a.webp")), true);
    assert.strictEqual(isPathInside(tmp, path.join(tmp, "..", "secret.txt")), false);
    assert.strictEqual(isPathInside(tmp, tmp), false);

    // 2. Fallback to placeholder when directory is missing & bundled disabled
    const missing = loadAssetCatalog(path.join(tmp, "nonexistent"), { autoDetect: false, allowBundled: false });
    assert.strictEqual(missing.ok, true);
    assert.strictEqual(missing.mode, "placeholder");
    assert.strictEqual(missing.actions.idle, "placeholder:idle");
    assert.strictEqual(missing.actions.wave, "placeholder:wave");

    // 2b. Built-in bundled classic Lulu & Lumei packs load out of the box
    const bundled = loadAssetCatalog("", { autoDetect: false, allowBundled: true, character: "lulu" });
    assert.strictEqual(bundled.ok, true);
    assert.strictEqual(bundled.mode, "lulu");
    assert.strictEqual(bundled.source, "bundled");
    assert.strictEqual(bundled.character, "lulu");
    assert.ok(bundled.availableCharacters.some((c) => c.id === "lulu"));
    assert.ok(bundled.availableCharacters.some((c) => c.id === "lumei"));
    assert.ok(bundled.clipCount >= 8);
    const bundledWave = readClipAsset(bundled, bundled.actions.wave);
    assert.strictEqual(bundledWave.ok, true);
    assert.strictEqual(bundledWave.mime, "image/webp");

    const bundledLumei = loadAssetCatalog("", { autoDetect: false, allowBundled: true, character: "lumei" });
    assert.strictEqual(bundledLumei.ok, true);
    assert.strictEqual(bundledLumei.mode, "lulu");
    assert.strictEqual(bundledLumei.source, "bundled");
    assert.strictEqual(bundledLumei.character, "lumei");
    assert.notStrictEqual(bundledLumei.actions.idle, bundled.actions.idle);
    const lumeiIdle = readClipAsset(bundledLumei, bundledLumei.actions.idle);
    assert.strictEqual(lumeiIdle.ok, true);
    assert.strictEqual(lumeiIdle.mime, "image/webp");

    // 2c. Built-in Winter outfit Lulu, Lumei & Duo packs (incl. 6-set 8f & 24f dances)
    assert.ok(bundled.availableCharacters.some((c) => c.id === "lulu_winter"));
    assert.ok(bundled.availableCharacters.some((c) => c.id === "lumei_winter"));
    assert.ok(bundled.availableCharacters.some((c) => c.id === "lulu_duo"));
    for (const cid of ["lulu_winter", "lumei_winter", "lulu_duo"]) {
      const cat = loadAssetCatalog("", { autoDetect: false, allowBundled: true, character: cid });
      assert.strictEqual(cat.ok, true);
      assert.strictEqual(cat.mode, "lulu");
      assert.strictEqual(cat.character, cid);
      assert.ok(cat.clipCount >= 9);
      assert.ok(cat.fidgets.length >= 5);
      const q = readClipAsset(cat, cat.actions.quiet);
      assert.strictEqual(q.ok, true);
      assert.strictEqual(q.meta.frames, 1);
      const w = readClipAsset(cat, cat.actions.wave);
      assert.strictEqual(w.ok, true);
      assert.strictEqual(w.meta.frames, 8);
      const fullDance = readClipAsset(cat, cat.fidgets[0]);
      assert.strictEqual(fullDance.ok, true);
      assert.strictEqual(fullDance.meta.frames, 24);
    }

    // 3. Real LuluConnect v2 manifest structure (resources/web/assets/manifest.json)
    const assetsDir = path.join(tmp, "LuluPet", "resources", "web", "assets");
    const spritesDir = path.join(assetsDir, "sprites");
    fs.mkdirSync(spritesDir, { recursive: true });
    // Minimal fake WebP bytes (RIFF....WEBP)
    const fakeWebp = Buffer.from("52494646100000005745425056503820", "hex");
    const files = ["idle.abc.webp", "sleep.def.webp", "happy.ghi.webp", "react.jkl.webp", "wave.mno.webp", "blink.pqr.webp"];
    for (const f of files) fs.writeFileSync(path.join(spritesDir, f), fakeWebp);

    const manifest = {
      version: 2,
      frameHeight: 240,
      modes: { idle: "loop", sleep: "loop", quiet: "still", happy: "once", react: "once", wave: "once", fidget: "once", run: "loop" },
      clips: {
        "c-idle": { file: "sprites/idle.abc.webp", frames: 4, cells: 4, cols: 4, w: 200, h: 240, delays: [0.1, 0.1, 0.1, 0.1], seq: [0, 1, 2, 3] },
        "c-sleep": { file: "sprites/sleep.def.webp", frames: 2, cells: 2, cols: 2, w: 200, h: 240, delays: [0.2, 0.2], seq: [0, 1] },
        "c-happy": { file: "sprites/happy.ghi.webp", frames: 3, cells: 3, cols: 3, w: 200, h: 240, delays: [0.1, 0.1, 0.1], seq: [0, 1, 2] },
        "c-react": { file: "sprites/react.jkl.webp", frames: 2, cells: 2, cols: 2, w: 200, h: 240, delays: [0.1, 0.1], seq: [0, 1] },
        "c-wave": { file: "sprites/wave.mno.webp", frames: 3, cells: 3, cols: 3, w: 200, h: 240, delays: [0.1, 0.1, 0.1], seq: [0, 1, 2] },
        "c-blink": { file: "sprites/blink.pqr.webp", frames: 2, cells: 2, cols: 2, w: 200, h: 240, delays: [0.1, 0.1], seq: [0, 1] },
        "c-escape": { file: "../../outside.webp", frames: 1, cells: 1, cols: 1, w: 100, h: 100 },
      },
      characters: {
        lulu: {
          outfits: {
            classic: {
              actions: { idle: "c-idle", sleep: "c-sleep", happy: "c-happy", react: "c-react" },
              fidgets: ["c-blink", "c-escape"],
              named: { lulu_wave_03: "c-wave", lulu_blink_01: "c-blink" },
            },
          },
        },
      },
    };
    fs.writeFileSync(path.join(assetsDir, "manifest.json"), JSON.stringify(manifest), "utf8");

    // Resolve from root dir AND from assets dir directly
    const rRoot = resolveAssetsDir(path.join(tmp, "LuluPet"));
    assert.ok(rRoot && rRoot.assetsDir === assetsDir);
    const rDirect = resolveAssetsDir(assetsDir);
    assert.ok(rDirect && rDirect.assetsDir === assetsDir);

    const cat = loadAssetCatalog(path.join(tmp, "LuluPet"), { autoDetect: false });
    assert.strictEqual(cat.mode, "lulu");
    assert.strictEqual(cat.source, "manual");
    assert.strictEqual(cat.actions.idle, "c-idle");
    assert.strictEqual(cat.actions.wave, "c-wave"); // resolved dynamically via named.lulu_wave_03
    assert.strictEqual(cat.actions.fidget, "c-blink");
    assert.strictEqual(cat.actions.run, "c-idle"); // fallback to idle
    assert.strictEqual(Boolean(cat.clips["c-escape"]), false); // traversal clip rejected!

    // Allowlisted clip reading
    const okClip = readClipAsset(cat, "c-wave");
    assert.strictEqual(okClip.ok, true);
    assert.strictEqual(okClip.mime, "image/webp");
    assert.ok(okClip.dataUrl.startsWith("data:image/webp;base64,"));

    const badClip = readClipAsset(cat, "../../etc/passwd");
    assert.strictEqual(badClip.ok, false);

    // Summary omits absFile paths
    const summary = summarizeCatalog(cat);
    assert.strictEqual(summary.mode, "lulu");
    assert.strictEqual(summary.clips["c-idle"].absFile, undefined);

    console.log("PASS pet-assets.test.cjs");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

run();
