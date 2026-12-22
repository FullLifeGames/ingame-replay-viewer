// Which side of a battle log carries real HP (#218). A log writes a Pokémon's HP as a percentage
// of 100, on Showdown's older scale of 48, or as its real numbers, whose maximum is then the
// Pokémon's own. A real side whose every logged maximum is 100 or 48 reads as percentages. The
// rule goes by side, since a log saved from a player's client holds real numbers for that player's
// side alone.
import type { BattleScript, ScriptEvent } from './events'
import { HP_SCALE } from './hp-scale.ts'
import type { Side } from './types'

const PERCENT_SCALES: ReadonlySet<number> = new Set([HP_SCALE, 48])

type HpEvent = Extract<ScriptEvent, { readonly hp: unknown }>

/** The events that log an HP, in log order; a disguise's end logs the one it took over. */
const hpEvents = ({ events }: BattleScript): HpEvent[] =>
  events.filter((event): event is HpEvent => 'hp' in event)

/** Whether each side's HP are real numbers. */
export function exactSides(script: BattleScript): Record<Side, boolean> {
  const exact = { near: false, far: false }
  for (const { who, hp } of hpEvents(script)) {
    if (!PERCENT_SCALES.has(hp.max)) exact[who.side] = true
  }
  return exact
}

/**
 * Every maximum HP the log gives each team member, in log order, by its index in `teams[side]`; a
 * member with no HP line has none. The lines of a disguised Pokémon name the one it shows, so the
 * shown one can have the disguised one's maximum here. The disguised one takes its own from its
 * `replace`.
 */
export function loggedMaxHps(
  script: BattleScript,
): Record<Side, ReadonlyMap<number, readonly number[]>> {
  const logged = { near: new Map<number, number[]>(), far: new Map<number, number[]>() }
  for (const { who, hp } of hpEvents(script)) {
    const maxima = logged[who.side].get(who.index)
    if (maxima) maxima.push(hp.max)
    else logged[who.side].set(who.index, [hp.max])
  }
  return logged
}

/** The first maximum HP the log gives each team member (`loggedMaxHps`). */
export function firstMaxHp(script: BattleScript): Record<Side, ReadonlyMap<number, number>> {
  const { near, far } = loggedMaxHps(script)
  const first = (logged: ReadonlyMap<number, readonly number[]>) =>
    new Map([...logged].map(([index, [hp = 0]]) => [index, hp]))
  return { near: first(near), far: first(far) }
}
