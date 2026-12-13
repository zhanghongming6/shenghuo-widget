"use strict";
const { contextBridge, ipcRenderer } = require("electron");

const ALLOWED = ["http://47.104.172.244", "https://cyagent.bond", "https://www.cyagent.bond", "http://cyagent.bond", "http://www.cyagent.bond"];
const origin = location.origin;
const isOffline = location.protocol === "file:";

function on(channel, cb) {
  const fn = (_e, payload) => { try { cb(payload); } catch {} };
  ipcRenderer.on(channel, fn);
  return () => ipcRenderer.removeListener(channel, fn);
}

if (ALLOWED.includes(origin)) {
  contextBridge.exposeInMainWorld("desktopWidget", {
    isDesktop: true,
    platform: process.platform,
    getState: () => ipcRenderer.invoke("widget:get-state"),
    setCfg: (patch) => ipcRenderer.invoke("widget:set-cfg", patch),
    expand: (on, height) => ipcRenderer.invoke("widget:expand", Boolean(on), Number(height) || 0),
    collapse: () => ipcRenderer.invoke("widget:collapse"),
    openFull: (target) => ipcRenderer.invoke("widget:open-full", String(target || "")),
    openExternal: (url) => ipcRenderer.invoke("widget:open-external", String(url || "")),
    notify: (title, body) => ipcRenderer.invoke("widget:notify", String(title || ""), String(body || "")),
    focus: () => ipcRenderer.invoke("widget:focus"),
    setBg: (hex) => ipcRenderer.invoke("widget:set-bg", String(hex || "")),
    hide: () => ipcRenderer.invoke("widget:hide"),
    quit: () => ipcRenderer.invoke("widget:quit"),
    getHardware: () => ipcRenderer.invoke("hw:get"),
    onHardware: (cb) => on("hw:update", cb),
    onState: (cb) => on("widget:state", cb),
    onBlur: (cb) => on("widget:blur", cb),
    onCommand: (cb) => on("widget:command", cb),
    onStorageMaybeChanged: (cb) => on("widget:storage-maybe-changed", cb),
    getUpdateState: () => ipcRenderer.invoke("update:get-state"),
    checkUpdate: () => ipcRenderer.invoke("update:check"),
    downloadUpdate: () => ipcRenderer.invoke("update:download"),
    installUpdate: () => ipcRenderer.invoke("update:install"),
    onUpdateState: (cb) => on("update:state", cb),
    getActivity: () => ipcRenderer.invoke("activity:get"),
    clearActivity: () => ipcRenderer.invoke("activity:clear"),
    onActivity: (cb) => on("activity:update", cb),
    toggleDaysWidget: (force) => ipcRenderer.invoke("days:toggle", force),
    getDaysState: () => ipcRenderer.invoke("days:get-state"),
    setDaysCfg: (patch) => ipcRenderer.invoke("days:set-cfg", patch),
    resizeDays: (w, h, commit) => ipcRenderer.invoke("days:resize", Number(w) || 560, Number(h) || 516, Boolean(commit)),
    hideDays: () => ipcRenderer.invoke("days:hide"),
    onDaysState: (cb) => on("days:state", cb),
    openScratch: () => ipcRenderer.invoke("scratch:open"),
    broadcastStorage: () => ipcRenderer.invoke("widget:broadcast-storage"),
  });
} else if (isOffline) {
  contextBridge.exposeInMainWorld("desktopOffline", {
    retry: () => ipcRenderer.invoke("widget:retry"),
  });
}
