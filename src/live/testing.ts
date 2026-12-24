// Helpers for the live specs: Showdown's requests as raw lines, with invented teams, and a battle's
// messages as the Showdown client receives them.

import { relayed } from './follow'
import { NO_RELAY } from './relay'
import type { Relay } from './relay'

interface Member {
  readonly reviving?: boolean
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

export const ROOM = 'battle-gen5ou-1000000001'
export const OTHER = 'battle-gen5ou-1000000002'

/** A server text of `room`: its room line, then the message. */
export const at =
  (room: string) =>
  (body: string): string =>
    `>${room}\n${body}`
export const inRoom = at(ROOM)

/** The relay of a Showdown tab after `texts`. */
export const after = (...texts: string[]): Relay => texts.reduce(relayed, NO_RELAY)

export const JOIN = [
  '|init|battle',
  '|title|Alice vs. Bob',
  '|j|☆Alice',
  '|j|☆Bob',
  '|gametype|singles',
  '|player|p1|Alice|1|',
  '|player|p2|Bob|2|',
  '|gen|5',
  '|',
  '|start',
  '|switch|p1a: Tyranitar|Tyranitar, M|100/100',
  '|switch|p2a: Dragonite|Dragonite, M|300/300',
  '|turn|1',
].join('\n')
export const TURN =
  '|\n|t:|1700000010\n|move|p2a: Dragonite|Splash|p2a: Dragonite\n|-nothing\n|\n|turn|2'
/** The request to player 2 whose ID is 7. */
export const MOVE = requestLine({ active: [{ moves: [{ move: 'Splash', id: 'splash' }] }] })

/** The server writes a spacer and the time, then one part. A chat line ends its message. */
export const partsOf = (log: string): string[] => log.split(/\n(?=\|\n\|t:\|)|(?<=\n\|c:?\|.*)\n/)
