// The words of the details that the pages' "Not shown in the game" list shows after each row's
// kind (#165): what a fallback leaves out and what the game shows in its place, and why a line
// dropped. Both game backends call them, so a detail reads alike in Emerald and Black 2, and the
// pages show it as it is. A detail names things as the visitor knows them: by the dex's names,
// never by a constant of the game or an ID of Showdown's protocol.
import { Dex, toID } from '@pkmn/dex'

/**
 * The words of an ID that Showdown's protocol writes for an effect and that the dex does not
 * name: a Mimicry or Soak type change, a Forest's Curse type added, a move with no PP left, the
 * heal of a Healing Wish.
 */
const PROTOCOL_WORDS: Readonly<Record<string, string>> = {
  typechange: 'a type change',
  typeadd: 'an added type',
  nopp: 'no PP left',
  healreplacement: 'the heal of the Pokémon that comes in',
}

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
function fallenWords(count: string): string {
  const name = Dex.abilities.get(SUPREME_OVERLORD).name
  if (!/^\d+$/.test(count)) return `${name} with no count in the log`
  return `${name} with ${count} fainted ${count === '1' ? 'ally' : 'allies'}`
}

/** A counted effect (`perish3`, `stockpile2`, `fallen1`), or undefined for any other. */
function countWords(id: string): string | undefined {
  const [, stem = '', count = ''] = /^([a-z]+?)(\d+|undefined)$/.exec(id) ?? []
  if (stem === FALLEN) return fallenWords(count)
  const move = Dex.moves.get(COUNTED_MOVES[stem] ?? stem)
  return move.exists && /^\d+$/.test(count) ? `${move.name}'s count of ${count}` : undefined
}

/** An ability that raises one stat (`quarkdrivespe`, `protosynthesisatk`), or undefined. */
function raiseWords(id: string): string | undefined {
  const stat = Dex.stats.ids().find((each) => id.endsWith(each))
  if (stat === undefined) return undefined
  const ability = Dex.abilities.get(id.slice(0, -stat.length))
  return ability.exists ? `${ability.name} raising ${Dex.stats.names[stat]}` : undefined
}

/**
 * An effect's name in the visitor's words. A name the log already writes in words stays as it
 * is; an ID takes the protocol's words, the dex's name, a count or a raised stat; a kind before a
 * colon (`pokemon: Mimikyu-Busted`) goes. An ID that none of them knows stays as it is.
 */
export function effectWords(name: string): string {
  const [, kind, rest = ''] = /^([a-z]+): (.+)$/.exec(name) ?? []
  if (kind !== undefined) return effectWords(rest)
  if (toID(name) !== name) return name
  const words = PROTOCOL_WORDS[name] ?? dexName(name) ?? countWords(name) ?? raiseWords(name)
  return words ?? name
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

/** The detail of a line dropped for a keyword argument that no rule shows. */
export function keywordDetail(name: string): string {
  return `keyword argument [${name}]`
}
