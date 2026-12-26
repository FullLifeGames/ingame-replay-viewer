// What the run with a reload of Showdown's tab (#260, gen5-room-reload.ts) reads of what it saw: the
// turn on the game's cover, the picks of a choice as Showdown's log names them, a verdict over
// several of them, and the silence under the cover. Pure.
import type { Protocol } from '@pkmn/protocol'

import { goingText } from '../src/web/turn-lines.ts'
import { heardIn, type Samples } from './gen5-room-sound.ts'
import { type By, type Made, madeOf, moverOf, placeBy } from './live-room-log.ts'

/** The turn that the cover's words name; none for other words. */
export function coverTurn(words: string): number | undefined {
  const turn = Number(/\d+$/.exec(words)?.[0])
  return words === goingText(turn) ? turn : undefined
}

export interface Picked {
  readonly made: Made
  readonly by: By
}

/** What each Pokémon of `choice` picks in `request`. A single's choice is the side's; a double's is
 * read per Pokémon, since two stand on the side (live-room-log.ts). A `pass` picks nothing. */
export function picksOfChoice(request: Protocol.Request, choice: string): Picked[] {
  const side = request.side?.id ?? ''
  const parts = choice.replace(/\|\d+$/, '').split(', ')
  return parts.flatMap((part, place) => {
    if (part === 'pass') return []
    const made = madeOf(request, choice, place)
    if (parts.length === 1) return [{ made, by: { side } }]
    const by = made.kind === 'move' ? moverOf(request, side, place) : placeBy(side, place)
    return [{ made, by }]
  })
}

export type Verdict = 'as made' | 'other' | 'unseen'

/** Whether the log bore the picks out; none where it showed nothing of them. */
export function verdictOf(verdicts: readonly Verdict[]): boolean | undefined {
  if (verdicts.includes('other')) return false
  return verdicts.includes('as made') ? true : undefined
}

/** Whether each look at the sound under the cover heard nothing. A look before the game has an
 * output says nothing. */
export function silentUnder(readings: readonly (readonly Samples[])[]): {
  ok: boolean
  saw: string
} {
  const heard = readings.filter((looks) => looks.length > 0).map(heardIn)
  if (heard.length === 0) {
    return { ok: false, saw: 'no look under the cover had an output to listen at' }
  }
  const loud = heard.find(({ ok }) => ok)
  if (loud !== undefined) return { ok: false, saw: `under the cover ${loud.line}` }
  const count = `${String(heard.length)} look${heard.length === 1 ? '' : 's'}`
  return { ok: true, saw: `${count} under the cover, all silent` }
}
