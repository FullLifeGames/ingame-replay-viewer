// The newer content of one replay of Gen 6 to 9 (#169, borrowed slots): every species, move,
// ability and item the log names that @pkmn's Gen 5 data lacks, the mechanics Black 2 has no
// look for (Mega Evolution, Z-Moves, Dynamax, Terastallization), and the newer species whose
// shown name a party nickname cuts. The shown name is the log's for a member sent in, else its
// base species', as the backend's party writes it. A replay holding none of these is covered by
// Gen 5 content. Names come from the battle script: both teams, Team Preview, open team sheets
// and every event's move, item, ability and effect, so a called move, Struggle or a fifth move
// counts too. A move @pkmn flags as a Max Move or a Z-Move counts under its mechanic, not as a
// move. Pure: the replay JSON and the numbers come in, @pkmn's names go out, and nothing of the
// numbers.
import { toID } from '@pkmn/data'
import { Dex } from '@pkmn/dex'

import { buildBattleScript } from '../src/script/build.ts'
import type { BattleScript, ScriptEvent } from '../src/script/events.ts'
import { readReplay } from '../src/script/replay.ts'
import type { Effect, SheetMember } from '../src/script/types.ts'
import { gen5, type NameKind } from '../src/gen5/backend/names.ts'
import { firstSwitchIns } from '../src/gen5/backend/teams.ts'
import type { Bw2Numbers } from '../src/gen5/bw2-numbers.ts'
import { entryConstant } from '../src/gen5/entry-field.ts'
import { nameUnits } from '../src/gen5/game-string.ts'
import { NICKNAME, nameRoom } from '../src/gen5/pkm-members.ts'
import { MECHANICS, type Mechanic, NAME_KINDS } from './gen5-newer-kinds.ts'

/** The numbers the count reads: the nickname member and the terminator. */
export type NewerNumbers = Pick<Bw2Numbers, 'pkm' | 'entry'>

interface NewerEntry {
  readonly id: string
  /** Showdown's format id, such as `gen9ou`, or `unknown`. */
  readonly format: string
  /** The upload day, `YYYY-MM-DD` in UTC, or `unknown`. */
  readonly date: string
}

/** One replay's newer content by kind, or why it does not build. */
export type NewerReplay =
  | (NewerEntry & {
      readonly covered: boolean
      readonly newer: Readonly<Record<NameKind, readonly string[]>>
      readonly mechanics: readonly Mechanic[]
      /** The newer species, by @pkmn's name, whose shown name a party nickname cuts. */
      readonly pastRoom: readonly string[]
    })
  | (NewerEntry & { readonly refused: string })

interface Tally {
  readonly names: Record<NameKind, Set<string>>
  readonly mechanics: Set<Mechanic>
}

/** @pkmn's table of each kind in every generation, and in Gen 5. */
const DEX_TABLES = {
  species: Dex.species,
  move: Dex.moves,
  ability: Dex.abilities,
  item: Dex.items,
} as const
const GEN5_TABLES = {
  species: gen5.species,
  move: gen5.moves,
  ability: gen5.abilities,
  item: gen5.items,
} as const

/** A name Gen 5 lacks joins the tally by @pkmn's spelling, or the log's for a name @pkmn lacks. */
function addName(tally: Tally, kind: NameKind, name: string): void {
  if (GEN5_TABLES[kind].get(name) !== undefined) return
  const found = DEX_TABLES[kind].get(name)
  tally.names[kind].add(found.exists ? found.name : name)
}

/** A move, or the mechanic of a Max Move or a Z-Move. */
function addMove(tally: Tally, name: string): void {
  const move = Dex.moves.get(name)
  if (move.isMax) tally.mechanics.add('dynamax')
  else if (move.isZ) tally.mechanics.add('z')
  else addName(tally, 'move', name)
}

const isEffect = (value: unknown): value is Required<Effect> =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as Partial<Effect>).name === 'string' &&
  (value as Partial<Effect>).kind !== undefined

/** Every effect with a kind an event holds, such as a `[from]` or a start's effect. */
function addEffects(tally: Tally, event: ScriptEvent): void {
  for (const value of Object.values(event)) {
    if (!isEffect(value)) continue
    if (value.kind === 'move') addMove(tally, value.name)
    else addName(tally, value.kind, value.name)
  }
}

/** The kinds that show their mechanic by themselves. */
const MECHANIC_KINDS: Partial<Record<ScriptEvent['kind'], Mechanic>> = {
  megaEvolve: 'mega',
  zPower: 'z',
  zBroken: 'z',
  terastallize: 'tera',
}

/** The mechanic an event shows, if any: a Dynamax starts as an effect, and a move or a turn's
 * effect carries its Z-Power as a flag. */
function mechanicOf(event: ScriptEvent): Mechanic | undefined {
  const own = MECHANIC_KINDS[event.kind]
  if (own !== undefined) return own
  if (event.kind === 'effectStart' && toID(event.effect.name) === 'dynamax') return 'dynamax'
  if (event.kind === 'move') return event.zMove ? 'z' : undefined
  if (event.kind === 'singleTurn') return event.zEffect ? 'z' : undefined
  return undefined
}

