// The foe's party of a live Random Battle as Black 2 holds it at a menu, against the server's (#269):
// the request of the foe's own player, which lists its whole team with the Pokémon in front first,
// and the near player's log, which says who has shown and how many the team counts. The one
// exception is the disguise of the foe's Zoroark, which Black 2 keeps in place (#159): the request
// shows it where the Pokémon in front has Illusion and another name stands in the log, and its
// faint leaves the Pokémon it posed as at 0 and the Zoroark whole. A forme that changes for a time,
// such as Zen Mode or Meloetta's, has no rule here and reads as a miss on a right game, and shininess
// is not compared. The runs read the game's side from main RAM (gen5-live-random-read.ts). Pure.
import { toID } from '@pkmn/data'

import { PLACEHOLDER } from '../src/gen5/backend/live-party.ts'
import { baseSpecie, gen5Form } from '../src/gen5/backend/names.ts'
import type { FormNumbers } from '../src/gen5/bw2-numbers.ts'
import { ILLUSION } from '../src/gen5/backend/ruled-set.ts'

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

/** A member of the foe's request, as Showdown writes it: `Golem, L86, M`, `120/240` and the id of
 * the ability it has when no effect changes it. */
export interface ServerMember {
  readonly details: string
  readonly condition: string
  readonly baseAbility: string
}

/** A member of the foe's party as the game must show it: its HP as the percent of the log. */
type Foe = Omit<GameFoe, 'maxHp'>

/** A disguise of the foe's Zoroark, by base species: `as` the member it poses as. `back` says that
 * the log sent the real one in after the disguise's faint. */
interface Disguise {
  readonly as: string
  readonly by: string
  readonly fainted: boolean
  readonly back?: boolean
}

/** The foe's party, the base species that the log has shown, the team's size and the disguise. */
export interface FoeView {
  readonly party: readonly Foe[]
  readonly shown: readonly string[]
  readonly size?: number | undefined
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
  if (as === undefined || by === undefined) return undefined
  const back = lines
    .slice(at + 2)
    .some((line) => /^\|(?:switch|drag)\|p2/.test(line) && shownBy(line) === as)
  return { as, by, fainted: true, back }
}

/** The disguise that the request and the log show now: none has fainted, and the Pokémon in front
 * of the request has Illusion while the log's last send-in names another. */
function posingDisguise(
  [first]: readonly ServerMember[],
  [front]: readonly Foe[],
  lines: readonly string[],
): Disguise | undefined {
  if (first?.baseAbility !== toID(ILLUSION) || front === undefined || front.hp === 0)
    return undefined
  const sent = lines.findLast((line) => /^\|(?:switch|drag|replace)\|p2/.test(line))
  const as = sent === undefined ? undefined : shownBy(sent)
  return as === undefined || as === front.species
    ? undefined
    : { as, by: front.species, fainted: false }
}

/** The foe's party as the game must show it, from the members of its request, the one in front
 * first, and the near player's log. */
export function viewOf(members: readonly ServerMember[], log: string, forms: FormNumbers): FoeView {
  const party = members.map((member) => foeOf(member, forms))
  const lines = log.split('\n')
  const shown = [...new Set(lines.flatMap((line) => shownBy(line) ?? []))]
  const disguise = faintedDisguise(lines) ?? posingDisguise(members, party, lines)
  const size = lines.findLast((line) => line.startsWith('|teamsize|p2|'))?.split('|')[3]
  return { party, shown, size: size === undefined ? undefined : Number(size), disguise }
}

/** The HP that the game must show of `foe`: the server's, but a posing Zoroark's for its disguise,
 * and after the faint of a disguise 0 for the Pokémon it posed as, until the log sends that one in,
 * and a whole Zoroark, which the game never saw come in. */
function hpOf(foe: Foe, { party, disguise }: FoeView): number {
  if (disguise === undefined) return foe.hp
  const { as, by, fainted, back } = disguise
  if (fainted && foe.species === by) return 100
  if (foe.species !== as) return foe.hp
  if (fainted) return back === true ? foe.hp : 0
  return party.find(({ species }) => species === by)?.hp ?? foe.hp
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
  const hp = hpOf(foe, view)
  if (game.maxHp !== 100 || game.hp !== hp) {
    const got = `HP ${String(game.hp)} of ${String(game.maxHp)}`
    misses.push(`${name}: ${got}, the server ${String(hp)} of 100`)
  }
  return misses
}

/** The one in front: not the placeholder, and the server's, under its disguise's name while it
 * poses. */
function frontMisses([front]: readonly GameFoe[], { party, disguise }: FoeView): string[] {
  if (front?.species === PLACEHOLDER.species) return ['the placeholder stands in front']
  const want = disguise?.fainted === false ? disguise.as : party[0]?.species
  if (front === undefined || want === undefined || front.species === want) return []
  return [`the game holds ${front.species} in front, the server ${want}`]
}

/** The slots against the team's size, and a foe held twice. */
function countMisses(game: readonly GameFoe[], { size }: FoeView): string[] {
  const names = game.map(({ species }) => species).filter((name) => name !== PLACEHOLDER.species)
  const twice = [...new Set(names.filter((name, i) => names.indexOf(name) !== i))]
  const misses = twice.map(
    (name) =>
      `the game holds ${name} ${String(names.filter((each) => each === name).length)} times`,
  )
  if (size === undefined || size === game.length) return misses
  return [...misses, `the game holds ${String(game.length)} slots, the team has ${String(size)}`]
}

/** What the foe's party in main RAM, the one in front first, holds that the server's does not. */
export function foeMisses(game: readonly GameFoe[], view: FoeView): string[] {
  const misses = [...frontMisses(game, view), ...countMisses(game, view)]
  const held = game.filter(({ species }) => species !== PLACEHOLDER.species)
  for (const mon of held) {
    const foe = view.party.find(({ species }) => species === mon.species)
    if (foe === undefined || !view.shown.includes(mon.species)) {
      misses.push(`the game holds ${mon.species}, which has not shown`)
    } else misses.push(...differs(mon, foe, view))
  }
  const lacking = view.shown.filter((name) => !held.some(({ species }) => species === name))
  return [...misses, ...lacking.map((name) => `the game holds no ${name}`)]
}
