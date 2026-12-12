// Phrases for the rooms and Gravity (#171), the lines of the pinned expansion's scripts. A room's
// move prints from `gRoomsStringIds` after its animation (BattleScript_EffectTrickRoom,
// BattleScript_EffectMagicRoom, which Wonder Room shares): the start, or the end when the room was
// up already. Gravity's move prints its start (BattleScript_MoveEffectGravity), then grounds each
// Pokémon in the air with a line of its own. At the end of a turn each prints its end (BattleScript_TrickRoomEnds,
// BattleScript_GravityEnds and the others).
import { toID } from '@pkmn/dex'

import type { Effect } from '../../script/types'
import { type Mon, nameAtStart } from './names'
import { type Phrase, tagged } from './template'

export const ROOM_TEMPLATES = {
  // The room's user as B_ATK.
  trickRoom: tagged('STRINGID_PKMNTWISTEDDIMENSIONS', (who: Mon) => {
    return `${nameAtStart(who)} twisted the dimensions!`
  }),
  trickRoomEnd: tagged(
    'STRINGID_TRICKROOMENDS',
    () => 'The twisted dimensions returned to normal!',
  ),
  gravity: tagged('STRINGID_GRAVITYINTENSIFIED', () => 'Gravity intensified!'),
  gravityEnd: tagged('STRINGID_GRAVITYENDS', () => 'Gravity returned to normal!'),
  // Each Pokémon in the air as B_DEF, after Gravity's start.
  gravityGrounding: tagged('STRINGID_GRAVITYGROUNDING', (who: Mon) => {
    return `${nameAtStart(who)} fell from the sky due to the gravity!`
  }),
  magicRoom: tagged('STRINGID_HELDITEMSLOSEEFFECTS', () => {
    return "It created a bizarre area in which Pokémon's held items lose their effects!"
  }),
  magicRoomEnd: tagged('STRINGID_MAGICROOMENDS', () => {
    return "Magic Room wore off, and held items' effects returned to normal!"
  }),
  wonderRoom: tagged('STRINGID_SWAPSDEFANDSPDEFOFALLPOKEMON', () => {
    return 'It created a bizarre area in which Defense and Sp. Def stats are swapped!'
  }),
  wonderRoomEnd: tagged('STRINGID_WONDERROOMENDS', () => {
    return 'Wonder Room wore off, and Defense and Sp. Def stats returned to normal!'
  }),
}

const R = ROOM_TEMPLATES

type RoomPhase = 'start' | 'end'

/** A room's line in one phase; the start of Trick Room names its user, and has none without. */
type RoomLine = (user: Mon | undefined) => string | undefined

/** The rooms' and Gravity's lines by @pkmn's ID of the move that sets each. */
const ROOMS: Readonly<Record<string, Readonly<Record<RoomPhase, RoomLine>>>> = {
  trickroom: { start: (user) => user && R.trickRoom.render(user), end: R.trickRoomEnd.render },
  gravity: { start: R.gravity.render, end: R.gravityEnd.render },
  magicroom: { start: R.magicRoom.render, end: R.magicRoomEnd.render },
  wonderroom: { start: R.wonderRoom.render, end: R.wonderRoomEnd.render },
}

/**
 * The line of a room or Gravity as it starts, by its user, or as it ends; none for another
 * condition, or for Trick Room's start without its user.
 */
export function roomText(room: Effect, phase: RoomPhase, user?: Mon): Phrase | undefined {
  const text = ROOMS[toID(room.name)]?.[phase](user)
  return text === undefined ? undefined : { text }
}

/** The line of a Pokémon that Gravity brings down from the air. */
export const gravityGrounded = (who: Mon): Phrase => ({ text: R.gravityGrounding.render(who) })
