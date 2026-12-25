// The start of a live battle in Emerald (#192, D9, D10): fixed at the player's first request for a
// move, at turn 1, as Black 2's is (#177). The near party comes from the request, the team members
// that came along in ascending team index (`live-slots.ts`), with the real maximum HP; the far
// party comes from Team Preview at HP_SCALE. The tables stay as they are for the whole battle,
// since the game holds them from the first part on.
import type { Protocol } from '@pkmn/protocol'

import type { BattleScript } from '../script/events'
import { placeOf } from '../script/places'
import type { Side } from '../script/types'
import { HP_SCALE } from '../script/hp-scale'
import { GenerationRefusal } from './errors'
import { PLAYED_GENS, PLAYED_GENS_TEXT } from './backend'
import type { Fallback } from './fallbacks'
import { startOrder } from './live-pick'
import { broughtOf } from './live-slots'
import { LiveStartError } from './live-stop'
import { STREAM } from './stream/format'
import type { Party, Stream, StreamMon } from './stream/instructions'
import { speciesOf } from './tables/lookup'
import { nameMon } from './text/names'
import { translate } from './translate'

/** What a live battle fixes at its first menu. */
export interface LiveStart {
  /** The header and tables of the stream, flagged live and with the player's HP numbers. */
  readonly tables: Omit<Stream, 'instructions'>
  /** The team index at each row of the request's list: the follower's first order. */
  readonly order: readonly number[]
  /** The team index of each near party slot, as the game holds the party. */
  readonly brought: readonly number[]
  /** The real maximum HP of each near team member, by team index. */
  readonly nearMaxHp: readonly number[]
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

/** Where each near member stands: the request's row and the party slot, by team index. */
interface Places {
  readonly order: readonly number[]
  readonly brought: readonly number[]
}

/** The near party from the request's members, each in its party slot, with the maximum HP by team
 * index. */
function nearParty(
  request: Protocol.MoveRequest,
  { order, brought }: Places,
  fallbacks: Fallback[],
): { party: Party; maxHp: number[] } {
  const maxHp: number[] = []
  const party = Array.from({ length: STREAM.partySize }, (_, slot): StreamMon | null => {
    const index = brought[slot]
    if (index === undefined) return null
    const member = request.side.pokemon[order.indexOf(index)]
    if (member === undefined) return null
    const species = speciesOf(member.speciesForme)
    const { gender } = member
    const named = nameMon('near', {
      species: member.speciesForme,
      name: member.name,
      level: member.level,
      shiny: member.shiny,
      ...(gender === 'M' || gender === 'F' ? { gender } : {}),
    })
    for (const noted of [species.fallback, named.fallback]) {
      if (noted !== undefined) fallbacks.push({ line: 0, ...noted })
    }
    maxHp[index] = member.maxhp
    return {
      species: species.number,
      maxHp: member.maxhp,
      level: member.level,
      gender: gender === 'M' || gender === 'F' ? GENDERS[gender] : 'none',
      shiny: member.shiny,
      nickname: named.nickname,
    }
  })
  return { party, maxHp }
}

/**
 * The start of the battle of `script` at the player's open request for a move. Throws by name on a
 * log that is not at turn 1, on a double where a side leads a single Pokémon, on a generation the
 * backend does not play, and on a request member that the log's team lacks.
 */
export function liveStart(script: BattleScript, request: Protocol.MoveRequest): LiveStart {
  checkStart(script)
  const order = startOrder(script.teams.near, request)
  const brought = broughtOf(order)
  const fallbacks: Fallback[] = []
  const { party, maxHp } = nearParty(request, { order, brought }, fallbacks)
  const nearMaxHp = Array.from(script.teams.near, (_, at) => maxHp.at(at) ?? HP_SCALE)
  const { battleType, trainers, parties } = translate(script, { nearMaxHp, live: true })
  return {
    tables: {
      battleType,
      live: true,
      hpNumbers: true,
      trainers,
      parties: { near: party, far: parties.far },
    },
    order,
    brought,
    nearMaxHp,
    fallbacks,
  }
}
