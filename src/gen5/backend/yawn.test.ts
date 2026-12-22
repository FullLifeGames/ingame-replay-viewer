import { describe, expect, it } from 'vitest'

import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { cmd, constant, effectScript, FAR, FIRST } from './effect-testing.ts'
import { said, singlePlayed } from './hit-item-testing.ts'
import { gen5Item } from './names.ts'
import { buildGen5Replay } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// Yawn (#225): the start says that its target grew drowsy. Its end is silent and the sleep follows,
// so the end's line shows with the sleep. Tyranitar is mon ID 10.
const TYRANITAR = FAR.firstMonId

const YAWN = [
  '|move|p1a: Dugtrio|Yawn|p2a: Tyranitar',
  '|-start|p2a: Tyranitar|move: Yawn|[of] p1a: Dugtrio',
]
const END = '|-end|p2a: Tyranitar|move: Yawn|[silent]'

/** The turn's end of `lines`, after its residual mark. */
const atTurnsEnd = (...lines: string[]) => [...YAWN, '|', ...lines, '|upkeep', '|turn|2']

/** The line number of `line` in `log`, counted from the first line after `|turn|1`. */
const at = (log: readonly string[], line: string) => log.indexOf(line)

/** The lines of each block of `log`, counted the same way. */
const blockLines = (log: readonly string[]) =>
  buildGen5Replay(effectScript(...log), NUMBERS, 'yawn').blocks.map((block) =>
    block.lines.map((line) => line - FIRST),
  )

describe('Yawn', () => {
  it('says that its target grew drowsy, with no condition sent', () => {
    const { commands, unplayed } = singlePlayed(YAWN)
    expect(commands.at(-1)).toEqual(said(LINES.drowsy, TYRANITAR))
    expect(commands.map(({ command }) => command)).not.toContain('SC_OP_SET_CONDITION')
    expect(unplayed).toEqual([])
  })

  it('shows its silent end in the sleep’s block, and in no row', () => {
    const log = atTurnsEnd(END, '|-status|p2a: Tyranitar|slp')
    const { commands, unplayed } = singlePlayed(log)
    const sleep = at(log, '|-status|p2a: Tyranitar|slp')
    const block = blockLines(log).find((lines) => lines.includes(sleep))
    expect(block).toContain(at(log, END))
    expect(commands).toContainEqual(said(LINES.fellAsleep, TYRANITAR))
    expect(commands.filter(({ command }) => command === 'SC_OP_CURE_MOVE_CONDITION')).toEqual([])
    expect(unplayed).toEqual([])
  })

  it('shows its silent end with a sleep that a berry ends at once', () => {
    const log = atTurnsEnd(
      END,
      '|-status|p2a: Tyranitar|slp',
      '|-enditem|p2a: Tyranitar|Lum Berry|[eat]',
      '|-curestatus|p2a: Tyranitar|slp|[msg]',
    )
    const { commands, unplayed } = singlePlayed(log)
    expect(commands).toContainEqual(said(LINES.itemWokeUp, TYRANITAR, gen5Item('Lum Berry')))
    expect(blockLines(log).flat()).toContain(at(log, END))
    expect(unplayed).toEqual([])
  })

  it.each([
    ['nothing', []],
    ['another status', ['|-status|p2a: Tyranitar|par']],
    ['the sleep of another', ['|-status|p1a: Dugtrio|slp']],
  ])('keeps a silent end with %s after it in the list', (_name, after) => {
    const log = atTurnsEnd(END, ...after)
    const { lines, unplayed } = singlePlayed(log)
    expect(unplayed).toEqual([at(log, END)])
    expect(lines).not.toContain(at(log, END))
  })

  it('sends the sleep’s condition as any sleep does', () => {
    const { commands } = singlePlayed(atTurnsEnd(END, '|-status|p2a: Tyranitar|slp'))
    const slept = cmd('SC_SET_GAUGE_STATUS', TYRANITAR, constant('CONDITION_SLEEP'))
    expect(commands).toContainEqual(slept)
  })
})
