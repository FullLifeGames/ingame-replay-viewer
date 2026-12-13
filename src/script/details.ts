// The words of the details that the pages' "Not shown in the game" list shows after each row's
// kind (#165): what a fallback leaves out and what the game shows in its place, and why a line
// dropped. Both game backends call them, so a detail reads alike in Emerald and Black 2, and the
// pages show it as it is. A detail names things as the visitor knows them: by the dex's names,
// never by a constant of the game or an ID of Showdown's protocol.
import { Dex, type StatID, toID } from '@pkmn/dex'

/**
 * The IDs that Showdown's protocol writes for an effect and that the dex does not name: a Mimicry
 * or Soak type change, a Forest's Curse type added, a move with no PP left, the heal of a Healing
 * Wish or a Z-Parting Shot. `words` names it in a detail; `name` in a line of ours in the game,
 * where it stands as a move's name stands ("is under …!", "'s … wore off!").
 */
const PROTOCOL_IDS: Readonly<Record<string, { readonly words: string; readonly name: string }>> = {
  typechange: { words: 'a type change', name: 'type change' },
  typeadd: { words: 'an added type', name: 'added type' },
  nopp: { words: 'no PP left', name: 'no PP' },
  healreplacement: { words: 'the heal of the Pokémon that comes in', name: 'Z-Power heal' },
}

/** The table's entry for `id`: its own keys alone, never one every object inherits. */
const protocolId = (id: string) => (Object.hasOwn(PROTOCOL_IDS, id) ? PROTOCOL_IDS[id] : undefined)

/** The protocol's name of a count that differs from its move's ID: Perish Song's `perish3`. */
const COUNTED_MOVES: Readonly<Record<string, string>> = { perish: 'perishsong' }

/** Supreme Overlord's count of fainted allies, `fallen1` to `fallen5`. */
const FALLEN = 'fallen'
const SUPREME_OVERLORD = 'supremeoverlord'

/** The name the dex gives the move, ability, item or species of `id`, if any. */
function dexName(id: string): string | undefined {
  const tables = [Dex.moves, Dex.abilities, Dex.items, Dex.species] as const
  return tables.map((table) => table.get(id)).find((known) => known.exists)?.name
}

/** Supreme Overlord with its count, or with none when the log writes none. */
function fallenWords(name: string, count: string): string {
  if (!/^\d+$/.test(count)) return `${name} with no count in the log`
  return `${name} with ${count} fainted ${count === '1' ? 'ally' : 'allies'}`
}

interface Counted {
  readonly name: string
  readonly count: string
  readonly fallen: boolean
}

/** A counted effect (`perish3`, `stockpile2`, `fallen1`) as its name and count, or undefined. */
function counted(id: string): Counted | undefined {
  const [, stem = '', count = ''] = /^([a-z]+?)(\d+|undefined)$/.exec(id) ?? []
  if (stem === FALLEN)
    return { name: Dex.abilities.get(SUPREME_OVERLORD).name, count, fallen: true }
  const move = Dex.moves.get(COUNTED_MOVES[stem] ?? stem)
  return move.exists && /^\d+$/.test(count) ? { name: move.name, count, fallen: false } : undefined
}

function countWords({ name, count, fallen }: Counted): string {
  return fallen ? fallenWords(name, count) : `${name}'s count of ${count}`
}

/**
 * An ability that raises one stat (`quarkdrivespe`, `protosynthesisatk`), or undefined: the ability,
 * the stat's name in words, and the stat's id.
 */
export function raised(
  id: string,
): { readonly ability: string; readonly stat: string; readonly statId: StatID } | undefined {
  const statId = Dex.stats.ids().find((each) => id.endsWith(each))
  if (statId === undefined) return undefined
  const ability = Dex.abilities.get(id.slice(0, -statId.length))
  return ability.exists
    ? { ability: ability.name, stat: Dex.stats.names[statId], statId }
    : undefined
}

/** `name` without a kind before a colon: `pokemon: Mimikyu-Busted` as `Mimikyu-Busted`. */
function withoutKind(name: string): string {
  const rest = /^[a-z]+: (.+)$/.exec(name)?.[1]
  return rest === undefined ? name : withoutKind(rest)
}

/**
 * An effect's name in the visitor's words. A name the log already writes in words stays as it
 * is; an ID takes the protocol's words, the dex's name, a count or a raised stat; a kind before a
 * colon (`pokemon: Mimikyu-Busted`) goes. An ID that none of them knows stays as it is.
 */
export function effectWords(name: string): string {
  const id = withoutKind(name)
  if (toID(id) !== id) return id
  const count = counted(id)
  const raise = raised(id)
  const words =
    protocolId(id)?.words ??
    dexName(id) ??
    (count && countWords(count)) ??
    (raise && `${raise.ability} raising ${raise.stat}`)
  return words ?? id
}

