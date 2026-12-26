// Canonical Electron accelerator strings. Display labels never cross IPC.
export const accelerators = Object.freeze([
  'Control+Shift+Space',
  'Control+Alt+Space',
  'Control+Shift+F8',
])

export const defaultShortcut = Object.freeze({
  enabled: false, activation: accelerators[0], mode: 'toggle',
})

export function shortcutLabel(activation) {
  return activation.replace('Control', 'Ctrl').split('+').join(' + ')
}

export function validShortcut(value) {
  return value != null && typeof value === 'object' &&
    Object.getPrototypeOf(value) === Object.prototype &&
    Reflect.ownKeys(value).length === 3 &&
    ['enabled', 'activation', 'mode'].every(key => Object.hasOwn(value, key)) &&
    typeof value.enabled === 'boolean' && value.mode === 'toggle' &&
    accelerators.includes(value.activation)
}
