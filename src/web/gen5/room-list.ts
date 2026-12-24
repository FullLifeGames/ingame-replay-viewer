// The list of what Black 2 does not show of the battle (#241), in Showdown's battle room (#247). The
// game fills the frame, so the list has no place beside it: a button in the bar names it with its
// count and opens it over the game's area, and the same button or Escape closes it. The game runs on
// beneath it. The button shows once the list has a row. The page writes the list as it does in a tab
// of its own (not-shown-view.ts), and this module follows what stands there.
import { element } from '../practice/elements.ts'

const PAGE = 'the list in the battle room'

export interface RoomList {
  /** Gives the keys to the list while it is open, else to the game. */
  readonly keys: () => void
}

export function roomList(focusGame: () => void): RoomList {
  const button = element(PAGE, 'room-not-shown', HTMLButtonElement)
  const list = element(PAGE, 'beside', HTMLElement)
  // Takes the focus, so the arrows scroll it and no key reaches the game beneath.
  list.tabIndex = -1
  let open = false
  const keys = () => {
    if (open) list.focus()
    else focusGame()
  }
  const set = (next: boolean) => {
    open = next
    list.classList.toggle('room-open', open)
    button.setAttribute('aria-expanded', String(open))
  }
  const read = () => {
    const rows = list.querySelector('#not-shown-rows li, #not-shown-apart-rows li') !== null
    button.hidden = !rows
    const heading = list.querySelector('#not-shown')?.textContent ?? ''
    if (button.textContent !== heading) button.textContent = heading
    if (!rows && open) set(false)
  }
  new MutationObserver(read).observe(list, { childList: true, subtree: true, characterData: true })
  read()
  button.addEventListener('click', () => {
    set(!open)
    keys()
  })
  window.addEventListener(
    'keydown',
    (event) => {
      if (!open || event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      set(false)
      focusGame()
    },
    true,
  )
  return { keys }
}
