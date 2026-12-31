// What the run of the larger frame judges of Black 2's speed (#268, gen5-room-large.ts): the core's
// time a frame and the rate over the last minute, out of the page's own speed line (#266), with the
// size at which the picture stood then. Pure.
import type { Verdict } from './live-room-blocks.ts'

export interface Sample {
  readonly coreMs: number
  readonly fps: number
  readonly shown: string
}

const LIMIT_PERCENT = 7

/** The sample in the speed line `line`; none where it has nothing measured. */
export function sampleOf(line: string): Sample | undefined {
  const core = /ms a frame: ([\d.]+) in the core/.exec(line)?.[1]
  const fps = /([\d.]+) over \d+ s \(a DS/.exec(line)?.[1]
  const shown = /shown at (\d+x\d+)/.exec(line)?.[1]
  if (core === undefined || fps === undefined || shown === undefined) return undefined
  return { coreMs: Number(core), fps: Number(fps), shown }
}

const middle = (list: readonly number[]): number =>
  [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0

const said = (samples: readonly Sample[], of: 'coreMs' | 'fps') =>
  samples.map((one) => one[of].toFixed(1)).join(', ')

export function speedVerdict(large: readonly Sample[], small: readonly Sample[]): Verdict {
  if (large.length === 0 || small.length === 0) return { ok: false, saw: 'no sample of both sizes' }
  const sizes = new Set(large.map(({ shown }) => shown))
  if (small.some(({ shown }) => sizes.has(shown))) {
    return { ok: false, saw: 'both sizes showed one picture' }
  }
  const [one, two] = [large, small].map((of) => middle(of.map(({ coreMs }) => coreMs)))
  const [bigger = 0, smaller = 0] = [one, two]
  const percent = Math.round((1000 * Math.abs(bigger - smaller)) / smaller) / 10
  const saw =
    `ms a frame in the core, larger ${said(large, 'coreMs')}; smaller ${said(small, 'coreMs')}; ` +
    `middles ${bigger.toFixed(1)} against ${smaller.toFixed(1)}, ${percent.toFixed(1)} % apart`
  return { ok: percent < LIMIT_PERCENT, saw }
}

/** The frames a second of both sizes, which get no verdict. */
export const rateLine = (large: readonly Sample[], small: readonly Sample[]): string =>
  `frames a second, larger ${said(large, 'fps')}; smaller ${said(small, 'fps')}. They get no ` +
  'verdict: this machine draws WebGL in software, so a larger picture costs it frames'
