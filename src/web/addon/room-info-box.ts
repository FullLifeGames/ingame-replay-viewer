// Showdown's info box over the game (#248). The box lies above our frame, and Showdown leaves it
// there without a player who wants it: it puts its next buttons under the resting mouse, whose box
// opens without a move, or it takes the button away under the mouse, whose box then never closes.
// Either hides the game's menu for as long as the player plays by keys. So the box shows over the
// frame while the player hovers one of Showdown's elements that open it, and once the player locked
// it by a long press (room-css.ts). The class goes on our own box: Showdown's nodes are read and
// never changed.
//
// A browser sends a `mouseover`, and may send a `mousemove`, when the page changes under a mouse that
// rests, so places are compared. They come from mouse events alone: on a scaled display Chromium
// gives a `pointerdown` fractions of a pixel and the `mouseover` after it whole ones.

/** Showdown's elements that open an info box. */
const OPENS = '.has-tooltip'

/** Whether an event came from one of them. The document itself is no element. */
function opens({ target }: Event): boolean {
  const element = target as Partial<Element> | null
  return (element?.closest?.(OPENS) ?? null) !== null
}

/** Listens on Showdown's page and marks our frame while the player hovers such an element. */
export function watchInfoBox(document: Document): void {
  let last: string | undefined
  let hover = false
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
      document.getElementById('irv-room')?.classList.toggle('irv-hover', hover)
    }
    document.addEventListener(type, marked, { capture: true, passive: true })
  }
  on('mouseover', (event) => {
    hover = moved(event) && opens(event)
  })
  on('mousemove', (event) => {
    if (moved(event)) hover = opens(event)
  })
  on('mousedown', (event) => {
    moved(event)
    hover = opens(event)
  })
  // The Tab key takes a keyboard user to a button, whose box opens by the focus.
  on('keydown', ({ key }) => {
    if (key === 'Tab') hover = true
  })
}
