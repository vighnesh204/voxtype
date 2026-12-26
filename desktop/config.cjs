const { productName } = require('../package.json')

// Only Electron main supplies app.isPackaged. No environment or renderer overrides.
function desktopConfig(isPackaged) {
  return {
    window: {
      title: productName,
      width: 900,
      height: 650,
      minWidth: 420,
      minHeight: 480,
    },
    storage: isPackaged === false ? 'project' : 'deferred',
  }
}

module.exports = { desktopConfig }
