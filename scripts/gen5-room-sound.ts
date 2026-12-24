// The game's sound in the frame (#247): whether the browser runs its audio context after the press,
// which click it needed, and whether the samples that reach the speakers are more than zeros. The
// samples come from an analyser beside the context's own output, so nothing the player hears
// changes. A machine without a sound device never runs a context; then the core stands still at its
// normal pace, and the run says so without a verdict.
import type { GamePage } from './gen5-live-page.ts'
import { pause } from './gen5-live-waits.ts'

/** The web audio parts the look touches; the scripts compile without the DOM types. */
interface Analyser {
  fftSize: number
  getFloatTimeDomainData(into: Float32Array): void
  disconnect(): void
}
interface OutputNode {
  connect(to: Analyser): void
  disconnect(from: Analyser): void
}
interface SoundScope {
  EJS_emulator?: {
    gameManager?: {
      Module: {
        AL?: {
          currentCtx?: {
            gain?: OutputNode
            audioCtx?: { state: string; createAnalyser(): Analyser }
          }
        }
      }
    }
  }
  navigator: { getAutoplayPolicy?: (of: string) => string }
}

/** The state of the game's audio context (`none` before it has one), and whether the browser says
 * that this page may play sound; none where it has no word for it. */
export interface SoundState {
  readonly state: string
  readonly policy: string | undefined
}

export const soundState = (p: GamePage): Promise<SoundState> =>
  p.evaluate(() => {
    const scope = globalThis as unknown as SoundScope
    const context = scope.EJS_emulator?.gameManager?.Module.AL?.currentCtx?.audioCtx
    return {
      state: context?.state ?? 'none',
      policy: scope.navigator.getAutoplayPolicy?.('audiocontext'),
    }
  })

/** One look at the samples: how many, how many are not zero, and the loudest. */
export interface Samples {
  readonly count: number
  readonly heard: number
  readonly peak: number
}

/** Runs in the page: the samples of `looks` looks, `every` ms apart. */
async function samplesIn([looks, every]: readonly [number, number]): Promise<Samples[]> {
  const scope = globalThis as unknown as SoundScope
  const context = scope.EJS_emulator?.gameManager?.Module.AL?.currentCtx
  if (context?.audioCtx === undefined || context.gain === undefined) return []
  const analyser = context.audioCtx.createAnalyser()
  analyser.fftSize = 2048
  context.gain.connect(analyser)
  const list: Samples[] = []
  const into = new Float32Array(analyser.fftSize)
  for (let at = 0; at < looks; at += 1) {
    await new Promise((resolve) => setTimeout(resolve, every))
    analyser.getFloatTimeDomainData(into)
    const loud = into.map(Math.abs)
    const heard = loud.filter((value) => value > 0).length
    list.push({ count: into.length, heard, peak: loud.reduce((a, b) => Math.max(a, b), 0) })
  }
  context.gain.disconnect(analyser)
  return list
}

const LOOKS = 40
const EVERY_MS = 100

export const readSamples = (p: GamePage): Promise<Samples[]> =>
  p.evaluate(samplesIn, [LOOKS, EVERY_MS] as const)

/** Whether the looks heard anything, and the line on them. */
export function heardIn(looks: readonly Samples[]): { ok: boolean; line: string } {
  if (looks.length === 0) return { ok: false, line: 'the game has no output to listen at' }
  const sum = (of: (one: Samples) => number) => looks.reduce((all, one) => all + of(one), 0)
  const share = Math.round((100 * sum((one) => one.heard)) / sum((one) => one.count))
  const peak = Math.max(...looks.map((one) => one.peak))
  return {
    ok: peak > 0,
    line: `${String(share)} % of the samples are not zero, the loudest is ${peak.toFixed(3)}`,
  }
}

/** Whether a context that stays suspended is this machine's: the browser lets the page play, or the
 * run clicked the game and the context still stands. */
export const noDevice = ({ state, policy }: SoundState, clicked: boolean): boolean =>
  state === 'suspended' && (policy === 'allowed' || (policy === undefined && clicked))

const STATE_MS = 15_000

/** The state once the context runs, or as it stands after STATE_MS. */
export async function settledSound(p: GamePage, ms = STATE_MS): Promise<SoundState> {
  const until = Date.now() + ms
  for (;;) {
    const now = await soundState(p)
    if (now.state === 'running' || Date.now() >= until) return now
    await pause(500)
  }
}
