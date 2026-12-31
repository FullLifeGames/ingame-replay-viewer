// Whether a part of Showdown's page lies under our frame in the battle room or stands out round it
// (#268), for the specs and the runs that look at it. At a ratio such as 1.25 a box of the page can
// come a part of a CSS pixel short of the edge that it stands at, with no pixel of the screen to
// show it.
import type { Box } from '../src/web/addon/room-place.ts'

/** How far `a` and `b` lie over each other, in CSS pixels: the smaller of the two directions, and 0
 * up to half a pixel. It runs in Showdown's page too, handed there as its text, so it names nothing
 * outside itself. */
export function overlapOf(a: Box, b: Box): number {
  const across = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left)
  const down = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top)
  const over = Math.min(across, down)
  return over > 0.5 ? over : 0
}

/** How far `inner` stands out past `outer` on any side, in CSS pixels; 0 up to half a pixel. */
export function outsideOf(inner: Box, outer: Box): number {
  const out = Math.max(
    outer.left - inner.left,
    outer.top - inner.top,
    inner.left + inner.width - outer.left - outer.width,
    inner.top + inner.height - outer.top - outer.height,
  )
  return out > 0.5 ? out : 0
}
