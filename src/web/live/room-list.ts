// The list of what the game does not show of the battle (#241), in Showdown's battle room (#247). The
// game fills the frame, so the list has no place beside it: a button in the bar names it with its
// count and opens it over the game's area (room-panel.ts). The button shows once the list has a row.
// The page writes the list as it does in a tab of its own (../not-shown-view.ts), and this module
// follows what stands there.
import { element } from '../practice/elements.ts'
import type { RoomPanels } from './room-panel.ts'

const PAGE = 'the list in the battle room'

export function roomList(panels: RoomPanels): void {
  const button = element(PAGE, 'room-not-shown', HTMLButtonElement)
  const list = element(PAGE, 'beside', HTMLElement)
  const close = panels.add(button, list)
  const read = () => {
    const rows = list.querySelector('#not-shown-rows li, #not-shown-apart-rows li') !== null
    button.hidden = !rows
    const heading = list.querySelector('#not-shown')?.textContent ?? ''
    if (button.textContent !== heading) button.textContent = heading
    if (!rows) close()
  }
  new MutationObserver(read).observe(list, { childList: true, subtree: true, characterData: true })
  read()
}
