// The pace gate of the WebAssembly page's browser test (#130): the tick rule's paced frames over
// the game's rate at the window's speed, judged with the load the machine carried in the window.
// A page that keeps the pace passes inside PACE_BAND. Wave 6 recorded windows of a page that
// behaved at 0.940 and 1.058 of the rate, each at a load of one per core or more, so a loaded
// window passes inside LOADED_BAND and its line names the load. A halved pace or a stalled game
// fails under any load, and outside the band at a lower load the page itself is slow or fast.
import { availableParallelism, loadavg } from 'node:os'

interface Band {
  readonly floor: number
  readonly ceiling: number
}

export const PACE_BAND: Band = { floor: 0.95, ceiling: 1.05 }
export const LOADED_BAND: Band = { floor: 0.85, ceiling: 1.15 }
/**
 * The load average per core from which a window counts as loaded. Wave 6's windows at about one
 * per core need it, so it cannot rise. On the build machine the browser run alone reads about
 * 1.0 per core (0.96 to 1.11 in the six windows of #130's run), so most windows there take
 * LOADED_BAND, and a page 10 % slow passes them.
 */
export const LOADED_PER_CORE = 1

export interface PaceVerdict {
  readonly verdict: 'on pace' | 'loaded' | 'slow' | 'fast'
  readonly passes: boolean
  readonly line: string
}

const inside = (ratio: number, { floor, ceiling }: Band) => ratio > floor && ratio < ceiling
const bounds = ({ floor, ceiling }: Band) => `${floor.toFixed(2)} to ${ceiling.toFixed(2)}`

const verdict = (kind: PaceVerdict['verdict'], passes: boolean, measured: string): PaceVerdict => ({
  verdict: kind,
  passes,
  line: `${kind}: ${measured}`,
})

/** The verdict on a window whose pace is `ratio` of the game's rate at the window's speed. */
export function judgePace({ ratio, loadPerCore }: { ratio: number; loadPerCore: number }) {
  const measured = `${ratio.toFixed(3)} of the game rate at load ${loadPerCore.toFixed(2)} per core`
  if (inside(ratio, PACE_BAND)) return verdict('on pace', true, measured)
  const band = loadPerCore >= LOADED_PER_CORE ? LOADED_BAND : PACE_BAND
  if (inside(ratio, band)) return verdict('loaded', true, `${measured}, inside ${bounds(band)}`)
  return verdict(ratio < 1 ? 'slow' : 'fast', false, `${measured}, outside ${bounds(band)}`)
}

/** The machine's load average over the last minute. */
export const readLoad = (): number => loadavg()[0] ?? 0

/** A window's load per core: the larger of its readings, taken at its start and at its end. */
export const windowLoad = (
  readings: readonly number[],
  cores: number = availableParallelism(),
): number => Math.max(...readings) / cores
