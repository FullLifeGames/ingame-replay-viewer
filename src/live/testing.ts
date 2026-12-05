// Helpers for the live specs: Showdown's requests as raw lines, with invented teams.

interface Member {
  readonly active?: boolean
  readonly condition?: string
  readonly moves?: readonly string[]
}

/** A team member in player 2's request. */
export const member = (name: string, { moves = [], ...rest }: Member = {}) => ({
  ident: `p2: ${name}`,
  details: `${name}, M`,
  condition: '300/300',
  active: false,
  stats: { atk: 100, def: 100, spa: 100, spd: 100, spe: 100 },
  moves,
  baseAbility: 'pressure',
  item: '',
  pokeball: 'pokeball',
  ...rest,
})

export const KNOWN = ['outrage', 'surf', 'hiddenpowerice70', 'splash']

/** Player 2's team: one in place, one fainted, one on the bench. */
export const TEAM = [
  member('Dragonite', { active: true, moves: KNOWN }),
  member('Skarmory', { condition: '0 fnt' }),
  member('Zapdos'),
]

/** A request's line to player 2, with the ID 7. */
export const requestLine = (fields: object, pokemon: readonly object[] = TEAM): string =>
  `|request|${JSON.stringify({ ...fields, side: { name: 'Bob', id: 'p2', pokemon }, rqid: 7 })}`

export const textsOf = (values: readonly unknown[]): string[] =>
  values.map((value) => JSON.stringify(value))

/** Whether `part` is the start of `whole`. */
export const isStart = (part: readonly string[], whole: readonly string[]): boolean =>
  part.every((text, at) => text === whole[at])
