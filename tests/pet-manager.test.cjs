"use strict";
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const {
  WIN_W,
  WIN_H,
  DEFAULT_PET_CFG,
  sanitizePetCfg,
  computeSnappedBounds,
  defaultBoundsForWorkArea,
  sortReminderQueue,
  PetManager,
} = require("../app/pet/pet-manager");

function run() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lulu-mgr-test-"));
  try {
    // 1. Config sanitization & defaults
    const clean = sanitizePetCfg({
      size: "invalid",
      opacity: 0.05,
      alarmRemindMode: "bogus",
      calendarRemindMode: "system",
      enabled: true,
      randomWalk: false,
      unknownKey: "drop-me",
    });
    assert.strictEqual(clean.size, "md");
    assert.strictEqual(clean.opacity, 0.3);
    assert.strictEqual(clean.alarmRemindMode, "pet");
    assert.strictEqual(clean.calendarRemindMode, "system");
    assert.strictEqual(clean.unknownKey, undefined);

    // 2. Edge snapping & multi-display clamping
    const wa1 = { x: 0, y: 0, width: 1920, height: 1040 };
    const snapRight = computeSnappedBounds(1920 - WIN_W - 12, 1040 - WIN_H - 10, wa1, { edgeSnap: true });
    assert.strictEqual(snapRight.x, 1920 - WIN_W);
    assert.strictEqual(snapRight.y, 1040 - WIN_H);
    assert.strictEqual(snapRight.anchorSide, "right");

    const snapLeft = computeSnappedBounds(8, 1040 - WIN_H - 5, wa1, { edgeSnap: true });
    assert.strictEqual(snapLeft.x, 0);
    assert.strictEqual(snapLeft.anchorSide, "left");

    // Off-screen coordinates from removed secondary monitor get clamped safely into primary monitor
    const clamped = computeSnappedBounds(4200, 2200, wa1, { edgeSnap: true });
    assert.ok(clamped.x <= wa1.x + wa1.width - WIN_W);
    assert.ok(clamped.y <= wa1.y + wa1.height - WIN_H);

    // Default bottom-right anchor
    const def = defaultBoundsForWorkArea(wa1);
    assert.strictEqual(def.anchorSide, "right");
    assert.strictEqual(def.y, wa1.height - WIN_H);

    // 3. Reminder priority ordering: formal alarm > calendar > ahead > life
    const sorted = sortReminderQueue([
      { type: "life", stage: "life", createdAt: 1 },
      { type: "alarm", stage: "ahead", createdAt: 2 },
      { type: "calendar", stage: "due", createdAt: 3 },
      { type: "alarm", stage: "due", createdAt: 4 },
    ]);
    assert.strictEqual(sorted[0].type, "alarm");
    assert.strictEqual(sorted[0].stage, "due");
    assert.strictEqual(sorted[1].type, "calendar");
    assert.strictEqual(sorted[2].stage, "ahead");
    assert.strictEqual(sorted[3].type, "life");

    // 4. Settings persistence & character switching in userData/pet-config.json (never cloud-synced)
    const mgr = new PetManager(tmp);
    mgr.updateSettings({ size: "lg", opacity: 0.85, lifeOffWork: true, character: "lumei" });
    const saved = JSON.parse(fs.readFileSync(path.join(tmp, "pet-config.json"), "utf8"));
    assert.strictEqual(saved.size, "lg");
    assert.strictEqual(saved.opacity, 0.85);
    assert.strictEqual(saved.lifeOffWork, true);
    assert.strictEqual(saved.character, "lumei");

    // Invalid character & standbyMode fall back safely
    assert.strictEqual(sanitizePetCfg({ character: "unknown" }).character, "lulu");
    assert.strictEqual(DEFAULT_PET_CFG.standbyMode, "quiet");
    assert.strictEqual(sanitizePetCfg({ standbyMode: "bogus" }).standbyMode, "quiet");
    assert.strictEqual(sanitizePetCfg({ standbyMode: "active" }).standbyMode, "active");

    // Reload preserves settings & switches active catalog
    mgr.updateSettings({ standbyMode: "active" });
    const mgr2 = new PetManager(tmp);
    assert.strictEqual(mgr2.cfg.size, "lg");
    assert.strictEqual(mgr2.cfg.opacity, 0.85);
    assert.strictEqual(mgr2.cfg.lifeOffWork, true);
    assert.strictEqual(mgr2.cfg.character, "lumei");
    assert.strictEqual(mgr2.cfg.standbyMode, "active");
    assert.strictEqual(mgr2.getSettingsPayload().assets.character, "lumei");
    assert.strictEqual(DEFAULT_PET_CFG.randomWalk, false);

    // 5. Desktop guard (anti-Win+D disappear) transitions
    const guardLog = [];
    const fakeWin = {
      isDestroyed: () => false,
      isVisible: () => true,
      setAlwaysOnTop: () => {},
      hide: () => {},
      showInactive: () => {},
      close: () => {},
      destroy: () => {},
      webContents: { send: () => {} },
    };
    const mgr3 = new PetManager(tmp, {
      onDesktopGuard: (_w, mode) => guardLog.push(mode),
    });
    mgr3.win = fakeWin;
    mgr3.cfg.alwaysOnTop = false;
    mgr3.applyWindowFlags();
    assert.strictEqual(guardLog[guardLog.length - 1], "pin");
    mgr3.cfg.alwaysOnTop = true;
    mgr3.applyWindowFlags();
    assert.strictEqual(guardLog[guardLog.length - 1], "toolwin");
    mgr3.hide(false);
    assert.strictEqual(guardLog[guardLog.length - 1], "unpin");
    mgr3.destroy();

    mgr.destroy();
    mgr2.destroy();
    console.log("PASS pet-manager.test.cjs");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

run();
