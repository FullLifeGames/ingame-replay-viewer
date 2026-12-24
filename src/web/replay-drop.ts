// Files dragged onto a page with a replay's drop box (#220, #242). The box hands a dropped file to
// the page's replay loader and shows that a file hangs over it, and no drop elsewhere opens the
// file in place of the page, which would lose the running game, or loads it into the game.

import './replay-drop.css'

const carriesFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') === true

/** Takes the event from the browser; `effect` is what the pointer then promises. */
function claim(event: DragEvent, effect: 'copy' | 'none'): void {
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = effect
}

/** A file that no element takes: an enabled file field takes its own. */
function guard(event: DragEvent): void {
  if (event.defaultPrevented || !carriesFiles(event)) return
  const { target } = event
  if (target instanceof HTMLInputElement && target.type === 'file' && !target.disabled) return
  claim(event, 'none')
}

/** EmulatorJS loads a file dropped on its game as a savestate. The page claims the drag on its
 * way down, so the game's listeners never hear of it. */
export function guardGame(game: HTMLElement | null): void {
  for (const type of ['dragenter', 'dragover', 'dragleave', 'drop'] as const) {
    game?.addEventListener(
      type,
      (event) => {
        if (!carriesFiles(event)) return
        claim(event, 'none')
        event.stopPropagation()
      },
      true,
    )
  }
}

/** The class of the box while a file hangs over it and it takes one. */
const OVER = 'file-over'

function markOver(zone: HTMLElement, open: () => boolean): void {
  const mark = (event: DragEvent) => {
    if (carriesFiles(event)) zone.classList.toggle(OVER, open())
  }
  const unmark = () => {
    zone.classList.remove(OVER)
  }
  zone.addEventListener('dragenter', mark)
  zone.addEventListener('dragover', mark)
  // A move onto a child of the box fires a leave too.
  zone.addEventListener('dragleave', (event) => {
    if (!zone.contains(event.relatedTarget as Node | null)) unmark()
  })
  zone.addEventListener('drop', unmark)
  zone.addEventListener('dragend', unmark)
}

/** Hands the first file dropped on `zone` to `take` while `open` says so. */
export function wireDrop(
  zone: HTMLElement | null,
  open: () => boolean,
  take: (file: File) => void,
): void {
  if (zone) markOver(zone, open)
  zone?.addEventListener('dragover', (event) => {
    if (carriesFiles(event)) claim(event, open() ? 'copy' : 'none')
  })
  zone?.addEventListener('drop', (event) => {
    if (!carriesFiles(event)) return
    claim(event, 'copy')
    const file = event.dataTransfer?.files[0]
    if (file !== undefined && open()) take(file)
  })
  document.addEventListener('dragover', guard)
  document.addEventListener('drop', guard)
}
