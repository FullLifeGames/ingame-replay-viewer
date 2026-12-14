import { describe, expect, it } from 'vitest'

import type { BattleScript } from '../../script/events.ts'
import { gen5ScriptOf, NEXT } from '../../script/testing.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { lineId } from './lines.ts'
import { writeScript } from './moves.ts'
import { ruleFallbacks } from './rules.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// The invented battle of REPLAY_NUMBERS: Alice's Dugtrio, mon ID 40, against Bob's Tyranitar, 10.
// Line 0 is `|turn|1`. A room or Gravity starts as ServerControl_FieldEffectCore puts
// SC_OP_ADD_FIELD_EFFECT with the effect and its condition of turns, then the handler's line; it
// ends as ServerControl_FieldEffectEnd puts the standard line and SC_OP_REMOVE_FIELD_EFFECT
// (#202). The held client counts no turns of it (D5), so the end of a room by its turns and by a
// second use look the same.
const DUGTRIO = 40
const { fieldEffects } = NUMBERS.effects

const line = (name: keyof typeof LINES, ...args: number[]): ServerCommand => ({
  command: LINES[name].bank === 'set' ? 'SC_MSG_SET' : 'SC_MSG_STD',
  message: lineId(NUMBERS.text, LINES[name]),
  args,
})

type Room = keyof typeof fieldEffects

const add = (room: Room): ServerCommand => ({
  command: 'SC_OP_ADD_FIELD_EFFECT',
  args: [fieldEffects[room].effect, fieldEffects[room].value],
})
const remove = (room: Room): ServerCommand => ({
  command: 'SC_OP_REMOVE_FIELD_EFFECT',
  args: [fieldEffects[room].effect],
})

/** What `script` writes for each line counted from `|turn|1`, and what it lists as unplayed. */
function writtenOn(script: BattleScript) {
  const { actions, fallbacks } = writeScript(script, NUMBERS)
  const events = actions.flat()
  return {
    fallbacks,
    at: (index: number) =>
      events
        .flatMap((event) => (event.line === NEXT + index ? event.commands : []))
        .filter(({ command }) => command !== 'SC_HIDE_MSG_WINDOW'),
    where: (command: string) =>
      events.flatMap((event) =>
        event.commands.some((one) => one.command === command) ? [event.line - NEXT] : [],
      ),
  }
}

const written = (...lines: string[]) => writtenOn(gen5ScriptOf('|turn|1', ...lines))

const SETS = [
  {
    name: 'Trick Room',
    room: 'trickRoom',
    set: 'trickRoomSet',
    end: 'trickRoomEnd',
    args: [DUGTRIO],
  },
  { name: 'Gravity', room: 'gravity', set: 'gravitySet', end: 'gravityEnd', args: [] },
  { name: 'Wonder Room', room: 'wonderRoom', set: 'wonderRoomSet', end: 'wonderRoomEnd', args: [] },
  { name: 'Magic Room', room: 'magicRoom', set: 'magicRoomSet', end: 'magicRoomEnd', args: [] },
] as const

describe.each(SETS)('$name', ({ name, room, set, end, args }) => {
  const use = `|move|p1a: Dugtrio|${name}|p1a: Dugtrio`
  const start = `|-fieldstart|move: ${name}|[of] p1a: Dugtrio`

  it('adds the field effect with its turns, then says its line', () => {
    const run = written(use, start)
    expect(run.at(2)).toEqual([add(room), line(set, ...args)])
    expect(run.fallbacks).toEqual([])
  })

  it('ends by its turns with the standard line and the removal', () => {
    const run = written(use, start, '|', `|-fieldend|move: ${name}`, '|upkeep', '|turn|2')
    expect(run.at(4)).toEqual([line(end), remove(room)])
    expect(run.fallbacks).toEqual([])
  })

  it('ends by a second use the same way', () => {
    const run = written(use, start, '|turn|2', use, `|-fieldend|move: ${name}`)
    expect(run.at(5)).toEqual([line(end), remove(room)])
  })
})

// Scene: Tyranitar's Taunt stands on Dugtrio, and Dugtrio's Trick Room ends at a turn's end, after
// the log's condition lines. The client counts its conditions at the check that the `turn` line
// carries, after the lines of the turn's end, so the room's removal stands before the check.
describe('Trick Room at a turn’s end', () => {
  it('writes its end before the turn’s check', () => {
    const run = written(
      '|move|p2a: Tyranitar|Taunt|p1a: Dugtrio',
      '|-start|p1a: Dugtrio|move: Taunt',
      '|move|p1a: Dugtrio|Trick Room|p1a: Dugtrio',
      '|-fieldstart|move: Trick Room|[of] p1a: Dugtrio',
      '|',
      '|-fieldend|move: Trick Room',
      '|upkeep',
      '|turn|2',
    )
    expect(run.where('SC_OP_REMOVE_FIELD_EFFECT')).toEqual([6])
    expect(run.where('SC_OP_CONDITION_TURN_CHECK')).toEqual([8])
  })
})

// Scene: a terrain is a Generation 6 effect. The Gen 5 backend lists it as unplayed by its kind,
// where a room plays.
describe('a terrain', () => {
  it('stays unplayed, and a room does not', () => {
    const terrain = gen5ScriptOf('|turn|1', '|-fieldstart|move: Grassy Terrain')
    const room = gen5ScriptOf('|turn|1', '|-fieldstart|move: Trick Room|[of] p1a: Dugtrio')
    expect(ruleFallbacks(terrain.events)).toEqual([
      expect.objectContaining({ kind: 'unplayed', event: 'fieldStart' }),
    ])
    expect(ruleFallbacks(room.events)).toEqual([])
  })
})
