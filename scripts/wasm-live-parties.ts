// Both parties as the game holds them against Showdown's requests (scripts/wasm-live.ts, #194).
// The near side's request gives the real HP, which the game holds as it is. The far side's request
// is the foe's own, which the page never sees; the game holds that side on the log's scale of 100.
// A party slot is the Pokémon's place in its team and never moves, while a request moves the
// Pokémon on the field to the front, so each slot looks up its own Pokémon by species.
import { Dex } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

import { speciesOf } from '../src/gen3/tables/lookup.ts'
import statuses from '../src/gen3/tables/statuses.json'
import { HP_SCALE } from '../src/script/hp-scale.ts'
import type { Side } from '../src/script/types.ts'
import type { readMon } from '../src/web/wasm/reads.ts'

/** A Pokémon as the module's host reads it. */
export type MonRead = ReturnType<typeof readMon>

/** What the check reads of a Pokémon in a request. */
export type Member = Pick<
  Protocol.Request.Pokemon,
  'speciesForme' | 'hp' | 'maxhp' | 'status' | 'fainted'
>

/** A side now: the species of its team by slot, and its Pokémon in the request's order. */
export interface PartyNow {
  readonly team: readonly string[]
  readonly members: readonly Member[]
}

export const partyOf = (
  sets: readonly { readonly species: string }[],
  request: Protocol.Request | undefined,
): PartyNow => ({
  team: sets.map(({ species }) => species),
  members: request?.side?.pokemon ?? [],
})

/** The bits of the status word that stand for each status (REPLAY_STATUS_* in
 * rom/gen3/src/replay_interpreter.c sets the same ones). */
export const STATUS_BITS = {
  slp: statuses.STATUS1_SLEEP,
  psn: statuses.STATUS1_POISON,
  brn: statuses.STATUS1_BURN,
  frz: statuses.STATUS1_FREEZE,
  par: statuses.STATUS1_PARALYSIS,
  tox: statuses.STATUS1_TOXIC_POISON,
} as const

const UNKNOWN = 'a status word of no status'

/** The status a word stands for; sleep holds its turns in its bits. */
function statusIn(word: number): string {
  if (word === 0) return 'none'
  const found = Object.entries(STATUS_BITS).find(([, bits]) => (word & ~bits) === 0)
  return found === undefined ? UNKNOWN : found[0]
}

/** HP on the log's scale, as the simulator writes it: rounded up, and 99 at most below full HP. */
export function farHp({ hp, maxhp }: Pick<Member, 'hp' | 'maxhp'>): number {
  if (hp === maxhp) return HP_SCALE
  return Math.min(HP_SCALE - 1, Math.ceil((hp * HP_SCALE) / maxhp))
}

const inWords = (game: string, showdown: string): string =>
  `${game} in the game, ${showdown} in Showdown’s request`

/** Each value of `mon` that differs from its member's. A fainted one has 0 HP in both, and the game
 * keeps its status, where Showdown writes none: that one is not compared. */
function valuesOff(side: Side, mon: MonRead, member: Member): string[] {
  if (member.fainted) return mon.hp === 0 ? [] : [`HP ${inWords(String(mon.hp), '0')}`]
  const [hp, max] = side === 'near' ? [member.hp, member.maxhp] : [farHp(member), HP_SCALE]
  const off: string[] = []
  if (mon.hp !== hp) off.push(`HP ${inWords(String(mon.hp), String(hp))}`)
  if (mon.maxHp !== max) off.push(`max HP ${inWords(String(mon.maxHp), String(max))}`)
  const [status, wanted] = [statusIn(mon.status), member.status ?? 'none']
  if (status === UNKNOWN) off.push(inWords(status, wanted))
  else if (status !== wanted) off.push(`status ${inWords(status, wanted)}`)
  return off
}

export interface PartyReport {
  readonly differences: readonly string[]
  /** The Pokémon compared, the fainted ones among them. */
  readonly compared: number
  /** The fainted Pokémon, whose status was not compared. */
  readonly faintedStatuses: number
}

const baseOf = (species: string): string => Dex.species.get(species).baseSpecies

/** The party of `side` as the game holds it, by slot, against Showdown's request. */
export function compareParty(
  side: Side,
  game: readonly MonRead[],
  { team, members }: PartyNow,
): PartyReport {
  const differences: string[] = []
  let compared = 0
  let faintedStatuses = 0
  game.forEach((mon, slot) => {
    const name = team[slot]
    const where = `${side} slot ${String(slot + 1)}`
    if (name === undefined) {
      if (mon.species !== 0) differences.push(`${where}: a Pokémon in the game, none in the team`)
      return
    }
    const member = members.find(({ speciesForme }) => baseOf(speciesForme) === baseOf(name))
    const off = (what: string) => differences.push(`${where} (${name}): ${what}`)
    if (member === undefined) off('not in Showdown’s request')
    else if (mon.species !== speciesOf(member.speciesForme).number)
      off('another species in the game')
    else {
      compared += 1
      if (member.fainted) faintedStatuses += 1
      for (const what of valuesOff(side, mon, member)) off(what)
    }
  })
  return { differences, compared, faintedStatuses }
}
