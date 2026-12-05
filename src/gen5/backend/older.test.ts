import { describe, expect, it } from 'vitest'

import { NEXT, scriptOf } from '../../script/testing.ts'
import { writeScript } from './moves.ts'
import { inGen5Shape } from './older.ts'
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

/** The short log's events, and the same events in Gen 5's shape. */
function shapes(...lines: string[]) {
  const { events } = scriptOf('|turn|1', ...lines)
  return { logged: events, shaped: inGen5Shape(events) }
}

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

  // Rest's own sequence plays its sleep, which no move of Gen 5's data gives (#162).
  it('leaves Rest’s sleep its cause', () => {
    const rest = [
      '|move|p1a: Dugtrio|Rest|p1a: Dugtrio',
      '|-status|p1a: Dugtrio|slp|[from] move: Rest',
      '|-heal|p1a: Dugtrio|100/100 slp|[silent]',
    ]
    expect(writerFallbacks(...rest)).toEqual([])
    expect(commandsOf(...rest)).not.toEqual(
      commandsOf(...rest.map((line) => line.replace('|[from] move: Rest', ''))),
    )
  })
})

// Scene: the reshape gives a miss or a status Gen 5's shape only where the move that plays
// explains it. A miss by another Pokémon, a status after the turn ends the move's hold, a status
// on a Pokémon the move does not target, one caused by another move, and one the move does not
// give each stay as the log wrote them.
describe('what the reshape leaves alone', () => {
  const sing = '|move|p2a: Tyranitar|Sing|p1a: Dugtrio'

  it('keeps a miss with no target by a Pokémon other than the move’s user', () => {
    const { logged, shaped } = shapes(
      '|move|p1a: Dugtrio|Thunder|p2a: Tyranitar|[miss]',
      '|-miss|p2a: Tyranitar',
    )
    expect(shaped).toEqual(logged)
  })

  it('keeps a status after the next turn', () => {
    const { logged, shaped } = shapes(
      sing,
      '|turn|2',
      '|-status|p1a: Dugtrio|slp|[from] move: Sing',
    )
    expect(shaped).toEqual(logged)
  })

  it('keeps a status on a Pokémon other than the move’s target', () => {
    const { logged, shaped } = shapes(sing, '|-status|p2a: Tyranitar|slp|[from] move: Sing')
    expect(shaped).toEqual(logged)
  })

  it('keeps a status that another move causes', () => {
    const { logged, shaped } = shapes(sing, '|-status|p1a: Dugtrio|slp|[from] move: Hypnosis')
    expect(shaped).toEqual(logged)
  })

  it('keeps a status the move does not give', () => {
    const { logged, shaped } = shapes(sing, '|-status|p1a: Dugtrio|par|[from] move: Sing')
    expect(shaped).toEqual(logged)
  })
})

// Scene: Gen 1's Snorlax uses Reflect, which guards it alone (line 145), and a Gen 1 Wrap stops
// Tyranitar's move. Black 2 has a side's Reflect and no partial trapping that stops a move, so
// each lists as a line Black 2 lacks. Gen 1's Mist guards one Pokémon too and lists the same way.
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

  it('list Mist on one Pokémon as a line, by name', () => {
    expect(lastOutcome('|-start|p1a: Dugtrio|Mist')).toEqual({
      as: 'line',
      detail: 'Gen 1’s Mist guards one Pokémon, and Black 2 has no line for that',
    })
  })

  it('list a move that partial trapping stops as a line', () => {
    expect(lastOutcome('|cant|p2a: Tyranitar|partiallytrapped')).toEqual({
      as: 'line',
      detail: 'Gen 1’s partial trapping stops the move, and Black 2 has no line for that',
    })
    expect(lastOutcome('|cant|p2a: Tyranitar|slp')).toEqual({ as: 'play' })
  })
})
