// The audio worklet of the viewer (#35): one processor that plays the run's audio ring, resampled
// from the mixer's rate to the audio context's and held at the latency cap (ringProcessor in
// port-sound.ts). It runs on the audio thread. The ring is the one the worker fills, or, for a game
// on the page's own thread, one of its own that the page fills over the port (#248).
// The e2e covers it, as it covers the page's wiring.
import { AUDIO_PROCESSOR, type AudioProcessorOptions } from './audio'
import { type PortedOptions, ringProcessor, type SoundProcessor } from './port-sound'

// The names of the AudioWorkletGlobalScope, which TypeScript's DOM library leaves out.
declare const sampleRate: number
declare class AudioWorkletProcessor {
  readonly port: MessagePort
}
interface Options {
  processorOptions: AudioProcessorOptions | PortedOptions
}
declare function registerProcessor(
  name: string,
  processor: new (options: Options) => AudioWorkletProcessor,
): void

// The page sends AUDIO_STOP when its run ends; a processor that returns false goes away.
class RingProcessor extends AudioWorkletProcessor {
  private readonly played: SoundProcessor

  constructor({ processorOptions }: Options) {
    super()
    this.played = ringProcessor(processorOptions, sampleRate, (report) => {
      this.port.postMessage(report)
    })
    this.port.onmessage = ({ data }: MessageEvent<unknown>) => {
      this.played.receive(data)
    }
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    return this.played.process(outputs)
  }
}

registerProcessor(AUDIO_PROCESSOR, RingProcessor)
