import { describe, expect, it } from 'vitest'

import { NEXT, scriptOf } from '../../script/testing.ts'
import { writeScript } from './moves.ts'
import { outcomesOf } from './rules.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

/** Every command the short log `|turn|1` and `lines` writes, in order. */
const commandsOf = (...lines: string[]) =>
  writeScript(scriptOf('|turn|1', ...lines), NUMBERS).actions.flatMap((action) =>
    action.flatMap((event) => event.commands),
  )

/** The writer's fallbacks of the short log, by kind, event and line after `|turn|1`. */
const writerFallbacks = (...lines: string[]) =>
  writeScript(scriptOf('|turn|1', ...lines), NUMBERS).fallbacks.map((one) =>
    'event' in one ? `${one.kind} ${one.event} ${String(one.line - NEXT)}` : one.kind,
  )

/** The outcome of the short log's last event. */
const lastOutcome = (...lines: string[]) => outcomesOf(scriptOf('|turn|1', ...lines).events).at(-1)

// Scene: Gen 1's Zapdos misses with Thunder, and Showdown's Gen 1 log names no target on the miss
// (smogtours-gen1ou-995161, line 29). The writer gives the miss the target of the move that
// opens its action, and it plays as the Gen 5 log's miss: ServerDisplay_MoveAvoided's line.
describe('a miss with no target', () => {
  it('plays as the miss of the move’s target', () => {
    const move = '|move|p1a: Dugtrio|Thunder|p2a: Tyranitar|[miss]'
    const gen5 = commandsOf(move, '|-miss|p1a: Dugtrio|p2a: Tyranitar')
    expect(gen5).toHaveLength(2)
    expect(commandsOf(move, '|-miss|p1a: Dugtrio')).toEqual(gen5)
    expect(writerFallbacks(move, '|-miss|p1a: Dugtrio')).toEqual([])
  })
})

// Scene: Chansey's Sing puts Gen 1's Zapdos to sleep, and the Gen 1 log names the move as the
// sleep's cause (line 38). The sleep plays as the Gen 5 log's: GetConditionAddMessage's line.
// Rest gives no status to its target in @pkmn's data, so its sleep waits as in any generation.
describe('a status caused by the move that plays', () => {
  it('plays as the move’s own status', () => {
    const move = '|move|p2a: Tyranitar|Sing|p1a: Dugtrio'
    const gen5 = commandsOf(move, '|-status|p1a: Dugtrio|slp')
    expect(gen5.length).toBeGreaterThan(1)
    expect(commandsOf(move, '|-status|p1a: Dugtrio|slp|[from] move: Sing')).toEqual(gen5)
    expect(writerFallbacks(move, '|-status|p1a: Dugtrio|slp|[from] move: Sing')).toEqual([])
  })

  it('leaves Rest’s sleep unplayed', () => {
    const rest = [
      '|move|p1a: Dugtrio|Rest|p1a: Dugtrio',
      '|-status|p1a: Dugtrio|slp|[from] move: Rest',
      '|-heal|p1a: Dugtrio|100/100 slp|[silent]',
    ]
    expect(writerFallbacks(...rest)).toEqual(['unplayed status 2', 'unplayed heal 3'])
  })
})

// Scene: Gen 1's Snorlax uses Reflect, which guards it alone (line 145), and a Gen 1 Wrap stops
// Tyranitar's move. Black 2 has a side's Reflect and no partial trapping that stops a move, so
// each lists as a line Black 2 lacks.
describe('the effects only Gen 1 has', () => {
  it('list Reflect and Light Screen on one Pokémon as a line, by name', () => {
    expect(
      lastOutcome('|move|p1a: Dugtrio|Reflect|p1a: Dugtrio', '|-start|p1a: Dugtrio|Reflect'),
    ).toEqual({
      as: 'line',
      detail: 'Gen 1’s Reflect guards one Pokémon, and Black 2 has no line for that',
    })
    expect(lastOutcome('|-start|p1a: Dugtrio|Light Screen')).toEqual({
      as: 'line',
      detail: 'Gen 1’s Light Screen guards one Pokémon, and Black 2 has no line for that',
    })
    expect(lastOutcome('|-start|p1a: Dugtrio|Substitute')).toEqual({ as: 'play' })
  })

  it('list a move that partial trapping stops as a line', () => {
    expect(lastOutcome('|cant|p2a: Tyranitar|partiallytrapped')).toEqual({
      as: 'line',
      detail: 'Gen 1’s partial trapping stops the move, and Black 2 has no line for that',
    })
    expect(lastOutcome('|cant|p2a: Tyranitar|slp')).toEqual({ as: 'play' })
  })
})
