const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('voxtypeWidget', {
  stop: id => ipcRenderer.send('widget:stop', id),
  cancel: id => ipcRenderer.send('widget:cancel', id),
  painted: (id, revision) => ipcRenderer.send('widget:painted', id, revision),
  onStateChange(callback) {
    const listener = (_event, snapshot) => callback(snapshot)
    ipcRenderer.on('widget:state', listener)
    ipcRenderer.send('widget:ready')
    return () => ipcRenderer.removeListener('widget:state', listener)
  },
})
