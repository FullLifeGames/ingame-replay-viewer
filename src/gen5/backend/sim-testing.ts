// A short battle of @pkmn/sim for the specs of the effects' sequences (#202): Alice's Dugtrio
// against Bob's Tyranitar, the pair of effect-testing.ts, with the log as a replay writes it: the
// lines after `|turn|1`, each HP as a percentage.
import { Battle, extractChannelMessages } from '@pkmn/sim'
import type { ID, PokemonSet } from '@pkmn/sim'

import type { ServerCommand } from '../server-cmd.ts'
import { effectScript, FIRST } from './effect-testing.ts'
import { setOf } from './live-testing.ts'
import { writeScript } from './moves.ts'
import { REPLAY_NUMBERS } from './replay.fixtures.ts'

/** One side's moves, and the item that decides who is faster. */
export interface SimSide {
  readonly moves: readonly string[]
  readonly rest?: Partial<PokemonSet>
}

/** One turn: the move place each side picks. */
export type SimPicks = readonly [number, number]

/** A seed of the simulator's random numbers. */
type Seed = `${number},${number},${number},${number}`

/** `count` different seeds, for a spec that needs a hit that the first seed may not give. */
export const seedsOf = (count: number): Seed[] =>
  Array.from({ length: count }, (_, i): Seed => `${String(i + 1) as `${number}`},2,3,4`)

const PERCENT = /^(\|-(?:damage|heal)\|[^|]+\|)(\d+)\/(\d+)/

/** A Pokémon's HP as the percentage Showdown shows: rounded up, and 100 at full HP alone. */
export const percentOf = (hp: number, max: number) =>
  hp < max ? Math.min(99, Math.ceil((hp * 100) / max)) : 100

/** `line` with the HP of a damage or heal line as a percentage of the maximum. */
const asPercent = (line: string) =>
  line.replace(
    PERCENT,
    (_, head: string, hp: string, max: string) =>
      `${head}${String(percentOf(Number(hp), Number(max)))}/100`,
  )

/** Each side's team in a battle of `gen`, a single or a double, and the choices both make each
 * round; `watch` sees the battle after each round. */
export interface SimBattle {
  readonly gen: number
  readonly doubles?: true
  readonly near: readonly PokemonSet[]
  readonly far: readonly PokemonSet[]
  readonly rounds: readonly (readonly [string, string])[]
  readonly watch?: (battle: Battle) => void
}

/** The whole log of a battle as a replay writes it, its leads first. A choice that a side cannot
 * make, as a switch with no Pokémon down, changes nothing. */
export function simulatedLog(
  { gen, doubles, near, far, rounds, watch }: SimBattle,
  seed: Seed = '1,2,3,4',
) {
  const sent: string[] = []
  const send = (type: string, data: string | string[]) => {
    if (type === 'update') sent.push([data].flat().join('\n'))
  }
  const format = `gen${String(gen)}${doubles ? 'doubles' : ''}customgame` as ID
  const battle = new Battle({ formatid: format, seed, send })
  // The simulator writes into the sets it gets, so it gets copies.
  battle.setPlayer('p1', { name: 'Alice', team: structuredClone([...near]) })
  battle.setPlayer('p2', { name: 'Bob', team: structuredClone([...far]) })
  if (battle.requestState === 'teampreview') {
    battle.choose('p1', 'default')
    battle.choose('p2', 'default')
  }
  for (const [mine, theirs] of rounds) {
    battle.choose('p1', mine)
    battle.choose('p2', theirs)
    watch?.(battle)
  }
  battle.sendUpdates()
  const log = extractChannelMessages(sent.join('\n'), [0])[0].join('\n')
  const lines = log.split('\n').filter((line) => !line.startsWith('|t:|'))
  return lines.map(asPercent).join('\n')
}

/** The lines of the battle's log after `|turn|1`, for the turns `picks` plays on `seed`. */
export function simulated(
  near: SimSide,
  far: SimSide,
  picks: readonly SimPicks[],
  seed?: Seed,
): string[] {
  const sides = {
    near: [setOf('Dugtrio', [...near.moves], near.rest)],
    far: [setOf('Tyranitar', [...far.moves], far.rest)],
  }
  const rounds = picks.map(
    ([mine, theirs]) => [`move ${String(mine)}`, `move ${String(theirs)}`] as const,
  )
  const lines = simulatedLog({ gen: 5, ...sides, rounds }, seed).split('\n')
  return lines.slice(lines.indexOf('|turn|1') + 1)
}

const CLOSE = 'SC_HIDE_MSG_WINDOW'

/** The commands that the whole writer gives each line of `log` (the lines after `|turn|1` of
 * `simulated`) that holds one of `parts`, in the log's order, without the command that closes a
 * turn's end lines. A line that writes nothing gives none. */
export function writtenFor(log: readonly string[], ...parts: string[]): ServerCommand[][] {
  const events = writeScript(effectScript(...log), REPLAY_NUMBERS).actions.flat()
  return log.flatMap((one, at) =>
    parts.some((part) => one.includes(part))
      ? [
          events.flatMap((event) =>
            event.line === FIRST + at
              ? event.commands.filter(({ command }) => command !== CLOSE)
              : [],
          ),
        ]
      : [],
  )
}
