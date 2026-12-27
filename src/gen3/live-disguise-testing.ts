// Battles of @pkmn/sim with a Zoroark of the player's own, for the specs of its disguise in
// Emerald's live play (#258): each battle as the page follows it, with the instructions that a part
// adds and the texts it prints.
import type { PokemonSet } from '@pkmn/sim'

import { beginLive, type LivePart, type LiveStream, nextPart } from './live'
import { LiveScripts } from './live-script'
import { Gen9Game, setOf } from './live-sim-testing'
import type { Instruction } from './stream/instructions'

/** A Zoroark of level 80 with `moves`. */
export const zoroark = (moves: readonly string[], species = 'Zoroark'): PokemonSet => ({
  ...setOf(species, moves, 80),
  ability: 'Illusion',
})

/** The texts of `ops`, with plain spaces. */
export const textsOf = (ops: readonly Instruction[]): string[] =>
  ops.flatMap((one) => (one.op === 'print' ? [one.text.replaceAll('\u00a0', ' ')] : []))

/** `ops` without the texts and the waits, which hold no slot. */
export const actsOf = (ops: readonly Instruction[]): Instruction[] =>
  ops.filter(({ op }) => !['print', 'printWait', 'pause', 'turn'].includes(op))

/** The battle of `teams` in `format` as the page follows it. */
export function followed(
  teams: { readonly p1: PokemonSet[]; readonly p2: PokemonSet[] },
  format = 'gen9randombattle',
  preview?: string,
) {
  const game = new Gen9Game(teams, format)
  if (preview !== undefined) game.choose(preview, 'default')
  const scripts = new LiveScripts()
  let stream: LiveStream | undefined
  const part = (): LivePart | undefined => {
    const { request } = game.live.p1
    const script = scripts.at(game.live.p1)
    if (script === undefined) return undefined
    if (stream !== undefined) return nextPart(stream, script, request)
    return request?.requestType === 'move' ? beginLive(script, request) : undefined
  }
  /** The translation's instructions that the next part adds, and nothing where none is due. */
  const grow = (): readonly Instruction[] => {
    const before = stream?.held.length ?? 0
    const next = part()
    if (next === undefined) return []
    stream = next.stream
    return next.stream.held.slice(before)
  }
  /** What the turn of the two choices adds. */
  const play = (p1: string, p2?: string) => {
    game.choose(p1, p2)
    return grow()
  }
  const first = grow()
  /** The row of each party slot in the list of the open menu. */
  const order = () => {
    const last = stream?.whole.at(-1)
    return last?.op === 'choose' ? last.order : undefined
  }
  return { game, first, play, order, start: () => stream?.start }
}
