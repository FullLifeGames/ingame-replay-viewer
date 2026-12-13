// The probe of a trainer over another field (#198). A terrain still up at END keeps its background
// behind the outro's trainer, so the field is not the intro's, and a trainer's clear pixels show a
// field that differs between the two frames. The placed probe's drop in differing pixels then has
// no sharp bottom, and it passes a frame with no trainer at all, since the mon left. This probe
// counts the other way: the pixels of the intro's trainer region that equal the frame after's
// region, at each sideways offset. Over another field only the trainer's own pixels can match, and
// they line up at one offset: at the trainer's place, where the count must stand highest. A frame
// with no trainer, a fading frame or a black one shares almost nothing with the intro.
import { colourAt } from './rom-shot-placed.ts'
import type { PlacedCheck } from './rom-shot-placed.ts'
import type { Frame, Verdict } from './rom-shot-probes.ts'

export type TrainerCheck = Omit<PlacedCheck, 'probe'> & { probe: 'trainer' }

// Measured on the outro frames of 996209, 2720868989 and 2724414270, all three with a terrain up:
// the near trainer shares 1344 pixels in place and 759 a pixel off (0.56), the far one 811 and 231
// (0.28). The same win frames, which show the field with no trainer, share 0, 1 and 7 in place and
// 19 at most at any offset.
const FLOOR = 400
const SHARP_SHARE = 0.75

function matchingAt(before: Frame, after: Frame, check: TrainerCheck, offset: number): number {
  const { from, to } = check
  let count = 0
  for (let y = 0; y < to.height; y++) {
    for (let x = 0; x < to.width; x++) {
      const was = colourAt(before, from.x + offset + x, from.y + y)
      if (colourAt(after, to.x + x, to.y + y) === was) count++
    }
  }
  return count
}

/** The matching pixels at each offset from -reach to reach; the window must stay on the frame. */
export function trainerCounts(before: Frame, after: Frame, check: TrainerCheck): number[] {
  const { from, to, reach } = check
  if (from.width !== to.width || from.height !== to.height) {
    throw new Error('the trainer probe needs two regions of one size')
  }
  if (from.x - reach < 0 || from.x + from.width + reach > before.width) {
    throw new Error(`the trainer probe's window leaves the frame at a reach of ${String(reach)}`)
  }
  const offsets = Array.from({ length: 2 * reach + 1 }, (_, i) => i - reach)
  return offsets.map((offset) => matchingAt(before, after, check, offset))
}

function whereShifted(shift: number): string {
  const pixels = Math.abs(shift) === 1 ? '1 pixel' : `${String(Math.abs(shift))} pixels`
  return `${pixels} ${shift > 0 ? 'right' : 'left'} of its place`
}

export function trainerVerdict(before: Frame, after: Frame, check: TrainerCheck): Verdict {
  const counts = trainerCounts(before, after, check)
  const { reach } = check
  const at = counts[reach] ?? 0
  const best = Math.max(...counts)
  const others = counts.filter((_, offset) => offset !== reach)
  const nextBest = Math.max(...others)
  const detail = `${String(at)} pixels match in place, ${String(nextBest)} at the next best offset`
  if (best < FLOOR) {
    return {
      pass: false,
      detail: `${detail}; the most is ${String(best)}, under the floor of ${String(FLOOR)}`,
    }
  }
  if (best > at) {
    const shift = reach - counts.indexOf(best)
    return { pass: false, detail: `${detail}; the best match stands ${whereShifted(shift)}` }
  }
  return { pass: nextBest <= SHARP_SHARE * at, detail }
}
