// Both parties as the game holds them against Showdown's requests (scripts/wasm-live.ts, #194).
// The near side's request gives the real HP, which the game holds as it is. The far side's request
// is the foe's own, which the page never sees; the game holds that side on the log's scale of 100.
// A party slot is the Pokémon's place in its team and never moves, while a request moves the
// Pokémon on the field to the front, so each slot looks up its own Pokémon by species. A request
// gives a fainted one its base form back, and the game keeps the form the Pokémon took (#252). The
// near side's maximum HP follows the log, also the doubled one of a Dynamax (#258). A foe on the
// bench is compared with what the log last showed of it in place of its request
// (wasm-live-shown.ts, #261). One that the log showed fainted and the request does not has the
// numbers of a disguised foe that fell under its name: the game holds it fainted, and it is judged
// as a fainted one. A random battle's party (wasm-live-random.ts) also says what the game
// may hold that the request does not.
import { Dex } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

import { speciesOf } from '../src/gen3/tables/lookup.ts'
import { gigantamaxFormOf } from '../src/gen3/translate/gigantamax.ts'
import statuses from '../src/gen3/tables/statuses.json'
import { HP_SCALE } from '../src/script/hp-scale.ts'
import type { Side } from '../src/script/types.ts'
import type { readMon } from '../src/web/wasm/reads.ts'
import { formedIn } from './wasm-live-formed.ts'
import { type Shown, shownIn } from './wasm-live-shown.ts'

/** A Pokémon as the module's host reads it. */
export type MonRead = ReturnType<typeof readMon>

/** What the check reads of a Pokémon in a request. */
export type Member = Pick<
  Protocol.Request.Pokemon,
  'speciesForme' | 'level' | 'hp' | 'maxhp' | 'status' | 'fainted'
> &
  Partial<Pick<Protocol.Request.Pokemon, 'active' | 'baseAbility'>>

/** A side now: the species of its team by slot, and its Pokémon in the request's order. */
export interface PartyNow {
  readonly team: readonly string[]
  readonly members: readonly Member[]
  /** The members whose forme Team Preview hid and that never came in: the game holds their base
   * species, as nobody knows more. */
  readonly hidden?: ReadonlySet<string>
  /** The base species that Mega Evolved or burst in this battle. */
  readonly changed?: ReadonlySet<string>
  /** The base species that stand under their Gigantamax now: the game holds their form (#259). */
  readonly gigantamax?: ReadonlySet<string>
  /** By base species, the forme of the battle that the game holds it in: the log's last
   * (wasm-live-formed.ts, #259). */
  readonly formed?: ReadonlyMap<string, string>
  /** Without Team Preview, the first species the far side showed: each slot past `team` holds the
   * filler, a whole copy of it, that the game shows as a ball (#258). */
  readonly filler?: string
  /** The base species in whose slot a disguise's numbers stand: its HP and status are left out
   * until it is on the field again, not fainted. */
  readonly stale?: ReadonlySet<string>
  /** What the log last showed of each foe's HP and status, by base species. A benched foe is
   * compared with it: Showdown writes what heals on the bench in no line (#261). */
  readonly shown?: ReadonlyMap<string, Shown>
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
  const shown = side === 'far' ? { shown: shownIn(log) } : {}
  const changed = changedIn(log, side)
  const onField = { ...gigantamaxIn(log, side), ...formedIn(log, side) }
  return { team: brought, members, changed, ...shown, ...onField }
}

/** Who of `side` Mega Evolved or burst, by the lines of `log`. */
function changedIn(log: string, side: Side): ReadonlySet<string> {
  const player = side === 'near' ? 'p1' : 'p2'
  const line = new RegExp(`^\\|-(?:mega|burst)\\|${player}[ab]: [^|]*\\|([^|\\n]*)`, 'gm')
  return new Set([...log.matchAll(line)].map(([, species = '']) => baseOf(species)))
}

const ENTRY: ReadonlySet<string> = new Set(['switch', 'drag', 'replace'])

/** The base species by position of one side: who came in there, and who is under its Gigantamax. */
interface Positions {
  readonly came: Map<string, string>
  readonly on: Map<string, string>
}

/** Whether a line of `kind` ends the Dynamax at its position: a switch, the faint or the end. */
const endsDynamax = (kind: string, detail: string): boolean =>
  ENTRY.has(kind) || kind === 'faint' || (kind === '-end' && detail === 'Dynamax')

