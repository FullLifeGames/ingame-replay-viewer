// The start of a live battle in Emerald (#192, D9, D10): fixed at the player's first request for a
// move, at turn 1, as Black 2's is (#177). The near party comes from the request, the team members
// that came along in ascending team index (`live-slots.ts`), with the real maximum HP; the far
// party comes from Team Preview at HP_SCALE. With no Team Preview (#258) the near party takes the
// request's rows, and the far one holds the Pokémon that are in. The tables stay as they are for
// the whole battle, since the game holds them from the first part on.
import type { Protocol } from '@pkmn/protocol'

import { membersOf } from '../live/truth'
import type { BattleScript } from '../script/events'
import { firstMaxHp } from '../script/exact-hp'
import { placeOf } from '../script/places'
import type { Side, TeamMember } from '../script/types'
import { HP_SCALE } from '../script/hp-scale'
import { GenerationRefusal } from './errors'
import { PLAYED_GENS, PLAYED_GENS_TEXT } from './backend'
import type { Fallback } from './fallbacks'
import { startOrder } from './live-pick'
import { broughtOf, type NearMember, type NearStart, withMembers } from './live-slots'
import { LiveStartError } from './live-stop'
import { STREAM } from './stream/format'
import type { Party, Stream, StreamMon } from './stream/instructions'
import { speciesOf } from './tables/lookup'
import { nameMon } from './text/names'
import { translate } from './translate'

/** What a live battle fixes at its first menu. */
export interface LiveStart extends NearStart {
  /** The header and tables of the stream, flagged live and with the player's HP numbers. */
  readonly tables: Omit<Stream, 'instructions'>
  /** What the request's own members need that the game lacks, at line 0. */
  readonly fallbacks: readonly Fallback[]
}

const GENDERS = { M: 'male', F: 'female' } as const

/** The turn a battle script stands at: its last turn line's number, 0 before turn 1. */
const turnOf = ({ events }: BattleScript): number =>
  events.findLast((event) => event.kind === 'turn')?.number ?? 0

/** How many places of `side` got a Pokémon before turn 1. A lead may leave again before it, as by
 * an Eject Pack. */
function leadsOf({ events }: BattleScript, side: Side): number {
  const turnOne = events.findIndex((event) => event.kind === 'turn')
  const places = events
    .slice(0, turnOne)
    .flatMap((event) =>
      event.kind === 'switchIn' && event.who.side === side ? [placeOf(event.who)] : [],
    )
  return new Set(places).size
}

/** A double's game starts with two Pokémon a side. */
function checkLeads(script: BattleScript): void {
  if (script.doubles === undefined) return
  if (leadsOf(script, 'near') === 2 && leadsOf(script, 'far') === 2) return
  throw new LiveStartError(
    'Live play in Emerald needs two Pokémon a side at the start of a double.',
  )
}

function checkStart(script: BattleScript): void {
  if (!PLAYED_GENS.includes(script.gen)) throw new GenerationRefusal(script.gen, PLAYED_GENS_TEXT)
  const turn = turnOf(script)
  if (turn === 1) {
    checkLeads(script)
    return
  }
  const where = turn === 0 ? 'before turn 1' : `at turn ${String(turn)}`
  throw new LiveStartError(`Live play in Emerald starts at turn 1, and this battle is ${where}.`)
}

type RequestMon = Protocol.Request.Pokemon

/** A Pokémon of the request as a team member of the log. */
const teamMemberOf = ({ speciesForme, name, level, shiny, gender }: RequestMon): TeamMember => ({
  species: speciesForme,
  name,
  level,
  shiny,
  ...(gender === 'M' || gender === 'F' ? { gender } : {}),
})

/** A near party slot: the Pokémon, and its maximum HP as it came in or as the request has it. */
type Slot = Pick<NearMember, 'mon' | 'maxHp'>

/** The near party where Team Preview lists the team: the members that came along. */
function previewed(script: BattleScript, request: Protocol.MoveRequest): Near {
  const { near } = script.teams
  const order = startOrder(near, request)
  const brought = broughtOf(order)
  const first = firstMaxHp(script).near
  const slots = request.side.pokemon.map((mon, row) => ({
    mon: teamMemberOf(mon),
    maxHp: first.get(order[row] ?? -1) ?? mon.maxhp,
  }))
  const ofIndex = (index: number) => slots[order.indexOf(index)]
  const nearMaxHp = near.map((_, index) => ofIndex(index)?.maxHp ?? HP_SCALE)
  const party = brought.flatMap((index) => ofIndex(index) ?? [])
  return { start: { order, brought, nearMaxHp }, script, party }
}

/** The near party where the log has shown the leads alone (#258): each member of the request, in its
 * row. The game shows one that is in as it came in, since the log holds what changed it since. */
function listed(script: BattleScript, request: Protocol.MoveRequest): Near {
  const { near } = script.teams
  const first = firstMaxHp(script).near
  const members = membersOf(request.side.pokemon).map(({ ident, name, mon }) => {
    const index = near.findIndex((shown) => shown.name === ident)
    return {
      ident,
      mon: { ...(near[index] ?? teamMemberOf(mon)), name },
      maxHp: first.get(index) ?? mon.maxhp,
    }
  })
  const { script: whole, places } = withMembers(members, script)
  return { start: { ...places, members }, script: whole, party: members }
}

/** The near side of a start: its places, the script with the whole party, and the party by slot. */
interface Near {
  readonly start: NearStart
  readonly script: BattleScript
  readonly party: readonly Slot[]
}

/** The near party's table; what the game lacks for a member goes into `fallbacks`. */
function tableOf(party: readonly Slot[], fallbacks: Fallback[]): Party {
  return Array.from({ length: STREAM.partySize }, (_, slot): StreamMon | null => {
    const held = party[slot]
    if (held === undefined) return null
    const { mon, maxHp } = held
    const species = speciesOf(mon.species)
    const named = nameMon('near', mon)
    for (const noted of [species.fallback, named.fallback]) {
      if (noted !== undefined) fallbacks.push({ line: 0, ...noted })
    }
    const { level, shiny, gender } = mon
    return {
      species: species.number,
      maxHp,
      level,
      gender: gender === undefined ? 'none' : GENDERS[gender],
      shiny,
      nickname: named.nickname,
    }
  })
}

/**
 * The start of the battle of `script` at the player's open request for a move. Throws by name on a
 * log that is not at turn 1, on a double where a side leads a single Pokémon, on a generation the
 * backend does not play, and where the request and the log's team name
 * different Pokémon.
 */
export function liveStart(script: BattleScript, request: Protocol.MoveRequest): LiveStart {
  checkStart(script)
  const near = (script.preview === undefined ? listed : previewed)(script, request)
  const fallbacks: Fallback[] = []
  const party = tableOf(near.party, fallbacks)
  const { nearMaxHp } = near.start
  const { battleType, trainers, parties } = translate(near.script, { nearMaxHp, live: true })
  return {
    ...near.start,
    tables: {
      battleType,
      live: true,
      hpNumbers: true,
      trainers,
      parties: { near: party, far: parties.far },
    },
    fallbacks,
  }
}
