// The HP of every test replay on screen, from both sides (#218): where the log carries real HP, each
// HP the ROM comes to hold is the log's own, maximum and all; every other side stays on 100. The
// jump's reader stands in for the ROM here (`rom/gen3/test/replay_max_hp.c` holds the ROM's part).
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../script/build'
import type { ScriptEvent } from '../script/events'
import { exactSides } from '../script/exact-hp'
import { DOUBLES_REPLAYS, REPLAYS } from '../script/testing'
import type { Player, Side } from '../script/types'
import { buildGen3Stream } from './backend'
import { freshState } from './jump/battle-state'
import { applyHp } from './jump/state'
import { decodeStream } from './stream/decode'
import { sideOf } from './stream/format'

const EXACT = [
  'gen3randombattle-2717609379',
  'gen5randombattle-2732505880',
  'gen8randombattle-2720945002',
  'gen9randombattle-2719775756',
  'gen9randombattle-2719812975',
  'smogtours-gen4ou-690421',
]

type HpEvent = Extract<ScriptEvent, { readonly hp: unknown }>

/** The HPs that the log's line gives `side`, as `left/maximum`. */
const loggedAt = (events: readonly ScriptEvent[], line: number, side: Side) =>
  events
    .filter((event): event is HpEvent => event.line === line && 'hp' in event)
    .filter(({ who }) => who.side === side)
    .map(({ hp }) => `${String(hp.hp)}/${String(hp.max)}`)

/** Each HP the ROM holds after an HP or an entry, beside the log's, by side and line. */
function shownIn(log: string, near: Player) {
  const script = buildBattleScript(log, near)
  const { bytes, instructions } = buildGen3Stream(script)
  const stream = decodeStream(bytes)
  const state = freshState(stream.parties)
  const shown = instructions.flatMap(({ line, instruction }) => {
    applyHp(state, instruction)
    const { op } = instruction
    if (op !== 'hp' && op !== 'sendOut' && op !== 'switchIn' && op !== 'illusionOff') return []
    const place = state.places[instruction.side]
    const side = sideOf(instruction.side)
    const holds = `${String(place?.hp)}/${String(place?.maxHp)}`
    return [{ line, side, holds, logged: loggedAt(script.events, line, side) }]
  })
  return { stream, shown, exact: exactSides(script) }
}

describe.each([...REPLAYS, ...DOUBLES_REPLAYS])('the HP of $id', ({ id, log }) => {
  it.each(['p1', 'p2'] as const)('is the log’s own where it is real, with %s near', (near) => {
    const { stream, shown, exact } = shownIn(log, near)
    const real = EXACT.includes(id)
    const maxima = stream.instructions.filter(({ op }) => op === 'maxHp')

    expect([exact.near, exact.far, stream.hpNumbers ?? false]).toEqual([real, real, real])
    expect(shown.length).toBeGreaterThan(0)
    if (real) {
      const wrong = shown.filter(({ holds, logged }) => !logged.includes(holds))
      expect(wrong).toEqual([])
    } else {
      expect(maxima).toEqual([])
      const scales = new Set(shown.map(({ holds }) => holds.split('/')[1]))
      expect([...scales]).toEqual(['100'])
    }
  })
})
