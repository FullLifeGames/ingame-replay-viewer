// The battle room in Showdown's page, as the view looks at it (#247). Both clients give a room's
// element the ID `room-<room>` and the scene the class `battle`. The room is out of sight while its
// scene has no box: another room shows, or the client took the room's panel out. The new client
// draws the player's controls into the scene, in an `.overlay-controls`, where the room is low or
// the player chose such a layout. Else both clients draw them in `.battle-controls`: under the
// scene, or in a low window of the old client in a strip over the scene's foot, which only their
// place tells (#270). The new client gives an open request, the wait for the other player and Skip
// their words in a `.whatdo` (#257). The old one does so for a request alone, and puts the wait with
// its Cancel into a `.controls`, as it does the request. Its Skip and Timer, while a turn plays,
// stand in neither, and under the scene in a low window too. The new one puts its controls into the
// chat, a `.battle-log`, in a narrow room. These nodes are read and never changed. The change check
// watches the names.

import type { Box } from './room-place'
import type { RoomSight } from './room-view'

/** The inputs that hold no text of the player's. */
const NOT_TEXT = 'button checkbox color file hidden image radio range reset submit'.split(' ')

/** The focused element, as far as it is a text field. */
interface Focused {
  readonly tagName: string
  readonly type?: string
  readonly value?: string
  readonly isContentEditable?: boolean
  readonly textContent?: string | null
}

function fieldText({ tagName, type = '', value, isContentEditable, textContent }: Focused): string {
  if (isContentEditable === true) return textContent ?? ''
  if (tagName === 'TEXTAREA' || (tagName === 'INPUT' && !NOT_TEXT.includes(type))) {
    return value ?? ''
  }
  return ''
}

/** The player is typing: a text field has the focus and holds text, in any panel of the page. An
 * empty one does not count, since both clients put the focus into the empty chat box by
 * themselves, the new one at a press of its own buttons. */
export function typingIn(document: Pick<Document, 'activeElement'>): boolean {
  const focused = document.activeElement as Focused | null
  return focused !== null && fieldText(focused).trim() !== ''
}

/** What tells where Showdown puts the controls of a request and of a wait. */
const WORDS = '.battle-controls :is(.whatdo, .controls)'

/** Where Showdown's controls stand in `room`, whose scene is `scene`. The chat scrolls its controls
 * under its own edge, so their place says nothing there. */
function controlsIn(
  room: Element,
  scene: Box,
): Pick<RoomSight, 'overlaid' | 'buttons'> & { readonly flush: boolean; readonly bare: boolean } {
  const flush = room.querySelector('.battle-log .battle-controls') !== null
  const words = room.querySelector(WORDS)?.getBoundingClientRect()
  const inStrip = !flush && words !== undefined && words.top < scene.top + scene.height
  const overlaid = inStrip || room.querySelector('.overlay-controls') !== null
  const buttons = overlaid ? 'inside' : words && 'under'
  const button = room.querySelector('.battle-controls button')
  const bare = buttons === undefined && button !== null && button.getClientRects().length > 0
  return { flush, overlaid, buttons, bare }
}

/** The room `room` as `document` shows it, or none while it is out of sight. */
export function sightOf(
  document: Pick<Document, 'getElementById' | 'activeElement'>,
  room: string,
): RoomSight | undefined {
  const element = document.getElementById(`room-${room}`)
  const scene = element?.querySelector('.battle')
  if (!element || !scene || scene.getClientRects().length === 0) return undefined
  const box = scene.getBoundingClientRect()
  return {
    scene: box,
    room: element.getBoundingClientRect(),
    focused: element.contains(document.activeElement),
    ...controlsIn(element, box),
  }
}
