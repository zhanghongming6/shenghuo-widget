"use strict";
/**
 * 噜噜桌宠 · 独立渲染器白名单桥接（仅挂载给本地 app/pet/pet.html）
 * 禁止任意文件系统读取，仅开放固定白名单 IPC。
 */
const { contextBridge, ipcRenderer } = require("electron");

function on(channel, cb) {
  const fn = (_e, payload) => {
    try { cb(payload); } catch {}
  };
  ipcRenderer.on(channel, fn);
  return () => ipcRenderer.removeListener(channel, fn);
}

contextBridge.exposeInMainWorld("luluPetBridge", {
  ready: () => ipcRenderer.invoke("pet:renderer-ready"),
  ackReminder: (reminderId) => ipcRenderer.invoke("pet:ack", String(reminderId || "")),
  loadClip: (clipId) => ipcRenderer.invoke("pet:load-clip", String(clipId || "")),
  setIgnoreMouse: (ignore) => ipcRenderer.send("pet:set-ignore-mouse", Boolean(ignore)),
  dragMove: (dx, dy) => ipcRenderer.send("pet:drag-move", Number(dx) || 0, Number(dy) || 0),
  dragEnd: () => ipcRenderer.invoke("pet:drag-end"),
  openMenu: () => ipcRenderer.send("pet:open-menu"),
  userAction: (payload) => ipcRenderer.invoke("pet:user-action", payload && typeof payload === "object" ? payload : {}),
  requestAgenda: () => ipcRenderer.invoke("pet:request-agenda"),
  onInit: (cb) => on("pet:init", cb),
  onSettings: (cb) => on("pet:settings", cb),
  onAssets: (cb) => on("pet:assets", cb),
  onAgenda: (cb) => on("pet:agenda", cb),
  onReminder: (cb) => on("pet:reminder", cb),
  onRevoke: (cb) => on("pet:revoke", cb),
  onCelebrate: (cb) => on("pet:celebrate", cb),
  onTheme: (cb) => on("pet:theme", cb),
  onCommand: (cb) => on("pet:command", cb),
});
