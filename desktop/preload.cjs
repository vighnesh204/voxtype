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
  microphone: {
    begin: () => navigator.userActivation.isActive && !document.hidden && document.hasFocus()
      ? ipcRenderer.invoke('microphone:begin') : null,
    acquired: id => ipcRenderer.invoke('microphone:acquired', id),
    end: id => ipcRenderer.invoke('microphone:end', id),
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
