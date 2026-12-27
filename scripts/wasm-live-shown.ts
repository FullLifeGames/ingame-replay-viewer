// What the battle's log last showed of each foe's HP and status (#261). Regenerator and Natural
// Cure heal on the bench with no line, so the page's game keeps a benched foe at these values, as
// nobody knows more: the module's judge (wasm-live-parties.ts) goes by them for such a foe.
import { Dex } from '@pkmn/dex'

/** HP on the log's scale of 100, and the status's ID, `none` for none and `fnt` once fainted. */
export interface Shown {
  readonly hp: number
  readonly status: string
}

interface Foes {
  /** By the name the log's idents give, with the base species of its details. */
  readonly byName: Map<string, Shown & { readonly species: string }>
  /** The name at each position of the side, by its letter. */
  readonly at: Map<string, string>
}

/** A line's fields after its kind: the Pokémon it names, `p2a: Name` or `p2: Name`, and the rest. */
interface Line {
  readonly name: string
  readonly position: string
  readonly rest: readonly string[]
}

const healthIn = (field: string): Shown => {
  const [hp = '', status = 'none'] = field.split(' ')
  return { hp: Number.parseInt(hp, 10), status }
}

function change({ byName }: Foes, name: string, values: Partial<Shown>): void {
  const mon = byName.get(name)
  if (mon !== undefined) byName.set(name, { ...mon, ...values })
}

const speciesIn = (details = ''): string => Dex.species.get(details.split(',')[0] ?? '').baseSpecies

function enter(foes: Foes, { name, position, rest: [details, health = ''] }: Line): void {
  foes.at.set(position, name)
  foes.byName.set(name, { species: speciesIn(details), ...healthIn(health) })
}

/** The end of a disguise gives no HP: the real Pokémon has what its position showed. */
function reveal(foes: Foes, { name, position, rest: [details] }: Line): void {
  const worn = foes.byName.get(foes.at.get(position) ?? '')
  foes.at.set(position, name)
  if (worn !== undefined) foes.byName.set(name, { ...worn, species: speciesIn(details) })
}

/** Ally Switch: the Pokémon at the position goes to the place the line names (0 or 1). */
function swap({ at }: Foes, { position, rest: [place] }: Line): void {
  const other = 'ab'.charAt(Number(place))
  const [mine, theirs] = [at.get(position) ?? '', at.get(other) ?? '']
  at.set(other, mine)
  at.set(position, theirs)
}

const hurt = (foes: Foes, { name, rest: [health = ''] }: Line): void => {
  change(foes, name, healthIn(health))
}

const cure = (foes: Foes, { name }: Line): void => {
  change(foes, name, { status: 'none' })
}

const mark = (foes: Foes, { name, rest: [status = 'none'] }: Line): void => {
  change(foes, name, { status })
}

const faint = (foes: Foes, { name }: Line): void => {
  change(foes, name, { hp: 0, status: 'fnt' })
}

const READERS: ReadonlyMap<string, (foes: Foes, line: Line) => void> = new Map([
  ['switch', enter],
  ['drag', enter],
  ['replace', reveal],
  ['swap', swap],
  ['-damage', hurt],
  ['-heal', hurt],
  ['-sethp', hurt],
  ['-status', mark],
  ['-curestatus', cure],
  [
    '-cureteam',
    (foes) => {
      for (const name of foes.byName.keys()) change(foes, name, { status: 'none' })
    },
  ],
  ['faint', faint],
])

/** What `log` last showed of each foe, p2's Pokémon, by base species. */
export function shownIn(log: string): ReadonlyMap<string, Shown> {
  const foes: Foes = { byName: new Map(), at: new Map() }
  for (const text of log.split('\n')) {
    const [, kind = '', ident = '', ...rest] = text.split('|')
    const found = /^p2([a-z]?): (.*)$/.exec(ident)
    if (found === null) continue
    const [, position = '', name = ''] = found
    READERS.get(kind)?.(foes, { name, position, rest })
  }
  return new Map(
    [...foes.byName.values()].map(({ species, hp, status }) => [species, { hp, status }]),
  )
}
