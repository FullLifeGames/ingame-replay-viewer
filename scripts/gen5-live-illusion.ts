// The disguises of the near side as the simulator has them, for the live runs' scenes (#199, #226).
// The backend says where the game shows the player's Zoroark disguised and where it ends the
// disguise (`ownDisguises`); a run counts a scene only where the simulator held that disguise
// there too. The simulator is read as it writes its log: at each send-in of the near side the
// Illusion of the Pokémon sent in, and each end of one. Its lines and the near player's log keep
// the same order, so the n-th send-in and the n-th end of the one are the other's. Pure: loaded
// with gen5-live-run.ts through Vite's module runner.
import type { Battle, Pokemon } from '@pkmn/sim'

import { gen5 } from '../src/gen5/backend/names.ts'

/** The near side's disguises so far: for each send-in the species the Pokémon posed as, if any,
 * and the number of ends of a disguise. */
export interface SimIllusion {
  readonly sends: (string | undefined)[]
  ends: number
}

const SENDS = new Set(['switch', 'drag'])
const ILLUSION = 'Illusion'

/** Watches the near side of `battle`, which must not have sent a Pokémon in yet. */
export function watchIllusion(battle: Battle): SimIllusion {
  const seen: SimIllusion = { sends: [], ends: 0 }
  const add = battle.add.bind(battle)
  battle.add = (...parts) => {
    const [kind, who, effect] = parts
    const mon = who as Pokemon | undefined
    if (typeof kind === 'string' && mon?.side === battle.sides[0]) {
      // A send-in with its two views comes first with its details still to compute, then once
      // more per view with strings alone.
      if (SENDS.has(kind) && parts.some((part) => typeof part === 'function'))
        seen.sends.push(mon.illusion?.species.name)
      if (kind === '-end' && effect === ILLUSION) seen.ends += 1
    }
    add(...parts)
  }
  return seen
}

/** What the backend says of the near Zoroark in a log: the lines of the send-ins the game shows
 * disguised and of the ends it plays, and the species each disguised line shows. */
export interface Claim {
  readonly shown: readonly number[]
  readonly ended: readonly number[]
  readonly poses: ReadonlyMap<number, string>
}

/** The base species of the Pokémon that `name` names: Showdown's ident gives a forme without a
 * nickname that name, and the simulator holds the forme's. */
const baseOf = (name: string): string => gen5.species.get(name)?.baseSpecies ?? name

/** The line numbers of `log` whose text `pattern` matches. */
const linesOf = (log: string, pattern: RegExp): number[] =>
  log.split('\n').flatMap((line, at) => (pattern.test(line) ? [at] : []))

/** The backend's `claim` over `log`, the near player's log by the real names, held to the
 * simulator's `seen`; throws by line where the simulator held no such disguise. */
export function heldBySim(
  log: string,
  { shown, ended, poses }: Claim,
  seen: SimIllusion,
): { shown: boolean; ended: boolean } {
  const sends = linesOf(log, /^\|(?:switch|drag)\|p1/)
  for (const line of shown) {
    const posed = seen.sends[sends.indexOf(line)]
    const pose = poses.get(line)
    if (posed !== undefined && pose !== undefined && baseOf(posed) === baseOf(pose)) continue
    throw new Error(
      `line ${String(line)}: the backend shows a disguise; the simulator holds ${posed ?? 'none'}`,
    )
  }
  const ends = linesOf(log, /^\|-end\|p1[^|]*\|Illusion/).length
  if (ended.length > 0 && seen.ends < ends)
    throw new Error(`the log ends ${String(ends)} disguises; the simulator ${String(seen.ends)}`)
  return { shown: shown.length > 0, ended: ended.length > 0 }
}