/** The move, item or ability an event names outside its effects. */
function addOwnName(tally: Tally, event: ScriptEvent): void {
  if (event.kind === 'move' || event.kind === 'cant') {
    if (event.move !== undefined) addMove(tally, event.move)
  } else if (event.kind === 'item' || event.kind === 'itemEnd') {
    addName(tally, 'item', event.item)
  } else if (event.kind === 'megaEvolve') {
    if (event.item !== undefined) addName(tally, 'item', event.item)
  } else if (event.kind === 'ability') {
    addName(tally, 'ability', event.ability)
    if (event.replaces !== undefined) addName(tally, 'ability', event.replaces)
  }
}

/** An open team sheet's set: its species, moves, item and ability. */
function addSheet(tally: Tally, set: SheetMember): void {
  addName(tally, 'species', set.species)
  for (const move of set.moves) addMove(tally, move)
  if (set.item !== undefined) addName(tally, 'item', set.item)
  if (set.ability !== undefined) addName(tally, 'ability', set.ability)
}

/** The species of both teams and of Team Preview, and the sheets' sets. */
function addTeams(tally: Tally, script: BattleScript): void {
  for (const side of ['near', 'far'] as const) {
    for (const member of script.teams[side]) addName(tally, 'species', member.species)
    for (const member of script.preview?.[side] ?? []) addName(tally, 'species', member.species)
    for (const set of script.sheets?.[side] ?? []) addSheet(tally, set)
  }
}

const sorted = (names: Set<string>) => [...names].sort((a, b) => a.localeCompare(b))

/** A member's species and the name the game shows for it. */
interface ShownName {
  readonly species: string
  readonly name: string
}

const baseOf = (species: string) => Dex.species.get(species).baseSpecies

/** Each member's shown name as the backend's party writes it (teams.ts): the log's for a member
 * sent in, else its base species', also for a member that Team Preview alone shows. */
function shownNames(script: BattleScript): ShownName[] {
  return (['near', 'far'] as const).flatMap((side) => {
    const team = script.teams[side]
    const sent = firstSwitchIns(script, side)
    const bases = new Set(team.map((member) => baseOf(member.species)))
    const shown = team.map(({ species, name }, i) => ({
      species,
      name: sent.has(i) ? name : baseOf(species),
    }))
    const rest = (script.preview?.[side] ?? []).filter(
      (member) => !bases.has(baseOf(member.species)),
    )
    return [...shown, ...rest.map(({ species }) => ({ species, name: baseOf(species) }))]
  })
}

/** The newer species whose shown name passes the nickname room on `numbers`. */
function pastRoomOf(script: BattleScript, numbers: NewerNumbers): string[] {
  const room = nameRoom(numbers.pkm, NICKNAME)
  const terminator = entryConstant(numbers.entry, 'CHAR_EOM')
  const past = new Set<string>()
  for (const { species, name } of shownNames(script)) {
    if (GEN5_TABLES.species.get(species) !== undefined) continue
    if (nameUnits(name, room, terminator).cut) past.add(Dex.species.get(species).name)
  }
  return sorted(past)
}

function tallyOf(script: BattleScript): Tally {
  const tally: Tally = {
    names: { species: new Set(), move: new Set(), ability: new Set(), item: new Set() },
    mechanics: new Set(),
  }
  addTeams(tally, script)
  for (const event of script.events) {
    addEffects(tally, event)
    addOwnName(tally, event)
    const mechanic = mechanicOf(event)
    if (mechanic !== undefined) tally.mechanics.add(mechanic)
  }
  return tally
}

/** The entry's fields of a replay JSON as far as it holds them. */
function entryOf(json: unknown): NewerEntry {
  const fields = (typeof json === 'object' && json !== null ? json : {}) as Record<string, unknown>
  const text = (value: unknown) => (typeof value === 'string' ? value : 'unknown')
  const time = fields.uploadtime
  const date =
    typeof time === 'number' ? new Date(time * 1000).toISOString().slice(0, 10) : 'unknown'
  return { id: text(fields.id), format: text(fields.formatid), date }
}

/** `text` with each of `names` masked as `<player>`. */
const masked = (text: string, names: readonly string[]) =>
  names.reduce((done, name) => (name === '' ? done : done.split(name).join('<player>')), text)

/** One replay JSON's newer content on `numbers`; a replay that does not build is refused with
 * the reason, its players' names masked. */
export function newerOf(json: unknown, numbers: NewerNumbers): NewerReplay {
  const entry = entryOf(json)
  let players: readonly string[] = []
  try {
    const replay = readReplay(json)
    players = replay.players
    const script = buildBattleScript(replay.log)
    const tally = tallyOf(script)
    const newer = Object.fromEntries(
      NAME_KINDS.map((kind) => [kind, sorted(tally.names[kind])]),
    ) as Record<NameKind, string[]>
    const pastRoom = pastRoomOf(script, numbers)
    const mechanics = MECHANICS.filter((mechanic) => tally.mechanics.has(mechanic))
    const covered = mechanics.length === 0 && NAME_KINDS.every((kind) => newer[kind].length === 0)
    return { ...entry, covered, newer, mechanics, pastRoom }
  } catch (error) {
    return {
      ...entry,
      refused: masked(error instanceof Error ? error.message : String(error), players),
    }
  }
}
