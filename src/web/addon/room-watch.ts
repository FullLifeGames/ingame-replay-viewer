// The battle room in Showdown's page, as the view looks at it (#247). Both clients give a room's
// element the ID `room-<room>` and the scene the class `battle`. The room is out of sight while its
// scene has no box: another room shows, or the client took the room's panel out. The new client
// draws the player's controls into the scene, in an `.overlay-controls`, where the room is low or
// the player chose such a layout. Under the scene both clients draw them in `.battle-controls`,
// with the open request's words in a `.whatdo` (#257); the new one puts them into the chat, a
// `.battle-log`, in a narrow room. These nodes are read and never changed. The change check watches
// the names.

import type { Buttons } from '../live/room-port'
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

/** Where the controls of an open request stand in the room, or none while no request shows. */
function buttonsIn(room: Element, overlaid: boolean): Buttons | undefined {
  if (overlaid) return 'inside'
  return room.querySelector('.battle-controls .whatdo') === null ? undefined : 'under'
}

/** The room `room` as `document` shows it, or none while it is out of sight. */
export function sightOf(
  document: Pick<Document, 'getElementById' | 'activeElement'>,
  room: string,
): RoomSight | undefined {
  const element = document.getElementById(`room-${room}`)
  const scene = element?.querySelector('.battle')
  if (!element || !scene || scene.getClientRects().length === 0) return undefined
  const overlaid = element.querySelector('.overlay-controls') !== null
  return {
    scene: scene.getBoundingClientRect(),
    room: element.getBoundingClientRect(),
    focused: element.contains(document.activeElement),
    overlaid,
    buttons: buttonsIn(element, overlaid),
    flush: element.querySelector('.battle-log .battle-controls') !== null,
  }
}
