const { contextBridge, ipcRenderer } = require('electron')

// The app shell owns one subscription. An old cleanup cannot remove a new one.
let listener
function subscribe(callback) {
  if (typeof callback !== 'function') throw new TypeError('Expected a status callback')
  if (listener) ipcRenderer.removeListener('shortcuts:status', listener)
  const current = (_event, status) => callback(status)
  listener = current
  ipcRenderer.on('shortcuts:status', current)
  return () => {
    if (listener !== current) return
    ipcRenderer.removeListener('shortcuts:status', current)
    listener = undefined
  }
}

contextBridge.exposeInMainWorld('voxtype', {
  dictionary: {
    list: () => ipcRenderer.invoke('dictionary:list'),
    add: fields => ipcRenderer.invoke('dictionary:add', fields),
    update: (id, fields) => ipcRenderer.invoke('dictionary:update', id, fields),
    remove: id => ipcRenderer.invoke('dictionary:remove', id),
    setEnabled: (id, enabled) => ipcRenderer.invoke('dictionary:setEnabled', id, enabled),
  },
  transcription: {
    getStatus: () => ipcRenderer.invoke('transcription:getStatus'),
  },
  microphone: {
    beginDictation: () => navigator.userActivation.isActive && !document.hidden && document.hasFocus()
      ? ipcRenderer.invoke('microphone:beginDictation') : null,
    submit(id, pcm) {
      if (!Number.isSafeInteger(id) || !(pcm instanceof Float32Array) || !pcm.length ||
          pcm.length > 1440000 || pcm.buffer.byteLength !== pcm.byteLength) return false
      try { return ipcRenderer.invoke('microphone:submit', id, pcm) } finally { pcm.fill(0) }
    },
    onProgress(callback) {
      const handle = (_event, id, phase) => callback(id, phase)
      ipcRenderer.on('microphone:progress', handle)
      return () => ipcRenderer.removeListener('microphone:progress', handle)
    },
    begin: () => navigator.userActivation.isActive && !document.hidden && document.hasFocus()
      ? ipcRenderer.invoke('microphone:begin') : null,
    acquired: id => ipcRenderer.invoke('microphone:acquired', id),
    phase: (id, phase) => ipcRenderer.invoke('microphone:phase', id, phase),
    level: (id, level, seconds) => ipcRenderer.invoke('microphone:level', id, level, seconds),
    end: (id, reason) => reason === undefined ? ipcRenderer.invoke('microphone:end', id)
      : ipcRenderer.invoke('microphone:end', id, reason),
    onShortcut(callback) {
      const handle = (_event, id) => callback(id)
      ipcRenderer.on('microphone:shortcut', handle)
      return () => ipcRenderer.removeListener('microphone:shortcut', handle)
    },
    onStop(callback) {
      const handle = (_event, id) => callback(id)
      ipcRenderer.on('microphone:stop', handle)
      return () => ipcRenderer.removeListener('microphone:stop', handle)
    },
    onInterrupt(callback) {
      const handle = (_event, id) => callback(id)
      ipcRenderer.on('microphone:interrupt', handle)
      return () => ipcRenderer.removeListener('microphone:interrupt', handle)
    },
  },
  shortcuts: {
    getStatus: () => ipcRenderer.invoke('shortcuts:getStatus'),
    enable: () => ipcRenderer.invoke('shortcuts:enable'),
    disable: () => ipcRenderer.invoke('shortcuts:disable'),
    behavior: value => value === 'record' && (!navigator.userActivation.isActive || document.hidden || !document.hasFocus())
      ? Promise.resolve({ ok: false, code: 'denied' }) : ipcRenderer.invoke('shortcuts:behavior', value),
    update: activation => ipcRenderer.invoke('shortcuts:update', activation),
    stop: id => ipcRenderer.invoke('shortcuts:stop', id),
    enterTemporary: () => ipcRenderer.invoke('shortcuts:enterTemporary'),
    subscribe,
  },
  preferences: {
    get: () => ipcRenderer.invoke('preferences:get'),
    update: change => ipcRenderer.invoke('preferences:update', change),
    step: target => ipcRenderer.invoke('preferences:step', target),
    complete: () => ipcRenderer.invoke('preferences:complete'),
    restart: () => ipcRenderer.invoke('preferences:restart'),
    reset: () => ipcRenderer.invoke('preferences:reset'),
  },
})
