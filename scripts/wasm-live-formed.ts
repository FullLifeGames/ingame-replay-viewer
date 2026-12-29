// The forme of the battle that the game holds each Pokémon of one side in, by the log, for the
// check of its party (wasm-live-parties.ts, #259). `-formechange` gives one, and no line takes it
// back, while the request names the Pokémon's own species all along. It ends as the Pokémon leaves
// the field alive, where the stream turns it back (src/gen3/translate/forms.ts). At the faint
// Showdown takes it back, a Terastallized one's too: the page then turns the player's own back by the
// request (src/gen3/live-bench.ts, #271), and a foe keeps it until it comes in again, as nothing
// turns it back in the game.
import { Dex } from '@pkmn/dex'

import type { Instruction } from '../src/gen3/stream/instructions.ts'
import type { Side } from '../src/script/types.ts'
import type { PartyNow } from './wasm-live-parties.ts'

const ENTRY: ReadonlySet<string> = new Set(['switch', 'drag', 'replace'])

/** A Pokémon on the field: its base species, the species its details last named, and its forme of
 * the battle if it has one. */
interface Out {
  readonly base: string
  readonly species: string
  readonly forme?: string
}

/** One side by position, its fainted ones that kept a forme, and what each fainted one stood in,
 * both by base species. */
interface Field {
  readonly on: Map<string, Out>
  readonly fainted: Map<string, string>
  readonly stood: Map<string, string>
}

const baseOf = (species: string): string => Dex.species.get(species).baseSpecies

const speciesIn = (details: string): string => details.split(',')[0] ?? ''

function enter({ on, fainted }: Field, at: string, detail: string): void {
  const species = speciesIn(detail)
  const base = baseOf(species)
  fainted.delete(base)
  on.set(at, { base, species })
}

function faint({ on, fainted, stood }: Field, at: string): void {
  const out = on.get(at)
  if (out !== undefined) stood.set(out.base, out.forme ?? out.species)
  if (out?.forme !== undefined) fainted.set(out.base, out.forme)
  on.delete(at)
}

/** A silent `detailschange` that names no position: Showdown takes a fainted one's forme back, as a
 * Terastallized Morpeko's. The game keeps what it stood in. */
function takenBack({ fainted, stood }: Field, detail: string): void {
  const species = speciesIn(detail)
  const held = stood.get(baseOf(species))
  if (held !== undefined && held !== species) fainted.set(baseOf(species), held)
}

/** Ally Switch: the two places trade what stands there. */
function swap({ on }: Field, at: string, to: string): void {
  const [here, there] = [on.get(at), on.get(to)]
  on.delete(at)
  on.delete(to)
  if (here !== undefined) on.set(to, here)
  if (there !== undefined) on.set(at, there)
}

/** A line about the Pokémon at `at`: its forme of the battle, or a lasting one that ends it. */
function change({ on }: Field, at: string, kind: string, detail: string): void {
  const out = on.get(at)
  if (out === undefined) return
  const { base, species } = out
  if (kind === '-formechange') on.set(at, { base, species, forme: detail })
  else if (kind === 'detailschange') on.set(at, { base, species: speciesIn(detail) })
}

/** Follows a line of the log that names `player`'s Pokémon. */
function follow(field: Field, line: string, player: string): void {
  const [, kind = '', ident = '', detail = '', more] = line.split('|')
  if (!ident.startsWith(player)) return
  const at = ident.slice(0, 3)
  if (ENTRY.has(kind)) enter(field, at, detail)
  else if (kind === 'faint') faint(field, at)
  else if (kind === 'swap') swap(field, at, `${player}${'abc'.charAt(Number(detail))}`)
  else if (at.endsWith(':') && more === '[silent]') takenBack(field, detail)
  else change(field, at, kind, detail)
}

/** The forme of the battle of each Pokémon of `side` that has one at the end of `log`. */
export function formedIn(log: string, side: Side): Pick<PartyNow, 'formed'> {
  const player = side === 'near' ? 'p1' : 'p2'
  const field: Field = { on: new Map(), fainted: new Map(), stood: new Map() }
  for (const line of log.split('\n')) follow(field, line, player)
  const out = [...field.on.values()].flatMap(({ base, forme }) =>
    forme === undefined ? [] : [[base, forme] as const],
  )
  return { formed: new Map([...(side === 'far' ? field.fainted : []), ...out]) }
}

/** A position's part in the scenes of a forme: a change that draws takes its Pokémon into the forme
 * and the next one, to another species, out of it, as with two formes. */
function turn(formed: Map<string, number>, side: string, species: number): void {
  const forme = formed.get(side)
  if (forme === undefined) formed.set(side, species)
  else if (forme !== species) formed.delete(side)
}

/** The scene that a change of form is, `next` being the instruction after it. */
function changeScene(
  { side, species, look, lasting }: Extract<Instruction, { op: 'formChange' }>,
  next: Instruction | undefined,
  formed: Map<string, number>,
): string | undefined {
  if (look !== 'none') turn(formed, side, species)
  else if (!lasting && next?.op === 'withdraw') return 'formeBack'
  return undefined
}

/** The scene that `one` is, if it is one of a forme. */
function formeSceneOf(
  one: Instruction,
  next: Instruction | undefined,
  formed: Map<string, number>,
): string | undefined {
  if (one.op === 'formChange') return changeScene(one, next, formed)
  if (one.op === 'sendOut' || one.op === 'switchIn') formed.delete(one.side)
  return one.op === 'faint' && formed.has(one.side) ? 'formeFaint' : undefined
}

/** The scenes of a forme that a menu follows, where the party list shows the Pokémon: one turned
 * back as it leaves, and one that faints in its forme. */
export function formeScenes(instructions: readonly Instruction[]): Record<string, number> {
  const formed = new Map<string, number>()
  const counts: Record<string, number> = {}
  let due: string[] = []
  instructions.forEach((one, at) => {
    const scene = formeSceneOf(one, instructions[at + 1], formed)
    if (scene !== undefined) due.push(scene)
    if (one.op !== 'choose') return
    for (const each of due) counts[each] = (counts[each] ?? 0) + 1
    due = []
  })
  return counts
}
