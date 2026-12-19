"use strict";
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { PetManager } = require("../app/pet/pet-manager");

function createFakeWin() {
  const sent = [];
  let visible = true;
  let alwaysOnTop = false;
  return {
    sent,
    isDestroyed: () => false,
    isVisible: () => visible,
    showInactive: () => { visible = true; },
    hide: () => { visible = false; },
    close: () => { visible = false; },
    destroy: () => { visible = false; },
    setAlwaysOnTop: (on) => { alwaysOnTop = Boolean(on); },
    getAlwaysOnTop: () => alwaysOnTop,
    webContents: {
      send: (ch, payload) => sent.push({ ch, payload }),
    },
  };
}

async function run() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lulu-rem-test-"));
  try {
    let fallbackAlarms = [];
    let fallbackNotices = [];
    let forwardedActions = [];

    const mgr = new PetManager(tmp, {
      onFallbackAlarm: (p) => fallbackAlarms.push(p),
      onFallbackNotice: (t, b) => fallbackNotices.push({ t, b }),
      onAction: (a) => forwardedActions.push(a),
    });
    const fakeWin = createFakeWin();
    mgr.win = fakeWin;
    mgr.rendererReady = true;

    // 1. Normal fast ACK delivery (<500ms budget) -> NO fallback triggered
    const p1 = mgr.remind({ type: "alarm", stage: "due", taskId: "alm-1", title: "提交周报", time: "16:30", strong: true }, { timeoutMs: 250 });
    const msg1 = fakeWin.sent.find((m) => m.ch === "pet:reminder");
    assert.ok(msg1 && msg1.payload.reminderId);
    assert.strictEqual(fakeWin.getAlwaysOnTop(), true); // temporarily elevated for active reminder
    const ackRes = mgr.handleAck(msg1.payload.reminderId);
    assert.strictEqual(ackRes.ok, true);
    const res1 = await p1;
    assert.strictEqual(res1.ok, true);
    assert.strictEqual(res1.delivered, "pet");
    assert.strictEqual(fallbackAlarms.length, 0);

    // 2. While formal alarm is active, lower-priority life tip is queued (not interrupting)
    const qRes = await mgr.remind({ type: "life", stage: "life", title: "起来喝水", strong: false });
    assert.strictEqual(qRes.delivered, "queued");
    assert.strictEqual(mgr.reminderQueue.length, 1);

    // Completing active alarm forwards action AND pumps queued reminder
    mgr.handleUserAction({ action: "done", reminderId: msg1.payload.reminderId, type: "alarm", taskId: "alm-1" });
    assert.strictEqual(forwardedActions.length, 1);
    assert.strictEqual(forwardedActions[0].taskId, "alm-1");
    assert.strictEqual(mgr.reminderQueue.length, 0);
    // Dismiss the pumped life reminder cleanly
    const msg2 = fakeWin.sent.filter((m) => m.ch === "pet:reminder")[1];
    assert.ok(msg2 && msg2.payload.type === "life");
    mgr.handleAck(msg2.payload.reminderId);
    mgr.handleUserAction({ action: "dismiss", reminderId: msg2.payload.reminderId, type: "life" });
    assert.strictEqual(fakeWin.getAlwaysOnTop(), false); // restored to non-top default

    // 3. ACK timeout triggers automatic fallback + sends pet:revoke (zero duplicate reminders!)
    const pTimeout = mgr.remind({ type: "alarm", stage: "due", taskId: "alm-2", title: "漏响测试", time: "17:00", strong: true }, { timeoutMs: 120 });
    const resTimeout = await pTimeout;
    assert.strictEqual(resTimeout.ok, false);
    assert.strictEqual(resTimeout.delivered, "fallback");
    assert.strictEqual(resTimeout.reason, "ack_timeout");
    assert.strictEqual(fallbackAlarms.length, 1);
    assert.strictEqual(fallbackAlarms[0].taskId, "alm-2");
    const revokes = fakeWin.sent.filter((m) => m.ch === "pet:revoke");
    assert.strictEqual(revokes.length, 1);
    assert.strictEqual(revokes[0].payload.reminderId, resTimeout.reminderId);

    // Late ACK after timeout is ignored cleanly
    const lateAck = mgr.handleAck(resTimeout.reminderId);
    assert.strictEqual(lateAck.ok, false);
    assert.strictEqual(lateAck.stale, true);

    // 4. Disabled pet immediately falls back to original reminder without touching petWin
    mgr.updateSettings({ enabled: false });
    const resDisabled = await mgr.remind({ type: "calendar", stage: "due", taskId: "ev-1", title: "需求评审", strong: false });
    assert.strictEqual(resDisabled.delivered, "fallback");
    assert.strictEqual(resDisabled.reason, "pet_disabled");
    assert.strictEqual(fallbackNotices.length, 1);

    mgr.destroy();
    console.log("PASS pet-reminder.test.cjs");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
