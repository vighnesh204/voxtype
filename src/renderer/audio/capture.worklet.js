import { createAudioBuffer } from '../../core/audio/buffer.js'

class MicrophoneCapture extends AudioWorkletProcessor {
  constructor() {
    super()
    this.buffer = createAudioBuffer(sampleRate)
    this.port.onmessage = ({ data }) => this.finish(data === 'finish')
  }

  finish(validate) {
    if (!this.buffer) return
    const result = validate ? this.buffer.result() : null
    this.buffer.clear()
    this.buffer = null
    if (result) this.port.postMessage(result)
    this.port.close()
  }

  process(inputs) {
    if (!this.buffer) return false
    if (inputs[0]?.length && this.buffer.push(inputs[0])) this.finish(true)
    return Boolean(this.buffer)
  }
}

registerProcessor('voxtype-capture', MicrophoneCapture)
