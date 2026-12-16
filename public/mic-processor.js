/* global AudioWorkletProcessor, registerProcessor, sampleRate */

/**
 * AudioWorklet processor for capturing microphone audio.
 * Streams ALL audio to the server - the server's built-in VAD handles speech detection.
 */
class MicProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    // Send 40 ms per frame at the microphone's sample rate.
    this.bufferSize = Math.round(sampleRate * 0.04);
    this.audioBuffer = new Float32Array(this.bufferSize);
    this.bufferIndex = 0;
  }

  process(inputs) {
    const channelData = inputs[0]?.[0];
    if (!channelData) return true;

    for (const sample of channelData) {
      this.audioBuffer[this.bufferIndex++] = sample;
      if (this.bufferIndex === this.bufferSize) {
        this.port.postMessage({ type: 'audio', data: this.audioBuffer }, [this.audioBuffer.buffer]);
        this.audioBuffer = new Float32Array(this.bufferSize);
        this.bufferIndex = 0;
      }
    }
    return true;
  }
}

registerProcessor('mic-processor', MicProcessor);
