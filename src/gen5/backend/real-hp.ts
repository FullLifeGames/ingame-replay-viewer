// The parties' maximum HP in a replay whose log carries real HP (#221). Which side carries it, and
// the maxima the log gives each member, are src/script/exact-hp.ts's; a side in percent keeps
// HP_SCALE, and so does a member the log never shows with an HP.
//
// Black 2 plays a disguised Zoroark by the Pokémon it copies (party-state.ts) and takes no command
// that changes a maximum in battle, so the HP of a disguised stay are scaled onto the copied
// Pokémon's maximum. That maximum must not come from such a stay. A stay that a `replace` ends is
// left out. A switch out or a faint ends a disguise with no `replace`, and then the copied slot can
// log two maxima: it takes the largest, after the ones that a member with Illusion shows as itself.
// It stays wrong where Zoroark has the larger maximum and the log never shows it as itself.
import type { BattleScript, ScriptEvent } from '../../script/events.ts'
import { exactSides, loggedMaxHps } from '../../script/exact-hp.ts'
import { HP_SCALE } from '../../script/hp-scale.ts'
import type { Side } from '../../script/types.ts'
import { canPose } from './party-state.ts'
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

/** Each slot's maximum: the largest of its stays that no `replace` ends, those of a member with
 * Illusion last. A slot with disguised stays alone takes theirs. */
function slotMaxima(script: BattleScript, side: Side) {
  const disguised = disguisedStays(script.events)
  const events = script.events.filter((event) => !disguised.has(event))
  const own = loggedMaxHps({ ...script, events })[side]
  const all = loggedMaxHps(script)[side]
  const posers = new Set(
    script.teams[side].flatMap(({ species }, i) => (canPose(species) ? (all.get(i) ?? []) : [])),
  )
  return (index: number): number => {
    const logged = own.get(index) ?? all.get(index) ?? [HP_SCALE]
    const others = logged.filter((hp) => !posers.has(hp))
    return Math.max(...(others.length > 0 ? others : logged))
  }
}

/** How the parties of a replay with real HP start: `partyOrder`, and each slot's maximum HP.
 * Undefined where neither side holds real HP, whose parties start at HP_SCALE. */
export function realStart(script: BattleScript): PartyStart | undefined {
  const exact = exactSides(script)
  if (!exact.near && !exact.far) return undefined
  const order = partyOrder(script)
  const maxima = (side: Side) => {
    const of = slotMaxima(script, side)
    return order[side].map((index) => (exact[side] ? of(index) : HP_SCALE))
  }
  return { order, maxHp: { near: maxima('near'), far: maxima('far') } }
}
