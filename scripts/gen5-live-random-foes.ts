// The foe's party of a live Random Battle as Black 2 holds it at a menu, against the server's (#269):
// the request of the foe's own player, which lists its whole team, and the near player's log, which
// says who has shown. The one exception is a disguise of the foe's Zoroark that faints under the
// disguise's name: Black 2 plays that faint as the disguise's (#159). The runs read the game's side
// from main RAM (gen5-live-random-read.ts). Pure.
import { baseSpecie, gen5Form } from '../src/gen5/backend/names.ts'
import type { FormNumbers } from '../src/gen5/bw2-numbers.ts'

/** The species of the placeholder that holds a hidden foe's slot (live-party.ts). */
const PLACEHOLDER = 'Unown'

type Gender = 'M' | 'F' | 'N'

/** A Pokémon of the foe's party in main RAM, by its base species. */
export interface GameFoe {
  readonly species: string
  readonly form: number
  readonly level: number
  readonly gender: Gender
  readonly hp: number
  readonly maxHp: number
}

/** A member of the foe's request, as Showdown writes it: `Golem, L86, M` and `120/240`. */
export interface ServerMember {
  readonly details: string
  readonly condition: string
}

/** A member of the foe's party as the game must show it: its HP as the percent of the log. */
type Foe = Omit<GameFoe, 'maxHp'>

/** A disguise of the foe's Zoroark, by base species: `as` the member it poses as. */
interface Disguise {
  readonly as: string
  readonly by: string
  readonly fainted: boolean
}

/** The foe's party, the base species that the log has shown, and the disguise. */
export interface FoeView {
  readonly party: readonly Foe[]
  readonly shown: readonly string[]
  readonly disguise?: Disguise | undefined
}

/** The percent that Showdown shows of `condition`, never full where a point is gone. */
function percentOf(condition: string): number {
  const [hp = 0, max = 0] = (condition.split(' ')[0] ?? '').split('/').map(Number)
  if (hp === 0 || !max) return 0
  const percent = Math.ceil((100 * hp) / max)
  return percent === 100 && hp < max ? 99 : percent
}

function foeOf({ details, condition }: ServerMember, forms: FormNumbers): Foe {
  const [name = '', ...rest] = details.split(', ')
  const level = rest.find((part) => part.startsWith('L'))?.slice(1)
  const gender = rest.find((part) => part === 'M' || part === 'F') as Gender | undefined
  return {
    species: baseSpecie(name).name,
    form: gen5Form(forms, name),
    level: Number(level ?? 100),
    gender: gender ?? 'N',
    hp: percentOf(condition),
  }
}

/** The base species of a log line that shows a Pokémon of the foe's, else undefined. */
const shownBy = (line: string): string | undefined => {
  const found = /^\|(?:switch|drag|replace)\|p2[a-c]: [^|]*\|([^,|]+)/.exec(line)
  return found?.[1] === undefined ? undefined : baseSpecie(found[1]).name
}

/** The faint of a disguise in `lines`: a knock-out under one name, then Illusion's `|replace|`. */
function faintedDisguise(lines: readonly string[]): Disguise | undefined {
  const at = lines.findIndex((line, i) => {
    const ko = /^\|-damage\|p2[a-c]: [^|]*\|0 fnt/.test(line)
    return ko && lines[i + 1]?.startsWith('|replace|p2') === true
  })
  if (at === -1) return undefined
  const victim = lines
    .slice(0, at)
    .reverse()
    .find((line) => /^\|(?:switch|drag)\|p2/.test(line))
  const as = victim === undefined ? undefined : shownBy(victim)
  const by = shownBy(lines[at + 1] ?? '')
  return as === undefined || by === undefined ? undefined : { as, by, fainted: true }
}

/** The foe's party as the game must show it, from the members of its request, the one in front
 * first, and the near player's log. */
export function viewOf(members: readonly ServerMember[], log: string, forms: FormNumbers): FoeView {
  const party = members.map((member) => foeOf(member, forms))
  const lines = log.split('\n')
  const shown = [...new Set(lines.flatMap((line) => shownBy(line) ?? []))]
  const front = lines.findLast((line) => /^\|(?:switch|drag|replace)\|p2/.test(line))
  const as = front === undefined ? undefined : shownBy(front)
  const by = party[0]?.species
  const posing = as !== undefined && by !== undefined && as !== by && (party[0]?.hp ?? 0) > 0
  const disguise = faintedDisguise(lines) ?? (posing ? { as, by, fainted: false } : undefined)
  return { party, shown, disguise }
}

/** The HP that the game may show of `foe`: the server's, a posing Zoroark's for its disguise, and
 * at the faint of a disguise, 0 for the disguise and a whole Zoroark. */
function hpOf(foe: Foe, { party, disguise }: FoeView): readonly number[] {
  if (disguise?.as === foe.species) {
    const by = party.find(({ species }) => species === disguise.by)
    return disguise.fainted ? [foe.hp, 0] : [by?.hp ?? foe.hp]
  }
  return disguise?.fainted === true && disguise.by === foe.species ? [foe.hp, 100] : [foe.hp]
}

/** What differs between one Pokémon of the game's and the server's member of its species. */
function differs(game: GameFoe, foe: Foe, view: FoeView): string[] {
  const name = game.species
  const misses: string[] = []
  if (game.level !== foe.level) {
    misses.push(`${name}: level ${String(game.level)}, the server ${String(foe.level)}`)
  }
  if (game.form !== foe.form) {
    misses.push(`${name}: form ${String(game.form)}, the server ${String(foe.form)}`)
  }
  if (game.gender !== foe.gender) {
    misses.push(`${name}: sex ${game.gender}, the server ${foe.gender}`)
  }
  const allowed = hpOf(foe, view)
  if (game.maxHp !== 100 || !allowed.includes(game.hp)) {
    const got = `HP ${String(game.hp)} of ${String(game.maxHp)}`
    misses.push(`${name}: ${got}, the server ${String(allowed[0])} of 100`)
  }
  return misses
}

/** What the foe's party in main RAM, the one in front first, holds that the server's does not. */
export function foeMisses(game: readonly GameFoe[], view: FoeView): string[] {
  const misses = game[0]?.species === PLACEHOLDER ? ['the placeholder stands in front'] : []
  const held = game.filter(({ species }) => species !== PLACEHOLDER)
  for (const mon of held) {
    const foe = view.party.find(({ species }) => species === mon.species)
    if (foe === undefined || !view.shown.includes(mon.species)) {
      misses.push(`the game holds ${mon.species}, which has not shown`)
    } else misses.push(...differs(mon, foe, view))
  }
  const lacking = view.shown.filter((name) => !held.some(({ species }) => species === name))
  return [...misses, ...lacking.map((name) => `the game holds no ${name}`)]
}