/** Follows a line of the log that names `player`'s position. */
function followGigantamax({ came, on }: Positions, line: string, player: string): void {
  const [, kind = '', ident = '', detail = '', more] = line.split('|')
  if (!ident.startsWith(player)) return
  const at = ident.slice(0, 3)
  if (ENTRY.has(kind)) came.set(at, baseOf(detail.split(',')[0] ?? ''))
  if (endsDynamax(kind, detail)) on.delete(at)
  else if (more === 'Gmax') on.set(at, came.get(at) ?? '')
}

/** Who of `side` stands under its Gigantamax at the end of `log`: from the Dynamax's start to its
 * end or the faint. */
export function gigantamaxIn(log: string, side: Side): Pick<PartyNow, 'gigantamax'> {
  const player = side === 'near' ? 'p1' : 'p2'
  const positions: Positions = { came: new Map(), on: new Map() }
  for (const line of log.split('\n')) followGigantamax(positions, line, player)
  return { gigantamax: new Set(positions.on.values()) }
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

const REQUEST = 'in Showdown’s request'

const inWords = (game: string, showdown: string, told = REQUEST): string =>
  `${game} in the game, ${showdown} ${told}`

/** A foe with Illusion that the request shows fainted on the field and the log does not: it fell
 * under another name, and its own slot keeps what the log last showed of it. */
const fellUnderName = ({ fainted, baseAbility }: Member, seen: Shown | undefined): boolean =>
  fainted === true && baseAbility === 'illusion' && seen !== undefined && seen.status !== 'fnt'

/** What a member's values are compared with: its request, and for a foe on the bench, or one that
 * fell under another name, the HP and status that the log last showed. A foe it showed fainted is
 * judged as a fainted one, though its request does not say so: a disguise fell under its name, with
 * a line that ends the disguise or none, and the game keeps its status. */
function measureOf(side: Side, member: Member, { shown }: PartyNow): [Member, string] {
  const last = side === 'far' ? shown?.get(baseOf(member.speciesForme)) : undefined
  const seen = member.active !== true || fellUnderName(member, last) ? last : undefined
  if (seen === undefined) return [member, REQUEST]
  const status = seen.status as NonNullable<Member['status']>
  const fainted = seen.status === 'fnt'
  return [{ ...member, hp: seen.hp, maxhp: HP_SCALE, status, fainted }, 'in the log']
}

/** The HP and maximum HP that the game holds for `member`: its own on the near side, and on the far
 * side those of the log's scale. */
const heldHp = (side: Side, member: Member): [hp: number, max: number] =>
  side === 'far' ? [farHp(member), HP_SCALE] : [member.hp, member.maxhp]

/** Each value of `mon` that differs from its member's. A fainted one has 0 HP in both, and the game
 * keeps its status, where Showdown writes none: that one is not compared. */
function valuesOff(side: Side, mon: MonRead, [member, told]: [Member, string]): string[] {
  if (member.fainted) return mon.hp === 0 ? [] : [`HP ${inWords(String(mon.hp), '0', told)}`]
  const [hp, max] = heldHp(side, member)
  const off: string[] = []
  if (mon.hp !== hp) off.push(`HP ${inWords(String(mon.hp), String(hp), told)}`)
  if (mon.maxHp !== max) off.push(`max HP ${inWords(String(mon.maxHp), String(max), told)}`)
  const [status, wanted] = [statusIn(mon.status), member.status ?? 'none']
  if (status === UNKNOWN) off.push(inWords(status, wanted, told))
  else if (status !== wanted) off.push(`status ${inWords(status, wanted, told)}`)
  return off
}

export interface PartyReport {
  readonly differences: readonly string[]
  /** The Pokémon compared, the fainted ones among them. */
  readonly compared: number
  /** The fainted Pokémon, whose status was not compared. */
  readonly faintedStatuses: number
  /** The members left out for a disguise's numbers in their slot. */
  readonly stale?: number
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

/** The level that differs from the member's. It is compared wherever the numbers are left out too:
 * no heal and no disguise changes it. */
function levelOff(mon: MonRead, { level }: Member): string[] {
  return mon.level === level ? [] : [`level ${inWords(String(mon.level), String(level))}`]
}

/** Full HP on the log's scale and no status, as a foe's slot stands before its Pokémon is in. */
const isWhole = ({ hp, maxHp, status }: MonRead): boolean =>
  hp === HP_SCALE && maxHp === HP_SCALE && status === 0

/** A Pokémon the foe left at home, as the game holds it: as Team Preview showed it, at full HP. */
function homeOff(mon: MonRead, species: number): string[] {
  if (mon.species === species && isWhole(mon)) return []
  return ['not brought, but not whole in the game']
}

/** The forms that the game may hold for `member`: the request's, and any of the species once it
 * fainted after a Mega Evolution or an Ultra Burst, which the request takes back. */
function formsHeld({ speciesForme, fainted }: Member, changed?: ReadonlySet<string>): string[] {
  const took = fainted && changed?.has(baseOf(speciesForme)) === true
  return took ? formsOf(speciesForme) : [speciesForme]
}

/** Whether the game holds a species that it may hold for `member`: under a Gigantamax the form
 * alone, where the game has one, and in a forme of the battle that forme alone. `known` gives the
 * number of a form's name. */
function fits(
  mon: MonRead,
  member: Member,
  { changed, gigantamax, formed }: PartyNow,
  known: (forme: string) => number,
): boolean {
  const { speciesForme } = member
  const form = gigantamax?.has(baseOf(speciesForme)) ? gigantamaxFormOf(speciesForme) : undefined
  if (form !== undefined) return mon.species === form
  const forme = formed?.get(baseOf(speciesForme))
  if (forme !== undefined) return mon.species === known(forme)
  return formsHeld(member, changed).some((forme) => mon.species === known(forme))
}

interface SlotFound {
  readonly off: string[]
  readonly member?: Member | undefined
  readonly compared: boolean
  /** Its numbers were left out, as they are a disguise's. */
  readonly stale?: boolean
}

/** One slot's Pokémon against the request: what differs, and whether it was compared. */
function slotOff(side: Side, mon: MonRead, name: string, party: PartyNow): SlotFound {
  const { team, members, hidden } = party
  const member = members.find(isOf(name))
  const known = (forme: string) => speciesOf(hidden?.has(name) ? baseOf(name) : forme).number
  if (member === undefined) {
    // The foe's request brings part of its team: the rest stays at home.
    const home = side === 'far' && members.length < team.length
    const off = home ? homeOff(mon, known(name)) : ['not in Showdown’s request']
    return { off, member, compared: home }
  }
  if (!fits(mon, member, party, known)) {
    return { off: ['another species in the game'], member, compared: false }
  }
  const level = levelOff(mon, member)
  const away = member.active !== true || member.fainted === true
  if (away && party.stale?.has(baseOf(member.speciesForme)) === true) {
    return { off: level, member, compared: false, stale: true }
  }
  const measure = measureOf(side, member, party)
  const off = valuesOff(side, mon, measure)
  return { off: [...off, ...level], member: measure[0], compared: true }
}

/** A slot past the team's Pokémon: empty, or, where the far side fills up with its first one, that
 * filler whole. Another species there reached the game before the log showed it. */
function pastTeam(mon: MonRead, { filler, members }: PartyNow): SlotFound {
  if (filler === undefined) {
    const off = mon.species === 0 ? [] : ['a Pokémon in the game, none in the team']
    return { off, compared: false }
  }
  if (!formsOf(filler).some((forme) => mon.species === speciesOf(forme).number)) {
    const early = members.find((each) => speciesOf(each.speciesForme).number === mon.species)
    const who = early?.speciesForme ?? `species ${String(mon.species)}`
    return { off: [`${who} in the game before the log showed it`], compared: false }
  }
  const level = members.find(isOf(filler))?.level ?? mon.level
  const whole = isWhole(mon) && mon.level === level
  return { off: whole ? [] : [`the filler ${filler} is not whole`], compared: whole }
}

/** The party of `side` as the game holds it, by slot, against Showdown's request. */
export function compareParty(side: Side, game: readonly MonRead[], party: PartyNow): PartyReport {
  const differences: string[] = []
  const counted = { compared: 0, faintedStatuses: 0 }
  let stale = 0
  game.forEach((mon, slot) => {
    const name = party.team[slot]
    const found = name === undefined ? pastTeam(mon, party) : slotOff(side, mon, name, party)
    const who = name === undefined ? '' : ` (${name})`
    differences.push(...found.off.map((what) => `${side} slot ${String(slot + 1)}${who}: ${what}`))
    if (found.stale) stale += 1
    if (!found.compared) return
    counted.compared += 1
    if (found.member?.fainted === true) counted.faintedStatuses += 1
  })
  return { differences, ...counted, ...(stale === 0 ? {} : { stale }) }
}
