// Canonical Electron accelerator strings. Display labels never cross IPC.
export const accelerators = Object.freeze([
  'Control+Shift+Space',
  'Control+Alt+Space',
  'Control+Shift+F8',
])

export const defaultShortcut = Object.freeze({
  enabled: false, activation: accelerators[0], mode: 'toggle', behavior: 'preview',
})

export function shortcutLabel(activation) {
  return activation.replace('Control', 'Ctrl').split('+').join(' + ')
}

export function validShortcut(value) {
  return value != null && typeof value === 'object' &&
    Object.getPrototypeOf(value) === Object.prototype &&
    Reflect.ownKeys(value).length === 4 &&
    ['enabled', 'activation', 'mode', 'behavior'].every(key => Object.hasOwn(value, key)) &&
    (value.behavior === 'preview' || (value.behavior === 'record' && value.enabled)) &&
    typeof value.enabled === 'boolean' && value.mode === 'toggle' &&
    accelerators.includes(value.activation)
}
