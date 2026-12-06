// The words of the details that the pages' "Not shown in the game" list shows after each row's
// kind (#165): what a fallback leaves out and what the game shows in its place, and why a line
// dropped. Both game backends call them, so a detail reads alike in Emerald and Black 2, and the
// pages show it as it is. A detail names things as the visitor knows them: by the dex's names,
// never by a constant of the game or an ID of Showdown's protocol.
import { Dex, toID } from '@pkmn/dex'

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

/** An ability that raises one stat (`quarkdrivespe`, `protosynthesisatk`), or undefined. */
function raised(id: string): { readonly ability: string; readonly stat: string } | undefined {
  const stat = Dex.stats.ids().find((each) => id.endsWith(each))
  if (stat === undefined) return undefined
  const ability = Dex.abilities.get(id.slice(0, -stat.length))
  return ability.exists ? { ability: ability.name, stat: Dex.stats.names[stat] } : undefined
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

/** Illusion's end, which the game shows as a change in place and the stream as a switch. */
export const illusionDetail = (): string =>
  `${Dex.abilities.get('illusion').name}'s end plays as a switch; the game's own scene changes the Pokémon in place`

/** A Pokémon and the ally disguised as it, which keep one HP and status in the game's team. */
export const sharedSlotDetail = (name: string): string =>
  `${name} and the ally disguised as it share one place in the game's team`

/** A move's animation at a side whose Pokémon fainted earlier in the turn. */
export const emptySideDetail = (move: string): string =>
  `the animation of ${move} at a side with no Pokémon out`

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

/**
 * An effectiveness line whose tier is neither 1 nor 2, the two that Showdown's Champions rules
 * write (#168).
 */
export const effectivenessTierDetail = (tier: string): string =>
  `the effectiveness tier ${JSON.stringify(tier)}, where Showdown writes 1 or 2`

/** An open team sheet (`|showteam|`) that @pkmn/sets cannot unpack (#168). */
export const sheetDetail = (): string => 'an open team sheet the viewer cannot read'

/** The detail of a line dropped for a keyword argument that no rule shows. */
export function keywordDetail(name: string): string {
  return `keyword argument [${name}]`
}
