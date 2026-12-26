// The forme of the battle that the game holds each Pokémon of one side in, by the log, for the
// check of its party (wasm-live-parties.ts, #259). `-formechange` gives one, and no line takes it
// back, while the request names the Pokémon's own species all along. It ends as the Pokémon leaves
// the field alive, where the stream turns it back (src/gen3/translate/forms.ts). A fainted one
// keeps it until it comes in again, as nothing turns it back in the game.
import { Dex } from '@pkmn/dex'

import type { Side } from '../src/script/types.ts'
import type { PartyNow } from './wasm-live-parties.ts'

const ENTRY: ReadonlySet<string> = new Set(['switch', 'drag', 'replace'])

/** A Pokémon on the field: its base species, and its forme of the battle if it has one. */
interface Out {
  readonly base: string
  readonly forme?: string
}

/** One side by position, and its fainted ones that kept a forme, by base species. */
interface Field {
  readonly on: Map<string, Out>
  readonly fainted: Map<string, string>
}

const baseOf = (species: string): string => Dex.species.get(species).baseSpecies

function enter({ on, fainted }: Field, at: string, detail: string): void {
  const base = baseOf(detail.split(',')[0] ?? '')
  fainted.delete(base)
  on.set(at, { base })
}

function faint({ on, fainted }: Field, at: string): void {
  const out = on.get(at)
  if (out?.forme !== undefined) fainted.set(out.base, out.forme)
  on.delete(at)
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
  if (kind === '-formechange') on.set(at, { base: out.base, forme: detail })
  else if (kind === 'detailschange') on.set(at, { base: out.base })
}

/** Follows a line of the log that names `player`'s position. */
function follow(field: Field, line: string, player: string): void {
  const [, kind = '', ident = '', detail = ''] = line.split('|')
  if (!ident.startsWith(player)) return
  const at = ident.slice(0, 3)
  if (ENTRY.has(kind)) enter(field, at, detail)
  else if (kind === 'faint') faint(field, at)
  else if (kind === 'swap') swap(field, at, `${player}${'abc'.charAt(Number(detail))}`)
  else change(field, at, kind, detail)
}

/** The forme of the battle of each Pokémon of `side` that has one at the end of `log`. */
export function formedIn(log: string, side: Side): Pick<PartyNow, 'formed'> {
  const player = side === 'near' ? 'p1' : 'p2'
  const field: Field = { on: new Map(), fainted: new Map() }
  for (const line of log.split('\n')) follow(field, line, player)
  const out = [...field.on.values()].flatMap(({ base, forme }) =>
    forme === undefined ? [] : [[base, forme] as const],
  )
  return { formed: new Map([...field.fainted, ...out]) }
}
