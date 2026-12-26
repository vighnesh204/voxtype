import { useEffect, useRef, useState } from 'react'
import workletURL from '../../audio/capture.worklet.js?worker&url'
import { createMicrophone, listInputs } from './microphoneService.js'

export function useMicrophone() {
  const service = useRef(null)
  const [state, setState] = useState({ status: 'idle', permission: 'unknown' })
  const [meter, setMeter] = useState({ level: 0, seconds: 0 })
  const [devices, setDevices] = useState([])
  const [message, setMessage] = useState('')
  const [selected, select] = useState('')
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
      createNode: context => new AudioWorkletNode(context, 'voxtype-capture', {
        numberOfInputs: 1, numberOfOutputs: 0,
      }),
      onState(next) {
        if (!mounted) return
        setState(next)
        // Labels can become available only once an explicit test opens the stream.
        if (next.opening) refresh()
      },
      onMeter(level, seconds) {
        if (mounted) setMeter({ level, seconds })
      },
    })
    service.current = controller
    const unsubscribe = bridge.onInterrupt(controller.interrupt)
    const visibility = () => { if (document.hidden) controller.cancel() }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', controller.cancel)
    return () => {
      mounted = false
      enumeration.current++
      service.current = null
      controller.cancel()
      unsubscribe()
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', controller.cancel)
    }
  }, [])

  return {
    ...state, ...meter, devices, selected, select, refresh, message,
    start(event) {
      if (event.isTrusted && !document.hidden) service.current?.start(selected)
    },
    cancel: () => service.current?.cancel(),
    stop: () => service.current?.stop(),
  }
}
