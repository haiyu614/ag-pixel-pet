'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('agPetApi', {
  // Overlay -> Main
  reportHitRects: (rects) => ipcRenderer.send('overlay:hit-rects', rects),
  setDragging: (active) => ipcRenderer.send('overlay:dragging', Boolean(active)),
  focusAntigravity: () => ipcRenderer.send('pet:focus-antigravity'),
  openContextMenu: (petId) => ipcRenderer.send('pet:context-menu', petId),
  openSimulator: () => ipcRenderer.send('app:open-simulator'),
  openQuickDispatch: (anchor) => ipcRenderer.send('app:open-quick-dispatch', anchor || null),
  closeQuickDispatch: () => ipcRenderer.send('app:close-quick-dispatch'),
  saveFreePosition: (groupId, pos) => ipcRenderer.send('pet:save-pos', { groupId, pos }),

  // Quick Dispatch -> Main
  getQuickDispatchStatus: () => ipcRenderer.invoke('dispatch:status'),
  submitQuickDispatch: (payload) => ipcRenderer.invoke('dispatch:submit', payload),

  // Simulator / Settings -> Main
  getInitialState: () => ipcRenderer.invoke('app:get-state'),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  sendSimEvent: (payload) => ipcRenderer.invoke('sim:event', payload),
  setSimTyping: (active, rate) => ipcRenderer.invoke('sim:typing', { active, rate }),
  previewIdleMode: (mode) => ipcRenderer.invoke('sim:idle-mode', mode),
  controlApp: (action, value) => ipcRenderer.invoke('app:control', { action, value }),

  // Main -> Renderer subscriptions
  onSnapshot: (cb) => ipcRenderer.on('state:snapshot', (_e, data) => cb(data)),
  onSettings: (cb) => ipcRenderer.on('settings:updated', (_e, data) => cb(data)),
  onTelemetry: (cb) => ipcRenderer.on('sensor:telemetry', (_e, data) => cb(data)),
  onCue: (cb) => ipcRenderer.on('pet:cue', (_e, data) => cb(data)),
  onWorkArea: (cb) => ipcRenderer.on('display:work-area', (_e, data) => cb(data))
});
