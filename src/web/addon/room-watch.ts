// The battle room in Showdown's page, as the view looks at it (#247). Both clients give a room's
// element the ID `room-<room>` and the scene the class `battle`. The room is out of sight while its
// scene has no box: another room shows, or the client took the room's panel out. These nodes are
// read and never changed. The change check watches both names.

import type { RoomSight } from './room-view'

/** The room `room` as `document` shows it, or none while it is out of sight. */
export function sightOf(
  document: Pick<Document, 'getElementById' | 'activeElement'>,
  room: string,
): RoomSight | undefined {
  const element = document.getElementById(`room-${room}`)
  const scene = element?.querySelector('.battle')
  if (!element || !scene || scene.getClientRects().length === 0) return undefined
  return {
    scene: scene.getBoundingClientRect(),
    room: element.getBoundingClientRect(),
    focused: element.contains(document.activeElement),
  }
}