/**
 * An effect's name for a line of ours in the game, which names it as the game names a move: the
 * dex's name, with no count or raised stat (its detail keeps them), or the protocol's ID in words.
 */
export function effectName(name: string): string {
  const id = withoutKind(name)
  if (toID(id) !== id) return id
  const words = protocolId(id)?.name ?? dexName(id) ?? counted(id)?.name ?? raised(id)?.ability
  return words ?? id
}

/**
 * An effect's name in the visitor's words, or undefined where `effectWords` finds none and an ID
 * of the protocol would show (`par`, `recharge`, `trapped`).
 */
export function plainEffectWords(name: string): string | undefined {
  const words = effectWords(name)
  return words === toID(words) ? undefined : words
}

/** When an effect does something the stream holds no state for. */
const PHASES = {
  start: 'as it starts',
  end: 'as it ends',
  upkeep: 'as it goes on',
  hitFromEmptySide: 'as it hits from a side with no Pokémon out',
  pledgeWaits: 'as it waits for its ally',
  pledgeCombines: "as it combines with its ally's",
  outOfReach: 'as it keeps its user out of reach after the user could not move',
} as const

export type NoStatePhase = keyof typeof PHASES

/** An effect at `phase` that the stream holds no state for, so nothing shows of it. */
export const noStateDetail = (effect: string, phase: NoStatePhase): string =>
  `${effectWords(effect)}, ${PHASES[phase]}`

/** A Terastallization into a type the game lacks: its lines show alone. */
export const teraTypeDetail = (type: string): string => `the game has no ${type} Tera type`

/** A Pokémon and the ally disguised as it, which keep one HP and status in the game's team. */
export const sharedSlotDetail = (name: string): string =>
  `${name} and the ally disguised as it share one place in the game's team`

/** A look of a move that the log names and the game lacks: the move's own animation plays. */
export const lookDetail = (look: string, move: string): string =>
  `the game has no look for ${look}; it plays ${move}`

/** An avatar that no trainer picture of the game matches. */
export const avatarDetail = (view: 'back' | 'front', avatar: string): string =>
  `no ${view} picture in the game matches "${avatar}"`

/** A form the game lacks, which shows as `shows`. */
export const formDetail = (species: string, shows: string): string =>
  `the game has no ${species}; it shows ${shows}`

/** A move the game lacks, which plays as the game's first move of its type and category. */
export const moveDetail = (
  move: string,
  plays: string,
  { type, category }: { readonly type: string; readonly category: string },
): string =>
  `the game has no ${move}; it plays ${plays}, its first ${category.toLowerCase()} ${type} move`

/** An ability the game lacks: its line shows, and its pop-up does not. */
export const abilityDetail = (ability: string): string =>
  `the game has no ${ability}; its line shows without the ability's pop-up`

/** An item the game lacks: its line shows, and nothing else of it. */
export const itemDetail = (item: string): string => `the game has no ${item}; its line shows alone`

/**
 * A form change by `cause` (undefined where the log names none), which the game shows as a
 * change by `changer`, the one cause of a form change it knows.
 */
export function formByCauseDetail(
  species: string,
  cause: string | undefined,
  changer: string,
): string {
  const by = cause === undefined ? 'with no cause in the log' : `through ${cause}`
  return `${species} ${by}: the game changes forms only through ${changer}, and shows this one the same way`
}

/** `items` as words: "a", "a and b", "a, b and c". */
function listWords(items: readonly string[]): string {
  const last = items.at(-1) ?? ''
  return items.length < 2 ? last : `${items.slice(0, -1).join(', ')} and ${last}`
}

/** A text with `outside`, the characters the game's font lacks, each shown as `replacement`. */
export function characterDetail(
  text: string,
  outside: readonly string[],
  replacement: string,
): string {
  const shows = outside.length === 1 ? 'it shows' : 'they show'
  return `"${text}" has ${listWords(outside)}, which the game's font lacks; ${shows} as ${replacement}`
}

/** A scene the game has no line for, such as "Sticky Web acting": a line of ours shows instead. */
export const phraseDetail = (scene: string): string =>
  `the game has no line for ${scene}; our words show`

/** A scene the game has no line for and that shows nothing; the row's kind says nothing shows. */
export const silentDetail = (scene: string): string => `the game has no line for ${scene}`

/** Gen 1's partial trap keeps its target from moving (`cant|…|partiallytrapped`), which no line
 * of Emerald or Black 2 says: Emerald shows our words, Black 2 nothing. */
export const PARTIAL_TRAP_SCENE = 'a Pokémon a partial trap keeps from moving'

