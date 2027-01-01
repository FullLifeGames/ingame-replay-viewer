// The parts of the run in Showdown's battle room (#247) that read src/ modules of the pages and of
// the simulator, which import without extensions: the practice run's picks, a pick of a given kind,
// and the sentences the room's page says. scripts/gen5-room-run.ts loads it through Vite's module
// runner. Pure.
import { Dex, toID } from '@pkmn/dex'
import type { PRNG } from '@pkmn/sim'

import { CATCHING_UP } from '../src/web/gen5/live-words.ts'
import { NEXT_BELOW, TURN_BELOW } from '../src/web/gen5/room-lines.ts'
import { BLACK2 } from '../src/web/addon/room-game.ts'
import { keptLine } from '../src/web/live/room-kept.ts'
import { roomWords } from '../src/web/live/room-words.ts'
import {
  HELD_LINE,
  HELD_WAITS,
  OWN_LINE,
  OWN_WAITS,
  SENT_LINE,
} from '../src/web/practice/live-said.ts'
import { optionsOf } from './gen5-live-acts.ts'
import type { Option, Request } from './gen5-live-practice-picks.ts'

export * from './gen5-live-practice-picks.ts'

/** What the room's page says of a pick on Showdown, of a pick that went out, of the kept file, and
 * in the top screen (#257) of where to pick and of a pick made there, and while the game comes to
 * a battle past turn 1 (#260). `held` and `heldBelow` say the same as `own` and `ownBelow` of a pick
 * from before a reload (#270). */
export const ROOM_SAID = {
  own: roomWords(OWN_LINE),
  sent: roomWords(SENT_LINE),
  kept: keptLine(BLACK2.name),
  turnBelow: TURN_BELOW,
  nextBelow: NEXT_BELOW,
  ownBelow: OWN_WAITS,
  held: roomWords(HELD_LINE),
  heldBelow: HELD_WAITS,
  catching: roomWords(CATCHING_UP),
} as const

/** A pick of `kind` by the seed among the answers `request` takes, another than `not`; none where
 * there is none, and no switch while the foe may trap the front. */
export function pickFor(
  request: Request,
  kind: Option['game']['kind'],
  prng: PRNG,
  not?: string,
): Option | undefined {
  const trapped = request.requestType === 'move' && request.active[0]?.maybeTrapped === true
  if (kind === 'switch' && trapped) return undefined
  const options = optionsOf(request).filter(({ game, choice }) => {
    return game.kind === kind && choice !== not
  })
  return options.length === 0 ? undefined : prng.sample(options)
}

/** The answer of `request` with the move `wanted`, or that sends the species in, each by its ID. */
export function optionFor(request: Request, wanted: string): Option {
  const mons = request.side?.pokemon ?? []
  const found = optionsOf(request).find(({ id, choice }) => {
    const [kind, place] = choice.split(' ')
    if (kind === 'move') return id === wanted
    return toID(mons[Number(place) - 1]?.speciesForme ?? '') === wanted
  })
  if (found === undefined) throw new Error(`the request takes no ${wanted}`)
  return found
}

/** A move of `request` that damages and cannot miss, for the run at a held knock-out (#267). */
export function heldPick(request: Request): Option {
  const moves = request.requestType === 'move' ? (request.active[0]?.moves ?? []) : []
  const sure = optionsOf(request).find(({ choice }) => {
    const [kind, place] = choice.split(' ')
    const move = kind === 'move' ? moves[Number(place) - 1] : undefined
    if (move === undefined) return false
    const { basePower, accuracy } = Dex.forGen(5).moves.get(move.id)
    return basePower > 0 && (accuracy === true || accuracy === 100)
  })
  if (sure === undefined) throw new Error('no move here knocks out for sure')
  return sure
}
