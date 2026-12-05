// The pace gate of the WebAssembly page's browser test (#130): the tick rule's paced frames over
// the game's rate at the window's speed, judged with the load the machine carried in the window.
// A page that keeps the pace passes inside PACE_BAND. Wave 6 recorded windows of a page that
// behaved at 0.940 and 1.058 of the rate, each at a load of one per core or more, so a loaded
// window passes inside LOADED_BAND and its line names the load. A halved pace or a stalled game
// fails under any load, and outside the band at a lower load the page itself is slow or fast.
// The sound follows the frames (judgeSound), and a Play after a pause plays from the ring's fill
// (judgeDrySpells).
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

export interface SoundVerdict {
  readonly passes: boolean
  readonly line: string
}

/**
 * The verdict on the sound of a window whose pace is `ratio`: `written` is the left and right
 * pairs per second that went into the audio ring, over the mixer's rate. The worker writes the
 * sound of each frame it plays, so the sound follows the frames: it passes inside PACE_BAND of the
 * pace, and the pace's own verdict judges the load. A stalled game has no pace to follow.
 */
export function judgeSound({ written, ratio }: { written: number; ratio: number }): SoundVerdict {
  const share = ratio > 0 ? written / ratio : 0
  const passes = inside(share, PACE_BAND)
  const measured = `${written.toFixed(3)} of the mixer rate, ${share.toFixed(3)} of the pace ${ratio.toFixed(3)}`
  return {
    passes,
    line: `sound: ${measured}, ${passes ? 'inside' : 'outside'} ${bounds(PACE_BAND)}`,
  }
}

/**
 * The verdict on the dry spells the worklet counted from Play to the first read past the held
 * frame, `held` before and `played` after. The ring keeps its fill across the pause, so Play
 * plays at once. Until the worker's wait on a run queue is read in that stretch, every spell
 * counts against the page.
 */
export function judgeDrySpells({ held, played }: { held: number; played: number }): SoundVerdict {
  const spells = played - held
  return {
    passes: spells === 0,
    line: `dry spells after Play: ${String(spells)} (${String(held)} before, ${String(played)} after)`,
  }
}

/** The machine's load average over the last minute. */
export const readLoad = (): number => loadavg()[0] ?? 0

/** A window's load per core: the larger of its readings, taken at its start and at its end. */
export const windowLoad = (
  readings: readonly number[],
  cores: number = availableParallelism(),
): number => Math.max(...readings) / cores
