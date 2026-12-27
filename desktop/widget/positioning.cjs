// Electron screen work areas and window bounds are already in DIP.
function widgetBounds({ workArea }) {
  const { x, y, width, height } = workArea
  if (![x, y, width, height].every(Number.isFinite) || width < 240 || height < 64) {
    throw new Error('No usable display')
  }
  const w = Math.min(320, Math.floor(width))
  return {
    x: Math.floor(x + (width - w) / 2),
    y: Math.floor(y + Math.max(0, height - 64 - 24)),
    width: w, height: 64,
  }
}

function activationDisplay(screen) {
  try {
    return screen.getDisplayNearestPoint(screen.getCursorScreenPoint()) ?? screen.getPrimaryDisplay()
  } catch {
    return screen.getPrimaryDisplay()
  }
}

module.exports = { widgetBounds, activationDisplay }