/** A simulator's message with no words, which prints nothing. */
export const emptyMessageDetail = (): string => 'the message is empty'

/** A disguise that ends in the log while the game keeps it. */
export const disguiseDetail = (): string => 'the game shows the disguise to the end'

/** The player's own Zoroark, `name`, as Black 2 shows it at a send-in where its rule for Illusion
 * parts from Showdown's: as `shows`, or undisguised where the game finds nobody to pose as. */
export const ownDisguiseDetail = (name: string, shows: string | undefined, log: string): string =>
  `the game shows ${name} ${shows === undefined ? 'undisguised' : `as ${shows}`}, where Showdown shows ${log}`

/** The end of a disguise of the player's own Zoroark that the game never put on. */
export const disguiseOverDetail = (name: string): string =>
  `the game already shows ${name} undisguised`

/** A winner the game cannot name: it holds its last scene and the page names `name`. */
export const unnamedWinnerDetail = (name: string): string =>
  `the game holds the last scene; the page names the winner, ${name}`

const ROAR = 'roar'

/** A drag with no move or Red Card that forces it, after `move`, the log's last move if any. */
export function dragLookDetail(move: string | undefined): string {
  const roar = Dex.moves.get(ROAR).name
  return `a drag${move === undefined ? '' : ` after ${move}`} shows ${roar}'s look in place of its own`
}

/** Why the game does not play an event yet: `kind`, it plays no event of its kind; `noWay`, it
 * plays its kind but not this event; `calledMove`, the move line of a move another move called;
 * the rest, the move it belongs to waits whole. */
export type UnplayedWhy =
  'kind' | 'noWay' | 'called' | 'calledMove' | 'repeat' | 'hits' | 'charge' | 'look' | 'doll'

const SUBSTITUTE = 'substitute'

/** The words before the caller's name: the move itself, or a line that belongs to it. */
const CALLED_WORDS = {
  called: 'part of a move used through',
  calledMove: 'a move used through',
} as const

const UNPLAYED_WORDS = {
  kind: 'the game plays no event of this kind',
  noWay: 'the game plays other events of this kind, but not this one',
  repeat: 'part of a move that repeats by itself',
  hits: 'part of a move that hits more than once',
  charge: 'part of a move that spends a turn charging',
  look: 'part of a move whose look comes on a line of its own',
  doll: `part of a move that can hit several Pokémon, one of them behind a ${Dex.moves.get(SUBSTITUTE).name}`,
} as const satisfies Record<Exclude<UnplayedWhy, keyof typeof CALLED_WORDS>, string>

/**
 * The detail of an event the game does not play yet, whose row's kind already says so: why, in
 * words that read right on the move's line and on each line of its action. `effect` is the log's
 * name of the event's effect, which comes first where it has words; for `called`, the effect that
 * called the move.
 */
export function unplayedDetail(why: UnplayedWhy, effect: string | undefined): string {
  const words = effect === undefined ? undefined : plainEffectWords(effect)
  if (why === 'called' || why === 'calledMove') {
    return `${CALLED_WORDS[why]} ${words ?? 'another move'}`
  }
  return words === undefined ? UNPLAYED_WORDS[why] : `${words}: ${UNPLAYED_WORDS[why]}`
}

/**
 * An effectiveness line whose tier is neither 1 nor 2, the two that Showdown's Champions rules
 * write (#168).
 */
export const effectivenessTierDetail = (tier: string): string =>
  `the effectiveness tier ${JSON.stringify(tier)}, where Showdown writes 1 or 2`

/** An open team sheet (`|showteam|`) that @pkmn/sets cannot unpack (#168). */
export const sheetDetail = (): string => 'an open team sheet the viewer cannot read'

/** The detail of a line whose mark `name` (a keyword of the log) no rule reads. */
export const keywordDetail = (name: string): string =>
  `its mark [${name}], which the viewer does not read yet`

/** The detail of a line whose extra part `arg` no rule reads. */
export const positionalDetail = (arg: unknown): string =>
  `its extra part ${JSON.stringify(arg)}, which the viewer does not read yet`

/** A kind of line that only Gen 4 and later write, which the viewer does not show yet (#86). */
export const newerKindDetail = (what: string): string =>
  `${what}: only Gen 4 and later write this line, and the viewer does not show it yet`

/** A kind of line the viewer's census does not know at all. */
export const UNKNOWN_KIND_DETAIL = 'a kind of line newer than the viewer'

/** A field condition the viewer shows no look for. */
export const FIELD_CONDITION_DETAIL =
  'a field condition other than a terrain, a room or Gravity, which the viewer does not show yet'

/** A forme change for good that no ability makes. */
export const LASTING_FORME_DETAIL =
  'a forme change for good that no ability makes, which the viewer does not show yet'
