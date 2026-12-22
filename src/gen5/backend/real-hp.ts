// The parties' maximum HP in a replay whose log carries real HP (#221). Which side carries it, and
// each member's first maximum, are src/script/exact-hp.ts's rule; a side in percent keeps HP_SCALE,
// and so does a member the log never shows with an HP.
//
// Black 2 plays a disguised Zoroark by the Pokémon it copies (party-state.ts) and takes no command
// that changes a maximum in battle. So a slot takes its first maximum from a stay that no
// `replace` ends: the HP of a disguised stay are Zoroark's, and they play scaled onto the copied
// Pokémon's maximum.
import type { BattleScript, ScriptEvent } from '../../script/events.ts'
import { exactSides, firstMaxHp } from '../../script/exact-hp.ts'
import { HP_SCALE } from '../../script/hp-scale.ts'
import type { Side } from '../../script/types.ts'
import { partyOrder, type PartyStart, refKey } from './slots.ts'

/** The events of the stays that a `replace` ends, which name the Pokémon the disguise copied. */
function disguisedStays(events: readonly ScriptEvent[]): ReadonlySet<ScriptEvent> {
  return new Set(
    events.flatMap((end, at) => {
      if (end.kind !== 'replace') return []
      const copied = (event: ScriptEvent) =>
        'who' in event && refKey(event.who) === refKey(end.replaces)
      const from = events
        .slice(0, at)
        .findLastIndex((one) => one.kind === 'switchIn' && copied(one))
      return events.slice(from, at).filter(copied)
    }),
  )
}

/** How the parties of a replay with real HP start: `partyOrder`, and each slot's maximum HP.
 * Undefined where neither side holds real HP, whose parties start at HP_SCALE. */
export function realStart(script: BattleScript): PartyStart | undefined {
  const exact = exactSides(script)
  if (!exact.near && !exact.far) return undefined
  const disguised = disguisedStays(script.events)
  const own = firstMaxHp({
    ...script,
    events: script.events.filter((event) => !disguised.has(event)),
  })
  const first = firstMaxHp(script)
  const order = partyOrder(script)
  const maxima = (side: Side) =>
    order[side].map((index) =>
      exact[side] ? (own[side].get(index) ?? first[side].get(index) ?? HP_SCALE) : HP_SCALE,
    )
  return { order, maxHp: { near: maxima('near'), far: maxima('far') } }
}
