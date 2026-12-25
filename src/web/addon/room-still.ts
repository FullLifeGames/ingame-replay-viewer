// Showdown's info box under a resting mouse (#248). The player clicks a lead or a pick, Showdown
// puts its next buttons under the mouse, the browser sends a `mouseover` without a move, and
// Showdown opens its box, which lies above our frame and hides the game's menu for as long as the
// player plays by keys. Such a box stays hidden over the frame until the mouse moves
// (room-css.ts). The class goes on our own box: Showdown's nodes are read and never changed. The
// browser's `mousemove` after such a change may name the same place, so places are compared. They
// come from mouse events alone: on a scaled display Chromium gives a `pointerdown` fractions of a
// pixel and the `mouseover` after it whole ones.

/** Listens on Showdown's page and marks our frame while the last `mouseover` came without a move. */
export function watchStill(document: Document): void {
  let last: string | undefined
  let still = false
  const moved = ({ screenX, screenY }: MouseEvent): boolean => {
    const at = `${String(screenX)} ${String(screenY)}`
    const other = at !== last
    last = at
    return other
  }
  const on = <Type extends keyof DocumentEventMap>(
    type: Type,
    heard: (event: DocumentEventMap[Type]) => void,
  ) => {
    const marked = (event: DocumentEventMap[Type]) => {
      heard(event)
      document.getElementById('irv-room')?.classList.toggle('irv-still', still)
    }
    document.addEventListener(type, marked, { capture: true, passive: true })
  }
  on('mouseover', (event) => {
    still = !moved(event)
  })
  on('mousemove', (event) => {
    if (moved(event)) still = false
  })
  on('mousedown', (event) => {
    moved(event)
    still = false
  })
  // A keyboard user who tabs to a button gets its box by the focus.
  on('keydown', () => {
    still = false
  })
}
