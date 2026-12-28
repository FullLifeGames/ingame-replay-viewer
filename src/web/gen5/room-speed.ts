// The speed in Showdown's battle room (#266): in the panel under the name "Black 2", one line of
// figures (src/gen5/figures.ts) and a button that copies it. The line follows the game while the
// panel is open. The frame has no `clipboard-write` of its own (../addon/room-frame.ts), so where
// the browser refuses the clipboard, the button selects the line, copies the selection and lets it go;
// where it refuses that too, the line stays selected for the player's own keys.

const REFRESH_MS = 1000
export const COPIED = 'Copied.'
export const COPY_BY_HAND = 'This browser blocked the copy. The line is selected: press Ctrl+C.'

/** Copies `text`, which `line` holds; false where the browser allows neither way. */
async function copy(text: string, line: HTMLElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const selection = window.getSelection()
    selection?.selectAllChildren(line)
    // The older way, for a frame that may not write the clipboard.
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    const copied = document.execCommand('copy')
    // A line left selected would no longer follow the game.
    if (copied) selection?.removeAllRanges()
    return copied
  }
}

/** Whether the player holds a selection in `line`, which a new text would take away. */
function selectedIn(line: HTMLElement): boolean {
  const selection = window.getSelection()
  if (!selection || selection.isCollapsed) return false
  return line.contains(selection.anchorNode)
}

/** Puts the line and its button into `panel`, which `opener` opens; `figures` gives the line. */
export function roomSpeed(panel: HTMLElement, opener: HTMLElement, figures: () => string): void {
  const line = document.createElement('p')
  line.id = 'room-speed'
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = 'Copy the speed'
  const said = document.createElement('p')
  said.id = 'room-speed-said'
  panel.append(line, button, said)
  const write = () => {
    if (panel.classList.contains('room-open') && !selectedIn(line)) line.textContent = figures()
  }
  // After the panel's own listener, so the panel is open by now.
  opener.addEventListener('click', () => {
    said.textContent = ''
    write()
  })
  window.setInterval(write, REFRESH_MS)
  button.addEventListener('click', () => {
    const text = figures()
    line.textContent = text
    void copy(text, line).then((copied) => {
      said.textContent = copied ? COPIED : COPY_BY_HAND
    })
  })
}
