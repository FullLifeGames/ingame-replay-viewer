// Both parties as the game holds them against Showdown's requests (scripts/wasm-live.ts, #194).
// The near side's request gives the real HP, which the game holds as it is. The far side's request
// is the foe's own, which the page never sees; the game holds that side on the log's scale of 100.
// A party slot is the Pokémon's place in its team and never moves, while a request moves the
// Pokémon on the field to the front, so each slot looks up its own Pokémon by species. A request
// doubles the HP of a Dynamaxed Pokémon, and gives a fainted one its base form back; the game keeps
// the usual HP, and the form the Pokémon took (#252).
import { Dex } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

import { speciesOf } from '../src/gen3/tables/lookup.ts'
import statuses from '../src/gen3/tables/statuses.json'
import { HP_SCALE, scaleHp } from '../src/script/hp-scale.ts'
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
  /** The members whose forme Team Preview hid and that never came in: the game holds their base
   * species, as nobody knows more. */
  readonly hidden?: ReadonlySet<string>
  /** The members that are Dynamaxed now, by the forme the request names. */
  readonly maxed?: ReadonlySet<string>
  /** The base species that Mega Evolved or burst in this battle. */
  readonly changed?: ReadonlySet<string>
}

const baseOf = (species: string): string => Dex.species.get(species).baseSpecies

/** Every form of the species, its base first. */
function formsOf(forme: string): string[] {
  const base = Dex.species.get(baseOf(forme))
  return [base.name, ...(base.otherFormes ?? [])]
}

const isOf = (name: string) => (member: Member) => baseOf(member.speciesForme) === baseOf(name)

/** The party of `side`: the near one holds the Pokémon its request brings alone, in the team's
 * order, as VGC brings four of six. The game holds the foe's whole team, as nobody says which of
 * them the foe brought. */
export function partyOf(
  side: Side,
  sets: readonly { readonly species: string }[],
  request: Protocol.Request | undefined,
  log = '',
): PartyNow {
  const members = request?.side?.pokemon ?? []
  const species = sets.map((set) => set.species)
  const brought =
    side === 'near' && members.length < species.length
      ? species.filter((name) => members.some(isOf(name)))
      : species
  return { team: brought, members, maxed: maxedIn(request, members), changed: changedIn(log, side) }
}

/** Who of `side` Mega Evolved or burst, by the lines of `log`. */
function changedIn(log: string, side: Side): ReadonlySet<string> {
  const player = side === 'near' ? 'p1' : 'p2'
  const line = new RegExp(`^\\|-(?:mega|burst)\\|${player}[ab]: [^|]*\\|([^|\\n]*)`, 'gm')
  return new Set([...log.matchAll(line)].map(([, species = '']) => baseOf(species)))
}

/** A Dynamaxed Pokémon's request lists Max Moves and offers no Dynamax. */
function maxedIn(request: Protocol.Request | undefined, members: readonly Member[]) {
  const active = request?.requestType === 'move' ? request.active : []
  return new Set(
    active.flatMap((shown, place) => {
      const running = shown?.maxMoves !== undefined && shown.canDynamax !== true
      const member = members[place]
      return running && member !== undefined ? [member.speciesForme] : []
    }),
  )
}

/** The party slot in `team` of the member of this forme. */
export const slotOfMember = (team: readonly string[], forme: string): number =>
  team.findIndex((name) => baseOf(name) === baseOf(forme))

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

/** The HP and maximum HP that the game holds for `member`: its own on the near side, halved while it
 * is Dynamaxed, and on the far side those of the log's scale. */
function heldHp(side: Side, member: Member, maxed: boolean): [hp: number, max: number] {
  if (side === 'far') return [farHp(member), HP_SCALE]
  if (!maxed) return [member.hp, member.maxhp]
  const max = member.maxhp / 2
  return [scaleHp({ hp: member.hp, max: member.maxhp }, max), max]
}

/** Each value of `mon` that differs from its member's. A fainted one has 0 HP in both, and the game
 * keeps its status, where Showdown writes none: that one is not compared. */
function valuesOff(side: Side, mon: MonRead, member: Member, maxed: boolean): string[] {
  if (member.fainted) return mon.hp === 0 ? [] : [`HP ${inWords(String(mon.hp), '0')}`]
  const [hp, max] = heldHp(side, member, maxed)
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

/** The foe's members of `log` whose forme Team Preview hid and that never came in. */
export function hiddenIn(log: string, team: readonly string[]): ReadonlySet<string> {
  return new Set(
    team.filter((name) => {
      const base = baseOf(name)
      const came = new RegExp(`^\\|(switch|drag|replace)\\|p2[ab]: [^|]*\\|${base}\\b`, 'm')
      return log.includes(`|poke|p2|${base}-*`) && !came.test(log)
    }),
  )
}

/** A Pokémon the foe left at home, as the game holds it: as Team Preview showed it, at full HP. */
function homeOff(mon: MonRead, species: number): string[] {
  const whole = mon.hp === HP_SCALE && mon.maxHp === HP_SCALE && mon.status === 0
  if (mon.species === species && whole) return []
  return ['not brought, but not whole in the game']
}

/** The forms that the game may hold for `member`: the request's, and any of the species once it
 * fainted after a Mega Evolution or an Ultra Burst, which the request takes back. */
function formsHeld({ speciesForme, fainted }: Member, changed?: ReadonlySet<string>): string[] {
  const took = fainted && changed?.has(baseOf(speciesForme)) === true
  return took ? formsOf(speciesForme) : [speciesForme]
}

/** One slot's Pokémon against the request: what differs, and whether it was compared. */
function slotOff(
  side: Side,
  mon: MonRead,
  name: string,
  { team, members, hidden, maxed, changed }: PartyNow,
): { off: string[]; member: Member | undefined; compared: boolean } {
  const member = members.find(isOf(name))
  const known = (forme: string) => speciesOf(hidden?.has(name) ? baseOf(name) : forme).number
  if (member === undefined) {
    // The foe's request brings part of its team: the rest stays at home.
    const home = side === 'far' && members.length < team.length
    const off = home ? homeOff(mon, known(name)) : ['not in Showdown’s request']
    return { off, member, compared: home }
  }
  const forms = formsHeld(member, changed)
  if (!forms.some((forme) => mon.species === known(forme))) {
    return { off: ['another species in the game'], member, compared: false }
  }
  const off = valuesOff(side, mon, member, maxed?.has(member.speciesForme) === true)
  return { off, member, compared: true }
}

/** The party of `side` as the game holds it, by slot, against Showdown's request. */
export function compareParty(side: Side, game: readonly MonRead[], party: PartyNow): PartyReport {
  const differences: string[] = []
  let compared = 0
  let faintedStatuses = 0
  game.forEach((mon, slot) => {
    const name = party.team[slot]
    const where = `${side} slot ${String(slot + 1)}`
    if (name === undefined) {
      if (mon.species !== 0) differences.push(`${where}: a Pokémon in the game, none in the team`)
      return
    }
    const found = slotOff(side, mon, name, party)
    differences.push(...found.off.map((what) => `${where} (${name}): ${what}`))
    if (found.compared) compared += 1
    if (found.compared && found.member?.fainted === true) faintedStatuses += 1
  })
  return { differences, compared, faintedStatuses }
}
