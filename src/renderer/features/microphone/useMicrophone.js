import { useEffect, useRef, useState } from 'react'
import workletURL from '../../audio/capture.worklet.js?worker&url'
import { createMicrophone, listInputs } from './microphoneService.js'

export function useMicrophone() {
  const service = useRef(null)
  const [speech, setSpeech] = useState({ phase: 'idle' })
  const [state, setState] = useState({ status: 'idle', permission: 'unknown' })
  const [meter, setMeter] = useState({ level: 0, seconds: 0 })
  const [devices, setDevices] = useState([])
  const [message, setMessage] = useState('')
  const [selected, setSelected] = useState('')
  const selection = useRef('')
  const testedInput = useRef('')
  const enumeration = useRef(0)

  async function refresh() {
    const request = ++enumeration.current
    try {
      const inputs = await listInputs(navigator.mediaDevices)
      if (request !== enumeration.current) return
      setDevices(inputs)
      setMessage(inputs.some(input => input.id) ? '' :
        'No selectable inputs are visible. Check your microphone or test the default input to allow access.')
    } catch {
      if (request === enumeration.current) setMessage('Could not list inputs. Check your device and try again.')
    }
  }

  useEffect(() => {
    const bridge = window.voxtype.microphone
    let mounted = true
    const controller = createMicrophone({
      bridge, media: navigator.mediaDevices, workletURL,
      createContext: () => new AudioContext(),
      onSpeech: next => { if (mounted) setSpeech(next) },
      createNode: (context, dictation) => new AudioWorkletNode(context, 'voxtype-capture', {
        processorOptions: { dictation },
        numberOfInputs: 1, numberOfOutputs: 0,
      }),
      onState(next) {
        if (!mounted) return
        setState({ ...next, shortcut: next.shortcut ?? controller.shortcut })
        if (!next.shortcut && !next.dictation && next.reason === 'ok') testedInput.current = selection.current
        // Labels can become available only once an explicit test opens the stream.
        if (next.opening && !next.shortcut) refresh()
      },
      onMeter(level, seconds) {
        if (mounted) setMeter({ level, seconds })
      },
    })
    service.current = controller
    const removeProgress = bridge.onProgress(controller.progress)
    const unsubscribe = bridge.onInterrupt(controller.interrupt)
    const removeStop = bridge.onStop(controller.stop)
    const removeShortcut = bridge.onShortcut(id => controller.start(testedInput.current, id))
    const visibility = () => { if (document.hidden) controller.cancelManual() }
    const escape = event => {
      if (event.key === 'Escape' && (controller.shortcut || controller.dictation)) controller.cancel()
    }
    window.addEventListener('keydown', escape)
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', controller.cancel)
    return () => {
      mounted = false
      enumeration.current++
      service.current = null
      controller.cancel()
      unsubscribe()
      removeProgress()
      removeShortcut()
      window.removeEventListener('keydown', escape)
      removeStop()
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', controller.cancel)
    }
  }, [])

  return {
    ...state, ...meter, devices, selected, refresh, message,
    speech,
    dictate(event) {
      if (event.isTrusted && !document.hidden) service.current?.start(selected, null, true)
    },
    clearSpeech() {
      if (service.current?.dictation) service.current.cancel()
      setSpeech({ phase: 'idle' })
    },
    select(value) {
      selection.current = value
      setSelected(value)
    },
    cancelManual: () => service.current?.cancelManual(),
    start(event) {
      if (event.isTrusted && !document.hidden) service.current?.start(selected)
    },
    cancel: () => service.current?.cancel(),
    stop: () => service.current?.stop(),
  }
}
